import AVFoundation
import AppKit
import CoreImage
import ImageIO
import ScreenCaptureKit
import SoulCore
import UniformTypeIdentifiers

/// Video stays on this Mac until the explicit turn boundary. A capture stream
/// retains a single latest buffer. Its preview and its full frame have separate
/// resolutions and neither is written to the conversation store.
private final class FrameStore: @unchecked Sendable {
    // CVPixelBuffer remains immutable after delivery by the two capture APIs.
    private struct ReadOnlyFrame: @unchecked Sendable { let buffer: CVPixelBuffer }
    private let lock = NSLock()
    private let queue = DispatchQueue(label: "app.souldock.preview", qos: .userInitiated)
    private let context = CIContext(options: [.cacheIntermediates: false])
    private var latest: CVPixelBuffer?
    private var updated = Date.distantPast
    private var sequence = 0
    private var failed = false
    private let screen: Bool
    init(screen: Bool) { self.screen = screen }
    func put(_ buffer: CVPixelBuffer) {
        lock.withLock {
            if !failed {
                latest = buffer
                updated = Date()
                sequence += 1
            }
        }
    }
    func invalidate() {
        lock.withLock {
            failed = true
            latest = nil
        }
    }
    var available: Bool { lock.withLock { latest != nil || failed } }
    func jpeg(preview: Bool, after: Int = -1) async throws -> Payload {
        let (frame, stamp, n) = lock.withLock { (latest, updated, sequence) }
        guard let frame, screen || stamp.timeIntervalSinceNow > -3 else {
            throw DockError(screen ? "共享已停止，请重新选择窗口或显示器。" : "摄像头没有新画面，请检查占用或重新开启。")
        }
        if preview && n == after { return ["seq": n] }
        return try await withCheckedThrowingContinuation { continuation in
            let captured = ReadOnlyFrame(buffer: frame)
            queue.async { [self] in
                let original = CIImage(cvPixelBuffer: captured.buffer)
                let target: CGFloat = preview ? 600 : 1600
                let ratio = min(1, target / max(original.extent.width, original.extent.height))
                let output = original.transformed(by: CGAffineTransform(scaleX: ratio, y: ratio))
                let opts: [CIImageRepresentationOption: Any] = [
                    CIImageRepresentationOption(rawValue: kCGImageDestinationLossyCompressionQuality as String):
                        preview ? 0.61 : 0.84
                ]
                guard
                    let jpeg = context.jpegRepresentation(
                        of: output, colorSpace: CGColorSpaceCreateDeviceRGB(), options: opts)
                else {
                    continuation.resume(throwing: DockError("无法生成画面。"))
                    return
                }
                continuation.resume(returning: [
                    "image": jpeg.base64EncodedString(), "seq": n,
                    "width": Int(output.extent.width), "height": Int(output.extent.height),
                ])
            }
        }
    }
}

private final class WindowStream: NSObject, SCStreamOutput, SCStreamDelegate, @unchecked Sendable {
    private let queue = DispatchQueue(label: "app.souldock.window.frames")
    private var stream: SCStream?
    let store = FrameStore(screen: true)

    @MainActor func start(_ filter: SCContentFilter) async throws {
        let size = filter.contentRect.size
        guard size.width > 0, size.height > 0 else { throw DockError("该窗口已经关闭，请重新选择。") }
        let factor = min(2.0, 1600 / max(size.width, size.height))
        let config = SCStreamConfiguration()
        config.width = max(16, Int(size.width * factor))
        config.height = max(16, Int(size.height * factor))
        config.queueDepth = 4
        config.capturesAudio = false
        config.showsCursor = true
        config.minimumFrameInterval = CMTime(value: 1, timescale: 8)
        config.pixelFormat = kCVPixelFormatType_32BGRA
        let capture = SCStream(filter: filter, configuration: config, delegate: self)
        stream = capture
        do {
            try capture.addStreamOutput(self, type: .screen, sampleHandlerQueue: queue)
            try await capture.startCapture()
            if stream == nil { try? await capture.stopCapture() }
        } catch {
            throw DockError("无法开始窗口共享。请检查「屏幕与系统音频录制」权限，或重新选择可见的窗口。")
        }
    }
    func stream(_ stream: SCStream, didOutputSampleBuffer sampleBuffer: CMSampleBuffer, of type: SCStreamOutputType)
    {
        guard type == .screen, sampleBuffer.isValid else { return }
        if let dict =
            (CMSampleBufferGetSampleAttachmentsArray(sampleBuffer, createIfNecessary: false)
            as? [[SCStreamFrameInfo: Any]])?.first,
            let raw = dict[.status] as? Int, let state = SCFrameStatus(rawValue: raw)
        {
            if state == .stopped {
                store.invalidate()
                return
            }
            guard state == .complete || state == .started else { return }
        }
        if let buf = sampleBuffer.imageBuffer { store.put(buf) }
    }
    func stream(_ stream: SCStream, didStopWithError error: Error) { store.invalidate() }
    @MainActor func stop() {
        store.invalidate()
        guard let old = stream else { return }
        stream = nil
        Task { try? await old.stopCapture() }
    }
}

private final class CameraFrames: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate, @unchecked Sendable {
    private let queue = DispatchQueue(label: "app.souldock.camera")
    private let session = AVCaptureSession()
    let store = FrameStore(screen: false)
    func start() async throws {
        try await withCheckedThrowingContinuation { (c: CheckedContinuation<Void, Error>) in
            queue.async { [self] in
                do {
                    guard let device = AVCaptureDevice.default(for: .video) else { throw DockError("没有可用摄像头。") }
                    let input = try AVCaptureDeviceInput(device: device)
                    let output = AVCaptureVideoDataOutput()
                    output.alwaysDiscardsLateVideoFrames = true
                    output.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
                    output.setSampleBufferDelegate(self, queue: queue)
                    guard session.canAddInput(input) else { throw DockError("当前摄像头无法使用。") }
                    if session.canSetSessionPreset(.hd1280x720) { session.sessionPreset = .hd1280x720 }
                    session.addInput(input)
                    guard session.canAddOutput(output) else { throw DockError("无法读取相机输出。") }
                    session.addOutput(output)
                    session.startRunning()
                    guard session.isRunning else { throw DockError("无法启动相机。请检查其他应用是否正在占用摄像头。") }
                    c.resume()
                } catch { c.resume(throwing: DockError("摄像头启动失败。请检查相机权限、占用和连接。")) }
            }
        }
    }
    func captureOutput(
        _ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection
    ) {
        if let frame = sampleBuffer.imageBuffer { store.put(frame) }
    }
    func stop() {
        store.invalidate()
        queue.async { [self] in
            if session.isRunning { session.stopRunning() }
            for output in session.outputs { session.removeOutput(output) }
            for input in session.inputs { session.removeInput(input) }
        }
    }
}

@MainActor final class VisualSource: NSObject, SCContentSharingPickerObserver {
    private let picker = SCContentSharingPicker.shared
    private var pending: CheckedContinuation<SCContentFilter?, Error>?
    private var screen: WindowStream?
    private var camera: CameraFrames?
    private var tickets = [String: UUID]()
    #if SOULDOCK_TEST
    var fixture: String?
    var secondFixture: String?
    var testWindow: SCContentFilter?
    #endif
    private func choose() async throws -> SCContentFilter? {
        try await withCheckedThrowingContinuation { (c: CheckedContinuation<SCContentFilter?, Error>) in
            pending = c
            var config = SCContentSharingPickerConfiguration()
            config.allowedPickerModes = [.singleWindow, .singleDisplay]
            if let bundle = Bundle.main.bundleIdentifier { config.excludedBundleIDs = [bundle] }
            config.allowsChangingSelectedContent = false
            picker.defaultConfiguration = config
            picker.add(self)
            picker.isActive = true
            NSApp.activate(ignoringOtherApps: true)
            picker.present()
        }
    }

    func start(_ kind: String) async throws -> Payload? {
        guard ["window", "camera"].contains(kind) else { throw DockError("未知画面来源。") }
        end(kind)
        let ticket = UUID()
        tickets[kind] = ticket
        do {
            #if SOULDOCK_TEST
            if kind == "window", let testWindow {
                let screen = WindowStream()
                self.screen = screen
                try await screen.start(testWindow)
            } else if let fixture {
                return ["image": kind == "camera" ? secondFixture ?? fixture : fixture, "seq": 1]
            } else {
                throw DockError("测试构建只采集指定的测试窗口。")
            }
            #else
            if kind == "window" {
                let selection = try await choose()
                guard let selection, tickets[kind] == ticket else {
                    if tickets[kind] == ticket { end(kind) }
                    return nil
                }
                let screen = WindowStream()
                self.screen = screen
                try await screen.start(selection)
            } else {
                guard await AVCaptureDevice.requestAccess(for: .video) else { throw DockError("未获准使用摄像头，请打开相机权限。") }
                guard tickets[kind] == ticket else { return nil }
                let camera = CameraFrames()
                self.camera = camera
                try await camera.start()
            }
            #endif
            for _ in 0..<98 {
                guard tickets[kind] == ticket else { return nil }
                if store(kind)?.available == true { return try await frame(kind: kind, preview: true) }
                try await Task.sleep(for: .milliseconds(85))
            }
            throw DockError("未收到第一帧，请检查设备、共享窗口和权限。")
        } catch {
            guard tickets[kind] == ticket else { return nil }
            end(kind)
            throw error
        }
    }
    private func store(_ kind: String) -> FrameStore? { kind == "window" ? screen?.store : camera?.store }
    func frame(kind: String, preview: Bool = false, after: Int = -1) async throws -> Payload {
        guard let token = tickets[kind] else { throw DockError("画面已经关闭。") }
        #if SOULDOCK_TEST
        if let fixture, !(kind == "window" && testWindow != nil) {
            if preview && after == 1 { return ["seq": 1] }
            return ["image": kind == "camera" ? secondFixture ?? fixture : fixture, "seq": 1]
        }
        #endif
        guard let source = store(kind) else { throw DockError("请重新选择画面来源。") }
        let result = try await source.jpeg(preview: preview, after: after)
        guard tickets[kind] == token else { throw DockError("画面已停止。") }
        return result
    }
    func end(_ kind: String = "") {
        if kind == "" || kind == "window" {
            tickets.removeValue(forKey: "window")
            if pending != nil { finishChoice(.success(nil)) }
            if screen != nil {
                screen?.stop()
                screen = nil
                picker.isActive = false
            }
        }
        if kind == "" || kind == "camera" {
            tickets.removeValue(forKey: "camera")
            camera?.stop()
            camera = nil
        }
    }
    private func finishChoice(_ result: Result<SCContentFilter?, Error>) {
        guard let c = pending else { return }
        pending = nil
        picker.remove(self)
        if (try? result.get()) == nil { picker.isActive = false }
        c.resume(with: result)
    }
    nonisolated func contentSharingPicker(_ picker: SCContentSharingPicker, didCancelFor stream: SCStream?) {
        Task { @MainActor in finishChoice(.success(nil)) }
    }
    nonisolated func contentSharingPicker(
        _ picker: SCContentSharingPicker, didUpdateWith filter: SCContentFilter, for stream: SCStream?
    ) {
        Task { @MainActor in finishChoice(.success(filter)) }
    }
    nonisolated func contentSharingPickerStartDidFailWithError(_ error: Error) {
        Task { @MainActor in finishChoice(.failure(DockError("无法打开共享选择器。请退出其他共享后重试。"))) }
    }
}

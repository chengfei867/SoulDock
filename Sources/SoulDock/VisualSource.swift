import AVFoundation
import AppKit
import CoreImage
import ScreenCaptureKit
import SoulCore

// The only retained video data is the most recent camera sample, in RAM.
// ScreenCaptureKit is asked for a still at preview and at each spoken turn.
@MainActor
final class VisualSource: NSObject, SCContentSharingPickerObserver {
    private let picker = SCContentSharingPicker.shared
    private var pending: CheckedContinuation<SCContentFilter?, Error>?
    private var source: SCContentFilter?
    private var camera: CameraFrames?
    private var generation = UUID()
    #if SOULDOCK_TEST
    var fixture: String?
    #endif

    func start(_ kind: String) async throws -> String? {
        end()
        let id = generation
        #if SOULDOCK_TEST
        if let fixture { return fixture }
        #endif
        do {
            if kind == "window" {
                let result = try await withCheckedThrowingContinuation {
                    (c: CheckedContinuation<SCContentFilter?, Error>) in
                    pending = c
                    var config = SCContentSharingPickerConfiguration()
                    config.allowedPickerModes = [.singleWindow]
                    if let bundle = Bundle.main.bundleIdentifier { config.excludedBundleIDs = [bundle] }
                    config.allowsChangingSelectedContent = false
                    picker.defaultConfiguration = config
                    picker.add(self)
                    picker.isActive = true
                    picker.present()
                }
                guard generation == id, let result else { return nil }
                source = result
            } else if kind == "camera" {
                guard await AVCaptureDevice.requestAccess(for: .video) else { throw DockError("请在系统设置中允许访问相机。") }
                guard generation == id else { return nil }
                let camera = CameraFrames()
                self.camera = camera
                try await camera.start()
                for _ in 0..<70 {
                    guard generation == id else { return nil }
                    if camera.hasImage { break }
                    try await Task.sleep(for: .milliseconds(80))
                }
            } else {
                throw DockError("请选择画面来源。")
            }
            let preview = try await frame()
            return id == generation ? preview : nil
        } catch {
            if generation == id { end() }
            throw error
        }
    }

    func frame() async throws -> String {
        #if SOULDOCK_TEST
        if let fixture { return fixture }
        #endif
        let id = generation
        let image: CGImage
        if let source {
            let size = source.contentRect.size
            guard size.width > 0 && size.height > 0 else { throw DockError("共享的窗口已关闭，请重新选择。") }
            let scale = min(2.0, 1440 / max(size.width, size.height))
            let config = SCStreamConfiguration()
            config.width = max(16, Int(size.width * scale))
            config.height = max(16, Int(size.height * scale))
            config.showsCursor = false
            config.capturesAudio = false
            image = try await SCScreenshotManager.captureImage(contentFilter: source, configuration: config)
        } else if let camera, let captured = camera.snapshot() {
            image = captured
        } else {
            throw DockError("未能取得画面，通话已停止。")
        }
        guard id == generation,
            let data = NSBitmapImageRep(cgImage: image).representation(
                using: .jpeg, properties: [.compressionFactor: 0.79])
        else {
            throw DockError("画面已停止。")
        }
        return data.base64EncodedString()
    }

    func end() {
        generation = UUID()
        if pending != nil { finishChoice(.success(nil)) }
        if source != nil { picker.isActive = false }
        source = nil
        camera?.stop()
        camera = nil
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
        Task { @MainActor in finishChoice(.failure(DockError("无法打开窗口选择器。"))) }
    }
}

private final class CameraFrames: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate, @unchecked Sendable {
    private let queue = DispatchQueue(label: "app.souldock.camera")
    private let session = AVCaptureSession()
    private let lock = NSLock()
    private var latest: CVPixelBuffer?
    private var updated = Date.distantPast
    private let context = CIContext()
    var hasImage: Bool { lock.withLock { latest != nil } }

    func start() async throws {
        try await withCheckedThrowingContinuation { (c: CheckedContinuation<Void, Error>) in
            queue.async { [self] in
                do {
                    let output = AVCaptureVideoDataOutput()
                    output.alwaysDiscardsLateVideoFrames = true
                    output.setSampleBufferDelegate(self, queue: queue)
                    guard let device = AVCaptureDevice.default(for: .video) else { throw DockError("找不到摄像头。") }
                    let input = try AVCaptureDeviceInput(device: device)
                    guard session.canAddInput(input), session.canAddOutput(output) else {
                        throw DockError("相机暂不可用。")
                    }
                    if session.canSetSessionPreset(.hd1280x720) { session.sessionPreset = .hd1280x720 }
                    session.addInput(input)
                    session.addOutput(output)
                    session.startRunning()
                    c.resume()
                } catch { c.resume(throwing: error) }
            }
        }
    }
    func captureOutput(
        _ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection
    ) {
        guard let buffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
        lock.withLock {
            latest = buffer
            updated = Date()
        }
    }
    func snapshot() -> CGImage? {
        guard let buffer = lock.withLock({ updated.timeIntervalSinceNow > -2 ? latest : nil }) else { return nil }
        let img = CIImage(cvPixelBuffer: buffer)
        return context.createCGImage(img, from: img.extent)
    }
    func stop() {
        queue.async { [self] in
            session.stopRunning()
            lock.withLock { latest = nil }
        }
    }
}

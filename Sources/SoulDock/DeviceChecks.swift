#if SOULDOCK_TEST
import AppKit
import Foundation
import ScreenCaptureKit
import AVFoundation
import SoulCore

private final class TestField: NSView {
    var swatch = NSColor.red
    override func draw(_ dirtyRect: NSRect) {
        swatch.setFill()
        bounds.fill()
    }
}

extension Desktop {
    /// Regression check for the production input converter. Only a supplied
    /// test clip is used, never the Mac's physical microphone.
    func audioFixture(_ file: URL) throws -> Data {
        let source = try AVAudioFile(forReading: file)
        let capture = try Microphone(format: source.processingFormat)
        guard let buffer = AVAudioPCMBuffer(pcmFormat: source.processingFormat, frameCapacity: 1024) else {
            throw DockError("No PCM buffer")
        }
        while source.framePosition < source.length {
            try source.read(into: buffer)
            if buffer.frameLength == 0 { break }
            capture.ingest(buffer)
        }
        let measured = capture.state
        guard measured.voiced, !measured.broken, let data = capture.wav(manual: false), data.count > 8000,
            data.prefix(4) == Data("RIFF".utf8)
        else { throw DockError("Invalid 16 kHz conversion") }
        capture.reset()
        guard capture.wav(manual: true) == nil else { throw DockError("Input reset failed") }
        trace(
            "PASS PCM \(Int(source.processingFormat.sampleRate)) Hz x \(source.processingFormat.channelCount) to 16000 Hz mono, \(data.count) bytes, voice gate and reset"
        )
        return data
    }

    /// Obtain a filter for an exact self-owned test window only. Never
    /// enumerate any other running application's windows in tests.
    @available(macOS 14.4, *)
    func checkWindowStream() async throws {
        let test = NSPanel(
            contentRect: NSRect(x: 64, y: 65, width: 420, height: 268),
            styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        test.hasShadow = false
        test.isReleasedWhenClosed = false
        test.title = "SoulDock capture test"
        let field = TestField(frame: test.contentView!.bounds)
        test.contentView = field
        field.needsDisplay = true
        test.backgroundColor = NSColor.red
        test.orderBack(nil)
        defer {
            test.orderOut(nil)
            bridge.visual.end()
            bridge.visual.testWindow = nil
        }
        try await Task.sleep(for: .milliseconds(400))
        let current = try await SCShareableContent.currentProcess
        guard let sample = current.windows.first(where: { Int($0.windowID) == test.windowNumber }) else {
            throw DockError("Own test window unavailable")
        }
        bridge.visual.testWindow = SCContentFilter(desktopIndependentWindow: sample)
        guard let initial = try await bridge.visual.start("window"), let seq = initial["seq"] as? Int else {
            throw DockError("No first preview")
        }
        func center(_ packet: Payload) -> NSColor? {
            guard let text = packet["image"] as? String, let data = Data(base64Encoded: text),
                let bitmap = NSBitmapImageRep(data: data)
            else { return nil }
            return bitmap.colorAt(x: bitmap.pixelsWide / 2, y: bitmap.pixelsHigh / 2)?.usingColorSpace(.sRGB)
        }
        guard let red = center(initial), red.redComponent > 0.7, red.greenComponent < 0.4 else {
            throw DockError("Wrong first frame")
        }
        field.swatch = NSColor(srgbRed: 0.05, green: 0.95, blue: 0.12, alpha: 1)
        field.needsDisplay = true
        field.display()
        test.backgroundColor = field.swatch
        test.display()
        var changed = false
        for step in 0..<48 {
            try await Task.sleep(for: .milliseconds(110))
            let current = try await bridge.visual.frame(kind: "window")
            if step % 10 == 0, let testColor = center(current) {
                trace(
                    "screen sample seq=\(current["seq"] ?? -1) red=\(testColor.redComponent) green=\(testColor.greenComponent)"
                )
            }
            if let n = current["seq"] as? Int, n > seq, let green = center(current), green.greenComponent > 0.70,
                green.greenComponent > green.redComponent + 0.30, green.greenComponent > red.greenComponent + 0.25
            {
                changed = true
                break
            }
        }
        guard changed else { throw DockError("Shared preview was stale") }
        bridge.visual.end()
        if (try? await bridge.visual.frame(kind: "window")) != nil {
            throw DockError("Frame retained after hang-up")
        }
        trace("PASS ScreenCaptureKit: own window red → green, stop invalidates frames")
    }
}
#endif

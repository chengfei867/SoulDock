import AVFoundation
import Foundation
import SoulCore

/// Retain a bounded, mono, 16 kHz clip in memory. Convert the actual device
/// format (often stereo 48 kHz) once on the audio callback, without disk I/O.
final class Microphone: @unchecked Sendable {
    private let lock = NSLock()
    private var pcm = [Int16]()
    private var loudness = -96.0
    private var lastActive = 0
    private var firstActive = -1
    private var activity = 0
    private var floorDB = -67.0
    private var thresholdDB = -50.0
    private var bufferCount = 0
    private var failure = false
    private let outFormat: AVAudioFormat
    private let converter: AVAudioConverter

    init(format: AVAudioFormat) throws {
        guard format.sampleRate > 0, format.channelCount > 0,
            let dst = AVAudioFormat(
                commonFormat: .pcmFormatInt16, sampleRate: 16000, channels: 1, interleaved: false),
            let converter = AVAudioConverter(from: format, to: dst)
        else { throw DockError("无法读取输入格式，请在「系统设置 → 声音 → 输入」中选择麦克风。") }
        outFormat = dst
        self.converter = converter
        pcm.reserveCapacity(960_000)
    }

    func ingest(_ buffer: AVAudioPCMBuffer) {
        let size = AVAudioFrameCount(ceil(Double(buffer.frameLength) * 16000 / buffer.format.sampleRate) + 128)
        guard let dst = AVAudioPCMBuffer(pcmFormat: outFormat, frameCapacity: size) else { return }
        var used = false
        var err: NSError?
        let result = converter.convert(to: dst, error: &err) { _, status in
            if used {
                status.pointee = .noDataNow
                return nil
            }
            used = true
            status.pointee = .haveData
            return buffer
        }
        if result == .error || err != nil {
            lock.withLock { failure = true }
            return
        }
        guard let raw = dst.int16ChannelData?[0] else { return }
        let frames = Int(dst.frameLength)
        if frames == 0 { return }
        let samples = UnsafeBufferPointer(start: raw, count: frames)
        let energy = samples.reduce(0.0) { $0 + Double($1) * Double($1) }
        let db = max(-96.0, 10 * log10(max(1, energy / Double(frames)) / (32768 * 32768)))
        lock.withLock {
            guard pcm.count < 960_000 else { return }
            bufferCount += 1
            let offset = pcm.count
            pcm.append(contentsOf: samples)
            if db < floorDB + 9 { floorDB = 0.9 * floorDB + 0.1 * db }
            thresholdDB = min(-35, max(-55, floorDB + 11))
            loudness = max(db, loudness - 6)
            if db > thresholdDB {
                activity += frames
                if firstActive < 0 { firstActive = offset }
                lastActive = pcm.count
            }
        }
    }

    struct State {
        var seconds: Double
        var level: Double
        var silence: Double
        var voiced: Bool
        var broken: Bool
    }
    var state: State {
        lock.withLock {
            State(
                seconds: Double(pcm.count) / 16000,
                level: min(1, max(0, (loudness + 67) / 51)),
                silence: Double(pcm.count - lastActive) / 16000,
                voiced: activity >= 1_760, broken: failure)
        }
    }
    func wav(manual: Bool) -> Data? {
        lock.withLock {
            guard !pcm.isEmpty, activity >= 1_200 || (manual && loudness > -78) else { return nil }
            let low = max(0, firstActive - 6_400)
            let high = lastActive > 0 ? min(pcm.count, lastActive + 6_400) : pcm.count
            guard high > low else { return nil }
            var output = Data()
            func word<T: FixedWidthInteger>(_ value: T) {
                var x = value.littleEndian
                withUnsafeBytes(of: &x) { output.append(contentsOf: $0) }
            }
            let bytes = UInt32((high - low) * 2)
            output.append(contentsOf: "RIFF".utf8)
            word(36 + bytes)
            output.append(contentsOf: "WAVEfmt ".utf8)
            word(UInt32(16))
            word(UInt16(1))
            word(UInt16(1))
            word(UInt32(16000))
            word(UInt32(32000))
            word(UInt16(2))
            word(UInt16(16))
            output.append(contentsOf: "data".utf8)
            word(bytes)
            pcm[low..<high].withUnsafeBytes { output.append(contentsOf: $0) }
            return output
        }
    }
    func reset() {
        lock.withLock {
            pcm.removeAll(keepingCapacity: true)
            firstActive = -1
            lastActive = 0
            activity = 0
            loudness = -96
        }
    }
}

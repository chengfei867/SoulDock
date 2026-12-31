import AVFoundation
import AppKit
import SoulCore

/// A single generation at a time. The helper writes length-prefixed PCM WAV
/// segments. Speech can start before the last sentence has been synthesized.
@MainActor final class LocalSpeech: NSObject, AVAudioPlayerDelegate {
    private var process: Process?
    private var queue = [Data]()
    private var active: AVAudioPlayer?
    private var meter: Timer?
    private var id = UUID()
    private var producerFinished = false
    private var started = false
    var event: (Payload) -> Void = { _ in }
    var done: (String?) -> Void = { _ in }
    #if SOULDOCK_TEST
    var testFrames = 0
    #endif

    static var root: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("SoulDock/Speech", isDirectory: true)
    }
    static var available: Bool {
        let fm = FileManager.default
        return fm.isExecutableFile(atPath: root.appendingPathComponent("env/bin/python").path)
            && [
                "VERSION", "reference/whale-ref.wav", "reference/dragon-cheer.wav", "vocos.onnx",
                "zipvoice/decoder.int8.onnx", "kokoro/model.int8.onnx",
            ].allSatisfy {
                fm.fileExists(atPath: root.appendingPathComponent($0).path)
            }
    }

    static let choices = [
        ("dragon", "白龙 · 温柔清亮"), ("whale", "大肥鱼 · 俏皮明快"),
        ("mist", "薄雾 · 柔和"), ("luna", "月光 · 清透"), ("copper", "暖橙 · 清晰"),
        ("rain", "听雨 · 舒缓"), ("morning", "晨曦 · 明亮"), ("wave", "潮汐 · 轻快"),
        ("pine", "青松 · 男声"), ("night", "夜空 · 男声"),
    ]
    static var voices: [Payload] {
        guard available else { return [] }
        return choices.map { ["id": "local/" + $0.0, "name": $0.1, "lang": "zh-CN"] }
    }

    func start(text: String, voice: String, rate: Double, pitch: Double, style: String) throws {
        cancel()
        guard Self.available, let script = Bundle.main.url(forResource: "synthesize", withExtension: "py"),
            let choice = Self.choices.first(where: { "local/" + $0.0 == voice })
        else {
            throw DockError("本机声线未安装，请切换系统声线或运行 scripts/install-voices.py。")
        }
        let p = Process()
        let input = Pipe()
        let output = Pipe()
        let token = id
        let job: Payload = [
            "text": String(text.prefix(3500)), "voice": choice.0,
            "speed": rate / 0.48, "pitch": pitch, "style": style,
        ]
        let payload = try JSONSerialization.data(withJSONObject: job)
        p.environment = [
            "PATH": "/usr/bin:/bin", "HOME": NSHomeDirectory(), "PYTHONUTF8": "1",
            "OMP_NUM_THREADS": "4", "OPENBLAS_NUM_THREADS": "1",
        ]
        p.executableURL = Self.root.appendingPathComponent("env/bin/python")
        p.arguments = ["-I", script.path, Self.root.path]
        p.standardInput = input
        p.standardOutput = output
        p.standardError = FileHandle.nullDevice
        try p.run()
        process = p
        #if SOULDOCK_TEST
        print("TTS started \(choice.0), \(text.count) characters")
        fflush(stdout)
        #endif
        event(["type": "rendering", "value": true])
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            do {
                try input.fileHandleForWriting.write(contentsOf: payload)
                try input.fileHandleForWriting.close()
                let pipe = output.fileHandleForReading
                while true {
                    let prefix = pipe.readData(ofLength: 4)
                    if prefix.isEmpty { break }
                    let count = prefix.reduce(0) { ($0 << 8) + Int($1) }
                    guard prefix.count == 4, count >= 44, count < 2_500_000 else { throw DockError("音频格式异常。") }
                    let clip = pipe.readData(ofLength: count)
                    guard clip.count == count else { throw DockError("音频不完整。") }
                    DispatchQueue.main.async { [weak self] in self?.enqueue(clip, for: token) }
                }
                p.waitUntilExit()
                let success = p.terminationStatus == 0
                DispatchQueue.main.async { [weak self] in self?.complete(success, for: token) }
            } catch {
                if p.isRunning { p.terminate() }
                DispatchQueue.main.async { [weak self] in self?.complete(false, for: token) }
            }
        }
        Task { [weak self] in
            try? await Task.sleep(for: .seconds(40))
            guard let self, id == token, !started else { return }
            finish("首次合成超时，请在声音设置切换为系统声线。")
        }
    }

    private func enqueue(_ bytes: Data, for token: UUID) {
        guard id == token else { return }
        queue.append(bytes)
        playNext()
    }
    private func complete(_ success: Bool, for token: UUID) {
        guard id == token else { return }
        process = nil
        if !success || !started {
            finish("本地配音没有完成。可重试，或在通话中切换为系统声音。")
            return
        }
        producerFinished = true
        playNext()
    }
    private func playNext() {
        guard active == nil else { return }
        guard !queue.isEmpty else {
            if producerFinished { finish(nil) }
            return
        }
        do {
            let bytes = queue.removeFirst()
            let player = try AVAudioPlayer(data: bytes)
            if !started { event(["type": "rendering", "value": false]) }
            started = true
            active = player
            #if SOULDOCK_TEST
            testFrames += max(0, (bytes.count - 44) / 2)
            // Run the production playback path to completion, without emitting sound.
            player.volume = 0
            print("TTS clip: \(bytes.count) bytes, \(String(format:"%.2f",player.duration))s")
            fflush(stdout)
            #endif
            player.isMeteringEnabled = true
            player.delegate = self
            player.prepareToPlay()
            guard player.play() else { throw DockError("无法播放声音。") }
            meter?.invalidate()
            meter = Timer.scheduledTimer(withTimeInterval: 0.065, repeats: true) { [weak self] _ in
                Task { @MainActor in
                    guard let self, let current = self.active else { return }
                    current.updateMeters()
                    let level = min(1, max(0, (current.averagePower(forChannel: 0) + 43) / 35))
                    self.event(["type": "outputLevel", "level": Double(level)])
                }
            }
        } catch { finish("扬声器无法播放音频，请检查声音输出设备。") }
    }
    nonisolated func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        Task { @MainActor [weak self] in
            guard let self, self.active === player else { return }
            self.meter?.invalidate()
            self.active = nil
            if flag { self.playNext() } else { self.finish("播放中断，请重试。") }
        }
    }
    nonisolated func audioPlayerDecodeErrorDidOccur(_ player: AVAudioPlayer, error: Error?) {
        Task { @MainActor [weak self] in
            if self?.active === player { self?.finish("解码失败，请尝试其他声线。") }
        }
    }
    private func finish(_ error: String?) {
        #if SOULDOCK_TEST
        print(error == nil ? "TTS complete" : "TTS failed")
        fflush(stdout)
        #endif
        cancel()
        done(error)
    }
    func cancel() {
        id = UUID()
        meter?.invalidate()
        meter = nil
        active?.delegate = nil
        active?.stop()
        active = nil
        if let process, process.isRunning { process.terminate() }
        process = nil
        queue.removeAll()
        started = false
        producerFinished = false
    }
}

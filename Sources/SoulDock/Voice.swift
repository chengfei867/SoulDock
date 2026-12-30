import AVFoundation
import AppKit
import SoulCore
import Speech

typealias Payload = [String: Any]

@MainActor
final class Voice: NSObject, AVSpeechSynthesizerDelegate {
    #if SOULDOCK_TEST
    var testClip: Data?
    var testTurns = 0
    var framesProduced = 0
    #endif
    var emit: (Payload) -> Void = { _ in }
    var speaking: (Bool) -> Void = { _ in }
    private let synth = AVSpeechSynthesizer()
    private var phrase: AVSpeechUtterance?
    private var session = UUID()
    private var engine: AVAudioEngine?
    private var recognizer: SFSpeechRecognizer?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var recognition: SFSpeechRecognitionTask?
    private var recorder: AVAudioRecorder?
    private var timer: Timer?
    private var worker: Process?
    private var lastSpeech: Date?
    private var started = Date()
    private var partial = ""
    private var inCall = false
    private var ending = false
    private var clip: URL?
    private var listening = false

    static var voices: [Payload] {
        AVSpeechSynthesisVoice.speechVoices().map {
            ["id": $0.identifier, "name": $0.name, "lang": $0.language]
        }.sorted { left, right in
            let a = left["lang"] as? String ?? ""
            let b = right["lang"] as? String ?? ""
            if a.hasPrefix("zh") != b.hasPrefix("zh") { return a.hasPrefix("zh") }
            return a < b
        }
    }
    override init() {
        super.init()
        synth.delegate = self
    }
    func speak(text: String, name: String, rate: Double) {
        silence()
        let utterance = AVSpeechUtterance(string: String(text.prefix(3500)))
        utterance.voice = AVSpeechSynthesisVoice(identifier: name) ?? AVSpeechSynthesisVoice(language: "zh-CN")
        utterance.rate = Float(min(0.64, max(0.32, rate)))
        phrase = utterance
        speaking(true)
        #if SOULDOCK_TEST
        // Exercise the real system voice without routing any sound to speakers.
        synth.write(utterance) { [weak self] audio in
            guard let pcm = audio as? AVAudioPCMBuffer else { return }
            let n = Int(pcm.frameLength)
            Task { @MainActor [weak self] in
                guard let self else { return }
                self.framesProduced += n
                if n == 0 && self.phrase === utterance {
                    self.phrase = nil
                    self.speaking(false)
                    self.emit(["type": "speakEnd"])
                }
            }
        }
        #else
        synth.speak(utterance)
        #endif
    }
    func silence() {
        phrase = nil
        synth.stopSpeaking(at: .immediate)
        speaking(false)
    }
    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        Task { @MainActor [weak self] in
            guard let self, phrase === utterance else { return }
            phrase = nil
            speaking(false)
            emit(["type": "speakEnd"])
        }
    }

    func start(kind: String, call: Bool) async throws {
        cancel()
        let id = session
        inCall = call
        #if SOULDOCK_TEST
        // A test build must not open the microphone, even if its fixture is missing.
        guard let clip = testClip else { throw DockError("No test WAV fixture supplied") }
        testTurns += 1
        if testTurns > 1 { return }
        let (worker, start) = try Self.transcribe(clip) { [weak self] text in
            Task { @MainActor in
                guard let self, self.session == id else { return }
                self.finishText(text ?? "")
            }
        }
        self.worker = worker
        start()
        #else
        if kind == "mlx" { try Self.checkMLX() }
        guard await AVCaptureDevice.requestAccess(for: .audio) else {
            throw DockError("请在「隐私与安全性 → 麦克风」允许 SoulDock 使用麦克风。")
        }
        guard session == id else { return }
        if kind != "mlx" {
            let auth = await withCheckedContinuation { cont in
                SFSpeechRecognizer.requestAuthorization { status in cont.resume(returning: status) }
            }
            guard session == id else { return }
            guard auth == .authorized else { throw DockError("请在系统设置中启用语音识别，或切换到 MLX Whisper。") }
        }
        do {
            if kind == "mlx" {
                try startRecorder()
            } else {
                try startNative(locale: kind == "en-US" ? kind : "zh-CN", id: id)
            }
            listening = true
            started = Date()
            timer = Timer.scheduledTimer(withTimeInterval: 0.16, repeats: true) { [weak self] _ in
                Task { @MainActor in self?.tick(id) }
            }
        } catch {
            cancel()
            throw error
        }
        #endif
    }

    private func startNative(locale: String, id: UUID) throws {
        guard let r = SFSpeechRecognizer(locale: Locale(identifier: locale)), r.isAvailable else {
            throw DockError("此语种的系统听写暂不可用，请检查听写设置或选择 MLX Whisper。")
        }
        recognizer = r
        let req = SFSpeechAudioBufferRecognitionRequest()
        request = req
        req.shouldReportPartialResults = true
        req.requiresOnDeviceRecognition = r.supportsOnDeviceRecognition
        req.addsPunctuation = true
        let audio = AVAudioEngine()
        let source = audio.inputNode
        let fmt = source.outputFormat(forBus: 0)
        guard fmt.channelCount > 0, fmt.sampleRate > 0 else { throw DockError("没有可用的麦克风。") }
        source.installTap(onBus: 0, bufferSize: 1024, format: fmt) { buffer, _ in req.append(buffer) }
        engine = audio
        recognition = r.recognitionTask(with: req) { [weak self] result, error in
            let text = result?.bestTranscription.formattedString ?? ""
            let complete = result?.isFinal == true
            Task { @MainActor [weak self] in
                guard let self, session == id else { return }
                if !text.isEmpty && partial != text {
                    lastSpeech = Date()
                    partial = text
                    emit(["type": "speech", "text": text, "final": false])
                }
                if complete || error != nil { finishText(partial) }
            }
        }
        audio.prepare()
        try audio.start()
    }

    private func startRecorder() throws {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(
            UUID().uuidString, isDirectory: true)
        try FileManager.default.createDirectory(
            at: dir, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        let u = dir.appendingPathComponent("turn.wav")
        clip = u
        let r = try AVAudioRecorder(
            url: u,
            settings: [
                AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: 16000.0, AVNumberOfChannelsKey: 1,
                AVLinearPCMBitDepthKey: 16, AVLinearPCMIsBigEndianKey: false, AVLinearPCMIsFloatKey: false,
            ])
        r.isMeteringEnabled = true
        guard r.record() else { throw DockError("无法开始录音，请检查输入设备。") }
        recorder = r
    }

    private func tick(_ id: UUID) {
        guard id == session, !ending else { return }
        recorder?.updateMeters()
        if let recorder, recorder.averagePower(forChannel: 0) > -40 { lastSpeech = Date() }
        let duration = -started.timeIntervalSinceNow
        if duration > 55 || (duration > 13 && lastSpeech == nil)
            || (inCall && -(lastSpeech?.timeIntervalSinceNow ?? 0) > 1.3)
        {
            finish()
        }
    }

    func finish() {
        guard !ending else { return }
        guard listening else {
            cancel()
            emit(["type": "speech", "text": "", "final": true])
            return
        }
        ending = true
        let id = session
        if let recorder, let clip {
            recorder.stop()
            self.recorder = nil
            do {
                let audio = try Data(contentsOf: clip)
                removeClip()
                guard lastSpeech != nil || !inCall else {
                    finishText("")
                    return
                }
                let (process, output) = try Self.transcribe(audio) { [weak self] result in
                    Task { @MainActor in
                        guard let self, self.session == id else { return }
                        self.finishText(result ?? "", error: result == nil ? "本地识别失败，请检查 MLX 安装。" : "")
                    }
                }
                worker = process
                output()
            } catch { finishText("", error: "无法读取本次录音。") }
        } else {
            stopInput()
        }
        Task { [weak self] in
            try? await Task.sleep(for: .seconds(self?.worker == nil ? 1.5 : 45))
            if let self, self.session == id { self.finishText(self.partial) }
        }
    }
    private func stopInput() {
        engine?.stop()
        engine?.inputNode.removeTap(onBus: 0)
        engine = nil
        request?.endAudio()
        request = nil
    }
    private func removeClip() {
        if let clip { try? FileManager.default.removeItem(at: clip.deletingLastPathComponent()) }
        clip = nil
    }
    private func finishText(_ text: String, error: String = "") {
        cancel()
        emit(["type": "speech", "final": true, "text": text, "error": error])
    }
    func cancel() {
        session = UUID()
        timer?.invalidate()
        timer = nil
        stopInput()
        recognition?.cancel()
        recognition = nil
        recognizer = nil
        recorder?.stop()
        recorder = nil
        if worker?.isRunning == true { worker?.terminate() }
        worker = nil
        removeClip()
        partial = ""
        lastSpeech = nil
        ending = false
        listening = false
    }

    private static var voiceHome: URL {
        #if SOULDOCK_TEST
        if let root = ProcessInfo.processInfo.environment["SOULDOCK_TEST_VOICE"] {
            return URL(fileURLWithPath: root)
        }
        #endif
        return FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("SoulDock/Voice")
    }
    static func checkMLX() throws {
        let fm = FileManager.default
        guard fm.isExecutableFile(atPath: voiceHome.appendingPathComponent("env/bin/python").path),
            fm.fileExists(atPath: voiceHome.appendingPathComponent("model/weights.npz").path)
        else { throw DockError("请先运行 scripts/install-voice.sh 安装本地语音识别，或选用系统听写。") }
    }
    static func transcribe(_ audio: Data, done: @escaping @Sendable (String?) -> Void) throws -> (
        Process, () -> Void
    ) {
        try checkMLX()
        guard let script = Bundle.main.url(forResource: "transcribe", withExtension: "py") else {
            throw DockError("缺少识别组件。")
        }
        let p = Process()
        let input = Pipe()
        let output = Pipe()
        p.executableURL = voiceHome.appendingPathComponent("env/bin/python")
        p.arguments = ["-I", script.path, voiceHome.appendingPathComponent("model").path]
        p.environment = [
            "PATH": "/usr/bin:/bin", "HOME": NSHomeDirectory(), "HF_HUB_OFFLINE": "1", "PYTHONUTF8": "1",
        ]
        p.standardInput = input
        p.standardOutput = output
        p.standardError = FileHandle.nullDevice
        p.terminationHandler = { task in
            let data = output.fileHandleForReading.readDataToEndOfFile()
            done(task.terminationStatus == 0 ? String(data: data, encoding: .utf8) : nil)
        }
        try p.run()
        return (
            p,
            {
                DispatchQueue.global(qos: .userInitiated).async {
                    try? input.fileHandleForWriting.write(contentsOf: audio)
                    try? input.fileHandleForWriting.close()
                }
            }
        )
    }
}

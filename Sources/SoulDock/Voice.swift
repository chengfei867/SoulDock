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
    private var micro: Microphone?
    private var mlx = false
    private var gap = 1.1
    private var lastFrames = 0.0
    private var lastData = Date()
    let local = LocalSpeech()
    private var captureID = ""
    private var timer: Timer?
    private var worker: Process?
    private var lastSpeech: Date?
    private var started = Date()
    private var partial = ""
    private var inCall = false
    private var ending = false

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
        local.event = { [weak self] e in self?.emit(e) }
        local.done = { [weak self] message in
            guard let self else { return }
            self.speaking(false)
            self.emit(["type": "speakEnd", "error": message ?? ""])
        }
    }
    func speak(text: String, name: String, rate: Double, pitch: Double, style: String) throws {
        silence()
        if name.hasPrefix("local/") {
            try local.start(text: text, voice: name, rate: rate, pitch: pitch, style: style)
            speaking(true)
            return
        }
        let utterance = AVSpeechUtterance(string: String(text.prefix(3500)))
        utterance.voice = AVSpeechSynthesisVoice(identifier: name) ?? AVSpeechSynthesisVoice(language: "zh-CN")
        let shifts: [String: Double] = ["bright": 0.055, "calm": -0.055, "soft": -0.02]
        let offset: Double = shifts[style] ?? 0.0
        utterance.pitchMultiplier = Float(min(1.35, max(0.7, pitch + offset)))
        utterance.rate = Float(
            min(0.64, max(0.32, rate + (style == "bright" ? 0.02 : (style == "soft" ? -0.04 : 0)))))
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
        local.cancel()
        if synth.isSpeaking { synth.stopSpeaking(at: .immediate) }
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

    nonisolated func speechSynthesizer(
        _ synth: AVSpeechSynthesizer, willSpeakRangeOfSpeechString range: NSRange, utterance: AVSpeechUtterance
    ) {
        Task { @MainActor [weak self] in
            guard let self, self.phrase === utterance else { return }
            self.emit(["type": "outputLevel", "level": 0.44 + Double(range.location % 6) * 0.08])
        }
    }

    func start(kind: String, call: Bool, gap: Double, captureID: String) async throws {
        cancel()
        let id = session
        inCall = call
        self.captureID = captureID
        self.gap = min(2.7, max(0.55, gap))
        mlx = kind == "mlx"
        #if SOULDOCK_TEST
        // A test build must not open the microphone, even if its fixture is missing.
        guard let clip = testClip else { throw DockError("No test WAV fixture supplied") }
        testTurns += 1
        listening = true
        if testTurns > 1 { return }
        emit(["type": "inputLevel", "level": 0.72, "voiced": true, "captureID": captureID])
        let (worker, start) = try Self.transcribe(clip) { [weak self] text in
            Task { @MainActor in
                guard let self, self.session == id else { return }
                self.finishText(text ?? "")
            }
        }
        self.worker = worker
        start()
        #else
        if mlx { try Self.checkMLX() }
        guard AVCaptureDevice.default(for: .audio) != nil else {
            throw DockError("找不到输入设备。请在系统设置的声音中选择麦克风。")
        }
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
                try startInput()
            } else {
                try startNative(locale: kind == "en-US" ? kind : "zh-CN", id: id)
            }
            listening = true
            started = Date()
            lastData = started
            timer = Timer.scheduledTimer(withTimeInterval: 0.085, repeats: true) { [weak self] _ in
                Task { @MainActor in self?.tick(id) }
            }
        } catch {
            cancel()
            throw error
        }
        #endif
    }

    func testInput() async throws {
        cancel()
        let id = session
        #if SOULDOCK_TEST
        emit(["type": "meterCheck", "level": 0.8, "done": true, "ok": true])
        #else
        guard await AVCaptureDevice.requestAccess(for: .audio) else {
            throw DockError("未授权，请点击麦克风权限设置。")
        }
        guard session == id else { return }
        do { try startInput() } catch {
            cancel()
            throw error
        }
        var top = 0.0
        Task { @MainActor [weak self] in
            for _ in 0..<50 {
                try? await Task.sleep(for: .milliseconds(90))
                guard let self, self.session == id, let mic = self.micro else { return }
                let level = mic.state.level
                top = max(top, level)
                self.emit(["type": "meterCheck", "level": level, "done": false])
            }
            guard let self, self.session == id else { return }
            self.cancel()
            self.emit(["type": "meterCheck", "level": top, "done": true, "ok": top > 0.21])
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
        recognition = r.recognitionTask(with: req) { [weak self] result, error in
            let text = result?.bestTranscription.formattedString ?? ""
            let complete = result?.isFinal == true
            Task { @MainActor [weak self] in
                guard let self, session == id else { return }
                if !text.isEmpty && partial != text {
                    lastSpeech = Date()
                    partial = text
                    emit(["type": "speech", "text": text, "final": false, "captureID": captureID])
                }
                if complete || error != nil {
                    if partial.isEmpty && error != nil && !ending && -started.timeIntervalSinceNow < 3 {
                        finishText("", error: "系统听写没有返回文本，请在通话设置选择本机 MLX Whisper。")
                    } else {
                        finishText(partial)
                    }
                }
            }
        }
        try startInput(req)
    }
    private func startInput(_ req: SFSpeechAudioBufferRecognitionRequest? = nil) throws {
        let audio = AVAudioEngine()
        let source = audio.inputNode
        let fmt = source.outputFormat(forBus: 0)
        let capture = try Microphone(format: fmt)
        micro = capture
        source.installTap(onBus: 0, bufferSize: 1024, format: fmt) { buffer, _ in
            capture.ingest(buffer)
            req?.append(buffer)
        }
        engine = audio
        audio.prepare()
        do { try audio.start() } catch {
            throw DockError("无法启动麦克风，请检查系统输入设备或切换音频设备后重试。")
        }
    }

    private func tick(_ id: UUID) {
        guard id == session, !ending, let state = micro?.state else { return }
        if state.seconds != lastFrames {
            lastFrames = state.seconds
            lastData = Date()
        }
        if state.broken || -lastData.timeIntervalSinceNow > 5 {
            finishText("", error: "没有收到麦克风数据。请在系统设置中选择正确的输入设备，再点麦克风重试。")
            return
        }
        emit([
            "type": "inputLevel", "level": state.level, "voiced": state.voiced,
            "seconds": state.seconds, "captureID": captureID,
        ])
        if inCall
            && (mlx
                ? (state.voiced && state.silence > gap)
                : (!partial.isEmpty && -(lastSpeech?.timeIntervalSinceNow ?? 0) > gap))
        {
            finish(manual: false)
        } else if state.seconds > 52 {
            if inCall && mlx && !state.voiced { micro?.reset() } else { finish(manual: false) }
        }
    }

    func finish(manual: Bool = true) {
        guard !ending else { return }
        guard listening else {
            finishText("")
            return
        }
        ending = true
        timer?.invalidate()
        let id = session
        emit(["type": "transcribing", "captureID": captureID])
        stopInput()
        if mlx {
            guard let audio = micro?.wav(manual: manual) else {
                finishText("")
                return
            }
            micro = nil
            do {
                let (p, output) = try Self.transcribe(audio) { [weak self] text in
                    Task { @MainActor in
                        guard let self, self.session == id else { return }
                        self.finishText(text ?? "", error: text == nil ? "本地转写失败，可在通话中切换到系统听写。" : "")
                    }
                }
                worker = p
                output()
            } catch { finishText("", error: "本机语音识别不可用。请切换到系统听写。") }
        }
        Task { [weak self] in
            try? await Task.sleep(for: .seconds(self?.worker == nil ? 2.5 : 45))
            if let self, self.session == id {
                self.finishText(self.partial, error: self.worker == nil ? "" : "本地转写超时，点麦克风重试。")
            }
        }
    }
    private func stopInput() {
        engine?.stop()
        engine?.inputNode.removeTap(onBus: 0)
        engine = nil
        request?.endAudio()
        request = nil
    }
    private func finishText(_ text: String, error: String = "") {
        let selected = captureID
        cancel()
        emit(["type": "speech", "final": true, "text": text, "error": error, "captureID": selected])
    }
    func cancel() {
        session = UUID()
        timer?.invalidate()
        timer = nil
        stopInput()
        recognition?.cancel()
        recognition = nil
        recognizer = nil
        micro = nil
        lastFrames = 0
        if worker?.isRunning == true { worker?.terminate() }
        worker = nil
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

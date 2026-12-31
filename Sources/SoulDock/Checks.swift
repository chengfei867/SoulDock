#if SOULDOCK_TEST
import AppKit
import WebKit
import SoulCore

extension Desktop {
    func trace(_ message: String) {
        print(message)
        fflush(stdout)
    }
    func evaluate(_ script: String, in web: WKWebView, arguments: Payload = [:]) async throws -> Any? {
        try await withCheckedThrowingContinuation { c in
            web.callAsyncJavaScript(script, arguments: arguments, in: nil, in: .page) { result in
                switch result {
                case .success(let value): c.resume(returning: value)
                case .failure(let error): c.resume(throwing: error)
                }
            }
        }
    }
    func waitReady(_ view: WKWebView) async throws {
        for _ in 0..<160 {
            if (try? await evaluate("return document.body?.dataset.ready || ''", in: view)) as? String == "true" {
                return
            }
            try await Task.sleep(for: .milliseconds(120))
        }
        let reason = try? await evaluate(
            "return String(document.querySelector('.fatal p')?.textContent || 'UI timeout')", in: view)
        throw DockError((reason as? String) ?? "UI timeout")
    }
    func snapshot(_ name: String, view: WKWebView) async throws {
        guard let output = ProcessInfo.processInfo.environment["SOULDOCK_TEST_REPORT"] else { return }
        let config = WKSnapshotConfiguration()
        config.afterScreenUpdates = true
        let image = try await view.takeSnapshot(configuration: config)
        guard let data = image.tiffRepresentation,
            let png = NSBitmapImageRep(data: data)?.representation(using: .png, properties: [:])
        else {
            throw DockError("Unable to take window snapshot")
        }
        try png.write(to: URL(fileURLWithPath: output).appendingPathComponent(name + ".png"))
    }
    func runChecks() async {
        var code: Int32 = 0
        do {
            try await waitReady(page)
            trace("PASS macOS WebKit app boot")
            try await snapshot("launch", view: page)
            let env = ProcessInfo.processInfo.environment
            let source = try String(
                contentsOf: Bundle.main.url(forResource: "native", withExtension: "js")!, encoding: .utf8)
            let root = env["SOULDOCK_TEST_BASE"] ?? ""
            let key = root.isEmpty ? "" : (readLine() ?? "")
            let settings: Payload = [
                "base": root, "key": key, "model": env["SOULDOCK_TEST_MODEL"] ?? "",
                "all": env["SOULDOCK_TEST_ALL"] == "1",
            ]
            func check(_ phase: String, _ input: Payload = [:]) async throws {
                let result = try await evaluate(source, in: page, arguments: ["phase": phase, "input": input])
                guard let result = result as? Payload else { throw DockError("Missing check result") }
                if let problem = result["error"] as? String {
                    throw DockError(phase + " · " + String(problem.prefix(250)))
                }
                trace("PASS " + phase + " " + ((result["summary"] as? String) ?? ""))
            }
            if env["SOULDOCK_TEST_WINDOW"] == "1", #available(macOS 14.4, *) {
                try await checkWindowStream()
            }
            try await check("preview")
            if let archive = env["SOULDOCK_TEST_PORTRAITS"] {
                if archive == "online" {
                    try await bridge.community.install()
                } else {
                    try await bridge.community.install(from: URL(fileURLWithPath: archive))
                }
                try await check("reloadPack")
                try await check("personal")
                try await snapshot("personal", view: page)
                try await check("whale")
                try await snapshot("deepseek", view: page)
                try await check("family")
                try await snapshot("families", view: page)
                try await check("returnChat")

            }
            if !root.isEmpty {
                try await check("connect", settings)
                try await check("groups")
                try await snapshot("groups", view: page)
                try await check("returnChat")
                try await check("devices")
                try await snapshot("devices", view: page)
                try await check("returnChat")
                if let guide = env["SOULDOCK_TEST_GUIDE"], let image = env["SOULDOCK_TEST_IMAGE"],
                    let names = env["SOULDOCK_TEST_TARGETS"]
                {
                    let jpeg = try Pictures.encode(Data(contentsOf: URL(fileURLWithPath: image)))
                    for name in names.components(separatedBy: "|") where !name.isEmpty {
                        try await check("assisted", ["image": jpeg, "target": name, "guide": guide])
                    }
                } else if env["SOULDOCK_CALL_ONLY"] != "1" {
                    try await check("portraits", ["withArt": env["SOULDOCK_TEST_PORTRAITS"] != nil])
                    try await check("chat")
                    try await snapshot("chat", view: page)
                    try await check("memory")
                    try await check("pet")
                    guard let petPage else { throw DockError("No panel") }
                    try await waitReady(petPage)
                    try await Task.sleep(for: .milliseconds(420))
                    try await snapshot("pet", view: petPage)
                    guard panel?.isOpaque == false, panel?.isFloatingPanel == true else {
                        throw DockError("Invalid panel")
                    }
                    hidePet()
                    try await check("isolation")
                    if env["SOULDOCK_TEST_ALL"] == "1" { try await check("catalog", settings) }
                    if let image = env["SOULDOCK_TEST_IMAGE"] {
                        let jpeg = try Pictures.encode(Data(contentsOf: URL(fileURLWithPath: image)))
                        try await check("vision", ["image": jpeg])
                    }
                }
                if let fixture = env["SOULDOCK_TEST_WAV"] {
                    bridge.voice.testClip = try audioFixture(URL(fileURLWithPath: fixture))
                    if let image = env["SOULDOCK_TEST_IMAGE"] {
                        bridge.visual.fixture = try Pictures.encode(Data(contentsOf: URL(fileURLWithPath: image)))
                    }
                    if let second = env["SOULDOCK_TEST_CAMERA"] {
                        bridge.visual.secondFixture = try Pictures.encode(
                            Data(contentsOf: URL(fileURLWithPath: second)))
                    }
                    try await check(
                        "call",
                        ["visual": bridge.visual.fixture != nil, "dual": bridge.visual.secondFixture != nil])
                    try await snapshot("voice-room", view: page)
                    try await check("hangup")
                    if bridge.visual.secondFixture != nil {
                        try await check("twoFrames")
                        try await snapshot("dual-sources", view: page)
                        try await check("finishPreview")
                    }
                    let nframes = bridge.voice.framesProduced + bridge.voice.local.testFrames
                    guard nframes > 0, bridge.voice.testTurns == 2 else {
                        throw DockError("System speech output or conversation loop failed.")
                    }
                    trace(
                        "PASS TTS (silent sink), \(nframes) frames and automatic re-arm")
                }
                try await check("disconnect")
            }
        } catch {
            if let page {
                let js =
                    "return JSON.stringify({phase:document.querySelector('#call-phase')?.textContent,active:!!document.querySelector('.recording'),failed:!!document.querySelector('.theirs .failed'),pending:!!document.querySelector('.ponder'),audio:!!document.querySelector('.speaking'),caption:document.querySelector('.caption:last-child span')?.textContent?.length,note:document.querySelector('#call-note span')?.textContent?.slice(0,120)})"
                if let status = try? await evaluate(js, in: page) as? String { trace("Diagnostic " + status) }
                try? await snapshot("failed", view: page)
            }
            if let e = error as? DockError {
                trace("FAIL " + e.message)
            } else {
                trace("FAIL " + (error as NSError).domain + " " + String((error as NSError).code))
            }
            code = 1
        }
        bridge.voice.cancel()
        bridge.voice.silence()
        try? FileManager.default.removeItem(at: testFolder)
        trace(code == 0 ? "ALL NATIVE CHECKS PASSED" : "NATIVE CHECKS FAILED")
        exit(code)
    }
}
#endif

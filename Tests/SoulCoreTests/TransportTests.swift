import Foundation
import SoulCore

@main struct CoreChecks {
    static func main() async throws {
        if CommandLine.arguments.dropFirst().first == "--live" {
            try await GatewayChecks.run()
            return
        }
        let tests = Self()
        try tests.testOnlySafeURLs()
        try tests.testInventory()
        try tests.testFamilies()
        try tests.testSerializers()
        try tests.testVisibleOutputOnly()
        try tests.testStorage()
        #if DEBUG
        if CommandLine.arguments.contains("--keychain") { try Library.checkTemporaryKeychainItem() }
        #endif
        print("CoreChecks: all assertions passed")
    }
    func testOnlySafeURLs() throws {
        for bad in [
            "http://example.com", "https://sample.test?a=b", "https://x@sample.test", "https://example.com/../x",
            "file:///etc", "https://example.com/a#key",
        ] {
            checkRejected { _ = try Endpoint(bad) }
        }
        checkEqual(
            try Endpoint("http://127.0.0.1:11434/v1/chat/completions/").base.absoluteString,
            "http://127.0.0.1:11434/v1")
        checkEqual(try Endpoint("https://example.com/models").base.absoluteString, "https://example.com/v1")
    }
    func testInventory() throws {
        let json = #"{"data":[{"id":"Kimi Sample"},{"id":"Kimi Sample"},{"id":"model/coder"},{"id":""}]}"#
        checkEqual(try Responses.modelIDs(Data(json.utf8)), ["Kimi Sample", "model/coder"])
        checkEqual(
            try Responses.modelIDs(Data(#"{"models":[{"name":"models/gemini-test"}]}"#.utf8)),
            ["models/gemini-test"])
    }
    func testFamilies() throws {
        let ep = try Endpoint("https://example.test")
        for m in ["Opus Example", "claude-4", "anthropic/claude-sonnet", "Haiku"] {
            checkEqual(ep.dialect(for: m), .messages)
        }
        checkEqual(ep.dialect(for: "minimax"), .chat)
        checkEqual(try Endpoint("https://example.test", mode: .responses).dialect(for: "Opus"), .responses)
    }
    func testSerializers() throws {
        for dialect in Dialect.allCases {
            let ep = try Endpoint("https://example.test", mode: dialect)
            let turn = Turn(
                model: "test-model", instructions: "S", prompt: "P", history: [Line("assistant", "hello")],
                jpeg: Data([255, 216, 255, 217]))
            let req = try ep.completion(turn, key: "example")
            let json = String(decoding: req.httpBody!, as: UTF8.self)
            precondition(json.contains("hello"))
            precondition(!json.contains("example"))
            checkEqual(req.url?.host, "example.test")
            switch dialect {
            case .messages:
                precondition(json.contains("base64"))
                checkEqual(req.value(forHTTPHeaderField: "x-api-key"), "example")
            case .responses:
                precondition(json.contains("input_image"))
                precondition(json.contains(#""store":false"#))
            case .gemini:
                precondition(json.contains("inlineData"))
                precondition(req.url!.absoluteString.hasSuffix(":streamGenerateContent?alt=sse"))
            default: precondition(json.contains("image_url"))
            }
        }
    }
    func testVisibleOutputOnly() throws {
        for raw in [
            #"{"choices":[{"delta":{"content":"ok","reasoning_content":"hidden"}}]}"#,
            #"{"type":"content_block_delta","delta":{"type":"text_delta","text":"ok"}}"#,
            #"{"type":"response.output_text.delta","delta":"ok"}"#,
            #"{"output":[{"type":"reasoning","content":"hidden"},{"type":"message","content":[{"text":"ok"}]}]}"#,
            #"{"candidates":[{"content":{"parts":[{"thought":true,"text":"hidden"},{"text":"ok"}]}}]}"#,
            #"{"content":[{"type":"thinking","text":"hidden"},{"type":"text","text":"ok"}]}"#,
        ] { checkEqual(try Responses.fragment(Data(raw.utf8)), "ok") }
        checkRejected { _ = try Responses.fragment(Data(#"{"error":{"message":"internal"}}"#.utf8)) }
    }
}

// Does not require a full Xcode installation or XCTest.
func checkEqual<T: Equatable>(_ a: T, _ b: T, file: StaticString = #file, line: UInt = #line) {
    precondition(a == b, "Values differ", file: file, line: line)
}
func checkRejected(file: StaticString = #file, line: UInt = #line, _ action: () throws -> Void) {
    do {
        try action()
        fatalError("Should have rejected input", file: file, line: line)
    } catch {}
}

import Foundation
import SoulCore

extension CoreChecks {
    func testStorage() throws {
        let fm = FileManager.default
        let root = fm.temporaryDirectory.appendingPathComponent("souldock-unit-" + UUID().uuidString)
        defer { try? fm.removeItem(at: root) }
        let store = Library(testRoot: root)
        try store.load()
        var first = Connection()
        first.base = "https://example.com/first/v1"
        first.models = ["a", "b"]
        first.model = "a"
        let key = UUID().uuidString
        try store.apply(first, key: key)
        let next = try Endpoint("https://example.com/second/v1")
        checkEqual(store.candidateKey("", for: next, reuse: true), "")
        checkEqual(store.candidateKey("", for: try Endpoint(first.base), reuse: true), key)
        checkEqual(store.candidateKey("", for: try Endpoint(first.base), reuse: false), "")
        let message = Data("hello-souldock-private-message".utf8)
        try store.write(message, model: "a", kind: .conversation)
        try store.write(Data("picture".utf8), model: "a", kind: .artwork)
        checkEqual(try store.read(model: "a", kind: .conversation), message)
        checkEqual(try store.read(model: "b", kind: .conversation), nil)
        for url in try fm.contentsOfDirectory(at: root, includingPropertiesForKeys: nil) {
            let data = try Data(contentsOf: url)
            precondition(data.range(of: Data(key.utf8)) == nil)
            precondition(data.range(of: message) == nil)
        }
        let reboot = Library(testRoot: root)
        try reboot.load()
        checkEqual(reboot.config.needsKey, true)
        checkEqual(reboot.key, "")
        var other = first
        other.base = next.base.absoluteString
        try store.apply(other, key: "")
        checkEqual(try store.read(model: "a", kind: .conversation), nil)
        try store.apply(first, key: key)
        checkEqual(try store.read(model: "a", kind: .conversation), message)
        try store.write(nil, model: "a", kind: .conversation)
        checkEqual(try store.read(model: "a", kind: .conversation), nil)
        try store.disconnect()
        checkEqual(store.key, "")
        checkEqual(store.config.base, "")
    }
}

import CryptoKit
import Foundation
import SoulCore

/// Personal-use stills are optional data. No executable content, prompt files,
/// dependencies, or third-party models are installed from this archive.
struct Community: Sendable {
    struct Index: Codable, Sendable {
        struct Item: Codable, Sendable { let file, sha256: String }
        let revision: String
        let files: [String: Item]
    }

    let root: URL
    private var art: URL { root.appendingPathComponent("Portraits", isDirectory: true) }
    private var disabled: URL { root.appendingPathComponent("use-vector") }
    static let missing = DockError("图集校验失败，已保留原先的形象。")
    static let unavailable = DockError("图集未下载成功，请检查 GitHub 连接。内置形象仍可使用。")

    init(root: URL? = nil) {
        self.root =
            root
            ?? FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("SoulDock", isDirectory: true)
    }

    private func index() throws -> Index {
        guard let url = Bundle.main.url(forResource: "portraits", withExtension: "json") else { throw Self.missing }
        return try JSONDecoder().decode(Index.self, from: Data(contentsOf: url))
    }
    private static func valid(_ data: Data, _ item: Index.Item) -> Bool {
        data.count <= 600_000 && data.starts(with: [0xff, 0xd8])
            && SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined() == item.sha256
    }

    func images() -> [String: String] {
        guard enabled, let index = try? index() else { return [:] }
        var images = [String: String]()
        for (name, item) in index.files {
            let url = art.appendingPathComponent(name + ".jpg")
            guard let bytes = try? Pictures.read(url, limit: 600_000), Self.valid(bytes, item) else { continue }
            images[name] = bytes.base64EncodedString()
        }
        return images
    }
    var installed: Bool {
        FileManager.default.fileExists(atPath: art.appendingPathComponent("SOURCES.md").path)
    }
    var enabled: Bool { installed && !FileManager.default.fileExists(atPath: disabled.path) }
    func enable(_ show: Bool) throws {
        let fm = FileManager.default
        if show {
            if fm.fileExists(atPath: disabled.path) { try fm.removeItem(at: disabled) }
        } else {
            try Data().write(to: disabled, options: .atomic)
        }
    }

    private func archive() async throws -> Data {
        let revision = try index().revision
        let url = URL(string: "https://codeload.github.com/Wulx2050/ai-moe-persona/legacy.zip/\(revision)")!
        let config = URLSessionConfiguration.ephemeral
        config.urlCredentialStorage = nil
        config.httpCookieStorage = nil
        config.urlCache = nil
        config.timeoutIntervalForRequest = 25
        config.timeoutIntervalForResource = 70
        let session = URLSession(configuration: config)
        defer { session.finishTasksAndInvalidate() }
        let (stream, response) = try await session.bytes(from: url)
        guard let http = response as? HTTPURLResponse, http.statusCode == 200, http.url == url,
            http.expectedContentLength < 8_000_000
        else { throw Self.unavailable }
        var bytes = Data()
        for try await byte in stream {
            guard bytes.count < 8_000_000 else {
                stream.task.cancel()
                throw Self.missing
            }
            bytes.append(byte)
        }
        return bytes
    }

    private func extract(_ file: URL, entry: String) throws -> Data {
        let process = Process()
        let pipe = Pipe()
        process.executableURL = URL(fileURLWithPath: "/usr/bin/unzip")
        process.arguments = ["-p", file.path, entry]
        process.standardOutput = pipe
        process.standardError = FileHandle.nullDevice
        process.environment = ["PATH": "/usr/bin:/bin"]
        try process.run()
        var data = Data()
        while let part = try pipe.fileHandleForReading.read(upToCount: 65536), !part.isEmpty {
            guard data.count + part.count <= 600_000 else {
                process.terminate()
                throw Self.missing
            }
            data.append(part)
        }
        process.waitUntilExit()
        guard process.terminationStatus == 0 else { throw Self.missing }
        return data
    }

    func install(from local: URL? = nil) async throws {
        let manifest = try index()
        let fm = FileManager.default
        let dir = fm.temporaryDirectory.appendingPathComponent("sd-" + UUID().uuidString, isDirectory: true)
        try fm.createDirectory(at: dir, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        defer { try? fm.removeItem(at: dir) }
        let file = dir.appendingPathComponent("pictures.zip")
        if let local {
            try Pictures.read(local, limit: 8_000_000).write(to: file)
        } else {
            do { try await archive().write(to: file) } catch { throw Self.unavailable }
        }
        let prefix = "Wulx2050-ai-moe-persona-" + String(manifest.revision.prefix(7)) + "/"
        var validated = [String: Data]()
        for (name, item) in manifest.files {
            let bytes = try extract(file, entry: prefix + item.file)
            guard Self.valid(bytes, item) else { throw Self.missing }
            validated[name] = bytes
        }
        guard let notice = Bundle.main.url(forResource: "PORTRAITS", withExtension: "md") else {
            throw Self.missing
        }
        try fm.createDirectory(at: art, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        for (name, bytes) in validated {
            try bytes.write(to: art.appendingPathComponent(name + ".jpg"), options: .atomic)
        }
        try Data(contentsOf: notice).write(to: art.appendingPathComponent("SOURCES.md"), options: .atomic)
        try enable(true)
    }
}

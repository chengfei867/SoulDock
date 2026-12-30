import CryptoKit
import Foundation
import Security

public func digest(_ string: String) -> String {
    SHA256.hash(data: Data(string.utf8)).map { String(format: "%02x", $0) }.joined()
}

public struct Connection: Codable, Sendable {
    public var base: String = ""
    public var mode: Dialect = .auto
    public var stream = true
    public var model: String = ""
    public var models: [String] = []
    public var rememberKey = false
    public var hasKey = false
    public var needsKey: Bool?
    public init() {}
    public var json: [String: Any] {
        [
            "base": base, "mode": mode.rawValue, "stream": stream, "models": models, "model": model,
            "remember": rememberKey, "hasKey": hasKey, "needsKey": needsKey == true,
        ]
    }
}

private enum Keychain {
    private static func address(_ account: String) -> [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrAccount as String: account,
            kSecAttrService as String: "app.souldock.v1",
        ]
    }
    static func read(_ account: String) throws -> Data? {
        var query = address(account)
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let data = item as? Data else { throw DockError("无法读取钥匙串，请检查系统授权。") }
        return data
    }
    static func put(_ value: Data?, account: String) throws {
        var query = address(account)
        let status: OSStatus
        if let value {
            let update = [kSecValueData as String: value]
            let result = SecItemUpdate(query as CFDictionary, update as CFDictionary)
            if result == errSecItemNotFound {
                query[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
                query[kSecValueData as String] = value
                status = SecItemAdd(query as CFDictionary, nil)
            } else {
                status = result
            }
        } else {
            status = SecItemDelete(query as CFDictionary)
            if status == errSecItemNotFound { return }
        }
        guard status == errSecSuccess else { throw DockError("无法保存到钥匙串，请检查系统授权。") }
    }
}

// The web view gets only opaque model-scoped records. A different origin or API
// path has neither the previous connection's token nor its conversation history.
public final class Library {
    public private(set) var config = Connection()
    public private(set) var key = ""
    private var memoryKey: SymmetricKey?
    private let folder: URL
    private let temporary: Bool
    private let manager = FileManager.default

    public init(testRoot: URL? = nil) {
        temporary = testRoot != nil
        folder =
            testRoot
            ?? FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("SoulDock", isDirectory: true)
        if temporary { memoryKey = SymmetricKey(size: .bits256) }
    }

    public func load() throws {
        try manager.createDirectory(
            at: folder, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
        let path = folder.appendingPathComponent("connection.json")
        if manager.fileExists(atPath: path.path) {
            config = try JSONDecoder().decode(Connection.self, from: Data(contentsOf: path))
            if config.rememberKey && !temporary {
                key =
                    String(data: try Keychain.read("token-" + digest(config.base)) ?? Data(), encoding: .utf8) ?? ""
            }
            config.needsKey = (config.hasKey || config.rememberKey || config.needsKey == true) && key.isEmpty
            config.hasKey = !key.isEmpty
        }
    }

    public func candidateKey(_ typed: String, for endpoint: Endpoint, reuse: Bool) -> String {
        if !typed.isEmpty { return typed }
        return reuse && endpoint.base.absoluteString == config.base ? key : ""
    }

    public func apply(_ connection: Connection, key newKey: String) throws {
        var next = connection
        let base = try Endpoint(next.base, mode: next.mode).base.absoluteString
        next.base = base
        next.hasKey = !newKey.isEmpty
        next.rememberKey = next.hasKey && next.rememberKey && !temporary
        if !temporary {
            if next.rememberKey {
                try Keychain.put(Data(newKey.utf8), account: "token-" + digest(base))
            }
            if config.rememberKey && (config.base != base || !next.rememberKey) {
                try Keychain.put(nil, account: "token-" + digest(config.base))
            }
        }
        try writeConfig(next)
        config = next
        key = newKey
    }

    public func select(model: String) throws {
        try Endpoint.validate(model: model)
        var next = config
        next.model = model
        if !next.models.contains(model) { next.models.append(model) }
        try writeConfig(next)
        config = next
    }

    private func writeConfig(_ connection: Connection) throws {
        let url = folder.appendingPathComponent("connection.json")
        try JSONEncoder().encode(connection).write(to: url, options: .atomic)
        try manager.setAttributes([.posixPermissions: 0o600], ofItemAtPath: url.path)
    }

    public func disconnect() throws {
        if config.rememberKey && !temporary { try Keychain.put(nil, account: "token-" + digest(config.base)) }
        let url = folder.appendingPathComponent("connection.json")
        if manager.fileExists(atPath: url.path) { try manager.removeItem(at: url) }
        config = Connection()
        key = ""
    }

    private func vaultKey(create: Bool) throws -> SymmetricKey {
        if let memoryKey { return memoryKey }
        let name = "memory-v1"
        if let data = try Keychain.read(name), data.count == 32 {
            let result = SymmetricKey(data: data)
            self.memoryKey = result
            return result
        }
        guard create else { throw DockError("找不到本机记忆密钥，已保留原始记录。") }
        let result = SymmetricKey(size: .bits256)
        try Keychain.put(result.withUnsafeBytes { Data($0) }, account: name)
        memoryKey = result
        return result
    }

    public enum Kind: String { case conversation, artwork }
    private func address(model: String, kind: Kind) -> URL {
        let id = digest(config.base + "\u{0}" + model)
        return folder.appendingPathComponent(id + "." + kind.rawValue)
    }
    public func read(model: String, kind: Kind) throws -> Data? {
        let url = address(model: model, kind: kind)
        guard manager.fileExists(atPath: url.path) else { return nil }
        let data = try Data(contentsOf: url)
        let k = try vaultKey(create: false)
        do {
            return try AES.GCM.open(
                AES.GCM.SealedBox(combined: data), using: k, authenticating: Data(url.lastPathComponent.utf8))
        } catch { throw DockError("记录校验失败，已保留原始文件。") }
    }
    public func write(_ data: Data?, model: String, kind: Kind) throws {
        try Endpoint.validate(model: model)
        let url = address(model: model, kind: kind)
        guard let data else {
            if manager.fileExists(atPath: url.path) { try manager.removeItem(at: url) }
            return
        }
        let maxBytes = kind == .conversation ? 10_000_000 : 65_000_000
        guard data.count <= maxBytes else { throw DockError("本地内容太大，无法保存。") }
        let sealed = try AES.GCM.seal(
            data, using: vaultKey(create: true), authenticating: Data(url.lastPathComponent.utf8))
        guard let combined = sealed.combined else { throw DockError("本次无法保存，请稍后重试。") }
        try combined.write(to: url, options: .atomic)
        try manager.setAttributes([.posixPermissions: 0o600], ofItemAtPath: url.path)
    }
}

#if DEBUG
extension Library {
    /// Exercises one random, temporary non-synced test entry. No user tokens are used.
    public static func checkTemporaryKeychainItem() throws {
        let account = "souldock-check-" + UUID().uuidString
        let expected = SymmetricKey(size: .bits256).withUnsafeBytes { Data($0) }
        try Keychain.put(expected, account: account)
        defer { try? Keychain.put(nil, account: account) }
        guard try Keychain.read(account) == expected else { throw DockError("Keychain round trip failed") }
        try Keychain.put(nil, account: account)
        guard try Keychain.read(account) == nil else { throw DockError("Keychain removal failed") }
        print("PASS macOS Keychain write, read, and removal")
    }
}
#endif

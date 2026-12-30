import Foundation

public enum Responses {
    typealias Dict = [String: Any]

    public static func modelIDs(_ data: Data) throws -> [String] {
        guard let root = try JSONSerialization.jsonObject(with: data) as? Dict,
            let list = (root["data"] ?? root["models"]) as? [Any]
        else { throw DockError("此服务没有返回标准模型清单，可手动填写模型 ID。") }
        var seen = Set<String>()
        var models = [String]()
        for item in list.prefix(3000) {
            let row = item as? Dict
            guard let id = item as? String ?? row?["id"] as? String ?? row?["name"] as? String,
                (try? Endpoint.validate(model: id)) != nil, seen.insert(id).inserted
            else { continue }
            models.append(id)
        }
        guard !models.isEmpty else { throw DockError("未找到可用模型。可以手动填写模型 ID。") }
        return models
    }

    // Emit only final-answer content. Thought, tool, usage and provider metadata
    // must not leak into the visible transcript or into speech.
    public static func fragment(_ data: Data) throws -> String {
        guard let root = try JSONSerialization.jsonObject(with: data) as? Dict else {
            throw DockError("模型返回了无法识别的内容。")
        }
        let event = root["type"] as? String ?? ""
        if (root["error"] is Dict) || (root["error"] is String)
            || ["error", "response.failed", "response.incomplete"].contains(event)
        {
            throw DockError("服务未完成生成。请核对模型权限、协议和输出限制。")
        }
        func text(_ parts: Any?) -> String {
            if let s = parts as? String { return s }
            return ((parts as? [Dict]) ?? []).compactMap { block -> String? in
                let kind = (block["type"] as? String) ?? "text"
                guard ["text", "output_text"].contains(kind), block["thought"] as? Bool != true else { return nil }
                return block["text"] as? String
            }.joined()
        }
        if let choice = (root["choices"] as? [Dict])?.first {
            let message = (choice["delta"] ?? choice["message"]) as? Dict
            return text(message?["content"])
        }
        if event == "response.output_text.delta" { return root["delta"] as? String ?? "" }
        if event == "content_block_delta", let delta = root["delta"] as? Dict,
            delta["type"] as? String == "text_delta"
        {
            return delta["text"] as? String ?? ""
        }
        if event == "content_block_start", let block = root["content_block"] as? Dict,
            block["type"] as? String == "text"
        {
            return block["text"] as? String ?? ""
        }
        if let candidate = (root["candidates"] as? [Dict])?.first, let content = candidate["content"] as? Dict {
            return text(content["parts"])
        }
        if let output = root["output"] as? [Dict] {
            return output.filter { $0["type"] as? String == "message" }.map { text($0["content"]) }.joined()
        }
        return text(root["output_text"] ?? root["content"])
    }
}

private final class DirectOnly: NSObject, URLSessionTaskDelegate {
    func urlSession(
        _ session: URLSession, task: URLSessionTask,
        willPerformHTTPRedirection response: HTTPURLResponse,
        newRequest request: URLRequest,
        completionHandler: @escaping (URLRequest?) -> Void
    ) {
        completionHandler(nil)
    }
}

public final class Transport: @unchecked Sendable {
    private let session: URLSession

    public init(configuration: URLSessionConfiguration = .ephemeral) {
        configuration.httpCookieStorage = nil
        configuration.urlCredentialStorage = nil
        configuration.urlCache = nil
        configuration.requestCachePolicy = .reloadIgnoringLocalCacheData
        configuration.timeoutIntervalForResource = 240
        self.session = URLSession(configuration: configuration, delegate: DirectOnly(), delegateQueue: nil)
    }
    deinit { session.invalidateAndCancel() }

    private func checked(_ req: URLRequest) async throws -> (URLSession.AsyncBytes, HTTPURLResponse) {
        let (bytes, response) = try await session.bytes(for: req)
        guard let http = response as? HTTPURLResponse else {
            bytes.task.cancel()
            throw DockError("服务未返回 HTTP 响应。")
        }
        guard (200...299).contains(http.statusCode) else {
            bytes.task.cancel()
            throw DockError.http(http.statusCode)
        }
        return (bytes, http)
    }

    private func read(_ bytes: URLSession.AsyncBytes, maxSize: Int) async throws -> Data {
        var data = Data()
        for try await b in bytes {
            guard data.count < maxSize else {
                bytes.task.cancel()
                throw DockError("服务返回的数据过大。")
            }
            data.append(b)
        }
        return data
    }

    public func list(endpoint: Endpoint, key: String) async throws -> [String] {
        let (bytes, _) = try await checked(endpoint.catalogRequest(key: key))
        return try Responses.modelIDs(try await read(bytes, maxSize: 4_000_000))
    }

    @discardableResult
    public func send(
        _ turn: Turn, endpoint: Endpoint, key: String, stream: Bool = true,
        onText: @escaping @Sendable (String) async -> Void = { _ in }
    ) async throws -> String {
        let request = try endpoint.completion(turn, key: key, stream: stream)
        let (bytes, response) = try await checked(request)
        return try await withTaskCancellationHandler {
            var result = ""
            if response.mimeType == "application/json" || (!stream && response.mimeType != "text/event-stream") {
                let data = try await read(bytes, maxSize: 8_000_000)
                result = try Responses.fragment(data)
                try Task.checkCancellation()
                if !result.isEmpty { await onText(result) }
            } else {
                var total = 0
                for try await line in bytes.lines {
                    try Task.checkCancellation()
                    total += line.utf8.count
                    guard total <= 8_000_000 else {
                        bytes.task.cancel()
                        throw DockError("这次回复过长。")
                    }
                    let data: String
                    if line.hasPrefix("data:") {
                        data = String(line.dropFirst(5)).trimmingCharacters(in: .whitespaces)
                    } else if line.hasPrefix("{") {
                        data = line
                    } else {
                        continue
                    }
                    if data == "[DONE]" { break }
                    if data.isEmpty { continue }
                    let piece = try Responses.fragment(Data(data.utf8))
                    if !piece.isEmpty {
                        guard result.utf8.count + piece.utf8.count <= 512_000 else {
                            bytes.task.cancel()
                            throw DockError("这次回复超过显示上限。")
                        }
                        result += piece
                        await onText(piece)
                    }
                }
            }
            try Task.checkCancellation()
            guard !result.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
                throw DockError("没有收到正文。请确认此模型可用于对话，或在连接设置里换用对应协议。")
            }
            return result
        } onCancel: {
            bytes.task.cancel()
        }
    }

    public static func friendly(_ error: Error) -> String {
        if let local = error as? DockError { return local.message }
        if let url = error as? URLError {
            switch url.code {
            case .timedOut: return "响应超时，请检查网络后重试。"
            case .cancelled: return "已停止。"
            case .serverCertificateUntrusted, .secureConnectionFailed: return "无法验证服务器证书，请检查 HTTPS 配置。"
            default: return "无法连接服务（\(url.code.rawValue)），请核对网络和接口地址。"
            }
        }
        return "操作未完成，请检查服务返回格式和本机权限。"
    }
}

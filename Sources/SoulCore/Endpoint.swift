import Foundation

public struct DockError: LocalizedError, Equatable {
    public let message: String
    public init(_ message: String) { self.message = message }
    public var errorDescription: String? { message }

    public static func http(_ status: Int) -> Self {
        switch status {
        case 300..<400: return Self("接口尝试重定向。为保护密钥，请直接填写目标 API 根地址。")
        case 401, 403: return Self("认证失败（\(status)）。请核对密钥、模型权限和接入方式。")
        case 402: return Self("服务余额不足，请在提供商处核对额度。")
        case 404, 405: return Self("接口未找到（\(status)）。请核对根地址或手动选择协议。")
        case 413: return Self("请求过大。请缩小图片或新建对话。")
        case 429: return Self("请求过于频繁或额度已用完，请稍后再试。")
        case 400, 422: return Self("模型不接受这次请求（\(status)）。请核对协议、图片支持或上下文长度。")
        default: return Self("模型服务暂时不可用（HTTP \(status)）。请稍后重试。")
        }
    }
}

public enum Dialect: String, Codable, CaseIterable, Sendable {
    case auto, chat, responses, messages, gemini

    public func resolve(model: String, host: String) -> Dialect {
        if self != .auto { return self }
        if host == "generativelanguage.googleapis.com" { return .gemini }
        if host == "api.anthropic.com" { return .messages }
        let name = model.lowercased()
        if name.range(of: #"(^|[\s:/_.-])(claude|opus|sonnet|haiku)([\s:/_.0-9-]|$)"#, options: .regularExpression)
            != nil
        {
            return .messages
        }
        return .chat
    }
}

public struct Endpoint: Sendable {
    public let base: URL
    public let mode: Dialect

    public init(_ raw: String, mode: Dialect = .auto) throws {
        let text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty, text.count <= 1024,
            !text.contains(where: { $0.isWhitespace || $0 == "\\" }),
            var parts = URLComponents(string: text),
            let scheme = parts.scheme?.lowercased(),
            let host = parts.host?.lowercased(), !host.isEmpty,
            parts.user == nil, parts.password == nil, parts.query == nil, parts.fragment == nil,
            !parts.path.split(separator: "/").contains(where: { $0 == ".." || $0 == "." }),
            scheme == "https" || (scheme == "http" && ["localhost", "127.0.0.1", "[::1]", "::1"].contains(host))
        else {
            throw DockError("请填 HTTPS API 根地址，本机可用 http://127.0.0.1:11434/v1。不要在地址中包含密钥或查询参数。")
        }
        parts.host = host
        parts.scheme = scheme
        var path = parts.path.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        for action in ["chat/completions", "responses", "models", "messages"] {
            if path == action {
                path = ""
                break
            }
            if path.hasSuffix("/" + action) {
                path.removeLast(action.count + 1)
                break
            }
        }
        if path.isEmpty { path = host == "generativelanguage.googleapis.com" ? "v1beta" : "v1" }
        parts.path = "/" + path
        guard let url = parts.url else { throw DockError("此地址无效。") }
        self.base = url
        self.mode = mode
    }

    public func dialect(for model: String) -> Dialect {
        mode.resolve(model: model, host: base.host ?? "")
    }

    public static func validate(model: String) throws {
        guard !model.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty, model.utf8.count <= 320,
            !model.unicodeScalars.contains(where: CharacterSet.controlCharacters.contains),
            !model.hasPrefix("sk-")
        else { throw DockError("请填写有效的模型 ID，不要在此处填写密钥。") }
    }

    private func request(path: String, key: String, mode: Dialect) throws -> URLRequest {
        var req = URLRequest(url: base.appendingPathComponent(path), timeoutInterval: 100)
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        guard key.utf8.count <= 4096, key.utf8.allSatisfy({ $0 > 32 && $0 < 127 }) else {
            throw DockError("密钥含有无效字符。")
        }
        if !key.isEmpty {
            if mode == .gemini {
                req.setValue(key, forHTTPHeaderField: "x-goog-api-key")
            } else {
                if mode != .messages || base.host != "api.anthropic.com" {
                    req.setValue("Bearer " + key, forHTTPHeaderField: "Authorization")
                }
                if mode == .messages { req.setValue(key, forHTTPHeaderField: "x-api-key") }
            }
        }
        if mode == .messages { req.setValue("2023-06-01", forHTTPHeaderField: "anthropic-version") }
        return req
    }

    public func catalogRequest(key: String) throws -> URLRequest {
        var request = try request(path: "models", key: key, mode: dialect(for: ""))
        request.timeoutInterval = 22
        return request
    }

    public func completion(_ turn: Turn, key: String, stream: Bool = true) throws -> URLRequest {
        try Self.validate(model: turn.model)
        guard turn.prompt.utf8.count <= 180_000, turn.history.count <= 80,
            turn.instructions.utf8.count < 48_000
        else { throw DockError("内容过长，请缩短后重试。") }
        if let jpeg = turn.jpeg, jpeg.count > 6_000_000 || !jpeg.starts(with: [0xff, 0xd8]) {
            throw DockError("无效图片或图片过大。")
        }
        let mode = dialect(for: turn.model)
        let path: String
        var body: [String: Any] = ["model": turn.model, "stream": stream]
        let history = turn.history.filter { ["assistant", "user"].contains($0.role) && !$0.text.isEmpty }
        switch mode {
        case .messages:
            path = "messages"
            body["system"] = turn.instructions
            body["max_tokens"] = turn.maxOutput ?? 4096
            var messages: [[String: Any]] = history.map { ["role": $0.role, "content": $0.text] }
            var blocks: [[String: Any]] = [["type": "text", "text": turn.prompt]]
            if let image = turn.jpeg {
                blocks.insert(
                    [
                        "type": "image",
                        "source": [
                            "type": "base64", "media_type": "image/jpeg", "data": image.base64EncodedString(),
                        ],
                    ], at: 0)
            }
            messages.append(["role": "user", "content": blocks])
            body["messages"] = messages
        case .gemini:
            let id = turn.model.hasPrefix("models/") ? String(turn.model.dropFirst(7)) : turn.model
            guard !id.isEmpty, id != ".", id != "..", !id.contains("/"), !id.contains(":") else {
                throw DockError("请填写 Gemini 模型名称。")
            }
            let action = stream ? "streamGenerateContent" : "generateContent"
            path = "models/\(id):\(action)"
            var contents: [[String: Any]] = history.map {
                ["role": $0.role == "user" ? "user" : "model", "parts": [["text": $0.text]]]
            }
            var parts: [[String: Any]] = [["text": turn.prompt]]
            if let image = turn.jpeg {
                parts.append(["inlineData": ["mimeType": "image/jpeg", "data": image.base64EncodedString()]])
            }
            contents.append(["role": "user", "parts": parts])
            body = ["systemInstruction": ["parts": [["text": turn.instructions]]], "contents": contents]
            if let limit = turn.maxOutput { body["generationConfig"] = ["maxOutputTokens": limit] }
        case .responses, .chat, .auto:
            let responses = mode == .responses
            path = responses ? "responses" : "chat/completions"
            var messages: [[String: Any]] = history.map { ["role": $0.role, "content": $0.text] }
            if responses {
                body["instructions"] = turn.instructions
                body["store"] = false
            } else {
                messages.insert(["role": "system", "content": turn.instructions], at: 0)
            }
            var content: Any = turn.prompt
            if let image = turn.jpeg {
                let data = "data:image/jpeg;base64," + image.base64EncodedString()
                let picture: [String: Any] =
                    responses
                    ? ["type": "input_image", "image_url": data]
                    : ["type": "image_url", "image_url": ["url": data]]
                content = [["type": responses ? "input_text" : "text", "text": turn.prompt], picture]
            }
            messages.append(["role": "user", "content": content])
            body[responses ? "input" : "messages"] = messages
            if let limit = turn.maxOutput { body[responses ? "max_output_tokens" : "max_tokens"] = limit }
        }
        var req = try request(path: path, key: key, mode: mode)
        if stream && mode == .gemini { req.url?.append(queryItems: [URLQueryItem(name: "alt", value: "sse")]) }
        req.httpMethod = "POST"
        req.setValue(
            stream ? "text/event-stream, application/json" : "application/json", forHTTPHeaderField: "Accept")
        req.httpBody = try JSONSerialization.data(withJSONObject: body)
        return req
    }
}

public struct Line: Codable, Sendable {
    public var role: String
    public var text: String
    public init(_ role: String, _ text: String) {
        self.role = role
        self.text = text
    }
}

public struct Turn: Sendable {
    public var model, instructions, prompt: String
    public var history: [Line]
    public var jpeg: Data?
    public var maxOutput: Int?
    public init(
        model: String, instructions: String, prompt: String, history: [Line] = [], jpeg: Data? = nil,
        maxOutput: Int? = nil
    ) {
        self.model = model
        self.instructions = instructions
        self.prompt = prompt
        self.history = history
        self.jpeg = jpeg
        self.maxOutput = maxOutput
    }
}

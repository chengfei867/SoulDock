import Foundation
import SoulCore

enum GatewayChecks {
    // Explicit opt-in. Never put a token in argv or in the output.
    static func run() async throws {
        guard let url = ProcessInfo.processInfo.environment["SOULDOCK_TEST_BASE"],
            let key = readLine(), !key.isEmpty
        else {
            throw DockError("Set SOULDOCK_TEST_BASE and supply a key via standard input.")
        }
        let endpoint = try Endpoint(url)
        let client = Transport()
        let list = try await client.list(endpoint: endpoint, key: key)
        var selection = Array(CommandLine.arguments.dropFirst(2))
        var image: Data?
        if selection.first == "--vision" {
            guard selection.count >= 2 else { throw DockError("Pass the path to a synthetic red-circle JPEG.") }
            image = try Data(contentsOf: URL(fileURLWithPath: selection[1]))
            selection.removeFirst(2)
        }
        let models = selection.isEmpty ? Array(list.prefix(1)) : selection == ["--all"] ? list : selection
        var failed = 0
        for model in models {
            guard list.contains(model) else { throw DockError("Requested model was not found.") }
            let question = image == nil ? "请只回复数字，2 加 3 等于几？" : "只有看到图像时，才用中文说出图中最大的图形是什么颜色、什么形状。回答不超过八个字。"
            let turn = Turn(
                model: model, instructions: "Be concise.", prompt: question, jpeg: image,
                maxOutput: image == nil ? 192 : nil)
            let start = Date()
            do {
                let result = try await client.send(turn, endpoint: endpoint, key: key)
                let ok: Bool
                if image != nil {
                    let text = result.lowercased()
                    ok =
                        (text.contains("红") || text.contains("紅") || text.contains("red"))
                        && (text.contains("圆") || text.contains("圓") || text.contains("circle"))
                } else {
                    ok = result.contains("5") || result.contains("五")
                }
                if !ok { failed += 1 }
                print(
                    "\(model) \(endpoint.dialect(for:model).rawValue) \(ok ? "OK" : "unexpected") \(Int(-start.timeIntervalSinceNow*1000))ms"
                )
            } catch {
                failed += 1
                print("\(model) \(endpoint.dialect(for:model).rawValue) failed \(Transport.friendly(error))")
            }
            fflush(stdout)
        }
        print("\(models.count - failed)/\(models.count) live protocol checks")
        if failed > 0 { exit(1) }
    }
}

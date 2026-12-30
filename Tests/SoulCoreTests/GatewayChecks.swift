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
        let selection = Array(CommandLine.arguments.dropFirst(2))
        let models = selection.isEmpty ? Array(list.prefix(1)) : selection == ["--all"] ? list : selection
        var failed = 0
        for model in models {
            guard list.contains(model) else { throw DockError("Requested model was not found.") }
            let turn = Turn(model: model, instructions: "Be concise.", prompt: "请只回复数字，2 加 3 等于几？", maxOutput: 192)
            let start = Date()
            do {
                let result = try await client.send(turn, endpoint: endpoint, key: key)
                let ok = result.contains("5") || result.contains("五")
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

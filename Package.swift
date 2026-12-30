// swift-tools-version: 5.10
import PackageDescription

let package = Package(
    name: "SoulDock",
    platforms: [.macOS(.v14)],
    products: [.executable(name: "SoulDock", targets: ["SoulDock"])],
    targets: [
        .target(name: "SoulCore"),
        .executableTarget(name: "SoulDock", dependencies: ["SoulCore"]),
        .executableTarget(name: "CoreChecks", dependencies: ["SoulCore"], path: "Tests/SoulCoreTests"),
    ]
)

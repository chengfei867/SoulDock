import AppKit

MainActor.assumeIsolated {
    let app = NSApplication.shared
    let desktop = Desktop()
    app.delegate = desktop
    app.setActivationPolicy(desktop.testing ? .accessory : .regular)
    withExtendedLifetime(desktop) { app.run() }
}

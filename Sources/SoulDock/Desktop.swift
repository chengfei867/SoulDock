import AppKit
import SoulCore
import WebKit

@MainActor
final class Desktop: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate {
    var window: NSWindow!
    var page: WKWebView!
    var panel: NSPanel?
    var petPage: WKWebView?
    let bridge: Bridge
    private let home: URL
    private var menuItem: NSStatusItem?
    private var lastPetOrigin: NSPoint?
    var testing = false

    override init() {
        #if SOULDOCK_TEST
        let temp = FileManager.default.temporaryDirectory.appendingPathComponent(
            "souldock-test-" + UUID().uuidString)
        bridge = Bridge(library: Library(testRoot: temp))
        testing = true
        testFolder = temp
        #else
        bridge = Bridge(library: Library())
        #endif
        home = Bundle.main.resourceURL!.appendingPathComponent("web/index.html")
        super.init()
        bridge.host = self
        #if SOULDOCK_TEST
        bridge.community = Community(root: testFolder)
        #endif
    }

    #if SOULDOCK_TEST
    let testFolder: URL
    #endif

    func applicationDidFinishLaunching(_ notification: Notification) {
        guard FileManager.default.fileExists(atPath: home.path) else {
            fputs("Bundle resources missing. Use npm run build and open dist/SoulDock.app.\n", stderr)
            NSApp.terminate(nil)
            return
        }
        let contentSize = NSRect(x: 0, y: 0, width: 1140, height: 742)
        window = NSWindow(
            contentRect: contentSize,
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered,
            defer: false)
        window.title = "SoulDock"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.isReleasedWhenClosed = false
        window.isMovableByWindowBackground = false
        window.minSize = NSSize(width: 800, height: 570)
        window.backgroundColor = .windowBackgroundColor
        window.appearance = NSAppearance(named: .aqua)
        window.delegate = self
        window.center()
        if !testing { window.setFrameAutosaveName("SoulDockMainWindow") }
        page = newPage(size: window.contentView!.bounds, pet: false)
        window.contentView = page
        if !testing { menus() }
        page.loadFileURL(home, allowingReadAccessTo: home.deletingLastPathComponent())
        if testing {
            // Tests are driven by WKWebView and must not intercept a user's clicks.
            window.ignoresMouseEvents = true
            window.canHide = false
            window.alphaValue = 0.01
            window.collectionBehavior = [.stationary, .ignoresCycle]
            window.orderBack(nil)
        } else {
            show()
        }
        #if SOULDOCK_TEST
        Task { await self.runChecks() }
        #endif
    }

    func newPage(size: NSRect, pet: Bool) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.addScriptMessageHandler(bridge, contentWorld: .page, name: "dock")
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        let web = WKWebView(frame: size, configuration: config)
        web.navigationDelegate = self
        web.autoresizingMask = [.width, .height]
        web.underPageBackgroundColor = pet ? .clear : .white
        web.allowsLinkPreview = false
        if pet { web.setValue(false, forKey: "drawsBackground") }
        return web
    }
    func owns(_ url: URL?) -> Bool {
        guard let url, url.isFileURL else { return false }
        return url.standardizedFileURL.path == home.standardizedFileURL.path
    }
    func webView(
        _ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        let allowed = owns(navigationAction.request.url) && navigationAction.targetFrame?.isMainFrame == true
        decisionHandler(allowed ? .allow : .cancel)
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        if webView === page {
            stopAudio()
            bridge.active?.task.cancel()
        }
        webView.reload()
    }
    func publish(_ event: Payload, pet: Bool = false) {
        let view = pet ? petPage : page
        view?.callAsyncJavaScript(
            "return window.receive?.(event)", arguments: ["event": event], in: nil, in: .page,
            completionHandler: nil)
    }
    func togglePet() -> Bool {
        if panel != nil {
            hidePet()
            return false
        }
        let rect = window.screen?.visibleFrame ?? NSScreen.main?.visibleFrame ?? window.frame
        let start = lastPetOrigin ?? NSPoint(x: rect.maxX - 300, y: rect.minY + 24)
        let frame = NSRect(
            x: max(rect.minX, min(start.x, rect.maxX - 270)), y: max(rect.minY, min(start.y, rect.maxY - 406)),
            width: 270, height: 406)
        let new = NSPanel(
            contentRect: frame, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        new.title = "SoulDock 桌宠"
        new.backgroundColor = .clear
        new.isOpaque = false
        new.hasShadow = false
        new.isFloatingPanel = true
        new.hidesOnDeactivate = false
        new.level = testing ? .normal : .floating
        new.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle]
        new.isReleasedWhenClosed = false
        panel = new
        let web = newPage(size: new.contentView!.bounds, pet: true)
        new.contentView = web
        petPage = web
        web.loadFileURL(home, allowingReadAccessTo: home.deletingLastPathComponent())
        if testing {
            new.ignoresMouseEvents = true
            new.alphaValue = 0.01
            new.canHide = false
            new.orderBack(nil)
        } else {
            new.orderFrontRegardless()
        }
        return true
    }

    func hidePet() {
        guard let panel else { return }
        lastPetOrigin = panel.frame.origin
        panel.orderOut(nil)
        petPage?.configuration.userContentController.removeScriptMessageHandler(
            forName: "dock", contentWorld: .page)
        petPage = nil
        self.panel = nil
        publish(["type": "detached", "value": false])
    }

    @objc func show() {
        if window.isMiniaturized { window.deminiaturize(nil) }
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }
    func stopAudio() {
        #if SOULDOCK_TEST
        trace("Capture suspended by window lifecycle")
        #endif
        bridge.visual.end()
        bridge.voice.cancel()
        bridge.voice.silence()
        publish(["type": "suspend"])
    }
    func windowShouldClose(_ sender: NSWindow) -> Bool {
        stopAudio()
        window.orderOut(nil)
        return false
    }
    func windowDidMiniaturize(_ notification: Notification) { stopAudio() }
    func applicationDidHide(_ notification: Notification) { stopAudio() }
    func applicationWillTerminate(_ notification: Notification) {
        bridge.active?.task.cancel()
        bridge.visual.end()
        bridge.voice.cancel()
        bridge.voice.silence()
    }
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        show()
        return true
    }
    @objc func shortcut(_ sender: NSMenuItem) {
        guard let name = sender.representedObject as? String else { return }
        if name != "pet" { show() }
        publish(["type": "shortcut", "action": name])
    }
    private func menus() {
        let main = NSMenu()
        func addMenu(_ title: String) -> NSMenu {
            let root = main.addItem(withTitle: title, action: nil, keyEquivalent: "")
            let sub = NSMenu(title: title)
            root.submenu = sub
            return sub
        }
        func item(_ menu: NSMenu, _ label: String, _ key: String, _ action: String) {
            let it = menu.addItem(withTitle: label, action: #selector(shortcut(_:)), keyEquivalent: key)
            it.target = self
            it.representedObject = action
        }
        let app = addMenu("SoulDock")
        app.addItem(
            withTitle: "关于 SoulDock", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)),
            keyEquivalent: "")
        item(app, "偏好设置…", ",", "settings")
        app.addItem(.separator())
        app.addItem(withTitle: "隐藏 SoulDock", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        app.addItem(withTitle: "退出 SoulDock", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let session = addMenu("会话")
        item(session, "新建对话", "n", "new")
        item(session, "切换伙伴", "k", "models")
        item(session, "显示或隐藏桌宠", "d", "pet")
        let edit = addMenu("编辑")
        for (label, action, key) in [
            ("撤销", "undo:", "z"), ("重做", "redo:", "Z"), ("剪切", "cut:", "x"), ("复制", "copy:", "c"),
            ("粘贴", "paste:", "v"), ("全选", "selectAll:", "a"),
        ] {
            edit.addItem(withTitle: label, action: Selector(action), keyEquivalent: key)
        }
        let windows = addMenu("窗口")
        windows.addItem(withTitle: "最小化", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windows.addItem(withTitle: "关闭窗口", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        NSApp.windowsMenu = windows
        NSApp.mainMenu = main
        let status = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        status.button?.image = NSImage(systemSymbolName: "sparkles", accessibilityDescription: "SoulDock")
        status.button?.toolTip = "SoulDock"
        let tray = NSMenu()
        tray.addItem(withTitle: "打开 SoulDock", action: #selector(show), keyEquivalent: "").target = self
        item(tray, "显示或隐藏桌宠", "", "pet")
        tray.addItem(.separator())
        tray.addItem(withTitle: "退出", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        status.menu = tray
        menuItem = status
    }
}

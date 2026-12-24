import AppKit
import UniformTypeIdentifiers
import WebKit

/// The Mac shell: a window that shows the bundled page and gives it a place to keep its data.
@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate {
    private static let messageName = "koosh"
    private static let maximumMessageSize = 100 * 1024 * 1024

    private let store: StateStore
    private(set) var window: NSWindow!
    private(set) var webView: WKWebView!

    init(store: StateStore) {
        self.store = store
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        store.prepare()
        makeWindow()
        NSApp.mainMenu = makeMenu()
        Task {
            do {
                webView = try await OfflineWebView.make()
                showPage()
            } catch {
                showAlert("KOOSH? باز نشد", "قفل اینترنت فعال نشد، برای همین برنامه اجرا نمی‌شود.")
                NSApp.terminate(nil)
            }
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    // MARK: - Page

    private func makeWindow() {
        window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1280, height: 860),
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered, defer: false)
        window.title = "KOOSH?"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.minSize = NSSize(width: 560, height: 560)
        window.backgroundColor = NSColor(name: nil) { appearance in
            let isDark = appearance.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua
            return isDark
                ? NSColor(srgbRed: 0.078, green: 0.102, blue: 0.102, alpha: 1)
                : NSColor(srgbRed: 0.961, green: 0.965, blue: 0.965, alpha: 1)
        }
        window.isReleasedWhenClosed = false
        window.center()
        window.setFrameAutosaveName("main")
        window.makeKeyAndOrderFront(nil)
        NSApp.activate()
    }

    private func showPage() {
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.underPageBackgroundColor = .clear
        webView.configuration.userContentController.add(self, name: Self.messageName)
        window.contentView = webView
        loadPage()
    }

    private func loadPage() {
        let content = webView.configuration.userContentController
        content.removeAllUserScripts()
        if let state = store.load() {
            content.addUserScript(
                WKUserScript(
                    source: "window.__KOOSH__ = \(state)", injectionTime: .atDocumentStart,
                    forMainFrameOnly: true))
        }
        let page = Bundle.main.url(forResource: "index", withExtension: "html")!
        webView.loadFileURL(page, allowingReadAccessTo: page)
    }

    private func showAlert(_ title: String, _ detail: String) {
        let alert = NSAlert()
        alert.messageText = title
        alert.informativeText = detail
        alert.runModal()
    }

    private func export(_ data: Data, name: String) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = name
        panel.allowedContentTypes = [.json]
        panel.beginSheetModal(for: window) { response in
            guard response == .OK, let url = panel.url else { return }
            do { try data.write(to: url, options: .atomic) } catch {
                self.showAlert("پشتیبان ذخیره نشد", error.localizedDescription)
            }
        }
    }

    // MARK: - Menu

    @objc private func addStatement() {
        webView?.evaluateJavaScript("document.querySelector('input[type=file]').click()")
    }

    private func makeMenu() -> NSMenu {
        let bar = NSMenu()
        func add(_ title: String, _ items: [NSMenuItem]) {
            let menu = NSMenu(title: title)
            items.forEach(menu.addItem)
            let item = NSMenuItem()
            item.submenu = menu
            bar.addItem(item)
        }
        func item(_ title: String, _ action: Selector, _ key: String = "") -> NSMenuItem {
            NSMenuItem(title: title, action: action, keyEquivalent: key)
        }
        let open = item("صورت‌حساب جدید…", #selector(addStatement), "o")
        open.target = self

        add("KOOSH?", [
            item("درباره‌ی KOOSH?", #selector(NSApplication.orderFrontStandardAboutPanel(_:))),
            .separator(),
            item("پنهان کردن", #selector(NSApplication.hide(_:)), "h"),
            item("خروج", #selector(NSApplication.terminate(_:)), "q"),
        ])
        add("فایل", [open, item("بستن پنجره", #selector(NSWindow.performClose(_:)), "w")])
        add("ویرایش", [
            item("واگرد", Selector(("undo:")), "z"),
            item("بریدن", #selector(NSText.cut(_:)), "x"),
            item("کپی", #selector(NSText.copy(_:)), "c"),
            item("چسباندن", #selector(NSText.paste(_:)), "v"),
            item("انتخاب همه", #selector(NSText.selectAll(_:)), "a"),
        ])
        add("پنجره", [
            item("کوچک کردن", #selector(NSWindow.performMiniaturize(_:)), "m"),
            item("تمام‌صفحه", #selector(NSWindow.toggleFullScreen(_:)), "f"),
        ])
        return bar
    }
}

// MARK: - Messages from the page

extension AppDelegate: WKScriptMessageHandler {
    func userContentController(
        _ controller: WKUserContentController, didReceive message: WKScriptMessage
    ) {
        guard
            message.frameInfo.isMainFrame, message.frameInfo.request.url?.isFileURL == true,
            let body = message.body as? [String: Any],
            let data = (body["data"] as? String)?.data(using: .utf8),
            data.count <= Self.maximumMessageSize, StateStore.isJSONObject(data)
        else { return }

        switch body["type"] as? String {
        case "save":
            do { try store.save(data) } catch { showAlert("داده ذخیره نشد", error.localizedDescription) }
        case "export":
            export(data, name: body["name"] as? String ?? "koosh-backup.json")
        default: break
        }
    }
}

// MARK: - Navigation and file picking

extension AppDelegate: WKNavigationDelegate, WKUIDelegate {
    func webView(
        _ webView: WKWebView, decidePolicyFor action: WKNavigationAction
    ) async -> WKNavigationActionPolicy {
        OfflineWebView.isLocal(action.request.url) ? .allow : .cancel
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { loadPage() }

    func webView(
        _ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
        initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor ([URL]?) -> Void
    ) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = true
        panel.allowedContentTypes = [.pdf, .commaSeparatedText, .tabSeparatedText, .plainText, .json]
        panel.beginSheetModal(for: window) { completionHandler($0 == .OK ? panel.urls : nil) }
    }
}

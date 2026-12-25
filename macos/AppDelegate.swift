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
    /// Whether the page shows a report, so the menu has something to act on.
    private var hasData = false
    /// Backups opened from Finder before the page was ready.
    private var pendingBackups: [URL] = []

    /// A backup file. Its type is declared in Info.plist; without that, it is known by extension only.
    private static let backupType = UTType(filenameExtension: "kooshi", conformingTo: .json)!

    init(store: StateStore) {
        self.store = store
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        store.prepare()
        makeWindow()
        NSApp.mainMenu = MainMenu.make(target: self)
        Task {
            do {
                webView = try await OfflineWebView.make()
                showPage()
            } catch {
                showAlert("کوشی باز نشد", "قفل اینترنت فعال نشد، برای همین برنامه اجرا نمی‌شود.")
                NSApp.terminate(nil)
            }
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    // MARK: - Backups opened from Finder

    func application(_ application: NSApplication, open urls: [URL]) {
        pendingBackups += urls.filter { $0.pathExtension.lowercased() == "kooshi" }
        openPendingBackups()
    }

    private func openPendingBackups() {
        guard let webView, !webView.isLoading, webView.url != nil else { return }
        let urls = pendingBackups
        pendingBackups = []
        window.makeKeyAndOrderFront(nil)
        for url in urls {
            guard let data = try? Data(contentsOf: url), data.count <= Self.maximumMessageSize,
                let content = String(data: data, encoding: .utf8)
            else {
                showAlert("این فایل باز نشد", url.lastPathComponent)
                continue
            }
            // The page sets the function once it has started.
            let script = """
                for (let i = 0; i < 100 && !window.openKooshiFile; i++) await new Promise((r) => setTimeout(r, 50))
                window.openKooshiFile(name, content)
                """
            webView.callAsyncJavaScript(
                script, arguments: ["name": url.lastPathComponent, "content": content],
                in: nil, in: .page)
        }
    }

    // MARK: - Page

    private func makeWindow() {
        window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1280, height: 860),
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered, defer: false)
        window.title = "Kooshi"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.minSize = NSSize(width: 560, height: 560)
        window.appearance = NSAppearance(named: .darkAqua)
        window.backgroundColor = NSColor(srgbRed: 0.059, green: 0.059, blue: 0.055, alpha: 1)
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
        panel.allowedContentTypes = [Self.backupType]
        panel.beginSheetModal(for: window) { response in
            guard response == .OK, let url = panel.url else { return }
            do {
                try data.write(to: url, options: .atomic)
                self.webView?.evaluateJavaScript("window.onKooshiBackup?.()")
            } catch {
                self.showAlert("پشتیبان ذخیره نشد", error.localizedDescription)
            }
        }
    }

    // MARK: - Menu

    @objc func runPageCommand(_ item: NSMenuItem) {
        guard let command = item.representedObject as? PageCommand else { return }
        window.makeKeyAndOrderFront(nil)
        webView?.evaluateJavaScript("window.runKooshiCommand?.('\(command.rawValue)')")
    }

    @objc func openLink(_ item: NSMenuItem) {
        ExternalLink.open((item.representedObject as? String).flatMap(URL.init(string:)))
    }

    @objc func showAbout() {
        let version = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? ""
        let style = NSMutableParagraphStyle()
        style.alignment = .center
        let credits = NSAttributedString(
            string: "Where did my money go?\nMade by Arash Daman Afshan",
            attributes: [
                .font: NSFont.systemFont(ofSize: 11), .foregroundColor: NSColor.secondaryLabelColor,
                .paragraphStyle: style,
            ])
        NSApp.orderFrontStandardAboutPanel(options: [
            .applicationName: "Kooshi", .applicationVersion: version, .version: "", .credits: credits,
        ])
        NSApp.activate()
    }
}

extension AppDelegate: NSMenuItemValidation {
    func validateMenuItem(_ item: NSMenuItem) -> Bool {
        guard let command = item.representedObject as? PageCommand else { return true }
        return webView != nil && (hasData || command.worksWithoutData)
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
            export(data, name: body["name"] as? String ?? "backup.kooshi")
        case "menu":
            let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
            hasData = object?["hasData"] as? Bool ?? false
        default: break
        }
    }
}

// MARK: - Navigation and file picking

extension AppDelegate: WKNavigationDelegate, WKUIDelegate {
    func webView(
        _ webView: WKWebView, decidePolicyFor action: WKNavigationAction
    ) async -> WKNavigationActionPolicy {
        // A reload would bring back the state from when the page was first opened.
        if action.navigationType == .reload {
            loadPage()
            return .cancel
        }
        if OfflineWebView.isLocal(action.request.url) { return .allow }
        if action.navigationType == .linkActivated { ExternalLink.open(action.request.url) }
        return .cancel
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { openPendingBackups() }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { loadPage() }

    func webView(
        _ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
        initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor ([URL]?) -> Void
    ) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = true
        panel.allowedContentTypes = [
            .pdf, .spreadsheet, .commaSeparatedText, .tabSeparatedText, .plainText, .html, .xml, .json,
            Self.backupType,
        ]
        let answer = FileAnswer { [weak self] urls in
            completionHandler(urls?.isEmpty == false ? urls : nil)
            guard urls == nil else { return }
            self?.showAlert("پنجره‌ی انتخاب فایل باز نشد", "کوشی رو ببند و دوباره باز کن.")
        }
        panel.beginSheetModal(for: window) { answer.send($0 == .OK ? panel.urls : []) }
    }
}

/// Answers WebKit exactly once. WebKit ends the app when it gets no answer, and macOS can drop a file
/// panel without a word, for example when the app was replaced by a newer copy while it was open.
private final class FileAnswer: @unchecked Sendable {
    private var reply: (@MainActor ([URL]?) -> Void)?

    /// `reply` gets the chosen files, none when the user cancelled, or nil when the panel failed.
    init(reply: @escaping @MainActor ([URL]?) -> Void) {
        self.reply = reply
    }

    @MainActor func send(_ urls: [URL]) {
        reply?(urls)
        reply = nil
    }

    deinit {
        guard let reply else { return }
        if Thread.isMainThread {
            MainActor.assumeIsolated { reply(nil) }
        } else {
            DispatchQueue.main.async { reply(nil) }
        }
    }
}

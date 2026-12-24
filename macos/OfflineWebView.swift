import WebKit

/// Builds a web view that cannot reach the network.
///
/// WebKit itself blocks every request that is not a local file or in-memory data, and nothing is
/// cached on disk. If the block list cannot be compiled no view is created, so the app never runs
/// without it.
enum OfflineWebView {
    private static let blockedSchemes = ["http", "https", "ws", "wss", "ftp"]

    @MainActor
    static func make() async throws -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        configuration.userContentController.add(try await blockList())
        return WKWebView(frame: .zero, configuration: configuration)
    }

    /// Only these may be opened as pages.
    static func isLocal(_ url: URL?) -> Bool {
        ["file", "about", "blob"].contains(url?.scheme ?? "")
    }

    @MainActor
    private static func blockList() async throws -> WKContentRuleList {
        let rules = blockedSchemes.map {
            ["trigger": ["url-filter": "^\($0):"], "action": ["type": "block"]]
        }
        let json = String(decoding: try JSONSerialization.data(withJSONObject: rules), as: UTF8.self)
        guard
            let store = WKContentRuleListStore.default(),
            let list = try await store.compileContentRuleList(
                forIdentifier: "offline", encodedContentRuleList: json)
        else { throw CocoaError(.featureUnsupported) }
        return list
    }
}

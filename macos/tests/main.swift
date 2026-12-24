import AppKit
import WebKit

// Proves that the web view cannot reach the network: every kind of request must fail.
// Run with `npm run test:offline`. The page tries real addresses, so run it while online.

let page = """
    <script>
      const results = {}
      const record = (name, reached) => { results[name] = reached }
      fetch('https://example.com', { mode: 'no-cors' }).then(() => record('fetch', true), () => record('fetch', false))
      const image = new Image()
      image.onload = () => record('image', true)
      image.onerror = () => record('image', false)
      image.src = 'https://www.google.com/favicon.ico'
      const socket = new WebSocket('wss://echo.websocket.org')
      socket.onopen = () => record('websocket', true)
      socket.onerror = () => record('websocket', false)
      const script = document.createElement('script')
      script.onload = () => record('script', true)
      script.onerror = () => record('script', false)
      script.src = 'https://code.jquery.com/jquery-3.7.1.slim.min.js'
      document.head.append(script)
    </script>
    """

@MainActor func requests(from webView: WKWebView) async throws -> [String: Bool] {
    webView.loadHTMLString(page, baseURL: nil)
    try await Task.sleep(for: .seconds(6))
    let json = try await webView.evaluateJavaScript("JSON.stringify(results)") as? String ?? "{}"
    return try JSONDecoder().decode([String: Bool].self, from: Data(json.utf8))
}

NSApplication.shared.setActivationPolicy(.prohibited)
Task { @MainActor in
    let open = try await requests(from: WKWebView())
    let locked = try await requests(from: OfflineWebView.make())
    print("ordinary web view:", open)
    print("Kooshi web view:  ", locked)
    let isOnline = open.values.contains(true)
    let isLocked = locked.count == 4 && !locked.values.contains(true)
    print(!isOnline ? "INCONCLUSIVE: this Mac is offline" : isLocked ? "PASS" : "FAIL")
    exit(isOnline && isLocked ? 0 : 1)
}
NSApplication.shared.run()

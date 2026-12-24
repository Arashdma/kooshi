import AppKit

/// The credits link to a few fixed pages. They open in the user's browser, never inside the app, and
/// nothing is added to the address, so no data can leave this way.
enum ExternalLink {
    static let allowed: Set<String> = [
        "https://vibefarsi.ir/",
        "https://farsifyui.ir/",
        "https://fonts.google.com/specimen/Estedad",
        "https://arashdma.github.io/Arashdma-Portfolio/",
    ]

    static func open(_ url: URL?) {
        guard let url, allowed.contains(url.absoluteString) else { return }
        NSWorkspace.shared.open(url)
    }
}

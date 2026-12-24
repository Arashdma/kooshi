import AppKit

/// Settings links to a few fixed pages and one email address. They open in the user's browser or mail
/// app, never inside this one, and nothing is added to them, so no data can leave this way.
enum ExternalLink {
    static let allowed: Set<String> = [
        "mailto:arashdma@gmail.com?subject=Kooshi",
        "https://t.me/arashdma",
        "https://github.com/Arashdma/kooshi/releases/latest",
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

import AppKit

/// Settings and the Help menu link to a few fixed pages and one email address. They open in the user's
/// browser or mail app, never inside this one, and nothing is added to them, so no data can leave this
/// way.
enum ExternalLink {
    static let email = "mailto:arashdma@gmail.com?subject=Kooshi"
    static let telegram = "https://t.me/arashdma"
    static let guide = "https://kooshi.pages.dev/#guide"
    static let releases = "https://github.com/Arashdma/kooshi/releases/latest"
    static let allowed: Set<String> = [
        email, telegram, guide, releases,
        "https://vibefarsi.ir/",
        "https://farsifyui.ir/",
        "https://www.linkedin.com/in/mohammad-sanavi-8a2083298/",
        "https://fonts.google.com/specimen/Estedad",
        "https://arashdma.github.io/Arashdma-Portfolio/",
    ]

    static func open(_ url: URL?) {
        guard let url, allowed.contains(url.absoluteString) else { return }
        NSWorkspace.shared.open(url)
    }
}

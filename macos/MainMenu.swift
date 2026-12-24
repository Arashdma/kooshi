import AppKit

/// What the menu can ask the page to do. The names are the same in `src/app/menu-commands.ts`.
enum PageCommand: String, CaseIterable {
    case addStatement, addCash, backup, restore, find
    case report, income, identify, transactions, settings
    case previousMonth, nextMonth

    /// These work before the first statement; the rest have nothing to show yet.
    var worksWithoutData: Bool { self == .addStatement || self == .restore }
}

/// The menu bar. Items carry a page command or a link, and the app delegate carries them out.
@MainActor
enum MainMenu {
    static func make(target: AppDelegate) -> NSMenu {
        func item(
            _ title: String, _ action: Selector?, _ key: String = "",
            _ modifiers: NSEvent.ModifierFlags = .command
        ) -> NSMenuItem {
            let item = NSMenuItem(title: title, action: action, keyEquivalent: key)
            item.keyEquivalentModifierMask = modifiers
            return item
        }
        func page(
            _ title: String, _ command: PageCommand, _ key: String = "",
            _ modifiers: NSEvent.ModifierFlags = .command
        ) -> NSMenuItem {
            let item = item(title, #selector(AppDelegate.runPageCommand(_:)), key, modifiers)
            item.representedObject = command
            item.target = target
            return item
        }
        func link(_ title: String, _ address: String) -> NSMenuItem {
            let item = item(title, #selector(AppDelegate.openLink(_:)))
            item.representedObject = address
            item.target = target
            return item
        }
        func menu(_ title: String, _ items: [NSMenuItem]) -> NSMenuItem {
            let menu = NSMenu(title: title)
            items.forEach(menu.addItem)
            let holder = NSMenuItem()
            holder.submenu = menu
            return holder
        }

        let about = item("About Kooshi", #selector(AppDelegate.showAbout))
        about.target = target
        let window = menu("Window", [
            item("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"),
            item("Zoom", #selector(NSWindow.performZoom(_:))),
        ])
        let help = menu("Help", [
            link("Kooshi Guide", ExternalLink.guide),
            .separator(),
            link("Message Us on Telegram", ExternalLink.telegram),
            link("Email Us", ExternalLink.email),
        ])

        let bar = NSMenu()
        [
            menu("Kooshi", [
                about,
                link("Look for a New Version…", ExternalLink.releases),
                .separator(),
                page("Settings…", .settings, ","),
                .separator(),
                item("Hide Kooshi", #selector(NSApplication.hide(_:)), "h"),
                item("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]),
                item("Show All", #selector(NSApplication.unhideAllApplications(_:))),
                .separator(),
                item("Quit Kooshi", #selector(NSApplication.terminate(_:)), "q"),
            ]),
            menu("File", [
                page("Add Statement…", .addStatement, "o"),
                page("Add Cash Expense…", .addCash, "n"),
                .separator(),
                page("Save Backup…", .backup, "s"),
                page("Restore Backup…", .restore),
                .separator(),
                item("Close Window", #selector(NSWindow.performClose(_:)), "w"),
            ]),
            menu("Edit", [
                item("Undo", Selector(("undo:")), "z"),
                item("Redo", Selector(("redo:")), "z", [.command, .shift]),
                .separator(),
                item("Cut", #selector(NSText.cut(_:)), "x"),
                item("Copy", #selector(NSText.copy(_:)), "c"),
                item("Paste", #selector(NSText.paste(_:)), "v"),
                item("Select All", #selector(NSText.selectAll(_:)), "a"),
                .separator(),
                page("Find Transaction…", .find, "f"),
            ]),
            menu("View", [
                page("Where Did It Go?", .report, "1"),
                page("Where Did It Come From?", .income, "2"),
                page("What Was This?", .identify, "3"),
                page("Transactions", .transactions, "4"),
                .separator(),
                page("Previous Month", .previousMonth, "["),
                page("Next Month", .nextMonth, "]"),
                .separator(),
                item("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control]),
            ]),
            window, help,
        ].forEach(bar.addItem)
        NSApp.windowsMenu = window.submenu
        NSApp.helpMenu = help.submenu
        return bar
    }
}

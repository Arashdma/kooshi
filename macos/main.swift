import AppKit

MainActor.assumeIsolated {
    let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    let delegate = AppDelegate(store: StateStore(folder: support.appendingPathComponent("Koosh")))
    let app = NSApplication.shared
    app.delegate = delegate
    app.setActivationPolicy(.regular)
    app.run()
}

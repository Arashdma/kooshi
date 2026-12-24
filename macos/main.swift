import AppKit

MainActor.assumeIsolated {
    let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    // The folder keeps the app's first name, so nobody loses their data.
    let delegate = AppDelegate(store: StateStore(folder: support.appendingPathComponent("Koosh")))
    let app = NSApplication.shared
    app.delegate = delegate
    app.setActivationPolicy(.regular)
    app.run()
}

import Foundation

/// Keeps the app's data in one JSON file that only this user can read, plus a copy per day.
struct StateStore {
    private static let backupsToKeep = 7
    private let folder: URL
    private var file: URL { folder.appendingPathComponent("state.json") }

    init(folder: URL) {
        self.folder = folder
    }

    func prepare() {
        let files = FileManager.default
        try? files.createDirectory(
            at: folder, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])

        let today = Date.now.formatted(.iso8601.year().month().day())
        let backup = folder.appendingPathComponent("state-\(today).json")
        if !files.fileExists(atPath: backup.path) { try? files.copyItem(at: file, to: backup) }

        let names = (try? files.contentsOfDirectory(atPath: folder.path)) ?? []
        for name in names.filter({ $0.hasPrefix("state-") }).sorted().dropLast(Self.backupsToKeep) {
            try? files.removeItem(at: folder.appendingPathComponent(name))
        }
    }

    /// The saved JSON, or nil when there is none or it is damaged beyond parsing.
    func load() -> String? {
        guard let data = try? Data(contentsOf: file), Self.isJSONObject(data) else { return nil }
        return String(data: data, encoding: .utf8)
    }

    func save(_ data: Data) throws {
        try data.write(to: file, options: .atomic)
        try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: file.path)
    }

    static func isJSONObject(_ data: Data) -> Bool {
        (try? JSONSerialization.jsonObject(with: data)) is [String: Any]
    }
}

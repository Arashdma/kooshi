# Privacy and security

Kooshi reads bank statements, so it is built to be unable to share them.

## What keeps it offline

1. **WebKit blocks the network.** The whole interface runs in a web view with a content rule list that blocks every `http`, `https`, `ws`, `wss` and `ftp` request (`macos/OfflineWebView.swift`). If the list cannot be loaded, the app shows an error and quits.
2. **The page forbids it too.** The built page has a Content Security Policy with `default-src 'none'` and `connect-src 'none'`, and runs only its own script, pinned by hash (`vite.config.ts`).
3. **The Swift code has no networking.** It opens a window, reads and writes one file, and shows the open and save panels.

Settings and the Help menu link to seven fixed pages and one email address (`macos/ExternalLink.swift`). Clicking one hands exactly that to your browser or mail app; the app does not load it and adds nothing to it. That is also why the app cannot tell you about a new version: Settings has a link to the download page instead.

`npm run test:offline` checks the first point: it tries a fetch, an image, a script and a WebSocket from an ordinary web view and from the app's. The first gets through, the second must not.

The app is not in the macOS App Sandbox: WebKit does not run in a sandbox that has no network permission. The rules above are therefore enforced by the app and WebKit, not by the operating system.

## Where the data is

`~/Library/Application Support/Koosh`, readable only by your user account: `state.json`, plus one copy per day for the last seven days it was opened. It is not encrypted by the app; FileVault does that. Delete the folder to delete everything. Backups you export go where you save them.

## Reporting a problem

Please use GitHub's private vulnerability reporting on this repository. Do not attach a real bank statement.

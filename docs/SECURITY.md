# Privacy and security

Kooshi reads bank statements, so it is built to be unable to share them.

## What keeps it offline

1. **The web view cannot use the network.** The whole interface runs in a web view. On the Mac a content rule list blocks every `http`, `https`, `ws`, `wss` and `ftp` request (`macos/OfflineWebView.swift`). If the list cannot be loaded, the app shows an error and quits. On Windows every request goes to a proxy that does not exist, no name can be looked up, and requests for anything but local content are refused first (`windows/OfflineWebView.cs`). SmartScreen and crash reports of the web view are off, because they would talk to Microsoft. On Linux the app asks the kernel, before anything else, to refuse every socket that is not inside the computer, to itself and to all it starts (`linux/offline.c`). That cannot be taken back while it runs, and without it the app does not open. A block list and a proxy that does not exist are there as well. On Android the app has no `INTERNET` permission, so the system itself refuses every connection; no other permission is asked for either.
   The iPhone version is a web page, so the system cannot take its network away. It comes from `kooshi.pages.dev`, like any web page, and that is all it asks for: the page's policy is `connect-src 'none'`, and its worker (`src/web/sw.js`) fetches only the files of Kooshi itself and refuses every other request. Statements are read on the phone. As with every web page, you trust the site to keep serving this code; the apps for the other systems do not need that.
2. **The page forbids it too.** The built page has a Content Security Policy with `default-src 'none'` and `connect-src 'none'`, and runs only its own script, pinned by hash (`vite.config.ts`).
3. **The native code has no networking.** It opens a window, reads and writes one file, and shows the open and save panels.

Settings and the Mac's Help menu link to eight fixed pages and one email address (`macos/ExternalLink.swift`, `windows/ExternalLink.cs`, `linux/links.c`, `ExternalLink.java`). Clicking one hands exactly that to your browser or mail app; the app does not load it and adds nothing to it. On Linux a browser started by Kooshi would be cut off too, so a small second process, started before that, opens the links. It has no data, and all it can be told is the number of a link in that list. That is also why the app cannot tell you about a new version: Settings has a link to the download page instead.

`npm run test:offline` checks the first point: it tries a fetch, an image, a script and a WebSocket from an ordinary web view and from the app's. The first gets through, the second must not. `windows/tests/app.mjs` tries the same from the real Windows app and lists its connections; it runs on GitHub for every push. `linux/tests/app.mjs` does it too, and checks that the kernel refuses every process of the app but the one for links.

The Mac app is not in the App Sandbox: WebKit does not run in a sandbox that has no network permission. The rules above are therefore enforced by the app and its web view, not by the operating system. WebView2 itself is part of Windows, and Windows updates it on its own.

## Where the data is

`~/Library/Application Support/Koosh`, readable only by your user account: `state.json`, plus one copy per day for the last seven days it was opened. It is not encrypted by the app; FileVault does that. On Android it is the app's private folder, left out of Google's backups, and it goes when the app is uninstalled. On Windows it is `%LOCALAPPDATA%\Kooshi`, and BitLocker or device encryption does the encrypting. Uninstalling there leaves it. On Linux it is `~/.local/share/kooshi`, readable only by your user account, and stays as well; encrypting it is up to the disk encryption of your system. The lock in the Android settings lets the phone itself ask for the finger or code of its owner before Kooshi opens (`AppLock.java`), and hides Kooshi in the list of recent apps. It keeps people who hold the unlocked phone out; it does not encrypt anything. On an iPhone it is in the database of the web app; deleting its icon from the home screen deletes it. Delete the folder to delete everything. Backups you export go where you save them.

## Reporting a problem

Please use GitHub's private vulnerability reporting on this repository. Do not attach a real bank statement.

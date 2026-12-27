<div dir="rtl" align="center">

<img src="docs/icon.png" width="120" alt="آیکون کوشی: دو تا چشم با عینک گرد">

# کوشی

می‌خوای بیشتر درباره‌ی کوشی بدونی، ویدیوش رو ببینی، همون‌جا امتحانش کنی یا نصبش کنی؟ همه‌چی توی سایتشه:

### [kooshi.pages.dev](https://kooshi.pages.dev)

این صفحه برای کساییه که می‌خوان کدش رو ببینن.

</div>

---

Kooshi is an offline app for macOS, Windows, Linux, Android and iPhone that reads Persian bank statements and reports where the money went. It is a React page inside a small native shell, in Swift on the Mac, C# on Windows, C on Linux and Java on Android, that blocks all network access. On an iPhone it is a web app on the home screen that works without the internet.

[![Latest release](https://img.shields.io/github/v/release/Arashdma/kooshi?color=ffb92e&label=release)](https://github.com/Arashdma/kooshi/releases/latest)
[![MIT license](https://img.shields.io/badge/license-MIT-ffb92e)](LICENSE)

## Development

You need Node.js 22 or later and the Xcode command line tools. The app runs on macOS 14.4 or later, on Apple silicon and Intel.

```bash
git clone https://github.com/Arashdma/kooshi.git
cd kooshi
npm ci
npm run mac
open build/Kooshi.app
```

On Windows, `npm run windows` in Git Bash builds the installer. It needs Node.js, the .NET SDK and [Inno Setup 6](https://jrsoftware.org/isinfo.php). The app runs on Windows 10 (1903) or later, on Intel and ARM processors, and uses the .NET Framework and WebView2 that come with it.

On Linux, `npm run linux` builds a `.deb` and an `.rpm`. It needs Node.js, a C compiler, `libwebkit2gtk-4.1-dev` and `rpm`. The app runs on Ubuntu 22.04, Debian 12, Fedora or later, and uses the GTK and WebKitGTK that come with them.

For Android, `npm run android` needs JDK 17, the Android SDK and Gradle 9.6 or later. The app runs on Android 8 or later and uses nothing but Android itself. `node android/sign.mjs` signs the result with your own key.

| Command                | What it does                                          |
| ---------------------- | ----------------------------------------------------- |
| `npm run dev`          | Runs the page in a browser                            |
| `npm test`             | Unit tests, with made-up statements only              |
| `npm run test:offline` | Proves the Mac app's web view cannot use a network    |
| `npm run mac`          | Builds `build/Kooshi.app` for Apple silicon and Intel |
| `npm run windows`      | Builds `build/Kooshi-Setup.exe`, on Windows           |
| `npm run linux`        | Builds `build/Kooshi.deb` and `.rpm`, on Linux        |
| `npm run android`      | Builds the Android app                                |
| `npm run site`         | Rebuilds `site/demo` and the iPhone app in `site/app` |
| `npm run format`       | Formats everything with Prettier                      |

**Stack:** TypeScript, React 19, Tailwind CSS 4, Motion, PDF.js, Vite, Vitest, Swift with AppKit and WebKit, C# with Windows Forms and WebView2, C with GTK and WebKitGTK, and Java with Android's own WebView.

## How it works

```mermaid
flowchart LR
  A[PDF, Excel or CSV] --> B[statement.ts<br>rows and totals]
  B --> C[payee.ts<br>who was it with]
  C --> D[identify.ts<br>what was it for]
  D --> E[report.ts<br>the month]
  F[(state.json)] <--> D
```

1. **Reading.** PDF.js gives text with positions, and `spreadsheet.ts` gives the cells of `.xlsx`, `.xls` and the web pages that banks name `.xls`. Iranian banks share no statement standard, so `statement.ts` finds the table by its Persian headings. It tries several readings of a PDF and keeps the one that agrees with the printed totals or the running balance.
2. **Merging.** Overlapping statements are safe: a transaction already known by bank, date, time, amount and document number is skipped, while real repeats within one statement are kept.
3. **Recognising.** `payee.ts` turns the bank's description into a stable key, such as a card terminal, payment gateway, card or account number.
4. **Identifying.** For each transaction the user's own answer wins, then reversed payments and transfers between own accounts, then what was learned about the payee, then the bank's text. `own-money.ts` finds both sides of a move between own accounts by card, IBAN, name, bank, tracking number and time, and gives up when any of these points to somebody else. A salary moved here from an account whose statement is missing looks like such a move too, so `brought.ts` finds it and Kooshi asks whether it was the salary; once the other statement is there, it is counted there instead. What is left is asked, with a suggestion when there is one. A shop charge far above its usual price is asked again. One payment can be split over several categories; the parts must add up to it, and nothing is learned about the payee from them.
5. **Reporting.** `report.ts` computes everything from the entries; no totals are stored. A category, or a slice of the donut, opens the list of exactly its transactions, with the same total. Transfers and savings are not spending, and a friend's share of a bill reduces that category.
6. **Knowing what is missing.** `coverage.ts` follows the running balance of each bank. Where it jumps, days are missing, and the report says which. A month is only compared with the one before (`changes.ts`) when both are there and mostly known, and half a month only with the same half.
7. **Looking ahead.** `recurring.ts` finds what is paid every month: rent, loans, subscriptions, bills, family. Places people visit because they like to are left out, however regular they are.

Whatever is typed as a number goes through `typed-number.ts` and `NumberField.tsx`: digits of any language, any separator, and words such as «۱٫۵ میلیون». Phones open their number keyboard for it.

Amounts are signed integers in rial and dates are Jalali strings (`YYYY/MM/DD`) throughout.

### Marking the answers

`tests/life` makes up people with several banks and months of salaries, rent, loans, friends, failed payments and coincidences, writes their statements the way each bank does, and knows the truth of every row. The tests give those files to Kooshi, answer its questions, and expect no wrong answer and the right totals for every month, in any order of files.

### When a file cannot be read

Kooshi offers a description of its layout: the headings, with every number and every other word blacked out (`problem.ts`). The user sees all of it, copies it and sends it, or not. Nothing is sent by the app.

### Layout

```
src/domain/     Reading statements, recognising payees, monthly report. No UI, no I/O.
src/platform/   Files and storage.
src/features/   One folder per screen.
src/components/ Shared UI, and Kooshi.
src/site/       What the live demo on the landing page swaps out: storage and file reading.
src/web/        The web app for iPhone: storage, the worker that keeps it on the phone, how to install it.
macos/          The Mac shell, in Swift.
linux/          The Linux shell, in C, its packages, and tests that use the real app.
android/        The Android shell, in Java, and tests that use the real app on an emulator.
windows/        The Windows shell, in C#, its installer, and tests that use the real app.
site/           The landing page: plain HTML, CSS and one script. `demo/` and `app/` are built; `brand/` is the brand page.
tests/          Unit tests for the domain.
```

### The shells

The build inlines the whole page into one HTML file. The Mac shell loads it in a `WKWebView`, the Windows shell in a WebView2, the Linux shell in a `WebKitWebView` and the Android shell in a `WebView`, and all pass the same messages for saving and exporting. WebKitGTK puts the dots of Estedad in the wrong place, so the Linux version carries the same font with the dots joined to the letters (`linux/font.py`). The Mac has a menu bar; on Windows and Linux the page listens for the same shortcuts with Ctrl.

Data is one JSON file, in `~/Library/Application Support/Koosh`, `%LOCALAPPDATA%\Kooshi`, `~/.local/share/kooshi` or the app's own folder on a phone, with a copy per day for the last seven days it was opened. A `.kooshi` backup is the same JSON, so it moves between all of them. After thirty new transactions without a backup, Kooshi offers to save one.

On Android, `AppLock.java` can let the phone ask for the finger or code of its owner before Kooshi opens. Kooshi never sees the answer and needs no permission for it. Files shared from other apps wait in a queue, so several can come at once.

The iPhone has no shell. `npm run site` builds the same page as plain files into `site/app`, with a service worker (`src/web/sw.js`) that puts all of them on the phone and answers every request from there. It only starts from the home screen, because Safari clears what an ordinary page saved after a week without a visit. The data is one record in IndexedDB. A new version is fetched when the app is opened online, and used the next time.

Every push opens it in Safari on an iPhone simulator (`iphone/tests/app.mjs`), switches the server off, opens it again and gives it a made-up statement. Every push also builds the Windows, Linux and Android apps on GitHub, installs them, Windows on Intel and ARM, Linux on five versions of Ubuntu, Debian and Fedora, and runs `windows/tests/app.mjs`, `linux/tests/app.mjs` and `android/tests/app.mjs`: they read made-up statements, save, restore, close and kill the app, and try to reach the internet from it.

### Staying offline

The shell blocks every network request of the web view, the page's Content Security Policy forbids them again, and the native code has no networking. [SECURITY.md](docs/SECURITY.md) has the details and how to check them.

## Adding a bank

Columns are found by their headings, and in a file without headings by the balances, so many statements already work. Tested with real files: Saman and Blu (PDF), Melli, Bankino and Middle East Bank (PDF and Excel) Pasargad (CSV), Mellat (PDF, CSV and web page), Resalat, Tejarat and Shahr (PDF, Excel and CSV) and Refah (PDF and Excel). Day and Saderat layouts are tested only with invented ones. If yours does not work:

1. Add its headings to `HEADERS` in `src/domain/statement.ts`.
2. Add its descriptions to `src/domain/payee.ts`.
3. Add a test with invented data in `tests/`.

Never commit or attach a real statement.

## Thanks

To [Mohammad Sanavi (محمد ثانوی)](https://www.linkedin.com/in/mohammad-sanavi-8a2083298/), whose financial advice helped bring Kooshi to where it is today.

## License

[MIT](LICENSE). The Estedad font is under the SIL Open Font License. The bank logos on the landing page belong to the banks.

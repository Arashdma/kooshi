<div dir="rtl" align="center">

<img src="docs/icon.png" width="120" alt="آیکون کوشی: دو تا چشم با عینک گرد">

# کوشی

می‌خوای بیشتر درباره‌ی کوشی بدونی، ویدیوش رو ببینی، همون‌جا امتحانش کنی یا نصبش کنی؟ همه‌چی توی سایتشه:

### [kooshi.pages.dev](https://kooshi.pages.dev)

این صفحه برای کساییه که می‌خوان کدش رو ببینن.

</div>

---

Kooshi is an offline macOS app that reads Persian bank statements and reports where the money went. It is a React page inside a small Swift shell that blocks all network access.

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

| Command                | What it does                                          |
| ---------------------- | ----------------------------------------------------- |
| `npm run dev`          | Runs the page in a browser                            |
| `npm test`             | Unit tests, with made-up statements only              |
| `npm run test:offline` | Proves the Mac app's web view cannot use a network    |
| `npm run mac`          | Builds `build/Kooshi.app` for Apple silicon and Intel |
| `npm run site`         | Rebuilds the live demo in `site/demo`                 |
| `npm run format`       | Formats everything with Prettier                      |

**Stack:** TypeScript, React 19, Tailwind CSS 4, Motion, PDF.js, Vite, Vitest, and Swift with AppKit and WebKit.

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
4. **Identifying.** For each transaction the user's own answer wins, then reversed payments and transfers between own accounts, then what was learned about the payee, then the bank's text. What is left is asked, with a suggestion when there is one. A shop charge far above its usual price is asked again.
5. **Reporting.** `report.ts` computes everything from the entries; no totals are stored. Transfers and savings are not spending, and a friend's share of a bill reduces that category.

Amounts are signed integers in rial and dates are Jalali strings (`YYYY/MM/DD`) throughout.

### Layout

```
src/domain/     Reading statements, recognising payees, monthly report. No UI, no I/O.
src/platform/   Files and storage.
src/features/   One folder per screen.
src/components/ Shared UI, and Kooshi.
src/site/       What the live demo on the landing page swaps out: storage and file reading.
macos/          The Mac shell, in Swift.
site/           The landing page: plain HTML, CSS and one script. Only `demo/` is built.
tests/          Unit tests for the domain.
```

### The Mac shell

The build inlines the whole page into one HTML file. The shell loads it in a `WKWebView` and passes messages for saving, exporting and the menu bar. Data is one JSON file in `~/Library/Application Support/Koosh`, with a copy per day for the last seven days it was opened. A `.kooshi` backup is the same JSON.

### Staying offline

A WebKit rule list blocks every network request, the page's Content Security Policy forbids them again, and the Swift code has no networking. [SECURITY.md](docs/SECURITY.md) has the details and how to check them.

## Adding a bank

Columns are found by their headings, so many statements already work. Tested with real files: Saman and Blu (PDF), Melli, Bankino and Middle East Bank (PDF and Excel) and Pasargad (CSV). Mellat, Day and Saderat layouts are tested only with invented ones. If yours does not work:

1. Add its headings to `HEADERS` in `src/domain/statement.ts`.
2. Add its descriptions to `src/domain/payee.ts`.
3. Add a test with invented data in `tests/`.

Never commit or attach a real statement.

## License

[MIT](LICENSE). The Estedad font is under the SIL Open Font License. The bank logos on the landing page belong to the banks.

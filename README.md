<div dir="rtl">

<img src="docs/icon.png" width="128" alt="آیکون کوش">

# KOOSH?

پولم کوش؟

صورت‌حساب بانکت رو می‌دی، می‌گه پولت کجا رفت. همین. نه بودجه‌بندی داره، نه نصیحت.

![گزارش ماه](docs/report.png)

- صورت‌حساب PDF بانک **سامان** و **بلو** رو می‌خونه، و فایل CSV با ستون‌های معمول رو هم.
- هر جا رو یه بار بگی چیه، یادش می‌مونه: کارت‌خوان، درگاه، شماره کارت، حساب یا اسم آدم.
- صورت‌حساب‌ها اگه روی هم بیفتن، هیچ خرجی دو بار حساب نمی‌شه.
- قسط و حقوقی که آخر ماه جابه‌جا می‌شه، می‌ره توی ماه خودش.

## همه‌چی روی مک خودت

نه حساب کاربری داره، نه سرور، نه آمارگیری. برنامه اصلاً نمی‌تونه به اینترنت وصل بشه؛ [اینجا](SECURITY.md) نوشته چطور، و خودت هم می‌تونی امتحانش کنی.

## نصب

۱. فایل `Koosh.zip` رو از [آخرین نسخه](https://github.com/Arashdma/koosh/releases/latest) بگیر، بازش کن و `Koosh` رو بنداز توی پوشه‌ی Applications.

۲. بار اول مک هشدار می‌ده، چون برنامه هنوز امضای اپل نداره. هشدار رو ببند، برو به System Settings، بخش Privacy & Security، و پایین صفحه کنار اسم Koosh بزن Open Anyway.

مک با macOS 14.4 یا بالاتر لازمه، چه تراشه‌ی اپل، چه اینتل.

اگه ترجیح می‌دی چیزی رو که خودت نساختی باز نکنی، از روی کد بسازش. به [Node.js](https://nodejs.org) نسخه‌ی ۲۲ یا بالاتر و ابزار خط فرمان Xcode نیاز داری:

</div>

```bash
git clone https://github.com/Arashdma/koosh.git
cd koosh
npm ci
npm run mac
open build/Koosh.app
```

## Development

| Command                | What it does                                       |
| ---------------------- | -------------------------------------------------- |
| `npm run dev`          | Runs the page in a browser                         |
| `npm test`             | Unit tests, with made-up statements only           |
| `npm run test:offline` | Proves the Mac app's web view cannot use a network |
| `npm run mac`          | Builds `build/Koosh.app`                           |

```
src/domain/     Reading statements, recognising payees, monthly report. No UI, no I/O.
src/platform/   Files and storage.
src/features/   One folder per screen.
src/components/ Shared UI, and Kooshi.
macos/          The Mac shell, in Swift.
```

**Adding a bank:** columns are found by their Persian headings, so many statements already work. If yours does not, add its headings to `HEADERS` in `src/domain/statement.ts`, its descriptions to `src/domain/payee.ts`, and a test with invented data. Never commit or attach a real statement.

## Thanks

The look was inspired by [vibefarsi](https://vibefarsi.ir) and [farsify](https://farsifyui.ir). Built with React, Motion, Lucide and PDF.js.

## License

[MIT](LICENSE). Fonts: Estedad and Lalezar, under the SIL Open Font License.

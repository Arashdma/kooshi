/** Describes the shape of a file that Kooshi could not read, without anything that is in it. */
import type { Table } from './spreadsheet';
import { normalize } from './text';

/** Words of statements themselves. Every other word could be a name, so it is blacked out. */
const KNOWN = new Set(
  `ردیف تاریخ ساعت زمان شرح توضیحات عنوان نوع مبلغ واریز برداشت مانده موجودی بدهکار بستانکار گردش
  شماره سند سریال پیگیری ارجاع شناسه شعبه کد حساب شبا کارت صورت صورتحساب صورت‌حساب بانک مشتری نام صاحب از تا
  به و در با ریال تومان جمع کل خرید انتقال کارمزد حواله پایا ساتنا پل قبض شارژ اینترنت پایانه فروش سود حقوق چک
  صفحه دوره تراکنش تراکنشها تراکنش‌ها ملی ملت صادرات تجارت سپه رفاه کشاورزی مسکن پاسارگاد پارسیان سامان سینا
  آینده شهر دی اقتصاد نوین خاورمیانه بلو بانکینو ویپاد مهر ایران رسالت کارآفرین گردشگری
  date time amount balance debit credit description type document number row account`
    .split(/\s+/)
    .map((w) => normalize(w)),
);

/** «علی رضایی 1,250,000» becomes «■■■ ■■■ 9,999,999». The length of a word is hidden too. */
export function blackOut(text: string): string {
  return normalize(text)
    .replace(/\d{1,3}(?:[,٬]\d{3})+/g, '9,999,999')
    .replace(/\d/g, '9')
    .replace(/9{5,}/g, (run) => (run.length >= 16 ? run : '999999'))
    .replace(/[\p{L}\p{M}\u200c]+/gu, (word) => (KNOWN.has(word.toLowerCase()) ? word : '■■■'));
}

/** Names of columns are not in our list when they are new to us, and they are what we need to see. */
function isHeading(row: string[]): boolean {
  const cells = row.map(normalize).filter(Boolean);
  if (cells.length < 4 || /\d|نام|صاحب|مشتری/.test(cells.join(' '))) return false;
  const known = cells.filter((c) => c.split(' ').some((w) => KNOWN.has(w.toLowerCase())));
  return known.length >= cells.length * 0.6;
}

const ROWS = 14;
/** The heading and the first rows say everything about the layout. */
export function describeTable(table: Table): string {
  const rows = table.filter((row) => row.some((cell) => cell.trim()));
  return rows
    .slice(0, ROWS)
    .map((row) =>
      row
        .map((cell) => (isHeading(row) ? normalize(cell) : blackOut(cell)).slice(0, 60))
        .join(' | '),
    )
    .concat(`(${rows.length} rows)`)
    .join('\n');
}
export function describePage(items: { text: string; x: number; y: number }[]): string {
  const lines = Map.groupBy(
    items.filter((i) => i.text.trim()),
    (i) => Math.round(i.y),
  );
  return [...lines]
    .sort(([a], [b]) => a - b)
    .slice(0, ROWS * 2)
    .map(([y, list]) =>
      [
        `y${y}`,
        ...list
          .toSorted((a, b) => a.x - b.x)
          .map((i) => `x${Math.round(i.x)}:${blackOut(i.text).slice(0, 40)}`),
      ].join(' | '),
    )
    .concat(`(${items.length} pieces)`)
    .join('\n');
}

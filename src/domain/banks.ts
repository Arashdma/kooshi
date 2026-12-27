/** Names of the banks, by the three digits that follow the check digits of an IBAN. */
const BANKS: Record<string, string> = {
  '011': 'صنعت و معدن',
  '012': 'ملت',
  '013': 'رفاه',
  '014': 'مسکن',
  '015': 'سپه',
  '016': 'کشاورزی',
  '017': 'ملی',
  '018': 'تجارت',
  '019': 'صادرات',
  '020': 'توسعه صادرات',
  '021': 'پست بانک',
  '022': 'توسعه تعاون',
  '053': 'کارآفرین',
  '054': 'پارسیان',
  '055': 'اقتصاد نوین',
  '056': 'سامان',
  '057': 'پاسارگاد',
  '058': 'سرمایه',
  '059': 'سینا',
  '060': 'مهر ایران',
  '061': 'شهر',
  '062': 'آینده',
  '064': 'گردشگری',
  '066': 'دی',
  '069': 'ایران زمین',
  '070': 'رسالت',
  '078': 'خاورمیانه',
};
const NAMES = Object.values(BANKS).sort((a, b) => b.length - a.length);

/** The bank that issued a card, by its first six digits, for the banks people move money between. */
const CARDS: Record<string, string> = {
  '603799': 'ملی',
  '610433': 'ملت',
  '991975': 'ملت',
  '603769': 'صادرات',
  '627353': 'تجارت',
  '585983': 'تجارت',
  '589210': 'سپه',
  '589463': 'رفاه',
  '603770': 'کشاورزی',
  '639217': 'کشاورزی',
  '628023': 'مسکن',
  '621986': 'سامان',
  '502229': 'پاسارگاد',
  '639347': 'پاسارگاد',
  '622106': 'پارسیان',
  '627488': 'کارآفرین',
  '627412': 'اقتصاد نوین',
  '502938': 'دی',
  '639346': 'سینا',
  '504706': 'شهر',
  '502806': 'شهر',
  '636214': 'آینده',
  '505416': 'گردشگری',
  '504172': 'رسالت',
  '606373': 'مهر ایران',
  '585947': 'خاورمیانه',
};
export const cardBank = (card: string) => CARDS[card.slice(0, 6)] ?? '';

/** Digital banks use the cards and accounts of the bank behind them. */
const BEHIND: Record<string, string> = { بلو: 'سامان', بانکینو: 'خاورمیانه' };
/** True as well when one of them goes by its file name, because then nothing is known. */
export const isSameBank = (a: string, b: string) =>
  !isBankName(a) || !isBankName(b) || (BEHIND[a] ?? a) === (BEHIND[b] ?? b);

/** False for a statement that goes by its file name, because its bank is unknown. */
export const isBankName = (name: string) =>
  name === 'بلو' || name === 'بانکینو' || NAMES.includes(name);

/** Files without the bank's name: headings that only this bank uses together. */
const HEADINGS: [string, string[]][] = [
  ['ملت', ['کد حسابگری', 'مبلغ گردش بدهکار', 'مبلغ گردش بستانکار']],
  ['تجارت', ['شناسه پرداخت اول', 'شناسه پرداخت دوم', 'شرح عملیات']],
  ['رفاه', ['چک/فیش', 'توضیحات کاربر', 'شرح تراکنش']],
  ['رسالت', ['شماره قبض', 'شماره چک', 'توضیحات', 'یادداشت', 'شعبه', 'ساعت']],
  ['ملی', ['کد شعبه', 'نوع تراکنش', 'شماره سند', 'شرح2']],
];

/** `top` is the text above the table and its headings. Empty when the bank is unknown. */
export function bankName(account: string, top: string): string {
  // Blu accounts live in Saman's 0611828 range.
  if (/^\d\d0560611828/.test(account) || /سپرده بلو|بلو بانک/.test(top)) return 'بلو';
  // Bankino is the digital branch of Middle East Bank. Its Excel file has headings only.
  if (/بانکینو|^تاریخ ساعت مبلغ \(ریال\) موجودی \(ریال\) نوع تراکنش عنوان توضیحات$/.test(top))
    return 'بانکینو';
  if (account.length === 24) return BANKS[account.slice(2, 5)] ?? '';
  // Some banks do not write their name, but their headings give them away.
  // Pasargad prints the balance before and after.
  if (['مبلغ مانده', 'مبلغ موجودی', 'شناسه سند'].every((heading) => top.includes(heading)))
    return 'پاسارگاد';
  const middleEast = ['شناسه مشتری', 'ارز حساب', 'مرجع', 'زمان تراکنش', 'مبلغ تراکنش', 'موجودی'];
  if (middleEast.every((heading) => top.includes(heading))) return 'خاورمیانه';
  const melli = ['زمان', 'شعبه', 'نوع', 'شماره پیگیری', 'شرح', 'توضیحات', 'مانده', 'کد ملی'];
  if (melli.every((heading) => top.includes(heading))) return 'ملی';
  for (const [name, headings] of HEADINGS)
    if (headings.every((heading) => top.includes(heading))) return name;
  const named = top.match(new RegExp(`بانک (?:قرض الحسنه )?(${NAMES.join('|')})(?= |$)`));
  return named?.[1] ?? '';
}

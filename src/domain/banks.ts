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

/** False for a statement that goes by its file name, because its bank is unknown. */
export const isBankName = (name: string) =>
  name === 'بلو' || name === 'بانکینو' || NAMES.includes(name);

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
  const named = top.match(new RegExp(`بانک (?:قرض الحسنه )?(${NAMES.join('|')})(?= |$)`));
  return named?.[1] ?? '';
}

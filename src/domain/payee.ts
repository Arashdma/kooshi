/** Works out who a transaction was with, from the bank's description. */
import type { Label, Payee, Transaction } from './types';

interface Recognised {
  payee: Payee;
  /** Set when the description alone settles what this is. */
  label?: Label;
}
const tag = (key: string, kind: string, category: Label['category'], name: string): Recognised => ({
  payee: { key: `tag:${key}`, kind },
  label: { category, name },
});

export const CASH_DEPOSIT = 'واریز نقدی';
export const CASH_WITHDRAWAL = 'برداشت نقدی';

/** The user's own card, printed where a payment came from. */
export const payingCard = ({ text, amount }: Pick<Transaction, 'text' | 'amount'>) =>
  amount < 0
    ? text.match(/(?:از ک|با ?کارت|از کارت|شماره کارت ?:) ?(\d{16})(?!\d)/)?.[1]
    : undefined;

/** Banks whose wording is known in full, so nothing needs to be guessed from bare numbers. */
const KNOWN_WORDING: ReadonlySet<string> = new Set(['سامان', 'بلو']);

export function recognise({ text, amount, bank }: Transaction): Recognised {
  const isDeposit = amount > 0;
  if (isReversal(text)) return tag('reversal', 'برگشت پول', 'transfer', 'برگشت تراکنش ناموفق');
  // «… وکارمزد» is a transfer together with its fee.
  // A large sum that comes back, such as a cancelled guarantee, can name its fee as well.
  if (!isDeposit && /کارمزد/.test(text.replace(/(?<![آ-ی])و ?کارمزد/g, '')))
    return tag('fee', 'کارمزد بانک', 'fees', 'کارمزد بانک');
  if (/تپسی/.test(text)) return tag('tapsi', 'برداشت مستقیم', 'transport', 'تپسی');
  if (/اسنپ ?فود/.test(text)) return tag('snappfood', 'برداشت مستقیم', 'eatingOut', 'اسنپ‌فود');
  if (isDeposit && /واریز حقوق/.test(text)) return tag('salary', 'حقوق', 'income', 'حقوق');
  if (isDeposit && /یارانه/.test(text)) return tag('subsidy', 'یارانه', 'income', 'یارانه');
  if (isDeposit && /(عیدی|پاداش|سنوات|کارانه|اضافه ?کار)/.test(text))
    return tag('bonus', 'پاداش', 'income', 'عیدی و پاداش');
  // What a shop sold with its own card terminal, paid out by the payment network.
  if (isDeposit && /شاپرک|تسویه (حساب )?پذیرنده/.test(text))
    return tag('sales', 'فروش', 'income', 'فروش با کارت‌خوان');
  if (isDeposit && /سهام عدالت/.test(text))
    return tag('dividend', 'سود', 'income', 'سود سهام عدالت');
  if (isDeposit && /سود ?(سپرده|ماهانه|روزشمار|علی ?الحساب|کوتاه ?مدت|حساب)/.test(text))
    return tag('interest', 'سود', 'income', 'سود سپرده');
  if (!isDeposit && /پرداخت قبض/.test(text)) return tag('bill', 'قبض', 'bills', 'قبض');
  if (!isDeposit && /شارژ (سیم ?کارت|ایرانسل|همراه|رایتل|مستقیم)|بسته اینترنت/.test(text))
    return tag('charge', 'شارژ', 'bills', 'شارژ و اینترنت');
  if (
    /LOAN REPAYMENT|بازپرداخت اقساط|(قسط|اقساط|بازپرداخت).*(وام|تسهیلات)/i.test(text) &&
    !isDeposit
  )
    return tag('loan-repayment', 'قسط وام', 'instalments', 'قسط وام');
  if (/پرداخت (تسهیلات|وام)/.test(text) && isDeposit) return tag('loan', 'وام', 'transfer', 'وام');
  if (!isDeposit && /(هزینه|حق).{0,16}تمبر/.test(text))
    return tag('fee', 'کارمزد بانک', 'fees', 'تمبر مالیاتی');
  if (!isDeposit && /خودپرداز|(برداشت|پرداخت) (وجه )?نقدی?|PINPAD|\bATM\b/i.test(text))
    return { payee: { key: '', kind: CASH_WITHDRAWAL } };
  if (isDeposit && /^(متفرقه )?نقدی/.test(text)) return { payee: { key: '', kind: CASH_DEPOSIT } };

  const person = personName(text);
  const find = (pattern: RegExp) => text.match(pattern)?.[1];
  const payee = (prefix: string, kind: string, code: string): Recognised => ({
    payee: { key: `${prefix}:${code}`, kind, code, person },
  });

  const terminal = find(/پایانه فروش (\d{6,10})/) ?? find(/خرید ?با ?کارت ?\d{16} از ت (\d{6,10})/);
  if (terminal) return payee('pos', 'کارت‌خوان', terminal);
  const gateway = /خرید/.test(text) && find(/اینترنت (\d{6,10})/);
  if (gateway) return payee('net', 'خرید اینترنتی', gateway);
  const card = isDeposit ? find(/از ک (\d{16})/) : find(/به (?:ک|کارت شماره:?) (\d{16})/);
  if (card)
    return isDeposit
      ? payee('from', 'واریز کارت‌به‌کارت', card)
      : payee('card', 'کارت‌به‌کارت', card);
  const account = find(/شماره سپرده:? (\d{12,22})/) ?? find(/(?:^|\D)(\d{24})(?!\d)/);
  if (account)
    return isDeposit
      ? payee('fromiban', 'واریز از حساب', account)
      : payee('iban', 'انتقال به حساب', account);
  if (!KNOWN_WORDING.has(bank)) {
    const broker = find(/کارگزاری ([آ-ی]+)/);
    if (broker)
      return isDeposit
        ? { payee: { key: '', kind: 'واریز از کارگزاری', person: `کارگزاری ${broker}` } }
        : { payee: { key: `broker:${broker}`, kind: 'کارگزاری', person: `کارگزاری ${broker}` } };
    const shop = /خرید/.test(text) && find(/(?:پایانه|ترمینال|پذیرنده)\D{0,12}(\d{6,15})(?!\d)/);
    if (shop && /اینترنت/.test(text)) return payee('net', 'خرید اینترنتی', shop);
    if (shop) return payee('pos', 'کارت‌خوان', shop);
    // Only a card that is named as the other side; the user's own card is printed too.
    if (!isDeposit && person && /حواله|انتقال/.test(text))
      return { payee: { key: `to:${person}`, kind: 'حواله', person } };
    const other = isDeposit
      ? find(
          /(?:از کارت|از ?ش·ک|کارت مبدا|کارت طرف مقابل|کارت به کارت .*بنام:)\D{0,12}(\d{16})(?!\d)/,
        )
      : find(
          /(?:به کارت|به ش·ک|کارت مقصد|کارت طرف مقابل|کارت به کارت .*بنام:)\D{0,12}(\d{16})(?!\d)/,
        );
    if (other)
      return isDeposit
        ? payee('from', 'واریز کارت‌به‌کارت', other)
        : payee('card', 'کارت‌به‌کارت', other);
  }
  return { payee: { key: '', kind: isDeposit ? 'واریز' : 'برداشت', person } };
}

function personName(text: string): string | undefined {
  const match =
    text.match(/ذینفع ([آ-ی ]{3,40}?) و ?با شماره/) ??
    text.match(/به درخواست ([آ-ی ]{3,40}?) با شماره/) ??
    text.match(/بنام:? (?!از درگاه)(.+?)(?= - | ?از درگاه| ?بانک |$)/) ??
    text.match(/\d{24} ?(?:به|از) (.+?) ش\.پ/) ??
    text.match(/\d{10,} - ([^\d-]{4,40})$/) ??
    text.match(/(?:حواله|انتقال).* گیرنده ([آ-ی ]{3,40}?)(?= بانک |$)/) ??
    text.match(/(?:واریز|حواله|پایا|پل|ساتنا) توسط ([آ-ی ]{3,40}?)(?= بانک |$)/) ??
    text.match(/ توسط ([آ-ی ]{3,40}?)(?=_|$)/) ??
    text.match(/نام کامل طرف مقابل ?: ?([^،,:]{3,40})/);
  const name = match?.[1].trim();
  // Some banks put a card or an IBAN where the name belongs.
  return name && /[آ-ی]/.test(name) ? name : undefined;
}

/** A failed purchase, or a transfer that the other bank sent back. */
export const isReversal = (text: string) =>
  /اصلاح (سند|کارمزد)|برگشت (حواله|انتقال|پایا|پل|ساتنا)/.test(text);
/** The document number that a reversal cancels. */
export const reversedDocument = (text: string) =>
  isReversal(text) ? text.match(/سند(?: شماره)?:? ?(\d+)/)?.[1] : undefined;

/** Rules are looked up by payee, then by the person's name, which stays the same across their accounts. */
export const personKey = (person: string) => `name:${person}`;

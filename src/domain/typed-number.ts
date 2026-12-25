import { normalize, toPersianDigits } from './text';

const UNITS: [RegExp, number][] = [
  [/^(میلیارد|ملیارد|ملیار|billion|bn)$/, 1e9],
  [/^(میلیون|ملیون|million|mil|m)$/, 1e6],
  [/^(هزار|الف|thousand|k)$/, 1e3],
];
const GROUPED = /^\d+(\.\d{3})+$/;
const MOST_DIGITS = 13;

/** The digits of every script stand in a row from zero to nine, so counting back finds the value. */
const latinDigits = (text: string) =>
  text.replace(/\p{Nd}/gu, (digit) => {
    let zero = digit.codePointAt(0)!;
    const code = zero;
    while (/\p{Nd}/u.test(String.fromCodePoint(zero - 1))) zero--;
    return String((code - zero) % 10);
  });

/** Latin digits, a dot for whatever may be a decimal point, and nothing between thousands. */
const plain = (text: string) =>
  normalize(latinDigits(text))
    .toLowerCase()
    .replace(/[٫/]/g, '.')
    .replace(/[,،٬'’`_\s+−-]/g, '');

const withSeparators = (digits: string) =>
  toPersianDigits(
    digits
      .slice(0, MOST_DIGITS)
      .replace(/^0+(?=\d)/, '')
      .replace(/\B(?=(\d{3})+$)/g, '٬'),
  );

/** What a field for an amount shows while someone types, with any keyboard. */
export function showAmount(text: string): string {
  const value = plain(text);
  if (/^\d*$/.test(value) || GROUPED.test(value)) return withSeparators(value.replace(/\./g, ''));
  // Not finished yet, such as «۱٫» or «۲ میل».
  return toPersianDigits(latinDigits(text));
}

/** Tomans, from «۱۵۰۰۰۰۰», «1,500,000», «١٫٥٠٠٫٠٠٠» or «۱٫۵ میلیون». Null while it is not a number. */
export function readAmount(text: string): number | null {
  const isRial = /ریال|rial|irr/.test(plain(text));
  const value = plain(text)
    .replace(/ریال|rials?|irr|تومان|تومن|tomans?/g, '')
    .replace(/\.+$/, '');
  if (!/^\d/.test(value)) return null;
  let sum = 0;
  for (const [, number, word] of value.matchAll(/(\d[\d.]*)([^\d]*)/g)) {
    const unit = word.replace(/^و$|(?<=.)و$/, '');
    const size = unit ? UNITS.find(([name]) => name.test(unit))?.[1] : 1;
    if (!size) return null;
    if (/^\d+$/.test(number)) sum += Number(number) * size;
    else if (size === 1 && GROUPED.test(number)) sum += Number(number.replace(/\./g, ''));
    else if (size > 1 && /^\d+\.\d+$/.test(number)) sum += Number(number) * size;
    else return null;
  }
  const toman = Math.round(isRial ? sum / 10 : sum);
  return toman < 10 ** MOST_DIGITS ? toman : null;
}

/** Once someone leaves the field, «۲ میلیون» becomes the number it means. */
export function finishAmount(text: string): string {
  const amount = readAmount(text);
  return amount === null ? text : withSeparators(String(amount));
}

/** Only the digits, such as those of a card or a day. */
export const readDigits = (text: string) => latinDigits(text).replace(/\D/g, '');
export const showDay = (text: string) => toPersianDigits(readDigits(text).slice(0, 2));
export const showCard = (text: string) =>
  toPersianDigits(
    readDigits(text)
      .slice(0, 16)
      .replace(/(\d{4})(?=\d)/g, '$1 '),
  );

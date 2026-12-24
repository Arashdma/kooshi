const PERSIAN = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC = '٠١٢٣٤٥٦٧٨٩';

/** Folds presentation forms, Arabic letters and non-Latin digits so text can be matched reliably. */
export function normalize(value: unknown): string {
  return String(value ?? '')
    .normalize('NFKC')
    .replace(/[۰-۹]/g, (d) => String(PERSIAN.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(ARABIC.indexOf(d)))
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[ھہە]/g, 'ه')
    .replace(/[\u200e\u200f\u202a-\u202e]/g, '')
    .replace(/[\u200c\s]+/g, ' ')
    .trim();
}

/** Reads the first number in a cell, ignoring separators. The sign may be on either side. */
export function parseNumber(value: unknown): number | null {
  const match = normalize(value)
    .replace(/[,،٬\s]/g, '')
    .match(/[-−+]?\d+(\.\d+)?[-−]?/);
  if (!match) return null;
  const size = Number(match[0].replace(/[-−+]/g, ''));
  return /[-−]/.test(match[0]) ? -size : size;
}

export const toPersianDigits = (value: string) => value.replace(/\d/g, (d) => PERSIAN[Number(d)]);

export const formatNumber = (value: number, decimals = 1) =>
  value.toLocaleString('fa-IR', { maximumFractionDigits: decimals });

/** Rial in, human toman out: «۱٫۲۵ میلیون تومان». */
export function formatMoney(rial: number): string {
  const toman = Math.abs(rial) / 10;
  if (toman >= 1e6) return `${formatNumber(toman / 1e6, 2)} میلیون تومان`;
  if (toman >= 1e3) return `${formatNumber(Math.round(toman / 1e3), 0)} هزار تومان`;
  return `${formatNumber(Math.round(toman), 0)} تومان`;
}

/** Some banks print the family name first. */
export function hasName(text: string, name: string): boolean {
  const words = new Set(normalize(text).split(/[^\p{L}]+/u));
  return text.includes(name) || (name.includes(' ') && name.split(' ').every((w) => words.has(w)));
}

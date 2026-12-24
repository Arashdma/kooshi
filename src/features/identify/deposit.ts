import type { CategoryId, Suggestion } from '../../domain/types';

/** Where money that came in can be from, and what that means for the report. */
export type Source = 'income' | 'share' | 'refund' | 'own' | 'loan' | 'gift';
export const SOURCES: Record<
  Source,
  { label: string; effect: string; name: string; category?: CategoryId }
> = {
  income: { label: 'حقوق یا درآمد', effect: 'درآمد حساب می‌شه', name: '', category: 'income' },
  share: { label: 'دُنگ رفقا', effect: 'از خرج کم می‌شه', name: 'دُنگ دوستان' },
  refund: { label: 'پول خریدم برگشت', effect: 'از خرج کم می‌شه', name: 'برگشت پول' },
  own: { label: 'از حساب خودم', effect: 'حساب نمی‌شه', name: 'حساب خودم', category: 'transfer' },
  loan: { label: 'قرض', effect: 'حساب نمی‌شه', name: 'قرض', category: 'transfer' },
  gift: { label: 'هدیه', effect: 'درآمد حساب می‌شه', name: 'هدیه', category: 'income' },
};
export const SOURCE_IDS = Object.keys(SOURCES) as Source[];

export function sourceOf(suggestion: Suggestion | undefined): Source | undefined {
  if (!suggestion?.category) return undefined;
  if (suggestion.category === 'income') return 'income';
  if (suggestion.category === 'transfer') return 'own';
  return suggestion.name === SOURCES.share.name ? 'share' : 'refund';
}

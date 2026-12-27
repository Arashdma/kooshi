import { readAmount, showAmount } from '../../domain/typed-number';
import type { CategoryId, Part, Rial } from '../../domain/types';

export interface Draft {
  category: CategoryId;
  name: string;
  /** As typed, in toman. One of them may stay empty: it takes what the others leave. */
  toman: string;
}
export const MOST_PARTS = 5;
/** Amounts are typed in toman, so up to one toman of rials is nobody's mistake. */
const ROUNDING = 10;

interface Shares {
  /** What each part gets, in rial and without a sign. Zero while that is not known. */
  amounts: Rial[];
  /** What nobody has typed yet. Below zero when it is more than the whole. */
  left: Rial;
  /** The part that takes the rest. */
  taker?: number;
}
export function shares(drafts: Draft[], total: Rial): Shares {
  const amounts = drafts.map((d) => (readAmount(d.toman) ?? 0) * 10);
  const left = Math.abs(total) - amounts.reduce((sum, a) => sum + a, 0);
  const empty = drafts.flatMap((d, i) => (d.toman.trim() ? [] : [i]));
  if (empty.length === 1 && left > 0)
    return { amounts: amounts.with(empty[0], left), left, taker: empty[0] };
  if (!empty.length && left && Math.abs(left) < ROUNDING)
    return { amounts: amounts.with(0, amounts[0] + left), left: 0 };
  return { amounts, left };
}

/** The parts, or null while they do not add up to the whole. */
export function partsOf(drafts: Draft[], total: Rial): Part[] | null {
  const { amounts, left, taker } = shares(drafts, total);
  if (drafts.length < 2 || amounts.some((a) => a <= 0) || (left !== 0 && taker === undefined))
    return null;
  return drafts.map(({ category, name }, i) => ({
    category,
    name: name.trim(),
    amount: Math.sign(total) * amounts[i],
  }));
}

/** Opened again, the first part is the one that gives way when another changes. */
export const draftsOf = (parts: Part[]): Draft[] =>
  parts.map(({ category, name, amount }, i) => ({
    category,
    name,
    toman: i ? showAmount(String(Math.round(Math.abs(amount) / 10))) : '',
  }));

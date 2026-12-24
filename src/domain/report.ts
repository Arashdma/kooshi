/** Answers the one question the app exists for: where did the money go this month? */
import type { CategoryId, Entry, KnownEntry, Month } from './types';
import { addMonths, dayOf, daysInMonth, monthOf } from './dates';

/** One rent payment would flatten every other day of the chart. */
const FIXED: ReadonlySet<CategoryId> = new Set(['home', 'instalments']);
const NOT_SPENDING: ReadonlySet<CategoryId> = new Set(['income', 'savings', 'transfer']);
export const isSpending = (category: CategoryId) => !NOT_SPENDING.has(category);

export interface Place {
  name: string;
  amount: number;
  count: number;
}
export interface CategoryTotal {
  category: CategoryId;
  amount: number;
  places: Place[];
}
interface MonthReport {
  spent: number;
  income: number;
  saved: number;
  /** Money out that has not been identified yet. */
  unknown: number;
  categories: CategoryTotal[];
  /** Everyday spending per day, without the big fixed payments. Index 0 is day 1. */
  daily: number[];
  /** Change against the previous month, or null when that month is not fully covered. */
  change: number | null;
}

export function monthReport(entries: Entry[], month: Month): MonthReport {
  const inMonth = entries.filter((e) => e.month === month);
  const known = inMonth.filter((e) => e.known);
  const spending = known.filter((e) => isSpending(e.category));
  const total = (list: Entry[]) => -list.reduce((sum, e) => sum + e.amount, 0);
  const of = (category: CategoryId) => total(known.filter((e) => e.category === category));

  const categories = [...Map.groupBy(spending, (e) => e.category)]
    .map(([category, list]) => ({ category, amount: total(list), places: places(list) }))
    .sort((a, b) => b.amount - a.amount);
  const daily = Array.from({ length: daysInMonth(month) }, () => 0);
  for (const e of spending)
    if (monthOf(e.date) === month && e.amount < 0 && !FIXED.has(e.category))
      daily[dayOf(e.date) - 1] -= e.amount;

  const spent = total(spending);
  const previousMonth = addMonths(month, -1);
  const previous = entries.filter(
    (e): e is KnownEntry => e.known && e.month === previousMonth && isSpending(e.category),
  );
  const comparable = coversWholeMonth(entries, previousMonth) && coversWholeMonth(entries, month);
  return {
    spent,
    income: -of('income'),
    saved: of('savings'),
    unknown: inMonth.reduce((sum, e) => sum + (e.known ? 0 : Math.max(0, -e.amount)), 0),
    categories,
    daily,
    change: comparable && total(previous) > 0 ? spent / total(previous) - 1 : null,
  };
}

export interface IncomeReport {
  total: number;
  /** Who paid, biggest first. */
  sources: Place[];
  /** Shares and refunds: already taken off spending. */
  returned: number;
  /** From the user's own accounts, or borrowed. Counts as nothing. */
  moved: number;
  /** Money in that has not been identified yet. */
  unknown: number;
}

/** Only real income is in the total. Everything else that came in is listed apart. */
export function incomeReport(entries: Entry[], month: Month): IncomeReport {
  const total = (list: Entry[]) => list.reduce((sum, e) => sum + e.amount, 0);
  const inMonth = entries.filter((e) => e.month === month);
  const deposits = inMonth.filter((e) => e.amount > 0);
  const known = deposits.filter((e) => e.known);
  // Includes negative rows, such as a salary that was partly taken back.
  const income = inMonth.filter((e): e is KnownEntry => e.known && e.category === 'income');
  return {
    total: total(income),
    sources: places(income)
      .map((p) => ({ ...p, amount: -p.amount }))
      .filter((p) => p.amount > 0),
    returned: total(known.filter((e) => isSpending(e.category))),
    moved: total(known.filter((e) => e.category === 'transfer' && e.payee.key !== 'tag:reversal')),
    unknown: total(deposits.filter((e) => !e.known)),
  };
}

function places(list: KnownEntry[]): Place[] {
  return [...Map.groupBy(list, (e) => e.name)]
    .map(([name, group]) => ({
      name,
      amount: -group.reduce((sum, e) => sum + e.amount, 0),
      count: group.length,
    }))
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
}

/** Comparing with a half-imported month would be misleading. */
function coversWholeMonth(entries: Entry[], month: Month): boolean {
  const days = entries
    .filter((e) => !e.manual && monthOf(e.date) === month)
    .map((e) => dayOf(e.date));
  return days.length > 0 && Math.min(...days) <= 4 && Math.max(...days) >= daysInMonth(month) - 4;
}

/** Every month there is, and the one to open first: the latest that is not just a few loose days. */
export function reportMonths(entries: Entry[]): { months: Month[]; first: Month | undefined } {
  const counts = new Map<Month, number>();
  for (const { month } of entries) counts.set(month, (counts.get(month) ?? 0) + 1);
  const months = [...counts.keys()].sort();
  const most = Math.max(0, ...counts.values());
  return { months, first: months.findLast((m) => counts.get(m)! >= most / 2) };
}

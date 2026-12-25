/** Payments that come back every month, and how much of the next month is gone before it starts. */
import type { CategoryId, Entry, KnownEntry, Month } from './types';
import { addMonths, dayOf, daysInMonth } from './dates';
import { isSpending } from './report';

export interface Recurring {
  id: string;
  category: CategoryId;
  name: string;
  /** What was paid last. */
  amount: number;
  /** The usual day of the month. */
  day: number;
  /** Months it was paid in. */
  months: Month[];
  /** The last price against the one before, or 0 when it is the same. */
  change: number;
  /** Paid already for the month asked about. */
  isPaid: boolean;
}

/** Kinds of spending that are monthly by nature, so two months are enough and the price may vary. */
const MONTHLY: ReadonlySet<CategoryId> = new Set([
  'home',
  'instalments',
  'family',
  'subscriptions',
  'bills',
]);
/** People go back to these because they want to, not because they have to. */
const NEVER: ReadonlySet<CategoryId> = new Set([
  'fees',
  'groceries',
  'eatingOut',
  'clothing',
  'gifts',
]);
const SAME_PRICE = 0.02;

const distance = (a: number, b: number) => Math.min(Math.abs(a - b), 30 - Math.abs(a - b));
const median = (list: number[]) => list.toSorted((a, b) => a - b)[list.length >> 1];
const size = (e: Entry) => Math.abs(e.amount);

/**
 * What will be paid again in `month`. Only months with data say something, so `latest` is the newest
 * month there is; a payment that was not made in the last two of them is over.
 */
export function findRecurring(entries: Entry[], latest: Month, month: Month): Recurring[] {
  const paid = entries.filter(
    (e): e is KnownEntry =>
      e.known &&
      e.amount < 0 &&
      e.month <= month &&
      isSpending(e.category) &&
      !NEVER.has(e.category),
  );
  const groups = [
    ...Map.groupBy(paid, (e) => `${e.category}|${e.name || e.payee.key}`).entries(),
  ].filter(([key]) => !key.endsWith('|'));
  return groups
    .flatMap(([key, list]) => {
      const whole = asRecurring(key, list, latest, month);
      if (whole) return [whole];
      // Two loans at one bank share a name, but each keeps its own size.
      if (!MONTHLY.has(list[0].category)) return [];
      return clusters(list)
        .map((part, i) => asRecurring(`${key}|${i}`, part, latest, month))
        .filter((r) => r !== null);
    })
    .sort((a, b) => b.amount - a.amount);
}

function clusters(list: KnownEntry[]): KnownEntry[][] {
  const found: KnownEntry[][] = [];
  for (const e of list.toSorted((a, b) => size(a) - size(b))) {
    const near = found.at(-1);
    if (near && size(e) <= size(near[0]) * 1.06) near.push(e);
    else found.push([e]);
  }
  return found.length > 1 ? found : [];
}

function asRecurring(
  id: string,
  list: KnownEntry[],
  latest: Month,
  asked: Month,
): Recurring | null {
  const byMonth = Map.groupBy(list, (e) => e.month);
  const months = [...byMonth.keys()].sort();
  const { category, name } = list[0];
  const isMonthly = MONTHLY.has(category);
  if (months.length < (isMonthly ? 2 : 3)) return null;
  if (list.length > months.length * 1.34) return null;
  const last = months.at(-1)!;
  if (last < addMonths(latest, -1)) return null;
  // Months in a row, with at most one that was skipped.
  const span = months.indexOf(last) + 1;
  let expected = 1;
  for (let m = months[0]; m < last; m = addMonths(m, 1)) expected++;
  if (span < expected - 1 || (expected <= 3 && span < expected)) return null;

  const ordered = list.toSorted((a, b) => (a.month + a.date).localeCompare(b.month + b.date));
  const days = ordered.map((e) => dayOf(e.date));
  const day = days.toSorted(
    (a, b) =>
      days.reduce((s, d) => s + distance(a, d), 0) - days.reduce((s, d) => s + distance(b, d), 0),
  )[0];
  const strays = days.filter((d) => distance(d, day) > (isMonthly ? 7 : 4)).length;
  if (strays > days.length / 4) return null;
  const middle = median(ordered.map(size));
  const isFar = (e: Entry) =>
    isMonthly
      ? size(e) > middle * 3 || size(e) < middle / 3
      : Math.abs(size(e) - middle) > middle * 0.25;
  if (ordered.filter(isFar).length > ordered.length / 5) return null;

  const [before, now] = ordered.slice(-2).map(size);
  const change = now / before - 1;
  return {
    id,
    category,
    name,
    amount: now,
    day,
    months,
    change: Math.abs(change) > SAME_PRICE ? change : 0,
    isPaid: months.includes(asked),
  };
}

export interface Ahead {
  month: Month;
  payments: Recurring[];
  /** What is still to be paid, and what was paid in advance. */
  due: number;
  paid: number;
  /** The usual income, or 0 when it is not steady enough to say. */
  income: number;
}

/** The month after the newest one, before it begins. */
export function nextMonth(entries: Entry[], latest: Month): Ahead {
  const month = addMonths(latest, 1);
  const payments = findRecurring(entries, latest, month).map((p) => ({
    ...p,
    day: Math.min(p.day, daysInMonth(month)),
  }));
  const sum = (list: Recurring[]) => list.reduce((s, p) => s + p.amount, 0);
  return {
    month,
    payments: payments.toSorted((a, b) => a.day - b.day),
    due: sum(payments.filter((p) => !p.isPaid)),
    paid: sum(payments.filter((p) => p.isPaid)),
    income: usualIncome(entries, latest),
  };
}

/** The median of the last three months, when none of them is far from it. */
function usualIncome(entries: Entry[], latest: Month): number {
  const totals = [-2, -1, 0]
    .map((step) => addMonths(latest, step))
    .map((month) =>
      entries
        .filter((e) => e.known && e.category === 'income' && e.month === month)
        .reduce((s, e) => s + e.amount, 0),
    )
    .filter((t) => t > 0);
  if (totals.length < 2) return 0;
  const usual = totals.length === 2 ? Math.min(...totals) : median(totals);
  return totals.every((t) => Math.abs(t - usual) <= usual * 0.35) ? usual : 0;
}

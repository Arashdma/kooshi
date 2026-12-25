/** What is different from the month before, and which categories made the difference. */
import type { CategoryId, Entry, KnownEntry, Month } from './types';
import { addMonths, dayOf, daysInMonth, monthOf } from './dates';
import { isSpending } from './report';

export interface Mover {
  category: CategoryId;
  now: number;
  before: number;
  diff: number;
  /** The place that changed the most, when it explains most of the difference. */
  place?: string;
}
export interface Changes {
  /** Up to this day of both months, or null for whole months. */
  until: number | null;
  now: number;
  before: number;
  diff: number;
  movers: Mover[];
}

/** With less than this part of the money known, a comparison would only compare the answers so far. */
const ENOUGH_KNOWN = 0.6;

const total = (list: Entry[]) => -list.reduce((sum, e) => sum + e.amount, 0);

export function monthChanges(entries: Entry[], month: Month, until: number): Changes | null {
  const previous = addMonths(month, -1);
  const spending = (m: Month) =>
    entries.filter(
      (e): e is KnownEntry =>
        e.known &&
        e.month === m &&
        isSpending(e.category) &&
        // Rent paid on the last days of a month counts for the next one, whatever the day.
        (monthOf(e.date) !== m || dayOf(e.date) <= until || until >= daysInMonth(m)),
    );
  const [now, before] = [spending(month), spending(previous)];
  if (!now.length || !before.length || total(before) <= 0) return null;
  const isMostlyKnown = (m: Month, known: number) =>
    known >= (known + unknownIn(entries, m)) * ENOUGH_KNOWN;
  if (!isMostlyKnown(month, total(now)) || !isMostlyKnown(previous, total(before))) return null;
  const categories = new Set([...now, ...before].map((e) => e.category));
  const movers = [...categories]
    .map((category): Mover => {
      const [a, b] = [now, before].map((list) => list.filter((e) => e.category === category));
      const diff = total(a) - total(b);
      const names = new Set([...a, ...b].map((e) => e.name).filter(Boolean));
      const places = [...names].map((name) => ({
        name,
        diff: total(a.filter((e) => e.name === name)) - total(b.filter((e) => e.name === name)),
      }));
      const place = places
        .filter((p) => Math.sign(p.diff) === Math.sign(diff))
        .sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff))[0];
      return {
        category,
        now: total(a),
        before: total(b),
        diff,
        ...(place && Math.abs(place.diff) >= Math.abs(diff) * 0.6 ? { place: place.name } : {}),
      };
    })
    .filter((m) => m.diff !== 0)
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
  return {
    until: until >= daysInMonth(month) ? null : until,
    now: total(now),
    before: total(before),
    diff: total(now) - total(before),
    movers,
  };
}

const unknownIn = (entries: Entry[], month: Month) =>
  total(entries.filter((e) => !e.known && e.amount < 0 && e.month === month));

export interface MonthTotal {
  month: Month;
  spent: number;
  /** Went out, but nobody said yet for what. */
  unknown: number;
  byCategory: { category: CategoryId; amount: number }[];
}
/** The last months up to the newest one, for a chart. */
export function monthTotals(entries: Entry[], months: Month[], count = 6): MonthTotal[] {
  return months.slice(-count).map((month) => {
    const spending = entries.filter(
      (e): e is KnownEntry => e.known && e.month === month && isSpending(e.category),
    );
    const byCategory = [...Map.groupBy(spending, (e) => e.category)]
      .map(([category, list]) => ({ category, amount: total(list) }))
      .filter((c) => c.amount > 0);
    return { month, spent: total(spending), unknown: unknownIn(entries, month), byCategory };
  });
}

/** Finds what is missing from the statements, so an incomplete month is never shown as a complete one. */
import type { Month, Transaction } from './types';
import { addMonths, dayOf, daysBetween, daysInMonth, monthOf } from './dates';

/** Between these two days of one bank something is missing: the balance jumped without a transaction. */
export interface Gap {
  bank: string;
  from: string;
  to: string;
  /** How much the balance moved in the meantime. */
  change: number;
}
interface BankCoverage {
  bank: string;
  /** For each day of the month whether its statement is there. Index 0 is day 1. */
  days: boolean[];
}
export interface Coverage {
  gaps: Gap[];
  /** Banks whose statement stops well before the others do. */
  behind: { bank: string; until: string }[];
  banks: BankCoverage[];
  /** The first day there is anything from, 1 for a month that has its beginning. */
  from: number;
  /** The last day all banks reach. */
  until: number;
  /** Nothing is known to be missing, and the month is over. */
  isWhole: boolean;
}

/** Banks leave small fees out now and then. */
const TOO_SMALL = 100_000;
/** A few days without a transaction at the edge of a month are normal. */
const QUIET_DAYS = 4;

/**
 * Every balance has to continue from another one of the same bank. Rows of one minute can be in any
 * order and two accounts of one bank can be mixed, so loose ends are matched instead of neighbours.
 */
export function findGaps(transactions: Transaction[]): Gap[] {
  return [...Map.groupBy(transactions, (t) => t.bank)].flatMap(([bank, list]) => {
    const rows = list.filter((t) => t.balance !== null);
    if (rows.length < 3 || rows.length < list.length) return [];
    /** Balances that nothing continued from yet, with their day. */
    const open = new Map<number, string[]>();
    const starts: { date: string; balance: number }[] = [];
    const days = [...Map.groupBy(rows, (t) => t.date)].sort(([a], [b]) => a.localeCompare(b));
    for (const [date, today] of days) {
      for (const t of today) open.set(t.balance!, [...(open.get(t.balance!) ?? []), date]);
      for (const t of today) {
        const before = t.balance! - t.amount;
        const ends = open.get(before);
        if (!ends?.length) starts.push({ date, balance: before });
        else if (ends.length === 1) open.delete(before);
        else ends.pop();
      }
    }
    const ends = [...open]
      .flatMap(([balance, dates]) => dates.map((date) => ({ date, balance })))
      .sort((a, b) => a.date.localeCompare(b.date));
    const gaps: Gap[] = [];
    for (const start of starts) {
      // The very first row continues from something nobody has.
      if (start.date === days[0][0]) continue;
      const earlier = ends.findLastIndex((end) => end.date < start.date);
      const i = earlier >= 0 ? earlier : ends.findIndex((end) => end.date === start.date);
      if (i < 0) continue;
      const [end] = ends.splice(i, 1);
      const change = start.balance - end.balance;
      if (Math.abs(change) >= TOO_SMALL)
        gaps.push({ bank, from: end.date, to: start.date, change });
    }
    // A bank whose balances never add up prints something else in that column.
    return gaps.length > Math.max(2, rows.length / 20) ? [] : gaps;
  });
}

export function monthCoverage(transactions: Transaction[], month: Month): Coverage {
  const size = daysInMonth(month);
  const on = (day: number) => `${month}/${String(day).padStart(2, '0')}`;
  const banks = [...Map.groupBy(transactions, (t) => t.bank)].map(([bank, list]) => {
    const dates = [...new Set(list.map((t) => t.date))].sort();
    return { bank, dates, first: dates[0], last: dates.at(-1)! };
  });
  const last = banks.reduce((max, b) => (b.last > max ? b.last : max), '');
  const first = banks.reduce((min, b) => (b.first < min ? b.first : min), '9');
  const allGaps = findGaps(transactions);
  const gaps = allGaps.filter((g) => monthOf(g.from) <= month && monthOf(g.to) >= month);

  const isLate = (b: (typeof banks)[number]) => {
    const silence = daysBetween(b.last, last);
    const usual = Math.max(0, ...b.dates.slice(1).map((date, i) => daysBetween(b.dates[i], date)));
    // Somebody who hardly uses an account, or stopped using it long ago, misses nothing.
    return b.dates.length >= 4 && silence > Math.max(7, 2 * usual) && silence <= 62;
  };
  const late = banks.filter((b) => isLate(b) && b.last < on(size - QUIET_DAYS));
  const shown = banks.filter((b) => b.first <= on(size) && (b.last >= on(1) || late.includes(b)));
  const reach = (b: (typeof banks)[number]) => {
    const end = late.includes(b) ? b.last : last;
    return end < on(1) ? 0 : end >= on(size - QUIET_DAYS) ? size : dayOf(end);
  };
  const begins = first <= on(1 + QUIET_DAYS) ? 1 : dayOf(first);
  const until = Math.min(size, ...shown.map(reach));
  return {
    gaps,
    behind: late.map(({ bank, last }) => ({ bank, until: last })),
    banks: shown.map((b) => ({
      bank: b.bank,
      days: Array.from({ length: size }, (_, i) => {
        const day = on(i + 1);
        const isMissing = allGaps.some(
          (g) =>
            g.bank === b.bank &&
            (daysBetween(g.from, g.to) < 2 ? day === g.to : day > g.from && day < g.to),
        );
        return !isMissing && i + 1 >= begins && i + 1 <= reach(b);
      }),
    })),
    from: begins,
    until,
    isWhole: gaps.length === 0 && begins === 1 && until === size && shown.length > 0,
  };
}

/** Whether two months can be compared, and up to which day: half a month only with half a month. */
export function comparableUntil(transactions: Transaction[], month: Month): number | null {
  const previous = monthCoverage(transactions, addMonths(month, -1));
  const current = monthCoverage(transactions, month);
  const startsLate = current.banks.every((b) => !b.days[0]);
  if (!previous.isWhole || current.gaps.length > 0 || startsLate || current.until < 5) return null;
  return current.until;
}

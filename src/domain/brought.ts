/**
 * A salary is often paid into one account and moved to another to be spent. When only the second one's
 * statement is here, the salary looks like a move between own accounts, and the month like it had no
 * income. Kooshi cannot know, so it finds such money and asks.
 */
import { daysBetween } from './dates';
import type { AppState, Entry } from './types';

/** Less than this in a month is pocket money moved around. */
const ENOUGH = 5e7;
/** Money sent away and back again within this time was not earned. */
const ROUND_TRIP_DAYS = 60;

const accountOf = ({ payee }: Entry) => payee.code || payee.person || payee.key;

/** `isMine` tells whose the other side is; `isSeen` whether that side is in a statement, or it failed. */
export function findBrought(
  entries: Entry[],
  overrides: AppState['overrides'],
  isMine: (entry: Entry) => boolean,
  isSeen: (entry: Entry) => boolean,
): Set<string> {
  const mine = entries.filter((e) => !e.manual && !e.partOf && !isSeen(e) && isMine(e));
  const sent = mine.filter((e) => e.amount < 0);
  const cameBack = (e: Entry) =>
    sent
      .filter(
        (s) =>
          accountOf(s) === accountOf(e) || (!!s.payee.person && s.payee.person === e.payee.person),
      )
      .filter((s) => s.date <= e.date && daysBetween(s.date, e.date) <= ROUND_TRIP_DAYS)
      .reduce((sum, s) => sum - s.amount, 0) >= e.amount;
  /** Saying no once is enough for an account. */
  const refused = new Set(
    entries
      .filter((e) => e.known && e.category === 'transfer' && overrides[e.id]?.certain)
      .map(accountOf),
  );
  const asked = mine.filter(
    (e) =>
      e.amount > 0 &&
      (!e.known || e.category === 'transfer') &&
      !refused.has(accountOf(e)) &&
      !cameBack(e),
  );
  const found = new Set<string>();
  for (const group of Map.groupBy(asked, (e) => `${accountOf(e)} ${e.month}`).values())
    if (group.reduce((sum, e) => sum + e.amount, 0) >= ENOUGH)
      group.forEach((e) => found.add(e.id));
  return found;
}

/** Not `certain`: once the statement of the other account is here, the salary is counted there. */
export const answerBrought = (state: AppState, brought: Entry[], isSalary: boolean): AppState => ({
  ...state,
  overrides: {
    ...state.overrides,
    ...Object.fromEntries(
      brought.map((e) => [
        e.id,
        isSalary
          ? { category: 'income' as const, name: 'حقوق', onlyThis: true }
          : {
              category: 'transfer' as const,
              name: (e.known && e.name) || 'حساب خودم',
              onlyThis: true,
              certain: true,
            },
      ]),
    ),
  },
});

/** Gives a made-up person's statements to Kooshi, answers its questions truthfully, and marks it. */
import { answer, identify, isLearnable } from '../../src/domain/identify';
import { incomeReport, isSpending, monthReport } from '../../src/domain/report';
import { emptyState } from '../../src/domain/state';
import { onlyNew, parseCsv } from '../../src/domain/statement';
import type { AppState, Entry, Profile } from '../../src/domain/types';
import { statementFile, type Person, type Row } from './life';

export interface Marks {
  rows: number;
  /** Questions asked, per month of the statements. */
  questions: number[];
  /** Rows Kooshi called something else without asking. */
  wrong: string[];
  /** Suggestions that were right, out of those given. */
  goodGuesses: number;
  guesses: number;
  /** Months whose totals differ from the truth at the end. */
  totals: string[];
  /** What was asked, to see where questions come from. */
  asked: string[];
}

const keyOf = (bank: string, date: string, time: string, rial: number) =>
  [bank, date, time, rial].join('|');

/** How the user brings the files in. */
export interface Import {
  /** These accounts come only with the last month, all their months at once. */
  late?: number[];
  /** Every file is given again a month later, as people do. */
  twice?: boolean;
  /** Everything on the first day, as somebody new does. */
  atOnce?: boolean;
}

export function mark(
  person: Person,
  profile: Profile = {},
  { late = [], twice, atOnce }: Import = {},
): Marks {
  const truths = new Map<string, Row[]>();
  for (const row of person.rows) {
    const key = keyOf(row.account.bank, row.date, row.time, row.toman * 10);
    truths.set(key, [...(truths.get(key) ?? []), row]);
  }
  const truthOf = (e: Entry) => truths.get(keyOf(e.bank, e.date, e.time, e.amount))?.[0];
  let state: AppState = { ...emptyState(), profile, onboarded: true };
  const marks: Marks = {
    rows: person.rows.length,
    questions: [],
    wrong: [],
    goodGuesses: 0,
    guesses: 0,
    totals: [],
    asked: [],
  };

  const last = person.months.length - 1;
  for (const index of atOnce ? [last] : person.months.keys()) {
    const files = person.accounts.flatMap((account, a) => {
      const isLate = atOnce || late.includes(a);
      const months = isLate
        ? index === last
          ? person.months
          : []
        : person.months.slice(twice ? Math.max(0, index - 1) : index, index + 1);
      return account.isShared
        ? months.map((m) => ({ account, file: statementFile(person, account, m) }))
        : [];
    });
    for (const { account, file } of files) {
      if (!file) continue;
      const statement = parseCsv(file, `${account.bank}.csv`);
      if (
        statement.bank !== account.bank ||
        statement.skippedRows ||
        statement.totals === 'mismatch'
      )
        throw new Error(
          `${account.bank}: read as ${statement.bank}, ${statement.skippedRows} skipped`,
        );
      const fresh = onlyNew(state.transactions, statement.transactions);
      state = {
        ...state,
        transactions: [...state.transactions, ...fresh],
        ownAccounts: [...new Set([...state.ownAccounts, statement.account].filter(Boolean))],
        ownerName: state.ownerName || statement.ownerName,
      };
    }
    // The user goes through the questions one by one, oldest month first.
    let questions = 0;
    for (;;) {
      const entry = identify(state).findLast((e) => !e.known);
      if (!entry || entry.known) break;
      const truth = truthOf(entry)!.truth;
      questions++;
      if (entry.suggestion?.category) {
        marks.guesses++;
        if (entry.suggestion.category === truth.category) marks.goodGuesses++;
      }
      marks.asked.push(
        `${truth.what} | ${entry.bank} | ${entry.payee.key || '-'} | ${entry.suggestion?.category ?? '?'}`,
      );
      // People tick «from now on» for a place, not for a friend who pays for something else each time.
      const isPlace =
        /^(pos|net|broker):/.test(entry.payee.key) || /اجاره|مامان|بین حساب/.test(truth.name);
      state = answer(state, entry, truth, isPlace && isLearnable(entry.payee));
    }
    marks.questions.push(questions);
  }

  const entries = identify(state);
  for (const e of entries) {
    const truth = truthOf(e)?.truth;
    if (!truth) marks.wrong.push(`no such row: ${e.text}`);
    else if (e.known && e.category !== truth.category)
      marks.wrong.push(
        `${truth.what}: ${truth.category} → ${e.category} «${e.name}» | ${e.bank} | ${e.date} ${e.time} ${e.amount / 10} | ${e.text}`,
      );
  }
  if (entries.length !== person.rows.length)
    marks.wrong.push(`${person.rows.length - entries.length} rows are missing`);
  for (const month of person.months) {
    const inMonth = entries
      .filter((e) => e.month === month)
      .map((e) => ({ toman: e.amount / 10, truth: truthOf(e)!.truth }));
    const sum = (pick: (c: Row['truth']['category']) => boolean) =>
      inMonth.filter((r) => pick(r.truth.category)).reduce((total, r) => total + r.toman, 0);
    const [spent, income] = [-sum(isSpending), sum((c) => c === 'income')];
    const got = [monthReport(entries, month).spent / 10, incomeReport(entries, month).total / 10];
    if (Math.round(got[0]) !== Math.round(spent))
      marks.totals.push(`${month} spent ${got[0]}, truth ${spent}`);
    if (Math.round(got[1]) !== Math.round(income))
      marks.totals.push(`${month} income ${got[1]}, truth ${income}`);
  }
  return marks;
}

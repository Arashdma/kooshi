import { describe, expect, test } from 'vitest';
import { identify } from '../src/domain/identify';
import { emptyState } from '../src/domain/state';
import { onlyNew, parseCsv } from '../src/domain/statement';
import type { Profile, Transaction } from '../src/domain/types';
import { makePerson, statementFile, type Habits } from './life/life';
import { mark, type Import } from './life/mark';

const PEOPLE = 10;
const usual = { hidden: [], rents: true, salaryDay: 1, hasLoan: true, hasCustomers: false };
const lives: { who: string; habits: Habits; profile: Profile; bring?: Import }[] = [
  {
    who: 'an employee with six accounts',
    habits: { ...usual, banks: ['بانکینو', 'سامان', 'پاسارگاد', 'ملت', 'ملی', 'خاورمیانه'] },
    profile: { living: 'rent', paidAt: 'start', instalments: 'some', sendsTo: 'family' },
  },
  {
    who: 'someone who leaves two accounts out',
    habits: {
      ...usual,
      banks: ['ملی', 'سامان', 'پاسارگاد'],
      hidden: ['ملت', 'خاورمیانه'],
      salaryDay: 28,
    },
    profile: { living: 'rent', paidAt: 'end', instalments: 'some', paidBy: 'friends' },
  },
  {
    who: 'a freelancer',
    habits: {
      ...usual,
      banks: ['سامان', 'بانکینو', 'ملت'],
      hidden: ['ملی'],
      rents: false,
      salaryDay: 30,
      hasLoan: false,
      hasCustomers: true,
    },
    profile: { living: 'own', paidAt: 'varies', instalments: 'none', paidBy: 'customers' },
  },
  {
    who: 'two accounts at one bank and two jobs, with no answers at the start',
    habits: { ...usual, banks: ['سامان', 'سامان', 'ملی', 'ملت'], hasSecondJob: true },
    profile: {},
  },
  {
    who: 'files that come late and more than once',
    habits: {
      ...usual,
      banks: ['بانکینو', 'سامان', 'پاسارگاد', 'خاورمیانه'],
      hidden: ['ملی'],
      salaryDay: 29,
    },
    profile: { living: 'rent', paidAt: 'end', instalments: 'some', sendsTo: 'savings' },
    bring: { late: [0, 2], twice: true },
  },
  {
    who: 'someone new who brings everything on the first day',
    habits: {
      ...usual,
      banks: ['بانکینو', 'سامان', 'پاسارگاد', 'ملت', 'ملی'],
      hidden: ['خاورمیانه'],
      hasSecondJob: true,
    },
    profile: {},
    bring: { atOnce: true },
  },
];

describe.each(lives)('four months of $who', ({ habits, profile, bring }) => {
  const marks = Array.from({ length: PEOPLE }, (_, i) =>
    mark(makePerson(i + 1, habits), profile, bring),
  );
  test('nothing is called something it was not', () =>
    expect(marks.flatMap((m) => m.wrong)).toEqual([]));
  test('spending and income are right to the toman', () =>
    expect(marks.flatMap((m) => m.totals)).toEqual([]));
  test.runIf(!bring?.atOnce)('Kooshi asks less and less', () => {
    const average = (month: number) =>
      marks.reduce((sum, m) => sum + m.questions[month], 0) / marks.length;
    expect(average(0)).toBeLessThan(18);
    expect(average(3)).toBeLessThan(average(0) / 2);
  });
});

test('a whole year at once, in any order, gives the same answers', () => {
  const habits: Habits = {
    ...usual,
    banks: ['بانکینو', 'سامان', 'پاسارگاد', 'ملت', 'ملی'],
    hidden: [],
    salaryDay: 28,
  };
  for (let seed = 1; seed <= 4; seed++) {
    const person = makePerson(seed, habits, '1404/09', 12);
    const files = person.accounts.flatMap((a) =>
      person.months.map((m) => statementFile(person, a, m)),
    );
    const results = [files, files.toReversed()].map((order) => {
      const transactions: Transaction[] = [];
      for (const file of order)
        if (file) transactions.push(...onlyNew(transactions, parseCsv(file, 'x.csv').transactions));
      const state = {
        ...emptyState(),
        transactions,
        ownerName: person.owner,
        ownAccounts: person.accounts.map((a) => a.iban),
      };
      return identify(state)
        .map((e) => [e.bank, e.date, e.time, e.amount, e.known && e.category].join('|'))
        .sort();
    });
    expect(results[0]).toHaveLength(person.rows.length);
    expect(results[0]).toEqual(results[1]);
  }
});

import { describe, expect, test } from 'vitest';
import { monthChanges } from '../src/domain/changes';
import { comparableUntil, findGaps, monthCoverage } from '../src/domain/coverage';
import { addMonths, daysInMonth } from '../src/domain/dates';
import { demoState } from '../src/domain/demo';
import { identify } from '../src/domain/identify';
import { findRecurring, nextMonth } from '../src/domain/recurring';
import { monthReport } from '../src/domain/report';
import { emptyState, parseState } from '../src/domain/state';
import { onlyNew, parseCsv } from '../src/domain/statement';
import type { AppState, Entry, Transaction } from '../src/domain/types';
import { makePerson, statementFile, type Habits, type Person } from './life/life';
import { shop, transaction } from './helpers';

const habits: Habits = {
  banks: ['سامان', 'بانکینو', 'ملی', 'پاسارگاد'],
  hidden: ['ملت'],
  rents: true,
  salaryDay: 1,
  hasLoan: true,
  hasCustomers: false,
};
const PEOPLE = Array.from({ length: 25 }, (_, i) => i + 1);
/** Everything a person has, without the files that `isLost` names. */
function read(person: Person, isLost = (_bank: number, _month: number) => false): Transaction[] {
  const all: Transaction[] = [];
  person.accounts.forEach((account, a) =>
    person.months.forEach((month, m) => {
      const file = account.isShared && !isLost(a, m) && statementFile(person, account, month);
      if (file) all.push(...onlyNew(all, parseCsv(file, `${account.bank}.csv`).transactions));
    }),
  );
  return all;
}
/** Kooshi after every question was answered truthfully. */
function truth(person: Person, transactions: Transaction[]): Entry[] {
  const key = (bank: string, date: string, time: string, rial: number) =>
    [bank, date, time, rial].join('|');
  const rows = new Map(
    person.rows.map((r) => [key(r.account.bank, r.date, r.time, r.toman * 10), r.truth]),
  );
  return identify({
    ...emptyState(),
    transactions,
    overrides: Object.fromEntries(
      transactions.map((t) => {
        const { category, name } = rows.get(key(t.bank, t.date, t.time, t.amount))!;
        return [t.id, { category, name }];
      }),
    ),
  });
}

describe('what is missing', () => {
  test('complete statements never raise a false alarm, whatever the bank', () => {
    for (const seed of PEOPLE) {
      const person = makePerson(seed, habits);
      expect(findGaps(read(person))).toEqual([]);
      for (const m of person.months)
        expect(monthCoverage(read(person), m), `${seed} ${m}`).toMatchObject({
          isWhole: true,
          behind: [],
        });
    }
  });
  test('two accounts at one bank do not look like a hole', () => {
    for (const seed of PEOPLE)
      expect(
        findGaps(read(makePerson(seed, { ...habits, banks: ['سامان', 'سامان', 'ملی'] }))),
      ).toEqual([]);
  });
  test('a month that was left out is found, at the right bank', () => {
    for (const seed of PEOPLE) {
      const person = makePerson(seed, habits);
      const gaps = findGaps(read(person, (a, m) => a === 1 && m === 2));
      expect(
        gaps.map((g) => g.bank),
        String(seed),
      ).toEqual(['بانکینو']);
      expect([gaps[0].from.slice(0, 7), gaps[0].to.slice(0, 7)]).toEqual([
        person.months[1],
        person.months[3],
      ]);
    }
  });
  test('a week cut out of a month is found, and the month is not whole', () => {
    for (const seed of PEOPLE) {
      const person = makePerson(seed, habits);
      const rows = read(person).filter(
        (t) => !(t.bank === 'بانکینو' && t.date > '1405/07/10' && t.date < '1405/07/18'),
      );
      const { gaps, isWhole, banks } = monthCoverage(rows, '1405/07');
      expect(gaps).toHaveLength(1);
      expect(isWhole).toBe(false);
      expect(banks.find((b) => b.bank === 'بانکینو')!.days[13]).toBe(false);
      expect(banks.find((b) => b.bank === 'سامان')!.days[13]).toBe(true);
      expect(monthCoverage(rows, '1405/05').isWhole).toBe(true);
    }
  });
  test('one lost row shows, and a missing fee of the bank does not', () => {
    const row = (day: number, toman: number, balance: number) =>
      transaction(`1405/09/${String(day).padStart(2, '0')}`, toman, 'خرید', {
        balance: balance * 10,
      });
    const rows = [
      row(1, -100e3, 900e3),
      row(5, -200e3, 700e3),
      row(9, -50e3, 650e3),
      row(12, -50e3, 600e3),
    ];
    expect(findGaps(rows)).toEqual([]);
    expect(findGaps(rows.filter((_, i) => i !== 1))).toMatchObject([{ change: -2e6 }]);
    expect(findGaps([rows[0], row(5, -200e3, 699_280), row(9, -50e3, 649_280)])).toEqual([]);
  });
  test('a statement that stops early is named, and half a month is compared with half', () => {
    const person = makePerson(3, habits);
    const [last] = person.months.slice(-1);
    const one = read(person).filter((t) => !(t.bank === 'بانکینو' && t.date > `${last}/12`));
    expect(monthCoverage(one, last)).toMatchObject({
      isWhole: false,
      behind: [{ bank: 'بانکینو' }],
    });
    const all = read(person).filter((t) => t.date <= `${last}/12`);
    const until = monthCoverage(all, last).until;
    expect(until).toBeGreaterThan(9);
    expect(until).toBeLessThan(13);
    expect(comparableUntil(all, last)).toBe(until);
  });
  test('a month that only has its end says so', () => {
    const person = makePerson(6, habits);
    const [month] = person.months;
    const rows = read(person).filter((t) => t.date >= `${month}/20`);
    expect(monthCoverage(rows, month)).toMatchObject({ isWhole: false, gaps: [] });
    expect(monthCoverage(rows, month).from).toBeGreaterThanOrEqual(20);
    expect(monthCoverage(rows, person.months[1])).toMatchObject({ isWhole: true, from: 1 });
    expect(comparableUntil(rows, person.months[1])).toBeNull();
  });
  test('nothing is compared with a month that is not there', () => {
    const person = makePerson(4, habits);
    expect(comparableUntil(read(person), person.months[0])).toBeNull();
    expect(comparableUntil(read(person), person.months[1])).toBe(daysInMonth(person.months[1]));
  });
});

describe('what changed', () => {
  test('the movers add up to the difference, for everybody', () => {
    for (const seed of PEOPLE) {
      const person = makePerson(seed, habits);
      const entries = truth(person, read(person));
      const [, , before, month] = person.months;
      const changes = monthChanges(entries, month, daysInMonth(month))!;
      expect(changes.movers.reduce((s, m) => s + m.diff, 0)).toBe(changes.diff);
      expect(changes.diff).toBe(
        monthReport(entries, month).spent - monthReport(entries, before).spent,
      );
      expect(changes.until).toBeNull();
    }
  });
  test('names the place behind it', () => {
    const entries = identify({
      ...emptyState(),
      transactions: [
        shop('1405/08/05', 100e3, '90000001'),
        shop('1405/09/05', 100e3, '90000001'),
        shop('1405/09/08', 4e6, '90000002'),
      ],
      rules: {
        'pos:90000001': { category: 'groceries', name: 'نونوایی' },
        'pos:90000002': { category: 'clothing', name: 'پالتو' },
      },
    });
    expect(monthChanges(entries, '1405/09', 30)).toMatchObject({
      diff: 4e7,
      movers: [{ category: 'clothing', diff: 4e7, place: 'پالتو' }],
    });
    expect(monthChanges(entries, '1405/09', 6)).toMatchObject({ diff: 0, until: 6 });
  });
});

describe('what comes back every month', () => {
  test('rent, film, gym, mother and loan are found; markets, cafes and clothes are not', () => {
    for (const seed of PEOPLE) {
      const person = makePerson(seed, habits);
      const entries = truth(person, read(person));
      const latest = person.months.at(-1)!;
      const names = findRecurring(entries, latest, addMonths(latest, 1)).map((r) => r.name);
      for (const name of ['اجاره', 'اشتراک فیلم', 'باشگاه', 'مامان', 'قسط وام'])
        expect(names, `${seed}`).toContain(name);
      for (const name of [
        'سوپرمارکت محل',
        'نونوایی',
        'کافه',
        'ساندویچی',
        'لباس‌فروشی',
        'کارمزد بانک',
      ])
        expect(names, `${seed}`).not.toContain(name);
    }
  });
  const monthly = (name: string, day: number, tomans: number[], category = 'instalments') =>
    tomans.map((toman, i) => ({
      t: shop(
        `1405/0${9 - tomans.length + 1 + i}/${String(day).padStart(2, '0')}`,
        toman,
        '90000009',
      ),
      label: { category, name },
    }));
  const state = (rows: ReturnType<typeof monthly>): AppState => ({
    ...emptyState(),
    transactions: rows.map((r) => r.t),
    overrides: Object.fromEntries(rows.map((r) => [r.t.id, r.label])) as AppState['overrides'],
  });
  const found = (rows: ReturnType<typeof monthly>) =>
    findRecurring(identify(state(rows)), '1405/09', '1405/10');
  test('two loans with one name stay two', () => {
    expect(
      found([...monthly('قسط', 5, [3e6, 3e6, 3e6]), ...monthly('قسط', 20, [8e6, 8e6, 8e6])]).map(
        (r) => [r.amount, r.day],
      ),
    ).toEqual([
      [8e7, 20],
      [3e7, 5],
    ]);
  });
  test('a price that went up, one that stopped, and a place visited twice by chance', () => {
    expect(found(monthly('اینترنت', 10, [500e3, 500e3, 650e3], 'bills'))[0].change).toBeCloseTo(
      0.3,
    );
    const over = monthly('باشگاه', 3, [1e6, 1e6, 1e6, 1e6, 1e6], 'health').slice(0, 3);
    expect(found(over)).toEqual([]);
    expect(found(monthly('کافه', 8, [400e3, 410e3], 'eatingOut'))).toEqual([]);
  });
  test('the next month knows what was paid early and what is left of the income', () => {
    const rows = monthly('اجاره', 3, [20e6, 20e6, 20e6], 'home');
    const early = {
      t: shop('1405/09/29', 5e6),
      label: { category: 'instalments', name: 'قسط', month: '1405/10' },
    };
    const before = {
      t: shop('1405/08/29', 5e6),
      label: { category: 'instalments', name: 'قسط', month: '1405/09' },
    };
    const pay = ['07', '08', '09'].map((m) => ({
      t: transaction(`1405/${m}/01`, 90e6, 'واریز حقوق'),
      label: { category: 'income', name: 'حقوق' },
    }));
    const ahead = nextMonth(identify(state([...rows, early, before, ...pay])), '1405/09');
    expect(ahead).toMatchObject({ month: '1405/10', due: 2e8, paid: 5e7, income: 9e8 });
  });
  test('the demo has something to show', () => {
    const ahead = nextMonth(identify(demoState()), '1405/09');
    expect(ahead.payments.length).toBeGreaterThanOrEqual(5);
    expect(ahead.due).toBeLessThan(ahead.income);
  });
});

describe('a payment for several things', () => {
  const t = shop('1405/09/05', 3e6, '90000001');
  const other = shop('1405/09/15', 1e6, '90000001');
  const parts = [
    { category: 'home' as const, name: 'ظرف', amount: -2e7 },
    { category: 'gifts' as const, name: 'کادو', amount: -1e7 },
  ];
  const state: AppState = {
    ...emptyState(),
    transactions: [t, other],
    overrides: { [t.id]: { category: 'home', name: 'ظرف', parts } },
  };
  test('counts in each category, and teaches nothing about the shop', () => {
    const report = monthReport(identify(state), '1405/09');
    expect(report.categories.map((c) => [c.category, c.amount])).toEqual([
      ['home', 2e7],
      ['gifts', 1e7],
    ]);
    expect(report.unknown).toBe(1e7);
  });
  test('survives saving, and broken parts are left out', () => {
    expect(parseState(JSON.parse(JSON.stringify(state))).overrides[t.id].parts).toEqual(parts);
    const broken = {
      ...state,
      overrides: { [t.id]: { category: 'home', name: '', parts: [parts[0], { amount: 'x' }] } },
    };
    expect(parseState(broken).overrides[t.id].parts).toBeUndefined();
    const wrong: AppState = {
      ...state,
      overrides: { [t.id]: { category: 'home', name: '', parts: [parts[0], parts[0]] } },
    };
    expect(monthReport(identify(wrong), '1405/09').spent).toBe(3e7);
  });
});

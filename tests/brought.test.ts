import { expect, test } from 'vitest';
import { answerBrought } from '../src/domain/brought';
import { answer, identify, withRule } from '../src/domain/identify';
import { incomeReport } from '../src/domain/report';
import { emptyState } from '../src/domain/state';
import type { AppState, Transaction } from '../src/domain/types';
import { transaction } from './helpers';

const ME = 'رضا نمونه پور';
const MINE = '000000000000000000000005';
const THEIRS = '000000000000000000000006';
const from = (date: string, toman: number, account = MINE, name = ME, extra = {}) =>
  transaction(date, toman, `انتقال وجه آنی از شبا${account}از ${name}`, {
    bank: 'سامان',
    ...extra,
  });
const to = (date: string, toman: number, account = MINE, name = ME) =>
  transaction(date, -toman, `انتقال وجه آنی به شبا${account}به ${name}`, { bank: 'سامان' });
const stateOf = (transactions: Transaction[], extra: Partial<AppState> = {}): AppState => ({
  ...emptyState(),
  transactions,
  ownerName: ME,
  profile: { paidAt: 'end' },
  ...extra,
});
const brought = (state: AppState) => identify(state).filter((e) => e.brought);
const income = (state: AppState, month = '1405/09') =>
  incomeReport(identify(state), month).total / 10;
/** As after answering «my own account» some time ago. */
const known = (transactions: Transaction[]) => {
  const state = stateOf(transactions);
  const entry = identify(state).find((e) => e.amount > 0)!;
  return { ...state, rules: withRule({}, entry, { category: 'transfer', name: 'حساب خودم' }) };
};

test('a salary moved here from an account without a statement is asked about', () => {
  const state = known([from('1405/09/03', 70_000_000), from('1405/09/04', 20_000_000)]);
  expect(brought(state)).toHaveLength(2);
  expect(income(state)).toBe(0);
  const yes = answerBrought(state, brought(state), true);
  expect(income(yes)).toBe(90_000_000);
  expect(brought(yes)).toEqual([]);
});
test('it is counted once when the other statement comes later', () => {
  const moved = from('1405/09/03', 100_000_000, MINE, ME, { time: '10:30' });
  const state = known([moved]);
  const yes = answerBrought(state, brought(state), true);
  const other = [
    transaction('1405/09/01', 101_000_000, 'واریز حقوق آبان', { bank: 'خاورمیانه' }),
    transaction('1405/09/03', -100_000_000, `انتقال وجه پل گیرنده ${ME} بانک سامان`, {
      bank: 'خاورمیانه',
      time: '10:30',
    }),
  ];
  const both = { ...yes, transactions: [...yes.transactions, ...other] };
  expect(income(both)).toBe(101_000_000);
  expect(brought(both)).toEqual([]);
});
test('saying no is remembered for that account', () => {
  const state = known([from('1405/09/03', 50_000_000), from('1405/10/03', 60_000_000)]);
  const first = brought(state).filter((e) => e.month === '1405/09');
  const no = answerBrought(state, first, false);
  expect(brought(no)).toEqual([]);
  expect(income(no)).toBe(0);
});
test('money that only went and came back, small change and other people are left alone', () => {
  expect(brought(known([to('1405/08/20', 80_000_000), from('1405/09/03', 80_000_000)]))).toEqual(
    [],
  );
  expect(brought(known([from('1405/09/03', 640_000)]))).toEqual([]);
  expect(brought(stateOf([from('1405/09/03', 90_000_000, THEIRS, 'سارا نمونه نژاد')]))).toEqual([]);
});
test('somebody new is asked at once, and nothing is learned from the answer', () => {
  const state = stateOf([from('1405/09/03', 90_000_000), from('1405/10/03', 90_000_000)]);
  const [, entry] = identify(state);
  expect(entry).toMatchObject({ known: false, brought: true });
  const next = answer(state, entry, { category: 'income', name: 'حقوق' }, false);
  expect(income(next)).toBe(90_000_000);
  expect(identify(next).filter((e) => !e.known)).toHaveLength(1);
  const own = answer(state, entry, { category: 'transfer', name: 'حساب خودم' }, true);
  expect(brought(own)).toEqual([]);
});

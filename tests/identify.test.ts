import { describe, expect, test } from 'vitest';
import {
  answer,
  byImportance,
  identify,
  rememberAnswers,
  suggestByRoutine,
} from '../src/domain/identify';
import { emptyState, parseState } from '../src/domain/state';
import { onlyNew } from '../src/domain/statement';
import type { AppState, CategoryId, Entry, Transaction } from '../src/domain/types';
import { cardTransfer, shop, transaction } from './helpers';

const run = (transactions: Transaction[], state: Partial<AppState> = {}) => {
  const entries = identify({ ...emptyState(), transactions, ...state });
  return transactions.map((t) => entries.find((e) => e.id === t.id)!);
};
const category = (entry: Entry) => (entry.known ? entry.category : undefined);
const suggestion = (entry: Entry) => (entry.known ? undefined : entry.suggestion);

describe('remembering payees', () => {
  const azar = shop('1405/09/05', 300_000);
  const dey = shop('1405/10/05', 400_000);
  test('one answer is applied to the same terminal next month', () => {
    const entries = run([azar, dey], {
      overrides: { [azar.id]: { category: 'groceries', name: 'نانوایی' } },
    });
    expect(entries[1]).toMatchObject({ known: true, category: 'groceries', name: 'نانوایی' });
  });
  test('an answer for one transaction only is not remembered', () => {
    const entries = run([azar, dey], {
      overrides: { [azar.id]: { category: 'groceries', name: '', onlyThis: true } },
    });
    expect(entries[1].known).toBe(false);
  });
  test('conflicting answers are asked again', () => {
    const third = shop('1405/10/06', 100_000);
    const overrides = {
      [azar.id]: { category: 'groceries', name: '' },
      [dey.id]: { category: 'gifts', name: '' },
    } as const;
    expect(run([azar, dey, third], { overrides })[2].known).toBe(false);
  });
  test('a person is recognised on another card', () => {
    const other = cardTransfer('1405/10/01', 18_000_000, '5022290000000009');
    expect(
      category(
        run([other], { rules: { 'name:مالک نمونه': { category: 'home', name: 'اجاره' } } })[0],
      ),
    ).toBe('home');
  });
  test('answers survive removing the transactions', () => {
    const state = {
      ...emptyState(),
      transactions: [azar],
      overrides: { [azar.id]: { category: 'groceries', name: 'نانوایی' } as const },
    };
    expect(category(run([dey], { rules: rememberAnswers(state) })[0])).toBe('groceries');
  });
  test('an unusually large purchase at a known place is asked about', () => {
    const small = [1, 2, 3, 4].map((d) => shop(`1405/09/0${d}`, 50_000));
    const large = shop('1405/09/20', 4_000_000);
    const entries = run([...small, large], {
      rules: { 'pos:90000001': { category: 'groceries', name: '' } },
    });
    expect(entries[4]).toMatchObject({ known: false, unusual: true });
  });
});

describe('answer', () => {
  const small = [1, 2, 3, 4].map((d) => shop(`1405/09/0${d}`, 50_000));
  const large = shop('1405/09/20', 4_000_000);
  const state = { ...emptyState(), transactions: [...small, large] };
  const asked = identify(state).find((e) => e.id === large.id)!;
  const label = { category: 'groceries', name: 'فروشگاه' } as const;
  test('a remembered answer settles the transaction and everything else there', () => {
    expect(identify(answer(state, asked, label, true)).every((e) => e.known)).toBe(true);
  });
  test('otherwise only the one transaction is settled', () => {
    expect(identify(answer(state, asked, label, false)).filter((e) => e.known)).toHaveLength(1);
  });
});

describe('over several months', () => {
  /** Adds a statement the way the app does, and returns only its entries. */
  const importInto = (state: AppState, statement: Transaction[]) => {
    const next = {
      ...state,
      transactions: [...state.transactions, ...onlyNew(state.transactions, statement)],
    };
    const ids = new Set(statement.map((t) => t.id));
    return { next, entries: identify(next).filter((e) => ids.has(e.id)) };
  };
  const answerAll = (state: AppState, category: CategoryId, name: string) =>
    identify(state).reduce((s, e) => (e.known ? s : answer(s, e, { category, name }, true)), state);

  test.each([
    ['terminal', (date: string) => shop(date, 300_000)],
    [
      'gateway',
      (date: string) => transaction(date, -300_000, 'خرید کالا و خدمات از اینترنت 90000030 نمونه'),
    ],
    ['card', (date: string) => cardTransfer(date, 300_000)],
    [
      'account',
      (date: string) =>
        transaction(date, -300_000, `انتقال وجه به شبا ${'2'.repeat(24)} به گیرنده`),
    ],
  ])('a %s named in Mehr is still known in Azar, after saving and reopening', (_, make) => {
    let { next: state } = importInto(emptyState(), [make('1405/07/05')]);
    state = answerAll(state, 'health', 'باشگاه');
    state = parseState(JSON.parse(JSON.stringify(state)));
    const { entries } = importInto(state, [make('1405/09/05')]);
    expect(entries).toMatchObject([
      { known: true, category: 'health', name: 'باشگاه', month: '1405/09' },
    ]);
  });
  test('correcting the payee later wins from then on', () => {
    let { next: state } = importInto(emptyState(), [shop('1405/07/05', 300_000)]);
    state = answerAll(state, 'health', 'باشگاه');
    const august = importInto(state, [shop('1405/08/05', 300_000)]);
    state = answer(august.next, august.entries[0], { category: 'clothing', name: 'بوتیک' }, true);
    expect(importInto(state, [shop('1405/09/05', 300_000)]).entries[0]).toMatchObject({
      category: 'clothing',
    });
  });
  test('transfers to a known person may be of any size', () => {
    const { next } = importInto(emptyState(), [cardTransfer('1405/09/01', 50_000)]);
    const state = answerAll(next, 'family', 'خواهرم');
    expect(importInto(state, [cardTransfer('1405/09/09', 9_000_000)]).entries[0].known).toBe(true);
  });
  test('a single small purchase is enough to question a huge one', () => {
    const { next } = importInto(emptyState(), [shop('1405/09/01', 50_000)]);
    const state = answerAll(next, 'groceries', 'بوفه');
    expect(importInto(state, [shop('1405/09/09', 4_000_000)]).entries[0]).toMatchObject({
      known: false,
      unusual: true,
    });
  });
});

describe('recognising without help', () => {
  test('salary at the end of a month counts for the next one', () => {
    expect(run([transaction('1405/09/30', 90_000_000, 'واریز حقوق')])[0]).toMatchObject({
      category: 'income',
      month: '1405/10',
    });
  });
  test('salary on the first stays in its month', () => {
    expect(run([transaction('1405/09/01', 90_000_000, 'واریز حقوق')])[0].month).toBe('1405/09');
  });
  test('moving money to an own account is not spending', () => {
    const account = '1'.repeat(24);
    const move = transaction('1405/09/03', -5_000_000, `انتقال وجه به شبا ${account} به مالک`);
    expect(category(run([move], { ownAccounts: [account] })[0])).toBe('transfer');
  });
  test('a failed purchase and its reversal cancel out', () => {
    const failed = shop('1405/09/03', 200_000, '90000001', { documentNo: '777' });
    const reversal = transaction('1405/09/03', 200_000, 'اصلاح سند شماره: 777');
    expect(run([failed, reversal]).map(category)).toEqual(['transfer', 'transfer']);
  });
});

describe('suggestions', () => {
  const profile = { onTheWay: 'groceries' } as const;
  // 1405/10/01 is a Tuesday, 1405/10/04 a Friday.
  const at = (date: string, time: string) => ({ date, time, amount: -8_000_000 });
  test('shopping on the way home follows the routine', () => {
    expect(suggestByRoutine(at('1405/10/01', '18:30'), profile)?.category).toBe('groceries');
    expect(
      suggestByRoutine(at('1405/10/01', '18:30'), { ...profile, onTheWay: 'eatingOut' })?.category,
    ).toBe('eatingOut');
  });
  test('the routine does not apply on Friday or without an answer', () => {
    expect(suggestByRoutine(at('1405/10/04', '18:30'), profile)).toBeUndefined();
    expect(suggestByRoutine(at('1405/10/01', '18:30'), {})).toBeUndefined();
  });
  test('rent is only suggested to people who rent', () => {
    const rent = cardTransfer('1405/10/01', 18_000_000);
    expect(suggestion(run([rent], { profile: { living: 'rent' } })[0])?.category).toBe('home');
    expect(suggestion(run([rent], { profile: { living: 'family' } })[0])).toBeUndefined();
  });
  test('regular transfers follow the answer about who gets them', () => {
    const sent = cardTransfer('1405/10/12', 5_000_000);
    const guess = (sendsTo: 'family' | 'savings' | 'both' | 'nobody') =>
      suggestion(run([sent], { profile: { sendsTo } })[0])?.category;
    expect([guess('family'), guess('savings'), guess('nobody')]).toEqual([
      'family',
      'savings',
      undefined,
    ]);
    // With a name it is a person.
    expect(guess('both')).toBe('family');
  });
  test('a withdrawal by the bank is an instalment only for people who have them', () => {
    const taken = transaction('1405/10/12', -6_000_000, 'برداشت');
    expect(suggestion(run([taken], { profile: { instalments: 'some' } })[0])?.category).toBe(
      'instalments',
    );
    expect(suggestion(run([taken], { profile: { instalments: 'none' } })[0])).toBeUndefined();
  });
  test('small deposits are a share of the bill unless customers or an employer pay', () => {
    const received = transaction('1405/10/12', 900_000, 'واریز');
    const guess = (paidBy?: 'friends' | 'customers' | 'both' | 'employer') =>
      suggestion(run([received], { profile: { paidBy } })[0])?.category;
    expect([guess(), guess('friends')]).toEqual(['eatingOut', 'eatingOut']);
    expect([guess('customers'), guess('employer')]).toEqual(['income', 'income']);
    expect(guess('both')).toBe('eatingOut');
    const large = transaction('1405/10/12', 9_000_000, 'واریز');
    expect(suggestion(run([large], { profile: { paidBy: 'both' } })[0])?.category).toBe('income');
  });
});

test('a salary at the end of the month counts for the next, unless it is paid at the start', () => {
  const salary = transaction('1405/09/28', 90_000_000, 'واریز حقوق');
  const month = (paidAt?: 'end' | 'start' | 'never') =>
    run([salary], { profile: { paidAt } })[0].month;
  expect([month(), month('end'), month('start')]).toEqual(['1405/10', '1405/10', '1405/09']);
});

describe('banks whose wording is not known in full', () => {
  const at = (toman: number, text: string) =>
    transaction('1405/02/20', toman, text, { bank: 'پاسارگاد' });
  test('money sent to a broker is an investment, and is remembered', () => {
    const [entry] = run([at(-5_000_000, 'سند خرید کالا در کسب و کار "کارگزاری نمونه"')]);
    expect(entry.payee.key).toBe('broker:نمونه');
    expect(suggestion(entry)).toMatchObject({ category: 'savings', name: 'کارگزاری نمونه' });
  });
  test('a loan is not income, and paying it back is an instalment', () => {
    const [loan, payment] = run([
      at(300_000_000, 'پرداخت تسهیلات قرض الحسنه 1'),
      at(-10_000_000, 'TO LOAN REPAYMENT:1'),
    ]);
    expect([category(loan), category(payment)]).toEqual(['transfer', 'instalments']);
  });
  test('own cards and cash are not a share from friends', () => {
    const card = '5022290000000004';
    const deposit = at(400_000, `انتقال به کارت شماره کارت طرف مقابل : ${card}`);
    const paid = transaction('1405/02/01', -1_000, `خرید با کارت ${card}`);
    expect(suggestion(run([deposit])[0])).toMatchObject({ category: 'eatingOut' });
    expect(run([deposit, paid]).map(category)).toContain('transfer');
    expect(suggestion(run([at(200_000, 'نقدی 1000')])[0])).toMatchObject({ category: 'transfer' });
  });
  test('the owner is recognised with the family name first', () => {
    const own = [at(5_000_000, 'واریز پایا توسط نمونه سارا رضا')];
    expect(suggestion(run(own, { ownerName: 'سارا نمونه' })[0])).toMatchObject({
      category: 'transfer',
    });
    expect(suggestion(run(own, { ownerName: 'سارا نمونه‌ای' })[0])).toMatchObject({
      category: 'income',
    });
  });
  test('money sent to the owner’s own name is not asked about', () => {
    const sent = at(-5_000_000, 'برداشت حواله پل 140502010000000000001 گیرنده سارا نمونه بانک ملت');
    expect(category(run([sent], { ownerName: 'سارا نمونه' })[0])).toBe('transfer');
    expect(category(run([sent], { ownerName: 'رضا آزمایشی' })[0])).toBeUndefined();
  });
});

describe('a salary that is moved to another own account', () => {
  const at = (time: string, toman: number, bank: string, text = 'انتقال') =>
    transaction('1405/02/12', toman, text, { time, bank });
  const sent = at('09:03', -100_000_000, 'بانکینو');
  const received = at('09:05', 100_000_000, 'سامان');
  const asIncome = { [received.id]: { category: 'income' as const, name: 'حقوق' } };
  test('counts once, even when it was called income before', () => {
    expect(run([received], { overrides: asIncome }).map(category)).toEqual(['income']);
    expect(run([sent, received], { overrides: asIncome }).map(category)).toEqual([
      'transfer',
      'transfer',
    ]);
  });
  test('the same tracking number joins them, even a day later', () => {
    const on = (date: string, toman: number, bank: string, number: string) =>
      transaction(date, toman, `پایا ${number}`, { bank });
    const out = on('1405/02/12', -100_000_000, 'خاورمیانه', '140502120000000001');
    const into = on('1405/02/13', 100_000_000, 'پاسارگاد', '140502120000000001');
    const other = on('1405/02/13', 100_000_000, 'پاسارگاد', '140502120000000002');
    expect(run([out, into]).map(category)).toEqual(['transfer', 'transfer']);
    expect(run([out, other]).map(category)).toEqual([undefined, undefined]);
  });
  test('an own account is known by the end of its IBAN', () => {
    const sent = transaction('1405/02/12', -5_000_000, 'به 990120000000000000000009');
    expect(category(run([sent], { ownAccounts: ['0000000000009'] })[0])).toBe('transfer');
  });
  test('needs two banks and about the same time', () => {
    const later = at('11:00', 100_000_000, 'سامان');
    const sameBank = at('09:04', 100_000_000, 'بانکینو');
    expect(run([sent, later]).map(category)).toEqual([undefined, undefined]);
    expect(run([sent, sameBank]).map(category)).toEqual([undefined, undefined]);
  });
  test('not when a row names somebody else', () => {
    const toFriend = at(
      '09:03',
      -100_000_000,
      'بانکینو',
      'انتقال به کارت 5022290000000004 دوست نمونه',
    );
    const byCard = (card: string) =>
      at('09:05', 100_000_000, 'سامان', `انتقال از اینترنت از ک ${card}`);
    // 603799 is Melli, and the money left Bankino.
    expect(run([sent, byCard('6037990000000009')]).map(category)).toEqual([undefined, undefined]);
    expect(run([sent, byCard('5859470000000009')]).map(category)).toEqual(['transfer', 'transfer']);
    expect(run([toFriend, received]).map(category)).toEqual([undefined, undefined]);
  });
  test('of two equal ones, the first to arrive is the other half', () => {
    const again = at('09:09', 100_000_000, 'سامان');
    const entries = run([sent, again, received]);
    expect(entries.filter((e) => e.known).map((e) => e.id)).toEqual(
      expect.arrayContaining([sent.id, received.id]),
    );
    expect(entries.find((e) => e.id === again.id)?.known).toBe(false);
  });
  test('the user has the last word', () => {
    const certain = { [received.id]: { ...asIncome[received.id], certain: true } };
    expect(run([sent, received], { overrides: certain }).map(category)).toContain('income');
  });
});

describe('things Kooshi knows by itself', () => {
  const at = (toman: number, text: string, extra = {}) =>
    transaction('1405/02/01', toman, text, { bank: 'ملت', ...extra });
  test('interest, bills and mobile credit', () => {
    const known = (toman: number, text: string) => category(run([at(toman, text)])[0]);
    expect(known(50_000, 'واریز سود سپرده کوتاه مدت')).toBe('income');
    expect(known(-90_000, 'پرداخت قبض 1234567890')).toBe('bills');
    expect(known(-20_000, 'خرید شارژ مستقیم')).toBe('bills');
    expect(known(400_000, 'واریز یارانه نقدی')).toBe('income');
    expect(known(20_000_000, 'واریز عیدی و پاداش')).toBe('income');
    expect(known(3_000_000, 'تسویه پذیرنده شاپرک')).toBe('income');
  });
  test('a failed purchase, by amount, when the bank does not name the document', () => {
    const paid = at(-300_000, 'خرید از پایانه 90000001', { time: '10:00' });
    const back = at(300_000, 'اصلاح سند شماره: 777', { time: '10:04' });
    const elsewhere = at(-300_000, 'خرید از پایانه 90000001', { time: '10:00', bank: 'ملی' });
    expect(run([paid, back]).map(category)).toEqual(['transfer', 'transfer']);
    expect(run([elsewhere, back]).filter((e) => e.known)).toHaveLength(1);
  });
  test('somebody who pays for the same thing three times, until it is a lot more', () => {
    const from = (toman: number) => at(toman, 'انتقال از کارت 5022290000000004');
    const [a, b, c, d, big] = [5e6, 6e6, 5e6, 7e6, 90e6].map(from);
    const customer = { category: 'income' as const, name: 'مشتری' };
    const overrides = { [a.id]: customer, [b.id]: customer };
    const find = (o: AppState['overrides'], id: string) =>
      run([a, b, c, d, big], { overrides: o }).find((e) => e.id === id)?.known;
    expect(find(overrides, d.id)).toBe(false);
    expect(find({ ...overrides, [c.id]: customer }, d.id)).toBe(true);
    expect(find({ ...overrides, [c.id]: customer }, big.id)).toBe(false);
  });
  test('something lent that comes back', () => {
    const lent = at(-8_000_000, 'انتقال به کارت 5022290000000004');
    const back = at(8_000_000, 'انتقال از کارت 5022290000000004', { date: '1405/03/01' });
    const overrides = { [lent.id]: { category: 'transfer' as const, name: 'قرض', onlyThis: true } };
    expect(
      suggestion(run([lent, back], { overrides }).find((e) => e.id === back.id)!),
    ).toMatchObject({
      category: 'transfer',
      name: 'قرض',
    });
  });
});

describe('what the user says about their routine', () => {
  const at = (date: string, toman: number, text: string, time = '12:00') =>
    transaction(date, toman, text, { bank: 'ملت', time });
  test('cash is written down by the user, or counts as spent', () => {
    const cash = at('1405/02/01', -2_000_000, 'برداشت وجه از خودپرداز 1234');
    expect(suggestion(run([cash])[0])).toMatchObject({ category: 'transfer' });
    expect(suggestion(run([cash], { profile: { cash: 'spent' } })[0])).toMatchObject({
      category: 'groceries',
    });
  });
  test('rent in the middle of the month', () => {
    const rent = cardTransfer('1405/02/15', 20_000_000);
    const guess = (rentAt?: 'middle') =>
      suggestion(run([rent], { profile: { living: 'rent', rentAt } })[0])?.category;
    expect([guess('middle'), guess()]).toEqual(['home', undefined]);
  });
  test('a second fixed income is asked about once', () => {
    const [first, second] = [
      at('1405/02/27', 18_000_000, 'واریز پل 1'),
      at('1405/03/28', 18_000_000, 'واریز پل 2'),
    ];
    const overrides = { [first.id]: { category: 'income' as const, name: 'کار دوم' } };
    const known = (otherIncome?: 'fixed') =>
      run([first, second], { overrides, profile: { otherIncome } }).filter((e) => e.known).length;
    expect([known(), known('fixed')]).toEqual([1, 2]);
  });
  test('lunch at work', () => {
    const buy = shop('1405/10/01', 300_000, '90000001', { time: '13:00' });
    const guess = (lunch: 'out' | 'brought') =>
      suggestByRoutine(buy, { onTheWay: 'groceries', lunch })?.category;
    expect([guess('out'), guess('brought')]).toEqual(['eatingOut', 'groceries']);
  });
  test('money from a card of the user that Kooshi has no statement of', () => {
    const card = '6037990000000009';
    const back = at('1405/02/01', 400_000, `انتقال از کارت ${card}`);
    expect(category(run([back], { ownCards: [card] })[0])).toBe('transfer');
    expect(category(run([back])[0])).toBeUndefined();
  });
});

test('the place that settles the most money is asked about first', () => {
  const often = ['1405/01/02', '1405/02/02', '1405/03/02'].map((d) => shop(d, 900_000, '90000001'));
  const once = shop('1405/03/05', 2_000_000, '90000002');
  const unknown = run([...often, once]).filter((e) => !e.known);
  expect(unknown.sort(byImportance(unknown))[0].payee.code).toBe('90000001');
});

describe('the wording of banks that were added later', () => {
  const read = (text: string, toman: number) => {
    const [entry] = run([transaction('1405/09/05', toman, text, { bank: 'رفاه' })]);
    return [entry.payee.kind, entry.payee.code, entry.payee.person];
  };
  test('a transfer together with its fee is a transfer', () =>
    expect(read('انتقال وجه به ش·ک6037990000000002وکارمزدش·پ001', -10_000)).toEqual([
      'کارت‌به‌کارت',
      '6037990000000002',
      undefined,
    ]));
  test('a card or an IBAN in place of the name is not a name', () =>
    expect(read('کارت به کارت نمونه بنام: 6037990000000002', 10_000)).toEqual([
      'واریز کارت‌به‌کارت',
      '6037990000000002',
      undefined,
    ]));
  test('names the other side of a transfer between banks', () => {
    const end = 'با شماره شبای IR990120000000000000000009 وشرح نمونه';
    const [out, back] = [
      read(`برداشت برای دستور پرداخت به مقصد بانک نمونه وذینفع سارا نمونه و${end}`, -10_000),
      read(`واریز برای دستور پرداخت به درخواست سارا نمونه ${end}`, 10_000),
    ];
    expect([out[2], back[2]]).toEqual(['سارا نمونه', 'سارا نمونه']);
  });
  test('a large deposit that names a fee is not a fee', () =>
    expect(run([transaction('1405/09/05', 4_000_000, 'کارمزد ابطال ضمانت')])[0].known).toBe(false));
});

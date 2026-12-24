import { describe, expect, test } from 'vitest';
import { onlyNew, parseCsv, parsePages, type PositionedText } from '../src/domain/statement';
import { shop } from './helpers';

const CSV = `شماره حساب,ریال
تاریخ,ساعت,شرح,واریز,برداشت,مانده
۱۴۰۵/۰۹/۰۱,۰۹:۱۰,واریز حقوق,"۹۰۰,۰۰۰,۰۰۰",۰,"۹۵۰,۰۰۰,۰۰۰"
۱۴۰۵/۹/۲,18:05,"خرید از پایانه فروش 90000001, نمونه",0,"1,250,000","948,750,000"
بدون تاریخ,,چیزی,0,5,0`;

describe('parseCsv', () => {
  const statement = parseCsv(CSV, 'sample.csv');
  test('reads signed amounts, Persian digits and quoted commas', () => {
    expect(statement.transactions.map((t) => [t.date, t.time, t.amount])).toEqual([
      ['1405/09/01', '09:10', 900_000_000],
      ['1405/09/02', '18:05', -1_250_000],
    ]);
  });
  test('reports rows it could not read', () => expect(statement.skippedRows).toBe(1));
  test('converts toman statements to rial', () => {
    expect(parseCsv(CSV.replace('ریال', 'تومان'), 'x.csv').transactions[1].amount).toBe(
      -12_500_000,
    );
  });
  test('returns nothing for an unrelated file', () =>
    expect(parseCsv('a,b\n1,2', 'x.csv').transactions).toEqual([]));
});

describe('parsePages', () => {
  const row = (y: number, cells: [string, number][]): PositionedText[] =>
    cells.map(([text, x]) => ({ text, x, y, width: 0 }));
  const page = (withdrawalTotal: string) => [
    ...row(10, [
      ['جمع کل واریز', 300],
      ['5,000,000', 200],
    ]),
    ...row(20, [
      ['جمع کل برداشت', 300],
      [withdrawalTotal, 200],
    ]),
    ...row(50, [
      ['ردیف', 500],
      ['تاریخ', 430],
      ['شرح', 300],
      ['واریز', 200],
      ['برداشت', 120],
      ['مانده', 40],
    ]),
    ...row(80, [
      ['1', 500],
      ['1405/09/01', 430],
      ['واریز', 300],
      ['5,000,000', 200],
      ['0', 120],
      ['5,000,000', 40],
    ]),
    ...row(110, [
      ['2', 500],
      ['1405/09/02', 430],
      ['خرید از پایانه', 300],
      ['0', 200],
      ['2,000,000', 120],
      ['3,000,000', 40],
    ]),
    ...row(118, [['فروش 90000001', 300]]),
  ];
  test('rebuilds rows, wrapped lines included, and checks the printed totals', () => {
    const statement = parsePages([page('2,000,000')], 'sample.pdf');
    expect(statement.transactions.map((t) => [t.amount, t.text])).toEqual([
      [5_000_000, 'واریز'],
      [-2_000_000, 'خرید از پایانه فروش 90000001'],
    ]);
    expect(statement.totals).toBe('match');
  });
  test('notices when the totals differ', () =>
    expect(parsePages([page('9,000,000')], 'x.pdf').totals).toBe('mismatch'));
});

describe('onlyNew', () => {
  const [a, b, c] = [shop('1405/09/01', 100), shop('1405/09/02', 200), shop('1405/09/03', 300)];
  test('skips what is already there', () => expect(onlyNew([a, b], [a, b, c])).toEqual([c]));
  test('skips repeats inside one file', () => expect(onlyNew([], [a, a])).toEqual([a]));
  test('recognises a row whose balance changed because the bank reordered it', () => {
    expect(onlyNew([a, b], [{ ...a, id: 'other balance' }, c])).toEqual([c]);
  });
  test('keeps two real purchases that look the same', () => {
    const twin = { ...a, id: 'twin' };
    expect(onlyNew([a], [a, twin])).toEqual([twin]);
  });
});

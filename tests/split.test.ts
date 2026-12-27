import { expect, test } from 'vitest';
import { draftsOf, partsOf, shares, type Draft } from '../src/features/transactions/split';

const TOTAL = -1_000_000;
const drafts = (...toman: string[]): Draft[] =>
  toman.map((t, i) => ({ category: i ? 'groceries' : 'eatingOut', name: ` ${i} `, toman: t }));
const amounts = (...toman: string[]) => partsOf(drafts(...toman), TOTAL)?.map((p) => p.amount);

test('an empty part takes the rest, wherever it is', () => {
  expect(amounts('', '۴۰٬۰۰۰')).toEqual([-600_000, -400_000]);
  expect(amounts('60 هزار', '')).toEqual([-600_000, -400_000]);
  expect(amounts('10000', '', '20000')).toEqual([-100_000, -700_000, -200_000]);
});
test('waits until the parts add up to the whole', () => {
  expect(amounts('', '')).toBeUndefined();
  expect(amounts('60000', '30000')).toBeUndefined();
  expect(amounts('', '100000')).toBeUndefined();
  expect(amounts('', '0')).toBeUndefined();
  expect(amounts('60000', '40000')).toEqual([-600_000, -400_000]);
});
test('says what is left, also when it is too much', () => {
  expect(shares(drafts('', ''), TOTAL).left).toBe(1_000_000);
  expect(shares(drafts('60000', ''), TOTAL).left).toBe(400_000);
  expect(shares(drafts('90000', '30000'), TOTAL).left).toBe(-200_000);
});
test('a few rials do not get in the way', () =>
  expect(partsOf(drafts('60000', '40000'), -1_000_005)?.map((p) => p.amount)).toEqual([
    -600_005, -400_000,
  ]));
test('opened again, it is the same to the toman, and still the whole', () => {
  const parts = partsOf(drafts('60000', '', '10000'), -1_000_005)!;
  const again = partsOf(draftsOf(parts), -1_000_005)!;
  expect(again.reduce((sum, p) => sum + p.amount, 0)).toBe(-1_000_005);
  expect(again.every((p, i) => Math.abs(p.amount - parts[i].amount) < 10)).toBe(true);
});

import { expect, test } from 'vitest';
import { answer, identify } from '../src/domain/identify';
import { monthReport } from '../src/domain/report';
import { emptyState } from '../src/domain/state';
import { sourceOf } from '../src/features/identify/deposit';
import { shop, transaction } from './helpers';

test('a suggestion opens on the matching source', () => {
  expect(sourceOf({ category: 'income', reason: '' })).toBe('income');
  expect(sourceOf({ category: 'transfer', reason: '' })).toBe('own');
  expect(sourceOf({ category: 'eatingOut', name: 'دُنگ دوستان', reason: '' })).toBe('share');
  expect(sourceOf({ category: 'clothing', name: 'برگشت پول', reason: '' })).toBe('refund');
  expect(sourceOf(undefined)).toBeUndefined();
});
test('a share lowers spending, income does not, and a loan counts for neither', () => {
  const dinner = shop('1405/10/05', 900_000);
  const received = transaction('1405/10/06', 300_000, 'واریز');
  const report = (category: 'eatingOut' | 'income' | 'transfer') => {
    let state = { ...emptyState(), transactions: [dinner, received] };
    const entry = (id: string) => identify(state).find((e) => e.id === id)!;
    state = answer(state, entry(dinner.id), { category: 'eatingOut', name: '' }, false);
    state = answer(state, entry(received.id), { category, name: '' }, false);
    const { spent, income } = monthReport(identify(state), '1405/10');
    return [spent / 10, income / 10];
  };
  expect(report('eatingOut')).toEqual([600_000, 0]);
  expect(report('income')).toEqual([900_000, 300_000]);
  expect(report('transfer')).toEqual([900_000, 0]);
});

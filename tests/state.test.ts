import { describe, expect, test } from 'vitest';
import { demoState } from '../src/domain/demo';
import { emptyState, parseState } from '../src/domain/state';

const roundTrip = (value: unknown) => parseState(JSON.parse(JSON.stringify(value)));

describe('parseState', () => {
  test('keeps a saved state as it was', () => {
    expect(roundTrip(demoState())).toEqual({ ...demoState(), profile: {} });
  });
  test.each([null, [], 'text', {}, { version: 3 }, { version: 99, transactions: [], rules: {} }])(
    'rejects %j',
    (value) => {
      expect(() => parseState(value)).toThrow();
    },
  );
  test('drops damaged and unknown content', () => {
    const state = roundTrip({
      ...emptyState(),
      transactions: [
        { id: 'x', date: 'yesterday', amount: 1 },
        { id: 'y', date: '1405/09/01', amount: '5' },
        null,
      ],
      rules: {
        'pos:1': { category: 'yachts', name: 'x' },
        'pos:2': { category: 'gifts', name: 7 },
      },
      profile: { living: 'castle', paidAt: 99 },
      budget: { groceries: 5 },
    });
    expect(state.transactions).toEqual([]);
    expect(state.rules['pos:1']).toBeUndefined();
    expect(state.rules['pos:2']).toEqual({ category: 'gifts', name: '' });
    expect(state.profile).toEqual({});
    expect(state).not.toHaveProperty('budget');
  });
  test('upgrades version 2 and leaves budgets behind', () => {
    const state = parseState({
      txs: [
        {
          id: 'a',
          date: '1405/09/01',
          time: '10:00',
          amt: -500,
          text: 'خرید',
          doc: '1',
          bal: 9,
          src: 'سامان',
        },
      ],
      rules: { 'card:1': { cat: 'rent', name: 'اجاره', next: true } },
      over: { a: { cat: 'other', name: 'کفش' } },
      manual: [],
      own: ['123'],
      owner: 'نمونه',
      names: { wife: 'همسر' },
      budget: { home: 20 },
      pay: 100,
      goal: 25,
    });
    expect(state.transactions[0]).toMatchObject({
      amount: -500,
      bank: 'سامان',
      documentNo: '1',
      balance: 9,
    });
    expect(state.rules['card:1']).toEqual({ category: 'home', name: 'اجاره', forNextMonth: true });
    expect(state.overrides.a.category).toBe('clothing');
    expect(state.categoryNames).toEqual({ family: 'همسر' });
    expect(Object.keys(state)).not.toEqual(expect.arrayContaining(['budget']));
  });
});

test('the choice to have no sounds is kept, and older files have sounds', () => {
  expect(parseState({ ...emptyState(), muted: true }).muted).toBe(true);
  const { muted: _, ...older } = emptyState();
  expect(parseState(older).muted).toBe(false);
});

import { expect, test } from 'vitest';
import { emptyState, parseState } from '../src/domain/state';
import { MORE_QUESTIONS, profileFor, QUESTIONS } from '../src/features/onboarding/questions';

const ALL = [...QUESTIONS, ...MORE_QUESTIONS];

test('the start stays short', () => expect(QUESTIONS).toHaveLength(6));
test('each question settles one thing the app uses', () => {
  const settled = ALL.map((q) => new Set(q.answers.flatMap((a) => Object.keys(a.profile))));
  expect(settled.every((keys) => keys.size === 1)).toBe(true);
  expect(new Set(settled.flatMap((keys) => [...keys])).size).toBe(ALL.length);
});
test('every answer survives being saved', () => {
  for (const answer of ALL.flatMap((q) => q.answers)) {
    const state = { ...emptyState(), profile: profileFor([answer]) };
    expect(parseState(JSON.parse(JSON.stringify(state))).profile).toEqual(answer.profile);
  }
});

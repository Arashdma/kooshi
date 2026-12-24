import { expect, test } from 'vitest';
import {
  personaFor,
  profileFor,
  QUESTIONS,
  questionsFor,
  type Answer,
} from '../src/features/onboarding/questions';

/** Every way through the questions. */
function* paths(answers: Answer[] = []): Generator<Answer[]> {
  const next = questionsFor(profileFor(answers))[answers.length];
  if (!next) return yield answers;
  for (const answer of next.answers) yield* paths([...answers, answer]);
}
const all = [...paths()];

test('only commuters are asked about the way home', () => {
  const lengths = new Set(all.map((p) => `${profileFor(p).day}:${p.length}`));
  expect([...lengths].sort()).toEqual([
    `commute:${QUESTIONS.length}`,
    `remote:${QUESTIONS.length - 2}`,
    `shifts:${QUESTIONS.length - 2}`,
  ]);
});
test('every path ends in a persona and each persona is within reach', () => {
  const counts = Map.groupBy(all, (p) => personaFor(p));
  expect([...counts.keys()].sort()).toEqual(['blindfold', 'host', 'saver', 'shopper']);
  for (const list of counts.values()) expect(list.length / all.length).toBeGreaterThan(0.1);
});

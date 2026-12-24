import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { LINKS } from '../src/features/settings/links';

test('the Mac app opens exactly the links the page shows', () => {
  const swift = readFileSync('macos/ExternalLink.swift', 'utf8');
  const allowed = [...swift.matchAll(/"((?:https|mailto):[^"]+)"/g)].map(([, url]) => url);
  expect(allowed.sort()).toEqual(Object.values(LINKS).sort());
});

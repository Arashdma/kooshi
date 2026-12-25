import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { LINKS } from '../src/features/settings/links';

test.each(['macos/ExternalLink.swift', 'windows/ExternalLink.cs', 'linux/links.c'])(
  '%s opens exactly the links the page shows',
  (file) => {
    const code = readFileSync(file, 'utf8');
    const allowed = [...code.matchAll(/"((?:https|mailto):[^"]+)"/g)].map(([, url]) => url);
    expect(allowed.sort()).toEqual(Object.values(LINKS).sort());
  },
);

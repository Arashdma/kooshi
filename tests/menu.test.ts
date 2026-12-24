import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { MENU_COMMANDS } from '../src/app/menu-commands';

test('the menu bar and the page know the same commands', () => {
  const swift = readFileSync('macos/MainMenu.swift', 'utf8');
  const names = [...swift.matchAll(/^ {4}case (.+)$/gm)].flatMap(([, list]) => list.split(', '));
  expect(names.sort()).toEqual([...MENU_COMMANDS].sort());
});

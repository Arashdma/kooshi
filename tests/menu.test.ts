import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { commandFor, MENU_COMMANDS } from '../src/app/menu-commands';

test('the menu bar and the page know the same commands', () => {
  const swift = readFileSync('macos/MainMenu.swift', 'utf8');
  const names = [...swift.matchAll(/^ {4}case (.+)$/gm)].flatMap(([, list]) => list.split(', '));
  expect(names.sort()).toEqual([...MENU_COMMANDS].sort());
});

test('Windows shortcuts go by the place of the key, and leave other keys alone', () => {
  const keys = { altKey: false, shiftKey: false, metaKey: false, repeat: false };
  expect(commandFor({ ...keys, ctrlKey: true, code: 'KeyF' })).toBe('find');
  expect(commandFor({ ...keys, ctrlKey: false, code: 'KeyF' })).toBeUndefined();
  expect(commandFor({ ...keys, ctrlKey: true, code: 'KeyC' })).toBeUndefined();
  // AltGr arrives as Ctrl with Alt.
  expect(commandFor({ ...keys, ctrlKey: true, altKey: true, code: 'KeyS' })).toBeUndefined();
});

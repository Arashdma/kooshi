/** What the Mac menu bar can ask for. The names are the same in `macos/MainMenu.swift`. */
export const MENU_COMMANDS = [
  'addStatement',
  'addCash',
  'backup',
  'restore',
  'find',
  'report',
  'income',
  'identify',
  'transactions',
  'settings',
  'previousMonth',
  'nextMonth',
] as const;

/** Windows has no menu bar here, so the page listens for the shortcuts of the Mac menu itself. */
const SHORTCUTS: Record<string, (typeof MENU_COMMANDS)[number]> = {
  KeyO: 'addStatement',
  KeyN: 'addCash',
  KeyS: 'backup',
  KeyF: 'find',
  Digit1: 'report',
  Digit2: 'income',
  Digit3: 'identify',
  Digit4: 'transactions',
  Comma: 'settings',
  BracketLeft: 'previousMonth',
  BracketRight: 'nextMonth',
};
type Keys = Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey' | 'repeat'>;

/** Goes by the place of the key, so it also works with a Persian keyboard. */
export const commandFor = (keys: Keys): (typeof MENU_COMMANDS)[number] | undefined =>
  keys.ctrlKey && !keys.altKey && !keys.shiftKey && !keys.metaKey && !keys.repeat
    ? SHORTCUTS[keys.code]
    : undefined;

export type MenuCommand = (typeof MENU_COMMANDS)[number];

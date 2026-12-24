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
export type MenuCommand = (typeof MENU_COMMANDS)[number];

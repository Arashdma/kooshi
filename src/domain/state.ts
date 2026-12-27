/** The saved state: defaults, validation of anything read from disk, and upgrades from older versions. */
import type {
  AppState,
  CategoryId,
  ManualEntry,
  Override,
  Part,
  Profile,
  Rule,
  Transaction,
} from './types';
import { isCategory } from './categories';

/** Well-known online gateways, so nobody has to identify them. */
const KNOWN_GATEWAYS: Record<string, Rule> = {
  'net:05169102': { category: 'groceries', name: 'اکالا' },
  'net:14432560': { category: 'groceries', name: 'اسنپ‌مارکت' },
  'net:14594032': { category: 'eatingOut', name: 'اسنپ‌فود' },
  'net:06702557': { category: 'instalments', name: 'قسط اسنپ‌پی', forNextMonth: true },
};

export const emptyState = (): AppState => ({
  version: 3,
  transactions: [],
  rules: { ...KNOWN_GATEWAYS },
  overrides: {},
  manual: [],
  ownAccounts: [],
  ownCards: [],
  ownerName: '',
  categoryNames: {},
  profile: {},
  onboarded: false,
  muted: false,
  backup: { count: 0 },
  demo: false,
});

/** Throws when the value is not a Kooshi file. Anything unknown inside a valid file is dropped. */
export function parseState(value: unknown): AppState {
  if (!isObject(value)) throw new Error('not a state file');
  const raw = 'version' in value ? value : upgradeFromV2(value);
  if (raw.version !== 3 || !Array.isArray(raw.transactions) || !isObject(raw.rules))
    throw new Error('not a state file');
  const profile = isObject(raw.profile) ? raw.profile : {};
  return {
    version: 3,
    transactions: raw.transactions.map(readTransaction).filter((t) => t !== null),
    rules: { ...KNOWN_GATEWAYS, ...readRecord(raw.rules, readRule) },
    overrides: readRecord(raw.overrides, readOverride),
    manual: Array.isArray(raw.manual) ? raw.manual.map(readManual).filter((m) => m !== null) : [],
    ownAccounts: Array.isArray(raw.ownAccounts)
      ? raw.ownAccounts.filter((a) => typeof a === 'string')
      : [],
    ownCards: Array.isArray(raw.ownCards)
      ? raw.ownCards.filter((c) => typeof c === 'string' && /^\d{16}$/.test(c))
      : [],
    ownerName: text(raw.ownerName),
    categoryNames: readRecord(raw.categoryNames, (name, id) =>
      isCategory(id) && typeof name === 'string' && name ? name : null,
    ),
    profile: readProfile(profile),
    onboarded: raw.onboarded === true,
    muted: raw.muted === true,
    backup: readBackup(raw.backup),
    demo: raw.demo === true,
  };
}

/* ------------------------------- Validation ------------------------------ */

type Raw = Record<string, unknown>;
const isObject = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value : '');
const isDate = (value: unknown): value is string =>
  typeof value === 'string' && /^1[34]\d\d\/\d\d\/\d\d$/.test(value);
const isMonth = (value: unknown): value is string =>
  typeof value === 'string' && /^1[34]\d\d\/(0[1-9]|1[0-2])$/.test(value);
const oneOf = <T extends string>(value: unknown, options: T[]) => options.find((o) => o === value);

function readRecord<T>(
  value: unknown,
  read: (item: unknown, key: string) => T | null,
): Record<string, T> {
  if (!isObject(value)) return {};
  const entries = Object.entries(value).map(([key, item]) => [key, read(item, key)] as const);
  return Object.fromEntries(entries.filter((e): e is readonly [string, T & {}] => e[1] !== null));
}
function readRule(value: unknown): Rule | null {
  if (!isObject(value) || !isCategory(value.category)) return null;
  const rule: Rule = { category: value.category, name: text(value.name) };
  if (value.forNextMonth === true) rule.forNextMonth = true;
  if (value.anyAmount === true) rule.anyAmount = true;
  return rule;
}
function readOverride(value: unknown): Override | null {
  if (!isObject(value) || !isCategory(value.category)) return null;
  const override: Override = { category: value.category, name: text(value.name) };
  if (isMonth(value.month)) override.month = value.month;
  if (value.onlyThis === true) override.onlyThis = true;
  if (value.certain === true) override.certain = true;
  if (Array.isArray(value.parts)) {
    const parts = value.parts.map(readPart).filter((p) => p !== null);
    if (parts.length > 1 && parts.length === value.parts.length) override.parts = parts;
  }
  return override;
}
function readPart(value: unknown): Part | null {
  if (!isObject(value) || !isCategory(value.category) || !Number.isFinite(value.amount))
    return null;
  return { category: value.category, name: text(value.name), amount: value.amount as number };
}
function readBackup(value: unknown): AppState['backup'] {
  const raw = isObject(value) ? value : {};
  const day = (v: unknown) => (/^20\d\d-\d\d-\d\d$/.test(text(v)) ? text(v) : undefined);
  const [at, remindFrom] = [day(raw.at), day(raw.remindFrom)];
  return {
    count: Number.isFinite(raw.count) ? (raw.count as number) : 0,
    ...(at && { at }),
    ...(remindFrom && { remindFrom }),
  };
}
function readTransaction(value: unknown): Transaction | null {
  if (!isObject(value) || !isDate(value.date) || !Number.isFinite(value.amount) || !text(value.id))
    return null;
  return {
    id: text(value.id),
    date: value.date,
    time: /^\d\d:\d\d$/.test(text(value.time)) ? text(value.time) : '',
    amount: value.amount as number,
    text: text(value.text),
    documentNo: text(value.documentNo),
    balance: Number.isFinite(value.balance) ? (value.balance as number) : null,
    bank: text(value.bank),
  };
}
function readManual(value: unknown): ManualEntry | null {
  const label = readOverride(value);
  if (
    !label ||
    !isObject(value) ||
    !isDate(value.date) ||
    !Number.isFinite(value.amount) ||
    !text(value.id)
  )
    return null;
  return {
    id: text(value.id),
    date: value.date,
    amount: value.amount as number,
    category: label.category,
    name: label.name,
    month: label.month,
  };
}
const readProfile = (raw: Raw): Profile => ({
  living: oneOf(raw.living, ['family', 'rent', 'own', 'other']),
  paidAt: oneOf(raw.paidAt, ['end', 'start', 'varies', 'never']),
  instalments: oneOf(raw.instalments, ['some', 'none']),
  sendsTo: oneOf(raw.sendsTo, ['family', 'savings', 'both', 'nobody']),
  paidBy: oneOf(raw.paidBy, ['friends', 'customers', 'both', 'employer']),
  onTheWay: oneOf(raw.onTheWay, ['groceries', 'eatingOut', 'both', 'nothing']),
  rentAt: oneOf(raw.rentAt, ['turn', 'middle']),
  otherIncome: oneOf(raw.otherIncome, ['fixed', 'none']),
  cash: oneOf(raw.cash, ['written', 'spent']),
  lunch: oneOf(raw.lunch, ['out', 'brought']),
});

/* ------------------------------ Older versions --------------------------- */

const V2_CATEGORIES: Record<string, CategoryId> = {
  home: 'groceries',
  eat: 'eatingOut',
  rent: 'home',
  inst: 'instalments',
  family: 'family',
  wife: 'family',
  subs: 'subscriptions',
  claude: 'subscriptions',
  trans: 'transport',
  gym: 'health',
  cloth: 'clothing',
  gift: 'gifts',
  net: 'bills',
  fee: 'fees',
  income: 'income',
  save: 'savings',
  transfer: 'transfer',
};

function v2Category(id: unknown, name: unknown): CategoryId | undefined {
  if (id !== 'other') return V2_CATEGORIES[text(id)];
  if (/لباس|کفش|پوشاک|کیف/.test(text(name))) return 'clothing';
  return /دکتر|دارو|درمان|دندان/.test(text(name)) ? 'health' : 'gifts';
}

/** Budgets, income and savings goals existed in version 2 and are dropped on purpose. */
function upgradeFromV2(old: Raw): Raw {
  if (!Array.isArray(old.txs)) throw new Error('not a state file');
  const label = (value: unknown) =>
    isObject(value)
      ? {
          ...value,
          category: v2Category(value.cat, value.name),
          forNextMonth: value.next,
          anyAmount: value.any,
        }
      : null;
  const names = isObject(old.names)
    ? Object.entries(old.names).map(([id, name]) => [v2Category(id, name) ?? id, name])
    : [];
  return {
    version: 3,
    transactions: old.txs
      .filter(isObject)
      .map((t) => ({ ...t, amount: t.amt, documentNo: t.doc, balance: t.bal, bank: t.src })),
    rules: readRecord(old.rules, label),
    overrides: readRecord(old.over, label),
    manual: Array.isArray(old.manual)
      ? old.manual.filter(isObject).map((m) => ({ ...label(m), amount: m.amt }))
      : [],
    ownAccounts: old.own,
    ownerName: old.owner,
    categoryNames: Object.fromEntries(names),
    onboarded: old.txs.length > 0 && old.demo !== true,
    demo: old.demo,
  };
}

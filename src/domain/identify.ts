/** Decides what each transaction was: from the user's answers, learned payees, or the bank's own text. */
import { normalize } from './text';
import type {
  AppState,
  Entry,
  KnownEntry,
  Label,
  ManualEntry,
  Override,
  Payee,
  Profile,
  Rule,
  Suggestion,
  Transaction,
  UnknownEntry,
} from './types';
import { addMonths, daysBetween, dayOf, monthOf, weekdayIndex } from './dates';
import { formatNumber } from './text';
import { CASH_DEPOSIT, payingCard, personKey, recognise, reversedDocument } from './payee';

const MILLION_TOMAN = 1e7;
/** Money paid from this day on is often for the month ahead (salaries, instalments). */
const NEXT_MONTH_FROM_DAY = 25;
const UNUSUAL_FACTOR = 5;
const SAME_TRANSFER_MINUTES = 10;
/** Transfers between banks can wait for a holiday to end. */
const SETTLEMENT_DAYS = 5;

type Rules = Pick<
  AppState,
  'transactions' | 'rules' | 'overrides' | 'manual' | 'ownAccounts' | 'ownerName' | 'profile'
>;

export function identify(state: Rules): Entry[] {
  const items = state.transactions.map((transaction) => ({
    transaction,
    ...recognise(transaction),
  }));
  const reversed = new Set(items.map((i) => reversedDocument(i.transaction.text)).filter(Boolean));
  const byPayee = Map.groupBy(items, (i) => i.payee.key);
  const learned = learnFromAnswers(items, state);
  const betweenOwn = ownTransfers(state.transactions);

  const entries: Entry[] = items.map(({ transaction, payee, label }) => {
    const base = { ...transaction, payee, manual: false };
    const override = state.overrides[transaction.id];
    const rule = findRule(transaction, payee, state.rules) ?? learned.get(payee.key);
    const siblings = (byPayee.get(payee.key) ?? [])
      .map((i) => i.transaction)
      .filter((t) => t !== transaction && isTypical(t, rule, state.overrides));
    const unusual = !override && !!rule && isShop(payee) && isUnusual(transaction, rule, siblings);

    let answer: Label | undefined;
    // «Income» may have been answered before the account it really came from was added.
    if (betweenOwn.has(transaction.id) && (!override || override.category === 'income'))
      answer = { category: 'transfer', name: 'بین حساب‌های خودم' };
    else if (override)
      answer = { category: override.category, name: override.name || rule?.name || '' };
    else if (reversed.has(transaction.documentNo))
      answer = { category: 'transfer', name: 'تراکنش ناموفق' };
    else if (state.ownAccounts.some((own) => isSameAccount(payee.code, own)))
      answer = { category: 'transfer', name: 'بین حساب‌های خودم' };
    else if (rule && !unusual) answer = rule;
    else if (!rule) answer = label;

    const month =
      override?.month ??
      defaultMonth(
        transaction,
        !!rule?.forNextMonth || (answer?.category === 'income' && state.profile.paidAt !== 'start'),
      );
    return answer
      ? { ...base, month, known: true, category: answer.category, name: answer.name }
      : { ...base, month, known: false, unusual };
  });

  const ownCards = new Set(state.transactions.map(payingCard).filter((c) => c !== undefined));
  for (const entry of entries)
    if (!entry.known)
      entry.suggestion = ownCards.has(entry.payee.code ?? '')
        ? { category: 'transfer', name: 'حساب خودم', reason: 'کارت خودت' }
        : suggest(entry, entries, state);
  return [...entries, ...state.manual.map(fromManual)].sort((a, b) =>
    (b.date + b.time).localeCompare(a.date + a.time),
  );
}

/** An IBAN ends with the bank's own account number. */
const isSameAccount = (code = '', own: string) => own.length >= 13 && code.endsWith(own);

/**
 * Money that left one of the user's accounts and reached another. Counting it as income would count a
 * salary twice. Both banks print the same tracking number, or the money arrives within minutes.
 */
function ownTransfers(transactions: Transaction[]): Set<string> {
  const minutes = (t: Transaction) => Number(t.time.slice(0, 2)) * 60 + Number(t.time.slice(3));
  const numbers = (t: Transaction): string[] => t.text.match(/\d{15,}/g) ?? [];
  const isSame = (sent: Transaction, received: Transaction) => {
    if (sent.bank === received.bank) return false;
    if (sent.date === received.date && sent.time && received.time)
      if (Math.abs(minutes(sent) - minutes(received)) <= SAME_TRANSFER_MINUTES) return true;
    return (
      Math.abs(daysBetween(sent.date, received.date)) <= SETTLEMENT_DAYS &&
      numbers(sent).some((n) => numbers(received).includes(n))
    );
  };
  const bySize = Map.groupBy(
    transactions.filter((t) => Math.abs(t.amount) >= MILLION_TOMAN),
    (t) => Math.abs(t.amount),
  );
  const found = new Set<string>();
  for (const group of bySize.values())
    for (const sent of group.filter((t) => t.amount < 0)) {
      const received = group.find((t) => t.amount > 0 && !found.has(t.id) && isSame(sent, t));
      if (received) found.add(sent.id).add(received.id);
    }
  return found;
}

/** Rules by exact amount come from version 2 files, for payments whose payee changes every month. */
function findRule(
  transaction: Transaction,
  payee: Payee,
  rules: Record<string, Rule>,
): Rule | undefined {
  return (
    rules[`amt:${transaction.amount}`] ??
    (payee.key ? rules[payee.key] : undefined) ??
    (payee.person && transaction.amount < 0 ? rules[personKey(payee.person)] : undefined)
  );
}

/**
 * Records the user's answer. A remembered one also becomes a rule for the payee, so next month it is
 * already known. The transaction itself is always settled, or a large one could be asked about again.
 */
export function answer(state: AppState, entry: Entry, label: Label, remember: boolean): AppState {
  const isRemembered = remember && entry.payee.key !== '';
  const override: Override = { ...label };
  if (!isRemembered && isLearnable(entry.payee)) override.onlyThis = true;
  return {
    ...state,
    overrides: { ...state.overrides, [entry.id]: override },
    rules: isRemembered ? withRule(state.rules, entry, label) : state.rules,
  };
}

/** Teaches a payee, and the person behind it when money was sent to someone. */
export function withRule(
  rules: Record<string, Rule>,
  { payee, amount }: Entry,
  label: Label,
): Record<string, Rule> {
  const next = { ...rules, [payee.key]: { ...rules[payee.key], ...label } };
  if (payee.person && amount < 0) next[personKey(payee.person)] = label;
  return next;
}

/** All rules, including those implied by single answers, for when the transactions themselves are removed. */
export function rememberAnswers(state: Rules): Record<string, Rule> {
  const items = state.transactions.map((transaction) => ({
    transaction,
    payee: recognise(transaction).payee,
  }));
  return { ...Object.fromEntries(learnFromAnswers(items, state)), ...state.rules };
}

/** Answering once is enough: if every answer for a payee agrees, it applies to the rest of them too. */
function learnFromAnswers(
  items: { transaction: Transaction; payee: Payee }[],
  state: Rules,
): Map<string, Rule> {
  const learned = new Map<string, Rule>();
  const conflicting = new Set<string>();
  for (const { transaction, payee } of items) {
    const answer = state.overrides[transaction.id];
    if (!answer || answer.onlyThis || !isLearnable(payee)) continue;
    const previous = learned.get(payee.key);
    if (previous && previous.category !== answer.category) conflicting.add(payee.key);
    else
      learned.set(payee.key, {
        category: answer.category,
        name: answer.name || previous?.name || '',
      });
  }
  conflicting.forEach((key) => learned.delete(key));
  return learned;
}
/** Terminals, gateways, cards and accounts identify a payee. People paying us back do not: each time differs. */
export const isLearnable = (payee: Payee) =>
  /^(pos|net|card|iban|fromiban|broker|to):/.test(payee.key);

/** Only shops have a usual price. What people send to a person or an account varies freely. */
const isShop = (payee: Payee) => /^(pos|net):/.test(payee.key);

/** Purchases the user filed under something else say nothing about what is usual for the rule. */
const isTypical = (t: Transaction, rule: Rule | undefined, overrides: AppState['overrides']) =>
  !overrides[t.id] || overrides[t.id].category === rule?.category;

/** Catches things like a gym fee on a terminal that otherwise sells bottled water. */
function isUnusual(transaction: Transaction, rule: Rule, siblings: Transaction[]): boolean {
  if (rule.forNextMonth || rule.anyAmount || siblings.length === 0) return false;
  const size = Math.abs(transaction.amount);
  const sizes = siblings.map((t) => Math.abs(t.amount)).sort((a, b) => a - b);
  return size >= MILLION_TOMAN && size > UNUSUAL_FACTOR * sizes[sizes.length >> 1];
}

const defaultMonth = (t: Transaction, canBelongToNext: boolean) =>
  canBelongToNext && dayOf(t.date) >= NEXT_MONTH_FROM_DAY
    ? addMonths(monthOf(t.date), 1)
    : monthOf(t.date);

function fromManual(entry: ManualEntry): KnownEntry {
  return {
    id: entry.id,
    date: entry.date,
    time: '',
    amount: entry.amount,
    text: '',
    documentNo: '',
    balance: null,
    bank: 'دستی',
    payee: { key: '', kind: 'دستی' },
    month: entry.month ?? monthOf(entry.date),
    manual: true,
    known: true,
    category: entry.category,
    name: entry.name,
  };
}

/* ------------------------------ Suggestions ------------------------------ */

function suggest(entry: UnknownEntry, all: Entry[], state: Rules): Suggestion | undefined {
  const { payee, amount, date } = entry;
  const size = Math.abs(amount);
  const sameDay = all.filter((e) => e !== entry && e.date === date);

  if (entry.unusual) {
    const usual = all.find((e): e is KnownEntry => e.known && e.payee.key === payee.key);
    return { reason: `خیلی بیشتر از خریدهای همیشگی ${usual?.name || 'اینجا'}` };
  }
  const before = payee.key
    ? all.find((e): e is KnownEntry => e.known && e.payee.key === payee.key)
    : undefined;
  if (before) return { category: before.category, name: before.name, reason: 'مثل دفعه‌ی قبل' };
  if (payee.kind === 'قبض') return { category: 'bills', name: 'قبض', reason: '' };
  if (size >= MILLION_TOMAN && sameDay.some((e) => e.amount === -amount))
    return { category: 'transfer', name: 'فقط رد شد', reason: 'همان روز همین مبلغ برگشته' };
  if (payee.kind === 'واریز از کارگزاری') return undefined;
  if (payee.kind === CASH_DEPOSIT)
    return { category: 'transfer', name: 'پول نقد خودم', reason: 'خودت ریختی به حساب' };
  if (payee.key.startsWith('broker:'))
    return { category: 'savings', name: payee.person, reason: 'سرمایه‌گذاری خرج نیست' };
  if (state.ownerName && hasName(payee.person ?? entry.text, state.ownerName))
    return { category: 'transfer', name: 'حساب خودم', reason: 'به نام خودت' };
  if (amount > 0) return suggestDeposit(entry, sameDay, state.profile);

  const twin =
    payee.key.startsWith('net:') &&
    all.find((e) => e.known && e.payee.key === 'tag:snappfood' && e.amount === amount);
  if (twin) return { category: 'eatingOut', name: 'اسنپ‌فود', reason: 'هم‌قیمت یک سفارش اسنپ‌فود' };
  return (
    suggestMonthly(entry, all) ??
    suggestRent(entry, all, state.profile) ??
    suggestRegular(entry, state.profile) ??
    (payee.key.startsWith('pos:') ? suggestByRoutine(entry, state.profile) : undefined)
  );
}

/** Some banks print the family name first. */
function hasName(text: string, name: string): boolean {
  const words = new Set(normalize(text).split(/[^\p{L}]+/u));
  return text.includes(name) || (name.includes(' ') && name.split(' ').every((w) => words.has(w)));
}

function suggestDeposit(entry: UnknownEntry, sameDay: Entry[], { paidBy }: Profile): Suggestion {
  const refunded = sameDay.find(
    (e): e is KnownEntry =>
      e.known && e.amount < 0 && Math.abs(-e.amount - entry.amount) < entry.amount * 0.02,
  );
  if (refunded)
    return {
      category: refunded.category,
      name: `برگشت پول ${refunded.name}`.trim(),
      reason: 'نزدیک به خرید همان روز',
    };
  if (paidBy === 'customers') return { category: 'income', name: 'مشتری', reason: '' };
  return entry.amount < 2 * MILLION_TOMAN && paidBy !== 'employer'
    ? { category: 'eatingOut', name: 'دُنگ دوستان', reason: 'از خرج رستوران کم می‌شود' }
    : { category: 'income', reason: '' };
}

/** A large payment close to one made around the same day last month, like rent. */
function suggestMonthly(entry: UnknownEntry, all: Entry[]): Suggestion | undefined {
  const size = -entry.amount;
  if (size < 3 * MILLION_TOMAN) return undefined;
  const lastMonth = addMonths(monthOf(entry.date), -1);
  const match = all.find(
    (e): e is KnownEntry =>
      e.known &&
      e.category !== 'transfer' &&
      e.amount < 0 &&
      monthOf(e.date) === lastMonth &&
      Math.abs(-e.amount - size) <= size * 0.1 &&
      Math.abs(dayOf(e.date) - dayOf(entry.date)) <= 4,
  );
  return (
    match && {
      category: match.category,
      name: match.name,
      reason: `ماه قبل ${formatNumber(-match.amount / MILLION_TOMAN)} میلیون`,
    }
  );
}

/** For people who rent: a big transfer to a person around the turn of the month. */
function suggestRent(
  { payee, amount, date, month }: UnknownEntry,
  all: Entry[],
  profile: Profile,
): Suggestion | undefined {
  const isTransfer = payee.key.startsWith('card:') || payee.key.startsWith('iban:');
  const isTurnOfMonth = dayOf(date) >= NEXT_MONTH_FROM_DAY || dayOf(date) <= 7;
  const alreadyPaid = all.some((e) => e.known && e.category === 'home' && e.month === month);
  if (
    profile.living !== 'rent' ||
    !isTransfer ||
    !isTurnOfMonth ||
    alreadyPaid ||
    -amount < 5 * MILLION_TOMAN
  )
    return undefined;
  return { category: 'home', name: 'اجاره', reason: 'انتقال بزرگ سر ماه' };
}

/** Payments the user told us they make every month, before there is a last month to compare with. */
function suggestRegular(
  { payee, amount }: UnknownEntry,
  { sendsTo, instalments }: Profile,
): Suggestion | undefined {
  if (-amount < MILLION_TOMAN) return undefined;
  if (payee.key.startsWith('card:') || payee.key.startsWith('iban:')) {
    if (sendsTo === 'family') return { category: 'family', reason: 'گفتی به خانواده پول می‌زنی' };
    if (sendsTo === 'savings')
      return { category: 'savings', name: 'پس‌انداز', reason: 'گفتی پس‌انداز می‌کنی' };
  }
  // The bank takes instalments itself, so there is no shop, card or person.
  const isWithdrawal = payee.key === '' && !payee.person;
  return isWithdrawal && instalments === 'some'
    ? { category: 'instalments', name: 'قسط', reason: 'گفتی قسط داری' }
    : undefined;
}

/** Uses what the user told us about their day to guess small in-store purchases. */
export function suggestByRoutine(
  entry: Pick<Transaction, 'date' | 'time' | 'amount'>,
  profile: Profile,
): Suggestion | undefined {
  const size = -entry.amount;
  const hour = entry.time
    ? Number(entry.time.slice(0, 2)) + Number(entry.time.slice(3)) / 60
    : null;
  if (hour !== null) {
    const { onTheWay } = profile;
    if ((onTheWay === 'groceries' || onTheWay === 'eatingOut') && weekdayIndex(entry.date) < 5) {
      if (hour >= 16 && hour < 20.5 && size < 2 * MILLION_TOMAN)
        return { category: onTheWay, reason: 'سر راه خونه' };
      if (hour >= 12 && hour < 15 && size < MILLION_TOMAN)
        return { category: 'eatingOut', reason: 'وقت ناهار' };
    }
    if (hour >= 20.5 || hour < 3) return { category: 'eatingOut', reason: 'آخر شب' };
  }
  return size < MILLION_TOMAN / 2 ? { category: 'groceries', reason: 'خرید ریز' } : undefined;
}

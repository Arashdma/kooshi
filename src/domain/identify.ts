/** Decides what each transaction was: from the user's answers, learned payees, or the bank's own text. */
import type {
  AppState,
  Entry,
  KnownEntry,
  Label,
  ManualEntry,
  Override,
  Part,
  Payee,
  Profile,
  Rule,
  Suggestion,
  Transaction,
  UnknownEntry,
} from './types';
import { addMonths, daysBetween, dayOf, monthOf, weekdayIndex } from './dates';
import { findBrought } from './brought';
import { findOwnMoney } from './own-money';
import { formatNumber, hasName } from './text';
import {
  CASH_DEPOSIT,
  CASH_WITHDRAWAL,
  personKey,
  isReversal,
  recognise,
  reversedDocument,
} from './payee';

const MILLION_TOMAN = 1e7;
/** Money paid from this day on is often for the month ahead (salaries, instalments). */
const NEXT_MONTH_FROM_DAY = 25;
const UNUSUAL_FACTOR = 5;
/** A failed purchase or transfer comes back within days, or after a holiday. */
const REVERSAL_DAYS = 5;
/** After this many equal answers, a person who pays the user is known. */
const ENOUGH_ANSWERS = 3;

type Rules = Pick<
  AppState,
  | 'transactions'
  | 'rules'
  | 'overrides'
  | 'manual'
  | 'ownAccounts'
  | 'ownCards'
  | 'ownerName'
  | 'profile'
>;

export function identify(state: Rules): Entry[] {
  const items = state.transactions.map((transaction) => ({
    transaction,
    ...recognise(transaction),
  }));
  const reversed = findReversed(items);
  const byPayee = Map.groupBy(items, (i) => i.payee.key);
  const learned = learnFromAnswers(items, state);
  const own = findOwnMoney(items, state);

  const entries = items.flatMap(({ transaction, payee, label }): Entry[] => {
    const base = { ...transaction, payee, manual: false };
    const override = state.overrides[transaction.id];
    const rule = findRule(transaction, payee, state.rules) ?? learned.find(payee, transaction);
    /** Only looked for when needed: a shop can have thousands of payments. */
    const siblings = () =>
      (byPayee.get(payee.key) ?? [])
        .map((i) => i.transaction)
        .filter((t) => t !== transaction && isTypical(t, rule, state.overrides));
    const unusual =
      !override && !!rule && isShop(payee) && isUnusual(transaction, rule, siblings());

    let answer: Label | undefined;
    // «Income» may have been answered before the account it really came from was added.
    if (
      own.pairs.has(transaction.id) &&
      (!override || (override.category === 'income' && !override.certain))
    )
      answer = { category: 'transfer', name: 'بین حساب‌های خودم' };
    else if (override)
      answer = { category: override.category, name: override.name || rule?.name || '' };
    else if (reversed.has(transaction.id)) answer = { category: 'transfer', name: 'تراکنش ناموفق' };
    else if (rule && !unusual) answer = rule;
    else if (own.isOwn({ transaction, payee }) && !label)
      answer = { category: 'transfer', name: 'بین حساب‌های خودم' };
    else if (!rule) answer = label ?? fixedIncome(transaction, payee, state);

    const month =
      override?.month ??
      defaultMonth(
        transaction,
        !!rule?.forNextMonth ||
          (answer?.category === 'income' &&
            state.profile.paidAt !== 'start' &&
            state.profile.paidAt !== 'never'),
      );
    if (override?.parts && isWholeOf(override.parts, transaction))
      return override.parts.map((part, i) => ({
        ...base,
        id: `${transaction.id}#${i}`,
        amount: part.amount,
        category: part.category,
        name: part.name,
        partOf: { id: transaction.id, total: transaction.amount },
        month,
        known: true,
      }));
    return [
      answer
        ? { ...base, month, known: true, category: answer.category, name: answer.name }
        : { ...base, month, known: false, unusual },
    ];
  });

  const brought = findBrought(
    entries,
    state.overrides,
    (e) =>
      (e.known && /حساب.*خودم/.test(e.name)) || own.isNamedOwn({ transaction: e, payee: e.payee }),
    (e) => own.pairs.has(e.id) || reversed.has(e.id),
  );
  for (const entry of entries) if (brought.has(entry.id)) entry.brought = true;
  for (const entry of entries) if (!entry.known) entry.suggestion = suggest(entry, entries, state);
  return [...entries, ...state.manual.map(fromManual)].sort((a, b) =>
    (b.date + b.time).localeCompare(a.date + a.time),
  );
}

/** Parts that do not add up to the payment any more are not used. */
const isWholeOf = (parts: Part[], { amount }: Transaction) =>
  parts.reduce((sum, p) => sum + p.amount, 0) === amount;

/**
 * A second fixed income: the same amount around the same day, as answered before. Once is enough for
 * people who said they have one, twice for the rest.
 */
function fixedIncome(t: Transaction, payee: Payee, state: Rules): Label | undefined {
  const { otherIncome } = state.profile;
  if (otherIncome === 'none' || t.amount <= 0 || payee.key) return undefined;
  const before = state.transactions.filter((other) => {
    const gap = Math.abs(dayOf(other.date) - dayOf(t.date));
    return (
      state.overrides[other.id]?.category === 'income' &&
      other.bank === t.bank &&
      Math.abs(other.amount - t.amount) <= t.amount * 0.02 &&
      monthOf(other.date) !== monthOf(t.date) &&
      Math.min(gap, 30 - gap) <= 4
    );
  });
  return before.length >= (otherIncome === 'fixed' ? 1 : 2)
    ? { category: 'income', name: state.overrides[before[0].id].name }
    : undefined;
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
  if (entry.brought && label.category === 'transfer') override.certain = true;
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
  return { ...Object.fromEntries(learnFromAnswers(items, state).places), ...state.rules };
}

interface Learned {
  places: Map<string, Rule>;
  find: (payee: Payee, transaction: Transaction) => Rule | undefined;
}
/**
 * Answering once is enough for a place: if every answer agrees, it applies to the rest of them too.
 * People who pay the user do it for different reasons: a share today, a loan paid back tomorrow. Only a
 * customer is learned, after a few equal answers, and a payment much bigger than those is still asked.
 */
function learnFromAnswers(
  items: { transaction: Transaction; payee: Payee }[],
  state: Rules,
): Learned {
  const answers = new Map<string, { override: Override; size: number }[]>();
  for (const { transaction, payee } of items) {
    const override = state.overrides[transaction.id];
    if (!override || override.parts || !payee.key || payee.key.startsWith('tag:')) continue;
    if (isLearnable(payee) && override.onlyThis) continue;
    const size = Math.abs(transaction.amount);
    answers.set(payee.key, [...(answers.get(payee.key) ?? []), { override, size }]);
  }
  const places = new Map<string, Rule>();
  const people = new Map<string, { rule: Rule; upTo: number }>();
  for (const [key, list] of answers) {
    const [{ override }] = list;
    if (list.some((a) => a.override.category !== override.category)) continue;
    const name = list.findLast((a) => a.override.name)?.override.name ?? '';
    const rule = { category: override.category, name };
    if (isLearnable({ key, kind: '' })) places.set(key, rule);
    else if (
      rule.category === 'income' &&
      list.length >= ENOUGH_ANSWERS &&
      list.every((a) => a.override.name === override.name)
    )
      people.set(key, { rule, upTo: 2 * Math.max(...list.map((a) => a.size)) });
  }
  return {
    places,
    find: ({ key }, { amount }) => {
      const person = people.get(key);
      return (
        places.get(key) ?? (person && Math.abs(amount) <= person.upTo ? person.rule : undefined)
      );
    },
  };
}

/** Payments that failed: the bank names the document, or the same amount comes back within days. */
function findReversed(items: { transaction: Transaction; payee: Payee }[]): Set<string> {
  const found = new Set<string>();
  const paid = items.filter((i) => i.transaction.amount < 0);
  for (const { transaction: back } of items) {
    if (back.amount < 0 || !isReversal(back.text)) continue;
    const document = reversedDocument(back.text);
    // A transfer to an account comes back as one. Purchases and cards are corrected.
    const isSameWay = ({ payee }: { payee: Payee }) =>
      /برگشت/.test(back.text) === !/^(pos|net|card):/.test(payee.key);
    const same = paid
      .filter((i) => isSameWay(i) && i.transaction.bank === back.bank)
      .map((i) => i.transaction)
      .filter((t) => !found.has(t.id));
    const named = document
      ? paid
          .map((i) => i.transaction)
          .filter((t) => t.bank === back.bank && t.documentNo === document)
      : [];
    named.forEach((t) => found.add(t.id));
    if (named.length) continue;
    const last = same
      .filter((t) => {
        const days = daysBetween(t.date, back.date);
        const isBefore = days > 0 || (days === 0 && t.time <= back.time);
        return t.amount === -back.amount && isBefore && days <= REVERSAL_DAYS;
      })
      .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))[0];
    if (last) found.add(last.id);
  }
  return found;
}

/** Terminals, gateways, cards and accounts identify a payee. People paying us back do not: each time differs. */
export const isLearnable = (payee: Payee) =>
  /^(pos|net|card|iban|fromiban|broker|to):/.test(payee.key);

/** Only shops have a usual price. What people send to a person or an account varies freely. */
const isShop = (payee: Payee) => /^(pos|net):/.test(payee.key);

/** Purchases the user filed under something else say nothing about what is usual for the rule. */
const isTypical = (t: Transaction, rule: Rule | undefined, overrides: AppState['overrides']) =>
  !overrides[t.id] || (!overrides[t.id].parts && overrides[t.id].category === rule?.category);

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

/**
 * The questions whose answers settle the most money first. One answer is enough for a place, so its
 * payments of every month count together.
 */
export function byImportance(
  unknown: UnknownEntry[],
): (a: UnknownEntry, b: UnknownEntry) => number {
  const totals = new Map<string, number>();
  const size = ({ payee, amount, id }: UnknownEntry) => ({
    key: isLearnable(payee) ? payee.key : id,
    toman: Math.abs(amount),
  });
  for (const { key, toman } of unknown.map(size)) totals.set(key, (totals.get(key) ?? 0) + toman);
  const weight = (e: UnknownEntry) => totals.get(size(e).key) ?? 0;
  return (a, b) => weight(b) - weight(a) || Math.abs(b.amount) - Math.abs(a.amount);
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
  // Money that comes back from the same card or account, such as something lent to a friend.
  const lent = payee.code
    ? all.find(
        (e): e is KnownEntry => e.known && e.payee.code === payee.code && e.amount === -amount,
      )
    : undefined;
  if (lent)
    return { category: lent.category, name: lent.name, reason: 'همون مبلغی که رد و بدل کردین' };
  if (before) return { category: before.category, name: before.name, reason: 'مثل دفعه‌ی قبل' };
  if (payee.kind === 'قبض') return { category: 'bills', name: 'قبض', reason: '' };
  if (size >= MILLION_TOMAN && sameDay.some((e) => e.amount === -amount))
    return { category: 'transfer', name: 'فقط رد شد', reason: 'همان روز همین مبلغ برگشته' };
  if (payee.kind === 'واریز از کارگزاری') return undefined;
  if (payee.kind === CASH_DEPOSIT)
    return { category: 'transfer', name: 'پول نقد خودم', reason: 'خودت ریختی به حساب' };
  if (payee.kind === CASH_WITHDRAWAL)
    return state.profile.cash === 'spent'
      ? { category: 'groceries', name: 'پول نقد', reason: 'گفتی خرج شده حسابش کنم' }
      : { category: 'transfer', name: 'پول نقد', reason: 'خرج‌هاش رو خودت بنویس' };
  if (payee.key.startsWith('broker:'))
    return { category: 'savings', name: payee.person, reason: 'سرمایه‌گذاری خرج نیست' };
  if (state.ownerName && hasName(payee.person ?? entry.text, state.ownerName))
    return {
      category: 'transfer',
      name: 'حساب خودم',
      reason: entry.brought ? 'به نام خودته. یا حقوقت بود که آوردی اینجا؟' : 'به نام خودت',
    };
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
  const isSmall = entry.amount < 2 * MILLION_TOMAN;
  if (paidBy === 'customers' || (paidBy === 'both' && !isSmall))
    return { category: 'income', name: 'مشتری', reason: '' };
  return isSmall && paidBy !== 'employer'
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
  const day = dayOf(date);
  const isRentDay =
    profile.rentAt === 'middle' ? day >= 8 && day <= 24 : day >= NEXT_MONTH_FROM_DAY || day <= 7;
  const alreadyPaid = all.some((e) => e.known && e.category === 'home' && e.month === month);
  if (
    profile.living !== 'rent' ||
    !isTransfer ||
    !isRentDay ||
    alreadyPaid ||
    -amount < 5 * MILLION_TOMAN
  )
    return undefined;
  return { category: 'home', name: 'اجاره', reason: 'انتقال بزرگ، همون وقتِ اجاره' };
}

/** Payments the user told us they make every month, before there is a last month to compare with. */
function suggestRegular(
  { payee, amount }: UnknownEntry,
  { sendsTo, instalments }: Profile,
): Suggestion | undefined {
  if (-amount < MILLION_TOMAN) return undefined;
  if (payee.key.startsWith('card:') || payee.key.startsWith('iban:')) {
    if (sendsTo === 'family' || (sendsTo === 'both' && payee.person))
      return { category: 'family', reason: 'گفتی به خانواده پول می‌زنی' };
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
    const { onTheWay, lunch } = profile;
    const isLunch = hour >= 12 && hour < 15 && size < MILLION_TOMAN && weekdayIndex(entry.date) < 5;
    if (lunch === 'out' && isLunch)
      return { category: 'eatingOut', name: 'ناهار', reason: 'وقت ناهار' };
    if (onTheWay && onTheWay !== 'nothing' && weekdayIndex(entry.date) < 5) {
      if (hour >= 16 && hour < 20.5 && size < 2 * MILLION_TOMAN)
        return {
          // People who do both mostly shop first and eat later.
          category: onTheWay === 'both' ? (hour < 19 ? 'groceries' : 'eatingOut') : onTheWay,
          reason: 'سر راه خونه',
        };
      if (isLunch && lunch !== 'brought') return { category: 'eatingOut', reason: 'وقت ناهار' };
    }
    if (hour >= 20.5 || hour < 3) return { category: 'eatingOut', reason: 'آخر شب' };
  }
  return size < MILLION_TOMAN / 2 ? { category: 'groceries', reason: 'خرید ریز' } : undefined;
}

/**
 * Finds money that only moved between the user's own accounts. Counting it as income would count a
 * salary twice, so both sides are looked for. The same amount can also go to a friend and come from a
 * customer within minutes, so whatever a row says about the other side is checked first.
 */
import { bankName, cardBank, isSameBank } from './banks';
import { daysBetween } from './dates';
import { payingCard } from './payee';
import { hasName } from './text';
import type { AppState, Payee, Transaction } from './types';

const MILLION_TOMAN = 1e7;
/** Card and «pol» transfers arrive at once, give or take the clocks of two banks. */
const AT_ONCE_MINUTES = 10;
/** Paya transfers can wait for a holiday to end. */
const SETTLEMENT_DAYS = 5;

export interface Item {
  transaction: Transaction;
  payee: Payee;
}
/** What a row says about who is on the other side. */
type OtherSide = 'own' | 'someone' | 'unsaid';

export interface OwnMoney {
  /** Both sides were found. The rest of the evidence says how sure that is. */
  pairs: Set<string>;
  /**
   * The other side is the user's own. Money that comes in under the user's name from an account Kooshi
   * has never seen does not count: it may well be the salary, passing through.
   */
  isOwn: (item: Item) => boolean;
  /** Whatever says so: an account, a card or only the name. */
  isNamedOwn: (item: Item) => boolean;
}

/** An IBAN ends with the bank's own account number. */
const isSameAccount = (code: string, own: string) => own.length >= 13 && code.endsWith(own);

export function findOwnMoney(
  items: Item[],
  {
    ownAccounts,
    ownCards,
    ownerName,
    rules,
    overrides,
  }: Pick<AppState, 'ownAccounts' | 'ownCards' | 'ownerName' | 'rules' | 'overrides'>,
): OwnMoney {
  /** One answer is enough: «this came from my own account» says whose card or account it is. */
  const answered = items
    .filter(({ transaction, payee }) => {
      const answer = overrides[transaction.id];
      return payee.code && answer?.category === 'transfer' && /حساب.*خودم/.test(answer.name);
    })
    .map((i) => i.payee.code);
  const cards = new Set([...ownCards, ...answered, ...items.map((i) => payingCard(i.transaction))]);
  /** One word is not enough to tell people apart. */
  const hasOwnerName = ownerName.includes(' ');

  const isOwnCode = (code = '') =>
    cards.has(code) || ownAccounts.some((own) => isSameAccount(code, own));
  const otherSide = ({ transaction, payee }: Item): OtherSide => {
    if (isOwnCode(payee.code)) return 'own';
    if (hasOwnerName && hasName(payee.person ?? transaction.text, ownerName)) return 'own';
    if (hasOwnerName && payee.person?.includes(' ')) return 'someone';
    const rule = rules[payee.key];
    return rule && rule.category !== 'transfer' && rule.category !== 'savings'
      ? 'someone'
      : 'unsaid';
  };
  /** False when the row names a bank, and it is not this one. */
  const canBeAt = ({ payee }: Item, bank: string) => {
    const named = payee.code?.length === 16 ? cardBank(payee.code) : bankName(payee.code ?? '', '');
    return !named || isSameBank(named, bank);
  };

  interface Pair {
    sent: Item;
    received: Item;
    strength: number;
    wait: number;
  }
  const compare = (sent: Item, received: Item): Pair | null => {
    const [a, b] = [sent.transaction, received.transaction];
    const days = daysBetween(a.date, b.date);
    const minutes = a.time && b.time ? days * 24 * 60 + clock(b) - clock(a) : null;
    const wait = minutes ?? days * 24 * 60;
    if (Math.abs(days) > SETTLEMENT_DAYS) return null;
    if ([sent, received].some((i) => /^(pos|net|broker|tag):/.test(i.payee.key))) return null;
    const isShared = (n: string) =>
      numbers(b).includes(n) && !ownAccounts.some((own) => isSameAccount(own, n));
    if (numbers(a).some(isShared)) return { sent, received, strength: 3, wait };

    const sides = [otherSide(sent), otherSide(received)];
    if (sides.includes('someone') || !canBeAt(sent, b.bank) || !canBeAt(received, a.bank))
      return null;
    const isAtOnce = minutes !== null && Math.abs(minutes) <= AT_ONCE_MINUTES;
    if (sides.includes('own')) {
      const byCard = [sent, received].some((i) => i.payee.code?.length === 16);
      const isInTime = byCard && minutes !== null ? isAtOnce : wait >= -AT_ONCE_MINUTES;
      return isInTime ? { sent, received, strength: 2, wait: Math.abs(wait) } : null;
    }
    // Within one bank it could be a payment that came back, so that needs better evidence.
    return isAtOnce && a.bank !== b.bank && -a.amount >= MILLION_TOMAN
      ? { sent, received, strength: 1, wait: Math.abs(wait) }
      : null;
  };

  const candidates: Pair[] = [];
  for (const group of Map.groupBy(items, (i) => Math.abs(i.transaction.amount)).values()) {
    const received = group.filter((i) => i.transaction.amount > 0);
    if (received.length)
      for (const sent of group.filter((i) => i.transaction.amount < 0))
        for (const other of received) {
          const pair = compare(sent, other);
          if (pair) candidates.push(pair);
        }
  }
  // The best evidence first, then the shortest wait, so equal amounts find their own other half.
  candidates.sort((a, b) => b.strength - a.strength || a.wait - b.wait);
  const pairs = new Set<string>();
  for (const { sent, received } of candidates) {
    const ids = [sent.transaction.id, received.transaction.id];
    if (!ids.some((id) => pairs.has(id))) ids.forEach((id) => pairs.add(id));
  }
  return {
    pairs,
    isOwn: (item) =>
      isOwnCode(item.payee.code) || (item.transaction.amount < 0 && otherSide(item) === 'own'),
    isNamedOwn: (item) => otherSide(item) === 'own',
  };
}

const clock = ({ time }: Transaction) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
/** Long numbers that may be a tracking number. Cards have 16 digits and IBANs 24. */
const numbers = ({ text }: Transaction): string[] =>
  text.match(/(?<!\d)(\d{15}|\d{17,23})(?!\d)/g) ?? [];

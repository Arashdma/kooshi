/**
 * Makes up people: months of salaries, rent, loans, friends and shopping over several banks, written
 * the way each bank writes them. Every row comes with the truth, so Kooshi's answers can be marked.
 * All names, cards, accounts and amounts are invented.
 */
import type { CategoryId } from '../../src/domain/types';
import { addMonths, daysInMonth } from '../../src/domain/dates';

export type BankName = 'سامان' | 'بانکینو' | 'خاورمیانه' | 'ملی' | 'پاسارگاد' | 'ملت';
export interface Account {
  bank: BankName;
  card: string;
  iban: string;
  /** Whether the user gives Kooshi the statements of this account. */
  isShared: boolean;
}
export interface Truth {
  category: CategoryId;
  name: string;
  /** What the row was, to explain a wrong answer. */
  what: string;
}
export interface Row {
  account: Account;
  date: string;
  time: string;
  toman: number;
  text: string;
  truth: Truth;
  /** Two sides of one event share a number. */
  event: number;
  /** The number of the document, when another row refers to it. */
  documentNo?: string;
}
export interface Person {
  owner: string;
  accounts: Account[];
  rows: Row[];
  months: string[];
}

/** The same seed always gives the same person. */
export function dice(seed: number) {
  let state = seed * 2654435761;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (from: number, to: number) => from + Math.floor(next() * (to - from + 1));
  return {
    int,
    chance: (p: number) => next() < p,
    pick: <T>(list: readonly T[]): T => list[int(0, list.length - 1)],
    digits: (count: number) => Array.from({ length: count }, () => int(0, 9)).join(''),
    /** A price as people see it: rounded to a thousand. */
    price: (from: number, to: number) => int(from / 1000, to / 1000) * 1000,
  };
}
export type Dice = ReturnType<typeof dice>;

const CARD_START: Record<BankName, string> = {
  سامان: '621986',
  بانکینو: '585947',
  خاورمیانه: '585947',
  ملی: '603799',
  پاسارگاد: '502229',
  ملت: '610433',
};
const IBAN_CODE: Record<BankName, string> = {
  سامان: '056',
  بانکینو: '078',
  خاورمیانه: '078',
  ملی: '017',
  پاسارگاد: '057',
  ملت: '012',
};
const makeAccount = (d: Dice, bank: BankName, isShared = true): Account => ({
  bank,
  card: CARD_START[bank] + d.digits(10),
  iban: d.digits(2) + IBAN_CODE[bank] + '0' + d.digits(18),
  isShared,
});

interface Other {
  name: string;
  bank: BankName;
  card: string;
  iban: string;
}
type Way = 'card' | 'iban' | 'pol';
const two = (n: number) => String(n).padStart(2, '0');
const time = (d: Dice, from: number, to: number) => `${two(d.int(from, to))}:${two(d.int(0, 59))}`;
const later = (clock: string, minutes: number) => {
  const total = Math.min(
    23 * 60 + 59,
    Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3)) + minutes,
  );
  return `${two(Math.floor(total / 60))}:${two(total % 60)}`;
};

/* ------------------------- How banks write things ------------------------ */

const purchase = (d: Dice, a: Account, terminal: string, isOnline: boolean) => {
  const [m, p] = [d.digits(12), d.digits(6)];
  switch (a.bank) {
    case 'سامان':
      return `خرید کالا و خدمات از ${isOnline ? 'اینترنت' : 'پایانه فروش'} ${terminal} نمونه پرداخت از ک ${a.card}`;
    case 'بانکینو':
      return `خرید کالا و خدمات از پایانه ${isOnline ? 'اینترنتی' : 'فروشگاهی'} ${terminal} شرکت پرداخت نمونه با کارت ${a.card} ش م ${m} ش پ ${p}`;
    case 'ملی':
      return `خرید درگاه تراکنش خرید : ${isOnline ? 'اینترنت' : 'پایانه فروش'}، شماره کارت : ${a.card}، کد پایانه : ${terminal}، شماره ارجاع : ${m}`;
    case 'پاسارگاد':
      return `سند خرید کالا، با کارت ${a.card} از پایانه ${terminal}`;
    default:
      return `خرید از پایانه ${terminal} با کارت ${a.card}`;
  }
};
/** What the sender's bank writes. */
const sending = (d: Dice, a: Account, to: Other, way: Way, tracking: string) => {
  if (way === 'pol' && (a.bank === 'بانکینو' || a.bank === 'خاورمیانه'))
    return `برداشت حواله پل ${tracking} گیرنده ${to.name} بانک ${to.bank}`;
  if (way === 'card')
    switch (a.bank) {
      case 'سامان':
        return `انتقال به کارت شماره: ${to.card} بنام: ${to.name}`;
      case 'ملی':
        return `انتقال به کارت - شتاب شماره کارت طرف مقابل : ${to.card}، نام بانک طرف مقابل : بانک ${to.bank}، کد پایانه : ${d.digits(8)}`;
      default:
        return `انتقال به کارت ${to.card} ${to.name}`;
    }
  return a.bank === 'سامان'
    ? `انتقال وجه به شبا ${to.iban} به ${to.name} ش.پ ${d.digits(6)}`
    : `انتقال وجه پایا از حساب ${a.iban.slice(-18)} به شبا IR${to.iban}-${tracking}`;
};
/** What the receiver's bank writes. */
const receiving = (d: Dice, a: Account, from: Other, way: Way, tracking: string) => {
  if (way === 'card')
    switch (a.bank) {
      case 'سامان':
        return `انتقال از اینترنت ${d.digits(8)} بانک ${from.bank} از ک ${from.card}`;
      case 'ملی':
        return `انتقال به کارت - شتاب شماره کارت طرف مقابل : ${from.card}، نام بانک طرف مقابل : بانک ${from.bank}، کد پایانه : ${d.digits(8)}`;
      default:
        return `انتقال از طریق اینترنت بانک ${from.bank} از کارت ${from.card} ش م ${d.digits(12)} ش پ ${d.digits(6)}`;
    }
  if (a.bank === 'پاسارگاد') return `واریز ${way === 'pol' ? 'پل' : 'پایا'} توسط ${from.name}`;
  if (a.bank === 'سامان') return `واریز ${way === 'pol' ? 'پل' : 'پایا'} ${tracking}`;
  return `واریز حواله ${way === 'pol' ? 'پل' : 'پایا'} ${tracking} از ${from.name}`;
};

/* ------------------------------- The people ------------------------------ */

export interface Habits {
  /** Banks of the user's own accounts. The salary comes to the first. */
  banks: BankName[];
  /** Own accounts whose statements Kooshi never gets. */
  hidden: BankName[];
  rents: boolean;
  salaryDay: number;
  hasLoan: boolean;
  hasCustomers: boolean;
  hasSecondJob?: boolean;
}

export function makePerson(seed: number, habits: Habits, from = '1405/05', length = 4): Person {
  const d = dice(seed);
  const owner = d.pick(['سارا نمونه', 'رضا آزمایشی', 'مینا فرضی']);
  const own = habits.banks.map((bank) => makeAccount(d, bank));
  const unseen = habits.hidden.map((bank) => makeAccount(d, bank, false));
  const months = Array.from({ length }, (_, i) => addMonths(from, i));
  const rows: Row[] = [];
  let event = 0;

  const other = (name: string): Other => {
    const { bank, card, iban } = makeAccount(
      d,
      d.pick(['ملت', 'ملی', 'سامان', 'پاسارگاد'] as const),
    );
    return { name, bank, card, iban };
  };
  const self = (a: Account): Other => ({ name: owner, bank: a.bank, card: a.card, iban: a.iban });
  const add = (
    account: Account,
    date: string,
    clock: string,
    toman: number,
    text: string,
    category: CategoryId,
    name: string,
    what = name,
  ) => {
    if (account.isShared)
      rows.push({
        account,
        date,
        time: clock,
        toman,
        text,
        truth: { category, name, what },
        event,
      });
  };
  const on = (month: string, day: number) =>
    `${month}/${two(Math.max(1, Math.min(day, daysInMonth(month))))}`;
  const after = (date: string, days: number) => {
    const day = Number(date.slice(8)) + days;
    const month = date.slice(0, 7);
    const size = daysInMonth(month);
    return day > size ? on(addMonths(month, 1), day - size) : on(month, day);
  };

  const buy = (
    a: Account,
    date: string,
    clock: string,
    toman: number,
    shop: { terminal: string; category: CategoryId; name: string; isOnline?: boolean },
  ) => {
    event++;
    add(
      a,
      date,
      clock,
      -toman,
      purchase(d, a, shop.terminal, !!shop.isOnline),
      shop.category,
      shop.name,
    );
  };
  const fee = (a: Account, date: string, clock: string, tracking: string) =>
    add(a, date, clock, -d.int(1, 9) * 500, `کارمزد حواله ${tracking}`, 'fees', 'کارمزد بانک');
  const pay = (
    a: Account,
    date: string,
    clock: string,
    toman: number,
    to: Other,
    way: Way,
    category: CategoryId,
    name: string,
    what = name,
  ) => {
    event++;
    const tracking = `${date.replaceAll('/', '')}${d.digits(13)}`;
    add(a, date, clock, -toman, sending(d, a, to, way, tracking), category, name, what);
    if (way !== 'card' && d.chance(0.7)) fee(a, date, clock, tracking);
  };
  const receive = (
    a: Account,
    date: string,
    clock: string,
    toman: number,
    by: Other,
    way: Way,
    category: CategoryId,
    name: string,
    what = name,
  ) => {
    event++;
    const tracking = `${date.replaceAll('/', '')}${d.digits(13)}`;
    add(a, date, clock, toman, receiving(d, a, by, way, tracking), category, name, what);
  };
  /** Between the user's own accounts. Paya waits for the next cycle, and longer before a holiday. */
  const move = (a: Account, b: Account, date: string, clock: string, toman: number, way: Way) => {
    event++;
    const tracking = `${date.replaceAll('/', '')}${d.digits(13)}`;
    const what = `own ${way} ${a.isShared ? '' : 'hidden '}→ ${b.isShared ? '' : 'hidden'}`;
    add(
      a,
      date,
      clock,
      -toman,
      sending(d, a, self(b), way, tracking),
      'transfer',
      'بین حساب‌های خودم',
      what,
    );
    if (way !== 'card' && d.chance(0.8)) fee(a, date, clock, tracking);
    const days = way === 'iban' ? d.pick([0, 1, 1, 2, 3]) : 0;
    const arrives = days ? time(d, 4, 14) : later(clock, d.int(0, way === 'iban' ? 240 : 3));
    // Not every bank prints the number it got from the other one.
    const seen = d.chance(0.5) ? tracking : d.digits(8);
    add(
      b,
      after(date, days),
      arrives,
      toman,
      receiving(d, b, self(a), way, seen),
      'transfer',
      'بین حساب‌های خودم',
      what,
    );
  };

  const [salaryAccount, daily = salaryAccount, ...rest] = own;
  const spending = [daily, daily, daily, ...own.filter((a) => a !== daily)];
  const landlord = other('مالک خیالی');
  const mother = other('مادر خیالی');
  const friends = ['دوست یکم', 'دوست دوم', 'دوست سوم'].map(other);
  const customers = ['مشتری یکم', 'مشتری دوم'].map(other);
  const place = (category: CategoryId, name: string, isOnline = false) => ({
    terminal: d.digits(8).replace(/^0/, '1'),
    category,
    name,
    isOnline,
  });
  const market = place('groceries', 'سوپرمارکت محل');
  const bakery = place('groceries', 'نونوایی');
  const cafes = [place('eatingOut', 'کافه'), place('eatingOut', 'ساندویچی')];
  const film = place('subscriptions', 'اشتراک فیلم', true);
  const clothes = place('clothing', 'لباس‌فروشی');
  const gym = place('health', 'باشگاه');
  const pharmacy = place('health', 'داروخانه');
  const salary = d.price(60e6, 120e6);
  const rent = d.int(12, 25) * 1e6;
  const instalment = d.price(3e6, 9e6);
  const loanNumber = `1405/99/${d.digits(3)}/${d.digits(9)}`;

  const secondJob = other('شرکت دوم');
  months.forEach((month, index) => {
    const pays = habits.salaryDay;
    event++;
    const bonus = d.chance(0.3) ? d.price(1e6, 9e6) : 0;
    add(
      salaryAccount,
      on(month, pays),
      time(d, 7, 11),
      salary + bonus,
      `${d.digits(6)} واریز حقوق متفرقه`,
      'income',
      'حقوق',
    );
    // The salary goes on to where it is spent.
    if (daily !== salaryAccount) {
      const way = d.pick(['pol', 'iban', 'card'] as const);
      move(
        salaryAccount,
        daily,
        on(month, pays),
        time(d, 12, 18),
        way === 'card' ? 10e6 : d.int(40, 55) * 1e6,
        way,
      );
      if (d.chance(0.5))
        move(
          salaryAccount,
          daily,
          after(on(month, pays), 3),
          time(d, 9, 20),
          d.int(5, 15) * 1e6,
          'pol',
        );
    }
    for (const a of rest) {
      move(
        daily,
        a,
        on(month, d.int(4, 20)),
        time(d, 9, 22),
        d.pick([300e3, 500e3, 2e6, 5e6]),
        d.pick(['card', 'pol', 'iban'] as const),
      );
      if (d.chance(0.4))
        move(
          a,
          daily,
          on(month, d.int(21, 27)),
          time(d, 9, 22),
          d.pick([200e3, 700e3, 1e6]),
          'card',
        );
    }
    for (const a of unseen) {
      move(
        daily,
        a,
        on(month, d.int(6, 20)),
        time(d, 9, 22),
        d.pick([1e6, 3e6]),
        d.pick(['card', 'iban'] as const),
      );
      if (d.chance(0.5))
        move(a, daily, on(month, d.int(21, 27)), time(d, 9, 22), d.pick([400e3, 2e6]), 'card');
    }

    if (habits.rents)
      pay(
        daily,
        on(month, d.int(1, 4)),
        time(d, 9, 13),
        rent,
        landlord,
        d.pick(['card', 'iban'] as const),
        'home',
        'اجاره',
      );
    pay(
      daily,
      on(month, d.int(5, 8)),
      time(d, 9, 21),
      d.int(2, 5) * 1e6,
      mother,
      'card',
      'family',
      'مامان',
    );
    if (habits.hasLoan) {
      if (index === 0) {
        event++;
        add(
          own.at(-1)!,
          on(month, 9),
          '10:20',
          200e6,
          `پرداخت تسهیلات قرض الحسنه ${loanNumber}/`,
          'transfer',
          'وام',
        );
        add(
          own.at(-1)!,
          on(month, 9),
          '10:21',
          -600e3,
          `هزینه تمبر مالیاتی${loanNumber}`,
          'fees',
          'تمبر مالیاتی',
        );
      } else {
        event++;
        const text = d.pick([
          `TO LOAN REPAYMENT:${loanNumber}`,
          `بازپرداخت اقساط تسهیلات ${loanNumber}`,
        ]);
        add(own.at(-1)!, on(month, 9), '02:10', -instalment, text, 'instalments', 'قسط وام');
      }
    }

    for (let day = 1; day <= daysInMonth(month); day++) {
      const date = on(month, day);
      if (d.chance(0.45))
        buy(d.pick(spending), date, time(d, 17, 20), d.price(80e3, 1.4e6), market);
      if (d.chance(0.3)) buy(d.pick(spending), date, time(d, 7, 9), d.price(10e3, 90e3), bakery);
      if (d.chance(0.25)) buy(daily, date, time(d, 13, 22), d.price(150e3, 900e3), d.pick(cafes));
    }
    buy(daily, on(month, 12), time(d, 20, 23), 259e3, film);
    buy(daily, on(month, 3), time(d, 7, 21), d.price(1.5e6, 1.6e6), gym);
    if (d.chance(0.6))
      buy(d.pick(spending), on(month, d.int(8, 25)), time(d, 11, 20), d.price(9e5, 6e6), clothes);
    if (d.chance(0.6))
      buy(d.pick(spending), on(month, d.int(1, 28)), time(d, 11, 22), d.price(9e4, 7e5), pharmacy);
    event++;
    add(
      daily,
      on(month, 15),
      time(d, 9, 20),
      -d.price(90e3, 900e3),
      `پرداخت قبض ${d.digits(13)}`,
      'bills',
      'قبض',
    );
    if (d.chance(0.7)) {
      event++;
      add(
        own.at(-1)!,
        on(month, 28),
        '23:50',
        d.price(20e3, 900e3),
        'واریز سود سپرده کوتاه مدت',
        'income',
        'سود سپرده',
      );
    }

    // Friends: a share of a dinner, a loan that comes back, and a purchase that was undone.
    const friend = d.pick(friends);
    receive(
      daily,
      on(month, d.int(10, 26)),
      time(d, 21, 23),
      d.price(150e3, 900e3),
      friend,
      'card',
      'eatingOut',
      'دُنگ دوستان',
    );
    if (index === 1)
      pay(daily, on(month, 14), '16:05', 8e6, friends[0], 'card', 'transfer', 'قرض', 'lent');
    if (index === 2)
      receive(
        daily,
        on(month, 17),
        '18:40',
        8e6,
        friends[0],
        'card',
        'transfer',
        'قرض',
        'lent, came back',
      );
    if (d.chance(0.6)) {
      const [date, clock, toman, number] = [
        on(month, d.int(5, 25)),
        time(d, 10, 15),
        d.price(2e5, 3e6),
        d.digits(7),
      ];
      event++;
      rows.push(
        ...(daily.isShared
          ? [
              {
                account: daily,
                date,
                time: clock,
                toman: -toman,
                event,
                documentNo: number,
                text: purchase(d, daily, clothes.terminal, false),
                truth: { category: 'transfer' as const, name: '', what: 'failed' },
              },
              {
                account: daily,
                date,
                time: later(clock, 4),
                toman,
                event,
                text: `اصلاح سند شماره: ${number}`,
                truth: { category: 'transfer' as const, name: '', what: 'failed, came back' },
              },
            ]
          : []),
      );
    }
    // A second, smaller salary without the word, and a transfer the bank sent back.
    if (habits.hasSecondJob)
      receive(daily, on(month, 27), time(d, 10, 13), 18e6, secondJob, 'pol', 'income', 'کار دوم');
    if (d.chance(0.3)) {
      const [date, clock, toman] = [on(month, d.int(8, 20)), time(d, 9, 12), d.int(2, 9) * 1e6];
      const tracking = `${date.replaceAll('/', '')}${d.digits(13)}`;
      event++;
      add(
        daily,
        date,
        clock,
        -toman,
        sending(d, daily, friends[2], 'iban', tracking),
        'transfer',
        'برگشت خورد',
        'sent back',
      );
      add(
        daily,
        after(date, 1),
        '14:20',
        toman,
        `برگشت حواله پایا ${tracking}`,
        'transfer',
        'برگشت خورد',
        'sent back',
      );
    }
    if (habits.hasCustomers)
      for (const customer of customers)
        receive(
          salaryAccount,
          on(month, d.int(3, 24)),
          time(d, 9, 19),
          d.int(3, 20) * 1e6,
          customer,
          d.pick(['card', 'pol'] as const),
          'income',
          'مشتری',
        );
    // The same round amount goes out and comes in within minutes, and has nothing to do with each other.
    if (own.length > 1 && index % 2 === 0) {
      const date = on(month, d.int(9, 22));
      const amount = d.pick([2e6, 5e6]);
      pay(
        daily,
        date,
        '17:00',
        amount,
        friends[1],
        'card',
        'gifts',
        'کادوی تولد',
        'coincidence, sent',
      );
      receive(
        salaryAccount,
        date,
        '17:04',
        amount,
        habits.hasCustomers ? customers[0] : friends[2],
        'card',
        habits.hasCustomers ? 'income' : 'transfer',
        habits.hasCustomers ? 'مشتری' : 'قرض',
        'coincidence, received',
      );
    }
  });
  // Transfers that arrive after the last statement are not in any file.
  const covered = rows.filter((r) => months.includes(r.date.slice(0, 7)));
  return { owner, accounts: [...own, ...unseen], rows: covered, months };
}

/* --------------------------- The files banks give ------------------------- */

/** One statement as CSV, with the headings of that bank. */
export function statementFile(person: Person, account: Account, month: string): string | null {
  const rows = person.rows
    .filter((r) => r.account === account && r.date.startsWith(month))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  if (!rows.length) return null;
  const before = person.rows
    .filter((r) => r.account === account && r.date < month)
    .reduce((sum, r) => sum + r.toman * 10, 9_000_000_000);
  let balance = before;
  const lines = rows.map((r, i) => {
    const amount = r.toman * 10;
    const previous = balance;
    balance += amount;
    const [into, out] = [Math.max(0, amount), Math.max(0, -amount)];
    const text = `"${r.text}"`;
    const number = r.documentNo ?? 100_000 + person.rows.indexOf(r);
    switch (account.bank) {
      case 'بانکینو':
        return [
          r.date,
          r.time,
          Math.abs(amount),
          balance,
          amount > 0 ? 'واریز' : 'برداشت',
          'متفرقه',
          text,
        ];
      case 'خاورمیانه':
        return [i + 1, text, `${r.time} ${r.date}`, amount, balance];
      case 'ملی':
        return [
          i + 1,
          r.date,
          `${r.time}:00`,
          'مرکزی',
          amount > 0 ? 'واریز' : 'برداشت',
          Math.abs(amount),
          number,
          text,
          balance,
        ];
      case 'پاسارگاد':
        return [i + 1, number, r.date, `${r.time}:00`, text, into, out, balance, previous];
      default:
        return [r.date, r.time, number, text, into, out, balance];
    }
  });
  const heading: Record<BankName, string> = {
    سامان: 'تاریخ,ساعت,شماره سند,شرح,واریز,برداشت,مانده',
    ملت: 'تاریخ,ساعت,شماره سریال,شرح,مبلغ گردش بستانکار,مبلغ گردش بدهکار,مانده',
    بانکینو: 'تاریخ,ساعت,مبلغ (ریال),موجودی (ریال),نوع تراکنش,عنوان,توضیحات',
    خاورمیانه: 'ردیف,شرح تراکنش,زمان تراکنش,مبلغ تراکنش,موجودی',
    ملی: 'ردیف,تاریخ,زمان,شعبه,نوع,مبلغ,شماره پیگیری,شرح,مانده',
    پاسارگاد: 'ردیف,شناسه سند,تاریخ,زمان,شرح,مبلغ واریز,مبلغ برداشت,مبلغ مانده,مبلغ موجودی',
  };
  const top = [`صورت حساب بانک ${account.bank}`, `نام صاحب حساب,${person.owner}`];
  // Bankino's Excel file has headings only.
  if (account.bank !== 'بانکینو') top.push(`شماره شبا,IR${account.iban}`);
  else top.splice(0, 2);
  return [...top, heading[account.bank], ...lines.map((l) => l.join(','))].join('\n');
}

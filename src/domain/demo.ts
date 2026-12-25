/** Made-up statement for trying the app. Every name, number and amount here is fictional. */
import type { AppState, CategoryId, Rule, Transaction } from './types';
import { emptyState } from './state';

const CARD = '6219860000000001';
const LANDLORD = '6037990000000002';
const RELATIVE = '6104330000000003';
const SAVINGS = '000000000000000000000005';

export function demoState(): AppState {
  const rows: Pick<Transaction, 'date' | 'time' | 'amount' | 'text'>[] = [];
  const two = (n: number) => String(n).padStart(2, '0');

  for (const month of [6, 7, 8, 9]) {
    const inflation = { 6: 0.86, 7: 0.93, 8: 1, 9: 1.08 }[month]!;
    const vary = (toman: number) => Math.round((toman * inflation) / 1000) * 1000;
    const add = (day: number, time: string, toman: number, text: string) =>
      rows.push({ date: `1405/${two(month)}/${two(day)}`, time, amount: toman * 10, text });
    const shop = (day: number, time: string, toman: number, terminal: string) =>
      add(
        day,
        time,
        -toman,
        `خرید کالا و خدمات از پایانه فروش ${terminal} نمونه پرداخت از ک ${CARD}`,
      );
    const online = (day: number, time: string, toman: number, gateway: string) =>
      add(day, time, -toman, `خرید کالا و خدمات از اینترنت ${gateway} نمونه پرداخت از ک ${CARD}`);
    const directDebit = (day: number, time: string, toman: number, merchant: string) =>
      add(day, time, -toman, `انتقال وجه پیمان نمونه-برداشت مستقیم-${merchant}`);
    const sendTo = (day: number, time: string, toman: number, card: string, name: string) =>
      add(day, time, -toman, `انتقال به کارت شماره: ${card} بنام: ${name}`);

    add(1, '09:10', 92_000_000, 'واریز حقوق');
    sendTo(1, '10:00', 20_000_000, LANDLORD, 'مالک نمونه');
    sendTo(2, '11:20', 5_000_000, RELATIVE, 'سارا نمونه');
    online(3, '12:05', 4_200_000, '06702557');
    online(4, '20:15', vary(860_000), '05169102');
    online(13, '19:40', vary(1_240_000), '05169102');
    online(22, '21:05', vary(980_000), '14432560');
    [2, 5, 8, 12, 15, 19, 23, 27].forEach((day, i) =>
      shop(day, `18:${two(10 + i * 5)}`, vary(310_000 + i * 95_000), '90000001'),
    );
    [6, 14, 21, 28].forEach((day, i) =>
      shop(day, '21:30', vary(920_000 + i * 260_000), `9000001${i}`),
    );
    [3, 9, 16, 24].forEach((day, i) =>
      directDebit(day, '13:10', vary(285_000 + i * 40_000), 'اسنپ فود'),
    );
    [4, 7, 11, 17, 25].forEach((day, i) =>
      directDebit(day, '08:20', vary(125_000 + i * 30_000), 'تپسی'),
    );
    shop(5, '07:15', 2_800_000, '90000020');
    online(7, '23:10', month === 9 ? 790_000 : 650_000, '90000030');
    online(10, '16:00', vary(2_300_000), '90000040');
    add(11, '17:00', -540_000, 'پرداخت قبض از 90000050 نمونه');
    add(15, '22:40', 610_000, 'انتقال از اینترنت 90000060 نمونه از ک 5022290000000004');
    add(20, '10:30', -18_000_000, `انتقال وجه به شبا ${SAVINGS} به حساب پس انداز`);
    add(20, '10:30', -7_200, 'کارمزد انتقال');
    if (month === 6) shop(19, '20:05', 2_600_000, '90000060');
    if (month === 7) online(9, '11:30', 6_900_000, '90000070');
    if (month === 9) {
      shop(18, '19:20', 3_400_000, '90000041');
      shop(26, '12:10', 1_750_000, '90000021');
    }
  }

  let balance = 1_200_000_000;
  const transactions = rows
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
    .map((row, i) => {
      balance += row.amount;
      return { ...row, id: `demo-${i}`, documentNo: String(1000 + i), balance, bank: 'بانک نمونه' };
    });
  const rule = (category: CategoryId, name: string): Rule => ({ category, name });
  const base = emptyState();
  return {
    ...base,
    demo: true,
    onboarded: true,
    transactions,
    rules: {
      ...base.rules,
      [`card:${LANDLORD}`]: rule('home', 'اجاره'),
      [`card:${RELATIVE}`]: rule('family', 'پول توجیبی سارا'),
      [`iban:${SAVINGS}`]: rule('savings', 'پس‌انداز'),
      'pos:90000001': rule('groceries', 'سوپرمارکت محل'),
      'pos:90000010': rule('eatingOut', 'کافه نمونه'),
      'pos:90000011': rule('eatingOut', 'رستوران نمونه'),
      'pos:90000020': rule('health', 'باشگاه'),
      'net:90000030': rule('subscriptions', 'اشتراک فیلم و موسیقی'),
      'pos:90000060': rule('gifts', 'کادوی تولد'),
      'net:90000070': rule('transport', 'بلیت سفر'),
      'net:90000040': rule('clothing', 'فروشگاه لباس'),
    },
  };
}

import type { Transaction } from '../src/domain/types';

let count = 0;
/** A made-up transaction. Amounts are in toman, as people think of them. */
export function transaction(
  date: string,
  toman: number,
  text: string,
  extra: Partial<Transaction> = {},
): Transaction {
  count++;
  return {
    id: `t${count}`,
    date,
    time: '12:00',
    amount: toman * 10,
    text,
    documentNo: String(count),
    balance: null,
    bank: 'نمونه',
    ...extra,
  };
}
export const shop = (
  date: string,
  toman: number,
  terminal = '90000001',
  extra: Partial<Transaction> = {},
) => transaction(date, -toman, `خرید کالا و خدمات از پایانه فروش ${terminal} نمونه`, extra);
export const cardTransfer = (
  date: string,
  toman: number,
  card = '6037990000000002',
  name = 'مالک نمونه',
) => transaction(date, -toman, `انتقال به کارت شماره: ${card} بنام: ${name}`);

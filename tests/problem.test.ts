import { expect, test } from 'vitest';
import { blackOut, describePage, describeTable } from '../src/domain/problem';
import { makePerson, statementFile } from './life/life';

const banks = ['سامان', 'بانکینو', 'ملی', 'پاسارگاد', 'ملت', 'خاورمیانه'] as const;

test('nothing of a statement gets into a report, whatever the bank', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const person = makePerson(seed, {
      banks: [...banks],
      hidden: [],
      rents: true,
      salaryDay: 1,
      hasLoan: true,
      hasCustomers: true,
    });
    for (const account of person.accounts) {
      const file = statementFile(person, account, person.months[0])!;
      const report = describeTable(file.split('\n').map((line) => line.split(',')));
      expect(report).not.toMatch(/[0-8۰-۹]{2}(?! rows)/);
      for (const word of `${person.owner} خیالی دوست مشتری یکم`
        .split(' ')
        .filter((w) => w !== 'مشتری'))
        expect(report).not.toContain(word);
      expect(report).toMatch(/تاریخ|زمان/);
    }
  }
});
test('hides how big an amount is, and how long a name is', () => {
  expect(blackOut('علی رضایی 1,250,000')).toBe(blackOut('محمدحسین طباطبایی 98,250,000,000'));
  expect(blackOut('کارت 6037990000000002')).toBe('کارت 9999999999999999');
});
test('shows names of columns that are new, but not a name in a heading', () => {
  expect(describeTable([['تاریخ', 'ساعت', 'گردش‌گاه', 'مانده']])).toContain('گردش');
  expect(describeTable([['نام صاحب حساب', 'رضا', 'شعبه', 'تاریخ']])).not.toContain('رضا');
  expect(describePage([{ text: 'سارا نمونه', x: 10, y: 20 }])).toContain('x10:■■■ ■■■');
});

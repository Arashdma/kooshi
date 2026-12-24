import { expect, test } from 'vitest';
import { importFiles } from '../src/app/import-files';
import { emptyState } from '../src/domain/state';
import { makePerson, statementFile } from './life/life';

const person = makePerson(3, {
  banks: ['سامان', 'ملت', 'بانکینو'],
  hidden: [],
  rents: true,
  salaryDay: 1,
  hasLoan: false,
  hasCustomers: false,
});
const files = person.accounts.flatMap((account) =>
  person.months.map(
    (month) =>
      new File([statementFile(person, account, month)!], `${account.iban}-${month.slice(5)}.csv`),
  ),
);

test('one line for each bank when somebody brings many files', async () => {
  const { state, notices } = await importFiles(files, emptyState());
  expect(state.transactions).toHaveLength(person.rows.length);
  expect(notices.map((n) => n.title.split(':')[0]).sort()).toEqual(['بانکینو', 'سامان', 'ملت']);
  expect(notices.every((n) => n.tone === 'good')).toBe(true);
});
test('one line for each file when there are a few, and nothing twice', async () => {
  const first = await importFiles(files.slice(0, 2), emptyState());
  expect(first.notices).toHaveLength(2);
  const again = await importFiles(files.slice(0, 2), first.state);
  expect(again.state.transactions).toHaveLength(first.state.transactions.length);
});
test('a file that cannot be read does not stop the others', async () => {
  const broken = new File(['nothing here'], 'holiday.txt');
  const { state, notices } = await importFiles([broken, files[0]], emptyState());
  expect(state.transactions.length).toBeGreaterThan(0);
  expect(notices.map((n) => n.tone).sort()).toEqual(['error', 'good']);
});

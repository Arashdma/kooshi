import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { decodeText, readSpreadsheet } from '../src/domain/spreadsheet';
import { parseSheets } from '../src/domain/statement';

/** Made-up statements in the way Bank Melli lays them out. */
const fixture = (name: string) => new Uint8Array(readFileSync(`tests/fixtures/${name}`));

describe.each(['melli.xlsx', 'melli.xls'])('%s', (name) => {
  test('reads signs from the type column, and Excel dates', async () => {
    const sheets = await readSpreadsheet(fixture(name));
    const statement = parseSheets(sheets!, name);
    expect(statement).toMatchObject({ bank: 'ملی', ownerName: 'کاربر نمونه', totals: 'match' });
    expect(statement.transactions.map((t) => [t.date, t.time, t.amount])).toEqual([
      ['1405/09/01', '09:10', 920_000_000],
      ['1405/09/02', '18:05', -3_500_000],
      ['1405/09/18', '12:00', -7_200],
    ]);
  });
});

test('reads a web page that is named .xls', async () => {
  const page = `<html><table><tr><th>تاریخ</th><th>شرح</th><th>بدهکار</th><th>بستانکار</th></tr>
    <tr><td>1405/09/02</td><td>خرید &amp; فروش</td><td>1,000</td><td></td></tr></table></html>`;
  const sheets = await readSpreadsheet(new TextEncoder().encode(page));
  const [transaction] = parseSheets(sheets!, 'x').transactions;
  expect([transaction.amount, transaction.text]).toEqual([-1000, 'خرید & فروش']);
});

test('is not fooled by other files', async () => {
  expect(await readSpreadsheet(new TextEncoder().encode('تاریخ,شرح'))).toBeNull();
  await expect(readSpreadsheet(fixture('melli.xlsx').slice(0, 900))).rejects.toThrow();
});

test('reads the old Windows encoding', () => {
  expect(decodeText(new Uint8Array([0xca, 0xc7, 0xd1, 0xed, 0xce]))).toBe('تاريخ');
});

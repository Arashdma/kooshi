import { describe, expect, test } from 'vitest';
import { onlyNew, parseCsv, parsePages, type PositionedText } from '../src/domain/statement';
import { shop } from './helpers';

const CSV = `شماره حساب,ریال
تاریخ,ساعت,شرح,واریز,برداشت,مانده
۱۴۰۵/۰۹/۰۱,۰۹:۱۰,واریز حقوق,"۹۰۰,۰۰۰,۰۰۰",۰,"۹۵۰,۰۰۰,۰۰۰"
۱۴۰۵/۹/۲,18:05,"خرید از پایانه فروش 90000001, نمونه",0,"1,250,000","948,750,000"
بدون تاریخ,,چیزی,0,5,0`;

describe('parseCsv', () => {
  const statement = parseCsv(CSV, 'sample.csv');
  test('reads signed amounts, Persian digits and quoted commas', () => {
    expect(statement.transactions.map((t) => [t.date, t.time, t.amount])).toEqual([
      ['1405/09/01', '09:10', 900_000_000],
      ['1405/09/02', '18:05', -1_250_000],
    ]);
  });
  test('reports rows it could not read', () => expect(statement.skippedRows).toBe(1));
  test('converts toman statements to rial', () => {
    expect(parseCsv(CSV.replace('ریال', 'تومان'), 'x.csv').transactions[1].amount).toBe(
      -12_500_000,
    );
  });
  test('returns nothing for an unrelated file', () =>
    expect(parseCsv('a,b\n1,2', 'x.csv').transactions).toEqual([]));
});

describe('parsePages', () => {
  const row = (y: number, cells: [string, number][]): PositionedText[] =>
    cells.map(([text, x]) => ({ text, x, y, width: 0 }));
  const page = (withdrawalTotal: string) => [
    ...row(10, [
      ['جمع کل واریز', 300],
      ['5,000,000', 200],
    ]),
    ...row(20, [
      ['جمع کل برداشت', 300],
      [withdrawalTotal, 200],
    ]),
    ...row(50, [
      ['ردیف', 500],
      ['تاریخ', 430],
      ['شرح', 300],
      ['واریز', 200],
      ['برداشت', 120],
      ['مانده', 40],
    ]),
    ...row(80, [
      ['1', 500],
      ['1405/09/01', 430],
      ['واریز', 300],
      ['5,000,000', 200],
      ['0', 120],
      ['5,000,000', 40],
    ]),
    ...row(110, [
      ['2', 500],
      ['1405/09/02', 430],
      ['خرید از پایانه', 300],
      ['0', 200],
      ['2,000,000', 120],
      ['3,000,000', 40],
    ]),
    ...row(118, [['فروش 90000001', 300]]),
  ];
  test('rebuilds rows, wrapped lines included, and checks the printed totals', () => {
    const statement = parsePages([page('2,000,000')], 'sample.pdf');
    expect(statement.transactions.map((t) => [t.amount, t.text])).toEqual([
      [5_000_000, 'واریز'],
      [-2_000_000, 'خرید از پایانه فروش 90000001'],
    ]);
    expect(statement.totals).toBe('match');
  });
  test('notices when the totals differ', () =>
    expect(parsePages([page('9,000,000')], 'x.pdf').totals).toBe('mismatch'));
});

describe('onlyNew', () => {
  const [a, b, c] = [shop('1405/09/01', 100), shop('1405/09/02', 200), shop('1405/09/03', 300)];
  test('skips what is already there', () => expect(onlyNew([a, b], [a, b, c])).toEqual([c]));
  test('skips repeats inside one file', () => expect(onlyNew([], [a, a])).toEqual([a]));
  test('recognises a row whose balance changed because the bank reordered it', () => {
    expect(onlyNew([a, b], [{ ...a, id: 'other balance' }, c])).toEqual([c]);
  });
  test('keeps the same row of another bank, once', () => {
    const melli = { ...a, bank: 'ملی' };
    const mellat = { ...a, bank: 'ملت' };
    const added = onlyNew([melli], [mellat]);
    expect(added).toHaveLength(1);
    expect(added[0].id).not.toBe(melli.id);
    expect(onlyNew([melli, ...added], [mellat])).toEqual([]);
    expect(onlyNew([melli, ...added], [melli])).toEqual([]);
  });
  test('knows a file of an unknown bank by any name', () =>
    expect(onlyNew([{ ...a, bank: 'export.csv' }], [{ ...a, bank: 'export-2.csv' }])).toEqual([]));
  test('keeps two real purchases that look the same', () => {
    const twin = { ...a, id: 'twin' };
    expect(onlyNew([a], [a, twin])).toEqual([twin]);
  });
});

describe('the way each bank names its columns', () => {
  const amounts = (csv: string) => parseCsv(csv, 'x.csv').transactions.map((t) => t.amount);
  test('Mellat', () => {
    const csv = `بانک ملت
تاریخ,زمان,شماره سریال,شرح,واریز کننده/ ذینفع,شناسه واریز,مبلغ گردش بدهکار,مبلغ گردش بستانکار,مانده
1405/09/02,18:05:09,12,کارت,علی نمونه,-,"1,000",0,"9,000"
1405/09/01,10:00:00,11,واریز,,-,0,"10,000","10,000"
,,,مجموع,,,"1,000","10,000",`;
    const { bank, transactions, skippedRows } = parseCsv(csv, 'x.csv');
    expect(bank).toBe('ملت');
    expect(skippedRows).toBe(0);
    expect(transactions[0]).toMatchObject({ amount: -1000, text: 'کارت بنام: علی نمونه' });
  });
  test('Melli, with one amount and a type', () =>
    expect(
      amounts('ردیف;تاریخ;نوع;مبلغ;شرح\n1;1405/09/01;واریز;500;الف\n2;1405/09/01;برداشت;200;ب'),
    ).toEqual([500, -200]));
  test('Pasargad, with the balance before and after, and statistics at the end', () => {
    const csv = `مبلغ موجودی,,مبلغ مانده,,مبلغ برداشت,مبلغ واریز,شرح,زمان,تاریخ,شناسه سند,ردیف
"900",,"400",,"500",0,"سند خرید کالا، در کسب و کار ""کارگزاری نمونه""",12:00:01,1405/02/20,71,1
"100",,"900",,0,"800",واریز پایا توسط نمونه سارا رضا,11:00:02,1405/02/10,70,2
معدل موجودی,,حداکثر مبلغ مانده,,مجموع مبلغ تراکنش,,,,,,
"500",,"900",,"1,300",,,,,,`;
    const { bank, transactions, skippedRows, totals } = parseCsv(csv, 'x.csv');
    expect([bank, skippedRows]).toEqual(['پاسارگاد', 0]);
    expect(totals).not.toBe('mismatch');
    expect(transactions.map((t) => [t.amount, t.balance, t.documentNo])).toEqual([
      [-500, 400, '71'],
      [800, 900, '70'],
    ]);
  });
  test('Melli, known by its headings, with joiners between the letters of the name', () => {
    const name = [...'نمونه'].join('\u200c') + '\u200c \u200c' + [...'سارا'].join('\u200c');
    const csv = `نام و نام خانوادگی:,${name},کد ملی:,1
ردیف,تاریخ,زمان,شعبه,نوع,مبلغ,شماره پیگیری,اطلاعات تکمیلی,شرح,توضیحات,مانده
1,1405/02/12,09:00:00,نمونه (1),برداشت,"1,000",A1,,کارمزد,,"4,000"`;
    const { bank, ownerName, transactions } = parseCsv(csv, 'x.csv');
    expect([bank, ownerName, transactions[0].amount]).toEqual(['ملی', 'نمونه سارا', -1000]);
  });
  test('Middle East Bank, with the date in the time column and labels after their values', () => {
    const csv = `100000000000000001,شماره حساب,سارا نمونه,,نام صاحب حساب
ریال,ارز حساب,1,شناسه مشتری,,مرجع
موجودی,مبلغ تراکنش,زمان تراکنش,شرح تراکنش,ردیف
"۸,۰۰۰","-۲,۰۰۰","09:05 دوشنبه، 12 اردیبهشت 1405",به شبا IR990120000000000000000009,1
"۱۰,۰۰۰","+۱۰,۰۰۰","08:00 یکشنبه، 11 اردیبهشت 1405",واریز,2`;
    const { bank, account, ownerName, transactions } = parseCsv(csv, 'x.csv');
    // The account is the owner's, not the one the money went to.
    expect([bank, account, ownerName]).toEqual(['خاورمیانه', '100000000000000001', 'سارا نمونه']);
    expect(transactions.map((t) => [t.date, t.time, t.amount])).toEqual([
      ['1405/02/12', '09:05', -2000],
      ['1405/02/11', '08:00', 10_000],
    ]);
  });
  test('Bankino, whose Excel file has headings only', () => {
    const csv = `تاریخ,ساعت,مبلغ (ریال),موجودی (ریال),نوع تراکنش,عنوان,توضیحات
۱۴۰۵-۰۲-۱۰,۰۸:۰۰,900,900.0,واریز,متفرقه,واریز حقوق آبان
۱۴۰۵-۰۲-۲۰,۰۹:۰۰,200.0,700,برداشت,کارمزد,کارمزد حواله پل 1`;
    const { bank, transactions, totals } = parseCsv(csv, 'x.csv');
    expect([bank, totals]).toEqual(['بانکینو', 'not-printed']);
    expect(transactions.map((t) => [t.amount, t.text])).toEqual([
      [900, 'متفرقه واریز حقوق آبان'],
      [-200, 'کارمزد حواله پل 1'],
    ]);
  });
  test('without any sign, the balance tells', () =>
    expect(
      amounts('تاریخ,شرح,مبلغ,مانده\n14050901,الف,500,500\n14050902,ب,200,300\n14050903,پ,50,350'),
    ).toEqual([500, -200, 50]));
  test('an IBAN names the bank', () =>
    expect(
      parseCsv(
        'IR12 0190 0000 0000 0000 0000 01\nتاریخ,شرح,برداشت,واریز\n1405/09/01,الف,1,',
        'x.csv',
      ).bank,
    ).toBe('صادرات'));
  test('warns when balances do not add up', () =>
    expect(
      parseCsv(
        'تاریخ,شرح,برداشت,واریز,مانده\n1405/09/01,الف,1,,9\n1405/09/02,ب,1,,5\n1405/09/03,پ,1,,2',
        'x.csv',
      ).totals,
    ).toBe('mismatch'));
});

test('puts letters and two-line headings of a PDF back together', () => {
  const letters = (text: string, right: number, y: number) =>
    [...text].map((letter, i) => ({ text: letter, x: right - (i + 1) * 5, y, width: 5 }));
  const page = [
    ...letters('تاریخ', 500, 57),
    ...letters('شرح', 400, 57),
    ...letters('مبلغ', 300, 50),
    ...letters('بدهکار', 300, 64),
    ...letters('مبلغ', 200, 50),
    ...letters('بستانکار', 200, 64),
    ...letters('مانده', 100, 57),
    { text: '1405/09/01', x: 455, y: 80, width: 45 },
    ...letters('نان', 400, 80),
    { text: '700', x: 280, y: 80, width: 15 },
    { text: '0', x: 180, y: 80, width: 5 },
    { text: '300', x: 80, y: 80, width: 15 },
  ];
  expect(parsePages([page], 'x.pdf').transactions).toMatchObject([
    { date: '1405/09/01', text: 'نان', amount: -700, balance: 300 },
  ]);
});

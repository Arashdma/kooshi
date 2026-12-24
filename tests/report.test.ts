import { expect, test } from 'vitest';
import { addMonths, daysInMonth, weekdayName } from '../src/domain/dates';
import { demoState } from '../src/domain/demo';
import { identify } from '../src/domain/identify';
import { monthReport, reportMonths } from '../src/domain/report';
import { emptyState } from '../src/domain/state';
import { formatMoney, parseNumber } from '../src/domain/text';
import { shop, transaction } from './helpers';

test('money paid back lowers the category it belongs to', () => {
  const dinner = shop('1405/09/05', 1_000_000);
  const share = transaction('1405/09/06', 400_000, 'انتقال از ک 5022290000000004');
  const label = { category: 'eatingOut', name: 'شام' } as const;
  const entries = identify({
    ...emptyState(),
    transactions: [dinner, share],
    overrides: { [dinner.id]: label, [share.id]: label },
  });
  const report = monthReport(entries, '1405/09');
  expect(report.spent).toBe(6_000_000);
  expect(report.categories).toHaveLength(1);
  expect(report.change).toBeNull();
});
test('the demo month adds up', () => {
  const report = monthReport(identify(demoState()), '1405/09');
  expect(report.categories.reduce((sum, c) => sum + c.amount, 0)).toBe(report.spent);
  expect(report.saved).toBe(180_000_000);
  expect(report.change).toBeGreaterThan(0);
});
test('Jalali calendar', () => {
  expect(addMonths('1405/12', 1)).toBe('1406/01');
  expect(addMonths('1405/01', -1)).toBe('1404/12');
  expect([
    daysInMonth('1405/06'),
    daysInMonth('1405/09'),
    daysInMonth('1403/12'),
    daysInMonth('1404/12'),
  ]).toEqual([31, 30, 30, 29]);
  expect(weekdayName('1405/10/01')).toBe('سه‌شنبه');
  expect(weekdayName('1405/01/01')).toBe('شنبه');
});
test('numbers', () => {
  expect(parseNumber('۱٬۲۵۰٬۰۰۰-')).toBe(-1_250_000);
  expect(parseNumber('ندارد')).toBeNull();
  expect(formatMoney(-12_500_000)).toBe('۱٫۲۵ میلیون تومان');
});

test('opens the latest month that is more than a few loose days', () => {
  const rows = (month: string, count: number) =>
    Array.from({ length: count }, (_, i) =>
      shop(`${month}/${String(i + 1).padStart(2, '0')}`, 1000),
    );
  const months = (...lists: ReturnType<typeof rows>[]) =>
    reportMonths(identify({ ...emptyState(), transactions: lists.flat() })).first;
  expect(months(rows('1405/07', 20), rows('1405/08', 15), rows('1405/09', 3))).toBe('1405/08');
  expect(months(rows('1405/09', 3))).toBe('1405/09');
  expect(months()).toBeUndefined();
});

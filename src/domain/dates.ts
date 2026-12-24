import type { Month } from './types';
import { formatNumber } from './text';

const MONTH_NAMES = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];
const WEEKDAYS = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه'];
const FIRST_YEAR = 1300;
/** 1 Dey 1405 (22 December 2026) was a Tuesday, index 3. */
const ANCHOR = { date: '1405/10/01', weekday: 3 };

const isLeap = (year: number) => (year * 8 + 29) % 33 < 8;
export const monthOf = (date: string): Month => date.slice(0, 7);
export const dayOf = (date: string) => Number(date.slice(8));

export function daysInMonth(month: Month): number {
  const [year, m] = month.split('/').map(Number);
  if (m <= 6) return 31;
  return m < 12 || isLeap(year) ? 30 : 29;
}

export function addMonths(month: Month, count: number): Month {
  const [year, m] = month.split('/').map(Number);
  const index = year * 12 + (m - 1) + count;
  return `${Math.floor(index / 12)}/${String((index % 12) + 1).padStart(2, '0')}`;
}

function dayNumber(date: string): number {
  const [year, month, day] = date.split('/').map(Number);
  let total = day;
  for (let y = FIRST_YEAR; y < year; y++) total += isLeap(y) ? 366 : 365;
  return total + (month <= 6 ? (month - 1) * 31 : 186 + (month - 7) * 30);
}

/** 0 is Saturday, 6 is Friday. */
export function weekdayIndex(date: string): number {
  return (((dayNumber(date) - dayNumber(ANCHOR.date) + ANCHOR.weekday) % 7) + 7) % 7;
}
export const weekdayName = (date: string) => WEEKDAYS[weekdayIndex(date)];
export const monthName = (month: Month) => MONTH_NAMES[Number(month.slice(5)) - 1];
export const formatMonth = (month: Month) =>
  `${monthName(month)} ${Number(month.slice(0, 4)).toLocaleString('fa-IR', { useGrouping: false })}`;
export const formatDay = (date: string) =>
  `${weekdayName(date)} ${formatNumber(dayOf(date), 0)} ${monthName(monthOf(date))}`;

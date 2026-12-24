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

export const daysBetween = (from: string, to: string) => dayNumber(to) - dayNumber(from);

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

/* ---------------------- Dates as banks write them ----------------------- */

const pad = (n: number | string) => String(n).padStart(2, '0');
const DAY_MS = 24 * 60 * 60 * 1000;
/** Day 0 of Excel, which stores dates as numbers. */
const EXCEL_EPOCH = Date.UTC(1899, 11, 30);
const EXCEL_NUMBER = /^[34567]\d{4}(\.\d+)?$/;
const PERSIAN_CALENDAR = new Intl.DateTimeFormat('en-US-u-ca-persian', {
  timeZone: 'UTC',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});

function fromGregorian(time: number): string {
  const parts = PERSIAN_CALENDAR.formatToParts(time);
  const part = (type: string) => parseInt(parts.find((p) => p.type === type)!.value, 10);
  return `${part('year')}/${pad(part('month'))}/${pad(part('day'))}`;
}

/** Finds a date in normalised text and returns it as `YYYY/MM/DD`, or null. */
export function readDate(text: string): string | null {
  const date = (year: string, month: string | number, day: string) =>
    Number(month) >= 1 && Number(month) <= 12 && Number(day) >= 1 && Number(day) <= 31
      ? `${year}/${pad(month)}/${pad(day)}`
      : null;
  let match = text.match(/(?<!\d)(1[34]\d\d)[/\-.](\d{1,2})[/\-.](\d{1,2})/);
  if (match) return date(match[1], match[2], match[3]);
  match = text.match(/(?<!\d)(\d{1,2})[/\-.](\d{1,2})[/\-.](1[34]\d\d)(?!\d)/);
  if (match) return date(match[3], match[2], match[1]);
  match = text.match(/(?<!\d)(1[34]\d\d)(\d\d)(\d\d)(?!\d)/);
  if (match) return date(match[1], match[2], match[3]);
  match = text.match(new RegExp(`(\\d{1,2}) (${MONTH_NAMES.join('|')})(?: ماه)? (1[34]\\d\\d)`));
  if (match) return date(match[3], MONTH_NAMES.indexOf(match[2]) + 1, match[1]);
  match = text.match(/(?<!\d)(20\d\d)[/\-.](\d{1,2})[/\-.](\d{1,2})/);
  if (match && date(match[1], match[2], match[3]))
    return fromGregorian(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (EXCEL_NUMBER.test(text))
    return fromGregorian(EXCEL_EPOCH + Math.floor(Number(text)) * DAY_MS);
  return null;
}

/** `HH:MM` from 18:05, 18:05:09, 180509, or the part of a day that Excel stores. Empty when unknown. */
export function readTime(text: string): string {
  const clock =
    text.match(/(?<!\d)([01]?\d|2[0-3]):([0-5]\d)/) ??
    text.match(/^([01]\d|2[0-3])([0-5]\d)(?:[0-5]\d)?$/);
  if (clock) return `${pad(clock[1])}:${clock[2]}`;
  const fraction = /^0\.\d+$/.test(text) || EXCEL_NUMBER.test(text) ? Number(text) % 1 : 0;
  if (!fraction) return '';
  const minutes = Math.floor(fraction * 24 * 60 + 1 / 120);
  return `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`;
}

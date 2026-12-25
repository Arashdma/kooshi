import { useState } from 'react';
import { Check, TrendingDown, TrendingUp } from 'lucide-react';
import { CATEGORY_STYLE } from '../../components/category-style';
import { Kooshi } from '../../components/Kooshi';
import { categoryName } from '../../domain/categories';
import { daysInMonth, monthName, weekdayIndex } from '../../domain/dates';
import type { Ahead, Recurring } from '../../domain/recurring';
import { formatMoney, formatNumber } from '../../domain/text';
import type { AppState } from '../../domain/types';
import { Total } from '../report/Total';
import { AheadBar } from './AheadBar';

const WEEK = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];

/** What will be paid next month anyway, because it was paid every month so far. */
export function AheadPage({
  ahead,
  state,
  onSearch,
}: {
  ahead: Ahead;
  state: AppState;
  onSearch: (query: string) => void;
}) {
  const { month, payments, due, paid, income } = ahead;
  const [day, setDay] = useState<number | null>(null);
  const total = due + paid;
  const nameOf = (p: Recurring) => p.name || categoryName(p.category, state);
  if (!payments.length)
    return (
      <div className="grid min-h-[60vh] place-content-center justify-items-center gap-6 text-center">
        <Kooshi height={150} />
        <div>
          <h1 className="text-2xl font-extrabold">هنوز زوده</h1>
          <p className="mx-auto max-w-80 text-muted">
            دو سه ماه صورت‌حساب که بدی، می‌فهمم چی هر ماه تکرار می‌شه.
          </p>
        </div>
      </div>
    );
  const shown = day === null ? payments : payments.filter((p) => p.day === day);
  return (
    <>
      <header className="mb-7">
        <Total label={`${monthName(month)} نیومده، از قبل رفته`} amount={total}>
          {income > 0 && (
            <p className="text-sm text-muted">
              {formatNumber((total / income) * 100, 0)}٪ از درآمد همیشگیت
            </p>
          )}
        </Total>
      </header>
      <AheadBar ahead={ahead} />
      <div className="mt-10 grid gap-x-14 gap-y-10 lg:grid-cols-[360px_minmax(0,1fr)]">
        <section aria-label={`تقویم ${monthName(month)}`}>
          <div
            className="grid grid-cols-7 gap-1.5 text-center text-xs text-muted"
            aria-hidden="true"
          >
            {WEEK.map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>
          <div className="mt-2 grid grid-cols-7 gap-1.5">
            {Array.from({ length: weekdayIndex(`${month}/01`) }, (_, i) => (
              <span key={`empty-${i}`} />
            ))}
            {Array.from({ length: daysInMonth(month) }, (_, i) => {
              const today = payments.filter((p) => p.day === i + 1);
              const biggest = today.toSorted((a, b) => b.amount - a.amount)[0];
              if (!biggest)
                return (
                  <span
                    key={i}
                    className="grid aspect-square place-items-center rounded-xl text-sm text-muted/60"
                  >
                    {formatNumber(i + 1)}
                  </span>
                );
              const { icon: Icon, color } = CATEGORY_STYLE[biggest.category];
              const isDimmed = day !== null && day !== i + 1;
              return (
                <button
                  key={i}
                  type="button"
                  aria-pressed={day === i + 1}
                  aria-label={`${formatNumber(i + 1)} ${monthName(month)}: ${today.map(nameOf).join('، ')}`}
                  onClick={() => setDay(day === i + 1 ? null : i + 1)}
                  className={`relative grid aspect-square place-items-center rounded-xl text-canvas transition active:scale-95 ${isDimmed ? 'opacity-35' : ''}`}
                  style={{ background: color }}
                >
                  <Icon className="size-5" strokeWidth={2.4} />
                  <span className="absolute start-1.5 top-0.5 text-[11px] leading-4 font-bold">
                    {formatNumber(i + 1)}
                  </span>
                  {today.length > 1 && (
                    <span className="absolute -end-1 -top-1 grid size-[18px] place-items-center rounded-full bg-ink text-[11px] leading-none font-bold">
                      {formatNumber(today.length)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
        <ul className="-mx-3 self-start">
          {shown.map((p) => {
            const { icon: Icon, color } = CATEGORY_STYLE[p.category];
            const Trend = p.change > 0 ? TrendingUp : TrendingDown;
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => onSearch(nameOf(p))}
                  className="flex w-full items-center gap-4 rounded-xl px-3 py-2.5 text-start hover:bg-hover/60"
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-hover">
                    <Icon className="size-5" style={{ color }} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{nameOf(p)}</span>
                    <span className="block text-sm text-muted">
                      {p.isPaid ? (
                        <>
                          <Check className="me-1 inline size-4 text-positive" />
                          جلوتر دادی
                        </>
                      ) : (
                        `حدود ${formatNumber(p.day)} ${monthName(month)}`
                      )}
                    </span>
                  </span>
                  <span className="shrink-0 text-end">
                    <span className="block font-medium">{formatMoney(p.amount)}</span>
                    {p.change !== 0 && (
                      <span className="block text-xs text-muted">
                        <Trend className="me-1 inline size-3.5" />
                        {formatNumber(Math.abs(p.change) * 100, 0)}٪{' '}
                        {p.change > 0 ? 'گرون‌تر شد' : 'ارزون‌تر شد'}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}

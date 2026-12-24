import { useState } from 'react';
import { formatDay } from '../../domain/dates';
import { formatMoney, formatNumber } from '../../domain/text';
import type { Month } from '../../domain/types';

const LABELLED_DAYS = [1, 5, 10, 15, 20, 25, 30];

/** Spending per day. Day 1 is on the right, as Persian reads. */
export function DailyBars({ month, daily }: { month: Month; daily: number[] }) {
  const max = Math.max(...daily);
  const busiest = daily.indexOf(max);
  const [hovered, setHovered] = useState<number | null>(null);
  const day = hovered ?? busiest;
  if (max <= 0) return null;
  return (
    <section className="relative border-t border-line pt-8">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="text-lg font-bold">
          روز به روز <span className="text-sm font-normal text-muted">بدون اجاره و قسط</span>
        </h2>
        <p className="text-sm">
          <span className="text-muted">
            {hovered === null && 'پرخرج‌ترین: '}
            {formatDay(`${month}/${String(day + 1).padStart(2, '0')}`)}
          </span>{' '}
          <b className="font-semibold">{formatMoney(daily[day])}</b>
        </p>
      </div>
      <div
        className="mt-4 flex h-32 border-b border-line-strong"
        onPointerLeave={() => setHovered(null)}
      >
        {daily.map((amount, i) => (
          <div
            key={i}
            className="flex flex-1 items-end justify-center px-px"
            onPointerEnter={() => setHovered(i)}
          >
            {amount > 0 && (
              <div
                className={`w-full max-w-5 rounded-t transition-colors ${i === day ? 'bg-ink' : 'bg-ink/20'}`}
                style={{ height: `${Math.max(2, (amount / max) * 100)}%` }}
              />
            )}
          </div>
        ))}
      </div>
      <div className="mt-1 flex text-xs text-muted" aria-hidden="true">
        {daily.map((_, i) => (
          <span key={i} className="flex flex-1 justify-center">
            {LABELLED_DAYS.includes(i + 1) && formatNumber(i + 1)}
          </span>
        ))}
      </div>
      <div className="sr-only">
        <table>
          <caption>خرج هر روز</caption>
          <tbody>
            {daily.map(
              (amount, i) =>
                amount > 0 && (
                  <tr key={i}>
                    <th>{formatNumber(i + 1)}</th>
                    <td>{formatMoney(amount)}</td>
                  </tr>
                ),
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

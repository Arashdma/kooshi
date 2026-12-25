import { CATEGORY_STYLE } from '../../components/category-style';
import { categoryName } from '../../domain/categories';
import type { Changes, MonthTotal } from '../../domain/changes';
import { addMonths, monthName } from '../../domain/dates';
import { formatMoney, formatNumber } from '../../domain/text';
import type { AppState, Month } from '../../domain/types';
import { MonthsChart } from './MonthsChart';

/** Below this a month counts as the same as the one before. */
const SAME = 0.03;
const MOST = 5;

/** «Azar» or, while the month is not over, the same days of it. */
const previousName = (month: Month, { until }: Changes) =>
  `${until ? 'همین موقعِ ' : ''}${monthName(addMonths(month, -1))}`;

export function changeText(month: Month, changes: Changes): string {
  const share = changes.diff / changes.before;
  if (Math.abs(share) < SAME) return `مثل ${previousName(month, changes)}`;
  return `${formatNumber(Math.abs(share) * 100, 0)}٪ ${share > 0 ? 'بیشتر' : 'کمتر'} از ${previousName(month, changes)}`;
}

interface Props {
  state: AppState;
  month: Month;
  changes: Changes | null;
  totals: MonthTotal[];
  unknown: number;
  onMonth: (month: Month) => void;
  onCategory: (query: string) => void;
}
export function ChangesSection({
  state,
  month,
  changes,
  totals,
  unknown,
  onMonth,
  onCategory,
}: Props) {
  if (totals.length < 2) return null;
  const movers = changes?.movers.slice(0, MOST) ?? [];
  const widest = Math.max(...movers.map((m) => Math.abs(m.diff)));
  const isSame = changes && Math.abs(changes.diff) < changes.before * SAME;
  const reason = changes?.movers.find((m) => Math.sign(m.diff) === Math.sign(changes.diff));
  return (
    <section className="border-t border-line pt-8">
      <h2 className="text-lg font-bold">چی عوض شد؟</h2>
      {!changes && (
        <p className="mb-6 text-muted">
          {unknown > 0
            ? 'چند تا از نشناخته‌ها رو که بگی، مقایسه‌ش هم درمیاد.'
            : 'برای مقایسه، ماه قبلش باید کامل باشه.'}
        </p>
      )}
      {changes && (
        <p className="mb-6 text-muted">
          {isSame ? (
            <>تقریباً اندازه‌ی {previousName(month, changes)} خرج کردی.</>
          ) : (
            <>
              <b className="font-semibold text-ink">
                {formatMoney(changes.diff)} {changes.diff > 0 ? 'بیشتر' : 'کمتر'}
              </b>{' '}
              از {previousName(month, changes)}.
              {reason && (
                <>
                  {' '}
                  بیشترش سر{' '}
                  <b className="font-semibold text-ink">
                    {categoryName(reason.category, state)}
                    {reason.place &&
                      reason.place !== categoryName(reason.category, state) &&
                      ` (${reason.place})`}
                  </b>
                  .
                </>
              )}
            </>
          )}
          {unknown > changes.now * 0.15 && <> {formatMoney(unknown)} رو هنوز نشناختم.</>}
        </p>
      )}
      <div className="grid gap-x-14 gap-y-8 lg:grid-cols-2">
        <MonthsChart totals={totals} month={month} onMonth={onMonth} />
        {movers.length > 0 && (
          <ul className="space-y-1 self-end">
            <li aria-hidden="true" className="flex justify-between px-2 text-xs text-muted">
              <span>کمتر شد</span>
              <span>بیشتر شد</span>
            </li>
            {movers.map((m) => {
              const { icon: Icon, color } = CATEGORY_STYLE[m.category];
              const isMore = m.diff > 0;
              return (
                <li key={m.category}>
                  <button
                    type="button"
                    onClick={() => onCategory(categoryName(m.category, state))}
                    className="w-full rounded-xl px-2 py-1.5 text-start hover:bg-hover/60"
                  >
                    <span className="flex items-center gap-2.5 text-sm">
                      <Icon className="size-4 shrink-0" style={{ color }} />
                      <span className="flex-1 truncate font-medium">
                        {categoryName(m.category, state)}
                      </span>
                      <span className="shrink-0">
                        {isMore ? '+' : '−'} {formatMoney(m.diff)}
                      </span>
                    </span>
                    {/* Less to the right, more to the left, as Persian reads. */}
                    <span className="relative mt-1.5 block h-2 rounded-full bg-line">
                      <span className="absolute inset-y-[-3px] start-1/2 w-px bg-line-strong" />
                      <span
                        className={`absolute inset-y-0 ${isMore ? 'start-1/2 rounded-e-full' : 'end-1/2 rounded-s-full'}`}
                        style={{
                          width: `${Math.max(1.5, (Math.abs(m.diff) / widest) * 50)}%`,
                          background: color,
                        }}
                      />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

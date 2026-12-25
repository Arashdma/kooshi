import { CATEGORY_STYLE } from '../../components/category-style';
import type { MonthTotal } from '../../domain/changes';
import { monthName } from '../../domain/dates';
import { formatMoney, formatNumber } from '../../domain/text';
import type { CategoryId, Month } from '../../domain/types';

/** Not a colour of a category: stripes say that it is still open. */
const UNKNOWN = 'repeating-linear-gradient(135deg, #ffffff38 0 2px, #ffffff12 2px 6px)';
const ORDER = Object.keys(CATEGORY_STYLE) as CategoryId[];

/** The last months side by side, in the colours of the donut. Tap one to open it. */
export function MonthsChart({
  totals,
  month,
  onMonth,
}: {
  totals: MonthTotal[];
  month: Month;
  onMonth: (month: Month) => void;
}) {
  const height = (t: MonthTotal) => t.unknown + t.byCategory.reduce((s, c) => s + c.amount, 0);
  const max = Math.max(...totals.map(height));
  if (totals.length < 2 || max <= 0) return null;
  return (
    <div className="flex h-60 items-stretch gap-2 md:gap-4">
      {totals.map((t) => {
        const isShown = t.month === month;
        const parts = t.byCategory.toSorted(
          (a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category),
        );
        return (
          <button
            key={t.month}
            type="button"
            aria-pressed={isShown}
            aria-label={`${monthName(t.month)}: ${formatMoney(t.spent)}`}
            onClick={() => onMonth(t.month)}
            className={`group flex max-w-24 flex-1 flex-col items-center justify-end gap-1.5 transition-opacity ${isShown ? '' : 'opacity-40 hover:opacity-80'}`}
          >
            <span className={`text-sm ${isShown ? 'font-bold' : ''}`}>
              {formatNumber(t.spent / 1e7, 1)}
            </span>
            <span
              className="flex w-full max-w-14 flex-col-reverse gap-[2px] overflow-hidden rounded-t-lg rounded-b-[3px]"
              style={{
                height: `${(height(t) / max) * 76}%`,
              }}
            >
              {parts.map((c) => (
                <span
                  key={c.category}
                  className="min-h-[2px]"
                  style={{ flex: `${c.amount} 0 0`, background: CATEGORY_STYLE[c.category].color }}
                />
              ))}
              {t.unknown > 0 && (
                <span
                  title={`${formatMoney(t.unknown)} نشناختم`}
                  style={{ flex: `${t.unknown} 0 0`, background: UNKNOWN }}
                />
              )}
            </span>
            <span className={`text-xs ${isShown ? 'font-semibold' : 'text-muted'}`}>
              {monthName(t.month)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

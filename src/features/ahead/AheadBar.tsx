import { CATEGORY_STYLE } from '../../components/category-style';
import type { Ahead } from '../../domain/recurring';
import { formatMoney } from '../../domain/text';

/** The next income as one bar: what is gone before it arrives, in colours, and what is left. */
export function AheadBar({ ahead, isSmall }: { ahead: Ahead; isSmall?: boolean }) {
  const { payments, income, due, paid } = ahead;
  const total = due + paid;
  const whole = Math.max(income, total);
  const left = income - total;
  return (
    <div>
      <div
        className={`flex gap-[3px] overflow-hidden ${isSmall ? 'h-4 rounded-md' : 'h-16 rounded-2xl'} ${left > 0 ? 'bg-line' : ''}`}
      >
        {payments
          .toSorted((a, b) => b.amount - a.amount)
          .map((p) => {
            const { icon: Icon, color } = CATEGORY_STYLE[p.category];
            const share = p.amount / whole;
            return (
              <span
                key={p.id}
                title={`${p.name}: ${formatMoney(p.amount)}`}
                className={`grid min-w-[3px] place-items-center text-canvas ${p.isPaid ? 'opacity-45' : ''}`}
                style={{ width: `${share * 100}%`, background: color }}
              >
                {!isSmall && share > 0.07 && <Icon className="size-5" strokeWidth={2.4} />}
              </span>
            );
          })}
      </div>
      {!isSmall && income > 0 && (
        <p className="mt-2.5 flex justify-between text-sm">
          <span className="text-muted">از قبل رفته</span>
          <span>
            {left >= 0 ? (
              <>
                <b className="font-semibold">{formatMoney(left)}</b>{' '}
                <span className="text-muted">می‌مونه</span>
              </>
            ) : (
              <b className="font-semibold text-negative">{formatMoney(left)} کم میاد</b>
            )}
          </span>
        </p>
      )}
    </div>
  );
}

import { Plus } from 'lucide-react';
import { Button } from '../../components/Button';
import type { Coverage } from '../../domain/coverage';
import { dayOf, monthName, monthOf } from '../../domain/dates';
import { formatMoney, formatNumber } from '../../domain/text';
import type { Month } from '../../domain/types';

const shortDay = (date: string) => `${formatNumber(dayOf(date), 0)} ${monthName(monthOf(date))}`;

/** Shown only when something is missing: which days of which bank Kooshi has not seen. */
export function Missing({
  coverage,
  month,
  onAddFile,
}: {
  coverage: Coverage;
  month: Month;
  onAddFile: () => void;
}) {
  const { gaps, behind, banks } = coverage;
  if (!gaps.length && !behind.length) return null;
  return (
    <section className="panel mb-8 p-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-60">
          <h2 className="font-semibold">{monthName(month)} کامل نیست</h2>
          <ul className="text-sm text-muted">
            {gaps.map((g) => (
              <li key={g.bank + g.from}>
                {g.bank}:{' '}
                {g.from === g.to
                  ? `${shortDay(g.from)} یه چیزی کمه`
                  : `بین ${shortDay(g.from)} و ${shortDay(g.to)} یه تیکه نیست`}
                ، مانده {formatMoney(g.change)} {g.change > 0 ? 'بیشتر' : 'کمتر'} شده.
              </li>
            ))}
            {behind.map((b) => (
              <li key={b.bank}>
                {b.bank}: فقط تا {shortDay(b.until)} رو دارم.
              </li>
            ))}
          </ul>
        </div>
        <Button size="sm" variant="outline" onClick={onAddFile}>
          <Plus />
          بقیه‌ش رو بده
        </Button>
      </div>
      <div className="mt-4 space-y-2" aria-hidden="true">
        {banks.map((b) => (
          <div key={b.bank} className="flex items-center gap-3">
            <span className="w-20 shrink-0 truncate text-xs text-muted">{b.bank}</span>
            <span className="flex flex-1 gap-[2px]">
              {b.days.map((isThere, i) => (
                <span
                  key={i}
                  className={`h-3.5 flex-1 rounded-[2px] ${isThere ? 'bg-ink/30' : 'bg-amber'}`}
                />
              ))}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

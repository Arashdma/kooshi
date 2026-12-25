import { useMemo, type ReactNode } from 'react';
import { Banknote } from 'lucide-react';
import type { PageProps } from '../../app/App';
import { Button } from '../../components/Button';
import { CATEGORY_STYLE, OTHER_COLOR } from '../../components/category-style';
import { Kooshi } from '../../components/Kooshi';
import { SPENDING } from '../../domain/categories';
import { formatMonth, monthName } from '../../domain/dates';
import { answerBrought } from '../../domain/brought';
import { identify } from '../../domain/identify';
import { incomeReport, monthReport } from '../../domain/report';
import { formatMoney } from '../../domain/text';
import { BarRow } from '../report/BarRow';
import { Donut } from '../report/Donut';
import { Total } from '../report/Total';

const UNNAMED = 'درآمد';
/** The category colours, whose order keeps neighbours apart. Smaller sources share grey. */
const COLORS = Object.entries(CATEGORY_STYLE)
  .filter(([id]) => SPENDING.some((s) => s === id))
  .map(([, { color }]) => color);

interface Props extends PageProps {
  picker: ReactNode;
  onIdentify: () => void;
  onSearch: (query: string) => void;
}
export function IncomePage({ entries, month, update, picker, onIdentify, onSearch }: Props) {
  const income = useMemo(() => incomeReport(entries, month), [entries, month]);
  const { spent, saved, unknown } = useMemo(() => monthReport(entries, month), [entries, month]);
  const sources = income.sources.map((source, i) => ({
    ...source,
    name: source.name || UNNAMED,
    color: COLORS[i] ?? OTHER_COLOR,
  }));
  const brought = entries.filter((e) => e.brought && e.known && e.month === month);
  const decide = (isSalary: boolean) =>
    update(
      (s) => answerBrought(s, brought, isSalary),
      (next) => {
        if (!isSalary) return 'یادم موند';
        const now = identify(next).find((e) => e.id === brought[0].id)?.month ?? month;
        return `رفت توی درآمد ${monthName(now)}`;
      },
    );
  const left = income.total - spent - saved - unknown;

  return (
    <>
      <header className="relative mb-7 flex items-start justify-between gap-4">
        <Total label={`درآمد ${monthName(month)}`} amount={income.total} />
        <div className="max-md:absolute max-md:end-0 max-md:-top-2">{picker}</div>
      </header>

      {income.unknown > 0 && (
        <section className="mb-8 flex flex-wrap items-center gap-4 border-y border-line py-3.5">
          <Kooshi height={26} eyesOnly />
          <p className="flex-1">
            <b className="font-semibold">{formatMoney(income.unknown)}</b> اومده که نشناختم.
          </p>
          <Button size="sm" onClick={onIdentify}>
            بگم از کجا
          </Button>
        </section>
      )}

      {brought.length > 0 && (
        <section className="mb-8 flex flex-wrap items-center gap-x-4 gap-y-3 border-y border-line py-3.5">
          <Kooshi height={26} eyesOnly />
          <p className="min-w-0 flex-1 basis-60">
            <b className="font-semibold">
              {formatMoney(brought.reduce((sum, e) => sum + e.amount, 0))}
            </b>{' '}
            از یه حساب دیگه‌ی خودت آوردی. حقوقت بود؟
          </p>
          <span className="flex gap-1">
            <Button size="sm" onClick={() => decide(true)}>
              آره، حقوقم بود
            </Button>
            <Button size="sm" variant="ghost" onClick={() => decide(false)}>
              نه
            </Button>
          </span>
        </section>
      )}

      {sources.length === 0 ? (
        <p className="py-16 text-center text-muted">
          برای {formatMonth(month)} هنوز درآمدی نشناختم.
        </p>
      ) : (
        <section className="report-grid">
          <Donut
            slices={sources.map((s) => ({ ...s, id: s.name, label: s.name }))}
            selected={null}
            onSelect={(name) => name && onSearch(name)}
            title="کل درآمد"
            amount={income.total}
          />
          <ul className="-mx-3">
            {sources.map((source) => (
              <BarRow
                key={source.name}
                icon={Banknote}
                {...source}
                share={source.amount / income.total}
                scale={source.amount / sources[0].amount}
                onClick={() => onSearch(source.name)}
              />
            ))}
          </ul>
          <div>
            <h2 className="mb-1 font-semibold">بعدش چی شد؟</h2>
            <Lines
              lines={[
                ['خرج شد', spent],
                ['رفت تو پس‌انداز', saved],
                ['رفت، نشناختم', unknown],
              ]}
            />
            <p className="mt-1 flex justify-between gap-3 border-t border-line pt-2 font-semibold">
              <span>{left >= 0 ? 'موند' : 'کم اومد'}</span>
              <span>{formatMoney(left)}</span>
            </p>
          </div>
        </section>
      )}

      {income.returned + income.moved > 0 && (
        <section className="mt-10 border-t border-line pt-6">
          <h2 className="mb-1 font-semibold">اینا هم اومد، ولی درآمد نیست</h2>
          <Lines
            lines={[
              ['دُنگ و پول برگشتی، از خرج کم شد', income.returned],
              ['حساب خودم و قرض، حساب نشد', income.moved],
            ]}
          />
        </section>
      )}
    </>
  );
}

function Lines({ lines }: { lines: [label: string, amount: number][] }) {
  return (
    <dl>
      {lines
        .filter(([, amount]) => amount > 0)
        .map(([label, amount]) => (
          <div key={label} className="flex items-baseline justify-between gap-3 py-1">
            <dt>{label}</dt>
            <dd className="shrink-0 text-sm text-muted">{formatMoney(amount)}</dd>
          </div>
        ))}
    </dl>
  );
}

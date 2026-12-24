import { useMemo, useState, type ReactNode } from 'react';
import type { PageProps } from '../../app/App';
import { Button } from '../../components/Button';
import { CATEGORY_ICONS } from '../../components/category-icons';
import { Kooshi } from '../../components/Kooshi';
import { categoryName } from '../../domain/categories';
import { addMonths, formatMonth, monthName } from '../../domain/dates';
import { monthReport, type CategoryTotal, type Place } from '../../domain/report';
import { formatMoney, formatNumber } from '../../domain/text';
import type { CategoryId } from '../../domain/types';
import { DailyBars } from './DailyBars';
import { Donut, type Slice } from './Donut';

const OTHER = 'other';
/** Slices thinner than this are hard to see and to click, so they join «بقیه». */
const MIN_SLICE = 0.03;
/** From the biggest category down. Each bar has the colour of its slice. */
const SHADES = ['var(--amber)', '#f5f3ee', '#cfccc5', '#aeaba4', '#908d86', '#77746e', '#615f5a'];
const OTHER_SHADE = '#4a4844';

/** Smaller unknown amounts are not worth interrupting for. */
const WORTH_ASKING = 1e6;

interface Props extends PageProps {
  picker: ReactNode;
  onIdentify: () => void;
  onSearch: (query: string) => void;
}
export function ReportPage({ state, entries, month, picker, onIdentify, onSearch }: Props) {
  const report = useMemo(() => monthReport(entries, month), [entries, month]);
  const [selected, setSelected] = useState<string | null>(null);

  const spent = report.categories.filter((c) => c.amount > 0);
  const inOther = (c: CategoryTotal) =>
    c.amount / report.spent < MIN_SLICE || spent.indexOf(c) >= SHADES.length;
  const shade = (c: CategoryTotal) => (inOther(c) ? OTHER_SHADE : SHADES[spent.indexOf(c)]);
  const isInSelection = (c: CategoryTotal) =>
    c.category === selected || (selected === OTHER && inOther(c));
  const selection = spent.some(isInSelection) ? spent.filter(isInSelection) : null;
  const shown = selection ?? spent;
  const total = (list: CategoryTotal[]) => list.reduce((sum, c) => sum + c.amount, 0);
  const slices: Slice[] = spent
    .filter((c) => !inOther(c))
    .map((c) => ({
      id: c.category,
      label: categoryName(c.category, state),
      amount: c.amount,
      color: shade(c),
    }));
  const other = total(spent.filter(inOther));
  if (other > 0) slices.push({ id: OTHER, label: 'بقیه', amount: other, color: OTHER_SHADE });
  const title = !selection
    ? 'کل خرج'
    : selected === OTHER
      ? 'بقیه'
      : categoryName(selection[0].category, state);
  const places = shown
    .flatMap((c) => c.places.map((p) => ({ ...p, category: c.category })))
    .sort((a, b) => b.amount - a.amount);
  const [amount, ...unit] = formatMoney(report.spent).split(' ');

  return (
    <>
      <header className="mb-7 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-muted">خرج {monthName(month)}</p>
          <p className="text-[60px] leading-tight font-bold">
            {amount} <span className="text-xl font-normal text-muted">{unit.join(' ')}</span>
          </p>
          {report.change !== null && (
            <Change value={report.change} previous={monthName(addMonths(month, -1))} />
          )}
        </div>
        {picker}
      </header>

      {report.unknown > WORTH_ASKING && (
        <section className="mb-8 flex flex-wrap items-center gap-4 border-y border-line py-3.5">
          <Kooshi height={26} eyesOnly />
          <p className="flex-1">
            <b className="font-semibold">{formatMoney(report.unknown)}</b> رو نشناختم.
          </p>
          <Button size="sm" onClick={onIdentify}>
            بگم چی بود
          </Button>
        </section>
      )}

      {spent.length === 0 ? (
        <p className="py-16 text-center text-muted">برای {formatMonth(month)} هنوز خرجی نشناختم.</p>
      ) : (
        <div className="space-y-10">
          <section className="grid gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1fr)_300px]">
            <ul className="-mx-3">
              {spent.map((c) => (
                <CategoryRow
                  key={c.category}
                  total={c}
                  name={categoryName(c.category, state)}
                  share={c.amount / report.spent}
                  scale={c.amount / spent[0].amount}
                  color={shade(c)}
                  isSelected={selected === c.category}
                  isFaded={selection !== null && !isInSelection(c)}
                  onSelect={() => setSelected(selected === c.category ? null : c.category)}
                />
              ))}
            </ul>
            <div>
              <Donut
                slices={slices}
                selected={selection && (slices.some((s) => s.id === selected) ? selected : OTHER)}
                onSelect={setSelected}
                title={title}
                amount={total(shown)}
              />
              <Places
                places={places}
                isFiltered={selection !== null}
                onSearch={onSearch}
                searchAll={selection?.length === 1 ? title : ''}
              />
            </div>
          </section>
          <DailyBars key={month} month={month} daily={report.daily} />
          <MoneyInOut income={report.income} saved={report.saved} />
        </div>
      )}
    </>
  );
}

function Change({ value, previous }: { value: number; previous: string }) {
  const percent = Math.round(Math.abs(value) * 100);
  return (
    <p className="text-sm text-muted">
      {percent < 3
        ? `مثل ${previous}`
        : `${formatNumber(percent)}٪ ${value > 0 ? 'بیشتر' : 'کمتر'} از ${previous}`}
    </p>
  );
}

interface CategoryRowProps {
  total: CategoryTotal;
  name: string;
  share: number;
  scale: number;
  color: string;
  isSelected: boolean;
  /** Another category is selected. */
  isFaded: boolean;
  onSelect: () => void;
}
function CategoryRow({
  total,
  name,
  share,
  scale,
  color,
  isSelected,
  isFaded,
  onSelect,
}: CategoryRowProps) {
  const Icon = CATEGORY_ICONS[total.category];
  return (
    <li>
      <button
        type="button"
        aria-pressed={isSelected}
        onClick={onSelect}
        className={`flex w-full items-center gap-4 rounded-xl px-3 py-2 text-start transition ${isSelected ? 'bg-hover' : 'hover:bg-hover/60'} ${isFaded ? 'opacity-45' : ''}`}
      >
        <Icon className="size-5 shrink-0 text-muted" />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3">
            <span className="truncate font-medium">{name}</span>
            <span className="shrink-0 font-medium">{formatMoney(total.amount)}</span>
          </span>
          <span className="mt-1.5 flex items-center gap-3">
            <span className="h-[3px] flex-1 overflow-hidden rounded-full bg-line">
              <span
                className="block h-full rounded-full"
                style={{ width: `${Math.max(1, scale * 100)}%`, background: color }}
              />
            </span>
            <span className="w-8 text-end text-xs text-muted">
              {share >= 0.005 && `${formatNumber(share * 100, 0)}٪`}
            </span>
          </span>
        </span>
      </button>
    </li>
  );
}

interface PlacesProps {
  places: (Place & { category: CategoryId })[];
  isFiltered: boolean;
  /** Search that lists every transaction of the selection; empty when there is none. */
  searchAll: string;
  onSearch: (query: string) => void;
}
function Places({ places, isFiltered, searchAll, onSearch }: PlacesProps) {
  const top = places.slice(0, 8);
  return (
    <div>
      <h2 className="mb-1 font-semibold">{isFiltered ? 'کجاها؟' : 'گنده‌هاش'}</h2>
      <ul className="-mx-2">
        {top.map((place) => (
          <li key={place.category + place.name}>
            <button
              type="button"
              onClick={() => onSearch(place.name || searchAll)}
              className="flex w-full items-baseline justify-between gap-3 rounded-lg px-2 py-1 text-start hover:bg-hover"
            >
              <span className="truncate">
                {place.name || 'بدون اسم'}
                {place.count > 1 && (
                  <span className="text-sm text-muted"> {formatNumber(place.count)} بار</span>
                )}
              </span>
              <span className="shrink-0 text-sm text-muted">
                {place.amount < 0 && 'برگشتی '}
                {formatMoney(place.amount)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {searchAll && (
        <Button
          variant="outline"
          size="sm"
          className="mt-3 w-full"
          onClick={() => onSearch(searchAll)}
        >
          همه‌ی تراکنش‌هاش
        </Button>
      )}
    </div>
  );
}

function MoneyInOut({ income, saved }: { income: number; saved: number }) {
  const items = [
    ['اومد', income],
    ['رفت تو پس‌انداز', saved],
  ].filter((item): item is [string, number] => Number(item[1]) > 0);
  if (!items.length) return null;
  return (
    <dl className="flex flex-wrap gap-x-10 gap-y-2 px-2">
      {items.map(([label, amount]) => (
        <div key={label} className="flex items-baseline gap-2">
          <dt className="text-muted">{label}</dt>
          <dd className="font-semibold">{formatMoney(amount)}</dd>
        </div>
      ))}
    </dl>
  );
}

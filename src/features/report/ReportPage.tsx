import { useMemo, useState, type ReactNode } from 'react';
import type { PageProps } from '../../app/App';
import { Button } from '../../components/Button';
import { CATEGORY_STYLE, hasOwnColor, OTHER_COLOR } from '../../components/category-style';
import { Kooshi } from '../../components/Kooshi';
import { ALL_CATEGORIES, categoryName } from '../../domain/categories';
import { addMonths, formatMonth, monthName } from '../../domain/dates';
import { isSpending, monthReport, type CategoryTotal, type Place } from '../../domain/report';
import { formatMoney, formatNumber } from '../../domain/text';
import type { CategoryId } from '../../domain/types';
import { DailyBars } from './DailyBars';
import { Donut, type Slice } from './Donut';

const OTHER = 'other';
/** Slices thinner than this are hard to see and to click, so they join «بقیه». */
const MIN_SLICE = 0.03;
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
    !hasOwnColor(c.category) || c.amount / report.spent < MIN_SLICE;
  const slices = toSlices(spent, inOther, (id) => categoryName(id, state));
  const isInSelection = (c: CategoryTotal) =>
    c.category === selected || (selected === OTHER && inOther(c));
  const selection = spent.some(isInSelection) ? spent.filter(isInSelection) : null;
  const shown = selection ?? spent;
  const shownAmount = shown.reduce((sum, c) => sum + c.amount, 0);
  const places = shown
    .flatMap((c) => c.places.map((p) => ({ ...p, category: c.category })))
    .sort((a, b) => b.amount - a.amount);
  const title = !selection
    ? 'کل خرج'
    : selected === OTHER
      ? 'بقیه'
      : categoryName(selection[0].category, state);

  return (
    <>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-muted">خرج {monthName(month)}</p>
          <p className="text-4xl leading-snug font-extrabold">{formatMoney(report.spent)}</p>
          {report.change !== null && (
            <Change value={report.change} previous={monthName(addMonths(month, -1))} />
          )}
        </div>
        {picker}
      </header>

      {report.unknown > WORTH_ASKING && (
        <section className="mb-5 flex flex-wrap items-center gap-4 rounded-[20px] bg-amber-soft py-3 ps-5 pe-4">
          <Kooshi mood="wow" height={64} />
          <p className="flex-1">
            <b className="font-bold">{formatMoney(report.unknown)}</b> رو نشناختم.
          </p>
          <Button onClick={onIdentify}>بگم چی بود</Button>
        </section>
      )}

      {spent.length === 0 ? (
        <p className="panel p-10 text-center text-muted">
          برای {formatMonth(month)} هنوز خرجی نشناختم.
        </p>
      ) : (
        <div className="space-y-5">
          <section className="panel grid lg:grid-cols-[minmax(0,1fr)_340px]">
            <ul className="p-3 md:p-4">
              {spent.map((c) => (
                <CategoryRow
                  key={c.category}
                  total={c}
                  name={categoryName(c.category, state)}
                  share={c.amount / report.spent}
                  scale={c.amount / spent[0].amount}
                  isSelected={selected === c.category}
                  onSelect={() => setSelected(selected === c.category ? null : c.category)}
                />
              ))}
            </ul>
            <div className="border-line p-6 max-lg:border-t lg:border-s">
              <Donut
                slices={slices}
                selected={
                  selection ? (slices.some((s) => s.id === selected) ? selected : OTHER) : null
                }
                onSelect={setSelected}
                title={title}
                amount={shownAmount}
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

function toSlices(
  spent: CategoryTotal[],
  inOther: (c: CategoryTotal) => boolean,
  name: (id: CategoryId) => string,
): Slice[] {
  // A fixed order keeps similar colours apart whatever the amounts are.
  const own = ALL_CATEGORIES.filter(isSpending)
    .toSorted(
      (a, b) => Object.keys(CATEGORY_STYLE).indexOf(a) - Object.keys(CATEGORY_STYLE).indexOf(b),
    )
    .flatMap((id) => spent.filter((c) => c.category === id && !inOther(c)))
    .map((c) => ({
      id: c.category as string,
      label: name(c.category),
      amount: c.amount,
      color: CATEGORY_STYLE[c.category].color,
    }));
  const other = spent.filter(inOther).reduce((sum, c) => sum + c.amount, 0);
  return other > 0
    ? [...own, { id: OTHER, label: 'بقیه', amount: other, color: OTHER_COLOR }]
    : own;
}

function Change({ value, previous }: { value: number; previous: string }) {
  const percent = Math.round(Math.abs(value) * 100);
  if (percent < 3) return <p className="text-sm text-muted">مثل {previous}</p>;
  return (
    <p className={`text-sm font-medium ${value > 0 ? 'text-attention' : 'text-positive'}`}>
      {formatNumber(percent)}٪ {value > 0 ? 'بیشتر' : 'کمتر'} از {previous}
    </p>
  );
}

interface CategoryRowProps {
  total: CategoryTotal;
  name: string;
  share: number;
  scale: number;
  isSelected: boolean;
  onSelect: () => void;
}
function CategoryRow({ total, name, share, scale, isSelected, onSelect }: CategoryRowProps) {
  const { icon: Icon, color } = CATEGORY_STYLE[total.category];
  return (
    <li>
      <button
        type="button"
        aria-pressed={isSelected}
        onClick={onSelect}
        className={`flex w-full items-center gap-4 rounded-2xl px-3 py-2 text-start transition-colors ${isSelected ? 'bg-hover' : 'hover:bg-hover/60'}`}
      >
        <Icon className="size-[22px] shrink-0" style={{ color }} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3">
            <span className="truncate font-medium">{name}</span>
            <span className="shrink-0 font-semibold">{formatMoney(total.amount)}</span>
          </span>
          <span className="mt-1.5 flex items-center gap-3">
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-hover">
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
    <div className="mt-6">
      <h2 className="mb-1 font-bold">{isFiltered ? 'کجاها؟' : 'گنده‌هاش'}</h2>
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

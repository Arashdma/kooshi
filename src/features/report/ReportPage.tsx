import { useMemo, useState, type ReactNode } from 'react';
import { ChevronLeft } from 'lucide-react';
import type { PageProps } from '../../app/App';
import { Button } from '../../components/Button';
import { CATEGORY_STYLE, OTHER_COLOR } from '../../components/category-style';
import { Kooshi } from '../../components/Kooshi';
import { categoryName } from '../../domain/categories';
import { monthChanges, monthTotals } from '../../domain/changes';
import { comparableUntil, monthCoverage, type Coverage } from '../../domain/coverage';
import { daysInMonth, formatMonth, monthName } from '../../domain/dates';
import { monthReport, type CategoryTotal, type Place } from '../../domain/report';
import { formatMoney, formatNumber } from '../../domain/text';
import type { Ahead } from '../../domain/recurring';
import type { CategoryId, Month } from '../../domain/types';
import { AheadBar } from '../ahead/AheadBar';
import { BarRow } from './BarRow';
import { changeText, ChangesSection } from './ChangesSection';
import { DailyBars } from './DailyBars';
import { Donut, type Slice } from './Donut';
import { Missing } from './Missing';
import { Total } from './Total';

const OTHER = 'other';
/** Slices thinner than this are hard to see and to click, so they join «بقیه». */
const MIN_SLICE = 0.03;
/** Smaller unknown amounts are not worth interrupting for. */
const WORTH_ASKING = 1e6;

interface Props extends PageProps {
  picker: ReactNode;
  /** Months to compare, up to the newest whole one. */
  months: Month[];
  ahead: Ahead;
  onMonth: (month: Month) => void;
  onAhead: () => void;
  onAddFile: () => void;
  onIdentify: () => void;
  onSearch: (query: string) => void;
}
export function ReportPage({
  state,
  entries,
  month,
  picker,
  months,
  ahead,
  onMonth,
  onAhead,
  onAddFile,
  onIdentify,
  onSearch,
}: Props) {
  const report = useMemo(() => monthReport(entries, month), [entries, month]);
  const coverage = useMemo(
    () => monthCoverage(state.transactions, month),
    [state.transactions, month],
  );
  const part = partOfMonth(month, coverage);
  const changes = useMemo(() => {
    const until = comparableUntil(state.transactions, month);
    return until ? monthChanges(entries, month, until) : null;
  }, [state.transactions, entries, month]);
  const totals = useMemo(() => monthTotals(entries, months), [entries, months]);
  const [selected, setSelected] = useState<string | null>(null);

  const spent = report.categories.filter((c) => c.amount > 0);
  const inOther = (c: CategoryTotal) => c.amount / report.spent < MIN_SLICE;
  const isInSelection = (c: CategoryTotal) =>
    c.category === selected || (selected === OTHER && inOther(c));
  const selection = spent.some(isInSelection) ? spent.filter(isInSelection) : null;
  const shown = selection ?? spent;
  const total = (list: CategoryTotal[]) => list.reduce((sum, c) => sum + c.amount, 0);
  // A fixed order keeps similar colours apart whatever the amounts are.
  const slices: Slice[] = (Object.keys(CATEGORY_STYLE) as CategoryId[])
    .flatMap((id) => spent.filter((c) => c.category === id && !inOther(c)))
    .map((c) => ({
      id: c.category,
      label: categoryName(c.category, state),
      amount: c.amount,
      color: CATEGORY_STYLE[c.category].color,
    }));
  const other = total(spent.filter(inOther));
  if (other > 0) slices.push({ id: OTHER, label: 'بقیه', amount: other, color: OTHER_COLOR });
  const title = !selection
    ? 'کل خرج'
    : selected === OTHER
      ? 'بقیه'
      : categoryName(selection[0].category, state);
  const places = shown
    .flatMap((c) => c.places.map((p) => ({ ...p, category: c.category })))
    .sort((a, b) => b.amount - a.amount);

  return (
    <>
      <header className="relative mb-7 flex items-start justify-between gap-4">
        <Total label={`خرج ${monthName(month)}`} amount={report.spent}>
          {part && <p className="text-sm text-attention">{part}</p>}
          {changes && <p className="text-sm text-muted">{changeText(month, changes)}</p>}
        </Total>
        <div className="max-md:absolute max-md:end-0 max-md:-top-2">{picker}</div>
      </header>

      <Missing coverage={coverage} month={month} onAddFile={onAddFile} />
      {report.unknown > WORTH_ASKING && (
        <section className="mb-8 flex flex-wrap items-center gap-4 border-y border-line py-3.5">
          <Kooshi height={26} eyesOnly />
          <p className="flex-1">
            <b className="font-semibold">{formatMoney(report.unknown)}</b> رو نشناختم.
            {report.spent > 0 && (
              <span className="block text-sm text-muted">
                {formatNumber((report.spent / (report.spent + report.unknown)) * 100, 0)}٪ این ماه
                معلومه.
              </span>
            )}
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
          <section className="report-grid">
            <Donut
              slices={slices}
              selected={selection && (slices.some((s) => s.id === selected) ? selected : OTHER)}
              onSelect={setSelected}
              title={title}
              amount={total(shown)}
            />
            <ul className="-mx-3">
              {spent.map((c) => (
                <BarRow
                  key={c.category}
                  {...CATEGORY_STYLE[c.category]}
                  amount={c.amount}
                  name={categoryName(c.category, state)}
                  share={c.amount / report.spent}
                  scale={c.amount / spent[0].amount}
                  isSelected={selected === c.category}
                  isFaded={selection !== null && !isInSelection(c)}
                  onClick={() => setSelected(selected === c.category ? null : c.category)}
                />
              ))}
            </ul>
            <Places
              places={places}
              isFiltered={selection !== null}
              onSearch={onSearch}
              searchAll={selection?.length === 1 ? title : ''}
            />
          </section>
          <ChangesSection
            state={state}
            month={month}
            changes={changes}
            totals={totals}
            unknown={report.unknown}
            onMonth={onMonth}
            onCategory={onSearch}
          />
          {ahead.payments.length > 0 && month < ahead.month && (
            <button
              type="button"
              onClick={onAhead}
              className="panel block w-full p-5 text-start transition-colors hover:bg-hover"
            >
              <span className="mb-3 flex items-center justify-between gap-3">
                <span>
                  <span className="block text-lg font-bold">
                    {monthName(ahead.month)} چقدرش از قبل رفته؟
                  </span>
                  <span className="block text-muted">
                    {formatMoney(ahead.due + ahead.paid)} برای {formatNumber(ahead.payments.length)}{' '}
                    تا پرداخت هر ماه
                  </span>
                </span>
                <ChevronLeft className="size-5 shrink-0 text-muted" />
              </span>
              <AheadBar ahead={ahead} isSmall />
            </button>
          )}
          <DailyBars key={month} month={month} daily={report.daily} />
        </div>
      )}
    </>
  );
}

/** Said when a month has only its beginning or its end, so its total is not taken for a whole one. */
function partOfMonth(month: Month, { from, until, behind }: Coverage): string {
  const day = (n: number) => `${formatNumber(n)} ${monthName(month)}`;
  if (from > 1) return `فقط از ${day(from)} به بعد رو دارم`;
  return until > 0 && until < daysInMonth(month) && !behind.length ? `تا ${day(until)}` : '';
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

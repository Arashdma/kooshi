import { useState, type ReactNode } from 'react';
import { CircleQuestionMark, Plus, X } from 'lucide-react';
import type { PageProps } from '../../app/App';
import { Button } from '../../components/Button';
import { CATEGORY_STYLE } from '../../components/category-style';
import { categoryName } from '../../domain/categories';
import { formatDay } from '../../domain/dates';
import { formatMoney, formatNumber, normalize, toPersianDigits } from '../../domain/text';
import type { AppState, CategoryId, Entry } from '../../domain/types';
import { CashDialog } from './CashDialog';
import { EditDialog } from './EditDialog';

interface Props extends PageProps {
  picker: ReactNode;
  query: string;
  onQuery: (query: string) => void;
  /** Only these are listed; empty lists everything. */
  categories: CategoryId[];
  onAllCategories: () => void;
  isAddingCash: boolean;
  onAddingCash: (isOpen: boolean) => void;
}
export function TransactionsPage({
  state,
  entries,
  month,
  update,
  picker,
  query,
  onQuery,
  categories,
  onAllCategories,
  isAddingCash,
  onAddingCash,
}: Props) {
  const [editing, setEditing] = useState<Entry | null>(null);
  const wanted = normalize(query);
  const visible = entries.filter(
    (e) =>
      e.month === month &&
      (!categories.length || (e.known && categories.includes(e.category))) &&
      (!wanted || searchText(e, state).includes(wanted)),
  );
  // The same sum as in the report: money that came back is taken off.
  const spent = -visible.reduce((sum, e) => sum + e.amount, 0);
  const days = Map.groupBy(visible, (e) => e.date);

  return (
    <>
      <header className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold">تراکنش‌ها</h1>
          <p className="text-muted">
            {formatNumber(visible.length)} تا
            {categories.length > 0 && spent > 0 && `، ${formatMoney(spent)}`}
          </p>
        </div>
        {picker}
      </header>
      <div className="mb-5 flex gap-2">
        <input
          type="search"
          aria-label="جستجو"
          placeholder="جستجو"
          className="field"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
        />
        <Button variant="outline" onClick={() => onAddingCash(true)}>
          <Plus />
          خرج نقدی
        </Button>
      </div>
      {categories.length > 0 && (
        <ul className="mb-5 flex flex-wrap gap-2">
          {categories.map((id) => {
            const { icon: Icon, color } = CATEGORY_STYLE[id];
            return (
              <li
                key={id}
                className="flex min-h-11 items-center gap-2 rounded-xl bg-hover px-3.5 font-medium"
              >
                <Icon className="size-5" style={{ color }} />
                {categoryName(id, state)}
              </li>
            );
          })}
          <li>
            <Button variant="outline" onClick={onAllCategories}>
              <X />
              همه رو ببینم
            </Button>
          </li>
        </ul>
      )}
      {!visible.length && <p className="panel p-10 text-center text-muted">پیدا نشد</p>}
      {[...days].map(([date, list]) => (
        <section key={date} className="mb-5">
          <h2 className="mb-1.5 px-1 text-sm font-semibold text-muted">{formatDay(date)}</h2>
          <ul className="panel divide-y divide-line overflow-hidden">
            {list.map((entry) => (
              <li key={entry.id}>
                <Row entry={entry} state={state} onOpen={() => setEditing(entry)} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {editing && (
        <EditDialog
          entry={editing}
          hasSiblings={entries.some(
            (e) => e.id !== editing.id && e.payee.key === editing.payee.key,
          )}
          state={state}
          update={update}
          onClose={() => setEditing(null)}
        />
      )}
      {isAddingCash && (
        <CashDialog
          state={state}
          month={month}
          update={update}
          onClose={() => onAddingCash(false)}
        />
      )}
    </>
  );
}

function searchText(entry: Entry, state: AppState): string {
  const { payee, bank, text, date } = entry;
  const label = entry.known ? [entry.name, categoryName(entry.category, state)] : [];
  return normalize([...label, payee.kind, payee.code, payee.person, bank, text, date].join(' '));
}

function Row({ entry, state, onOpen }: { entry: Entry; state: AppState; onOpen: () => void }) {
  const { payee, amount } = entry;
  const { icon: Icon, color } = entry.known
    ? CATEGORY_STYLE[entry.category]
    : { icon: CircleQuestionMark, color: 'var(--amber)' };
  const category = entry.known ? categoryName(entry.category, state) : '';
  const title = entry.known ? entry.name || category : 'نشناختم';
  const share = entry.partOf ? `از ${formatMoney(entry.partOf.total)}` : '';
  const about = entry.known
    ? [share, title === category ? '' : category].filter(Boolean).join('، ')
    : [payee.kind, payee.person].filter(Boolean).join('، ');
  // Moving money between accounts or into savings is neither earned nor spent.
  const isMoved = entry.known && (entry.category === 'transfer' || entry.category === 'savings');
  const tone = isMoved ? 'text-muted' : amount > 0 ? 'text-positive' : 'text-negative';
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center gap-3.5 px-5 py-2.5 text-start transition-colors hover:bg-hover/60"
    >
      <Icon className="size-5 shrink-0" style={{ color }} />
      <span className="min-w-0 flex-1">
        <span className={`block truncate font-medium ${entry.known ? '' : 'text-attention'}`}>
          {title}
        </span>
        <span className="block truncate text-sm text-muted">
          {[about, entry.bank, toPersianDigits(entry.time)].filter(Boolean).join('، ')}
        </span>
      </span>
      <span className={`shrink-0 font-medium ${tone}`}>
        {amount > 0 ? '+ ' : '− '}
        {formatMoney(amount)}
      </span>
    </button>
  );
}

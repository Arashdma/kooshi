import { Plus, X } from 'lucide-react';
import { Button } from '../../components/Button';
import { CATEGORY_STYLE } from '../../components/category-style';
import { NumberField } from '../../components/NumberField';
import { formatMoney } from '../../domain/text';
import { finishAmount, readAmount, showAmount } from '../../domain/typed-number';
import type { AppState, CategoryId, Part } from '../../domain/types';
import { CategorySelect } from './CategorySelect';

export interface Draft {
  category: CategoryId;
  name: string;
  /** As typed, in toman. The first one takes what the others leave. */
  toman: string;
}
export const MOST_PARTS = 5;
const rial = (toman: string) => (readAmount(toman) ?? 0) * 10;

/** The parts, or null while they do not make sense yet. */
export function partsOf(drafts: Draft[], total: number): Part[] | null {
  const sign = Math.sign(total);
  const others = drafts.slice(1).map((d) => rial(d.toman));
  const first = Math.abs(total) - others.reduce((s, a) => s + a, 0);
  const amounts = [first, ...others];
  if (drafts.length < 2 || amounts.some((a) => a <= 0)) return null;
  return drafts.map((d, i) => ({
    category: d.category,
    name: d.name.trim(),
    amount: sign * amounts[i],
  }));
}
export const draftOf = ({ category, name, amount }: Part): Draft => ({
  category,
  name,
  toman: showAmount(String(Math.round(Math.abs(amount) / 10))),
});

interface Props {
  state: AppState;
  total: number;
  drafts: Draft[];
  onChange: (drafts: Draft[]) => void;
}
export function SplitEditor({ state, total, drafts, onChange }: Props) {
  const others = drafts.slice(1).map((d) => rial(d.toman));
  const rest = Math.abs(total) - others.reduce((s, a) => s + a, 0);
  const amounts = [Math.max(0, rest), ...others];
  const set = (index: number, change: Partial<Draft>) =>
    onChange(drafts.map((d, i) => (i === index ? { ...d, ...change } : d)));
  return (
    <div className="space-y-4">
      <div className="flex h-9 gap-[3px] overflow-hidden rounded-xl bg-line" aria-hidden="true">
        {drafts.map((d, i) => {
          const { icon: Icon, color } = CATEGORY_STYLE[d.category];
          return (
            <span
              key={i}
              className="grid min-w-0 place-items-center overflow-hidden text-canvas transition-[flex]"
              style={{ flex: `${amounts[i]} 0 0`, background: color }}
            >
              {amounts[i] > Math.abs(total) * 0.12 && <Icon className="size-4" strokeWidth={2.4} />}
            </span>
          );
        })}
      </div>
      {drafts.map((d, i) => (
        <div key={i} className="space-y-2 rounded-2xl border border-line p-3">
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <CategorySelect
                label=""
                state={state}
                value={d.category}
                onChange={(category) => set(i, { category })}
              />
            </div>
            {i > 0 && drafts.length > 2 && (
              <button
                type="button"
                aria-label="این تیکه نه"
                onClick={() => onChange(drafts.filter((_, at) => at !== i))}
                className="grid size-10 place-items-center rounded-xl text-muted hover:bg-hover"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              className="field"
              aria-label="اسمش"
              placeholder="اسمش"
              value={d.name}
              onChange={(event) => set(i, { name: event.target.value })}
            />
            {i === 0 ? (
              <p
                className={`flex items-center px-3 font-medium ${rest > 0 ? '' : 'text-negative'}`}
              >
                {rest > 0 ? formatMoney(rest) : 'بیشتر از کلش شد'}
              </p>
            ) : (
              <NumberField
                show={showAmount}
                finish={finishAmount}
                aria-label="چند تومان؟"
                placeholder="چند تومان؟"
                value={d.toman}
                onChange={(toman) => set(i, { toman })}
              />
            )}
          </div>
        </div>
      ))}
      {drafts.length < MOST_PARTS && (
        <Button
          size="sm"
          variant="outline"
          onClick={() => onChange([...drafts, { category: 'groceries', name: '', toman: '' }])}
        >
          <Plus />
          یه تیکه‌ی دیگه
        </Button>
      )}
    </div>
  );
}

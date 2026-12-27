import { Plus, X } from 'lucide-react';
import { Button } from '../../components/Button';
import { CATEGORY_STYLE } from '../../components/category-style';
import { NumberField } from '../../components/NumberField';
import { formatMoney } from '../../domain/text';
import { finishAmount, showAmount } from '../../domain/typed-number';
import type { AppState } from '../../domain/types';
import { CategorySelect } from './CategorySelect';
import { MOST_PARTS, shares, type Draft } from './split';

interface Props {
  state: AppState;
  total: number;
  drafts: Draft[];
  onChange: (drafts: Draft[]) => void;
}
export function SplitEditor({ state, total, drafts, onChange }: Props) {
  const { amounts, left, taker } = shares(drafts, total);
  const set = (index: number, change: Partial<Draft>) =>
    onChange(drafts.map((d, i) => (i === index ? { ...d, ...change } : d)));
  return (
    <div className="space-y-4">
      <div>
        <dl className="mb-2 flex justify-between gap-4">
          <div>
            <dt className="text-sm text-muted">کلش</dt>
            <dd className="font-bold">{formatMoney(total)}</dd>
          </div>
          <div className="text-end" aria-live="polite">
            <dt className="text-sm text-muted">{left < 0 ? 'زیادی' : 'مونده'}</dt>
            <dd
              className={`font-bold ${left < 0 ? 'text-negative' : left && taker === undefined ? 'text-amber' : ''}`}
            >
              {left ? formatMoney(left) : 'هیچی'}
            </dd>
          </div>
        </dl>
        <div className="flex h-9 gap-[3px] overflow-hidden rounded-xl bg-line" aria-hidden="true">
          {drafts.map((d, i) => {
            const { icon: Icon, color } = CATEGORY_STYLE[d.category];
            return (
              <span
                key={i}
                className="grid min-w-0 place-items-center overflow-hidden text-canvas transition-[flex]"
                style={{ flex: `${amounts[i]} 0 0`, background: color }}
              >
                {amounts[i] > Math.abs(total) * 0.12 && (
                  <Icon className="size-4" strokeWidth={2.4} />
                )}
              </span>
            );
          })}
          {left > 0 && taker === undefined && <span style={{ flex: `${left} 0 0` }} />}
        </div>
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
            {drafts.length > 2 && (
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
            <NumberField
              show={showAmount}
              finish={finishAmount}
              aria-label="چند تومان؟"
              placeholder={i === taker ? showAmount(String(Math.round(left / 10))) : 'چند تومان؟'}
              value={d.toman}
              onChange={(toman) => set(i, { toman })}
            />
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

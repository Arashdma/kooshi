import { useState, type ReactNode } from 'react';
import { Split } from 'lucide-react';
import type { Update } from '../../app/use-app-state';
import { Button } from '../../components/Button';
import { Checkbox } from '../../components/Checkbox';
import { Dialog } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { Select } from '../../components/Select';
import { addMonths, formatDay, formatMonth, monthOf } from '../../domain/dates';
import { isLearnable, withRule } from '../../domain/identify';
import { formatMoney } from '../../domain/text';
import type { AppState, CategoryId, Entry, Override, Part } from '../../domain/types';
import { CategorySelect } from './CategorySelect';
import { draftsOf, partsOf, type Draft } from './split';
import { SplitEditor } from './SplitEditor';

interface Props {
  entry: Entry;
  /** Other transactions follow the same rule, so changing it is not the default. */
  hasSiblings: boolean;
  /** Opens with the payment already in two parts. */
  isSplitting?: boolean;
  state: AppState;
  update: Update;
  onClose: () => void;
}
export function EditDialog({ entry, hasSiblings, isSplitting, state, update, onClose }: Props) {
  const { payee } = entry;
  const id = entry.partOf?.id ?? entry.id;
  const total = entry.partOf?.total ?? entry.amount;
  const start = entry.known
    ? entry
    : { category: entry.suggestion?.category, name: entry.suggestion?.name ?? payee.person };
  const [category, setCategory] = useState<CategoryId>(start.category ?? 'groceries');
  const [name, setName] = useState(start.name ?? '');
  const [month, setMonth] = useState(entry.month);
  const canRemember = isLearnable(payee);
  const previous = state.overrides[id];
  const followsSharedRule = hasSiblings && state.rules[payee.key] !== undefined;
  const [remember, setRemember] = useState(
    canRemember && !previous?.onlyThis && !followsSharedRule,
  );
  const ownMonth = monthOf(entry.date);
  const months = [...new Set([ownMonth, addMonths(ownMonth, 1), entry.month])];

  const two = (): Draft[] => [
    { category, name, toman: '' },
    { category: category === 'groceries' ? 'eatingOut' : 'groceries', name: '', toman: '' },
  ];
  const [drafts, setDrafts] = useState<Draft[] | null>(() =>
    entry.partOf && previous?.parts ? draftsOf(previous.parts) : isSplitting ? two() : null,
  );
  const parts = drafts && partsOf(drafts, total);

  const save = () => {
    if (parts) return saveParts(parts);
    const label = { category, name: name.trim() };
    update((s) => {
      if (entry.manual)
        return { ...s, manual: s.manual.map((m) => (m.id === id ? { ...m, ...label, month } : m)) };
      const override: Override = { ...label };
      if (month !== entry.month || previous?.month) override.month = month;
      if (canRemember && !remember) override.onlyThis = true;
      const wasOwnMoney = entry.known && entry.category === 'transfer';
      if (category === 'income' && (wasOwnMoney || previous?.certain)) override.certain = true;
      const next = { ...s, overrides: { ...s.overrides, [id]: override } };
      return remember ? { ...next, rules: withRule(s.rules, entry, label) } : next;
    }, 'ذخیره شد');
    onClose();
  };
  /** A payment for several things says nothing about the shop, so nothing is learned from it. */
  const saveParts = (split: Part[]) => {
    const { category, name } = split[0];
    const override: Override = { category, name, onlyThis: true, parts: split };
    if (month !== entry.month || previous?.month) override.month = month;
    update((s) => ({ ...s, overrides: { ...s.overrides, [id]: override } }), 'تقسیم شد');
    onClose();
  };
  const remove = () => {
    update((s) => ({ ...s, manual: s.manual.filter((m) => m.id !== id) }), 'حذف شد');
    onClose();
  };

  return (
    <Dialog
      title={formatMoney(total)}
      description={[formatDay(entry.date), entry.bank, entry.manual ? '' : payee.kind]
        .filter(Boolean)
        .join('، ')}
      onClose={onClose}
      footer={
        <>
          <Button onClick={save} disabled={drafts !== null && !parts}>
            ذخیره
          </Button>
          <Button variant="ghost" onClick={onClose}>
            بی‌خیال
          </Button>
          {entry.manual && (
            <Button variant="ghost" onClick={remove}>
              حذف
            </Button>
          )}
        </>
      }
    >
      {!entry.manual && (
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-canvas p-1">
          <Choice isOn={!drafts} onClick={() => setDrafts(null)}>
            یه چیز بود
          </Choice>
          <Choice isOn={!!drafts} onClick={() => drafts || setDrafts(two())}>
            <Split className="size-4" />
            تقسیمش کن
          </Choice>
        </div>
      )}
      {drafts ? (
        <SplitEditor state={state} total={total} drafts={drafts} onChange={setDrafts} />
      ) : (
        <>
          <CategorySelect state={state} value={category} onChange={setCategory} />
          <Field label="اسمش">
            <input
              className="field"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
        </>
      )}
      <div>
        <p className="mb-1 text-sm text-muted">مال کدوم ماهه؟</p>
        <Select
          label="ماه"
          value={month}
          options={months.map((m) => ({ value: m, label: formatMonth(m) }))}
          onChange={setMonth}
        />
      </div>
      {canRemember && !drafts && (
        <Checkbox label="دفعه‌ی بعد خودت بشناس" checked={remember} onChange={setRemember} />
      )}
    </Dialog>
  );
}

function Choice(props: { isOn: boolean; onClick: () => void; children: ReactNode }) {
  const { isOn, onClick, children } = props;
  return (
    <button
      type="button"
      aria-pressed={isOn}
      onClick={onClick}
      className={`flex min-h-10 items-center justify-center gap-2 rounded-lg transition-colors ${isOn ? 'bg-ink font-semibold text-canvas' : 'text-muted hover:text-ink'}`}
    >
      {children}
    </button>
  );
}

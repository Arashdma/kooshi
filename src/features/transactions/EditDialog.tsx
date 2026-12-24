import { useState } from 'react';
import type { Update } from '../../app/use-app-state';
import { Button } from '../../components/Button';
import { Checkbox } from '../../components/Checkbox';
import { Dialog } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { Select } from '../../components/Select';
import { addMonths, formatDay, formatMonth, monthOf } from '../../domain/dates';
import { isLearnable, withRule } from '../../domain/identify';
import { formatMoney } from '../../domain/text';
import type { AppState, CategoryId, Entry, Override } from '../../domain/types';
import { CategorySelect } from './CategorySelect';

interface Props {
  entry: Entry;
  /** Other transactions follow the same rule, so changing it is not the default. */
  hasSiblings: boolean;
  state: AppState;
  update: Update;
  onClose: () => void;
}
export function EditDialog({ entry, hasSiblings, state, update, onClose }: Props) {
  const { payee, id } = entry;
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

  const save = () => {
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
  const remove = () => {
    update((s) => ({ ...s, manual: s.manual.filter((m) => m.id !== id) }), 'حذف شد');
    onClose();
  };

  return (
    <Dialog
      title={formatMoney(entry.amount)}
      description={[formatDay(entry.date), entry.bank, entry.manual ? '' : payee.kind]
        .filter(Boolean)
        .join('، ')}
      onClose={onClose}
      footer={
        <>
          <Button onClick={save}>ذخیره</Button>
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
      <CategorySelect state={state} value={category} onChange={setCategory} />
      <Field label="اسمش">
        <input className="field" value={name} onChange={(event) => setName(event.target.value)} />
      </Field>
      <div>
        <p className="mb-1 text-sm text-muted">مال کدوم ماهه؟</p>
        <Select
          label="ماه"
          value={month}
          options={months.map((m) => ({ value: m, label: formatMonth(m) }))}
          onChange={setMonth}
        />
      </div>
      {canRemember && (
        <Checkbox label="دفعه‌ی بعد خودت بشناس" checked={remember} onChange={setRemember} />
      )}
    </Dialog>
  );
}

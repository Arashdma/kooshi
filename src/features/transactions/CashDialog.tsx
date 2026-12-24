import { useState } from 'react';
import type { Update } from '../../app/use-app-state';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { daysInMonth } from '../../domain/dates';
import { formatMoney, parseNumber } from '../../domain/text';
import type { AppState, CategoryId, Month } from '../../domain/types';
import { CategorySelect } from './CategorySelect';

interface Props {
  state: AppState;
  month: Month;
  update: Update;
  onClose: () => void;
}
/** Adds spending or income that never went through the bank. */
export function CashDialog({ state, month, update, onClose }: Props) {
  const [toman, setToman] = useState('');
  const [day, setDay] = useState('۱');
  const [category, setCategory] = useState<CategoryId>('groceries');
  const [name, setName] = useState('');
  const amount = Math.round(Math.abs(parseNumber(toman) ?? 0)) * 10;

  const save = () => {
    const safeDay = Math.min(daysInMonth(month), Math.max(1, Math.round(parseNumber(day) ?? 1)));
    const entry = {
      id: `manual-${Date.now()}`,
      date: `${month}/${String(safeDay).padStart(2, '0')}`,
      amount: category === 'income' ? amount : -amount,
      category,
      name: name.trim(),
    };
    update((s) => ({ ...s, manual: [...s.manual, entry] }), 'اضافه شد');
    onClose();
  };

  return (
    <Dialog
      title="خرج نقدی"
      onClose={onClose}
      footer={
        <>
          <Button onClick={save} disabled={!amount}>
            اضافه کن
          </Button>
          <Button variant="ghost" onClick={onClose}>
            بی‌خیال
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-[1fr_90px] gap-3">
        <Field label={amount ? formatMoney(amount) : 'چند تومان؟'}>
          <input
            className="field"
            inputMode="numeric"
            autoFocus
            value={toman}
            onChange={(event) => setToman(event.target.value)}
          />
        </Field>
        <Field label="روز">
          <input
            className="field"
            inputMode="numeric"
            value={day}
            onChange={(event) => setDay(event.target.value)}
          />
        </Field>
      </div>
      <CategorySelect state={state} value={category} onChange={setCategory} />
      <Field label="اسمش">
        <input className="field" value={name} onChange={(event) => setName(event.target.value)} />
      </Field>
    </Dialog>
  );
}

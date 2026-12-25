import { useState } from 'react';
import type { Update } from '../../app/use-app-state';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { Field } from '../../components/Field';
import { NumberField } from '../../components/NumberField';
import { daysInMonth } from '../../domain/dates';
import { formatMoney } from '../../domain/text';
import {
  finishAmount,
  readAmount,
  readDigits,
  showAmount,
  showDay,
} from '../../domain/typed-number';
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
  const amount = (readAmount(toman) ?? 0) * 10;

  const save = () => {
    const safeDay = Math.min(daysInMonth(month), Math.max(1, Number(readDigits(day))));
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
          <NumberField
            autoFocus
            show={showAmount}
            finish={finishAmount}
            value={toman}
            onChange={setToman}
          />
        </Field>
        <Field label="روز">
          <NumberField show={showDay} value={day} onChange={setDay} />
        </Field>
      </div>
      <CategorySelect state={state} value={category} onChange={setCategory} />
      <Field label="اسمش">
        <input className="field" value={name} onChange={(event) => setName(event.target.value)} />
      </Field>
    </Dialog>
  );
}

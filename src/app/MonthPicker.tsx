import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatMonth } from '../domain/dates';
import type { Month } from '../domain/types';

interface Props {
  month: Month;
  /** Oldest first. */
  months: Month[];
  onChange: (month: Month) => void;
}
export function MonthPicker({ month, months, onChange }: Props) {
  const index = months.indexOf(month);
  const step = (by: number, label: string, Icon: typeof ChevronLeft) => (
    <button
      type="button"
      aria-label={label}
      disabled={!months[index + by]}
      onClick={() => onChange(months[index + by])}
      className="grid size-9 place-items-center rounded-lg transition-colors enabled:hover:bg-hover disabled:opacity-25"
    >
      <Icon className="size-5" />
    </button>
  );
  return (
    <div className="flex h-11 items-center rounded-xl border border-line bg-surface px-1">
      {step(-1, 'ماه قبل', ChevronRight)}
      <span className="min-w-28 text-center font-semibold" aria-live="polite">
        {formatMonth(month)}
      </span>
      {step(1, 'ماه بعد', ChevronLeft)}
    </div>
  );
}

import type { LucideIcon } from 'lucide-react';
import { formatMoney, formatNumber } from '../../domain/text';

interface Props {
  icon: LucideIcon;
  color: string;
  name: string;
  /** Shown after the name when there was more than one. */
  count?: number;
  amount: number;
  /** Part of the total, 0–1. */
  share: number;
  /** Bar length, 0–1. */
  scale: number;
  isSelected?: boolean;
  /** Another row is selected. */
  isFaded?: boolean;
  onClick: () => void;
}
export function BarRow({
  icon: Icon,
  color,
  name,
  count = 1,
  amount,
  share,
  scale,
  isSelected,
  isFaded,
  onClick,
}: Props) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={isSelected}
        onClick={onClick}
        className={`flex w-full items-center gap-4 rounded-xl px-3 py-2 text-start transition ${isSelected ? 'bg-hover' : 'hover:bg-hover/60'} ${isFaded ? 'opacity-45' : ''}`}
      >
        <Icon className="size-5 shrink-0" style={{ color }} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3">
            <span className="truncate font-medium">
              {name}
              {count > 1 && (
                <span className="text-sm font-normal text-muted"> {formatNumber(count)} بار</span>
              )}
            </span>
            <span className="shrink-0 font-medium">{formatMoney(amount)}</span>
          </span>
          <span className="mt-1.5 flex items-center gap-3">
            <span className="h-1 flex-1 overflow-hidden rounded-full bg-line">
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

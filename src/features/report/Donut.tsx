import { formatMoney, formatNumber } from '../../domain/text';

export interface Slice {
  id: string;
  label: string;
  amount: number;
  color: string;
}
interface Props {
  slices: Slice[];
  selected: string | null;
  onSelect: (id: string | null) => void;
  /** Shown in the middle. */
  title: string;
  amount: number;
}

const SIZE = 240;
const RADIUS = 94;
const THICKNESS = 26;
const GAP = 2.5;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function Donut({ slices, selected, onSelect, title, amount }: Props) {
  const [number, ...unit] = formatMoney(amount).split(' ');
  const total = slices.reduce((sum, s) => sum + s.amount, 0);
  const starts = slices.map(
    (_, i) => slices.slice(0, i).reduce((sum, s) => sum + s.amount, 0) / total,
  );
  return (
    <div className="relative mx-auto w-full max-w-60 lg:mb-8">
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        aria-hidden="true"
        className="aspect-square w-full -rotate-90"
      >
        {slices.map((slice, i) => {
          const length = Math.max(1, (slice.amount / total) * CIRCUMFERENCE - GAP);
          return (
            <circle
              key={slice.id}
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={RADIUS}
              fill="none"
              stroke={slice.color}
              strokeWidth={selected === slice.id ? THICKNESS + 8 : THICKNESS}
              strokeDasharray={`${length} ${CIRCUMFERENCE - length}`}
              strokeDashoffset={-starts[i] * CIRCUMFERENCE - GAP / 2}
              opacity={selected && selected !== slice.id ? 0.3 : 1}
              className="cursor-pointer transition-[opacity,stroke-width]"
              onClick={() => onSelect(selected === slice.id ? null : slice.id)}
            >
              <title>{`${slice.label}: ${formatNumber((slice.amount / total) * 100, 0)}٪`}</title>
            </circle>
          );
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
        <span className="mx-auto max-w-32 text-sm leading-snug text-muted">{title}</span>
        <span className="text-3xl leading-tight font-bold">{number}</span>
        <span className="text-sm text-muted">{unit.join(' ')}</span>
      </div>
    </div>
  );
}

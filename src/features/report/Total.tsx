import type { ReactNode } from 'react';
import { formatMoney } from '../../domain/text';

/** The one number a page is about. */
export function Total({
  label,
  amount,
  children,
}: {
  label: string;
  amount: number;
  children?: ReactNode;
}) {
  const [number, ...unit] = formatMoney(amount).split(' ');
  return (
    <div>
      <p className="text-muted">{label}</p>
      <p className="text-[60px] leading-tight font-bold">
        {number} <span className="text-xl font-normal text-muted">{unit.join(' ')}</span>
      </p>
      {children}
    </div>
  );
}

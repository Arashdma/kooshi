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
      <p className="text-[52px] leading-tight md:text-[60px] font-bold">
        {number}{' '}
        <span className="text-base font-normal text-muted md:text-xl">{unit.join(' ')}</span>
      </p>
      {children}
    </div>
  );
}

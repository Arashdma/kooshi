import type { ComponentProps } from 'react';

const VARIANTS = {
  primary: 'bg-amber text-[#1f2b2a] font-semibold hover:brightness-105',
  outline: 'border border-line-strong bg-surface font-medium hover:bg-hover',
  ghost: 'text-muted font-medium hover:bg-hover hover:text-ink',
  danger: 'bg-danger text-white font-semibold hover:brightness-110 dark:text-[#1f2b2a]',
};
const SIZES = { sm: 'h-9 px-3 text-sm', md: 'h-11 px-4', lg: 'h-12 px-7 text-base' };

interface Props extends ComponentProps<'button'> {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
}
export function Button({ variant = 'primary', size = 'md', className = '', ...props }: Props) {
  return (
    <button
      type="button"
      className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl whitespace-nowrap transition active:scale-[.98] disabled:opacity-45 [&_svg]:size-[18px] ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...props}
    />
  );
}

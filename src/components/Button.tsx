import type { ComponentProps } from 'react';

const VARIANTS = {
  primary:
    'bg-amber text-canvas font-semibold hover:brightness-105 disabled:bg-hover disabled:text-muted',
  plain: 'bg-ink text-canvas font-semibold hover:bg-white disabled:opacity-45',
  outline: 'border border-line-strong font-medium hover:bg-hover disabled:opacity-45',
  ghost: 'text-muted font-medium hover:bg-hover hover:text-ink disabled:opacity-45',
  danger: 'bg-danger text-canvas font-semibold hover:brightness-110 disabled:opacity-45',
};
const SIZES = { sm: 'h-9 px-3 text-sm', md: 'h-11 px-4', lg: 'h-12 px-7 text-base' };

/** For links that should look like a button. */
export const buttonClass = (variant: keyof typeof VARIANTS, size: keyof typeof SIZES = 'md') =>
  `inline-flex shrink-0 items-center justify-center gap-2 rounded-xl whitespace-nowrap transition active:scale-[.98] [&_svg]:size-[18px] ${VARIANTS[variant]} ${SIZES[size]}`;

interface Props extends ComponentProps<'button'> {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
}
export function Button({ variant = 'primary', size = 'md', className = '', ...props }: Props) {
  return (
    <button type="button" className={`${buttonClass(variant, size)} ${className}`} {...props} />
  );
}

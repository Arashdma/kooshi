import { Fragment, useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { Check, ChevronDown, type LucideIcon } from 'lucide-react';

interface Option<T extends string> {
  value: T;
  label: string;
  icon?: LucideIcon;
  color?: string;
  /** A divider is drawn where the group changes. */
  group?: string;
}
interface Props<T extends string> {
  label: string;
  /** Undefined until something is chosen. */
  value: T | undefined;
  options: Option<T>[];
  columns?: 1 | 2;
  onChange: (value: T) => void;
}

const ROW_HEIGHT = 42;
const MARGIN = 14;
/** Below this the list is a sheet from the bottom. The same as `md` in the styles. */
const PHONE = 768;

/** Listbox. Focus stays on the button; the active option is announced with aria-activedescendant. */
export function Select<T extends string>({
  label,
  value,
  options,
  columns = 1,
  onChange,
}: Props<T>) {
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const [active, setActive] = useState(0);
  const isOpen = position !== null;
  const selected = options.find((o) => o.value === value);

  const close = () => setPosition(null);
  const choose = (index: number) => {
    close();
    if (options[index].value !== value) onChange(options[index].value);
  };
  const open = () => {
    const box = button.current!.getBoundingClientRect();
    const width = Math.max(box.width, columns === 2 ? 340 : 0);
    const below = innerHeight - box.bottom - MARGIN;
    const above = box.top - MARGIN;
    const needed = Math.ceil(options.length / columns) * ROW_HEIGHT + 40;
    const opensUp = below < needed && above > below;
    setActive(
      Math.max(
        0,
        options.findIndex((o) => o.value === value),
      ),
    );
    if (innerWidth < PHONE)
      return setPosition({
        width: '100%',
        left: 0,
        right: 0,
        bottom: 0,
        top: 'auto',
        maxHeight: '75dvh',
      });
    setPosition({
      width,
      right: 'auto',
      left: Math.max(8, Math.min(box.right - width, innerWidth - width - 8)),
      maxHeight: opensUp ? above : below,
      ...(opensUp
        ? { bottom: innerHeight - box.top + 6, top: 'auto' }
        : { top: box.bottom + 6, bottom: 'auto' }),
    });
  };

  useEffect(() => {
    if (isOpen) list.current?.showPopover();
  }, [isOpen]);
  useEffect(() => {
    if (isOpen) list.current?.querySelector('[data-active]')?.scrollIntoView({ block: 'nearest' });
  }, [active, isOpen]);
  useEffect(() => {
    if (!isOpen) return;
    const onOutside = (event: Event) => {
      const target = event.target as Node;
      if (!list.current?.contains(target) && !button.current?.contains(target)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey) return;
      if (event.key === 'Tab') return close();
      // Capture phase, so Escape and Enter do not reach the dialog behind the list.
      event.stopPropagation();
      event.preventDefault();
      const moves: Record<string, number> = {
        ArrowDown: columns,
        ArrowUp: -columns,
        ArrowLeft: 1,
        ArrowRight: -1,
        Home: -options.length,
        End: options.length,
      };
      if (event.key === 'Escape') close();
      else if (event.key === 'Enter' || event.key === ' ') choose(active);
      else if (event.key in moves)
        setActive(Math.max(0, Math.min(options.length - 1, active + moves[event.key])));
    };
    addEventListener('pointerdown', onOutside, true);
    addEventListener('scroll', onOutside, true);
    // The keyboard of a phone changes the size too; a sheet stays where it is.
    const onResize = () => innerWidth >= PHONE && close();
    addEventListener('resize', onResize);
    addEventListener('keydown', onKey, true);
    return () => {
      removeEventListener('pointerdown', onOutside, true);
      removeEventListener('scroll', onOutside, true);
      removeEventListener('resize', onResize);
      removeEventListener('keydown', onKey, true);
    };
  });

  const SelectedIcon = selected?.icon;
  return (
    <>
      <button
        ref={button}
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={`${id}-list`}
        aria-activedescendant={isOpen ? `${id}-${active}` : undefined}
        className="field flex items-center gap-2.5 text-start font-medium hover:border-ink"
        onClick={() => (isOpen ? close() : open())}
      >
        {SelectedIcon && (
          <SelectedIcon className="size-[18px] shrink-0" style={{ color: selected.color }} />
        )}
        <span className="min-w-0 flex-1 truncate">
          {selected?.label ?? <span className="text-muted">انتخاب کن</span>}
        </span>
        <ChevronDown
          className={`size-4 shrink-0 text-muted transition-transform ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>
      {position && (
        <div
          ref={list}
          id={`${id}-list`}
          popover="manual"
          role="listbox"
          aria-label={label}
          style={position}
          className="fixed m-0 overflow-y-auto overscroll-contain rounded-2xl border border-line bg-raised p-1.5 text-ink shadow-overlay backdrop:bg-black/50 max-md:max-w-none max-md:animate-sheet max-md:rounded-t-[28px] max-md:rounded-b-none max-md:p-4 max-md:pb-8 md:animate-rise md:backdrop:hidden"
        >
          <div className={`grid gap-0.5 ${columns === 2 ? 'grid-cols-2' : ''}`}>
            {options.map((option, index) => {
              const Icon = option.icon;
              const isSelected = option.value === value;
              return (
                <Fragment key={option.value}>
                  {index > 0 && option.group !== options[index - 1].group && (
                    <div className="col-span-full mx-1.5 my-1 h-px bg-line" />
                  )}
                  <div
                    id={`${id}-${index}`}
                    role="option"
                    aria-selected={isSelected}
                    data-active={active === index || undefined}
                    onPointerMove={() => setActive(index)}
                    onClick={() => choose(index)}
                    className={`flex h-10 max-md:h-13 cursor-pointer items-center gap-2.5 rounded-xl px-2.5 text-sm data-active:bg-hover ${isSelected ? 'font-semibold' : ''}`}
                  >
                    {Icon && (
                      <Icon className="size-[18px] shrink-0" style={{ color: option.color }} />
                    )}
                    <span className="min-w-0 flex-1 truncate">{option.label}</span>
                    {isSelected && <Check className="size-4 shrink-0" strokeWidth={2.5} />}
                  </div>
                </Fragment>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}

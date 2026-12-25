import type { ComponentProps } from 'react';

interface Props extends Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'type'> {
  value: string;
  onChange: (value: string) => void;
  /** Makes what was typed look right: Persian digits, and separators where they belong. */
  show: (text: string) => string;
  /** The same once the field is left. */
  finish?: (text: string) => string;
}
const lengthOf = (text: string) => text.replace(/[٬\s]/g, '').length;

/** Where the cursor belongs now that separators came or went. */
function cursorIn(shown: string, typed: string, cursor: number, before: string): number {
  if (shown.length === typed.length) return cursor;
  let at = 0;
  while (at < shown.length && lengthOf(shown.slice(0, at)) < lengthOf(before)) at++;
  return at;
}

/** Takes digits of any language, and opens the number keyboard on a phone. */
export function NumberField({
  value,
  onChange,
  show,
  finish = show,
  className = '',
  ...rest
}: Props) {
  return (
    <input
      {...rest}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      className={`field ${className}`}
      value={value}
      onChange={({ target, nativeEvent }) => {
        const typed = target.value;
        // Changing the text under a keyboard that is still composing would confuse it.
        if ((nativeEvent as InputEvent).isComposing) return onChange(typed);
        const cursor = target.selectionStart ?? typed.length;
        const shown = show(typed);
        // Written here already, because React would send the cursor to the end.
        target.value = shown;
        const at = cursorIn(shown, typed, cursor, show(typed.slice(0, cursor)));
        target.setSelectionRange(at, at);
        onChange(shown);
      }}
      onBlur={() => onChange(finish(value))}
    />
  );
}

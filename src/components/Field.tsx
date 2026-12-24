import type { ReactNode } from 'react';

/** A caption above a control. The control needs its own accessible name when it is not an input. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm text-muted">{label}</span>
      {children}
    </label>
  );
}

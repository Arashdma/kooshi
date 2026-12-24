import { useEffect, useRef, type ReactNode } from 'react';

interface Props {
  title: string;
  description?: string;
  footer: ReactNode;
  children?: ReactNode;
  onClose: () => void;
}
/** Mount it to open it. Focus, Escape and the inert background come from the native element. */
export function Dialog({ title, description, footer, children, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onClose={onClose}
      onClick={(event) => event.target === ref.current && onClose()}
      className="m-auto w-[min(460px,calc(100vw-32px))] rounded-3xl bg-raised p-0 text-ink shadow-overlay backdrop:bg-black/40 open:animate-rise"
    >
      <div className="p-6">
        <h2 id="dialog-title" className="text-xl font-bold">
          {title}
        </h2>
        {description && <p className="text-sm text-muted">{description}</p>}
        {children && <div className="mt-5 space-y-4">{children}</div>}
        <div className="mt-6 flex flex-wrap gap-2">{footer}</div>
      </div>
    </dialog>
  );
}

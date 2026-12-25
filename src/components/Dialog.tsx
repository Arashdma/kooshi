import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react';

/** Pulling a sheet down this far closes it. */
const CLOSING_PULL = 90;

interface Props {
  title: string;
  description?: string;
  footer: ReactNode;
  children?: ReactNode;
  onClose: () => void;
}
/** A window on a computer, a sheet from the bottom on a phone. Mount it to open it. Focus, Escape and the inert background come from the native element. */
export function Dialog({ title, description, footer, children, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  const start = useRef<number | null>(null);
  const pull = (event: PointerEvent) => {
    if (start.current === null) return;
    ref.current!.style.translate = `0 ${Math.max(0, event.clientY - start.current)}px`;
  };
  const release = (event: PointerEvent) => {
    if (start.current === null) return;
    const isFar = event.clientY - start.current > CLOSING_PULL;
    start.current = null;
    if (isFar) onClose();
    else ref.current!.style.translate = '';
  };
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onClose={onClose}
      onClick={(event) => event.target === ref.current && onClose()}
      className="m-auto max-h-[calc(100dvh-32px)] w-[min(460px,calc(100vw-32px))] overflow-y-auto overscroll-contain rounded-3xl bg-raised p-0 text-ink shadow-overlay backdrop:bg-black/60 max-md:mb-0 max-md:max-h-[92dvh] max-md:w-full max-md:max-w-none max-md:rounded-b-none md:open:animate-rise max-md:open:animate-sheet"
    >
      <div
        aria-hidden="true"
        className="sticky top-0 z-10 grid h-7 touch-none place-items-center bg-raised md:hidden"
        onPointerDown={(event) => {
          start.current = event.clientY;
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={pull}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <span className="h-1 w-10 rounded-full bg-line-strong" />
      </div>
      <div className="p-6 max-md:pt-1 max-md:pb-[calc(24px+var(--safe-bottom))]">
        <h2 id="dialog-title" className="text-xl font-bold">
          {title}
        </h2>
        {description && <p className="text-sm text-muted">{description}</p>}
        {children && <div className="mt-5 space-y-4">{children}</div>}
        <div className="mt-6 flex flex-wrap gap-2 max-md:*:h-12 max-md:*:flex-1">{footer}</div>
      </div>
    </dialog>
  );
}

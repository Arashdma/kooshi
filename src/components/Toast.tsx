import { createContext, use, useCallback, useEffect, useState, type ReactNode } from 'react';

interface Toast {
  id: number;
  message: string;
  onUndo?: () => void;
}
type ShowToast = (message: string, onUndo?: () => void) => void;

const ToastContext = createContext<ShowToast>(() => {});
export const useToast = () => use(ToastContext);

const VISIBLE_FOR = 7000;

/** One message at a time, with an optional undo. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const show = useCallback<ShowToast>(
    (message, onUndo) => setToast({ id: Date.now(), message, onUndo }),
    [],
  );
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), VISIBLE_FOR);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <ToastContext value={show}>
      {children}
      <div role="status" className="fixed bottom-5 left-5 z-40">
        {toast && (
          <div
            key={toast.id}
            className="flex animate-rise items-center gap-4 rounded-2xl bg-ink py-2 ps-5 pe-2 text-canvas shadow-overlay"
          >
            <span>{toast.message}</span>
            {toast.onUndo && (
              <button
                type="button"
                className="min-h-9 rounded-xl px-3 font-semibold text-amber hover:bg-white/10 dark:text-[#8a5200]"
                onClick={() => {
                  toast.onUndo?.();
                  setToast(null);
                }}
              >
                برگردان
              </button>
            )}
          </div>
        )}
      </div>
    </ToastContext>
  );
}

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

interface ToastAction {
  label: string;
  onClick: () => void;
}
interface ToastMsg {
  id: number;
  message: string;
  action?: ToastAction;
}

const Ctx = createContext<(message: string, action?: ToastAction) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastMsg | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const seq = useRef(0);

  const show = useCallback((message: string, action?: ToastAction) => {
    window.clearTimeout(timer.current);
    const id = ++seq.current;
    setToast(action ? { id, message, action } : { id, message });
    timer.current = window.setTimeout(() => setToast((t) => (t?.id === id ? null : t)), action ? 5000 : 2500);
  }, []);

  return (
    <Ctx.Provider value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex justify-center px-4">
        {toast && (
          <div
            key={toast.id}
            className="toast-pop pointer-events-auto flex min-h-12 w-full max-w-md items-center gap-3 rounded-2xl bg-slate-800 px-4 text-sm text-white shadow-xl"
          >
            <span className="flex-1">{toast.message}</span>
            {toast.action && (
              <button
                type="button"
                className="min-h-11 px-2 font-semibold text-emerald-300"
                onClick={() => {
                  toast.action?.onClick();
                  setToast(null);
                }}
              >
                {toast.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </Ctx.Provider>
  );
}

export function useToast() {
  return useContext(Ctx);
}

export function haptic(ms = 12): void {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* no soportado */
  }
}

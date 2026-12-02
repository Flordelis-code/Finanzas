import { useEffect, useRef, useState, type ReactNode } from 'react';
import { hasPin, verifyPin } from '@/data/pin';
import { Icon } from '@/ui/Icon';
import { Lock } from 'lucide-react';

/** Se vuelve a pedir el PIN si la app estuvo en segundo plano más de este tiempo. */
const RELOCK_AFTER_MS = 60_000;

/**
 * Candado de PIN al abrir la app y al volver después de un rato.
 * Mientras está bloqueada NO se renderiza la app (ni montos).
 */
export function PinLock({ children }: { children: ReactNode }) {
  const [state, setState] = useState<'checking' | 'locked' | 'open'>('checking');
  const hiddenAt = useRef<number | null>(null);

  useEffect(() => {
    void hasPin().then((on) => setState(on ? 'locked' : 'open'));
    const onVis = () => {
      if (document.visibilityState === 'hidden') hiddenAt.current = Date.now();
      else if (hiddenAt.current && Date.now() - hiddenAt.current > RELOCK_AFTER_MS) {
        void hasPin().then((on) => on && setState('locked'));
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  if (state === 'checking') return null;
  if (state === 'locked') return <LockScreen onUnlock={() => setState('open')} />;
  return <>{children}</>;
}

function LockScreen({ onUnlock }: { onUnlock: () => void }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [attempts, setAttempts] = useState(0);

  async function press(d: string) {
    if (pin.length >= 4) return;
    const next = pin + d;
    setPin(next);
    setError(false);
    if (next.length === 4) {
      if (await verifyPin(next)) {
        navigator.vibrate?.(15);
        onUnlock();
      } else {
        navigator.vibrate?.([40, 60, 40]);
        setError(true);
        setAttempts((a) => a + 1);
        setTimeout(() => setPin(''), 350);
      }
    }
  }

  return (
    <div className="pt-safe pb-safe fixed inset-0 z-[100] flex flex-col items-center justify-center gap-8 bg-app px-8" role="dialog" aria-modal="true" aria-label="Ingresá tu PIN">
      <div className="text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand/15 text-brand" aria-hidden="true">
          <Lock size={28} strokeWidth={1.9} />
        </div>
        <h1 className="mt-2 text-lg font-semibold">Plata</h1>
        <p className="text-sm text-muted">Ingresá tu PIN</p>
      </div>
      <div className={`flex gap-4 ${error ? 'shake' : ''}`} aria-live="polite" aria-label={`${pin.length} de 4 dígitos`}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`h-4 w-4 rounded-full border-2 ${error ? 'border-rose-500 bg-rose-500' : i < pin.length ? 'border-brand bg-brand' : 'border-app'}`} />
        ))}
      </div>
      <div className="grid w-full max-w-xs grid-cols-3 gap-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'].map((k, i) =>
          k === '' ? (
            <span key={i} />
          ) : (
            <button
              key={i}
              type="button"
              onClick={() => (k === 'back' ? setPin((p) => p.slice(0, -1)) : void press(k))}
              aria-label={k === 'back' ? 'Borrar' : k}
              className="num flex h-16 items-center justify-center rounded-full bg-surface-2 text-2xl font-medium active:scale-95"
            >
              {k === 'back' ? <Icon name="backspace" className="h-6 w-6" /> : k}
            </button>
          ),
        )}
      </div>
      {attempts >= 3 && (
        <p className="max-w-xs text-center text-xs text-muted">
          ¿Te olvidaste el PIN? No se puede recuperar. Podés borrar los datos del sitio en Chrome (Configuración → Configuración de sitios) y restaurar tu último backup.
        </p>
      )}
    </div>
  );
}

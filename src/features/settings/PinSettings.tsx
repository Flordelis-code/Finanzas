import { useState } from 'react';
import { clearPin, isValidPin, setPin, usePinEnabled, verifyPin } from '@/data/pin';
import { Card } from '@/ui/Page';
import { useToast } from '@/ui/Toast';

/** Activar / cambiar / desactivar el PIN de 4 dígitos (solo en este celular). */
export function PinSettings() {
  const enabled = usePinEnabled();
  const toast = useToast();
  const [mode, setMode] = useState<'idle' | 'set' | 'off'>('idle');
  const [current, setCurrent] = useState('');
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');

  const reset = () => {
    setMode('idle');
    setCurrent('');
    setP1('');
    setP2('');
  };

  async function save() {
    if (enabled && !(await verifyPin(current))) return toast('El PIN actual no es correcto');
    if (!isValidPin(p1)) return toast('El PIN tiene que tener 4 números');
    if (p1 !== p2) return toast('Los PIN no coinciden');
    await setPin(p1);
    toast(enabled ? 'PIN cambiado' : 'PIN activado: se va a pedir al abrir la app');
    reset();
  }

  async function off() {
    if (!(await verifyPin(current))) return toast('El PIN no es correcto');
    await clearPin();
    toast('PIN desactivado');
    reset();
  }

  const input = 'min-h-11 w-full rounded-xl border border-app bg-surface-2 px-3 text-center text-xl tracking-[0.5em]';
  const pinInput = (value: string, set: (v: string) => void, label: string) => (
    <input
      type="password"
      inputMode="numeric"
      autoComplete="off"
      maxLength={4}
      aria-label={label}
      placeholder="••••"
      value={value}
      onChange={(e) => set(e.target.value.replace(/\D/g, '').slice(0, 4))}
      className={input}
    />
  );

  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-medium">🔒 PIN al abrir</h2>
          <p className="text-sm text-muted">{enabled ? 'Activado en este celular.' : 'Desactivado.'}</p>
        </div>
        {mode === 'idle' && (
          <div className="flex gap-1">
            <button type="button" onClick={() => setMode('set')} className="min-h-11 rounded-xl bg-surface-2 px-3 text-sm">
              {enabled ? 'Cambiar' : 'Activar'}
            </button>
            {enabled && (
              <button type="button" onClick={() => setMode('off')} className="min-h-11 px-2 text-sm text-muted">
                Desactivar
              </button>
            )}
          </div>
        )}
      </div>
      {mode !== 'idle' && (
        <div className="space-y-2">
          {enabled && pinInput(current, setCurrent, 'PIN actual')}
          {enabled && <p className="-mt-1 text-center text-xs text-muted">PIN actual</p>}
          {mode === 'set' && (
            <>
              {pinInput(p1, setP1, 'PIN nuevo')}
              {pinInput(p2, setP2, 'Repetir PIN nuevo')}
              <p className="text-xs text-muted">
                Se pide al abrir la app y al volver después de un minuto. Si lo olvidás no se puede recuperar: tené un backup al día.
              </p>
            </>
          )}
          <div className="flex gap-2">
            <button type="button" onClick={reset} className="min-h-11 flex-1 rounded-xl bg-surface-2">
              Cancelar
            </button>
            <button type="button" onClick={() => void (mode === 'set' ? save() : off())} className="min-h-11 flex-1 rounded-xl bg-brand font-medium text-white">
              {mode === 'set' ? 'Guardar PIN' : 'Desactivar'}
            </button>
          </div>
        </div>
      )}
    </Card>
  );
}

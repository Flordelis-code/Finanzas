import { useState } from 'react';
import { useAppState } from '@/app/state';
import { keypadDisplay, keypadPress, CURRENCY_SYMBOL } from '@/domain/money';
import { Keypad } from '@/ui/Keypad';
import { Icon } from '@/ui/Icon';

const TYPES = [
  { id: 'expense', label: 'Gasto' },
  { id: 'income', label: 'Ingreso' },
  { id: 'transfer', label: 'Transferencia' },
] as const;

/**
 * Carga rápida. FASE 1: esqueleto visual (tabs + monto + teclado).
 * En la fase 2 se agregan categorías, cuenta, fecha, nota, guardado y deshacer.
 */
export function QuickAddSheet() {
  const { quickAdd, closeQuickAdd } = useAppState();
  const [type, setType] = useState(quickAdd?.type ?? 'expense');
  const [amount, setAmount] = useState('');

  const tone = type === 'expense' ? 'text-expense' : type === 'income' ? 'text-income' : 'text-transfer';

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/50" onClick={closeQuickAdd}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Cargar movimiento"
        className="pb-safe mx-auto w-full max-w-lg rounded-t-3xl border-t border-app bg-surface p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center gap-2">
          <div role="tablist" className="flex flex-1 gap-1 rounded-full bg-surface-2 p-1">
            {TYPES.map((t) => (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={type === t.id}
                onClick={() => setType(t.id)}
                className={`min-h-10 flex-1 rounded-full text-sm font-medium ${
                  type === t.id ? 'bg-surface text-app shadow-sm' : 'text-muted'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={closeQuickAdd}
            className="flex h-11 w-11 items-center justify-center rounded-full text-muted active:bg-surface-2"
          >
            <Icon name="close" />
          </button>
        </div>

        <output className={`num mb-4 block text-center text-5xl font-semibold ${tone}`} aria-live="polite">
          <span className="mr-1 text-2xl text-muted">{CURRENCY_SYMBOL.ARS}</span>
          {keypadDisplay(amount)}
        </output>

        <p className="mb-3 rounded-xl bg-surface-2 p-3 text-center text-sm text-muted">
          Categorías, cuenta, fecha y guardado llegan en la fase 2.
        </p>

        <Keypad onKey={(k) => setAmount((s) => keypadPress(s, k))} />
      </div>
    </div>
  );
}

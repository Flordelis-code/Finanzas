import type { KeypadKey } from '@/domain/money';
import { Icon } from './Icon';

const KEYS: KeypadKey[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'back'];

/** Teclado numérico propio (no abre el teclado del sistema → carga más rápida). */
export function Keypad({ onKey }: { onKey: (k: KeypadKey) => void }) {
  return (
    <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Teclado numérico">
      {KEYS.map((k) => (
        <button
          key={k}
          type="button"
          onClick={() => onKey(k)}
          onContextMenu={(e) => {
            if (k === 'back') {
              e.preventDefault();
              onKey('clear');
            }
          }}
          aria-label={k === 'back' ? 'Borrar (mantener para borrar todo)' : k === ',' ? 'Coma decimal' : k}
          className="num flex h-12 items-center justify-center rounded-xl bg-surface-2 text-2xl font-medium select-none active:scale-[0.97] active:brightness-125"
        >
          {k === 'back' ? <Icon name="backspace" className="h-6 w-6" /> : k}
        </button>
      ))}
    </div>
  );
}

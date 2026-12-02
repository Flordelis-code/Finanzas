import { useRef, useState, type PointerEvent } from 'react';
import type { Account, Category, Transaction } from '@/domain/types';
import { Money } from '@/ui/Money';
import { Glyph } from '@/ui/glyphs';

interface Props {
  tx: Transaction;
  category?: Category | undefined;
  account?: Account | undefined;
  destAccount?: Account | undefined;
  onOpen: () => void;
  /** Swipe a la izquierda = borrar. Si no se pasa, no hay swipe. */
  onDelete?: () => void;
  onLongPress?: () => void;
  selected?: boolean;
  selecting?: boolean;
}

const SWIPE_TRIGGER = 90;

/** Fila de movimiento. Swipe izquierda → borrar, swipe derecha → editar, toque largo → seleccionar. */
export function TxRow({ tx, category, account, destAccount, onOpen, onDelete, onLongPress, selected, selecting }: Props) {
  const [dx, setDx] = useState(0);
  const start = useRef<{ x: number; y: number; t: number } | null>(null);
  const horizontal = useRef(false);
  const longTimer = useRef<number | undefined>(undefined);
  const longFired = useRef(false);

  const title =
    tx.type === 'transfer'
      ? `${account?.name ?? '?'} → ${destAccount?.name ?? '?'}`
      : tx.type === 'adjustment'
        ? 'Ajuste de saldo'
        : (category?.name ?? 'Sin categoría');
  const icon = tx.type === 'transfer' ? 'transfer' : tx.type === 'adjustment' ? 'scale' : (category?.icon ?? 'help');
  const iconColor = tx.type === 'transfer' || tx.type === 'adjustment' ? null : category?.color;
  const subtitle = [
    tx.installment_number ? `Cuota ${tx.installment_number}/${tx.installment_total}` : null,
    tx.note,
    tx.type !== 'transfer' ? account?.name : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const signed = tx.type === 'expense' ? -tx.amount : tx.amount;
  const tone = tx.type === 'income' ? 'income' : tx.type === 'expense' ? 'expense' : 'none';

  function down(e: PointerEvent) {
    start.current = { x: e.clientX, y: e.clientY, t: Date.now() };
    horizontal.current = false;
    longFired.current = false;
    if (onLongPress) {
      longTimer.current = window.setTimeout(() => {
        longFired.current = true;
        navigator.vibrate?.(15);
        onLongPress();
      }, 500);
    }
  }
  function move(e: PointerEvent) {
    if (!start.current) return;
    const ddx = e.clientX - start.current.x;
    const ddy = e.clientY - start.current.y;
    if (Math.abs(ddx) > 8 || Math.abs(ddy) > 8) window.clearTimeout(longTimer.current);
    if (!onDelete || selecting) return;
    if (!horizontal.current && Math.abs(ddx) > 12 && Math.abs(ddx) > Math.abs(ddy) * 1.5) horizontal.current = true;
    if (horizontal.current) setDx(Math.max(-140, Math.min(140, ddx)));
  }
  function up() {
    window.clearTimeout(longTimer.current);
    const wasHorizontal = horizontal.current;
    start.current = null;
    if (wasHorizontal) {
      if (dx <= -SWIPE_TRIGGER) onDelete?.();
      else if (dx >= SWIPE_TRIGGER) onOpen();
      setDx(0);
      return;
    }
    setDx(0);
  }

  return (
    <div className="relative overflow-hidden">
      {onDelete && dx !== 0 && (
        <div className="absolute inset-0 flex items-center justify-between px-5 text-sm font-medium text-white">
          <span className={`${dx > 0 ? 'opacity-100' : 'opacity-0'}`}>Editar</span>
          <span className={`${dx < 0 ? 'opacity-100' : 'opacity-0'}`}>Borrar</span>
          <div className={`absolute inset-0 -z-10 ${dx < 0 ? 'bg-rose-600' : 'bg-sky-600'}`} />
        </div>
      )}
      <button
        type="button"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onClick={() => {
          if (longFired.current || horizontal.current) return;
          onOpen();
        }}
        onContextMenu={(e) => e.preventDefault()}
        style={{ transform: dx ? `translateX(${dx}px)` : undefined, touchAction: 'pan-y' }}
        className={`relative flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left transition-transform select-none ${
          dx ? '' : 'duration-150'
        } ${selected ? 'bg-brand/15' : 'bg-surface'}`}
      >
        {selecting && (
          <span
            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
              selected ? 'border-brand bg-brand text-white' : 'border-app'
            } text-xs`}
            aria-hidden="true"
          >
            {selected ? '✓' : ''}
          </span>
        )}
        <Glyph icon={icon} color={iconColor} size={40} />
        <span className="min-w-0 flex-1">
          <span className="block truncate">{title}</span>
          {subtitle && <span className="block truncate text-xs text-muted">{subtitle}</span>}
        </span>
        <span className="text-right">
          <Money cents={signed} currency={tx.currency} tone={tone} signed={tx.type === 'income'} className="font-medium" />
          {tx.type === 'transfer' && tx.dest_currency && tx.dest_currency !== tx.currency && tx.dest_amount != null && (
            <Money cents={tx.dest_amount} currency={tx.dest_currency} className="block text-xs text-muted" />
          )}
        </span>
      </button>
    </div>
  );
}

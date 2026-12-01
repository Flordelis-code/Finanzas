import { useState } from 'react';
import { confirmOccurrence, skipOccurrence, usePendingOccurrences, type PendingOccurrence } from '@/data/templates';
import { deleteTxs } from '@/data/transactions';
import { formatMoney, parseAmount } from '@/domain/money';
import { dayLabel, todayISO } from '@/ui/dates';
import { Card } from '@/ui/Page';
import { haptic, useToast } from '@/ui/Toast';

/** Alerta de recurrentes por confirmar. Si la plantilla no tiene monto (ej. la luz), lo pide. */
export function PendingRecurring() {
  const today = todayISO();
  const pending = usePendingOccurrences(today);
  if (pending.length === 0) return null;
  return (
    <Card className="space-y-2 border-amber-500/40">
      <h2 className="text-sm font-medium">🔔 Recurrentes por confirmar ({pending.length})</h2>
      <ul className="space-y-2">
        {pending.slice(0, 5).map((p) => (
          <PendingItem key={`${p.rule.id}-${p.date}`} p={p} today={today} />
        ))}
      </ul>
    </Card>
  );
}

function PendingItem({ p, today }: { p: PendingOccurrence; today: string }) {
  const toast = useToast();
  const [amount, setAmount] = useState('');
  const needsAmount = !p.template.amount;
  const parsed = parseAmount(amount);
  const ready = !needsAmount || (parsed !== null && parsed > 0);

  async function confirm() {
    const tx = await confirmOccurrence(p, needsAmount ? (parsed ?? undefined) : undefined);
    if (!tx) {
      toast('A la plantilla le faltan datos (cuenta o categoría)');
      return;
    }
    haptic(20);
    toast(`${p.template.name} · ${formatMoney(tx.amount, tx.currency)}`, { label: 'Deshacer', onClick: () => void deleteTxs([tx.id]) });
  }

  return (
    <li className="space-y-1.5 rounded-xl bg-surface-2 p-2">
      <div className="flex items-center gap-2">
        <span className="text-xl" aria-hidden="true">
          {p.template.icon}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm">
          <span className="font-medium">{p.template.name}</span>
          <span className="text-muted">
            {' · '}
            {dayLabel(p.date, today)}
            {p.template.amount ? ` · ${formatMoney(p.template.amount, p.template.currency)}` : ''}
          </span>
        </span>
      </div>
      <div className="flex items-center gap-2">
        {needsAmount ? (
          <input
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Monto de este mes"
            aria-label={`Monto de ${p.template.name}`}
            className="min-h-10 min-w-0 flex-1 rounded-lg border border-app bg-surface px-2 text-sm"
          />
        ) : (
          <span className="flex-1" />
        )}
        <button type="button" onClick={() => void skipOccurrence(p)} className="min-h-10 px-2 text-xs text-muted">
          Omitir
        </button>
        <button
          type="button"
          disabled={!ready}
          onClick={() => void confirm()}
          className="min-h-10 rounded-lg bg-brand px-3 text-sm font-medium text-white disabled:opacity-40"
        >
          Confirmar
        </button>
      </div>
    </li>
  );
}

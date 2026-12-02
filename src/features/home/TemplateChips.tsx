import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { useAppState } from '@/app/state';
import { canRegisterDirect, registerTemplate, useTemplates } from '@/data/templates';
import { deleteTxs } from '@/data/transactions';
import { formatMoney } from '@/domain/money';
import type { Template } from '@/domain/types';
import { todayISO } from '@/ui/dates';
import { haptic, useToast } from '@/ui/Toast';

/** Chips de plantillas fijadas: toque = carga precompletada; toque largo = registra directo (si tiene monto). */
export function TemplateChips() {
  const { scopeFilter, openQuickAdd } = useAppState();
  const toast = useToast();
  const pinned = useTemplates().filter((t) => t.pinned && (scopeFilter === 'all' || t.scope_id === scopeFilter));
  if (pinned.length === 0) {
    return (
      <Link to="/plantillas/nueva" className="block rounded-2xl border border-dashed border-app p-3 text-center text-sm text-muted">
        ⚡ Creá plantillas para lo que cargás seguido
      </Link>
    );
  }

  async function direct(t: Template) {
    if (!canRegisterDirect(t)) {
      toast('Esta plantilla no tiene monto: completalo');
      return open(t);
    }
    const tx = await registerTemplate(t, todayISO());
    if (!tx) return open(t);
    haptic(30);
    toast(`${t.name} · ${formatMoney(tx.amount, tx.currency)}`, { label: 'Deshacer', onClick: () => void deleteTxs([tx.id]) });
  }
  function open(t: Template) {
    openQuickAdd({ type: t.type === 'adjustment' ? 'expense' : t.type, templateId: t.id });
  }

  return (
    <div className="-mx-4 flex gap-2 no-scrollbar overflow-x-auto px-4 pb-1">
      {pinned.map((t) => (
        <Chip key={t.id} t={t} onTap={() => open(t)} onLong={() => void direct(t)} />
      ))}
    </div>
  );
}

function Chip({ t, onTap, onLong }: { t: Template; onTap: () => void; onLong: () => void }) {
  const timer = useRef<number | undefined>(undefined);
  const fired = useRef(false);
  const startPos = useRef<{ x: number; y: number } | null>(null);
  return (
    <button
      type="button"
      onPointerDown={(e) => {
        fired.current = false;
        startPos.current = { x: e.clientX, y: e.clientY };
        timer.current = window.setTimeout(() => {
          fired.current = true;
          onLong();
        }, 450);
      }}
      onPointerMove={(e) => {
        const s = startPos.current;
        if (s && (Math.abs(e.clientX - s.x) > 8 || Math.abs(e.clientY - s.y) > 8)) window.clearTimeout(timer.current);
      }}
      onPointerUp={() => window.clearTimeout(timer.current)}
      onPointerCancel={() => window.clearTimeout(timer.current)}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => {
        if (!fired.current) onTap();
      }}
      className="flex min-h-14 shrink-0 items-center gap-2 rounded-2xl border border-app bg-surface px-3 select-none active:scale-[0.97]"
    >
      <span className="text-2xl" aria-hidden="true">
        {t.icon}
      </span>
      <span className="text-left">
        <span className="block text-sm font-medium">{t.name}</span>
        <span className="num block text-xs text-muted">
          {t.amount ? formatMoney(t.amount, t.currency, { compactDecimals: true }) : 'monto…'}
        </span>
      </span>
    </button>
  );
}

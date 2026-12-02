import { useMemo, useState } from 'react';
import { useBalances } from '@/data/balances';
import { deleteGoal, newGoal, saveGoal, useGoals } from '@/data/goals';
import { useAccounts } from '@/data/hooks';
import { SCOPE_PERSONAL } from '@/data/seed';
import { useAllTransactions } from '@/data/transactions';
import { totalByCurrency } from '@/domain/balances';
import { totalIn } from '@/domain/fx';
import { emergencyTarget, goalPct, monthlyNeeded, monthsCovered } from '@/domain/goals';
import { centsToKeypad, formatMoney, parseAmount, type Cents } from '@/domain/money';
import { averageOf, monthlySeries, monthsBetween } from '@/domain/reports';
import type { Currency, Goal } from '@/domain/types';
import { FX_LABEL, useDefaultQuote } from '@/fx/quotes';
import { addMonths, dayLabel, todayISO } from '@/ui/dates';
import { Money } from '@/ui/Money';
import { Card, PageHeader } from "@/ui/Page";
import { useToast } from '@/ui/Toast';
import { Glyph } from '@/ui/glyphs';

export function GoalsPage() {
  const goals = useGoals();
  const accounts = useAccounts().filter((a) => a.type !== 'credit_card');
  const { balances } = useBalances();
  const txs = useAllTransactions();
  const { type: fxType, quote } = useDefaultQuote();
  const today = todayISO();
  const [editing, setEditing] = useState<Goal | null>(null);
  const hasEmergency = goals.some((g) => g.kind === 'emergency_fund');

  // Gasto mensual promedio del ámbito Personal, últimos 6 meses completos, en cada moneda.
  const avgPersonal = useMemo(() => {
    const last = addMonths(today.slice(0, 7), -1);
    const months = monthsBetween(addMonths(last, -5), last);
    const calc = (currency: Currency) =>
      averageOf(monthlySeries(txs ?? [], months, { mode: 'purchase', currency, scopeId: SCOPE_PERSONAL, payDate: () => null }), 6, 'expense');
    return { ARS: calc('ARS'), USD: calc('USD') };
  }, [txs, today]);

  const currentOf = (g: Goal): Cents | null => totalIn(totalByCurrency(balances, g.account_ids), g.currency, quote?.sell);

  return (
    <>
      <PageHeader
        title="Objetivos"
        back
        right={
          <button type="button" onClick={() => setEditing(newGoal('custom', []))} className="min-h-11 px-2 text-sm text-brand">
            + Nuevo
          </button>
        }
      />
      <div className="space-y-3 px-4 pb-6">
        {!hasEmergency && (
          <button
            type="button"
            onClick={() => setEditing(newGoal('emergency_fund', accounts.filter((a) => a.type === 'investment' || a.currency === 'USD').map((a) => a.id)))}
            className="block w-full rounded-2xl border border-dashed border-app p-4 text-left"
          >
            <span className="block font-medium">Crear fondo de emergencia</span>
            <span className="block text-sm text-muted">
              Meta automática: 6 meses de tus gastos personales ({formatMoney(avgPersonal.ARS, 'ARS', { compactDecimals: true })} por mes en promedio).
            </span>
          </button>
        )}


        {goals
          .sort((a, b) => (a.kind === 'emergency_fund' ? -1 : b.kind === 'emergency_fund' ? 1 : 0))
          .map((g) => {
            const current = currentOf(g);
            const avg = avgPersonal[g.currency];
            const target = g.kind === 'emergency_fund' ? emergencyTarget(avg) : (g.target_amount ?? 0);
            const pct = current === null ? 0 : goalPct(current, target);
            const covered = g.kind === 'emergency_fund' && current !== null ? monthsCovered(current, avg) : null;
            const perMonth = current === null ? null : monthlyNeeded(current, target, today, g.target_date);
            return (
              <Card key={g.id} className="space-y-2">
                <button type="button" onClick={() => setEditing(g)} className="flex w-full items-start justify-between gap-2 text-left">
                  <span>
                    <span className="block font-medium">
                      {g.kind === 'emergency_fund' ? '' : ''}
                      {g.name}
                    </span>
                    {g.target_date && <span className="block text-xs text-muted">Para el {dayLabel(g.target_date, today).toLowerCase()}</span>}
                  </span>
                  <span className="text-right">
                    {current === null ? (
                      <span className="text-xs text-amber-400">Sin cotización para convertir</span>
                    ) : (
                      <Money cents={current} currency={g.currency} className="block font-semibold" />
                    )}
                    <span className="block text-xs text-muted">de {formatMoney(target, g.currency, { compactDecimals: true })}</span>
                  </span>
                </button>
                <div className="h-2.5 w-full rounded-full bg-surface-2" role="progressbar" aria-valuenow={Math.min(100, pct)} aria-valuemin={0} aria-valuemax={100} aria-label={`${pct}% del objetivo`}>
                  <div className="h-2.5 rounded-full" style={{ width: `${Math.min(100, pct)}%`, background: 'var(--chart-income)' }} />
                </div>
                <div className="flex flex-wrap justify-between gap-x-3 text-xs text-muted">
                  <span>{pct}%{pct >= 100 ? ' ¡Cumplido!' : ''}</span>
                  {covered !== null && (
                    <span className={covered < 3 ? 'text-amber-400' : ''}>
                      Cubre {covered.toLocaleString('es-AR')} {covered === 1 ? 'mes' : 'meses'} de gastos
                    </span>
                  )}
                  {perMonth !== null && perMonth > 0 && <span>Ahorrá {formatMoney(perMonth, g.currency, { compactDecimals: true })}/mes</span>}
                </div>
                {g.account_ids.length === 0 && <p className="text-xs text-amber-400">Vinculá cuentas para medir el avance.</p>}
                {g.kind === 'emergency_fund' && (
                  <p className="text-xs text-muted">
                    Meta = 6 × {formatMoney(avg, g.currency, { compactDecimals: true })} (gasto personal promedio de los últimos 6 meses). Saldos valuados al dólar {FX_LABEL[fxType]}.
                  </p>
                )}
              </Card>
            );
          })}
      </div>
      {editing && <GoalSheet goal={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function GoalSheet({ goal, onClose }: { goal: Goal; onClose: () => void }) {
  const accounts = useAccounts().filter((a) => a.type !== 'credit_card');
  const goals = useGoals();
  const toast = useToast();
  const [g, setG] = useState(goal);
  const [target, setTarget] = useState(goal.target_amount ? centsToKeypad(goal.target_amount) : '');
  const isNew = !goals.some((x) => x.id === goal.id);
  const isEmergency = g.kind === 'emergency_fund';
  const targetCents = parseAmount(target);
  const valid = g.name.trim() !== '' && (isEmergency || (targetCents !== null && targetCents > 0));
  const input = 'min-h-11 w-full rounded-xl border border-app bg-surface-2 px-3';

  async function save() {
    if (!valid) return;
    await saveGoal({ ...g, name: g.name.trim(), target_amount: isEmergency ? null : targetCents });
    toast(isNew ? 'Objetivo creado' : 'Objetivo guardado');
    onClose();
  }
  async function remove() {
    if (!window.confirm(`¿Borrar "${goal.name}"? Las cuentas y su plata no se tocan.`)) return;
    await deleteGoal(goal.id);
    onClose();
  }
  const toggleAccount = (id: string) =>
    setG({ ...g, account_ids: g.account_ids.includes(id) ? g.account_ids.filter((x) => x !== id) : [...g.account_ids, id] });

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/50" onClick={onClose}>
      <div role="dialog" aria-label="Objetivo" className="sheet pb-safe mx-auto max-h-[92dvh] w-full max-w-lg space-y-3 overflow-y-auto rounded-t-3xl bg-surface p-4" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold">{isNew ? (isEmergency ? 'Fondo de emergencia' : 'Nuevo objetivo') : 'Editar objetivo'}</h2>
        <input className={input} value={g.name} onChange={(e) => setG({ ...g, name: e.target.value })} placeholder="Nombre (ej: Ecógrafo nuevo)" />
        <div className="flex gap-1.5">
          {(['ARS', 'USD'] as const).map((c) => (
            <button key={c} type="button" onClick={() => setG({ ...g, currency: c })} className={`min-h-10 flex-1 rounded-full text-sm ${g.currency === c ? 'bg-brand text-white' : 'bg-surface-2'}`}>
              {c === 'ARS' ? '$ Pesos' : 'US$ Dólares'}
            </button>
          ))}
        </div>
        {!isEmergency && (
          <input className={input} inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder={`Monto objetivo en ${g.currency}`} />
        )}
        <label className="block space-y-1 text-sm">
          <span className="text-muted">Fecha objetivo (opcional)</span>
          <input type="date" className={input} value={g.target_date ?? ''} onChange={(e) => setG({ ...g, target_date: e.target.value || null })} />
        </label>
        <div className="space-y-1">
          <p className="text-sm text-muted">Cuentas donde está esa plata</p>
          {accounts.map((a) => (
            <label key={a.id} className="flex min-h-11 items-center gap-3 rounded-xl px-2 active:bg-surface-2">
              <input type="checkbox" className="h-5 w-5 accent-emerald-500" checked={g.account_ids.includes(a.id)} onChange={() => toggleAccount(a.id)} />
              <Glyph icon={a.icon} color={a.color} size={28} />
              <span className="flex-1">{a.name}</span>
              <span className="text-xs text-muted">{a.currency}</span>
            </label>
          ))}
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="min-h-12 flex-1 rounded-xl bg-surface-2">
            Cancelar
          </button>
          <button type="button" disabled={!valid} onClick={() => void save()} className="min-h-12 flex-[1.5] rounded-xl bg-brand font-semibold text-white disabled:opacity-40">
            Guardar
          </button>
        </div>
        {!isNew && (
          <button type="button" onClick={() => void remove()} className="min-h-11 w-full text-sm text-expense">
            Borrar objetivo
          </button>
        )}
      </div>
    </div>
  );
}

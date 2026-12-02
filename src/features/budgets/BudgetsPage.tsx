import { useState } from 'react';
import { copyPreviousMonth, deleteBudget, newBudget, saveBudget, useBudgetRows, type BudgetRow } from '@/data/budgets';
import { useCategories, useScopes } from '@/data/hooks';
import { centsToKeypad, formatMoney, parseAmount } from '@/domain/money';
import type { Category } from '@/domain/types';
import { addMonths, monthLabel, todayISO } from '@/ui/dates';
import { Money } from '@/ui/Money';
import { Card, EmptyState, PageHeader } from '@/ui/Page';
import { useToast } from '@/ui/Toast';

export function BudgetsPage() {
  const today = todayISO();
  const [month, setMonth] = useState(today.slice(0, 7));
  const rows = useBudgetRows(month, today);
  const categories = useCategories();
  const scopes = useScopes();
  const toast = useToast();
  const [adding, setAdding] = useState(false);

  async function copy() {
    const n = await copyPreviousMonth(month);
    toast(n ? `${n} presupuestos copiados de ${monthLabel(addMonths(month, -1))}` : 'No hay nada nuevo para copiar del mes anterior');
  }

  const totalBudget = (rows ?? []).filter((r) => r.budget.category_id).reduce((a, r) => a + r.budget.amount, 0);
  const totalSpent = (rows ?? []).filter((r) => r.budget.category_id).reduce((a, r) => a + r.status.spent, 0);

  return (
    <>
      <PageHeader title="Presupuestos" back />
      <div className="space-y-3 px-4 pb-6">
        <div className="flex items-center justify-between">
          <button type="button" aria-label="Mes anterior" onClick={() => setMonth(addMonths(month, -1))} className="h-11 w-11 rounded-full text-xl text-muted">
            ‹
          </button>
          <span className="font-medium">{monthLabel(month)}</span>
          <button type="button" aria-label="Mes siguiente" onClick={() => setMonth(addMonths(month, 1))} className="h-11 w-11 rounded-full text-xl text-muted">
            ›
          </button>
        </div>

        {rows && rows.length > 0 && totalBudget > 0 && (
          <Card className="flex items-center justify-between text-sm">
            <span className="text-muted">Suma de categorías</span>
            <span>
              <Money cents={totalSpent} currency="ARS" className="font-semibold" /> <span className="text-muted">de</span>{' '}
              <Money cents={totalBudget} currency="ARS" />
            </span>
          </Card>
        )}

        {rows && rows.length === 0 && (
          <EmptyState icon="🎯" title={`Sin presupuestos para ${monthLabel(month).toLowerCase()}`} hint="Agregá uno por categoría o un total por ámbito." />
        )}
        <ul className="space-y-2">
          {rows?.map((r) => (
            <BudgetItem key={r.budget.id} row={r} categories={categories} scopeName={scopes.find((s) => s.id === r.budget.scope_id)?.name ?? ''} isCurrent={month === today.slice(0, 7)} />
          ))}
        </ul>

        {adding ? (
          <AddBudget month={month} onDone={() => setAdding(false)} existing={rows ?? []} />
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setAdding(true)} className="min-h-12 rounded-xl bg-brand font-medium text-white">
              + Presupuesto
            </button>
            <button type="button" onClick={() => void copy()} className="min-h-12 rounded-xl bg-surface-2 text-sm">
              Copiar mes anterior
            </button>
          </div>
        )}
        <p className="text-xs text-muted">
          En pesos, por fecha de compra. Incluye subcategorías y los gastos en dólares convertidos a la cotización de cada uno.
          Te avisa en Inicio al llegar al umbral (80% por defecto).
        </p>
      </div>
    </>
  );
}

function BudgetItem({ row, categories, scopeName, isCurrent }: { row: BudgetRow; categories: Category[]; scopeName: string; isCurrent: boolean }) {
  const { budget: b, status: s } = row;
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState(centsToKeypad(b.amount));
  const [threshold, setThreshold] = useState(String(b.alert_threshold));
  const cat = categories.find((c) => c.id === b.category_id);
  const barColor = s.level === 'over' ? 'var(--chart-expense)' : s.level === 'warn' ? '#f59e0b' : 'var(--chart-income)';
  const icon = s.level === 'over' ? '⛔' : s.level === 'warn' ? '⚠️' : '';

  async function save() {
    const a = parseAmount(amount);
    const t = Number(threshold);
    if (!a || a <= 0 || !Number.isInteger(t) || t < 1 || t > 100) return;
    await saveBudget({ ...b, amount: a, alert_threshold: t });
    setEditing(false);
  }

  return (
    <li>
      <Card className="space-y-2 !p-3">
        <button type="button" onClick={() => setEditing((v) => !v)} className="flex w-full items-center justify-between gap-2 text-left">
          <span className="min-w-0 truncate font-medium">
            {cat ? `${cat.icon} ${cat.name}` : `🎯 Total ${scopeName}`}
          </span>
          <span className="shrink-0 text-sm">
            <Money cents={s.spent} currency="ARS" className="font-semibold" /> <span className="text-muted">/</span>{' '}
            <Money cents={b.amount} currency="ARS" className="text-muted" />
          </span>
        </button>
        <div className="h-2.5 w-full rounded-full bg-surface-2" role="progressbar" aria-valuenow={s.pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${s.pct}% usado`}>
          <div className="h-2.5 rounded-full" style={{ width: `${Math.min(100, s.pct)}%`, background: barColor }} />
        </div>
        <div className="flex justify-between text-xs text-muted">
          <span>
            {icon} {s.pct}% usado · {s.remaining >= 0 ? `quedan ${formatMoney(s.remaining, 'ARS')}` : `excedido ${formatMoney(-s.remaining, 'ARS')}`}
          </span>
          {isCurrent && (
            <span className={s.projectedOver ? 'text-expense' : ''}>
              proyección {formatMoney(s.projected, 'ARS', { compactDecimals: true })}
            </span>
          )}
        </div>
        {editing && (
          <div className="flex flex-wrap items-end gap-2 border-t border-app pt-2">
            <label className="flex-1 text-xs text-muted">
              Monto
              <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-app bg-surface-2 px-2 text-sm text-app" />
            </label>
            <label className="w-20 text-xs text-muted">
              Alerta %
              <input inputMode="numeric" value={threshold} onChange={(e) => setThreshold(e.target.value)} className="mt-1 min-h-10 w-full rounded-lg border border-app bg-surface-2 px-2 text-sm text-app" />
            </label>
            <button type="button" onClick={() => void save()} className="min-h-10 rounded-lg bg-brand px-3 text-sm text-white">
              Guardar
            </button>
            <button type="button" onClick={() => void deleteBudget(b.id)} className="min-h-10 px-2 text-sm text-expense">
              Borrar
            </button>
          </div>
        )}
      </Card>
    </li>
  );
}

function AddBudget({ month, onDone, existing }: { month: string; onDone: () => void; existing: BudgetRow[] }) {
  const categories = useCategories().filter((c) => c.type === 'expense' && !c.parent_id);
  const scopes = useScopes();
  const [target, setTarget] = useState('');
  const [amount, setAmount] = useState('');
  const toast = useToast();
  const used = new Set(existing.map((r) => r.budget.category_id ?? `scope:${r.budget.scope_id}`));
  const cents = parseAmount(amount);

  async function add() {
    if (!target || !cents || cents <= 0) return;
    if (target.startsWith('scope:')) {
      await saveBudget(newBudget(target.slice(6), null, month, cents));
    } else {
      const c = categories.find((x) => x.id === target);
      if (!c) return;
      await saveBudget(newBudget(c.scope_id, c.id, month, cents));
    }
    toast('Presupuesto agregado');
    onDone();
  }

  const input = 'min-h-11 w-full rounded-xl border border-app bg-surface-2 px-3';
  return (
    <Card className="space-y-2">
      <select aria-label="Categoría" className={input} value={target} onChange={(e) => setTarget(e.target.value)}>
        <option value="">Elegí categoría…</option>
        {scopes.map((s) => (
          <optgroup key={s.id} label={s.name}>
            {!used.has(`scope:${s.id}`) && <option value={`scope:${s.id}`}>🎯 Total {s.name}</option>}
            {categories
              .filter((c) => c.scope_id === s.id && !used.has(c.id))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.icon} {c.name}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
      <input inputMode="decimal" placeholder="Monto en pesos, ej: 250.000" className={input} value={amount} onChange={(e) => setAmount(e.target.value)} />
      <div className="flex gap-2">
        <button type="button" onClick={onDone} className="min-h-11 flex-1 rounded-xl bg-surface-2">
          Cancelar
        </button>
        <button type="button" disabled={!target || !cents} onClick={() => void add()} className="min-h-11 flex-1 rounded-xl bg-brand font-medium text-white disabled:opacity-40">
          Agregar
        </button>
      </div>
    </Card>
  );
}

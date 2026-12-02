import { assertCents, mulDiv, type Cents } from './money';
import { txAmountIn } from './results';
import type { Budget, Category, Transaction, UUID } from './types';

/**
 * Presupuestos: en ARS, por mes, por fecha de compra. Un presupuesto de una categoría principal
 * incluye sus subcategorías; uno sin categoría es el total de gastos del ámbito.
 * Los gastos en USD se convierten con su cotización histórica.
 */
export function budgetSpent(txs: readonly Transaction[], b: Pick<Budget, 'scope_id' | 'category_id' | 'month'>, categories: readonly Category[]): Cents {
  const ids = b.category_id ? new Set<UUID>([b.category_id, ...categories.filter((c) => c.parent_id === b.category_id).map((c) => c.id)]) : null;
  let total = 0;
  for (const tx of txs) {
    if (tx.deleted_at || tx.type !== 'expense' || tx.date.slice(0, 7) !== b.month) continue;
    if (ids ? !tx.category_id || !ids.has(tx.category_id) : tx.scope_id !== b.scope_id) continue;
    total += txAmountIn(tx, 'ARS');
  }
  return assertCents(total);
}

export type BudgetLevel = 'ok' | 'warn' | 'over';

export interface BudgetStatus {
  spent: Cents;
  amount: Cents;
  remaining: Cents;
  /** Porcentaje gastado, entero. */
  pct: number;
  /** Proyección a fin de mes según el ritmo de gasto (solo para el mes en curso). */
  projected: Cents;
  level: BudgetLevel;
  /** La proyección supera el presupuesto. */
  projectedOver: boolean;
}

/**
 * `today` define el ritmo: si el mes ya terminó, la proyección es lo gastado;
 * si es el mes en curso, gasto / días transcurridos × días del mes.
 */
export function budgetStatus(spent: Cents, amount: Cents, thresholdPct: number, month: string, today: string): BudgetStatus {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const curMonth = today.slice(0, 7);
  let projected = spent;
  if (month === curMonth) {
    const elapsed = Math.max(1, Number(today.slice(8, 10)));
    projected = mulDiv(spent, days, elapsed);
  } else if (month > curMonth) {
    projected = spent;
  }
  const pct = amount > 0 ? Math.floor((spent * 100) / amount) : spent > 0 ? 100 : 0;
  const level: BudgetLevel = pct >= 100 ? 'over' : pct >= thresholdPct ? 'warn' : 'ok';
  return { spent, amount, remaining: amount - spent, pct, projected, level, projectedOver: amount > 0 && projected > amount };
}

/** Presupuestos del mes `to` copiados de `from` (sin los que ya existen en `to`). */
export function budgetsToCopy<T extends Pick<Budget, 'scope_id' | 'category_id' | 'amount' | 'alert_threshold' | 'month'>>(
  prev: readonly T[],
  existing: readonly Pick<Budget, 'scope_id' | 'category_id'>[],
  to: string,
): (Omit<T, 'month'> & { month: string })[] {
  const key = (b: Pick<Budget, 'scope_id' | 'category_id'>) => `${b.scope_id}:${b.category_id ?? '*'}`;
  const have = new Set(existing.map(key));
  return prev.filter((b) => !have.has(key(b))).map((b) => ({ ...b, month: to }));
}

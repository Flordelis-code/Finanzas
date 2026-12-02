import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { budgetSpent, budgetStatus, budgetsToCopy, type BudgetStatus } from '@/domain/budgets';
import type { Cents } from '@/domain/money';
import type { Budget, UUID } from '@/domain/types';
import { addMonths } from '@/ui/dates';
import { db } from './db';
import { useCategories } from './hooks';
import { useAllTransactions } from './transactions';
import { baseRow, putRow, putRows, softDelete } from './write';

export interface BudgetRow {
  budget: Budget;
  status: BudgetStatus;
}

/** Presupuestos de un mes con su estado (gastado, %, proyección). */
export function useBudgetRows(month: string, today: string): BudgetRow[] | undefined {
  const budgets = useLiveQuery(async () => (await db.budgets.where('month').equals(month).toArray()).filter((b) => !b.deleted_at), [month]);
  const txs = useAllTransactions();
  const categories = useCategories({ includeArchived: true });
  return useMemo(() => {
    if (!budgets || !txs) return undefined;
    return budgets
      .map((b) => ({ budget: b, status: budgetStatus(budgetSpent(txs, b, categories), b.amount, b.alert_threshold, month, today) }))
      .sort((a, b) => b.status.pct - a.status.pct);
  }, [budgets, txs, categories, month, today]);
}

export function newBudget(scopeId: UUID, categoryId: UUID | null, month: string, amount: Cents): Budget {
  return { ...baseRow(), scope_id: scopeId, category_id: categoryId, month, amount, alert_threshold: 80 };
}

export async function saveBudget(b: Budget): Promise<void> {
  await putRow('budgets', b);
}

export async function deleteBudget(id: UUID): Promise<void> {
  await softDelete('budgets', [id]);
}

/** Copia los presupuestos del mes anterior que todavía no existan en `month`. */
export async function copyPreviousMonth(month: string): Promise<number> {
  const prevMonth = addMonths(month, -1);
  const prev = (await db.budgets.where('month').equals(prevMonth).toArray()).filter((b) => !b.deleted_at);
  const existing = (await db.budgets.where('month').equals(month).toArray()).filter((b) => !b.deleted_at);
  const rows = budgetsToCopy(prev, existing, month).map((b) => ({ ...b, ...baseRow() }));
  await putRows('budgets', rows);
  return rows.length;
}

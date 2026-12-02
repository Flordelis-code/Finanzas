import { assertCents, type Cents } from './money';
import { txAmountIn } from './results';
import type { Category, Currency, ISODate, Transaction, UUID } from './types';

/**
 * Reportes. Siempre excluyen transferencias y ajustes.
 * Criterio:
 * - 'purchase' (por fecha de compra): cuenta en `tx.date`.
 * - 'payment' (por mes de pago): los consumos con tarjeta cuentan en la fecha de VENCIMIENTO
 *   de su resumen (`payDate(tx)`); el resto, en su fecha.
 */
export type ReportMode = 'purchase' | 'payment';

export interface ReportOptions {
  mode: ReportMode;
  currency: Currency;
  scopeId: UUID | 'all';
  /** Fecha de pago de un consumo con tarjeta (vencimiento del resumen), o null si no es de tarjeta. */
  payDate: (tx: Transaction) => ISODate | null;
}

export function effectiveDate(tx: Transaction, mode: ReportMode, payDate: ReportOptions['payDate']): ISODate {
  if (mode === 'payment') return payDate(tx) ?? tx.date;
  return tx.date;
}

const isFlow = (tx: Transaction) => !tx.deleted_at && (tx.type === 'income' || tx.type === 'expense');
const inScope = (tx: Transaction, scopeId: UUID | 'all') => scopeId === 'all' || tx.scope_id === scopeId;

export function ym(date: ISODate): string {
  return date.slice(0, 7);
}

export function monthsBetween(fromYm: string, toYm: string): string[] {
  const out: string[] = [];
  let [y, m] = fromYm.split('-').map(Number) as [number, number];
  const [ty, tm] = toYm.split('-').map(Number) as [number, number];
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

export interface MonthPoint {
  month: string;
  income: Cents;
  expense: Cents;
  savings: Cents;
}

/** Ingresos, gastos y ahorro por mes. */
export function monthlySeries(txs: readonly Transaction[], months: readonly string[], o: ReportOptions): MonthPoint[] {
  const idx = new Map(months.map((m, i) => [m, i]));
  const pts = months.map((month) => ({ month, income: 0, expense: 0, savings: 0 }));
  for (const tx of txs) {
    if (!isFlow(tx) || !inScope(tx, o.scopeId)) continue;
    const i = idx.get(ym(effectiveDate(tx, o.mode, o.payDate)));
    if (i === undefined) continue;
    const p = pts[i]!;
    const v = txAmountIn(tx, o.currency);
    if (tx.type === 'income') p.income += v;
    else p.expense += v;
  }
  for (const p of pts) {
    assertCents(p.income);
    assertCents(p.expense);
    p.savings = p.income - p.expense;
  }
  return pts;
}

/** Totales de un rango de fechas (inclusive). */
export function rangeTotals(
  txs: readonly Transaction[],
  from: ISODate,
  to: ISODate,
  o: ReportOptions,
): { income: Cents; expense: Cents; result: Cents } {
  let income = 0;
  let expense = 0;
  for (const tx of txs) {
    if (!isFlow(tx) || !inScope(tx, o.scopeId)) continue;
    const d = effectiveDate(tx, o.mode, o.payDate);
    if (d < from || d > to) continue;
    const v = txAmountIn(tx, o.currency);
    if (tx.type === 'income') income += v;
    else expense += v;
  }
  return { income: assertCents(income), expense: assertCents(expense), result: assertCents(income - expense) };
}

export interface CategorySlice {
  categoryId: UUID | null; // null = sin categoría
  total: Cents;
  children: { categoryId: UUID; total: Cents }[];
  txs: Transaction[];
}

/**
 * Gastos (o ingresos) por categoría principal, con desglose por subcategoría y los movimientos
 * (para el drill-down). Ordenado de mayor a menor.
 */
export function categoryBreakdown(
  txs: readonly Transaction[],
  categories: readonly Category[],
  from: ISODate,
  to: ISODate,
  type: 'expense' | 'income',
  o: ReportOptions,
): CategorySlice[] {
  const parentOf = new Map(categories.map((c) => [c.id, c.parent_id]));
  const slices = new Map<string, CategorySlice & { childMap: Map<UUID, Cents> }>();
  for (const tx of txs) {
    if (!isFlow(tx) || tx.type !== type || !inScope(tx, o.scopeId)) continue;
    const d = effectiveDate(tx, o.mode, o.payDate);
    if (d < from || d > to) continue;
    const cid = tx.category_id;
    const top = cid ? (parentOf.get(cid) ?? cid) : null;
    const key = top ?? '∅';
    let s = slices.get(key);
    if (!s) {
      s = { categoryId: top, total: 0, children: [], txs: [], childMap: new Map() };
      slices.set(key, s);
    }
    const v = txAmountIn(tx, o.currency);
    s.total += v;
    s.txs.push(tx);
    if (cid && cid !== top) s.childMap.set(cid, (s.childMap.get(cid) ?? 0) + v);
  }
  return [...slices.values()]
    .map(({ childMap, ...s }) => ({
      ...s,
      total: assertCents(s.total),
      children: [...childMap.entries()].map(([categoryId, total]) => ({ categoryId, total })).sort((a, b) => b.total - a.total),
      txs: s.txs.sort((a, b) => b.date.localeCompare(a.date)),
    }))
    .sort((a, b) => b.total - a.total);
}

/** Promedio entero (redondeado) de los últimos `n` meses de la serie. */
export function averageOf(points: readonly MonthPoint[], n: number, key: 'income' | 'expense' | 'savings'): Cents {
  const last = points.slice(-n);
  if (last.length === 0) return 0;
  const total = last.reduce((a, p) => a + p[key], 0);
  return Math.round(total / last.length);
}

/** Tasa de ahorro en % entero (null si no hubo ingresos). */
export function savingsRate(income: Cents, expense: Cents): number | null {
  if (income <= 0) return null;
  return Math.round(((income - expense) * 100) / income);
}

export interface ProjectionInput {
  months: string[]; // meses futuros a proyectar
  /** Cuotas ya comprometidas por mes (en la moneda del reporte). */
  installmentsByMonth: ReadonlyMap<string, Cents>;
  /** Gastos recurrentes esperados por mes. */
  recurringExpenseByMonth: ReadonlyMap<string, Cents>;
  /** Ingresos recurrentes esperados por mes. */
  recurringIncomeByMonth: ReadonlyMap<string, Cents>;
  /** Promedio mensual de gasto "variable" (no recurrente, sin cuotas) de los últimos meses. */
  avgVariableExpense: Cents;
  /** Promedio mensual de ingresos NO recurrentes. */
  avgVariableIncome: Cents;
}

export interface ProjectionPoint {
  month: string;
  installments: Cents;
  recurring: Cents;
  variable: Cents;
  expense: Cents;
  income: Cents;
  net: Cents;
  savingsRate: number | null;
}

/** Flujo proyectado: cuotas comprometidas + recurrentes + promedio variable. */
export function projectCashflow(i: ProjectionInput): ProjectionPoint[] {
  return i.months.map((month) => {
    const installments = i.installmentsByMonth.get(month) ?? 0;
    const recurring = i.recurringExpenseByMonth.get(month) ?? 0;
    const variable = i.avgVariableExpense;
    const expense = installments + recurring + variable;
    const income = (i.recurringIncomeByMonth.get(month) ?? 0) + i.avgVariableIncome;
    return { month, installments, recurring, variable, expense, income, net: income - expense, savingsRate: savingsRate(income, expense) };
  });
}

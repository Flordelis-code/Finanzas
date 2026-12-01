import { convert } from './fx';
import { assertCents, type Cents } from './money';
import type { Currency, Transaction, UUID } from './types';

/**
 * Resultados (ingresos − gastos). Las transferencias y los ajustes NUNCA cuentan.
 * Los movimientos en otra moneda se convierten con SU cotización histórica (`fx_rate`).
 */
export interface PeriodResult {
  income: Cents;
  expense: Cents;
  result: Cents;
}

export const isResultTx = (tx: Transaction): boolean =>
  !tx.deleted_at && (tx.type === 'income' || tx.type === 'expense');

/** Monto del movimiento expresado en `to`, usando su cotización histórica. */
export function txAmountIn(tx: Transaction, to: Currency): Cents {
  if (tx.currency === to) return tx.amount;
  if (!tx.fx_rate) return 0; // sin cotización conocida: no se puede convertir
  return convert(tx.amount, tx.currency, to, tx.fx_rate);
}

export interface ResultFilter {
  from: string; // 'YYYY-MM-DD' inclusive
  to: string; // inclusive
  scopeId?: UUID | 'all';
}

export function periodResult(txs: readonly Transaction[], f: ResultFilter, currency: Currency): PeriodResult {
  let income = 0;
  let expense = 0;
  for (const tx of txs) {
    if (!isResultTx(tx)) continue;
    if (tx.date < f.from || tx.date > f.to) continue;
    if (f.scopeId && f.scopeId !== 'all' && tx.scope_id !== f.scopeId) continue;
    const v = txAmountIn(tx, currency);
    if (tx.type === 'income') income += v;
    else expense += v;
  }
  return { income: assertCents(income), expense: assertCents(expense), result: assertCents(income - expense) };
}

/** Variación porcentual entera (redondeada) entre dos valores; null si la base es 0. */
export function pctChange(current: Cents, previous: Cents): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) * 100) / Math.abs(previous));
}

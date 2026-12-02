import { assertCents, type Cents } from './money';

/**
 * Objetivos de ahorro. El progreso es un STOCK: la suma de las cuentas vinculadas,
 * valuada en la moneda del objetivo con la cotización actual.
 */

export const EMERGENCY_MONTHS = 6;

/** Fondo de emergencia: 6 × gasto mensual promedio (ámbito Personal, últimos 6 meses). */
export function emergencyTarget(avgMonthlyExpense: Cents): Cents {
  return assertCents(Math.max(0, avgMonthlyExpense) * EMERGENCY_MONTHS);
}

/** Meses de gastos cubiertos, con un decimal (número, no dinero). null si no hay gasto promedio. */
export function monthsCovered(balance: Cents, avgMonthlyExpense: Cents): number | null {
  if (avgMonthlyExpense <= 0) return null;
  return Math.max(0, Math.floor((balance * 10) / avgMonthlyExpense) / 10);
}

export function goalPct(current: Cents, target: Cents): number {
  if (target <= 0) return current > 0 ? 100 : 0;
  return Math.max(0, Math.floor((current * 100) / target));
}

/** Meses calendario que faltan hasta la fecha objetivo (mínimo 1 si todavía no llegó). */
export function monthsUntil(today: string, targetDate: string): number {
  const [y1, m1, d1] = today.split('-').map(Number) as [number, number, number];
  const [y2, m2, d2] = targetDate.split('-').map(Number) as [number, number, number];
  let months = (y2 - y1) * 12 + (m2 - m1);
  if (d2 < d1) months -= 1;
  return targetDate <= today ? 0 : Math.max(1, months);
}

/** Cuánto ahorrar por mes para llegar a tiempo (redondeado hacia arriba al centavo). */
export function monthlyNeeded(current: Cents, target: Cents, today: string, targetDate: string | null): Cents | null {
  const remaining = target - current;
  if (remaining <= 0) return 0;
  if (!targetDate) return null;
  const months = monthsUntil(today, targetDate);
  if (months === 0) return remaining;
  // Techo exacto con BigInt: (remaining + months − 1) / months
  const m = BigInt(months);
  return assertCents(Number((BigInt(remaining) + m - 1n) / m));
}

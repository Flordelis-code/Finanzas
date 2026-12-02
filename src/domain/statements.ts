import { assertCents, splitEven, type Cents } from './money';
import type { Currency, ISODate, Transaction } from './types';

/**
 * Resúmenes de tarjeta.
 * Un resumen se identifica por su período 'YYYY-MM' = mes en que CIERRA.
 * - Cierre: `closing_day` de ese mes (si el mes es más corto, el último día), salvo que el
 *   resumen tenga una fecha de cierre cargada a mano (los bancos la mueven mes a mes).
 * - Vencimiento: el primer `due_day` posterior al cierre.
 * - Un consumo cae en el primer resumen cuyo cierre es >= la fecha del consumo
 *   (comprar el MISMO día del cierre entra en ese resumen).
 * - La cuota k de una compra cae k−1 resúmenes después del de la compra.
 */

export type Period = string; // 'YYYY-MM'

export interface StatementDates {
  close_date: ISODate;
  due_date: ISODate;
}

/** Fechas cargadas a mano por período. */
export type StatementOverrides = ReadonlyMap<Period, Partial<StatementDates>>;

const pad = (n: number) => String(n).padStart(2, '0');
const dim = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

export function addPeriods(p: Period, n: number): Period {
  const [y, m] = p.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

export function dayInMonth(p: Period, day: number): ISODate {
  const [y, m] = p.split('-').map(Number) as [number, number];
  return `${p}-${pad(Math.min(day, dim(y, m)))}`;
}

/** Fecha de cierre del período (con override si existe). */
export function closeDateOf(p: Period, closingDay: number, overrides?: StatementOverrides): ISODate {
  return overrides?.get(p)?.close_date ?? dayInMonth(p, closingDay);
}

/** Primer `dueDay` estrictamente posterior al cierre. */
export function dueDateAfter(close: ISODate, dueDay: number): ISODate {
  const p = close.slice(0, 7);
  const same = dayInMonth(p, dueDay);
  return same > close ? same : dayInMonth(addPeriods(p, 1), dueDay);
}

export function statementDates(
  p: Period,
  closingDay: number,
  dueDay: number,
  overrides?: StatementOverrides,
): StatementDates {
  const close = closeDateOf(p, closingDay, overrides);
  return { close_date: close, due_date: overrides?.get(p)?.due_date ?? dueDateAfter(close, dueDay) };
}

/** Período del resumen en el que cae un consumo de la fecha `date`. */
export function periodFor(date: ISODate, closingDay: number, overrides?: StatementOverrides): Period {
  let p: Period = date.slice(0, 7);
  // Un override puede correr el cierre del mes anterior hacia adelante (o el de este hacia atrás).
  for (let i = 0; i < 3 && date <= closeDateOf(addPeriods(p, -1), closingDay, overrides); i++) p = addPeriods(p, -1);
  for (let i = 0; i < 3 && date > closeDateOf(p, closingDay, overrides); i++) p = addPeriods(p, 1);
  return p;
}

export interface InstallmentLine {
  number: number; // 1..n
  amount: Cents;
  period: Period;
}

/** Reparte una compra en cuotas y asigna cada una a su resumen. El resto de centavos va a la cuota 1. */
export function planInstallments(
  total: Cents,
  n: number,
  purchaseDate: ISODate,
  closingDay: number,
  overrides?: StatementOverrides,
): InstallmentLine[] {
  const first = periodFor(purchaseDate, closingDay, overrides);
  return splitEven(total, n).map((amount, i) => ({ number: i + 1, amount, period: addPeriods(first, i) }));
}

/**
 * Total de un resumen por moneda: consumos suman, devoluciones (ingresos en la tarjeta) restan.
 * Los pagos (transferencias hacia la tarjeta) NO se descuentan acá: se muestran aparte.
 */
export function statementTotal(items: readonly Transaction[]): Record<Currency, Cents> {
  const t: Record<Currency, Cents> = { ARS: 0, USD: 0 };
  for (const tx of items) {
    if (tx.deleted_at) continue;
    if (tx.type === 'expense') t[tx.currency] = assertCents(t[tx.currency] + tx.amount);
    else if (tx.type === 'income') t[tx.currency] = assertCents(t[tx.currency] - tx.amount);
  }
  return t;
}

/** ¿Es un consumo/devolución que va en el resumen de la tarjeta? */
export const isCardCharge = (tx: Transaction, cardId: string): boolean =>
  !tx.deleted_at && tx.account_id === cardId && (tx.type === 'expense' || tx.type === 'income');

export type PaymentStatus = 'unpaid' | 'partial' | 'paid';

/**
 * Estado de pago de un resumen. Pagado = cubre el total en ambas monedas (o se marcó a mano).
 * Parcial = se pagó algo pero falta. `remaining` nunca es negativo.
 */
export function paymentStatus(
  total: Record<Currency, Cents>,
  paid: Record<Currency, Cents>,
  markedPaid: boolean,
): { status: PaymentStatus; remaining: Record<Currency, Cents> } {
  const remaining = { ARS: Math.max(0, total.ARS - paid.ARS), USD: Math.max(0, total.USD - paid.USD) };
  if (markedPaid) return { status: 'paid', remaining: { ARS: 0, USD: 0 } };
  const owes = total.ARS > 0 || total.USD > 0;
  if (owes && remaining.ARS === 0 && remaining.USD === 0) return { status: 'paid', remaining };
  if (paid.ARS > 0 || paid.USD > 0) return { status: 'partial', remaining };
  return { status: 'unpaid', remaining };
}

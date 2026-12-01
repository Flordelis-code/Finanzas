import type { ISODate, RecurringRule } from './types';

/**
 * Recurrentes: cálculo puro de fechas de ocurrencia.
 * - monthly: día `day` de cada mes; si el mes es más corto, cae el último día (31 → 28/29/30).
 * - weekly: `day` = día de la semana ISO (1 = lunes … 7 = domingo).
 * - yearly: `day` del mes `month`; 29/2 en años no bisiestos → 28/2.
 * Todas las fechas son 'YYYY-MM-DD' y se calculan en UTC para evitar problemas de horario.
 */

const pad = (n: number) => String(n).padStart(2, '0');
const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m: 1–12
const toDate = (s: ISODate) => new Date(`${s}T00:00:00Z`);
const fmt = (d: Date) => d.toISOString().slice(0, 10);

function monthlyDate(y: number, m: number, day: number): ISODate {
  return `${y}-${pad(m)}-${pad(Math.min(day, daysInMonth(y, m)))}`;
}

/** Ocurrencias de la regla en [from, to] (ambas inclusive), respetando start/end de la regla. */
export function occurrencesBetween(
  rule: Pick<RecurringRule, 'frequency' | 'day' | 'month' | 'start_date' | 'end_date'>,
  from: ISODate,
  to: ISODate,
): ISODate[] {
  const lo = from > rule.start_date ? from : rule.start_date;
  const hi = rule.end_date && rule.end_date < to ? rule.end_date : to;
  if (lo > hi) return [];
  const out: ISODate[] = [];
  const start = toDate(lo);

  if (rule.frequency === 'weekly') {
    const isoDow = ((start.getUTCDay() + 6) % 7) + 1; // 1 = lunes
    const delta = (rule.day - isoDow + 7) % 7;
    const d = new Date(start);
    d.setUTCDate(d.getUTCDate() + delta);
    while (fmt(d) <= hi) {
      out.push(fmt(d));
      d.setUTCDate(d.getUTCDate() + 7);
    }
    return out;
  }

  let y = start.getUTCFullYear();
  if (rule.frequency === 'monthly') {
    let m = start.getUTCMonth() + 1;
    for (;;) {
      const date = monthlyDate(y, m, rule.day);
      if (date > hi) break;
      if (date >= lo) out.push(date);
      m++;
      if (m > 12) {
        m = 1;
        y++;
      }
    }
    return out;
  }

  // yearly
  const month = rule.month ?? 1;
  for (;;) {
    const date = monthlyDate(y, month, rule.day);
    if (date > hi) break;
    if (date >= lo) out.push(date);
    y++;
  }
  return out;
}

/** Próxima ocurrencia en o después de `from` (busca hasta 2 años). */
export function nextOccurrence(
  rule: Pick<RecurringRule, 'frequency' | 'day' | 'month' | 'start_date' | 'end_date'>,
  from: ISODate,
): ISODate | null {
  const to = fmt(new Date(Date.UTC(Number(from.slice(0, 4)) + 2, Number(from.slice(5, 7)) - 1, 28)));
  return occurrencesBetween(rule, from, to)[0] ?? null;
}

/** Ventana máxima hacia atrás para ponerse al día (si la app no se abrió en meses). */
export const CATCH_UP_DAYS = 400;

/**
 * Ocurrencias vencidas (≤ hoy) que todavía no se registraron ni se omitieron.
 * `existing` = fechas que ya tienen movimiento (vivo o borrado: si lo borraste, no se regenera).
 */
export function dueOccurrences(
  rule: RecurringRule,
  today: ISODate,
  existing: ReadonlySet<ISODate>,
): ISODate[] {
  if (!rule.active || rule.deleted_at) return [];
  const back = toDate(today);
  back.setUTCDate(back.getUTCDate() - CATCH_UP_DAYS);
  const from = fmt(back);
  const skipped = new Set(rule.skipped_dates);
  return occurrencesBetween(rule, from, today).filter((d) => !existing.has(d) && !skipped.has(d));
}

export const FREQ_LABEL = { monthly: 'Mensual', weekly: 'Semanal', yearly: 'Anual' } as const;
const WEEKDAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export function describeRule(rule: Pick<RecurringRule, 'frequency' | 'day' | 'month'>): string {
  if (rule.frequency === 'weekly') return `Todos los ${WEEKDAYS[rule.day - 1] ?? ''}`;
  if (rule.frequency === 'monthly') return `Todos los meses, el día ${rule.day}`;
  return `Cada año, el ${rule.day} de ${MONTHS[(rule.month ?? 1) - 1] ?? ''}`;
}

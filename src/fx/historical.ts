import { db } from '@/data/db';
import { parseDecimalString } from '@/domain/money';
import { rateOnOrBefore } from '@/domain/csvImport';
import type { FxRate, FxType } from '@/domain/types';
import { getQuote } from './quotes';

/**
 * Cotizaciones históricas diarias (argentinadatos.com) para importar movimientos viejos
 * con la cotización de SU fecha. Se cachean en el dispositivo un día.
 */
const CASA: Record<Exclude<FxType, 'manual'>, string> = { oficial: 'oficial', mep: 'bolsa', blue: 'blue', tarjeta: 'tarjeta' };
const TTL_MS = 24 * 60 * 60 * 1000;

export interface HistPoint {
  date: string;
  sell: number;
}

export async function getHistoricalRates(type: Exclude<FxType, 'manual'>): Promise<HistPoint[] | null> {
  const key = `hist_rates_${type}`;
  const cached = (await db.kv.get(key))?.value as { at: number; series: HistPoint[] } | undefined;
  if (cached && Date.now() - cached.at < TTL_MS) return cached.series;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return cached?.series ?? null;
  try {
    const res = await fetch(`https://api.argentinadatos.com/v1/cotizaciones/dolares/${CASA[type]}`);
    if (!res.ok) return cached?.series ?? null;
    const raw = (await res.json()) as { venta: number | null; fecha: string }[];
    const series = raw
      .filter((r) => r.venta != null && /^\d{4}-\d{2}-\d{2}$/.test(r.fecha))
      .map((r) => ({ date: r.fecha, sell: parseDecimalString(r.venta!) }))
      .sort((a, b) => a.date.localeCompare(b.date));
    await db.kv.put({ key, value: { at: Date.now(), series } });
    return series;
  } catch {
    return cached?.series ?? null;
  }
}

/**
 * Cotización para un movimiento de fecha `date`: si es de hoy (o futura), la actual;
 * si es de un día anterior, la histórica de ese día (o la anterior más cercana).
 * Sin conexión y sin histórico guardado, cae a la actual.
 */
export async function rateForDate(
  type: Exclude<FxType, 'manual'>,
  date: string,
  today: string,
): Promise<{ fx_rate: FxRate; fx_type: FxType; historical: boolean }> {
  if (date < today) {
    const series = await getHistoricalRates(type);
    const r = series ? rateOnOrBefore(series, date) : null;
    if (r) return { fx_rate: r, fx_type: type, historical: true };
  }
  const q = await getQuote(type);
  return { fx_rate: q?.sell ?? 0, fx_type: type, historical: false };
}

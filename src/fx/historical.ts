import { db } from '@/data/db';
import { parseDecimalString } from '@/domain/money';
import type { FxType } from '@/domain/types';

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

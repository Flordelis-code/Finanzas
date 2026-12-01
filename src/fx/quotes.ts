import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/data/db';
import { parseDecimalString } from '@/domain/money';
import type { FxQuote, FxRate, FxType } from '@/domain/types';

/**
 * Cotizaciones desde dolarapi.com, cacheadas en Dexie. Sin conexión se usa la última conocida.
 * Guardamos el valor VENTA como fx_rate de cada movimiento.
 */
const URL = 'https://dolarapi.com/v1/dolares';
const CASA_TO_TYPE: Record<string, Exclude<FxType, 'manual'>> = {
  oficial: 'oficial',
  bolsa: 'mep',
  blue: 'blue',
  tarjeta: 'tarjeta',
};
const MIN_REFRESH_MS = 15 * 60 * 1000;

interface DolarApiItem {
  casa: string;
  compra: number | null;
  venta: number | null;
  fechaActualizacion: string;
}

export function parseDolarApi(items: DolarApiItem[], fetchedAt: string): FxQuote[] {
  const out: FxQuote[] = [];
  for (const it of items) {
    const type = CASA_TO_TYPE[it.casa];
    if (!type || it.venta == null) continue;
    out.push({
      type,
      buy: it.compra != null ? parseDecimalString(it.compra) : parseDecimalString(it.venta),
      sell: parseDecimalString(it.venta),
      source_updated_at: it.fechaActualizacion,
      fetched_at: fetchedAt,
    });
  }
  return out;
}

let inflight: Promise<void> | null = null;

/** Actualiza el caché si pasó un rato. Nunca tira error: sin red, queda lo último. */
export function refreshQuotes(force = false): Promise<void> {
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      if (!force) {
        const any = await db.fx_quotes.toCollection().first();
        if (any && Date.now() - Date.parse(any.fetched_at) < MIN_REFRESH_MS) return;
      }
      if (!navigator.onLine) return;
      const res = await fetch(URL, { cache: 'no-store' });
      if (!res.ok) return;
      const quotes = parseDolarApi((await res.json()) as DolarApiItem[], new Date().toISOString());
      if (quotes.length) await db.fx_quotes.bulkPut(quotes);
    } catch {
      /* sin conexión o API caída: seguimos con el caché */
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

export async function getQuote(type: Exclude<FxType, 'manual'>): Promise<FxQuote | undefined> {
  return db.fx_quotes.get(type);
}

/** Cotización a guardar en un movimiento nuevo. 0 = desconocida (sin datos todavía). */
export async function currentRate(type: Exclude<FxType, 'manual'>): Promise<{ fx_rate: FxRate; fx_type: FxType }> {
  const q = await getQuote(type);
  return q ? { fx_rate: q.sell, fx_type: type } : { fx_rate: 0, fx_type: type };
}

export function useQuotes(): FxQuote[] {
  return useLiveQuery(() => db.fx_quotes.toArray(), []) ?? [];
}

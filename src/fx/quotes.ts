import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/data/db';
import { useSettings } from '@/data/hooks';
import { putRows } from '@/data/write';
import { parseDecimalString } from '@/domain/money';
import type { FxQuote, FxRate, FxType, Transaction } from '@/domain/types';

/**
 * Cotizaciones desde dolarapi.com, cacheadas en Dexie. Sin conexión se usa la última conocida,
 * y siempre se puede cargar una a mano. Guardamos el valor VENTA como fx_rate de cada movimiento.
 */
const URL = 'https://dolarapi.com/v1/dolares';
export type QuoteType = Exclude<FxType, 'manual'>;
export const QUOTE_TYPES: QuoteType[] = ['oficial', 'mep', 'blue', 'tarjeta'];
export const FX_LABEL: Record<FxType, string> = {
  oficial: 'Oficial',
  mep: 'MEP',
  blue: 'Blue',
  tarjeta: 'Tarjeta',
  manual: 'Manual',
};
const CASA_TO_TYPE: Record<string, QuoteType> = {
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

let inflight: Promise<boolean> | null = null;

/** Actualiza el caché si pasó un rato. Nunca tira error. Devuelve true si trajo datos nuevos. */
export function refreshQuotes(force = false): Promise<boolean> {
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      if (!force) {
        const any = await db.fx_quotes.toCollection().first();
        if (any && !any.manual && Date.now() - Date.parse(any.fetched_at) < MIN_REFRESH_MS) return false;
      }
      if (!navigator.onLine) return false;
      const res = await fetch(URL, { cache: 'no-store' });
      if (!res.ok) return false;
      const quotes = parseDolarApi((await res.json()) as DolarApiItem[], new Date().toISOString());
      if (!quotes.length) return false;
      await db.fx_quotes.bulkPut(quotes);
      await backfillMissingRates();
      return true;
    } catch {
      return false; // sin conexión o API caída: seguimos con el caché
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

/** Carga manual de una cotización (p. ej. sin conexión). Se reemplaza en la próxima actualización. */
export async function setManualQuote(type: QuoteType, sell: FxRate): Promise<void> {
  const now = new Date().toISOString();
  await db.fx_quotes.put({ type, buy: sell, sell, source_updated_at: now, fetched_at: now, manual: true });
  await backfillMissingRates();
}

/**
 * Movimientos guardados sin cotización (fx_rate = 0: se cargaron sin conexión antes de tener
 * ninguna cotización en caché) reciben la primera cotización disponible de su tipo.
 */
export async function backfillMissingRates(): Promise<number> {
  const missing = (await db.transactions.toArray()).filter((t) => !t.deleted_at && !t.fx_rate);
  if (!missing.length) return 0;
  const quotes = new Map((await db.fx_quotes.toArray()).map((q) => [q.type, q]));
  const fixed: Transaction[] = [];
  for (const t of missing) {
    const q = quotes.get(t.fx_type === 'manual' ? 'mep' : t.fx_type) ?? quotes.get('mep');
    if (q) fixed.push({ ...t, fx_rate: q.sell, fx_type: q.type });
  }
  await putRows('transactions', fixed);
  return fixed.length;
}

export async function getQuote(type: QuoteType): Promise<FxQuote | undefined> {
  return db.fx_quotes.get(type);
}

/** Cotización a guardar en un movimiento nuevo. 0 = desconocida (sin datos todavía). */
export async function currentRate(type: QuoteType): Promise<{ fx_rate: FxRate; fx_type: FxType }> {
  const q = await getQuote(type);
  return q ? { fx_rate: q.sell, fx_type: type } : { fx_rate: 0, fx_type: type };
}

export function useQuotes(): FxQuote[] {
  return useLiveQuery(() => db.fx_quotes.toArray(), []) ?? [];
}

/** Cotización por defecto (según configuración) para valuar saldos y mostrar conversiones. */
export function useDefaultQuote(): { type: QuoteType; quote: FxQuote | undefined } {
  const settings = useSettings();
  const type = settings?.default_fx_type ?? 'mep';
  const quote = useLiveQuery(() => db.fx_quotes.get(type), [type]);
  return { type, quote };
}

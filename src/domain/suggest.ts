import type { Transaction, UUID } from './types';

/** Normaliza texto: minúsculas, sin tildes, sin signos. */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9#\s]/g, ' ')
    .trim();
}

const STOPWORDS = new Set(['de', 'la', 'el', 'en', 'y', 'a', 'con', 'para', 'por', 'los', 'las', 'del', 'un', 'una']);

export function words(note: string): string[] {
  return normalize(note)
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !w.startsWith('#') && !STOPWORDS.has(w));
}

/** Extrae tags escritos como #palabra en la nota. */
export function extractTags(note: string): string[] {
  const out = new Set<string>();
  for (const m of note.matchAll(/#([\p{L}\p{N}_-]+)/gu)) {
    if (m[1]) out.add(m[1].toLowerCase());
  }
  return [...out];
}

/**
 * Orden de categorías por frecuencia de uso, con desempate por uso más reciente.
 * Devuelve un mapa id → puntaje (mayor = más arriba).
 */
export function categoryFrequency(txs: readonly Transaction[], today: string, windowDays = 180): Map<UUID, number> {
  const freq = new Map<UUID, number>();
  const cutoff = shiftDate(today, -windowDays);
  for (const tx of txs) {
    if (tx.deleted_at || !tx.category_id || tx.date < cutoff) continue;
    // Más peso a lo reciente: 1 + bonus lineal en los últimos 30 días.
    const recent = tx.date >= shiftDate(today, -30) ? 0.5 : 0;
    freq.set(tx.category_id, (freq.get(tx.category_id) ?? 0) + 1 + recent);
  }
  return freq;
}

/**
 * Sugerencia de categoría a partir de la nota: para cada palabra, qué categoría se usó
 * más con notas que la contenían. Devuelve la de mayor puntaje o null.
 */
export function suggestCategory(note: string, history: readonly Transaction[], type: Transaction['type']): UUID | null {
  const target = words(note);
  if (target.length === 0) return null;
  const score = new Map<UUID, number>();
  for (const tx of history) {
    if (tx.deleted_at || !tx.category_id || tx.type !== type || !tx.note) continue;
    const ws = new Set(words(tx.note));
    for (const w of target) {
      // coincidencia exacta o por prefijo ("naft" → "nafta")
      for (const hw of ws) {
        if (hw === w) score.set(tx.category_id, (score.get(tx.category_id) ?? 0) + 2);
        else if (w.length >= 4 && hw.startsWith(w)) score.set(tx.category_id, (score.get(tx.category_id) ?? 0) + 1);
      }
    }
  }
  let best: UUID | null = null;
  let bestScore = 0;
  for (const [id, s] of score) {
    if (s > bestScore) {
      best = id;
      bestScore = s;
    }
  }
  return best;
}

/** Suma días a una fecha 'YYYY-MM-DD' (UTC, sin problemas de horario de verano). */
export function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

import type { Cents } from './money';
import { normalize } from './suggest';
import type { Account, Category, Currency, Transaction, TxType, UUID } from './types';

/**
 * Importación de históricos desde CSV (Excel, Google Sheets, otras apps).
 * Funciones puras: parseo tolerante + mapeo de columnas a borradores de movimientos.
 */

/** Parser de CSV con comillas. Detecta el separador (; , o tab) en la primera línea. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] ?? '';
  const counts = { ';': 0, ',': 0, '\t': 0 } as Record<string, number>;
  let inQ = false;
  for (const ch of firstLine) {
    if (ch === '"') inQ = !inQ;
    else if (!inQ && ch in counts) counts[ch]!++;
  }
  const sep = (Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[1] ?? 0) > 0 ? Object.entries(counts).sort((a, b) => b[1] - a[1])[0]![0] : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      cell = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows.map((r) => r.map((c) => c.trim()));
}

/** Fechas: 31/12/2026, 31-12-26, 2026-12-31, 31.12.2026. Devuelve 'YYYY-MM-DD' o null. */
export function parseDateFlexible(s: string): string | null {
  const t = s.trim().slice(0, 10);
  let y: number, m: number, d: number;
  let mt = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (mt) {
    y = Number(mt[1]);
    m = Number(mt[2]);
    d = Number(mt[3]);
  } else {
    mt = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(s.trim().split(' ')[0] ?? '');
    if (!mt) return null;
    d = Number(mt[1]);
    m = Number(mt[2]);
    y = Number(mt[3]);
    if (y < 100) y += 2000;
  }
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return dt.toISOString().slice(0, 10);
}

/**
 * Montos en cualquier formato habitual, sin float:
 * "$ 1.234,56", "-1234,5", "1234.56", "1,234.56", "US$ 10", "(500,00)" (negativo contable).
 * Con un solo separador, si le siguen exactamente 3 dígitos se toma como separador de miles.
 */
export function parseAmountFlexible(raw: string): Cents | null {
  let s = raw.replace(/US\$|U\$S|USD|ARS|\$|\s/gi, '');
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) {
    neg = true;
    s = s.slice(1, -1);
  }
  if (s.startsWith('-')) {
    neg = !neg;
    s = s.slice(1);
  } else if (s.endsWith('-')) {
    neg = !neg;
    s = s.slice(0, -1);
  }
  if (!/^[\d.,]+$/.test(s)) return null;
  const lastDot = s.lastIndexOf('.');
  const lastComma = s.lastIndexOf(',');
  let intPart: string;
  let decPart = '';
  if (lastDot >= 0 && lastComma >= 0) {
    const decSep = lastDot > lastComma ? '.' : ',';
    const idx = Math.max(lastDot, lastComma);
    intPart = s.slice(0, idx).replace(/[.,]/g, '');
    decPart = s.slice(idx + 1);
    if (decSep === '.' && s.slice(idx + 1).includes(',')) return null;
  } else if (lastDot >= 0 || lastComma >= 0) {
    const sep = lastDot >= 0 ? '.' : ',';
    const parts = s.split(sep);
    const last = parts[parts.length - 1]!;
    if (parts.length > 2 || last.length === 3) {
      // separador de miles
      if (!parts.slice(1).every((p) => p.length === 3)) return null;
      intPart = parts.join('');
    } else {
      intPart = parts.slice(0, -1).join('');
      decPart = last;
    }
  } else intPart = s;
  if (decPart.length > 2) return null;
  if (!/^\d*$/.test(intPart) || !/^\d*$/.test(decPart) || (intPart === '' && decPart === '')) return null;
  const cents = BigInt(intPart || '0') * 100n + BigInt((decPart + '00').slice(0, 2));
  const n = Number(neg ? -cents : cents);
  return Number.isSafeInteger(n) ? n : null;
}

export type ColumnKey = 'date' | 'amount' | 'type' | 'category' | 'subcategory' | 'account' | 'note' | 'currency' | 'rate';

export type Mapping = Partial<Record<ColumnKey, number>>;

const GUESS: Record<ColumnKey, string[]> = {
  date: ['fecha', 'date', 'dia'],
  amount: ['monto', 'importe', 'amount', 'valor', 'total'],
  type: ['tipo', 'type'],
  category: ['categoria', 'category', 'rubro'],
  subcategory: ['subcategoria', 'subcategory'],
  account: ['cuenta', 'account', 'medio de pago', 'medio'],
  note: ['nota', 'descripcion', 'detalle', 'concepto', 'note', 'description'],
  currency: ['moneda', 'currency'],
  rate: ['cotizacion', 'tipo de cambio', 'rate'],
};

/** Adivina qué columna es cada cosa por el encabezado. */
export function guessMapping(header: readonly string[]): Mapping {
  const m: Mapping = {};
  const norm = header.map((h) => normalize(h));
  for (const key of Object.keys(GUESS) as ColumnKey[]) {
    const i = norm.findIndex((h, idx) => GUESS[key].some((g) => h === g) && !Object.values(m).includes(idx));
    if (i >= 0) m[key] = i;
  }
  for (const key of Object.keys(GUESS) as ColumnKey[]) {
    if (m[key] !== undefined) continue;
    const i = norm.findIndex((h, idx) => GUESS[key].some((g) => h.startsWith(g)) && !Object.values(m).includes(idx));
    if (i >= 0) m[key] = i;
  }
  return m;
}

export interface ImportOptions {
  mapping: Mapping;
  hasHeader: boolean;
  /** Sin columna "tipo": negativos = gasto y positivos = ingreso, o todo es gasto. */
  signMode: 'sign' | 'all-expense';
  defaultAccountId: UUID;
  defaultExpenseCategoryId: UUID;
  defaultIncomeCategoryId: UUID;
}

export interface ImportDraft {
  row: number; // número de fila del archivo (1 = primera)
  type: Extract<TxType, 'expense' | 'income'>;
  date: string;
  amount: Cents;
  currency: Currency;
  account_id: UUID;
  category_id: UUID;
  scope_id: UUID;
  note: string;
  rate: number | null; // cotización del archivo (centavos ARS por USD) o null
  categoryGuessed: boolean;
  duplicate: boolean;
}

export interface ImportResult {
  drafts: ImportDraft[];
  errors: { row: number; message: string }[];
  skipped: { row: number; reason: string }[];
}

const TYPE_WORDS: Record<string, 'expense' | 'income' | 'transfer' | 'adjustment'> = {
  gasto: 'expense', egreso: 'expense', expense: 'expense', debito: 'expense', salida: 'expense',
  ingreso: 'income', income: 'income', credito: 'income', entrada: 'income',
  transferencia: 'transfer', transfer: 'transfer', ajuste: 'adjustment', adjustment: 'adjustment',
};

/** Clave para detectar duplicados (re-importar el mismo archivo no duplica). */
export function dupKey(t: Pick<Transaction, 'date' | 'amount' | 'account_id' | 'note' | 'type'>): string {
  return `${t.date}|${t.type}|${t.amount}|${t.account_id}|${normalize(t.note)}`;
}

export function mapRows(
  rows: readonly string[][],
  o: ImportOptions,
  ctx: { accounts: readonly Account[]; categories: readonly Category[]; existing: readonly Transaction[] },
): ImportResult {
  const res: ImportResult = { drafts: [], errors: [], skipped: [] };
  const { mapping: m } = o;
  if (m.date === undefined || m.amount === undefined) {
    res.errors.push({ row: 0, message: 'Elegí al menos las columnas de fecha y monto.' });
    return res;
  }
  const accByName = new Map(ctx.accounts.map((a) => [normalize(a.name), a]));
  const catsByName = new Map<string, Category[]>();
  for (const c of ctx.categories) {
    const k = normalize(c.name);
    catsByName.set(k, [...(catsByName.get(k) ?? []), c]);
  }
  const catById = new Map(ctx.categories.map((c) => [c.id, c]));
  const existing = new Set(ctx.existing.filter((t) => !t.deleted_at).map(dupKey));
  const seen = new Set<string>();
  const get = (r: readonly string[], k: ColumnKey) => (m[k] !== undefined ? (r[m[k]!] ?? '').trim() : '');

  rows.forEach((r, i) => {
    if (o.hasHeader && i === 0) return;
    const rowNum = i + 1;
    const date = parseDateFlexible(get(r, 'date'));
    if (!date) return res.errors.push({ row: rowNum, message: `Fecha inválida: "${get(r, 'date')}"` });
    const signed = parseAmountFlexible(get(r, 'amount'));
    if (signed === null) return res.errors.push({ row: rowNum, message: `Monto inválido: "${get(r, 'amount')}"` });
    if (signed === 0) return res.skipped.push({ row: rowNum, reason: 'Monto cero' });

    let type: 'expense' | 'income';
    const tw = TYPE_WORDS[normalize(get(r, 'type'))];
    if (tw === 'transfer' || tw === 'adjustment') return res.skipped.push({ row: rowNum, reason: tw === 'transfer' ? 'Transferencia (no se importa)' : 'Ajuste (no se importa)' });
    if (tw) type = tw;
    else type = o.signMode === 'all-expense' ? 'expense' : signed < 0 ? 'expense' : 'income';
    const amount = Math.abs(signed);

    const accName = normalize(get(r, 'account'));
    const account = (accName && accByName.get(accName)) || ctx.accounts.find((a) => a.id === o.defaultAccountId);
    if (!account) return res.errors.push({ row: rowNum, message: 'No hay cuenta' });

    const cur = get(r, 'currency').toUpperCase();
    const currency: Currency = cur.includes('USD') || cur.includes('US$') || cur === 'U$S' ? 'USD' : cur === '' ? (account.type === 'credit_card' || account.dual_currency ? 'ARS' : account.currency) : 'ARS';

    // Categoría: primero la subcategoría (más específica), después la categoría; del tipo correcto.
    const pick = (name: string) => (catsByName.get(normalize(name)) ?? []).find((c) => c.type === type);
    const cat = (get(r, 'subcategory') && pick(get(r, 'subcategory'))) || (get(r, 'category') && pick(get(r, 'category'))) || undefined;
    const fallbackId = type === 'expense' ? o.defaultExpenseCategoryId : o.defaultIncomeCategoryId;
    const category = cat ?? catById.get(fallbackId);
    if (!category) return res.errors.push({ row: rowNum, message: 'No hay categoría por defecto' });

    const rateRaw = get(r, 'rate');
    const rate = rateRaw ? parseAmountFlexible(rateRaw) : null;
    const note = get(r, 'note');
    const key = dupKey({ date, type, amount, account_id: account.id, note });
    const duplicate = existing.has(key) || seen.has(key);
    seen.add(key);

    res.drafts.push({
      row: rowNum,
      type,
      date,
      amount,
      currency,
      account_id: account.id,
      category_id: category.id,
      scope_id: category.scope_id,
      note,
      rate: rate && rate > 0 ? rate : null,
      categoryGuessed: !cat,
      duplicate,
    });
  });
  return res;
}

/** Cotización del día (o la anterior más cercana) en una serie ordenada por fecha. */
export function rateOnOrBefore(series: readonly { date: string; sell: number }[], date: string): number | null {
  let lo = 0;
  let hi = series.length - 1;
  let ans: number | null = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const p = series[mid]!;
    if (p.date <= date) {
      ans = p.sell;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans ?? series[0]?.sell ?? null;
}

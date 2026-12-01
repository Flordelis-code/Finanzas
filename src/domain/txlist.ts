import { assertCents, type Cents } from './money';
import { normalize } from './suggest';
import type { Category, Currency, Transaction, TxType, UUID } from './types';

export interface TxFilter {
  text?: string;
  from?: string;
  to?: string;
  scopeId?: UUID | 'all';
  accountId?: UUID;
  categoryId?: UUID; // incluye subcategorías
  type?: TxType;
  currency?: Currency;
  tag?: string;
}

/** Filtra movimientos vivos. `categories` se usa para incluir subcategorías y buscar por nombre. */
export function filterTxs(txs: readonly Transaction[], f: TxFilter, categories: readonly Category[] = []): Transaction[] {
  const catName = new Map(categories.map((c) => [c.id, normalize(c.name)]));
  let catIds: Set<UUID> | null = null;
  if (f.categoryId) {
    catIds = new Set([f.categoryId, ...categories.filter((c) => c.parent_id === f.categoryId).map((c) => c.id)]);
  }
  const q = f.text ? normalize(f.text) : '';
  return txs.filter((tx) => {
    if (tx.deleted_at) return false;
    if (f.from && tx.date < f.from) return false;
    if (f.to && tx.date > f.to) return false;
    if (f.scopeId && f.scopeId !== 'all' && tx.scope_id !== f.scopeId) return false;
    if (f.accountId && tx.account_id !== f.accountId && tx.dest_account_id !== f.accountId) return false;
    if (catIds && (!tx.category_id || !catIds.has(tx.category_id))) return false;
    if (f.type && tx.type !== f.type) return false;
    if (f.currency && tx.currency !== f.currency && tx.dest_currency !== f.currency) return false;
    if (f.tag && !tx.tags.includes(f.tag)) return false;
    if (q) {
      const hay = `${normalize(tx.note)} ${tx.category_id ? (catName.get(tx.category_id) ?? '') : ''} ${tx.tags.join(' ')}`;
      if (!q.split(/\s+/).every((w) => hay.includes(w))) return false;
    }
    return true;
  });
}

/** Orden: fecha desc, luego creación desc. */
export function sortTxs(txs: Transaction[]): Transaction[] {
  return txs.sort((a, b) => (a.date === b.date ? b.created_at.localeCompare(a.created_at) : b.date.localeCompare(a.date)));
}

export interface DayGroup {
  date: string;
  txs: Transaction[];
  /** Neto del día por moneda (ingresos − gastos). Transferencias y ajustes no suman. */
  net: Record<Currency, Cents>;
}

export function groupByDay(txs: readonly Transaction[]): DayGroup[] {
  const groups: DayGroup[] = [];
  let cur: DayGroup | null = null;
  for (const tx of txs) {
    if (!cur || cur.date !== tx.date) {
      cur = { date: tx.date, txs: [], net: { ARS: 0, USD: 0 } };
      groups.push(cur);
    }
    cur.txs.push(tx);
    if (tx.type === 'income') cur.net[tx.currency] = assertCents(cur.net[tx.currency] + tx.amount);
    if (tx.type === 'expense') cur.net[tx.currency] = assertCents(cur.net[tx.currency] - tx.amount);
  }
  return groups;
}

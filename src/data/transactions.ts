import { useLiveQuery } from 'dexie-react-hooks';
import type { Cents } from '@/domain/money';
import type { Account, Currency, FxRate, FxType, Transaction, TxType, UUID } from '@/domain/types';
import { db } from './db';
import { baseRow, newId, nowISO, putRow, putRows, softDelete } from './write';

/** Todos los movimientos vivos (la app es de un usuario: decenas de miles de filas entran sin problema). */
export function useAllTransactions(): Transaction[] | undefined {
  return useLiveQuery(async () => (await db.transactions.toArray()).filter((t) => !t.deleted_at), []);
}

export interface TxDraft {
  type: TxType;
  amount: Cents;
  currency: Currency;
  date: string;
  account_id: UUID;
  dest_account_id?: UUID | null;
  dest_amount?: Cents | null;
  dest_currency?: Currency | null;
  category_id?: UUID | null;
  scope_id: UUID;
  note?: string;
  tags?: string[];
  fx_rate: FxRate;
  fx_type: FxType;
  template_id?: UUID | null;
  recurring_id?: UUID | null;
}

export function buildTx(d: TxDraft, id: UUID = newId()): Transaction {
  return {
    ...baseRow(id),
    type: d.type,
    amount: d.amount,
    currency: d.currency,
    date: d.date,
    account_id: d.account_id,
    dest_account_id: d.dest_account_id ?? null,
    dest_amount: d.dest_amount ?? null,
    dest_currency: d.dest_currency ?? null,
    category_id: d.category_id ?? null,
    scope_id: d.scope_id,
    note: d.note ?? '',
    tags: d.tags ?? [],
    fx_rate: d.fx_rate,
    fx_type: d.fx_type,
    template_id: d.template_id ?? null,
    recurring_id: d.recurring_id ?? null,
    installment_plan_id: null,
    installment_number: null,
    installment_total: null,
    statement_id: null,
  };
}

export async function createTx(d: TxDraft): Promise<Transaction> {
  const tx = buildTx(d);
  await putRow('transactions', tx);
  return tx;
}

export async function updateTx(id: UUID, patch: Partial<Transaction>): Promise<void> {
  const cur = await db.transactions.get(id);
  if (!cur) return;
  const next = { ...cur, ...patch, id };
  // Si cambió la fecha o la cuenta de un consumo en 1 pago, el resumen se recalcula
  // (assignPendingCharges). Las cuotas conservan su resumen.
  if (!next.installment_plan_id && (next.date !== cur.date || next.account_id !== cur.account_id)) next.statement_id = null;
  await putRow('transactions', next);
}

export async function deleteTxs(ids: UUID[]): Promise<void> {
  await softDelete('transactions', ids);
}

/** Deshace un borrado lógico. */
export async function restoreTxs(ids: UUID[]): Promise<void> {
  const rows = (await db.transactions.bulkGet(ids)).filter((r): r is Transaction => !!r);
  await putRows(
    'transactions',
    rows.map((r) => ({ ...r, deleted_at: null })),
  );
}

export async function bulkSetCategory(ids: UUID[], categoryId: UUID, scopeId: UUID): Promise<void> {
  const rows = (await db.transactions.bulkGet(ids)).filter((r): r is Transaction => !!r && r.type !== 'transfer');
  await putRows(
    'transactions',
    rows.map((r) => ({ ...r, category_id: categoryId, scope_id: scopeId })),
  );
}

export async function duplicateTx(id: UUID, date: string): Promise<Transaction | null> {
  const cur = await db.transactions.get(id);
  if (!cur) return null;
  const ts = nowISO();
  const copy: Transaction = {
    ...cur,
    id: newId(),
    date,
    created_at: ts,
    deleted_at: null,
    installment_plan_id: null,
    installment_number: null,
    installment_total: null,
    statement_id: null,
    recurring_id: null,
  };
  await putRow('transactions', copy);
  return copy;
}

// ---------- Preferencias de carga (solo locales) ----------

const LAST_ACCOUNT_KEY = (type: TxType) => `last_account_${type}`;

export async function getLastAccount(type: TxType): Promise<UUID | null> {
  const r = await db.kv.get(LAST_ACCOUNT_KEY(type));
  return (r?.value as UUID | undefined) ?? null;
}

export async function setLastAccount(type: TxType, id: UUID): Promise<void> {
  await db.kv.put({ key: LAST_ACCOUNT_KEY(type), value: id });
}

// ---------- Cuentas ----------

export async function saveAccount(a: Account): Promise<void> {
  await putRow('accounts', a);
}

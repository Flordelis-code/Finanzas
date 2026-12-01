import { v4 as uuidv4 } from 'uuid';
import type {
  Account, BaseRow, Budget, CardStatement, Category, Goal, InstallmentPlan, RecurringRule, Scope, Settings,
  SyncTable, Template, Transaction, UUID,
} from '@/domain/types';
import { db } from './db';

export const nowISO = (): string => new Date().toISOString();
export const newId = (): UUID => uuidv4();

export interface RowMap {
  scopes: Scope;
  accounts: Account;
  categories: Category;
  transactions: Transaction;
  installment_plans: InstallmentPlan;
  card_statements: CardStatement;
  templates: Template;
  recurring_rules: RecurringRule;
  budgets: Budget;
  goals: Goal;
  settings: Settings;
}
type RowOf<T extends SyncTable> = RowMap[T];

/**
 * Única puerta de escritura para tablas sincronizadas:
 * actualiza `updated_at` y encola el cambio en el outbox en la MISMA transacción.
 */
export async function putRows<T extends SyncTable>(table: T, rows: RowOf<T>[]): Promise<void> {
  if (rows.length === 0) return;
  const ts = nowISO();
  const stamped = rows.map((r) => ({ ...(r as BaseRow), updated_at: ts })) as RowOf<T>[];
  const t = db.table(table);
  await db.transaction('rw', t, db.outbox, async () => {
    await t.bulkPut(stamped);
    await db.outbox.bulkAdd(stamped.map((r) => ({ table, row_id: (r as BaseRow).id, queued_at: ts })));
  });
}

export async function putRow<T extends SyncTable>(table: T, row: RowOf<T>): Promise<void> {
  await putRows(table, [row]);
}

/** Borrado lógico (necesario para sincronizar). */
export async function softDelete(table: SyncTable, ids: UUID[]): Promise<void> {
  if (ids.length === 0) return;
  const t = db.table<BaseRow, UUID>(table);
  const ts = nowISO();
  await db.transaction('rw', t, db.outbox, async () => {
    const rows = (await t.bulkGet(ids)).filter((r): r is BaseRow => !!r);
    await t.bulkPut(rows.map((r) => ({ ...r, deleted_at: ts, updated_at: ts })));
    await db.outbox.bulkAdd(rows.map((r) => ({ table, row_id: r.id, queued_at: ts })));
  });
}

/** Campos base para una fila nueva. */
export function baseRow(id: UUID = newId()): BaseRow {
  const ts = nowISO();
  return { id, user_id: null, created_at: ts, updated_at: ts, deleted_at: null };
}

export const alive = <T extends BaseRow>(r: T): boolean => r.deleted_at === null;

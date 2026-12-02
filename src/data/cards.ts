import { useLiveQuery } from 'dexie-react-hooks';
import { v5 as uuidv5 } from 'uuid';
import type { Cents } from '@/domain/money';
import {
  addPeriods, isCardCharge, paymentStatus, periodFor, planInstallments, statementDates, statementTotal,
  type PaymentStatus, type Period, type StatementOverrides,
} from '@/domain/statements';
import { shiftDate } from '@/domain/suggest';
import type { Account, CardStatement, Currency, InstallmentPlan, Transaction, UUID } from '@/domain/types';
import { db } from './db';
import { buildTx, type TxDraft } from './transactions';
import { baseRow, nowISO, putRow, putRows, softDelete } from './write';

const STATEMENT_NS = 'c2d9f6a1-8e4b-4f3a-b5c7-1a2e3d4f5a6b';
/** Id determinístico del resumen (tarjeta + período): dos dispositivos crean el mismo. */
export const statementId = (cardId: UUID, period: Period): UUID => uuidv5(`${cardId}:${period}`, STATEMENT_NS);

async function loadStatements(cardId: UUID): Promise<CardStatement[]> {
  return (await db.card_statements.where('account_id').equals(cardId).toArray()).filter((s) => !s.deleted_at);
}

/** Las filas de resúmenes guardadas actúan como fechas "reales" (pueden haberse editado a mano). */
function overridesOf(rows: readonly CardStatement[]): StatementOverrides {
  return new Map(rows.map((r) => [r.period, { close_date: r.close_date, due_date: r.due_date }]));
}

const closingOf = (card: Account) => card.closing_day ?? 25;
const dueOf = (card: Account) => card.due_day ?? 5;

function buildStatement(card: Account, period: Period, overrides: StatementOverrides): CardStatement {
  const d = statementDates(period, closingOf(card), dueOf(card), overrides);
  return { ...baseRow(statementId(card.id, period)), account_id: card.id, period, ...d, paid_at: null };
}

/** Asegura que existan las filas de esos períodos (con las fechas por defecto de la tarjeta). */
async function ensureStatements(card: Account, periods: Iterable<Period>, rows: CardStatement[]): Promise<CardStatement[]> {
  const have = new Set(rows.map((r) => r.period));
  const ov = overridesOf(rows);
  const missing = [...new Set(periods)].filter((p) => !have.has(p)).map((p) => buildStatement(card, p, ov));
  await putRows('card_statements', missing);
  return [...rows, ...missing];
}

/**
 * Compra con tarjeta en N cuotas: crea el plan y N movimientos (todos con la fecha de compra,
 * cada uno asignado a su resumen). La deuda de la tarjeta incluye las cuotas futuras.
 */
export async function createInstallmentPurchase(card: Account, draft: TxDraft, n: number, description: string): Promise<Transaction[]> {
  const rows = await loadStatements(card.id);
  const lines = planInstallments(draft.amount, n, draft.date, closingOf(card), overridesOf(rows));
  await ensureStatements(
    card,
    lines.map((l) => l.period),
    rows,
  );
  const plan: InstallmentPlan = {
    ...baseRow(),
    account_id: card.id,
    scope_id: draft.scope_id,
    category_id: draft.category_id ?? null,
    total_amount: draft.amount,
    currency: draft.currency,
    installments: n,
    purchase_date: draft.date,
    first_statement_id: statementId(card.id, lines[0]!.period),
    description,
  };
  const txs = lines.map((l) => ({
    ...buildTx({ ...draft, amount: l.amount }),
    installment_plan_id: plan.id,
    installment_number: l.number,
    installment_total: n,
    statement_id: statementId(card.id, l.period),
  }));
  await putRow('installment_plans', plan);
  await putRows('transactions', txs);
  return txs;
}

export async function deleteInstallmentPlan(planId: UUID): Promise<UUID[]> {
  const ids = (await db.transactions.where('installment_plan_id').equals(planId).toArray()).filter((t) => !t.deleted_at).map((t) => t.id);
  await softDelete('transactions', ids);
  await softDelete('installment_plans', [planId]);
  return ids;
}

export async function restoreInstallmentPlan(planId: UUID, txIds: UUID[]): Promise<void> {
  const plan = await db.installment_plans.get(planId);
  if (plan) await putRow('installment_plans', { ...plan, deleted_at: null });
  const rows = (await db.transactions.bulkGet(txIds)).filter((r): r is Transaction => !!r);
  await putRows('transactions', rows.map((r) => ({ ...r, deleted_at: null })));
}

/**
 * Asigna resumen a los consumos de la tarjeta que todavía no lo tienen (cargados en 1 pago,
 * desde plantillas, recurrentes, o editados). Las cuotas ya vienen asignadas.
 */
export async function assignPendingCharges(card: Account): Promise<number> {
  const pending = (await db.transactions.where('account_id').equals(card.id).toArray()).filter(
    (t) => isCardCharge(t, card.id) && !t.statement_id,
  );
  if (!pending.length) return 0;
  const rows = await loadStatements(card.id);
  const ov = overridesOf(rows);
  const periods = pending.map((t) => periodFor(t.date, closingOf(card), ov));
  await ensureStatements(card, periods, rows);
  await putRows(
    'transactions',
    pending.map((t, i) => ({ ...t, statement_id: statementId(card.id, periods[i]!) })),
  );
  return pending.length;
}

/**
 * Cambiar las fechas de un resumen (el banco movió el cierre). Reasigna los consumos en 1 pago
 * cercanos a ese cierre y los planes de cuotas comprados en esa ventana.
 */
export async function updateStatementDates(card: Account, st: CardStatement, close: string, due: string): Promise<void> {
  await putRow('card_statements', { ...st, close_date: close, due_date: due });
  const rows = await loadStatements(card.id);
  const ov = overridesOf(rows);
  const from = shiftDate(close < st.close_date ? close : st.close_date, -45);
  const to = shiftDate(close > st.close_date ? close : st.close_date, 45);
  const txs = (await db.transactions.where('account_id').equals(card.id).toArray()).filter(
    (t) => isCardCharge(t, card.id) && t.date >= from && t.date <= to,
  );
  const changed: Transaction[] = [];
  const needed: Period[] = [];
  for (const t of txs) {
    const first = periodFor(t.date, closingOf(card), ov);
    const p = t.installment_number ? addPeriods(first, t.installment_number - 1) : first;
    const sid = statementId(card.id, p);
    if (sid !== t.statement_id) {
      changed.push({ ...t, statement_id: sid });
      needed.push(p);
    }
  }
  await ensureStatements(card, needed, rows);
  await putRows('transactions', changed);
}

export async function markStatementPaid(st: CardStatement, paid: boolean): Promise<void> {
  await putRow('card_statements', { ...st, paid_at: paid ? nowISO() : null, ...(paid ? {} : { paid_ars: 0, paid_usd: 0 }) });
}

export interface PaymentPart {
  currency: Currency; // moneda que se cancela en la tarjeta
  from_account_id: UUID;
  amount: Cents; // lo que sale de la cuenta origen (en su moneda)
  from_currency: Currency;
  dest_amount: Cents; // lo que se cancela en la tarjeta
  fx_rate: number;
}

/** "Pagar resumen": una transferencia por moneda desde la(s) cuenta(s) elegida(s), y lo marca pagado. */
export async function payStatement(
  card: Account,
  st: CardStatement,
  parts: PaymentPart[],
  date: string,
  total: Record<Currency, Cents>,
): Promise<UUID[]> {
  const txs = parts
    .filter((p) => p.amount > 0 && p.dest_amount > 0)
    .map((p) =>
      buildTx({
        type: 'transfer',
        amount: p.amount,
        currency: p.from_currency,
        date,
        account_id: p.from_account_id,
        dest_account_id: card.id,
        dest_amount: p.dest_amount,
        dest_currency: p.currency,
        category_id: null,
        scope_id: card.scope_id,
        note: `Pago resumen ${card.name} ${st.period}`,
        fx_rate: p.fx_rate,
        fx_type: p.from_currency === p.currency ? 'mep' : 'manual',
      }),
    );
  await putRows('transactions', txs);
  // Acumula lo pagado; queda "pagado" solo si cubre el total (si no, "pagado parcialmente").
  const paid = {
    ARS: (st.paid_ars ?? 0) + parts.filter((p) => p.currency === 'ARS').reduce((a, p) => a + p.dest_amount, 0),
    USD: (st.paid_usd ?? 0) + parts.filter((p) => p.currency === 'USD').reduce((a, p) => a + p.dest_amount, 0),
  };
  const { status } = paymentStatus(total, paid, false);
  await putRow('card_statements', { ...st, paid_ars: paid.ARS, paid_usd: paid.USD, paid_at: status === 'paid' ? nowISO() : null });
  return txs.map((t) => t.id);
}

// ---------- Vista ----------

export interface StatementView {
  period: Period;
  row: CardStatement | undefined;
  close_date: string;
  due_date: string;
  items: Transaction[];
  total: Record<Currency, Cents>;
  paid: boolean;
  status: PaymentStatus;
  paidAmounts: Record<Currency, Cents>;
  remaining: Record<Currency, Cents>;
}

/**
 * Resúmenes de una tarjeta: desde 3 antes del actual hasta el último con cuotas.
 * El "actual" es el primero cuyo cierre es >= hoy.
 */
export function useCardStatements(card: Account | undefined, today: string): { list: StatementView[]; current: Period } | undefined {
  return useLiveQuery(async () => {
    if (!card) return undefined;
    const rows = await loadStatements(card.id);
    const ov = overridesOf(rows);
    const byPeriod = new Map(rows.map((r) => [r.period, r]));
    const idToPeriod = new Map(rows.map((r) => [r.id, r.period]));
    const charges = (await db.transactions.where('account_id').equals(card.id).toArray()).filter((t) => isCardCharge(t, card.id));
    const groups = new Map<Period, Transaction[]>();
    for (const t of charges) {
      const p = (t.statement_id && idToPeriod.get(t.statement_id)) || periodFor(t.date, closingOf(card), ov);
      const g = groups.get(p) ?? [];
      g.push(t);
      groups.set(p, g);
    }
    const current = periodFor(today, closingOf(card), ov);
    const periods = new Set<Period>([current, addPeriods(current, 1)]);
    for (let i = 1; i <= 3; i++) periods.add(addPeriods(current, -i));
    for (const p of groups.keys()) if (p >= addPeriods(current, -12)) periods.add(p);
    const list = [...periods].sort().map((p) => {
      const d = statementDates(p, closingOf(card), dueOf(card), ov);
      const items = (groups.get(p) ?? []).sort((a, b) => b.date.localeCompare(a.date));
      const row = byPeriod.get(p);
      const total = statementTotal(items);
      const paidAmounts = { ARS: row?.paid_ars ?? 0, USD: row?.paid_usd ?? 0 };
      const ps = paymentStatus(total, paidAmounts, !!row?.paid_at);
      return { period: p, row, ...d, items, total, paid: ps.status === 'paid', status: ps.status, paidAmounts, remaining: ps.remaining };
    });
    return { list, current };
  }, [card?.id, card?.closing_day, card?.due_day, today]);
}

export async function getOrCreateStatement(card: Account, period: Period): Promise<CardStatement> {
  const rows = await loadStatements(card.id);
  const found = rows.find((r) => r.period === period);
  if (found) return found;
  const all = await ensureStatements(card, [period], rows);
  return all.find((r) => r.period === period)!;
}

export function usePlan(planId: UUID | null | undefined): InstallmentPlan | undefined {
  return useLiveQuery(async () => (planId ? db.installment_plans.get(planId) : undefined), [planId]);
}


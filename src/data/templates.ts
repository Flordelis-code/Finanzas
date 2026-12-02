import { useLiveQuery } from 'dexie-react-hooks';
import { v5 as uuidv5 } from 'uuid';
import type { Cents } from '@/domain/money';
import { accepts } from '@/domain/accounts';
import { dueOccurrences } from '@/domain/recurring';
import type { ISODate, RecurringRule, Template, Transaction, UUID } from '@/domain/types';
import { rateForDate } from '@/fx/historical';
import { todayISO } from '@/ui/dates';
import { db } from './db';
import { SETTINGS_ID } from './seed';
import { buildTx } from './transactions';
import { baseRow, putRow, putRows, softDelete } from './write';

const OCCURRENCE_NS = 'b7e4a0d2-3c1f-4e8a-9d6b-2f5c8a1e7b30';
/** Id determinístico de la ocurrencia `date` de una regla: dos dispositivos generan el mismo. */
export const occurrenceId = (ruleId: UUID, date: ISODate): UUID => uuidv5(`${ruleId}:${date}`, OCCURRENCE_NS);

const bySort = (a: Template, b: Template) => a.sort_order - b.sort_order;

export function useTemplates(): Template[] {
  return useLiveQuery(async () => (await db.templates.toArray()).filter((t) => !t.deleted_at).sort(bySort), []) ?? [];
}

export function useRules(): RecurringRule[] {
  return useLiveQuery(async () => (await db.recurring_rules.toArray()).filter((r) => !r.deleted_at), []) ?? [];
}

export function emptyTemplate(scopeId: UUID): Template {
  return {
    ...baseRow(),
    name: '',
    type: 'expense',
    amount: null,
    currency: 'ARS',
    account_id: null,
    dest_account_id: null,
    category_id: null,
    scope_id: scopeId,
    note: '',
    default_installments: null,
    icon: 'zap',
    sort_order: Date.now() % 1_000_000_000,
    pinned: true,
  };
}

export function templateFromTx(tx: Transaction, name: string, icon: string): Template {
  return {
    ...emptyTemplate(tx.scope_id),
    name,
    icon,
    type: tx.type === 'adjustment' ? 'expense' : tx.type,
    amount: tx.amount,
    currency: tx.currency,
    account_id: tx.account_id,
    dest_account_id: tx.dest_account_id,
    category_id: tx.category_id,
    note: tx.note,
  };
}

export async function saveTemplate(t: Template): Promise<void> {
  await putRow('templates', t);
}

export async function deleteTemplate(id: UUID): Promise<void> {
  const rules = (await db.recurring_rules.where('template_id').equals(id).toArray()).map((r) => r.id);
  await softDelete('recurring_rules', rules);
  await softDelete('templates', [id]);
}

export async function saveRule(r: RecurringRule): Promise<void> {
  await putRow('recurring_rules', r);
}

export function emptyRule(templateId: UUID, today: ISODate): RecurringRule {
  return {
    ...baseRow(),
    template_id: templateId,
    frequency: 'monthly',
    day: Number(today.slice(8, 10)),
    month: Number(today.slice(5, 7)),
    mode: 'confirm',
    start_date: today,
    end_date: null,
    last_generated_date: null,
    skipped_dates: [],
    active: true,
  };
}

/** Arma el movimiento a partir de una plantilla. Devuelve null si le faltan datos. */
async function txFromTemplate(
  t: Template,
  opts: { date: ISODate; amount?: Cents; id?: UUID; recurringId?: UUID },
): Promise<Transaction | null> {
  const amount = opts.amount ?? t.amount;
  if (!amount || !t.account_id) return null;
  if (t.type !== 'transfer' && !t.category_id) return null;
  if (t.type === 'transfer' && !t.dest_account_id) return null;
  const settings = await db.settings.get(SETTINGS_ID);
  // Recurrentes atrasadas (o cargadas para otro día) usan la cotización de su fecha.
  const fx = await rateForDate(settings?.default_fx_type ?? 'mep', opts.date, todayISO());
  let destCurrency = t.currency;
  if (t.type === 'transfer' && t.dest_account_id) {
    const dest = await db.accounts.get(t.dest_account_id);
    if (dest && !accepts(dest, t.currency)) return null; // requiere monto destino
  }
  return buildTx(
    {
      type: t.type === 'adjustment' ? 'expense' : t.type,
      amount,
      currency: t.currency,
      date: opts.date,
      account_id: t.account_id,
      dest_account_id: t.type === 'transfer' ? t.dest_account_id : null,
      dest_amount: t.type === 'transfer' ? amount : null,
      dest_currency: t.type === 'transfer' ? destCurrency : null,
      category_id: t.type === 'transfer' ? null : t.category_id,
      scope_id: t.scope_id,
      note: t.note,
      tags: [],
      fx_rate: fx.fx_rate,
      fx_type: fx.fx_type,
      template_id: t.id,
      recurring_id: opts.recurringId ?? null,
    },
    opts.id,
  );
}

/** Registra directo desde una plantilla con monto (toque largo en el chip). */
export async function registerTemplate(t: Template, date: ISODate): Promise<Transaction | null> {
  const tx = await txFromTemplate(t, { date });
  if (!tx) return null;
  await putRow('transactions', tx);
  return tx;
}

export function canRegisterDirect(t: Template): boolean {
  return !!t.amount && !!t.account_id && (t.type === 'transfer' ? !!t.dest_account_id : !!t.category_id);
}

/** Fechas que ya tienen movimiento (vivo o borrado) para cada regla. */
async function existingByRule(): Promise<Map<UUID, Set<ISODate>>> {
  const map = new Map<UUID, Set<ISODate>>();
  const txs = await db.transactions.where('recurring_id').notEqual('').toArray();
  for (const t of txs) {
    if (!t.recurring_id) continue;
    let s = map.get(t.recurring_id);
    if (!s) map.set(t.recurring_id, (s = new Set()));
    s.add(t.date);
  }
  return map;
}

/**
 * Genera los movimientos de las recurrentes en modo "auto" que ya vencieron.
 * Idempotente: los ids son determinísticos por (regla, fecha).
 */
let running: Promise<number> | null = null;
export function runRecurring(today: ISODate): Promise<number> {
  if (running) return running;
  running = (async () => {
    try {
      const rules = (await db.recurring_rules.toArray()).filter((r) => r.mode === 'auto');
      if (!rules.length) return 0;
      const existing = await existingByRule();
      const templates = new Map((await db.templates.toArray()).map((t) => [t.id, t]));
      const created: Transaction[] = [];
      const touched: RecurringRule[] = [];
      for (const r of rules) {
        const t = templates.get(r.template_id);
        if (!t || t.deleted_at) continue;
        const due = dueOccurrences(r, today, existing.get(r.id) ?? new Set());
        let last = r.last_generated_date;
        for (const date of due) {
          const id = occurrenceId(r.id, date);
          if (await db.transactions.get(id)) continue;
          const tx = await txFromTemplate(t, { date, id, recurringId: r.id });
          if (!tx) break; // a la plantilla le falta el monto: no se puede auto-registrar
          created.push(tx);
          last = date;
        }
        if (last !== r.last_generated_date) touched.push({ ...r, last_generated_date: last });
      }
      await putRows('transactions', created);
      await putRows('recurring_rules', touched);
      return created.length;
    } finally {
      running = null;
    }
  })();
  return running;
}

export interface PendingOccurrence {
  rule: RecurringRule;
  template: Template;
  date: ISODate;
}

/** Recurrentes por confirmar (modo confirm, o auto sin monto). Reactivo. */
export function usePendingOccurrences(today: ISODate): PendingOccurrence[] {
  return (
    useLiveQuery(async () => {
      const rules = (await db.recurring_rules.toArray()).filter((r) => !r.deleted_at && r.active);
      if (!rules.length) return [];
      const existing = await existingByRule();
      const templates = new Map((await db.templates.toArray()).map((t) => [t.id, t]));
      const out: PendingOccurrence[] = [];
      for (const r of rules) {
        const t = templates.get(r.template_id);
        if (!t || t.deleted_at) continue;
        if (r.mode === 'auto' && canRegisterDirect(t)) continue; // las genera runRecurring
        for (const date of dueOccurrences(r, today, existing.get(r.id) ?? new Set())) out.push({ rule: r, template: t, date });
      }
      return out.sort((a, b) => a.date.localeCompare(b.date));
    }, [today]) ?? []
  );
}

export async function confirmOccurrence(p: PendingOccurrence, amount?: Cents): Promise<Transaction | null> {
  const tx = await txFromTemplate(p.template, {
    date: p.date,
    id: occurrenceId(p.rule.id, p.date),
    recurringId: p.rule.id,
    ...(amount ? { amount } : {}),
  });
  if (!tx) return null;
  await putRow('transactions', tx);
  return tx;
}

export async function skipOccurrence(p: PendingOccurrence): Promise<void> {
  const r = await db.recurring_rules.get(p.rule.id);
  if (!r) return;
  await putRow('recurring_rules', { ...r, skipped_dates: [...new Set([...r.skipped_dates, p.date])] });
}

import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { usdToArs, arsToUsd } from '@/domain/fx';
import type { Cents } from '@/domain/money';
import { occurrencesBetween } from '@/domain/recurring';
import { addPeriods, periodFor, statementDates } from '@/domain/statements';
import type { Account, CardStatement, Currency, ISODate, RecurringRule, Template, Transaction } from '@/domain/types';
import { db } from './db';
import { useAccounts, useCategories } from './hooks';
import { useAllTransactions } from './transactions';

/**
 * Resolver de "fecha de pago" para el criterio "por mes de pago":
 * consumos con tarjeta → vencimiento de su resumen (guardado o calculado con los días de la tarjeta).
 */
export function buildPayDate(accounts: readonly Account[], statements: readonly CardStatement[]): (tx: Transaction) => ISODate | null {
  const cards = new Map(accounts.filter((a) => a.type === 'credit_card').map((a) => [a.id, a]));
  const byId = new Map(statements.filter((s) => !s.deleted_at).map((s) => [s.id, s]));
  const overrides = new Map<string, Map<string, { close_date: string; due_date: string }>>();
  for (const s of byId.values()) {
    let m = overrides.get(s.account_id);
    if (!m) overrides.set(s.account_id, (m = new Map()));
    m.set(s.period, { close_date: s.close_date, due_date: s.due_date });
  }
  return (tx) => {
    const card = cards.get(tx.account_id);
    if (!card || (tx.type !== 'expense' && tx.type !== 'income')) return null;
    if (tx.statement_id) {
      const s = byId.get(tx.statement_id);
      if (s) return s.due_date;
    }
    const ov = overrides.get(card.id);
    let p = periodFor(tx.date, card.closing_day ?? 25, ov);
    if (tx.installment_number) p = addPeriods(p, tx.installment_number - 1);
    return statementDates(p, card.closing_day ?? 25, card.due_day ?? 5, ov).due_date;
  };
}

export function useReportData() {
  const txs = useAllTransactions();
  const accounts = useAccounts({ includeArchived: true });
  const categories = useCategories({ includeArchived: true });
  const statements = useLiveQuery(() => db.card_statements.toArray(), []) ?? [];
  const rules = useLiveQuery(async () => (await db.recurring_rules.toArray()).filter((r) => !r.deleted_at && r.active), []) ?? [];
  const templates = useLiveQuery(async () => (await db.templates.toArray()).filter((t) => !t.deleted_at), []) ?? [];
  const payDate = useMemo(() => buildPayDate(accounts, statements), [accounts, statements]);
  return { txs: txs ?? [], ready: txs !== undefined, accounts, categories, payDate, rules, templates };
}

/**
 * Montos esperados de recurrentes por mes (gasto e ingreso) en `currency`.
 * Si la plantilla no tiene monto (la luz), se usa el último monto registrado de esa regla.
 */
export function recurringByMonth(
  rules: readonly RecurringRule[],
  templates: readonly Template[],
  txs: readonly Transaction[],
  months: readonly string[],
  currency: Currency,
  rate: number,
  scopeId: string | 'all',
): { expense: Map<string, Cents>; income: Map<string, Cents> } {
  const expense = new Map<string, Cents>();
  const income = new Map<string, Cents>();
  if (!months.length) return { expense, income };
  const from = `${months[0]}-01`;
  const to = `${months[months.length - 1]}-31`;
  for (const r of rules) {
    const t = templates.find((x) => x.id === r.template_id);
    if (!t || (t.type !== 'expense' && t.type !== 'income')) continue;
    if (scopeId !== 'all' && t.scope_id !== scopeId) continue;
    let amount = t.amount;
    let cur = t.currency;
    if (!amount) {
      const last = txs.filter((x) => x.recurring_id === r.id && !x.deleted_at).sort((a, b) => b.date.localeCompare(a.date))[0];
      if (!last) continue;
      amount = last.amount;
      cur = last.currency;
    }
    const v = cur === currency ? amount : !rate ? 0 : currency === 'ARS' ? usdToArs(amount, rate) : arsToUsd(amount, rate);
    for (const d of occurrencesBetween(r, from, to)) {
      const m = d.slice(0, 7);
      const target = t.type === 'expense' ? expense : income;
      target.set(m, (target.get(m) ?? 0) + v);
    }
  }
  return { expense, income };
}

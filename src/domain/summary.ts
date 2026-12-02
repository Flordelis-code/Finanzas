import { currenciesOf } from './accounts';
import { computeBalances, txEffects, type CurrencyBalance } from './balances';
import { assertCents, type Cents } from './money';
import { categoryBreakdown, effectiveDate, rangeTotals, savingsRate, type CategorySlice, type ReportOptions } from './reports';
import { txAmountIn } from './results';
import type { Account, Category, Currency, ISODate, Scope, Transaction, UUID } from './types';

/**
 * Movimientos "cruzados" entre ámbitos: un gasto de un ámbito pagado con una cuenta de otro
 * (ej. el súper — Personal — pagado con Ualá — Veterinaria). Para el ámbito dueño de la cuenta
 * es un RETIRO (salió plata para otro ámbito); para el otro, un APORTE.
 * También ingresos de un ámbito cobrados en una cuenta de otro.
 */
export interface CrossFlow {
  kind: 'expense' | 'income';
  /** Ámbito del movimiento (por la categoría). */
  scopeId: UUID;
  /** Ámbito de la cuenta usada. */
  accountScopeId: UUID;
  total: Cents;
  txs: Transaction[];
}

export function crossScopeFlows(
  txs: readonly Transaction[],
  accounts: readonly Account[],
  from: ISODate,
  to: ISODate,
  o: Pick<ReportOptions, 'mode' | 'currency' | 'payDate'>,
): CrossFlow[] {
  const accScope = new Map(accounts.map((a) => [a.id, a.scope_id]));
  const map = new Map<string, CrossFlow>();
  for (const tx of txs) {
    if (tx.deleted_at || (tx.type !== 'expense' && tx.type !== 'income')) continue;
    const d = effectiveDate(tx, o.mode, o.payDate);
    if (d < from || d > to) continue;
    const as = accScope.get(tx.account_id);
    if (!as || as === tx.scope_id) continue;
    const key = `${tx.type}|${tx.scope_id}|${as}`;
    let f = map.get(key);
    if (!f) map.set(key, (f = { kind: tx.type, scopeId: tx.scope_id, accountScopeId: as, total: 0, txs: [] }));
    f.total = assertCents(f.total + txAmountIn(tx, o.currency));
    f.txs.push(tx);
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}

// ---------- Resumen completo del período ----------

export interface AccountPeriod {
  account: Account;
  currency: Currency;
  opening: Cents;
  income: Cents;
  expense: Cents;
  transfersIn: Cents;
  transfersOut: Cents;
  adjustments: Cents;
  closing: Cents;
}

export interface ScopeSummary {
  scope: Scope;
  income: Cents;
  expense: Cents;
  result: Cents;
  savingsRate: number | null;
  incomeByCategory: CategorySlice[];
  expenseByCategory: CategorySlice[];
  /** Gastos del ámbito según la cuenta con que se pagaron. */
  expenseByAccount: { accountId: UUID; total: Cents }[];
  accounts: AccountPeriod[];
  txs: Transaction[];
}

export interface PeriodSummary {
  from: ISODate;
  to: ISODate;
  currency: Currency;
  mode: ReportOptions['mode'];
  totals: { income: Cents; expense: Cents; result: Cents; savingsRate: number | null };
  scopes: ScopeSummary[];
  cross: CrossFlow[];
}

const dayBefore = (d: ISODate) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() - 1);
  return x.toISOString().slice(0, 10);
};

/** Movimientos de cada cuenta en el período (por fecha real, en la moneda de cada saldo). */
export function accountPeriods(accounts: readonly Account[], txs: readonly Transaction[], from: ISODate, to: ISODate): AccountPeriod[] {
  const open = computeBalances(accounts, txs, dayBefore(from));
  const close = computeBalances(accounts, txs, to);
  const stats = new Map<string, AccountPeriod>();
  for (const a of accounts) {
    for (const c of currenciesOf(a)) {
      const ob = (open.get(a.id) ?? { ARS: 0, USD: 0 }) as CurrencyBalance;
      const cb = (close.get(a.id) ?? { ARS: 0, USD: 0 }) as CurrencyBalance;
      stats.set(`${a.id}|${c}`, {
        account: a,
        currency: c,
        opening: ob[c],
        income: 0,
        expense: 0,
        transfersIn: 0,
        transfersOut: 0,
        adjustments: 0,
        closing: cb[c],
      });
    }
  }
  for (const tx of txs) {
    if (tx.deleted_at || tx.date < from || tx.date > to) continue;
    for (const e of txEffects(tx)) {
      const s = stats.get(`${e.account_id}|${e.currency}`);
      if (!s) continue;
      if (tx.type === 'income') s.income += e.delta;
      else if (tx.type === 'expense') s.expense += -e.delta;
      else if (tx.type === 'adjustment') s.adjustments += e.delta;
      else if (e.delta >= 0) s.transfersIn += e.delta;
      else s.transfersOut += -e.delta;
    }
  }
  // Solo cuentas con algo para mostrar.
  // Se muestra si tuvo saldo o movimiento; la moneda principal de una cuenta activa siempre.
  return [...stats.values()].filter(
    (s) =>
      s.opening || s.closing || s.income || s.expense || s.transfersIn || s.transfersOut || s.adjustments ||
      (!s.account.archived && s.currency === s.account.currency),
  );
}

export function buildPeriodSummary(input: {
  txs: readonly Transaction[];
  accounts: readonly Account[];
  categories: readonly Category[];
  scopes: readonly Scope[];
  from: ISODate;
  to: ISODate;
  opts: Omit<ReportOptions, 'scopeId'>;
}): PeriodSummary {
  const { txs, accounts, categories, scopes, from, to, opts } = input;
  const all = rangeTotals(txs, from, to, { ...opts, scopeId: 'all' });
  const periods = accountPeriods(accounts.filter((a) => !a.deleted_at), txs, from, to);
  const scopeSummaries = scopes.map((scope) => {
    const o = { ...opts, scopeId: scope.id };
    const t = rangeTotals(txs, from, to, o);
    const inScope = txs
      .filter((tx) => !tx.deleted_at && tx.scope_id === scope.id && (tx.type === 'income' || tx.type === 'expense'))
      .filter((tx) => {
        const d = effectiveDate(tx, opts.mode, opts.payDate);
        return d >= from && d <= to;
      })
      .sort((a, b) => a.date.localeCompare(b.date));
    const byAcc = new Map<UUID, Cents>();
    for (const tx of inScope) if (tx.type === 'expense') byAcc.set(tx.account_id, (byAcc.get(tx.account_id) ?? 0) + txAmountIn(tx, opts.currency));
    return {
      scope,
      income: t.income,
      expense: t.expense,
      result: t.result,
      savingsRate: savingsRate(t.income, t.expense),
      incomeByCategory: categoryBreakdown(txs, categories, from, to, 'income', o),
      expenseByCategory: categoryBreakdown(txs, categories, from, to, 'expense', o),
      expenseByAccount: [...byAcc.entries()].map(([accountId, total]) => ({ accountId, total })).sort((a, b) => b.total - a.total),
      accounts: periods.filter((p) => p.account.scope_id === scope.id),
      txs: inScope,
    };
  });
  return {
    from,
    to,
    currency: opts.currency,
    mode: opts.mode,
    totals: { ...all, savingsRate: savingsRate(all.income, all.expense) },
    scopes: scopeSummaries,
    cross: crossScopeFlows(txs, accounts, from, to, opts),
  };
}

// ---------- Exportación a Excel (CSV con ";" y coma decimal) ----------

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const n = (cents: Cents) => {
  const neg = cents < 0;
  const abs = Math.abs(cents);
  return `${neg ? '-' : ''}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, '0')}`;
};

export function summaryToCsv(
  s: PeriodSummary,
  ctx: { categories: readonly Category[]; accounts: readonly Account[] },
): string {
  const cat = new Map(ctx.categories.map((c) => [c.id, c]));
  const acc = new Map(ctx.accounts.map((a) => [a.id, a.name]));
  const scopeName = new Map(s.scopes.map((x) => [x.scope.id, x.scope.name]));
  const rows: (string | number)[][] = [];
  const add = (...r: (string | number)[]) => rows.push(r);
  const blank = () => rows.push([]);
  const catName = (id: string | null) => (id ? (cat.get(id)?.name ?? '') : 'Sin categoría');

  add('Resumen', `${s.from} a ${s.to}`, `Moneda ${s.currency}`, s.mode === 'payment' ? 'Por mes de pago' : 'Por fecha de compra');
  blank();
  add('RESULTADO GENERAL');
  add('Ámbito', 'Ingresos', 'Gastos', 'Resultado', 'Tasa de ahorro %');
  for (const x of s.scopes) add(x.scope.name, n(x.income), n(x.expense), n(x.result), x.savingsRate ?? '');
  add('Total', n(s.totals.income), n(s.totals.expense), n(s.totals.result), s.totals.savingsRate ?? '');
  blank();
  add('ENTRE ÁMBITOS (retiros y aportes)');
  add('Tipo', 'Ámbito del movimiento', 'Cuenta de', 'Total', 'Movimientos');
  for (const f of s.cross) add(f.kind === 'expense' ? 'Gasto pagado con cuenta de otro ámbito' : 'Ingreso cobrado en cuenta de otro ámbito', scopeName.get(f.scopeId) ?? '', scopeName.get(f.accountScopeId) ?? '', n(f.total), f.txs.length);
  if (!s.cross.length) add('Sin movimientos cruzados');

  for (const x of s.scopes) {
    blank();
    add(`ÁMBITO: ${x.scope.name.toUpperCase()}`);
    add('Ingresos', n(x.income), 'Gastos', n(x.expense), 'Resultado', n(x.result));
    blank();
    for (const [title, list] of [
      ['Ingresos por categoría', x.incomeByCategory],
      ['Gastos por categoría', x.expenseByCategory],
    ] as const) {
      add(title);
      add('Categoría', 'Subcategoría', 'Total', '%');
      const tot = list.reduce((a, c) => a + c.total, 0);
      for (const c of list) {
        add(catName(c.categoryId), '', n(c.total), tot ? Math.round((c.total * 100) / tot) : 0);
        for (const ch of c.children) add('', catName(ch.categoryId), n(ch.total), tot ? Math.round((ch.total * 100) / tot) : 0);
      }
      blank();
    }
    add('Gastos según la cuenta con que se pagaron');
    add('Cuenta', 'Total');
    for (const a of x.expenseByAccount) add(acc.get(a.accountId) ?? '', n(a.total));
    blank();
    add('Cuentas del ámbito (en su moneda)');
    add('Cuenta', 'Moneda', 'Saldo inicial', 'Ingresos', 'Gastos', 'Transf. entrada', 'Transf. salida', 'Ajustes', 'Saldo final');
    for (const a of x.accounts)
      add(a.account.name, a.currency, n(a.opening), n(a.income), n(a.expense), n(a.transfersIn), n(a.transfersOut), n(a.adjustments), n(a.closing));
    blank();
    add('Detalle de movimientos');
    add('Fecha', 'Tipo', 'Categoría', 'Subcategoría', 'Cuenta', 'Nota', 'Monto', 'Moneda');
    for (const t of x.txs) {
      const c = t.category_id ? cat.get(t.category_id) : undefined;
      const parent = c?.parent_id ? cat.get(c.parent_id) : undefined;
      add(t.date, t.type === 'income' ? 'Ingreso' : 'Gasto', parent?.name ?? c?.name ?? '', parent ? (c?.name ?? '') : '', acc.get(t.account_id) ?? '', t.note, n(t.type === 'expense' ? -t.amount : t.amount), t.currency);
    }
  }
  return '﻿' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n') + '\r\n';
}

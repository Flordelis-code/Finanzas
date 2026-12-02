import { describe, expect, it } from 'vitest';
import { budgetSpent, budgetStatus, budgetsToCopy } from './budgets';
import {
  averageOf, categoryBreakdown, monthlySeries, monthsBetween, projectCashflow, rangeTotals, savingsRate, type ReportOptions,
} from './reports';
import { mkTx } from './testing';
import type { Category } from './types';

const noCard: ReportOptions['payDate'] = () => null;
const opts = (p: Partial<ReportOptions> = {}): ReportOptions => ({ mode: 'purchase', currency: 'ARS', scopeId: 'all', payDate: noCard, ...p });

describe('balance', () => {
  it('excluye transferencias y ajustes', () => {
    const txs = [
      mkTx({ type: 'income', amount: 100000, date: '2026-11-05' }),
      mkTx({ type: 'expense', amount: 30000, date: '2026-11-06' }),
      mkTx({ type: 'transfer', amount: 999999, dest_amount: 999999, date: '2026-11-07' }),
      mkTx({ type: 'adjustment', amount: -55555, date: '2026-11-08' }),
    ];
    expect(rangeTotals(txs, '2026-11-01', '2026-11-30', opts())).toEqual({ income: 100000, expense: 30000, result: 70000 });
    const s = monthlySeries(txs, ['2026-11'], opts());
    expect(s[0]).toEqual({ month: '2026-11', income: 100000, expense: 30000, savings: 70000 });
  });

  it('por fecha de compra vs por mes de pago (tarjeta y cuotas)', () => {
    // Compra con tarjeta en 3 cuotas el 20/11 (cierre 25): vencen 5/12, 5/1, 5/2.
    const due: Record<string, string> = { c1: '2026-12-05', c2: '2027-01-05', c3: '2027-02-05' };
    const txs = [
      mkTx({ id: 'c1', type: 'expense', amount: 1000, date: '2026-11-20', installment_number: 1 }),
      mkTx({ id: 'c2', type: 'expense', amount: 1000, date: '2026-11-20', installment_number: 2 }),
      mkTx({ id: 'c3', type: 'expense', amount: 1000, date: '2026-11-20', installment_number: 3 }),
      mkTx({ type: 'expense', amount: 500, date: '2026-11-21' }), // efectivo
    ];
    const payDate = (tx: { id: string }) => due[tx.id] ?? null;
    const months = monthsBetween('2026-11', '2027-02');
    const compra = monthlySeries(txs, months, opts({ mode: 'purchase', payDate }));
    const pago = monthlySeries(txs, months, opts({ mode: 'payment', payDate }));
    expect(compra.map((p) => p.expense)).toEqual([3500, 0, 0, 0]);
    expect(pago.map((p) => p.expense)).toEqual([500, 1000, 1000, 1000]);
  });

  it('vista en USD con la cotización de cada movimiento', () => {
    const txs = [
      mkTx({ type: 'income', amount: 1000000, fx_rate: 100000, date: '2026-01-10' }), // $10.000 a 1.000 → US$10
      mkTx({ type: 'income', amount: 1000000, fx_rate: 200000, date: '2026-06-10' }), // $10.000 a 2.000 → US$5
    ];
    const s = monthlySeries(txs, ['2026-01', '2026-06'], opts({ currency: 'USD' }));
    expect(s.map((p) => p.income)).toEqual([1000, 500]);
  });

  it('monthsBetween cruza años', () => {
    expect(monthsBetween('2026-11', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
  });
});

describe('gastos por categoría con drill-down', () => {
  const cats = [
    { id: 'serv', parent_id: null },
    { id: 'luz', parent_id: 'serv' },
    { id: 'gas', parent_id: 'serv' },
    { id: 'super', parent_id: null },
  ] as Category[];
  it('agrupa subcategorías bajo su categoría principal y ordena', () => {
    const txs = [
      mkTx({ type: 'expense', amount: 300, category_id: 'luz' }),
      mkTx({ type: 'expense', amount: 200, category_id: 'gas' }),
      mkTx({ type: 'expense', amount: 100, category_id: 'serv' }),
      mkTx({ type: 'expense', amount: 400, category_id: 'super' }),
      mkTx({ type: 'income', amount: 9999, category_id: 'super' }),
    ];
    const b = categoryBreakdown(txs, cats, '2026-01-01', '2026-01-31', 'expense', opts());
    expect(b.map((s) => [s.categoryId, s.total])).toEqual([
      ['serv', 600],
      ['super', 400],
    ]);
    expect(b[0]!.children).toEqual([
      { categoryId: 'luz', total: 300 },
      { categoryId: 'gas', total: 200 },
    ]);
    expect(b[0]!.txs).toHaveLength(3);
  });
});

describe('promedios, ahorro y proyección', () => {
  it('promedio de los últimos n meses', () => {
    const pts = [100, 200, 300, 400].map((expense, i) => ({ month: `2026-0${i + 1}`, income: 0, expense, savings: -expense }));
    expect(averageOf(pts, 3, 'expense')).toBe(300);
    expect(averageOf(pts, 12, 'expense')).toBe(250);
    expect(averageOf([], 3, 'expense')).toBe(0);
  });
  it('tasa de ahorro', () => {
    expect(savingsRate(1000, 750)).toBe(25);
    expect(savingsRate(0, 10)).toBeNull();
  });
  it('flujo proyectado suma cuotas + recurrentes + variable', () => {
    const p = projectCashflow({
      months: ['2027-01', '2027-02'],
      installmentsByMonth: new Map([['2027-01', 1000]]),
      recurringExpenseByMonth: new Map([
        ['2027-01', 500],
        ['2027-02', 500],
      ]),
      recurringIncomeByMonth: new Map(),
      avgVariableExpense: 2000,
      avgVariableIncome: 5000,
    });
    expect(p[0]).toMatchObject({ installments: 1000, recurring: 500, variable: 2000, expense: 3500, income: 5000, net: 1500, savingsRate: 30 });
    expect(p[1]!.expense).toBe(2500);
  });
});

describe('presupuestos', () => {
  const cats = [
    { id: 'serv', parent_id: null },
    { id: 'luz', parent_id: 'serv' },
  ] as Category[];
  const txs = [
    mkTx({ type: 'expense', amount: 6000, category_id: 'luz', date: '2026-12-03' }),
    mkTx({ type: 'expense', amount: 2000, category_id: 'serv', date: '2026-12-04' }),
    mkTx({ type: 'expense', amount: 10, currency: 'USD', fx_rate: 150000, category_id: 'serv', date: '2026-12-05' }), // US$0,10 a $1.500 = $150
    mkTx({ type: 'expense', amount: 9999, category_id: 'serv', date: '2026-11-30' }), // otro mes
    mkTx({ type: 'transfer', amount: 9999, category_id: null, date: '2026-12-05' }),
  ];
  it('lo gastado incluye subcategorías y convierte USD', () => {
    expect(budgetSpent(txs, { scope_id: 'personal', category_id: 'serv', month: '2026-12' }, cats)).toBe(23000);
    expect(budgetSpent(txs, { scope_id: 'personal', category_id: null, month: '2026-12' }, cats)).toBe(23000);
  });
  it('alerta al 80% y proyección según el ritmo', () => {
    const s = budgetStatus(8000, 10000, 80, '2026-12', '2026-12-10');
    expect(s).toMatchObject({ pct: 80, level: 'warn', remaining: 2000, projected: 24800, projectedOver: true });
    expect(budgetStatus(5000, 10000, 80, '2026-12', '2026-12-31').projectedOver).toBe(false);
    expect(budgetStatus(12000, 10000, 80, '2026-11', '2026-12-10')).toMatchObject({ level: 'over', projected: 12000 });
  });
  it('copiar del mes anterior sin duplicar', () => {
    const prev = [
      { scope_id: 'p', category_id: 'a', amount: 1, alert_threshold: 80, month: '2026-11' },
      { scope_id: 'p', category_id: null, amount: 2, alert_threshold: 80, month: '2026-11' },
    ];
    const out = budgetsToCopy(prev, [{ scope_id: 'p', category_id: 'a' }], '2026-12');
    expect(out).toEqual([{ scope_id: 'p', category_id: null, amount: 2, alert_threshold: 80, month: '2026-12' }]);
  });
});

import { describe, expect, it } from 'vitest';
import { buildPeriodSummary, crossScopeFlows } from './summary';
import { mkAccount, mkTx } from './testing';
import type { Category, Scope } from './types';

const scopes = [
  { id: 'per', name: 'Personal' },
  { id: 'vet', name: 'Veterinaria' },
] as Scope[];
const accounts = [
  mkAccount({ id: 'mp', name: 'Mercado Pago', scope_id: 'per', initial_balance: 100000 }),
  mkAccount({ id: 'uala', name: 'Ualá', scope_id: 'vet', initial_balance: 0 }),
];
const categories = [
  { id: 'super', name: 'Supermercado', type: 'expense', scope_id: 'per', parent_id: null },
  { id: 'eco', name: 'Ecografías', type: 'income', scope_id: 'vet', parent_id: null },
  { id: 'insumos', name: 'Insumos', type: 'expense', scope_id: 'vet', parent_id: null },
] as Category[];
const opts = { mode: 'purchase' as const, currency: 'ARS' as const, payDate: () => null };

const txs = [
  mkTx({ type: 'income', amount: 100000000, account_id: 'uala', scope_id: 'vet', category_id: 'eco', date: '2026-12-02' }),
  mkTx({ type: 'expense', amount: 20000000, account_id: 'uala', scope_id: 'per', category_id: 'super', date: '2026-12-03' }), // retiro
  mkTx({ type: 'expense', amount: 5000000, account_id: 'uala', scope_id: 'vet', category_id: 'insumos', date: '2026-12-04' }),
  mkTx({ type: 'expense', amount: 3000000, account_id: 'mp', scope_id: 'vet', category_id: 'insumos', date: '2026-12-05' }), // aporte
  mkTx({ type: 'expense', amount: 1000000, account_id: 'mp', scope_id: 'per', category_id: 'super', date: '2026-12-06' }),
  mkTx({ type: 'transfer', amount: 999, account_id: 'mp', dest_account_id: 'uala', dest_amount: 999, scope_id: 'per', date: '2026-12-07' }),
  mkTx({ type: 'expense', amount: 7, account_id: 'uala', scope_id: 'per', category_id: 'super', date: '2026-11-30' }), // fuera del período
];

describe('gastos cruzados entre ámbitos (retiros)', () => {
  it('detecta gastos personales pagados con cuentas de Veterinaria y viceversa', () => {
    const f = crossScopeFlows(txs, accounts, '2026-12-01', '2026-12-31', opts);
    expect(f.map((x) => [x.kind, x.scopeId, x.accountScopeId, x.total])).toEqual([
      ['expense', 'per', 'vet', 20000000],
      ['expense', 'vet', 'per', 3000000],
    ]);
  });
});

describe('resumen completo del período', () => {
  const s = buildPeriodSummary({ txs, accounts, categories, scopes, from: '2026-12-01', to: '2026-12-31', opts });
  it('totales generales y por ámbito (sin transferencias)', () => {
    expect(s.totals).toMatchObject({ income: 100000000, expense: 29000000, result: 71000000 });
    const per = s.scopes.find((x) => x.scope.id === 'per')!;
    const vet = s.scopes.find((x) => x.scope.id === 'vet')!;
    expect([per.income, per.expense, per.result]).toEqual([0, 21000000, -21000000]);
    expect([vet.income, vet.expense, vet.result]).toEqual([100000000, 8000000, 92000000]);
    expect(per.expenseByAccount).toEqual([
      { accountId: 'uala', total: 20000000 },
      { accountId: 'mp', total: 1000000 },
    ]);
    expect(per.txs).toHaveLength(2);
  });
  it('movimiento de cada cuenta: saldo inicial + entradas − salidas = saldo final', () => {
    const uala = s.scopes.find((x) => x.scope.id === 'vet')!.accounts.find((a) => a.account.id === 'uala')!;
    expect(uala).toMatchObject({ opening: -7, income: 100000000, expense: 25000000, transfersIn: 999, transfersOut: 0 });
    expect(uala.closing).toBe(uala.opening + uala.income - uala.expense + uala.transfersIn - uala.transfersOut + uala.adjustments);
    const mp = s.scopes.find((x) => x.scope.id === 'per')!.accounts.find((a) => a.account.id === 'mp')!;
    expect(mp).toMatchObject({ opening: 100000, expense: 4000000, transfersOut: 999 });
    expect(mp.closing).toBe(100000 - 4000000 - 999);
  });
});

describe('exportar resumen a CSV', () => {
  it('tiene secciones por ámbito, cuentas y detalle', async () => {
    const { summaryToCsv } = await import('./summary');
    const s = buildPeriodSummary({ txs, accounts, categories, scopes, from: '2026-12-01', to: '2026-12-31', opts });
    const csv = summaryToCsv(s, { categories, accounts });
    expect(csv).toContain('Veterinaria;1000000,00;80000,00;920000,00;92');
    expect(csv).toContain('ÁMBITO: PERSONAL');
    expect(csv).toContain('Gasto pagado con cuenta de otro ámbito;Personal;Veterinaria;200000,00;1');
    expect(csv).toContain('Ualá;ARS;-0,07;1000000,00;250000,00;9,99;0,00;0,00;');
    expect(csv).toContain('2026-12-03;Gasto;Supermercado;;Ualá;;-200000,00;ARS');
  });
});

describe('documento del resumen (PDF/Excel)', () => {
  it('solo datos relevantes: sin cuentas sin movimiento ni tablas vacías', async () => {
    const { buildReportDoc } = await import('./reportModel');
    const extra = [...accounts, mkAccount({ id: 'vacia', name: 'Cuenta vacía', scope_id: 'per' })];
    const s = buildPeriodSummary({ txs, accounts: extra, categories, scopes, from: '2026-12-01', to: '2026-12-31', opts });
    const doc = buildReportDoc(s, { categories, accounts: extra, periodLabel: 'Diciembre 2026', includeDetail: true });
    expect(doc.sections.map((x) => x.name)).toEqual(['Resumen', 'Personal', 'Veterinaria', 'Movimientos']);
    const text = JSON.stringify(doc);
    expect(text).not.toContain('Cuenta vacía');
    const per = doc.sections[1]!;
    // Personal no tuvo ingresos: no hay tabla de ingresos.
    expect(per.tables.map((t) => t.title)).toEqual(['Gastos por categoría', 'Gastos según la cuenta con que se pagaron', 'Cuentas de Personal']);
    const result = doc.sections[0]!.tables[0]!;
    expect(result.rows).toEqual([
      ['Personal', 0, 21000000, -21000000, null],
      ['Veterinaria', 100000000, 8000000, 92000000, 92],
    ]);
    expect(doc.sections[3]!.tables[0]!.rows).toHaveLength(5);
  });
});

describe('nombre del archivo exportado', () => {
  it('conserva el texto, sin tildes ni símbolos, y nunca queda vacío', async () => {
    const { safeFileName } = await import('./reportModel');
    expect(safeFileName('Resumen Diciembre 2026', 'pdf')).toBe('Resumen-Diciembre-2026.pdf');
    expect(safeFileName('Resumen 4º trimestre 2026', 'xlsx')).toBe('Resumen-4-trimestre-2026.xlsx');
    expect(safeFileName('Resumen 1 dic 26 – 15 dic 26', 'pdf')).toBe('Resumen-1-dic-26-15-dic-26.pdf');
    expect(safeFileName('', 'pdf')).toBe('Plata.pdf');
  });
});

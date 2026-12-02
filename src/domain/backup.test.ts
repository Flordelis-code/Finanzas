import { describe, expect, it } from 'vitest';
import { daysSince, transactionsToCsv, validateBackup } from './backup';
import { mkAccount, mkTx } from './testing';
import type { Category, Scope } from './types';

const tables = (p: Record<string, unknown[]> = {}) => ({
  scopes: [{ id: 's1', deleted_at: null }],
  accounts: [{ id: 'a1', initial_balance: 0, deleted_at: null }],
  categories: [],
  transactions: [{ id: 't1', amount: 1234, deleted_at: null }, { id: 't2', amount: 5, deleted_at: 'x' }],
  installment_plans: [],
  card_statements: [],
  templates: [],
  recurring_rules: [],
  budgets: [],
  goals: [],
  settings: [],
  ...p,
});

describe('validación de backup', () => {
  it('acepta un backup válido y cuenta filas vivas', () => {
    const r = validateBackup({ app: 'plata', version: 1, exported_at: '', tables: tables() });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.counts.transactions).toBe(1);
  });
  it('rechaza otros archivos, versiones nuevas y montos con decimales', () => {
    expect(validateBackup(null).ok).toBe(false);
    expect(validateBackup({ app: 'otra' }).ok).toBe(false);
    expect(validateBackup({ app: 'plata', version: 99, tables: tables() }).ok).toBe(false);
    expect(validateBackup({ app: 'plata', version: 1, tables: tables({ transactions: [{ id: 'x', amount: 12.5 }] }) }).ok).toBe(false);
    expect(validateBackup({ app: 'plata', version: 1, tables: tables({ accounts: [] }) }).ok).toBe(false);
    expect(validateBackup({ app: 'plata', version: 1, tables: tables({ categories: [{ nope: 1 }] }) }).ok).toBe(false);
  });
});

describe('días desde el último backup', () => {
  it('calcula días enteros', () => {
    expect(daysSince(null)).toBeNull();
    expect(daysSince('2026-12-01T10:00:00Z', new Date('2026-12-09T09:00:00Z'))).toBe(7);
  });
});

describe('CSV de movimientos', () => {
  it('separado por ; con coma decimal, gastos negativos y comillas cuando hace falta', () => {
    const csv = transactionsToCsv(
      [
        mkTx({ date: '2026-12-02', type: 'expense', amount: 123456, account_id: 'a', category_id: 'luz', scope_id: 's', note: 'Factura; diciembre', fx_rate: 165990 }),
        mkTx({ date: '2026-12-01', type: 'income', amount: 5000000, account_id: 'a', category_id: 'eco', scope_id: 's', tags: ['campo'] }),
        mkTx({ date: '2026-12-03', type: 'expense', amount: 1, deleted_at: 'x' }),
      ],
      {
        accounts: [mkAccount({ id: 'a', name: 'Efectivo ARS' })],
        categories: [
          { id: 'serv', parent_id: null, name: 'Servicios' },
          { id: 'luz', parent_id: 'serv', name: 'Luz' },
          { id: 'eco', parent_id: null, name: 'Ecografías' },
        ] as Category[],
        scopes: [{ id: 's', name: 'Personal' }] as Scope[],
      },
    );
    const lines = csv.replace('﻿', '').trim().split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]!.startsWith('Fecha;Tipo;Monto;Moneda')).toBe(true);
    expect(lines[1]).toContain('2026-12-01;Ingreso;50000,00;ARS;Efectivo ARS');
    expect(lines[1]).toContain(';campo;');
    expect(lines[2]).toContain('2026-12-02;Gasto;-1234,56;ARS;Efectivo ARS;;;;Servicios;Luz;Personal;"Factura; diciembre"');
    expect(lines[2]).toContain(';1659,90;mep;');
  });
});

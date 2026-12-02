import { describe, expect, it } from 'vitest';
import { emergencyTarget, goalPct, monthlyNeeded, monthsCovered, monthsUntil } from './goals';
import { guessMapping, mapRows, parseAmountFlexible, parseCsv, parseDateFlexible, rateOnOrBefore } from './csvImport';
import { mkAccount, mkTx } from './testing';
import type { Category } from './types';

describe('objetivos', () => {
  it('fondo de emergencia = 6 × gasto promedio, y meses cubiertos', () => {
    expect(emergencyTarget(50000000)).toBe(300000000);
    expect(monthsCovered(125000000, 50000000)).toBe(2.5);
    expect(monthsCovered(10, 0)).toBeNull();
  });
  it('porcentaje y ahorro mensual necesario (redondeo hacia arriba)', () => {
    expect(goalPct(2500, 10000)).toBe(25);
    expect(goalPct(12000, 10000)).toBe(120);
    expect(monthsUntil('2026-12-02', '2027-06-02')).toBe(6);
    expect(monthsUntil('2026-12-02', '2027-06-01')).toBe(5);
    expect(monthlyNeeded(0, 100, '2026-12-02', '2027-01-02')).toBe(100);
    expect(monthlyNeeded(0, 1000, '2026-12-02', '2027-03-02')).toBe(334);
    expect(monthlyNeeded(1000, 1000, '2026-12-02', '2027-03-02')).toBe(0);
    expect(monthlyNeeded(0, 1000, '2026-12-02', null)).toBeNull();
  });
});

describe('parseo de CSV', () => {
  it('detecta separador, comillas y BOM', () => {
    expect(parseCsv('﻿a;b;c\r\n1;"x; y";3\n')).toEqual([
      ['a', 'b', 'c'],
      ['1', 'x; y', '3'],
    ]);
    expect(parseCsv('a,b\n"di ""hola""",2')).toEqual([
      ['a', 'b'],
      ['di "hola"', '2'],
    ]);
  });
  it('fechas en formatos comunes', () => {
    expect(parseDateFlexible('31/12/2026')).toBe('2026-12-31');
    expect(parseDateFlexible('1-2-26')).toBe('2026-02-01');
    expect(parseDateFlexible('2026-03-05')).toBe('2026-03-05');
    expect(parseDateFlexible('30/02/2026')).toBeNull();
    expect(parseDateFlexible('hola')).toBeNull();
  });
  it('montos en formato argentino, inglés y contable', () => {
    expect(parseAmountFlexible('$ 1.234,56')).toBe(123456);
    expect(parseAmountFlexible('-1234,5')).toBe(-123450);
    expect(parseAmountFlexible('1234.56')).toBe(123456);
    expect(parseAmountFlexible('1,234.56')).toBe(123456);
    expect(parseAmountFlexible('1.234')).toBe(123400);
    expect(parseAmountFlexible('1.234.567')).toBe(123456700);
    expect(parseAmountFlexible('(500,00)')).toBe(-50000);
    expect(parseAmountFlexible('US$ 10')).toBe(1000);
    expect(parseAmountFlexible('abc')).toBeNull();
    expect(parseAmountFlexible('1,2345')).toBeNull();
  });
  it('adivina columnas por el encabezado', () => {
    expect(guessMapping(['Fecha', 'Descripción', 'Importe', 'Categoría', 'Cuenta'])).toEqual({
      date: 0, note: 1, amount: 2, category: 3, account: 4,
    });
  });
  it('cotización del día o la anterior', () => {
    const s = [
      { date: '2026-01-01', sell: 100 },
      { date: '2026-01-05', sell: 110 },
    ];
    expect(rateOnOrBefore(s, '2026-01-04')).toBe(100);
    expect(rateOnOrBefore(s, '2026-01-05')).toBe(110);
    expect(rateOnOrBefore(s, '2025-12-01')).toBe(100);
  });
});

describe('mapeo de filas a movimientos', () => {
  const accounts = [mkAccount({ id: 'cash', name: 'Efectivo ARS' }), mkAccount({ id: 'mp', name: 'Mercado Pago', type: 'wallet' })];
  const categories = [
    { id: 'super', name: 'Supermercado', type: 'expense', scope_id: 'p', parent_id: null },
    { id: 'serv', name: 'Servicios', type: 'expense', scope_id: 'p', parent_id: null },
    { id: 'luz', name: 'Luz', type: 'expense', scope_id: 'p', parent_id: 'serv' },
    { id: 'varios', name: 'Varios', type: 'expense', scope_id: 'p', parent_id: null },
    { id: 'eco', name: 'Ecografías', type: 'income', scope_id: 'v', parent_id: null },
    { id: 'otros', name: 'Otros ingresos', type: 'income', scope_id: 'p', parent_id: null },
  ] as Category[];
  const opts = {
    hasHeader: true,
    signMode: 'sign' as const,
    defaultAccountId: 'cash',
    defaultExpenseCategoryId: 'varios',
    defaultIncomeCategoryId: 'otros',
  };
  const rows = parseCsv(
    [
      'Fecha;Detalle;Monto;Categoría;Subcategoría;Cuenta',
      '01/11/2026;Coto;-45.000,50;Supermercado;;Mercado Pago',
      '02/11/2026;Factura;-12000;Servicios;Luz;',
      '05/11/2026;Eco perro;80.000;Ecografías;;',
      '06/11/2026;Algo raro;-100;Inexistente;;',
      '07/11/2026;;0;;;',
      'mal;x;-1;;;',
      '01/11/2026;Coto;-45.000,50;Supermercado;;Mercado Pago',
    ].join('\n'),
  );
  const mapping = { date: 0, note: 1, amount: 2, category: 3, subcategory: 4, account: 5 };

  it('mapea tipo por signo, categoría/subcategoría, cuenta y ámbito', () => {
    const r = mapRows(rows, { ...opts, mapping }, { accounts, categories, existing: [] });
    expect(r.drafts.map((d) => [d.type, d.amount, d.category_id, d.account_id, d.scope_id])).toEqual([
      ['expense', 4500050, 'super', 'mp', 'p'],
      ['expense', 1200000, 'luz', 'cash', 'p'],
      ['income', 8000000, 'eco', 'cash', 'v'],
      ['expense', 10000, 'varios', 'cash', 'p'],
      ['expense', 4500050, 'super', 'mp', 'p'],
    ]);
    expect(r.drafts[3]!.categoryGuessed).toBe(true);
    expect(r.skipped).toEqual([{ row: 6, reason: 'Monto cero' }]);
    expect(r.errors.map((e) => e.row)).toEqual([7]);
    // La última fila repite la primera: duplicada.
    expect(r.drafts.map((d) => d.duplicate)).toEqual([false, false, false, false, true]);
  });

  it('no duplica lo que ya está cargado', () => {
    const existing = [mkTx({ date: '2026-11-02', type: 'expense', amount: 1200000, account_id: 'cash', note: 'factura' })];
    const r = mapRows(rows, { ...opts, mapping }, { accounts, categories, existing });
    expect(r.drafts[1]!.duplicate).toBe(true);
  });

  it('modo "todo es gasto" y transferencias se saltean', () => {
    const r2 = parseCsv('Fecha;Monto;Tipo\n01/11/2026;500;\n02/11/2026;300;Transferencia\n03/11/2026;200;Ingreso');
    const r = mapRows(r2, { ...opts, signMode: 'all-expense', mapping: { date: 0, amount: 1, type: 2 } }, { accounts, categories, existing: [] });
    expect(r.drafts.map((d) => d.type)).toEqual(['expense', 'income']);
    expect(r.skipped[0]!.reason).toMatch(/Transferencia/);
  });
});

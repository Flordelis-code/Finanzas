import { describe, expect, it } from 'vitest';
import {
  addPeriods, closeDateOf, dueDateAfter, periodFor, planInstallments, statementDates, statementTotal,
  type StatementOverrides,
} from './statements';
import { mkTx } from './testing';

describe('fechas de resumen', () => {
  it('cierre en el día configurado (31 → último día del mes)', () => {
    expect(closeDateOf('2026-11', 25)).toBe('2026-11-25');
    expect(closeDateOf('2027-02', 31)).toBe('2027-02-28');
  });
  it('vencimiento: el primer día de vencimiento posterior al cierre', () => {
    expect(dueDateAfter('2026-11-25', 5)).toBe('2026-12-05');
    expect(dueDateAfter('2026-11-02', 15)).toBe('2026-11-15');
    expect(dueDateAfter('2026-12-28', 10)).toBe('2027-01-10');
  });
  it('override del banco gana', () => {
    const o: StatementOverrides = new Map([['2026-11', { close_date: '2026-11-27', due_date: '2026-12-09' }]]);
    expect(statementDates('2026-11', 25, 5, o)).toEqual({ close_date: '2026-11-27', due_date: '2026-12-09' });
  });
  it('addPeriods cruza años', () => {
    expect(addPeriods('2026-11', 3)).toBe('2027-02');
    expect(addPeriods('2026-01', -1)).toBe('2025-12');
  });
});

describe('a qué resumen va un consumo', () => {
  it('antes o el día del cierre → ese mes; después → el siguiente', () => {
    expect(periodFor('2026-11-24', 25)).toBe('2026-11');
    expect(periodFor('2026-11-25', 25)).toBe('2026-11');
    expect(periodFor('2026-11-26', 25)).toBe('2026-12');
    expect(periodFor('2026-12-28', 25)).toBe('2027-01');
  });
  it('respeta cierres corridos a mano', () => {
    // Noviembre cerró el 28 en vez del 25: una compra del 27 entra en noviembre.
    const late: StatementOverrides = new Map([['2026-11', { close_date: '2026-11-28' }]]);
    expect(periodFor('2026-11-27', 25, late)).toBe('2026-11');
    // Diciembre cerró antes (el 20): una compra del 22/12 va a enero.
    const early: StatementOverrides = new Map([['2026-12', { close_date: '2026-12-20' }]]);
    expect(periodFor('2026-12-22', 25, early)).toBe('2027-01');
    // Noviembre cerró el 2/12 (corrido al mes siguiente): una compra del 1/12 es de noviembre.
    const spill: StatementOverrides = new Map([['2026-11', { close_date: '2026-12-02' }]]);
    expect(periodFor('2026-12-01', 25, spill)).toBe('2026-11');
  });
});

describe('compras en cuotas', () => {
  it('6 cuotas ANTES del cierre: la 1ª en el resumen de este mes', () => {
    const plan = planInstallments(60000000, 6, '2026-11-20', 25);
    expect(plan.map((l) => l.period)).toEqual(['2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04']);
    expect(plan.every((l) => l.amount === 10000000)).toBe(true);
  });
  it('6 cuotas DESPUÉS del cierre: la 1ª en el resumen del mes siguiente', () => {
    const plan = planInstallments(60000000, 6, '2026-11-26', 25);
    expect(plan.map((l) => l.period)).toEqual(['2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05']);
  });
  it('el resto de centavos va a la cuota 1 y suma el total', () => {
    const plan = planInstallments(100000, 3, '2026-11-01', 25);
    expect(plan.map((l) => l.amount)).toEqual([33334, 33333, 33333]);
    expect(plan.reduce((a, l) => a + l.amount, 0)).toBe(100000);
    expect(plan.map((l) => l.number)).toEqual([1, 2, 3]);
  });
  it('1 cuota = un pago', () => {
    expect(planInstallments(500, 1, '2026-11-30', 25)).toEqual([{ number: 1, amount: 500, period: '2026-12' }]);
  });
});

describe('total del resumen', () => {
  it('suma consumos, resta devoluciones, separa monedas e ignora pagos', () => {
    const t = statementTotal([
      mkTx({ type: 'expense', amount: 10000 }),
      mkTx({ type: 'expense', amount: 999, currency: 'USD' }),
      mkTx({ type: 'income', amount: 2500 }), // devolución
      mkTx({ type: 'transfer', amount: 50000 }), // pago: no va
      mkTx({ type: 'expense', amount: 7777, deleted_at: 'x' }),
    ]);
    expect(t).toEqual({ ARS: 7500, USD: 999 });
  });
});

describe('estado de pago del resumen', () => {
  it('sin pagar, parcial, pagado y marcado a mano', async () => {
    const { paymentStatus } = await import('./statements');
    const total = { ARS: 1000, USD: 50 };
    expect(paymentStatus(total, { ARS: 0, USD: 0 }, false).status).toBe('unpaid');
    expect(paymentStatus(total, { ARS: 1000, USD: 0 }, false)).toEqual({ status: 'partial', remaining: { ARS: 0, USD: 50 } });
    expect(paymentStatus(total, { ARS: 1200, USD: 50 }, false)).toEqual({ status: 'paid', remaining: { ARS: 0, USD: 0 } });
    expect(paymentStatus(total, { ARS: 0, USD: 0 }, true).status).toBe('paid');
  });
});

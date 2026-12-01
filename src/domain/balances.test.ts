import { describe, expect, it } from 'vitest';
import { adjustmentAmount, computeBalances, totalByCurrency } from './balances';
import { pctChange, periodResult } from './results';
import { mkAccount, mkTx } from './testing';

describe('saldos por cuenta', () => {
  const cash = mkAccount({ id: 'cash', initial_balance: 100000 }); // $1.000
  const bank = mkAccount({ id: 'bank', type: 'bank', initial_balance: 500000 });
  const usd = mkAccount({ id: 'usd', currency: 'USD', initial_balance: 10000 }); // US$100
  const card = mkAccount({ id: 'card', type: 'credit_card', initial_balance_usd: 0 });

  it('saldo inicial + ingresos − gastos', () => {
    const b = computeBalances(
      [cash],
      [
        mkTx({ account_id: 'cash', type: 'expense', amount: 25050 }),
        mkTx({ account_id: 'cash', type: 'income', amount: 1000 }),
      ],
    );
    expect(b.get('cash')).toEqual({ ARS: 75950, USD: 0 });
  });

  it('10 gastos seguidos dan el saldo exacto', () => {
    const txs = Array.from({ length: 10 }, (_, i) => mkTx({ account_id: 'cash', amount: 1001 + i }));
    const b = computeBalances([cash], txs);
    expect(b.get('cash')!.ARS).toBe(100000 - (1001 * 10 + 45));
  });

  it('ignora borrados y movimientos posteriores a `until`', () => {
    const b = computeBalances(
      [cash],
      [
        mkTx({ account_id: 'cash', amount: 5000, deleted_at: '2026-01-02T00:00:00Z' }),
        mkTx({ account_id: 'cash', amount: 3000, date: '2026-02-01' }),
      ],
      '2026-01-31',
    );
    expect(b.get('cash')!.ARS).toBe(100000);
  });

  it('transferencia entre cuentas en pesos conserva el total', () => {
    const t = mkTx({ type: 'transfer', account_id: 'bank', dest_account_id: 'cash', amount: 200000, dest_amount: 200000, dest_currency: 'ARS' });
    const b = computeBalances([cash, bank], [t]);
    expect(b.get('bank')!.ARS).toBe(300000);
    expect(b.get('cash')!.ARS).toBe(300000);
    expect(totalByCurrency(b, ['cash', 'bank']).ARS).toBe(600000);
  });

  it('compra de dólares: sale ARS de una cuenta y entra USD en otra', () => {
    const t = mkTx({
      type: 'transfer',
      account_id: 'bank',
      currency: 'ARS',
      amount: 141500,
      dest_account_id: 'usd',
      dest_currency: 'USD',
      dest_amount: 100,
    });
    const b = computeBalances([bank, usd], [t]);
    expect(b.get('bank')).toEqual({ ARS: 358500, USD: 0 });
    expect(b.get('usd')).toEqual({ ARS: 0, USD: 10100 });
  });

  it('tarjeta: saldo dual ARS y USD (deuda negativa)', () => {
    const b = computeBalances(
      [card],
      [
        mkTx({ account_id: 'card', amount: 50000, currency: 'ARS' }),
        mkTx({ account_id: 'card', amount: 1999, currency: 'USD' }),
      ],
    );
    expect(b.get('card')).toEqual({ ARS: -50000, USD: -1999 });
  });

  it('pagar la parte USD de la tarjeta con pesos', () => {
    const b = computeBalances(
      [card, bank],
      [
        mkTx({ account_id: 'card', amount: 1999, currency: 'USD' }),
        mkTx({ type: 'transfer', account_id: 'bank', amount: 29000, currency: 'ARS', dest_account_id: 'card', dest_currency: 'USD', dest_amount: 1999 }),
      ],
    );
    expect(b.get('card')).toEqual({ ARS: 0, USD: 0 });
    expect(b.get('bank')!.ARS).toBe(471000);
  });

  it('ajuste de saldo lleva al saldo real', () => {
    const current = 100000;
    const real = 93050;
    const adj = adjustmentAmount(current, real);
    expect(adj).toBe(-6950);
    const b = computeBalances([cash], [mkTx({ type: 'adjustment', account_id: 'cash', amount: adj })]);
    expect(b.get('cash')!.ARS).toBe(real);
  });
});

describe('resultados del período', () => {
  const f = { from: '2026-01-01', to: '2026-01-31' };
  it('excluye transferencias y ajustes', () => {
    const txs = [
      mkTx({ type: 'income', amount: 1000000 }),
      mkTx({ type: 'expense', amount: 300000 }),
      mkTx({ type: 'transfer', amount: 999999, dest_amount: 999999 }),
      mkTx({ type: 'adjustment', amount: -50000 }),
    ];
    expect(periodResult(txs, f, 'ARS')).toEqual({ income: 1000000, expense: 300000, result: 700000 });
  });
  it('convierte USD con la cotización histórica de cada movimiento', () => {
    const txs = [
      mkTx({ type: 'expense', amount: 100, currency: 'USD', fx_rate: 100000 }), // US$1 a $1.000
      mkTx({ type: 'expense', amount: 100, currency: 'USD', fx_rate: 150000 }), // US$1 a $1.500
    ];
    expect(periodResult(txs, f, 'ARS').expense).toBe(250000);
    expect(periodResult(txs, f, 'USD').expense).toBe(200);
  });
  it('filtra por fecha y ámbito', () => {
    const txs = [
      mkTx({ type: 'expense', amount: 100, scope_id: 'trabajo' }),
      mkTx({ type: 'expense', amount: 200, scope_id: 'personal' }),
      mkTx({ type: 'expense', amount: 400, date: '2026-02-01' }),
    ];
    expect(periodResult(txs, { ...f, scopeId: 'personal' }, 'ARS').expense).toBe(200);
    expect(periodResult(txs, { ...f, scopeId: 'all' }, 'ARS').expense).toBe(300);
  });
  it('variación porcentual', () => {
    expect(pctChange(150, 100)).toBe(50);
    expect(pctChange(50, 100)).toBe(-50);
    expect(pctChange(50, 0)).toBeNull();
  });
});

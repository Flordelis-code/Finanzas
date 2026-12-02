import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { computeBalances } from '@/domain/balances';
import { mkAccount } from '@/domain/testing';
import { db } from './db';
import { mergeCashAccounts, seedId } from './seed';
import { buildTx } from './transactions';
import { emptyTemplate } from './templates';

const ARS = seedId('account:cash-ars');
const USD = seedId('account:cash-usd');

describe('unificar Efectivo ARS + Efectivo USD (instalaciones viejas)', () => {
  it('mueve movimientos, plantillas y saldo inicial, y conserva los saldos', async () => {
    await db.accounts.bulkPut([
      mkAccount({ id: ARS, name: 'Efectivo ARS', currency: 'ARS', initial_balance: 100000 }),
      mkAccount({ id: USD, name: 'Efectivo USD', currency: 'USD', initial_balance: 5000 }),
    ]);
    const base = { currency: 'USD' as const, date: '2026-12-01', scope_id: 's', fx_rate: 150000, fx_type: 'mep' as const };
    const gasto = buildTx({ ...base, type: 'expense', amount: 1000, account_id: USD });
    const compra = buildTx({ ...base, type: 'transfer', currency: 'ARS', amount: 150000, account_id: ARS, dest_account_id: USD, dest_amount: 10000, dest_currency: 'USD' });
    await db.transactions.bulkPut([gasto, compra]);
    await db.templates.put({ ...emptyTemplate('s'), account_id: USD });

    const before = computeBalances(await db.accounts.toArray(), await db.transactions.toArray());
    expect(await mergeCashAccounts()).toBe(true);
    expect(await mergeCashAccounts()).toBe(false); // una sola vez

    const accs = (await db.accounts.toArray()).filter((a) => !a.deleted_at);
    const cash = accs.find((a) => a.id === ARS)!;
    expect(cash).toMatchObject({ name: 'Efectivo', dual_currency: true, initial_balance_usd: 5000 });
    expect(accs.some((a) => a.id === USD)).toBe(false);
    expect((await db.transactions.get(gasto.id))!.account_id).toBe(ARS);
    expect((await db.transactions.get(compra.id))!.dest_account_id).toBe(ARS);
    expect((await db.templates.toArray())[0]!.account_id).toBe(ARS);

    const after = computeBalances(accs, await db.transactions.toArray());
    // El total en pesos y dólares es el mismo que sumando las dos cuentas viejas.
    expect(after.get(ARS)).toEqual({ ARS: before.get(ARS)!.ARS, USD: before.get(USD)!.USD });
  });
});

import 'fake-indexeddb/auto';
import { beforeAll, describe, expect, it } from 'vitest';
import { validateBackup } from '@/domain/backup';
import { buildBackup, restoreBackup, undoRestore } from './backup';
import { db } from './db';
import { ensureSeed, seedId } from './seed';
import { createTx } from './transactions';

const CASH = seedId('account:cash-ars');
const PERSONAL = seedId('scope:personal');

beforeAll(async () => {
  await ensureSeed();
});

describe('backup y restauración', () => {
  it('ida y vuelta: exportar, borrar todo, restaurar y deshacer', async () => {
    const tx = await createTx({
      type: 'expense', amount: 123456, currency: 'ARS', date: '2026-12-02', account_id: CASH,
      scope_id: PERSONAL, fx_rate: 165990, fx_type: 'mep',
    });
    const backup = JSON.parse(JSON.stringify(await buildBackup()));
    const check = validateBackup(backup);
    expect(check.ok).toBe(true);

    // Otro estado: borramos el movimiento y agregamos otro.
    await db.transactions.clear();
    const other = await createTx({
      type: 'income', amount: 1, currency: 'ARS', date: '2026-12-03', account_id: CASH,
      scope_id: PERSONAL, fx_rate: 165990, fx_type: 'mep',
    });

    await restoreBackup(backup);
    expect(await db.transactions.get(tx.id)).toMatchObject({ amount: 123456 });
    expect(await db.transactions.get(other.id)).toBeUndefined();
    expect(await db.accounts.count()).toBe(5);

    expect(await undoRestore()).toBe(true);
    expect(await db.transactions.get(other.id)).toBeDefined();
    expect(await db.transactions.get(tx.id)).toBeUndefined();
  });
});

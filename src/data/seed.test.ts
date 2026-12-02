import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { buildSeed, seedId } from './seed';
import { db } from './db';
import { ensureSeed } from './seed';

describe('datos semilla', () => {
  it('ids determinísticos (dos dispositivos generan lo mismo)', () => {
    const a = buildSeed();
    const b = buildSeed();
    expect(a.categories.map((c) => c.id)).toEqual(b.categories.map((c) => c.id));
    expect(a.accounts.map((c) => c.id)).toEqual(b.accounts.map((c) => c.id));
    expect(seedId('x')).toBe(seedId('x'));
  });
  it('ids únicos y cuentas en 0', () => {
    const s = buildSeed();
    const ids = [...s.scopes, ...s.categories, ...s.accounts].map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(s.accounts.every((a) => a.initial_balance === 0)).toBe(true);
    expect(s.accounts).toHaveLength(5);
    expect(s.accounts.find((a) => a.name === "Efectivo")?.dual_currency).toBe(true);
  });
  it('ensureSeed es idempotente y encola en el outbox', async () => {
    await ensureSeed();
    await ensureSeed();
    const s = buildSeed();
    expect(await db.categories.count()).toBe(s.categories.length);
    expect(await db.accounts.count()).toBe(5);
    expect(await db.outbox.count()).toBe(s.scopes.length + s.categories.length + s.accounts.length + 1);
  });
});

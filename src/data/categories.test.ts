import 'fake-indexeddb/auto';
import { beforeAll, describe, expect, it } from 'vitest';
import { db } from './db';
import { ensureSeed, seedId, SCOPE_PERSONAL, SCOPE_TRABAJO } from './seed';
import { createTx } from './transactions';
import { mergeCategories, reorderCategories, saveCategory } from './categories';

const cat = (scope: string, name: string, type = 'expense') => seedId(`category:${scope}:${type}:${name}`);
const CASH = seedId('account:cash-ars');

const draft = (category_id: string, scope_id: string) => ({
  type: 'expense' as const,
  amount: 1000,
  currency: 'ARS' as const,
  date: '2026-12-01',
  account_id: CASH,
  category_id,
  scope_id,
  fx_rate: 150000,
  fx_type: 'mep' as const,
});

beforeAll(async () => {
  await ensureSeed();
});

describe('ABM de categorías', () => {
  it('fusionar mueve los movimientos al destino (y a su ámbito) y borra el origen', async () => {
    const src = (await db.categories.get(cat(SCOPE_TRABAJO, 'Combustible trabajo')))!;
    const dst = (await db.categories.get(cat(SCOPE_PERSONAL, 'Combustible')))!;
    const t = await createTx(draft(src.id, SCOPE_TRABAJO));
    expect(await mergeCategories(src, dst)).toBe(1);
    expect(await db.transactions.get(t.id)).toMatchObject({ category_id: dst.id, scope_id: SCOPE_PERSONAL });
    expect((await db.categories.get(src.id))!.deleted_at).not.toBeNull();
  });

  it('fusionar un padre re-cuelga sus subcategorías', async () => {
    const serv = (await db.categories.get(cat(SCOPE_PERSONAL, 'Servicios')))!;
    const varios = (await db.categories.get(cat(SCOPE_PERSONAL, 'Varios')))!;
    await mergeCategories(serv, varios);
    const luz = (await db.categories.get(seedId(`category:${SCOPE_PERSONAL}:expense:Servicios/Luz`)))!;
    expect(luz.parent_id).toBe(varios.id);
  });

  it('cambiar el ámbito de una categoría mueve sus movimientos', async () => {
    const gym = (await db.categories.get(cat(SCOPE_PERSONAL, 'Gimnasio/Deporte')))!;
    const t = await createTx(draft(gym.id, SCOPE_PERSONAL));
    expect(await saveCategory({ ...gym, scope_id: SCOPE_TRABAJO })).toBe(1);
    expect((await db.transactions.get(t.id))!.scope_id).toBe(SCOPE_TRABAJO);
  });

  it('reordenar guarda el nuevo orden', async () => {
    const list = (await db.categories.where('scope_id').equals(SCOPE_TRABAJO).toArray())
      .filter((c) => c.type === 'income' && !c.parent_id)
      .sort((a, b) => a.sort_order - b.sort_order);
    await reorderCategories([...list].reverse());
    const again = (await db.categories.bulkGet(list.map((c) => c.id))).map((c) => c!.sort_order);
    expect(again).toEqual(list.map((_, i) => list.length - 1 - i));
  });
});

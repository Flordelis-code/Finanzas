import type { Category, CategoryType, UUID } from '@/domain/types';
import { db } from './db';
import { baseRow, putRow, putRows, softDelete } from './write';

export function newCategory(scopeId: UUID, type: CategoryType, sortOrder: number): Category {
  return {
    ...baseRow(),
    scope_id: scopeId,
    parent_id: null,
    name: '',
    type,
    icon: type === 'expense' ? 'package' : 'coins',
    color: type === 'expense' ? '#64748b' : '#22c55e',
    sort_order: sortOrder,
    archived: false,
  };
}

/**
 * Guarda una categoría. Si cambió de ámbito, sus movimientos (y los de sus subcategorías)
 * pasan al nuevo ámbito, porque el ámbito de un gasto lo define su categoría.
 */
export async function saveCategory(c: Category): Promise<number> {
  const prev = await db.categories.get(c.id);
  const rows: Category[] = [c];
  let moved = 0;
  if (prev && prev.scope_id !== c.scope_id) {
    const kids = (await db.categories.where('parent_id').equals(c.id).toArray()).filter((k) => !k.deleted_at);
    rows.push(...kids.map((k) => ({ ...k, scope_id: c.scope_id })));
    const ids = [c.id, ...kids.map((k) => k.id)];
    const txs = (await db.transactions.where('category_id').anyOf(ids).toArray()).filter((t) => !t.deleted_at);
    await putRows(
      'transactions',
      txs.map((t) => ({ ...t, scope_id: c.scope_id })),
    );
    moved = txs.length;
  }
  await putRows('categories', rows);
  return moved;
}

/** Nuevo orden (lista completa de un grupo, ya ordenada). */
export async function reorderCategories(ordered: Category[]): Promise<void> {
  const changed = ordered.map((c, i) => ({ ...c, sort_order: i })).filter((c, i) => ordered[i]!.sort_order !== c.sort_order);
  await putRows('categories', changed);
}

export async function setArchived(c: Category, archived: boolean): Promise<void> {
  await putRow('categories', { ...c, archived });
}

/**
 * Fusiona `source` dentro de `target`: todos los movimientos, plantillas, planes de cuotas
 * y presupuestos pasan a `target` (y a su ámbito). Las subcategorías de `source` pasan a
 * colgar de `target` (si target es de primer nivel) o de su padre. `source` se borra.
 */
export async function mergeCategories(source: Category, target: Category): Promise<number> {
  if (source.id === target.id) return 0;
  const newParent = target.parent_id ?? target.id;
  const kids = (await db.categories.where('parent_id').equals(source.id).toArray()).filter((k) => !k.deleted_at);
  await putRows(
    'categories',
    kids.filter((k) => k.id !== target.id).map((k) => ({ ...k, parent_id: newParent, scope_id: target.scope_id })),
  );
  const txs = (await db.transactions.where('category_id').equals(source.id).toArray()).filter((t) => !t.deleted_at);
  await putRows(
    'transactions',
    txs.map((t) => ({ ...t, category_id: target.id, scope_id: target.scope_id })),
  );
  const tpls = (await db.templates.toArray()).filter((t) => !t.deleted_at && t.category_id === source.id);
  await putRows(
    'templates',
    tpls.map((t) => ({ ...t, category_id: target.id, scope_id: target.scope_id })),
  );
  const plans = (await db.installment_plans.toArray()).filter((p) => !p.deleted_at && p.category_id === source.id);
  await putRows(
    'installment_plans',
    plans.map((p) => ({ ...p, category_id: target.id, scope_id: target.scope_id })),
  );
  const budgets = (await db.budgets.toArray()).filter((b) => !b.deleted_at && b.category_id === source.id);
  await putRows(
    'budgets',
    budgets.map((b) => ({ ...b, category_id: target.id, scope_id: target.scope_id })),
  );
  await softDelete('categories', [source.id]);
  return txs.length;
}

export async function countUsage(id: UUID): Promise<number> {
  return (await db.transactions.where('category_id').equals(id).toArray()).filter((t) => !t.deleted_at).length;
}

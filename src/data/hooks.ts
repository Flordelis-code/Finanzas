import { useLiveQuery } from 'dexie-react-hooks';
import type { Account, Category, Scope, Settings } from '@/domain/types';
import { db } from './db';
import { SETTINGS_ID } from './seed';

/**
 * Lecturas reactivas desde IndexedDB. Se re-renderizan solas cuando cambian los datos.
 * Devuelven [] mientras cargan (milisegundos): nunca mostramos spinners.
 */
const bySort = <T extends { sort_order: number }>(a: T, b: T) => a.sort_order - b.sort_order;

export function useScopes(): Scope[] {
  return (
    useLiveQuery(async () => (await db.scopes.toArray()).filter((s) => !s.deleted_at && !s.archived).sort(bySort), []) ??
    []
  );
}

export function useAccounts(opts: { includeArchived?: boolean } = {}): Account[] {
  const { includeArchived = false } = opts;
  return (
    useLiveQuery(
      async () =>
        (await db.accounts.toArray()).filter((a) => !a.deleted_at && (includeArchived || !a.archived)).sort(bySort),
      [includeArchived],
    ) ?? []
  );
}

export function useCategories(opts: { includeArchived?: boolean } = {}): Category[] {
  const { includeArchived = false } = opts;
  return (
    useLiveQuery(
      async () =>
        (await db.categories.toArray()).filter((c) => !c.deleted_at && (includeArchived || !c.archived)).sort(bySort),
      [includeArchived],
    ) ?? []
  );
}

export function useSettings(): Settings | undefined {
  return useLiveQuery(() => db.settings.get(SETTINGS_ID), []);
}

export function useOutboxCount(): number {
  return useLiveQuery(() => db.outbox.count(), []) ?? 0;
}

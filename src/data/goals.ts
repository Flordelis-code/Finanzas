import { useLiveQuery } from 'dexie-react-hooks';
import type { Goal, UUID } from '@/domain/types';
import { db } from './db';
import { baseRow, putRow, softDelete } from './write';

export function useGoals(): Goal[] {
  return useLiveQuery(async () => (await db.goals.toArray()).filter((g) => !g.deleted_at && !g.archived), []) ?? [];
}

export function newGoal(kind: Goal['kind'], accountIds: UUID[]): Goal {
  return {
    ...baseRow(),
    name: kind === 'emergency_fund' ? 'Fondo de emergencia' : '',
    kind,
    target_amount: null,
    currency: kind === 'emergency_fund' ? 'USD' : 'ARS',
    account_ids: accountIds,
    target_date: null,
    archived: false,
  };
}

export async function saveGoal(g: Goal): Promise<void> {
  await putRow('goals', g);
}

export async function deleteGoal(id: UUID): Promise<void> {
  await softDelete('goals', [id]);
}

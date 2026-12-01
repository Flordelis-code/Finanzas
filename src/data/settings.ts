import type { Settings } from '@/domain/types';
import { db } from './db';
import { SETTINGS_ID } from './seed';
import { putRow } from './write';

export async function updateSettings(patch: Partial<Omit<Settings, 'id'>>): Promise<void> {
  const cur = await db.settings.get(SETTINGS_ID);
  if (!cur) return;
  await putRow('settings', { ...cur, ...patch, id: SETTINGS_ID });
}

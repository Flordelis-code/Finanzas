import { useLiveQuery } from 'dexie-react-hooks';
import { BACKUP_APP, BACKUP_TABLES, BACKUP_VERSION, transactionsToCsv, type BackupFile } from '@/domain/backup';
import type { SyncTable } from '@/domain/types';
import { db } from './db';

const LAST_BACKUP_KEY = 'last_backup_at';
const PRE_RESTORE_KEY = 'pre_restore_backup';

export async function buildBackup(): Promise<BackupFile> {
  const tables = {} as Record<SyncTable, unknown[]>;
  for (const t of BACKUP_TABLES) tables[t] = await db.table(t).toArray();
  return { app: BACKUP_APP, version: BACKUP_VERSION, exported_at: new Date().toISOString(), tables };
}

export function backupFileName(date: string): string {
  return `plata-backup-${date}.json`;
}

/**
 * Reemplaza TODOS los datos por los del backup. Antes guarda una copia de lo actual
 * en el dispositivo para poder deshacer.
 */
export async function restoreBackup(backup: BackupFile): Promise<void> {
  const current = await buildBackup();
  const tables = BACKUP_TABLES.map((t) => db.table(t));
  await db.transaction('rw', [...tables, db.kv, db.outbox], async () => {
    await db.kv.put({ key: PRE_RESTORE_KEY, value: current });
    for (const t of BACKUP_TABLES) {
      await db.table(t).clear();
      const rows = backup.tables[t] ?? [];
      if (rows.length) await db.table(t).bulkPut(rows);
    }
    // Para la sincronización futura: todo lo restaurado queda pendiente de subir.
    await db.outbox.clear();
    const now = new Date().toISOString();
    for (const t of BACKUP_TABLES) {
      const rows = (backup.tables[t] ?? []) as { id: string }[];
      if (rows.length) await db.outbox.bulkAdd(rows.map((r) => ({ table: t, row_id: r.id, queued_at: now })));
    }
    await db.kv.put({ key: 'seeded_v1', value: now });
  });
}

/** Vuelve a los datos que había antes de la última restauración. */
export async function undoRestore(): Promise<boolean> {
  const snap = (await db.kv.get(PRE_RESTORE_KEY))?.value as BackupFile | undefined;
  if (!snap) return false;
  await restoreBackup(snap);
  await db.kv.delete(PRE_RESTORE_KEY);
  return true;
}

export function useHasPreRestore(): boolean {
  return !!useLiveQuery(() => db.kv.get(PRE_RESTORE_KEY), []);
}

export async function markBackupDone(): Promise<void> {
  await db.kv.put({ key: LAST_BACKUP_KEY, value: new Date().toISOString() });
}

/** ISO del último backup; null = nunca; undefined = cargando. */
export function useLastBackup(): string | null | undefined {
  return useLiveQuery(async () => ((await db.kv.get(LAST_BACKUP_KEY))?.value as string | undefined) ?? null, []);
}

export async function buildCsv(): Promise<string> {
  const [txs, accounts, categories, scopes] = await Promise.all([
    db.transactions.toArray(),
    db.accounts.toArray(),
    db.categories.toArray(),
    db.scopes.toArray(),
  ]);
  return transactionsToCsv(txs, { accounts, categories, scopes });
}

/**
 * Comparte el archivo con el menú del celular (Drive, WhatsApp, mail…). Si el navegador
 * no lo permite, lo descarga. Devuelve 'shared' | 'downloaded' | 'cancelled'.
 */
export async function shareOrDownload(content: string | Blob, fileName: string, mime: string, preferDownload = false): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([content], fileName, { type: mime });
  if (!preferDownload && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: fileName });
      return 'shared';
    } catch (e) {
      if ((e as DOMException).name === 'AbortError') return 'cancelled';
      // Otros errores: caemos a la descarga.
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}

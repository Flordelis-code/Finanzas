import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { useLastBackup } from '@/data/backup';
import { db } from '@/data/db';
import { daysSince } from '@/domain/backup';

const EVERY_DAYS = 7;

/** Recordatorio de backup: si nunca se hizo (y ya hay movimientos) o pasó más de una semana. */
export function BackupReminder() {
  const last = useLastBackup();
  const txCount = useLiveQuery(() => db.transactions.count(), []) ?? 0;
  if (last === undefined || txCount === 0) return null;
  const days = daysSince(last);
  if (days !== null && days < EVERY_DAYS) return null;
  return (
    <Link to="/backup" className="flex items-center gap-3 rounded-2xl border border-sky-500/40 bg-surface p-3">
      <span className="text-2xl" aria-hidden="true">
        💾
      </span>
      <span className="min-w-0 flex-1 text-sm">
        <span className="block font-medium">{days === null ? 'Todavía no hiciste ningún backup' : `Hace ${days} días que no hacés backup`}</span>
        <span className="block text-xs text-muted">Tus datos están solo en este celular. Tocá para guardar una copia.</span>
      </span>
      <span className="shrink-0 rounded-lg bg-brand px-3 py-2 text-sm font-medium text-white">Backup</span>
    </Link>
  );
}

import { useEffect, useState } from 'react';
import { useOutboxCount } from '@/data/hooks';

export function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

/**
 * Indicador discreto de estado. Hasta la fase 7 (sync) los cambios quedan "guardados en el
 * dispositivo"; después mostrará sincronizado / pendiente (n) / sin conexión.
 */
export function SyncBadge() {
  const online = useOnline();
  const pending = useOutboxCount();
  const { dot, label } = !online
    ? { dot: 'bg-slate-500', label: 'Sin conexión' }
    : pending > 0
      ? { dot: 'bg-amber-400', label: 'Guardado en el dispositivo' }
      : { dot: 'bg-emerald-400', label: 'Sincronizado' };
  return (
    <span className="flex items-center gap-1.5 text-xs text-muted" role="status" title={label}>
      <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden="true" />
      <span className="sr-only sm:not-sr-only">{label}</span>
    </span>
  );
}

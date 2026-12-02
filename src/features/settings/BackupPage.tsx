import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatDistanceToNow, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import {
  backupFileName, buildBackup, buildCsv, markBackupDone, restoreBackup, shareOrDownload, undoRestore, useHasPreRestore, useLastBackup,
} from '@/data/backup';
import { validateBackup, type BackupCheck } from '@/domain/backup';
import { todayISO } from '@/ui/dates';
import { Card, PageHeader } from '@/ui/Page';
import { haptic, useToast } from '@/ui/Toast';

export function BackupPage() {
  const last = useLastBackup();
  const hasUndo = useHasPreRestore();
  const toast = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Extract<BackupCheck, { ok: true }> | null>(null);

  async function backup(preferDownload: boolean) {
    setBusy(true);
    try {
      const json = JSON.stringify(await buildBackup());
      const r = await shareOrDownload(json, backupFileName(todayISO()), 'application/json', preferDownload);
      if (r === 'cancelled') return;
      await markBackupDone();
      haptic(20);
      toast(r === 'shared' ? 'Backup listo' : 'Backup descargado en el celular');
    } finally {
      setBusy(false);
    }
  }

  async function csv() {
    setBusy(true);
    try {
      const r = await shareOrDownload(await buildCsv(), `plata-movimientos-${todayISO()}.csv`, 'text/csv', false);
      if (r !== 'cancelled') toast('CSV listo');
    } finally {
      setBusy(false);
    }
  }

  async function pickFile(f: File | undefined) {
    if (!f) return;
    try {
      const check = validateBackup(JSON.parse(await f.text()));
      if (!check.ok) return toast(check.error);
      setPending(check);
    } catch {
      toast('No se pudo leer el archivo. ¿Es un backup de Plata (.json)?');
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  async function confirmRestore() {
    if (!pending) return;
    setBusy(true);
    try {
      await restoreBackup(pending.backup);
      setPending(null);
      haptic(30);
      toast('Datos restaurados');
    } finally {
      setBusy(false);
    }
  }

  async function undo() {
    if (!window.confirm('¿Volver a los datos que tenías antes de restaurar?')) return;
    if (await undoRestore()) toast('Restauración deshecha');
  }

  const lastText =
    last === undefined
      ? ''
      : last === null
        ? 'Nunca hiciste un backup.'
        : `Último backup ${formatDistanceToNow(parseISO(last), { locale: es, addSuffix: true })}.`;

  return (
    <>
      <PageHeader title="Backup y datos" back />
      <div className="space-y-3 px-4 pb-6">
        <Card className="space-y-3">
          <div>
            <h2 className="font-medium">Copia de seguridad</h2>
            <p className="text-sm text-muted">
              Tus datos viven solo en este celular. Guardá una copia fuera de él: Google Drive, WhatsApp a vos mismo o mail.
            </p>
            <p className={`mt-1 text-sm ${last === null ? 'text-amber-400' : 'text-muted'}`}>{lastText}</p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void backup(false)}
            className="min-h-12 w-full rounded-xl bg-brand font-semibold text-white disabled:opacity-40"
          >
            Hacer backup y compartir
          </button>
          <button type="button" disabled={busy} onClick={() => void backup(true)} className="min-h-11 w-full rounded-xl bg-surface-2 text-sm">
            Solo descargar al celular
          </button>
          <p className="text-xs text-muted">
            Tip: en el menú de compartir elegí <b>Drive</b> → carpeta “Plata”. Así, si cambiás de celular, lo restaurás desde ahí.
          </p>
        </Card>

        <Card className="space-y-3">
          <div>
            <h2 className="font-medium">Restaurar</h2>
            <p className="text-sm text-muted">Reemplaza TODOS los datos de este celular por los del backup. Antes se guarda una copia de lo actual por si querés deshacer.</p>
          </div>
          <input ref={fileInput} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void pickFile(e.target.files?.[0])} />
          {pending ? (
            <div className="space-y-2 rounded-xl bg-surface-2 p-3 text-sm">
              <p>
                Backup del <b>{new Date(pending.backup.exported_at).toLocaleString('es-AR')}</b>:
              </p>
              <ul className="text-xs text-muted">
                <li>{pending.counts.transactions} movimientos</li>
                <li>
                  {pending.counts.accounts} cuentas · {pending.counts.categories} categorías · {pending.counts.templates} plantillas · {pending.counts.budgets} presupuestos
                </li>
              </ul>
              <div className="flex gap-2">
                <button type="button" onClick={() => setPending(null)} className="min-h-11 flex-1 rounded-xl bg-surface">
                  Cancelar
                </button>
                <button type="button" disabled={busy} onClick={() => void confirmRestore()} className="min-h-11 flex-1 rounded-xl bg-expense font-semibold text-white disabled:opacity-40">
                  Reemplazar mis datos
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => fileInput.current?.click()} className="min-h-11 w-full rounded-xl bg-surface-2 text-sm">
              Elegir archivo de backup (.json)
            </button>
          )}
          {hasUndo && (
            <button type="button" onClick={() => void undo()} className="min-h-11 w-full text-sm text-brand">
              Deshacer la última restauración
            </button>
          )}
        </Card>

        <Card className="space-y-2">
          <h2 className="font-medium">Exportar a Excel</h2>
          <p className="text-sm text-muted">
            Para un resumen por ámbito (Personal / Veterinaria) con cuentas, retiros y detalle, usá{' '}
            <Link to="/reportes/resumen" className="text-brand">
              Resumen completo
            </Link>
            .
          </p>
          <p className="text-sm text-muted">Todos los movimientos en CSV (separado por “;” y con coma decimal, listo para Excel o Google Sheets).</p>
          <button type="button" disabled={busy} onClick={() => void csv()} className="min-h-11 w-full rounded-xl bg-surface-2 text-sm">
            Exportar movimientos (CSV)
          </button>
        </Card>

        <Card className="space-y-2">
          <h2 className="font-medium">Importar históricos</h2>
          <p className="text-sm text-muted">Traé movimientos viejos desde un CSV (Excel, Google Sheets u otra app), eligiendo qué es cada columna.</p>
          <Link to="/importar" className="flex min-h-11 w-full items-center justify-center rounded-xl bg-surface-2 text-sm">
            Importar desde CSV
          </Link>
        </Card>
      </div>
    </>
  );
}

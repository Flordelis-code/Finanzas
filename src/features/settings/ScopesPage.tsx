import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/data/db';
import { putRow, baseRow } from '@/data/write';
import type { Scope } from '@/domain/types';
import { Card, PageHeader } from '@/ui/Page';
import { useToast } from '@/ui/Toast';
import { Glyph } from '@/ui/glyphs';

const ICONS = ['user', 'paw-print', 'house', 'tractor', 'plane', 'graduation-cap', 'heart', 'briefcase'];

export function ScopesPage() {
  const scopes = useLiveQuery(async () => (await db.scopes.toArray()).filter((s) => !s.deleted_at).sort((a, b) => a.sort_order - b.sort_order)) ?? [];
  const [name, setName] = useState('');
  const toast = useToast();

  async function add() {
    if (!name.trim()) return;
    const s: Scope = {
      ...baseRow(),
      name: name.trim(),
      icon: ICONS[scopes.length % ICONS.length]!,
      color: '#94a3b8',
      sort_order: scopes.length,
      archived: false,
    };
    await putRow('scopes', s);
    setName('');
    toast(`Ámbito "${s.name}" creado`);
  }

  async function rename(s: Scope) {
    const n = window.prompt('Nuevo nombre', s.name)?.trim();
    if (n) await putRow('scopes', { ...s, name: n });
  }

  return (
    <>
      <PageHeader title="Ámbitos" back />
      <div className="space-y-3 px-4">
        <p className="text-sm text-muted">
          Cada cuenta, categoría y movimiento pertenece a un ámbito. Arriba en Inicio elegís cuál ver (o Todo).
        </p>
        <Card className="!p-0">
          <ul className="divide-y divide-[var(--border)]">
            {scopes.map((s) => (
              <li key={s.id} className="flex min-h-14 items-center gap-3 px-4">
                <Glyph icon={s.icon} color={s.color} size={32} />
                <span className={`flex-1 ${s.archived ? 'text-muted line-through' : ''}`}>{s.name}</span>
                <button type="button" onClick={() => void rename(s)} className="min-h-11 px-2 text-sm text-brand">
                  Renombrar
                </button>
                <button
                  type="button"
                  onClick={() => void putRow('scopes', { ...s, archived: !s.archived })}
                  className="min-h-11 px-2 text-sm text-muted"
                >
                  {s.archived ? 'Reactivar' : 'Archivar'}
                </button>
              </li>
            ))}
          </ul>
        </Card>
        <div className="flex gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nuevo ámbito (ej: Campo)"
            className="min-h-11 flex-1 rounded-xl border border-app bg-surface px-3 outline-none focus:ring-2 focus:ring-brand"
          />
          <button type="button" onClick={() => void add()} className="min-h-11 rounded-xl bg-brand px-4 font-medium text-white">
            Agregar
          </button>
        </div>
      </div>
    </>
  );
}

import { useEffect, useState } from 'react';
import { countUsage, mergeCategories, saveCategory, setArchived } from '@/data/categories';
import { useCategories, useScopes } from '@/data/hooks';
import type { Category } from '@/domain/types';
import { useToast } from '@/ui/Toast';

const EMOJIS = [
  '🛒', '🍔', '⛽', '🚌', '🏠', '💡', '🔥', '🚰', '🌐', '📱', '🩺', '💊', '🏋️', '👕', '📺', '🎉', '🎁', '📚', '🧾', '📦',
  '💉', '🛻', '🩻', '🏛️', '🎓', '💻', '🧳', '🐄', '🐾', '🐕', '🐈', '🚚', '📈', '💰', '☕', '🍺', '✈️', '🚗', '🔧', '🐶',
];
const COLORS = ['#f87171', '#fb923c', '#fbbf24', '#34d399', '#22c55e', '#38bdf8', '#60a5fa', '#a78bfa', '#f472b6', '#94a3b8'];

export function CategoryEditSheet({ category, onClose }: { category: Category; onClose: () => void }) {
  const [c, setC] = useState(category);
  const [mode, setMode] = useState<'edit' | 'merge'>('edit');
  const [usage, setUsage] = useState<number | null>(null);
  const all = useCategories();
  const scopes = useScopes();
  const toast = useToast();
  const isNew = !all.some((x) => x.id === category.id);
  const hasKids = all.some((x) => x.parent_id === c.id);

  useEffect(() => {
    if (!isNew) void countUsage(category.id).then(setUsage);
  }, [category.id, isNew]);

  const parents = all.filter((p) => !p.parent_id && p.type === c.type && p.scope_id === c.scope_id && p.id !== c.id);
  const valid = c.name.trim() !== '' && [...c.icon].length >= 1;
  const input = 'min-h-11 w-full rounded-xl border border-app bg-surface-2 px-3 outline-none focus:ring-2 focus:ring-brand';

  async function save() {
    if (!valid) return;
    const moved = await saveCategory({ ...c, name: c.name.trim(), parent_id: hasKids ? null : c.parent_id });
    toast(moved ? `Guardada · ${moved} movimientos pasaron al nuevo ámbito` : isNew ? 'Categoría creada' : 'Categoría guardada');
    onClose();
  }

  async function archive() {
    await setArchived(category, true);
    toast(`${category.name} archivada (los movimientos no se tocan)`);
    onClose();
  }

  async function merge(target: Category) {
    if (!window.confirm(`¿Fusionar "${category.name}" dentro de "${target.name}"? Sus movimientos pasan a ${target.name} y ${category.name} se borra.`)) return;
    const n = await mergeCategories(category, target);
    toast(`Fusionada: ${n} movimientos pasaron a ${target.name}`);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/50" onClick={onClose}>
      <div
        role="dialog"
        aria-label={isNew ? 'Nueva categoría' : 'Editar categoría'}
        className="pb-safe mx-auto max-h-[92dvh] w-full max-w-lg space-y-3 overflow-y-auto rounded-t-3xl bg-surface p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{isNew ? 'Nueva categoría' : mode === 'merge' ? `Fusionar ${category.name} en…` : 'Editar categoría'}</h2>
          {usage !== null && mode === 'edit' && <span className="text-xs text-muted">{usage} movimientos</span>}
        </div>

        {mode === 'merge' ? (
          <>
            <ul className="grid grid-cols-2 gap-1.5">
              {all
                .filter((t) => t.type === category.type && t.id !== category.id && t.parent_id !== category.id)
                .map((t) => (
                  <li key={t.id}>
                    <button type="button" onClick={() => void merge(t)} className="flex min-h-12 w-full items-center gap-2 rounded-xl bg-surface-2 px-2 text-left text-sm">
                      <span className="text-xl">{t.icon}</span>
                      <span className="min-w-0">
                        <span className="block truncate">{t.name}</span>
                        <span className="block truncate text-xs text-muted">{scopes.find((s) => s.id === t.scope_id)?.name}</span>
                      </span>
                    </button>
                  </li>
                ))}
            </ul>
            <button type="button" onClick={() => setMode('edit')} className="min-h-11 w-full text-sm text-muted">
              Volver
            </button>
          </>
        ) : (
          <>
            <div className="flex gap-2">
              <input
                aria-label="Emoji"
                value={c.icon}
                onChange={(e) => setC({ ...c, icon: [...e.target.value].slice(-2).join('') || '' })}
                className="min-h-11 w-14 rounded-xl border border-app bg-surface-2 text-center text-2xl"
              />
              <input className={input} value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} placeholder="Nombre" autoFocus={isNew} />
            </div>
            <div className="flex flex-wrap gap-1">
              {EMOJIS.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => setC({ ...c, icon: e })}
                  className={`flex h-10 w-10 items-center justify-center rounded-lg text-xl ${c.icon === e ? 'bg-brand/25 ring-2 ring-brand' : 'bg-surface-2'}`}
                >
                  {e}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Color">
              {COLORS.map((col) => (
                <button
                  key={col}
                  type="button"
                  role="radio"
                  aria-checked={c.color === col}
                  aria-label={`Color ${col}`}
                  onClick={() => setC({ ...c, color: col })}
                  className={`h-9 w-9 rounded-full ${c.color === col ? 'ring-2 ring-white ring-offset-2 ring-offset-[var(--surface)]' : ''}`}
                  style={{ background: col }}
                />
              ))}
            </div>
            <label className="block space-y-1 text-sm">
              <span className="text-muted">Ámbito</span>
              <select className={input} value={c.scope_id} onChange={(e) => setC({ ...c, scope_id: e.target.value, parent_id: null })}>
                {scopes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.icon} {s.name}
                  </option>
                ))}
              </select>
            </label>
            {!hasKids && (
              <label className="block space-y-1 text-sm">
                <span className="text-muted">Es subcategoría de</span>
                <select className={input} value={c.parent_id ?? ''} onChange={(e) => setC({ ...c, parent_id: e.target.value || null })}>
                  <option value="">— Ninguna (categoría principal) —</option>
                  {parents.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.icon} {p.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={onClose} className="min-h-12 flex-1 rounded-xl bg-surface-2">
                Cancelar
              </button>
              <button type="button" disabled={!valid} onClick={() => void save()} className="min-h-12 flex-[1.5] rounded-xl bg-brand font-semibold text-white disabled:opacity-40">
                Guardar
              </button>
            </div>
            {!isNew && (
              <div className="flex gap-2">
                <button type="button" onClick={() => setMode('merge')} className="min-h-11 flex-1 rounded-xl text-sm text-brand">
                  Fusionar con otra…
                </button>
                <button type="button" onClick={() => void archive()} className="min-h-11 flex-1 rounded-xl text-sm text-muted">
                  Archivar
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

import { useState } from 'react';
import {
  DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { newCategory, reorderCategories, setArchived } from '@/data/categories';
import { useCategories, useScopes } from '@/data/hooks';
import type { Category, CategoryType, UUID } from '@/domain/types';
import { Card, PageHeader } from '@/ui/Page';
import { useToast } from '@/ui/Toast';
import { CategoryEditSheet } from './CategoryEditSheet';

export function CategoriesPage() {
  const all = useCategories({ includeArchived: true });
  const scopes = useScopes();
  const [type, setType] = useState<CategoryType>('expense');
  const [editing, setEditing] = useState<Category | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const toast = useToast();

  const active = all.filter((c) => !c.archived && c.type === type);
  const archived = all.filter((c) => c.archived && c.type === type);

  function create(scopeId: UUID, parentId: UUID | null = null) {
    const siblings = active.filter((c) => c.scope_id === scopeId && c.parent_id === parentId);
    setEditing({ ...newCategory(scopeId, type, siblings.length), parent_id: parentId });
  }

  return (
    <>
      <PageHeader title="Categorías" back />
      <div className="space-y-4 px-4 pb-6">
        <div role="tablist" className="flex gap-1 rounded-full bg-surface-2 p-1">
          {(['expense', 'income'] as const).map((t) => (
            <button
              key={t}
              role="tab"
              type="button"
              aria-selected={type === t}
              onClick={() => setType(t)}
              className={`min-h-10 flex-1 rounded-full text-sm font-medium ${type === t ? 'bg-surface shadow-sm' : 'text-muted'}`}
            >
              {t === 'expense' ? 'Gastos' : 'Ingresos'}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted">Tocá una categoría para editarla, fusionarla o archivarla. Arrastrá ⠿ para reordenar.</p>

        {scopes.map((s) => (
          <Card key={s.id} className="!p-0">
            <div className="flex items-center justify-between px-4 pt-3 pb-1">
              <h2 className="text-sm font-medium text-muted">
                {s.icon} {s.name}
              </h2>
              <button type="button" onClick={() => create(s.id)} className="min-h-11 px-1 text-sm text-brand">
                + Nueva
              </button>
            </div>
            <SortableGroup
              items={active.filter((c) => c.scope_id === s.id && !c.parent_id)}
              all={active}
              onOpen={setEditing}
              onAddChild={(p) => create(s.id, p.id)}
            />
          </Card>
        ))}

        {archived.length > 0 && (
          <div>
            <button type="button" onClick={() => setShowArchived((v) => !v)} className="min-h-11 w-full text-sm text-muted">
              {showArchived ? 'Ocultar archivadas' : `Ver archivadas (${archived.length})`}
            </button>
            {showArchived && (
              <Card className="!p-0">
                <ul className="divide-y divide-[var(--border)]">
                  {archived.map((c) => (
                    <li key={c.id} className="flex min-h-12 items-center gap-3 px-4">
                      <span className="text-xl opacity-60">{c.icon}</span>
                      <span className="flex-1 text-muted">{c.name}</span>
                      <button
                        type="button"
                        onClick={() => void setArchived(c, false).then(() => toast(`${c.name} reactivada`))}
                        className="min-h-11 px-2 text-sm text-brand"
                      >
                        Reactivar
                      </button>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        )}
      </div>
      {editing && <CategoryEditSheet category={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function SortableGroup({
  items,
  all,
  onOpen,
  onAddChild,
}: {
  items: Category[];
  all: Category[];
  onOpen: (c: Category) => void;
  onAddChild: (parent: Category) => void;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  // Orden optimista mientras se guarda.
  const [order, setOrder] = useState<UUID[] | null>(null);
  const sorted = order ? order.map((id) => items.find((c) => c.id === id)).filter((c): c is Category => !!c) : items;
  const shown = sorted.length === items.length ? sorted : items;

  function onDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const from = shown.findIndex((c) => c.id === active.id);
    const to = shown.findIndex((c) => c.id === over.id);
    const next = arrayMove(shown, from, to);
    setOrder(next.map((c) => c.id));
    void reorderCategories(next).then(() => setOrder(null));
  }

  if (items.length === 0) return <p className="px-4 pb-3 text-sm text-muted">Sin categorías.</p>;
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={shown.map((c) => c.id)} strategy={verticalListSortingStrategy}>
        <ul className="divide-y divide-[var(--border)]">
          {shown.map((c) => (
            <SortableRow key={c.id} c={c} kids={all.filter((k) => k.parent_id === c.id)} onOpen={onOpen} onAddChild={onAddChild} />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

function SortableRow({
  c,
  kids,
  onOpen,
  onAddChild,
}: {
  c: Category;
  kids: Category[];
  onOpen: (c: Category) => void;
  onAddChild: (parent: Category) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: c.id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`bg-surface ${isDragging ? 'relative z-10 shadow-xl' : ''}`}
    >
      <div className="flex min-h-12 items-center">
        <button
          type="button"
          aria-label={`Reordenar ${c.name}`}
          className="flex h-12 w-10 shrink-0 touch-none items-center justify-center text-muted"
          {...attributes}
          {...listeners}
        >
          ⠿
        </button>
        <button type="button" onClick={() => onOpen(c)} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 pr-2 text-left">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center text-xl" aria-hidden="true">
            {c.icon}
          </span>
          <span className="truncate">{c.name}</span>
        </button>
        <button
          type="button"
          onClick={() => onAddChild(c)}
          aria-label={`Agregar subcategoría a ${c.name}`}
          className="h-12 shrink-0 px-3 text-xs text-muted"
        >
          + sub
        </button>
      </div>
      {kids.length > 0 && (
        <ul className="mb-2 ml-12 border-l border-app">
          {kids.map((k) => (
            <li key={k.id}>
              <button type="button" onClick={() => onOpen(k)} className="flex min-h-11 w-full items-center gap-2 pl-3 text-left text-sm">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center" aria-hidden="true">
                  {k.icon}
                </span>
                <span className="truncate">{k.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

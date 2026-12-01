import { useCategories, useScopes } from '@/data/hooks';
import type { Category } from '@/domain/types';
import { Card, PageHeader } from '@/ui/Page';

export function CategoriesPage() {
  const categories = useCategories();
  const scopes = useScopes();
  const groups = scopes.flatMap((s) =>
    (['expense', 'income'] as const).map((type) => ({
      key: `${s.id}-${type}`,
      title: `${s.name} · ${type === 'expense' ? 'Gastos' : 'Ingresos'}`,
      items: categories.filter((c) => c.scope_id === s.id && c.type === type),
    })),
  );
  const children = (p: Category) => categories.filter((c) => c.parent_id === p.id);

  return (
    <>
      <PageHeader title="Categorías" back />
      <div className="space-y-4 px-4">
        {groups
          .filter((g) => g.items.length > 0)
          .map((g) => (
            <Card key={g.key}>
              <h2 className="mb-2 text-sm font-medium text-muted">{g.title}</h2>
              <ul>
                {g.items
                  .filter((c) => !c.parent_id)
                  .map((c) => (
                    <li key={c.id}>
                      <div className="flex min-h-11 items-center gap-3">
                        <span className="text-xl" aria-hidden="true">
                          {c.icon}
                        </span>
                        {c.name}
                      </div>
                      {children(c).length > 0 && (
                        <ul className="ml-9 border-l border-app pl-3">
                          {children(c).map((ch) => (
                            <li key={ch.id} className="flex min-h-10 items-center gap-2 text-sm">
                              <span aria-hidden="true">{ch.icon}</span>
                              {ch.name}
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
              </ul>
            </Card>
          ))}
        <p className="pb-4 text-center text-xs text-muted">Crear, editar, reordenar y fusionar llega en las próximas fases.</p>
      </div>
    </>
  );
}

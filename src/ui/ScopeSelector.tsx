import { useScopes } from '@/data/hooks';
import { useAppState } from '@/app/state';

/** Selector de ámbito: Personal / Trabajo / ... / Todo */
export function ScopeSelector() {
  const scopes = useScopes();
  const { scopeFilter, setScopeFilter } = useAppState();
  const options = [...scopes.map((s) => ({ id: s.id, label: s.name })), { id: 'all' as const, label: 'Todo' }];
  return (
    <div role="tablist" aria-label="Ámbito" className="flex gap-1 rounded-full bg-surface-2 p-1">
      {options.map((o) => {
        const active = scopeFilter === o.id;
        return (
          <button
            key={o.id}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => setScopeFilter(o.id)}
            className={`min-h-9 flex-1 rounded-full px-3 text-sm font-medium transition ${
              active ? 'bg-surface text-app shadow-sm' : 'text-muted'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

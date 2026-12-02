import { Link } from 'react-router-dom';
import { useAppState } from '@/app/state';
import { useBudgetRows } from '@/data/budgets';
import { useCategories, useScopes } from '@/data/hooks';
import { formatMoney } from '@/domain/money';
import { todayISO } from '@/ui/dates';

/** Presupuestos del mes en o sobre su umbral de alerta (80% por defecto). */
export function BudgetAlerts() {
  const today = todayISO();
  const { scopeFilter } = useAppState();
  const rows = useBudgetRows(today.slice(0, 7), today);
  const categories = useCategories({ includeArchived: true });
  const scopes = useScopes();
  const alerts = (rows ?? []).filter((r) => r.status.level !== 'ok' && (scopeFilter === 'all' || r.budget.scope_id === scopeFilter));
  if (alerts.length === 0) return null;
  return (
    <Link to="/presupuestos" className="block space-y-1.5 rounded-2xl border border-amber-500/40 bg-surface p-3">
      <h2 className="text-sm font-medium">Presupuestos</h2>
      {alerts.slice(0, 4).map(({ budget: b, status: s }) => {
        const cat = categories.find((c) => c.id === b.category_id);
        const name = cat ? cat.name : `Total ${scopes.find((x) => x.id === b.scope_id)?.name ?? ''}`;
        return (
          <div key={b.id} className="flex items-center gap-2 text-sm">
            <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${s.level === 'over' ? 'bg-rose-500' : 'bg-amber-400'}`} />
            <span className="min-w-0 flex-1 truncate">{name}</span>
            <span className="num shrink-0 text-xs text-muted">
              {s.pct}% · {s.level === 'over' ? `+${formatMoney(-s.remaining, 'ARS', { compactDecimals: true })}` : `quedan ${formatMoney(s.remaining, 'ARS', { compactDecimals: true })}`}
            </span>
          </div>
        );
      })}
    </Link>
  );
}

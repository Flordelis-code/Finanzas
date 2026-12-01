import { Link } from 'react-router-dom';
import { useAppState } from '@/app/state';
import { useAccounts } from '@/data/hooks';
import { Card } from '@/ui/Page';
import { Icon } from '@/ui/Icon';
import { Money } from '@/ui/Money';
import { ScopeSelector } from '@/ui/ScopeSelector';
import { SyncBadge } from '@/ui/SyncBadge';

/**
 * Inicio. FASE 1: estructura. Saldos reales, resumen del mes, chips de plantillas,
 * alertas y últimos movimientos se completan en las fases 2–6.
 */
export function HomePage() {
  const { hideAmounts, toggleHideAmounts, scopeFilter } = useAppState();
  const accounts = useAccounts().filter((a) => scopeFilter === 'all' || a.scope_id === scopeFilter);

  return (
    <div className="space-y-4 px-4 pt-3">
      <div className="flex items-center justify-between">
        <span className="text-lg font-semibold">Plata</span>
        <SyncBadge />
      </div>

      <ScopeSelector />

      <Card>
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted">Saldo total</span>
          <button
            type="button"
            onClick={toggleHideAmounts}
            aria-label={hideAmounts ? 'Mostrar montos' : 'Ocultar montos'}
            className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-muted active:bg-surface-2"
          >
            <Icon name={hideAmounts ? 'eyeOff' : 'eye'} />
          </button>
        </div>
        <Money cents={0} currency="ARS" className="block text-4xl font-semibold" />
      </Card>

      <Card>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-medium">Cuentas</h2>
          <Link to="/cuentas" className="text-sm text-brand">
            Ver todas
          </Link>
        </div>
        <ul className="divide-y divide-[var(--border)]">
          {accounts.map((a) => (
            <li key={a.id} className="flex min-h-12 items-center gap-3">
              <span className="text-xl" aria-hidden="true">
                {a.icon}
              </span>
              <span className="flex-1">{a.name}</span>
              <Money cents={a.initial_balance} currency={a.currency} />
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

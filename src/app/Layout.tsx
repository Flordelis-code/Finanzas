import { useEffect } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAppState } from './state';
import { QuickAddSheet } from '@/features/quick-add/QuickAddSheet';
import { Icon, type IconName } from '@/ui/Icon';

const TABS: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Inicio', icon: 'home' },
  { to: '/movimientos', label: 'Movimientos', icon: 'list' },
  { to: '/reportes', label: 'Reportes', icon: 'chart' },
  { to: '/mas', label: 'Más', icon: 'more' },
];

export function Layout() {
  const { openQuickAdd, quickAdd, closeQuickAdd } = useAppState();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();

  // Shortcuts del manifest: /?nuevo=expense | income
  useEffect(() => {
    const nuevo = params.get('nuevo');
    if (nuevo === 'expense' || nuevo === 'income' || nuevo === 'transfer') {
      openQuickAdd({ type: nuevo });
      navigate(location.pathname, { replace: true });
    }
  }, [params, openQuickAdd, navigate, location.pathname]);

  // Escape cierra la carga rápida (teclado físico / accesibilidad).
  useEffect(() => {
    if (!quickAdd) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeQuickAdd();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [quickAdd, closeQuickAdd]);

  const left = TABS.slice(0, 2);
  const right = TABS.slice(2);

  return (
    <div className="mx-auto flex h-full max-w-lg flex-col">
      <main className="pt-safe flex-1 overflow-y-auto pb-28">
        <Outlet />
      </main>

      <nav
        aria-label="Navegación principal"
        className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-app bg-surface/95 backdrop-blur"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5 items-end">
          {left.map((t) => (
            <TabLink key={t.to} {...t} />
          ))}
          <div className="flex justify-center">
            <button
              type="button"
              aria-label="Cargar movimiento"
              onClick={() => openQuickAdd({ type: 'expense' })}
              className="-mt-5 mb-2 flex h-14 w-14 items-center justify-center rounded-full bg-brand text-white shadow-lg shadow-emerald-900/40 transition active:scale-95"
            >
              <Icon name="plus" className="h-8 w-8" />
            </button>
          </div>
          {right.map((t) => (
            <TabLink key={t.to} {...t} />
          ))}
        </div>
      </nav>

      {quickAdd && <QuickAddSheet />}
    </div>
  );
}

function TabLink({ to, label, icon }: { to: string; label: string; icon: IconName }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        `flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 text-[10px] leading-tight ${isActive ? 'text-brand' : 'text-muted'}`
      }
    >
      <Icon name={icon} className="h-6 w-6 shrink-0" />
      <span className="max-w-full truncate px-0.5">{label}</span>
    </NavLink>
  );
}

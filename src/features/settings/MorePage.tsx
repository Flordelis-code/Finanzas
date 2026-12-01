import { Link } from 'react-router-dom';
import { useAppState } from '@/app/state';
import { Icon, type IconName } from '@/ui/Icon';
import { Card, PageHeader } from '@/ui/Page';

const LINKS: { to: string; label: string; icon: IconName }[] = [
  { to: '/cuentas', label: 'Cuentas', icon: 'wallet' },
  { to: '/categorias', label: 'Categorías', icon: 'tag' },
  { to: '/plantillas', label: 'Plantillas', icon: 'template' },
  { to: '/ambitos', label: 'Ámbitos', icon: 'settings' },
];

export function MorePage() {
  const { theme, setTheme } = useAppState();
  return (
    <>
      <PageHeader title="Más" />
      <div className="space-y-4 px-4">
        <Card className="!p-0">
          <ul className="divide-y divide-[var(--border)]">
            {LINKS.map((l) => (
              <li key={l.to}>
                <Link to={l.to} className="flex min-h-14 items-center gap-3 px-4">
                  <Icon name={l.icon} className="h-5 w-5 text-muted" />
                  <span className="flex-1">{l.label}</span>
                  <Icon name="chevron" className="h-4 w-4 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="!p-0">
          <button
            type="button"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="flex min-h-14 w-full items-center gap-3 px-4 text-left"
          >
            <Icon name={theme === 'dark' ? 'moon' : 'sun'} className="h-5 w-5 text-muted" />
            <span className="flex-1">Tema</span>
            <span className="text-sm text-muted">{theme === 'dark' ? 'Oscuro' : 'Claro'}</span>
          </button>
        </Card>

        <p className="text-center text-xs text-muted">Plata v{__APP_VERSION__}</p>
      </div>
    </>
  );
}

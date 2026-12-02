import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from './Icon';
import { Glyph } from './glyphs';

export function PageHeader({ title, back, right }: { title: string; back?: boolean; right?: ReactNode }) {
  const navigate = useNavigate();
  return (
    <header className="sticky top-0 z-20 flex min-h-14 items-center gap-2 bg-app/95 px-4 backdrop-blur">
      {back && (
        <button
          type="button"
          aria-label="Volver"
          onClick={() => navigate(-1)}
          className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-muted active:bg-surface-2"
        >
          <Icon name="back" className="h-6 w-6" />
        </button>
      )}
      <h1 className="flex-1 truncate text-xl font-semibold">{title}</h1>
      {right}
    </header>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-app bg-surface p-4 ${className}`}>{children}</section>;
}

/** `icon`: clave de ícono (o un emoji viejo, que se traduce). */
export function EmptyState({ icon, title, hint }: { icon: string; title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center gap-2 px-8 py-16 text-center">
      <Glyph icon={icon} size={56} />
      <p className="font-medium">{title}</p>
      {hint && <p className="text-sm text-muted">{hint}</p>}
    </div>
  );
}

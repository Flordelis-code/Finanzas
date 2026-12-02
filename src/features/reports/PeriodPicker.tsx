import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { addMonths, monthRange } from '@/ui/dates';

export type PeriodKind = 'month' | 'quarter' | 'year' | 'custom';
export interface Period {
  kind: PeriodKind;
  /** Mes ancla 'YYYY-MM' (para month/quarter/year). */
  anchor: string;
  from: string;
  to: string;
}

export function periodFrom(kind: PeriodKind, anchor: string, custom?: { from: string; to: string }): Period {
  if (kind === 'custom' && custom) return { kind, anchor, ...custom };
  const [y, m] = anchor.split('-').map(Number) as [number, number];
  if (kind === 'quarter') {
    const qStart = Math.floor((m - 1) / 3) * 3 + 1;
    const startYm = `${y}-${String(qStart).padStart(2, '0')}`;
    return { kind, anchor, from: monthRange(startYm).from, to: monthRange(addMonths(startYm, 2)).to };
  }
  if (kind === 'year') return { kind, anchor, from: `${y}-01-01`, to: `${y}-12-31` };
  return { kind: 'month', anchor, ...monthRange(anchor) };
}

/** Período anterior equivalente (para comparar). */
export function previousPeriod(p: Period): Period {
  if (p.kind === 'month') return periodFrom('month', addMonths(p.anchor, -1));
  if (p.kind === 'quarter') return periodFrom('quarter', addMonths(p.anchor, -3));
  if (p.kind === 'year') return periodFrom('year', addMonths(p.anchor, -12));
  const days = (Date.parse(p.to) - Date.parse(p.from)) / 86400000 + 1;
  const to = new Date(Date.parse(p.from) - 86400000).toISOString().slice(0, 10);
  const from = new Date(Date.parse(to) - (days - 1) * 86400000).toISOString().slice(0, 10);
  return { kind: 'custom', anchor: p.anchor, from, to };
}

export function periodLabel(p: Period): string {
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  if (p.kind === 'month') return cap(format(parseISO(p.from), 'MMMM yyyy', { locale: es }));
  if (p.kind === 'quarter') return `${Math.floor(Number(p.from.slice(5, 7)) / 3) + 1}º trimestre ${p.from.slice(0, 4)}`;
  if (p.kind === 'year') return `Año ${p.from.slice(0, 4)}`;
  return `${format(parseISO(p.from), 'd MMM yy', { locale: es })} – ${format(parseISO(p.to), 'd MMM yy', { locale: es })}`;
}

const KINDS: { id: PeriodKind; label: string }[] = [
  { id: 'month', label: 'Mes' },
  { id: 'quarter', label: 'Trimestre' },
  { id: 'year', label: 'Año' },
  { id: 'custom', label: 'Rango' },
];

export function PeriodPicker({ value, onChange }: { value: Period; onChange: (p: Period) => void }) {
  const step = value.kind === 'month' ? 1 : value.kind === 'quarter' ? 3 : 12;
  return (
    <div className="space-y-2">
      <div className="flex gap-1 rounded-full bg-surface-2 p-1" role="radiogroup" aria-label="Período">
        {KINDS.map((k) => (
          <button
            key={k.id}
            type="button"
            role="radio"
            aria-checked={value.kind === k.id}
            onClick={() => onChange(periodFrom(k.id, value.anchor, { from: value.from, to: value.to }))}
            className={`min-h-9 flex-1 rounded-full text-xs ${value.kind === k.id ? 'bg-surface font-semibold shadow-sm' : 'text-muted'}`}
          >
            {k.label}
          </button>
        ))}
      </div>
      {value.kind === 'custom' ? (
        <div className="grid grid-cols-2 gap-2">
          {(['from', 'to'] as const).map((k) => (
            <input
              key={k}
              type="date"
              aria-label={k === 'from' ? 'Desde' : 'Hasta'}
              value={value[k]}
              onChange={(e) => e.target.value && onChange({ ...value, [k]: e.target.value })}
              className="min-h-11 rounded-xl border border-app bg-surface px-2 text-sm"
            />
          ))}
        </div>
      ) : (
        <div className="flex items-center justify-between">
          <button
            type="button"
            aria-label="Período anterior"
            onClick={() => onChange(periodFrom(value.kind, addMonths(value.anchor, -step)))}
            className="h-11 w-11 rounded-full text-xl text-muted active:bg-surface-2"
          >
            ‹
          </button>
          <span className="font-medium">{periodLabel(value)}</span>
          <button
            type="button"
            aria-label="Período siguiente"
            onClick={() => onChange(periodFrom(value.kind, addMonths(value.anchor, step)))}
            className="h-11 w-11 rounded-full text-xl text-muted active:bg-surface-2"
          >
            ›
          </button>
        </div>
      )}
    </div>
  );
}

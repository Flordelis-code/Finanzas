import { useMemo, useState } from 'react';
import { useAppState } from '@/app/state';
import type { useReportData } from '@/data/reports';
import { categoryBreakdown, type CategorySlice, type ReportOptions } from '@/domain/reports';
import type { Category } from '@/domain/types';
import { Money } from '@/ui/Money';
import { Card, EmptyState } from '@/ui/Page';
import { TxRow } from '../transactions/TxRow';
import type { Period } from './PeriodPicker';
import { Glyph } from '@/ui/glyphs';

/**
 * Gastos/ingresos por categoría como barras horizontales ordenadas (una sola serie: un color).
 * Drill-down: categoría → subcategorías → movimientos.
 */
export function CategoriesReport({ period, opts, data }: { period: Period; opts: ReportOptions; data: ReturnType<typeof useReportData> }) {
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [open, setOpen] = useState<string | null>(null);
  const [sub, setSub] = useState<string | null>(null);
  const { openQuickAdd } = useAppState();
  const catById = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);
  const accById = useMemo(() => new Map(data.accounts.map((a) => [a.id, a])), [data.accounts]);

  const slices = useMemo(
    () => categoryBreakdown(data.txs, data.categories, period.from, period.to, type, opts),
    [data.txs, data.categories, period, type, opts],
  );
  const total = slices.reduce((a, s) => a + s.total, 0);
  const max = slices[0]?.total ?? 0;
  const selected = slices.find((s) => (s.categoryId ?? '∅') === open);

  const label = (id: string | null) => {
    const c: Category | undefined = id ? catById.get(id) : undefined;
    return c ? c.name : 'Sin categoría';
  };

  return (
    <div className="space-y-3">
      <div className="flex gap-1 rounded-full bg-surface-2 p-1">
        {(['expense', 'income'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => {
              setType(t);
              setOpen(null);
              setSub(null);
            }}
            className={`min-h-9 flex-1 rounded-full text-sm ${type === t ? 'bg-surface font-medium shadow-sm' : 'text-muted'}`}
          >
            {t === 'expense' ? 'Gastos' : 'Ingresos'}
          </button>
        ))}
      </div>

      {slices.length === 0 ? (
        <EmptyState icon="chart-line" title="Sin movimientos en este período" />
      ) : !selected ? (
        <Card className="space-y-1">
          <div className="mb-1 flex items-baseline justify-between text-xs text-muted">
            <span>Total</span>
            <Money cents={total} currency={opts.currency} className="text-sm font-semibold text-app" />
          </div>
          <ul className="space-y-1">
            {slices.map((s) => (
              <li key={s.categoryId ?? '∅'}>
                <Bar
                  icon={s.categoryId ? catById.get(s.categoryId) : undefined}
                  label={label(s.categoryId)}
                  value={s.total}
                  max={max}
                  total={total}
                  currency={opts.currency}
                  type={type}
                  onClick={() => {
                    setOpen(s.categoryId ?? '∅');
                    setSub(null);
                  }}
                />
              </li>
            ))}
          </ul>
          <p className="pt-1 text-xs text-muted">Tocá una categoría para ver el detalle.</p>
        </Card>
      ) : (
        <Detail
          catOf={(id) => (id ? catById.get(id) : undefined)}
          slice={selected}
          label={label}
          sub={sub}
          setSub={setSub}
          onBack={() => setOpen(null)}
          currency={opts.currency}
          type={type}
          renderTxs={(txs) => (
            <div className="-mx-4 divide-y divide-[var(--border)] border-y border-app">
              {txs.map((tx) => (
                <TxRow
                  key={tx.id}
                  tx={tx}
                  category={tx.category_id ? catById.get(tx.category_id) : undefined}
                  account={accById.get(tx.account_id)}
                  onOpen={() => openQuickAdd({ type: tx.type === 'income' ? 'income' : 'expense', editId: tx.id })}
                />
              ))}
            </div>
          )}
        />
      )}
    </div>
  );
}

function Bar({
  icon,
  label,
  value,
  max,
  total,
  currency,
  type,
  onClick,
}: {
  icon?: Category | undefined;
  label: string;
  value: number;
  max: number;
  total: number;
  currency: ReportOptions['currency'];
  type: 'expense' | 'income';
  onClick?: () => void;
}) {
  const w = max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0;
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  return (
    <button type="button" onClick={onClick} className="block w-full rounded-lg py-1.5 text-left active:bg-surface-2" title={`${label}: ${pct}%`}>
      <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
        <span className="flex min-w-0 items-center gap-2">
          {icon && <Glyph icon={icon.icon} color={icon.color} size={24} />}
          <span className="truncate">{label}</span>
        </span>
        <span className="shrink-0">
          <Money cents={value} currency={currency} className="font-medium" /> <span className="num text-xs text-muted">{pct}%</span>
        </span>
      </div>
      <div className="h-2 w-full rounded-full bg-surface-2" aria-hidden="true">
        <div
          className="h-2 rounded-full"
          style={{ width: `${w}%`, background: type === 'expense' ? 'var(--chart-expense)' : 'var(--chart-income)' }}
        />
      </div>
    </button>
  );
}

function Detail({
  catOf,
  slice,
  label,
  sub,
  setSub,
  onBack,
  currency,
  type,
  renderTxs,
}: {
  catOf: (id: string | null) => Category | undefined;
  slice: CategorySlice;
  label: (id: string | null) => string;
  sub: string | null;
  setSub: (s: string | null) => void;
  onBack: () => void;
  currency: ReportOptions['currency'];
  type: 'expense' | 'income';
  renderTxs: (txs: CategorySlice['txs']) => React.ReactNode;
}) {
  const direct = slice.total - slice.children.reduce((a, c) => a + c.total, 0);
  const txs = sub === null ? slice.txs : slice.txs.filter((t) => (sub === '__direct' ? t.category_id === slice.categoryId : t.category_id === sub));
  const maxChild = Math.max(direct, ...slice.children.map((c) => c.total));
  return (
    <div className="space-y-3">
      <button type="button" onClick={sub ? () => setSub(null) : onBack} className="min-h-11 text-sm text-brand">
        ‹ {sub ? label(slice.categoryId) : 'Todas las categorías'}
      </button>
      <Card className="space-y-1">
        <div className="flex items-baseline justify-between">
          <h2 className="font-medium">{sub && sub !== '__direct' ? label(sub) : label(slice.categoryId)}</h2>
          <Money cents={sub === null ? slice.total : subtotal(slice, sub)} currency={currency} className="font-semibold" />
        </div>
        {sub === null && slice.children.length > 0 && (
          <ul className="space-y-1 pt-1">
            {slice.children.map((c) => (
              <li key={c.categoryId}>
                <Bar icon={catOf(c.categoryId)} label={label(c.categoryId)} value={c.total} max={maxChild} total={slice.total} currency={currency} type={type} onClick={() => setSub(c.categoryId)} />
              </li>
            ))}
            {direct > 0 && (
              <li>
                <Bar label={`${label(slice.categoryId)} (sin sub)`} value={direct} max={maxChild} total={slice.total} currency={currency} type={type} onClick={() => setSub('__direct')} />
              </li>
            )}
          </ul>
        )}
      </Card>
      <h3 className="text-sm text-muted">{txs.length} movimientos</h3>
      {renderTxs(txs)}
    </div>
  );
}

function subtotal(slice: CategorySlice, sub: string): number {
  if (sub === '__direct') return slice.total - slice.children.reduce((a, c) => a + c.total, 0);
  return slice.children.find((c) => c.categoryId === sub)?.total ?? 0;
}

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppState } from '@/app/state';
import { useScopes, useSettings } from '@/data/hooks';
import { useReportData } from '@/data/reports';
import { pctChange } from '@/domain/results';
import { averageOf, monthlySeries, monthsBetween, rangeTotals, savingsRate, type ReportMode, type ReportOptions } from '@/domain/reports';
import type { Currency } from '@/domain/types';
import { addMonths, todayISO } from '@/ui/dates';
import { Money } from '@/ui/Money';
import { Card, PageHeader } from '@/ui/Page';
import { ScopeSelector } from '@/ui/ScopeSelector';
import { CategoriesReport } from './CategoriesReport';
import { CrossFlows } from './CrossFlows';
import { EvolutionChart } from './EvolutionChart';
import { PeriodPicker, periodFrom, previousPeriod, type Period } from './PeriodPicker';
import { ProjectionReport } from './ProjectionReport';

type Tab = 'balance' | 'categories' | 'evolution' | 'projection';
const TABS: { id: Tab; label: string }[] = [
  { id: 'balance', label: 'Balance' },
  { id: 'categories', label: 'Categorías' },
  { id: 'evolution', label: 'Evolución' },
  { id: 'projection', label: 'Proyección' },
];

export function ReportsPage() {
  const { scopeFilter } = useAppState();
  const settings = useSettings();
  const data = useReportData();
  const today = todayISO();
  const [tab, setTab] = useState<Tab>('balance');
  const [currencyOverride, setCurrency] = useState<Currency | null>(null);
  const currency = currencyOverride ?? settings?.display_currency ?? 'ARS';
  const [mode, setMode] = useState<ReportMode>('purchase');
  const [period, setPeriod] = useState<Period>(() => periodFrom('month', today.slice(0, 7)));

  const opts: ReportOptions = useMemo(
    () => ({ mode, currency, scopeId: scopeFilter, payDate: data.payDate }),
    [mode, currency, scopeFilter, data.payDate],
  );

  return (
    <>
      <PageHeader title="Reportes" right={<Link to="/presupuestos" className="flex min-h-11 items-center px-2 text-sm text-brand">Presupuestos</Link>} />
      <div className="space-y-3 px-4 pb-6">
        <ScopeSelector />
        <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              type="button"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`min-h-10 shrink-0 rounded-full px-4 text-sm ${tab === t.id ? 'bg-brand font-medium text-white' : 'bg-surface-2'}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <Toggle
            label="Moneda"
            value={currency}
            options={[
              ['ARS', '$'],
              ['USD', 'US$'],
            ]}
            onChange={(v) => setCurrency(v as Currency)}
          />
          {(tab === 'balance' || tab === 'categories' || tab === 'evolution') && (
            <Toggle
              label="Criterio"
              value={mode}
              options={[
                ['purchase', 'Fecha de compra'],
                ['payment', 'Mes de pago'],
              ]}
              onChange={(v) => setMode(v as ReportMode)}
            />
          )}
        </div>

        {(tab === 'balance' || tab === 'categories') && <PeriodPicker value={period} onChange={setPeriod} />}

        {tab === 'balance' && <BalanceReport period={period} opts={opts} data={data} today={today} />}
        {tab === 'categories' && <CategoriesReport period={period} opts={opts} data={data} />}
        {tab === 'evolution' && <EvolutionChart opts={opts} data={data} today={today} />}
        {tab === 'projection' && <ProjectionReport currency={currency} data={data} today={today} />}
      </div>
    </>
  );
}

function Toggle({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex shrink-0 rounded-full bg-surface-2 p-0.5 text-xs">
      {options.map(([id, l]) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={value === id}
          onClick={() => onChange(id)}
          className={`min-h-9 rounded-full px-3 ${value === id ? 'bg-surface font-semibold shadow-sm' : 'text-muted'}`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

function BalanceReport({
  period,
  opts,
  data,
  today,
}: {
  period: Period;
  opts: ReportOptions;
  data: ReturnType<typeof useReportData>;
  today: string;
}) {
  const { scopeFilter } = useAppState();
  const cur = rangeTotals(data.txs, period.from, period.to, opts);
  const prevP = previousPeriod(period);
  const prev = rangeTotals(data.txs, prevP.from, prevP.to, opts);
  const rate = savingsRate(cur.income, cur.expense);

  // Promedios de gasto mensual: meses completos (sin el actual).
  const lastFull = addMonths(today.slice(0, 7), -1);
  const series = monthlySeries(data.txs, monthsBetween(addMonths(lastFull, -11), lastFull), opts);
  const months = series.slice(Math.max(0, series.findIndex((x) => x.income !== 0 || x.expense !== 0)));
  const byScope = useMemo(() => {
    if (scopeFilter !== 'all') return [];
    const scopes = [...new Set(data.txs.map((t) => t.scope_id))];
    return scopes.map((s) => ({ id: s, ...rangeTotals(data.txs, period.from, period.to, { ...opts, scopeId: s }) })).filter((x) => x.income || x.expense);
  }, [scopeFilter, data.txs, period, opts]);

  const delta = (a: number, b: number) => {
    const p = pctChange(a, b);
    return p === null ? null : `${p >= 0 ? '▲' : '▼'} ${Math.abs(p)}%`;
  };

  return (
    <div className="space-y-3">
      <Card className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="text-xs text-muted">Ingresos</div>
            <Money cents={cur.income} currency={opts.currency} tone="income" className="text-lg font-semibold" />
            {delta(cur.income, prev.income) && <div className="text-xs text-muted">{delta(cur.income, prev.income)} vs anterior</div>}
          </div>
          <div>
            <div className="text-xs text-muted">Gastos</div>
            <Money cents={cur.expense} currency={opts.currency} tone="expense" className="text-lg font-semibold" />
            {delta(cur.expense, prev.expense) && <div className="text-xs text-muted">{delta(cur.expense, prev.expense)} vs anterior</div>}
          </div>
        </div>
        <div className="flex items-end justify-between border-t border-app pt-3">
          <div>
            <div className="text-xs text-muted">Resultado</div>
            <Money cents={cur.result} currency={opts.currency} tone="auto" signed className="text-2xl font-semibold" />
          </div>
          {rate !== null && (
            <div className="text-right">
              <div className="text-xs text-muted">Tasa de ahorro</div>
              <div className="num text-lg font-semibold">{rate}%</div>
            </div>
          )}
        </div>
        <p className="text-xs text-muted">
          Sin transferencias ni ajustes.{' '}
          {opts.mode === 'payment' ? 'Las compras con tarjeta cuentan cuando vence su resumen.' : 'Las compras con tarjeta cuentan el día de la compra.'}
        </p>
      </Card>

      {byScope.length > 1 && (
        <Card>
          <h2 className="mb-2 text-sm font-medium">Por ámbito</h2>
          <ScopeRows rows={byScope} currency={opts.currency} />
        </Card>
      )}

      <CrossFlows from={period.from} to={period.to} opts={opts} data={data} />

      <Link
        to={`/reportes/resumen?desde=${period.from}&hasta=${period.to}&moneda=${opts.currency}&criterio=${opts.mode}`}
        className="flex min-h-12 items-center justify-center rounded-xl bg-brand font-semibold text-white"
      >
        Ver y exportar resumen completo
      </Link>

      <Card>
        <h2 className="mb-2 text-sm font-medium">Gasto mensual promedio</h2>
        <div className="grid grid-cols-3 gap-2 text-center">
          {[3, 6, 12].map((n) => (
            <div key={n} className="rounded-xl bg-surface-2 p-2">
              <div className="text-xs text-muted">Últimos {n} meses</div>
              <Money cents={averageOf(months, n, 'expense')} currency={opts.currency} className="text-sm font-semibold" />
              {months.length < n && <div className="text-[10px] text-muted">({months.length} con datos)</div>}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function ScopeRows({ rows, currency }: { rows: { id: string; income: number; expense: number; result: number }[]; currency: Currency }) {
  const { scopes } = useScopeNames();
  return (
    <ul className="divide-y divide-[var(--border)]">
      {rows.map((r) => (
        <li key={r.id} className="py-2">
          <div className="mb-1 text-sm font-medium">{scopes.get(r.id) ?? '—'}</div>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div>
              <div className="text-muted">Ingresos</div>
              <Money cents={r.income} currency={currency} />
            </div>
            <div>
              <div className="text-muted">Gastos</div>
              <Money cents={r.expense} currency={currency} />
            </div>
            <div className="text-right">
              <div className="text-muted">Resultado</div>
              <Money cents={r.result} currency={currency} tone="auto" className="font-semibold" />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

function useScopeNames() {
  const list = useScopes();
  return { scopes: new Map(list.map((s) => [s.id, s.name])) };
}

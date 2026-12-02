import { useMemo, useState } from 'react';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { useReportData } from '@/data/reports';
import { formatMoney } from '@/domain/money';
import { averageOf, monthlySeries, monthsBetween, savingsRate, type ReportOptions } from '@/domain/reports';
import { addMonths } from '@/ui/dates';
import { Money } from '@/ui/Money';
import { Card } from '@/ui/Page';
import { useAppState } from '@/app/state';

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const short = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`;

/** Compacto para el eje: 1,2 M / 350 k (en unidades, no centavos). */
function axisLabel(cents: number): string {
  const v = Math.abs(cents) / 100;
  const sign = cents < 0 ? '-' : '';
  if (v >= 1_000_000) return `${sign}${(v / 1_000_000).toLocaleString('es-AR', { maximumFractionDigits: 1 })} M`;
  if (v >= 1_000) return `${sign}${(v / 1_000).toLocaleString('es-AR', { maximumFractionDigits: 0 })} k`;
  return `${sign}${v.toLocaleString('es-AR', { maximumFractionDigits: 0 })}`;
}

/** 12 meses de ingresos, gastos y ahorro. En USD cada movimiento usa su cotización histórica. */
export function EvolutionChart({ opts, data, today }: { opts: ReportOptions; data: ReturnType<typeof useReportData>; today: string }) {
  const { hideAmounts } = useAppState();
  const [asTable, setAsTable] = useState(false);
  const cur = today.slice(0, 7);
  const months = monthsBetween(addMonths(cur, -11), cur);
  const series = useMemo(() => monthlySeries(data.txs, months, opts), [data.txs, months.join(), opts]); // eslint-disable-line react-hooks/exhaustive-deps
  const chartData = series.map((p) => ({ ...p, label: short(p.month) }));
  const full = series.slice(0, -1);
  const totalIncome = full.reduce((a, p) => a + p.income, 0);
  const totalExpense = full.reduce((a, p) => a + p.expense, 0);
  const rate = savingsRate(totalIncome, totalExpense);
  const fmt = (v: number) => (hideAmounts ? '••••' : formatMoney(v, opts.currency));

  return (
    <div className="space-y-3">
      <Card className="!px-2">
        <div className="mb-2 flex items-center justify-between px-2">
          <h2 className="text-sm font-medium">Últimos 12 meses · {opts.currency === 'USD' ? 'en dólares' : 'en pesos'}</h2>
          <button type="button" onClick={() => setAsTable((v) => !v)} className="min-h-9 px-2 text-xs text-brand">
            {asTable ? 'Ver gráfico' : 'Ver tabla'}
          </button>
        </div>
        {asTable ? (
          <table className="w-full text-xs">
            <thead>
              <tr className="text-muted">
                <th className="text-left font-normal">Mes</th>
                <th className="text-right font-normal">Ingresos</th>
                <th className="text-right font-normal">Gastos</th>
                <th className="text-right font-normal">Ahorro</th>
              </tr>
            </thead>
            <tbody>
              {series.map((p) => (
                <tr key={p.month} className="border-t border-app">
                  <td className="py-1.5">{short(p.month)}</td>
                  <td className="text-right"><Money cents={p.income} currency={opts.currency} /></td>
                  <td className="text-right"><Money cents={p.expense} currency={opts.currency} /></td>
                  <td className="text-right"><Money cents={p.savings} currency={opts.currency} tone="auto" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="h-64" role="img" aria-label="Gráfico de ingresos, gastos y ahorro por mes">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 4, right: 4, left: 0, bottom: 0 }} barGap={2}>
                <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeWidth={1} />
                <XAxis dataKey="label" tick={{ fill: 'var(--muted)', fontSize: 10 }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
                <YAxis tickFormatter={(v: number) => (hideAmounts ? '' : axisLabel(v))} tick={{ fill: 'var(--muted)', fontSize: 10 }} tickLine={false} axisLine={false} width={44} />
                <Tooltip
                  cursor={{ fill: 'var(--surface-2)' }}
                  contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, fontSize: 12, color: 'var(--text)' }}
                  labelStyle={{ color: 'var(--text)', fontWeight: 600 }}
                  itemStyle={{ color: 'var(--text)' }}
                  formatter={(v, name) => [fmt(Number(v)), String(name)]}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" iconSize={8} formatter={(v) => <span style={{ color: 'var(--muted)' }}>{String(v)}</span>} />
                <Bar dataKey="income" name="Ingresos" fill="var(--chart-income)" radius={[4, 4, 0, 0]} maxBarSize={14} />
                <Bar dataKey="expense" name="Gastos" fill="var(--chart-expense)" radius={[4, 4, 0, 0]} maxBarSize={14} />
                <Line dataKey="savings" name="Ahorro" stroke="var(--chart-savings)" strokeWidth={2} dot={{ r: 3, strokeWidth: 2, stroke: 'var(--surface)' }} activeDot={{ r: 5 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      <Card className="grid grid-cols-3 gap-2 text-center">
        <div>
          <div className="text-xs text-muted">Gasto prom. 3 m</div>
          <Money cents={averageOf(full, 3, 'expense')} currency={opts.currency} className="text-sm font-semibold" />
        </div>
        <div>
          <div className="text-xs text-muted">Ahorro prom. 6 m</div>
          <Money cents={averageOf(full, 6, 'savings')} currency={opts.currency} tone="auto" className="text-sm font-semibold" />
        </div>
        <div>
          <div className="text-xs text-muted">% ahorro 11 m</div>
          <div className="num text-sm font-semibold">{rate === null ? '—' : `${rate}%`}</div>
        </div>
      </Card>
      {opts.currency === 'ARS' && (
        <p className="px-1 text-xs text-muted">Tip: mirala en US$ para que la inflación no distorsione la comparación entre meses.</p>
      )}
    </div>
  );
}

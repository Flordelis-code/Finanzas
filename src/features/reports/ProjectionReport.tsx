import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAppState } from '@/app/state';
import { recurringByMonth, type useReportData } from '@/data/reports';
import { formatMoney, type Cents } from '@/domain/money';
import { averageOf, monthlySeries, monthsBetween, projectCashflow, type ReportOptions } from '@/domain/reports';
import { txAmountIn } from '@/domain/results';
import type { Currency } from '@/domain/types';
import { useDefaultQuote } from '@/fx/quotes';
import { addMonths } from '@/ui/dates';
import { Money } from '@/ui/Money';
import { Card } from '@/ui/Page';

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const short = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`;

/**
 * Flujo proyectado: cuotas ya comprometidas (por mes de vencimiento) + recurrentes
 * + gasto variable promedio (últimos 3 meses, sin recurrentes ni cuotas). Ingresos: recurrentes + promedio.
 */
export function ProjectionReport({ currency, data, today }: { currency: Currency; data: ReturnType<typeof useReportData>; today: string }) {
  const { scopeFilter, hideAmounts } = useAppState();
  const { quote } = useDefaultQuote();
  const [n, setN] = useState<3 | 6>(3);
  const cur = today.slice(0, 7);
  const months = monthsBetween(addMonths(cur, 1), addMonths(cur, n));

  const points = useMemo(() => {
    const rate = quote?.sell ?? 0;
    // Cuotas/consumos con tarjeta que vencen en meses futuros.
    const inst = new Map<string, Cents>();
    for (const tx of data.txs) {
      if (tx.type !== 'expense' || (scopeFilter !== 'all' && tx.scope_id !== scopeFilter)) continue;
      const due = data.payDate(tx);
      if (!due) continue;
      const m = due.slice(0, 7);
      if (m <= cur || !months.includes(m)) continue;
      inst.set(m, (inst.get(m) ?? 0) + txAmountIn(tx, currency));
    }
    const rec = recurringByMonth(data.rules, data.templates, data.txs, months, currency, rate, scopeFilter);
    // Promedios "variables": últimos 3 meses completos, sin recurrentes ni compras en cuotas.
    const variableTxs = data.txs.filter((t) => !t.recurring_id && !t.installment_plan_id);
    const o: ReportOptions = { mode: 'purchase', currency, scopeId: scopeFilter, payDate: data.payDate };
    const past = monthlySeries(variableTxs, monthsBetween(addMonths(cur, -3), addMonths(cur, -1)), o);
    return projectCashflow({
      months,
      installmentsByMonth: inst,
      recurringExpenseByMonth: rec.expense,
      recurringIncomeByMonth: rec.income,
      avgVariableExpense: averageOf(past, 3, 'expense'),
      avgVariableIncome: averageOf(past, 3, 'income'),
    });
  }, [data, months.join(), currency, scopeFilter, quote?.sell, cur]); // eslint-disable-line react-hooks/exhaustive-deps

  const fmt = (v: number) => (hideAmounts ? '••••' : formatMoney(v, currency));
  const chartData = points.map((p) => ({ ...p, label: short(p.month) }));

  return (
    <div className="space-y-3">
      <div className="flex gap-1 rounded-full bg-surface-2 p-1">
        {([3, 6] as const).map((k) => (
          <button key={k} type="button" onClick={() => setN(k)} className={`min-h-9 flex-1 rounded-full text-sm ${n === k ? 'bg-surface font-medium shadow-sm' : 'text-muted'}`}>
            Próximos {k} meses
          </button>
        ))}
      </div>

      <Card className="!px-2">
        <h2 className="mb-2 px-2 text-sm font-medium">Gastos esperados por mes</h2>
        <div className="h-56" role="img" aria-label="Gastos proyectados: cuotas, recurrentes y variable">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
              <XAxis dataKey="label" tick={{ fill: 'var(--muted)', fontSize: 10 }} tickLine={false} axisLine={false} />
              <YAxis hide />
              <Tooltip
                cursor={{ fill: 'var(--surface-2)' }}
                contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, fontSize: 12 }}
                labelStyle={{ color: 'var(--text)', fontWeight: 600 }}
                itemStyle={{ color: 'var(--text)' }}
                formatter={(v, name) => [fmt(Number(v)), String(name)]}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} iconType="circle" iconSize={8} formatter={(v) => <span style={{ color: 'var(--muted)' }}>{String(v)}</span>} />
              <Bar dataKey="installments" name="Cuotas / tarjeta" stackId="e" fill="var(--chart-1)" stroke="var(--surface)" strokeWidth={2} />
              <Bar dataKey="recurring" name="Recurrentes" stackId="e" fill="var(--chart-2)" stroke="var(--surface)" strokeWidth={2} />
              <Bar dataKey="variable" name="Variable (promedio)" stackId="e" fill="var(--chart-3)" stroke="var(--surface)" strokeWidth={2} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card className="!p-0">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-muted">
              <th className="px-3 py-2 text-left font-normal">Mes</th>
              <th className="text-right font-normal">Ingresos</th>
              <th className="text-right font-normal">Gastos</th>
              <th className="px-3 text-right font-normal">Neto</th>
            </tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.month} className="border-t border-app">
                <td className="px-3 py-2">
                  {short(p.month)}
                  {p.savingsRate !== null && <span className="block text-[10px] text-muted">ahorro {p.savingsRate}%</span>}
                </td>
                <td className="pl-2 text-right"><Money cents={p.income} currency={currency} /></td>
                <td className="pl-2 text-right"><Money cents={p.expense} currency={currency} /></td>
                <td className="px-3 text-right"><Money cents={p.net} currency={currency} tone="auto" className="font-semibold" /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="px-1 text-xs text-muted">
        Cuotas: lo que ya está comprometido en la tarjeta. Recurrentes: según tus reglas (si no tienen monto, el último cargado).
        Variable: tu promedio de los últimos 3 meses sin recurrentes ni cuotas. Es una estimación.
      </p>
    </div>
  );
}

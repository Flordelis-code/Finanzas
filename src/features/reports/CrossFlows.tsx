import { useMemo, useState } from 'react';
import { useAppState } from '@/app/state';
import { useScopes } from '@/data/hooks';
import type { useReportData } from '@/data/reports';
import type { ReportOptions } from '@/domain/reports';
import { crossScopeFlows } from '@/domain/summary';
import { Money } from '@/ui/Money';
import { Card } from '@/ui/Page';
import { TxRow } from '../transactions/TxRow';

/**
 * Retiros y aportes entre ámbitos: gastos de un ámbito pagados con cuentas de otro.
 * Ej.: "Gastos personales pagados con plata de Veterinaria" = retiros de la veterinaria.
 */
export function CrossFlows({ from, to, opts, data }: { from: string; to: string; opts: ReportOptions; data: ReturnType<typeof useReportData> }) {
  const scopes = useScopes();
  const { scopeFilter, openQuickAdd } = useAppState();
  const [open, setOpen] = useState<string | null>(null);
  const flows = useMemo(
    () =>
      crossScopeFlows(data.txs, data.accounts, from, to, opts).filter(
        (f) => scopeFilter === 'all' || f.scopeId === scopeFilter || f.accountScopeId === scopeFilter,
      ),
    [data.txs, data.accounts, from, to, opts, scopeFilter],
  );
  const name = (id: string) => scopes.find((s) => s.id === id)?.name ?? '—';
  const catById = new Map(data.categories.map((c) => [c.id, c]));
  const accById = new Map(data.accounts.map((a) => [a.id, a]));

  return (
    <Card className="space-y-2">
      <h2 className="text-sm font-medium">Entre ámbitos</h2>
      {flows.length === 0 ? (
        <p className="text-sm text-muted">En este período cada ámbito usó solo sus propias cuentas.</p>
      ) : (
        <ul className="space-y-1">
          {flows.map((f) => {
            const key = `${f.kind}|${f.scopeId}|${f.accountScopeId}`;
            const title =
              f.kind === 'expense'
                ? `Gastos de ${name(f.scopeId)} pagados con cuentas de ${name(f.accountScopeId)}`
                : `Ingresos de ${name(f.scopeId)} cobrados en cuentas de ${name(f.accountScopeId)}`;
            const hint =
              f.kind === 'expense' ? `Retiro de ${name(f.accountScopeId)} para ${name(f.scopeId)}` : `Plata de ${name(f.scopeId)} que quedó en ${name(f.accountScopeId)}`;
            return (
              <li key={key}>
                <button type="button" onClick={() => setOpen(open === key ? null : key)} className="flex w-full items-start justify-between gap-3 rounded-lg py-1.5 text-left">
                  <span className="min-w-0">
                    <span className="block text-sm">{title}</span>
                    <span className="block text-xs text-muted">
                      {hint} · {f.txs.length} movimientos
                    </span>
                  </span>
                  <Money cents={f.total} currency={opts.currency} className="shrink-0 font-semibold" />
                </button>
                {open === key && (
                  <div className="-mx-4 mt-1 divide-y divide-[var(--border)] border-y border-app">
                    {f.txs
                      .slice()
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .map((tx) => (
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
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-xs text-muted">
        No cambian los resultados: el gasto sigue siendo del ámbito de su categoría. Sirve para saber cuánta plata de un ámbito se usó para el otro.
      </p>
    </Card>
  );
}

import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAppState } from '@/app/state';
import { useBalances } from '@/data/balances';
import { useAccounts, useCategories, useSettings } from '@/data/hooks';
import { updateSettings } from '@/data/settings';
import { totalIn } from '@/domain/fx';
import { formatMoney } from '@/domain/money';
import type { Currency } from '@/domain/types';
import { FX_LABEL, useDefaultQuote } from '@/fx/quotes';
import { useAllTransactions } from '@/data/transactions';
import { isDual } from '@/domain/accounts';
import { totalByCurrency } from '@/domain/balances';
import { pctChange, periodResult } from '@/domain/results';
import { filterTxs, sortTxs } from '@/domain/txlist';
import { addMonths, monthLabel, monthRange, todayISO } from '@/ui/dates';
import { Icon } from '@/ui/Icon';
import { Money } from '@/ui/Money';
import { Card } from '@/ui/Page';
import { ScopeSelector } from '@/ui/ScopeSelector';
import { SyncBadge } from '@/ui/SyncBadge';
import { TxRow } from '../transactions/TxRow';
import { PendingRecurring } from './PendingRecurring';
import { TemplateChips } from './TemplateChips';
import { CardDueAlerts } from './CardDueAlerts';
import { BudgetAlerts } from './BudgetAlerts';
import { BackupReminder } from './BackupReminder';
import { Glyph } from '@/ui/glyphs';

/**
 * Inicio. Saldos y resumen del mes en vivo. Chips de plantillas, alertas y toggle ARS/USD
 * convertido llegan en las fases 3–6.
 */
export function HomePage() {
  const { hideAmounts, toggleHideAmounts, scopeFilter, openQuickAdd } = useAppState();
  const accounts = useAccounts().filter((a) => scopeFilter === 'all' || a.scope_id === scopeFilter);
  const allAccounts = useAccounts({ includeArchived: true });
  const categories = useCategories({ includeArchived: true });
  const txs = useAllTransactions();
  const { balances } = useBalances();
  const settings = useSettings();
  const display: Currency = settings?.display_currency ?? 'ARS';
  const { type: fxType, quote } = useDefaultQuote();

  const total = totalByCurrency(
    balances,
    accounts.map((a) => a.id),
  );
  const today = todayISO();
  const ym = today.slice(0, 7);

  const { cur, prev } = useMemo(() => {
    const list = txs ?? [];
    const curR = { ...monthRange(ym), scopeId: scopeFilter };
    // Mes anterior hasta el mismo día, para comparar peras con peras.
    const p = monthRange(addMonths(ym, -1));
    const day = Number(today.slice(8, 10));
    const prevTo = `${addMonths(ym, -1)}-${String(Math.min(day, Number(p.to.slice(8, 10)))).padStart(2, '0')}`;
    return {
      cur: periodResult(list, curR, display),
      prev: periodResult(list, { from: p.from, to: prevTo, scopeId: scopeFilter }, display),
    };
  }, [txs, ym, today, scopeFilter, display]);
  const converted = totalIn(total, display, quote?.sell);

  const last5 = useMemo(() => sortTxs(filterTxs(txs ?? [], { scopeId: scopeFilter })).slice(0, 5), [txs, scopeFilter]);
  const accById = new Map(allAccounts.map((a) => [a.id, a]));
  const catById = new Map(categories.map((c) => [c.id, c]));
  const expChange = pctChange(cur.expense, prev.expense);

  return (
    <div className="space-y-4 px-4 pt-3">
      <div className="flex items-center justify-between">
        <span className="text-lg font-semibold">Plata</span>
        <SyncBadge />
      </div>

      <ScopeSelector />

      <Card>
        <div className="flex items-center justify-between gap-2">
          <span className="flex-1 text-sm text-muted">Saldo total</span>
          <div role="radiogroup" aria-label="Moneda para mostrar" className="flex rounded-full bg-surface-2 p-0.5 text-xs">
            {(['ARS', 'USD'] as const).map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={display === c}
                onClick={() => void updateSettings({ display_currency: c })}
                className={`min-h-8 min-w-11 rounded-full px-2 ${display === c ? 'bg-surface font-semibold shadow-sm' : 'text-muted'}`}
              >
                {c === 'ARS' ? '$' : 'US$'}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={toggleHideAmounts}
            aria-label={hideAmounts ? 'Mostrar montos' : 'Ocultar montos'}
            className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-muted active:bg-surface-2"
          >
            <Icon name={hideAmounts ? 'eyeOff' : 'eye'} />
          </button>
        </div>
        {converted !== null ? (
          <Money cents={converted} currency={display} className="block text-4xl font-semibold" />
        ) : (
          <Money cents={total[display]} currency={display} className="block text-4xl font-semibold" />
        )}
        {total.ARS !== 0 && total.USD !== 0 && (
          <p className="mt-1 text-xs text-muted">
            <Money cents={total.ARS} currency="ARS" /> + <Money cents={total.USD} currency="USD" />
            {converted !== null && quote
              ? ` · dólar ${FX_LABEL[fxType]} ${formatMoney(quote.sell, 'ARS')}`
              : ' · sin cotización para convertir'}
          </p>
        )}
      </Card>

      <TemplateChips />

      <PendingRecurring />

      <CardDueAlerts />

      <BudgetAlerts />

      <BackupReminder />

      <Card>
        <h2 className="mb-2 text-sm text-muted">{monthLabel(ym)}</h2>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <div className="text-xs text-muted">Ingresos</div>
            <Money cents={cur.income} currency={display} tone="income" className="text-sm font-medium" />
          </div>
          <div>
            <div className="text-xs text-muted">Gastos</div>
            <Money cents={cur.expense} currency={display} tone="expense" className="text-sm font-medium" />
          </div>
          <div>
            <div className="text-xs text-muted">Resultado</div>
            <Money cents={cur.result} currency={display} tone="auto" className="text-sm font-semibold" />
          </div>
        </div>
        {expChange !== null && (
          <p className="mt-2 text-xs text-muted">
            Gastos {expChange >= 0 ? '▲' : '▼'} {Math.abs(expChange)}% vs. el mes pasado a esta altura
          </p>
        )}
      </Card>

      <section>
        <div className="mb-1 flex items-center justify-between">
          <h2 className="font-medium">Últimos movimientos</h2>
          <Link to="/movimientos" className="text-sm text-brand">
            Ver todos
          </Link>
        </div>
        {last5.length === 0 ? (
          <Card className="text-center text-sm text-muted">Tocá el + para cargar tu primer gasto.</Card>
        ) : (
          <div className="-mx-4 divide-y divide-[var(--border)] border-y border-app">
            {last5.map((tx) => (
              <TxRow
                key={tx.id}
                tx={tx}
                category={tx.category_id ? catById.get(tx.category_id) : undefined}
                account={accById.get(tx.account_id)}
                destAccount={tx.dest_account_id ? accById.get(tx.dest_account_id) : undefined}
                onOpen={() => tx.type !== 'adjustment' && openQuickAdd({ type: tx.type, editId: tx.id })}
              />
            ))}
          </div>
        )}
      </section>

      <Card>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="font-medium">Cuentas</h2>
          <Link to="/cuentas" className="text-sm text-brand">
            Ver todas
          </Link>
        </div>
        <ul className="divide-y divide-[var(--border)]">
          {accounts.map((a) => {
            const b = balances.get(a.id) ?? { ARS: 0, USD: 0 };
            return (
              <li key={a.id}>
                <Link to={`/cuentas/${a.id}`} className="flex min-h-12 items-center gap-3">
                  <Glyph icon={a.icon} color={a.color} size={32} />
                  <span className="flex-1 truncate">{a.name}</span>
                  <span className="text-right">
                    {isDual(a) ? (
                      <>
                        <Money cents={b.ARS} currency="ARS" className="block" />
                        {b.USD !== 0 && <Money cents={b.USD} currency="USD" className="block text-xs text-muted" />}
                      </>
                    ) : (
                      <Money cents={b[a.currency]} currency={a.currency} />
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}

import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAppState } from '@/app/state';
import { useBalances } from '@/data/balances';
import { useAccounts, useCategories, useSettings } from '@/data/hooks';
import { createTx, useAllTransactions } from '@/data/transactions';
import { adjustmentAmount } from '@/domain/balances';
import { formatMoney, parseAmount } from '@/domain/money';
import { filterTxs, sortTxs } from '@/domain/txlist';
import type { Currency } from '@/domain/types';
import { currentRate } from '@/fx/quotes';
import { todayISO } from '@/ui/dates';
import { Money } from '@/ui/Money';
import { Card, EmptyState, PageHeader } from '@/ui/Page';
import { haptic, useToast } from '@/ui/Toast';
import { TxRow } from '../transactions/TxRow';
import { ACCOUNT_TYPE_LABEL } from './AccountsPage';

export function AccountDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { openQuickAdd } = useAppState();
  const accounts = useAccounts({ includeArchived: true });
  const categories = useCategories({ includeArchived: true });
  const settings = useSettings();
  const all = useAllTransactions();
  const { balances } = useBalances();
  const toast = useToast();
  const [adjusting, setAdjusting] = useState<Currency | null>(null);
  const [realText, setRealText] = useState('');

  const account = accounts.find((a) => a.id === id);
  const txs = useMemo(() => sortTxs(filterTxs(all ?? [], { accountId: id })).slice(0, 50), [all, id]);
  if (!account) return <PageHeader title="Cuenta" back />;

  const bal = balances.get(account.id) ?? { ARS: 0, USD: 0 };
  const currencies: Currency[] = account.type === 'credit_card' ? ['ARS', 'USD'] : [account.currency];
  const accById = new Map(accounts.map((a) => [a.id, a]));
  const catById = new Map(categories.map((c) => [c.id, c]));

  async function saveAdjustment() {
    if (!adjusting || !account) return;
    const real = parseAmount(realText);
    if (real === null) return;
    const delta = adjustmentAmount(bal[adjusting], real);
    if (delta !== 0) {
      const fx = await currentRate(settings?.default_fx_type ?? 'mep');
      await createTx({
        type: 'adjustment',
        amount: delta,
        currency: adjusting,
        date: todayISO(),
        account_id: account.id,
        scope_id: account.scope_id,
        note: `Ajuste: saldo real ${formatMoney(real, adjusting)}`,
        ...fx,
      });
      haptic(20);
      toast(`Ajuste de ${formatMoney(delta, adjusting, { signed: true })}`);
    }
    setAdjusting(null);
    setRealText('');
  }

  return (
    <>
      <PageHeader
        title={`${account.icon} ${account.name}`}
        back
        right={
          <Link to={`/cuentas/${account.id}/editar`} className="flex min-h-11 items-center px-2 text-sm text-brand">
            Editar
          </Link>
        }
      />
      <div className="space-y-3 px-4">
        <Card>
          <div className="text-xs text-muted">
            {ACCOUNT_TYPE_LABEL[account.type]}
            {account.archived ? ' · Archivada' : ''}
          </div>
          {currencies.map((c) => (
            <div key={c} className="flex items-center justify-between">
              <Money cents={bal[c]} currency={c} className="text-3xl font-semibold" />
              <button
                type="button"
                onClick={() => {
                  setAdjusting(c);
                  setRealText('');
                }}
                className="min-h-11 rounded-lg px-2 text-sm text-brand"
              >
                Ajustar
              </button>
            </div>
          ))}
          {adjusting && (
            <div className="mt-3 space-y-2 rounded-xl bg-surface-2 p-3">
              <label className="block text-sm">
                Saldo real en {adjusting}
                <input
                  autoFocus
                  inputMode="decimal"
                  value={realText}
                  onChange={(e) => setRealText(e.target.value)}
                  placeholder="Ej: 125.300,50"
                  className="mt-1 min-h-11 w-full rounded-xl border border-app bg-surface px-3 text-lg outline-none focus:ring-2 focus:ring-brand"
                />
              </label>
              {parseAmount(realText) !== null && (
                <p className="text-xs text-muted">
                  Se registra un ajuste de{' '}
                  {formatMoney(adjustmentAmount(bal[adjusting], parseAmount(realText)!), adjusting, { signed: true })}. No cuenta
                  como ingreso ni gasto.
                </p>
              )}
              <div className="flex gap-2">
                <button type="button" onClick={() => setAdjusting(null)} className="min-h-11 flex-1 rounded-xl">
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={parseAmount(realText) === null}
                  onClick={() => void saveAdjustment()}
                  className="min-h-11 flex-1 rounded-xl bg-brand font-medium text-white disabled:opacity-40"
                >
                  Ajustar saldo
                </button>
              </div>
            </div>
          )}
        </Card>

        {account.type === 'credit_card' && (
          <Link to={`/tarjeta/${account.id}`} className="flex min-h-12 items-center justify-center rounded-xl bg-brand font-medium text-white">
            🧾 Resúmenes y cuotas
          </Link>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => openQuickAdd({ type: 'transfer', accountId: account.id })}
            className="min-h-12 rounded-xl bg-surface-2 text-sm font-medium"
          >
            🔁 Transferir desde acá
          </button>
          <button
            type="button"
            onClick={() => openQuickAdd({ type: 'transfer', destAccountId: account.id })}
            className="min-h-12 rounded-xl bg-surface-2 text-sm font-medium"
          >
            {account.type === 'credit_card' ? '💳 Pago suelto' : '📥 Transferir hacia acá'}
          </button>
        </div>

        <div className="flex items-center justify-between pt-2">
          <h2 className="font-medium">Últimos movimientos</h2>
          <button type="button" onClick={() => navigate(`/movimientos?cuenta=${account.id}`)} className="text-sm text-brand">
            Ver todos
          </button>
        </div>
      </div>
      {txs.length === 0 ? (
        <EmptyState icon="🪙" title="Sin movimientos en esta cuenta" />
      ) : (
        <div className="mt-2 divide-y divide-[var(--border)] border-y border-app">
          {txs.map((tx) => (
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
    </>
  );
}

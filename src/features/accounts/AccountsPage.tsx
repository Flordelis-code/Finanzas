import { Link } from 'react-router-dom';
import { useAppState } from '@/app/state';
import { useBalances } from '@/data/balances';
import { useAccounts, useScopes } from '@/data/hooks';
import { totalByCurrency } from '@/domain/balances';
import { totalIn } from '@/domain/fx';
import { FX_LABEL, useDefaultQuote } from '@/fx/quotes';
import { useSettings } from '@/data/hooks';
import type { Account, AccountType } from '@/domain/types';
import { Icon } from '@/ui/Icon';
import { Money } from '@/ui/Money';
import { Card, PageHeader } from '@/ui/Page';

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  cash: 'Efectivo',
  bank: 'Banco',
  wallet: 'Billetera virtual',
  credit_card: 'Tarjeta de crédito',
  investment: 'Inversiones',
};

export function AccountsPage() {
  const { scopeFilter, openQuickAdd } = useAppState();
  const accounts = useAccounts().filter((a) => scopeFilter === 'all' || a.scope_id === scopeFilter);
  const { balances } = useBalances();
  const total = totalByCurrency(
    balances,
    accounts.map((a) => a.id),
  );

  const display = useSettings()?.display_currency ?? 'ARS';
  const { type: fxType, quote } = useDefaultQuote();
  const converted = totalIn(total, display, quote?.sell);

  return (
    <>
      <PageHeader
        title="Cuentas"
        back
        right={
          <Link to="/cuentas/nueva" className="flex min-h-11 items-center px-2 text-sm text-brand">
            + Nueva
          </Link>
        }
      />
      <div className="space-y-3 px-4">
        <Card className="flex flex-wrap items-center justify-between gap-y-2">
          <div>
            <div className="text-xs text-muted">Total en pesos</div>
            <Money cents={total.ARS} currency="ARS" className="text-xl font-semibold" />
          </div>
          <div className="text-right">
            <div className="text-xs text-muted">Total en dólares</div>
            <Money cents={total.USD} currency="USD" className="text-xl font-semibold" />
          </div>
          {converted !== null && total.ARS !== 0 && total.USD !== 0 && (
            <div className="w-full border-t border-app pt-2 text-sm text-muted">
              Todo en {display === 'ARS' ? 'pesos' : 'dólares'}: <Money cents={converted} currency={display} className="font-semibold text-app" />{' '}
              <span className="text-xs">(dólar {FX_LABEL[fxType]})</span>
            </div>
          )}
        </Card>

        <button
          type="button"
          onClick={() => openQuickAdd({ type: 'transfer' })}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-surface-2 font-medium"
        >
          🔁 Transferir entre cuentas
        </button>

        <div className="space-y-2">
          {accounts.map((a) => (
            <AccountCard key={a.id} account={a} ars={balances.get(a.id)?.ARS ?? 0} usd={balances.get(a.id)?.USD ?? 0} />
          ))}
        </div>
        <Link to="/ambitos" className="block py-3 text-center text-sm text-muted">
          Administrar ámbitos
        </Link>
      </div>
    </>
  );
}

function AccountCard({ account: a, ars, usd }: { account: Account; ars: number; usd: number }) {
  const scopes = useScopes();
  const dual = a.type === 'credit_card';
  return (
    <Link to={`/cuentas/${a.id}`} className="flex items-center gap-3 rounded-2xl border border-app bg-surface p-3">
      <span
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-2xl"
        style={{ background: `${a.color}22` }}
        aria-hidden="true"
      >
        {a.icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">{a.name}</div>
        <div className="truncate text-xs text-muted">
          {ACCOUNT_TYPE_LABEL[a.type]} · {scopes.find((s) => s.id === a.scope_id)?.name}
        </div>
      </div>
      <div className="text-right">
        {dual ? (
          <>
            <Money cents={ars} currency="ARS" className="block font-medium" tone={ars < 0 ? 'expense' : 'none'} />
            {usd !== 0 && <Money cents={usd} currency="USD" className="block text-sm" tone={usd < 0 ? 'expense' : 'none'} />}
          </>
        ) : (
          <Money cents={a.currency === 'USD' ? usd : ars} currency={a.currency} className="font-medium" />
        )}
      </div>
      <Icon name="chevron" className="h-4 w-4 text-muted" />
    </Link>
  );
}

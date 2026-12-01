import { useAccounts, useScopes } from '@/data/hooks';
import type { AccountType } from '@/domain/types';
import { Card, PageHeader } from '@/ui/Page';
import { Money } from '@/ui/Money';

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  cash: 'Efectivo',
  bank: 'Banco',
  wallet: 'Billetera virtual',
  credit_card: 'Tarjeta de crédito',
  investment: 'Inversiones',
};

export function AccountsPage() {
  const accounts = useAccounts();
  const scopes = useScopes();
  const scopeName = (id: string) => scopes.find((s) => s.id === id)?.name ?? '';
  return (
    <>
      <PageHeader title="Cuentas" back />
      <div className="space-y-2 px-4">
        {accounts.map((a) => (
          <Card key={a.id} className="flex items-center gap-3 !p-3">
            <span
              className="flex h-11 w-11 items-center justify-center rounded-xl text-2xl"
              style={{ background: `${a.color}22` }}
              aria-hidden="true"
            >
              {a.icon}
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{a.name}</div>
              <div className="text-xs text-muted">
                {ACCOUNT_TYPE_LABEL[a.type]} · {a.type === 'credit_card' ? 'ARS + USD' : a.currency} · {scopeName(a.scope_id)}
              </div>
            </div>
            <Money cents={a.initial_balance} currency={a.currency} className="font-medium" />
          </Card>
        ))}
      </div>
    </>
  );
}

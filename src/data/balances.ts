import { useMemo } from 'react';
import { computeBalances, type BalanceMap } from '@/domain/balances';
import { useAccounts } from './hooks';
import { useAllTransactions } from './transactions';

/** Saldos actuales de todas las cuentas (incluye archivadas para no perder plata en totales). */
export function useBalances(): { balances: BalanceMap; ready: boolean } {
  const accounts = useAccounts({ includeArchived: true });
  const txs = useAllTransactions();
  const balances = useMemo(() => computeBalances(accounts, txs ?? []), [accounts, txs]);
  return { balances, ready: txs !== undefined };
}

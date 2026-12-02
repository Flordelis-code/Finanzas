import { isDual } from './accounts';
import { assertCents, type Cents } from './money';
import type { Account, Currency, Transaction, UUID } from './types';

/** Saldo de una cuenta por moneda. Las tarjetas pueden tener ARS y USD a la vez. */
export type CurrencyBalance = Record<Currency, Cents>;
export type BalanceMap = Map<UUID, CurrencyBalance>;

const empty = (): CurrencyBalance => ({ ARS: 0, USD: 0 });

/**
 * Efecto de un movimiento sobre los saldos:
 * - expense: resta en la cuenta.
 * - income: suma en la cuenta.
 * - transfer: resta `amount` (en `currency`) en el origen y suma `dest_amount` (en `dest_currency`) en el destino.
 * - adjustment: suma `amount` (con signo) en la cuenta.
 */
export function txEffects(tx: Transaction): { account_id: UUID; currency: Currency; delta: Cents }[] {
  switch (tx.type) {
    case 'expense':
      return [{ account_id: tx.account_id, currency: tx.currency, delta: -tx.amount }];
    case 'income':
    case 'adjustment':
      return [{ account_id: tx.account_id, currency: tx.currency, delta: tx.amount }];
    case 'transfer': {
      const out = [{ account_id: tx.account_id, currency: tx.currency, delta: -tx.amount }];
      if (tx.dest_account_id) {
        out.push({
          account_id: tx.dest_account_id,
          currency: tx.dest_currency ?? tx.currency,
          delta: tx.dest_amount ?? tx.amount,
        });
      }
      return out;
    }
  }
}

/**
 * Saldos de todas las cuentas = saldo inicial + efecto de cada movimiento vivo.
 * `until` (inclusive, 'YYYY-MM-DD') permite calcular el saldo a una fecha.
 */
export function computeBalances(accounts: readonly Account[], txs: readonly Transaction[], until?: string): BalanceMap {
  const map: BalanceMap = new Map();
  for (const a of accounts) {
    const b = empty();
    b[a.currency] += a.initial_balance;
    if (isDual(a) && a.currency !== 'USD' && a.initial_balance_usd) b.USD += a.initial_balance_usd;
    map.set(a.id, b);
  }
  for (const tx of txs) {
    if (tx.deleted_at) continue;
    if (until && tx.date > until) continue;
    for (const e of txEffects(tx)) {
      let b = map.get(e.account_id);
      if (!b) {
        b = empty();
        map.set(e.account_id, b);
      }
      b[e.currency] = assertCents(b[e.currency] + e.delta);
    }
  }
  return map;
}

/** Suma de saldos por moneda de un conjunto de cuentas (sin convertir). */
export function totalByCurrency(balances: BalanceMap, accountIds: Iterable<UUID>): CurrencyBalance {
  const t = empty();
  for (const id of accountIds) {
    const b = balances.get(id);
    if (!b) continue;
    t.ARS += b.ARS;
    t.USD += b.USD;
  }
  return t;
}

/**
 * Monto del ajuste necesario para que el saldo pase de `current` a `real`.
 * Positivo = sobraba plata, negativo = faltaba.
 */
export function adjustmentAmount(current: Cents, real: Cents): Cents {
  return assertCents(real - current);
}

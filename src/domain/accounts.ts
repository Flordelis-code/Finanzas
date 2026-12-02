import type { Account, Currency } from './types';

/**
 * Cuentas con pesos Y dólares a la vez: las tarjetas siempre, y las que tengan
 * `dual_currency` (p. ej. "Efectivo" con billetes de los dos, o IOL).
 * El resto tiene una sola moneda fija.
 */
export const isDual = (a: Pick<Account, 'type' | 'dual_currency'>): boolean => a.type === 'credit_card' || !!a.dual_currency;

export function currenciesOf(a: Pick<Account, 'type' | 'dual_currency' | 'currency'> | undefined): Currency[] {
  if (!a) return ['ARS'];
  return isDual(a) ? ['ARS', 'USD'] : [a.currency];
}

export const accepts = (a: Pick<Account, 'type' | 'dual_currency' | 'currency'>, c: Currency): boolean => currenciesOf(a).includes(c);

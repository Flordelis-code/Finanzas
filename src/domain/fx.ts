import { assertCents, divRound, type Cents } from './money';
import type { Currency, FxRate } from './types';

/**
 * Cotizaciones = enteros en centavos de ARS por 1 USD (ej. $1.234,50 → 123450).
 * Todas las conversiones son exactas con BigInt y redondeo half-away-from-zero.
 */

export function assertRate(rate: FxRate): FxRate {
  if (!Number.isSafeInteger(rate) || rate <= 0) throw new Error(`Cotización inválida: ${rate}`);
  return rate;
}

/** centavos ARS → centavos USD */
export function arsToUsd(ars: Cents, rate: FxRate): Cents {
  assertRate(rate);
  return assertCents(Number(divRound(BigInt(assertCents(ars)) * 100n, BigInt(rate))));
}

/** centavos USD → centavos ARS */
export function usdToArs(usd: Cents, rate: FxRate): Cents {
  assertRate(rate);
  return assertCents(Number(divRound(BigInt(assertCents(usd)) * BigInt(rate), 100n)));
}

/** Convierte entre monedas. Si son iguales, devuelve el mismo monto. */
export function convert(amount: Cents, from: Currency, to: Currency, rate: FxRate): Cents {
  if (from === to) return amount;
  return from === 'ARS' ? arsToUsd(amount, rate) : usdToArs(amount, rate);
}

/**
 * Cotización implícita de una operación ARS↔USD (ej. compra de dólares):
 * cuántos centavos de ARS por 1 USD.
 */
export function impliedRate(arsCents: Cents, usdCents: Cents): FxRate | null {
  if (usdCents === 0) return null;
  const r = Number(divRound(BigInt(Math.abs(arsCents)) * 100n, BigInt(Math.abs(usdCents))));
  return r > 0 ? r : null;
}

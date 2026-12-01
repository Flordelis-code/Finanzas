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

/**
 * Total "en una sola moneda" de un saldo con pesos y dólares.
 * Es un STOCK: se valúa con la cotización ACTUAL (`rate`). Si no hay cotización, se devuelve null
 * para que la UI muestre los montos por separado en vez de inventar.
 */
export function totalIn(b: { ARS: Cents; USD: Cents }, to: Currency, rate: FxRate | null | undefined): Cents | null {
  if (to === 'ARS') {
    if (b.USD === 0) return b.ARS;
    if (!rate) return null;
    return assertCents(b.ARS + usdToArs(b.USD, rate));
  }
  if (b.ARS === 0) return b.USD;
  if (!rate) return null;
  return assertCents(b.USD + arsToUsd(b.ARS, rate));
}

/** Validación de una cotización cargada a mano (en centavos). Rango razonable: $1 a $1.000.000 por dólar. */
export function isReasonableRate(rate: FxRate | null): rate is FxRate {
  return rate !== null && Number.isSafeInteger(rate) && rate >= 100 && rate <= 100_000_000;
}

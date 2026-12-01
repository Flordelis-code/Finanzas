/**
 * Dinero = enteros en centavos. NUNCA usar float para montos.
 * `Cents` es un number entero (seguro hasta ±9e15, o sea ±90 billones de pesos).
 */
export type Cents = number;

export class MoneyError extends Error {}

export function assertCents(n: number): Cents {
  if (!Number.isSafeInteger(n)) throw new MoneyError(`Monto inválido (no es entero en centavos): ${n}`);
  return n;
}

export function add(...xs: Cents[]): Cents {
  let total = 0;
  for (const x of xs) total += assertCents(x);
  return assertCents(total);
}

export function sub(a: Cents, b: Cents): Cents {
  return assertCents(assertCents(a) - assertCents(b));
}

export function neg(a: Cents): Cents {
  return a === 0 ? 0 : -assertCents(a);
}

export function sum<T>(items: readonly T[], pick: (t: T) => Cents): Cents {
  let total = 0;
  for (const it of items) total += assertCents(pick(it));
  return assertCents(total);
}

/**
 * División entera con redondeo "half away from zero" usando BigInt (exacta).
 */
export function divRound(numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) throw new MoneyError('División por cero');
  const negative = numerator < 0n !== denominator < 0n;
  const n = numerator < 0n ? -numerator : numerator;
  const d = denominator < 0n ? -denominator : denominator;
  const q = n / d;
  const r = n % d;
  const rounded = r * 2n >= d ? q + 1n : q;
  return negative ? -rounded : rounded;
}

/** a * num / den redondeado, sin pasar por float. */
export function mulDiv(a: Cents, num: number, den: number): Cents {
  assertCents(a);
  if (!Number.isSafeInteger(num) || !Number.isSafeInteger(den)) throw new MoneyError('mulDiv requiere enteros');
  const r = divRound(BigInt(a) * BigInt(num), BigInt(den));
  return assertCents(Number(r));
}

/**
 * Reparte `total` en `n` partes enteras. El resto de centavos va a la PRIMERA parte.
 * Ej: 1000 / 3 → [334, 333, 333]
 */
export function splitEven(total: Cents, n: number): Cents[] {
  assertCents(total);
  if (!Number.isInteger(n) || n < 1) throw new MoneyError(`Cantidad de partes inválida: ${n}`);
  const sign = total < 0 ? -1 : 1;
  const abs = Math.abs(total);
  const base = Math.floor(abs / n);
  const rest = abs - base * n;
  return Array.from({ length: n }, (_, i) => (sign * (i === 0 ? base + rest : base)) || 0);
}

// ---------- Parseo ----------

/**
 * Convierte un texto con formato argentino a centavos, sin float.
 * Acepta: "1234", "1.234", "1.234,5", "1234,56", "-12,3", "$ 1.234,56", "US$ 10".
 * El punto es separador de miles; la coma, decimal. Máximo 2 decimales.
 */
export function parseAmount(input: string): Cents | null {
  let s = input.replace(/US\$|\$|\s/g, '');
  if (s === '') return null;
  let negative = false;
  if (s.startsWith('-')) {
    negative = true;
    s = s.slice(1);
  }
  if (!/^[\d.]*(,\d{0,2})?$/.test(s)) return null;
  const [intPartRaw = '', decPartRaw = ''] = s.split(',');
  const intPart = intPartRaw.replace(/\./g, '');
  if (intPart === '' && decPartRaw === '') return null;
  if (intPart !== '' && !/^\d+$/.test(intPart)) return null;
  // Si hay puntos, tienen que ser separadores de miles válidos (grupos de 3).
  if (intPartRaw.includes('.') && !/^\d{1,3}(\.\d{3})+$/.test(intPartRaw)) return null;
  const dec = (decPartRaw + '00').slice(0, 2);
  const cents = BigInt(intPart || '0') * 100n + BigInt(dec);
  const n = Number(negative ? -cents : cents);
  return Number.isSafeInteger(n) ? n : null;
}

/** Número con punto decimal (formato de APIs: "1234.5" o 1234.5) → centavos, half-up. */
export function parseDecimalString(input: string | number): Cents {
  const s = typeof input === 'number' ? String(input) : input.trim();
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(s);
  if (!m) throw new MoneyError(`Número inválido: ${s}`);
  const sign = m[1] ?? '';
  const int = m[2] ?? '0';
  const frac = m[3] ?? '';
  const f3 = (frac + '000').slice(0, 3);
  let cents = BigInt(int) * 100n + BigInt(f3.slice(0, 2));
  if (Number(f3[2]) >= 5) cents += 1n;
  return assertCents(Number(sign === '-' ? -cents : cents));
}

// ---------- Teclado numérico propio ----------

/**
 * Estado del teclado: el texto que el usuario tipea (dígitos y como mucho una coma).
 * Se guarda como string para no perder ceros ni la coma mientras escribe.
 */
export type KeypadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '00' | ',' | 'back' | 'clear';

const MAX_INT_DIGITS = 13;

export function keypadPress(state: string, key: KeypadKey): string {
  if (key === 'clear') return '';
  if (key === 'back') return state.slice(0, -1);
  const [int = '', dec] = state.split(',');
  if (key === ',') {
    if (dec !== undefined) return state;
    return (state === '' ? '0' : state) + ',';
  }
  if (dec !== undefined) {
    const room = 2 - dec.length;
    if (room <= 0) return state;
    return state + key.slice(0, room);
  }
  let next = int + key;
  next = next.replace(/^0+(?=\d)/, '');
  if (next.length > MAX_INT_DIGITS) return state;
  return next;
}

export function keypadToCents(state: string): Cents {
  if (state === '') return 0;
  const [int = '0', dec = ''] = state.split(',');
  return assertCents(Number(BigInt(int || '0') * 100n + BigInt((dec + '00').slice(0, 2))));
}

/** Muestra lo tipeado con separador de miles, conservando la coma parcial: "1234," → "1.234," */
export function keypadDisplay(state: string): string {
  if (state === '') return '0';
  const [int = '0', dec] = state.split(',');
  const intFmt = (int || '0').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return dec === undefined ? intFmt : `${intFmt},${dec}`;
}

export function centsToKeypad(c: Cents): string {
  const abs = Math.abs(c);
  const int = Math.floor(abs / 100);
  const dec = abs % 100;
  if (dec === 0) return String(int);
  const d = String(dec).padStart(2, '0');
  return `${int},${d.endsWith('0') ? d[0] : d}`;
}

// ---------- Formato ----------

const intFormatter = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0, useGrouping: true });

export interface FormatOptions {
  /** Ocultar ",00" si el monto es entero. */
  compactDecimals?: boolean;
  /** Mostrar "+" en positivos. */
  signed?: boolean;
  /** Sin símbolo de moneda. */
  bare?: boolean;
}

export const CURRENCY_SYMBOL = { ARS: '$', USD: 'US$' } as const;

/**
 * Formato argentino: "$ 1.234.567,89" y "US$ 1.234,56".
 * La parte entera se formatea con Intl('es-AR') como BigInt (exacta) y los centavos se pegan aparte,
 * así nunca pasan por float.
 */
export function formatMoney(cents: Cents, currency: 'ARS' | 'USD', opts: FormatOptions = {}): string {
  assertCents(cents);
  const negative = cents < 0;
  const abs = Math.abs(cents);
  const int = BigInt(Math.floor(abs / 100));
  const dec = abs % 100;
  let num = intFormatter.format(int);
  if (!(opts.compactDecimals && dec === 0)) num += ',' + String(dec).padStart(2, '0');
  const body = opts.bare ? num : `${CURRENCY_SYMBOL[currency]} ${num}`;
  if (negative) return `-${body}`;
  if (opts.signed && cents > 0) return `+${body}`;
  return body;
}

export const MASKED = '••••••';

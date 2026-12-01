import { describe, expect, it } from 'vitest';
import {
  add, assertCents, centsToKeypad, divRound, formatMoney, keypadDisplay, keypadPress, keypadToCents,
  mulDiv, parseAmount, parseDecimalString, splitEven, sub, sum, type KeypadKey,
} from './money';

describe('aritmética en centavos', () => {
  it('suma y resta enteros', () => {
    expect(add(10, 20, 30)).toBe(60);
    expect(sub(100, 250)).toBe(-150);
    expect(sum([{ a: 1 }, { a: 2 }], (x) => x.a)).toBe(3);
  });
  it('rechaza floats', () => {
    expect(() => assertCents(0.1)).toThrow();
    expect(() => add(1, 0.5)).toThrow();
  });
  it('divRound redondea half away from zero', () => {
    expect(divRound(5n, 2n)).toBe(3n);
    expect(divRound(-5n, 2n)).toBe(-3n);
    expect(divRound(4n, 3n)).toBe(1n);
    expect(divRound(-4n, 3n)).toBe(-1n);
  });
  it('mulDiv exacto con números grandes', () => {
    expect(mulDiv(900_000_000_000, 3, 7)).toBe(385_714_285_714);
  });
});

describe('splitEven (cuotas)', () => {
  it('el resto va a la primera parte', () => {
    expect(splitEven(1000, 3)).toEqual([334, 333, 333]);
    expect(splitEven(100000, 6)).toEqual([16670, 16666, 16666, 16666, 16666, 16666]);
  });
  it('suma siempre el total', () => {
    for (const [t, n] of [[1, 6], [999_999, 12], [123_457, 7]] as const) {
      expect(splitEven(t, n).reduce((a, b) => a + b, 0)).toBe(t);
    }
  });
  it('funciona con negativos', () => {
    expect(splitEven(-1000, 3)).toEqual([-334, -333, -333]);
  });
});

describe('parseAmount (formato argentino)', () => {
  it.each([
    ['1234', 123400],
    ['1.234', 123400],
    ['1.234,5', 123450],
    ['1.234,56', 123456],
    ['$ 1.234.567,89', 123456789],
    ['US$ 1.234,56', 123456],
    [',5', 50],
    ['-12,3', -1230],
    ['0,01', 1],
  ])('%s → %i', (s, c) => expect(parseAmount(s)).toBe(c));
  it.each(['', 'abc', '1,234', '1,2,3', '12.34'])('inválido: %s', (s) => {
    expect(parseAmount(s)).toBeNull();
  });
});

describe('parseDecimalString (APIs)', () => {
  it('convierte decimales con punto', () => {
    expect(parseDecimalString('1234.5')).toBe(123450);
    expect(parseDecimalString('1234.505')).toBe(123451);
    expect(parseDecimalString(1415)).toBe(141500);
    expect(parseDecimalString(1415.5)).toBe(141550);
    expect(parseDecimalString('0.1')).toBe(10);
  });
});

describe('teclado numérico', () => {
  const type = (keys: KeypadKey[]) => keys.reduce(keypadPress, '');
  it('tipea enteros y decimales', () => {
    expect(type(['1', '2', '3', '4'])).toBe('1234');
    expect(type(['1', ',', '5', '0', '9'])).toBe('1,50');
    expect(type([',', '5'])).toBe('0,5');
    expect(type(['0', '0', '7'])).toBe('7');
    expect(type(['1', ',', ','])).toBe('1,');
    expect(type(['1', '00'])).toBe('100');
    expect(type(['1', ',', '00'])).toBe('1,00');
  });
  it('borra', () => {
    expect(type(['1', '2', 'back'])).toBe('1');
    expect(type(['1', '2', 'clear'])).toBe('');
  });
  it('convierte a centavos y muestra', () => {
    expect(keypadToCents('1234,5')).toBe(123450);
    expect(keypadToCents('1234,')).toBe(123400);
    expect(keypadToCents('')).toBe(0);
    expect(keypadDisplay('1234567,')).toBe('1.234.567,');
    expect(keypadDisplay('')).toBe('0');
    expect(centsToKeypad(123450)).toBe('1234,5');
    expect(centsToKeypad(123405)).toBe('1234,05');
    expect(centsToKeypad(100)).toBe('1');
  });
});

describe('formatMoney', () => {
  it('formato argentino', () => {
    expect(formatMoney(123456789, 'ARS')).toBe('$ 1.234.567,89');
    expect(formatMoney(123456, 'USD')).toBe('US$ 1.234,56');
    expect(formatMoney(0, 'ARS')).toBe('$ 0,00');
    expect(formatMoney(-5050, 'ARS')).toBe('-$ 50,50');
    expect(formatMoney(5000, 'ARS', { compactDecimals: true })).toBe('$ 50');
    expect(formatMoney(5000, 'ARS', { signed: true })).toBe('+$ 50,00');
    expect(formatMoney(123400, 'ARS')).toBe('$ 1.234,00');
  });
  it('montos enormes no pierden precisión', () => {
    expect(formatMoney(900_000_000_000_001, 'ARS')).toBe('$ 9.000.000.000.000,01');
  });
});

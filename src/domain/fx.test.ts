import { describe, expect, it } from 'vitest';
import { arsToUsd, convert, impliedRate, isReasonableRate, totalIn, usdToArs } from './fx';

const MEP = 123450; // $1.234,50

describe('conversiones de moneda', () => {
  it('ARS → USD redondea al centavo', () => {
    expect(arsToUsd(123450, MEP)).toBe(100); // $1.234,50 = US$ 1
    expect(arsToUsd(100000_00, MEP)).toBe(8100); // $100.000 → US$ 81,00 (81.004...)
    expect(arsToUsd(61725, MEP)).toBe(50); // mitad exacta
    expect(arsToUsd(-123450, MEP)).toBe(-100);
  });
  it('USD → ARS', () => {
    expect(usdToArs(100, MEP)).toBe(123450);
    expect(usdToArs(1, MEP)).toBe(1235); // 1234,5 → half-up
    expect(usdToArs(50000, 141500)).toBe(70750000);
  });
  it('convert con misma moneda no toca el monto', () => {
    expect(convert(999, 'ARS', 'ARS', MEP)).toBe(999);
    expect(convert(100, 'USD', 'ARS', MEP)).toBe(123450);
  });
  it('rechaza cotizaciones inválidas', () => {
    expect(() => arsToUsd(100, 0)).toThrow();
    expect(() => arsToUsd(100, 12.5)).toThrow();
  });
  it('cotización implícita de una compra de dólares', () => {
    // pagué $1.415.000 por US$ 1.000 → 1415,00
    expect(impliedRate(141500000, 100000)).toBe(141500);
    expect(impliedRate(100, 0)).toBeNull();
  });
});

describe('total valuado en una moneda (stocks a cotización actual)', () => {
  it('suma pesos y dólares convertidos', () => {
    expect(totalIn({ ARS: 100000, USD: 1000 }, 'ARS', 150000)).toBe(100000 + 1500000);
    expect(totalIn({ ARS: 150000, USD: 1000 }, 'USD', 150000)).toBe(1100);
  });
  it('sin cotización: solo si no hace falta convertir', () => {
    expect(totalIn({ ARS: 500, USD: 0 }, 'ARS', null)).toBe(500);
    expect(totalIn({ ARS: 0, USD: 700 }, 'USD', 0)).toBe(700);
    expect(totalIn({ ARS: 500, USD: 1 }, 'ARS', null)).toBeNull();
  });
  it('negativos (deuda de tarjeta)', () => {
    expect(totalIn({ ARS: -150000, USD: -100 }, 'USD', 150000)).toBe(-200);
  });
});

describe('cotización manual', () => {
  it('acepta valores razonables', () => {
    expect(isReasonableRate(165990)).toBe(true);
    expect(isReasonableRate(0)).toBe(false);
    expect(isReasonableRate(null)).toBe(false);
    expect(isReasonableRate(12.5)).toBe(false);
  });
});

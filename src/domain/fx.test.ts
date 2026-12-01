import { describe, expect, it } from 'vitest';
import { arsToUsd, convert, impliedRate, usdToArs } from './fx';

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

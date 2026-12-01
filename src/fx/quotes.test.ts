import { describe, expect, it } from 'vitest';
import { parseDolarApi } from './quotes';

describe('parseo de dolarapi', () => {
  it('mapea casas a tipos y convierte a centavos enteros', () => {
    const q = parseDolarApi(
      [
        { casa: 'oficial', compra: 1390, venta: 1440, fechaActualizacion: '2026-12-01T13:00:00Z' },
        { casa: 'bolsa', compra: 1450.5, venta: 1462.3, fechaActualizacion: '2026-12-01T13:00:00Z' },
        { casa: 'blue', compra: 1420, venta: 1445, fechaActualizacion: '2026-12-01T13:00:00Z' },
        { casa: 'tarjeta', compra: null, venta: 1872, fechaActualizacion: '2026-12-01T13:00:00Z' },
        { casa: 'cripto', compra: 1, venta: 1, fechaActualizacion: '' },
      ],
      'now',
    );
    expect(q.map((x) => x.type)).toEqual(['oficial', 'mep', 'blue', 'tarjeta']);
    expect(q[1]).toMatchObject({ buy: 145050, sell: 146230 });
    expect(q[3]).toMatchObject({ buy: 187200, sell: 187200 });
  });
});

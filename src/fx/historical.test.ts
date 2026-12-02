import 'fake-indexeddb/auto';
import { beforeAll, describe, expect, it } from 'vitest';
import { db } from '@/data/db';
import { rateForDate } from './historical';

beforeAll(async () => {
  // Histórico ya guardado en el dispositivo (no hace falta red) y cotización actual.
  await db.kv.put({
    key: 'hist_rates_mep',
    value: {
      at: Date.now(),
      series: [
        { date: '2026-11-13', sell: 150000 },
        { date: '2026-11-14', sell: 151000 },
        { date: '2026-11-17', sell: 152000 },
      ],
    },
  });
  await db.fx_quotes.put({ type: 'mep', buy: 165000, sell: 165990, source_updated_at: '', fetched_at: new Date().toISOString() });
});

describe('cotización según la fecha del movimiento', () => {
  it('fecha pasada → la de ese día (o el hábil anterior)', async () => {
    expect(await rateForDate('mep', '2026-11-14', '2026-12-02')).toEqual({ fx_rate: 151000, fx_type: 'mep', historical: true });
    // Sábado 15/11 → la del viernes 14/11
    expect((await rateForDate('mep', '2026-11-15', '2026-12-02')).fx_rate).toBe(151000);
  });
  it('hoy → la actual', async () => {
    expect(await rateForDate('mep', '2026-12-02', '2026-12-02')).toEqual({ fx_rate: 165990, fx_type: 'mep', historical: false });
  });
});

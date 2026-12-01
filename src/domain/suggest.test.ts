import { describe, expect, it } from 'vitest';
import { categoryFrequency, extractTags, shiftDate, suggestCategory } from './suggest';
import { filterTxs, groupByDay, sortTxs } from './txlist';
import { mkTx } from './testing';

describe('sugerencia de categoría por nota', () => {
  const history = [
    mkTx({ note: 'Nafta YPF', category_id: 'combustible' }),
    mkTx({ note: 'nafta shell', category_id: 'combustible' }),
    mkTx({ note: 'Coto compra semanal', category_id: 'super' }),
    mkTx({ note: 'nafta camioneta', category_id: 'combustible-trabajo', type: 'expense' }),
  ];
  it('"nafta" → la categoría más usada con esa palabra', () => {
    expect(suggestCategory('nafta', history, 'expense')).toBe('combustible');
  });
  it('ignora tildes, mayúsculas y prefijos', () => {
    expect(suggestCategory('COTO', history, 'expense')).toBe('super');
    expect(suggestCategory('naft', history, 'expense')).toBe('combustible');
  });
  it('sin coincidencias → null', () => {
    expect(suggestCategory('veterinaria', history, 'expense')).toBeNull();
    expect(suggestCategory('', history, 'expense')).toBeNull();
  });
});

describe('frecuencia de categorías', () => {
  it('cuenta usos recientes con más peso', () => {
    const f = categoryFrequency(
      [
        mkTx({ category_id: 'a', date: '2026-01-10' }),
        mkTx({ category_id: 'a', date: '2026-01-11' }),
        mkTx({ category_id: 'b', date: '2026-01-12' }),
        mkTx({ category_id: 'c', date: '2025-01-01' }), // fuera de ventana
      ],
      '2026-01-15',
    );
    expect(f.get('a')).toBe(3);
    expect(f.get('b')).toBe(1.5);
    expect(f.has('c')).toBe(false);
  });
});

describe('tags y fechas', () => {
  it('extrae #tags', () => {
    expect(extractTags('Asado #familia con #Amigos #familia')).toEqual(['familia', 'amigos']);
  });
  it('shiftDate cruza meses y años', () => {
    expect(shiftDate('2026-03-01', -1)).toBe('2026-02-28');
    expect(shiftDate('2025-12-31', 1)).toBe('2026-01-01');
  });
});

describe('lista de movimientos', () => {
  const txs = [
    mkTx({ id: '1', date: '2026-01-10', type: 'expense', amount: 1000, note: 'Café', category_id: 'comida' }),
    mkTx({ id: '2', date: '2026-01-10', type: 'income', amount: 5000, note: 'Ecografía', category_id: 'eco', scope_id: 'trabajo' }),
    mkTx({ id: '3', date: '2026-01-11', type: 'transfer', amount: 9999, account_id: 'bank', dest_account_id: 'cash' }),
    mkTx({ id: '4', date: '2026-01-12', type: 'expense', amount: 100, currency: 'USD', tags: ['viaje'] }),
  ];
  it('agrupa por día con neto (sin transferencias)', () => {
    const g = groupByDay(sortTxs([...txs]));
    expect(g.map((d) => d.date)).toEqual(['2026-01-12', '2026-01-11', '2026-01-10']);
    expect(g[2]!.net).toEqual({ ARS: 4000, USD: 0 });
    expect(g[1]!.net).toEqual({ ARS: 0, USD: 0 });
    expect(g[0]!.net).toEqual({ ARS: 0, USD: -100 });
  });
  it('filtra por texto, tipo, ámbito, cuenta, moneda y tag', () => {
    expect(filterTxs(txs, { text: 'cafe' }).map((t) => t.id)).toEqual(['1']);
    expect(filterTxs(txs, { type: 'income' }).map((t) => t.id)).toEqual(['2']);
    expect(filterTxs(txs, { scopeId: 'trabajo' }).map((t) => t.id)).toEqual(['2']);
    expect(filterTxs(txs, { accountId: 'cash' }).map((t) => t.id)).toEqual(['3']);
    expect(filterTxs(txs, { currency: 'USD' }).map((t) => t.id)).toEqual(['4']);
    expect(filterTxs(txs, { tag: 'viaje' }).map((t) => t.id)).toEqual(['4']);
    expect(filterTxs(txs, { from: '2026-01-11', to: '2026-01-11' }).map((t) => t.id)).toEqual(['3']);
  });
  it('filtro por categoría incluye subcategorías', () => {
    const cats = [
      { id: 'serv', parent_id: null, name: 'Servicios' },
      { id: 'luz', parent_id: 'serv', name: 'Luz' },
    ] as never[];
    const list = [mkTx({ id: 'x', category_id: 'luz' }), mkTx({ id: 'y', category_id: 'otra' })];
    expect(filterTxs(list, { categoryId: 'serv' }, cats).map((t) => t.id)).toEqual(['x']);
  });
});

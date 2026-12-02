/// <reference types="node" />
import { describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { buildReportDoc } from '@/domain/reportModel';
import { buildPeriodSummary } from '@/domain/summary';
import { mkAccount, mkTx } from '@/domain/testing';
import type { Category, Scope } from '@/domain/types';
import { docToPdf, docToXlsx } from './exporters';

const OUT = process.env.EXPORT_OUT;
const scopes = [
  { id: 'per', name: 'Personal' },
  { id: 'vet', name: 'Veterinaria' },
] as Scope[];
const accounts = [
  mkAccount({ id: 'mp', name: 'Mercado Pago', scope_id: 'per', initial_balance: 25000000 }),
  mkAccount({ id: 'cash', name: 'Efectivo', scope_id: 'per', dual_currency: true, initial_balance: 8000000, initial_balance_usd: 50000 }),
  mkAccount({ id: 'uala', name: 'Ualá', scope_id: 'vet', initial_balance: 120000000 }),
  mkAccount({ id: 'nada', name: 'Banco sin uso', scope_id: 'per' }),
];
const categories = [
  { id: 'super', name: 'Supermercado', type: 'expense', scope_id: 'per', parent_id: null },
  { id: 'serv', name: 'Servicios', type: 'expense', scope_id: 'per', parent_id: null },
  { id: 'luz', name: 'Luz', type: 'expense', scope_id: 'per', parent_id: 'serv' },
  { id: 'eco', name: 'Ecografías', type: 'income', scope_id: 'vet', parent_id: null },
  { id: 'campo', name: 'Trabajo a campo', type: 'income', scope_id: 'vet', parent_id: null },
  { id: 'insumos', name: 'Insumos veterinarios', type: 'expense', scope_id: 'vet', parent_id: null },
] as Category[];
const txs = [
  mkTx({ type: 'income', amount: 185000000, account_id: 'uala', scope_id: 'vet', category_id: 'eco', date: '2026-12-02', note: 'Ecografías semana 1' }),
  mkTx({ type: 'income', amount: 92000000, account_id: 'uala', scope_id: 'vet', category_id: 'campo', date: '2026-12-09', note: 'Tacto campo Rivadavia' }),
  mkTx({ type: 'expense', amount: 45000000, account_id: 'uala', scope_id: 'per', category_id: 'super', date: '2026-12-03', note: 'Coto' }),
  mkTx({ type: 'expense', amount: 12500000, account_id: 'mp', scope_id: 'per', category_id: 'luz', date: '2026-12-05', note: 'Edemsa' }),
  mkTx({ type: 'expense', amount: 38000000, account_id: 'uala', scope_id: 'vet', category_id: 'insumos', date: '2026-12-06', note: 'Jeringas y gel' }),
  mkTx({ type: 'expense', amount: 2000, currency: 'USD', fx_rate: 165990, account_id: 'cash', scope_id: 'per', category_id: 'super', date: '2026-12-07' }),
];

describe('exportar resumen', () => {
  const s = buildPeriodSummary({ txs, accounts, categories, scopes, from: '2026-12-01', to: '2026-12-31', opts: { mode: 'purchase', currency: 'ARS', payDate: () => null } });
  const doc = buildReportDoc(s, { categories, accounts, periodLabel: 'Diciembre 2026', includeDetail: true, fxNote: 'Cotización de referencia: dólar MEP $ 1.659,90.' });

  it('genera un PDF válido', async () => {
    const blob = await docToPdf(doc);
    const buf = Buffer.from(await blob.arrayBuffer());
    expect(buf.subarray(0, 4).toString()).toBe('%PDF');
    if (OUT) writeFileSync(`${OUT}/resumen.pdf`, buf);
  });
  it('genera un Excel válido (zip)', async () => {
    const blob = await docToXlsx(doc);
    const buf = Buffer.from(await blob.arrayBuffer());
    expect(buf.subarray(0, 2).toString()).toBe('PK');
    if (OUT) writeFileSync(`${OUT}/resumen.xlsx`, buf);
  });
});

import 'fake-indexeddb/auto';
import { beforeAll, describe, expect, it } from 'vitest';
import { computeBalances } from '@/domain/balances';
import { db } from './db';
import { ensureSeed, seedId } from './seed';
import { assignPendingCharges, createInstallmentPurchase, deleteInstallmentPlan, payStatement, statementId, updateStatementDates } from './cards';
import { createTx } from './transactions';
import type { Account } from '@/domain/types';

const CARD = seedId('account:credit-card'); // cierre 25, vence 5
const BANK = seedId('account:bank');
const PERSONAL = seedId('scope:personal');
let card: Account;

const draft = (p: { amount: number; date: string; currency?: 'ARS' | 'USD' }) => ({
  type: 'expense' as const,
  amount: p.amount,
  currency: p.currency ?? ('ARS' as const),
  date: p.date,
  account_id: CARD,
  scope_id: PERSONAL,
  category_id: null,
  fx_rate: 150000,
  fx_type: 'mep' as const,
});

beforeAll(async () => {
  await ensureSeed();
  card = (await db.accounts.get(CARD))!;
});

describe('cuotas en la base local', () => {
  it('6 cuotas antes del cierre: resúmenes nov→abr, deuda total en la tarjeta', async () => {
    const txs = await createInstallmentPurchase(card, draft({ amount: 600000, date: '2026-11-20' }), 6, 'Heladera');
    expect(txs.map((t) => t.statement_id)).toEqual(
      ['2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04'].map((p) => statementId(CARD, p)),
    );
    const st = await db.card_statements.get(statementId(CARD, '2026-11'));
    expect(st).toMatchObject({ close_date: '2026-11-25', due_date: '2026-12-05' });
    const all = await db.transactions.toArray();
    expect(computeBalances([card], all).get(CARD)!.ARS).toBe(-600000);
  });

  it('6 cuotas después del cierre arrancan en el resumen siguiente', async () => {
    const txs = await createInstallmentPurchase(card, draft({ amount: 600000, date: '2026-11-26' }), 6, 'TV');
    expect(txs[0]!.statement_id).toBe(statementId(CARD, '2026-12'));
    expect(txs[5]!.statement_id).toBe(statementId(CARD, '2027-05'));
    await deleteInstallmentPlan(txs[0]!.installment_plan_id!);
    expect((await db.transactions.bulkGet(txs.map((t) => t.id))).every((t) => !!t?.deleted_at)).toBe(true);
  });

  it('consumos en 1 pago se asignan, y mover el cierre los reasigna', async () => {
    const a = await createTx(draft({ amount: 1000, date: '2026-12-24' }));
    const b = await createTx(draft({ amount: 99, date: '2026-12-26', currency: 'USD' }));
    expect(await assignPendingCharges(card)).toBe(2);
    expect((await db.transactions.get(a.id))!.statement_id).toBe(statementId(CARD, '2026-12'));
    expect((await db.transactions.get(b.id))!.statement_id).toBe(statementId(CARD, '2027-01'));
    // El banco cerró diciembre el 27: la compra del 26 pasa a diciembre.
    const dec = (await db.card_statements.get(statementId(CARD, '2026-12')))!;
    await updateStatementDates(card, dec, '2026-12-27', '2027-01-08');
    expect((await db.transactions.get(b.id))!.statement_id).toBe(statementId(CARD, '2026-12'));
  });

  it('pagar resumen: transfiere y marca pagado, la deuda baja', async () => {
    const st = (await db.card_statements.get(statementId(CARD, '2026-11')))!;
    await payStatement(card, st, [
      { currency: 'ARS', from_account_id: BANK, from_currency: 'ARS', amount: 100000, dest_amount: 100000, fx_rate: 150000 },
    ], '2026-12-04', { ARS: 100000, USD: 0 });
    expect((await db.card_statements.get(st.id))!.paid_at).not.toBeNull();
    const all = await db.transactions.toArray();
    const bal = computeBalances([card, (await db.accounts.get(BANK))!], all);
    expect(bal.get(BANK)!.ARS).toBe(-100000);
  });
});

describe('pago parcial del resumen', () => {
  it('pagar menos queda "parcial" con lo que falta; completar lo marca pagado', async () => {
    const { paymentStatus } = await import('@/domain/statements');
    const st = (await db.card_statements.get(statementId(CARD, '2026-12')))!;
    const total = { ARS: 100000, USD: 99 };
    await payStatement(card, st, [{ currency: 'ARS', from_account_id: BANK, from_currency: 'ARS', amount: 40000, dest_amount: 40000, fx_rate: 150000 }], '2026-12-10', total);
    let row = (await db.card_statements.get(st.id))!;
    expect(row.paid_at).toBeNull();
    expect(paymentStatus(total, { ARS: row.paid_ars ?? 0, USD: row.paid_usd ?? 0 }, false)).toEqual({ status: 'partial', remaining: { ARS: 60000, USD: 99 } });
    await payStatement(card, row, [
      { currency: 'ARS', from_account_id: BANK, from_currency: 'ARS', amount: 60000, dest_amount: 60000, fx_rate: 150000 },
      { currency: 'USD', from_account_id: BANK, from_currency: 'ARS', amount: 15000, dest_amount: 99, fx_rate: 151515 },
    ], '2026-12-11', total);
    row = (await db.card_statements.get(st.id))!;
    expect(row.paid_at).not.toBeNull();
    expect([row.paid_ars, row.paid_usd]).toEqual([100000, 99]);
  });
});

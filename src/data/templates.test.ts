import 'fake-indexeddb/auto';
import { beforeAll, describe, expect, it } from 'vitest';
import { db } from './db';
import { ensureSeed, seedId } from './seed';
import { confirmOccurrence, emptyRule, emptyTemplate, occurrenceId, runRecurring, saveRule, saveTemplate, skipOccurrence } from './templates';
import { dueOccurrences } from '@/domain/recurring';

const CASH = seedId('account:cash-ars');
const PERSONAL = seedId('scope:personal');
const SUPER = seedId(`category:${PERSONAL}:expense:Supermercado`);

beforeAll(async () => {
  await ensureSeed();
  await db.fx_quotes.put({ type: 'mep', buy: 150000, sell: 150000, source_updated_at: '', fetched_at: new Date().toISOString() });
});

describe('motor de recurrentes (con base local)', () => {
  it('una mensual en modo auto aparece en su fecha, una sola vez', async () => {
    const t = { ...emptyTemplate(PERSONAL), name: 'Alquiler', amount: 50000000, account_id: CASH, category_id: SUPER };
    await saveTemplate(t);
    const r = { ...emptyRule(t.id, '2026-11-01'), day: 10, mode: 'auto' as const };
    await saveRule(r);

    expect(await runRecurring('2026-11-09')).toBe(0);
    expect(await runRecurring('2026-11-10')).toBe(1);
    expect(await runRecurring('2026-11-10')).toBe(0); // idempotente
    const tx = await db.transactions.get(occurrenceId(r.id, '2026-11-10'));
    expect(tx).toMatchObject({ amount: 50000000, date: '2026-11-10', recurring_id: r.id, fx_rate: 150000, template_id: t.id });
    // se pone al día
    expect(await runRecurring('2027-01-15')).toBe(2);
  });

  it('un movimiento generado y borrado no se vuelve a generar', async () => {
    const t = { ...emptyTemplate(PERSONAL), name: 'Gym', amount: 2000000, account_id: CASH, category_id: SUPER };
    await saveTemplate(t);
    const r = { ...emptyRule(t.id, '2026-11-01'), day: 5, mode: 'auto' as const };
    await saveRule(r);
    await runRecurring('2026-11-05');
    const id = occurrenceId(r.id, '2026-11-05');
    await db.transactions.update(id, { deleted_at: '2026-11-06T00:00:00Z' });
    expect(await runRecurring('2026-11-06')).toBe(0);
  });

  it('modo confirmar con monto variable (la luz): pide monto, confirma u omite', async () => {
    const t = { ...emptyTemplate(PERSONAL), name: 'Luz', amount: null, account_id: CASH, category_id: SUPER };
    await saveTemplate(t);
    const r = { ...emptyRule(t.id, '2026-10-01'), day: 15, mode: 'confirm' as const };
    await saveRule(r);
    await runRecurring('2026-12-20');
    expect(await db.transactions.where('recurring_id').equals(r.id).count()).toBe(0); // nunca auto-registra

    const due = dueOccurrences(r, '2026-12-20', new Set());
    expect(due).toEqual(['2026-10-15', '2026-11-15', '2026-12-15']);
    const p = { rule: r, template: t, date: '2026-10-15' };
    expect(await confirmOccurrence(p)).toBeNull(); // sin monto no se puede
    const tx = await confirmOccurrence(p, 3456789);
    expect(tx?.amount).toBe(3456789);
    await skipOccurrence({ rule: r, template: t, date: '2026-11-15' });
    const updated = (await db.recurring_rules.get(r.id))!;
    expect(dueOccurrences(updated, '2026-12-20', new Set(['2026-10-15']))).toEqual(['2026-12-15']);
  });
});

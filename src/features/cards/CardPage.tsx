import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useAppState } from '@/app/state';
import { useBalances } from '@/data/balances';
import {
  assignPendingCharges, getOrCreateStatement, markStatementPaid, updateStatementDates, useCardStatements, type StatementView,
} from '@/data/cards';
import { useAccounts, useCategories } from '@/data/hooks';
import { formatMoney } from '@/domain/money';
import type { Account } from '@/domain/types';
import { dayLabel, monthLabel, shortDate, todayISO } from '@/ui/dates';
import { Money } from '@/ui/Money';
import { Card, EmptyState, PageHeader } from '@/ui/Page';
import { useToast } from '@/ui/Toast';
import { TxRow } from '../transactions/TxRow';
import { PayStatementSheet } from './PayStatementSheet';

export function CardPage() {
  const { id = '' } = useParams();
  const accounts = useAccounts({ includeArchived: true });
  const card = accounts.find((a) => a.id === id && a.type === 'credit_card');
  const today = todayISO();
  const data = useCardStatements(card, today);
  const { balances } = useBalances();
  const [showOld, setShowOld] = useState(false);
  const [paying, setPaying] = useState<StatementView | null>(null);

  // Asigna resumen a consumos cargados sin cuotas (1 pago, plantillas, recurrentes, editados).
  useEffect(() => {
    if (card) void assignPendingCharges(card);
  }, [card]);

  const sections = useMemo(() => {
    if (!data) return null;
    const { list, current } = data;
    const hasAmount = (s: StatementView) => s.total.ARS !== 0 || s.total.USD !== 0;
    return {
      toPay: list.filter((s) => s.period < current && !s.paid && hasAmount(s)),
      current: list.find((s) => s.period === current)!,
      upcoming: list.filter((s) => s.period > current && hasAmount(s)),
      old: list.filter((s) => s.period < current && (s.paid || !hasAmount(s))).reverse(),
    };
  }, [data]);

  if (!card) return <PageHeader title="Tarjeta" back />;
  const bal = balances.get(card.id) ?? { ARS: 0, USD: 0 };
  const futureInstallments = sections ? sections.upcoming.reduce((a, s) => a + s.total.ARS, 0) : 0;

  return (
    <>
      <PageHeader title={card.name} back />
      <div className="space-y-3 px-4 pb-6">
        <Card className="space-y-1">
          <div className="text-xs text-muted">Deuda total (incluye cuotas futuras)</div>
          <div className="flex items-baseline justify-between">
            {(bal.ARS !== 0 || bal.USD === 0) && <Money cents={-bal.ARS} currency="ARS" className="text-2xl font-semibold" />}
            {bal.USD !== 0 && <Money cents={-bal.USD} currency="USD" className="text-lg font-medium" />}
          </div>
          {futureInstallments > 0 && (
            <p className="text-xs text-muted">
              De eso, en resúmenes futuros: <Money cents={futureInstallments} currency="ARS" />
            </p>
          )}
          {card.credit_limit ? (
            <p className="text-xs text-muted">
              Disponible: <Money cents={card.credit_limit + Math.min(0, bal.ARS)} currency="ARS" /> de{' '}
              <Money cents={card.credit_limit} currency="ARS" />
            </p>
          ) : null}
          <p className="text-xs text-muted">
            Cierra el día {card.closing_day ?? 25} y vence el {card.due_day ?? 5} (podés corregir cada resumen).
          </p>
        </Card>

        {sections && (
          <>
            {sections.toPay.map((s) => (
              <StatementCard key={s.period} card={card} s={s} label="A pagar" onPay={() => setPaying(s)} highlight />
            ))}
            <StatementCard card={card} s={sections.current} label="En curso" onPay={() => setPaying(sections.current)} />
            {sections.upcoming.length > 0 && <h2 className="pt-2 text-sm font-medium text-muted">Próximos resúmenes</h2>}
            {sections.upcoming.map((s) => (
              <StatementCard key={s.period} card={card} s={s} label="Próximo" collapsed />
            ))}
            {sections.old.length > 0 && (
              <button type="button" onClick={() => setShowOld((v) => !v)} className="min-h-11 w-full text-sm text-brand">
                {showOld ? 'Ocultar anteriores' : `Ver resúmenes anteriores (${sections.old.length})`}
              </button>
            )}
            {showOld &&
              sections.old.map((s) => <StatementCard key={s.period} card={card} s={s} label="Cerrado" collapsed onPay={() => setPaying(s)} />)}
          </>
        )}
      </div>
      {paying && <PayStatementSheet card={card} s={paying} onClose={() => setPaying(null)} />}
    </>
  );
}

function StatementCard({
  card,
  s,
  label,
  onPay,
  collapsed: initiallyCollapsed = false,
  highlight = false,
}: {
  card: Account;
  s: StatementView;
  label: string;
  onPay?: () => void;
  collapsed?: boolean;
  highlight?: boolean;
}) {
  const [collapsed, setCollapsed] = useState(initiallyCollapsed);
  const [editing, setEditing] = useState(false);
  const [close, setClose] = useState(s.close_date);
  const [due, setDue] = useState(s.due_date);
  const { openQuickAdd } = useAppState();
  const accounts = useAccounts({ includeArchived: true });
  const categories = useCategories({ includeArchived: true });
  const toast = useToast();
  const today = todayISO();
  const empty = s.total.ARS === 0 && s.total.USD === 0;

  async function saveDates() {
    const st = s.row ?? (await getOrCreateStatement(card, s.period));
    await updateStatementDates(card, st, close, due);
    setEditing(false);
    toast('Fechas del resumen actualizadas');
  }

  async function togglePaid() {
    const st = s.row ?? (await getOrCreateStatement(card, s.period));
    await markStatementPaid(st, !s.paid);
  }

  return (
    <Card className={`space-y-2 ${highlight ? 'border-amber-500/50' : ''}`}>
      <button type="button" onClick={() => setCollapsed((v) => !v)} className="flex w-full items-start justify-between gap-2 text-left">
        <span>
          <span className="block text-xs text-muted">
            {label}
            {s.status === 'paid' ? ' · Pagado' : s.status === 'partial' ? ' · Pagado parcialmente' : ''}
          </span>
          <span className="block font-medium">Resumen {monthLabel(s.period)}</span>
          <span className="block text-xs text-muted">
            Cierra {shortDate(s.close_date)} · vence {dayLabel(s.due_date, today).toLowerCase()}
          </span>
        </span>
        <span className="text-right">
          {(s.total.ARS !== 0 || s.total.USD === 0) && <Money cents={s.total.ARS} currency="ARS" className="block text-lg font-semibold" />}
          {s.total.USD !== 0 && <Money cents={s.total.USD} currency="USD" className="block text-lg font-semibold" />}
        </span>
      </button>

      {s.status === 'partial' && (
        <p className="rounded-lg bg-amber-500/10 px-2 py-1.5 text-xs text-amber-400">
          Pagaste {[s.paidAmounts.ARS ? formatMoney(s.paidAmounts.ARS, 'ARS') : '', s.paidAmounts.USD ? formatMoney(s.paidAmounts.USD, 'USD') : ''].filter(Boolean).join(' + ')} · faltan{' '}
          {[s.remaining.ARS ? formatMoney(s.remaining.ARS, 'ARS') : '', s.remaining.USD ? formatMoney(s.remaining.USD, 'USD') : ''].filter(Boolean).join(' + ')}
        </p>
      )}
      {!collapsed && (
        <>
          {editing ? (
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-surface-2 p-2 text-sm">
              <label className="space-y-1">
                <span className="text-xs text-muted">Cierre real</span>
                <input type="date" value={close} onChange={(e) => setClose(e.target.value)} className="min-h-11 w-full rounded-lg border border-app bg-surface px-2" />
              </label>
              <label className="space-y-1">
                <span className="text-xs text-muted">Vencimiento real</span>
                <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="min-h-11 w-full rounded-lg border border-app bg-surface px-2" />
              </label>
              <button type="button" onClick={() => setEditing(false)} className="min-h-11">
                Cancelar
              </button>
              <button
                type="button"
                disabled={!close || !due || due <= close}
                onClick={() => void saveDates()}
                className="min-h-11 rounded-lg bg-brand font-medium text-white disabled:opacity-40"
              >
                Guardar fechas
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {onPay && !empty && !s.paid && (
                <button type="button" onClick={onPay} className="min-h-11 flex-1 rounded-xl bg-brand px-3 text-sm font-medium text-white">
                  Pagar resumen
                </button>
              )}
              {!empty && (
                <button type="button" onClick={() => void togglePaid()} className="min-h-11 rounded-xl bg-surface-2 px-3 text-sm">
                  {s.paid ? 'Marcar no pagado' : 'Marcar pagado'}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setClose(s.close_date);
                  setDue(s.due_date);
                  setEditing(true);
                }}
                className="min-h-11 rounded-xl bg-surface-2 px-3 text-sm"
              >
                Corregir fechas
              </button>
            </div>
          )}

          {s.items.length === 0 ? (
            <EmptyState icon="receipt" title="Sin consumos en este resumen" />
          ) : (
            <div className="-mx-4 divide-y divide-[var(--border)] border-y border-app">
              {s.items.map((tx) => (
                <TxRow
                  key={tx.id}
                  tx={tx}
                  category={tx.category_id ? categories.find((c) => c.id === tx.category_id) : undefined}
                  account={accounts.find((a) => a.id === tx.account_id)}
                  onOpen={() => openQuickAdd({ type: tx.type === 'income' ? 'income' : 'expense', editId: tx.id })}
                />
              ))}
            </div>
          )}
        </>
      )}
    </Card>
  );
}

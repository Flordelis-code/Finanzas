import { useEffect, useMemo, useState } from 'react';
import { getOrCreateStatement, payStatement, type PaymentPart, type StatementView } from '@/data/cards';
import { useAccounts } from '@/data/hooks';
import { accepts } from '@/domain/accounts';
import { impliedRate, usdToArs } from '@/domain/fx';
import { centsToKeypad, formatMoney, parseAmount } from '@/domain/money';
import type { Account, Currency, UUID } from '@/domain/types';
import { FX_LABEL, useQuotes } from '@/fx/quotes';
import { monthLabel, todayISO } from '@/ui/dates';
import { haptic, useToast } from '@/ui/Toast';

/**
 * Pagar resumen: una transferencia por moneda hacia la tarjeta.
 * La parte en dólares se puede pagar con dólares o con pesos (monto en pesos editable:
 * el banco aplica su cotización y percepciones, cargá lo que realmente te debitaron).
 */
export function PayStatementSheet({ card, s, onClose }: { card: Account; s: StatementView; onClose: () => void }) {
  const accounts = useAccounts().filter((a) => a.type !== 'credit_card');
  const quotes = useQuotes();
  const toast = useToast();
  const arsAccounts = accounts.filter((a) => accepts(a, 'ARS'));
  const oficial = quotes.find((q) => q.type === 'oficial')?.sell ?? quotes.find((q) => q.type === 'mep')?.sell ?? 0;

  const [arsFrom, setArsFrom] = useState<UUID>(arsAccounts.find((a) => a.type === 'bank')?.id ?? arsAccounts[0]?.id ?? '');
  const [arsAmount, setArsAmount] = useState(centsToKeypad(Math.max(0, s.remaining.ARS)));
  const [usdFrom, setUsdFrom] = useState<UUID>(
    accounts.find((a) => accepts(a, 'USD'))?.id ?? arsAccounts.find((a) => a.type === 'bank')?.id ?? accounts[0]?.id ?? '',
  );
  const usdSource = accounts.find((a) => a.id === usdFrom);
  const usdInPesos = !!usdSource && !accepts(usdSource, 'USD');
  const [usdPesos, setUsdPesos] = useState(() => (oficial ? centsToKeypad(usdToArs(Math.max(0, s.remaining.USD), oficial)) : ''));
  const [saving, setSaving] = useState(false);

  // Las cotizaciones se leen de la base en forma asíncrona: completar el estimado cuando llegan.
  useEffect(() => {
    if (usdInPesos && usdPesos === '' && oficial && s.remaining.USD > 0) setUsdPesos(centsToKeypad(usdToArs(s.remaining.USD, oficial)));
  }, [usdInPesos, usdPesos, oficial, s.remaining.USD]);

  const parts = useMemo<PaymentPart[]>(() => {
    const out: PaymentPart[] = [];
    const ars = parseAmount(arsAmount);
    if (s.remaining.ARS > 0 && ars && ars > 0 && arsFrom) {
      out.push({ currency: 'ARS', from_account_id: arsFrom, from_currency: 'ARS', amount: ars, dest_amount: ars, fx_rate: oficial || 1 });
    }
    if (s.remaining.USD > 0 && usdSource) {
      if (usdInPesos) {
        const pesos = parseAmount(usdPesos);
        if (pesos && pesos > 0) {
          out.push({
            currency: 'USD',
            from_account_id: usdSource.id,
            from_currency: 'ARS',
            amount: pesos,
            dest_amount: s.remaining.USD,
            fx_rate: impliedRate(pesos, s.remaining.USD) ?? oficial,
          });
        }
      } else {
        out.push({
          currency: 'USD',
          from_account_id: usdSource.id,
          from_currency: 'USD' as Currency,
          amount: s.remaining.USD,
          dest_amount: s.remaining.USD,
          fx_rate: oficial || 1,
        });
      }
    }
    return out;
  }, [arsAmount, arsFrom, s.remaining, usdSource, usdInPesos, usdPesos, oficial]);

  async function pay() {
    if (!parts.length || saving) return;
    setSaving(true);
    try {
      const st = s.row ?? (await getOrCreateStatement(card, s.period));
      await payStatement(card, st, parts, todayISO(), s.total);
      haptic(30);
      toast(`Resumen ${monthLabel(s.period)} pagado`);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  const sel = 'min-h-11 w-full rounded-xl border border-app bg-surface-2 px-2';
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/50" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Pagar resumen"
        className="pb-safe mx-auto max-h-[90dvh] w-full max-w-lg space-y-4 overflow-y-auto rounded-t-3xl bg-surface p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-semibold">
          Pagar resumen {monthLabel(s.period)} · {card.name}
        </h2>

        {s.remaining.ARS > 0 && (
          <section className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted">{s.status === 'partial' ? 'Pesos que faltan' : 'Pesos del resumen'}</span>
              <span className="num font-medium">{formatMoney(s.remaining.ARS, 'ARS')}</span>
            </div>
            <select aria-label="Pagar pesos desde" className={sel} value={arsFrom} onChange={(e) => setArsFrom(e.target.value)}>
              {arsAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  Desde {a.name}
                </option>
              ))}
            </select>
            <label className="block text-xs text-muted">
              Monto a pagar (podés pagar parcial)
              <input inputMode="decimal" className={`${sel} mt-1 text-base text-app`} value={arsAmount} onChange={(e) => setArsAmount(e.target.value)} />
            </label>
          </section>
        )}

        {s.remaining.USD > 0 && (
          <section className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted">{s.status === 'partial' ? 'Dólares que faltan' : 'Dólares del resumen'}</span>
              <span className="num font-medium">{formatMoney(s.remaining.USD, 'USD')}</span>
            </div>
            <select aria-label="Pagar dólares desde" className={sel} value={usdFrom} onChange={(e) => setUsdFrom(e.target.value)}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  Desde {a.name} ({accepts(a, 'USD') ? 'con dólares' : 'con pesos'})
                </option>
              ))}
            </select>
            {usdInPesos && (
              <label className="block text-xs text-muted">
                Pesos que te debitan por los dólares {oficial ? `(estimado a dólar ${FX_LABEL.oficial} ${formatMoney(oficial, 'ARS')})` : ''}
                <input inputMode="decimal" className={`${sel} mt-1 text-base text-app`} value={usdPesos} onChange={(e) => setUsdPesos(e.target.value)} />
              </label>
            )}
          </section>
        )}

        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="min-h-12 flex-1 rounded-xl bg-surface-2">
            Cancelar
          </button>
          <button
            type="button"
            disabled={!parts.length || saving}
            onClick={() => void pay()}
            className="min-h-12 flex-[1.5] rounded-xl bg-brand font-semibold text-white disabled:opacity-40"
          >
            Pagar
          </button>
        </div>
        <p className="text-xs text-muted">
          Se registra como transferencia (no es gasto: los gastos ya se contaron al comprar). Si pagás menos del total, queda “pagado parcialmente” con lo que falta.
        </p>
      </div>
    </div>
  );
}

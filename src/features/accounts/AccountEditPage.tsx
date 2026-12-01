import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { db } from '@/data/db';
import { useScopes, useSettings } from '@/data/hooks';
import { saveAccount } from '@/data/transactions';
import { baseRow } from '@/data/write';
import { centsToKeypad, parseAmount } from '@/domain/money';
import type { Account, AccountType, Currency } from '@/domain/types';
import { Card, PageHeader } from '@/ui/Page';
import { useToast } from '@/ui/Toast';
import { ACCOUNT_TYPE_LABEL } from './AccountsPage';

const COLORS = ['#34d399', '#22c55e', '#60a5fa', '#38bdf8', '#a78bfa', '#f472b6', '#fbbf24', '#fb923c', '#f87171', '#94a3b8'];
const ICONS = ['💵', '💲', '🏦', '📲', '💳', '📈', '🐷', '💰', '🪙', '🏧'];

function emptyAccount(scopeId: string): Account {
  return {
    ...baseRow(),
    scope_id: scopeId,
    name: '',
    type: 'bank',
    currency: 'ARS',
    initial_balance: 0,
    initial_balance_usd: null,
    color: COLORS[2]!,
    icon: '🏦',
    sort_order: Date.now() % 1_000_000,
    archived: false,
    closing_day: null,
    due_day: null,
    credit_limit: null,
  };
}

export function AccountEditPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const scopes = useScopes();
  const settings = useSettings();
  const toast = useToast();
  const [acc, setAcc] = useState<Account | null>(null);
  const [initial, setInitial] = useState('0');
  const [initialUsd, setInitialUsd] = useState('0');
  const [limit, setLimit] = useState('');

  useEffect(() => {
    void (async () => {
      if (id) {
        const a = await db.accounts.get(id);
        if (a) {
          setAcc(a);
          const signed = (c: number) => (c < 0 ? '-' : '') + centsToKeypad(c);
          setInitial(signed(a.initial_balance));
          setInitialUsd(signed(a.initial_balance_usd ?? 0));
          setLimit(a.credit_limit ? centsToKeypad(a.credit_limit) : '');
        }
      } else if (settings) {
        setAcc(emptyAccount(settings.default_scope_id ?? scopes[0]?.id ?? ''));
      }
    })();
  }, [id, settings, scopes]);

  if (!acc) return <PageHeader title="Cuenta" back />;
  const set = <K extends keyof Account>(k: K, v: Account[K]) => setAcc({ ...acc, [k]: v });
  const isCard = acc.type === 'credit_card';
  const initialCents = parseAmount(initial);
  const initialUsdCents = parseAmount(initialUsd);
  const valid = acc.name.trim() !== '' && initialCents !== null && (!isCard || initialUsdCents !== null);

  async function save() {
    if (!acc || !valid) return;
    const card = acc.type === 'credit_card';
    await saveAccount({
      ...acc,
      name: acc.name.trim(),
      currency: card ? 'ARS' : acc.currency,
      initial_balance: initialCents ?? 0,
      initial_balance_usd: card ? (initialUsdCents ?? 0) : null,
      closing_day: card ? (acc.closing_day ?? 25) : null,
      due_day: card ? (acc.due_day ?? 5) : null,
      credit_limit: card ? parseAmount(limit) : null,
    });
    toast(id ? 'Cuenta guardada' : 'Cuenta creada');
    navigate(-1);
  }

  async function toggleArchive() {
    if (!acc) return;
    await saveAccount({ ...acc, archived: !acc.archived });
    toast(acc.archived ? 'Cuenta reactivada' : 'Cuenta archivada');
    navigate('/cuentas');
  }

  const input = 'min-h-11 w-full rounded-xl border border-app bg-surface-2 px-3 outline-none focus:ring-2 focus:ring-brand';
  return (
    <>
      <PageHeader title={id ? 'Editar cuenta' : 'Nueva cuenta'} back />
      <div className="space-y-3 px-4 pb-6">
        <Card className="space-y-3">
          <label className="block space-y-1 text-sm">
            <span className="text-muted">Nombre</span>
            <input className={input} value={acc.name} onChange={(e) => set('name', e.target.value)} placeholder="Ej: Banco Nación" />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="text-muted">Tipo</span>
            <select className={input} value={acc.type} onChange={(e) => set('type', e.target.value as AccountType)}>
              {Object.entries(ACCOUNT_TYPE_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          {!isCard && (
            <div className="space-y-1 text-sm">
              <span className="text-muted">Moneda</span>
              <div className="flex gap-2">
                {(['ARS', 'USD'] as Currency[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => set('currency', c)}
                    className={`min-h-11 flex-1 rounded-xl ${acc.currency === c ? 'bg-brand text-white' : 'bg-surface-2'}`}
                  >
                    {c === 'ARS' ? '$ Pesos' : 'US$ Dólares'}
                  </button>
                ))}
              </div>
            </div>
          )}
          <label className="block space-y-1 text-sm">
            <span className="text-muted">Saldo inicial {isCard ? 'en pesos (deuda en negativo)' : ''}</span>
            <input className={input} inputMode="decimal" value={initial} onChange={(e) => setInitial(e.target.value)} />
          </label>
          {isCard && (
            <>
              <label className="block space-y-1 text-sm">
                <span className="text-muted">Saldo inicial en dólares (deuda en negativo)</span>
                <input className={input} inputMode="decimal" value={initialUsd} onChange={(e) => setInitialUsd(e.target.value)} />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1 text-sm">
                  <span className="text-muted">Día de cierre</span>
                  <input
                    className={input}
                    type="number"
                    min={1}
                    max={31}
                    value={acc.closing_day ?? 25}
                    onChange={(e) => set('closing_day', Math.min(31, Math.max(1, Number(e.target.value) || 1)))}
                  />
                </label>
                <label className="block space-y-1 text-sm">
                  <span className="text-muted">Día de vencimiento</span>
                  <input
                    className={input}
                    type="number"
                    min={1}
                    max={31}
                    value={acc.due_day ?? 5}
                    onChange={(e) => set('due_day', Math.min(31, Math.max(1, Number(e.target.value) || 1)))}
                  />
                </label>
              </div>
              <label className="block space-y-1 text-sm">
                <span className="text-muted">Límite (opcional)</span>
                <input className={input} inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value)} />
              </label>
            </>
          )}
          <label className="block space-y-1 text-sm">
            <span className="text-muted">Ámbito</span>
            <select className={input} value={acc.scope_id} onChange={(e) => set('scope_id', e.target.value)}>
              {scopes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <div className="space-y-1 text-sm">
            <span className="text-muted">Ícono</span>
            <div className="flex flex-wrap gap-1.5">
              {ICONS.map((i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => set('icon', i)}
                  aria-pressed={acc.icon === i}
                  className={`h-11 w-11 rounded-xl text-xl ${acc.icon === i ? 'ring-2 ring-brand' : 'bg-surface-2'}`}
                >
                  {i}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1 text-sm">
            <span className="text-muted">Color</span>
            <div className="flex flex-wrap gap-1.5">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Color ${c}`}
                  onClick={() => set('color', c)}
                  className={`h-11 w-11 rounded-full ${acc.color === c ? 'ring-2 ring-offset-2 ring-offset-[var(--surface)]' : ''}`}
                  style={{ background: c, ['--tw-ring-color' as string]: c }}
                />
              ))}
            </div>
          </div>
        </Card>
        <button
          type="button"
          disabled={!valid}
          onClick={() => void save()}
          className="min-h-12 w-full rounded-xl bg-brand font-semibold text-white disabled:opacity-40"
        >
          Guardar
        </button>
        {id && (
          <button type="button" onClick={() => void toggleArchive()} className="min-h-12 w-full rounded-xl text-sm text-muted">
            {acc.archived ? 'Reactivar cuenta' : 'Archivar cuenta'}
          </button>
        )}
      </div>
    </>
  );
}

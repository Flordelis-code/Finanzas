import { useState } from 'react';
import { formatDistanceToNow, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { useAppState } from '@/app/state';
import { useScopes, useSettings } from '@/data/hooks';
import { updateSettings } from '@/data/settings';
import { isReasonableRate } from '@/domain/fx';
import { formatMoney, parseAmount } from '@/domain/money';
import { FX_LABEL, QUOTE_TYPES, refreshQuotes, setManualQuote, useQuotes, type QuoteType } from '@/fx/quotes';
import { Card, PageHeader } from '@/ui/Page';
import { useOnline } from '@/ui/SyncBadge';
import { useToast } from '@/ui/Toast';
import { PinSettings } from './PinSettings';

function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1 rounded-full bg-surface-2 p-1">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={`min-h-10 flex-1 rounded-full text-sm ${value === o.id ? 'bg-surface font-medium shadow-sm' : 'text-muted'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function SettingsPage() {
  const settings = useSettings();
  const scopes = useScopes();
  const quotes = useQuotes();
  const online = useOnline();
  const toast = useToast();
  const { theme, setTheme } = useAppState();
  const [editing, setEditing] = useState<QuoteType | null>(null);
  const [manual, setManual] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  if (!settings) return <PageHeader title="Configuración" back />;
  const byType = new Map(quotes.map((q) => [q.type, q]));
  const manualCents = parseAmount(manual);
  const latest = quotes.filter((q) => !q.manual).sort((a, b) => b.fetched_at.localeCompare(a.fetched_at))[0];

  async function refresh() {
    setRefreshing(true);
    const ok = await refreshQuotes(true);
    setRefreshing(false);
    toast(ok ? 'Cotizaciones actualizadas' : 'No se pudo actualizar: se usa la última conocida');
  }

  async function saveManual() {
    if (!editing || !isReasonableRate(manualCents)) return;
    await setManualQuote(editing, manualCents);
    toast(`${FX_LABEL[editing]} cargado a mano: ${formatMoney(manualCents, 'ARS')}`);
    setEditing(null);
    setManual('');
  }

  return (
    <>
      <PageHeader title="Configuración" back />
      <div className="space-y-4 px-4 pb-6">
        <Card className="space-y-3">
          <h2 className="font-medium">Cotización del dólar</h2>
          <div className="space-y-1">
            <p className="text-sm text-muted">Cotización por defecto para nuevos movimientos y para valuar saldos</p>
            <Segmented
              label="Cotización por defecto"
              value={settings.default_fx_type}
              options={QUOTE_TYPES.map((t) => ({ id: t, label: FX_LABEL[t] }))}
              onChange={(v) => void updateSettings({ default_fx_type: v })}
            />
          </div>

          <ul className="divide-y divide-[var(--border)]">
            {QUOTE_TYPES.map((t) => {
              const q = byType.get(t);
              return (
                <li key={t} className="py-2">
                  <div className="flex min-h-11 items-center gap-2">
                    <span className={`w-16 text-sm ${settings.default_fx_type === t ? 'font-semibold text-brand' : ''}`}>
                      {FX_LABEL[t]}
                    </span>
                    <span className="num flex-1 text-sm">
                      {q ? (
                        <>
                          <span className="text-muted">compra</span> {formatMoney(q.buy, 'ARS', { bare: true })}{' '}
                          <span className="text-muted">· venta</span>{' '}
                          <span className="font-semibold">{formatMoney(q.sell, 'ARS', { bare: true })}</span>
                          {q.manual && <span className="ml-1 text-xs text-amber-400">(manual)</span>}
                        </>
                      ) : (
                        <span className="text-muted">sin datos</span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(editing === t ? null : t);
                        setManual('');
                      }}
                      className="min-h-11 px-2 text-sm text-brand"
                    >
                      A mano
                    </button>
                  </div>
                  {editing === t && (
                    <div className="mt-1 flex gap-2">
                      <input
                        autoFocus
                        inputMode="decimal"
                        value={manual}
                        onChange={(e) => setManual(e.target.value)}
                        placeholder="Venta, ej: 1.465,50"
                        className="min-h-11 flex-1 rounded-xl border border-app bg-surface-2 px-3 outline-none focus:ring-2 focus:ring-brand"
                      />
                      <button
                        type="button"
                        disabled={!isReasonableRate(manualCents)}
                        onClick={() => void saveManual()}
                        className="min-h-11 rounded-xl bg-brand px-4 font-medium text-white disabled:opacity-40"
                      >
                        Guardar
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="flex items-center justify-between text-xs text-muted">
            <span>
              {latest
                ? `Actualizado ${formatDistanceToNow(parseISO(latest.fetched_at), { locale: es, addSuffix: true })}`
                : 'Todavía no se descargaron cotizaciones'}
              {!online && ' · sin conexión'}
            </span>
            <button
              type="button"
              disabled={!online || refreshing}
              onClick={() => void refresh()}
              className="min-h-11 px-2 text-sm text-brand disabled:opacity-40"
            >
              {refreshing ? 'Actualizando…' : 'Actualizar'}
            </button>
          </div>
          <p className="text-xs text-muted">
            Fuente: dolarapi.com (valor venta). Cada movimiento guarda la cotización del momento en que lo cargás, así los
            reportes en dólares no cambian cuando se mueve el dólar.
          </p>
        </Card>

        <Card className="space-y-3">
          <h2 className="font-medium">Preferencias</h2>
          <div className="space-y-1">
            <p className="text-sm text-muted">Moneda principal para mostrar</p>
            <Segmented
              label="Moneda para mostrar"
              value={settings.display_currency}
              options={[
                { id: 'ARS', label: '$ Pesos' },
                { id: 'USD', label: 'US$ Dólares' },
              ]}
              onChange={(v) => void updateSettings({ display_currency: v })}
            />
          </div>
          <div className="space-y-1">
            <p className="text-sm text-muted">Ámbito por defecto</p>
            <select
              value={settings.default_scope_id ?? ''}
              onChange={(e) => void updateSettings({ default_scope_id: e.target.value })}
              className="min-h-11 w-full rounded-xl border border-app bg-surface-2 px-3"
            >
              {scopes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <p className="text-sm text-muted">Tema</p>
            <Segmented
              label="Tema"
              value={theme}
              options={[
                { id: 'dark', label: '🌙 Oscuro' },
                { id: 'light', label: '☀️ Claro' },
              ]}
              onChange={(v) => {
                setTheme(v);
                void updateSettings({ theme: v });
              }}
            />
          </div>
        </Card>

        <PinSettings />
      </div>
    </>
  );
}

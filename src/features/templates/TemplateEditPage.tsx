import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { db } from '@/data/db';
import { useAccounts, useCategories, useScopes, useSettings } from '@/data/hooks';
import { deleteTemplate, emptyRule, emptyTemplate, saveRule, saveTemplate } from '@/data/templates';
import { softDelete } from '@/data/write';
import { centsToKeypad, parseAmount } from '@/domain/money';
import { describeRule, nextOccurrence } from '@/domain/recurring';
import type { Currency, RecurringFrequency, RecurringRule, Template } from '@/domain/types';
import { dayLabel, todayISO } from '@/ui/dates';
import { Card, PageHeader } from '@/ui/Page';
import { useToast } from '@/ui/Toast';

const ICONS = ['⚡', '⛽', '🏠', '💡', '🔥', '📱', '🌐', '🛒', '🩻', '🐄', '🐾', '💉', '🏋️', '📺', '🚚', '💵'];
const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

export function TemplateEditPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const settings = useSettings();
  const scopes = useScopes();
  const accounts = useAccounts();
  const categories = useCategories();
  const today = todayISO();

  const [t, setT] = useState<Template | null>(null);
  const [amount, setAmount] = useState('');
  const [rule, setRule] = useState<RecurringRule | null>(null);
  const [hadRule, setHadRule] = useState(false);

  useEffect(() => {
    if (t) return;
    void (async () => {
      if (id) {
        const found = await db.templates.get(id);
        if (!found) return;
        setT(found);
        setAmount(found.amount ? centsToKeypad(found.amount) : '');
        const r = (await db.recurring_rules.where('template_id').equals(id).toArray()).find((x) => !x.deleted_at);
        if (r) {
          setRule(r);
          setHadRule(true);
        }
      } else if (settings) {
        const base = emptyTemplate(settings.default_scope_id ?? scopes[0]?.id ?? '');
        setT({ ...base, account_id: accounts[0]?.id ?? null });
      }
    })();
  }, [id, settings, scopes, accounts, t]);

  if (!t) return <PageHeader title="Plantilla" back />;
  const set = <K extends keyof Template>(k: K, v: Template[K]) => setT({ ...t, [k]: v });
  const setR = <K extends keyof RecurringRule>(k: K, v: RecurringRule[K]) => rule && setRule({ ...rule, [k]: v });

  const account = accounts.find((a) => a.id === t.account_id);
  const currencies: Currency[] = account?.type === 'credit_card' ? ['ARS', 'USD'] : account ? [account.currency] : ['ARS'];
  const amountCents = amount.trim() ? parseAmount(amount) : null;
  const amountValid = amount.trim() === '' || (amountCents !== null && amountCents > 0);
  const cats = categories.filter((c) => c.type === (t.type === 'income' ? 'income' : 'expense'));
  const valid =
    t.name.trim() !== '' && amountValid && !!t.account_id && (t.type === 'transfer' ? !!t.dest_account_id : !!t.category_id);

  async function save() {
    if (!t || !valid) return;
    const cat = categories.find((c) => c.id === t.category_id);
    const tpl: Template = {
      ...t,
      name: t.name.trim(),
      amount: amountCents,
      currency: currencies.includes(t.currency) ? t.currency : (currencies[0] ?? 'ARS'),
      scope_id: t.type === 'transfer' ? (account?.scope_id ?? t.scope_id) : (cat?.scope_id ?? t.scope_id),
      category_id: t.type === 'transfer' ? null : t.category_id,
      dest_account_id: t.type === 'transfer' ? t.dest_account_id : null,
    };
    await saveTemplate(tpl);
    if (rule) await saveRule({ ...rule, template_id: tpl.id });
    else if (hadRule && id) {
      const old = (await db.recurring_rules.where('template_id').equals(id).toArray()).map((r) => r.id);
      await softDelete('recurring_rules', old);
    }
    toast('Plantilla guardada');
    navigate(-1);
  }

  async function remove() {
    if (!t || !id) return;
    if (!window.confirm(`¿Borrar la plantilla "${t.name}"? Los movimientos ya cargados no se tocan.`)) return;
    await deleteTemplate(id);
    toast('Plantilla borrada');
    navigate('/plantillas');
  }

  const input = 'min-h-11 w-full rounded-xl border border-app bg-surface-2 px-3 outline-none focus:ring-2 focus:ring-brand';
  const chip = (on: boolean) => `min-h-10 rounded-full px-3 text-sm ${on ? 'bg-brand text-white' : 'bg-surface-2'}`;
  const next = rule ? nextOccurrence(rule, today) : null;

  return (
    <>
      <PageHeader title={id ? 'Editar plantilla' : 'Nueva plantilla'} back />
      <div className="space-y-3 px-4 pb-6">
        <Card className="space-y-3">
          <div className="flex gap-2">
            <label className="block flex-1 space-y-1 text-sm">
              <span className="text-muted">Nombre</span>
              <input className={input} value={t.name} onChange={(e) => set('name', e.target.value)} placeholder="Ej: Nafta, Alquiler, Ecografía" />
            </label>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ICONS.map((i) => (
              <button
                key={i}
                type="button"
                onClick={() => set('icon', i)}
                className={`h-11 w-11 rounded-xl text-xl ${t.icon === i ? 'ring-2 ring-brand' : 'bg-surface-2'}`}
              >
                {i}
              </button>
            ))}
          </div>
          <div className="flex gap-1.5">
            {(
              [
                ['expense', 'Gasto'],
                ['income', 'Ingreso'],
                ['transfer', 'Transferencia'],
              ] as const
            ).map(([k, l]) => (
              <button key={k} type="button" className={`flex-1 ${chip(t.type === k)}`} onClick={() => setT({ ...t, type: k, category_id: null })}>
                {l}
              </button>
            ))}
          </div>
          <label className="block space-y-1 text-sm">
            <span className="text-muted">Monto (vacío = lo completás al usarla, ej. la luz)</span>
            <input className={input} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Opcional" />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="text-muted">{t.type === 'transfer' ? 'Desde' : 'Cuenta'}</span>
            <select className={input} value={t.account_id ?? ''} onChange={(e) => set('account_id', e.target.value || null)}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.icon} {a.name}
                </option>
              ))}
            </select>
          </label>
          {currencies.length > 1 && (
            <div className="flex gap-1.5">
              {currencies.map((c) => (
                <button key={c} type="button" className={`flex-1 ${chip(t.currency === c)}`} onClick={() => set('currency', c)}>
                  {c === 'ARS' ? '$ Pesos' : 'US$ Dólares'}
                </button>
              ))}
            </div>
          )}
          {account?.type === 'credit_card' && t.type === 'expense' && (
            <label className="block space-y-1 text-sm">
              <span className="text-muted">Cuotas por defecto</span>
              <input
                className={input}
                type="number"
                min={1}
                max={60}
                value={t.default_installments ?? 1}
                onChange={(e) => set('default_installments', Math.min(60, Math.max(1, Number(e.target.value) || 1)))}
              />
            </label>
          )}
          {t.type === 'transfer' ? (
            <label className="block space-y-1 text-sm">
              <span className="text-muted">Hacia</span>
              <select className={input} value={t.dest_account_id ?? ''} onChange={(e) => set('dest_account_id', e.target.value || null)}>
                <option value="">Elegí una cuenta</option>
                {accounts
                  .filter((a) => a.id !== t.account_id)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.icon} {a.name}
                    </option>
                  ))}
              </select>
            </label>
          ) : (
            <label className="block space-y-1 text-sm">
              <span className="text-muted">Categoría</span>
              <select className={input} value={t.category_id ?? ''} onChange={(e) => set('category_id', e.target.value || null)}>
                <option value="">Elegí una categoría</option>
                {scopes.map((s) => (
                  <optgroup key={s.id} label={s.name}>
                    {cats
                      .filter((c) => c.scope_id === s.id)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.parent_id ? '↳ ' : ''}
                          {c.icon} {c.name}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </label>
          )}
          <label className="block space-y-1 text-sm">
            <span className="text-muted">Nota</span>
            <input className={input} value={t.note} onChange={(e) => set('note', e.target.value)} placeholder="Opcional" />
          </label>
          <label className="flex min-h-11 items-center justify-between text-sm">
            <span>📌 Fijar en Inicio</span>
            <input type="checkbox" className="h-5 w-5 accent-emerald-500" checked={t.pinned} onChange={(e) => set('pinned', e.target.checked)} />
          </label>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-medium">🔁 Repetir</h2>
            <input
              type="checkbox"
              aria-label="Repetir"
              className="h-5 w-5 accent-emerald-500"
              checked={!!rule}
              onChange={(e) => setRule(e.target.checked ? emptyRule(t.id, today) : null)}
            />
          </div>
          {rule && (
            <>
              <div className="flex gap-1.5">
                {(
                  [
                    ['monthly', 'Mensual'],
                    ['weekly', 'Semanal'],
                    ['yearly', 'Anual'],
                  ] as [RecurringFrequency, string][]
                ).map(([k, l]) => (
                  <button
                    key={k}
                    type="button"
                    className={`flex-1 ${chip(rule.frequency === k)}`}
                    onClick={() => setRule({ ...rule, frequency: k, day: k === 'weekly' ? 1 : Math.min(rule.day, 31) })}
                  >
                    {l}
                  </button>
                ))}
              </div>
              {rule.frequency === 'weekly' ? (
                <div className="flex gap-1">
                  {WEEKDAYS.map((w, i) => (
                    <button key={w} type="button" className={`flex-1 !px-0 ${chip(rule.day === i + 1)}`} onClick={() => setR('day', i + 1)}>
                      {w}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex gap-2">
                  <label className="block flex-1 space-y-1 text-sm">
                    <span className="text-muted">Día del mes</span>
                    <input
                      className={input}
                      type="number"
                      min={1}
                      max={31}
                      value={rule.day}
                      onChange={(e) => setR('day', Math.min(31, Math.max(1, Number(e.target.value) || 1)))}
                    />
                  </label>
                  {rule.frequency === 'yearly' && (
                    <label className="block flex-1 space-y-1 text-sm">
                      <span className="text-muted">Mes</span>
                      <select className={input} value={rule.month ?? 1} onChange={(e) => setR('month', Number(e.target.value))}>
                        {MONTHS.map((m, i) => (
                          <option key={m} value={i + 1}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              )}
              <div className="space-y-1.5">
                <button type="button" className={`w-full text-left ${chip(rule.mode === 'confirm')}`} onClick={() => setR('mode', 'confirm')}>
                  ✋ Recordarme y confirmar (ideal para montos variables)
                </button>
                <button type="button" className={`w-full text-left ${chip(rule.mode === 'auto')}`} onClick={() => setR('mode', 'auto')}>
                  ⚙️ Registrar automáticamente {!amountCents ? '(necesita monto)' : ''}
                </button>
              </div>
              <label className="block space-y-1 text-sm">
                <span className="text-muted">Desde</span>
                <input className={input} type="date" value={rule.start_date} onChange={(e) => e.target.value && setR('start_date', e.target.value)} />
              </label>
              <p className="text-xs text-muted">
                {describeRule(rule)}
                {next ? ` · próxima: ${dayLabel(next, today)}` : ''}. Si el día no existe en el mes (31), cae el último día.
              </p>
            </>
          )}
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
          <button type="button" onClick={() => void remove()} className="min-h-12 w-full rounded-xl text-sm text-expense">
            Borrar plantilla
          </button>
        )}
      </div>
    </>
  );
}

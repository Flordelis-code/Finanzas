import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { saveTemplate, templateFromTx } from '@/data/templates';
import { createInstallmentPurchase, deleteInstallmentPlan, restoreInstallmentPlan } from '@/data/cards';
import { splitEven } from '@/domain/money';
import { useAppState, type QuickAddRequest } from '@/app/state';
import { db } from '@/data/db';
import { useAccounts, useCategories, useScopes, useSettings } from '@/data/hooks';
import {
  createTx, deleteTxs, duplicateTx, getLastAccount, restoreTxs, setLastAccount, updateTx, useAllTransactions,
} from '@/data/transactions';
import { currenciesOf } from '@/domain/accounts';
import { impliedRate, isReasonableRate } from '@/domain/fx';
import {
  centsToKeypad, CURRENCY_SYMBOL, formatMoney, keypadDisplay, keypadPress, keypadToCents, parseAmount, type KeypadKey,
} from '@/domain/money';
import { categoryFrequency, extractTags, shiftDate, suggestCategory } from '@/domain/suggest';
import type { Account, Category, Currency, FxRate, FxType, Transaction, UUID } from '@/domain/types';
import { FX_LABEL, QUOTE_TYPES, refreshQuotes, useQuotes } from '@/fx/quotes';
import { rateForDate } from '@/fx/historical';
import { dayLabel, todayISO } from '@/ui/dates';
import { Icon } from '@/ui/Icon';
import { Keypad } from '@/ui/Keypad';
import { haptic, useToast } from '@/ui/Toast';
import { Glyph, GlyphInline } from '@/ui/glyphs';

type QType = QuickAddRequest['type'];
const TYPES: { id: QType; label: string }[] = [
  { id: 'expense', label: 'Gasto' },
  { id: 'income', label: 'Ingreso' },
  { id: 'transfer', label: 'Transferir' },
];


export function QuickAddSheet() {
  const { quickAdd, closeQuickAdd, scopeFilter } = useAppState();
  const req = quickAdd!;
  const toast = useToast();
  const accounts = useAccounts();
  const categories = useCategories();
  const scopes = useScopes();
  const settings = useSettings();
  const allTxs = useAllTransactions();

  const [type, setType] = useState<QType>(req.type);
  const [amount, setAmount] = useState('');
  const [destAmount, setDestAmount] = useState('');
  const [activeField, setActiveField] = useState<'amount' | 'dest'>('amount');
  const [accountId, setAccountId] = useState<UUID | null>(req.accountId ?? null);
  const [destAccountId, setDestAccountId] = useState<UUID | null>(req.destAccountId ?? null);
  const [currency, setCurrency] = useState<Currency>('ARS');
  const [destCurrency, setDestCurrency] = useState<Currency>('ARS');
  const [categoryId, setCategoryId] = useState<UUID | null>(null);
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [saving, setSaving] = useState(false);
  /** Cotización elegida para ESTE movimiento (null = la por defecto de configuración). */
  const [fxChoice, setFxChoice] = useState<{ type: FxType; rate: FxRate } | null>(null);
  const [fxOpen, setFxOpen] = useState(false);
  const [fxManual, setFxManual] = useState('');
  const quotes = useQuotes();
  const [templateId, setTemplateId] = useState<UUID | null>(null);
  /** Cuotas (solo gastos con tarjeta de crédito). */
  const [installments, setInstallments] = useState(1);
  const navigate = useNavigate();
  const loaded = useRef(false);

  useEffect(() => {
    void refreshQuotes();
  }, []);

  // Precarga: edición / duplicado, o la última cuenta usada para este tipo.
  useEffect(() => {
    if (loaded.current || accounts.length === 0) return;
    loaded.current = true;
    void (async () => {
      const srcId = req.editId ?? req.copyFrom;
      if (srcId) {
        const tx = await db.transactions.get(srcId);
        if (tx) {
          if (req.editId) {
            setEditing(tx);
            if (tx.fx_rate) setFxChoice({ type: tx.fx_type, rate: tx.fx_rate });
          }
          if (tx.type !== 'adjustment') setType(tx.type);
          setAmount(centsToKeypad(tx.amount));
          setAccountId(tx.account_id);
          setCurrency(tx.currency);
          setCategoryId(tx.category_id);
          setNote(tx.note);
          setDate(req.editId ? tx.date : todayISO());
          setDestAccountId(tx.dest_account_id);
          if (tx.dest_currency) setDestCurrency(tx.dest_currency);
          if (tx.dest_amount != null) setDestAmount(centsToKeypad(tx.dest_amount));
          return;
        }
      }
      if (req.templateId) {
        const t = await db.templates.get(req.templateId);
        if (t) {
          setTemplateId(t.id);
          if (t.default_installments && t.default_installments > 1) setInstallments(t.default_installments);
          if (t.type !== 'adjustment') setType(t.type);
          if (t.amount) setAmount(centsToKeypad(t.amount));
          const acc = accounts.find((a) => a.id === t.account_id);
          if (acc) setAccountId(acc.id);
          setCurrency(t.currency);
          setCategoryId(t.category_id);
          setNote(t.note);
          if (t.dest_account_id) {
            setDestAccountId(t.dest_account_id);
            const d = accounts.find((a) => a.id === t.dest_account_id);
            setDestCurrency(d && !currenciesOf(d).includes(t.currency) ? d.currency : t.currency);
          }
          return;
        }
      }
      if (!req.accountId) {
        const last = await getLastAccount(req.type);
        const acc = accounts.find((a) => a.id === last) ?? accounts[0];
        if (acc) {
          setAccountId(acc.id);
          setCurrency(acc.currency);
        }
      } else {
        const acc = accounts.find((a) => a.id === req.accountId);
        if (acc) setCurrency(acc.currency);
      }
      if (req.destAccountId) {
        const d = accounts.find((a) => a.id === req.destAccountId);
        if (d) setDestCurrency(d.currency);
      }
    })();
  }, [accounts, req]);

  const account = accounts.find((a) => a.id === accountId);
  const destAccount = accounts.find((a) => a.id === destAccountId);
  const isTransfer = type === 'transfer';
  const crossCurrency = isTransfer && !!destAccount && currency !== destCurrency;

  // Categorías del tipo actual, del ámbito filtrado, ordenadas por frecuencia de uso.
  const today = todayISO();
  const freq = useMemo(() => categoryFrequency(allTxs ?? [], today), [allTxs, today]);
  const gridCats = useMemo(() => {
    if (isTransfer) return [];
    const parentsWithKids = new Set(categories.filter((c) => c.parent_id).map((c) => c.parent_id));
    return categories
      .filter((c) => c.type === type && (scopeFilter === 'all' || c.scope_id === scopeFilter) && !parentsWithKids.has(c.id))
      .sort((a, b) => (freq.get(b.id) ?? 0) - (freq.get(a.id) ?? 0) || a.sort_order - b.sort_order);
  }, [categories, type, scopeFilter, freq, isTransfer]);

  const suggestion = useMemo(() => {
    if (isTransfer || !note.trim() || !allTxs) return null;
    const id = suggestCategory(note, allTxs, type);
    return id && id !== categoryId ? (categories.find((c) => c.id === id) ?? null) : null;
  }, [note, allTxs, type, categoryId, categories, isTransfer]);

  const defaultFxType = settings?.default_fx_type ?? 'mep';
  const defaultQuote = quotes.find((q) => q.type === defaultFxType);
  // Gasto de un día anterior: cotización histórica de ese día (no la de hoy).
  const [hist, setHist] = useState<{ date: string; type: FxType; rate: FxRate } | null>(null);
  useEffect(() => {
    if (fxChoice || date >= today) return;
    let alive = true;
    void rateForDate(defaultFxType, date, today).then((r) => {
      if (alive && r.historical) setHist({ date, type: defaultFxType, rate: r.fx_rate });
    });
    return () => {
      alive = false;
    };
  }, [date, today, defaultFxType, fxChoice]);
  // Al editar y cambiar la fecha, la cotización (si no era manual) se recalcula para la nueva fecha.
  useEffect(() => {
    if (editing && date !== editing.date && fxChoice && fxChoice.type !== 'manual') setFxChoice(null);
  }, [date, editing, fxChoice]);
  const histActive = !fxChoice && date < today && hist?.date === date && hist.type === defaultFxType;
  const fx: { type: FxType; rate: FxRate } =
    fxChoice ?? (histActive && hist ? { type: hist.type, rate: hist.rate } : { type: defaultFxType, rate: defaultQuote?.sell ?? 0 });

  const amountCents = keypadToCents(amount);
  const destCents = crossCurrency ? keypadToCents(destAmount) : amountCents;
  const showInstallments = !editing && type === 'expense' && account?.type === 'credit_card';
  const canSave =
    amountCents > 0 &&
    !!account &&
    (isTransfer ? !!destAccount && (destAccount.id !== account.id || currency !== destCurrency) && destCents > 0 : !!categoryId);

  function pressKey(k: KeypadKey) {
    haptic(5);
    if (activeField === 'dest' && crossCurrency) setDestAmount((s) => keypadPress(s, k));
    else setAmount((s) => keypadPress(s, k));
  }

  function pickAccount(a: Account) {
    setAccountId(a.id);
    // Al cambiar de cuenta, la moneda vuelve a la de la cuenta (en tarjetas, pesos; se cambia con ⇄).
    setCurrency(a.currency);
  }
  function pickDest(a: Account) {
    setDestAccountId(a.id);
    // Misma cuenta (pesos y dólares): el destino es la otra moneda (compra/venta de dólares).
    if (a.id === accountId) setDestCurrency(currency === 'ARS' ? 'USD' : 'ARS');
    else setDestCurrency(currenciesOf(a).includes(currency) ? currency : a.currency);
  }

  /** Cambia la moneda; si la cuenta no la admite, salta a una que sí. */
  function toggleCurrency() {
    const next: Currency = currency === 'ARS' ? 'USD' : 'ARS';
    if (account && currenciesOf(account).includes(next)) {
      setCurrency(next);
      return;
    }
    const alt =
      accounts.find((a) => a.type !== 'credit_card' && currenciesOf(a).includes(next)) ?? accounts.find((a) => currenciesOf(a).includes(next));
    if (!alt) {
      toast(`No tenés cuentas en ${next}`);
      return;
    }
    setAccountId(alt.id);
    setCurrency(next);
  }

  function changeType(t: QType) {
    setType(t);
    if (t !== type) setCategoryId(null);
    setActiveField('amount');
  }

  function reset() {
    setAmount('');
    setDestAmount('');
    setCategoryId(null);
    setNote('');
    setActiveField('amount');
  }

  async function save(again: boolean) {
    if (!canSave || saving || !account) return;
    setSaving(true);
    try {
      const cat: Category | undefined = categories.find((c) => c.id === categoryId);
      const scopeId = (isTransfer ? account.scope_id : cat?.scope_id) ?? settings?.default_scope_id ?? scopes[0]?.id ?? '';
      let fx_rate = fx.rate;
      let fx_type = fx.type;
      if (!fxChoice && date < today && !histActive) {
        // Por si se guardó antes de que llegara la cotización histórica.
        const r = await rateForDate(defaultFxType, date, today);
        fx_rate = r.fx_rate || fx_rate;
        fx_type = r.fx_type;
      }
      if (crossCurrency) {
        const ars = currency === 'ARS' ? amountCents : destCents;
        const usd = currency === 'USD' ? amountCents : destCents;
        const r = impliedRate(ars, usd);
        if (r) {
          fx_rate = r;
          fx_type = 'manual';
        }
      }
      const fields = {
        type,
        amount: amountCents,
        currency,
        date,
        account_id: account.id,
        dest_account_id: isTransfer ? (destAccount?.id ?? null) : null,
        dest_amount: isTransfer ? destCents : null,
        dest_currency: isTransfer ? destCurrency : null,
        category_id: isTransfer ? null : categoryId,
        scope_id: scopeId,
        note: note.trim(),
        tags: extractTags(note),
        ...(templateId && !editing ? { template_id: templateId } : {}),
      };
      haptic(20);
      if (editing) {
        // Al editar se conserva la cotización original salvo que cambie la conversión.
        await updateTx(editing.id, { ...fields, fx_rate, fx_type });
        toast('Movimiento actualizado');
        closeQuickAdd();
        return;
      }
      await setLastAccount(type, account.id);
      const label = isTransfer ? 'Transferencia' : (cat?.name ?? '');
      if (showInstallments && installments > 1) {
        const txs = await createInstallmentPurchase(account, { ...fields, fx_rate, fx_type }, installments, fields.note || label);
        const planId = txs[0]!.installment_plan_id!;
        toast(`${label} · ${installments} cuotas de ${formatMoney(txs[1]!.amount, currency)}`, {
          label: 'Deshacer',
          onClick: () => void deleteInstallmentPlan(planId),
        });
      } else {
        const tx = await createTx({ ...fields, fx_rate, fx_type });
        toast(`${label} · ${formatMoney(amountCents, currency)}`, {
          label: 'Deshacer',
          onClick: () => void deleteTxs([tx.id]),
        });
      }
      setInstallments(1);
      if (again) reset();
      else closeQuickAdd();
    } finally {
      setSaving(false);
    }
  }

  async function onDelete() {
    if (!editing) return;
    if (editing.installment_plan_id) {
      const all = window.confirm(
        `Es la cuota ${editing.installment_number} de ${editing.installment_total}. ¿Borrar TODA la compra en cuotas? (Cancelar = borrar solo esta cuota)`,
      );
      if (all) {
        const planId = editing.installment_plan_id;
        const ids = await deleteInstallmentPlan(planId);
        haptic(20);
        toast('Compra en cuotas borrada', { label: 'Deshacer', onClick: () => void restoreInstallmentPlan(planId, ids) });
        closeQuickAdd();
        return;
      }
    }
    await deleteTxs([editing.id]);
    haptic(20);
    toast('Movimiento borrado', { label: 'Deshacer', onClick: () => void restoreTxs([editing.id]) });
    closeQuickAdd();
  }

  async function onMakeTemplate() {
    if (!editing) return;
    const cat = categories.find((c) => c.id === editing.category_id);
    const name = window.prompt('Nombre de la plantilla', editing.note || cat?.name || 'Plantilla')?.trim();
    if (!name) return;
    const t = templateFromTx(editing, name, cat?.icon ?? 'zap');
    await saveTemplate(t);
    toast('Plantilla creada: revisala y fijala si querés');
    closeQuickAdd();
    navigate(`/plantillas/${t.id}`);
  }

  async function onDuplicate() {
    if (!editing) return;
    await duplicateTx(editing.id, todayISO());
    toast('Duplicado con fecha de hoy');
    closeQuickAdd();
  }

  const tone = type === 'expense' ? 'text-expense' : type === 'income' ? 'text-income' : 'text-transfer';
  const dateChips = [today, shiftDate(today, -1), shiftDate(today, -2)];

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/50" onClick={closeQuickAdd}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={editing ? 'Editar movimiento' : 'Cargar movimiento'}
        className="pb-safe mx-auto flex max-h-[100dvh] w-full max-w-lg flex-col overflow-y-auto rounded-t-3xl border-t border-app bg-surface"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Encabezado */}
        <div className="flex items-center gap-2 px-3 pt-3">
          <button
            type="button"
            aria-label="Cerrar"
            onClick={closeQuickAdd}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted active:bg-surface-2"
          >
            <Icon name="close" />
          </button>
          <div role="tablist" className="flex flex-1 gap-1 rounded-full bg-surface-2 p-1">
            {TYPES.map((t) => (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={type === t.id}
                onClick={() => changeType(t.id)}
                className={`min-h-10 min-w-0 flex-1 truncate rounded-full px-1 text-sm font-medium ${
                  type === t.id ? 'bg-surface text-app shadow-sm' : 'text-muted'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        {editing && (
          <div className="flex justify-end gap-1 px-3 pt-1 text-xs">
            <button type="button" onClick={() => void onMakeTemplate()} className="flex min-h-9 items-center gap-1 rounded-full bg-surface-2 px-3">
              Plantilla
            </button>
            <button type="button" onClick={() => void onDuplicate()} className="flex min-h-9 items-center gap-1 rounded-full bg-surface-2 px-3">
              <span aria-hidden="true">⧉</span> Duplicar
            </button>
            <button type="button" onClick={() => void onDelete()} className="flex min-h-9 items-center gap-1 rounded-full bg-surface-2 px-3 text-expense">
              Borrar
            </button>
          </div>
        )}

        {/* 1. Cuenta y fecha */}
        <div className="space-y-1.5 px-3 pt-2">
          <div className="flex items-center gap-2">
            {/* Solo en transferencias hace falta aclarar el origen ("Desde"); en gastos e ingresos los chips se explican solos. */}
            {isTransfer && <span className="w-12 shrink-0 text-xs text-muted">Desde</span>}
            <AccountChips accounts={accounts} selected={accountId} onPick={pickAccount} />
          </div>
          <div className="flex items-center gap-1.5 no-scrollbar overflow-x-auto">
            {dateChips.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDate(d)}
                aria-pressed={date === d}
                className={`min-h-9 shrink-0 rounded-full px-3 text-sm ${date === d ? 'bg-brand text-white' : 'bg-surface-2'}`}
              >
                {dayLabel(d, today)}
              </button>
            ))}
            <label
              className={`relative flex min-h-9 shrink-0 items-center rounded-full px-3 text-sm ${
                dateChips.includes(date) ? 'bg-surface-2' : 'bg-brand text-white'
              }`}
            >
              {dateChips.includes(date) ? 'Otra' : dayLabel(date, today)}
              <input
                type="date"
                value={date}
                max="2100-12-31"
                onChange={(e) => e.target.value && setDate(e.target.value)}
                className="absolute inset-0 opacity-0"
                aria-label="Elegir fecha"
              />
            </label>
          </div>
        </div>

        {/* Cuotas (tarjeta) */}
        {showInstallments && (
          <div className="flex items-center gap-1.5 no-scrollbar overflow-x-auto px-3 pt-1">
            <span className="w-12 shrink-0 text-xs text-muted">Cuotas</span>
            {[1, 3, 6, 12].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setInstallments(n)}
                aria-pressed={installments === n}
                className={`min-h-9 min-w-11 shrink-0 rounded-full px-3 text-sm ${installments === n ? 'bg-brand text-white' : 'bg-surface-2'}`}
              >
                {n}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                const v = Number(window.prompt('¿Cuántas cuotas?', String(installments)));
                if (Number.isInteger(v) && v >= 1 && v <= 60) setInstallments(v);
              }}
              aria-pressed={![1, 3, 6, 12].includes(installments)}
              className={`min-h-9 shrink-0 rounded-full px-3 text-sm ${![1, 3, 6, 12].includes(installments) ? 'bg-brand text-white' : 'bg-surface-2'}`}
            >
              {![1, 3, 6, 12].includes(installments) ? installments : 'Otra'}
            </button>
            {installments > 1 && amountCents > 0 && (
              <span className="num shrink-0 text-xs text-muted">
                {installments} × {formatMoney(splitEven(amountCents, installments)[1] ?? 0, currency)}
              </span>
            )}
          </div>
        )}
        {editing?.installment_plan_id && (
          <p className="px-3 pt-1 text-xs text-muted">
            Cuota {editing.installment_number} de {editing.installment_total}: los cambios afectan solo esta cuota.
          </p>
        )}

        {/* 2. Categorías (o cuenta destino en transferencias) */}
        <div className="no-scrollbar min-h-[9.5rem] flex-1 overflow-y-auto px-3">
          {!isTransfer ? (
            <div className="grid grid-cols-4 gap-1.5 py-1">
              {gridCats.map((c) => {
                const active = c.id === categoryId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      haptic(5);
                      setCategoryId(c.id);
                    }}
                    aria-pressed={active}
                    className={`flex h-[4.25rem] min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-center text-[11px] leading-tight ${
                      active ? 'bg-brand/20 ring-2 ring-brand' : 'bg-surface-2'
                    }`}
                  >
                    <Glyph icon={c.icon} color={c.color} size={34} />
                    <span className="line-clamp-2">{c.name}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="py-1">
              <p className="mb-1 text-xs text-muted">Hacia</p>
              {/* Una cuenta con pesos y dólares puede ser destino de sí misma: comprar dólares con pesos del mismo Efectivo. */}
              <AccountChips accounts={accounts.filter((a) => a.id !== accountId || currenciesOf(a).length > 1)} selected={destAccountId} onPick={pickDest} />
              {destAccount && currenciesOf(destAccount).length > 1 && (
                <CurrencyToggle value={destCurrency} onChange={setDestCurrency} label="Moneda que se paga" />
              )}
            </div>
          )}
        </div>

        {/* 3. Monto, moneda y cotización: pegado al teclado */}
        <div className="px-4 pt-2 pb-1">
          <button
            type="button"
            onClick={() => setActiveField('amount')}
            className={`num block w-full rounded-xl py-0.5 text-center text-[2.75rem] leading-tight font-semibold ${tone} ${
              crossCurrency && activeField === 'amount' ? 'bg-surface-2' : ''
            }`}
            aria-label="Monto"
          >
            {keypadDisplay(amount)}
          </button>
          <div className="flex items-center justify-center gap-2 text-xs">
            <button
              type="button"
              onClick={toggleCurrency}
              aria-label={`Moneda: ${currency}. Tocar para cambiar`}
              className="min-h-9 rounded-full bg-surface-2 px-3 font-semibold"
            >
              {CURRENCY_SYMBOL[currency]} {currency} ⇄
            </button>
            {!crossCurrency && (
              <button
                type="button"
                onClick={() => setFxOpen((v) => !v)}
                className={`min-h-9 rounded-full px-3 ${fx.rate ? 'bg-surface-2 text-muted' : 'bg-amber-500/20 text-amber-400'}`}
              >
                {fx.rate ? `${FX_LABEL[fx.type]}${histActive ? ` del ${date.slice(8, 10)}/${date.slice(5, 7)}` : ''} ${formatMoney(fx.rate, 'ARS')}` : 'Sin cotización'} ✎
              </button>
            )}
          </div>
          {fxOpen && !crossCurrency && (
            <div className="mt-1 space-y-1.5 rounded-xl bg-surface-2 p-2">
              <div className="flex flex-wrap gap-1">
                {QUOTE_TYPES.map((t) => {
                  const q = quotes.find((x) => x.type === t);
                  return (
                    <button
                      key={t}
                      type="button"
                      disabled={!q}
                      onClick={() => {
                        if (q) setFxChoice({ type: t, rate: q.sell });
                        setFxOpen(false);
                      }}
                      className={`min-h-9 rounded-full px-2.5 text-xs disabled:opacity-40 ${
                        fx.type === t ? 'bg-brand text-white' : 'bg-surface'
                      }`}
                    >
                      {FX_LABEL[t]} {q ? formatMoney(q.sell, 'ARS', { compactDecimals: true }) : ''}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-1.5">
                <input
                  inputMode="decimal"
                  value={fxManual}
                  onChange={(e) => setFxManual(e.target.value)}
                  placeholder="Cotización a mano, ej: 1.480"
                  className="min-h-9 flex-1 rounded-lg border border-app bg-surface px-2 text-sm"
                />
                <button
                  type="button"
                  disabled={!isReasonableRate(parseAmount(fxManual))}
                  onClick={() => {
                    const r = parseAmount(fxManual);
                    if (isReasonableRate(r)) setFxChoice({ type: 'manual', rate: r });
                    setFxOpen(false);
                    setFxManual('');
                  }}
                  className="min-h-9 rounded-lg bg-brand px-3 text-sm text-white disabled:opacity-40"
                >
                  Usar
                </button>
              </div>
            </div>
          )}
          {crossCurrency && (
            <button
              type="button"
              onClick={() => setActiveField('dest')}
              className={`num mt-1 block w-full rounded-xl py-1 text-center text-2xl font-semibold text-transfer ${
                activeField === 'dest' ? 'bg-surface-2' : ''
              }`}
              aria-label="Monto que llega a destino"
            >
              <span className="mr-1 text-sm text-muted">llegan {CURRENCY_SYMBOL[destCurrency]}</span>
              {keypadDisplay(destAmount)}
              {impliedRate(currency === 'ARS' ? amountCents : destCents, currency === 'USD' ? amountCents : destCents) && (
                <span className="ml-2 text-xs text-muted">
                  (a{' '}
                  {formatMoney(
                    impliedRate(currency === 'ARS' ? amountCents : destCents, currency === 'USD' ? amountCents : destCents)!,
                    'ARS',
                  )}
                  )
                </span>
              )}
            </button>
          )}
        </div>

        {/* 4. Nota */}
        <div className="px-3 pt-1">
          <div className="flex items-center gap-2">
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Nota (opcional, #tag)"
              enterKeyHint="done"
              className="min-h-10 flex-1 rounded-xl border border-app bg-surface-2 px-3 text-sm outline-none focus:ring-2 focus:ring-brand"
            />
            {suggestion && (
              <button
                type="button"
                onClick={() => setCategoryId(suggestion.id)}
                className="min-h-10 shrink-0 rounded-xl bg-brand/15 px-2 text-xs text-brand"
              >
                <span className="inline-flex items-center gap-1"><GlyphInline icon={suggestion.icon} color={suggestion.color} size={14} /> {suggestion.name}?</span>
              </button>
            )}
          </div>
        </div>

        {/* Teclado y guardar */}
        <div className="space-y-1.5 px-3 pt-2 pb-3">
          <Keypad onKey={pressKey} />
          <div className="flex gap-1.5">
            {!editing && (
              <button
                type="button"
                disabled={!canSave || saving}
                onClick={() => void save(true)}
                className="min-h-12 flex-1 rounded-xl bg-surface-2 font-medium disabled:opacity-40"
              >
                Guardar y otro
              </button>
            )}
            <button
              type="button"
              disabled={!canSave || saving}
              onClick={() => void save(false)}
              className="min-h-12 flex-[1.4] rounded-xl bg-brand font-semibold text-white disabled:opacity-40"
            >
              {editing ? 'Guardar cambios' : 'Guardar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function AccountChips({
  accounts,
  selected,
  onPick,
}: {
  accounts: Account[];
  selected: UUID | null;
  onPick: (a: Account) => void;
}) {
  return (
    <div className="flex gap-1.5 no-scrollbar overflow-x-auto pb-0.5">
      {accounts.map((a) => (
        <button
          key={a.id}
          type="button"
          ref={(el) => {
            // Que la cuenta elegida (p. ej. la última usada) quede a la vista.
            if (el && a.id === selected) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          }}
          onClick={() => onPick(a)}
          aria-pressed={a.id === selected}
          className={`flex min-h-9 shrink-0 items-center gap-1 rounded-full px-3 text-sm ${
            a.id === selected ? 'bg-brand text-white' : 'bg-surface-2'
          }`}
        >
          <GlyphInline icon={a.icon} color={a.id === selected ? '#ffffff' : a.color} size={16} />
          {a.name}
        </button>
      ))}
    </div>
  );
}

function CurrencyToggle({ value, onChange, label }: { value: Currency; onChange: (c: Currency) => void; label: string }) {
  return (
    <div className="flex items-center gap-2" role="radiogroup" aria-label={label}>
      <span className="w-12 shrink-0 text-xs text-muted">{label === 'Moneda' ? 'Moneda' : 'Paga'}</span>
      {(['ARS', 'USD'] as const).map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          onClick={() => onChange(c)}
          className={`min-h-9 rounded-full px-3 text-sm ${value === c ? 'bg-brand text-white' : 'bg-surface-2'}`}
        >
          {c === 'ARS' ? '$ Pesos' : 'US$ Dólares'}
        </button>
      ))}
    </div>
  );
}

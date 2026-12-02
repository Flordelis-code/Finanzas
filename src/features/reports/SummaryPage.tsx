import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { shareOrDownload } from '@/data/backup';
import { useScopes } from '@/data/hooks';
import { useReportData } from '@/data/reports';
import { formatMoney, type Cents } from '@/domain/money';
import type { CategorySlice, ReportMode } from '@/domain/reports';
import { buildReportDoc, safeFileName } from '@/domain/reportModel';
import { buildPeriodSummary, type ScopeSummary } from '@/domain/summary';
import type { Category, Currency } from '@/domain/types';
import { FX_LABEL, useDefaultQuote } from '@/fx/quotes';
import { todayISO } from '@/ui/dates';
import { Glyph } from '@/ui/glyphs';
import { PageHeader } from '@/ui/Page';
import { useToast } from '@/ui/Toast';
import { PeriodPicker, periodFrom, periodLabel, type Period } from './PeriodPicker';

/**
 * Resumen completo del período, separado por ámbito, con cuentas y detalle.
 * Se exporta como PDF o Excel (.xlsx) reales y se comparte con el menú del celular
 * (en iPhone, imprimir desde una app instalada no funciona; por eso generamos el archivo).
 */
export function SummaryPage() {
  const [params] = useSearchParams();
  const today = todayISO();
  const data = useReportData();
  const scopes = useScopes();
  const toast = useToast();
  const { type: fxType, quote } = useDefaultQuote();
  const [currency, setCurrency] = useState<Currency>((params.get('moneda') as Currency) || 'ARS');
  const [mode, setMode] = useState<ReportMode>((params.get('criterio') as ReportMode) || 'purchase');
  const [period, setPeriod] = useState<Period>(() => {
    const from = params.get('desde');
    const to = params.get('hasta');
    const base = periodFrom('month', today.slice(0, 7));
    if (from && to) return from === base.from && to === base.to ? base : { kind: 'custom', anchor: from.slice(0, 7), from, to };
    return base;
  });
  const [showDetail, setShowDetail] = useState(true);
  const [file, setFile] = useState<{ blob: Blob; name: string; mime: string; label: string } | null>(null);
  const [building, setBuilding] = useState<'pdf' | 'xlsx' | null>(null);
  // Si cambian los filtros, el archivo armado ya no corresponde.
  const filterKey = `${period.from}${period.to}${mode}${currency}${showDetail}`;
  const [lastKey, setLastKey] = useState(filterKey);
  if (lastKey !== filterKey) {
    setLastKey(filterKey);
    setFile(null);
  }

  const summary = useMemo(
    () =>
      buildPeriodSummary({
        txs: data.txs,
        accounts: data.accounts,
        categories: data.categories,
        scopes,
        from: period.from,
        to: period.to,
        opts: { mode, currency, payDate: data.payDate },
      }),
    [data, scopes, period, mode, currency],
  );
  const catById = useMemo(() => new Map(data.categories.map((c) => [c.id, c])), [data.categories]);
  const accName = (id: string) => data.accounts.find((a) => a.id === id)?.name ?? '—';
  const scopeName = (id: string) => scopes.find((s) => s.id === id)?.name ?? '—';
  const m = (c: Cents, cur: Currency = currency) => formatMoney(c, cur);

  /**
   * Dos pasos: primero se arma el archivo; después "Enviar" lo comparte. En iPhone el menú de
   * compartir solo se abre si viene directo de un toque, sin esperas en el medio.
   */

  async function prepare(kind: 'pdf' | 'xlsx') {
    setBuilding(kind);
    setFile(null);
    try {
      const doc = buildReportDoc(summary, {
        categories: data.categories,
        accounts: data.accounts,
        periodLabel: periodLabel(period),
        includeDetail: showDetail,
        ...(quote ? { fxNote: `Cotización de referencia: dólar ${FX_LABEL[fxType]} ${formatMoney(quote.sell, 'ARS')} (${new Date().toLocaleDateString('es-AR')}).` } : {}),
      });
      const { docToPdf, docToXlsx } = await import('./exporters');
      const title = `Resumen ${periodLabel(period)}`;
      if (kind === 'pdf') setFile({ blob: await docToPdf(doc), name: safeFileName(title, 'pdf'), mime: 'application/pdf', label: 'PDF' });
      else
        setFile({
          blob: await docToXlsx(doc),
          name: safeFileName(title, 'xlsx'),
          mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          label: 'Excel',
        });
    } catch {
      toast('No se pudo generar el archivo. Probá de nuevo.');
    } finally {
      setBuilding(null);
    }
  }

  async function send() {
    if (!file) return;
    const r = await shareOrDownload(file.blob, file.name, file.mime);
    if (r !== 'cancelled') toast(r === 'shared' ? 'Listo' : 'Descargado');
  }

  return (
    <>
      <div className="no-print">
        <PageHeader title="Resumen completo" back />
        <div className="space-y-2 px-4 pb-3">
          <PeriodPicker value={period} onChange={setPeriod} />
          <div className="flex flex-wrap gap-2">
            <Seg value={currency} onChange={(v) => setCurrency(v as Currency)} options={[['ARS', '$'], ['USD', 'US$']]} />
            <Seg value={mode} onChange={(v) => setMode(v as ReportMode)} options={[['purchase', 'Fecha de compra'], ['payment', 'Mes de pago']]} />
            <label className="flex items-center gap-2 text-xs text-muted">
              <input type="checkbox" className="h-4 w-4 accent-emerald-500" checked={showDetail} onChange={(e) => setShowDetail(e.target.checked)} />
              Incluir detalle
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={building !== null}
              onClick={() => void prepare('pdf')}
              className="min-h-12 rounded-xl bg-surface-2 font-medium disabled:opacity-50"
            >
              {building === 'pdf' ? 'Armando PDF…' : 'PDF'}
            </button>
            <button
              type="button"
              disabled={building !== null}
              onClick={() => void prepare('xlsx')}
              className="min-h-12 rounded-xl bg-surface-2 font-medium disabled:opacity-50"
            >
              {building === 'xlsx' ? 'Armando Excel…' : 'Excel'}
            </button>
          </div>
          {file && (
            <div className="flex items-center gap-2 rounded-xl border border-brand/40 bg-brand/10 p-2">
              <span className="min-w-0 flex-1 truncate text-sm">{file.name}</span>
              <button type="button" onClick={() => void send()} className="min-h-11 shrink-0 rounded-xl bg-brand px-4 font-semibold text-white">
                Enviar / guardar
              </button>
            </div>
          )}
          <p className="text-xs text-muted">
            Elegí PDF o Excel y después “Enviar / guardar”: se abre el menú del celular para mandarlo por WhatsApp o mail, o guardarlo en Archivos / Drive.
          </p>
        </div>
      </div>

      <article className="report space-y-5 px-4 pb-8 text-sm">
        <header className="border-b border-app pb-3">
          <h1 className="text-xl font-semibold">Resumen {periodLabel(period)}</h1>
          <p className="text-xs text-muted">
            {period.from} a {period.to} · en {currency === 'ARS' ? 'pesos' : 'dólares'} ·{' '}
            {mode === 'payment' ? 'tarjeta por mes de pago' : 'por fecha de compra'} · generado el {new Date().toLocaleDateString('es-AR')}
            {quote ? ` · dólar ${FX_LABEL[fxType]} ${formatMoney(quote.sell, 'ARS')}` : ''}
          </p>
          <p className="text-xs text-muted">Sin transferencias ni ajustes. En dólares, cada movimiento usa la cotización de su día.</p>
        </header>

        <section>
          <h2 className="mb-2 font-semibold">Resultado general</h2>
          <table className="w-full">
            <thead>
              <tr className="text-xs text-muted">
                <th className="text-left font-normal">Ámbito</th>
                <th className="text-right font-normal">Ingresos</th>
                <th className="text-right font-normal">Gastos</th>
                <th className="text-right font-normal">Resultado</th>
              </tr>
            </thead>
            <tbody className="num">
              {summary.scopes.map((x) => (
                <tr key={x.scope.id} className="border-t border-app">
                  <td className="py-1.5">{x.scope.name}</td>
                  <td className="pl-2 text-right">{m(x.income)}</td>
                  <td className="pl-2 text-right">{m(x.expense)}</td>
                  <td className={`pl-2 text-right font-semibold ${x.result < 0 ? 'text-expense' : 'text-income'}`}>{m(x.result)}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-app font-semibold">
                <td className="py-1.5">Total</td>
                <td className="pl-2 text-right">{m(summary.totals.income)}</td>
                <td className="pl-2 text-right">{m(summary.totals.expense)}</td>
                <td className="pl-2 text-right">{m(summary.totals.result)}</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section>
          <h2 className="mb-1 font-semibold">Entre ámbitos</h2>
          {summary.cross.length === 0 ? (
            <p className="text-muted">Cada ámbito usó solo sus propias cuentas.</p>
          ) : (
            <ul className="space-y-1">
              {summary.cross.map((f) => (
                <li key={`${f.kind}${f.scopeId}${f.accountScopeId}`} className="flex justify-between gap-3 border-t border-app pt-1">
                  <span>
                    {f.kind === 'expense'
                      ? `Gastos de ${scopeName(f.scopeId)} pagados con cuentas de ${scopeName(f.accountScopeId)} (retiro de ${scopeName(f.accountScopeId)})`
                      : `Ingresos de ${scopeName(f.scopeId)} cobrados en cuentas de ${scopeName(f.accountScopeId)}`}
                    <span className="text-xs text-muted"> · {f.txs.length} mov.</span>
                  </span>
                  <span className="num shrink-0 font-semibold">{m(f.total)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {summary.scopes.map((x) => (
          <ScopeSection key={x.scope.id} x={x} currency={currency} catById={catById} accName={accName} showDetail={showDetail} />
        ))}
      </article>
    </>
  );
}

function ScopeSection({
  x,
  currency,
  catById,
  accName,
  showDetail,
}: {
  x: ScopeSummary;
  currency: Currency;
  catById: Map<string, Category>;
  accName: (id: string) => string;
  showDetail: boolean;
}) {
  const m = (c: Cents, cur: Currency = currency) => formatMoney(c, cur);
  return (
    <section className="report-section space-y-3 rounded-2xl border border-app p-3">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-semibold">{x.scope.name}</h2>
        <span className={`num font-semibold ${x.result < 0 ? 'text-expense' : 'text-income'}`}>{m(x.result)}</span>
      </div>
      <div className="grid grid-cols-3 gap-2 text-xs">
        <div>
          <div className="text-muted">Ingresos</div>
          <div className="num font-medium">{m(x.income)}</div>
        </div>
        <div>
          <div className="text-muted">Gastos</div>
          <div className="num font-medium">{m(x.expense)}</div>
        </div>
        <div>
          <div className="text-muted">Ahorro</div>
          <div className="num font-medium">{x.savingsRate === null ? '—' : `${x.savingsRate}%`}</div>
        </div>
      </div>

      <CatTable title="Ingresos por categoría" list={x.incomeByCategory} catById={catById} currency={currency} />
      <CatTable title="Gastos por categoría" list={x.expenseByCategory} catById={catById} currency={currency} />

      {x.expenseByAccount.length > 0 && (
        <div>
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Gastos según la cuenta con que se pagaron</h3>
          {x.expenseByAccount.map((a) => (
            <div key={a.accountId} className="flex justify-between border-t border-app py-1">
              <span>{accName(a.accountId)}</span>
              <span className="num">{m(a.total)}</span>
            </div>
          ))}
        </div>
      )}

      {x.accounts.length > 0 && (
        <div>
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Cuentas de {x.scope.name}</h3>
          {x.accounts.map((a) => (
            <div key={`${a.account.id}${a.currency}`} className="border-t border-app py-1.5">
              <div className="flex justify-between font-medium">
                <span className="flex items-center gap-2">
                  <Glyph icon={a.account.icon} color={a.account.color} size={22} />
                  {a.account.name} {a.account.type === 'credit_card' || a.account.dual_currency ? `(${a.currency})` : ''}
                </span>
                <span className="num">{m(a.closing, a.currency)}</span>
              </div>
              <div className="num flex flex-wrap gap-x-3 text-xs text-muted">
                <span>Inicial {m(a.opening, a.currency)}</span>
                {a.income !== 0 && <span>Ingresos +{m(a.income, a.currency)}</span>}
                {a.expense !== 0 && <span>Gastos −{m(a.expense, a.currency)}</span>}
                {a.transfersIn !== 0 && <span>Entró +{m(a.transfersIn, a.currency)}</span>}
                {a.transfersOut !== 0 && <span>Salió −{m(a.transfersOut, a.currency)}</span>}
                {a.adjustments !== 0 && <span>Ajustes {m(a.adjustments, a.currency)}</span>}
              </div>
            </div>
          ))}
        </div>
      )}

      {showDetail && x.txs.length > 0 && (
        <div>
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Detalle ({x.txs.length} movimientos)</h3>
          <table className="w-full text-xs">
            <tbody>
              {x.txs.map((t) => {
                const c = t.category_id ? catById.get(t.category_id) : undefined;
                return (
                  <tr key={t.id} className="border-t border-app align-top">
                    <td className="py-1 pr-2 whitespace-nowrap text-muted">{t.date.slice(8, 10)}/{t.date.slice(5, 7)}</td>
                    <td className="py-1 pr-2">
                      {c?.name ?? 'Sin categoría'}
                      <span className="block text-muted">
                        {accName(t.account_id)}
                        {t.note ? ` · ${t.note}` : ''}
                      </span>
                    </td>
                    <td className={`num py-1 text-right whitespace-nowrap ${t.type === 'income' ? 'text-income' : ''}`}>
                      {t.type === 'expense' ? '-' : '+'}
                      {formatMoney(t.amount, t.currency)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function CatTable({ title, list, catById, currency }: { title: string; list: CategorySlice[]; catById: Map<string, Category>; currency: Currency }) {
  if (!list.length) return null;
  const total = list.reduce((a, c) => a + c.total, 0);
  const name = (id: string | null) => (id ? (catById.get(id)?.name ?? '—') : 'Sin categoría');
  return (
    <div>
      <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{title}</h3>
      {list.map((c) => (
        <div key={c.categoryId ?? 'none'} className="border-t border-app py-1">
          <div className="flex justify-between">
            <span className="flex items-center gap-2">
              {c.categoryId && <Glyph icon={catById.get(c.categoryId)?.icon} color={catById.get(c.categoryId)?.color} size={22} />}
              {name(c.categoryId)}
            </span>
            <span className="num">
              {formatMoney(c.total, currency)} <span className="text-xs text-muted">{total ? Math.round((c.total * 100) / total) : 0}%</span>
            </span>
          </div>
          {c.children.map((ch) => (
            <div key={ch.categoryId} className="flex justify-between pl-8 text-xs text-muted">
              <span>{name(ch.categoryId)}</span>
              <span className="num">{formatMoney(ch.total, currency)}</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function Seg({ value, options, onChange }: { value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <div role="radiogroup" className="flex rounded-full bg-surface-2 p-0.5 text-xs">
      {options.map(([id, l]) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={value === id}
          onClick={() => onChange(id)}
          className={`min-h-9 rounded-full px-3 ${value === id ? 'bg-surface font-semibold shadow-sm' : 'text-muted'}`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

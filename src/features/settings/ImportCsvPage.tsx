import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAccounts, useCategories, useSettings } from '@/data/hooks';
import { buildTx, deleteTxs, useAllTransactions } from '@/data/transactions';
import { putRows } from '@/data/write';
import { guessMapping, mapRows, parseCsv, rateOnOrBefore, type ColumnKey, type Mapping } from '@/domain/csvImport';
import { formatMoney } from '@/domain/money';
import { getHistoricalRates } from '@/fx/historical';
import { FX_LABEL, getQuote } from '@/fx/quotes';
import { Card, PageHeader } from '@/ui/Page';
import { haptic, useToast } from '@/ui/Toast';

const FIELDS: { key: ColumnKey; label: string; required?: boolean }[] = [
  { key: 'date', label: 'Fecha', required: true },
  { key: 'amount', label: 'Monto', required: true },
  { key: 'type', label: 'Tipo (gasto/ingreso)' },
  { key: 'category', label: 'Categoría' },
  { key: 'subcategory', label: 'Subcategoría' },
  { key: 'account', label: 'Cuenta' },
  { key: 'note', label: 'Nota / descripción' },
  { key: 'currency', label: 'Moneda' },
  { key: 'rate', label: 'Cotización' },
];

export function ImportCsvPage() {
  const accounts = useAccounts();
  const categories = useCategories();
  const settings = useSettings();
  const existing = useAllTransactions() ?? [];
  const toast = useToast();
  const navigate = useNavigate();
  const fileInput = useRef<HTMLInputElement>(null);

  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<string[][]>([]);
  const [hasHeader, setHasHeader] = useState(true);
  const [mapping, setMapping] = useState<Mapping>({});
  const [signMode, setSignMode] = useState<'sign' | 'all-expense'>('sign');
  const [accountId, setAccountId] = useState('');
  const [expenseCat, setExpenseCat] = useState('');
  const [incomeCat, setIncomeCat] = useState('');
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [busy, setBusy] = useState(false);

  const defAccount = accountId || accounts[0]?.id || '';
  const defExpense = expenseCat || categories.find((c) => c.type === 'expense' && c.name === 'Varios')?.id || categories.find((c) => c.type === 'expense')?.id || '';
  const defIncome = incomeCat || categories.find((c) => c.type === 'income' && c.name === 'Otros ingresos')?.id || categories.find((c) => c.type === 'income')?.id || '';

  const result = useMemo(
    () =>
      rows.length
        ? mapRows(
            rows,
            { mapping, hasHeader, signMode, defaultAccountId: defAccount, defaultExpenseCategoryId: defExpense, defaultIncomeCategoryId: defIncome },
            { accounts, categories, existing },
          )
        : null,
    [rows, mapping, hasHeader, signMode, defAccount, defExpense, defIncome, accounts, categories, existing],
  );
  const toImport = result ? result.drafts.filter((d) => !(skipDuplicates && d.duplicate)) : [];
  const header = rows[0] ?? [];
  const colName = (i: number) => (hasHeader ? header[i] || `Columna ${i + 1}` : `Columna ${i + 1}`);

  async function pick(f: File | undefined) {
    if (!f) return;
    const text = await f.text();
    const parsed = parseCsv(text);
    if (parsed.length < 2) return toast('El archivo no tiene filas.');
    setFileName(f.name);
    setRows(parsed);
    setMapping(guessMapping(parsed[0]!));
    if (fileInput.current) fileInput.current.value = '';
  }

  async function doImport() {
    if (!toImport.length) return;
    setBusy(true);
    try {
      const fxType = settings?.default_fx_type ?? 'mep';
      const series = await getHistoricalRates(fxType);
      const fallback = (await getQuote(fxType))?.sell ?? 0;
      const txs = toImport.map((d) => {
        const hist = series ? rateOnOrBefore(series, d.date) : null;
        return buildTx({
          type: d.type,
          amount: d.amount,
          currency: d.currency,
          date: d.date,
          account_id: d.account_id,
          category_id: d.category_id,
          scope_id: d.scope_id,
          note: d.note,
          tags: ['importado'],
          fx_rate: d.rate ?? hist ?? fallback,
          fx_type: d.rate ? 'manual' : fxType,
        });
      });
      await putRows('transactions', txs);
      haptic(30);
      const ids = txs.map((t) => t.id);
      toast(`${txs.length} movimientos importados${series ? '' : ' (sin cotizaciones históricas: se usó la actual)'}`, {
        label: 'Deshacer',
        onClick: () => void deleteTxs(ids),
      });
      setRows([]);
      navigate('/movimientos');
    } finally {
      setBusy(false);
    }
  }

  const sel = 'min-h-10 w-full rounded-lg border border-app bg-surface-2 px-2 text-sm';
  return (
    <>
      <PageHeader title="Importar CSV" back />
      <div className="space-y-3 px-4 pb-6">
        <input ref={fileInput} type="file" accept=".csv,text/csv,text/plain" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
        {!rows.length ? (
          <Card className="space-y-3">
            <p className="text-sm text-muted">
              Traé tus históricos desde Excel, Google Sheets u otra app. Guardalo como CSV. Columnas mínimas: <b>fecha</b> y <b>monto</b>. Si
              tiene categoría y cuenta con los mismos nombres que en Plata, se asignan solas.
            </p>
            <button type="button" onClick={() => fileInput.current?.click()} className="min-h-12 w-full rounded-xl bg-brand font-semibold text-white">
              Elegir archivo CSV
            </button>
            <p className="text-xs text-muted">
              Cada movimiento se guarda con la cotización del dólar de su fecha (histórico de {FX_LABEL[settings?.default_fx_type ?? 'mep']}), así los reportes
              en US$ dan bien. Re-importar el mismo archivo no duplica.
            </p>
          </Card>
        ) : (
          <>
            <Card className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="truncate font-medium">📄 {fileName}</span>
                <button type="button" onClick={() => setRows([])} className="min-h-10 px-2 text-brand">
                  Cambiar
                </button>
              </div>
              <label className="flex min-h-10 items-center gap-2 text-sm">
                <input type="checkbox" className="h-5 w-5 accent-emerald-500" checked={hasHeader} onChange={(e) => setHasHeader(e.target.checked)} />
                La primera fila tiene los títulos
              </label>
              <div className="no-scrollbar overflow-x-auto">
                <table className="text-xs">
                  <tbody>
                    {rows.slice(0, 4).map((r, i) => (
                      <tr key={i} className={i === 0 && hasHeader ? 'font-semibold' : 'text-muted'}>
                        {r.map((c, j) => (
                          <td key={j} className="max-w-32 truncate border-b border-app px-1.5 py-1">
                            {c}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card className="space-y-2">
              <h2 className="text-sm font-medium">¿Qué es cada columna?</h2>
              {FIELDS.map((f) => (
                <label key={f.key} className="grid grid-cols-[8.5rem_1fr] items-center gap-2 text-sm">
                  <span className={f.required ? 'font-medium' : 'text-muted'}>
                    {f.label}
                    {f.required ? ' *' : ''}
                  </span>
                  <select
                    className={sel}
                    value={mapping[f.key] ?? ''}
                    onChange={(e) => {
                      const n = { ...mapping };
                      if (e.target.value === '') delete n[f.key];
                      else n[f.key] = Number(e.target.value);
                      setMapping(n);
                    }}
                  >
                    <option value="">— no está —</option>
                    {header.map((_, i) => (
                      <option key={i} value={i}>
                        {colName(i)}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </Card>

            <Card className="space-y-2 text-sm">
              <h2 className="font-medium">Si falta un dato</h2>
              {mapping.type === undefined && (
                <div className="flex gap-1">
                  {(
                    [
                      ['sign', 'Negativos = gasto, positivos = ingreso'],
                      ['all-expense', 'Todo es gasto'],
                    ] as const
                  ).map(([k, l]) => (
                    <button key={k} type="button" onClick={() => setSignMode(k)} className={`min-h-10 flex-1 rounded-lg px-2 text-xs ${signMode === k ? 'bg-brand text-white' : 'bg-surface-2'}`}>
                      {l}
                    </button>
                  ))}
                </div>
              )}
              <label className="grid grid-cols-[8.5rem_1fr] items-center gap-2">
                <span className="text-muted">Cuenta</span>
                <select className={sel} value={defAccount} onChange={(e) => setAccountId(e.target.value)}>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.icon} {a.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid grid-cols-[8.5rem_1fr] items-center gap-2">
                <span className="text-muted">Categoría de gasto</span>
                <select className={sel} value={defExpense} onChange={(e) => setExpenseCat(e.target.value)}>
                  {categories
                    .filter((c) => c.type === 'expense')
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.icon} {c.name}
                      </option>
                    ))}
                </select>
              </label>
              <label className="grid grid-cols-[8.5rem_1fr] items-center gap-2">
                <span className="text-muted">Categoría de ingreso</span>
                <select className={sel} value={defIncome} onChange={(e) => setIncomeCat(e.target.value)}>
                  {categories
                    .filter((c) => c.type === 'income')
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.icon} {c.name}
                      </option>
                    ))}
                </select>
              </label>
            </Card>

            {result && (
              <Card className="space-y-2 text-sm">
                <h2 className="font-medium">Resumen</h2>
                <ul className="space-y-0.5 text-xs">
                  <li>✅ {toImport.length} movimientos para importar</li>
                  {result.drafts.some((d) => d.categoryGuessed) && (
                    <li className="text-muted">↳ {result.drafts.filter((d) => d.categoryGuessed).length} sin categoría reconocida → van a la categoría por defecto</li>
                  )}
                  {result.drafts.some((d) => d.duplicate) && (
                    <li>
                      <label className="flex items-center gap-2">
                        <input type="checkbox" className="h-4 w-4 accent-emerald-500" checked={skipDuplicates} onChange={(e) => setSkipDuplicates(e.target.checked)} />
                        Omitir {result.drafts.filter((d) => d.duplicate).length} que ya estaban cargados
                      </label>
                    </li>
                  )}
                  {result.skipped.length > 0 && <li className="text-muted">⏭️ {result.skipped.length} filas salteadas (transferencias, ajustes o monto cero)</li>}
                  {result.errors.length > 0 && (
                    <li className="text-amber-400">
                      ⚠️ {result.errors.length} filas con errores: {result.errors.slice(0, 3).map((e) => `fila ${e.row}: ${e.message}`).join(' · ')}
                    </li>
                  )}
                </ul>
                {toImport.length > 0 && (
                  <ul className="divide-y divide-[var(--border)] text-xs">
                    {toImport.slice(0, 5).map((d) => (
                      <li key={d.row} className="flex justify-between gap-2 py-1">
                        <span className="truncate">
                          {d.date} · {categories.find((c) => c.id === d.category_id)?.name} {d.note ? `· ${d.note}` : ''}
                        </span>
                        <span className={`num shrink-0 ${d.type === 'income' ? 'text-income' : 'text-expense'}`}>
                          {d.type === 'income' ? '+' : '-'}
                          {formatMoney(d.amount, d.currency)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <button
                  type="button"
                  disabled={busy || toImport.length === 0}
                  onClick={() => void doImport()}
                  className="min-h-12 w-full rounded-xl bg-brand font-semibold text-white disabled:opacity-40"
                >
                  {busy ? 'Importando…' : `Importar ${toImport.length} movimientos`}
                </button>
                <p className="text-xs text-muted">Quedan con el tag #importado, así los encontrás fácil. Hacé un backup antes por las dudas.</p>
              </Card>
            )}
          </>
        )}
      </div>
    </>
  );
}

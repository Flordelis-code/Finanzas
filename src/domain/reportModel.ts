import type { Cents } from './money';
import type { PeriodSummary } from './summary';
import type { Account, Category, Currency } from './types';

/**
 * Modelo de documento del resumen, independiente del formato (PDF o Excel).
 * Regla: solo datos relevantes — sin tablas vacías, sin filas en cero, sin cuentas sin movimiento.
 */
export type ColKind = 'text' | 'money' | 'pct' | 'int' | 'date';

export interface Col {
  label: string;
  kind: ColKind;
  /** Ancho aproximado en caracteres (Excel) / peso relativo (PDF). */
  width: number;
}

/** Valor de celda: texto, o centavos para dinero, entero para % y cantidades. */
export type CellValue = string | number | null;

export interface Table {
  title: string;
  note?: string;
  columns: Col[];
  rows: CellValue[][];
  /** Moneda de las columnas de dinero (si la tabla tiene columna "Moneda", se usa la de cada fila). */
  currency?: Currency;
  /** Índice de la columna con la moneda de cada fila. */
  currencyCol?: number;
  total?: CellValue[];
}

export interface Section {
  /** Nombre corto (se usa como nombre de hoja en Excel). */
  name: string;
  title: string;
  subtitle?: string;
  tables: Table[];
}

export interface ReportDoc {
  title: string;
  subtitle: string;
  notes: string[];
  sections: Section[];
}

const pct = (part: Cents, total: Cents) => (total ? Math.round((part * 100) / total) : 0);
const nonEmpty = (t: Table) => t.rows.length > 0;

export function buildReportDoc(
  s: PeriodSummary,
  ctx: { categories: readonly Category[]; accounts: readonly Account[]; periodLabel: string; fxNote?: string; includeDetail: boolean },
): ReportDoc {
  const cat = new Map(ctx.categories.map((c) => [c.id, c]));
  const catName = (id: string | null) => (id ? (cat.get(id)?.name ?? '—') : 'Sin categoría');
  const accName = (id: string) => ctx.accounts.find((a) => a.id === id)?.name ?? '—';
  const scopeName = new Map(s.scopes.map((x) => [x.scope.id, x.scope.name]));
  const cur = s.currency;
  const dual = (a: Account) => a.type === 'credit_card' || !!a.dual_currency;
  const activeScopes = s.scopes.filter((x) => x.income || x.expense || x.accounts.some(hasActivity));

  // ---------- Hoja 1: Resumen ----------
  const resultTable: Table = {
    title: 'Resultado por ámbito',
    note: 'Ingresos menos gastos. No incluye transferencias entre cuentas ni ajustes de saldo.',
    currency: cur,
    columns: [
      { label: 'Ámbito', kind: 'text', width: 18 },
      { label: 'Ingresos', kind: 'money', width: 16 },
      { label: 'Gastos', kind: 'money', width: 16 },
      { label: 'Resultado', kind: 'money', width: 16 },
      { label: '% ahorro', kind: 'pct', width: 10 },
    ],
    rows: activeScopes.map((x) => [x.scope.name, x.income, x.expense, x.result, x.savingsRate]),
    total: ['Total', s.totals.income, s.totals.expense, s.totals.result, s.totals.savingsRate],
  };

  const crossTable: Table = {
    title: 'Plata que pasó de un ámbito a otro',
    note: 'Gastos pagados con cuentas de otro ámbito (ej. gastos personales pagados con la cuenta de la veterinaria = retiros).',
    currency: cur,
    columns: [
      { label: 'Concepto', kind: 'text', width: 52 },
      { label: 'Monto', kind: 'money', width: 16 },
      { label: 'Movimientos', kind: 'int', width: 12 },
    ],
    rows: s.cross.map((f) => [
      f.kind === 'expense'
        ? `Gastos de ${scopeName.get(f.scopeId)} pagados con cuentas de ${scopeName.get(f.accountScopeId)}`
        : `Ingresos de ${scopeName.get(f.scopeId)} cobrados en cuentas de ${scopeName.get(f.accountScopeId)}`,
      f.total,
      f.txs.length,
    ]),
  };

  const allAccounts = s.scopes.flatMap((x) => x.accounts).filter(hasActivity);
  const balancesTable: Table = {
    title: 'Saldos de cuentas',
    note: 'Cada cuenta en su moneda: saldo al inicio y al cierre del período.',
    currencyCol: 2,
    columns: [
      { label: 'Cuenta', kind: 'text', width: 24 },
      { label: 'Ámbito', kind: 'text', width: 14 },
      { label: 'Moneda', kind: 'text', width: 10 },
      { label: 'Saldo inicial', kind: 'money', width: 16 },
      { label: 'Saldo final', kind: 'money', width: 16 },
    ],
    rows: allAccounts.map((a) => [a.account.name, scopeName.get(a.account.scope_id) ?? '', a.currency, a.opening, a.closing]),
  };

  const summarySection: Section = {
    name: 'Resumen',
    title: 'Resumen general',
    tables: [resultTable, crossTable, balancesTable].filter(nonEmpty),
  };

  // ---------- Una sección por ámbito ----------
  const scopeSections: Section[] = activeScopes.map((x) => {
    const catRows = (list: typeof x.incomeByCategory, total: Cents): CellValue[][] =>
      list.flatMap((c) => [
        [catName(c.categoryId), '', c.total, pct(c.total, total)] as CellValue[],
        ...c.children.filter((ch) => ch.total).map((ch) => ['', catName(ch.categoryId), ch.total, pct(ch.total, total)] as CellValue[]),
      ]);
    const catCols: Col[] = [
      { label: 'Categoría', kind: 'text', width: 26 },
      { label: 'Subcategoría', kind: 'text', width: 22 },
      { label: 'Monto', kind: 'money', width: 16 },
      { label: '%', kind: 'pct', width: 7 },
    ];
    const accounts = x.accounts.filter(hasActivity);
    return {
      name: x.scope.name.slice(0, 31),
      title: x.scope.name,
      subtitle: `Ingresos ${fmtShort(x.income, cur)} · Gastos ${fmtShort(x.expense, cur)} · Resultado ${fmtShort(x.result, cur)}`,
      tables: ([
        { title: 'Ingresos por categoría', currency: cur, columns: catCols, rows: catRows(x.incomeByCategory, x.income), total: ['Total ingresos', '', x.income, 100] },
        { title: 'Gastos por categoría', currency: cur, columns: catCols, rows: catRows(x.expenseByCategory, x.expense), total: ['Total gastos', '', x.expense, 100] },
        {
          title: 'Gastos según la cuenta con que se pagaron',
          currency: cur,
          columns: [
            { label: 'Cuenta', kind: 'text', width: 26 },
            { label: 'Monto', kind: 'money', width: 16 },
            { label: '%', kind: 'pct', width: 7 },
          ],
          rows: x.expenseByAccount.filter((a) => a.total).map((a) => [accName(a.accountId), a.total, pct(a.total, x.expense)]),
        },
        {
          title: `Cuentas de ${x.scope.name}`,
          note: 'Movimiento de cada cuenta en el período, en su moneda.',
          currencyCol: 1,
          columns: [
            { label: 'Cuenta', kind: 'text', width: 19 },
            { label: 'Moneda', kind: 'text', width: 10 },
            { label: 'Inicial', kind: 'money', width: 16 },
            { label: 'Ingresos', kind: 'money', width: 16 },
            { label: 'Gastos', kind: 'money', width: 16 },
            { label: 'Transferencias', kind: 'money', width: 17 },
            { label: 'Ajustes', kind: 'money', width: 13 },
            { label: 'Final', kind: 'money', width: 16 },
          ],
          rows: accounts.map((a) => [
            a.account.name + (dual(a.account) ? ` (${a.currency})` : ''),
            a.currency,
            a.opening,
            a.income || null,
            a.expense || null,
            a.transfersIn - a.transfersOut || null,
            a.adjustments || null,
            a.closing,
          ]),
        },
      ] as Table[]).filter(nonEmpty),
    };
  });

  // ---------- Movimientos ----------
  const movements: Section[] = ctx.includeDetail
    ? [
        {
          name: 'Movimientos',
          title: 'Detalle de movimientos',
          tables: ([
            {
              title: 'Ingresos y gastos del período',
              note: 'Gastos en negativo. Cada uno en su moneda.',
              currencyCol: 7,
              columns: [
                { label: 'Fecha', kind: 'date', width: 13 },
                { label: 'Ámbito', kind: 'text', width: 13 },
                { label: 'Categoría', kind: 'text', width: 19 },
                { label: 'Subcategoría', kind: 'text', width: 15 },
                { label: 'Cuenta', kind: 'text', width: 14 },
                { label: 'Nota', kind: 'text', width: 21 },
                { label: 'Monto', kind: 'money', width: 18 },
                { label: 'Moneda', kind: 'text', width: 10 },
              ],
              rows: activeScopes
                .flatMap((x) => x.txs)
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((t) => {
                  const c = t.category_id ? cat.get(t.category_id) : undefined;
                  const parent = c?.parent_id ? cat.get(c.parent_id) : undefined;
                  return [
                    t.date,
                    scopeName.get(t.scope_id) ?? '',
                    parent?.name ?? c?.name ?? 'Sin categoría',
                    parent ? (c?.name ?? '') : '',
                    accName(t.account_id),
                    t.note,
                    t.type === 'expense' ? -t.amount : t.amount,
                    t.currency,
                  ];
                }),
            },
          ] as Table[]).filter(nonEmpty),
        },
      ].filter((sec) => sec.tables.length > 0)
    : [];

  return {
    title: `Resumen financiero · ${ctx.periodLabel}`,
    subtitle: `Del ${dmy(s.from)} al ${dmy(s.to)} · montos en ${cur === 'ARS' ? 'pesos' : 'dólares'} · ${
      s.mode === 'payment' ? 'compras con tarjeta por mes de pago' : 'por fecha de compra'
    }`,
    notes: [
      'Personal y Veterinaria se separan por la categoría de cada movimiento; la cuenta indica de dónde salió la plata.',
      ...(cur === 'USD' ? ['En dólares, cada movimiento se convirtió con la cotización de su día.'] : []),
      ...(ctx.fxNote ? [ctx.fxNote] : []),
    ],
    sections: [summarySection, ...scopeSections, ...movements].filter((x) => x.tables.length > 0),
  };
}

function hasActivity(a: { opening: Cents; closing: Cents; income: Cents; expense: Cents; transfersIn: Cents; transfersOut: Cents; adjustments: Cents }): boolean {
  return !!(a.opening || a.closing || a.income || a.expense || a.transfersIn || a.transfersOut || a.adjustments);
}

export function dmy(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

function fmtShort(c: Cents, cur: Currency): string {
  const neg = c < 0;
  const abs = Math.abs(c);
  const int = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${neg ? '-' : ''}${cur === 'USD' ? 'US$' : '$'} ${int}`;
}

/**
 * Nombre de archivo seguro y legible en cualquier sistema (iPhone, WhatsApp, Windows):
 * sin tildes ni símbolos, palabras separadas por guiones. Nunca vacío.
 */
export function safeFileName(text: string, ext: string): string {
  const base = text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${base || 'Plata'}.${ext}`;
}

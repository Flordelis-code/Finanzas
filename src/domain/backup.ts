import { formatMoney } from './money';
import type { Account, Category, Scope, SyncTable, Transaction } from './types';

/**
 * Formato del backup: JSON con TODAS las filas de las tablas sincronizadas (incluidas las
 * borradas lógicamente, para que una restauración sea fiel y la sync futura no se confunda).
 */
export const BACKUP_APP = 'plata';
export const BACKUP_VERSION = 1;

export const BACKUP_TABLES: readonly SyncTable[] = [
  'scopes',
  'accounts',
  'categories',
  'transactions',
  'installment_plans',
  'card_statements',
  'templates',
  'recurring_rules',
  'budgets',
  'goals',
  'settings',
];

export interface BackupFile {
  app: typeof BACKUP_APP;
  version: number;
  exported_at: string;
  tables: Record<SyncTable, unknown[]>;
}

export type BackupCheck = { ok: true; backup: BackupFile; counts: Record<SyncTable, number> } | { ok: false; error: string };

const MONEY_FIELDS: Partial<Record<SyncTable, string[]>> = {
  accounts: ['initial_balance'],
  transactions: ['amount'],
  installment_plans: ['total_amount'],
  budgets: ['amount'],
};

/** Valida un backup antes de restaurarlo. Nunca restaurar algo que no pase esto. */
export function validateBackup(raw: unknown): BackupCheck {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'El archivo no es un backup de Plata.' };
  const b = raw as Partial<BackupFile>;
  if (b.app !== BACKUP_APP) return { ok: false, error: 'El archivo no es un backup de Plata.' };
  if (typeof b.version !== 'number' || b.version > BACKUP_VERSION) {
    return { ok: false, error: 'El backup es de una versión más nueva de la app. Actualizá la app y probá de nuevo.' };
  }
  if (!b.tables || typeof b.tables !== 'object') return { ok: false, error: 'El backup está incompleto.' };
  const counts = {} as Record<SyncTable, number>;
  for (const t of BACKUP_TABLES) {
    const rows = (b.tables as Record<string, unknown>)[t] ?? [];
    if (!Array.isArray(rows)) return { ok: false, error: `La tabla "${t}" está dañada.` };
    for (const r of rows) {
      if (!r || typeof r !== 'object' || typeof (r as { id?: unknown }).id !== 'string') {
        return { ok: false, error: `Hay una fila inválida en "${t}".` };
      }
      for (const f of MONEY_FIELDS[t] ?? []) {
        const v = (r as Record<string, unknown>)[f];
        if (!Number.isSafeInteger(v)) return { ok: false, error: `Monto inválido en "${t}" (tiene que ser entero en centavos).` };
      }
    }
    counts[t] = rows.filter((r) => !(r as { deleted_at?: unknown }).deleted_at).length;
  }
  if (counts.scopes === 0 || counts.accounts === 0) return { ok: false, error: 'El backup no tiene cuentas ni ámbitos.' };
  return { ok: true, backup: b as BackupFile, counts };
}

/** Días desde el último backup (null = nunca). */
export function daysSince(iso: string | null | undefined, now: Date = new Date()): number | null {
  if (!iso) return null;
  return Math.floor((now.getTime() - Date.parse(iso)) / 86_400_000);
}

// ---------- CSV (para abrir en Excel / Google Sheets en español) ----------

const TYPE_LABEL: Record<Transaction['type'], string> = {
  expense: 'Gasto',
  income: 'Ingreso',
  transfer: 'Transferencia',
  adjustment: 'Ajuste',
};

function cell(v: string): string {
  return /[;"\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** Monto como número con coma decimal y signo, sin símbolo (para que Excel lo tome como número). */
function num(cents: number): string {
  return formatMoney(cents, 'ARS', { bare: true }).replace(/\./g, '');
}

/**
 * CSV de movimientos, separado por ";" y con coma decimal (configuración regional argentina).
 * Los gastos van en negativo para poder sumar la columna.
 */
export function transactionsToCsv(
  txs: readonly Transaction[],
  ctx: { accounts: readonly Account[]; categories: readonly Category[]; scopes: readonly Scope[] },
): string {
  const acc = new Map(ctx.accounts.map((a) => [a.id, a.name]));
  const cat = new Map(ctx.categories.map((c) => [c.id, c]));
  const scope = new Map(ctx.scopes.map((s) => [s.id, s.name]));
  const header = [
    'Fecha', 'Tipo', 'Monto', 'Moneda', 'Cuenta', 'Cuenta destino', 'Monto destino', 'Moneda destino',
    'Categoría', 'Subcategoría', 'Ámbito', 'Nota', 'Tags', 'Cotización', 'Tipo cotización', 'Cuota',
  ];
  const lines = [header.join(';')];
  const sorted = txs.filter((t) => !t.deleted_at).sort((a, b) => a.date.localeCompare(b.date) || a.created_at.localeCompare(b.created_at));
  for (const t of sorted) {
    const c = t.category_id ? cat.get(t.category_id) : undefined;
    const parent = c?.parent_id ? cat.get(c.parent_id) : undefined;
    const signed = t.type === 'expense' || t.type === 'transfer' ? -t.amount : t.amount;
    lines.push(
      [
        t.date,
        TYPE_LABEL[t.type],
        num(signed),
        t.currency,
        acc.get(t.account_id) ?? '',
        t.dest_account_id ? (acc.get(t.dest_account_id) ?? '') : '',
        t.dest_amount != null ? num(t.dest_amount) : '',
        t.dest_currency ?? '',
        parent?.name ?? c?.name ?? '',
        parent ? (c?.name ?? '') : '',
        scope.get(t.scope_id) ?? '',
        t.note,
        t.tags.join(' '),
        t.fx_rate ? num(t.fx_rate) : '',
        t.fx_type,
        t.installment_number ? `${t.installment_number}/${t.installment_total}` : '',
      ]
        .map((v) => cell(String(v)))
        .join(';'),
    );
  }
  // BOM para que Excel detecte UTF-8 (tildes y emojis).
  return '﻿' + lines.join('\r\n') + '\r\n';
}

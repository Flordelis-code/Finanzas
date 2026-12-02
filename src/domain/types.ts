/**
 * Tipos del modelo de datos. Todos los montos son enteros en CENTAVOS (Cents).
 * Las cotizaciones (fx_rate) son enteros en centavos de ARS por 1 USD.
 * Todas las fechas "de calendario" son strings 'YYYY-MM-DD'; los timestamps son ISO.
 */
import type { Cents } from './money';

export type UUID = string;
export type ISODate = string; // 'YYYY-MM-DD'
export type ISODateTime = string; // ISO 8601

export type Currency = 'ARS' | 'USD';
export type FxType = 'oficial' | 'mep' | 'blue' | 'tarjeta' | 'manual';
/** Centavos de ARS por 1 USD. Ej: $1.234,50 → 123450 */
export type FxRate = number;

/** Campos comunes a todas las tablas sincronizadas. */
export interface BaseRow {
  id: UUID;
  user_id: UUID | null; // null hasta el primer login (fase 7)
  created_at: ISODateTime;
  updated_at: ISODateTime;
  deleted_at: ISODateTime | null;
}

export interface Scope extends BaseRow {
  name: string;
  icon: string;
  color: string;
  sort_order: number;
  archived: boolean;
}

export type AccountType = 'cash' | 'bank' | 'wallet' | 'credit_card' | 'investment';

export interface Account extends BaseRow {
  scope_id: UUID;
  name: string;
  type: AccountType;
  /** Moneda de la cuenta. Las tarjetas son duales (ARS+USD): acá va la principal. */
  currency: Currency;
  initial_balance: Cents;
  /** Solo para tarjetas: saldo inicial en USD. */
  /** Saldo inicial en USD (tarjetas y cuentas con pesos y dólares). */
  initial_balance_usd: Cents | null;
  /** La cuenta admite pesos y dólares (ej. Efectivo). Las tarjetas siempre. */
  dual_currency?: boolean;
  color: string;
  icon: string;
  sort_order: number;
  archived: boolean;
  // Tarjetas de crédito
  closing_day: number | null;
  due_day: number | null;
  credit_limit: Cents | null;
}

export type CategoryType = 'expense' | 'income';

export interface Category extends BaseRow {
  scope_id: UUID;
  parent_id: UUID | null;
  name: string;
  type: CategoryType;
  icon: string; // emoji
  color: string;
  sort_order: number;
  archived: boolean;
}

/**
 * expense/income: afectan resultados.
 * transfer: mueve plata entre cuentas (incluye pago de tarjeta y compra/venta USD). NO es resultado.
 * adjustment: corrige el saldo de una cuenta. NO es resultado. `amount` lleva signo.
 */
export type TxType = 'expense' | 'income' | 'transfer' | 'adjustment';

export interface Transaction extends BaseRow {
  type: TxType;
  /** Siempre positivo, salvo en 'adjustment' donde el signo indica la dirección. */
  amount: Cents;
  currency: Currency;
  date: ISODate;
  account_id: UUID;
  // Transferencias
  dest_account_id: UUID | null;
  dest_amount: Cents | null;
  dest_currency: Currency | null;
  category_id: UUID | null;
  scope_id: UUID;
  note: string;
  tags: string[];
  fx_rate: FxRate;
  fx_type: FxType;
  template_id: UUID | null;
  recurring_id: UUID | null;
  // Tarjeta de crédito / cuotas
  installment_plan_id: UUID | null;
  installment_number: number | null;
  installment_total: number | null;
  statement_id: UUID | null;
}

export interface InstallmentPlan extends BaseRow {
  account_id: UUID; // tarjeta
  scope_id: UUID;
  category_id: UUID | null;
  total_amount: Cents;
  currency: Currency;
  installments: number;
  purchase_date: ISODate;
  /** Resumen donde cae la primera cuota. */
  first_statement_id: UUID | null;
  description: string;
}

/** Resumen de tarjeta. Los bancos mueven el cierre mes a mes: se puede sobreescribir. */
export interface CardStatement extends BaseRow {
  account_id: UUID;
  /** 'YYYY-MM' del mes de cierre. Único por tarjeta. */
  period: string;
  close_date: ISODate;
  due_date: ISODate;
  /** Fecha en que quedó totalmente pagado (o marcado a mano). */
  paid_at: ISODateTime | null;
  /** Lo pagado hasta ahora (pagos parciales), por moneda. */
  paid_ars?: Cents | null;
  paid_usd?: Cents | null;
}

export interface Template extends BaseRow {
  name: string;
  type: TxType;
  amount: Cents | null;
  currency: Currency;
  account_id: UUID | null;
  dest_account_id: UUID | null;
  category_id: UUID | null;
  scope_id: UUID;
  note: string;
  default_installments: number | null;
  icon: string;
  sort_order: number;
  pinned: boolean;
}

export type RecurringFrequency = 'monthly' | 'weekly' | 'yearly';
export type RecurringMode = 'auto' | 'confirm';

export interface RecurringRule extends BaseRow {
  template_id: UUID;
  frequency: RecurringFrequency;
  /** monthly: día del mes (1–31, se ajusta al último día). weekly: 1=lun..7=dom. yearly: día del mes. */
  day: number;
  /** yearly: mes 1–12. */
  month: number | null;
  mode: RecurringMode;
  start_date: ISODate;
  end_date: ISODate | null;
  /** Última ocurrencia ya registrada (o descartada). */
  last_generated_date: ISODate | null;
  /** Ocurrencias que el usuario decidió omitir (modo confirmar). */
  skipped_dates: ISODate[];
  active: boolean;
}

export interface Budget extends BaseRow {
  scope_id: UUID;
  /** null = presupuesto total del ámbito. */
  category_id: UUID | null;
  month: string; // 'YYYY-MM'
  amount: Cents; // ARS
  alert_threshold: number; // porcentaje entero, 80 por defecto
}

export interface Goal extends BaseRow {
  name: string;
  /** 'emergency_fund': objetivo = 6 × gasto mensual promedio Personal (6 meses). */
  kind: 'custom' | 'emergency_fund';
  target_amount: Cents | null;
  currency: Currency;
  account_ids: UUID[];
  target_date: ISODate | null;
  archived: boolean;
}

export type DisplayCurrency = Currency;
export type Theme = 'dark' | 'light';

/** Fila única de configuración (id fijo). El PIN NO va acá: es local al dispositivo. */
export interface Settings extends BaseRow {
  default_fx_type: Exclude<FxType, 'manual'>;
  default_scope_id: UUID | null;
  display_currency: DisplayCurrency;
  theme: Theme;
  hide_amounts: boolean;
}

// ---- Tablas solo locales (no se sincronizan) ----

export interface FxQuote {
  type: Exclude<FxType, 'manual'>;
  buy: FxRate;
  sell: FxRate;
  /** Fecha de actualización informada por la fuente. */
  source_updated_at: ISODateTime;
  fetched_at: ISODateTime;
  /** Cargada a mano (se reemplaza en la próxima actualización exitosa). */
  manual?: boolean;
}

export type SyncTable =
  | 'scopes'
  | 'accounts'
  | 'categories'
  | 'transactions'
  | 'installment_plans'
  | 'card_statements'
  | 'templates'
  | 'recurring_rules'
  | 'budgets'
  | 'goals'
  | 'settings';

export interface OutboxEntry {
  seq?: number; // autoincremental
  table: SyncTable;
  row_id: UUID;
  queued_at: ISODateTime;
}

export interface KV {
  key: string;
  value: unknown;
}

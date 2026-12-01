import Dexie, { type EntityTable } from 'dexie';
import type {
  Account, Budget, CardStatement, Category, FxQuote, Goal, InstallmentPlan, KV, OutboxEntry,
  RecurringRule, Scope, Settings, SyncTable, Template, Transaction,
} from '@/domain/types';

/**
 * Base local (IndexedDB). La app SIEMPRE lee y escribe acá; la sincronización con Supabase
 * corre en segundo plano (fase 7) usando la tabla `outbox`.
 *
 * Índices: solo lo que se consulta. `[a+b]` son índices compuestos.
 */
export class PlataDB extends Dexie {
  scopes!: EntityTable<Scope, 'id'>;
  accounts!: EntityTable<Account, 'id'>;
  categories!: EntityTable<Category, 'id'>;
  transactions!: EntityTable<Transaction, 'id'>;
  installment_plans!: EntityTable<InstallmentPlan, 'id'>;
  card_statements!: EntityTable<CardStatement, 'id'>;
  templates!: EntityTable<Template, 'id'>;
  recurring_rules!: EntityTable<RecurringRule, 'id'>;
  budgets!: EntityTable<Budget, 'id'>;
  goals!: EntityTable<Goal, 'id'>;
  settings!: EntityTable<Settings, 'id'>;
  // Solo locales
  fx_quotes!: EntityTable<FxQuote, 'type'>;
  outbox!: EntityTable<OutboxEntry, 'seq'>;
  kv!: EntityTable<KV, 'key'>;

  constructor(name = 'plata') {
    super(name);
    this.version(1).stores({
      scopes: 'id, updated_at',
      accounts: 'id, scope_id, type, updated_at',
      categories: 'id, scope_id, type, parent_id, updated_at',
      transactions:
        'id, date, type, account_id, dest_account_id, category_id, scope_id, installment_plan_id, statement_id, recurring_id, updated_at, *tags',
      installment_plans: 'id, account_id, updated_at',
      card_statements: 'id, account_id, &[account_id+period], due_date, updated_at',
      templates: 'id, pinned, updated_at',
      recurring_rules: 'id, template_id, updated_at',
      budgets: 'id, month, [scope_id+month], category_id, updated_at',
      goals: 'id, updated_at',
      settings: 'id, updated_at',
      fx_quotes: 'type',
      outbox: '++seq, table, row_id',
      kv: 'key',
    });
  }
}

export const SYNC_TABLES: readonly SyncTable[] = [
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
] as const;

export const db = new PlataDB();

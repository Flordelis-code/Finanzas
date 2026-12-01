/** Fábricas para tests (no se usan en la app). */
import type { Account, Transaction } from './types';

let n = 0;
const id = () => `id-${++n}`;
const TS = '2026-01-01T00:00:00.000Z';

export function mkAccount(p: Partial<Account> = {}): Account {
  return {
    id: id(),
    user_id: null,
    created_at: TS,
    updated_at: TS,
    deleted_at: null,
    scope_id: 'personal',
    name: 'Cuenta',
    type: 'cash',
    currency: 'ARS',
    initial_balance: 0,
    initial_balance_usd: null,
    color: '#000',
    icon: '💵',
    sort_order: 0,
    archived: false,
    closing_day: null,
    due_day: null,
    credit_limit: null,
    ...p,
  };
}

export function mkTx(p: Partial<Transaction> = {}): Transaction {
  return {
    id: id(),
    user_id: null,
    created_at: TS,
    updated_at: TS,
    deleted_at: null,
    type: 'expense',
    amount: 0,
    currency: 'ARS',
    date: '2026-01-15',
    account_id: 'acc',
    dest_account_id: null,
    dest_amount: null,
    dest_currency: null,
    category_id: null,
    scope_id: 'personal',
    note: '',
    tags: [],
    fx_rate: 100000,
    fx_type: 'mep',
    template_id: null,
    recurring_id: null,
    installment_plan_id: null,
    installment_number: null,
    installment_total: null,
    statement_id: null,
    ...p,
  };
}

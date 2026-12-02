import { v5 as uuidv5 } from 'uuid';
import type { Account, AccountType, Category, CategoryType, Currency, Scope, Settings, UUID } from '@/domain/types';
import { db } from './db';
import { baseRow, putRows, softDelete } from './write';
import { GLYPHS, glyphKey, LEGACY_DEFAULT_COLORS } from '@/ui/glyphs';

/**
 * Los datos semilla usan UUID v5 determinísticos: si la app se instala en dos dispositivos
 * antes de sincronizar, ambos generan los MISMOS ids y al sincronizar se fusionan sin duplicar.
 */
const SEED_NAMESPACE = '6f1c2a4e-9b3d-4c8e-a1f0-5d7e2b9c3a41';
export const seedId = (key: string): UUID => uuidv5(key, SEED_NAMESPACE);
export const SETTINGS_ID = seedId('settings');
export const SCOPE_PERSONAL = seedId('scope:personal');
export const SCOPE_TRABAJO = seedId('scope:trabajo');

interface CatSeed {
  name: string;
  icon: string;
  children?: [string, string][];
}

const PERSONAL_EXPENSES: CatSeed[] = [
  { name: 'Supermercado', icon: '🛒' },
  { name: 'Comida afuera/Delivery', icon: '🍔' },
  { name: 'Combustible', icon: '⛽' },
  { name: 'Transporte', icon: '🚌' },
  { name: 'Alquiler/Vivienda', icon: '🏠' },
  {
    name: 'Servicios',
    icon: '💡',
    children: [
      ['Luz', '💡'],
      ['Gas', '🔥'],
      ['Agua', '🚰'],
      ['Internet', '🌐'],
      ['Celular', '📱'],
    ],
  },
  { name: 'Salud', icon: '🩺' },
  { name: 'Gimnasio/Deporte', icon: '🏋️' },
  { name: 'Ropa', icon: '👕' },
  { name: 'Suscripciones', icon: '📺' },
  { name: 'Ocio', icon: '🎉' },
  { name: 'Regalos', icon: '🎁' },
  { name: 'Educación', icon: '📚' },
  { name: 'Impuestos', icon: '🧾' },
  { name: 'Varios', icon: '📦' },
];

const WORK_EXPENSES: CatSeed[] = [
  { name: 'Insumos veterinarios', icon: '💉' },
  { name: 'Combustible trabajo', icon: '🛻' },
  { name: 'Equipo/Mantenimiento ecógrafo', icon: '🩻' },
  { name: 'Monotributo/Impuestos', icon: '🏛️' },
  { name: 'Cursos/Formación', icon: '🎓' },
  { name: 'Software/Suscripciones', icon: '💻' },
  { name: 'Viáticos', icon: '🧳' },
];

const WORK_INCOME: CatSeed[] = [
  { name: 'Ecografías', icon: '🩻' },
  { name: 'Clínica', icon: '🐾' },
  { name: 'Trabajo a campo', icon: '🐄' },
  { name: 'Distribuidora', icon: '🚚' },
  { name: 'Software', icon: '💻' },
];

const PERSONAL_INCOME: CatSeed[] = [
  { name: 'Intereses/Rendimientos', icon: '📈' },
  { name: 'Otros ingresos', icon: '💰' },
];

const EXPENSE_COLOR = '#f87171';
const INCOME_COLOR = '#34d399';

function buildCategories(scopeId: UUID, type: CategoryType, seeds: CatSeed[], startOrder: number): Category[] {
  const out: Category[] = [];
  let order = startOrder;
  for (const s of seeds) {
    const id = seedId(`category:${scopeId}:${type}:${s.name}`);
    out.push({
      ...baseRow(id),
      scope_id: scopeId,
      parent_id: null,
      name: s.name,
      type,
      icon: s.icon,
      color: type === 'expense' ? EXPENSE_COLOR : INCOME_COLOR,
      sort_order: order++,
      archived: false,
    });
    let childOrder = 0;
    for (const [name, icon] of s.children ?? []) {
      out.push({
        ...baseRow(seedId(`category:${scopeId}:${type}:${s.name}/${name}`)),
        scope_id: scopeId,
        parent_id: id,
        name,
        type,
        icon,
        color: type === 'expense' ? EXPENSE_COLOR : INCOME_COLOR,
        sort_order: childOrder++,
        archived: false,
      });
    }
  }
  return out;
}

function account(
  key: string,
  name: string,
  type: AccountType,
  currency: Currency,
  icon: string,
  color: string,
  order: number,
): Account {
  return {
    ...baseRow(seedId(`account:${key}`)),
    scope_id: SCOPE_PERSONAL,
    name,
    type,
    currency,
    initial_balance: 0,
    initial_balance_usd: type === 'credit_card' ? 0 : null,
    color,
    icon,
    sort_order: order,
    archived: false,
    closing_day: type === 'credit_card' ? 25 : null,
    due_day: type === 'credit_card' ? 5 : null,
    credit_limit: null,
  };
}

export function buildSeed() {
  const scopes: Scope[] = [
    { ...baseRow(SCOPE_PERSONAL), name: 'Personal', icon: '🙂', color: '#60a5fa', sort_order: 0, archived: false },
    // El id sigue siendo 'scope:trabajo' (estable entre dispositivos); el nombre visible es Veterinaria.
    { ...baseRow(SCOPE_TRABAJO), name: 'Veterinaria', icon: '🐾', color: '#f59e0b', sort_order: 1, archived: false },
  ];
  const categories: Category[] = [
    ...buildCategories(SCOPE_PERSONAL, 'expense', PERSONAL_EXPENSES, 0),
    ...buildCategories(SCOPE_TRABAJO, 'expense', WORK_EXPENSES, 100),
    ...buildCategories(SCOPE_TRABAJO, 'income', WORK_INCOME, 200),
    ...buildCategories(SCOPE_PERSONAL, 'income', PERSONAL_INCOME, 300),
  ];
  const accounts: Account[] = [
    // Un solo Efectivo con pesos y dólares (el id sigue siendo 'cash-ars' para no romper dispositivos viejos).
    { ...account('cash-ars', 'Efectivo', 'cash', 'ARS', '💵', '#34d399', 0), dual_currency: true, initial_balance_usd: 0 },
    account('bank', 'Banco', 'bank', 'ARS', '🏦', '#60a5fa', 2),
    account('mercadopago', 'Mercado Pago', 'wallet', 'ARS', '📲', '#38bdf8', 3),
    account('credit-card', 'Tarjeta de crédito', 'credit_card', 'ARS', '💳', '#a78bfa', 4),
    account('iol', 'Inversiones (IOL)', 'investment', 'ARS', '📈', '#fbbf24', 5),
  ];
  const settings: Settings = {
    ...baseRow(SETTINGS_ID),
    default_fx_type: 'mep',
    default_scope_id: SCOPE_PERSONAL,
    display_currency: 'ARS',
    theme: 'dark',
    hide_amounts: false,
  };
  const toGlyph = <T extends { icon: string; color: string }>(r: T): T => {
    const key = glyphKey(r.icon);
    return { ...r, icon: key, color: GLYPHS[key]!.color };
  };
  return { scopes: scopes.map(toGlyph), categories: categories.map(toGlyph), accounts: accounts.map(toGlyph), settings };
}

const SEEDED_KEY = 'seeded_v1';

/** Carga los datos iniciales una sola vez por dispositivo. */
export async function ensureSeed(): Promise<void> {
  const done = await db.kv.get(SEEDED_KEY);
  if (done) return runSeedMigrations();
  const s = buildSeed();
  await db.transaction('rw', [db.scopes, db.categories, db.accounts, db.settings, db.outbox, db.kv], async () => {
    // Por si ya llegaron filas (p.ej. desde un backup): no pisar lo existente.
    if ((await db.scopes.count()) === 0) {
      await putRows('scopes', s.scopes);
      await putRows('categories', s.categories);
      await putRows('accounts', s.accounts);
      await putRows('settings', [s.settings]);
    }
    await db.kv.put({ key: SEEDED_KEY, value: new Date().toISOString() });
  });
  await runSeedMigrations();
}

/** Cambios de nombres en datos ya cargados. Solo tocan lo que el usuario no editó. */
async function runSeedMigrations(): Promise<void> {
  await mergeCashAccounts();
  await migrateEmojisToGlyphs();
  const KEY = 'migration_scope_veterinaria_v1';
  if (await db.kv.get(KEY)) return;
  const scope = await db.scopes.get(SCOPE_TRABAJO);
  if (scope && scope.name === 'Trabajo') {
    await putRows('scopes', [{ ...scope, name: 'Veterinaria', icon: scope.icon === '🩺' ? '🐾' : scope.icon }]);
  }
  await db.kv.put({ key: KEY, value: new Date().toISOString() });
}

/**
 * "Efectivo ARS" + "Efectivo USD" → un solo "Efectivo" con pesos y dólares.
 * Mueve movimientos, plantillas y objetivos; el saldo inicial en USD pasa a la cuenta unificada.
 */
export async function mergeCashAccounts(): Promise<boolean> {
  const KEY = 'migration_merge_cash_v1';
  if (await db.kv.get(KEY)) return false;
  const ars = await db.accounts.get(seedId('account:cash-ars'));
  const usd = await db.accounts.get(seedId('account:cash-usd'));
  let merged = false;
  if (ars && usd && !ars.deleted_at && !usd.deleted_at && ars.currency === 'ARS' && usd.currency === 'USD' && ars.type !== 'credit_card') {
    const txs = (await db.transactions.toArray()).filter((t) => t.account_id === usd.id || t.dest_account_id === usd.id);
    await putRows(
      'transactions',
      txs.map((t) => ({
        ...t,
        account_id: t.account_id === usd.id ? ars.id : t.account_id,
        dest_account_id: t.dest_account_id === usd.id ? ars.id : t.dest_account_id,
      })),
    );
    const tpls = (await db.templates.toArray()).filter((t) => t.account_id === usd.id || t.dest_account_id === usd.id);
    await putRows(
      'templates',
      tpls.map((t) => ({
        ...t,
        account_id: t.account_id === usd.id ? ars.id : t.account_id,
        dest_account_id: t.dest_account_id === usd.id ? ars.id : t.dest_account_id,
      })),
    );
    const goals = (await db.goals.toArray()).filter((g) => g.account_ids.includes(usd.id));
    await putRows(
      'goals',
      goals.map((g) => ({ ...g, account_ids: [...new Set(g.account_ids.map((id) => (id === usd.id ? ars.id : id)))] })),
    );
    await putRows('accounts', [
      {
        ...ars,
        name: ars.name === 'Efectivo ARS' ? 'Efectivo' : ars.name,
        dual_currency: true,
        initial_balance_usd: (ars.initial_balance_usd ?? 0) + usd.initial_balance,
      },
    ]);
    await softDelete('accounts', [usd.id]);
    merged = true;
  }
  await db.kv.put({ key: KEY, value: new Date().toISOString() });
  return merged;
}

/**
 * Emojis → íconos de línea (claves de `GLYPHS`). Categorías con el color viejo por defecto
 * (todo rojo/verde) toman el color del ícono; colores elegidos a mano se respetan.
 */
export async function migrateEmojisToGlyphs(): Promise<number> {
  const KEY = 'migration_glyphs_v1';
  if (await db.kv.get(KEY)) return 0;
  let n = 0;
  const convert = <T extends { icon: string; color: string }>(rows: T[], resetColor: (r: T) => boolean): T[] =>
    rows
      .filter((r) => !GLYPHS[r.icon])
      .map((r) => {
        const key = glyphKey(r.icon);
        return { ...r, icon: key, color: resetColor(r) ? GLYPHS[key]!.color : r.color };
      });
  const cats = convert(await db.categories.toArray(), (c) => LEGACY_DEFAULT_COLORS.has(c.color));
  const accs = convert(await db.accounts.toArray(), () => true);
  const scopes = convert(await db.scopes.toArray(), () => false);
  const tpls = (await db.templates.toArray()).filter((t) => !GLYPHS[t.icon]).map((t) => ({ ...t, icon: glyphKey(t.icon) }));
  await putRows('categories', cats);
  await putRows('accounts', accs);
  await putRows('scopes', scopes);
  await putRows('templates', tpls);
  n = cats.length + accs.length + scopes.length + tpls.length;
  await db.kv.put({ key: KEY, value: new Date().toISOString() });
  return n;
}

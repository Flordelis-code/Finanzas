import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAppState } from '@/app/state';
import { useAccounts, useCategories, useScopes } from '@/data/hooks';
import { bulkSetAccount, bulkSetCategory, deleteTxs, restoreTxs, undoMove, useAllTransactions } from '@/data/transactions';
import { isDual } from '@/domain/accounts';
import { filterTxs, groupByDay, sortTxs, type TxFilter } from '@/domain/txlist';
import type { Account, Category, Currency, TxType, UUID } from '@/domain/types';
import { dayLabel } from '@/ui/dates';
import { Icon } from '@/ui/Icon';
import { Money } from '@/ui/Money';
import { EmptyState, PageHeader } from '@/ui/Page';
import { haptic, useToast } from '@/ui/Toast';
import { TxRow } from './TxRow';
import { Glyph } from '@/ui/glyphs';

const PAGE = 60; // días por "página" para no renderizar miles de filas de una

export function TransactionsPage() {
  const { scopeFilter, openQuickAdd } = useAppState();
  const [params] = useSearchParams();
  const all = useAllTransactions();
  const accounts = useAccounts({ includeArchived: true });
  const categories = useCategories({ includeArchived: true });
  const toast = useToast();

  const [text, setText] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [filter, setFilter] = useState<TxFilter>(() => {
    const acc = params.get('cuenta');
    return acc ? { accountId: acc } : {};
  });
  const [limit, setLimit] = useState(PAGE);
  const [selected, setSelected] = useState<Set<UUID>>(new Set());
  const [bulkCat, setBulkCat] = useState(false);
  const [bulkAcc, setBulkAcc] = useState(false);
  const selecting = selected.size > 0;

  const accById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const groups = useMemo(() => {
    const f: TxFilter = { ...filter, text, scopeId: filter.scopeId ?? scopeFilter };
    return groupByDay(sortTxs(filterTxs(all ?? [], f, categories)));
  }, [all, filter, text, scopeFilter, categories]);

  const activeFilters = Object.entries(filter).filter(([, v]) => v !== undefined && v !== '').length;

  function toggle(id: UUID) {
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  async function remove(ids: UUID[]) {
    await deleteTxs(ids);
    haptic(20);
    setSelected(new Set());
    toast(ids.length === 1 ? 'Movimiento borrado' : `${ids.length} movimientos borrados`, {
      label: 'Deshacer',
      onClick: () => void restoreTxs(ids),
    });
  }

  /** Todos los movimientos que se ven con los filtros actuales. */
  const visibleIds = useMemo(() => groups.flatMap((g) => g.txs.map((t) => t.id)), [groups]);

  async function applyAccount(a: Account) {
    const res = await bulkSetAccount([...selected], a);
    setBulkAcc(false);
    setSelected(new Set());
    const notes = [
      res.skipped.transfers ? `${res.skipped.transfers} transferencias` : '',
      res.skipped.installments ? `${res.skipped.installments} cuotas` : '',
      res.skipped.currency ? `${res.skipped.currency} en otra moneda` : '',
    ].filter(Boolean);
    haptic(20);
    toast(`${res.moved.length} pasados a ${a.name}${notes.length ? ` (no se movieron: ${notes.join(', ')})` : ''}`, {
      label: 'Deshacer',
      onClick: () => void undoMove(res.previous),
    });
  }

  async function applyCategory(c: Category) {
    const ids = [...selected];
    await bulkSetCategory(ids, c.id, c.scope_id);
    setBulkCat(false);
    setSelected(new Set());
    toast(`Categoría cambiada a ${c.name}`);
  }

  return (
    <>
      {selecting ? (
        <header className="sticky top-0 z-20 bg-brand text-white">
          <div className="flex min-h-14 items-center gap-2 px-3">
            <button type="button" aria-label="Cancelar selección" onClick={() => setSelected(new Set())} className="h-11 w-11">
              <Icon name="close" className="mx-auto h-5 w-5" />
            </button>
            <span className="flex-1 font-medium">{selected.size} seleccionados</span>
            <button
              type="button"
              onClick={() => setSelected(selected.size === visibleIds.length ? new Set() : new Set(visibleIds))}
              className="min-h-11 rounded-lg px-3 text-sm font-medium underline-offset-2 hover:underline"
            >
              {selected.size === visibleIds.length ? 'Ninguno' : `Todos (${visibleIds.length})`}
            </button>
          </div>
          <div className="grid grid-cols-3 border-t border-white/20 text-sm font-medium">
            <button type="button" onClick={() => setBulkAcc(true)} className="min-h-11">
              Cambiar cuenta
            </button>
            <button type="button" onClick={() => setBulkCat(true)} className="min-h-11 border-x border-white/20">
              Categoría
            </button>
            <button type="button" onClick={() => void remove([...selected])} className="min-h-11">
              Borrar
            </button>
          </div>
        </header>
      ) : (
        <PageHeader
          title="Movimientos"
          right={
            <>
              <button
                type="button"
                disabled={visibleIds.length === 0}
                onClick={() => setSelected(new Set(visibleIds))}
                className="min-h-11 rounded-full px-2 text-sm text-muted disabled:opacity-40"
              >
                Seleccionar
              </button>
              <button
                type="button"
                onClick={() => setShowFilters((v) => !v)}
                className={`relative min-h-11 rounded-full px-2 text-sm ${activeFilters ? 'text-brand' : 'text-muted'}`}
              >
                Filtros{activeFilters ? ` (${activeFilters})` : ''}
              </button>
            </>
          }
        />
      )}

      <div className="space-y-2 px-4 pb-2">
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Buscar en notas, categorías y #tags"
          className="min-h-11 w-full rounded-xl border border-app bg-surface px-3 text-sm outline-none focus:ring-2 focus:ring-brand"
        />
        {showFilters && <Filters filter={filter} onChange={setFilter} />}
      </div>

      {all && groups.length === 0 ? (
        <EmptyState
          icon="receipt"
          title={text || activeFilters ? 'No hay movimientos con esos filtros' : 'Todavía no hay movimientos'}
          hint={text || activeFilters ? undefined : 'Tocá el botón + para cargar el primero.'}
        />
      ) : (
        <div className="space-y-3">
          {groups.slice(0, limit).map((g) => (
            <section key={g.date}>
              <div className="flex items-baseline justify-between px-4 pb-1 text-xs text-muted">
                <span className="font-medium">{dayLabel(g.date)}</span>
                <span className="flex gap-2">
                  {g.net.ARS !== 0 && <Money cents={g.net.ARS} currency="ARS" signed />}
                  {g.net.USD !== 0 && <Money cents={g.net.USD} currency="USD" signed />}
                </span>
              </div>
              <div className="divide-y divide-[var(--border)] border-y border-app">
                {g.txs.map((tx) => (
                  <TxRow
                    key={tx.id}
                    tx={tx}
                    category={tx.category_id ? catById.get(tx.category_id) : undefined}
                    account={accById.get(tx.account_id)}
                    destAccount={tx.dest_account_id ? accById.get(tx.dest_account_id) : undefined}
                    selecting={selecting}
                    selected={selected.has(tx.id)}
                    onLongPress={() => toggle(tx.id)}
                    onDelete={() => void remove([tx.id])}
                    onOpen={() =>
                      selecting
                        ? toggle(tx.id)
                        : tx.type === 'adjustment'
                          ? toast('Los ajustes se borran deslizando a la izquierda')
                          : openQuickAdd({ type: tx.type, editId: tx.id })
                    }
                  />
                ))}
              </div>
            </section>
          ))}
          {groups.length > limit && (
            <button type="button" onClick={() => setLimit((l) => l + PAGE)} className="mx-auto block min-h-11 px-4 text-sm text-brand">
              Ver más
            </button>
          )}
          <p className="px-4 pb-4 text-center text-xs text-muted">
            Deslizá → para editar, ← para borrar. Mantené apretado para seleccionar varios.
          </p>
        </div>
      )}

      {bulkAcc && <AccountPicker accounts={accounts.filter((a) => !a.archived)} onPick={(a) => void applyAccount(a)} onClose={() => setBulkAcc(false)} />}
      {bulkCat && (
        <CategoryPicker
          categories={categories.filter((c) => !c.archived)}
          onPick={(c) => void applyCategory(c)}
          onClose={() => setBulkCat(false)}
        />
      )}
    </>
  );
}

function Filters({ filter, onChange }: { filter: TxFilter; onChange: (f: TxFilter) => void }) {
  const accounts = useAccounts({ includeArchived: true });
  const categories = useCategories();
  const scopes = useScopes();
  const set = <K extends keyof TxFilter>(k: K, v: TxFilter[K] | '') => {
    const n = { ...filter };
    if (v === '' || v === undefined) delete n[k];
    else n[k] = v as TxFilter[K];
    onChange(n);
  };
  const tags = [...new Set((useAllTransactions() ?? []).flatMap((t) => t.tags))].sort();
  const sel = 'min-h-11 w-full rounded-xl border border-app bg-surface px-2 text-sm';
  return (
    <div className="grid grid-cols-2 gap-2 rounded-2xl border border-app bg-surface-2 p-3 text-sm">
      <label className="space-y-1">
        <span className="text-xs text-muted">Desde</span>
        <input type="date" className={sel} value={filter.from ?? ''} onChange={(e) => set('from', e.target.value)} />
      </label>
      <label className="space-y-1">
        <span className="text-xs text-muted">Hasta</span>
        <input type="date" className={sel} value={filter.to ?? ''} onChange={(e) => set('to', e.target.value)} />
      </label>
      <select aria-label="Ámbito" className={sel} value={filter.scopeId ?? ''} onChange={(e) => set('scopeId', e.target.value)}>
        <option value="">Ámbito (el de arriba)</option>
        <option value="all">Todos</option>
        {scopes.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      <select aria-label="Tipo" className={sel} value={filter.type ?? ''} onChange={(e) => set('type', e.target.value as TxType)}>
        <option value="">Todos los tipos</option>
        <option value="expense">Gastos</option>
        <option value="income">Ingresos</option>
        <option value="transfer">Transferencias</option>
        <option value="adjustment">Ajustes</option>
      </select>
      <select aria-label="Cuenta" className={sel} value={filter.accountId ?? ''} onChange={(e) => set('accountId', e.target.value)}>
        <option value="">Todas las cuentas</option>
        {accounts.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
      <select aria-label="Categoría" className={sel} value={filter.categoryId ?? ''} onChange={(e) => set('categoryId', e.target.value)}>
        <option value="">Todas las categorías</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.parent_id ? '  ↳ ' : ''}
            {c.name}
          </option>
        ))}
      </select>
      <select aria-label="Moneda" className={sel} value={filter.currency ?? ''} onChange={(e) => set('currency', e.target.value as Currency)}>
        <option value="">ARS y USD</option>
        <option value="ARS">Solo ARS</option>
        <option value="USD">Solo USD</option>
      </select>
      <select aria-label="Tag" className={sel} value={filter.tag ?? ''} onChange={(e) => set('tag', e.target.value)}>
        <option value="">Todos los tags</option>
        {tags.map((t) => (
          <option key={t} value={t}>
            #{t}
          </option>
        ))}
      </select>
      <button type="button" onClick={() => onChange({})} className="col-span-2 min-h-11 rounded-xl text-brand">
        Limpiar filtros
      </button>
    </div>
  );
}

export function CategoryPicker({
  categories,
  onPick,
  onClose,
}: {
  categories: Category[];
  onPick: (c: Category) => void;
  onClose: () => void;
}) {
  const [type, setType] = useState<'expense' | 'income'>('expense');
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/50" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Elegir categoría"
        className="pb-safe mx-auto max-h-[80dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-surface p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex gap-1 rounded-full bg-surface-2 p-1">
          {(['expense', 'income'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setType(t)}
              className={`min-h-10 flex-1 rounded-full text-sm ${type === t ? 'bg-surface shadow-sm' : 'text-muted'}`}
            >
              {t === 'expense' ? 'Gastos' : 'Ingresos'}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {categories
            .filter((c) => c.type === type)
            .map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => onPick(c)}
                className="flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-xl bg-surface-2 px-1 text-center text-[11px]"
              >
                <Glyph icon={c.icon} color={c.color} size={34} />
                <span className="line-clamp-2">{c.name}</span>
              </button>
            ))}
        </div>
      </div>
    </div>
  );
}

function AccountPicker({ accounts, onPick, onClose }: { accounts: Account[]; onPick: (a: Account) => void; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/50" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Elegir cuenta"
        className="pb-safe mx-auto max-h-[80dvh] w-full max-w-lg space-y-2 overflow-y-auto rounded-t-3xl bg-surface p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-semibold">Pasar a la cuenta…</h2>
        <p className="text-xs text-muted">Cambia solo la cuenta: la categoría y el ámbito (Personal / Veterinaria) quedan igual.</p>
        <ul className="space-y-1">
          {accounts.map((a) => (
            <li key={a.id}>
              <button type="button" onClick={() => onPick(a)} className="flex min-h-12 w-full items-center gap-3 rounded-xl bg-surface-2 px-3 text-left">
                <Glyph icon={a.icon} color={a.color} size={32} />
                <span className="flex-1">{a.name}</span>
                <span className="text-xs text-muted">{isDual(a) ? 'ARS + USD' : a.currency}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

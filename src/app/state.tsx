import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Theme, TxType, UUID } from '@/domain/types';

/** Filtro de ámbito global: un ámbito concreto o 'all' (Todo). */
export type ScopeFilter = UUID | 'all';

export interface QuickAddRequest {
  type: Exclude<TxType, 'adjustment'>;
  /** Editar un movimiento existente. */
  editId?: UUID;
  /** Precargar desde un movimiento (duplicar). */
  copyFrom?: UUID;
  templateId?: UUID;
  accountId?: UUID;
  destAccountId?: UUID;
}

interface AppState {
  scopeFilter: ScopeFilter;
  setScopeFilter: (s: ScopeFilter) => void;
  theme: Theme;
  setTheme: (t: Theme) => void;
  hideAmounts: boolean;
  toggleHideAmounts: () => void;
  quickAdd: QuickAddRequest | null;
  openQuickAdd: (req?: Partial<QuickAddRequest>) => void;
  closeQuickAdd: () => void;
}

const Ctx = createContext<AppState | null>(null);

function usePersisted<T>(key: string, initial: T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? initial : (JSON.parse(raw) as T);
    } catch {
      return initial;
    }
  });
  const set = useCallback(
    (v: T) => {
      setValue(v);
      try {
        localStorage.setItem(key, JSON.stringify(v));
      } catch {
        /* sin almacenamiento: queda en memoria */
      }
    },
    [key],
  );
  return [value, set];
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [scopeFilter, setScopeFilter] = usePersisted<ScopeFilter>('plata-scope', 'all');
  const [hideAmounts, setHideAmounts] = usePersisted('plata-hide', false);
  const [theme, setThemeState] = useState<Theme>(() =>
    document.documentElement.classList.contains('dark') ? 'dark' : 'light',
  );
  const [quickAdd, setQuickAdd] = useState<QuickAddRequest | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme === 'dark' ? '#0b0f14' : '#f6f7f9');
    try {
      localStorage.setItem('plata-theme', theme);
    } catch {
      /* noop */
    }
  }, [theme]);

  const openQuickAdd = useCallback((req?: Partial<QuickAddRequest>) => {
    setQuickAdd({ ...req, type: req?.type ?? 'expense' });
  }, []);
  const closeQuickAdd = useCallback(() => setQuickAdd(null), []);

  const value = useMemo<AppState>(
    () => ({
      scopeFilter,
      setScopeFilter,
      theme,
      setTheme: setThemeState,
      hideAmounts,
      toggleHideAmounts: () => setHideAmounts(!hideAmounts),
      quickAdd,
      openQuickAdd,
      closeQuickAdd,
    }),
    [scopeFilter, setScopeFilter, theme, hideAmounts, setHideAmounts, quickAdd, openQuickAdd, closeQuickAdd],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAppState(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAppState fuera de AppStateProvider');
  return v;
}

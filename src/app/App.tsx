import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Layout } from './Layout';
import { AppStateProvider } from './state';
import { PinLock } from './PinLock';
import { ToastProvider } from '@/ui/Toast';
import { HomePage } from '@/features/home/HomePage';
import { TransactionsPage } from '@/features/transactions/TransactionsPage';
// Reportes (con Recharts) se carga aparte para que el arranque sea liviano.
const ReportsPage = lazy(() => import('@/features/reports/ReportsPage').then((m) => ({ default: m.ReportsPage })));
const SummaryPage = lazy(() => import('@/features/reports/SummaryPage').then((m) => ({ default: m.SummaryPage })));
import { MorePage } from '@/features/settings/MorePage';
import { AccountsPage } from '@/features/accounts/AccountsPage';
import { AccountDetailPage } from '@/features/accounts/AccountDetailPage';
import { AccountEditPage } from '@/features/accounts/AccountEditPage';
import { CategoriesPage } from '@/features/settings/CategoriesPage';
import { ScopesPage } from '@/features/settings/ScopesPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { TemplatesPage } from '@/features/templates/TemplatesPage';
import { CardPage } from '@/features/cards/CardPage';
import { BudgetsPage } from '@/features/budgets/BudgetsPage';
import { BackupPage } from '@/features/settings/BackupPage';
import { GoalsPage } from '@/features/goals/GoalsPage';
import { ImportCsvPage } from '@/features/settings/ImportCsvPage';
import { TemplateEditPage } from '@/features/templates/TemplateEditPage';

export function App() {
  return (
    <PinLock>
    <AppStateProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<HomePage />} />
              <Route path="movimientos" element={<TransactionsPage />} />
              <Route path="reportes" element={<Suspense fallback={null}><ReportsPage /></Suspense>} />
              <Route path="reportes/resumen" element={<Suspense fallback={null}><SummaryPage /></Suspense>} />
              <Route path="mas" element={<MorePage />} />
              <Route path="cuentas" element={<AccountsPage />} />
              <Route path="cuentas/nueva" element={<AccountEditPage />} />
              <Route path="cuentas/:id" element={<AccountDetailPage />} />
              <Route path="cuentas/:id/editar" element={<AccountEditPage />} />
              <Route path="tarjeta/:id" element={<CardPage />} />
              <Route path="presupuestos" element={<BudgetsPage />} />
              <Route path="backup" element={<BackupPage />} />
              <Route path="objetivos" element={<GoalsPage />} />
              <Route path="importar" element={<ImportCsvPage />} />
              <Route path="categorias" element={<CategoriesPage />} />
              <Route path="ambitos" element={<ScopesPage />} />
              <Route path="configuracion" element={<SettingsPage />} />
              <Route path="plantillas" element={<TemplatesPage />} />
              <Route path="plantillas/nueva" element={<TemplateEditPage />} />
              <Route path="plantillas/:id" element={<TemplateEditPage />} />
              <Route path="*" element={<HomePage />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </AppStateProvider>
    </PinLock>
  );
}

import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Layout } from './Layout';
import { AppStateProvider } from './state';
import { ToastProvider } from '@/ui/Toast';
import { HomePage } from '@/features/home/HomePage';
import { TransactionsPage } from '@/features/transactions/TransactionsPage';
import { ReportsPage } from '@/features/reports/ReportsPage';
import { MorePage } from '@/features/settings/MorePage';
import { AccountsPage } from '@/features/accounts/AccountsPage';
import { AccountDetailPage } from '@/features/accounts/AccountDetailPage';
import { AccountEditPage } from '@/features/accounts/AccountEditPage';
import { CategoriesPage } from '@/features/settings/CategoriesPage';
import { ScopesPage } from '@/features/settings/ScopesPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { TemplatesPage } from '@/features/templates/TemplatesPage';
import { CardPage } from '@/features/cards/CardPage';
import { TemplateEditPage } from '@/features/templates/TemplateEditPage';

export function App() {
  return (
    <AppStateProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<HomePage />} />
              <Route path="movimientos" element={<TransactionsPage />} />
              <Route path="reportes" element={<ReportsPage />} />
              <Route path="mas" element={<MorePage />} />
              <Route path="cuentas" element={<AccountsPage />} />
              <Route path="cuentas/nueva" element={<AccountEditPage />} />
              <Route path="cuentas/:id" element={<AccountDetailPage />} />
              <Route path="cuentas/:id/editar" element={<AccountEditPage />} />
              <Route path="tarjeta/:id" element={<CardPage />} />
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
  );
}

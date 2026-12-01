import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Layout } from './Layout';
import { AppStateProvider } from './state';
import { HomePage } from '@/features/home/HomePage';
import { TransactionsPage } from '@/features/transactions/TransactionsPage';
import { ReportsPage } from '@/features/reports/ReportsPage';
import { MorePage } from '@/features/settings/MorePage';
import { AccountsPage } from '@/features/accounts/AccountsPage';
import { CategoriesPage } from '@/features/settings/CategoriesPage';
import { TemplatesPage } from '@/features/templates/TemplatesPage';

export function App() {
  return (
    <AppStateProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<HomePage />} />
            <Route path="movimientos" element={<TransactionsPage />} />
            <Route path="reportes" element={<ReportsPage />} />
            <Route path="mas" element={<MorePage />} />
            <Route path="cuentas" element={<AccountsPage />} />
            <Route path="categorias" element={<CategoriesPage />} />
            <Route path="plantillas" element={<TemplatesPage />} />
            <Route path="*" element={<HomePage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AppStateProvider>
  );
}

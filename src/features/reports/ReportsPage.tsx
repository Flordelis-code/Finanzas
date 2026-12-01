import { EmptyState, PageHeader } from '@/ui/Page';

export function ReportsPage() {
  return (
    <>
      <PageHeader title="Reportes" />
      <EmptyState icon="📊" title="Los reportes aparecen cuando haya movimientos" />
    </>
  );
}

import { EmptyState, PageHeader } from '@/ui/Page';

export function TransactionsPage() {
  return (
    <>
      <PageHeader title="Movimientos" />
      <EmptyState icon="🧾" title="Todavía no hay movimientos" hint="Tocá el botón + para cargar el primero." />
    </>
  );
}

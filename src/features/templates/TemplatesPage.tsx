import { EmptyState, PageHeader } from '@/ui/Page';

export function TemplatesPage() {
  return (
    <>
      <PageHeader title="Plantillas" back />
      <EmptyState icon="⚡" title="Sin plantillas todavía" hint="Las plantillas llegan en la fase 4." />
    </>
  );
}

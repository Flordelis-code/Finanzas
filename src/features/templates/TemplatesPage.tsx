import { Link } from 'react-router-dom';
import { useAppState } from '@/app/state';
import { useAccounts, useCategories } from '@/data/hooks';
import { canRegisterDirect, registerTemplate, saveTemplate, useRules, useTemplates } from '@/data/templates';
import { deleteTxs } from '@/data/transactions';
import { formatMoney } from '@/domain/money';
import { describeRule, nextOccurrence } from '@/domain/recurring';
import type { Template } from '@/domain/types';
import { dayLabel, todayISO } from '@/ui/dates';
import { EmptyState, PageHeader } from '@/ui/Page';
import { haptic, useToast } from '@/ui/Toast';
import { Glyph } from '@/ui/glyphs';
import { Pin, PinOff } from 'lucide-react';

export function TemplatesPage() {
  const templates = useTemplates();
  const rules = useRules();
  const accounts = useAccounts({ includeArchived: true });
  const categories = useCategories({ includeArchived: true });
  const { openQuickAdd } = useAppState();
  const toast = useToast();
  const today = todayISO();

  async function quickRegister(t: Template) {
    const tx = await registerTemplate(t, today);
    if (!tx) return openQuickAdd({ type: t.type === 'adjustment' ? 'expense' : t.type, templateId: t.id });
    haptic(20);
    toast(`${t.name} · ${formatMoney(tx.amount, tx.currency)}`, { label: 'Deshacer', onClick: () => void deleteTxs([tx.id]) });
  }

  return (
    <>
      <PageHeader
        title="Plantillas"
        back
        right={
          <Link to="/plantillas/nueva" className="flex min-h-11 items-center px-2 text-sm text-brand">
            + Nueva
          </Link>
        }
      />
      {templates.length === 0 ? (
        <EmptyState
          icon="zap"
          title="Sin plantillas todavía"
          hint="Creá una para lo que cargás seguido (nafta, alquiler, ecografía). También podés crearla desde un movimiento."
        />
      ) : (
        <ul className="space-y-2 px-4">
          {templates.map((t) => {
            const rule = rules.find((r) => r.template_id === t.id && r.active);
            const next = rule ? nextOccurrence(rule, today) : null;
            const cat = categories.find((c) => c.id === t.category_id);
            const acc = accounts.find((a) => a.id === t.account_id);
            return (
              <li key={t.id} className="flex items-center gap-2 rounded-2xl border border-app bg-surface p-2 pl-3">
                <Link to={`/plantillas/${t.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-1">
                  <Glyph icon={t.icon} size={44} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{t.name}</span>
                    <span className="block truncate text-xs text-muted">
                      {t.amount ? formatMoney(t.amount, t.currency) : 'Monto a completar'}
                      {cat ? ` · ${cat.name}` : ''}
                      {acc ? ` · ${acc.name}` : ''}
                    </span>
                    {rule && (
                      <span className="block truncate text-xs text-brand">
                        {describeRule(rule)} · {rule.mode === 'auto' ? 'automático' : 'a confirmar'}
                        {next ? ` · próxima: ${dayLabel(next, today)}` : ''}
                      </span>
                    )}
                  </span>
                </Link>
                <button
                  type="button"
                  aria-label={t.pinned ? 'Quitar de Inicio' : 'Fijar en Inicio'}
                  onClick={() => void saveTemplate({ ...t, pinned: !t.pinned })}
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${t.pinned ? 'text-brand' : 'text-muted opacity-50'}`}
                >
                  {t.pinned ? <Pin size={20} fill="currentColor" /> : <PinOff size={20} />}
                </button>
                <button
                  type="button"
                  onClick={() => void (canRegisterDirect(t) ? quickRegister(t) : openQuickAdd({ type: t.type === 'adjustment' ? 'expense' : t.type, templateId: t.id }))}
                  className="min-h-11 shrink-0 rounded-xl bg-brand px-3 text-sm font-medium text-white"
                >
                  {canRegisterDirect(t) ? 'Registrar' : 'Usar'}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="px-6 py-4 text-center text-xs text-muted">
        Las fijadas (con el pin) aparecen en Inicio: un toque abre la carga ya completada; mantener apretado registra directo si tiene
        monto.
      </p>
    </>
  );
}

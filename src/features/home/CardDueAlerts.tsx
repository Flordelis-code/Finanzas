import { Link } from 'react-router-dom';
import { useCardStatements } from '@/data/cards';
import { useAccounts } from '@/data/hooks';
import type { Account } from '@/domain/types';
import { dayLabel, todayISO } from '@/ui/dates';
import { Money } from '@/ui/Money';
import { Glyph } from '@/ui/glyphs';

/** Próximo vencimiento de cada tarjeta con su monto (resumen cerrado sin pagar, o el abierto). */
export function CardDueAlerts() {
  const cards = useAccounts().filter((a) => a.type === 'credit_card');
  return (
    <>
      {cards.map((c) => (
        <CardDue key={c.id} card={c} />
      ))}
    </>
  );
}

function CardDue({ card }: { card: Account }) {
  const today = todayISO();
  const data = useCardStatements(card, today);
  if (!data) return null;
  const has = (t: { ARS: number; USD: number }) => t.ARS > 0 || t.USD > 0;
  const closed = data.list.filter((s) => s.period < data.current && !s.paid && has(s.total));
  const target = closed[closed.length - 1] ?? data.list.find((s) => s.period === data.current);
  if (!target || !has(target.total) || target.paid) return null;
  const isClosed = target.period < data.current;
  // Si ya pagaste una parte, se muestra lo que falta.
  const amount = target.status === 'partial' ? target.remaining : target.total;
  const overdue = isClosed && target.due_date < today;
  return (
    <Link
      to={`/tarjeta/${card.id}`}
      className={`flex items-center gap-3 rounded-2xl border bg-surface p-3 ${overdue ? 'border-rose-500/60' : isClosed ? 'border-amber-500/50' : 'border-app'}`}
    >
      <Glyph icon={card.icon} color={card.color} size={40} />
      <span className="min-w-0 flex-1 text-sm">
        <span className="block font-medium">{card.name}</span>
        <span className="block text-xs text-muted">
          {isClosed
            ? `${overdue ? 'Venció' : 'Vence'} ${dayLabel(target.due_date, today).toLowerCase()}`
            : `Resumen abierto · cierra ${dayLabel(target.close_date, today).toLowerCase()}`}
        </span>
      </span>
      <span className="text-right">
        {(amount.ARS !== 0 || amount.USD === 0) && <Money cents={amount.ARS} currency="ARS" className="block font-semibold" />}
        {amount.USD > 0 && <Money cents={amount.USD} currency="USD" className="block text-xs" />}
        {target.status === 'partial' && <span className="block text-[10px] text-amber-400">falta pagar</span>}
      </span>
    </Link>
  );
}

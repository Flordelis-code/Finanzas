import { format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import { shiftDate } from '@/domain/suggest';

/** Fecha local de hoy 'YYYY-MM-DD' (no UTC: a las 22 hs en Argentina sigue siendo hoy). */
export function todayISO(now: Date = new Date()): string {
  return format(now, 'yyyy-MM-dd');
}

export function dayLabel(date: string, today = todayISO()): string {
  if (date === today) return 'Hoy';
  if (date === shiftDate(today, -1)) return 'Ayer';
  if (date === shiftDate(today, -2)) return 'Anteayer';
  const d = parseISO(date);
  const sameYear = date.slice(0, 4) === today.slice(0, 4);
  return format(d, sameYear ? "EEEE d 'de' MMMM" : "d 'de' MMMM yyyy", { locale: es }).replace(/^./, (c) => c.toUpperCase());
}

export function shortDate(date: string): string {
  return format(parseISO(date), 'd MMM', { locale: es });
}

export function monthLabel(ym: string): string {
  const s = format(parseISO(`${ym}-01`), 'MMMM yyyy', { locale: es });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function monthRange(ym: string): { from: string; to: string } {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${ym}-01`, to: `${ym}-${String(last).padStart(2, '0')}` };
}

export function addMonths(ym: string, n: number): string {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

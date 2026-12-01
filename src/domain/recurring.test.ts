import { describe, expect, it } from 'vitest';
import { describeRule, dueOccurrences, nextOccurrence, occurrencesBetween } from './recurring';
import type { RecurringRule } from './types';

const rule = (p: Partial<RecurringRule>): RecurringRule => ({
  id: 'r1',
  user_id: null,
  created_at: '',
  updated_at: '',
  deleted_at: null,
  template_id: 't1',
  frequency: 'monthly',
  day: 10,
  month: null,
  mode: 'auto',
  start_date: '2026-01-01',
  end_date: null,
  last_generated_date: null,
  skipped_dates: [],
  active: true,
  ...p,
});

describe('ocurrencias de recurrentes', () => {
  it('mensual en el día X', () => {
    expect(occurrencesBetween(rule({ day: 10 }), '2026-01-01', '2026-04-15')).toEqual([
      '2026-01-10',
      '2026-02-10',
      '2026-03-10',
      '2026-04-10',
    ]);
  });
  it('día 31 en meses cortos cae el último día', () => {
    expect(occurrencesBetween(rule({ day: 31 }), '2026-01-01', '2026-04-30')).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
    ]);
    expect(occurrencesBetween(rule({ day: 30, start_date: '2028-01-01' }), '2028-02-01', '2028-02-29')).toEqual(['2028-02-29']);
  });
  it('semanal (1 = lunes)', () => {
    // 2026-12-01 es martes
    expect(occurrencesBetween(rule({ frequency: 'weekly', day: 1 }), '2026-12-01', '2026-12-21')).toEqual([
      '2026-12-07',
      '2026-12-14',
      '2026-12-21',
    ]);
    expect(occurrencesBetween(rule({ frequency: 'weekly', day: 2 }), '2026-12-01', '2026-12-08')).toEqual(['2026-12-01', '2026-12-08']);
  });
  it('anual', () => {
    expect(occurrencesBetween(rule({ frequency: 'yearly', day: 15, month: 3 }), '2026-01-01', '2028-12-31')).toEqual([
      '2026-03-15',
      '2027-03-15',
      '2028-03-15',
    ]);
  });
  it('respeta inicio y fin de la regla', () => {
    const r = rule({ day: 5, start_date: '2026-02-06', end_date: '2026-05-05' });
    expect(occurrencesBetween(r, '2026-01-01', '2026-12-31')).toEqual(['2026-03-05', '2026-04-05', '2026-05-05']);
  });
  it('próxima ocurrencia', () => {
    expect(nextOccurrence(rule({ day: 10 }), '2026-12-11')).toBe('2027-01-10');
    expect(nextOccurrence(rule({ day: 10 }), '2026-12-10')).toBe('2026-12-10');
  });
});

describe('ocurrencias vencidas', () => {
  it('una mensual aparece en su fecha (no antes)', () => {
    const r = rule({ day: 10, start_date: '2026-12-01' });
    expect(dueOccurrences(r, '2026-12-09', new Set())).toEqual([]);
    expect(dueOccurrences(r, '2026-12-10', new Set())).toEqual(['2026-12-10']);
  });
  it('se pone al día si la app no se abrió en meses', () => {
    const r = rule({ day: 1, start_date: '2026-09-01' });
    expect(dueOccurrences(r, '2026-12-01', new Set())).toEqual(['2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01']);
  });
  it('no repite las ya registradas ni las omitidas', () => {
    const r = rule({ day: 1, start_date: '2026-10-01', skipped_dates: ['2026-11-01'] });
    expect(dueOccurrences(r, '2026-12-01', new Set(['2026-10-01']))).toEqual(['2026-12-01']);
  });
  it('reglas inactivas o borradas no generan nada', () => {
    expect(dueOccurrences(rule({ active: false }), '2026-12-31', new Set())).toEqual([]);
    expect(dueOccurrences(rule({ deleted_at: 'x' }), '2026-12-31', new Set())).toEqual([]);
  });
  it('descripción legible', () => {
    expect(describeRule(rule({ day: 10 }))).toBe('Todos los meses, el día 10');
    expect(describeRule(rule({ frequency: 'weekly', day: 5 }))).toBe('Todos los viernes');
  });
});

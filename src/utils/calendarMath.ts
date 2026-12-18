import type { Meeting } from '../types/sales';

export const AVAILABLE_YEARS = [2026, 2027, 2028, 2029, 2030] as const;

export const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

export const MONTH_SHORT_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
] as const;

export const WEEKDAY_NAMES_PT = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
] as const;

export const WEEKDAY_SHORT_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getDaysInMonth(year: number, monthIndex0: number): number {
  const baseDays = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (monthIndex0 === 1 && isLeapYear(year)) return 29;
  return baseDays[monthIndex0] ?? 30;
}

export function toISODate(year: number, monthIndex0: number, day: number): string {
  const mm = String(monthIndex0 + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

export function parseISODate(isoDate: string): { year: number; monthIndex0: number; day: number } {
  const [yStr, mStr, dStr] = isoDate.split('-');
  return {
    year: Number(yStr),
    monthIndex0: Number(mStr) - 1,
    day: Number(dStr),
  };
}

/**
 * Returns 0 (Domingo) through 6 (Sábado) using pure UTC date math so timezone shifts never distort weekday alignment.
 */
export function getWeekdayIndex(year: number, monthIndex0: number, day: number): number {
  return new Date(Date.UTC(year, monthIndex0, day)).getUTCDay();
}

export function getWeekdayNameFromISO(isoDate: string): string {
  const { year, monthIndex0, day } = parseISODate(isoDate);
  return WEEKDAY_NAMES_PT[getWeekdayIndex(year, monthIndex0, day)] ?? '';
}

export function formatLongDatePT(isoDate: string): string {
  const { year, monthIndex0, day } = parseISODate(isoDate);
  const weekday = WEEKDAY_NAMES_PT[getWeekdayIndex(year, monthIndex0, day)];
  const monthName = MONTH_NAMES_PT[monthIndex0];
  return `${weekday}, ${day} de ${monthName.toLowerCase()} de ${year}`;
}

export interface CalendarCell {
  isoDate: string;
  year: number;
  monthIndex0: number;
  day: number;
  weekdayIndex: number;
  weekdayName: string;
  isCurrentMonth: boolean;
}

/**
 * Builds a complete 6-row (42 cells) or 5-row (35 cells) Gregorian calendar grid starting on Domingo.
 */
export function getMonthGrid(year: number, monthIndex0: number): CalendarCell[] {
  const firstWeekday = getWeekdayIndex(year, monthIndex0, 1);
  const daysInMonth = getDaysInMonth(year, monthIndex0);
  const prevMonthIndex0 = monthIndex0 === 0 ? 11 : monthIndex0 - 1;
  const prevYear = monthIndex0 === 0 ? year - 1 : year;
  const daysInPrevMonth = getDaysInMonth(prevYear, prevMonthIndex0);

  const cells: CalendarCell[] = [];

  for (let i = firstWeekday - 1; i >= 0; i--) {
    const day = daysInPrevMonth - i;
    const weekdayIndex = getWeekdayIndex(prevYear, prevMonthIndex0, day);
    cells.push({
      isoDate: toISODate(prevYear, prevMonthIndex0, day),
      year: prevYear,
      monthIndex0: prevMonthIndex0,
      day,
      weekdayIndex,
      weekdayName: WEEKDAY_NAMES_PT[weekdayIndex],
      isCurrentMonth: false,
    });
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const weekdayIndex = getWeekdayIndex(year, monthIndex0, day);
    cells.push({
      isoDate: toISODate(year, monthIndex0, day),
      year,
      monthIndex0,
      day,
      weekdayIndex,
      weekdayName: WEEKDAY_NAMES_PT[weekdayIndex],
      isCurrentMonth: true,
    });
  }

  const totalCells = cells.length <= 35 ? 35 : 42;
  const nextMonthIndex0 = monthIndex0 === 11 ? 0 : monthIndex0 + 1;
  const nextYear = monthIndex0 === 11 ? year + 1 : year;
  let nextDay = 1;
  while (cells.length < totalCells) {
    const weekdayIndex = getWeekdayIndex(nextYear, nextMonthIndex0, nextDay);
    cells.push({
      isoDate: toISODate(nextYear, nextMonthIndex0, nextDay),
      year: nextYear,
      monthIndex0: nextMonthIndex0,
      day: nextDay,
      weekdayIndex,
      weekdayName: WEEKDAY_NAMES_PT[weekdayIndex],
      isCurrentMonth: false,
    });
    nextDay++;
  }

  return cells;
}

export function addDaysISO(isoDate: string, deltaDays: number): string {
  const { year, monthIndex0, day } = parseISODate(isoDate);
  const dt = new Date(Date.UTC(year, monthIndex0, day + deltaDays));
  return toISODate(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
}

export function getWeekDaysFromISO(anchorIsoDate: string): CalendarCell[] {
  const { year, monthIndex0, day } = parseISODate(anchorIsoDate);
  const weekday = getWeekdayIndex(year, monthIndex0, day);
  const sundayIso = addDaysISO(anchorIsoDate, -weekday);
  const result: CalendarCell[] = [];
  for (let i = 0; i < 7; i++) {
    const iso = addDaysISO(sundayIso, i);
    const parsed = parseISODate(iso);
    const w = getWeekdayIndex(parsed.year, parsed.monthIndex0, parsed.day);
    result.push({
      isoDate: iso,
      year: parsed.year,
      monthIndex0: parsed.monthIndex0,
      day: parsed.day,
      weekdayIndex: w,
      weekdayName: WEEKDAY_NAMES_PT[w],
      isCurrentMonth: parsed.monthIndex0 === monthIndex0,
    });
  }
  return result;
}

export function timeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return -1;
  return h * 60 + m;
}

export function isValidTimeRange(startTime: string, endTime: string): boolean {
  const s = timeToMinutes(startTime);
  const e = timeToMinutes(endTime);
  return s >= 0 && e > s && e <= 24 * 60;
}

/**
 * Checks whether a candidate meeting slot conflicts with any active meeting on the same date.
 * Cancelled and no-show meetings do not block slots. Adjacent slots (e.g. 14:00-15:00 and 15:00-16:00) do not conflict.
 */
export function findTimeConflict(
  meetings: Meeting[],
  candidate: { id?: string; date: string; startTime: string; endTime: string }
): Meeting | null {
  const candStart = timeToMinutes(candidate.startTime);
  const candEnd = timeToMinutes(candidate.endTime);
  if (candStart < 0 || candEnd <= candStart) return null;

  for (const m of meetings) {
    if (candidate.id && m.id === candidate.id) continue;
    if (m.date !== candidate.date) continue;
    if (m.status === 'cancelada' || m.status === 'nao_compareceu') continue;
    const mStart = timeToMinutes(m.startTime);
    const mEnd = timeToMinutes(m.endTime);
    if (candStart < mEnd && mStart < candEnd) {
      return m;
    }
  }
  return null;
}

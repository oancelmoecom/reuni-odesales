import type {
  ChartDataPoint,
  ChartGranularity,
  DashboardMetrics,
  FinancialMovement,
  Meeting,
  PeriodFilter,
  WorkspaceData,
} from '../types/sales';
import {
  MONTH_SHORT_PT,
  addDaysISO,
  getDaysInMonth,
  getWeekdayIndex,
  parseISODate,
  toISODate,
} from './calendarMath';
import { formatDateBR } from './formatters';

export function isClosedSale(m: Meeting): boolean {
  return (
    (m.saleOutcome === 'realizada_previsto' || m.saleOutcome === 'realizada_diferente') &&
    m.realizedValue !== null
  );
}

export function isPendingSale(m: Meeting): boolean {
  return (
    m.saleOutcome === 'pendente' &&
    m.status !== 'cancelada' &&
    m.status !== 'nao_compareceu'
  );
}

export function isCashInflow(type: FinancialMovement['type']): boolean {
  return type === 'entrada' || type === 'venda' || type === 'recebimento';
}

export function isCashOutflow(type: FinancialMovement['type']): boolean {
  return type === 'saida' || type === 'despesa';
}

export function getPeriodBounds(
  filter: PeriodFilter,
  referenceDateISO: string
): { startDate: string; endDate: string } {
  const { year, monthIndex0 } = parseISODate(referenceDateISO);
  switch (filter.preset) {
    case 'hoje':
      return { startDate: referenceDateISO, endDate: referenceDateISO };
    case 'semana': {
      const parsed = parseISODate(referenceDateISO);
      const weekday = getWeekdayIndex(parsed.year, parsed.monthIndex0, parsed.day);
      const start = addDaysISO(referenceDateISO, -weekday);
      const end = addDaysISO(start, 6);
      return { startDate: start, endDate: end };
    }
    case 'mes': {
      const lastDay = getDaysInMonth(year, monthIndex0);
      return {
        startDate: toISODate(year, monthIndex0, 1),
        endDate: toISODate(year, monthIndex0, lastDay),
      };
    }
    case 'ano': {
      const targetYear = filter.selectedYear ?? year;
      return {
        startDate: `${targetYear}-01-01`,
        endDate: `${targetYear}-12-31`,
      };
    }
    case 'personalizado': {
      const s = filter.startDate && /^\d{4}-\d{2}-\d{2}$/.test(filter.startDate)
        ? filter.startDate
        : `${year}-01-01`;
      const e = filter.endDate && /^\d{4}-\d{2}-\d{2}$/.test(filter.endDate)
        ? filter.endDate
        : `${year}-12-31`;
      return s <= e ? { startDate: s, endDate: e } : { startDate: e, endDate: s };
    }
  }
}

export function isDateInRange(isoDate: string, startDate: string, endDate: string): boolean {
  return isoDate >= startDate && isoDate <= endDate;
}

/**
 * Computes all Dashboard KPIs cleanly separating predicted sales from confirmed cash.
 */
export function computeDashboardMetrics(
  workspace: WorkspaceData,
  filter: PeriodFilter,
  referenceDateISO: string
): DashboardMetrics {
  const { year, monthIndex0 } = parseISODate(referenceDateISO);
  const currentMonthPrefix = `${year}-${String(monthIndex0 + 1).padStart(2, '0')}`;
  const currentYearPrefix = `${year}-`;
  const bounds = getPeriodBounds(filter, referenceDateISO);

  // Deduplicate by saleId just in case imported/edited records ever share a key
  const seenMonthSales = new Set<string>();
  let monthlyRevenue = 0;
  const seenYearSales = new Set<string>();
  let annualRevenue = 0;

  for (const m of workspace.meetings) {
    if (!isClosedSale(m)) continue;
    const key = m.saleId ?? m.id;
    const val = m.realizedValue ?? 0;
    if (m.date.startsWith(currentMonthPrefix) && !seenMonthSales.has(key)) {
      seenMonthSales.add(key);
      monthlyRevenue += val;
    }
    if (m.date.startsWith(currentYearPrefix) && !seenYearSales.has(key)) {
      seenYearSales.add(key);
      annualRevenue += val;
    }
  }

  // Also include standalone manual 'venda' movements that aren't linked to a meeting
  for (const mov of workspace.movements) {
    if (mov.type === 'venda' && !mov.linkedMeetingId) {
      if (mov.date.startsWith(currentMonthPrefix)) monthlyRevenue += mov.amount;
      if (mov.date.startsWith(currentYearPrefix)) annualRevenue += mov.amount;
    }
  }

  const periodMeetings = workspace.meetings.filter((m) =>
    isDateInRange(m.date, bounds.startDate, bounds.endDate)
  );
  const periodMovements = workspace.movements.filter((mov) =>
    isDateInRange(mov.date, bounds.startDate, bounds.endDate)
  );

  const seenPeriodSales = new Set<string>();
  let closedSalesCount = 0;
  let periodRealizedRevenue = 0;
  let confirmedSalesCount = 0;
  let confirmedSalesTotal = 0;
  let pendingSalesCount = 0;
  let pendingSalesValue = 0;
  let scheduledMeetingsCount = 0;
  let totalPredictedInPeriod = 0;

  for (const m of periodMeetings) {
    if (m.status !== 'cancelada' && m.status !== 'nao_compareceu') {
      scheduledMeetingsCount += 1;
      if (m.saleOutcome !== 'nao_realizada') {
        totalPredictedInPeriod += m.predictedValue;
      }
    }

    if (isClosedSale(m)) {
      const key = m.saleId ?? m.id;
      if (!seenPeriodSales.has(key)) {
        seenPeriodSales.add(key);
        const val = m.realizedValue ?? 0;
        closedSalesCount += 1;
        confirmedSalesCount += 1;
        confirmedSalesTotal += val;
        periodRealizedRevenue += val;
      }
    } else if (isPendingSale(m)) {
      pendingSalesCount += 1;
      pendingSalesValue += m.predictedValue;
    }
  }

  // Include standalone manual 'venda' movements in period totals
  for (const mov of periodMovements) {
    if (mov.type === 'venda' && !mov.linkedMeetingId) {
      closedSalesCount += 1;
      confirmedSalesCount += 1;
      confirmedSalesTotal += mov.amount;
      periodRealizedRevenue += mov.amount;
    }
  }

  let cashInflows = 0;
  let cashOutflows = 0;
  let pendingFinancialMovements = 0;

  for (const mov of periodMovements) {
    if (isCashInflow(mov.type)) {
      cashInflows += mov.amount;
    } else if (isCashOutflow(mov.type)) {
      cashOutflows += mov.amount;
    } else if (mov.type === 'pendente') {
      pendingFinancialMovements += mov.amount;
    }
  }

  const totalExpenses = cashOutflows;
  const netBalance = cashInflows - cashOutflows;
  const totalPredictedToReceive = pendingSalesValue + pendingFinancialMovements;
  const predictedVsRealizedDiff = periodRealizedRevenue - totalPredictedInPeriod;
  const averageTicket = closedSalesCount > 0 ? periodRealizedRevenue / closedSalesCount : 0;

  return {
    monthlyRevenue,
    annualRevenue,
    periodRealizedRevenue,
    closedSalesCount,
    scheduledMeetingsCount,
    confirmedSalesCount,
    confirmedSalesTotal,
    pendingSalesCount,
    pendingSalesValue,
    totalPredictedToReceive,
    predictedVsRealizedDiff,
    averageTicket,
    totalExpenses,
    netBalance,
    cashInflows,
    cashOutflows,
    pendingFinancialMovements,
  };
}

/**
 * Generates interactive chart points across daily, weekly, monthly, or yearly granularities.
 * Days/periods with zero sales explicitly appear as 0 so the line rises and falls accurately.
 */
export function buildRevenueSeries(
  workspace: WorkspaceData,
  granularity: ChartGranularity,
  referenceDateISO: string
): ChartDataPoint[] {
  const { year, monthIndex0 } = parseISODate(referenceDateISO);

  const accumulateBucket = (
    key: string,
    label: string,
    fullLabel: string,
    matchDate: (iso: string) => boolean
  ): ChartDataPoint => {
    let predicted = 0;
    let realized = 0;
    let expenses = 0;
    let inflows = 0;
    let salesCount = 0;
    const seenSales = new Set<string>();

    for (const m of workspace.meetings) {
      if (!matchDate(m.date)) continue;
      if (m.status !== 'cancelada' && m.status !== 'nao_compareceu' && m.saleOutcome !== 'nao_realizada') {
        predicted += m.predictedValue;
      }
      if (isClosedSale(m)) {
        const sKey = m.saleId ?? m.id;
        if (!seenSales.has(sKey)) {
          seenSales.add(sKey);
          realized += m.realizedValue ?? 0;
          salesCount += 1;
        }
      }
    }

    for (const mov of workspace.movements) {
      if (!matchDate(mov.date)) continue;
      if (mov.type === 'venda' && !mov.linkedMeetingId) {
        realized += mov.amount;
        salesCount += 1;
      }
      if (isCashInflow(mov.type)) {
        inflows += mov.amount;
      } else if (isCashOutflow(mov.type)) {
        expenses += mov.amount;
      }
    }

    const difference = realized - predicted;
    const netResult = inflows - expenses;

    return {
      key,
      label,
      fullLabel,
      predicted,
      realized,
      expenses,
      difference,
      netResult,
      salesCount,
    };
  };

  if (granularity === 'diario') {
    const daysCount = getDaysInMonth(year, monthIndex0);
    const points: ChartDataPoint[] = [];
    for (let d = 1; d <= daysCount; d++) {
      const iso = toISODate(year, monthIndex0, d);
      points.push(
        accumulateBucket(
          iso,
          String(d).padStart(2, '0'),
          formatDateBR(iso),
          (dateStr) => dateStr === iso
        )
      );
    }
    return points;
  }

  if (granularity === 'semanal') {
    // 12 rolling weeks ending in referenceDateISO's week
    const parsed = parseISODate(referenceDateISO);
    const wDay = getWeekdayIndex(parsed.year, parsed.monthIndex0, parsed.day);
    const currentWeekStart = addDaysISO(referenceDateISO, -wDay);
    const points: ChartDataPoint[] = [];
    for (let i = 11; i >= 0; i--) {
      const start = addDaysISO(currentWeekStart, -i * 7);
      const end = addDaysISO(start, 6);
      const sParsed = parseISODate(start);
      const label = `${String(sParsed.day).padStart(2, '0')}/${String(sParsed.monthIndex0 + 1).padStart(2, '0')}`;
      points.push(
        accumulateBucket(
          start,
          label,
          `${formatDateBR(start)} – ${formatDateBR(end)}`,
          (dateStr) => dateStr >= start && dateStr <= end
        )
      );
    }
    return points;
  }

  if (granularity === 'mensal') {
    const points: ChartDataPoint[] = [];
    for (let m = 0; m < 12; m++) {
      const prefix = `${year}-${String(m + 1).padStart(2, '0')}`;
      points.push(
        accumulateBucket(
          prefix,
          MONTH_SHORT_PT[m],
          `${MONTH_SHORT_PT[m]} ${year}`,
          (dateStr) => dateStr.startsWith(prefix)
        )
      );
    }
    return points;
  }

  // anual (2026–2030)
  const years = [2026, 2027, 2028, 2029, 2030];
  return years.map((yr) => {
    const prefix = `${yr}-`;
    return accumulateBucket(
      String(yr),
      String(yr),
      `Ano ${yr}`,
      (dateStr) => dateStr.startsWith(prefix)
    );
  });
}

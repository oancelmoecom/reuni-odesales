import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getDaysInMonth,
  getMonthGrid,
  getWeekdayNameFromISO,
  isLeapYear,
  findTimeConflict,
} from './calendarMath';
import {
  cancelMeeting,
  confirmMeetingSale,
  createEmptyWorkspace,
  deleteProductOffer,
  markMeetingSaleNotClosed,
  upsertFinancialMovement,
  upsertMeeting,
  upsertProductOffer,
} from './salesEngine';
import { buildRevenueSeries, computeDashboardMetrics } from './analyticsEngine';
import { generateICS, parseICS } from './icsUtils';

test('calendar math handles 2026-2030 leap years and exact weekdays', () => {
  assert.equal(isLeapYear(2026), false);
  assert.equal(isLeapYear(2028), true);
  assert.equal(getDaysInMonth(2026, 1), 28);
  assert.equal(getDaysInMonth(2028, 1), 29);

  // Prompt example: 20 de dezembro de 2026 = domingo, 21 de dezembro de 2026 = segunda-feira
  assert.equal(getWeekdayNameFromISO('2026-12-20'), 'Domingo');
  assert.equal(getWeekdayNameFromISO('2026-12-21'), 'Segunda-feira');

  const decGrid = getMonthGrid(2026, 11);
  const dec20 = decGrid.find((c) => c.isoDate === '2026-12-20');
  assert.ok(dec20);
  assert.equal(dec20.weekdayIndex, 0);
  assert.equal(dec20.weekdayName, 'Domingo');
});

test('meeting scheduling detects time conflicts and allows multiple non-overlapping clients on same day', () => {
  let ws = createEmptyWorkspace();
  const r1 = upsertMeeting(ws, {
    clientName: 'João',
    clientPhone: '11999990001',
    date: '2026-12-20',
    startTime: '14:00',
    endTime: '15:00',
    productOrService: 'Consultoria',
    predictedValue: 497,
    notes: '',
    status: 'agendada',
  });
  assert.ok(r1.meeting);
  ws = r1.workspace;

  // Overlapping slot 14:30-15:30 must conflict
  const conflictAttempt = upsertMeeting(ws, {
    clientName: 'Maria',
    clientPhone: '11999990002',
    date: '2026-12-20',
    startTime: '14:30',
    endTime: '15:30',
    productOrService: 'Mentoria',
    predictedValue: 1000,
    notes: '',
    status: 'agendada',
  });
  assert.ok(conflictAttempt.error);
  assert.ok(conflictAttempt.conflict);
  assert.equal(ws.meetings.length, 1);

  // Back-to-back slot 15:00-16:00 must succeed
  const r2 = upsertMeeting(ws, {
    clientName: 'Maria',
    clientPhone: '11999990002',
    date: '2026-12-20',
    startTime: '15:00',
    endTime: '16:00',
    productOrService: 'Mentoria',
    predictedValue: 1000,
    notes: '',
    status: 'confirmada',
  });
  assert.ok(r2.meeting);
  assert.equal(r2.error, undefined);
  ws = r2.workspace;
  assert.equal(ws.meetings.length, 2);

  // Cancelled meeting does not block slot
  const cancelledConflict = findTimeConflict(
    [{ ...ws.meetings[0], status: 'cancelada' }],
    { date: '2026-12-20', startTime: '14:15', endTime: '14:45' }
  );
  assert.equal(cancelledConflict, null);
});

test('sales confirmation handles different value, prevents double counting, and updates KPIs', () => {
  let ws = createEmptyWorkspace();

  // Initial empty state is strictly zeroed
  const emptyMetrics = computeDashboardMetrics(ws, { preset: 'mes' }, '2026-12-20');
  assert.equal(emptyMetrics.monthlyRevenue, 0);
  assert.equal(emptyMetrics.annualRevenue, 0);
  assert.equal(emptyMetrics.scheduledMeetingsCount, 0);

  // Schedule João R$ 497
  const m1Res = upsertMeeting(ws, {
    clientName: 'João',
    clientPhone: '11999990001',
    date: '2026-12-20',
    startTime: '14:00',
    endTime: '15:00',
    productOrService: 'Plano Pro',
    predictedValue: 497,
    notes: '',
    status: 'agendada',
  });
  ws = m1Res.workspace;
  const m1Id = m1Res.meeting!.id;

  // Confirm sale with DIFFERENT value R$ 97 (original R$ 497 must remain recorded)
  ws = confirmMeetingSale(ws, { meetingId: m1Id, finalValue: 97 });
  const confirmed = ws.meetings.find((m) => m.id === m1Id)!;
  assert.equal(confirmed.predictedValue, 497);
  assert.equal(confirmed.realizedValue, 97);
  assert.equal(confirmed.saleOutcome, 'realizada_diferente');
  assert.equal(ws.movements.filter((mov) => mov.linkedMeetingId === m1Id).length, 1);

  // Re-confirming / editing final value must NOT double-count
  ws = confirmMeetingSale(ws, { meetingId: m1Id, finalValue: 197 });
  assert.equal(ws.movements.filter((mov) => mov.linkedMeetingId === m1Id).length, 1);
  let metrics = computeDashboardMetrics(ws, { preset: 'mes' }, '2026-12-20');
  assert.equal(metrics.monthlyRevenue, 197);
  assert.equal(metrics.closedSalesCount, 1);
  assert.equal(metrics.averageTicket, 197);
  assert.equal(metrics.predictedVsRealizedDiff, 197 - 497);

  // Schedule second meeting and mark as NOT closed -> predicted value must NOT count as realized
  const m2Res = upsertMeeting(ws, {
    clientName: 'Carlos',
    clientPhone: '11988887777',
    date: '2026-12-21',
    startTime: '10:00',
    endTime: '11:00',
    productOrService: 'Consultoria',
    predictedValue: 800,
    notes: '',
    status: 'agendada',
  });
  ws = m2Res.workspace;
  ws = markMeetingSaleNotClosed(ws, {
    meetingId: m2Res.meeting!.id,
    reason: 'Sem orçamento no momento',
  });

  // Add expense R$ 40
  ws = upsertFinancialMovement(ws, {
    description: 'Anúncios Meta',
    amount: 40,
    date: '2026-12-20',
    category: 'Marketing',
    type: 'despesa',
  });

  metrics = computeDashboardMetrics(ws, { preset: 'mes' }, '2026-12-20');
  assert.equal(metrics.monthlyRevenue, 197);
  assert.equal(metrics.totalExpenses, 40);
  assert.equal(metrics.netBalance, 157);
  assert.equal(metrics.pendingSalesCount, 0);

  // Daily series shows R$ 197 on Dec 20 and R$ 0 on Dec 21
  const daily = buildRevenueSeries(ws, 'diario', '2026-12-20');
  const day20 = daily.find((d) => d.key === '2026-12-20')!;
  const day21 = daily.find((d) => d.key === '2026-12-21')!;
  assert.equal(day20.realized, 197);
  assert.equal(day20.expenses, 40);
  assert.equal(day21.realized, 0);
});

test('ICS export and import roundtrips meeting details cleanly', () => {
  let ws = createEmptyWorkspace();
  const res = upsertMeeting(ws, {
    clientName: 'Ana Paula',
    clientPhone: '11977776666',
    date: '2026-12-20',
    startTime: '09:30',
    endTime: '10:30',
    productOrService: 'Mentoria VIP',
    predictedValue: 1497,
    notes: 'Reunião inicial',
    status: 'confirmada',
  });
  ws = res.workspace;

  const ics = generateICS(ws.meetings);
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('America/Sao_Paulo'));
  assert.ok(ics.includes('Ana Paula'));

  const parsed = parseICS(ics);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].date, '2026-12-20');
  assert.equal(parsed[0].startTime, '09:30');
  assert.equal(parsed[0].endTime, '10:30');
});

test('yearly period filter isolates net revenue per selected year 2026-2030', () => {
  let ws = createEmptyWorkspace();
  assert.equal(ws.settings.defaultAgendaView, 'mensal');
  assert.equal(ws.settings.defaultMeetingDurationMin, 60);

  const m2026 = upsertMeeting(ws, {
    clientName: 'Cliente 2026',
    clientPhone: '',
    date: '2026-06-15',
    startTime: '10:00',
    endTime: '11:00',
    productOrService: 'Plano A',
    predictedValue: 1000,
    notes: '',
    status: 'agendada',
  });
  ws = confirmMeetingSale(m2026.workspace, { meetingId: m2026.meeting!.id, finalValue: 1000 });

  const m2027 = upsertMeeting(ws, {
    clientName: 'Cliente 2027',
    clientPhone: '',
    date: '2027-03-10',
    startTime: '14:00',
    endTime: '15:00',
    productOrService: 'Plano B',
    predictedValue: 2500,
    notes: '',
    status: 'agendada',
  });
  ws = confirmMeetingSale(m2027.workspace, { meetingId: m2027.meeting!.id, finalValue: 2500 });

  const metrics2026 = computeDashboardMetrics(ws, { preset: 'ano', selectedYear: 2026 }, '2026-12-18');
  const metrics2027 = computeDashboardMetrics(ws, { preset: 'ano', selectedYear: 2027 }, '2026-12-18');
  const metrics2028 = computeDashboardMetrics(ws, { preset: 'ano', selectedYear: 2028 }, '2026-12-18');

  assert.equal(metrics2026.periodRealizedRevenue, 1000);
  assert.equal(metrics2027.periodRealizedRevenue, 2500);
  assert.equal(metrics2028.periodRealizedRevenue, 0);
});

test('product catalog auto-saves on scheduling, supports quick creation, and cancelMeeting frees slot', () => {
  let ws = createEmptyWorkspace();
  ws = upsertProductOffer(ws, { name: 'Curso Vendas Elite', defaultPrice: 997 });
  assert.equal(ws.products?.length, 1);

  // Schedule without explicit endTime or status -> defaults to agendada + 60m duration
  const res = upsertMeeting(ws, {
    clientName: 'Rafael Costa',
    clientPhone: '11999991111',
    date: '2026-12-22',
    startTime: '14:00',
    productOrService: 'Treinamento VIP',
    predictedValue: 1500,
    notes: '',
  });
  assert.ok(res.meeting);
  assert.equal(res.meeting.status, 'agendada');
  assert.equal(res.meeting.endTime, '15:00');
  ws = res.workspace;

  // Auto-saved product in catalog
  assert.equal(ws.products?.length, 2);
  assert.ok(ws.products?.some((p) => p.name === 'Treinamento VIP' && p.defaultPrice === 1500));

  // Cancel meeting -> excludes from scheduled count, predicted total, and frees slot
  ws = cancelMeeting(ws, res.meeting.id);
  const cancelled = ws.meetings.find((m) => m.id === res.meeting!.id)!;
  assert.equal(cancelled.status, 'cancelada');

  const metrics = computeDashboardMetrics(ws, { preset: 'mes' }, '2026-12-22');
  assert.equal(metrics.scheduledMeetingsCount, 0);
  assert.equal(metrics.totalPredictedToReceive, 0);

  // Slot 14:00 is now free
  const conflict = findTimeConflict(ws.meetings, {
    date: '2026-12-22',
    startTime: '14:00',
    endTime: '15:00',
  });
  assert.equal(conflict, null);

  // Delete product offer
  const pid = ws.products![0].id;
  ws = deleteProductOffer(ws, pid);
  assert.equal(ws.products?.length, 1);
});



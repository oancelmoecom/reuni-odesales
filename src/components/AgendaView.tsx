import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Plus,
  RefreshCw,
  Upload,
} from 'lucide-react';
import type { GoogleCalendarEventItem, Meeting } from '../types/sales';
import {
  AVAILABLE_YEARS,
  MONTH_NAMES_PT,
  MONTH_SHORT_PT,
  WEEKDAY_SHORT_PT,
  addDaysISO,
  formatLongDatePT,
  getMonthGrid,
  getWeekDaysFromISO,
  parseISODate,
} from '../utils/calendarMath';
import { formatBRL, formatDateBR } from '../utils/formatters';

export type CalendarViewMode = 'mensal' | 'semanal' | 'diaria';

interface AgendaViewProps {
  meetings: Meeting[];
  googleEvents: GoogleCalendarEventItem[];
  googleCalendarConnected: boolean;
  isSyncingGoogle: boolean;
  referenceDateISO: string;
  defaultViewMode?: CalendarViewMode;
  onSelectDayToCreate: (dateISO: string) => void;
  onEditMeeting: (meeting: Meeting) => void;
  onCancelMeeting: (meeting: Meeting) => void;
  onImportGoogleEvents: (year: number) => Promise<void>;
  onSyncAllToGoogle: () => void | Promise<void>;
  onConnectGoogle: () => Promise<void>;
  onExportICS: () => void;
  onImportICSFile: (file: File) => Promise<void>;
}

const STATUS_TEXT: Record<Meeting['status'], { label: string; colorClass: string }> = {
  agendada: { label: 'Agendada', colorClass: 'text-[#F5C451]' },
  confirmada: { label: 'Confirmada', colorClass: 'text-[#22D3EE]' },
  realizada: { label: 'Realizada', colorClass: 'text-[#10F29A]' },
  cancelada: { label: 'Cancelada', colorClass: 'text-zinc-500' },
  nao_compareceu: { label: 'Não compareceu', colorClass: 'text-[#FF4D6D]' },
};

export function AgendaView({
  meetings,
  googleEvents,
  googleCalendarConnected,
  isSyncingGoogle,
  referenceDateISO,
  defaultViewMode = 'mensal',
  onSelectDayToCreate,
  onEditMeeting,
  onCancelMeeting,
  onImportGoogleEvents,
  onSyncAllToGoogle,
  onConnectGoogle,
  onExportICS,
  onImportICSFile,
}: AgendaViewProps) {
  const initialParsed = parseISODate(referenceDateISO);
  const clampedYear = AVAILABLE_YEARS.includes(initialParsed.year as (typeof AVAILABLE_YEARS)[number])
    ? initialParsed.year
    : 2026;

  const [selectedYear, setSelectedYear] = useState<number>(clampedYear);
  const [selectedMonth0, setSelectedMonth0] = useState<number>(initialParsed.monthIndex0);
  const [selectedDayISO, setSelectedDayISO] = useState<string>(referenceDateISO);
  const [viewMode, setViewMode] = useState<CalendarViewMode>(defaultViewMode);
  const icsInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setViewMode(defaultViewMode);
  }, [defaultViewMode]);

  const monthGrid = useMemo(
    () => getMonthGrid(selectedYear, selectedMonth0),
    [selectedYear, selectedMonth0]
  );

  const weekDays = useMemo(() => getWeekDaysFromISO(selectedDayISO), [selectedDayISO]);

  const syncedGoogleIds = useMemo(() => {
    const set = new Set<string>();
    for (const m of meetings) {
      if (m.googleEventId) set.add(m.googleEventId);
    }
    return set;
  }, [meetings]);

  const meetingsByDate = useMemo(() => {
    const map = new Map<string, Meeting[]>();
    for (const m of meetings) {
      const list = map.get(m.date) ?? [];
      list.push(m);
      map.set(m.date, list);
    }
    for (const [, list] of map) {
      list.sort((a, b) => a.startTime.localeCompare(b.startTime));
    }
    return map;
  }, [meetings]);

  const googleEventsByDate = useMemo(() => {
    const map = new Map<string, GoogleCalendarEventItem[]>();
    for (const ev of googleEvents) {
      if (syncedGoogleIds.has(ev.id)) continue;
      const list = map.get(ev.startDate) ?? [];
      list.push(ev);
      map.set(ev.startDate, list);
    }
    return map;
  }, [googleEvents, syncedGoogleIds]);

  const handleYearChange = (year: number) => {
    setSelectedYear(year);
    const mm = String(selectedMonth0 + 1).padStart(2, '0');
    setSelectedDayISO(`${year}-${mm}-01`);
  };

  const handleMonthChange = (month0: number) => {
    setSelectedMonth0(month0);
    const mm = String(month0 + 1).padStart(2, '0');
    setSelectedDayISO(`${selectedYear}-${mm}-01`);
  };

  const handlePrevPeriod = () => {
    if (viewMode === 'mensal') {
      if (selectedMonth0 === 0) {
        if (selectedYear > 2026) {
          setSelectedYear(selectedYear - 1);
          setSelectedMonth0(11);
          setSelectedDayISO(`${selectedYear - 1}-12-01`);
        }
      } else {
        handleMonthChange(selectedMonth0 - 1);
      }
    } else if (viewMode === 'semanal') {
      const nextIso = addDaysISO(selectedDayISO, -7);
      const p = parseISODate(nextIso);
      if (p.year >= 2026 && p.year <= 2030) {
        setSelectedDayISO(nextIso);
        setSelectedYear(p.year);
        setSelectedMonth0(p.monthIndex0);
      }
    } else {
      const nextIso = addDaysISO(selectedDayISO, -1);
      const p = parseISODate(nextIso);
      if (p.year >= 2026 && p.year <= 2030) {
        setSelectedDayISO(nextIso);
        setSelectedYear(p.year);
        setSelectedMonth0(p.monthIndex0);
      }
    }
  };

  const handleNextPeriod = () => {
    if (viewMode === 'mensal') {
      if (selectedMonth0 === 11) {
        if (selectedYear < 2030) {
          setSelectedYear(selectedYear + 1);
          setSelectedMonth0(0);
          setSelectedDayISO(`${selectedYear + 1}-01-01`);
        }
      } else {
        handleMonthChange(selectedMonth0 + 1);
      }
    } else if (viewMode === 'semanal') {
      const nextIso = addDaysISO(selectedDayISO, 7);
      const p = parseISODate(nextIso);
      if (p.year >= 2026 && p.year <= 2030) {
        setSelectedDayISO(nextIso);
        setSelectedYear(p.year);
        setSelectedMonth0(p.monthIndex0);
      }
    } else {
      const nextIso = addDaysISO(selectedDayISO, 1);
      const p = parseISODate(nextIso);
      if (p.year >= 2026 && p.year <= 2030) {
        setSelectedDayISO(nextIso);
        setSelectedYear(p.year);
        setSelectedMonth0(p.monthIndex0);
      }
    }
  };

  const selectedDayMeetings = meetingsByDate.get(selectedDayISO) ?? [];
  const selectedDayGoogleEvents = googleEventsByDate.get(selectedDayISO) ?? [];

  const handleICSUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await onImportICSFile(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-4">
      {/* Year, Month & Sync Toolbar */}
      <div className="tech-card space-y-3 rounded-2xl p-3.5 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-zinc-400">Ano:</span>
            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/10 bg-[#060609] p-1">
              {AVAILABLE_YEARS.map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => handleYearChange(yr)}
                  className={`min-h-[34px] rounded-lg px-3 py-1 font-mono-tabular text-xs font-semibold transition-all ${
                    selectedYear === yr
                      ? 'bg-[#F5C451] text-[#060609] shadow-[0_0_12px_rgba(245,196,81,0.3)]'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {yr}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#060609] p-1">
              {(
                [
                  { id: 'mensal', label: 'Mensal' },
                  { id: 'semanal', label: 'Semanal' },
                  { id: 'diaria', label: 'Diária' },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setViewMode(mode.id)}
                  className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                    viewMode === mode.id
                      ? 'bg-[#171923] text-[#F5C451]'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onSelectDayToCreate(selectedDayISO)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#F5C451] to-[#D99B26] px-3.5 py-2 text-xs font-bold text-[#060609] shadow-[0_0_16px_rgba(245,196,81,0.25)] transition-all hover:brightness-110"
            >
              <Plus className="h-4 w-4" />
              Agendar Reunião
            </button>
          </div>
        </div>

        {/* All 12 Months Bar */}
        <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6 lg:grid-cols-12">
          {MONTH_SHORT_PT.map((shortLabel, mIdx) => {
            const prefix = `${selectedYear}-${String(mIdx + 1).padStart(2, '0')}`;
            const count = meetings.filter(
              (m) => m.date.startsWith(prefix) && m.status !== 'cancelada'
            ).length;
            return (
              <button
                key={shortLabel}
                type="button"
                onClick={() => handleMonthChange(mIdx)}
                className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-xs font-medium transition-colors ${
                  selectedMonth0 === mIdx
                    ? 'border-[#F5C451]/60 bg-[#F5C451]/15 text-[#F5C451]'
                    : 'border-white/[0.06] bg-[#060609] text-zinc-400 hover:border-white/15 hover:text-white'
                }`}
              >
                <span>{shortLabel}</span>
                {count > 0 && (
                  <span className="font-mono-tabular text-[10px] text-zinc-300">({count})</span>
                )}
              </button>
            );
          })}
        </div>

        {/* Google Calendar & Mobile ICS Sync Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <CalendarIcon className="h-4 w-4 text-[#F5C451]" />
            <span className="font-medium text-white">Sincronização de Agenda:</span>
            {googleCalendarConnected ? (
              <span className="text-[#10F29A]">Google Calendar conectado</span>
            ) : (
              <span className="text-zinc-400">Google Calendar desconectado</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {googleCalendarConnected ? (
              <>
                <button
                  type="button"
                  disabled={isSyncingGoogle}
                  onClick={() => onImportGoogleEvents(selectedYear)}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#060609] px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-[#F5C451]/40 hover:text-white disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isSyncingGoogle ? 'animate-spin' : ''}`} />
                  Importar Google Calendar
                </button>
                <button
                  type="button"
                  disabled={isSyncingGoogle}
                  onClick={onSyncAllToGoogle}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-[#F5C451]/40 bg-[#F5C451]/10 px-3 py-1.5 text-xs font-medium text-[#F5C451] transition-colors hover:bg-[#F5C451]/20 disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Enviar Reuniões para o Google
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onConnectGoogle}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-[#F5C451]/50 bg-[#F5C451]/10 px-3 py-1.5 text-xs font-semibold text-[#F5C451] transition-colors hover:bg-[#F5C451]/20"
              >
                Conectar Google Calendar
              </button>
            )}

            <button
              type="button"
              onClick={onExportICS}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#060609] px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:text-white"
            >
              <Download className="h-3.5 w-3.5" />
              Exportar .ICS (Celular)
            </button>

            <input
              ref={icsInputRef}
              type="file"
              accept=".ics,text/calendar"
              onChange={handleICSUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => icsInputRef.current?.click()}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#060609] px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:text-white"
            >
              <Upload className="h-3.5 w-3.5" />
              Importar .ICS
            </button>
          </div>
        </div>
      </div>

      {/* Main Calendar + Selected Day Detail Split */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="tech-card rounded-2xl p-4 sm:p-5 xl:col-span-8">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-white sm:text-lg">
              {viewMode === 'mensal'
                ? `${MONTH_NAMES_PT[selectedMonth0]} de ${selectedYear}`
                : viewMode === 'semanal'
                  ? `Semana de ${formatDateBR(weekDays[0].isoDate)} a ${formatDateBR(weekDays[6].isoDate)}`
                  : formatLongDatePT(selectedDayISO)}
            </h2>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrevPeriod}
                aria-label="Período anterior"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#060609] text-zinc-300 transition-colors hover:text-white"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const p = parseISODate(referenceDateISO);
                  setSelectedYear(p.year);
                  setSelectedMonth0(p.monthIndex0);
                  setSelectedDayISO(referenceDateISO);
                }}
                className="min-h-[36px] rounded-xl border border-white/10 bg-[#060609] px-3 text-xs font-medium text-zinc-300 transition-colors hover:text-white"
              >
                Hoje
              </button>
              <button
                type="button"
                onClick={handleNextPeriod}
                aria-label="Próximo período"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#060609] text-zinc-300 transition-colors hover:text-white"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {viewMode === 'mensal' && (
            <div>
              <div className="grid grid-cols-7 gap-1.5 pb-2 text-center text-xs font-medium text-zinc-400">
                {WEEKDAY_SHORT_PT.map((w) => (
                  <div key={w} className="py-1">
                    {w}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {monthGrid.map((cell) => {
                  const dayMeetings = meetingsByDate.get(cell.isoDate) ?? [];
                  const dayGoogle = googleEventsByDate.get(cell.isoDate) ?? [];
                  const isSelected = cell.isoDate === selectedDayISO;
                  const isToday = cell.isoDate === referenceDateISO;

                  return (
                    <button
                      key={cell.isoDate}
                      type="button"
                      onClick={() => {
                        setSelectedDayISO(cell.isoDate);
                        if (!cell.isCurrentMonth && cell.year >= 2026 && cell.year <= 2030) {
                          setSelectedYear(cell.year);
                          setSelectedMonth0(cell.monthIndex0);
                        }
                      }}
                      onDoubleClick={() => onSelectDayToCreate(cell.isoDate)}
                      aria-label={`${cell.day} de ${MONTH_NAMES_PT[cell.monthIndex0]} de ${cell.year}, ${cell.weekdayName}`}
                      className={`flex min-h-[64px] flex-col items-stretch rounded-xl border p-1.5 text-left transition-all sm:min-h-[82px] sm:p-2 ${
                        isSelected
                          ? 'border-[#F5C451] bg-[#F5C451]/10 shadow-[0_0_16px_rgba(245,196,81,0.12)]'
                          : cell.isCurrentMonth
                            ? 'border-white/[0.06] bg-[#060609] hover:border-white/20'
                            : 'border-white/[0.03] bg-[#060609]/40 text-zinc-600 hover:border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`font-mono-tabular text-xs font-semibold ${
                            isToday
                              ? 'rounded bg-[#F5C451] px-1.5 py-0.5 text-[#060609]'
                              : cell.isCurrentMonth
                                ? 'text-white'
                                : 'text-zinc-600'
                          }`}
                        >
                          {cell.day}
                        </span>
                        {dayMeetings.length + dayGoogle.length > 0 && (
                          <span className="font-mono-tabular text-[10px] text-[#F5C451]">
                            {dayMeetings.length + dayGoogle.length}
                          </span>
                        )}
                      </div>

                      <div className="mt-1.5 space-y-1 overflow-hidden">
                        {dayMeetings.slice(0, 2).map((m) => (
                          <div
                            key={m.id}
                            className={`truncate rounded px-1 py-0.5 text-[10px] font-medium ${
                              m.saleOutcome === 'realizada_previsto' ||
                              m.saleOutcome === 'realizada_diferente'
                                ? 'bg-[#10F29A]/15 text-[#10F29A]'
                                : m.status === 'cancelada'
                                  ? 'bg-zinc-800 text-zinc-500 line-through'
                                  : 'bg-white/[0.06] text-zinc-200'
                            }`}
                          >
                            {m.startTime} {m.clientName}
                          </div>
                        ))}
                        {dayGoogle.slice(0, 1).map((ev) => (
                          <div
                            key={ev.id}
                            className="truncate rounded bg-[#22D3EE]/15 px-1 py-0.5 text-[10px] text-[#22D3EE]"
                          >
                            {ev.startTime} {ev.summary}
                          </div>
                        ))}
                        {dayMeetings.length + dayGoogle.length > 3 && (
                          <div className="text-[10px] text-zinc-400">
                            +{dayMeetings.length + dayGoogle.length - 3} mais
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {viewMode === 'semanal' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-7">
              {weekDays.map((dayCell) => {
                const dayMeetings = meetingsByDate.get(dayCell.isoDate) ?? [];
                const dayGoogle = googleEventsByDate.get(dayCell.isoDate) ?? [];
                const isSelected = dayCell.isoDate === selectedDayISO;
                return (
                  <div
                    key={dayCell.isoDate}
                    className={`flex flex-col rounded-xl border p-3 ${
                      isSelected
                        ? 'border-[#F5C451] bg-[#F5C451]/5'
                        : 'border-white/[0.08] bg-[#060609]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedDayISO(dayCell.isoDate)}
                      className="border-b border-white/[0.06] pb-2 text-left"
                    >
                      <p className="text-[11px] text-zinc-400">{dayCell.weekdayName}</p>
                      <p className="font-mono-tabular text-sm font-semibold text-white">
                        {formatDateBR(dayCell.isoDate)}
                      </p>
                    </button>

                    <div className="mt-2.5 flex-1 space-y-2">
                      {dayMeetings.length === 0 && dayGoogle.length === 0 ? (
                        <p className="text-[11px] text-zinc-600">Livre</p>
                      ) : (
                        <>
                          {dayMeetings.map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => onEditMeeting(m)}
                              className="w-full rounded-lg border border-white/10 bg-[#11131c] p-2 text-left transition-colors hover:border-[#F5C451]/50"
                            >
                              <p className="font-mono-tabular text-[11px] text-[#F5C451]">
                                {m.startTime}
                              </p>
                              <p className="truncate text-xs font-medium text-white">
                                {m.clientName}
                              </p>
                              <p className="font-mono-tabular text-[11px] text-zinc-400">
                                {formatBRL(m.realizedValue ?? m.predictedValue)}
                              </p>
                            </button>
                          ))}
                          {dayGoogle.map((ev) => (
                            <div
                              key={ev.id}
                              className="rounded-lg border border-[#22D3EE]/30 bg-[#22D3EE]/10 p-2 text-[11px] text-[#22D3EE]"
                            >
                              <p className="font-mono-tabular">{ev.startTime}</p>
                              <p className="truncate font-medium">{ev.summary}</p>
                            </div>
                          ))}
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectDayToCreate(dayCell.isoDate)}
                      className="mt-3 min-h-[32px] rounded-lg border border-white/10 py-1 text-[11px] font-medium text-zinc-300 hover:border-[#F5C451]/40 hover:text-[#F5C451]"
                    >
                      + Agendar
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {viewMode === 'diaria' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#060609] p-3.5">
                <span className="text-xs text-zinc-400">
                  {selectedDayMeetings.length} reunião(ões) neste dia
                </span>
                <button
                  type="button"
                  onClick={() => onSelectDayToCreate(selectedDayISO)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#F5C451] px-3 py-1.5 text-xs font-semibold text-[#060609]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Novo Horário neste Dia
                </button>
              </div>

              {selectedDayMeetings.length === 0 && selectedDayGoogleEvents.length === 0 ? (
                <div className="rounded-xl border border-white/[0.06] bg-[#060609] py-12 text-center">
                  <p className="text-sm text-zinc-400">Nenhum compromisso agendado para este dia.</p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {selectedDayMeetings.map((m) => (
                    <div
                      key={m.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#060609] p-4 transition-colors hover:border-[#F5C451]/40"
                    >
                      <div className="min-w-0">
                        <p className="font-mono-tabular text-xs font-semibold text-[#F5C451]">
                          Início às {m.startTime}
                        </p>
                        <p className="mt-1 text-sm font-semibold text-white">{m.clientName}</p>
                        <p className="text-xs text-zinc-400">
                          {m.productOrService || 'Reunião comercial'}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <div className="text-right">
                          <p className="font-mono-tabular text-sm font-semibold text-white">
                            {formatBRL(m.realizedValue ?? m.predictedValue)}
                          </p>
                          <p className={`mt-0.5 text-xs ${STATUS_TEXT[m.status].colorClass}`}>
                            {STATUS_TEXT[m.status].label}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onEditMeeting(m)}
                            className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1 text-[11px] font-medium text-zinc-300 hover:bg-white/5 hover:text-white"
                          >
                            <Edit3 className="h-3 w-3" />
                            Editar
                          </button>
                          {m.status !== 'cancelada' && (
                            <button
                              type="button"
                              onClick={() => onCancelMeeting(m)}
                              className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-[#FF4D6D]/35 bg-[#FF4D6D]/10 px-2.5 py-1 text-[11px] font-semibold text-[#FF4D6D] hover:bg-[#FF4D6D]/20"
                            >
                              <Ban className="h-3 w-3" />
                              Cancelar Reunião
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                  {selectedDayGoogleEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-center justify-between rounded-xl border border-[#22D3EE]/30 bg-[#22D3EE]/10 p-4"
                    >
                      <div>
                        <p className="font-mono-tabular text-xs text-[#22D3EE]">
                          {ev.startTime} · Google Calendar
                        </p>
                        <p className="mt-1 text-sm font-medium text-white">{ev.summary}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Selected Day Inspector Panel */}
        <aside className="tech-card rounded-2xl p-5 xl:col-span-4">
          <div className="border-b border-white/[0.08] pb-4">
            <p className="text-xs text-[#F5C451]">Dia selecionado</p>
            <h3 className="mt-1 font-display text-base font-semibold text-white">
              {formatLongDatePT(selectedDayISO)}
            </h3>
            <button
              type="button"
              onClick={() => onSelectDayToCreate(selectedDayISO)}
              className="mt-3 flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#F5C451] to-[#D99B26] px-4 py-2 text-xs font-bold text-[#060609] shadow-[0_0_16px_rgba(245,196,81,0.22)] transition-all hover:brightness-110"
            >
              <Plus className="h-4 w-4" />
              Agendar Reunião em {formatDateBR(selectedDayISO)}
            </button>
          </div>

          <div className="mt-4 space-y-3">
            {selectedDayMeetings.length === 0 && selectedDayGoogleEvents.length === 0 ? (
              <p className="py-6 text-center text-xs text-zinc-500">
                Sem compromissos neste dia. Clique acima para cadastrar um ou mais clientes em horários distintos.
              </p>
            ) : (
              <>
                {selectedDayMeetings.map((m) => (
                  <div
                    key={m.id}
                    className="w-full rounded-xl border border-white/10 bg-[#060609] p-3.5 text-left transition-colors hover:border-[#F5C451]/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-tabular text-xs font-semibold text-[#F5C451]">
                        Início {m.startTime}
                      </span>
                      <span className={`text-xs font-medium ${STATUS_TEXT[m.status].colorClass}`}>
                        {STATUS_TEXT[m.status].label}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-white">{m.clientName}</p>
                    {m.productOrService && (
                      <p className="mt-0.5 text-xs text-zinc-400">{m.productOrService}</p>
                    )}
                    <div className="mt-2 flex items-center justify-between border-t border-white/[0.06] pt-2 text-xs">
                      <span className="text-zinc-400">
                        Previsto:{' '}
                        <strong className="font-mono-tabular text-white">
                          {formatBRL(m.predictedValue)}
                        </strong>
                      </span>
                      {m.realizedValue !== null && (
                        <span className="font-mono-tabular font-semibold text-[#10F29A]">
                          Vendido: {formatBRL(m.realizedValue)}
                        </span>
                      )}
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center justify-end gap-2 border-t border-white/[0.06] pt-2.5">
                      <button
                        type="button"
                        onClick={() => onEditMeeting(m)}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1 text-xs font-medium text-zinc-300 hover:bg-white/5 hover:text-white"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Editar
                      </button>
                      {m.status !== 'cancelada' && (
                        <button
                          type="button"
                          onClick={() => onCancelMeeting(m)}
                          aria-label={`Cancelar reunião de ${m.clientName}`}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#FF4D6D]/35 bg-[#FF4D6D]/10 px-2.5 py-1 text-xs font-semibold text-[#FF4D6D] hover:bg-[#FF4D6D]/20"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          Cancelar Reunião
                        </button>
                      )}
                    </div>
                  </div>
                ))}

                {selectedDayGoogleEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-xl border border-[#22D3EE]/30 bg-[#22D3EE]/10 p-3.5"
                  >
                    <p className="font-mono-tabular text-xs text-[#22D3EE]">
                      {ev.startTime} · Google Calendar
                    </p>
                    <p className="mt-1 text-sm font-medium text-white">{ev.summary}</p>
                  </div>
                ))}
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

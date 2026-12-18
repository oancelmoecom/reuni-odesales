import { useMemo, useState } from 'react';
import {
  Ban,
  CalendarCheck,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Sparkles,
  TrendingUp,
  Wallet,
  XCircle,
} from 'lucide-react';
import type { Meeting, PeriodFilter, PeriodPreset, WorkspaceData } from '../types/sales';
import { computeDashboardMetrics, getPeriodBounds } from '../utils/analyticsEngine';
import { AVAILABLE_YEARS } from '../utils/calendarMath';
import { formatBRL, formatDateBR } from '../utils/formatters';
import { RevenueChart } from './RevenueChart';
import type { SaleConfirmInitialMode } from './SaleConfirmModal';

interface DashboardViewProps {
  workspace: WorkspaceData;
  referenceDateISO: string;
  onNewMeeting: (dateISO?: string) => void;
  onEditMeeting: (meeting: Meeting) => void;
  onCancelMeeting: (meeting: Meeting) => void;
  onOpenSaleConfirm: (meeting: Meeting, initialMode?: SaleConfirmInitialMode) => void;
  onNavigate: (section: 'agenda' | 'reunioes' | 'vendas') => void;
}

const PRESET_TABS: Array<{ id: PeriodPreset; label: string }> = [
  { id: 'hoje', label: 'Hoje' },
  { id: 'semana', label: 'Esta semana' },
  { id: 'mes', label: 'Este mês' },
  { id: 'ano', label: 'Este ano' },
  { id: 'personalizado', label: 'Período personalizado' },
];

export function DashboardView({
  workspace,
  referenceDateISO,
  onNewMeeting,
  onEditMeeting,
  onCancelMeeting,
  onOpenSaleConfirm,
  onNavigate,
}: DashboardViewProps) {
  const initialYear = Number(referenceDateISO.slice(0, 4)) || 2026;
  const [preset, setPreset] = useState<PeriodPreset>('mes');
  const [selectedYear, setSelectedYear] = useState<number>(
    AVAILABLE_YEARS.includes(initialYear as (typeof AVAILABLE_YEARS)[number]) ? initialYear : 2026
  );
  const [customStart, setCustomStart] = useState(referenceDateISO.slice(0, 8) + '01');
  const [customEnd, setCustomEnd] = useState(referenceDateISO);

  const filter: PeriodFilter = useMemo(
    () => ({
      preset,
      selectedYear: preset === 'ano' ? selectedYear : undefined,
      startDate: customStart,
      endDate: customEnd,
    }),
    [preset, selectedYear, customStart, customEnd]
  );

  const bounds = useMemo(
    () => getPeriodBounds(filter, referenceDateISO),
    [filter, referenceDateISO]
  );

  const metrics = useMemo(
    () => computeDashboardMetrics(workspace, filter, referenceDateISO),
    [workspace, filter, referenceDateISO]
  );

  const upcomingMeetings = useMemo(() => {
    return [...workspace.meetings]
      .filter((m) => m.status !== 'cancelada')
      .sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return a.startTime.localeCompare(b.startTime);
      })
      .slice(0, 6);
  }, [workspace.meetings]);

  const goalProgress =
    workspace.settings.monthlyGoal > 0
      ? Math.min(100, Math.round((metrics.monthlyRevenue / workspace.settings.monthlyGoal) * 100))
      : null;

  const periodDescription =
    preset === 'hoje'
      ? 'Vendas confirmadas hoje'
      : preset === 'semana'
        ? 'Vendas confirmadas na semana'
        : preset === 'mes'
          ? 'Vendas confirmadas no mês'
          : preset === 'ano'
            ? `Vendas confirmadas no ano de ${selectedYear}`
            : 'Vendas confirmadas no período';

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Period Filters Bar */}
      <div className="tech-card flex flex-col gap-3 rounded-2xl p-3.5 sm:p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {PRESET_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPreset(tab.id)}
              className={`min-h-[36px] whitespace-nowrap rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all ${
                preset === tab.id
                  ? 'bg-gradient-to-r from-[#F5C451] to-[#D99B26] text-[#060609] shadow-[0_0_16px_rgba(245,196,81,0.3)]'
                  : 'border border-white/[0.06] bg-[#060609] text-zinc-400 hover:border-white/15 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {preset === 'ano' && (
            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#F5C451]/30 bg-[#060609] p-1">
              {AVAILABLE_YEARS.map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setSelectedYear(yr)}
                  data-testid={`dash-year-${yr}`}
                  className={`min-h-[30px] rounded-lg px-2.5 py-1 font-mono-tabular text-xs font-semibold transition-all ${
                    selectedYear === yr
                      ? 'bg-[#F5C451] text-[#060609] shadow-[0_0_12px_rgba(245,196,81,0.3)]'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {yr}
                </button>
              ))}
            </div>
          )}

          {preset === 'personalizado' ? (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label htmlFor="dash-start" className="text-zinc-400">
                De:
              </label>
              <input
                id="dash-start"
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="rounded-lg border border-white/10 bg-[#060609] px-2.5 py-1.5 text-xs text-white tabular-nums focus:border-[#F5C451] focus:outline-none"
              />
              <label htmlFor="dash-end" className="text-zinc-400">
                Até:
              </label>
              <input
                id="dash-end"
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded-lg border border-white/10 bg-[#060609] px-2.5 py-1.5 text-xs text-white tabular-nums focus:border-[#F5C451] focus:outline-none"
              />
            </div>
          ) : (
            <p className="font-mono-tabular text-[11px] text-zinc-400 sm:text-xs">
              {formatDateBR(bounds.startDate)} — {formatDateBR(bounds.endDate)}
            </p>
          )}
        </div>
      </div>

      {/* Proportional Multi-Device KPI Layout: Hero Faturamento Líquido + 4 Core Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Top Hero: Faturamento Líquido */}
        <div className="tech-card-emerald relative overflow-hidden rounded-2xl p-5 sm:p-6 lg:col-span-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#10F29A]">
                <Sparkles className="h-3.5 w-3.5" />
                Faturamento Líquido
              </span>
              <span className="rounded-lg border border-[#10F29A]/25 bg-[#10F29A]/10 px-2 py-0.5 font-mono-tabular text-[11px] font-medium text-[#10F29A]">
                {preset === 'ano' ? `Ano ${selectedYear}` : PRESET_TABS.find((t) => t.id === preset)?.label}
              </span>
            </div>

            <p
              data-testid="kpi-net-revenue"
              className="mt-3 font-mono-tabular text-3xl font-bold tracking-tight text-white sm:text-4xl"
            >
              {formatBRL(metrics.periodRealizedRevenue)}
            </p>
            <p className="mt-1.5 text-xs text-zinc-300">{periodDescription}</p>
          </div>

          {goalProgress !== null ? (
            <div className="mt-5 border-t border-white/[0.08] pt-3.5">
              <div className="flex items-center justify-between text-xs text-zinc-300">
                <span>Meta mensal ({formatBRL(workspace.settings.monthlyGoal)})</span>
                <span className="font-mono-tabular font-semibold text-[#10F29A]">
                  {goalProgress}%
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#10F29A] to-[#22D3EE] transition-all duration-500"
                  style={{ width: `${goalProgress}%` }}
                />
              </div>
            </div>
          ) : (
            <div className="mt-5 border-t border-white/[0.08] pt-3 text-xs text-zinc-400">
              Soma exata das vendas efetivamente confirmadas no período selecionado.
            </div>
          )}
        </div>

        {/* Symmetric 2x2 Grid across Mobile, Tablet & Desktop */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:col-span-7">
          <div className="tech-card-gold rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-zinc-300">Total Previsto a Receber</p>
              <Wallet className="h-4 w-4 shrink-0 text-[#F5C451]" />
            </div>
            <div className="mt-3">
              <p
                data-testid="kpi-predicted-total"
                className="font-mono-tabular text-lg font-bold text-[#F5C451] sm:text-2xl"
              >
                {formatBRL(metrics.totalPredictedToReceive)}
              </p>
              <p className="mt-1 text-[11px] text-zinc-400">
                {metrics.pendingSalesCount} venda(s) em aberto
              </p>
            </div>
          </div>

          <div className="tech-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-zinc-300">Vendas Realizadas</p>
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10F29A]" />
            </div>
            <div className="mt-3">
              <p
                data-testid="kpi-sales-count"
                className="font-mono-tabular text-lg font-bold text-white sm:text-2xl"
              >
                {metrics.closedSalesCount}
              </p>
              <p className="mt-1 text-[11px] text-zinc-400">Fechamentos confirmados</p>
            </div>
          </div>

          <div className="tech-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-zinc-300">Reuniões Agendadas</p>
              <CalendarCheck className="h-4 w-4 shrink-0 text-[#22D3EE]" />
            </div>
            <div className="mt-3">
              <p
                data-testid="kpi-meetings-count"
                className="font-mono-tabular text-lg font-bold text-white sm:text-2xl"
              >
                {metrics.scheduledMeetingsCount}
              </p>
              <p className="mt-1 text-[11px] text-zinc-400">Compromissos no período</p>
            </div>
          </div>

          <div className="tech-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-zinc-300">Ticket Médio</p>
              <TrendingUp className="h-4 w-4 shrink-0 text-[#F5C451]" />
            </div>
            <div className="mt-3">
              <p
                data-testid="kpi-average-ticket"
                className="font-mono-tabular text-lg font-bold text-white sm:text-2xl"
              >
                {formatBRL(metrics.averageTicket)}
              </p>
              <p className="mt-1 text-[11px] text-zinc-400">Média por venda fechada</p>
            </div>
          </div>
        </div>
      </div>

      {/* Circular Radar + Glowing Revenue Chart */}
      <RevenueChart workspace={workspace} referenceDateISO={referenceDateISO} />

      {/* Upcoming / Recent Commercial Commitments */}
      <section className="tech-card rounded-2xl p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white sm:text-lg">
              Reuniões e Fechamentos Rápidos
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Confirme vendas realizadas ou registre vendas não aprovadas diretamente aqui.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('reunioes')}
              className="min-h-[36px] rounded-xl border border-white/10 bg-[#060609] px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-white/20 hover:text-white"
            >
              Ver Reuniões
            </button>
            <button
              type="button"
              onClick={() => onNavigate('agenda')}
              className="min-h-[36px] rounded-xl border border-white/10 bg-[#060609] px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-white/20 hover:text-white"
            >
              Ver Agenda
            </button>
            <button
              type="button"
              onClick={() => onNewMeeting(referenceDateISO)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#F5C451] to-[#D99B26] px-3.5 py-1.5 text-xs font-bold text-[#060609] shadow-[0_0_16px_rgba(245,196,81,0.25)] transition-all hover:brightness-110"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              Agendar Reunião
            </button>
          </div>
        </div>

        {upcomingMeetings.length === 0 ? (
          <div className="py-10 text-center">
            <Clock className="mx-auto h-8 w-8 text-zinc-600" />
            <p className="mt-3 text-sm font-medium text-zinc-300">
              Nenhuma reunião cadastrada ainda.
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Seu painel inicia zerado. Agende sua primeira reunião para acompanhar previsões e faturamento líquido.
            </p>
            <button
              type="button"
              onClick={() => onNewMeeting(referenceDateISO)}
              className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#F5C451] to-[#D99B26] px-4 py-2 text-xs font-bold text-[#060609] shadow-[0_0_18px_rgba(245,196,81,0.25)] hover:brightness-110"
            >
              <CalendarPlus className="h-4 w-4" />
              Cadastrar Primeira Reunião
            </button>
          </div>
        ) : (
          <>
            {/* Mobile Proportional Cards */}
            <div className="mt-4 space-y-3 md:hidden">
              {upcomingMeetings.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-white/[0.08] bg-[#060609] p-3.5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">{m.clientName}</p>
                      <p className="mt-0.5 font-mono-tabular text-[11px] text-zinc-400">
                        {formatDateBR(m.date)} · {m.startTime}
                      </p>
                      {m.productOrService && (
                        <p className="mt-0.5 truncate text-xs text-zinc-400">{m.productOrService}</p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono-tabular text-xs text-[#F5C451]">
                        Prev: {formatBRL(m.predictedValue)}
                      </p>
                      {m.realizedValue !== null ? (
                        <p className="mt-0.5 font-mono-tabular text-xs font-semibold text-[#10F29A]">
                          {formatBRL(m.realizedValue)}
                        </p>
                      ) : m.saleOutcome === 'nao_realizada' ? (
                        <p className="mt-0.5 text-[11px] font-medium text-[#FF4D6D]">Não aprovada</p>
                      ) : (
                        <p className="mt-0.5 text-[11px] text-zinc-500">Pendente</p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenSaleConfirm(m, 'predicted')}
                      className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-[#10F29A]/35 bg-[#10F29A]/10 px-2 py-1 text-[11px] font-semibold text-[#10F29A]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      Confirmar
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenSaleConfirm(m, 'not_closed')}
                      className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-[#FF4D6D]/35 bg-[#FF4D6D]/10 px-2 py-1 text-[11px] font-semibold text-[#FF4D6D]"
                    >
                      <XCircle className="h-3.5 w-3.5 shrink-0" />
                      Não Aprov.
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditMeeting(m)}
                      className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1 text-[11px] font-medium text-zinc-300"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => onCancelMeeting(m)}
                      className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/[0.03] px-2 py-1 text-[11px] font-medium text-zinc-300 hover:text-[#FF4D6D]"
                    >
                      <Ban className="h-3.5 w-3.5 shrink-0" />
                      Cancelar
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="mt-4 hidden overflow-x-auto md:block">
              <table className="w-full min-w-[740px] text-left text-sm">
                <thead>
                  <tr className="border-b border-white/[0.08] text-xs text-zinc-400">
                    <th className="pb-2.5 font-medium">Cliente</th>
                    <th className="pb-2.5 font-medium">Data & Horário</th>
                    <th className="pb-2.5 font-medium">Produto / Serviço</th>
                    <th className="pb-2.5 text-right font-medium">Previsto</th>
                    <th className="pb-2.5 text-right font-medium">Resultado</th>
                    <th className="pb-2.5 text-right font-medium">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {upcomingMeetings.map((m) => (
                    <tr key={m.id} className="transition-colors hover:bg-white/[0.02]">
                      <td className="py-3 pr-3 font-medium text-white">{m.clientName}</td>
                      <td className="whitespace-nowrap py-3 pr-3 font-mono-tabular text-xs text-zinc-300">
                        {formatDateBR(m.date)} · {m.startTime}
                      </td>
                      <td className="py-3 pr-3 text-xs text-zinc-400">
                        {m.productOrService || 'Atendimento comercial'}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-3 text-right font-mono-tabular text-xs text-[#F5C451]">
                        {formatBRL(m.predictedValue)}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-3 text-right font-mono-tabular text-xs">
                        {m.realizedValue !== null ? (
                          <span className="font-semibold text-[#10F29A]">
                            {formatBRL(m.realizedValue)}
                          </span>
                        ) : m.saleOutcome === 'nao_realizada' ? (
                          <span className="text-[#FF4D6D]">Não aprovada</span>
                        ) : (
                          <span className="text-zinc-500">Pendente</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap py-3 text-right">
                        <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onOpenSaleConfirm(m, 'predicted')}
                            className="inline-flex min-h-[32px] items-center gap-1 whitespace-nowrap rounded-lg border border-[#10F29A]/35 bg-[#10F29A]/10 px-2.5 py-1 text-xs font-medium text-[#10F29A] transition-colors hover:bg-[#10F29A]/20"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Confirmar Venda
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenSaleConfirm(m, 'not_closed')}
                            className="inline-flex min-h-[32px] items-center gap-1 whitespace-nowrap rounded-lg border border-[#FF4D6D]/35 bg-[#FF4D6D]/10 px-2.5 py-1 text-xs font-medium text-[#FF4D6D] transition-colors hover:bg-[#FF4D6D]/20"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Não Aprovada
                          </button>
                          <button
                            type="button"
                            onClick={() => onCancelMeeting(m)}
                            className="inline-flex min-h-[32px] items-center gap-1 whitespace-nowrap rounded-lg border border-white/15 px-2.5 py-1 text-xs font-medium text-zinc-300 transition-colors hover:border-[#FF4D6D]/40 hover:text-[#FF4D6D]"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditMeeting(m)}
                            className="min-h-[32px] whitespace-nowrap rounded-lg border border-white/10 px-2.5 py-1 text-xs font-medium text-zinc-300 transition-colors hover:bg-white/5 hover:text-white"
                          >
                            Editar
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

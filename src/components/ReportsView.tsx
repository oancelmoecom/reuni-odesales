import { useMemo, useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import type { FinancialMovement, Meeting, WorkspaceData } from '../types/sales';
import { isClosedSale } from '../utils/analyticsEngine';
import { AVAILABLE_YEARS, MONTH_NAMES_PT } from '../utils/calendarMath';
import { exportMeetingsExcel, exportMeetingsPDF } from '../utils/exportReports';
import { formatBRL, formatDateBR } from '../utils/formatters';

interface ReportsViewProps {
  workspace: WorkspaceData;
}

const STATUS_LABELS: Record<Meeting['status'], string> = {
  agendada: 'Agendada',
  confirmada: 'Confirmada',
  realizada: 'Realizada',
  cancelada: 'Cancelada',
  nao_compareceu: 'Não compareceu',
};

export function ReportsView({ workspace }: ReportsViewProps) {
  const [clientFilter, setClientFilter] = useState('');
  const [exactDate, setExactDate] = useState('');
  const [monthFilter, setMonthFilter] = useState('todos');
  const [yearFilter, setYearFilter] = useState('todos');
  const [minVal, setMinVal] = useState('');
  const [maxVal, setMaxVal] = useState('');
  const [statusFilter, setStatusFilter] = useState('todos');

  const filteredMeetings = useMemo(() => {
    const min = minVal !== '' ? Number(minVal) : null;
    const max = maxVal !== '' ? Number(maxVal) : null;

    return [...workspace.meetings]
      .filter((m) => {
        if (
          clientFilter.trim() &&
          !m.clientName.toLowerCase().includes(clientFilter.trim().toLowerCase())
        ) {
          return false;
        }
        if (exactDate && m.date !== exactDate) return false;
        if (yearFilter !== 'todos' && !m.date.startsWith(`${yearFilter}-`)) return false;
        if (monthFilter !== 'todos') {
          const mm = m.date.slice(5, 7);
          if (mm !== monthFilter) return false;
        }
        if (statusFilter !== 'todos' && m.status !== statusFilter) return false;
        const effectiveVal = m.realizedValue ?? m.predictedValue;
        if (min !== null && Number.isFinite(min) && effectiveVal < min) return false;
        if (max !== null && Number.isFinite(max) && effectiveVal > max) return false;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [
    workspace.meetings,
    clientFilter,
    exactDate,
    monthFilter,
    yearFilter,
    minVal,
    maxVal,
    statusFilter,
  ]);

  const filteredMovements: FinancialMovement[] = useMemo(() => {
    return workspace.movements.filter((mov) => {
      if (exactDate && mov.date !== exactDate) return false;
      if (yearFilter !== 'todos' && !mov.date.startsWith(`${yearFilter}-`)) return false;
      if (monthFilter !== 'todos' && mov.date.slice(5, 7) !== monthFilter) return false;
      return true;
    });
  }, [workspace.movements, exactDate, yearFilter, monthFilter]);

  const totals = useMemo(() => {
    let totalPredicted = 0;
    let totalRealized = 0;
    let closedCount = 0;
    let notClosedCount = 0;

    for (const m of filteredMeetings) {
      if (m.status !== 'cancelada' && m.status !== 'nao_compareceu' && m.saleOutcome === 'pendente') {
        totalPredicted += m.predictedValue;
      }
      if (isClosedSale(m)) {
        totalRealized += m.realizedValue ?? 0;
        closedCount += 1;
      } else if (m.saleOutcome === 'nao_realizada') {
        notClosedCount += 1;
      }
    }

    const avgTicket = closedCount > 0 ? totalRealized / closedCount : 0;

    return {
      totalPredicted,
      totalRealized,
      closedCount,
      notClosedCount,
      avgTicket,
    };
  }, [filteredMeetings]);

  const periodLabel = `${yearFilter === 'todos' ? 'Todos os anos' : yearFilter} · ${
    monthFilter === 'todos' ? 'Todos os meses' : MONTH_NAMES_PT[Number(monthFilter) - 1]
  }`;

  const resetFilters = () => {
    setClientFilter('');
    setExactDate('');
    setMonthFilter('todos');
    setYearFilter('todos');
    setMinVal('');
    setMaxVal('');
    setStatusFilter('todos');
  };

  return (
    <div className="space-y-5">
      {/* Multi-Criteria Filter Bar */}
      <section className="tech-card rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Histórico e Relatórios
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Consulte reuniões e vendas por cliente, período, valor ou status e exporte em PDF ou Excel.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => exportMeetingsExcel(filteredMeetings, filteredMovements)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#10F29A]/40 bg-[#10F29A]/10 px-3.5 py-2 text-xs font-semibold text-[#10F29A] transition-colors hover:bg-[#10F29A]/20"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Exportar Excel
            </button>
            <button
              type="button"
              onClick={() =>
                exportMeetingsPDF(filteredMeetings, {
                  totalPredicted: totals.totalPredicted,
                  totalRealized: totals.totalRealized,
                  avgTicket: totals.avgTicket,
                  closedCount: totals.closedCount,
                  periodLabel,
                })
              }
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#F5C451] to-[#D99B26] px-3.5 py-2 text-xs font-bold text-[#060609] shadow-[0_0_16px_rgba(245,196,81,0.25)] transition-all hover:brightness-110"
            >
              <FileText className="h-4 w-4" />
              Exportar PDF
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          <div>
            <label htmlFor="rep-client" className="mb-1 block text-[11px] text-zinc-400">
              Cliente
            </label>
            <input
              id="rep-client"
              type="text"
              value={clientFilter}
              onChange={(e) => setClientFilter(e.target.value)}
              placeholder="Nome do cliente"
              className="w-full rounded-xl border border-white/10 bg-[#060609] px-3 py-2 text-xs text-white focus:border-[#F5C451] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="rep-date" className="mb-1 block text-[11px] text-zinc-400">
              Data exata
            </label>
            <input
              id="rep-date"
              type="date"
              value={exactDate}
              onChange={(e) => setExactDate(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#060609] px-3 py-2 text-xs text-white tabular-nums focus:border-[#F5C451] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="rep-month" className="mb-1 block text-[11px] text-zinc-400">
              Mês
            </label>
            <select
              id="rep-month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#060609] px-3 py-2 text-xs text-white focus:border-[#F5C451] focus:outline-none"
            >
              <option value="todos">Todos</option>
              {MONTH_NAMES_PT.map((name, idx) => (
                <option key={name} value={String(idx + 1).padStart(2, '0')}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="rep-year" className="mb-1 block text-[11px] text-zinc-400">
              Ano
            </label>
            <select
              id="rep-year"
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#060609] px-3 py-2 text-xs text-white focus:border-[#F5C451] focus:outline-none"
            >
              <option value="todos">Todos</option>
              {AVAILABLE_YEARS.map((yr) => (
                <option key={yr} value={String(yr)}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="rep-min" className="mb-1 block text-[11px] text-zinc-400">
              Valor mínimo (R$)
            </label>
            <input
              id="rep-min"
              type="number"
              value={minVal}
              onChange={(e) => setMinVal(e.target.value)}
              placeholder="0"
              className="w-full rounded-xl border border-white/10 bg-[#060609] px-3 py-2 text-xs text-white tabular-nums focus:border-[#F5C451] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="rep-max" className="mb-1 block text-[11px] text-zinc-400">
              Valor máximo (R$)
            </label>
            <input
              id="rep-max"
              type="number"
              value={maxVal}
              onChange={(e) => setMaxVal(e.target.value)}
              placeholder="10000"
              className="w-full rounded-xl border border-white/10 bg-[#060609] px-3 py-2 text-xs text-white tabular-nums focus:border-[#F5C451] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="rep-status" className="mb-1 block text-[11px] text-zinc-400">
              Status
            </label>
            <select
              id="rep-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#060609] px-3 py-2 text-xs text-white focus:border-[#F5C451] focus:outline-none"
            >
              <option value="todos">Todos</option>
              {Object.entries(STATUS_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
          <span>{filteredMeetings.length} registro(s) encontrado(s)</span>
          <button
            type="button"
            onClick={resetFilters}
            className="text-[#F5C451] hover:underline"
          >
            Limpar filtros
          </button>
        </div>
      </section>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="tech-card-emerald rounded-2xl p-4">
          <p className="text-xs text-zinc-300">Faturamento Líquido (Filtro)</p>
          <p className="mt-1 font-mono-tabular text-lg font-bold text-[#10F29A]">
            {formatBRL(totals.totalRealized)}
          </p>
        </div>
        <div className="tech-card-gold rounded-2xl p-4">
          <p className="text-xs text-zinc-300">Previsto a Receber</p>
          <p className="mt-1 font-mono-tabular text-lg font-bold text-[#F5C451]">
            {formatBRL(totals.totalPredicted)}
          </p>
        </div>
        <div className="tech-card rounded-2xl p-4">
          <p className="text-xs text-zinc-300">Ticket Médio no Filtro</p>
          <p className="mt-1 font-mono-tabular text-lg font-bold text-white">
            {formatBRL(totals.avgTicket)}
          </p>
        </div>
      </div>

      {/* History Table / Mobile Cards */}
      <section className="tech-card rounded-2xl p-4 sm:p-5">
        {filteredMeetings.length === 0 ? (
          <div className="py-10 text-center text-xs text-zinc-500">
            Nenhum histórico disponível para os filtros selecionados.
          </div>
        ) : (
          <>
            <div className="space-y-3 md:hidden">
              {filteredMeetings.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-white/[0.08] bg-[#060609] p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">{m.clientName}</p>
                    <p className="font-mono-tabular text-[11px] text-zinc-400">
                      {formatDateBR(m.date)} · {m.startTime}
                    </p>
                    <p className="mt-0.5 text-[11px] text-zinc-400">
                      {STATUS_LABELS[m.status]}
                      {m.saleOutcome === 'nao_realizada' && ' · Não aprovada'}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-mono-tabular text-xs text-[#F5C451]">
                      Prev: {formatBRL(m.predictedValue)}
                    </p>
                    <p className="mt-0.5 font-mono-tabular text-xs font-semibold text-[#10F29A]">
                      {m.realizedValue !== null ? formatBRL(m.realizedValue) : '—'}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead>
                  <tr className="border-b border-white/[0.08] text-xs text-zinc-400">
                    <th className="pb-2.5 font-medium">Cliente</th>
                    <th className="pb-2.5 font-medium">Data da Reunião</th>
                    <th className="pb-2.5 text-right font-medium">Valor Previsto</th>
                    <th className="pb-2.5 text-right font-medium">Valor Vendido</th>
                    <th className="pb-2.5 pl-4 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filteredMeetings.map((m) => (
                    <tr key={m.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 pr-3 font-medium text-white">{m.clientName}</td>
                      <td className="py-3 pr-3 font-mono-tabular text-xs text-zinc-300">
                        {formatDateBR(m.date)} · {m.startTime}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono-tabular text-xs text-[#F5C451]">
                        {formatBRL(m.predictedValue)}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono-tabular text-xs">
                        {m.realizedValue !== null ? (
                          <span className="font-semibold text-[#10F29A]">
                            {formatBRL(m.realizedValue)}
                          </span>
                        ) : (
                          <span className="text-zinc-500">—</span>
                        )}
                      </td>
                      <td className="py-3 pl-4 text-xs text-zinc-300">
                        {STATUS_LABELS[m.status]}
                        {m.saleOutcome === 'nao_realizada' && ' · Venda não aprovada'}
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

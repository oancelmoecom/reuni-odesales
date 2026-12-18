import { useMemo, useState } from 'react';
import { CheckCircle2, Edit3, XCircle } from 'lucide-react';
import type { Meeting, WorkspaceData } from '../types/sales';
import { isClosedSale, isPendingSale } from '../utils/analyticsEngine';
import { formatBRL, formatDateBR } from '../utils/formatters';
import { RevenueChart } from './RevenueChart';
import type { SaleConfirmInitialMode } from './SaleConfirmModal';

interface SalesViewProps {
  workspace: WorkspaceData;
  referenceDateISO: string;
  onOpenSaleConfirm: (meeting: Meeting, initialMode?: SaleConfirmInitialMode) => void;
  onEditMeeting: (meeting: Meeting) => void;
}

export function SalesView({
  workspace,
  referenceDateISO,
  onOpenSaleConfirm,
  onEditMeeting,
}: SalesViewProps) {
  const [tab, setTab] = useState<'todas' | 'confirmadas' | 'pendentes' | 'perdidas'>('todas');

  const summary = useMemo(() => {
    let predictedTotal = 0;
    let realizedTotal = 0;
    let closedCount = 0;
    let pendingCount = 0;
    let lostCount = 0;

    for (const m of workspace.meetings) {
      if (isPendingSale(m)) {
        predictedTotal += m.predictedValue;
        pendingCount += 1;
      }
      if (isClosedSale(m)) {
        closedCount += 1;
        realizedTotal += m.realizedValue ?? 0;
      } else if (m.saleOutcome === 'nao_realizada') {
        lostCount += 1;
      }
    }

    const decided = closedCount + lostCount;
    const conversionRate = decided > 0 ? Math.round((closedCount / decided) * 100) : 0;
    const avgTicket = closedCount > 0 ? realizedTotal / closedCount : 0;

    return {
      predictedTotal,
      realizedTotal,
      closedCount,
      pendingCount,
      lostCount,
      conversionRate,
      avgTicket,
    };
  }, [workspace.meetings]);

  const rows = useMemo(() => {
    return [...workspace.meetings]
      .filter((m) => {
        if (tab === 'confirmadas') return isClosedSale(m);
        if (tab === 'pendentes') return isPendingSale(m);
        if (tab === 'perdidas') return m.saleOutcome === 'nao_realizada';
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [workspace.meetings, tab]);

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Top 4 Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <div className="tech-card-emerald rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-zinc-300">Faturamento Líquido</p>
          <p className="mt-2 font-mono-tabular text-xl font-bold text-[#10F29A] sm:text-2xl">
            {formatBRL(summary.realizedTotal)}
          </p>
          <p className="mt-1 text-[11px] text-zinc-400">{summary.closedCount} venda(s) aprovada(s)</p>
        </div>

        <div className="tech-card-gold rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-zinc-300">Previsto a Receber</p>
          <p className="mt-2 font-mono-tabular text-xl font-bold text-[#F5C451] sm:text-2xl">
            {formatBRL(summary.predictedTotal)}
          </p>
          <p className="mt-1 text-[11px] text-zinc-400">{summary.pendingCount} em aberto</p>
        </div>

        <div className="tech-card rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-zinc-300">Taxa de Aprovação</p>
          <p className="mt-2 font-mono-tabular text-xl font-bold text-white sm:text-2xl">
            {summary.conversionRate}%
          </p>
          <p className="mt-1 text-[11px] text-zinc-400">
            {summary.closedCount} aprov. · {summary.lostCount} não aprov.
          </p>
        </div>

        <div className="tech-card rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-zinc-300">Ticket Médio</p>
          <p className="mt-2 font-mono-tabular text-xl font-bold text-white sm:text-2xl">
            {formatBRL(summary.avgTicket)}
          </p>
          <p className="mt-1 text-[11px] text-zinc-400">Média por fechamento</p>
        </div>
      </div>

      {/* Circular + Line Chart */}
      <RevenueChart workspace={workspace} referenceDateISO={referenceDateISO} initialGranularity="diario" />

      {/* Sales Table / Mobile Cards */}
      <section className="tech-card rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
          <h2 className="font-display text-base font-semibold text-white">
            Controle de Vendas e Fechamentos
          </h2>
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/10 bg-[#060609] p-1">
            {(
              [
                { id: 'todas', label: 'Todas' },
                { id: 'confirmadas', label: 'Aprovadas' },
                { id: 'pendentes', label: 'Pendentes' },
                { id: 'perdidas', label: 'Não Aprovadas' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`min-h-[32px] rounded-lg px-3 py-1 text-xs font-semibold transition-all ${
                  tab === t.id
                    ? 'bg-[#F5C451] text-[#060609]'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {rows.length === 0 ? (
          <div className="py-10 text-center text-xs text-zinc-500">
            Nenhum registro de venda nesta categoria.
          </div>
        ) : (
          <>
            <div className="mt-4 space-y-3 md:hidden">
              {rows.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-white/[0.08] bg-[#060609] p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">{m.clientName}</p>
                      <p className="font-mono-tabular text-[11px] text-zinc-400">
                        {formatDateBR(m.date)} · {m.productOrService || 'Oferta padrão'}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-mono-tabular text-xs text-[#F5C451]">
                        Prev: {formatBRL(m.predictedValue)}
                      </p>
                      <p className="font-mono-tabular text-xs font-semibold text-[#10F29A]">
                        {m.realizedValue !== null ? formatBRL(m.realizedValue) : '—'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-zinc-400">
                      {m.saleOutcome === 'nao_realizada'
                        ? `Não aprovada: ${m.lossReason || 'Sem motivo'}`
                        : m.saleOutcome === 'pendente'
                          ? 'Aguardando decisão'
                          : 'Venda confirmada'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenSaleConfirm(m, 'predicted')}
                        className="rounded-lg border border-[#10F29A]/35 bg-[#10F29A]/10 px-2.5 py-1 text-[11px] font-semibold text-[#10F29A]"
                      >
                        Confirmar
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenSaleConfirm(m, 'not_closed')}
                        className="rounded-lg border border-[#FF4D6D]/35 bg-[#FF4D6D]/10 px-2.5 py-1 text-[11px] font-semibold text-[#FF4D6D]"
                      >
                        Não Aprovada
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 hidden overflow-x-auto md:block">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead>
                  <tr className="border-b border-white/[0.08] text-xs text-zinc-400">
                    <th className="pb-2.5 font-medium">Cliente</th>
                    <th className="pb-2.5 font-medium">Data</th>
                    <th className="pb-2.5 font-medium">Oferta</th>
                    <th className="pb-2.5 text-right font-medium">Previsto</th>
                    <th className="pb-2.5 text-right font-medium">Vendido</th>
                    <th className="pb-2.5 pl-4 font-medium">Resultado</th>
                    <th className="pb-2.5 text-right font-medium">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {rows.map((m) => (
                    <tr key={m.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 pr-3 font-medium text-white">{m.clientName}</td>
                      <td className="py-3 pr-3 font-mono-tabular text-xs text-zinc-300">
                        {formatDateBR(m.date)}
                      </td>
                      <td className="py-3 pr-3 text-xs text-zinc-400">
                        {m.productOrService || '—'}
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
                      <td className="py-3 pl-4 pr-3 text-xs">
                        {m.saleOutcome === 'realizada_previsto' && (
                          <span className="inline-flex items-center gap-1 text-[#10F29A]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Valor previsto
                          </span>
                        )}
                        {m.saleOutcome === 'realizada_diferente' && (
                          <span className="inline-flex items-center gap-1 text-[#F5C451]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Valor ajustado
                          </span>
                        )}
                        {m.saleOutcome === 'nao_realizada' && (
                          <span className="inline-flex items-center gap-1 text-[#FF4D6D]">
                            <XCircle className="h-3.5 w-3.5" />
                            {m.lossReason || 'Venda não aprovada'}
                          </span>
                        )}
                        {m.saleOutcome === 'pendente' && (
                          <span className="text-zinc-400">Pendente</span>
                        )}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenSaleConfirm(m, 'predicted')}
                            className="min-h-[32px] rounded-lg border border-[#10F29A]/35 bg-[#10F29A]/10 px-2.5 py-1 text-xs font-medium text-[#10F29A] hover:bg-[#10F29A]/20"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenSaleConfirm(m, 'not_closed')}
                            className="min-h-[32px] rounded-lg border border-[#FF4D6D]/35 bg-[#FF4D6D]/10 px-2.5 py-1 text-xs font-medium text-[#FF4D6D] hover:bg-[#FF4D6D]/20"
                          >
                            Não Aprovada
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditMeeting(m)}
                            aria-label={`Editar detalhes de ${m.clientName}`}
                            className="inline-flex min-h-[32px] items-center justify-center rounded-lg border border-white/10 p-1.5 text-zinc-300 hover:text-white"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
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

import { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Edit3,
  MessageCircle,
  Plus,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { Meeting, MeetingStatus } from '../types/sales';
import { formatBRL, formatDateBR, sanitizePhoneForWhatsApp } from '../utils/formatters';
import type { SaleConfirmInitialMode } from './SaleConfirmModal';

interface MeetingsViewProps {
  meetings: Meeting[];
  onNewMeeting: () => void;
  onEditMeeting: (meeting: Meeting) => void;
  onCancelMeeting: (meeting: Meeting) => void;
  onOpenSaleConfirm: (meeting: Meeting, initialMode?: SaleConfirmInitialMode) => void;
  onRequestDelete: (meeting: Meeting) => void;
}

const STATUS_LABELS: Record<MeetingStatus, string> = {
  agendada: 'Agendada',
  confirmada: 'Confirmada',
  realizada: 'Realizada',
  cancelada: 'Cancelada',
  nao_compareceu: 'Cliente não compareceu',
};

export function MeetingsView({
  meetings,
  onNewMeeting,
  onEditMeeting,
  onCancelMeeting,
  onOpenSaleConfirm,
  onRequestDelete,
}: MeetingsViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('todos');

  const filtered = useMemo(() => {
    return [...meetings]
      .filter((m) => {
        if (statusFilter !== 'todos' && m.status !== statusFilter) return false;
        if (search.trim()) {
          const q = search.trim().toLowerCase();
          return (
            m.clientName.toLowerCase().includes(q) ||
            m.productOrService.toLowerCase().includes(q) ||
            m.clientPhone.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return b.startTime.localeCompare(a.startTime);
      });
  }, [meetings, search, statusFilter]);

  return (
    <div className="space-y-5">
      <div className="tech-card flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[210px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por cliente, telefone ou serviço..."
              aria-label="Buscar reuniões"
              className="w-full rounded-xl border border-white/10 bg-[#060609] py-2 pr-3 pl-9 text-sm text-white placeholder:text-zinc-600 focus:border-[#F5C451] focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filtrar por status da reunião"
            className="min-h-[40px] rounded-xl border border-white/10 bg-[#060609] px-3 py-2 text-xs text-white focus:border-[#F5C451] focus:outline-none"
          >
            <option value="todos">Todos os status</option>
            {Object.entries(STATUS_LABELS).map(([val, label]) => (
              <option key={val} value={val}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={onNewMeeting}
          className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#F5C451] to-[#D99B26] px-4 py-2 text-xs font-bold text-[#060609] shadow-[0_0_16px_rgba(245,196,81,0.25)] transition-all hover:brightness-110"
        >
          <Plus className="h-4 w-4" />
          Nova Reunião
        </button>
      </div>

      <div className="tech-card rounded-2xl p-4 sm:p-5">
        {filtered.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm text-zinc-300">Nenhuma reunião encontrada.</p>
            <p className="mt-1 text-xs text-zinc-500">
              Cadastre uma nova reunião ou ajuste os filtros de busca.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Proportional Cards */}
            <div className="space-y-3 md:hidden">
              {filtered.map((m) => {
                const waDigits = sanitizePhoneForWhatsApp(m.clientPhone);
                return (
                  <div
                    key={m.id}
                    className="rounded-xl border border-white/[0.08] bg-[#060609] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">{m.clientName}</p>
                        <p className="mt-0.5 font-mono-tabular text-[11px] text-zinc-400">
                          {formatDateBR(m.date)} · {m.startTime}
                        </p>
                        {m.clientPhone && (
                          <div className="mt-1 flex items-center gap-2 text-xs text-zinc-400">
                            <span className="font-mono-tabular">{m.clientPhone}</span>
                            {waDigits && (
                              <a
                                href={`https://wa.me/${waDigits}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[#10F29A] hover:underline"
                              >
                                <MessageCircle className="h-3 w-3" />
                                WhatsApp
                              </a>
                            )}
                          </div>
                        )}
                        {m.productOrService && (
                          <p className="mt-1 text-xs text-zinc-400">{m.productOrService}</p>
                        )}
                      </div>

                      <div className="shrink-0 text-right">
                        <span
                          className={`text-[11px] font-medium ${
                            m.status === 'realizada'
                              ? 'text-[#10F29A]'
                              : m.status === 'cancelada' || m.status === 'nao_compareceu'
                                ? 'text-[#FF4D6D]'
                                : 'text-[#F5C451]'
                          }`}
                        >
                          {STATUS_LABELS[m.status]}
                        </span>
                        <p className="mt-1 font-mono-tabular text-xs text-[#F5C451]">
                          Prev: {formatBRL(m.predictedValue)}
                        </p>
                        {m.realizedValue !== null ? (
                          <p className="mt-0.5 font-mono-tabular text-xs font-semibold text-[#10F29A]">
                            {formatBRL(m.realizedValue)}
                          </p>
                        ) : m.saleOutcome === 'nao_realizada' ? (
                          <p className="mt-0.5 text-[11px] font-medium text-[#FF4D6D]">
                            Não aprovada
                          </p>
                        ) : (
                          <p className="mt-0.5 text-[11px] text-zinc-500">Pendente</p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onOpenSaleConfirm(m, 'predicted')}
                        className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-[#10F29A]/35 bg-[#10F29A]/10 px-2.5 py-1.5 text-xs font-semibold text-[#10F29A] hover:bg-[#10F29A]/20"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        Confirmar Venda
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenSaleConfirm(m, 'not_closed')}
                        className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-[#FF4D6D]/35 bg-[#FF4D6D]/10 px-2.5 py-1.5 text-xs font-semibold text-[#FF4D6D] hover:bg-[#FF4D6D]/20"
                      >
                        <XCircle className="h-3.5 w-3.5 shrink-0" />
                        Não Aprovada
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-white/[0.06] pt-2">
                      {m.status !== 'cancelada' && (
                        <button
                          type="button"
                          onClick={() => onCancelMeeting(m)}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1 text-xs text-zinc-300 hover:border-[#FF4D6D]/40 hover:text-[#FF4D6D]"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          Cancelar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onEditMeeting(m)}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1 text-xs text-zinc-300 hover:bg-white/5 hover:text-white"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestDelete(m)}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#FF4D6D]/30 px-2.5 py-1 text-xs text-[#FF4D6D] hover:bg-[#FF4D6D]/15"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Excluir
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[980px] text-left text-sm">
                <thead>
                  <tr className="border-b border-white/[0.08] text-xs text-zinc-400">
                    <th className="pb-3 font-medium">Cliente & Contato</th>
                    <th className="pb-3 font-medium">Data & Hora</th>
                    <th className="pb-3 font-medium">Produto / Serviço</th>
                    <th className="pb-3 font-medium">Status</th>
                    <th className="pb-3 text-right font-medium">Previsto</th>
                    <th className="pb-3 text-right font-medium">Realizado</th>
                    <th className="pb-3 text-right font-medium">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filtered.map((m) => {
                    const waDigits = sanitizePhoneForWhatsApp(m.clientPhone);
                    return (
                      <tr key={m.id} className="transition-colors hover:bg-white/[0.02]">
                        <td className="py-3.5 pr-3">
                          <p className="whitespace-nowrap font-medium text-white">{m.clientName}</p>
                          {m.clientPhone && (
                            <div className="mt-0.5 flex items-center gap-2 whitespace-nowrap text-xs text-zinc-400">
                              <span className="font-mono-tabular whitespace-nowrap">{m.clientPhone}</span>
                              {waDigits && (
                                <a
                                  href={`https://wa.me/${waDigits}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  aria-label={`Conversar no WhatsApp com ${m.clientName}`}
                                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[#10F29A] hover:underline"
                                >
                                  <MessageCircle className="h-3 w-3 shrink-0" />
                                  WhatsApp
                                </a>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="whitespace-nowrap py-3.5 pr-3 font-mono-tabular text-xs text-zinc-300">
                          {formatDateBR(m.date)} · {m.startTime}
                        </td>
                        <td className="py-3.5 pr-3 text-xs text-zinc-300">
                          {m.productOrService || '—'}
                        </td>
                        <td className="whitespace-nowrap py-3.5 pr-3 text-xs">
                          <span
                            className={
                              m.status === 'realizada'
                                ? 'text-[#10F29A]'
                                : m.status === 'cancelada' || m.status === 'nao_compareceu'
                                  ? 'text-[#FF4D6D]'
                                  : 'text-[#F5C451]'
                            }
                          >
                            {STATUS_LABELS[m.status]}
                          </span>
                        </td>
                        <td className="whitespace-nowrap py-3.5 pr-3 text-right font-mono-tabular text-xs text-[#F5C451]">
                          {formatBRL(m.predictedValue)}
                        </td>
                        <td className="whitespace-nowrap py-3.5 pr-3 text-right font-mono-tabular text-xs">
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
                        <td className="whitespace-nowrap py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onOpenSaleConfirm(m, 'predicted')}
                              aria-label={`Confirmar venda de ${m.clientName}`}
                              className="inline-flex min-h-[32px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#10F29A]/35 bg-[#10F29A]/10 px-2.5 py-1 text-xs font-medium text-[#10F29A] hover:bg-[#10F29A]/20"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              Confirmar Venda
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenSaleConfirm(m, 'not_closed')}
                              aria-label={`Venda não aprovada para ${m.clientName}`}
                              className="inline-flex min-h-[32px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#FF4D6D]/35 bg-[#FF4D6D]/10 px-2.5 py-1 text-xs font-medium text-[#FF4D6D] hover:bg-[#FF4D6D]/20"
                            >
                              <XCircle className="h-3.5 w-3.5 shrink-0" />
                              Venda Não Aprovada
                            </button>
                            {m.status !== 'cancelada' && (
                              <button
                                type="button"
                                onClick={() => onCancelMeeting(m)}
                                aria-label={`Cancelar reunião de ${m.clientName}`}
                                title="Cancelar reunião"
                                className="inline-flex min-h-[32px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-white/15 px-2.5 py-1 text-xs font-medium text-zinc-300 hover:border-[#FF4D6D]/40 hover:text-[#FF4D6D]"
                              >
                                <Ban className="h-3.5 w-3.5 shrink-0" />
                                Cancelar
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onEditMeeting(m)}
                              aria-label={`Editar reunião de ${m.clientName}`}
                              className="inline-flex min-h-[32px] items-center justify-center rounded-lg border border-white/10 p-1.5 text-zinc-300 hover:bg-white/5 hover:text-white"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRequestDelete(m)}
                              aria-label={`Excluir reunião de ${m.clientName}`}
                              className="inline-flex min-h-[32px] items-center justify-center rounded-lg border border-[#FF4D6D]/30 p-1.5 text-[#FF4D6D] hover:bg-[#FF4D6D]/15"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

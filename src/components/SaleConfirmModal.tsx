import React, { useEffect, useState } from 'react';
import { CheckCircle2, DollarSign, X, XCircle } from 'lucide-react';
import type { Meeting } from '../types/sales';
import { formatBRL, formatDateBR } from '../utils/formatters';

export type SaleConfirmInitialMode = 'predicted' | 'different' | 'not_closed';

interface SaleConfirmModalProps {
  open: boolean;
  meeting: Meeting | null;
  initialMode?: SaleConfirmInitialMode;
  onClose: () => void;
  onConfirmSale: (meetingId: string, finalValue: number) => void;
  onMarkNotClosed: (meetingId: string, reason: string) => void;
}

export function SaleConfirmModal({
  open,
  meeting,
  initialMode,
  onClose,
  onConfirmSale,
  onMarkNotClosed,
}: SaleConfirmModalProps) {
  const [mode, setMode] = useState<SaleConfirmInitialMode>('predicted');
  const [customValueStr, setCustomValueStr] = useState('');
  const [lossReason, setLossReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !meeting) return;
    setError(null);
    if (initialMode) {
      setMode(initialMode);
      setCustomValueStr(String(meeting.realizedValue ?? meeting.predictedValue));
      setLossReason(meeting.lossReason ?? '');
      return;
    }
    if (meeting.saleOutcome === 'realizada_diferente') {
      setMode('different');
      setCustomValueStr(String(meeting.realizedValue ?? meeting.predictedValue));
    } else if (meeting.saleOutcome === 'nao_realizada') {
      setMode('not_closed');
      setLossReason(meeting.lossReason ?? '');
      setCustomValueStr(String(meeting.predictedValue));
    } else {
      setMode('predicted');
      setCustomValueStr(String(meeting.predictedValue));
      setLossReason('');
    }
  }, [open, meeting, initialMode]);

  if (!open || !meeting) return null;

  const parsedCustom = Number(customValueStr.replace(',', '.'));
  const effectiveDiff =
    mode === 'different' && Number.isFinite(parsedCustom)
      ? parsedCustom - meeting.predictedValue
      : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'predicted') {
      onConfirmSale(meeting.id, meeting.predictedValue);
      return;
    }

    if (mode === 'different') {
      if (Number.isNaN(parsedCustom) || parsedCustom <= 0) {
        setError('Informe um valor final vendido maior que zero.');
        return;
      }
      onConfirmSale(meeting.id, parsedCustom);
      return;
    }

    onMarkNotClosed(meeting.id, lossReason.trim() || 'Venda não aprovada');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sale-confirm-title"
    >
      <div className="tech-card w-full max-w-lg rounded-2xl p-6">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h2 id="sale-confirm-title" className="font-display text-lg font-semibold text-white">
              Fechamento da Reunião
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              {meeting.clientName} · {formatDateBR(meeting.date)} às {meeting.startTime}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de confirmação de venda"
            className="rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-white/5 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 flex items-center justify-between rounded-xl border border-[#F5C451]/35 bg-[#060609] px-4 py-3">
          <span className="text-xs text-zinc-400">Valor originalmente previsto</span>
          <span className="font-mono-tabular text-base font-semibold text-[#F5C451]">
            {formatBRL(meeting.predictedValue)}
          </span>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <button
            type="button"
            onClick={() => setMode('predicted')}
            className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-all ${
              mode === 'predicted'
                ? 'border-[#10F29A]/60 bg-[#10F29A]/10 shadow-[0_0_20px_rgba(16,242,154,0.12)]'
                : 'border-white/10 bg-[#060609] hover:border-white/20'
            }`}
          >
            <CheckCircle2
              className={`mt-0.5 h-5 w-5 shrink-0 ${
                mode === 'predicted' ? 'text-[#10F29A]' : 'text-zinc-500'
              }`}
            />
            <div>
              <p className="text-sm font-semibold text-white">1. Confirmar Venda (Valor Previsto)</p>
              <p className="mt-0.5 text-xs text-zinc-400">
                Confirmar venda automaticamente por {formatBRL(meeting.predictedValue)}.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMode('different')}
            className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-all ${
              mode === 'different'
                ? 'border-[#F5C451]/70 bg-[#F5C451]/10 shadow-[0_0_20px_rgba(245,196,81,0.12)]'
                : 'border-white/10 bg-[#060609] hover:border-white/20'
            }`}
          >
            <DollarSign
              className={`mt-0.5 h-5 w-5 shrink-0 ${
                mode === 'different' ? 'text-[#F5C451]' : 'text-zinc-500'
              }`}
            />
            <div>
              <p className="text-sm font-semibold text-white">
                2. Confirmar Venda com Valor Diferente
              </p>
              <p className="mt-0.5 text-xs text-zinc-400">
                Ajustar o valor final fechado mantendo o registro original.
              </p>
            </div>
          </button>

          {mode === 'different' && (
            <div className="rounded-xl border border-white/10 bg-[#060609] p-3.5">
              <label
                htmlFor="sale-final-value"
                className="mb-1.5 block text-xs font-medium text-zinc-300"
              >
                Valor final vendido (R$)
              </label>
              <input
                id="sale-final-value"
                type="number"
                step="0.01"
                min="0"
                value={customValueStr}
                onChange={(e) => setCustomValueStr(e.target.value)}
                placeholder="97,00"
                className="w-full rounded-lg border border-white/10 bg-[#11131c] px-3.5 py-2.5 text-sm text-white tabular-nums focus:border-[#F5C451] focus:outline-none"
              />
              {Number.isFinite(parsedCustom) && parsedCustom > 0 && (
                <p className="mt-2 text-xs text-zinc-400">
                  Diferença sobre o previsto:{' '}
                  <span
                    className={`font-mono-tabular font-semibold ${
                      effectiveDiff >= 0 ? 'text-[#10F29A]' : 'text-[#FF4D6D]'
                    }`}
                  >
                    {effectiveDiff >= 0 ? '+' : ''}
                    {formatBRL(effectiveDiff)}
                  </span>
                </p>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setMode('not_closed')}
            className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-all ${
              mode === 'not_closed'
                ? 'border-[#FF4D6D]/60 bg-[#FF4D6D]/10 shadow-[0_0_20px_rgba(255,77,109,0.12)]'
                : 'border-white/10 bg-[#060609] hover:border-white/20'
            }`}
          >
            <XCircle
              className={`mt-0.5 h-5 w-5 shrink-0 ${
                mode === 'not_closed' ? 'text-[#FF4D6D]' : 'text-zinc-500'
              }`}
            />
            <div>
              <p className="text-sm font-semibold text-white">3. Venda Não Aprovada</p>
              <p className="mt-0.5 text-xs text-zinc-400">
                Registrar que a venda não foi aprovada e não somar ao faturamento líquido.
              </p>
            </div>
          </button>

          {mode === 'not_closed' && (
            <div className="rounded-xl border border-white/10 bg-[#060609] p-3.5">
              <label
                htmlFor="sale-loss-reason"
                className="mb-1.5 block text-xs font-medium text-zinc-300"
              >
                Motivo (opcional)
              </label>
              <input
                id="sale-loss-reason"
                type="text"
                value={lossReason}
                onChange={(e) => setLossReason(e.target.value)}
                placeholder="Ex: Crédito recusado, achou caro, decidiu adiar..."
                className="w-full rounded-lg border border-white/10 bg-[#11131c] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-[#FF4D6D] focus:outline-none"
              />
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-500/35 bg-red-500/10 px-3.5 py-2 text-xs text-red-200"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-white/10 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-lg border border-white/10 px-4 py-2 text-sm font-medium text-zinc-300 transition-colors hover:bg-white/5 hover:text-white"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className={`min-h-[40px] rounded-lg px-5 py-2 text-sm font-semibold transition-all ${
                mode === 'not_closed'
                  ? 'bg-[#FF4D6D] text-white shadow-[0_0_18px_rgba(255,77,109,0.28)] hover:bg-[#ff6681]'
                  : 'bg-[#10F29A] text-[#060609] shadow-[0_0_18px_rgba(16,242,154,0.28)] hover:bg-[#3df7af]'
              }`}
            >
              {mode === 'not_closed' ? 'Confirmar Não Aprovada' : 'Confirmar Venda'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

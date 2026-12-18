import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Ban,
  Calendar,
  CheckCircle2,
  PackagePlus,
  Plus,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type { Client, Meeting, ProductOffer, WorkspaceSettings } from '../types/sales';
import { findTimeConflict, formatLongDatePT } from '../utils/calendarMath';
import { formatBRL } from '../utils/formatters';
import type { MeetingFormInput } from '../utils/salesEngine';
import type { SaleConfirmInitialMode } from './SaleConfirmModal';

interface MeetingModalProps {
  open: boolean;
  initialDate: string;
  editingMeeting: Meeting | null;
  prefillClient?: { clientId?: string; clientName: string; clientPhone: string } | null;
  allMeetings: Meeting[];
  clients: Client[];
  products: ProductOffer[];
  settings?: WorkspaceSettings;
  googleCalendarConnected: boolean;
  onClose: () => void;
  onSave: (input: MeetingFormInput, syncToGoogle: boolean) => Promise<void>;
  onAddProduct: (name: string, defaultPrice?: number) => void;
  onRemoveProduct: (productId: string) => void;
  onConnectGoogle?: () => Promise<void>;
  onCancelMeeting?: (meeting: Meeting) => void;
  onOpenSaleConfirm: (meeting: Meeting, initialMode?: SaleConfirmInitialMode) => void;
  onRequestDelete: (meeting: Meeting) => void;
}

function addMinutesToHHMM(hhmm: string, mins: number): string {
  const [hStr, mStr] = hhmm.split(':');
  const total = Math.min(23 * 60 + 59, (Number(hStr) || 0) * 60 + (Number(mStr) || 0) + mins);
  const hh = String(Math.floor(total / 60)).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function MeetingModal({
  open,
  initialDate,
  editingMeeting,
  prefillClient,
  allMeetings,
  clients,
  products,
  settings,
  googleCalendarConnected,
  onClose,
  onSave,
  onAddProduct,
  onRemoveProduct,
  onConnectGoogle,
  onCancelMeeting,
  onOpenSaleConfirm,
  onRequestDelete,
}: MeetingModalProps) {
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [date, setDate] = useState(initialDate);
  const [startTime, setStartTime] = useState('14:00');
  const [productOrService, setProductOrService] = useState('');
  const [predictedValueStr, setPredictedValueStr] = useState('');
  const [notes, setNotes] = useState('');
  const [syncToGoogle, setSyncToGoogle] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Quick product creation drawer inside modal
  const [showNewProductForm, setShowNewProductForm] = useState(false);
  const [newProductName, setNewProductName] = useState('');
  const [newProductPriceStr, setNewProductPriceStr] = useState('');

  const blockTimeConflicts = settings?.blockTimeConflicts ?? true;
  const defaultDurationMin = settings?.defaultMeetingDurationMin ?? 60;

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    setShowNewProductForm(false);
    setNewProductName('');
    setNewProductPriceStr('');

    if (editingMeeting) {
      setClientName(editingMeeting.clientName);
      setClientPhone(editingMeeting.clientPhone);
      setDate(editingMeeting.date);
      setStartTime(editingMeeting.startTime);
      setProductOrService(editingMeeting.productOrService);
      setPredictedValueStr(String(editingMeeting.predictedValue));
      setNotes(editingMeeting.notes);
      setSyncToGoogle(Boolean(editingMeeting.googleEventId) || googleCalendarConnected);
    } else {
      setClientName(prefillClient?.clientName ?? '');
      setClientPhone(prefillClient?.clientPhone ?? '');
      setDate(initialDate);

      const workStart = settings?.workdayStartTime || '08:00';
      const workEnd = settings?.workdayEndTime || '20:00';
      const startHour = Number(workStart.split(':')[0]) || 8;
      const endHour = Number(workEnd.split(':')[0]) || 20;
      const candidateSlots: Array<[string, string]> = [];
      for (let h = startHour; h < endHour; h++) {
        const s = `${String(h).padStart(2, '0')}:00`;
        const e = addMinutesToHHMM(s, defaultDurationMin);
        if (e <= workEnd) candidateSlots.push([s, e]);
      }
      if (candidateSlots.length === 0) {
        candidateSlots.push(['14:00', addMinutesToHHMM('14:00', defaultDurationMin)]);
      }

      const freeSlot =
        candidateSlots.find(
          ([s, e]) => !findTimeConflict(allMeetings, { date: initialDate, startTime: s, endTime: e })
        ) ?? candidateSlots[0];
      setStartTime(freeSlot[0]);
      setProductOrService('');
      setPredictedValueStr('');
      setNotes('');
      setSyncToGoogle(googleCalendarConnected);
    }
  }, [
    open,
    editingMeeting,
    initialDate,
    googleCalendarConnected,
    allMeetings,
    prefillClient,
    settings,
    defaultDurationMin,
  ]);

  const computedEndTime = useMemo(
    () => addMinutesToHHMM(startTime, defaultDurationMin),
    [startTime, defaultDurationMin]
  );

  const effectiveStatus = editingMeeting ? editingMeeting.status : 'agendada';

  const conflict = useMemo(() => {
    if (
      !open ||
      !blockTimeConflicts ||
      effectiveStatus === 'cancelada' ||
      effectiveStatus === 'nao_compareceu'
    ) {
      return null;
    }
    return findTimeConflict(allMeetings, {
      id: editingMeeting?.id,
      date,
      startTime,
      endTime: computedEndTime,
    });
  }, [
    open,
    blockTimeConflicts,
    allMeetings,
    editingMeeting?.id,
    date,
    startTime,
    computedEndTime,
    effectiveStatus,
  ]);

  const handleClientNameChange = (value: string) => {
    setClientName(value);
    const matched = clients.find((c) => c.name.toLowerCase() === value.trim().toLowerCase());
    if (matched && !clientPhone) {
      setClientPhone(matched.phone);
    }
  };

  const handleSelectProduct = (product: ProductOffer) => {
    setProductOrService(product.name);
    if (product.defaultPrice !== undefined && product.defaultPrice > 0) {
      setPredictedValueStr(String(product.defaultPrice));
    }
  };

  const handleCreateProductInline = () => {
    const trimmed = newProductName.trim();
    if (!trimmed) return;
    const parsedPrice =
      newProductPriceStr.trim() !== ''
        ? Math.max(0, Number(newProductPriceStr.replace(',', '.')) || 0)
        : undefined;
    onAddProduct(trimmed, parsedPrice);
    setProductOrService(trimmed);
    if (parsedPrice !== undefined && parsedPrice > 0) {
      setPredictedValueStr(String(parsedPrice));
    }
    setNewProductName('');
    setNewProductPriceStr('');
    setShowNewProductForm(false);
  };

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!clientName.trim()) {
      setFormError('Informe o nome do cliente.');
      return;
    }
    if (!startTime) {
      setFormError('Informe o horário de início.');
      return;
    }
    if (conflict) {
      setFormError(
        `Conflito de horário detectado com ${conflict.clientName} (início às ${conflict.startTime}). Escolha outro horário.`
      );
      return;
    }

    const parsedValue = Number(predictedValueStr.replace(',', '.'));
    if (Number.isNaN(parsedValue) || parsedValue < 0) {
      setFormError('Informe um valor previsto válido.');
      return;
    }

    setSubmitting(true);
    try {
      await onSave(
        {
          id: editingMeeting?.id,
          clientId: editingMeeting?.clientId,
          clientName: clientName.trim(),
          clientPhone: clientPhone.trim(),
          date,
          startTime,
          endTime: computedEndTime,
          productOrService: productOrService.trim(),
          predictedValue: parsedValue,
          notes: notes.trim(),
          status: editingMeeting ? editingMeeting.status : 'agendada',
          googleEventId: editingMeeting?.googleEventId,
        },
        syncToGoogle
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao salvar reunião.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="meeting-modal-title"
    >
      <div className="tech-card max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h2 id="meeting-modal-title" className="font-display text-lg font-semibold text-white">
              {editingMeeting ? 'Editar Reunião e Atendimento' : 'Nova Reunião Comercial'}
            </h2>
            <p className="mt-0.5 text-xs text-[#F5C451]">{formatLongDatePT(date)}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de reunião"
            className="rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-white/5 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Sale & Status summary banner if editing existing meeting */}
        {editingMeeting && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#060609] p-3.5">
            <div className="text-xs">
              <span className="text-zinc-400">Situação: </span>
              {editingMeeting.status === 'cancelada' ? (
                <span className="font-medium text-[#FF4D6D]">Reunião cancelada</span>
              ) : editingMeeting.saleOutcome === 'pendente' ? (
                <span className="font-medium text-[#F5C451]">
                  Agendada · Previsto {formatBRL(editingMeeting.predictedValue)}
                </span>
              ) : editingMeeting.saleOutcome === 'realizada_previsto' ||
                editingMeeting.saleOutcome === 'realizada_diferente' ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-[#10F29A]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Venda aprovada: {formatBRL(editingMeeting.realizedValue ?? 0)}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-medium text-[#FF4D6D]">
                  <XCircle className="h-3.5 w-3.5" />
                  Venda não aprovada · {editingMeeting.lossReason || 'Sem motivo registrado'}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenSaleConfirm(editingMeeting, 'predicted')}
                className="min-h-[34px] rounded-lg border border-[#10F29A]/40 bg-[#10F29A]/10 px-3 py-1.5 text-xs font-semibold text-[#10F29A] transition-colors hover:bg-[#10F29A]/20"
              >
                Confirmar Venda
              </button>
              <button
                type="button"
                onClick={() => onOpenSaleConfirm(editingMeeting, 'not_closed')}
                className="min-h-[34px] rounded-lg border border-[#FF4D6D]/40 bg-[#FF4D6D]/10 px-3 py-1.5 text-xs font-semibold text-[#FF4D6D] transition-colors hover:bg-[#FF4D6D]/20"
              >
                Venda Não Aprovada
              </button>
              {onCancelMeeting && editingMeeting.status !== 'cancelada' && (
                <button
                  type="button"
                  onClick={() => onCancelMeeting(editingMeeting)}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-zinc-200 transition-colors hover:border-[#FF4D6D]/40 hover:text-[#FF4D6D]"
                >
                  <Ban className="h-3.5 w-3.5" />
                  Cancelar Reunião
                </button>
              )}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="mtg-client" className="mb-1.5 block text-xs font-medium text-zinc-300">
                Nome do cliente *
              </label>
              <input
                id="mtg-client"
                type="text"
                list="reuniao-sales-clients-list"
                value={clientName}
                onChange={(e) => handleClientNameChange(e.target.value)}
                placeholder="Ex: João Silva"
                className="w-full rounded-xl border border-white/10 bg-[#060609] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-[#F5C451] focus:outline-none"
              />
              <datalist id="reuniao-sales-clients-list">
                {clients.map((c) => (
                  <option key={c.id} value={c.name} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="mtg-phone" className="mb-1.5 block text-xs font-medium text-zinc-300">
                Telefone ou WhatsApp
              </label>
              <input
                id="mtg-phone"
                type="tel"
                value={clientPhone}
                onChange={(e) => setClientPhone(e.target.value)}
                placeholder="(11) 99999-9999"
                className="w-full rounded-xl border border-white/10 bg-[#060609] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-[#F5C451] focus:outline-none"
              />
            </div>
          </div>

          {/* Only Date and Start Time (no end time input) */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="mtg-date" className="mb-1.5 block text-xs font-medium text-zinc-300">
                Data da reunião *
              </label>
              <input
                id="mtg-date"
                type="date"
                min="2026-01-01"
                max="2030-12-31"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#060609] px-3.5 py-2.5 text-sm text-white tabular-nums focus:border-[#F5C451] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="mtg-start" className="mb-1.5 block text-xs font-medium text-zinc-300">
                Horário de início *
              </label>
              <input
                id="mtg-start"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#060609] px-3.5 py-2.5 text-sm text-white tabular-nums focus:border-[#F5C451] focus:outline-none"
              />
            </div>
          </div>

          {conflict && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <div>
                <p className="font-semibold text-red-200">Conflito de horário detectado</p>
                <p className="mt-0.5">
                  Já existe uma reunião marcada com <strong>{conflict.clientName}</strong> às{' '}
                  {conflict.startTime}. Escolha outro horário para evitar sobreposição.
                </p>
              </div>
            </div>
          )}

          {/* Product / Course Quick Selector + Predicted Value */}
          <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#060609]/60 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="mtg-product" className="text-xs font-medium text-zinc-300">
                Produto, treinamento ou curso oferecido
              </label>
              <button
                type="button"
                onClick={() => setShowNewProductForm((prev) => !prev)}
                className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-[#F5C451]/40 bg-[#F5C451]/10 px-2.5 py-1 text-[11px] font-semibold text-[#F5C451] transition-colors hover:bg-[#F5C451]/20"
              >
                <PackagePlus className="h-3.5 w-3.5" />
                {showNewProductForm ? 'Fechar cadastro' : '+ Criar Produto / Curso'}
              </button>
            </div>

            {showNewProductForm && (
              <div className="grid grid-cols-1 gap-2 rounded-xl border border-[#F5C451]/25 bg-[#0c0d13] p-3 sm:grid-cols-12">
                <input
                  type="text"
                  value={newProductName}
                  onChange={(e) => setNewProductName(e.target.value)}
                  placeholder="Nome (ex: Treinamento Elite, Curso X)"
                  aria-label="Nome do novo produto ou curso"
                  className="rounded-lg border border-white/10 bg-[#060609] px-3 py-2 text-xs text-white placeholder:text-zinc-600 focus:border-[#F5C451] focus:outline-none sm:col-span-6"
                />
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={newProductPriceStr}
                  onChange={(e) => setNewProductPriceStr(e.target.value)}
                  placeholder="Valor padrão R$ (opcional)"
                  aria-label="Valor padrão do produto"
                  className="rounded-lg border border-white/10 bg-[#060609] px-3 py-2 text-xs text-white tabular-nums placeholder:text-zinc-600 focus:border-[#F5C451] focus:outline-none sm:col-span-3"
                />
                <button
                  type="button"
                  onClick={handleCreateProductInline}
                  className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg bg-[#F5C451] px-3 py-1.5 text-xs font-bold text-[#060609] hover:brightness-110 sm:col-span-3"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Salvar na lista
                </button>
              </div>
            )}

            {/* Quick-Click Saved Products / Courses */}
            {products.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] text-zinc-400">
                  Toque para selecionar rapidamente:
                </p>
                <div className="flex flex-wrap gap-2">
                  {products.map((prod) => {
                    const isSelected =
                      productOrService.trim().toLowerCase() === prod.name.trim().toLowerCase();
                    return (
                      <div
                        key={prod.id}
                        className={`inline-flex items-center overflow-hidden rounded-lg border transition-all ${
                          isSelected
                            ? 'border-[#F5C451] bg-[#F5C451]/15 text-[#F5C451]'
                            : 'border-white/10 bg-[#0c0d13] text-zinc-200 hover:border-white/25'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectProduct(prod)}
                          className="inline-flex min-h-[34px] items-center gap-2 px-3 py-1 text-xs font-medium whitespace-nowrap"
                        >
                          <span>{prod.name}</span>
                          {prod.defaultPrice !== undefined && prod.defaultPrice > 0 && (
                            <span className="font-mono-tabular text-[11px] opacity-80">
                              {formatBRL(prod.defaultPrice)}
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveProduct(prod.id)}
                          aria-label={`Remover produto ${prod.name}`}
                          className="flex min-h-[34px] items-center border-l border-white/10 px-2 text-zinc-500 transition-colors hover:text-[#FF4D6D]"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <input
                  id="mtg-product"
                  type="text"
                  value={productOrService}
                  onChange={(e) => setProductOrService(e.target.value)}
                  placeholder="Digite o produto/curso ou clique acima"
                  className="w-full rounded-xl border border-white/10 bg-[#060609] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-[#F5C451] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="mtg-value" className="mb-1 block text-[11px] font-medium text-zinc-400 sm:hidden">
                  Valor previsto (R$)
                </label>
                <input
                  id="mtg-value"
                  type="number"
                  step="0.01"
                  min="0"
                  value={predictedValueStr}
                  onChange={(e) => setPredictedValueStr(e.target.value)}
                  placeholder="Valor previsto (R$)"
                  aria-label="Valor previsto (R$)"
                  className="w-full rounded-xl border border-white/10 bg-[#060609] px-3.5 py-2.5 text-sm text-white tabular-nums placeholder:text-zinc-600 focus:border-[#F5C451] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Google Calendar Sync (keeps connection flow flexible) */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#060609] px-3.5 py-2.5">
            <label className="flex flex-1 cursor-pointer items-center gap-2.5 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={syncToGoogle}
                disabled={!googleCalendarConnected}
                onChange={(e) => setSyncToGoogle(e.target.checked)}
                className="h-4 w-4 accent-[#F5C451]"
              />
              <Calendar className="h-4 w-4 shrink-0 text-[#F5C451]" />
              <span>
                {googleCalendarConnected
                  ? 'Sincronizar com Google Calendar'
                  : 'Conectar agenda do Google Calendar para sincronizar'}
              </span>
            </label>
            {!googleCalendarConnected && onConnectGoogle && (
              <button
                type="button"
                onClick={onConnectGoogle}
                className="min-h-[32px] shrink-0 rounded-lg border border-[#F5C451]/45 bg-[#F5C451]/10 px-3 py-1 text-xs font-semibold text-[#F5C451] hover:bg-[#F5C451]/20"
              >
                Conectar
              </button>
            )}
          </div>

          <div>
            <label htmlFor="mtg-notes" className="mb-1.5 block text-xs font-medium text-zinc-300">
              Observações <span className="text-zinc-500">(opcional)</span>
            </label>
            <textarea
              id="mtg-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Detalhes da negociação, dor do cliente, próximos passos..."
              className="w-full rounded-xl border border-white/10 bg-[#060609] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-[#F5C451] focus:outline-none"
            />
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300"
            >
              {formError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
            {editingMeeting ? (
              <button
                type="button"
                onClick={() => onRequestDelete(editingMeeting)}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-400 transition-colors hover:bg-red-500/20"
              >
                <Trash2 className="h-4 w-4" />
                Excluir Reunião
              </button>
            ) : (
              <p className="text-[11px] text-zinc-500">
                Estado inicial automático: <strong className="text-[#F5C451]">Agendada</strong>
              </p>
            )}

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] rounded-xl border border-white/10 px-4 py-2 text-sm font-medium text-zinc-300 transition-colors hover:bg-white/5 hover:text-white"
              >
                Fechar
              </button>
              <button
                type="submit"
                disabled={submitting || Boolean(conflict)}
                className="min-h-[40px] rounded-xl bg-gradient-to-r from-[#F5C451] to-[#D99B26] px-5 py-2 text-sm font-bold text-[#060609] shadow-[0_0_16px_rgba(245,196,81,0.25)] transition-all hover:brightness-110 disabled:opacity-50"
              >
                {submitting ? 'Salvando...' : editingMeeting ? 'Salvar Alterações' : 'Agendar Reunião'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

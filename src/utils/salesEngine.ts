import type {
  Client,
  FinancialAuditEntry,
  FinancialMovement,
  Meeting,
  MeetingStatus,
  ProductOffer,
  SaleOutcome,
  WorkspaceData,
} from '../types/sales';
import { findTimeConflict, isValidTimeRange } from './calendarMath';
import { formatBRL, generateId } from './formatters';

function addMinutesFallback(hhmm: string, mins: number): string {
  const [hStr, mStr] = hhmm.split(':');
  const total = Math.min(23 * 60 + 59, Math.max(0, (Number(hStr) || 0) * 60 + (Number(mStr) || 0) + mins));
  const hh = String(Math.floor(total / 60)).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function createEmptyWorkspace(): WorkspaceData {
  return {
    meetings: [],
    clients: [],
    movements: [],
    auditLog: [],
    products: [],
    settings: {
      timezone: 'America/Sao_Paulo',
      currency: 'BRL',
      monthlyGoal: 0,
      googleCalendarConnected: false,
      defaultMeetingDurationMin: 60,
      workdayStartTime: '08:00',
      workdayEndTime: '20:00',
      defaultAgendaView: 'mensal',
      blockTimeConflicts: true,
    },
  };
}

export interface MeetingFormInput {
  id?: string;
  clientId?: string;
  clientName: string;
  clientPhone: string;
  date: string;
  startTime: string;
  endTime?: string;
  productOrService: string;
  predictedValue: number;
  notes: string;
  status?: MeetingStatus;
  googleEventId?: string;
}

export function upsertProductOffer(
  workspace: WorkspaceData,
  input: { name: string; defaultPrice?: number },
  nowIso: string = new Date().toISOString()
): WorkspaceData {
  const trimmed = input.name.trim();
  if (!trimmed) return workspace;
  const current = workspace.products ?? [];
  const existingIdx = current.findIndex(
    (p) => p.name.trim().toLowerCase() === trimmed.toLowerCase()
  );
  const price =
    input.defaultPrice !== undefined && Number.isFinite(input.defaultPrice) && input.defaultPrice >= 0
      ? Number(input.defaultPrice)
      : undefined;

  if (existingIdx >= 0) {
    const updated = current.map((p, idx) =>
      idx === existingIdx
        ? {
            ...p,
            name: trimmed,
            defaultPrice: price !== undefined ? price : p.defaultPrice,
          }
        : p
    );
    return { ...workspace, products: updated };
  }

  const created: ProductOffer = {
    id: generateId('prd'),
    name: trimmed,
    defaultPrice: price,
    createdAt: nowIso,
  };
  return { ...workspace, products: [...current, created] };
}

export function deleteProductOffer(workspace: WorkspaceData, productId: string): WorkspaceData {
  const current = workspace.products ?? [];
  return {
    ...workspace,
    products: current.filter((p) => p.id !== productId),
  };
}

export function upsertClientFromMeeting(
  clients: Client[],
  name: string,
  phone: string,
  nowIso: string
): { clients: Client[]; clientId: string } {
  const normalizedName = name.trim().toLowerCase();
  const normalizedPhone = phone.replace(/\D/g, '');
  const existing = clients.find(
    (c) =>
      c.name.trim().toLowerCase() === normalizedName ||
      (normalizedPhone.length >= 8 && c.phone.replace(/\D/g, '') === normalizedPhone)
  );
  if (existing) {
    const updated = clients.map((c) =>
      c.id === existing.id
        ? {
            ...c,
            name: name.trim(),
            phone: phone.trim() || c.phone,
            updatedAt: nowIso,
          }
        : c
    );
    return { clients: updated, clientId: existing.id };
  }

  const newClient: Client = {
    id: generateId('cli'),
    name: name.trim(),
    phone: phone.trim(),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  return { clients: [newClient, ...clients], clientId: newClient.id };
}

export function upsertMeeting(
  workspace: WorkspaceData,
  input: MeetingFormInput,
  nowIso: string = new Date().toISOString()
): { workspace: WorkspaceData; meeting?: Meeting; error?: string; conflict?: Meeting } {
  const trimmedClient = input.clientName.trim();
  if (!trimmedClient) {
    return { workspace, error: 'Informe o nome do cliente.' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
    return { workspace, error: 'Data da reunião inválida.' };
  }
  const durationMin = workspace.settings.defaultMeetingDurationMin ?? 60;
  const resolvedEndTime =
    input.endTime && isValidTimeRange(input.startTime, input.endTime)
      ? input.endTime
      : addMinutesFallback(input.startTime, durationMin);
  if (!isValidTimeRange(input.startTime, resolvedEndTime)) {
    return { workspace, error: 'Horário de início inválido.' };
  }
  const resolvedStatus: MeetingStatus = input.status ?? 'agendada';
  const predictedValue = Math.max(0, Number(input.predictedValue) || 0);

  if (resolvedStatus !== 'cancelada' && resolvedStatus !== 'nao_compareceu') {
    const conflict = findTimeConflict(workspace.meetings, {
      id: input.id,
      date: input.date,
      startTime: input.startTime,
      endTime: resolvedEndTime,
    });
    if (conflict) {
      return {
        workspace,
        error: `Conflito de horário com ${conflict.clientName} (início às ${conflict.startTime}). Escolha outro horário.`,
        conflict,
      };
    }
  }

  const { clients, clientId } = upsertClientFromMeeting(
    workspace.clients,
    trimmedClient,
    input.clientPhone,
    nowIso
  );

  const existing = input.id ? workspace.meetings.find((m) => m.id === input.id) : undefined;
  let updatedMeeting: Meeting;
  let nextMeetings: Meeting[];
  let nextMovements = [...workspace.movements];
  const auditEntries: FinancialAuditEntry[] = [];

  if (existing) {
    updatedMeeting = {
      ...existing,
      clientId: input.clientId ?? clientId,
      clientName: trimmedClient,
      clientPhone: input.clientPhone.trim(),
      date: input.date,
      startTime: input.startTime,
      endTime: resolvedEndTime,
      productOrService: input.productOrService.trim(),
      predictedValue,
      notes: input.notes.trim(),
      status: resolvedStatus,
      googleEventId: input.googleEventId ?? existing.googleEventId,
      updatedAt: nowIso,
    };

    nextMeetings = workspace.meetings.map((m) => (m.id === existing.id ? updatedMeeting : m));

    // Keep linked sale movement synced without ever duplicating
    if (existing.saleId) {
      nextMovements = nextMovements.map((mov) =>
        mov.linkedMeetingId === existing.id && mov.type === 'venda'
          ? {
              ...mov,
              description: `Venda — ${updatedMeeting.clientName}${updatedMeeting.productOrService ? ` (${updatedMeeting.productOrService})` : ''}`,
              date: updatedMeeting.date,
              updatedAt: nowIso,
            }
          : mov
      );
    }

    if (existing.predictedValue !== predictedValue) {
      auditEntries.push({
        id: generateId('aud'),
        timestamp: nowIso,
        action: 'Valor previsto atualizado',
        entityType: 'meeting',
        entityId: existing.id,
        summary: `Previsão de ${trimmedClient} alterada de ${formatBRL(existing.predictedValue)} para ${formatBRL(predictedValue)}.`,
        previousValue: existing.predictedValue,
        newValue: predictedValue,
      });
    } else {
      auditEntries.push({
        id: generateId('aud'),
        timestamp: nowIso,
        action: 'Reunião editada',
        entityType: 'meeting',
        entityId: existing.id,
        summary: `Reunião com ${trimmedClient} em ${input.date} (${input.startTime}) atualizada.`,
      });
    }
  } else {
    const newId = generateId('mtg');
    updatedMeeting = {
      id: newId,
      clientId,
      clientName: trimmedClient,
      clientPhone: input.clientPhone.trim(),
      date: input.date,
      startTime: input.startTime,
      endTime: resolvedEndTime,
      productOrService: input.productOrService.trim(),
      predictedValue,
      notes: input.notes.trim(),
      status: resolvedStatus,
      saleOutcome: 'pendente',
      realizedValue: null,
      googleEventId: input.googleEventId,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    nextMeetings = [updatedMeeting, ...workspace.meetings];
    auditEntries.push({
      id: generateId('aud'),
      timestamp: nowIso,
      action: 'Reunião agendada',
      entityType: 'meeting',
      entityId: newId,
      summary: `Reunião com ${trimmedClient} em ${input.date} (${input.startTime}) com previsão de ${formatBRL(predictedValue)}.`,
      newValue: predictedValue,
    });
  }

  let nextProducts = workspace.products ?? [];
  const trimmedProduct = input.productOrService.trim();
  if (
    trimmedProduct &&
    trimmedProduct !== 'Importado do Google Calendar' &&
    trimmedProduct !== 'Importado via .ICS'
  ) {
    const existsProduct = nextProducts.some(
      (p) => p.name.trim().toLowerCase() === trimmedProduct.toLowerCase()
    );
    if (!existsProduct) {
      nextProducts = [
        ...nextProducts,
        {
          id: generateId('prd'),
          name: trimmedProduct,
          defaultPrice: predictedValue > 0 ? predictedValue : undefined,
          createdAt: nowIso,
        },
      ];
    }
  }

  return {
    workspace: {
      ...workspace,
      meetings: nextMeetings,
      clients,
      movements: nextMovements,
      products: nextProducts,
      auditLog: [...auditEntries, ...workspace.auditLog].slice(0, 300),
    },
    meeting: updatedMeeting,
  };
}

export function cancelMeeting(
  workspace: WorkspaceData,
  meetingId: string,
  nowIso: string = new Date().toISOString()
): WorkspaceData {
  const target = workspace.meetings.find((m) => m.id === meetingId);
  if (!target) return workspace;

  const updatedMeeting: Meeting = {
    ...target,
    status: 'cancelada',
    saleOutcome: 'pendente',
    realizedValue: null,
    saleId: undefined,
    saleConfirmedAt: undefined,
    updatedAt: nowIso,
  };

  const auditEntry: FinancialAuditEntry = {
    id: generateId('aud'),
    timestamp: nowIso,
    action: 'Reunião cancelada',
    entityType: 'meeting',
    entityId: meetingId,
    summary: `Reunião com ${target.clientName} em ${target.date} (${target.startTime}) foi cancelada.`,
    previousValue: target.realizedValue ?? target.predictedValue,
    newValue: 0,
  };

  return {
    ...workspace,
    meetings: workspace.meetings.map((m) => (m.id === meetingId ? updatedMeeting : m)),
    movements: workspace.movements.filter(
      (mov) => mov.linkedMeetingId !== meetingId && (!target.saleId || mov.linkedSaleId !== target.saleId)
    ),
    auditLog: [auditEntry, ...workspace.auditLog].slice(0, 300),
  };
}

export function deleteMeeting(
  workspace: WorkspaceData,
  meetingId: string,
  nowIso: string = new Date().toISOString()
): WorkspaceData {
  const target = workspace.meetings.find((m) => m.id === meetingId);
  if (!target) return workspace;

  const auditEntry: FinancialAuditEntry = {
    id: generateId('aud'),
    timestamp: nowIso,
    action: 'Reunião excluída',
    entityType: 'meeting',
    entityId: meetingId,
    summary: `Reunião com ${target.clientName} (${target.date}) removida.`,
    previousValue: target.realizedValue ?? target.predictedValue,
  };

  return {
    ...workspace,
    meetings: workspace.meetings.filter((m) => m.id !== meetingId),
    movements: workspace.movements.filter((mov) => mov.linkedMeetingId !== meetingId),
    auditLog: [auditEntry, ...workspace.auditLog].slice(0, 300),
  };
}

/**
 * Confirms a sale for a meeting (either at predicted value or at a different final value).
 * Guarantees idempotency: updating an already-confirmed sale updates the single linked sale record
 * and single linked FinancialMovement rather than double-counting.
 */
export function confirmMeetingSale(
  workspace: WorkspaceData,
  params: {
    meetingId: string;
    finalValue: number;
    predictedValueOverride?: number;
  },
  nowIso: string = new Date().toISOString()
): WorkspaceData {
  const target = workspace.meetings.find((m) => m.id === params.meetingId);
  if (!target) return workspace;

  const nextPredicted =
    params.predictedValueOverride !== undefined
      ? Math.max(0, Number(params.predictedValueOverride) || 0)
      : target.predictedValue;
  const finalValue = Math.max(0, Number(params.finalValue) || 0);
  const saleOutcome: SaleOutcome =
    Math.abs(finalValue - nextPredicted) < 0.005 ? 'realizada_previsto' : 'realizada_diferente';

  // Deterministic 1-to-1 saleId prevents duplicate counting forever
  const saleId = target.saleId ?? `sale_${target.id}`;
  const previousRealized = target.realizedValue ?? undefined;

  const updatedMeeting: Meeting = {
    ...target,
    predictedValue: nextPredicted,
    status: 'realizada',
    saleOutcome,
    realizedValue: finalValue,
    lossReason: undefined,
    saleId,
    saleConfirmedAt: target.saleConfirmedAt ?? nowIso,
    updatedAt: nowIso,
  };

  const nextMeetings = workspace.meetings.map((m) => (m.id === target.id ? updatedMeeting : m));

  // Upsert single linked FinancialMovement of type 'venda'
  const existingMovementIndex = workspace.movements.findIndex(
    (mov) => mov.linkedMeetingId === target.id || mov.linkedSaleId === saleId
  );

  const saleMovement: FinancialMovement = {
    id: existingMovementIndex >= 0 ? workspace.movements[existingMovementIndex].id : `mov_${saleId}`,
    description: `Venda — ${updatedMeeting.clientName}${updatedMeeting.productOrService ? ` (${updatedMeeting.productOrService})` : ''}`,
    amount: finalValue,
    date: updatedMeeting.date,
    category: 'Vendas Realizadas',
    type: 'venda',
    linkedMeetingId: updatedMeeting.id,
    linkedSaleId: saleId,
    createdAt:
      existingMovementIndex >= 0 ? workspace.movements[existingMovementIndex].createdAt : nowIso,
    updatedAt: nowIso,
  };

  const nextMovements =
    existingMovementIndex >= 0
      ? workspace.movements.map((mov, idx) => (idx === existingMovementIndex ? saleMovement : mov))
      : [saleMovement, ...workspace.movements];

  const auditEntry: FinancialAuditEntry = {
    id: generateId('aud'),
    timestamp: nowIso,
    action: previousRealized !== undefined ? 'Valor da venda editado' : 'Venda confirmada',
    entityType: 'sale',
    entityId: saleId,
    summary:
      saleOutcome === 'realizada_previsto'
        ? `Venda confirmada para ${updatedMeeting.clientName} no valor previsto de ${formatBRL(finalValue)}.`
        : `Venda confirmada para ${updatedMeeting.clientName} por ${formatBRL(finalValue)} (previsto: ${formatBRL(nextPredicted)}).`,
    previousValue: previousRealized ?? nextPredicted,
    newValue: finalValue,
  };

  return {
    ...workspace,
    meetings: nextMeetings,
    movements: nextMovements,
    auditLog: [auditEntry, ...workspace.auditLog].slice(0, 300),
  };
}

/**
 * Marks a meeting's sale as NOT realized. Removes any previously linked sale movement so predicted/lost
 * amounts are never counted as realized revenue.
 */
export function markMeetingSaleNotClosed(
  workspace: WorkspaceData,
  params: {
    meetingId: string;
    reason: string;
    meetingStatus?: MeetingStatus;
  },
  nowIso: string = new Date().toISOString()
): WorkspaceData {
  const target = workspace.meetings.find((m) => m.id === params.meetingId);
  if (!target) return workspace;

  const nextStatus: MeetingStatus = params.meetingStatus ?? 'realizada';
  const previousRealized = target.realizedValue ?? undefined;

  const updatedMeeting: Meeting = {
    ...target,
    status: nextStatus,
    saleOutcome: 'nao_realizada',
    realizedValue: null,
    lossReason: params.reason.trim() || 'Não informado',
    saleId: undefined,
    saleConfirmedAt: undefined,
    updatedAt: nowIso,
  };

  const nextMeetings = workspace.meetings.map((m) => (m.id === target.id ? updatedMeeting : m));
  const nextMovements = workspace.movements.filter(
    (mov) => mov.linkedMeetingId !== target.id && (!target.saleId || mov.linkedSaleId !== target.saleId)
  );

  const auditEntry: FinancialAuditEntry = {
    id: generateId('aud'),
    timestamp: nowIso,
    action: 'Venda não realizada',
    entityType: 'sale',
    entityId: target.id,
    summary: `Venda não realizada para ${target.clientName}. Motivo: ${updatedMeeting.lossReason}.`,
    previousValue: previousRealized ?? target.predictedValue,
    newValue: 0,
  };

  return {
    ...workspace,
    meetings: nextMeetings,
    movements: nextMovements,
    auditLog: [auditEntry, ...workspace.auditLog].slice(0, 300),
  };
}

export function upsertFinancialMovement(
  workspace: WorkspaceData,
  input: {
    id?: string;
    description: string;
    amount: number;
    date: string;
    category: string;
    type: FinancialMovement['type'];
  },
  nowIso: string = new Date().toISOString()
): WorkspaceData {
  const amount = Math.max(0, Number(input.amount) || 0);
  const existing = input.id ? workspace.movements.find((m) => m.id === input.id) : undefined;

  if (existing) {
    const updated: FinancialMovement = {
      ...existing,
      description: input.description.trim(),
      amount,
      date: input.date,
      category: input.category.trim() || 'Geral',
      type: input.type,
      updatedAt: nowIso,
    };
    const auditEntry: FinancialAuditEntry = {
      id: generateId('aud'),
      timestamp: nowIso,
      action: 'Movimentação financeira atualizada',
      entityType: 'financial',
      entityId: existing.id,
      summary: `${updated.description} (${updated.type}) atualizado para ${formatBRL(amount)}.`,
      previousValue: existing.amount,
      newValue: amount,
    };
    return {
      ...workspace,
      movements: workspace.movements.map((m) => (m.id === existing.id ? updated : m)),
      auditLog: [auditEntry, ...workspace.auditLog].slice(0, 300),
    };
  }

  const created: FinancialMovement = {
    id: generateId('mov'),
    description: input.description.trim(),
    amount,
    date: input.date,
    category: input.category.trim() || 'Geral',
    type: input.type,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const auditEntry: FinancialAuditEntry = {
    id: generateId('aud'),
    timestamp: nowIso,
    action: 'Movimentação financeira registrada',
    entityType: 'financial',
    entityId: created.id,
    summary: `${created.description} (${created.type}) registrada no valor de ${formatBRL(amount)}.`,
    newValue: amount,
  };
  return {
    ...workspace,
    movements: [created, ...workspace.movements],
    auditLog: [auditEntry, ...workspace.auditLog].slice(0, 300),
  };
}

export function deleteFinancialMovement(
  workspace: WorkspaceData,
  movementId: string,
  nowIso: string = new Date().toISOString()
): WorkspaceData {
  const target = workspace.movements.find((m) => m.id === movementId);
  if (!target) return workspace;

  const auditEntry: FinancialAuditEntry = {
    id: generateId('aud'),
    timestamp: nowIso,
    action: 'Movimentação financeira excluída',
    entityType: 'financial',
    entityId: movementId,
    summary: `Movimentação "${target.description}" (${formatBRL(target.amount)}) excluída.`,
    previousValue: target.amount,
  };

  return {
    ...workspace,
    movements: workspace.movements.filter((m) => m.id !== movementId),
    auditLog: [auditEntry, ...workspace.auditLog].slice(0, 300),
  };
}

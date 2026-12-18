export type MeetingStatus =
  | 'agendada'
  | 'confirmada'
  | 'realizada'
  | 'cancelada'
  | 'nao_compareceu';

export type SaleOutcome =
  | 'pendente'
  | 'realizada_previsto'
  | 'realizada_diferente'
  | 'nao_realizada';

export interface Meeting {
  id: string;
  clientId?: string;
  clientName: string;
  clientPhone: string;
  date: string; // YYYY-MM-DD (America/Sao_Paulo)
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  productOrService: string;
  predictedValue: number;
  notes: string;
  status: MeetingStatus;
  saleOutcome: SaleOutcome;
  realizedValue: number | null;
  lossReason?: string;
  saleId?: string;
  saleConfirmedAt?: string;
  googleEventId?: string;
  googleCalendarSyncedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Client {
  id: string;
  name: string;
  phone: string;
  email?: string;
  company?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type FinancialMovementType =
  | 'entrada'
  | 'saida'
  | 'despesa'
  | 'venda'
  | 'recebimento'
  | 'pendente';

export interface FinancialMovement {
  id: string;
  description: string;
  amount: number;
  date: string; // YYYY-MM-DD
  category: string;
  type: FinancialMovementType;
  linkedMeetingId?: string;
  linkedSaleId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinancialAuditEntry {
  id: string;
  timestamp: string;
  action: string;
  entityType: 'meeting' | 'sale' | 'financial' | 'client' | 'calendar' | 'settings';
  entityId: string;
  summary: string;
  previousValue?: number;
  newValue?: number;
}

export interface ProductOffer {
  id: string;
  name: string;
  defaultPrice?: number;
  createdAt: string;
}

export interface WorkspaceSettings {
  timezone: 'America/Sao_Paulo';
  currency: 'BRL';
  monthlyGoal: number;
  googleCalendarConnected: boolean;
  googleCalendarEmail?: string;
  lastCalendarSyncAt?: string;
  defaultMeetingDurationMin?: number;
  workdayStartTime?: string;
  workdayEndTime?: string;
  defaultAgendaView?: 'mensal' | 'semanal' | 'diaria';
  blockTimeConflicts?: boolean;
}

export interface WorkspaceData {
  meetings: Meeting[];
  clients: Client[];
  movements: FinancialMovement[];
  auditLog: FinancialAuditEntry[];
  products?: ProductOffer[];
  settings: WorkspaceSettings;
}

export type PeriodPreset = 'hoje' | 'semana' | 'mes' | 'ano' | 'personalizado';

export interface PeriodFilter {
  preset: PeriodPreset;
  selectedYear?: number; // 2026..2030 when preset === 'ano'
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
}

export type ChartGranularity = 'diario' | 'semanal' | 'mensal' | 'anual';

export interface ChartDataPoint {
  key: string;
  label: string;
  fullLabel: string;
  predicted: number;
  realized: number;
  expenses: number;
  difference: number;
  netResult: number;
  salesCount: number;
}

export interface DashboardMetrics {
  monthlyRevenue: number;
  annualRevenue: number;
  periodRealizedRevenue: number;
  closedSalesCount: number;
  scheduledMeetingsCount: number;
  confirmedSalesCount: number;
  confirmedSalesTotal: number;
  pendingSalesCount: number;
  pendingSalesValue: number;
  totalPredictedToReceive: number;
  predictedVsRealizedDiff: number;
  averageTicket: number;
  totalExpenses: number;
  netBalance: number;
  cashInflows: number;
  cashOutflows: number;
  pendingFinancialMovements: number;
}

export interface GoogleCalendarEventItem {
  id: string;
  summary: string;
  description?: string;
  startDate: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  status?: string;
  htmlLink?: string;
}

export type AppSection =
  | 'dashboard'
  | 'agenda'
  | 'reunioes'
  | 'vendas'
  | 'relatorios'
  | 'configuracoes';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  photoURL?: string;
  provider: 'google' | 'local';
}

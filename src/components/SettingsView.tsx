import React, { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  Clock,
  Download,
  LogOut,
  Sliders,
  Smartphone,
  Trash2,
  Upload,
  UserCheck,
} from 'lucide-react';
import type { AuthUser, WorkspaceSettings } from '../types/sales';
import { formatDateTimeBR } from '../utils/formatters';

interface SettingsViewProps {
  user: AuthUser;
  settings: WorkspaceSettings;
  googleCalendarConnected: boolean;
  onUpdateProfileName: (name: string) => Promise<void>;
  onUpdateMonthlyGoal: (goal: number) => void;
  onUpdateAgendaSettings: (partial: Partial<WorkspaceSettings>) => void;
  onConnectGoogle: () => Promise<void>;
  onDisconnectGoogle: () => void;
  onExportICS: () => void;
  onImportICSFile: (file: File) => Promise<void>;
  onRequestClearWorkspace: () => void;
  onSignOut: () => void;
}

export function SettingsView({
  user,
  settings,
  googleCalendarConnected,
  onUpdateProfileName,
  onUpdateMonthlyGoal,
  onUpdateAgendaSettings,
  onConnectGoogle,
  onDisconnectGoogle,
  onExportICS,
  onImportICSFile,
  onRequestClearWorkspace,
  onSignOut,
}: SettingsViewProps) {
  const [accountName, setAccountName] = useState(user.name);
  const [nameSaving, setNameSaving] = useState(false);
  const [nameSaved, setNameSaved] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);

  const [goalStr, setGoalStr] = useState(
    settings.monthlyGoal > 0 ? String(settings.monthlyGoal) : ''
  );
  const [goalSaved, setGoalSaved] = useState(false);

  const [defaultAgendaView, setDefaultAgendaView] = useState<'mensal' | 'semanal' | 'diaria'>(
    settings.defaultAgendaView ?? 'mensal'
  );
  const [defaultDurationMin, setDefaultDurationMin] = useState<number>(
    settings.defaultMeetingDurationMin ?? 60
  );
  const [workdayStartTime, setWorkdayStartTime] = useState<string>(
    settings.workdayStartTime ?? '08:00'
  );
  const [workdayEndTime, setWorkdayEndTime] = useState<string>(
    settings.workdayEndTime ?? '19:00'
  );
  const [blockTimeConflicts, setBlockTimeConflicts] = useState<boolean>(
    settings.blockTimeConflicts ?? true
  );
  const [agendaSaved, setAgendaSaved] = useState(false);

  const icsRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setAccountName(user.name);
  }, [user.name]);

  useEffect(() => {
    setDefaultAgendaView(settings.defaultAgendaView ?? 'mensal');
    setDefaultDurationMin(settings.defaultMeetingDurationMin ?? 60);
    setWorkdayStartTime(settings.workdayStartTime ?? '08:00');
    setWorkdayEndTime(settings.workdayEndTime ?? '19:00');
    setBlockTimeConflicts(settings.blockTimeConflicts ?? true);
  }, [settings]);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setNameError(null);
    const trimmed = accountName.trim();
    if (trimmed.length < 2) {
      setNameError('Informe um nome com pelo menos 2 caracteres.');
      return;
    }
    setNameSaving(true);
    try {
      await onUpdateProfileName(trimmed);
      setNameSaved(true);
      setTimeout(() => setNameSaved(false), 2500);
    } catch (err) {
      setNameError(err instanceof Error ? err.message : 'Não foi possível atualizar o nome.');
    } finally {
      setNameSaving(false);
    }
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Math.max(0, Number(goalStr.replace(',', '.')) || 0);
    onUpdateMonthlyGoal(val);
    setGoalSaved(true);
    setTimeout(() => setGoalSaved(false), 2500);
  };

  const handleSaveAgendaPrefs = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateAgendaSettings({
      defaultAgendaView,
      defaultMeetingDurationMin: defaultDurationMin,
      workdayStartTime,
      workdayEndTime,
      blockTimeConflicts,
    });
    setAgendaSaved(true);
    setTimeout(() => setAgendaSaved(false), 2500);
  };

  return (
    <div className="max-w-4xl space-y-6">
      {/* Account & Regional Settings */}
      <section className="tech-card rounded-2xl p-5 sm:p-6">
        <div className="flex items-center gap-2.5">
          <UserCheck className="h-5 w-5 text-[#F5C451]" />
          <h2 className="font-display text-base font-semibold text-white">
            Conta e Preferências
          </h2>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <form
            onSubmit={handleSaveName}
            className="space-y-3 rounded-xl border border-white/[0.08] bg-[#060609] p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="set-account-name" className="text-xs font-medium text-zinc-400">
                Nome da conta
              </label>
              <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-zinc-300">
                {user.provider === 'google' ? 'Conta Google' : 'E-mail e Senha'}
              </span>
            </div>
            <div className="flex gap-2">
              <input
                id="set-account-name"
                type="text"
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                className="min-h-[42px] flex-1 rounded-xl border border-white/10 bg-[#11131c] px-3 py-2 text-sm text-white focus:border-[#F5C451] focus:outline-none"
              />
              <button
                type="submit"
                disabled={nameSaving}
                className="min-h-[42px] shrink-0 rounded-xl bg-gradient-to-r from-[#F5C451] to-[#D99B26] px-3.5 py-2 text-xs font-bold text-[#060609] hover:brightness-110 disabled:opacity-50"
              >
                {nameSaving ? '...' : 'Salvar'}
              </button>
            </div>
            <p className="truncate text-xs text-zinc-400">{user.email}</p>
            {nameError && <p className="text-xs text-[#FF4D6D]">{nameError}</p>}
            {nameSaved && (
              <p className="inline-flex items-center gap-1 text-xs text-[#10F29A]">
                <Check className="h-3.5 w-3.5" /> Nome atualizado!
              </p>
            )}
          </form>

          <div className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#060609] p-4">
            <div>
              <p className="text-xs text-zinc-400">Fuso horário & Moeda</p>
              <p className="mt-1.5 text-sm font-semibold text-white">
                Brasília (America/Sao_Paulo)
              </p>
              <p className="mt-1 font-mono-tabular text-xs font-semibold text-[#F5C451]">
                Real (R$)
              </p>
            </div>
            <p className="mt-3 text-[11px] text-zinc-500">
              Valores, datas e horários sincronizados com o horário oficial de Brasília.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSaveGoal}
          className="mt-5 flex flex-wrap items-end gap-3 border-t border-white/[0.08] pt-5"
        >
          <div className="min-w-[200px] flex-1 max-w-xs">
            <label htmlFor="set-goal" className="mb-1.5 block text-xs font-medium text-zinc-300">
              Meta mensal de faturamento (R$)
            </label>
            <input
              id="set-goal"
              type="number"
              min="0"
              step="0.01"
              value={goalStr}
              onChange={(e) => setGoalStr(e.target.value)}
              placeholder="Ex: 15000"
              className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#060609] px-3.5 py-2 text-sm text-white tabular-nums focus:border-[#F5C451] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="min-h-[42px] rounded-xl bg-gradient-to-r from-[#F5C451] to-[#D99B26] px-4 py-2 text-xs font-bold text-[#060609] hover:brightness-110"
          >
            Salvar Meta
          </button>
          {goalSaved && <span className="text-xs text-[#10F29A]">Meta atualizada!</span>}
        </form>
      </section>

      {/* Mobile & Desktop Agenda / Calendar Configuration */}
      <section className="tech-card rounded-2xl p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <Sliders className="mt-0.5 h-5 w-5 text-[#22D3EE]" />
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Configuração da Agenda e Calendário
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              Personalize diretamente pelo celular ou computador a visualização padrão, duração das reuniões e janela de horários de atendimento.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveAgendaPrefs} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="cfg-agenda-view"
                className="mb-1.5 block text-xs font-medium text-zinc-300"
              >
                Visualização padrão ao abrir a Agenda
              </label>
              <select
                id="cfg-agenda-view"
                value={defaultAgendaView}
                onChange={(e) =>
                  setDefaultAgendaView(e.target.value as 'mensal' | 'semanal' | 'diaria')
                }
                className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#060609] px-3.5 py-2 text-sm text-white focus:border-[#F5C451] focus:outline-none"
              >
                <option value="mensal">Mensal (Mês completo)</option>
                <option value="semanal">Semanal (7 dias)</option>
                <option value="diaria">Diária (Dia selecionado)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="cfg-duration"
                className="mb-1.5 block text-xs font-medium text-zinc-300"
              >
                Duração padrão de cada reunião
              </label>
              <select
                id="cfg-duration"
                value={defaultDurationMin}
                onChange={(e) => setDefaultDurationMin(Number(e.target.value))}
                className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#060609] px-3.5 py-2 text-sm text-white focus:border-[#F5C451] focus:outline-none"
              >
                <option value={30}>30 minutos</option>
                <option value={45}>45 minutos</option>
                <option value={60}>1 hora (60 min)</option>
                <option value={90}>1h 30min (90 min)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="cfg-work-start"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-zinc-300"
              >
                <Clock className="h-3.5 w-3.5 text-[#F5C451]" />
                Início do expediente
              </label>
              <input
                id="cfg-work-start"
                type="time"
                value={workdayStartTime}
                onChange={(e) => setWorkdayStartTime(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#060609] px-3.5 py-2 text-sm text-white tabular-nums focus:border-[#F5C451] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="cfg-work-end"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-zinc-300"
              >
                <Clock className="h-3.5 w-3.5 text-[#F5C451]" />
                Término do expediente
              </label>
              <input
                id="cfg-work-end"
                type="time"
                value={workdayEndTime}
                onChange={(e) => setWorkdayEndTime(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#060609] px-3.5 py-2 text-sm text-white tabular-nums focus:border-[#F5C451] focus:outline-none"
              />
            </div>
          </div>

          <label className="flex min-h-[46px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#060609] px-4 py-3">
            <div>
              <p className="text-xs font-medium text-white">
                Bloquear conflitos de horário automaticamente
              </p>
              <p className="text-[11px] text-zinc-400">
                Impede agendar dois clientes no mesmo intervalo de horário.
              </p>
            </div>
            <input
              type="checkbox"
              checked={blockTimeConflicts}
              onChange={(e) => setBlockTimeConflicts(e.target.checked)}
              className="h-5 w-5 shrink-0 accent-[#F5C451]"
            />
          </label>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              className="min-h-[42px] rounded-xl bg-gradient-to-r from-[#F5C451] to-[#D99B26] px-4 py-2 text-xs font-bold text-[#060609] hover:brightness-110"
            >
              Salvar Configurações da Agenda
            </button>
            {agendaSaved && (
              <span className="inline-flex items-center gap-1 text-xs text-[#10F29A]">
                <Check className="h-3.5 w-3.5" /> Configurações da agenda salvas!
              </span>
            )}
          </div>
        </form>
      </section>

      {/* Google Calendar & Mobile ICS Sync */}
      <section className="tech-card rounded-2xl p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <Calendar className="mt-0.5 h-5 w-5 text-[#F5C451]" />
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Sincronização com Google Calendar e Celular
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">
              Conecte sua conta Google para sincronizar reuniões ou exporte/importe arquivos padrão .ICS diretamente no iPhone (iOS) e Android.
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-[#060609] p-4">
          <div>
            <p className="text-sm font-medium text-white">
              Status do Google Calendar:{' '}
              <span className={googleCalendarConnected ? 'text-[#10F29A]' : 'text-zinc-400'}>
                {googleCalendarConnected ? 'Conectado' : 'Desconectado'}
              </span>
            </p>
            {settings.lastCalendarSyncAt && (
              <p className="mt-0.5 text-xs text-zinc-500">
                Última sincronização: {formatDateTimeBR(settings.lastCalendarSyncAt)}
              </p>
            )}
          </div>

          {googleCalendarConnected ? (
            <button
              type="button"
              onClick={onDisconnectGoogle}
              className="min-h-[40px] rounded-xl border border-[#FF4D6D]/40 bg-[#FF4D6D]/10 px-4 py-2 text-xs font-semibold text-[#FF4D6D] hover:bg-[#FF4D6D]/20"
            >
              Desconectar Google Calendar
            </button>
          ) : (
            <button
              type="button"
              onClick={onConnectGoogle}
              className="min-h-[40px] rounded-xl bg-gradient-to-r from-[#F5C451] to-[#D99B26] px-4 py-2 text-xs font-bold text-[#060609] hover:brightness-110"
            >
              Conectar Conta Google
            </button>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#060609] p-4">
          <div className="flex items-center gap-2.5">
            <Smartphone className="h-4 w-4 shrink-0 text-[#22D3EE]" />
            <div>
              <p className="text-xs font-medium text-white">Agenda Nativa Android & iPhone (.ICS)</p>
              <p className="text-[11px] text-zinc-400">
                Exporte sua agenda comercial ou importe compromissos do celular sem duplicar.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onExportICS}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-[#F5C451]/40"
            >
              <Download className="h-3.5 w-3.5" />
              Baixar .ICS
            </button>
            <input
              ref={icsRef}
              type="file"
              accept=".ics,text/calendar"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) await onImportICSFile(file);
                e.target.value = '';
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => icsRef.current?.click()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-[#F5C451]/40"
            >
              <Upload className="h-3.5 w-3.5" />
              Importar .ICS
            </button>
          </div>
        </div>
      </section>

      {/* Session & Data Reset */}
      <section className="tech-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5 sm:p-6">
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/15 px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-white/5"
        >
          <LogOut className="h-4 w-4" />
          Sair da Conta
        </button>

        <button
          type="button"
          onClick={onRequestClearWorkspace}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#FF4D6D]/35 bg-[#FF4D6D]/10 px-4 py-2 text-xs font-medium text-[#FF4D6D] hover:bg-[#FF4D6D]/20"
        >
          <Trash2 className="h-4 w-4" />
          Zerar Dados do Painel
        </button>
      </section>
    </div>
  );
}

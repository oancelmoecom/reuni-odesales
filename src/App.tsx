import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  ClipboardList,
  DollarSign,
  FileSpreadsheet,
  LayoutDashboard,
  Menu,
  Plus,
  Settings,
  TrendingUp,
  X,
} from 'lucide-react';
import { AgendaView } from './components/AgendaView';
import { AuthGate } from './components/AuthGate';
import { BrandLogoRS } from './components/BrandLogoRS';
import { ConfirmDialog } from './components/ConfirmDialog';
import { DashboardView } from './components/DashboardView';
import { MeetingModal } from './components/MeetingModal';
import { MeetingsView } from './components/MeetingsView';
import { ReportsView } from './components/ReportsView';
import { SaleConfirmModal, type SaleConfirmInitialMode } from './components/SaleConfirmModal';
import { SettingsView } from './components/SettingsView';
import { SalesView } from './components/SalesView';
import {
  clearInMemoryCalendarToken,
  getInMemoryCalendarToken,
  signInWithGoogleCalendar,
  signOutGoogle,
} from './services/googleAuth';
import {
  CalendarAuthExpiredError,
  deleteGoogleCalendarEvent,
  listGoogleCalendarEvents,
  upsertGoogleCalendarEvent,
} from './services/googleCalendar';
import {
  apiExchangeGoogleSession,
  apiFetchCurrentUser,
  apiLoginLocal,
  apiRegisterLocal,
  apiUpdateProfile,
  fetchWorkspaceData,
  getSavedSessionToken,
  persistWorkspaceData,
  saveSessionToken,
} from './services/storageService';
import type {
  AppSection,
  AuthUser,
  GoogleCalendarEventItem,
  Meeting,
  WorkspaceData,
} from './types/sales';
import { formatDateBR, getBrasiliaTodayISO } from './utils/formatters';
import { generateICS, parseICS } from './utils/icsUtils';
import {
  cancelMeeting,
  confirmMeetingSale,
  createEmptyWorkspace,
  deleteMeeting,
  deleteProductOffer,
  markMeetingSaleNotClosed,
  type MeetingFormInput,
  upsertMeeting,
  upsertProductOffer,
} from './utils/salesEngine';

interface PendingConfirmState {
  title: string;
  description: string;
  confirmLabel: string;
  tone: 'danger' | 'gold';
  onConfirm: () => Promise<void> | void;
}

const NAV_ITEMS: Array<{
  id: AppSection;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'agenda', label: 'Agenda', icon: CalendarDays },
  { id: 'reunioes', label: 'Reuniões', icon: ClipboardList },
  { id: 'vendas', label: 'Vendas', icon: TrendingUp },
  { id: 'relatorios', label: 'Relatórios', icon: FileSpreadsheet },
  { id: 'configuracoes', label: 'Configurações', icon: Settings },
];

export default function App() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [calendarToken, setCalendarToken] = useState<string | null>(null);

  const [workspace, setWorkspace] = useState<WorkspaceData>(createEmptyWorkspace);
  const [isLoadingWorkspace, setIsLoadingWorkspace] = useState(false);
  const [googleEvents, setGoogleEvents] = useState<GoogleCalendarEventItem[]>([]);
  const [isSyncingGoogle, setIsSyncingGoogle] = useState(false);

  const [activeSection, setActiveSection] = useState<AppSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notice, setNotice] = useState<{ type: 'info' | 'error'; text: string } | null>(null);

  const referenceDateISO = useMemo(() => getBrasiliaTodayISO(), []);

  // Modals
  const [meetingModalOpen, setMeetingModalOpen] = useState(false);
  const [meetingModalDate, setMeetingModalDate] = useState(referenceDateISO);
  const [editingMeeting, setEditingMeeting] = useState<Meeting | null>(null);
  const [saleConfirmState, setSaleConfirmState] = useState<{
    meeting: Meeting;
    initialMode?: SaleConfirmInitialMode;
  } | null>(null);
  const [confirmState, setConfirmState] = useState<PendingConfirmState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const showNotice = useCallback((type: 'info' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 5500);
  }, []);

  const commitWorkspace = useCallback(
    (updater: (prev: WorkspaceData) => WorkspaceData) => {
      setWorkspace((prev) => {
        const next = updater(prev);
        if (user) {
          void persistWorkspaceData(sessionToken, user.id, next);
        }
        return next;
      });
    },
    [sessionToken, user]
  );

  // Bootstrap authentication state
  useEffect(() => {
    let mounted = true;
    const bootstrap = async () => {
      const savedToken = getSavedSessionToken();
      if (savedToken) {
        const fetchedUser = await apiFetchCurrentUser(savedToken);
        if (mounted && fetchedUser) {
          setSessionToken(savedToken);
          setUser(fetchedUser);
          setIsLoadingWorkspace(true);
          const data = await fetchWorkspaceData(savedToken, fetchedUser.id);
          if (mounted) {
            setWorkspace(data);
            setIsLoadingWorkspace(false);
            setIsCheckingAuth(false);
          }
          return;
        }
        saveSessionToken(null);
      }
      if (mounted) {
        setIsCheckingAuth(false);
      }
    };
    void bootstrap();

    return () => {
      mounted = false;
    };
  }, []);

  const handleGoogleSignIn = async () => {
    setAuthSubmitting(true);
    setAuthError(null);
    try {
      const { accessToken } = await signInWithGoogleCalendar();
      const session = await apiExchangeGoogleSession(accessToken);
      setCalendarToken(accessToken);
      setSessionToken(session.token);
      setUser(session.user);
      setIsLoadingWorkspace(true);
      const loaded = await fetchWorkspaceData(session.token, session.user.id);
      const updated: WorkspaceData = {
        ...loaded,
        settings: {
          ...loaded.settings,
          googleCalendarConnected: true,
          googleCalendarEmail: session.user.email,
        },
      };
      setWorkspace(updated);
      await persistWorkspaceData(session.token, session.user.id, updated);
      setIsLoadingWorkspace(false);

      try {
        const year = referenceDateISO.slice(0, 4);
        const imported = await listGoogleCalendarEvents(accessToken, `${year}-01-01`, `${year}-12-31`);
        setGoogleEvents(imported);
      } catch {
        // user can manually refresh in Agenda
      }
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Não foi possível concluir o login com o Google.'
      );
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLocalLogin = async (email: string, password: string) => {
    setAuthSubmitting(true);
    setAuthError(null);
    try {
      const session = await apiLoginLocal({ email, password });
      setSessionToken(session.token);
      setUser(session.user);
      setIsLoadingWorkspace(true);
      const data = await fetchWorkspaceData(session.token, session.user.id);
      setWorkspace(data);
      setIsLoadingWorkspace(false);
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLocalRegister = async (name: string, email: string, password: string) => {
    setAuthSubmitting(true);
    setAuthError(null);
    try {
      const session = await apiRegisterLocal({ name, email, password });
      setSessionToken(session.token);
      setUser(session.user);
      setIsLoadingWorkspace(true);
      const data = await fetchWorkspaceData(session.token, session.user.id);
      setWorkspace(data);
      setIsLoadingWorkspace(false);
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleUpdateProfileName = async (name: string) => {
    if (!sessionToken) throw new Error('Sessão expirada.');
    const session = await apiUpdateProfile(sessionToken, { name });
    setSessionToken(session.token);
    setUser(session.user);
    showNotice('info', 'Nome da conta atualizado com sucesso.');
  };

  const handleSignOut = async () => {
    saveSessionToken(null);
    clearInMemoryCalendarToken();
    try {
      await signOutGoogle();
    } catch {
      // ignore if not google signed in
    }
    setUser(null);
    setSessionToken(null);
    setCalendarToken(null);
    setGoogleEvents([]);
    setWorkspace(createEmptyWorkspace());
  };

  const handleConnectGoogleOnly = async () => {
    try {
      const { accessToken, profile } = await signInWithGoogleCalendar();
      setCalendarToken(accessToken);
      commitWorkspace((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          googleCalendarConnected: true,
          googleCalendarEmail: profile.email || prev.settings.googleCalendarEmail,
          lastCalendarSyncAt: new Date().toISOString(),
        },
      }));
      showNotice('info', 'Google Calendar conectado com sucesso.');
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'Falha ao conectar Google Calendar.'
      );
    }
  };

  const handleDisconnectGoogle = () => {
    setConfirmState({
      title: 'Desconectar Google Calendar?',
      description:
        'Sua conta Google será desconectada da sincronização automática. Suas reuniões salvas no Reunião de Sales permanecerão intactas.',
      confirmLabel: 'Desconectar',
      tone: 'danger',
      onConfirm: async () => {
        clearInMemoryCalendarToken();
        setCalendarToken(null);
        setGoogleEvents([]);
        commitWorkspace((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            googleCalendarConnected: false,
            googleCalendarEmail: undefined,
          },
        }));
        showNotice('info', 'Google Calendar desconectado.');
      },
    });
  };

  const googleCalendarConnected = Boolean(calendarToken || getInMemoryCalendarToken());

  const handleImportGoogleEvents = async (year: number) => {
    const token = calendarToken || getInMemoryCalendarToken();
    if (!token) {
      showNotice('error', 'Conecte ou reautentique sua conta Google para importar eventos.');
      return;
    }
    setIsSyncingGoogle(true);
    try {
      const items = await listGoogleCalendarEvents(token, `${year}-01-01`, `${year}-12-31`);
      setGoogleEvents(items);

      let importedCount = 0;
      commitWorkspace((prev) => {
        let next = prev;
        const existingGoogleIds = new Set(
          prev.meetings.map((m) => m.googleEventId).filter(Boolean) as string[]
        );
        for (const ev of items) {
          if (existingGoogleIds.has(ev.id)) continue;
          if (ev.startDate < '2026-01-01' || ev.startDate > '2030-12-31') continue;
          const res = upsertMeeting(next, {
            clientName: ev.summary.replace(/^\[(SALES CONTROL|Reunião de Sales)\]\s*/i, ''),
            clientPhone: '',
            date: ev.startDate,
            startTime: ev.startTime,
            endTime: ev.endTime,
            productOrService: 'Importado do Google Calendar',
            predictedValue: 0,
            notes: ev.description || '',
            status: 'agendada',
            googleEventId: ev.id,
          });
          if (!res.error) {
            next = res.workspace;
            importedCount += 1;
          }
        }
        return {
          ...next,
          settings: {
            ...next.settings,
            lastCalendarSyncAt: new Date().toISOString(),
          },
        };
      });

      showNotice(
        'info',
        `${items.length} evento(s) lido(s) do Google Calendar (${importedCount} novo(s) importado(s)).`
      );
    } catch (err) {
      if (err instanceof CalendarAuthExpiredError) {
        clearInMemoryCalendarToken();
        setCalendarToken(null);
      }
      showNotice('error', err instanceof Error ? err.message : 'Erro ao importar Google Calendar.');
    } finally {
      setIsSyncingGoogle(false);
    }
  };

  const handleSyncAllToGoogle = () => {
    const token = calendarToken || getInMemoryCalendarToken();
    if (!token) {
      showNotice('error', 'Conecte sua conta Google antes de sincronizar.');
      return;
    }
    const activeMeetings = workspace.meetings.filter((m) => m.status !== 'cancelada');
    if (activeMeetings.length === 0) {
      showNotice('info', 'Nenhuma reunião ativa para enviar ao Google Calendar.');
      return;
    }

    setConfirmState({
      title: 'Sincronizar reuniões com Google Calendar?',
      description: `Isso criará ou atualizará ${activeMeetings.length} reunião(ões) na sua agenda principal do Google Calendar sem gerar duplicidades.`,
      confirmLabel: 'Sincronizar Agora',
      tone: 'gold',
      onConfirm: async () => {
        setIsSyncingGoogle(true);
        try {
          const updates = new Map<string, string>();
          for (const m of activeMeetings) {
            const gId = await upsertGoogleCalendarEvent(token, m);
            updates.set(m.id, gId);
          }
          const nowIso = new Date().toISOString();
          commitWorkspace((prev) => ({
            ...prev,
            meetings: prev.meetings.map((m) =>
              updates.has(m.id)
                ? { ...m, googleEventId: updates.get(m.id), googleCalendarSyncedAt: nowIso }
                : m
            ),
            settings: {
              ...prev.settings,
              lastCalendarSyncAt: nowIso,
            },
          }));
          showNotice('info', `${updates.size} reunião(ões) sincronizada(s) com o Google Calendar.`);
        } catch (err) {
          if (err instanceof CalendarAuthExpiredError) {
            clearInMemoryCalendarToken();
            setCalendarToken(null);
          }
          showNotice(
            'error',
            err instanceof Error ? err.message : 'Erro ao sincronizar com Google Calendar.'
          );
        } finally {
          setIsSyncingGoogle(false);
        }
      },
    });
  };

  const executeSaveMeeting = async (input: MeetingFormInput, syncToGoogle: boolean) => {
    const res = upsertMeeting(workspace, input);
    if (res.error || !res.meeting) {
      throw new Error(res.error || 'Erro ao salvar reunião.');
    }

    let nextWorkspace = res.workspace;
    const savedMeeting = res.meeting;

    if (syncToGoogle) {
      const token = calendarToken || getInMemoryCalendarToken();
      if (token) {
        try {
          const googleEventId = await upsertGoogleCalendarEvent(token, savedMeeting);
          const nowIso = new Date().toISOString();
          nextWorkspace = {
            ...nextWorkspace,
            meetings: nextWorkspace.meetings.map((m) =>
              m.id === savedMeeting.id
                ? { ...m, googleEventId, googleCalendarSyncedAt: nowIso }
                : m
            ),
            settings: {
              ...nextWorkspace.settings,
              lastCalendarSyncAt: nowIso,
            },
          };
        } catch (err) {
          showNotice(
            'error',
            err instanceof Error
              ? `Reunião salva localmente, mas falhou ao sincronizar no Google Calendar: ${err.message}`
              : 'Falha ao sincronizar com Google Calendar.'
          );
        }
      }
    }

    commitWorkspace(() => nextWorkspace);
    setMeetingModalOpen(false);
    setEditingMeeting(null);
    showNotice('info', input.id ? 'Reunião atualizada.' : 'Reunião agendada com sucesso.');
  };

  const handleSaveMeetingWithConfirmIfGoogle = async (
    input: MeetingFormInput,
    syncToGoogle: boolean
  ) => {
    if (input.id && input.googleEventId && syncToGoogle && googleCalendarConnected) {
      setConfirmState({
        title: 'Atualizar evento no Google Calendar?',
        description: `As alterações na reunião de ${input.clientName} (${formatDateBR(input.date)} às ${input.startTime}) também serão atualizadas no seu Google Calendar.`,
        confirmLabel: 'Atualizar Agenda',
        tone: 'gold',
        onConfirm: async () => {
          await executeSaveMeeting(input, true);
        },
      });
      return;
    }
    await executeSaveMeeting(input, syncToGoogle);
  };

  const handleAddProductOffer = (name: string, defaultPrice?: number) => {
    commitWorkspace((prev) => upsertProductOffer(prev, { name, defaultPrice }));
    showNotice('info', `Produto "${name.trim()}" salvo na lista rápida.`);
  };

  const handleRemoveProductOffer = (productId: string) => {
    commitWorkspace((prev) => deleteProductOffer(prev, productId));
  };

  const handleCancelMeeting = (meeting: Meeting) => {
    setConfirmState({
      title: 'Cancelar reunião?',
      description: `Deseja cancelar a reunião com ${meeting.clientName} em ${formatDateBR(meeting.date)} às ${meeting.startTime}? O horário ficará livre na sua agenda.`,
      confirmLabel: 'Confirmar Cancelamento',
      tone: 'danger',
      onConfirm: async () => {
        if (meeting.googleEventId) {
          const token = calendarToken || getInMemoryCalendarToken();
          if (token) {
            try {
              await deleteGoogleCalendarEvent(token, meeting.googleEventId);
            } catch {
              // continue local cancellation
            }
          }
        }
        commitWorkspace((prev) => cancelMeeting(prev, meeting.id));
        setMeetingModalOpen(false);
        setEditingMeeting(null);
        showNotice('info', 'Reunião cancelada e horário liberado.');
      },
    });
  };

  const handleRequestDeleteMeeting = (meeting: Meeting) => {
    setConfirmState({
      title: 'Excluir reunião?',
      description: meeting.googleEventId
        ? `Tem certeza que deseja excluir a reunião com ${meeting.clientName} (${formatDateBR(meeting.date)})? O evento vinculado também será cancelado no Google Calendar.`
        : `Tem certeza que deseja excluir a reunião com ${meeting.clientName} (${formatDateBR(meeting.date)})? Qualquer venda vinculada a ela será removida.`,
      confirmLabel: 'Excluir Reunião',
      tone: 'danger',
      onConfirm: async () => {
        if (meeting.googleEventId) {
          const token = calendarToken || getInMemoryCalendarToken();
          if (token) {
            try {
              await deleteGoogleCalendarEvent(token, meeting.googleEventId);
            } catch {
              // continue local deletion
            }
          }
        }
        commitWorkspace((prev) => deleteMeeting(prev, meeting.id));
        setMeetingModalOpen(false);
        setEditingMeeting(null);
        showNotice('info', 'Reunião excluída.');
      },
    });
  };

  const handleConfirmSale = (meetingId: string, finalValue: number) => {
    commitWorkspace((prev) => confirmMeetingSale(prev, { meetingId, finalValue }));
    setSaleConfirmState(null);
    setMeetingModalOpen(false);
    showNotice('info', 'Venda confirmada! Indicadores e gráficos atualizados.');
  };

  const handleMarkSaleNotClosed = (meetingId: string, reason: string) => {
    commitWorkspace((prev) => markMeetingSaleNotClosed(prev, { meetingId, reason }));
    setSaleConfirmState(null);
    setMeetingModalOpen(false);
    showNotice('info', 'Reunião registrada como venda não aprovada.');
  };

  const handleExportICS = () => {
    const content = generateICS(workspace.meetings);
    const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'reuniao-de-sales-agenda.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showNotice('info', 'Arquivo .ICS gerado para Android/iPhone.');
  };

  const handleImportICSFile = async (file: File) => {
    const text = await file.text();
    const events = parseICS(text);
    if (events.length === 0) {
      showNotice('error', 'Nenhum evento válido encontrado no arquivo .ICS.');
      return;
    }

    let added = 0;
    commitWorkspace((prev) => {
      let next = prev;
      const existingRefs = new Set(
        prev.meetings.map((m) => m.googleEventId || `salescontrol-${m.id}@salescontrol.app`)
      );
      for (const ev of events) {
        if (existingRefs.has(ev.uid)) continue;
        if (ev.date < '2026-01-01' || ev.date > '2030-12-31') continue;
        const res = upsertMeeting(next, {
          clientName: ev.summary,
          clientPhone: '',
          date: ev.date,
          startTime: ev.startTime,
          endTime: ev.endTime,
          productOrService: 'Importado via .ICS',
          predictedValue: 0,
          notes: ev.description,
          status: 'agendada',
          googleEventId: ev.uid,
        });
        if (!res.error) {
          next = res.workspace;
          added += 1;
        }
      }
      return next;
    });
    showNotice('info', `${added} compromisso(s) importado(s) do arquivo .ICS.`);
  };

  const handleRequestClearWorkspace = () => {
    setConfirmState({
      title: 'Zerar todos os dados?',
      description:
        'Esta ação apagará permanentemente todas as reuniões e vendas registradas nesta conta.',
      confirmLabel: 'Zerar Tudo',
      tone: 'danger',
      onConfirm: () => {
        commitWorkspace(() => createEmptyWorkspace());
        showNotice('info', 'Todos os dados foram zerados.');
      },
    });
  };

  if (isCheckingAuth) {
    return (
      <div className="tech-grid-bg flex min-h-screen items-center justify-center bg-[#060609] text-zinc-300">
        <div className="flex flex-col items-center text-center">
          <BrandLogoRS size="lg" />
          <p className="mt-4 font-gothic text-2xl text-[#F5C451]">Reunião de Sales</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGate
        onGoogleSignIn={handleGoogleSignIn}
        onLocalLogin={handleLocalLogin}
        onLocalRegister={handleLocalRegister}
        isSubmitting={authSubmitting}
        errorMessage={authError}
      />
    );
  }

  const activeNav = NAV_ITEMS.find((n) => n.id === activeSection) ?? NAV_ITEMS[0];

  return (
    <div className="tech-grid-bg min-h-screen bg-[#060609] text-white">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-white/[0.08] bg-[#0a0b10]/95 backdrop-blur-md lg:flex">
        <div className="flex h-16 items-center gap-3 border-b border-white/[0.08] px-5">
          <BrandLogoRS size="md" />
          <span className="font-gothic text-xl tracking-wide text-white whitespace-nowrap">
            Reunião de Sales
          </span>
        </div>

        <nav aria-label="Navegação principal" className="flex-1 space-y-1.5 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`flex min-h-[42px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                  active
                    ? 'border border-[#F5C451]/35 bg-[#F5C451]/15 text-[#F5C451] shadow-[0_0_18px_rgba(245,196,81,0.12)]'
                    : 'text-zinc-400 hover:bg-white/[0.04] hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/[0.08] p-4">
          <div className="truncate text-xs font-semibold text-white">{user.name}</div>
          <div className="truncate text-[11px] text-zinc-500">{user.email}</div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu de navegação"
        >
          <div
            className="fixed inset-0 bg-black/80 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex w-72 max-w-[82vw] flex-col border-r border-white/10 bg-[#0a0b10] p-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <BrandLogoRS size="sm" />
                <span className="font-gothic text-xl text-[#F5C451]">Reunião de Sales</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fechar menu"
                className="rounded-lg p-2 text-zinc-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="mt-4 flex-1 space-y-1.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveSection(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                      active
                        ? 'border border-[#F5C451]/35 bg-[#F5C451]/15 text-[#F5C451]'
                        : 'text-zinc-300 hover:bg-white/5'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-white/10 pt-3">
              <div className="truncate text-xs font-semibold text-white">{user.name}</div>
              <div className="truncate text-[11px] text-zinc-500">{user.email}</div>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-h-screen flex-col pb-20 lg:pb-0 lg:pl-64">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-white/[0.08] bg-[#060609]/90 px-4 backdrop-blur-md sm:h-16 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu de navegação"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#0d1018] text-zinc-300 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2">
              <BrandLogoRS size="sm" className="lg:hidden" />
              <span className="font-gothic whitespace-nowrap text-lg leading-none text-[#F5C451] lg:hidden">
                Reunião de Sales
              </span>
              <h1 className="hidden truncate font-display text-lg font-semibold text-white lg:block">
                {activeNav.label}
              </h1>
            </div>
          </div>

          <div className="hidden items-center gap-2 text-xs text-zinc-400 md:flex">
            <span>Brasília</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular text-zinc-300">
              {formatDateBR(referenceDateISO)}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingMeeting(null);
              setMeetingModalDate(referenceDateISO);
              setMeetingModalOpen(true);
            }}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#F5C451] to-[#D99B26] px-3 py-2 text-xs font-bold text-[#060609] shadow-[0_0_16px_rgba(245,196,81,0.25)] transition-all hover:brightness-110 sm:px-3.5"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span className="sm:hidden">Reunião</span>
            <span className="hidden sm:inline">Nova Reunião</span>
          </button>
        </header>

        {/* Notice Banner */}
        {notice && (
          <div className="mx-4 mt-4 sm:mx-6">
            <div
              role="status"
              className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs ${
                notice.type === 'error'
                  ? 'border-[#FF4D6D]/45 bg-[#FF4D6D]/10 text-red-200'
                  : 'border-[#10F29A]/40 bg-[#10F29A]/10 text-emerald-100'
              }`}
            >
              <span>{notice.text}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Fechar aviso"
                className="text-current opacity-75 hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Active View Viewport */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6">
          {isLoadingWorkspace ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-28 animate-pulse rounded-2xl border border-white/[0.06] bg-[#0e1018]"
                />
              ))}
            </div>
          ) : (
            <>
              {activeSection === 'dashboard' && (
                <DashboardView
                  workspace={workspace}
                  referenceDateISO={referenceDateISO}
                  onNewMeeting={(dateISO) => {
                    setEditingMeeting(null);
                    setMeetingModalDate(dateISO ?? referenceDateISO);
                    setMeetingModalOpen(true);
                  }}
                  onEditMeeting={(m) => {
                    setEditingMeeting(m);
                    setMeetingModalDate(m.date);
                    setMeetingModalOpen(true);
                  }}
                  onCancelMeeting={handleCancelMeeting}
                  onOpenSaleConfirm={(m, initialMode) =>
                    setSaleConfirmState({ meeting: m, initialMode })
                  }
                  onNavigate={(sec) => setActiveSection(sec)}
                />
              )}

              {activeSection === 'agenda' && (
                <AgendaView
                  meetings={workspace.meetings}
                  googleEvents={googleEvents}
                  googleCalendarConnected={googleCalendarConnected}
                  isSyncingGoogle={isSyncingGoogle}
                  referenceDateISO={referenceDateISO}
                  defaultViewMode={workspace.settings.defaultAgendaView ?? 'mensal'}
                  onSelectDayToCreate={(dateISO) => {
                    setEditingMeeting(null);
                    setMeetingModalDate(dateISO);
                    setMeetingModalOpen(true);
                  }}
                  onEditMeeting={(m) => {
                    setEditingMeeting(m);
                    setMeetingModalDate(m.date);
                    setMeetingModalOpen(true);
                  }}
                  onCancelMeeting={handleCancelMeeting}
                  onImportGoogleEvents={handleImportGoogleEvents}
                  onSyncAllToGoogle={handleSyncAllToGoogle}
                  onConnectGoogle={handleConnectGoogleOnly}
                  onExportICS={handleExportICS}
                  onImportICSFile={handleImportICSFile}
                />
              )}

              {activeSection === 'reunioes' && (
                <MeetingsView
                  meetings={workspace.meetings}
                  onNewMeeting={() => {
                    setEditingMeeting(null);
                    setMeetingModalDate(referenceDateISO);
                    setMeetingModalOpen(true);
                  }}
                  onEditMeeting={(m) => {
                    setEditingMeeting(m);
                    setMeetingModalDate(m.date);
                    setMeetingModalOpen(true);
                  }}
                  onCancelMeeting={handleCancelMeeting}
                  onOpenSaleConfirm={(m, initialMode) =>
                    setSaleConfirmState({ meeting: m, initialMode })
                  }
                  onRequestDelete={handleRequestDeleteMeeting}
                />
              )}

              {activeSection === 'vendas' && (
                <SalesView
                  workspace={workspace}
                  referenceDateISO={referenceDateISO}
                  onOpenSaleConfirm={(m, initialMode) =>
                    setSaleConfirmState({ meeting: m, initialMode })
                  }
                  onEditMeeting={(m) => {
                    setEditingMeeting(m);
                    setMeetingModalDate(m.date);
                    setMeetingModalOpen(true);
                  }}
                />
              )}

              {activeSection === 'relatorios' && <ReportsView workspace={workspace} />}

              {activeSection === 'configuracoes' && (
                <SettingsView
                  user={user}
                  settings={workspace.settings}
                  googleCalendarConnected={googleCalendarConnected}
                  onUpdateProfileName={handleUpdateProfileName}
                  onUpdateMonthlyGoal={(goal) => {
                    commitWorkspace((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, monthlyGoal: goal },
                    }));
                  }}
                  onUpdateAgendaSettings={(partial) => {
                    commitWorkspace((prev) => ({
                      ...prev,
                      settings: { ...prev.settings, ...partial },
                    }));
                  }}
                  onConnectGoogle={handleConnectGoogleOnly}
                  onDisconnectGoogle={handleDisconnectGoogle}
                  onExportICS={handleExportICS}
                  onImportICSFile={handleImportICSFile}
                  onRequestClearWorkspace={handleRequestClearWorkspace}
                  onSignOut={handleSignOut}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Compact Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navegação rápida mobile"
        className="fixed inset-x-0 bottom-0 z-20 grid h-16 grid-cols-5 border-t border-white/[0.08] bg-[#0a0b10]/95 backdrop-blur-md lg:hidden"
      >
        {(
          [
            { id: 'dashboard', label: 'Painel', icon: LayoutDashboard },
            { id: 'agenda', label: 'Agenda', icon: CalendarDays },
            { id: 'reunioes', label: 'Reuniões', icon: ClipboardList },
            { id: 'vendas', label: 'Vendas', icon: DollarSign },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id)}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                active ? 'text-[#F5C451]' : 'text-zinc-400'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-zinc-400"
        >
          <Menu className="h-4 w-4" />
          <span>Mais</span>
        </button>
      </nav>

      {/* Modals */}
      <MeetingModal
        open={meetingModalOpen}
        initialDate={meetingModalDate}
        editingMeeting={editingMeeting}
        allMeetings={workspace.meetings}
        clients={workspace.clients}
        products={workspace.products ?? []}
        settings={workspace.settings}
        googleCalendarConnected={googleCalendarConnected}
        onClose={() => {
          setMeetingModalOpen(false);
          setEditingMeeting(null);
        }}
        onSave={handleSaveMeetingWithConfirmIfGoogle}
        onAddProduct={handleAddProductOffer}
        onRemoveProduct={handleRemoveProductOffer}
        onConnectGoogle={handleConnectGoogleOnly}
        onCancelMeeting={handleCancelMeeting}
        onOpenSaleConfirm={(m, initialMode) => {
          setMeetingModalOpen(false);
          setSaleConfirmState({ meeting: m, initialMode });
        }}
        onRequestDelete={handleRequestDeleteMeeting}
      />

      <SaleConfirmModal
        open={Boolean(saleConfirmState)}
        meeting={saleConfirmState?.meeting ?? null}
        initialMode={saleConfirmState?.initialMode}
        onClose={() => setSaleConfirmState(null)}
        onConfirmSale={handleConfirmSale}
        onMarkNotClosed={handleMarkSaleNotClosed}
      />

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title ?? ''}
        description={confirmState?.description ?? ''}
        confirmLabel={confirmState?.confirmLabel}
        tone={confirmState?.tone}
        busy={confirmBusy}
        onCancel={() => {
          if (!confirmBusy) setConfirmState(null);
        }}
        onConfirm={async () => {
          if (!confirmState) return;
          setConfirmBusy(true);
          try {
            await confirmState.onConfirm();
          } finally {
            setConfirmBusy(false);
            setConfirmState(null);
          }
        }}
      />
    </div>
  );
}

import type { GoogleCalendarEventItem, Meeting } from '../types/sales';

const CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';

export class CalendarAuthExpiredError extends Error {
  constructor() {
    super('Sessão do Google Calendar expirada. Reconecte sua conta Google.');
    this.name = 'CalendarAuthExpiredError';
  }
}

interface RawGoogleEvent {
  id: string;
  summary?: string;
  description?: string;
  status?: string;
  htmlLink?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  extendedProperties?: {
    private?: {
      salesControlId?: string;
    };
  };
}

function toSaoPauloDateAndTime(dateTimeStr?: string, dateOnlyStr?: string): { date: string; time: string } {
  if (dateTimeStr) {
    const dt = new Date(dateTimeStr);
    if (!Number.isNaN(dt.getTime())) {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Sao_Paulo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(dt);
      const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
      const m = parts.find((p) => p.type === 'month')?.value ?? '01';
      const d = parts.find((p) => p.type === 'day')?.value ?? '01';
      const hh = parts.find((p) => p.type === 'hour')?.value ?? '09';
      const mm = parts.find((p) => p.type === 'minute')?.value ?? '00';
      return { date: `${y}-${m}-${d}`, time: `${hh}:${mm}` };
    }
  }
  return { date: dateOnlyStr || '2026-01-01', time: '09:00' };
}

function toGoogleDateTimeRFC3339(dateISO: string, hhmm: string): string {
  // Brasília standard offset -03:00 with explicit timeZone: America/Sao_Paulo
  return `${dateISO}T${hhmm}:00-03:00`;
}

export async function listGoogleCalendarEvents(
  accessToken: string,
  timeMinISO: string,
  timeMaxISO: string
): Promise<GoogleCalendarEventItem[]> {
  const params = new URLSearchParams({
    timeMin: `${timeMinISO}T00:00:00-03:00`,
    timeMax: `${timeMaxISO}T23:59:59-03:00`,
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '250',
  });

  const res = await fetch(`${CALENDAR_API_BASE}?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (res.status === 401) {
    throw new CalendarAuthExpiredError();
  }
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Erro ao carregar Google Calendar: ${errText}`);
  }

  const data = (await res.json()) as { items?: RawGoogleEvent[] };
  const items = data.items ?? [];

  return items
    .filter((item) => item.status !== 'cancelled')
    .map((item) => {
      const start = toSaoPauloDateAndTime(item.start?.dateTime, item.start?.date);
      const end = toSaoPauloDateAndTime(item.end?.dateTime, item.end?.date);
      return {
        id: item.id,
        summary: item.summary || 'Compromisso sem título',
        description: item.description,
        startDate: start.date,
        startTime: start.time,
        endTime: end.time === start.time ? '10:00' : end.time,
        status: item.status,
        htmlLink: item.htmlLink,
      };
    });
}

function buildGoogleEventPayload(meeting: Meeting) {
  const descLines = [
    `Cliente: ${meeting.clientName}`,
    meeting.clientPhone ? `WhatsApp/Telefone: ${meeting.clientPhone}` : '',
    meeting.productOrService ? `Produto/Serviço: ${meeting.productOrService}` : '',
    `Valor Previsto: R$ ${meeting.predictedValue.toFixed(2)}`,
    meeting.notes ? `Observações: ${meeting.notes}` : '',
  ].filter(Boolean);

  return {
    summary: `[SALES CONTROL] ${meeting.clientName}${meeting.productOrService ? ` — ${meeting.productOrService}` : ''}`,
    description: descLines.join('\n'),
    start: {
      dateTime: toGoogleDateTimeRFC3339(meeting.date, meeting.startTime),
      timeZone: 'America/Sao_Paulo',
    },
    end: {
      dateTime: toGoogleDateTimeRFC3339(meeting.date, meeting.endTime),
      timeZone: 'America/Sao_Paulo',
    },
    extendedProperties: {
      private: {
        salesControlId: meeting.id,
      },
    },
  };
}

export async function upsertGoogleCalendarEvent(
  accessToken: string,
  meeting: Meeting
): Promise<string> {
  // Check by extendedProperties private salesControlId first to prevent duplicates
  if (!meeting.googleEventId) {
    const checkParams = new URLSearchParams({
      privateExtendedProperty: `salesControlId=${meeting.id}`,
      maxResults: '1',
    });
    const checkRes = await fetch(`${CALENDAR_API_BASE}?${checkParams.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (checkRes.status === 401) throw new CalendarAuthExpiredError();
    if (checkRes.ok) {
      const found = (await checkRes.json()) as { items?: RawGoogleEvent[] };
      if (found.items && found.items[0]?.id) {
        meeting = { ...meeting, googleEventId: found.items[0].id };
      }
    }
  }

  const payload = buildGoogleEventPayload(meeting);
  const url = meeting.googleEventId
    ? `${CALENDAR_API_BASE}/${encodeURIComponent(meeting.googleEventId)}`
    : CALENDAR_API_BASE;
  const method = meeting.googleEventId ? 'PATCH' : 'POST';

  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (res.status === 401) {
    throw new CalendarAuthExpiredError();
  }
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Erro ao sincronizar evento no Google Calendar: ${errText}`);
  }

  const created = (await res.json()) as { id: string };
  return created.id;
}

export async function deleteGoogleCalendarEvent(
  accessToken: string,
  googleEventId: string
): Promise<void> {
  const res = await fetch(`${CALENDAR_API_BASE}/${encodeURIComponent(googleEventId)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (res.status === 401) {
    throw new CalendarAuthExpiredError();
  }
  // 404/410 means already deleted on Google Calendar
  if (!res.ok && res.status !== 404 && res.status !== 410) {
    const errText = await res.text();
    throw new Error(`Erro ao remover evento no Google Calendar: ${errText}`);
  }
}

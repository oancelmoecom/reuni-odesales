import type { Meeting } from '../types/sales';
import { formatBRL } from './formatters';

function formatICSDateTime(isoDate: string, hhmm: string): string {
  const cleanDate = isoDate.replace(/-/g, '');
  const [hh, mm] = hhmm.split(':');
  return `${cleanDate}T${(hh ?? '09').padStart(2, '0')}${(mm ?? '00').padStart(2, '0')}00`;
}

function escapeICS(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

export function generateICS(meetings: Meeting[]): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SALES CONTROL//Agenda Comercial//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:SALES CONTROL',
    'X-WR-TIMEZONE:America/Sao_Paulo',
  ];

  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

  for (const m of meetings) {
    if (m.status === 'cancelada') continue;
    const uid = m.googleEventId ? `${m.googleEventId}@google` : `salescontrol-${m.id}@salescontrol.app`;
    const summary = `${m.clientName}${m.productOrService ? ` — ${m.productOrService}` : ''}`;
    const descParts = [
      `Cliente: ${m.clientName}`,
      m.clientPhone ? `WhatsApp/Tel: ${m.clientPhone}` : '',
      m.productOrService ? `Produto/Serviço: ${m.productOrService}` : '',
      `Valor Previsto: ${formatBRL(m.predictedValue)}`,
      m.realizedValue !== null ? `Valor Realizado: ${formatBRL(m.realizedValue)}` : '',
      `Status: ${m.status}`,
      m.notes ? `Obs: ${m.notes}` : '',
    ].filter(Boolean);

    lines.push(
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;TZID=America/Sao_Paulo:${formatICSDateTime(m.date, m.startTime)}`,
      `DTEND;TZID=America/Sao_Paulo:${formatICSDateTime(m.date, m.endTime)}`,
      `SUMMARY:${escapeICS(summary)}`,
      `DESCRIPTION:${escapeICS(descParts.join('\n'))}`,
      'STATUS:CONFIRMED',
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export interface ParsedICSEvent {
  uid: string;
  summary: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  description: string;
}

function unescapeICS(text: string): string {
  return text
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\');
}

function parseICSDateVal(rawVal: string): { date: string; time: string } | null {
  const val = rawVal.trim();
  const match = val.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})\d{2}(Z)?)?/);
  if (!match) return null;
  const [, y, m, d, hh, mm, isUtc] = match;
  if (!hh || !mm) {
    return { date: `${y}-${m}-${d}`, time: '09:00' };
  }
  if (isUtc === 'Z') {
    const dt = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), 0));
    const spParts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(dt);
    const yr = spParts.find((p) => p.type === 'year')?.value ?? y;
    const mo = spParts.find((p) => p.type === 'month')?.value ?? m;
    const dy = spParts.find((p) => p.type === 'day')?.value ?? d;
    const hr = spParts.find((p) => p.type === 'hour')?.value ?? hh;
    const mn = spParts.find((p) => p.type === 'minute')?.value ?? mm;
    return { date: `${yr}-${mo}-${dy}`, time: `${hr}:${mn}` };
  }
  return { date: `${y}-${m}-${d}`, time: `${hh}:${mm}` };
}

export function parseICS(icsContent: string): ParsedICSEvent[] {
  // Unfold RFC 5545 folded lines
  const unfolded = icsContent.replace(/\r?\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);

  const events: ParsedICSEvent[] = [];
  let inEvent = false;
  let current: Partial<ParsedICSEvent> = {};

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      inEvent = true;
      current = {};
      continue;
    }
    if (line === 'END:VEVENT') {
      inEvent = false;
      if (current.date && current.summary) {
        events.push({
          uid: current.uid || `ics_${current.date}_${current.startTime}_${current.summary}`,
          summary: current.summary,
          date: current.date,
          startTime: current.startTime || '09:00',
          endTime: current.endTime || '10:00',
          description: current.description || '',
        });
      }
      continue;
    }
    if (!inEvent) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx < 0) continue;
    const keyPart = line.slice(0, colonIdx).toUpperCase();
    const rawVal = line.slice(colonIdx + 1);
    const baseKey = keyPart.split(';')[0];

    if (baseKey === 'UID') current.uid = rawVal.trim();
    else if (baseKey === 'SUMMARY') current.summary = unescapeICS(rawVal.trim());
    else if (baseKey === 'DESCRIPTION') current.description = unescapeICS(rawVal.trim());
    else if (baseKey === 'DTSTART') {
      const parsed = parseICSDateVal(rawVal);
      if (parsed) {
        current.date = parsed.date;
        current.startTime = parsed.time;
      }
    } else if (baseKey === 'DTEND') {
      const parsed = parseICSDateVal(rawVal);
      if (parsed) {
        current.endTime = parsed.time;
      }
    }
  }

  return events;
}

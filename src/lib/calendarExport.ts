import { formatMoney } from './opportunityUtils';
import type { Opportunity } from '../types/tracker';

export type CalendarExportTarget = 'deadline' | 'event';

function isIsoDate(val?: string | null): val is string {
  return Boolean(val && /^\d{4}-\d{2}-\d{2}$/.test(val.trim()));
}

function toCompactDate(iso: string): string {
  return iso.trim().replace(/-/g, '');
}

function addDaysCompact(iso: string, days: number): string {
  const [y, m, d] = iso.trim().split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + days));
  const yy = next.getUTCFullYear();
  const mm = String(next.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(next.getUTCDate()).padStart(2, '0');
  return `${yy}${mm}${dd}`;
}

function escapeIcsText(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function foldIcsLine(line: string): string {
  if (line.length <= 74) return line;
  const chunks: string[] = [];
  let idx = 0;
  chunks.push(line.slice(0, 74));
  idx = 74;
  while (idx < line.length) {
    chunks.push(' ' + line.slice(idx, idx + 73));
    idx += 73;
  }
  return chunks.join('\r\n');
}

function buildDescription(opp: Opportunity): string {
  const lines: string[] = [];
  if (opp.organizer) lines.push(`Organizer: ${opp.organizer}`);
  lines.push(`Category: ${opp.type === 'internship' ? 'Internship' : 'Hackathon'} (${opp.mode})`);
  lines.push(
    `Fee: ${
      opp.isFree || opp.feeAmount <= 0
        ? 'Free'
        : `${formatMoney(opp.feeAmount, opp.currency)}${opp.feePerMember ? ' / person' : ' per team'}`
    }`,
  );
  if (opp.rewardSummary) lines.push(`Reward / Stipend: ${opp.rewardSummary}`);
  if (opp.tracks) lines.push(`Tracks: ${opp.tracks}`);
  if (opp.participants.length > 0) {
    lines.push(
      `Team (${opp.participants.length}): ${opp.participants
        .map((p) => `${p.name} (${p.role})`)
        .join(', ')}`,
    );
  }
  if (opp.officialUrl) lines.push(`Official Link: ${opp.officialUrl}`);
  if (opp.notes) lines.push(`Notes: ${opp.notes}`);
  return lines.join('\n');
}

function buildVEvent(
  opp: Opportunity,
  target: CalendarExportTarget,
  dtStamp: string,
): string | null {
  let startCompact = '';
  let endCompact = '';
  let summary = '';

  if (target === 'deadline') {
    if (!isIsoDate(opp.lastDate)) return null;
    startCompact = toCompactDate(opp.lastDate);
    endCompact = addDaysCompact(opp.lastDate, 1);
    summary = `[Deadline] ${opp.title}`;
  } else {
    const startIso = isIsoDate(opp.eventStartDate)
      ? opp.eventStartDate
      : isIsoDate(opp.eventEndDate)
        ? opp.eventEndDate
        : '';
    if (!startIso) return null;
    const endIso = isIsoDate(opp.eventEndDate) && opp.eventEndDate >= startIso
      ? opp.eventEndDate
      : startIso;
    startCompact = toCompactDate(startIso);
    endCompact = addDaysCompact(endIso, 1);
    summary = opp.title;
  }

  const description = buildDescription(opp);
  const location = opp.location || (opp.mode === 'online' ? 'Online' : '');
  const uid = `crewtrack-${opp.id}-${target}@crewtrack.app`;

  const lines = [
    'BEGIN:VEVENT',
    foldIcsLine(`UID:${uid}`),
    `DTSTAMP:${dtStamp}`,
    `DTSTART;VALUE=DATE:${startCompact}`,
    `DTEND;VALUE=DATE:${endCompact}`,
    foldIcsLine(`SUMMARY:${escapeIcsText(summary)}`),
    foldIcsLine(`DESCRIPTION:${escapeIcsText(description)}`),
    ...(location ? [foldIcsLine(`LOCATION:${escapeIcsText(location)}`)] : []),
    ...(opp.officialUrl ? [foldIcsLine(`URL:${opp.officialUrl}`)] : []),
    'BEGIN:VALARM',
    'TRIGGER:-P1D',
    'ACTION:DISPLAY',
    foldIcsLine(`DESCRIPTION:Reminder: ${escapeIcsText(summary)} is tomorrow`),
    'END:VALARM',
    'END:VEVENT',
  ];

  return lines.join('\r\n');
}

export function getCalendarTargets(opp: Opportunity): {
  hasDeadline: boolean;
  hasEventWindow: boolean;
  hasAnyDate: boolean;
} {
  const hasDeadline = isIsoDate(opp.lastDate);
  const hasEventWindow = isIsoDate(opp.eventStartDate) || isIsoDate(opp.eventEndDate);
  return {
    hasDeadline,
    hasEventWindow,
    hasAnyDate: hasDeadline || hasEventWindow,
  };
}

export function buildGoogleCalendarUrl(
  opp: Opportunity,
  preferredTarget?: CalendarExportTarget,
): string | null {
  const { hasDeadline, hasEventWindow } = getCalendarTargets(opp);
  const target: CalendarExportTarget | null =
    preferredTarget === 'deadline' && hasDeadline
      ? 'deadline'
      : preferredTarget === 'event' && hasEventWindow
        ? 'event'
        : hasDeadline
          ? 'deadline'
          : hasEventWindow
            ? 'event'
            : null;

  if (!target) return null;

  let dates = '';
  let title = opp.title;

  if (target === 'deadline' && isIsoDate(opp.lastDate)) {
    dates = `${toCompactDate(opp.lastDate)}/${addDaysCompact(opp.lastDate, 1)}`;
    title = `[Deadline] ${opp.title}`;
  } else {
    const startIso = isIsoDate(opp.eventStartDate) ? opp.eventStartDate : opp.eventEndDate;
    const endIso =
      isIsoDate(opp.eventEndDate) && opp.eventEndDate >= startIso ? opp.eventEndDate : startIso;
    dates = `${toCompactDate(startIso)}/${addDaysCompact(endIso, 1)}`;
  }

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates,
    details: buildDescription(opp),
  });
  const location = opp.location || (opp.mode === 'online' ? 'Online' : '');
  if (location) params.set('location', location);

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function downloadOpportunityIcs(
  opp: Opportunity,
  target: CalendarExportTarget | 'all' = 'all',
): boolean {
  const now = new Date();
  const dtStamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

  const events: string[] = [];
  if (target === 'all' || target === 'deadline') {
    const ev = buildVEvent(opp, 'deadline', dtStamp);
    if (ev) events.push(ev);
  }
  if (target === 'all' || target === 'event') {
    const ev = buildVEvent(opp, 'event', dtStamp);
    if (ev) events.push(ev);
  }

  if (events.length === 0) return false;

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CrewTrack//Team Hackathon & Internship Tracker//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...events,
    'END:VCALENDAR',
    '',
  ].join('\r\n');

  const slug =
    opp.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'opportunity';

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${slug}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

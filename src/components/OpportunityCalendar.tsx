import React, { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import {
  formatEventWindow,
  getDeadlineInfo,
  toInputDate,
} from '../lib/opportunityUtils';
import { STATUS_LABELS, type Opportunity } from '../types/tracker';

interface OpportunityCalendarProps {
  opportunities: Opportunity[];
  onSelect: (opp: Opportunity) => void;
}

type CalendarItemKind = 'deadline' | 'event-start' | 'event-day' | 'event-end';

interface CalendarEntry {
  key: string;
  opp: Opportunity;
  kind: CalendarItemKind;
  labelPrefix: string;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const d = new Date(year, monthIndex, day);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dayStr = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dayStr}`;
}

function parseIsoParts(iso: string): { year: number; monthIndex: number; day: number } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return { year: y, monthIndex: m - 1, day: d };
}

function addDaysToIso(iso: string, delta: number): string {
  const parts = parseIsoParts(iso);
  if (!parts) return iso;
  const d = new Date(parts.year, parts.monthIndex, parts.day + delta);
  return toIsoDate(d.getFullYear(), d.getMonth(), d.getDate());
}

function diffDaysIso(startIso: string, endIso: string): number {
  const a = parseIsoParts(startIso);
  const b = parseIsoParts(endIso);
  if (!a || !b) return 0;
  const d1 = new Date(a.year, a.monthIndex, a.day).getTime();
  const d2 = new Date(b.year, b.monthIndex, b.day).getTime();
  return Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
}

export const OpportunityCalendar: React.FC<OpportunityCalendarProps> = ({
  opportunities,
  onSelect,
}) => {
  const today = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);

  const todayIso = useMemo(
    () => toIsoDate(today.getFullYear(), today.getMonth(), today.getDate()),
    [today],
  );

  const [cursorMonth, setCursorMonth] = useState<{ year: number; monthIndex: number }>(() => ({
    year: today.getFullYear(),
    monthIndex: today.getMonth(),
  }));

  const [selectedDayIso, setSelectedDayIso] = useState<string>(todayIso);
  const [showDeadlines, setShowDeadlines] = useState(true);
  const [showEventDates, setShowEventDates] = useState(true);

  const { dayMap, unscheduledOpps, monthScheduledCount, nextScheduledDate } = useMemo(() => {
    const map = new Map<string, CalendarEntry[]>();
    const unscheduled: Opportunity[] = [];

    const pushEntry = (dateIso: string, entry: CalendarEntry) => {
      const list = map.get(dateIso);
      if (list) list.push(entry);
      else map.set(dateIso, [entry]);
    };

    for (const opp of opportunities) {
      const lastIso = toInputDate(opp.lastDate);
      const startIso = toInputDate(opp.eventStartDate);
      const endIso = toInputDate(opp.eventEndDate);

      if (!lastIso && !startIso && !endIso) {
        unscheduled.push(opp);
        continue;
      }

      if (showDeadlines && lastIso) {
        pushEntry(lastIso, {
          key: `${opp.id}-deadline-${lastIso}`,
          opp,
          kind: 'deadline',
          labelPrefix: 'Due',
        });
      }

      if (showEventDates) {
        if (startIso && endIso && endIso >= startIso) {
          const span = diffDaysIso(startIso, endIso);
          if (span === 0) {
            pushEntry(startIso, {
              key: `${opp.id}-event-${startIso}`,
              opp,
              kind: 'event-start',
              labelPrefix: 'Event',
            });
          } else if (span <= 5) {
            for (let offset = 0; offset <= span; offset++) {
              const iso = addDaysToIso(startIso, offset);
              pushEntry(iso, {
                key: `${opp.id}-span-${iso}`,
                opp,
                kind:
                  offset === 0
                    ? 'event-start'
                    : offset === span
                      ? 'event-end'
                      : 'event-day',
                labelPrefix:
                  offset === 0 ? 'Starts' : offset === span ? 'Ends' : `Day ${offset + 1}`,
              });
            }
          } else {
            // Long duration (e.g. multi-week internships): pin Start and End dates cleanly
            pushEntry(startIso, {
              key: `${opp.id}-start-${startIso}`,
              opp,
              kind: 'event-start',
              labelPrefix: 'Starts',
            });
            pushEntry(endIso, {
              key: `${opp.id}-end-${endIso}`,
              opp,
              kind: 'event-end',
              labelPrefix: 'Ends',
            });
          }
        } else if (startIso) {
          pushEntry(startIso, {
            key: `${opp.id}-start-${startIso}`,
            opp,
            kind: 'event-start',
            labelPrefix: 'Starts',
          });
        } else if (endIso) {
          pushEntry(endIso, {
            key: `${opp.id}-end-${endIso}`,
            opp,
            kind: 'event-end',
            labelPrefix: 'Ends',
          });
        }
      }
    }

    // Sort entries within each day: deadlines first, then start/event, then title
    const kindWeight: Record<CalendarItemKind, number> = {
      deadline: 0,
      'event-start': 1,
      'event-day': 2,
      'event-end': 3,
    };
    for (const [, list] of map) {
      list.sort(
        (a, b) =>
          kindWeight[a.kind] - kindWeight[b.kind] ||
          a.opp.title.localeCompare(b.opp.title),
      );
    }

    const monthPrefix = `${cursorMonth.year}-${String(cursorMonth.monthIndex + 1).padStart(2, '0')}-`;
    let inMonth = 0;
    const futureDates: string[] = [];

    for (const [dateIso, list] of map) {
      if (dateIso.startsWith(monthPrefix)) {
        inMonth += list.length;
      }
      if (dateIso >= todayIso) {
        futureDates.push(dateIso);
      }
    }
    futureDates.sort();

    return {
      dayMap: map,
      unscheduledOpps: unscheduled,
      monthScheduledCount: inMonth,
      nextScheduledDate: futureDates[0] || [...map.keys()].sort()[0] || null,
    };
  }, [opportunities, showDeadlines, showEventDates, cursorMonth, todayIso]);

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(cursorMonth.year, cursorMonth.monthIndex, 1);
    const startWeekday = firstOfMonth.getDay();
    const daysInMonth = new Date(cursorMonth.year, cursorMonth.monthIndex + 1, 0).getDate();
    const totalNeeded = startWeekday + daysInMonth;
    const totalCells = Math.ceil(totalNeeded / 7) * 7;

    const cells: Array<{
      dateIso: string;
      dayNum: number;
      inCurrentMonth: boolean;
      entries: CalendarEntry[];
    }> = [];

    for (let i = 0; i < totalCells; i++) {
      const cellDate = new Date(cursorMonth.year, cursorMonth.monthIndex, 1 - startWeekday + i);
      const dateIso = toIsoDate(cellDate.getFullYear(), cellDate.getMonth(), cellDate.getDate());
      const inCurrentMonth =
        cellDate.getFullYear() === cursorMonth.year &&
        cellDate.getMonth() === cursorMonth.monthIndex;

      cells.push({
        dateIso,
        dayNum: cellDate.getDate(),
        inCurrentMonth,
        entries: dayMap.get(dateIso) ?? [],
      });
    }

    return cells;
  }, [cursorMonth, dayMap]);

  const monthHeading = useMemo(
    () =>
      new Date(cursorMonth.year, cursorMonth.monthIndex, 1).toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
      }),
    [cursorMonth],
  );

  const selectedEntries = dayMap.get(selectedDayIso) ?? [];
  const selectedDayFormatted = useMemo(() => {
    const parts = parseIsoParts(selectedDayIso);
    if (!parts) return selectedDayIso;
    return new Date(parts.year, parts.monthIndex, parts.day).toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }, [selectedDayIso]);

  const stepMonth = (delta: number) => {
    setCursorMonth((prev) => {
      const next = new Date(prev.year, prev.monthIndex + delta, 1);
      return { year: next.getFullYear(), monthIndex: next.getMonth() };
    });
  };

  const jumpToIsoDate = (dateIso: string) => {
    const parts = parseIsoParts(dateIso);
    if (!parts) return;
    setCursorMonth({ year: parts.year, monthIndex: parts.monthIndex });
    setSelectedDayIso(dateIso);
  };

  return (
    <div className="space-y-5">
      <section className="bg-white border border-stone-200/80 rounded-2xl overflow-hidden">
        {/* Calendar Header Toolbar */}
        <div className="px-5 py-4 border-b border-stone-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-sm font-semibold text-stone-900 min-w-[140px]">
              {monthHeading}
            </h2>

            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => stepMonth(-1)}
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-stone-600 hover:text-stone-900 bg-stone-50 hover:bg-stone-100 border border-stone-200 rounded-lg transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => jumpToIsoDate(todayIso)}
                className="min-h-[36px] px-3 text-xs font-medium text-stone-700 bg-stone-50 hover:bg-stone-100 border border-stone-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Today
              </button>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => stepMonth(1)}
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-stone-600 hover:text-stone-900 bg-stone-50 hover:bg-stone-100 border border-stone-200 rounded-lg transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <span className="text-xs text-stone-500 font-mono tabular-nums whitespace-nowrap">
              {monthScheduledCount} {monthScheduledCount === 1 ? 'milestone' : 'milestones'} this month
            </span>

            {monthScheduledCount === 0 && nextScheduledDate && (
              <button
                type="button"
                onClick={() => jumpToIsoDate(nextScheduledDate)}
                className="text-xs font-medium text-[#F25C2A] hover:underline cursor-pointer whitespace-nowrap"
              >
                Jump to scheduled →
              </button>
            )}
          </div>

          {/* Interactive Marker Filters */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowDeadlines((v) => !v)}
              aria-pressed={showDeadlines}
              className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[36px] ${
                showDeadlines
                  ? 'bg-stone-900 text-white border-stone-900'
                  : 'bg-white text-stone-600 border-stone-200 hover:text-stone-900'
              }`}
            >
              <span className="w-2 h-2 rounded-xs bg-[#F25C2A] inline-block" />
              Deadlines
            </button>

            <button
              type="button"
              onClick={() => setShowEventDates((v) => !v)}
              aria-pressed={showEventDates}
              className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[36px] ${
                showEventDates
                  ? 'bg-stone-900 text-white border-stone-900'
                  : 'bg-white text-stone-600 border-stone-200 hover:text-stone-900'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-xs inline-block ${
                  showEventDates ? 'bg-emerald-400' : 'bg-stone-400'
                }`}
              />
              Event Dates
            </button>
          </div>
        </div>

        {/* Weekday Column Labels */}
        <div className="grid grid-cols-7 border-b border-stone-200/80 bg-stone-50/70">
          {WEEKDAYS.map((day) => (
            <div
              key={day}
              className="py-2 px-2 text-center text-xs font-medium text-stone-500"
            >
              {day}
            </div>
          ))}
        </div>

        {/* 7-Column Month Grid */}
        <div className="grid grid-cols-7 divide-x divide-y divide-stone-200/70 border-b border-stone-200/70">
          {calendarCells.map((cell) => {
            const isToday = cell.dateIso === todayIso;
            const isSelected = cell.dateIso === selectedDayIso;
            const visibleEntries = cell.entries.slice(0, 3);
            const overflowCount = cell.entries.length - visibleEntries.length;

            return (
              <div
                key={cell.dateIso}
                onClick={() => setSelectedDayIso(cell.dateIso)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedDayIso(cell.dateIso);
                  }
                }}
                aria-label={`${cell.dateIso}, ${cell.entries.length} scheduled items`}
                className={`min-h-[68px] md:min-h-[118px] p-1.5 md:p-2 text-left transition-colors cursor-pointer flex flex-col ${
                  isSelected
                    ? 'bg-stone-100/90'
                    : cell.inCurrentMonth
                      ? 'bg-white hover:bg-stone-50/80'
                      : 'bg-stone-50/50 text-stone-400 hover:bg-stone-50'
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span
                    className={`w-6 h-6 inline-flex items-center justify-center text-xs font-mono tabular-nums rounded-full ${
                      isToday
                        ? 'bg-[#F25C2A] text-white font-bold'
                        : isSelected
                          ? 'bg-stone-900 text-white font-semibold'
                          : cell.inCurrentMonth
                            ? 'text-stone-800 font-medium'
                            : 'text-stone-400'
                    }`}
                  >
                    {cell.dayNum}
                  </span>

                  {cell.entries.length > 0 && (
                    <span className="md:hidden text-[11px] font-mono tabular-nums font-semibold text-[#c94418]">
                      {cell.entries.length}
                    </span>
                  )}
                </div>

                {/* Desktop cell items */}
                <div className="hidden md:flex flex-col gap-1 flex-1 min-w-0">
                  {visibleEntries.map((entry) => {
                    const isDeadline = entry.kind === 'deadline';
                    return (
                      <button
                        key={entry.key}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedDayIso(cell.dateIso);
                          onSelect(entry.opp);
                        }}
                        title={`${entry.labelPrefix}: ${entry.opp.title}`}
                        className={`w-full text-left px-1.5 py-1 rounded-md text-[11px] leading-tight truncate transition-colors cursor-pointer ${
                          isDeadline
                            ? 'bg-[#F25C2A]/10 text-[#c94418] hover:bg-[#F25C2A]/20 font-medium'
                            : entry.opp.type === 'internship'
                              ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 font-medium'
                              : 'bg-stone-100 text-stone-800 hover:bg-stone-200 font-medium'
                        }`}
                      >
                        <span className="opacity-75 mr-1">{entry.labelPrefix}:</span>
                        <span>{entry.opp.title}</span>
                      </button>
                    );
                  })}

                  {overflowCount > 0 && (
                    <span className="text-[11px] font-mono tabular-nums text-stone-500 px-1 pt-0.5">
                      +{overflowCount} more
                    </span>
                  )}
                </div>

                {/* Mobile compact marker bars */}
                {cell.entries.length > 0 && (
                  <div className="flex md:hidden flex-wrap gap-1 mt-auto pt-1">
                    {cell.entries.slice(0, 4).map((entry) => (
                      <span
                        key={entry.key}
                        className={`h-1.5 w-3 rounded-xs ${
                          entry.kind === 'deadline'
                            ? 'bg-[#F25C2A]'
                            : entry.opp.type === 'internship'
                              ? 'bg-emerald-600'
                              : 'bg-stone-800'
                        }`}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Selected Day Schedule Breakdown */}
        <div className="px-5 py-4 bg-stone-50/50">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-stone-500" />
              <h3 className="text-sm font-semibold text-stone-900">{selectedDayFormatted}</h3>
            </div>
            <span className="text-xs font-mono tabular-nums text-stone-500">
              {selectedEntries.length} {selectedEntries.length === 1 ? 'item' : 'items'}
            </span>
          </div>

          {selectedEntries.length === 0 ? (
            <p className="text-xs text-stone-500">
              No deadlines or event dates scheduled on this day. Select a highlighted date to inspect milestones.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {selectedEntries.map((entry) => {
                const deadline = getDeadlineInfo(entry.opp.lastDate);
                const isDeadline = entry.kind === 'deadline';
                return (
                  <button
                    key={`detail-${entry.key}`}
                    type="button"
                    onClick={() => onSelect(entry.opp)}
                    className="bg-white border border-stone-200/80 hover:border-stone-300 rounded-xl px-3.5 py-2.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-stone-500">
                        <span className={isDeadline ? 'text-[#c94418] font-semibold' : 'text-stone-700 font-semibold'}>
                          {entry.labelPrefix}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span className="capitalize">{entry.opp.type}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{STATUS_LABELS[entry.opp.status]}</span>
                      </p>
                      <p className="text-sm font-semibold text-stone-900 truncate mt-0.5">
                        {entry.opp.title}
                      </p>
                      <p className="text-xs text-stone-500 truncate mt-0.5">
                        {entry.opp.organizer || 'Organizer TBD'} ·{' '}
                        {formatEventWindow(entry.opp.eventStartDate, entry.opp.eventEndDate)}
                      </p>
                    </div>

                    <div className="text-right shrink-0 flex items-center gap-2">
                      <span className="text-xs font-mono tabular-nums text-stone-600">
                        {deadline.label}
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-stone-400" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Unscheduled Opportunities (Missing Dates) */}
      {unscheduledOpps.length > 0 && (
        <section className="bg-white border border-stone-200/80 rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-semibold text-stone-900">
              Unscheduled Opportunities
            </h3>
            <span className="text-xs font-mono tabular-nums text-stone-500">
              {unscheduledOpps.length} without dates
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {unscheduledOpps.map((opp) => (
              <button
                key={opp.id}
                type="button"
                onClick={() => onSelect(opp)}
                className="text-left bg-stone-50 hover:bg-stone-100 rounded-xl px-3.5 py-2.5 transition-colors cursor-pointer"
              >
                <p className="text-xs font-semibold text-stone-900 truncate">{opp.title}</p>
                <p className="text-xs text-stone-500 truncate mt-0.5">
                  {opp.organizer || 'Organizer TBD'} · Add last date or event dates
                </p>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

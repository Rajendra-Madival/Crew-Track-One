import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { ArrowRight, Calendar, Clock } from 'lucide-react';
import {
  formatEventWindow,
  formatMoney,
  getDeadlineInfo,
} from '../lib/opportunityUtils';
import { STATUS_LABELS, type Opportunity } from '../types/tracker';

interface ChronologicalTimelineProps {
  opportunities: Opportunity[];
  onSelectOpp: (opp: Opportunity) => void;
  onOpenAddModal: () => void;
}

type TypeFilter = 'all' | 'hackathon' | 'internship';
type RangeWindow = 'all' | '30d' | '90d';

const DAY_MS = 24 * 60 * 60 * 1000;

function parseIsoDayMs(dateStr?: string): number | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const ts = new Date(y, m - 1, d).getTime();
  return Number.isNaN(ts) ? null : ts;
}

function formatShortAxisDate(ms: number): string {
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

function formatFullDate(ms: number): string {
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

interface TimelineLane {
  opp: Opportunity;
  lastMs: number | null;
  startMs: number | null;
  endMs: number | null;
  earliestMs: number;
  latestMs: number;
}

export const ChronologicalTimeline: React.FC<ChronologicalTimelineProps> = ({
  opportunities,
  onSelectOpp,
  onOpenAddModal,
}) => {
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [rangeWindow, setRangeWindow] = useState<RangeWindow>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const todayMs = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  }, []);

  const activeOpps = useMemo(
    () => opportunities.filter((o) => o.status !== 'archived'),
    [opportunities],
  );

  const filteredOpps = useMemo(() => {
    return activeOpps.filter((o) =>
      typeFilter === 'all' ? true : o.type === typeFilter,
    );
  }, [activeOpps, typeFilter]);

  const { lanes, undatedCount } = useMemo(() => {
    const parsed: TimelineLane[] = [];
    let noDateCount = 0;

    for (const opp of filteredOpps) {
      const lastMs = parseIsoDayMs(opp.lastDate);
      const rawStart = parseIsoDayMs(opp.eventStartDate);
      const rawEnd = parseIsoDayMs(opp.eventEndDate);
      const startMs = rawStart ?? rawEnd;
      const endMs = rawEnd && rawStart && rawEnd >= rawStart ? rawEnd : startMs;

      const pts = [lastMs, startMs, endMs].filter((x): x is number => x !== null);
      if (pts.length === 0) {
        noDateCount += 1;
        continue;
      }

      parsed.push({
        opp,
        lastMs,
        startMs,
        endMs,
        earliestMs: Math.min(...pts),
        latestMs: Math.max(...pts),
      });
    }

    parsed.sort((a, b) => a.earliestMs - b.earliestMs);
    return { lanes: parsed, undatedCount: noDateCount };
  }, [filteredOpps]);

  const { axisStartMs, axisEndMs, visibleLanes, ticks, todayPct } = useMemo(() => {
    if (lanes.length === 0) {
      return {
        axisStartMs: todayMs - 3 * DAY_MS,
        axisEndMs: todayMs + 30 * DAY_MS,
        visibleLanes: [] as TimelineLane[],
        ticks: [] as Array<{ ms: number; label: string; pct: number }>,
        todayPct: null as number | null,
      };
    }

    let startMs: number;
    let endMs: number;
    let scopedLanes = lanes;

    if (rangeWindow === '30d') {
      startMs = todayMs - 3 * DAY_MS;
      endMs = todayMs + 30 * DAY_MS;
      scopedLanes = lanes.filter(
        (l) => l.latestMs >= startMs && l.earliestMs <= endMs,
      );
    } else if (rangeWindow === '90d') {
      startMs = todayMs - 5 * DAY_MS;
      endMs = todayMs + 90 * DAY_MS;
      scopedLanes = lanes.filter(
        (l) => l.latestMs >= startMs && l.earliestMs <= endMs,
      );
    } else {
      const minEvent = Math.min(...lanes.map((l) => l.earliestMs), todayMs);
      const maxEvent = Math.max(...lanes.map((l) => l.latestMs), todayMs);
      const rawSpan = Math.max(14 * DAY_MS, maxEvent - minEvent);
      const padLeft = Math.max(2 * DAY_MS, Math.round(rawSpan * 0.05));
      const padRight = Math.max(4 * DAY_MS, Math.round(rawSpan * 0.08));
      startMs = minEvent - padLeft;
      endMs = maxEvent + padRight;
    }

    const totalSpan = Math.max(DAY_MS, endMs - startMs);
    const tickCount = 6;
    const generatedTicks = Array.from({ length: tickCount }, (_, i) => {
      const ratio = i / (tickCount - 1);
      const ms = startMs + ratio * totalSpan;
      return {
        ms,
        label: formatShortAxisDate(ms),
        pct: ratio * 100,
      };
    });

    const tPct =
      todayMs >= startMs && todayMs <= endMs
        ? ((todayMs - startMs) / totalSpan) * 100
        : null;

    return {
      axisStartMs: startMs,
      axisEndMs: endMs,
      visibleLanes: scopedLanes,
      ticks: generatedTicks,
      todayPct: tPct,
    };
  }, [lanes, rangeWindow, todayMs]);

  // Keep active spotlight synced to visible lanes
  const activeLane = useMemo(() => {
    if (visibleLanes.length === 0) return null;
    if (selectedId) {
      const found = visibleLanes.find((l) => l.opp.id === selectedId);
      if (found) return found;
    }
    return (
      visibleLanes.find((l) => l.latestMs >= todayMs) ?? visibleLanes[0]
    );
  }, [visibleLanes, selectedId, todayMs]);

  useEffect(() => {
    if (selectedId && !visibleLanes.some((l) => l.opp.id === selectedId)) {
      setSelectedId(null);
    }
  }, [selectedId, visibleLanes]);

  const toPct = (ms: number) => {
    const span = Math.max(DAY_MS, axisEndMs - axisStartMs);
    const raw = ((ms - axisStartMs) / span) * 100;
    return Math.min(99, Math.max(1, raw));
  };

  return (
    <MotionConfig reducedMotion="user">
      <section
        aria-label="Chronological opportunity timeline"
        className="bg-white border border-stone-200/80 rounded-2xl overflow-hidden"
      >
        {/* Header & Segmented Controls */}
        <div className="px-5 py-4 border-b border-stone-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
          <div>
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#F25C2A]" />
              <h2 className="text-sm font-semibold text-stone-900">
                Chronological Timeline
              </h2>
              <span className="text-xs font-mono tabular-nums text-stone-500">
                · {visibleLanes.length} scheduled
              </span>
            </div>
            <p className="text-xs text-stone-500 mt-0.5">
              All hackathon and internship deadlines and event windows mapped horizontally by date.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Category Filter */}
            <div
              role="tablist"
              aria-label="Timeline category filter"
              className="relative inline-flex items-center p-1 bg-stone-100 rounded-xl"
            >
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'hackathon', label: 'Hackathons' },
                  { id: 'internship', label: 'Internships' },
                ] as const
              ).map((tab) => {
                const isActive = typeFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setTypeFilter(tab.id)}
                    className={`relative z-10 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'text-stone-900'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="timeline-type-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 bg-white rounded-lg shadow-xs -z-10"
                      />
                    )}
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Time Horizon Filter */}
            <div
              role="tablist"
              aria-label="Timeline date horizon"
              className="relative inline-flex items-center p-1 bg-stone-100 rounded-xl"
            >
              {(
                [
                  { id: 'all', label: 'All Dates' },
                  { id: '30d', label: '30 Days' },
                  { id: '90d', label: '90 Days' },
                ] as const
              ).map((win) => {
                const isActive = rangeWindow === win.id;
                return (
                  <button
                    key={win.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setRangeWindow(win.id)}
                    className={`relative z-10 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'text-stone-900'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="timeline-range-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 bg-white rounded-lg shadow-xs -z-10"
                      />
                    )}
                    {win.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {visibleLanes.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-stone-900">
              {lanes.length === 0
                ? 'No dated hackathons or internships yet'
                : `No events scheduled within the next ${rangeWindow === '30d' ? '30' : '90'} days`}
            </p>
            <p className="text-xs text-stone-500 mt-1 max-w-md mx-auto">
              {lanes.length === 0
                ? 'Add a deadline or start/end date to any opportunity to map it on the chronological timeline.'
                : 'Switch to "All Dates" to view earlier or later events on your calendar.'}
            </p>
            {lanes.length === 0 ? (
              <button
                type="button"
                onClick={onOpenAddModal}
                className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-stone-900 rounded-xl hover:bg-stone-800 transition-colors cursor-pointer min-h-[38px]"
              >
                Add Opportunity
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setRangeWindow('all')}
                className="mt-4 px-4 py-2 text-xs font-medium text-stone-700 bg-stone-100 rounded-xl hover:bg-stone-200 transition-colors cursor-pointer min-h-[38px]"
              >
                Show All Dates
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Legend Bar */}
            <div className="px-5 py-2.5 bg-stone-50/60 border-b border-stone-100 flex flex-wrap items-center justify-between gap-3 text-xs text-stone-500">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-2 rounded-xs bg-stone-900 inline-block" />
                  Hackathon window
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-2 rounded-xs bg-[#F25C2A] inline-block" />
                  Internship window
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rotate-45 bg-white border-2 border-stone-900 inline-block" />
                  Apply deadline
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-0.5 h-3 bg-[#F25C2A] inline-block" />
                  Today
                </span>
              </div>
              <span className="font-mono tabular-nums">
                {formatFullDate(axisStartMs)} — {formatFullDate(axisEndMs)}
              </span>
            </div>

            {/* Horizontal Chronological Axis + Lanes */}
            <div className="overflow-x-auto">
              <div className="min-w-[600px] lg:min-w-0">
                {/* Axis Tick Header */}
                <div className="flex items-center border-b border-stone-200/80 bg-stone-50/40 px-5 py-2.5">
                  <div className="w-40 sm:w-52 shrink-0 pr-4 text-xs font-medium text-stone-500">
                    Opportunity
                  </div>
                  <div className="relative flex-1 h-5">
                    {ticks.map((tick, i) => (
                      <span
                        key={tick.ms}
                        style={{
                          left: `${tick.pct}%`,
                          transform:
                            i === 0
                              ? 'translateX(0%)'
                              : i === ticks.length - 1
                                ? 'translateX(-100%)'
                                : 'translateX(-50%)',
                        }}
                        className="absolute top-0 text-xs font-mono tabular-nums text-stone-500 whitespace-nowrap"
                      >
                        {tick.label}
                      </span>
                    ))}
                    {todayPct !== null && (
                      <span
                        style={{ left: `${todayPct}%`, transform: 'translateX(-50%)' }}
                        className="absolute -bottom-1 text-[11px] font-semibold text-[#c94418] bg-white px-1 rounded"
                      >
                        Today
                      </span>
                    )}
                  </div>
                </div>

                {/* Chronological Lanes */}
                <div className="divide-y divide-stone-100 max-h-[340px] overflow-y-auto">
                  {visibleLanes.map((lane, idx) => {
                    const { opp, lastMs, startMs, endMs } = lane;
                    const isSelected = activeLane?.opp.id === opp.id;
                    const deadlineInfo = getDeadlineInfo(opp.lastDate);
                    const isInternship = opp.type === 'internship';
                    const barColor = isInternship ? 'bg-[#F25C2A]' : 'bg-stone-900';

                    const hasSpan = startMs !== null && endMs !== null;
                    const spanLeftPct = hasSpan ? toPct(startMs) : 0;
                    const spanRightPct = hasSpan ? toPct(endMs) : 0;
                    const spanWidthPct = hasSpan
                      ? Math.max(1.8, spanRightPct - spanLeftPct)
                      : 0;

                    const deadlinePct = lastMs !== null ? toPct(lastMs) : null;
                    const connectorStart =
                      deadlinePct !== null && hasSpan
                        ? Math.min(deadlinePct, spanLeftPct)
                        : null;
                    const connectorEnd =
                      deadlinePct !== null && hasSpan
                        ? Math.max(deadlinePct, spanLeftPct)
                        : null;

                    return (
                      <motion.div
                        key={opp.id}
                        initial={{ opacity: 0, x: -12 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{
                          duration: 0.3,
                          delay: Math.min(idx * 0.04, 0.4),
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        onClick={() => setSelectedId(opp.id)}
                        onDoubleClick={() => onSelectOpp(opp)}
                        className={`relative flex items-center px-5 py-3 transition-colors cursor-pointer ${
                          isSelected ? 'bg-stone-50/90' : 'hover:bg-stone-50/50'
                        }`}
                      >
                        {isSelected && (
                          <motion.div
                            layoutId="timeline-row-highlight"
                            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                            className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-r-full bg-[#F25C2A]"
                          />
                        )}

                        {/* Left Opportunity Summary */}
                        <div className="w-40 sm:w-52 shrink-0 pr-4 min-w-0">
                          <p className="text-xs font-semibold text-stone-900 truncate">
                            {opp.title}
                          </p>
                          <p className="text-xs text-stone-500 truncate mt-0.5">
                            <span className="capitalize">{opp.type}</span>
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono tabular-nums">
                              {opp.lastDate ? deadlineInfo.label : formatEventWindow(opp.eventStartDate, opp.eventEndDate)}
                            </span>
                          </p>
                        </div>

                        {/* Chronological Horizontal Track */}
                        <div className="relative flex-1 h-8 flex items-center">
                          {/* Subtle Vertical Grid Lines */}
                          {ticks.slice(1, -1).map((tick) => (
                            <span
                              key={tick.ms}
                              style={{ left: `${tick.pct}%` }}
                              className="absolute top-0 bottom-0 w-px bg-stone-100 pointer-events-none"
                            />
                          ))}

                          {/* Today Vertical Line */}
                          {todayPct !== null && (
                            <span
                              style={{ left: `${todayPct}%` }}
                              className="absolute top-0 bottom-0 w-px bg-[#F25C2A]/60 pointer-events-none z-10"
                            />
                          )}

                          {/* Horizontal Track Baseline */}
                          <div className="w-full h-px bg-stone-100" />

                          {/* Connector line between deadline & event start */}
                          {connectorStart !== null &&
                            connectorEnd !== null &&
                            connectorEnd - connectorStart > 1.5 && (
                              <div
                                style={{
                                  left: `${connectorStart}%`,
                                  width: `${connectorEnd - connectorStart}%`,
                                }}
                                className="absolute h-px border-t border-dashed border-stone-300 pointer-events-none"
                              />
                            )}

                          {/* Event / Internship Duration Span Bar */}
                          {hasSpan && (
                            <motion.div
                              initial={{ scaleX: 0, opacity: 0.4 }}
                              animate={{ scaleX: 1, opacity: 1 }}
                              transition={{
                                duration: 0.44,
                                delay: 0.06 + Math.min(idx * 0.04, 0.35),
                                ease: [0.16, 1, 0.3, 1],
                              }}
                              style={{
                                left: `${spanLeftPct}%`,
                                width: `${spanWidthPct}%`,
                                transformOrigin: 'left center',
                              }}
                              title={`${opp.title}: ${formatEventWindow(opp.eventStartDate, opp.eventEndDate)}`}
                              className={`absolute h-2.5 rounded-full ${barColor} ${
                                isSelected ? 'ring-2 ring-stone-900/15' : 'opacity-90'
                              }`}
                            />
                          )}

                          {/* Last Date Deadline Milestone Marker */}
                          {deadlinePct !== null && (
                            <motion.div
                              initial={{ scale: 0, opacity: 0 }}
                              animate={{ scale: 1, opacity: 1 }}
                              whileHover={{ scale: 1.25 }}
                              transition={{
                                type: 'spring',
                                stiffness: 460,
                                damping: 24,
                                delay: 0.12 + Math.min(idx * 0.04, 0.35),
                              }}
                              style={{
                                left: `${deadlinePct}%`,
                                marginLeft: '-6px',
                              }}
                              title={`Deadline: ${deadlineInfo.formattedDate} (${deadlineInfo.label})`}
                              className={`absolute z-20 w-3 h-3 rotate-45 border-2 bg-white ${
                                deadlineInfo.urgency === 'overdue' ||
                                deadlineInfo.urgency === 'critical'
                                  ? 'border-red-600'
                                  : isInternship
                                    ? 'border-[#F25C2A]'
                                    : 'border-stone-900'
                              }`}
                            />
                          )}

                          {/* Inline date caption placed on whichever side has room */}
                          {(() => {
                            const rightEdge = Math.max(
                              deadlinePct ?? 0,
                              hasSpan ? spanLeftPct + spanWidthPct : 0,
                            );
                            const leftEdge = Math.min(
                              deadlinePct ?? 100,
                              hasSpan ? spanLeftPct : 100,
                            );
                            const placeLeft = rightEdge > 74 && leftEdge > 22;
                            const caption = hasSpan
                              ? formatEventWindow(opp.eventStartDate, opp.eventEndDate)
                              : deadlineInfo.formattedDate;
                            return (
                              <span
                                style={
                                  placeLeft
                                    ? { right: `${Math.max(2, 100 - leftEdge + 1.5)}%` }
                                    : { left: `${Math.min(82, rightEdge + 1.5)}%` }
                                }
                                className="absolute text-[11px] font-mono tabular-nums text-stone-500 whitespace-nowrap max-w-[140px] truncate pointer-events-none hidden sm:inline"
                              >
                                {caption}
                              </span>
                            );
                          })()}
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Animated Spotlight Detail Footer */}
            <AnimatePresence mode="wait">
              {activeLane && (
                <motion.div
                  key={activeLane.opp.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  className="px-5 py-3.5 bg-stone-50/80 border-t border-stone-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-500">
                      <span className="font-semibold text-stone-900">
                        {activeLane.opp.title}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{activeLane.opp.organizer || 'Organizer TBD'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{STATUS_LABELS[activeLane.opp.status]}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-600 font-mono tabular-nums">
                      {activeLane.opp.lastDate && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-[#F25C2A]" />
                          Apply by {getDeadlineInfo(activeLane.opp.lastDate).formattedDate} (
                          {getDeadlineInfo(activeLane.opp.lastDate).label})
                        </span>
                      )}
                      {(activeLane.opp.eventStartDate || activeLane.opp.eventEndDate) && (
                        <span>
                          Window:{' '}
                          {formatEventWindow(
                            activeLane.opp.eventStartDate,
                            activeLane.opp.eventEndDate,
                          )}
                        </span>
                      )}
                      <span>
                        {activeLane.opp.isFree
                          ? 'Free entry'
                          : `${formatMoney(activeLane.opp.feeAmount, activeLane.opp.currency)}`}
                      </span>
                      {undatedCount > 0 && (
                        <span className="font-sans text-stone-500">
                          · {undatedCount} undated not shown
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectOpp(activeLane.opp)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-stone-900 rounded-xl hover:bg-stone-800 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[38px]"
                  >
                    Inspect Details
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}
      </section>
    </MotionConfig>
  );
};

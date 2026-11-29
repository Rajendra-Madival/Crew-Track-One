import React, { useMemo, useState } from 'react';
import { ArrowUpDown, CalendarPlus, ChevronRight, ExternalLink } from 'lucide-react';
import { downloadOpportunityIcs, getCalendarTargets } from '../lib/calendarExport';
import {
  calculateFeeSummary,
  formatMoney,
  getDeadlineInfo,
} from '../lib/opportunityUtils';
import { STATUS_LABELS, type Opportunity, type OpportunityStatus } from '../types/tracker';

interface OpportunityTableProps {
  opportunities: Opportunity[];
  onSelect: (opp: Opportunity) => void;
  onStatusChange: (oppId: string, status: OpportunityStatus) => void;
}

function getQuickSortTuple(opp: Opportunity): [number, number, string] {
  if (opp.status === 'archived') {
    const d = getDeadlineInfo(opp.lastDate).daysLeft;
    return [5, d !== null ? Math.abs(d) : Number.MAX_SAFE_INTEGER, opp.title];
  }

  const info = getDeadlineInfo(opp.lastDate);
  if (info.urgency === 'critical' && info.daysLeft !== null) {
    return [0, info.daysLeft, opp.title];
  }
  if (info.urgency === 'soon' && info.daysLeft !== null) {
    return [1, info.daysLeft, opp.title];
  }
  if (info.urgency === 'overdue' && info.daysLeft !== null) {
    return [2, Math.abs(info.daysLeft), opp.title];
  }
  if (info.urgency === 'upcoming' && info.daysLeft !== null) {
    return [3, info.daysLeft, opp.title];
  }
  return [4, Number.MAX_SAFE_INTEGER, opp.title];
}

export const OpportunityTable: React.FC<OpportunityTableProps> = ({
  opportunities,
  onSelect,
  onStatusChange,
}) => {
  const [quickSort, setQuickSort] = useState(false);

  const urgentActiveCount = useMemo(
    () =>
      opportunities.filter((opp) => {
        if (opp.status === 'archived') return false;
        const u = getDeadlineInfo(opp.lastDate).urgency;
        return u === 'critical' || u === 'soon' || u === 'overdue';
      }).length,
    [opportunities],
  );

  const displayedOpportunities = useMemo(() => {
    if (!quickSort) return opportunities;
    return [...opportunities].sort((a, b) => {
      const [rankA, daysA, titleA] = getQuickSortTuple(a);
      const [rankB, daysB, titleB] = getQuickSortTuple(b);
      if (rankA !== rankB) return rankA - rankB;
      if (daysA !== daysB) return daysA - daysB;
      return titleA.localeCompare(titleB);
    });
  }, [opportunities, quickSort]);

  return (
    <div className="bg-white border border-stone-200/80 rounded-2xl overflow-hidden">
      {/* Table Utility Bar with Quick Sort Toggle */}
      <div className="px-4 sm:px-5 py-3 border-b border-stone-200/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 font-mono tabular-nums">
          <span className="font-sans font-semibold text-stone-900">
            {displayedOpportunities.length}{' '}
            {displayedOpportunities.length === 1 ? 'opportunity' : 'opportunities'}
          </span>
          {urgentActiveCount > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#F25C2A] font-medium">
                {urgentActiveCount} urgent active
              </span>
            </>
          )}
          {quickSort && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-sans text-stone-600">
                Urgent un-archived deadlines pinned first
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={quickSort}
          onClick={() => setQuickSort((prev) => !prev)}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-xl border transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[38px] ${
            quickSort
              ? 'bg-stone-900 text-white border-stone-900'
              : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50 hover:text-stone-900'
          }`}
        >
          <ArrowUpDown className={`w-3.5 h-3.5 ${quickSort ? 'text-[#F25C2A]' : 'text-stone-500'}`} />
          <span>Quick Sort</span>
          <span className={`font-mono text-xs ${quickSort ? 'text-stone-300' : 'text-stone-500'}`}>
            {quickSort ? 'On' : 'Off'}
          </span>
        </button>
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-stone-200/80 bg-stone-50/70 text-xs font-medium text-stone-500">
              <th className="py-3 px-5">Opportunity</th>
              <th className="py-3 px-3">Type</th>
              <th className="py-3 px-3">Last Date</th>
              <th className="py-3 px-3 text-right">Fee</th>
              <th className="py-3 px-3">Team &amp; Roles</th>
              <th className="py-3 px-3">Stage</th>
              <th className="py-3 px-5 text-right">Link</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100 text-sm">
            {displayedOpportunities.map((opp) => {
              const deadline = getDeadlineInfo(opp.lastDate);
              const feeSummary = calculateFeeSummary(opp);
              const isArchived = opp.status === 'archived';

              const deadlineTone = isArchived
                ? 'text-stone-400'
                : deadline.urgency === 'overdue' || deadline.urgency === 'critical'
                  ? 'text-red-600 font-medium'
                  : deadline.urgency === 'soon'
                    ? 'text-[#F25C2A] font-medium'
                    : 'text-stone-600';

              const feeText = opp.isFree
                ? 'Free'
                : formatMoney(feeSummary.totalTeamFee, opp.currency);

              const feeSub = opp.isFree
                ? opp.rewardSummary || 'No fee'
                : feeSummary.pendingAmount > 0
                  ? `${formatMoney(feeSummary.pendingAmount, opp.currency)} due`
                  : 'All paid';

              return (
                <tr
                  key={opp.id}
                  onClick={() => onSelect(opp)}
                  className={`hover:bg-stone-50/80 transition-colors cursor-pointer group ${
                    isArchived ? 'opacity-65' : ''
                  }`}
                >
                  <td className="py-3.5 px-5 max-w-[280px]">
                    <p className="font-semibold text-stone-900 truncate group-hover:text-[#F25C2A] transition-colors">
                      {opp.title}
                    </p>
                    <p className="text-xs text-stone-500 truncate mt-0.5">
                      {[opp.organizer || 'Organizer TBD', opp.mode, opp.location]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </td>

                  <td className="py-3.5 px-3 whitespace-nowrap text-xs font-medium text-stone-700 capitalize">
                    {opp.type}
                  </td>

                  <td className="py-3.5 px-3 whitespace-nowrap">
                    <p className={`text-xs font-mono tabular-nums ${deadlineTone}`}>
                      {deadline.label}
                    </p>
                    <p className="text-xs text-stone-500 font-mono tabular-nums mt-0.5">
                      {deadline.formattedDate}
                    </p>
                  </td>

                  <td className="py-3.5 px-3 whitespace-nowrap text-right">
                    <p className="text-xs font-mono tabular-nums font-semibold text-stone-900">
                      {feeText}
                    </p>
                    <p
                      className={`text-xs font-mono tabular-nums mt-0.5 truncate max-w-[130px] ml-auto ${
                        !opp.isFree && feeSummary.pendingAmount > 0
                          ? 'text-[#F25C2A]'
                          : 'text-stone-500'
                      }`}
                    >
                      {feeSub}
                    </p>
                  </td>

                  <td className="py-3.5 px-3 max-w-[220px]">
                    {opp.participants.length === 0 ? (
                      <span className="text-xs text-stone-500">Unassigned</span>
                    ) : (
                      <div className="space-y-0.5">
                        <p className="text-xs font-medium text-stone-800 truncate">
                          {opp.participants.map((p) => p.name.split(' ')[0]).join(', ')}
                        </p>
                        <p className="text-xs text-stone-500 truncate">
                          {opp.participants
                            .slice(0, 2)
                            .map((p) => p.role)
                            .join(' · ')}
                          {opp.participants.length > 2
                            ? ` +${opp.participants.length - 2}`
                            : ''}
                        </p>
                      </div>
                    )}
                  </td>

                  <td
                    className="py-3.5 px-3 whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <select
                      aria-label={`Stage for ${opp.title}`}
                      value={opp.status}
                      onChange={(e) =>
                        onStatusChange(opp.id, e.target.value as OpportunityStatus)
                      }
                      className="text-xs font-medium text-stone-800 bg-white border border-stone-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-stone-900 cursor-pointer"
                    >
                      {Object.entries(STATUS_LABELS).map(([val, label]) => (
                        <option key={val} value={val}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </td>

                  <td
                    className="py-3.5 px-5 whitespace-nowrap text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center justify-end gap-1">
                      {getCalendarTargets(opp).hasAnyDate && (
                        <button
                          type="button"
                          onClick={() => downloadOpportunityIcs(opp, 'all')}
                          title="Export deadline & dates (.ics)"
                          aria-label={`Export ${opp.title} to calendar`}
                          className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center text-stone-500 hover:text-[#F25C2A] rounded-xl hover:bg-stone-100 transition-colors cursor-pointer"
                        >
                          <CalendarPlus className="w-4 h-4" />
                        </button>
                      )}
                      {opp.officialUrl ? (
                        <a
                          href={opp.officialUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${opp.title} link`}
                          className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center text-stone-500 hover:text-stone-900 rounded-xl hover:bg-stone-100 transition-colors"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      ) : !getCalendarTargets(opp).hasAnyDate ? (
                        <span className="text-xs text-stone-300">—</span>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Touch List */}
      <div className="md:hidden divide-y divide-stone-100">
        {displayedOpportunities.map((opp) => {
          const deadline = getDeadlineInfo(opp.lastDate);
          const feeSummary = calculateFeeSummary(opp);
          const isArchived = opp.status === 'archived';
          const deadlineTone = isArchived
            ? 'text-stone-500'
            : deadline.urgency === 'overdue' || deadline.urgency === 'critical'
              ? 'text-red-600 font-semibold'
              : deadline.urgency === 'soon'
                ? 'text-[#F25C2A] font-semibold'
                : 'text-stone-600';

          return (
            <div
              key={opp.id}
              onClick={() => onSelect(opp)}
              className={`p-4 active:bg-stone-50 transition-colors space-y-2.5 cursor-pointer ${
                isArchived ? 'opacity-65' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-stone-500 capitalize">
                    {[opp.type, STATUS_LABELS[opp.status], opp.mode].join(' · ')}
                  </p>
                  <h3 className="text-sm font-semibold text-stone-900 mt-0.5 truncate">
                    {opp.title}
                  </h3>
                  <p className="text-xs text-stone-500 truncate">
                    {opp.organizer || 'Organizer TBD'}
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-stone-400 shrink-0 mt-1" />
              </div>

              <div className="flex items-center justify-between gap-3 text-xs pt-0.5">
                <span className={`font-mono tabular-nums ${deadlineTone}`}>
                  {deadline.label} · {deadline.formattedDate}
                </span>
                <span className="font-mono tabular-nums font-semibold text-stone-900">
                  {opp.isFree ? 'Free' : formatMoney(feeSummary.totalTeamFee, opp.currency)}
                </span>
              </div>

              <div
                className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100"
                onClick={(e) => e.stopPropagation()}
              >
                <select
                  aria-label={`Stage for ${opp.title}`}
                  value={opp.status}
                  onChange={(e) =>
                    onStatusChange(opp.id, e.target.value as OpportunityStatus)
                  }
                  className="text-xs font-medium text-stone-800 bg-white border border-stone-200 rounded-xl px-3 py-2 min-h-[42px] focus:outline-none focus:ring-2 focus:ring-stone-900"
                >
                  {Object.entries(STATUS_LABELS).map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>

                <div className="inline-flex items-center gap-1.5">
                  {getCalendarTargets(opp).hasAnyDate && (
                    <button
                      type="button"
                      onClick={() => downloadOpportunityIcs(opp, 'all')}
                      title="Export deadline & dates (.ics)"
                      aria-label={`Export ${opp.title} to calendar`}
                      className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center text-stone-500 hover:text-[#F25C2A] rounded-xl hover:bg-stone-100 transition-colors cursor-pointer"
                    >
                      <CalendarPlus className="w-4 h-4" />
                    </button>
                  )}
                  {opp.officialUrl && (
                    <a
                      href={opp.officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${opp.title} link`}
                      className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center text-stone-500 hover:text-stone-900 rounded-xl hover:bg-stone-100 transition-colors"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

import React from 'react';
import { ExternalLink } from 'lucide-react';
import {
  calculateFeeSummary,
  formatEventWindow,
  formatMoney,
  getDeadlineInfo,
} from '../lib/opportunityUtils';
import { STATUS_LABELS, type Opportunity } from '../types/tracker';

interface OpportunityCardsProps {
  opportunities: Opportunity[];
  onSelect: (opp: Opportunity) => void;
}

export const OpportunityCards: React.FC<OpportunityCardsProps> = ({
  opportunities,
  onSelect,
}) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {opportunities.map((opp) => {
        const deadline = getDeadlineInfo(opp.lastDate);
        const feeSummary = calculateFeeSummary(opp);

        const deadlineColor =
          deadline.urgency === 'overdue' || deadline.urgency === 'critical'
            ? 'text-red-600'
            : deadline.urgency === 'soon'
              ? 'text-[#F25C2A]'
              : 'text-stone-700';

        return (
          <article
            key={opp.id}
            onClick={() => onSelect(opp)}
            className="bg-white border border-stone-200/80 rounded-2xl p-5 hover:border-stone-300 transition-colors cursor-pointer flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <p className="text-xs font-medium text-stone-500 capitalize">
                  {[opp.type, STATUS_LABELS[opp.status], opp.mode].join(' · ')}
                </p>
                {opp.officialUrl && (
                  <a
                    href={opp.officialUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    aria-label={`Open ${opp.title} link`}
                    className="text-stone-400 hover:text-stone-900 transition-colors shrink-0"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                )}
              </div>

              <h3 className="text-base font-semibold text-stone-900 mt-1.5 line-clamp-2">
                {opp.title}
              </h3>
              <p className="text-sm text-stone-600 mt-0.5 truncate">
                {opp.organizer || 'Organizer TBD'}
                {opp.location ? ` · ${opp.location}` : ''}
              </p>

              {opp.rewardSummary && (
                <p className="text-xs text-stone-700 font-medium mt-2.5 truncate">
                  {opp.rewardSummary}
                </p>
              )}
            </div>

            <div className="pt-3 border-t border-stone-200/80 grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="block text-stone-500">Last Date</span>
                <span className={`font-mono tabular-nums font-semibold mt-0.5 block ${deadlineColor}`}>
                  {deadline.label}
                </span>
                <span className="text-stone-500 font-mono tabular-nums">
                  {deadline.formattedDate}
                </span>
              </div>

              <div className="text-right">
                <span className="block text-stone-500">Fees</span>
                <span className="font-mono tabular-nums font-semibold text-stone-900 mt-0.5 block">
                  {opp.isFree ? 'Free' : formatMoney(feeSummary.totalTeamFee, opp.currency)}
                </span>
                <span
                  className={`font-mono tabular-nums ${
                    !opp.isFree && feeSummary.pendingAmount > 0
                      ? 'text-[#F25C2A]'
                      : 'text-stone-500'
                  }`}
                >
                  {opp.isFree
                    ? formatEventWindow(opp.eventStartDate, opp.eventEndDate)
                    : feeSummary.pendingAmount > 0
                      ? `${formatMoney(feeSummary.pendingAmount, opp.currency)} pending`
                      : 'All shares paid'}
                </span>
              </div>
            </div>

            <div className="pt-2.5 border-t border-stone-100 flex items-center justify-between gap-2 text-xs text-stone-600">
              <span className="truncate">
                {opp.participants.length > 0
                  ? opp.participants.map((p) => `${p.name.split(' ')[0]} (${p.role})`).join(', ')
                  : 'No teammates assigned'}
              </span>
              <span className="font-mono tabular-nums text-stone-400 shrink-0">
                {opp.teamSizeMin === opp.teamSizeMax
                  ? `${opp.teamSizeMax}p`
                  : `${opp.teamSizeMin}–${opp.teamSizeMax}p`}
              </span>
            </div>
          </article>
        );
      })}
    </div>
  );
};

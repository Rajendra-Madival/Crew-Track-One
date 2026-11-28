import React from 'react';
import { calculateFeeSummary, formatMoney, getDeadlineInfo } from '../lib/opportunityUtils';
import type { CurrencyCode, Opportunity } from '../types/tracker';

interface MetricsStripProps {
  opportunities: Opportunity[];
  defaultCurrency: CurrencyCode;
}

export const MetricsStrip: React.FC<MetricsStripProps> = ({
  opportunities,
  defaultCurrency,
}) => {
  const active = opportunities.filter((o) => o.status !== 'archived');
  const hackCount = active.filter((o) => o.type === 'hackathon').length;
  const internCount = active.filter((o) => o.type === 'internship').length;

  const urgentCount = active.filter((o) => {
    const info = getDeadlineInfo(o.lastDate);
    return info.daysLeft !== null && info.daysLeft >= 0 && info.daysLeft <= 7;
  }).length;

  const closingSoonCount = active.filter((o) => {
    const info = getDeadlineInfo(o.lastDate);
    return info.daysLeft !== null && info.daysLeft >= 0 && info.daysLeft <= 2;
  }).length;

  let totalFees = 0;
  let pendingFees = 0;
  let paidFees = 0;

  for (const opp of active) {
    const summary = calculateFeeSummary(opp);
    totalFees += summary.totalTeamFee;
    pendingFees += summary.pendingAmount;
    paidFees += summary.paidAmount;
  }

  const metrics = [
    {
      label: 'Active Opportunities',
      value: String(active.length),
      subtext: `${hackCount} hackathons · ${internCount} internships`,
      tone: 'text-stone-900',
    },
    {
      label: 'Closing Within 7 Days',
      value: String(urgentCount),
      subtext:
        closingSoonCount > 0
          ? `${closingSoonCount} closing in 48 hours`
          : 'No immediate 48h deadlines',
      tone: closingSoonCount > 0 ? 'text-red-600' : urgentCount > 0 ? 'text-[#F25C2A]' : 'text-stone-900',
    },
    {
      label: 'Total Team Fees',
      value: formatMoney(totalFees, defaultCurrency),
      subtext: `${formatMoney(paidFees, defaultCurrency)} settled so far`,
      tone: 'text-stone-900',
    },
    {
      label: 'Pending Fee Shares',
      value: formatMoney(pendingFees, defaultCurrency),
      subtext: pendingFees > 0 ? 'Awaiting teammate payments' : 'All member shares settled',
      tone: pendingFees > 0 ? 'text-[#F25C2A]' : 'text-emerald-600',
    },
  ];

  return (
    <section
      aria-label="Workspace summary metrics"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-white border border-stone-200/80 rounded-2xl divide-y sm:divide-y-0 sm:divide-x divide-stone-200/80"
    >
      {metrics.map((m) => (
        <div key={m.label} className="px-5 py-4">
          <p className="text-xs font-medium text-stone-500">{m.label}</p>
          <p className={`text-2xl font-bold tracking-tight font-mono tabular-nums mt-1 ${m.tone}`}>
            {m.value}
          </p>
          <p className="text-xs text-stone-500 mt-1">{m.subtext}</p>
        </div>
      ))}
    </section>
  );
};

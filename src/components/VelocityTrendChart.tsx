import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Opportunity } from '../types/tracker';

interface VelocityTrendChartProps {
  opportunities: Opportunity[];
  onOpenAddModal?: () => void;
}

type ChartMode = 'daily' | 'cumulative';

interface VelocityDayPoint {
  dateKey: string;
  label: string;
  fullLabel: string;
  hackathons: number;
  internships: number;
  total: number;
  cumulative: number;
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseOpportunityCreatedDate(createdAt: unknown): Date | null {
  if (createdAt === null || createdAt === undefined) {
    // Pending Firestore serverTimestamp() on an optimistic local write
    return new Date();
  }
  if (createdAt instanceof Date) {
    return Number.isNaN(createdAt.getTime()) ? null : createdAt;
  }
  if (typeof createdAt === 'object') {
    const maybeTs = createdAt as { toDate?: () => Date; seconds?: number };
    if (typeof maybeTs.toDate === 'function') {
      const d = maybeTs.toDate();
      return Number.isNaN(d.getTime()) ? null : d;
    }
    if (typeof maybeTs.seconds === 'number' && Number.isFinite(maybeTs.seconds)) {
      return new Date(maybeTs.seconds * 1000);
    }
  }
  if (typeof createdAt === 'number' && Number.isFinite(createdAt)) {
    return new Date(createdAt);
  }
  if (typeof createdAt === 'string' && createdAt.trim()) {
    const parsed = new Date(createdAt);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    dataKey?: string;
    payload?: VelocityDayPoint;
  }>;
  mode: ChartMode;
}

const VelocityTooltip: React.FC<CustomTooltipProps> = ({ active, payload, mode }) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="bg-white border border-stone-200 rounded-xl px-3.5 py-2.5 shadow-sm text-xs min-w-[164px]">
      <p className="font-semibold text-stone-900">{point.fullLabel}</p>
      <div className="mt-1.5 space-y-1 text-stone-600 font-mono tabular-nums">
        {mode === 'daily' ? (
          <>
            <div className="flex items-center justify-between gap-4">
              <span className="font-sans text-stone-500">Hackathons</span>
              <span className="font-semibold text-stone-900">{point.hackathons}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="font-sans text-stone-500">Internships</span>
              <span className="font-semibold text-[#F25C2A]">{point.internships}</span>
            </div>
            <div className="pt-1 mt-1 border-t border-stone-100 flex items-center justify-between gap-4">
              <span className="font-sans font-medium text-stone-700">Total Added</span>
              <span className="font-bold text-stone-900">{point.total}</span>
            </div>
          </>
        ) : (
          <div className="flex items-center justify-between gap-4">
            <span className="font-sans text-stone-500">30d Cumulative</span>
            <span className="font-bold text-[#F25C2A]">{point.cumulative}</span>
          </div>
        )}
      </div>
    </div>
  );
};

export const VelocityTrendChart: React.FC<VelocityTrendChartProps> = ({
  opportunities,
  onOpenAddModal,
}) => {
  const [mode, setMode] = useState<ChartMode>('daily');

  const { series, stats } = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const shortFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
    const fullFmt = new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });

    const buckets = new Map<string, VelocityDayPoint>();
    const orderedKeys: string[] = [];

    for (let offset = 29; offset >= 0; offset--) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      const key = toLocalDateKey(d);
      orderedKeys.push(key);
      buckets.set(key, {
        dateKey: key,
        label: shortFmt.format(d),
        fullLabel: offset === 0 ? `Today (${shortFmt.format(d)})` : fullFmt.format(d),
        hackathons: 0,
        internships: 0,
        total: 0,
        cumulative: 0,
      });
    }

    for (const opp of opportunities) {
      const created = parseOpportunityCreatedDate(opp.createdAt);
      if (!created) continue;
      const key = toLocalDateKey(created);
      const bucket = buckets.get(key);
      if (!bucket) continue;
      if (opp.type === 'internship') {
        bucket.internships += 1;
      } else {
        bucket.hackathons += 1;
      }
      bucket.total += 1;
    }

    let runningTotal = 0;
    let peakCount = 0;
    let last7Total = 0;
    let prev7Total = 0;

    const points: VelocityDayPoint[] = orderedKeys.map((key, idx) => {
      const b = buckets.get(key)!;
      runningTotal += b.total;
      b.cumulative = runningTotal;
      if (b.total > peakCount) peakCount = b.total;
      if (idx >= 23) last7Total += b.total;
      else if (idx >= 16) prev7Total += b.total;
      return b;
    });

    const weeklyDelta = last7Total - prev7Total;
    const weeklyDeltaLabel =
      weeklyDelta > 0
        ? `+${weeklyDelta} vs prior 7d`
        : weeklyDelta < 0
          ? `${weeklyDelta} vs prior 7d`
          : 'Same as prior 7d';

    return {
      series: points,
      stats: {
        total30d: runningTotal,
        last7Total,
        weeklyDeltaLabel,
        peakCount,
      },
    };
  }, [opportunities]);

  return (
    <section
      aria-label="30-day team opportunity velocity"
      className="bg-white border border-stone-200/80 rounded-2xl p-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="text-sm font-semibold text-stone-900">
              Opportunity Velocity (Last 30 Days)
            </h2>
            <span className="text-xs text-stone-500 font-mono tabular-nums">
              {stats.total30d} added · {stats.last7Total} this week · {stats.weeklyDeltaLabel}
            </span>
          </div>
          <p className="text-xs text-stone-500 mt-0.5">
            New hackathons and internships logged across your workspace over the past 30 days
          </p>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-auto shrink-0">
          {mode === 'daily' && (
            <div className="hidden md:flex items-center gap-3 text-xs text-stone-600">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-2.5 h-2.5 rounded-xs bg-stone-900 inline-block" />
                Hackathons
              </span>
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#F25C2A] inline-block" />
                Internships
              </span>
            </div>
          )}

          <div
            role="tablist"
            aria-label="Velocity chart view mode"
            className="inline-flex items-center p-1 bg-stone-100 rounded-xl"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'daily'}
              onClick={() => setMode('daily')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                mode === 'daily'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Daily
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'cumulative'}
              onClick={() => setMode('cumulative')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                mode === 'cumulative'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Cumulative
            </button>
          </div>
        </div>
      </div>

      {stats.total30d === 0 ? (
        <div className="mt-5 h-52 rounded-xl border border-dashed border-stone-200 bg-stone-50/60 flex flex-col items-center justify-center text-center px-4">
          <p className="text-sm font-medium text-stone-800">
            No opportunities logged in the last 30 days
          </p>
          <p className="text-xs text-stone-500 mt-1 max-w-sm">
            As teammates log or import hackathons and internships, daily momentum appears here.
          </p>
          {onOpenAddModal && (
            <button
              type="button"
              onClick={onOpenAddModal}
              className="mt-3 px-4 py-2 text-xs font-semibold text-white bg-stone-900 rounded-xl hover:bg-stone-800 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[38px]"
            >
              Add Opportunity
            </button>
          )}
        </div>
      ) : (
        <div className="mt-4 h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="velHackFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#1C1917" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="#1C1917" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="velInternFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#F25C2A" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#F25C2A" stopOpacity={0.02} />
                </linearGradient>
              </defs>

              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E7E5E4" />

              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                interval={4}
                tick={{ fill: '#78716C', fontSize: 11 }}
                dy={6}
              />

              <YAxis
                allowDecimals={false}
                axisLine={false}
                tickLine={false}
                width={32}
                tick={{ fill: '#78716C', fontSize: 11 }}
              />

              <Tooltip content={<VelocityTooltip mode={mode} />} />

              {mode === 'daily' ? (
                <>
                  <Area
                    type="monotone"
                    dataKey="hackathons"
                    name="Hackathons"
                    stackId="1"
                    stroke="#1C1917"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#velHackFill)"
                    activeDot={{ r: 4, fill: '#1C1917', strokeWidth: 0 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="internships"
                    name="Internships"
                    stackId="1"
                    stroke="#F25C2A"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#velInternFill)"
                    activeDot={{ r: 4, fill: '#F25C2A', strokeWidth: 0 }}
                  />
                </>
              ) : (
                <Area
                  type="monotone"
                  dataKey="cumulative"
                  name="Cumulative"
                  stroke="#F25C2A"
                  strokeWidth={2.25}
                  fillOpacity={1}
                  fill="url(#velInternFill)"
                  activeDot={{ r: 4.5, fill: '#F25C2A', strokeWidth: 0 }}
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
};

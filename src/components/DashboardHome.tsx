import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  CalendarClock,
  Clock,
  Download,
  Plus,
  Search,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import {
  calculateFeeSummary,
  formatMoney,
  getDeadlineInfo,
} from '../lib/opportunityUtils';
import {
  STATUS_LABELS,
  type CurrencyCode,
  type Opportunity,
  type OpportunityStatus,
  type SidebarTab,
  type TeamActivity,
  type TeamMember,
  type TeamNote,
  type TeamNoteInput,
  type TeamResource,
} from '../types/tracker';
import { ActivityFeed } from './ActivityFeed';
import { ChronologicalTimeline } from './ChronologicalTimeline';
import { QuickNotesSection } from './QuickNotesSection';
import { VelocityTrendChart } from './VelocityTrendChart';

interface DashboardHomeProps {
  userName: string;
  currentUserId: string;
  isAdmin: boolean;
  opportunities: Opportunity[];
  resources: TeamResource[];
  activities: TeamActivity[];
  activitiesLoading?: boolean;
  notes: TeamNote[];
  notesLoading?: boolean;
  members: TeamMember[];
  defaultCurrency: CurrencyCode;
  onNavigateTab: (tab: SidebarTab) => void;
  onSelectOpp: (opp: Opportunity) => void;
  onFilterByMember?: (uid: string) => void;
  onOpenAddModal: () => void;
  onOpenImportModal?: () => void;
  onOpenSkillMatch?: () => void;
  onSeedSamples: () => Promise<void>;
  onSaveNote: (input: TeamNoteInput, existing?: TeamNote) => Promise<void>;
  onToggleNotePinned: (note: TeamNote) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
  seeding: boolean;
}

function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

const PIPELINE_STAGES: Array<{ key: OpportunityStatus; short: string }> = [
  { key: 'researching', short: 'Idea' },
  { key: 'registered', short: 'Joined' },
  { key: 'submitted', short: 'Sent' },
  { key: 'shortlisted', short: 'Shortlist' },
  { key: 'selected', short: 'Won' },
];

export const DashboardHome: React.FC<DashboardHomeProps> = ({
  userName,
  currentUserId,
  isAdmin,
  opportunities,
  resources,
  activities,
  activitiesLoading = false,
  notes,
  notesLoading = false,
  members,
  defaultCurrency,
  onNavigateTab,
  onSelectOpp,
  onFilterByMember,
  onOpenAddModal,
  onOpenImportModal,
  onOpenSkillMatch,
  onSeedSamples,
  onSaveNote,
  onToggleNotePinned,
  onDeleteNote,
  seeding,
}) => {
  const [tableSearch, setTableSearch] = useState('');
  const [tableTypeFilter, setTableTypeFilter] = useState<'all' | 'hackathon' | 'internship'>('all');

  const activeOpps = useMemo(
    () => opportunities.filter((o) => o.status !== 'archived'),
    [opportunities],
  );

  const stats = useMemo(() => {
    const hackCount = activeOpps.filter((o) => o.type === 'hackathon').length;
    const internCount = activeOpps.filter((o) => o.type === 'internship').length;
    const urgentOpps = activeOpps.filter((o) => {
      const d = getDeadlineInfo(o.lastDate).daysLeft;
      return d !== null && d >= 0 && d <= 7;
    });

    let totalFees = 0;
    let paidFees = 0;
    let pendingFees = 0;

    for (const o of activeOpps) {
      const s = calculateFeeSummary(o);
      totalFees += s.totalTeamFee;
      paidFees += s.paidAmount;
      pendingFees += s.pendingAmount;
    }

    const sortedByDeadline = [...activeOpps].sort((a, b) =>
      (a.lastDate || '9999-12-31').localeCompare(b.lastDate || '9999-12-31'),
    );

    const nextClosing =
      sortedByDeadline.find((o) => {
        const d = getDeadlineInfo(o.lastDate).daysLeft;
        return d !== null && d >= 0;
      }) || sortedByDeadline[0] || null;

    return {
      hackCount,
      internCount,
      urgentCount: urgentOpps.length,
      totalFees,
      paidFees,
      pendingFees,
      nextClosing,
      sortedByDeadline,
    };
  }, [activeOpps]);

  const stageBars = useMemo(() => {
    const counts = PIPELINE_STAGES.map((stage) => {
      const hacks = activeOpps.filter(
        (o) => o.status === stage.key && o.type === 'hackathon',
      ).length;
      const interns = activeOpps.filter(
        (o) => o.status === stage.key && o.type === 'internship',
      ).length;
      return { ...stage, hacks, interns, total: hacks + interns };
    });
    const maxTotal = Math.max(1, ...counts.map((c) => c.total));
    return counts.map((c) => ({
      ...c,
      hackPct: Math.round((c.hacks / maxTotal) * 100),
      internPct: Math.round((c.interns / maxTotal) * 100),
    }));
  }, [activeOpps]);

  const memberWorkload = useMemo(() => {
    const map = new Map<
      string,
      { uid: string; name: string; hackathons: number; internships: number; total: number }
    >();

    for (const m of members) {
      map.set(m.uid, {
        uid: m.uid,
        name: m.displayName,
        hackathons: 0,
        internships: 0,
        total: 0,
      });
    }

    for (const opp of activeOpps) {
      for (const p of opp.participants) {
        const existing = map.get(p.uid) ?? {
          uid: p.uid,
          name: p.name,
          hackathons: 0,
          internships: 0,
          total: 0,
        };
        if (opp.type === 'internship') existing.internships += 1;
        else existing.hackathons += 1;
        existing.total += 1;
        map.set(p.uid, existing);
      }
    }

    const rows = [...map.values()].sort(
      (a, b) => b.total - a.total || a.name.localeCompare(b.name),
    );
    const maxTotal = Math.max(1, ...rows.map((r) => r.total));
    const minTotal = rows.length > 0 ? Math.min(...rows.map((r) => r.total)) : 0;
    const avg =
      rows.length > 0
        ? Math.round((rows.reduce((sum, r) => sum + r.total, 0) / rows.length) * 10) / 10
        : 0;
    const highThreshold = Math.max(3, Math.ceil(avg + 1.5));

    return {
      rows: rows.map((r) => {
        const rawHack = Math.round((r.hackathons / maxTotal) * 100);
        const rawIntern = Math.round((r.internships / maxTotal) * 100);
        let hackPct = r.hackathons > 0 ? Math.max(8, rawHack) : 0;
        let internPct = r.internships > 0 ? Math.max(8, rawIntern) : 0;
        if (hackPct + internPct > 100) {
          const totalPct = hackPct + internPct;
          hackPct = Math.floor((hackPct / totalPct) * 100);
          internPct = 100 - hackPct;
        }
        return {
          ...r,
          hackPct,
          internPct,
          isHighLoad: r.total >= highThreshold && r.total > minTotal,
        };
      }),
      avg,
      minTotal,
      maxCount: rows.length > 0 ? Math.max(...rows.map((r) => r.total)) : 0,
      isUneven: rows.length > 1 && Math.max(...rows.map((r) => r.total)) - minTotal >= 2,
    };
  }, [members, activeOpps]);

  const tableRows = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return stats.sortedByDeadline
      .filter((opp) => {
        if (tableTypeFilter !== 'all' && opp.type !== tableTypeFilter) return false;
        if (!q) return true;
        return (
          opp.title.toLowerCase().includes(q) ||
          opp.organizer.toLowerCase().includes(q) ||
          opp.participants.some((p) => p.name.toLowerCase().includes(q))
        );
      })
      .slice(0, 6);
  }, [stats.sortedByDeadline, tableSearch, tableTypeFilter]);

  const settlementPct =
    stats.totalFees > 0 ? Math.min(100, Math.round((stats.paidFees / stats.totalFees) * 100)) : 100;

  const firstName = (userName || 'there').split(' ')[0];

  return (
    <div className="space-y-6">
      {/* Calm Greeting Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">
            {getGreeting()}, {firstName}
          </h1>
          <p className="text-sm text-stone-500 mt-0.5">
            Stay on top of your deadlines, monitor fee shares, and track team progress.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenSkillMatch && (
            <button
              type="button"
              onClick={onOpenSkillMatch}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-sm font-medium text-stone-700 bg-white border border-stone-200/80 rounded-xl hover:bg-stone-50 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <Sparkles className="w-4 h-4 text-[#F25C2A]" />
              AI Skill Match
            </button>
          )}
          {onOpenImportModal && (
            <button
              type="button"
              onClick={onOpenImportModal}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-sm font-medium text-stone-700 bg-white border border-stone-200/80 rounded-xl hover:bg-stone-50 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <Download className="w-4 h-4 text-stone-600" />
              Import Unstop / Devpost
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAddModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-stone-900 rounded-xl hover:bg-stone-800 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Plus className="w-4 h-4" />
            Add Opportunity
          </button>
        </div>
      </div>

      {activeOpps.length === 0 ? (
        <>
          <section className="bg-white border border-stone-200/80 rounded-2xl px-6 py-14 text-center">
            <h2 className="text-base font-semibold text-stone-900">
              A calm space for your team&apos;s hackathons &amp; internships
            </h2>
            <p className="text-sm text-stone-500 max-w-md mx-auto mt-1.5 leading-relaxed">
              Click Add Opportunity to log an event manually or auto-fill from a link, or import
              directly from Unstop and Devpost.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={onOpenAddModal}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-stone-900 rounded-xl hover:bg-stone-800 transition-colors cursor-pointer min-h-[40px]"
              >
                <Plus className="w-4 h-4" />
                Add Opportunity
              </button>
              {onOpenImportModal && (
                <button
                  type="button"
                  onClick={onOpenImportModal}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-stone-700 bg-white border border-stone-200 rounded-xl hover:bg-stone-50 transition-colors cursor-pointer min-h-[40px]"
                >
                  <Download className="w-4 h-4 text-stone-600" />
                  Import from Unstop / Devpost
                </button>
              )}
              <button
                type="button"
                disabled={seeding}
                onClick={onSeedSamples}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-stone-700 bg-white border border-stone-200 rounded-xl hover:bg-stone-50 disabled:opacity-60 transition-colors cursor-pointer min-h-[40px]"
              >
                <Sparkles className="w-4 h-4 text-[#F25C2A]" />
                {seeding ? 'Loading...' : 'Load 3 Starter Examples'}
              </button>
            </div>
          </section>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
            <QuickNotesSection
              notes={notes}
              loading={notesLoading}
              currentUserId={currentUserId}
              isAdmin={isAdmin}
              onSaveNote={onSaveNote}
              onTogglePinned={onToggleNotePinned}
              onDeleteNote={onDeleteNote}
            />
            <ActivityFeed
              activities={activities}
              opportunities={opportunities}
              resources={resources}
              notes={notes}
              members={members}
              loading={activitiesLoading}
              onSelectOpp={onSelectOpp}
              onNavigateTab={onNavigateTab}
            />
          </div>
        </>
      ) : (
        <>
          {/* Top Row: 3 Balanced Bento Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left Card: Pending Fees & Category Breakdown */}
            <section className="lg:col-span-4 bg-white border border-stone-200/80 rounded-2xl p-5 flex flex-col justify-between gap-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-stone-900">Pending Team Fees</span>
                  <span className="text-xs font-mono font-medium text-stone-600 bg-stone-100 px-2.5 py-0.5 rounded-lg">
                    {defaultCurrency}
                  </span>
                </div>

                <p className="text-3xl font-bold tracking-tight font-mono tabular-nums text-stone-900 mt-2">
                  {formatMoney(stats.pendingFees, defaultCurrency)}
                </p>
                <p className="text-xs text-stone-500 mt-1">
                  {stats.pendingFees > 0
                    ? `${formatMoney(stats.paidFees, defaultCurrency)} already settled by teammates`
                    : 'All teammate fee shares are settled'}
                </p>

                <button
                  type="button"
                  onClick={() => onNavigateTab('payments')}
                  className="mt-4 w-full inline-flex items-center justify-center gap-1.5 py-2 px-3.5 text-xs font-medium text-stone-800 bg-stone-50 border border-stone-200/80 rounded-xl hover:bg-stone-100 transition-colors cursor-pointer min-h-[38px]"
                >
                  Monitor Payments
                  <ArrowRight className="w-3.5 h-3.5 text-stone-500" />
                </button>
              </div>

              <div>
                <p className="text-xs font-medium text-stone-500 mb-2.5">
                  Tracked Categories · {activeOpps.length} total
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('hackathons')}
                    className="p-2.5 text-left bg-stone-50 hover:bg-stone-100 rounded-xl transition-colors cursor-pointer"
                  >
                    <Trophy className="w-3.5 h-3.5 text-stone-700 mb-1.5" />
                    <p className="text-sm font-bold font-mono tabular-nums text-stone-900">
                      {stats.hackCount}
                    </p>
                    <p className="text-xs text-stone-500 truncate">Hackathons</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigateTab('internships')}
                    className="p-2.5 text-left bg-stone-50 hover:bg-stone-100 rounded-xl transition-colors cursor-pointer"
                  >
                    <Briefcase className="w-3.5 h-3.5 text-stone-700 mb-1.5" />
                    <p className="text-sm font-bold font-mono tabular-nums text-stone-900">
                      {stats.internCount}
                    </p>
                    <p className="text-xs text-stone-500 truncate">Internships</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigateTab('urgent')}
                    className="p-2.5 text-left bg-stone-50 hover:bg-stone-100 rounded-xl transition-colors cursor-pointer"
                  >
                    <Clock className="w-3.5 h-3.5 text-[#F25C2A] mb-1.5" />
                    <p className="text-sm font-bold font-mono tabular-nums text-stone-900">
                      {stats.urgentCount}
                    </p>
                    <p className="text-xs text-stone-500 truncate">Due 7d</p>
                  </button>
                </div>
              </div>
            </section>

            {/* Middle 2x2 Stat Grid */}
            <section className="lg:col-span-4 bg-white border border-stone-200/80 rounded-2xl p-4 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onNavigateTab('urgent')}
                className="bg-stone-50 hover:bg-stone-100 border border-[#F25C2A]/25 rounded-xl p-4 text-left flex flex-col justify-between transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-stone-700">Closing Soon</span>
                  <CalendarClock className="w-4 h-4 text-[#F25C2A]" />
                </div>
                <div className="mt-4">
                  <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#F25C2A]">
                    {stats.urgentCount}
                  </p>
                  <p className="text-xs text-stone-500 mt-1">Within next 7 days</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab('overview')}
                className="bg-stone-50 hover:bg-stone-100 rounded-xl p-4 text-left flex flex-col justify-between transition-colors cursor-pointer"
              >
                <span className="text-xs font-medium text-stone-600">Active Joined</span>
                <div className="mt-4">
                  <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-stone-900">
                    {activeOpps.length}
                  </p>
                  <p className="text-xs text-stone-500 mt-1">Live events &amp; roles</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab('resources')}
                className="bg-stone-50 hover:bg-stone-100 rounded-xl p-4 text-left flex flex-col justify-between transition-colors cursor-pointer"
              >
                <span className="text-xs font-medium text-stone-600">Team Resources</span>
                <div className="mt-4">
                  <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-stone-900">
                    {resources.length}
                  </p>
                  <p className="text-xs text-stone-500 mt-1">Shared links &amp; decks</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab('team')}
                className="bg-stone-50 hover:bg-stone-100 rounded-xl p-4 text-left flex flex-col justify-between transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-stone-600">Teammates</span>
                  <Users className="w-4 h-4 text-stone-500" />
                </div>
                <div className="mt-4">
                  <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-stone-900">
                    {members.length}
                  </p>
                  <p className="text-xs text-stone-500 mt-1">Active roster</p>
                </div>
              </button>
            </section>

            {/* Right Card: Opportunity Pipeline Chart */}
            <section className="lg:col-span-4 bg-white border border-stone-200/80 rounded-2xl p-5 flex flex-col justify-between">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-stone-900">Opportunity Pipeline</h2>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Progress across your active applications
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-4 text-xs text-stone-600 mt-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-stone-900 inline-block" />
                  Hackathons
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#F25C2A] inline-block" />
                  Internships
                </span>
              </div>

              <div className="mt-4 pt-2 grid grid-cols-5 gap-3 items-end h-40">
                {stageBars.map((bar) => (
                  <div key={bar.key} className="flex flex-col items-center h-full justify-end gap-2">
                    <span className="text-xs font-mono tabular-nums text-stone-500">
                      {bar.total}
                    </span>
                    <div className="w-full max-w-[28px] flex-1 flex flex-col justify-end gap-1">
                      {bar.internPct > 0 && (
                        <div
                          style={{ height: `${Math.max(12, bar.internPct)}%` }}
                          className="w-full bg-[#F25C2A] rounded-md transition-all"
                          title={`${bar.interns} internships`}
                        />
                      )}
                      {bar.hackPct > 0 && (
                        <div
                          style={{ height: `${Math.max(12, bar.hackPct)}%` }}
                          className="w-full bg-stone-900 rounded-md transition-all"
                          title={`${bar.hacks} hackathons`}
                        />
                      )}
                      {bar.total === 0 && (
                        <div className="w-full h-2 bg-stone-100 rounded-md" />
                      )}
                    </div>
                    <span className="text-xs text-stone-500 truncate max-w-full">
                      {bar.short}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* 30-Day Opportunity Velocity Trend Chart */}
          <VelocityTrendChart
            opportunities={opportunities}
            onOpenAddModal={onOpenAddModal}
          />

          {/* Chronological Horizontal Timeline */}
          <ChronologicalTimeline
            opportunities={opportunities}
            onSelectOpp={onSelectOpp}
            onOpenAddModal={onOpenAddModal}
          />

          {/* Bottom Row: Settlement Progress + Recent Events Table */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left 4 Cols: Fee Progress + Active Load per Member + Next Deadline */}
            <div className="lg:col-span-4 flex flex-col gap-5">
              <section className="bg-white border border-stone-200/80 rounded-2xl p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-stone-900">Fee Settlement Progress</h2>
                  <span className="text-xs font-mono tabular-nums text-stone-500">
                    {settlementPct}%
                  </span>
                </div>

                <div className="mt-4 h-3 w-full bg-stone-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#F25C2A] rounded-full transition-all"
                    style={{ width: `${settlementPct}%` }}
                  />
                </div>

                <div className="mt-3 flex items-center justify-between text-xs text-stone-600 font-mono tabular-nums">
                  <span>{formatMoney(stats.paidFees, defaultCurrency)} paid</span>
                  <span>{formatMoney(stats.totalFees, defaultCurrency)} total</span>
                </div>
              </section>

              {/* Active Opportunities per Team Member (Workload Distribution) */}
              <section className="bg-white border border-stone-200/80 rounded-2xl p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-stone-900">
                      Workload by Member
                    </h2>
                    <p className="text-xs text-stone-500 mt-0.5 font-mono tabular-nums">
                      Avg {memberWorkload.avg} active
                      {memberWorkload.rows.length > 1 &&
                        ` · ${
                          memberWorkload.isUneven
                            ? `Spread ${memberWorkload.minTotal}–${memberWorkload.maxCount}`
                            : 'Balanced'
                        }`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('team')}
                    className="text-xs font-medium text-stone-500 hover:text-stone-900 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Roster →
                  </button>
                </div>

                {memberWorkload.rows.length === 0 ? (
                  <p className="text-xs text-stone-500 mt-4">
                    No teammates assigned to active events yet.
                  </p>
                ) : (
                  <>
                    <div className="mt-4 space-y-2.5 max-h-48 overflow-y-auto pr-0.5">
                      {memberWorkload.rows.map((row) => (
                        <button
                          key={row.uid}
                          type="button"
                          onClick={() =>
                            onFilterByMember ? onFilterByMember(row.uid) : onNavigateTab('team')
                          }
                          title={`View ${row.name}'s ${row.total} active opportunities`}
                          className="w-full text-left group cursor-pointer block"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs mb-1">
                            <span className="font-medium text-stone-800 group-hover:text-[#F25C2A] transition-colors truncate">
                              {row.name}
                            </span>
                            <span className="font-mono tabular-nums shrink-0 flex items-center gap-1.5">
                              {row.isHighLoad && (
                                <span className="text-xs font-sans font-medium text-[#F25C2A]">
                                  High load
                                </span>
                              )}
                              <span className="font-semibold text-stone-900">{row.total}</span>
                            </span>
                          </div>
                          <div className="h-2 w-full bg-stone-100 rounded-full overflow-hidden flex gap-0.5">
                            {row.hackathons > 0 && (
                              <div
                                style={{ width: `${row.hackPct}%` }}
                                className="h-full bg-stone-900 rounded-l-full transition-all"
                              />
                            )}
                            {row.internships > 0 && (
                              <div
                                style={{ width: `${row.internPct}%` }}
                                className="h-full bg-[#F25C2A] rounded-r-full transition-all"
                              />
                            )}
                          </div>
                        </button>
                      ))}
                    </div>

                    <div className="mt-3.5 pt-3 border-t border-stone-100 flex items-center justify-between text-xs text-stone-500">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-xs bg-stone-900 inline-block" />
                        Hackathons
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-xs bg-[#F25C2A] inline-block" />
                        Internships
                      </span>
                      <span>Click member to filter</span>
                    </div>
                  </>
                )}
              </section>

              {stats.nextClosing && (
                <section
                  onClick={() => onSelectOpp(stats.nextClosing!)}
                  className="bg-stone-900 text-white rounded-2xl p-5 flex flex-col justify-between cursor-pointer hover:bg-stone-800 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-stone-300">
                      Next Closing Deadline
                    </span>
                    <span className="text-xs font-mono tabular-nums text-[#F25C2A] font-semibold">
                      {getDeadlineInfo(stats.nextClosing.lastDate).label}
                    </span>
                  </div>

                  <div className="my-3.5">
                    <h3 className="text-base font-semibold leading-snug line-clamp-2">
                      {stats.nextClosing.title}
                    </h3>
                    <p className="text-xs text-stone-400 mt-1 truncate">
                      {stats.nextClosing.organizer || 'Organizer TBD'} ·{' '}
                      <span className="capitalize">{stats.nextClosing.type}</span>
                    </p>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-3 border-t border-stone-800">
                    <span className="font-mono tabular-nums text-stone-300">
                      {getDeadlineInfo(stats.nextClosing.lastDate).formattedDate}
                    </span>
                    <span className="inline-flex items-center gap-1 text-stone-200 font-medium">
                      Inspect details
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </section>
              )}
            </div>

            {/* Right 8 Cols: Recent & Upcoming Opportunities Table */}
            <section className="lg:col-span-8 bg-white border border-stone-200/80 rounded-2xl overflow-hidden flex flex-col">
              <div className="px-5 py-4 border-b border-stone-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-sm font-semibold text-stone-900">Recent &amp; Upcoming</h2>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('overview')}
                    className="text-xs font-medium text-stone-500 hover:text-stone-900 cursor-pointer"
                  >
                    View all →
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1 sm:w-48">
                    <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={tableSearch}
                      onChange={(e) => setTableSearch(e.target.value)}
                      placeholder="Search..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs text-stone-900 bg-stone-50 border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[36px]"
                    />
                  </div>

                  <select
                    aria-label="Filter recent opportunities by type"
                    value={tableTypeFilter}
                    onChange={(e) =>
                      setTableTypeFilter(e.target.value as 'all' | 'hackathon' | 'internship')
                    }
                    className="px-2.5 py-1.5 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[36px]"
                  >
                    <option value="all">All Types</option>
                    <option value="hackathon">Hackathons</option>
                    <option value="internship">Internships</option>
                  </select>
                </div>
              </div>

              {tableRows.length === 0 ? (
                <div className="p-10 text-center text-sm text-stone-500">
                  No opportunities match your search.
                </div>
              ) : (
                <div className="overflow-x-auto flex-1">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-stone-200/80 bg-stone-50/70 text-xs font-medium text-stone-500">
                        <th className="py-2.5 px-5">Opportunity</th>
                        <th className="py-2.5 px-3">Type</th>
                        <th className="py-2.5 px-3 text-right">Fee</th>
                        <th className="py-2.5 px-3">Stage</th>
                        <th className="py-2.5 px-5 text-right">Last Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 text-sm">
                      {tableRows.map((opp) => {
                        const deadline = getDeadlineInfo(opp.lastDate);
                        const feeSummary = calculateFeeSummary(opp);
                        const stageColor =
                          opp.status === 'selected' || opp.status === 'registered'
                            ? 'text-emerald-700'
                            : opp.status === 'shortlisted' || opp.status === 'submitted'
                              ? 'text-amber-700'
                              : 'text-stone-600';

                        const deadlineColor =
                          deadline.urgency === 'overdue' || deadline.urgency === 'critical'
                            ? 'text-red-600 font-medium'
                            : deadline.urgency === 'soon'
                              ? 'text-amber-600 font-medium'
                              : 'text-stone-600';

                        return (
                          <tr
                            key={opp.id}
                            onClick={() => onSelectOpp(opp)}
                            className="hover:bg-stone-50/80 transition-colors cursor-pointer"
                          >
                            <td className="py-3 px-5 max-w-[230px]">
                              <p className="font-medium text-stone-900 truncate">{opp.title}</p>
                              <p className="text-xs text-stone-500 truncate">
                                {opp.organizer || 'Organizer TBD'}
                              </p>
                            </td>
                            <td className="py-3 px-3 text-xs text-stone-600 capitalize whitespace-nowrap">
                              {opp.type}
                            </td>
                            <td className="py-3 px-3 text-right text-xs font-mono tabular-nums font-medium text-stone-900 whitespace-nowrap">
                              {opp.isFree
                                ? 'Free'
                                : formatMoney(feeSummary.totalTeamFee, opp.currency)}
                            </td>
                            <td className={`py-3 px-3 text-xs font-medium whitespace-nowrap ${stageColor}`}>
                              {STATUS_LABELS[opp.status]}
                            </td>
                            <td className="py-3 px-5 text-right whitespace-nowrap">
                              <span className={`text-xs font-mono tabular-nums ${deadlineColor}`}>
                                {deadline.label}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
            <QuickNotesSection
              notes={notes}
              loading={notesLoading}
              currentUserId={currentUserId}
              isAdmin={isAdmin}
              onSaveNote={onSaveNote}
              onTogglePinned={onToggleNotePinned}
              onDeleteNote={onDeleteNote}
            />

            <ActivityFeed
              activities={activities}
              opportunities={opportunities}
              resources={resources}
              notes={notes}
              members={members}
              loading={activitiesLoading}
              onSelectOpp={onSelectOpp}
              onNavigateTab={onNavigateTab}
            />
          </div>
        </>
      )}
    </div>
  );
};

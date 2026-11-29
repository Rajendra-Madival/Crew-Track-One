import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  Activity,
  ArrowUpRight,
  BookOpenText,
  ChevronDown,
  ChevronUp,
  Coins,
  FolderGit2,
  GitCommitHorizontal,
  Link2,
  Pencil,
  PlusCircle,
  StickyNote,
  Trash2,
} from 'lucide-react';
import {
  NOTE_CATEGORY_LABELS,
  RESOURCE_CATEGORY_LABELS,
  STATUS_LABELS,
} from '../types/tracker';
import type {
  ActivityType,
  Opportunity,
  SidebarTab,
  TeamActivity,
  TeamMember,
  TeamNote,
  TeamResource,
} from '../types/tracker';

interface ActivityFeedProps {
  activities: TeamActivity[];
  opportunities: Opportunity[];
  resources: TeamResource[];
  notes?: TeamNote[];
  members: TeamMember[];
  loading?: boolean;
  onSelectOpp: (opp: Opportunity) => void;
  onNavigateTab: (tab: SidebarTab) => void;
}

type FeedFilter = 'all' | 'opportunity' | 'payment' | 'note' | 'status' | 'resource';

function getTimestampMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'object') {
    const obj = ts as { seconds?: number; nanoseconds?: number; toMillis?: () => number };
    if (typeof obj.toMillis === 'function') return obj.toMillis();
    if (typeof obj.seconds === 'number') {
      return obj.seconds * 1000 + Math.floor((obj.nanoseconds ?? 0) / 1_000_000);
    }
  }
  return 0;
}

function formatRelativeTime(ms: number): string {
  if (!ms) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

function formatExactDateTime(ms: number): string {
  if (!ms) return '';
  return new Date(ms).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function getActionVerb(type: ActivityType): string {
  switch (type) {
    case 'opportunity_added':
      return 'added opportunity';
    case 'opportunity_updated':
      return 'updated';
    case 'opportunity_deleted':
      return 'removed';
    case 'status_changed':
      return 'moved stage on';
    case 'payment_updated':
      return 'updated payment on';
    case 'resource_added':
      return 'shared resource';
    case 'resource_updated':
      return 'updated resource';
    case 'resource_deleted':
      return 'removed resource';
    case 'note_added':
      return 'added';
    case 'note_updated':
      return 'updated';
    case 'note_deleted':
      return 'removed';
    case 'logbook_added':
      return 'logged';
    case 'logbook_updated':
      return 'updated logbook';
    case 'logbook_deleted':
      return 'removed logbook';
    default:
      return 'updated';
  }
}

function getCategoryLabel(item: TeamActivity): string {
  if (item.targetType === 'payment' || item.type === 'payment_updated') return 'Payment';
  if (item.targetType === 'logbook' || item.type.startsWith('logbook_')) return 'Logbook';
  if (item.targetType === 'note' || item.type.startsWith('note_')) return 'Note';
  if (item.targetType === 'resource' || item.type.startsWith('resource_')) return 'Resource';
  if (item.type === 'status_changed') return 'Stage';
  return 'Opportunity';
}

function getActivityVisual(type: ActivityType): {
  icon: React.ReactNode;
  wellClass: string;
} {
  switch (type) {
    case 'opportunity_added':
      return {
        icon: <PlusCircle className="w-4 h-4" />,
        wellClass: 'bg-[#F25C2A]/10 text-[#F25C2A]',
      };
    case 'status_changed':
      return {
        icon: <GitCommitHorizontal className="w-4 h-4" />,
        wellClass: 'bg-emerald-50 text-emerald-700',
      };
    case 'payment_updated':
      return {
        icon: <Coins className="w-4 h-4" />,
        wellClass: 'bg-amber-50 text-amber-700',
      };
    case 'note_added':
    case 'note_updated':
      return {
        icon: <StickyNote className="w-4 h-4" />,
        wellClass: 'bg-stone-100 text-stone-700',
      };
    case 'logbook_added':
    case 'logbook_updated':
      return {
        icon: <BookOpenText className="w-4 h-4" />,
        wellClass: 'bg-[#F25C2A]/10 text-[#F25C2A]',
      };
    case 'resource_added':
      return {
        icon: <FolderGit2 className="w-4 h-4" />,
        wellClass: 'bg-stone-900 text-white',
      };
    case 'resource_updated':
      return {
        icon: <Link2 className="w-4 h-4" />,
        wellClass: 'bg-stone-100 text-stone-700',
      };
    case 'opportunity_deleted':
    case 'resource_deleted':
    case 'note_deleted':
    case 'logbook_deleted':
      return {
        icon: <Trash2 className="w-4 h-4" />,
        wellClass: 'bg-stone-100 text-stone-500',
      };
    default:
      return {
        icon: <Pencil className="w-4 h-4" />,
        wellClass: 'bg-stone-100 text-stone-700',
      };
  }
}

function matchesFilter(item: TeamActivity, filter: FeedFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'status') return item.type === 'status_changed';
  if (filter === 'resource') return item.targetType === 'resource';
  if (filter === 'payment') return item.targetType === 'payment';
  if (filter === 'note') return item.targetType === 'note';
  return item.targetType === 'opportunity' && item.type !== 'status_changed';
}

export const ActivityFeed: React.FC<ActivityFeedProps> = ({
  activities,
  opportunities,
  resources,
  notes = [],
  members,
  loading = false,
  onSelectOpp,
  onNavigateTab,
}) => {
  const [filter, setFilter] = useState<FeedFilter>('all');
  const [actorFilter, setActorFilter] = useState<string>('all');
  const [expanded, setExpanded] = useState(false);

  const memberNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of members) {
      map.set(m.uid, m.displayName);
    }
    return map;
  }, [members]);

  const oppMap = useMemo(() => {
    const map = new Map<string, Opportunity>();
    for (const o of opportunities) map.set(o.id, o);
    return map;
  }, [opportunities]);

  const resourceMap = useMemo(() => {
    const map = new Map<string, TeamResource>();
    for (const r of resources) map.set(r.id, r);
    return map;
  }, [resources]);

  const noteMap = useMemo(() => {
    const map = new Map<string, TeamNote>();
    for (const n of notes) map.set(n.id, n);
    return map;
  }, [notes]);

  // Combine real Firestore activity entries with baseline entries for any pre-existing items
  // that don't yet have an entry in the activities subcollection.
  const combinedFeed = useMemo(() => {
    const loggedTargetIds = new Set(activities.map((a) => `${a.targetType}:${a.targetId}`));
    const synthesized: TeamActivity[] = [];

    for (const opp of opportunities) {
      if (!loggedTargetIds.has(`opportunity:${opp.id}`)) {
        synthesized.push({
          id: `baseline-opp-${opp.id}`,
          teamId: opp.teamId,
          type: 'opportunity_added',
          targetType: 'opportunity',
          targetId: opp.id,
          targetTitle: opp.title,
          detail: `${opp.type === 'internship' ? 'Internship' : 'Hackathon'} · ${STATUS_LABELS[opp.status]}`,
          actorUid: opp.createdBy,
          actorName: memberNameMap.get(opp.createdBy) || 'Teammate',
          createdAt: opp.updatedAt || opp.createdAt,
        });
      }
    }

    for (const res of resources) {
      if (!loggedTargetIds.has(`resource:${res.id}`)) {
        synthesized.push({
          id: `baseline-res-${res.id}`,
          teamId: res.teamId,
          type: 'resource_added',
          targetType: 'resource',
          targetId: res.id,
          targetTitle: res.title,
          detail: `Shared in ${RESOURCE_CATEGORY_LABELS[res.category]}`,
          actorUid: res.addedByUid,
          actorName: res.addedByName,
          createdAt: res.updatedAt || res.createdAt,
        });
      }
    }

    for (const note of notes) {
      if (!loggedTargetIds.has(`note:${note.id}`)) {
        const snippet = note.content.replace(/\s+/g, ' ').trim();
        synthesized.push({
          id: `baseline-note-${note.id}`,
          teamId: note.teamId,
          type: 'note_added',
          targetType: 'note',
          targetId: note.id,
          targetTitle: `${NOTE_CATEGORY_LABELS[note.category]} Note`,
          detail: snippet.length > 110 ? `${snippet.slice(0, 109)}…` : snippet,
          actorUid: note.authorUid,
          actorName: note.authorName,
          createdAt: note.updatedAt || note.createdAt,
        });
      }
    }

    return [...activities, ...synthesized].sort(
      (a, b) => getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt),
    );
  }, [activities, opportunities, resources, notes, memberNameMap]);

  const actorOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of members) {
      map.set(m.uid, m.displayName);
    }
    for (const item of combinedFeed) {
      if (item.actorUid && !map.has(item.actorUid)) {
        map.set(item.actorUid, item.actorName || 'Teammate');
      }
    }
    return [...map.entries()]
      .map(([uid, name]) => ({ uid, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [members, combinedFeed]);

  const actorScopedFeed = useMemo(() => {
    if (actorFilter === 'all') return combinedFeed;
    return combinedFeed.filter((item) => item.actorUid === actorFilter);
  }, [combinedFeed, actorFilter]);

  const filterCounts = useMemo(() => {
    return {
      all: actorScopedFeed.length,
      opportunity: actorScopedFeed.filter((i) => matchesFilter(i, 'opportunity')).length,
      payment: actorScopedFeed.filter((i) => matchesFilter(i, 'payment')).length,
      note: actorScopedFeed.filter((i) => matchesFilter(i, 'note')).length,
      status: actorScopedFeed.filter((i) => matchesFilter(i, 'status')).length,
      resource: actorScopedFeed.filter((i) => matchesFilter(i, 'resource')).length,
    };
  }, [actorScopedFeed]);

  const filteredItems = useMemo(
    () => actorScopedFeed.filter((item) => matchesFilter(item, filter)),
    [actorScopedFeed, filter],
  );

  const visibleItems = expanded ? filteredItems.slice(0, 20) : filteredItems.slice(0, 6);

  const tabs: Array<{ id: FeedFilter; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'opportunity', label: 'Opportunities' },
    { id: 'payment', label: 'Payments' },
    { id: 'note', label: 'Notes' },
    { id: 'status', label: 'Status' },
    { id: 'resource', label: 'Resources' },
  ];

  const handleItemClick = (item: TeamActivity) => {
    if (item.targetType === 'logbook') {
      if (item.type !== 'logbook_deleted') {
        onNavigateTab('logbook');
      }
      return;
    }
    if (item.targetType === 'resource') {
      if (resourceMap.has(item.targetId) || item.type !== 'resource_deleted') {
        onNavigateTab('resources');
      }
      return;
    }
    if (item.targetType === 'note') {
      if (noteMap.has(item.targetId) || item.type !== 'note_deleted') {
        document
          .getElementById('quick-notes-section')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    }
    const targetOpp = oppMap.get(item.targetId);
    if (targetOpp) {
      onSelectOpp(targetOpp);
    } else if (item.targetType === 'payment') {
      onNavigateTab('payments');
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <section
        id="team-activity-log"
        className="bg-white border border-stone-200/80 rounded-2xl overflow-hidden"
      >
        {/* Header & Category + Member Filters */}
        <div className="px-5 py-4 border-b border-stone-200/80 flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-stone-900">Team Activity Log</h2>
                <span className="text-xs font-mono tabular-nums text-stone-500">
                  {combinedFeed.length}
                </span>
              </div>
              <p className="text-xs text-stone-500 mt-0.5">
                Recent audit history of who updated an opportunity, added a note, or changed a
                payment status
              </p>
            </div>

            {actorOptions.length > 0 && (
              <select
                aria-label="Filter team activity by member"
                value={actorFilter}
                onChange={(e) => setActorFilter(e.target.value)}
                className="px-3 py-1.5 text-xs font-medium text-stone-700 bg-stone-50 border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[36px] self-start sm:self-auto"
              >
                <option value="all">Member: All ({combinedFeed.length})</option>
                {actorOptions.map((actor) => (
                  <option key={actor.uid} value={actor.uid}>
                    {actor.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div
            role="tablist"
            aria-label="Filter team activity log"
            className="flex items-center gap-1 overflow-x-auto p-1 bg-stone-100 rounded-xl no-scrollbar self-start max-w-full"
          >
            {tabs.map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.id)}
                  className={`relative px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'text-stone-900' : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="team-activity-log-tab-pill"
                      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                      className="absolute inset-0 bg-white rounded-lg shadow-xs"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5 tabular-nums">
                    <span>{tab.label}</span>
                    <span className="text-stone-500">
                      {filterCounts[tab.id]}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Log Body */}
        {loading ? (
          <div className="divide-y divide-stone-100">
            {[1, 2, 3].map((row) => (
              <div key={row} className="px-5 py-3.5 flex items-center gap-3.5">
                <div className="w-9 h-9 rounded-xl bg-stone-100 animate-pulse shrink-0" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-3.5 w-64 bg-stone-200 rounded animate-pulse" />
                  <div className="h-3 w-44 bg-stone-100 rounded animate-pulse" />
                </div>
              </div>
            ))}
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <div className="w-10 h-10 rounded-2xl bg-stone-100 text-stone-500 flex items-center justify-center mx-auto mb-2.5">
              <Activity className="w-4 h-4" />
            </div>
            <p className="text-sm font-medium text-stone-900">
              {combinedFeed.length === 0
                ? 'No team activity recorded yet'
                : 'No matching entries for these filters'}
            </p>
            <p className="text-xs text-stone-500 mt-1 max-w-md mx-auto">
              {combinedFeed.length === 0
                ? 'Updates appear automatically whenever a teammate adds or edits an opportunity, posts a quick note, or changes a payment status.'
                : 'Reset the category tab or teammate filter to inspect all workspace history.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            <AnimatePresence initial={false} mode="popLayout">
              {visibleItems.map((item, idx) => {
                const visual = getActivityVisual(item.type);
                const tsMs = getTimestampMs(item.createdAt);
                const exactStamp = formatExactDateTime(tsMs);
                const canOpen =
                  (item.targetType === 'logbook' && item.type !== 'logbook_deleted') ||
                  (item.targetType === 'resource' && item.type !== 'resource_deleted') ||
                  (item.targetType === 'note' && item.type !== 'note_deleted') ||
                  Boolean(oppMap.get(item.targetId)) ||
                  item.targetType === 'payment';

                return (
                  <motion.div
                    key={item.id}
                    layout
                    initial={{ opacity: 0, y: 8, scale: 0.99 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.99 }}
                    transition={{
                      duration: 0.2,
                      delay: Math.min(idx * 0.025, 0.12),
                      ease: [0.16, 1, 0.3, 1],
                    }}
                  >
                    <button
                      type="button"
                      disabled={!canOpen}
                      onClick={() => handleItemClick(item)}
                      className={`w-full px-5 py-3.5 flex items-center justify-between gap-4 text-left transition-colors ${
                        canOpen
                          ? 'hover:bg-stone-50/80 cursor-pointer group'
                          : 'cursor-default'
                      }`}
                    >
                      <div className="flex items-start gap-3.5 min-w-0 flex-1">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 transition-transform duration-150 ${
                            canOpen ? 'group-hover:scale-105' : ''
                          } ${visual.wellClass}`}
                        >
                          {visual.icon}
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="text-sm text-stone-700 leading-snug">
                            <span className="font-semibold text-stone-900">
                              {item.actorName}
                            </span>{' '}
                            <span>{getActionVerb(item.type)}</span>{' '}
                            <span className="font-semibold text-stone-900 group-hover:text-[#F25C2A] transition-colors">
                              {item.targetTitle}
                            </span>
                          </p>
                          <p className="text-xs text-stone-500 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="font-medium text-stone-600">
                              {getCategoryLabel(item)}
                            </span>
                            {item.detail && <span aria-hidden="true">·</span>}
                            {item.detail && <span className="truncate max-w-xl">{item.detail}</span>}
                            <span aria-hidden="true">·</span>
                            <span
                              title={exactStamp || undefined}
                              className="font-mono tabular-nums text-xs text-stone-500"
                            >
                              {formatRelativeTime(tsMs)}
                              {exactStamp ? ` (${exactStamp})` : ''}
                            </span>
                          </p>
                        </div>
                      </div>

                      {canOpen && (
                        <ArrowUpRight className="w-4 h-4 text-stone-300 group-hover:text-stone-700 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0" />
                      )}
                    </button>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}

        {/* Footer Expand/Collapse */}
        {filteredItems.length > 6 && (
          <div className="px-5 py-2.5 border-t border-stone-100 bg-stone-50/40 flex items-center justify-between">
            <span className="text-xs text-stone-500 tabular-nums">
              Showing {visibleItems.length} of {filteredItems.length} log entries
            </span>
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-medium text-stone-700 hover:text-stone-900 cursor-pointer whitespace-nowrap shrink-0 py-1"
            >
              {expanded ? (
                <>
                  Show fewer
                  <ChevronUp className="w-3.5 h-3.5" />
                </>
              ) : (
                <>
                  Show more
                  <ChevronDown className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        )}
      </section>
    </MotionConfig>
  );
};

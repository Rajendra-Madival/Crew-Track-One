import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  ArrowDownUp,
  BookOpenText,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock3,
  CircleDashed,
  GitBranch,
  Image as ImageIcon,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  calculateLogbookStats,
  createEmptyFeatureItem,
  formatDayBadge,
  formatEntryTimestamp,
  formatFeatureIndex,
  formatLogbookDate,
  parseBulletLines,
  parseTechList,
} from '../lib/logbookUtils';
import {
  LOGBOOK_CATEGORIES,
  LOGBOOK_STATUS_LABELS,
  type LogbookAttachment,
  type LogbookCategory,
  type LogbookEntry,
  type LogbookEntryInput,
  type LogbookStatus,
} from '../types/tracker';
import { GitHubDraftModal } from './GitHubDraftModal';
import { LogbookEntryModal } from './LogbookEntryModal';

interface LogbookViewProps {
  entries: LogbookEntry[];
  loading: boolean;
  onSaveEntry: (
    input: LogbookEntryInput,
    existingEntry?: LogbookEntry,
  ) => Promise<void>;
  onDeleteEntry: (entry: LogbookEntry) => Promise<void>;
}

function StatusLabel({ status }: { status: LogbookStatus }) {
  if (status === 'completed') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
        <CheckCircle2 className="w-3.5 h-3.5" />
        <span>{LOGBOOK_STATUS_LABELS.completed}</span>
      </span>
    );
  }
  if (status === 'in_progress') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
        <Clock3 className="w-3.5 h-3.5" />
        <span>{LOGBOOK_STATUS_LABELS.in_progress}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-stone-600">
      <CircleDashed className="w-3.5 h-3.5" />
      <span>{LOGBOOK_STATUS_LABELS.planned}</span>
    </span>
  );
}

export const LogbookView: React.FC<LogbookViewProps> = ({
  entries,
  loading,
  onSaveEntry,
  onDeleteEntry,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState<string>('all');
  const [phaseFilter, setPhaseFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | LogbookCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | LogbookStatus>('all');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  const [collapsedFeatures, setCollapsedFeatures] = useState<Record<string, boolean>>({});
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<LogbookEntry | null>(null);
  const [draftEntry, setDraftEntry] = useState<LogbookEntryInput | null>(null);
  const [githubModalOpen, setGithubModalOpen] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [lightboxAtt, setLightboxAtt] = useState<LogbookAttachment | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!lightboxAtt) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setLightboxAtt(null);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [lightboxAtt]);

  const stats = useMemo(() => calculateLogbookStats(entries), [entries]);

  const phaseOptions = useMemo(() => {
    const set = new Set<string>();
    for (const e of entries) {
      if (e.phase.trim()) set.add(e.phase.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [entries]);

  const dateOptions = useMemo(() => {
    const set = new Set<string>();
    for (const e of entries) {
      if (e.date) set.add(e.date);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = entries.filter((entry) => {
      if (dateFilter !== 'all' && entry.date !== dateFilter) return false;
      if (phaseFilter !== 'all' && entry.phase !== phaseFilter) return false;
      if (statusFilter !== 'all') {
        const dayMatches = entry.status === statusFilter;
        const featMatches = entry.features.some((f) => f.status === statusFilter);
        if (!dayMatches && !featMatches) return false;
      }
      if (categoryFilter !== 'all') {
        const catMatches = entry.features.some((f) => f.category === categoryFilter);
        if (!catMatches) return false;
      }

      if (q) {
        const hay = [
          formatDayBadge(entry.dayNumber),
          entry.date,
          entry.phase,
          entry.title,
          entry.summary,
          entry.notes,
          entry.sourceRef,
          entry.authorName,
          ...entry.features.map(
            (f) => `${f.title} ${f.category} ${f.changes} ${f.technologies} ${f.bugsFixed} ${f.notes}`,
          ),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) =>
      sortOrder === 'asc' ? a.dayNumber - b.dayNumber : b.dayNumber - a.dayNumber,
    );
  }, [entries, searchQuery, dateFilter, phaseFilter, categoryFilter, statusFilter, sortOrder]);

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    dateFilter !== 'all' ||
    phaseFilter !== 'all' ||
    categoryFilter !== 'all' ||
    statusFilter !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setDateFilter('all');
    setPhaseFilter('all');
    setCategoryFilter('all');
    setStatusFilter('all');
  };

  const openNewEntry = () => {
    setEditingEntry(null);
    setDraftEntry(null);
    setEditorOpen(true);
  };

  const openEditEntry = (entry: LogbookEntry) => {
    setDraftEntry(null);
    setEditingEntry(entry);
    setEditorOpen(true);
  };

  const openAppendFeature = (entry: LogbookEntry) => {
    const withNewFeature: LogbookEntry = {
      ...entry,
      features: [...entry.features, createEmptyFeatureItem({ status: 'in_progress' })],
    };
    setDraftEntry(null);
    setEditingEntry(withNewFeature);
    setEditorOpen(true);
  };

  const handleToggleFeature = (entryId: string, featureId: string) => {
    const key = `${entryId}:${featureId}`;
    setCollapsedFeatures((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleToggleAllDayFeatures = (entry: LogbookEntry, collapse: boolean) => {
    setCollapsedFeatures((prev) => {
      const next = { ...prev };
      for (const feat of entry.features) {
        next[`${entry.id}:${feat.id}`] = collapse;
      }
      return next;
    });
  };

  const handleDeleteConfirmed = async (entry: LogbookEntry) => {
    setActionError('');
    setDeletingId(entry.id);
    try {
      await onDeleteEntry(entry);
      setConfirmDeleteId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to delete logbook entry.');
    } finally {
      setDeletingId(null);
    }
  };

  const scrollToDay = (entryId: string) => {
    if (!entryId) return;
    document.getElementById(`logbook-day-${entryId}`)?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-stone-900 text-balance">
              Development Logbook
            </h1>
            <p className="text-sm text-stone-500 mt-0.5">
              Chronological build journal documenting every development day, feature group, fix, and technical decision.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setGithubModalOpen(true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-stone-700 bg-white border border-stone-200/80 rounded-xl hover:bg-stone-50 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[44px]"
            >
              <GitBranch className="w-4 h-4 text-stone-600" />
              Import GitHub Draft
            </button>

            <button
              type="button"
              onClick={openNewEntry}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#F25C2A] rounded-xl hover:bg-[#e05222] shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[44px]"
            >
              <Plus className="w-4 h-4" />
              New Day Entry
            </button>
          </div>
        </div>

        {/* Compact Calculated Overview Strip (Dynamically derived from persisted entries) */}
        <div className="bg-white border border-stone-200/80 rounded-2xl grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-stone-200/70">
          <div className="p-4">
            <p className="text-xs text-stone-500">Total Development Days</p>
            <p className="text-xl font-bold font-mono tabular-nums text-stone-900 mt-1">
              {stats.totalDays}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs text-stone-500">Features Implemented</p>
            <p className="text-xl font-bold font-mono tabular-nums text-stone-900 mt-1">
              {stats.totalFeatures}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs text-stone-500">Enhancements</p>
            <p className="text-xl font-bold font-mono tabular-nums text-stone-900 mt-1">
              {stats.totalEnhancements}
            </p>
          </div>
          <div className="p-4">
            <p className="text-xs text-stone-500">Bugs Fixed</p>
            <p className="text-xl font-bold font-mono tabular-nums text-stone-900 mt-1">
              {stats.totalBugsFixed}
            </p>
          </div>
          <div className="p-4 col-span-2 lg:col-span-1">
            <p className="text-xs text-stone-500">Latest Activity</p>
            <p className="text-sm font-semibold font-mono tabular-nums text-stone-900 mt-1.5 truncate">
              {stats.latestDayNumber && stats.latestDate
                ? `${formatDayBadge(stats.latestDayNumber)} · ${formatLogbookDate(stats.latestDate)}`
                : 'No entries yet'}
            </p>
          </div>
        </div>

        {/* Filters & Navigation Controls */}
        <div className="bg-white border border-stone-200/80 rounded-2xl p-4 space-y-3">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search days, features, technologies, fixes, or notes..."
                className="w-full pl-9 pr-3 py-2 text-sm text-stone-900 bg-stone-50/70 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[40px]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {filteredEntries.length > 1 && (
                <select
                  aria-label="Jump to development day"
                  defaultValue=""
                  onChange={(e) => {
                    scrollToDay(e.target.value);
                    e.target.value = '';
                  }}
                  className="px-3 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[38px]"
                >
                  <option value="" disabled>
                    Jump to Day...
                  </option>
                  {filteredEntries.map((e) => (
                    <option key={e.id} value={e.id}>
                      {formatDayBadge(e.dayNumber)} — {e.title}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-xl hover:bg-stone-50 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[38px]"
              >
                <ArrowDownUp className="w-3.5 h-3.5 text-stone-500" />
                {sortOrder === 'asc' ? 'Day 01 → Latest' : 'Latest → Day 01'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <select
              aria-label="Filter by date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="px-3 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[38px]"
            >
              <option value="all">Date: All ({entries.length})</option>
              {dateOptions.map((d) => (
                <option key={d} value={d}>
                  {formatLogbookDate(d)}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by development phase"
              value={phaseFilter}
              onChange={(e) => setPhaseFilter(e.target.value)}
              className="px-3 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[38px]"
            >
              <option value="all">Phase: All</option>
              {phaseOptions.map((phase) => (
                <option key={phase} value={phase}>
                  Phase: {phase}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by feature category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | LogbookCategory)}
              className="px-3 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[38px]"
            >
              <option value="all">Category: All</option>
              {LOGBOOK_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | LogbookStatus)}
              className="px-3 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[38px]"
            >
              <option value="all">Status: All</option>
              {Object.entries(LOGBOOK_STATUS_LABELS).map(([val, label]) => (
                <option key={val} value={val}>
                  Status: {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {actionError && (
          <div className="px-4 py-2.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl">
            {actionError}
          </div>
        )}

        {/* Loading, Empty, or Chronological Timeline */}
        {loading ? (
          <div className="space-y-4">
            {[1, 2].map((row) => (
              <div
                key={row}
                className="bg-white border border-stone-200/80 rounded-2xl p-6 space-y-3"
              >
                <div className="h-4 w-44 bg-stone-200 rounded animate-pulse" />
                <div className="h-5 w-72 bg-stone-200 rounded animate-pulse" />
                <div className="h-4 w-full max-w-xl bg-stone-100 rounded animate-pulse" />
              </div>
            ))}
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="bg-white border border-stone-200/80 rounded-2xl px-6 py-14 text-center">
            <div className="w-11 h-11 rounded-2xl bg-stone-100 text-stone-700 flex items-center justify-center mx-auto mb-3">
              <BookOpenText className="w-5 h-5" />
            </div>
            <h2 className="text-base font-semibold text-stone-900">
              {entries.length === 0
                ? 'Your Development Logbook starts here'
                : 'No logbook entries match your filters'}
            </h2>
            <p className="text-sm text-stone-500 max-w-lg mx-auto mt-1.5">
              {entries.length === 0
                ? 'Nothing has been fabricated or pre-filled. Document your first real build milestone manually, or fetch commits from a public GitHub repository to start an editable draft.'
                : 'Try clearing the search query or resetting the date, phase, category, or status filters.'}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              {entries.length === 0 ? (
                <>
                  <button
                    type="button"
                    onClick={openNewEntry}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-stone-900 rounded-xl hover:bg-stone-800 transition-colors cursor-pointer min-h-[40px]"
                  >
                    <Plus className="w-4 h-4" />
                    Write Day 01 Entry
                  </button>
                  <button
                    type="button"
                    onClick={() => setGithubModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-xl hover:bg-stone-50 transition-colors cursor-pointer min-h-[40px]"
                  >
                    <GitBranch className="w-4 h-4 text-stone-600" />
                    Import GitHub Commits as Draft
                  </button>
                </>
              ) : (
                hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-xl hover:bg-stone-50 transition-colors cursor-pointer min-h-[40px]"
                  >
                    Reset Filters
                  </button>
                )
              )}
            </div>
          </div>
        ) : (
          <div className="relative pl-5 sm:pl-7 space-y-6 before:content-[''] before:absolute before:left-[7px] sm:before:left-[11px] before:top-3 before:bottom-3 before:w-px before:bg-stone-200">
            {filteredEntries.map((entry) => {
              const visibleFeatures = entry.features.filter((feat) => {
                if (categoryFilter !== 'all' && feat.category !== categoryFilter) return false;
                if (statusFilter !== 'all' && entry.status !== statusFilter && feat.status !== statusFilter) {
                  return false;
                }
                return true;
              });
              const displayFeatures =
                visibleFeatures.length > 0 ? visibleFeatures : entry.features;
              const allCollapsed = displayFeatures.every(
                (f) => collapsedFeatures[`${entry.id}:${f.id}`],
              );
              const createdLabel = formatEntryTimestamp(entry.createdAt);
              const isConfirmingDelete = confirmDeleteId === entry.id;
              const isDeleting = deletingId === entry.id;

              return (
                <article
                  key={entry.id}
                  id={`logbook-day-${entry.id}`}
                  className="relative bg-white border border-stone-200/80 rounded-2xl p-5 sm:p-6 space-y-5"
                >
                  {/* Timeline Spine Marker */}
                  <span
                    aria-hidden="true"
                    className="absolute -left-[25px] sm:-left-[33px] top-6 w-2.5 h-2.5 rounded-full bg-[#F25C2A] ring-4 ring-[#F5F5F4]"
                  />

                  {/* Day Header */}
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-stone-500">
                        <span className="font-mono tabular-nums font-bold text-[#c94418]">
                          {formatDayBadge(entry.dayNumber)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <time
                          dateTime={entry.date}
                          className="font-mono tabular-nums text-stone-700 font-medium"
                        >
                          {formatLogbookDate(entry.date)}
                        </time>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-stone-700">{entry.phase}</span>
                        <span aria-hidden="true">·</span>
                        <StatusLabel status={entry.status} />
                      </div>

                      <h2 className="text-lg sm:text-xl font-bold tracking-tight text-stone-900">
                        {entry.title}
                      </h2>

                      {entry.summary && (
                        <p className="text-sm text-stone-600 leading-relaxed max-w-3xl">
                          {entry.summary}
                        </p>
                      )}

                      <p className="text-xs text-stone-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-0.5">
                        <span>
                          {entry.sourceType === 'github_draft'
                            ? 'GitHub Draft (Confirmed)'
                            : 'Manual Entry'}
                        </span>
                        {entry.sourceRef && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-stone-600">{entry.sourceRef}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>Logged by {entry.authorName}</span>
                        {createdLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{createdLabel}</span>
                          </>
                        )}
                      </p>
                    </div>

                    {/* Day Actions */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {isConfirmingDelete ? (
                        <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-xl px-2.5 py-1">
                          <span className="text-xs font-medium text-red-700 px-1">
                            Delete {formatDayBadge(entry.dayNumber)}?
                          </span>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => handleDeleteConfirmed(entry)}
                            className="px-2.5 py-1 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-60 cursor-pointer"
                          >
                            {isDeleting ? 'Deleting...' : 'Delete'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 text-xs font-medium text-stone-600 hover:text-stone-900 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => openAppendFeature(entry)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-50 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[34px]"
                          >
                            <Plus className="w-3.5 h-3.5 text-[#F25C2A]" />
                            Add Feature
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditEntry(entry)}
                            aria-label={`Edit ${formatDayBadge(entry.dayNumber)}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-50 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[34px]"
                          >
                            <Pencil className="w-3.5 h-3.5 text-stone-500" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(entry.id)}
                            aria-label={`Delete ${formatDayBadge(entry.dayNumber)}`}
                            className="p-2 rounded-lg bg-white border border-stone-200 text-stone-500 hover:text-red-600 hover:border-red-200 hover:bg-red-50 transition-colors cursor-pointer min-h-[34px] min-w-[34px] flex items-center justify-center"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Feature-Based Expandable/Collapsible Groups */}
                  <div className="space-y-2.5 pt-2 border-t border-stone-100">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-stone-700 tabular-nums">
                        Features &amp; Changes ({displayFeatures.length})
                      </span>
                      {displayFeatures.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleToggleAllDayFeatures(entry, !allCollapsed)}
                          className="text-xs font-medium text-stone-500 hover:text-stone-900 cursor-pointer"
                        >
                          {allCollapsed ? 'Expand all features' : 'Collapse all features'}
                        </button>
                      )}
                    </div>

                    <div className="divide-y divide-stone-200/70 border border-stone-200/80 rounded-xl overflow-hidden">
                      {displayFeatures.map((feat, idx) => {
                        const isCollapsed = Boolean(collapsedFeatures[`${entry.id}:${feat.id}`]);
                        const bulletLines = parseBulletLines(feat.changes);
                        const techItems = parseTechList(feat.technologies);

                        return (
                          <div key={feat.id} className="bg-stone-50/40">
                            <button
                              type="button"
                              aria-expanded={!isCollapsed}
                              onClick={() => handleToggleFeature(entry.id, feat.id)}
                              className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-stone-100/60 transition-colors cursor-pointer"
                            >
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  <span className="text-xs font-mono tabular-nums font-semibold text-stone-500">
                                    {formatFeatureIndex(idx)}
                                  </span>
                                  <span className="text-sm font-semibold text-stone-900">
                                    {feat.title}
                                  </span>
                                </div>
                                <p className="text-xs text-stone-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  <span className="font-medium text-stone-700">{feat.category}</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{LOGBOOK_STATUS_LABELS[feat.status]}</span>
                                  {techItems.length > 0 && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-mono text-stone-600">
                                        {techItems.join(', ')}
                                      </span>
                                    </>
                                  )}
                                </p>
                              </div>

                              <span className="text-stone-400 shrink-0">
                                {isCollapsed ? (
                                  <ChevronRight className="w-4 h-4" />
                                ) : (
                                  <ChevronDown className="w-4 h-4" />
                                )}
                              </span>
                            </button>

                            <AnimatePresence initial={false}>
                              {!isCollapsed && (
                                <motion.div
                                  initial={{ opacity: 0 }}
                                  animate={{ opacity: 1 }}
                                  exit={{ opacity: 0 }}
                                  transition={{ duration: 0.16 }}
                                  className="px-4 pb-4 pt-1 border-t border-stone-200/60 bg-white space-y-2.5 text-sm text-stone-700"
                                >
                                  {bulletLines.length > 0 && (
                                    <ul className="space-y-1 text-xs sm:text-sm text-stone-700 list-disc pl-5">
                                      {bulletLines.map((line, lineIdx) => (
                                        <li key={lineIdx} className="leading-relaxed">
                                          {line}
                                        </li>
                                      ))}
                                    </ul>
                                  )}

                                  {feat.bugsFixed.trim() && (
                                    <div className="text-xs text-stone-700 flex items-start gap-2 pt-1">
                                      <Wrench className="w-3.5 h-3.5 text-[#c94418] shrink-0 mt-0.5" />
                                      <div>
                                        <span className="font-semibold text-stone-900">Bugs fixed: </span>
                                        <span>{feat.bugsFixed}</span>
                                      </div>
                                    </div>
                                  )}

                                  {feat.notes.trim() && (
                                    <p className="text-xs text-stone-600 leading-relaxed pt-0.5">
                                      <span className="font-semibold text-stone-800">Notes: </span>
                                      {feat.notes}
                                    </p>
                                  )}

                                  {bulletLines.length === 0 &&
                                    !feat.bugsFixed.trim() &&
                                    !feat.notes.trim() && (
                                      <p className="text-xs text-stone-500">
                                        No extra implementation notes recorded for this feature yet.
                                      </p>
                                    )}
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Day-level Technical Notes */}
                  {entry.notes.trim() && (
                    <div className="pt-2 border-t border-stone-100 text-xs sm:text-sm text-stone-600 leading-relaxed">
                      <span className="font-semibold text-stone-900">Technical Decisions &amp; Notes: </span>
                      {entry.notes}
                    </div>
                  )}

                  {/* Optional Screenshots & Attachments */}
                  {entry.attachments && entry.attachments.length > 0 && (
                    <div className="pt-2 border-t border-stone-100 space-y-2">
                      <p className="text-xs font-semibold text-stone-700">
                        Attachments ({entry.attachments.length})
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {entry.attachments.map((att) => {
                          const broken = failedImages[att.id];
                          return (
                            <button
                              key={att.id}
                              type="button"
                              onClick={() => setLightboxAtt(att)}
                              className="group text-left border border-stone-200/80 rounded-xl overflow-hidden bg-stone-50 hover:border-stone-300 transition-colors cursor-pointer"
                            >
                              <div className="h-32 bg-stone-100 overflow-hidden flex items-center justify-center">
                                {broken ? (
                                  <div className="flex flex-col items-center gap-1 text-stone-400 px-3 text-center">
                                    <ImageIcon className="w-5 h-5" />
                                    <span className="text-[11px] truncate max-w-full">
                                      {att.label}
                                    </span>
                                  </div>
                                ) : (
                                  <img
                                    src={att.url}
                                    alt={att.label}
                                    referrerPolicy="no-referrer"
                                    onError={() =>
                                      setFailedImages((prev) => ({ ...prev, [att.id]: true }))
                                    }
                                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                                  />
                                )}
                              </div>
                              <div className="px-3 py-1.5 flex items-center justify-between gap-2 text-xs text-stone-700">
                                <span className="truncate font-medium">{att.label}</span>
                                <span className="font-mono text-[11px] text-stone-400 shrink-0">
                                  View
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {/* Entry Create / Edit / Draft Confirmation Modal */}
        <LogbookEntryModal
          isOpen={editorOpen}
          editingEntry={editingEntry}
          initialDraft={draftEntry}
          existingEntries={entries}
          onClose={() => {
            setEditorOpen(false);
            setEditingEntry(null);
            setDraftEntry(null);
          }}
          onSave={onSaveEntry}
          onSwitchToExistingDay={(existing) => {
            const withAppendedFeature: LogbookEntry = {
              ...existing,
              features: [
                ...existing.features,
                createEmptyFeatureItem({ status: 'in_progress' }),
              ],
            };
            setDraftEntry(null);
            setEditingEntry(withAppendedFeature);
          }}
        />

        {/* Public GitHub Commit Importer */}
        <GitHubDraftModal
          isOpen={githubModalOpen}
          existingEntries={entries}
          onClose={() => setGithubModalOpen(false)}
          onSelectDraft={(draft) => {
            setGithubModalOpen(false);
            setEditingEntry(null);
            setDraftEntry(draft);
            setEditorOpen(true);
          }}
        />

        {/* Attachment Lightbox */}
        {lightboxAtt && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/75 backdrop-blur-xs"
            onClick={() => setLightboxAtt(null)}
            role="dialog"
            aria-modal="true"
            aria-label={lightboxAtt.label}
          >
            <div
              className="relative max-w-4xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-stone-200 flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-stone-900 truncate">
                  {lightboxAtt.label}
                </span>
                <button
                  type="button"
                  onClick={() => setLightboxAtt(null)}
                  aria-label="Close preview"
                  className="p-1.5 text-stone-500 hover:text-stone-900 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="bg-stone-950 flex items-center justify-center max-h-[78vh] overflow-auto p-3">
                <img
                  src={lightboxAtt.url}
                  alt={lightboxAtt.label}
                  referrerPolicy="no-referrer"
                  className="max-w-full max-h-[72vh] object-contain rounded-lg"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </MotionConfig>
  );
};

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  BookOpen,
  Check,
  Code2,
  Copy,
  ExternalLink,
  FileCode2,
  Link2,
  Palette,
  Pencil,
  Pin,
  Plus,
  Presentation,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  RESOURCE_CATEGORY_LABELS,
  type ResourceCategory,
  type TeamResource,
  type TeamResourceInput,
} from '../types/tracker';

interface ResourcesViewProps {
  resources: TeamResource[];
  loading: boolean;
  currentUserId: string;
  isAdmin: boolean;
  onSaveResource: (
    input: TeamResourceInput,
    existing?: TeamResource,
  ) => Promise<void>;
  onTogglePinned: (resource: TeamResource) => Promise<void>;
  onDeleteResource: (resourceId: string) => Promise<void>;
}

type CategoryFilter = 'all' | ResourceCategory;

const EMPTY_FORM: TeamResourceInput = {
  title: '',
  url: '',
  category: 'boilerplate',
  description: '',
  tags: '',
  pinned: false,
};

function getCategoryIcon(category: ResourceCategory): React.ReactNode {
  switch (category) {
    case 'prep':
      return <BookOpen className="w-4 h-4" />;
    case 'template':
      return <Presentation className="w-4 h-4" />;
    case 'boilerplate':
      return <Code2 className="w-4 h-4" />;
    case 'design':
      return <Palette className="w-4 h-4" />;
    case 'docs':
      return <FileCode2 className="w-4 h-4" />;
    default:
      return <Link2 className="w-4 h-4" />;
  }
}

function extractDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return rawUrl;
  }
}

function getTimestampSeconds(ts: unknown): number {
  if (ts && typeof ts === 'object' && 'seconds' in ts) {
    const secs = (ts as { seconds?: number }).seconds;
    return typeof secs === 'number' ? secs : 0;
  }
  return 0;
}

function formatError(err: unknown): string {
  if (!(err instanceof Error)) return 'Unable to save resource.';
  try {
    const parsed = JSON.parse(err.message);
    if (parsed?.error) return String(parsed.error);
  } catch {
    // Plain message
  }
  return err.message;
}

export const ResourcesView: React.FC<ResourcesViewProps> = ({
  resources,
  loading,
  currentUserId,
  isAdmin,
  onSaveResource,
  onTogglePinned,
  onDeleteResource,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [pinnedOnly, setPinnedOnly] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingResource, setEditingResource] = useState<TeamResource | null>(null);
  const [formState, setFormState] = useState<TeamResourceInput>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');

  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryFilter, number> = {
      all: resources.length,
      prep: 0,
      template: 0,
      boilerplate: 0,
      design: 0,
      docs: 0,
      other: 0,
    };
    for (const item of resources) {
      counts[item.category] = (counts[item.category] ?? 0) + 1;
    }
    return counts;
  }, [resources]);

  const filteredResources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = resources.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (pinnedOnly && !item.pinned) return false;

      if (q) {
        const hay = [
          item.title,
          item.url,
          item.description,
          item.tags,
          item.addedByName,
          RESOURCE_CATEGORY_LABELS[item.category],
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    return [...list].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      const tb = getTimestampSeconds(b.updatedAt) || getTimestampSeconds(b.createdAt);
      const ta = getTimestampSeconds(a.updatedAt) || getTimestampSeconds(a.createdAt);
      if (tb !== ta) return tb - ta;
      return a.title.localeCompare(b.title);
    });
  }, [resources, categoryFilter, pinnedOnly, searchQuery]);

  const openAddForm = () => {
    setEditingResource(null);
    setFormState(EMPTY_FORM);
    setFormError('');
    setFormOpen(true);
  };

  const openEditForm = (resource: TeamResource) => {
    setEditingResource(resource);
    setFormState({
      title: resource.title,
      url: resource.url,
      category: resource.category,
      description: resource.description,
      tags: resource.tags,
      pinned: resource.pinned,
    });
    setFormError('');
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingResource(null);
    setFormError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      await onSaveResource(formState, editingResource ?? undefined);
      closeForm();
    } catch (err) {
      setFormError(formatError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopy = async (resource: TeamResource) => {
    try {
      await navigator.clipboard.writeText(resource.url);
      setCopiedId(resource.id);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === resource.id ? null : curr));
      }, 1800);
    } catch {
      setActionError('Unable to copy link automatically. Use the Open button instead.');
    }
  };

  const handleTogglePin = async (resource: TeamResource) => {
    setActionError('');
    setBusyId(resource.id);
    try {
      await onTogglePinned(resource);
    } catch (err) {
      setActionError(formatError(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async (resourceId: string) => {
    setActionError('');
    setBusyId(resourceId);
    try {
      await onDeleteResource(resourceId);
      setConfirmDeleteId(null);
    } catch (err) {
      setActionError(formatError(err));
    } finally {
      setBusyId(null);
    }
  };

  const categoryTabs: Array<{ id: CategoryFilter; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'prep', label: RESOURCE_CATEGORY_LABELS.prep },
    { id: 'template', label: RESOURCE_CATEGORY_LABELS.template },
    { id: 'boilerplate', label: RESOURCE_CATEGORY_LABELS.boilerplate },
    { id: 'design', label: RESOURCE_CATEGORY_LABELS.design },
    { id: 'docs', label: RESOURCE_CATEGORY_LABELS.docs },
    { id: 'other', label: RESOURCE_CATEGORY_LABELS.other },
  ];

  const pinnedCount = useMemo(
    () => resources.filter((r) => r.pinned).length,
    [resources],
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-stone-900">
              Team Resources
            </h1>
            <p className="text-sm text-stone-500 mt-0.5">
              Store and share hackathon prep guides, pitch templates, and starter boilerplate links.
            </p>
          </div>

          <button
            type="button"
            onClick={() => (formOpen && !editingResource ? closeForm() : openAddForm())}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-stone-900 rounded-full hover:bg-stone-800 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[44px]"
          >
            {formOpen && !editingResource ? (
              <>
                <X className="w-4 h-4" />
                Close Form
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                Add Resource
              </>
            )}
          </button>
        </div>

        {/* Add / Edit Resource Panel */}
        <AnimatePresence initial={false}>
          {formOpen && (
            <motion.form
              key={editingResource?.id ?? 'new-resource-form'}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              onSubmit={handleSubmit}
              className="bg-white border border-stone-200/80 rounded-2xl p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-stone-900">
                    {editingResource ? 'Edit Shared Resource' : 'Share a Resource with Your Team'}
                  </h2>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Links are visible to everyone in this team workspace.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeForm}
                  aria-label="Close resource form"
                  className="p-2 text-stone-400 hover:text-stone-700 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {formError && (
                <div className="px-3.5 py-2.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Title *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.RES_TITLE_MAX}
                    value={formState.title}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, title: e.target.value }))
                    }
                    placeholder="e.g. Next.js + Auth Hackathon Starter Repo"
                    className="w-full px-3.5 py-2.5 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Link URL *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={BLUEPRINT_LIMITS.RES_URL_MAX}
                    value={formState.url}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, url: e.target.value }))
                    }
                    placeholder="https://github.com/..."
                    className="w-full px-3.5 py-2.5 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Category
                  </label>
                  <select
                    value={formState.category}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        category: e.target.value as ResourceCategory,
                      }))
                    }
                    className="w-full px-3.5 py-2.5 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900"
                  >
                    {Object.entries(RESOURCE_CATEGORY_LABELS).map(([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Tags (comma-separated)
                  </label>
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.RES_TAGS_MAX}
                    value={formState.tags}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, tags: e.target.value }))
                    }
                    placeholder="nextjs, pitch-deck, tailwind"
                    className="w-full px-3.5 py-2.5 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Short Note (optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={BLUEPRINT_LIMITS.RES_DESC_MAX}
                  value={formState.description}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, description: e.target.value }))
                  }
                  placeholder="When to use this template, setup commands, or key tips for teammates..."
                  className="w-full px-3.5 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 resize-none"
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={formState.pinned}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, pinned: e.target.checked }))
                    }
                    className="w-4 h-4 rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                  />
                  Pin to top of team resources
                </label>

                <div className="flex items-center gap-2.5 justify-end">
                  <button
                    type="button"
                    onClick={closeForm}
                    className="px-4 py-2 text-xs font-medium text-stone-600 bg-white border border-stone-200 rounded-full hover:bg-stone-50 transition-colors cursor-pointer min-h-[38px]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2 text-xs font-semibold text-white bg-stone-900 rounded-full hover:bg-stone-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap min-h-[38px]"
                  >
                    {submitting
                      ? 'Saving...'
                      : editingResource
                        ? 'Save Changes'
                        : 'Save Resource'}
                  </button>
                </div>
              </div>
            </motion.form>
          )}
        </AnimatePresence>

        {/* Search & Kokonut-style Smooth Category Filter */}
        <div className="bg-white border border-stone-200/80 rounded-2xl p-4 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search titles, domains, tags, or teammates..."
                className="w-full pl-9 pr-3 py-2 text-sm text-stone-900 bg-stone-50/70 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[40px]"
              />
            </div>

            <div className="flex items-center gap-3 justify-between sm:justify-end">
              <span className="text-xs text-stone-500 tabular-nums">
                {filteredResources.length} of {resources.length} links
              </span>
              <button
                type="button"
                onClick={() => setPinnedOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-full border transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[36px] ${
                  pinnedOnly
                    ? 'bg-stone-900 text-white border-stone-900'
                    : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                }`}
              >
                <Pin className="w-3.5 h-3.5" />
                Pinned ({pinnedCount})
              </button>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Resource categories"
            className="flex items-center gap-1 overflow-x-auto p-1 bg-stone-100/90 rounded-full no-scrollbar"
          >
            {categoryTabs.map((tab) => {
              const active = categoryFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategoryFilter(tab.id)}
                  className={`relative px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'text-white' : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="resources-category-pill"
                      transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                      className="absolute inset-0 bg-stone-900 rounded-full"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5 tabular-nums">
                    <span>{tab.label}</span>
                    <span className={active ? 'text-stone-300' : 'text-stone-400'}>
                      {categoryCounts[tab.id]}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {actionError && (
          <div className="px-4 py-2.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl">
            {actionError}
          </div>
        )}

        {/* Resource List */}
        {loading ? (
          <div className="bg-white border border-stone-200/80 rounded-2xl divide-y divide-stone-100">
            {[1, 2, 3].map((row) => (
              <div key={row} className="p-5 flex items-center justify-between gap-4">
                <div className="space-y-2 flex-1">
                  <div className="h-4 w-56 bg-stone-200 rounded animate-pulse" />
                  <div className="h-3 w-72 bg-stone-100 rounded animate-pulse" />
                </div>
                <div className="h-8 w-24 bg-stone-100 rounded-full animate-pulse" />
              </div>
            ))}
          </div>
        ) : filteredResources.length === 0 ? (
          <div className="bg-white border border-stone-200/80 rounded-2xl px-6 py-14 text-center">
            <div className="w-11 h-11 rounded-2xl bg-stone-100 text-stone-600 flex items-center justify-center mx-auto mb-3">
              <Code2 className="w-5 h-5" />
            </div>
            <h2 className="text-base font-semibold text-stone-900">
              {resources.length === 0
                ? 'No shared team resources yet'
                : 'No resources match your filter'}
            </h2>
            <p className="text-sm text-stone-500 max-w-md mx-auto mt-1.5">
              {resources.length === 0
                ? 'Save starter repositories, Figma kits, pitch deck templates, or hackathon prep guides so your whole crew can grab them in one click.'
                : 'Try clearing the search query, switching categories, or turning off the Pinned filter.'}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              {resources.length === 0 ? (
                <button
                  type="button"
                  onClick={openAddForm}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-stone-900 rounded-full hover:bg-stone-800 transition-colors cursor-pointer min-h-[44px]"
                >
                  <Plus className="w-4 h-4" />
                  Add First Resource
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCategoryFilter('all');
                    setPinnedOnly(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-full hover:bg-stone-50 transition-colors cursor-pointer min-h-[40px]"
                >
                  Reset Filters
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="bg-white border border-stone-200/80 rounded-2xl divide-y divide-stone-100 overflow-hidden">
            <AnimatePresence initial={false}>
              {filteredResources.map((resource) => {
                const canModify = isAdmin || resource.addedByUid === currentUserId;
                const isCopied = copiedId === resource.id;
                const isBusy = busyId === resource.id;
                const isConfirmingDelete = confirmDeleteId === resource.id;
                const domain = extractDomain(resource.url);
                const parsedTags = resource.tags
                  .split(',')
                  .map((t) => t.trim())
                  .filter(Boolean)
                  .slice(0, 5);

                return (
                  <motion.div
                    key={resource.id}
                    layout
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-stone-50/70 transition-colors"
                  >
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                          resource.pinned
                            ? 'bg-[#F25C2A]/10 text-[#F25C2A]'
                            : 'bg-stone-100 text-stone-700'
                        }`}
                      >
                        {getCategoryIcon(resource.category)}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={resource.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-sm font-semibold text-stone-900 hover:text-[#F25C2A] transition-colors inline-flex items-center gap-1.5 min-w-0"
                          >
                            <span className="truncate max-w-[260px] sm:max-w-[460px]">
                              {resource.title}
                            </span>
                            <ExternalLink className="w-3.5 h-3.5 shrink-0 text-stone-400" />
                          </a>

                          {resource.pinned && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#F25C2A]">
                              <Pin className="w-3 h-3" />
                              Pinned
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-stone-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-medium text-stone-700">
                            {RESOURCE_CATEGORY_LABELS[resource.category]}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[11px] text-stone-600">
                            {domain}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Added by {resource.addedByName}</span>
                          {parsedTags.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-stone-400">
                                {parsedTags.map((t) => `#${t}`).join(' ')}
                              </span>
                            </>
                          )}
                        </p>

                        {resource.description && (
                          <p className="text-xs text-stone-600 leading-relaxed pt-0.5 max-w-3xl">
                            {resource.description}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0 pl-13 lg:pl-0">
                      {isConfirmingDelete ? (
                        <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-full px-2.5 py-1">
                          <span className="text-[11px] font-medium text-red-700 px-1">
                            Delete link?
                          </span>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleConfirmDelete(resource.id)}
                            className="px-2.5 py-1 text-[11px] font-semibold text-white bg-red-600 rounded-full hover:bg-red-700 disabled:opacity-60 cursor-pointer"
                          >
                            {isBusy ? 'Deleting...' : 'Delete'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 text-[11px] font-medium text-stone-600 hover:text-stone-900 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => handleCopy(resource)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-full hover:bg-stone-50 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[34px]"
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5 text-stone-500" />
                                Copy
                              </>
                            )}
                          </button>

                          <a
                            href={resource.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-stone-900 bg-stone-100 hover:bg-stone-200/80 rounded-full transition-colors whitespace-nowrap shrink-0 min-h-[34px]"
                          >
                            Open
                            <ExternalLink className="w-3 h-3" />
                          </a>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleTogglePin(resource)}
                            title={resource.pinned ? 'Unpin resource' : 'Pin resource to top'}
                            aria-label={resource.pinned ? 'Unpin resource' : 'Pin resource to top'}
                            className={`p-2 rounded-full border transition-colors cursor-pointer min-h-[34px] min-w-[34px] flex items-center justify-center ${
                              resource.pinned
                                ? 'bg-[#F25C2A]/10 border-[#F25C2A]/30 text-[#F25C2A]'
                                : 'bg-white border-stone-200 text-stone-500 hover:text-stone-900 hover:bg-stone-50'
                            }`}
                          >
                            <Pin className="w-3.5 h-3.5" />
                          </button>

                          {canModify && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditForm(resource)}
                                title="Edit resource"
                                aria-label={`Edit ${resource.title}`}
                                className="p-2 rounded-full bg-white border border-stone-200 text-stone-500 hover:text-stone-900 hover:bg-stone-50 transition-colors cursor-pointer min-h-[34px] min-w-[34px] flex items-center justify-center"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(resource.id)}
                                title="Delete resource"
                                aria-label={`Delete ${resource.title}`}
                                className="p-2 rounded-full bg-white border border-stone-200 text-stone-500 hover:text-red-600 hover:border-red-200 hover:bg-red-50 transition-colors cursor-pointer min-h-[34px] min-w-[34px] flex items-center justify-center"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </div>
    </MotionConfig>
  );
};

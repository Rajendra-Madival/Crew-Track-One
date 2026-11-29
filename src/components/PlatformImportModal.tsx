import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ExternalLink,
  Loader2,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { formatMoney, getDeadlineInfo } from '../lib/opportunityUtils';
import type { CurrencyCode, Opportunity, OpportunityInput } from '../types/tracker';

export interface PlatformListing {
  externalId: string;
  platform: 'unstop' | 'devpost';
  title: string;
  type: 'hackathon' | 'internship';
  organizer: string;
  lastDate: string;
  eventStartDate: string;
  eventEndDate: string;
  isFree: boolean;
  feeAmount: number;
  currency: CurrencyCode;
  feePerMember: boolean;
  rewardSummary: string;
  mode: 'online' | 'in-person' | 'hybrid';
  location: string;
  officialUrl: string;
  teamSizeMin: number;
  teamSizeMax: number;
  tracks: string;
  notes: string;
  registrationsCount: number;
  timeLeftLabel: string;
}

interface PlatformImportModalProps {
  isOpen: boolean;
  existingOpportunities: Opportunity[];
  defaultCurrency: CurrencyCode;
  onClose: () => void;
  onQuickImport: (listing: PlatformListing) => Promise<void>;
  onCustomizeImport: (draft: Partial<OpportunityInput>) => void;
}

function normalizeUrlForMatch(url: string): string {
  return url
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?/, '')
    .replace(/\/+$/, '');
}

export const PlatformImportModal: React.FC<PlatformImportModalProps> = ({
  isOpen,
  existingOpportunities,
  defaultCurrency,
  onClose,
  onQuickImport,
  onCustomizeImport,
}) => {
  const [source, setSource] = useState<'all' | 'unstop' | 'devpost'>('all');
  const [category, setCategory] = useState<'hackathons' | 'internships'>('hackathons');
  const [searchInput, setSearchInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<PlatformListing[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [importingId, setImportingId] = useState<string | null>(null);
  const [justImportedIds, setJustImportedIds] = useState<Set<string>>(new Set());

  const existingUrls = useMemo(() => {
    const set = new Set<string>();
    for (const o of existingOpportunities) {
      if (o.officialUrl) set.add(normalizeUrlForMatch(o.officialUrl));
    }
    return set;
  }, [existingOpportunities]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const loadListings = async () => {
      setLoading(true);
      setErrorMsg('');
      setWarnings([]);
      try {
        const effectiveSource = category === 'internships' ? 'unstop' : source;
        const params = new URLSearchParams({
          source: effectiveSource,
          category,
          page: String(page),
          defaultCurrency,
        });
        if (activeQuery) params.set('q', activeQuery);

        const res = await fetch(`/api/platforms/discover?${params.toString()}`);
        const rawText = await res.text();
        let json: {
          items?: PlatformListing[];
          warnings?: string[];
          error?: string;
        } = {};
        try {
          json = JSON.parse(rawText);
        } catch {
          throw new Error(
            res.ok ? 'Invalid response from platform directory.' : `Failed (HTTP ${res.status}).`,
          );
        }
        if (!res.ok) {
          throw new Error(json.error || 'Unable to load listings right now.');
        }
        if (!cancelled) {
          setItems(Array.isArray(json.items) ? json.items : []);
          setWarnings(Array.isArray(json.warnings) ? json.warnings : []);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load platform listings.');
          setItems([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadListings();
    return () => {
      cancelled = true;
    };
  }, [isOpen, source, category, activeQuery, page, defaultCurrency]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setActiveQuery(searchInput.trim());
  };

  const handleQuickImportClick = async (listing: PlatformListing) => {
    setImportingId(listing.externalId);
    setErrorMsg('');
    try {
      await onQuickImport(listing);
      setJustImportedIds((prev) => new Set(prev).add(listing.externalId));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to import opportunity.');
    } finally {
      setImportingId(null);
    }
  };

  const handleCustomizeClick = (listing: PlatformListing) => {
    onCustomizeImport({
      title: listing.title,
      type: listing.type,
      organizer: listing.organizer,
      status: 'registered',
      lastDate: listing.lastDate,
      eventStartDate: listing.eventStartDate,
      eventEndDate: listing.eventEndDate,
      isFree: listing.isFree,
      feeAmount: listing.feeAmount,
      currency: listing.currency,
      feePerMember: listing.feePerMember,
      rewardSummary: listing.rewardSummary,
      mode: listing.mode,
      location: listing.location,
      officialUrl: listing.officialUrl,
      submissionUrl: '',
      teamSizeMin: listing.teamSizeMin,
      teamSizeMax: listing.teamSizeMax,
      tracks: listing.tracks,
      notes: listing.notes,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
      <div
        className="fixed inset-0 bg-stone-900/30 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Import from Unstop or Devpost"
        className="relative z-10 w-full sm:max-w-3xl max-h-[92dvh] sm:max-h-[88vh] bg-white border border-stone-200/80 rounded-t-2xl sm:rounded-2xl flex flex-col overflow-hidden"
      >
        <header className="px-5 sm:px-6 py-4 border-b border-stone-200/80 flex items-start justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-stone-900">
              Import from Unstop &amp; Devpost
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Browse live open hackathons and internships and add them directly to your team workspace.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close importer"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-xl transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Search & Platform Controls */}
        <div className="px-5 sm:px-6 py-3.5 bg-stone-50/70 border-b border-stone-200/80 space-y-3 shrink-0">
          <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by keyword (e.g. AI, FinTech, Web3, Cloud, Summer Intern)..."
                className="w-full pl-9 pr-3 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[40px]"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-stone-900 rounded-xl hover:bg-stone-800 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
            >
              Search Live
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="inline-flex items-center p-1 bg-stone-100 rounded-xl">
              {(
                [
                  { id: 'all', label: 'All Platforms' },
                  { id: 'unstop', label: 'Unstop' },
                  { id: 'devpost', label: 'Devpost' },
                ] as const
              ).map((tab) => {
                const disabled = category === 'internships' && tab.id === 'devpost';
                const active =
                  (category === 'internships' ? 'unstop' : source) === tab.id && !disabled;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      setSource(tab.id);
                      setPage(1);
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      active
                        ? 'bg-white text-stone-900 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="inline-flex items-center p-1 bg-stone-100 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setCategory('hackathons');
                  setPage(1);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  category === 'hackathons'
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Hackathons
              </button>
              <button
                type="button"
                onClick={() => {
                  setCategory('internships');
                  setSource('unstop');
                  setPage(1);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  category === 'internships'
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Internships (Unstop)
              </button>
            </div>
          </div>

          {warnings.length > 0 && (
            <p className="text-xs text-amber-700">
              Partial feed notice: {warnings.join(' · ')}
            </p>
          )}
          {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}
        </div>

        {/* Listings Body */}
        <div className="flex-1 overflow-y-auto divide-y divide-stone-100">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2.5 text-stone-500">
              <Loader2 className="w-5 h-5 animate-spin text-[#F25C2A]" />
              <p className="text-sm">Fetching live open listings...</p>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 px-6 text-center">
              <p className="text-sm font-medium text-stone-900">No open listings found</p>
              <p className="text-xs text-stone-500 mt-1">
                Try broadening your keyword or switching platforms.
              </p>
            </div>
          ) : (
            items.map((item) => {
              const deadline = getDeadlineInfo(item.lastDate);
              const isAlreadyTracked =
                justImportedIds.has(item.externalId) ||
                existingUrls.has(normalizeUrlForMatch(item.officialUrl));
              const isBusy = importingId === item.externalId;

              return (
                <div
                  key={item.externalId}
                  className="px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 hover:bg-stone-50/60 transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-500">
                      <span className="font-semibold text-stone-700">
                        {item.platform === 'unstop' ? 'Unstop' : 'Devpost'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.type === 'internship' ? 'Internship' : 'Hackathon'}</span>
                      {item.lastDate && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-mono tabular-nums ${
                              deadline.urgency === 'critical' || deadline.urgency === 'overdue'
                                ? 'text-[#c94418] font-semibold'
                                : 'text-stone-600'
                            }`}
                          >
                            Closes {deadline.formattedDate}
                            {item.timeLeftLabel ? ` (${item.timeLeftLabel})` : ''}
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-stone-900 leading-snug">
                        {item.title}
                      </h3>
                      <a
                        href={item.officialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${item.title} on ${item.platform}`}
                        className="text-stone-400 hover:text-stone-800 shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-500">
                      <span className="text-stone-700">{item.organizer}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.location || (item.mode === 'online' ? 'Remote' : item.mode)}</span>
                      {item.rewardSummary && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-stone-700 font-medium">{item.rewardSummary}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {item.isFree || item.feeAmount <= 0
                          ? 'Free entry'
                          : `${formatMoney(item.feeAmount, item.currency)} ${
                              item.feePerMember ? '/ member' : '/ team'
                            }`}
                      </span>
                      {item.type === 'hackathon' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            Team {item.teamSizeMin}–{item.teamSizeMax}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCustomizeClick(item)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-xl hover:bg-stone-100 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[38px]"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      Edit &amp; Add
                    </button>

                    <button
                      type="button"
                      disabled={isAlreadyTracked || isBusy}
                      onClick={() => void handleQuickImportClick(item)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                        isAlreadyTracked
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                          : 'bg-stone-900 text-white hover:bg-stone-800 disabled:opacity-60 cursor-pointer'
                      }`}
                    >
                      {isBusy ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Importing...
                        </>
                      ) : isAlreadyTracked ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Tracked
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          Import
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Pagination */}
        <footer className="px-5 sm:px-6 py-3 border-t border-stone-200/80 bg-white flex items-center justify-between gap-3 shrink-0">
          <span className="text-xs text-stone-500 font-mono tabular-nums">
            Page {page} · {items.length} results
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3.5 py-1.5 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-50 disabled:opacity-40 cursor-pointer min-h-[36px]"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={loading || items.length < 6}
              onClick={() => setPage((p) => p + 1)}
              className="px-3.5 py-1.5 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-lg hover:bg-stone-50 disabled:opacity-40 cursor-pointer min-h-[36px]"
            >
              Next Page
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};

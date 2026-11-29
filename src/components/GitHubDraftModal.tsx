import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  GitBranch,
  GitCommitHorizontal,
  Loader2,
  X,
} from 'lucide-react';
import {
  buildDraftFromGitHubCommits,
  formatLogbookDate,
  getNextDayNumber,
  type GitHubCommitItem,
} from '../lib/logbookUtils';
import type { LogbookEntry, LogbookEntryInput } from '../types/tracker';

interface GitHubDraftModalProps {
  isOpen: boolean;
  existingEntries: LogbookEntry[];
  onClose: () => void;
  onSelectDraft: (draft: LogbookEntryInput) => void;
}

export const GitHubDraftModal: React.FC<GitHubDraftModalProps> = ({
  isOpen,
  existingEntries,
  onClose,
  onSelectDraft,
}) => {
  const [repoUrl, setRepoUrl] = useState('');
  const [branch, setBranch] = useState('');
  const [since, setSince] = useState('');
  const [until, setUntil] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [repoLabel, setRepoLabel] = useState('');
  const [commits, setCommits] = useState<GitHubCommitItem[]>([]);
  const [hasFetched, setHasFetched] = useState(false);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, GitHubCommitItem[]>();
    for (const commit of commits) {
      const list = map.get(commit.date) || [];
      list.push(commit);
      map.set(commit.date, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [commits]);

  if (!isOpen) return null;

  const handleFetchCommits = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const response = await fetch('/api/github/commits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repoUrl,
          branch: branch.trim() || undefined,
          since: since || undefined,
          until: until || undefined,
          perPage: 40,
        }),
      });
      const json = (await response.json()) as {
        repo?: string;
        commits?: GitHubCommitItem[];
        error?: string;
      };
      if (!response.ok) {
        throw new Error(json.error || 'Could not load commit history from GitHub.');
      }
      setRepoLabel(json.repo || repoUrl.trim());
      setCommits(Array.isArray(json.commits) ? json.commits : []);
      setHasFetched(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch commits.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateDraftForDate = (date: string, dayCommits: GitHubCommitItem[]) => {
    const draft = buildDraftFromGitHubCommits({
      repo: repoLabel || repoUrl.trim(),
      date,
      commits: dayCommits,
      suggestedDayNumber: getNextDayNumber(existingEntries),
    });
    onSelectDraft(draft);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/40 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="github-draft-title"
    >
      <div className="w-full max-w-2xl max-h-[88vh] bg-white border border-stone-200 rounded-2xl shadow-xl flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-stone-200/80 flex items-center justify-between gap-4">
          <div>
            <h2 id="github-draft-title" className="text-base font-bold text-stone-900">
              Import GitHub Commits as Draft
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Fetch commit history from a public repository and review it as an editable draft before saving.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close GitHub importer"
            className="p-2 text-stone-400 hover:text-stone-700 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <form onSubmit={handleFetchCommits} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Public GitHub Repository URL or owner/repo *
                </label>
                <input
                  type="text"
                  required
                  value={repoUrl}
                  onChange={(e) => setRepoUrl(e.target.value)}
                  placeholder="https://github.com/owner/repo or owner/repo"
                  className="w-full px-3.5 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Branch (optional)
                </label>
                <div className="relative">
                  <GitBranch className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    placeholder="main"
                    className="w-full pl-8 pr-3 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  From Date (optional)
                </label>
                <input
                  type="date"
                  value={since}
                  onChange={(e) => setSince(e.target.value)}
                  className="w-full px-3 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  To Date (optional)
                </label>
                <input
                  type="date"
                  value={until}
                  onChange={(e) => setUntil(e.target.value)}
                  className="w-full px-3 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-stone-900 rounded-xl hover:bg-stone-800 disabled:opacity-60 transition-colors cursor-pointer min-h-[40px]"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Fetching...
                  </>
                ) : (
                  <>
                    <GitCommitHorizontal className="w-4 h-4" />
                    Fetch Commits
                  </>
                )}
              </button>
            </div>
          </form>

          {error && (
            <div className="px-3.5 py-2.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="px-3.5 py-2.5 bg-stone-50 border border-stone-200/80 rounded-xl text-xs text-stone-600">
            Nothing is written to your logbook automatically. Choose a commit day below to open an editable draft for review and confirmation.
          </div>

          {hasFetched && groupedByDate.length === 0 && !loading && !error && (
            <div className="py-10 text-center border border-dashed border-stone-200 rounded-xl">
              <p className="text-sm font-medium text-stone-800">No commits found for this query</p>
              <p className="text-xs text-stone-500 mt-1">
                Try clearing the date range or checking the branch name.
              </p>
            </div>
          )}

          {groupedByDate.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span>
                  Repository: <strong className="text-stone-900">{repoLabel}</strong>
                </span>
                <span className="font-mono tabular-nums">
                  {commits.length} {commits.length === 1 ? 'commit' : 'commits'} across {groupedByDate.length}{' '}
                  {groupedByDate.length === 1 ? 'day' : 'days'}
                </span>
              </div>

              <div className="divide-y divide-stone-200/80 border border-stone-200/80 rounded-xl overflow-hidden">
                {groupedByDate.map(([date, dayCommits]) => {
                  const existingSameDate = existingEntries.find((e) => e.date === date);
                  return (
                    <div key={date} className="p-4 bg-white space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 text-xs text-stone-500">
                            <span className="font-mono tabular-nums font-semibold text-stone-900">
                              {formatLogbookDate(date)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {dayCommits.length} {dayCommits.length === 1 ? 'commit' : 'commits'}
                            </span>
                            {existingSameDate && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#c94418] font-medium">
                                  Already logged as DAY {String(existingSameDate.dayNumber).padStart(2, '0')}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleCreateDraftForDate(date, dayCommits)}
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#F25C2A] hover:bg-[#dc4e20] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Use as Editable Draft
                        </button>
                      </div>

                      <ul className="space-y-1.5 text-xs text-stone-700">
                        {dayCommits.slice(0, 6).map((commit) => (
                          <li key={commit.sha} className="flex items-start justify-between gap-3">
                            <span className="min-w-0 flex-1">
                              <span className="font-mono text-stone-500 mr-2">{commit.shortSha}</span>
                              <span>{commit.headline}</span>
                              <span className="text-stone-400 ml-2">by {commit.authorName}</span>
                            </span>
                            <a
                              href={commit.htmlUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`View commit ${commit.shortSha} on GitHub`}
                              className="text-stone-400 hover:text-stone-700 shrink-0 mt-0.5"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </li>
                        ))}
                        {dayCommits.length > 6 && (
                          <li className="text-xs text-stone-500 font-mono">
                            +{dayCommits.length - 6} more commits on this date
                          </li>
                        )}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

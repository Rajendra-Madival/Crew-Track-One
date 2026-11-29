import React, { useState } from 'react';
import { ChevronDown, ChevronRight, X } from 'lucide-react';
import {
  VERSION_HISTORY_ENTRIES,
  type VersionHistoryEntry,
} from '../data/changelogData';

interface VersionHistoryProps {
  entries?: VersionHistoryEntry[];
  title?: string;
  onClose?: () => void;
}

export const VersionHistory: React.FC<VersionHistoryProps> = ({
  entries = VERSION_HISTORY_ENTRIES,
  title = 'Version History',
  onClose,
}) => {
  const [filter, setFilter] = useState<'all' | 'major'>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const visibleEntries =
    filter === 'major' ? entries.filter((item) => Boolean(item.version)) : entries;

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section
      aria-label={title}
      className="w-full bg-white border border-stone-200/80 rounded-3xl overflow-hidden"
    >
      {/* Header */}
      <div className="px-6 sm:px-8 py-5 border-b border-stone-100 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <h2 className="text-lg sm:text-xl font-bold text-stone-900 tracking-tight truncate">
            {title}
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Filter version history"
            className="inline-flex items-center p-1 bg-stone-100 rounded-xl"
          >
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap min-h-[32px] ${
                filter === 'all'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              All Logs
            </button>
            <button
              type="button"
              onClick={() => setFilter('major')}
              className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap min-h-[32px] ${
                filter === 'major'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Releases Only
            </button>
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close version history"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-xl transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Vertical Timeline Feed */}
      <div className="px-5 sm:px-8 py-6">
        {visibleEntries.length === 0 ? (
          <p className="py-8 text-center text-sm text-stone-500">
            No version entries recorded yet.
          </p>
        ) : (
          <ol className="divide-y divide-transparent">
            {visibleEntries.map((entry, idx) => {
              const isFirst = idx === 0;
              const isLast = idx === visibleEntries.length - 1;
              const isLatestMajor = isFirst && Boolean(entry.version);
              const isExpanded = Boolean(expandedIds[entry.id]);

              return (
                <li key={entry.id} className="relative flex items-stretch gap-3 sm:gap-4">
                  {/* Left Timeline Rail */}
                  <div className="relative w-14 sm:w-16 shrink-0 flex justify-center">
                    {/* Upper connector */}
                    {!isFirst && (
                      <span
                        aria-hidden="true"
                        className="absolute top-0 bottom-1/2 left-1/2 -translate-x-1/2 w-px bg-stone-200"
                      />
                    )}
                    {/* Lower connector */}
                    {!isLast && (
                      <span
                        aria-hidden="true"
                        className="absolute top-[14px] bottom-0 left-1/2 -translate-x-1/2 w-px bg-stone-200"
                      />
                    )}

                    {/* Node indicator: version capsule for releases, subtle dot for minor logs */}
                    <div className="relative z-10 pt-0.5 flex items-start justify-center">
                      {entry.version ? (
                        <span
                          className={`inline-flex items-center justify-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold font-mono tabular-nums whitespace-nowrap ${
                            isLatestMajor
                              ? 'bg-stone-900 text-white'
                              : 'bg-stone-100 text-stone-700 border border-stone-200/70'
                          }`}
                        >
                          {entry.version}
                        </span>
                      ) : (
                        <span
                          aria-hidden="true"
                          className="mt-1.5 w-2.5 h-2.5 rounded-full bg-stone-300 ring-4 ring-white"
                        />
                      )}
                    </div>
                  </div>

                  {/* Right Summary & Metadata */}
                  <div className={`flex-1 min-w-0 ${isLast ? 'pb-1' : 'pb-6 sm:pb-7'}`}>
                    <button
                      type="button"
                      onClick={() => toggleExpand(entry.id)}
                      aria-expanded={isExpanded}
                      className="w-full text-left group flex items-start justify-between gap-3 rounded-xl px-2.5 py-1.5 -mx-2.5 -my-1.5 hover:bg-stone-50/90 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm sm:text-[15px] font-medium text-stone-900 group-hover:text-[#c94418] transition-colors leading-snug">
                          {entry.summary}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-stone-500">
                          <span>{entry.author}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{entry.dateLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span>{entry.category}</span>
                        </div>
                      </div>

                      <span className="mt-0.5 text-stone-400 group-hover:text-stone-700 shrink-0">
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronRight className="w-4 h-4" />
                        )}
                      </span>
                    </button>

                    {isExpanded && entry.details.length > 0 && (
                      <ul className="mt-2.5 pt-2.5 border-t border-stone-100 space-y-1.5 text-xs sm:text-[13px] text-stone-600 leading-relaxed">
                        {entry.details.map((detail, detailIdx) => (
                          <li key={detailIdx} className="flex items-start gap-2 leading-relaxed">
                            <span aria-hidden="true" className="text-stone-400 select-none">
                              ·
                            </span>
                            <span>{detail}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
};

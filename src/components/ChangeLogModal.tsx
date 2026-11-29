import React, { useEffect, useState } from 'react';
import { BookOpen, Cpu, History, Shield, Sparkles, X } from 'lucide-react';
import { PageFlip } from './PageFlip';
import { VersionHistory } from './VersionHistory';

interface ChangeLogModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ChangeLogModal: React.FC<ChangeLogModalProps> = ({ isOpen, onClose }) => {
  const [section, setSection] = useState<'all' | 'history' | 'docs'>('all');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/45 backdrop-blur-xs">
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="CrewTrack One ChangeLogs and Documentation"
        className="relative z-10 w-full max-w-5xl max-h-[92vh] bg-[#F5F5F4] border border-stone-200 rounded-3xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Modal Header */}
        <header className="px-6 sm:px-8 py-4 border-b border-stone-200/80 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#F25C2A]/10 text-[#c94418] flex items-center justify-center shrink-0">
              <History className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-stone-900 truncate">
                ChangeLogs &amp; Docs
              </h2>
              <p className="text-xs text-stone-500 truncate">
                Workspace documentation and complete chronological Version History.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
            <div
              role="tablist"
              aria-label="Documentation and changelog sections"
              className="inline-flex items-center p-1 bg-stone-100 rounded-xl"
            >
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'history', label: 'Version History' },
                  { id: 'docs', label: 'Docs' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={section === tab.id}
                  onClick={() => setSection(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap min-h-[34px] ${
                    section === tab.id
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close documentation and changelog"
              className="min-h-[40px] min-w-[40px] rounded-xl bg-white border border-stone-200 text-stone-600 hover:text-stone-900 hover:bg-stone-50 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Modal Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-8 space-y-8">
          {(section === 'all' || section === 'docs') && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white border border-stone-200/80 rounded-2xl p-5 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#c94418]">
                    <Cpu className="w-4 h-4" />
                    <span>Frontend Stack</span>
                  </div>
                  <p className="text-sm font-bold text-stone-900">React 19, Vite, Tailwind v4</p>
                  <p className="text-xs text-stone-500">
                    TypeScript SPA with keyboard-first navigation and motion transitions.
                  </p>
                </div>

                <div className="bg-white border border-stone-200/80 rounded-2xl p-5 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                    <Shield className="w-4 h-4" />
                    <span>Live Sync &amp; Security</span>
                  </div>
                  <p className="text-sm font-bold text-stone-900">Firebase Auth &amp; Firestore</p>
                  <p className="text-xs text-stone-500">
                    Team-scoped rules, invite codes, and real-time multi-device updates.
                  </p>
                </div>

                <div className="bg-white border border-stone-200/80 rounded-2xl p-5 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-stone-800">
                    <Sparkles className="w-4 h-4 text-[#F25C2A]" />
                    <span>Built for Squads</span>
                  </div>
                  <p className="text-sm font-bold text-stone-900">Import, Split &amp; Track</p>
                  <p className="text-xs text-stone-500">
                    Live Unstop/Devpost import, AI skill match, multi-currency splits, and Dev Logbook.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#c94418]">
                    <BookOpen className="w-3.5 h-3.5 text-[#F25C2A]" />
                    Interactive Documentation
                  </span>
                  <span className="text-xs font-mono text-stone-500">Use arrows or tabs</span>
                </div>
                <PageFlip />
              </div>
            </div>
          )}

          {(section === 'all' || section === 'history') && <VersionHistory />}
        </div>

        {/* Sticky Footer */}
        <footer className="px-6 sm:px-8 py-3.5 border-t border-stone-200/80 bg-white flex items-center justify-between text-xs text-stone-500 shrink-0">
          <span>CrewTrack One &copy; {new Date().getFullYear()} · Release &amp; Workspace Docs</span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-[#F25C2A] hover:bg-[#e05222] text-white font-semibold rounded-xl transition-colors cursor-pointer min-h-[40px]"
          >
            Done Reading
          </button>
        </footer>
      </div>
    </div>
  );
};

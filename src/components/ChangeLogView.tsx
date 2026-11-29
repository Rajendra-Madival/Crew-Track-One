import React, { useState } from 'react';
import { BookOpen, Cpu, Shield, Sparkles } from 'lucide-react';
import { PageFlip } from './PageFlip';
import { VersionHistory } from './VersionHistory';

export const ChangeLogView: React.FC = () => {
  const [section, setSection] = useState<'all' | 'history' | 'docs'>('all');

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      {/* Workspace View Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">
            ChangeLogs &amp; Docs
          </h1>
          <p className="text-sm text-stone-500 mt-0.5">
            Workspace documentation guide and complete release Version History.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="ChangeLog and Documentation sections"
          className="inline-flex items-center p-1 bg-white border border-stone-200/80 rounded-xl self-start sm:self-auto"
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
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap min-h-[36px] ${
                section === tab.id
                  ? 'bg-stone-900 text-white'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Documentation & Architecture Section */}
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
                Fast TypeScript workspace with keyboard navigation and smooth transitions.
              </p>
            </div>

            <div className="bg-white border border-stone-200/80 rounded-2xl p-5 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                <Shield className="w-4 h-4" />
                <span>Live Sync &amp; Security</span>
              </div>
              <p className="text-sm font-bold text-stone-900">Firebase Auth &amp; Firestore</p>
              <p className="text-xs text-stone-500">
                Role-based workspace security rules and real-time squad syncing.
              </p>
            </div>

            <div className="bg-white border border-stone-200/80 rounded-2xl p-5 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-stone-800">
                <Sparkles className="w-4 h-4 text-[#F25C2A]" />
                <span>Core Workflows</span>
              </div>
              <p className="text-sm font-bold text-stone-900">Import, Split &amp; Log</p>
              <p className="text-xs text-stone-500">
                Unstop/Devpost import, AI skill matching, fee splits, and Dev Logbook.
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#c94418]">
                <BookOpen className="w-3.5 h-3.5 text-[#F25C2A]" />
                Interactive Documentation Reader
              </span>
              <span className="text-xs font-mono text-stone-500">Use tabs or arrow keys</span>
            </div>
            <PageFlip />
          </div>
        </div>
      )}

      {/* Version History Logs Section */}
      {(section === 'all' || section === 'history') && <VersionHistory />}
    </div>
  );
};

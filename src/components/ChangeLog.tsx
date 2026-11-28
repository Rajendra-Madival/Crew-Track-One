import React from 'react';
import { History, GitCommit, CheckCircle2, Sparkles, Shield, Layers, Calendar } from 'lucide-react';

export interface ChangeLogEntry {
  version: string;
  date: string;
  title: string;
  category: 'Core' | 'UI/UX' | 'Feature' | 'Integration' | 'Security';
  description: string;
  changes: string[];
}

const CHANGELOG_ENTRIES: ChangeLogEntry[] = [
  {
    version: 'v2.4.1',
    date: 'November 28, 2026',
    title: 'Kokonut UI Page-Flip Component & Landing Documentation',
    category: 'UI/UX',
    description: 'Added interactive page-flip reader component inspired by Kokonut UI and integrated detailed release logging in the landing page footer.',
    changes: [
      'Created interactive <PageFlip /> component with motion/react spring page transitions and keyboard navigation.',
      'Added comprehensive chronological changelog record tracking all updates from inception.',
      'Embedded documentation and changelog directly into the landing page footer for complete transparency.'
    ]
  },
  {
    version: 'v2.4.0',
    date: 'November 28, 2026',
    title: 'Senior UI/UX Design System Polish & Team Activity Log',
    category: 'UI/UX',
    description: 'Performed thorough visual audit and design refinement across all 18 views following Linear and Notion aesthetic standards.',
    changes: [
      'Standardized control geometry to 36px/40px input scales and rounded-xl card radii.',
      'Enhanced global background (#F5F5F4), clean white surfaces (#FFFFFF), and coral orange accents (#F25C2A).',
      'Introduced dedicated Team Activity Log section on the Dashboard tracking opp updates, notes, and payment statuses.'
    ]
  },
  {
    version: 'v2.3.0',
    date: 'November 28, 2026',
    title: 'AI Resume Skill Matcher & Multi-Currency Fee Splitter',
    category: 'Feature',
    description: 'Empowered student squads with automated resume skill scanning and robust multi-currency fee splitting.',
    changes: [
      'Implemented resume dropzone file parser extracting technical skills and interest tags.',
      'Added multi-currency fee split balance summary supporting INR, USD, and EUR.',
      'Integrated table, calendar, and velocity views with urgent deadline highlights.'
    ]
  },
  {
    version: 'v2.0.0',
    date: 'November 20, 2026',
    title: 'Real-time Firestore Sync & Multi-Role Access Control',
    category: 'Core',
    description: 'Migrated workspace persistence to Firebase Firestore with role-based permissions and Google authentication.',
    changes: [
      'Provisioned Firebase Auth and Firestore database for live cross-device collaboration.',
      'Added team switcher supporting multiple squad workspaces via unique invite codes.',
      'Established secure rules and fallback offline caching.'
    ]
  },
  {
    version: 'v1.0.0',
    date: 'November 10, 2026',
    title: 'CrewTrack One Inception & Initial Scaffolding',
    category: 'Core',
    description: 'Initial project setup with React SPA, Vite, Tailwind CSS, and core opportunity tracking data structures.',
    changes: [
      'Established workspace layout, sidebar navigation, and brand identity.',
      'Built initial opportunity ledger and Kanban pipeline.',
      'Configured development build tools and routing.'
    ]
  }
];

export const ChangeLog: React.FC = () => {
  return (
    <div className="w-full max-w-4xl mx-auto bg-white border border-stone-200/80 rounded-3xl p-6 sm:p-10 shadow-sm space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-100 pb-6">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#F25C2A]/10 text-[#c94418] flex items-center justify-center shrink-0">
            <History className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold text-stone-900 tracking-tight">Application ChangeLog</h2>
              <span className="px-2.5 py-0.5 text-xs font-mono font-semibold bg-stone-100 text-stone-700 rounded-md">
                v2.4.1 Latest
              </span>
            </div>
            <p className="text-xs sm:text-sm text-stone-500 mt-0.5">
              Detailed chronological record of all updates, features, and visual improvements from inception.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-xs font-mono text-stone-500 bg-stone-50 px-3 py-2 rounded-xl border border-stone-200/60 self-start sm:self-auto">
          <Calendar className="w-4 h-4 text-[#F25C2A]" />
          <span>Updated Nov 2026</span>
        </div>
      </div>

      {/* Timeline List */}
      <div className="relative pl-6 sm:pl-8 space-y-8 before:absolute before:left-2.5 sm:before:left-3.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-stone-200">
        {CHANGELOG_ENTRIES.map((entry, idx) => {
          const isLatest = idx === 0;
          return (
            <div key={entry.version} className="relative space-y-3">
              {/* Timeline dot */}
              <span className={`absolute -left-6 sm:-left-8 top-1.5 w-3.5 h-3.5 rounded-full border-2 border-white shadow-xs ${
                isLatest ? 'bg-[#F25C2A] ring-4 ring-[#F25C2A]/15' : 'bg-stone-400'
              }`} />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-stone-900 bg-stone-100 px-2.5 py-1 rounded-lg">
                    {entry.version}
                  </span>
                  <span className={`px-2 py-0.5 text-[11px] font-semibold rounded-full ${
                    entry.category === 'UI/UX'
                      ? 'bg-amber-100 text-amber-800'
                      : entry.category === 'Feature'
                      ? 'bg-emerald-100 text-emerald-800'
                      : entry.category === 'Security'
                      ? 'bg-purple-100 text-purple-800'
                      : 'bg-stone-100 text-stone-800'
                  }`}>
                    {entry.category}
                  </span>
                </div>
                <span className="text-xs font-mono text-stone-400 tabular-nums">
                  {entry.date}
                </span>
              </div>

              <div className="bg-stone-50/80 border border-stone-200/60 rounded-2xl p-5 space-y-3">
                <h3 className="text-base font-bold text-stone-900">{entry.title}</h3>
                <p className="text-sm text-stone-600 leading-relaxed">{entry.description}</p>
                <div className="space-y-2 pt-2 border-t border-stone-200/50">
                  {entry.changes.map((change, i) => (
                    <div key={i} className="flex items-start gap-2.5 text-xs text-stone-700">
                      <CheckCircle2 className="w-4 h-4 text-[#F25C2A] shrink-0 mt-0.5" />
                      <span className="leading-relaxed">{change}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

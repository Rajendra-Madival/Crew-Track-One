import React from 'react';
import { History, Sparkles, Calendar, CheckCircle2, Cpu, Shield, Code2, BookOpen } from 'lucide-react';
import { PageFlip } from './PageFlip';

export interface ChangeLogEntry {
  version: string;
  date: string;
  title: string;
  category: 'Planning' | 'Core' | 'UI/UX' | 'Feature' | 'Integration' | 'Security';
  description: string;
  changes: string[];
}

const CHANGELOG_ENTRIES: ChangeLogEntry[] = [
  {
    version: 'v2.4.1',
    date: 'November 28, 2026',
    title: 'Kokonut UI Page-Flip Component & Dedicated ChangeLog Route',
    category: 'UI/UX',
    description: 'Created dedicated ChangeLog page route and integrated interactive Kokonut UI page-flip reader with spring physics.',
    changes: [
      'Added standalone /changelog workspace route accessible right next to the Team tab.',
      'Integrated <PageFlip /> component with framer-motion spring animations and keyboard navigation.',
      'Maintained minimalist SaaS card layout matching #F5F5F4 background, #FFFFFF surfaces, and #F25C2A coral accents.'
    ]
  },
  {
    version: 'v2.4.0',
    date: 'November 28, 2026',
    title: 'Senior UI/UX Design System Polish & Team Activity Log',
    category: 'UI/UX',
    description: 'Complete visual audit and design refinement across all 18 views adhering to Linear and Notion standards.',
    changes: [
      'Standardized control geometry (36px compact / 40px desktop heights) and rounded-xl card radii.',
      'Calibrated global palette: warm neutral background (#F5F5F4), crisp white surfaces (#FFFFFF), and coral orange accent (#F25C2A).',
      'Introduced dedicated Team Activity Log tracking opportunity updates, notes, and fee status changes.'
    ]
  },
  {
    version: 'v2.3.0',
    date: 'November 28, 2026',
    title: 'AI Resume Skill Matcher & Multi-Currency Fee Splitter',
    category: 'Feature',
    description: 'Empowered student squads with automated resume scanning and robust multi-currency fee splitting.',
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
  },
  {
    version: 'v0.1.0 (Day 1)',
    date: 'November 1, 2026',
    title: 'Day 1: Project Conception & Architectural Blueprint',
    category: 'Planning',
    description: 'The inaugural day of CrewTrack One when it was conceived as an architectural plan for student hackathon squads.',
    changes: [
      'Authored initial specification: A minimal workspace for student hackathons, internships, and fee splitting.',
      'Defined design system tokens: warm neutral #F5F5F4, white surfaces #FFFFFF, and coral orange accent #F25C2A.',
      'Drafted data schemas for team opportunities, members, fee ledger, and quick notes.'
    ]
  }
];

export const ChangeLogView: React.FC = () => {
  return (
    <div className="space-y-8 max-w-4xl mx-auto pb-12 animate-fade-in">
      {/* Header Banner */}
      <div className="bg-white border border-stone-200/80 rounded-3xl p-6 sm:p-8 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#F25C2A]/10 text-[#c94418] flex items-center justify-center shrink-0">
            <History className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-stone-900">
                Application ChangeLog &amp; Docs
              </h1>
              <span className="px-2.5 py-0.5 text-xs font-mono font-semibold bg-stone-100 text-stone-700 rounded-md">
                v2.4.1 Live
              </span>
            </div>
            <p className="text-xs sm:text-sm text-stone-500 mt-0.5">
              Comprehensive chronological history from Day 1 planning to production release.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto bg-stone-50 border border-stone-200/70 px-3.5 py-2 rounded-xl text-xs font-mono text-stone-600">
          <Calendar className="w-4 h-4 text-[#F25C2A]" />
          <span>Updated Nov 2026</span>
        </div>
      </div>

      {/* Tech Architecture Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-stone-200/80 rounded-2xl p-5 shadow-xs space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#c94418]">
            <Cpu className="w-4 h-4" />
            <span>Tech Stack</span>
          </div>
          <p className="text-sm font-bold text-stone-900">React 19, Vite, Tailwind v4</p>
          <p className="text-xs text-stone-500">Lightning-fast TypeScript SPA with Firebase Firestore &amp; Auth.</p>
        </div>

        <div className="bg-white border border-stone-200/80 rounded-2xl p-5 shadow-xs space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
            <Shield className="w-4 h-4" />
            <span>Security &amp; Sync</span>
          </div>
          <p className="text-sm font-bold text-stone-900">Real-time Firestore Rules</p>
          <p className="text-xs text-stone-500">Secure role-based access control and live multi-device sync.</p>
        </div>

        <div className="bg-white border border-stone-200/80 rounded-2xl p-5 shadow-xs space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-blue-700">
            <Code2 className="w-4 h-4" />
            <span>Design System</span>
          </div>
          <p className="text-sm font-bold text-stone-900">Linear &amp; Notion Aesthetic</p>
          <p className="text-xs text-stone-500">Warm neutral #F5F5F4, white surfaces, and coral orange accents.</p>
        </div>
      </div>

      {/* Interactive Kokonut UI Page-Flip Reader */}
      <div className="space-y-4">
        <div className="flex items-center justify-between px-1">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#c94418] bg-[#F25C2A]/10 px-3 py-1 rounded-full">
            <Sparkles className="w-3.5 h-3.5" />
            Interactive Page-Flip Reader (Kokonut UI)
          </span>
          <span className="text-xs font-mono text-stone-400">Documentation reader</span>
        </div>
        <PageFlip />
      </div>

      {/* Chronological Timeline */}
      <div className="bg-white border border-stone-200/80 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex items-center justify-between border-b border-stone-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-stone-900">Chronological Release History</h2>
            <p className="text-xs text-stone-500">From initial architectural sketches on Day 1 to current production build.</p>
          </div>
          <span className="text-xs font-mono text-stone-600 bg-stone-100 px-3 py-1 rounded-lg">
            6 Milestones
          </span>
        </div>

        <div className="relative pl-6 sm:pl-8 space-y-8 before:absolute before:left-2.5 sm:before:left-3.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-stone-200">
          {CHANGELOG_ENTRIES.map((entry, idx) => {
            const isLatest = idx === 0;
            const isDayOne = entry.category === 'Planning';
            return (
              <div key={entry.version} className="relative space-y-3">
                <span className={`absolute -left-6 sm:-left-8 top-1.5 w-3.5 h-3.5 rounded-full border-2 border-white shadow-xs ${
                  isLatest ? 'bg-[#F25C2A] ring-4 ring-[#F25C2A]/15' : isDayOne ? 'bg-amber-500' : 'bg-stone-400'
                }`} />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-stone-900 bg-stone-100 px-2.5 py-1 rounded-lg">
                      {entry.version}
                    </span>
                    <span className={`px-2.5 py-0.5 text-[11px] font-semibold rounded-full ${
                      entry.category === 'Planning'
                        ? 'bg-amber-100 text-amber-800'
                        : entry.category === 'UI/UX'
                        ? 'bg-orange-100 text-orange-800'
                        : entry.category === 'Feature'
                        ? 'bg-emerald-100 text-emerald-800'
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
                  <h3 className="text-sm font-bold text-stone-900">{entry.title}</h3>
                  <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">{entry.description}</p>
                  <div className="space-y-1.5 pt-2 border-t border-stone-200/50">
                    {entry.changes.map((change, i) => (
                      <div key={i} className="flex items-start gap-2 text-xs text-stone-700">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#F25C2A] shrink-0 mt-0.5" />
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
    </div>
  );
};

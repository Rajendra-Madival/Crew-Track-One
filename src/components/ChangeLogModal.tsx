import React, { useState } from 'react';
import { History, X, BookOpen, Sparkles, Calendar, CheckCircle2, FileText, Layers, Shield, Cpu, Code2 } from 'lucide-react';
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
    title: 'Kokonut UI Page-Flip Component & Landing Documentation Modal',
    category: 'UI/UX',
    description: 'Integrated the Kokonut UI interactive page-flip component with spring physics and built a comprehensive changelog modal.',
    changes: [
      'Added interactive <PageFlip /> component with framer-motion/react spring page transitions and keyboard navigation.',
      'Added complete chronological release history tracking every update from Day 1 inception to v2.4.1.',
      'Streamlined landing page with clean modal triggers for documentation.'
    ]
  },
  {
    version: 'v2.4.0',
    date: 'November 28, 2026',
    title: 'Senior UI/UX Design System Polish & Team Activity Log',
    category: 'UI/UX',
    description: 'Complete visual audit and design polish across all 18 views following Linear and Notion aesthetic standards.',
    changes: [
      'Standardized control geometry (36px compact and 40px desktop heights) and rounded-xl card radii.',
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

interface ChangeLogModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ChangeLogModal: React.FC<ChangeLogModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-5xl max-h-[92vh] bg-white border border-stone-200 rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 sm:px-8 py-5 border-b border-stone-100 flex items-center justify-between gap-4 bg-stone-50/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#F25C2A]/10 text-[#c94418] flex items-center justify-center shrink-0">
              <History className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-stone-900">CrewTrack One Documentation &amp; ChangeLog</h2>
                <span className="px-2 py-0.5 text-[10px] font-mono font-semibold bg-stone-100 text-stone-700 rounded-md">
                  Day 1 Plan to v2.4.1
                </span>
              </div>
              <p className="text-xs text-stone-500">
                Complete chronological record, architectural specs, and interactive Kokonut UI page-flip reader.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-white border border-stone-200 text-stone-600 hover:text-stone-900 hover:bg-stone-50 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-10 space-y-12">
          {/* Architecture & Stats Overview */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-stone-50 border border-stone-200/80 rounded-2xl p-5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#c94418]">
                <Cpu className="w-4 h-4" />
                <span>Tech Stack</span>
              </div>
              <p className="text-sm font-bold text-stone-900">React 19, Vite, Tailwind v4</p>
              <p className="text-xs text-stone-500">TypeScript SPA with Firebase Firestore &amp; Auth backend.</p>
            </div>

            <div className="bg-stone-50 border border-stone-200/80 rounded-2xl p-5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                <Shield className="w-4 h-4" />
                <span>Security &amp; Sync</span>
              </div>
              <p className="text-sm font-bold text-stone-900">Real-time Firestore Rules</p>
              <p className="text-xs text-stone-500">Role-based access control and live multi-device sync.</p>
            </div>

            <div className="bg-stone-50 border border-stone-200/80 rounded-2xl p-5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-blue-700">
                <Code2 className="w-4 h-4" />
                <span>Components</span>
              </div>
              <p className="text-sm font-bold text-stone-900">Kokonut UI &amp; Lucide Icons</p>
              <p className="text-xs text-stone-500">Minimalistic SaaS design system adhering to Linear/Notion standards.</p>
            </div>
          </div>

          {/* Kokonut UI Page-Flip Section */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#c94418] bg-[#F25C2A]/10 px-3 py-1 rounded-full">
                <Sparkles className="w-3.5 h-3.5" />
                Interactive Page-Flip Reader (Kokonut UI)
              </span>
              <span className="text-xs font-mono text-stone-400">Flip through workspace docs</span>
            </div>
            <PageFlip />
          </div>

          {/* ChangeLog Timeline Section */}
          <div className="space-y-6 pt-6 border-t border-stone-200/60">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-stone-900">Chronological ChangeLog (From Day 1 Planning)</h3>
                <p className="text-xs text-stone-500">Every milestone from initial concept on Day 1 to live production.</p>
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
                      <h4 className="text-sm font-bold text-stone-900">{entry.title}</h4>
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

        {/* Modal Footer */}
        <div className="px-6 sm:px-8 py-4 border-t border-stone-100 bg-stone-50/50 flex items-center justify-between text-xs text-stone-500">
          <span>CrewTrack One &copy; {new Date().getFullYear()} · All rights reserved</span>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-stone-900 text-white font-medium rounded-xl hover:bg-stone-800 transition-colors cursor-pointer"
          >
            Close Docs
          </button>
        </div>
      </div>
    </div>
  );
};

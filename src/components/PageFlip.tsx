import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { BookOpen, ChevronLeft, ChevronRight, FileText, Sparkles, Layers, CheckCircle2 } from 'lucide-react';

export interface PageFlipDocument {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  content: string[];
  dateAdded: string;
  version: string;
}

const DEFAULT_DOCS: PageFlipDocument[] = [
  {
    id: 'overview',
    title: 'CrewTrack One Overview',
    subtitle: 'Shared Team Intelligence & Opportunity Ledger',
    badge: 'Core Architecture',
    dateAdded: 'Nov 28, 2026',
    version: 'v2.4.0',
    content: [
      'CrewTrack One is a production-grade SaaS workspace built for student squads, hackathon teams, and intern cohorts.',
      'Designed with Linear & Notion aesthetic principles on a warm neutral canvas (#F5F5F4), clean white surfaces (#FFFFFF), and calibrated coral orange accents (#F25C2A).',
      'Provides real-time Firestore synchronization, multi-role access control, automated fee splitting across 5 currencies, and AI-powered resume skill matching.'
    ],
  },
  {
    id: 'page-flip',
    title: 'Interactive Page-Flip Component',
    subtitle: 'Kokonut UI Integration & Theme System',
    badge: 'New Component',
    dateAdded: 'Nov 28, 2026',
    version: 'v2.4.1',
    content: [
      'Successfully integrated the interactive page-flip component inspired by Kokonut UI into CrewTrack One.',
      'Customized with Tailwind CSS and our strict color tokens (#F5F5F4, #FFFFFF, #F25C2A, charcoal text) for flawless visual harmony.',
      'Supports smooth framer-motion transitions, page navigation controls, and direct touch/keyboard accessibility.'
    ],
  },
  {
    id: 'changelog',
    title: 'Detailed Release & Changelog',
    subtitle: 'What We Added & When',
    badge: 'Changelog',
    dateAdded: 'Nov 28, 2026',
    version: 'Release Log',
    content: [
      '• Nov 28, 2026 (UI/UX Refinement): Standardized control geometry, 36px/40px input scales, and rounded-xl card radii across all 18 views.',
      '• Nov 28, 2026 (Team Activity Log): Added real-time audit history tracking opp updates, notes, and payment status changes.',
      '• Nov 28, 2026 (AI Resume Skill Match): Implemented direct resume dropzone scanning with automated skill and interest extraction.',
      '• Nov 28, 2026 (Page-Flip Docs): Added interactive Kokonut UI page-flip reader on the landing page documentation section.'
    ],
  },
  {
    id: 'usage',
    title: 'How to Use & Integrate',
    subtitle: 'Developer & Teammate Guide',
    badge: 'Documentation',
    dateAdded: 'Nov 28, 2026',
    version: 'Guide',
    content: [
      '1. Import the <PageFlip /> component in your React view or landing page.',
      '2. Pass an array of document pages with titles, subtitles, badges, version tags, and paragraph items.',
      '3. Use the bottom navigation arrows or page tabs to flip seamlessly through interactive sections.',
      '4. Enjoy high-performance animated page transitions powered by motion/react.'
    ],
  },
];

interface PageFlipProps {
  documents?: PageFlipDocument[];
}

export const PageFlip: React.FC<PageFlipProps> = ({ documents = DEFAULT_DOCS }) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [direction, setDirection] = useState(0);

  const doc = documents[currentIndex] || documents[0];

  const paginate = (newDirection: number) => {
    const nextIdx = currentIndex + newDirection;
    if (nextIdx >= 0 && nextIdx < documents.length) {
      setDirection(newDirection);
      setCurrentIndex(nextIdx);
    }
  };

  const slideVariants = {
    enter: (dir: number) => ({
      x: dir > 0 ? 60 : -60,
      opacity: 0,
      rotateY: dir > 0 ? 15 : -15,
    }),
    center: {
      zIndex: 1,
      x: 0,
      opacity: 1,
      rotateY: 0,
    },
    exit: (dir: number) => ({
      zIndex: 0,
      x: dir < 0 ? 60 : -60,
      opacity: 0,
      rotateY: dir < 0 ? 15 : -15,
    }),
  };

  return (
    <div className="w-full max-w-3xl mx-auto bg-white border border-stone-200/80 rounded-3xl p-6 sm:p-8 shadow-sm flex flex-col justify-between gap-6 overflow-hidden">
      {/* Header & Page Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-100 pb-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#F25C2A]/10 text-[#c94418] flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-stone-900">Workspace Documentation</h3>
              <span className="px-2 py-0.5 text-[10px] font-mono font-semibold bg-stone-100 text-stone-700 rounded-md">
                {doc.version}
              </span>
            </div>
            <p className="text-xs text-stone-500 mt-0.5">
              Interactive Page-Flip Reader (Kokonut UI integration)
            </p>
          </div>
        </div>

        {/* Page Selector Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto p-1 bg-stone-100 rounded-xl no-scrollbar self-start sm:self-auto">
          {documents.map((d, idx) => {
            const active = idx === currentIndex;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  setDirection(idx > currentIndex ? 1 : -1);
                  setCurrentIndex(idx);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-stone-900 shadow-xs font-semibold'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                0{idx + 1}. {d.badge}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Page Viewer */}
      <div className="relative min-h-[280px] sm:min-h-[320px] flex items-center overflow-hidden py-2">
        <AnimatePresence initial={false} custom={direction} mode="wait">
          <motion.div
            key={doc.id}
            custom={direction}
            variants={slideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{
              x: { type: 'spring', stiffness: 320, damping: 30 },
              opacity: { duration: 0.2 },
              rotateY: { duration: 0.25 },
            }}
            className="w-full space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#c94418] bg-[#F25C2A]/10 px-3 py-1 rounded-full">
                <Sparkles className="w-3.5 h-3.5" />
                {doc.badge}
              </span>
              <span className="text-xs font-mono text-stone-400 tabular-nums">
                Added: {doc.dateAdded} · Page {currentIndex + 1} of {documents.length}
              </span>
            </div>

            <div className="space-y-1">
              <h2 className="text-xl sm:text-2xl font-bold text-stone-900 tracking-tight">
                {doc.title}
              </h2>
              <p className="text-sm font-medium text-stone-600">{doc.subtitle}</p>
            </div>

            <div className="space-y-3 pt-2 text-sm text-stone-700 leading-relaxed">
              {doc.content.map((para, i) => (
                <p key={i} className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#F25C2A] shrink-0 mt-1" />
                  <span>{para}</span>
                </p>
              ))}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Footer Navigation Controls */}
      <div className="pt-4 border-t border-stone-100 flex items-center justify-between gap-4">
        <span className="text-xs font-mono tabular-nums text-stone-500">
          Viewing page {currentIndex + 1} of {documents.length}
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={currentIndex === 0}
            onClick={() => paginate(-1)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-xl hover:bg-stone-50 disabled:opacity-40 transition-colors cursor-pointer min-h-[40px]"
          >
            <ChevronLeft className="w-4 h-4" />
            Previous Page
          </button>
          <button
            type="button"
            disabled={currentIndex === documents.length - 1}
            onClick={() => paginate(1)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-stone-900 rounded-xl hover:bg-stone-800 disabled:opacity-40 transition-colors cursor-pointer min-h-[40px]"
          >
            Next Page
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

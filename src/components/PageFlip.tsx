import React, { useState } from 'react';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import { BookOpen, ChevronLeft, ChevronRight, CheckCircle2 } from 'lucide-react';
import { DOCUMENTATION_PAGES } from '../data/changelogData';

export interface PageFlipDocument {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  content: string[];
  dateAdded: string;
  version: string;
}

interface PageFlipProps {
  documents?: PageFlipDocument[];
}

export const PageFlip: React.FC<PageFlipProps> = ({ documents = DOCUMENTATION_PAGES }) => {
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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      paginate(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      paginate(-1);
    }
  };

  const slideVariants = {
    enter: (dir: number) => ({
      x: dir > 0 ? 50 : -50,
      opacity: 0,
      rotateY: dir > 0 ? 12 : -12,
    }),
    center: {
      zIndex: 1,
      x: 0,
      opacity: 1,
      rotateY: 0,
    },
    exit: (dir: number) => ({
      zIndex: 0,
      x: dir < 0 ? 50 : -50,
      opacity: 0,
      rotateY: dir < 0 ? 12 : -12,
    }),
  };

  return (
    <MotionConfig reducedMotion="user">
      <div
        tabIndex={0}
        onKeyDown={handleKeyDown}
        aria-label="Workspace documentation reader"
        className="w-full bg-white border border-stone-200/80 rounded-3xl p-6 sm:p-8 flex flex-col justify-between gap-6 overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-900"
      >
        {/* Header & Page Tabs */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-stone-100 pb-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#F25C2A]/10 text-[#c94418] flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-stone-900">Workspace Documentation</h3>
                <span className="text-xs font-mono text-stone-500 tabular-nums">
                  · {doc.version}
                </span>
              </div>
              <p className="text-xs text-stone-500 mt-0.5">
                Interactive Page-Flip guide across workspace workflows and shortcuts.
              </p>
            </div>
          </div>

          {/* Page Selector Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto p-1 bg-stone-100 rounded-xl no-scrollbar self-start lg:self-auto">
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
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[34px] ${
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
        <div className="relative min-h-[250px] sm:min-h-[270px] flex items-center overflow-hidden py-1">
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
                opacity: { duration: 0.18 },
                rotateY: { duration: 0.22 },
              }}
              className="w-full space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#c94418]">
                  {doc.badge}
                </span>
                <span className="text-xs font-mono text-stone-500 tabular-nums">
                  Updated {doc.dateAdded} · Page {currentIndex + 1} of {documents.length}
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
            Page {currentIndex + 1} / {documents.length}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={() => paginate(-1)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-xl hover:bg-stone-50 disabled:opacity-40 transition-colors cursor-pointer min-h-[40px] whitespace-nowrap shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
              Previous
            </button>
            <button
              type="button"
              disabled={currentIndex === documents.length - 1}
              onClick={() => paginate(1)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-stone-900 rounded-xl hover:bg-stone-800 disabled:opacity-40 transition-colors cursor-pointer min-h-[40px] whitespace-nowrap shrink-0"
            >
              Next Page
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </MotionConfig>
  );
};

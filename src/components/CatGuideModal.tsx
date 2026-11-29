import React, { useState, useEffect } from 'react';
import { Sparkles, X, ChevronRight, ChevronLeft, Heart, Cat, Rocket, Coins, Sparkles as SparklesIcon } from 'lucide-react';
import type { SidebarTab } from '../types/tracker';

interface CatGuideModalProps {
  onNavigateTab?: (tab: SidebarTab) => void;
}

const STORAGE_KEY = 'crewtrack_cat_guide_seen_v2.4.1';

const GUIDE_STEPS: Array<{
  title: string;
  subtitle: string;
  description: string;
  tip: string;
  targetTab?: SidebarTab;
}> = [
  {
    title: "Meow! Welcome to CrewTrack One!",
    subtitle: "Your Super-Cute Team & Hackathon HQ",
    description: "Hi there! I'm Whiskers, your coding assistant cat. I'm so excited you're here! Let me guide you through your new pink & polished squad workspace so you and your friends can ship projects with ease.",
    tip: "Tip: Everything syncs in real-time across your whole team!",
    targetTab: 'dashboard'
  },
  {
    title: "Step 1: Opportunities & Deadlines",
    subtitle: "Never miss a submission date",
    description: "Here in Opportunities, you can track hackathons and internships in table, card, or calendar mode. We'll highlight urgent deadlines closing within 7 days in bright orange!",
    tip: "Tip: You can export events straight to your .ICS calendar.",
    targetTab: 'overview'
  },
  {
    title: "Step 2: Payments Monitor",
    subtitle: "Split registration fees effortlessly",
    description: "Manage team entry fees across 5 currencies (INR, USD, EUR, GBP, SGD) and track who has paid, pending, or waived their share.",
    tip: "Tip: No more awkward follow-ups for registration money!",
    targetTab: 'payments'
  },
  {
    title: "Step 3: AI Skill Match",
    subtitle: "Matched perfectly to your tech stack",
    description: "Drop your resume or tech stack into our AI Skill Matcher to discover hackathons and internships tailored specifically to your skills. Let's win!",
    tip: "Tip: You're all set to build amazing things!",
    targetTab: 'matches'
  }
];

export const CatGuideModal: React.FC<CatGuideModalProps> = ({ onNavigateTab }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);

  useEffect(() => {
    const seen = localStorage.getItem(STORAGE_KEY);
    if (!seen) {
      // Show guide for new users or when new feature version is released
      const timer = setTimeout(() => setIsOpen(true), 800);
      return () => clearTimeout(timer);
    }
  }, []);

  useEffect(() => {
    const handleRestart = () => {
      setCurrentStep(0);
      setIsOpen(true);
    };
    window.addEventListener('crewtrack:open-guide', handleRestart);
    return () => window.removeEventListener('crewtrack:open-guide', handleRestart);
  }, []);

  const handleClose = () => {
    localStorage.setItem(STORAGE_KEY, 'true');
    setIsOpen(false);
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        localStorage.setItem(STORAGE_KEY, 'true');
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const handleNext = () => {
    if (currentStep < GUIDE_STEPS.length - 1) {
      const nextStep = currentStep + 1;
      setCurrentStep(nextStep);
      const targetTab = GUIDE_STEPS[nextStep].targetTab;
      if (targetTab && onNavigateTab) {
        onNavigateTab(targetTab);
      }
    } else {
      handleClose();
    }
  };

  const handlePrev = () => {
    if (currentStep > 0) {
      const prevStep = currentStep - 1;
      setCurrentStep(prevStep);
      const targetTab = GUIDE_STEPS[prevStep].targetTab;
      if (targetTab && onNavigateTab) {
        onNavigateTab(targetTab);
      }
    }
  };

  if (!isOpen) return null;

  const step = GUIDE_STEPS[currentStep];
  const isLast = currentStep === GUIDE_STEPS.length - 1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/50 backdrop-blur-xs animate-fade-in">
      <div className="relative w-full max-w-md bg-white border-2 border-pink-200 rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        {/* Pink & Cute Decorative Header with Mascot Avatar */}
        <div className="relative bg-gradient-to-br from-pink-50 via-rose-50 to-pink-100/50 px-6 pt-8 pb-6 border-b border-pink-100 text-center space-y-4">
          <div className="absolute top-3.5 right-3.5 flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              className="px-3.5 py-2 text-xs font-medium text-pink-700 bg-white/90 border border-pink-200 rounded-xl hover:bg-pink-100 transition-colors cursor-pointer shadow-xs min-h-[38px]"
            >
              Skip Tour
            </button>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close guide"
              className="min-w-[40px] min-h-[40px] rounded-xl bg-white/90 border border-pink-200 text-pink-600 hover:text-pink-900 flex items-center justify-center transition-colors cursor-pointer shadow-xs"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Cute Pink Cat SVG Avatar with Bow */}
          <div className="mx-auto w-24 h-24 rounded-full bg-white border-2 border-pink-300 shadow-md flex items-center justify-center relative overflow-hidden group">
            <svg viewBox="0 0 100 100" className="w-20 h-20 text-[#1C1917] fill-current">
              {/* Cat Ears */}
              <polygon points="20,35 10,10 38,25" fill="#EC4899" />
              <polygon points="80,35 90,10 62,25" fill="#EC4899" />
              <polygon points="23,32 16,16 34,25" fill="#FBCFE8" />
              <polygon points="77,32 84,16 66,25" fill="#FBCFE8" />
              
              {/* Cat Head */}
              <circle cx="50" cy="55" r="32" fill="#1C1917" />
              
              {/* Cute Cat Eyes */}
              <path d="M 38 48 Q 42 43 46 48" stroke="#F472B6" strokeWidth="3.5" fill="none" strokeLinecap="round" />
              <path d="M 54 48 Q 58 43 62 48" stroke="#F472B6" strokeWidth="3.5" fill="none" strokeLinecap="round" />
              
              {/* Pink Nose & Whiskers */}
              <polygon points="50,56 47,53 53,53" fill="#EC4899" />
              <path d="M 50 56 Q 50 62 47 64" stroke="#EC4899" strokeWidth="2" fill="none" />
              <line x1="30" y1="56" x2="42" y2="58" stroke="#A8A29E" strokeWidth="2" strokeLinecap="round" />
              <line x1="30" y1="62" x2="42" y2="61" stroke="#A8A29E" strokeWidth="2" strokeLinecap="round" />
              <line x1="70" y1="56" x2="58" y2="58" stroke="#A8A29E" strokeWidth="2" strokeLinecap="round" />
              <line x1="70" y1="62" x2="58" y2="61" stroke="#A8A29E" strokeWidth="2" strokeLinecap="round" />
              
              {/* Pink Rosy Cheeks */}
              <circle cx="34" cy="55" r="5" fill="#EC4899" opacity="0.5" />
              <circle cx="66" cy="55" r="5" fill="#EC4899" opacity="0.5" />
            </svg>

            {/* Cute Pink Bow */}
            <span className="absolute top-2 left-1/2 -translate-x-1/2 bg-pink-500 text-white p-1 rounded-full shadow-xs">
              <Sparkles className="w-3 h-3 fill-white" />
            </span>

            <span className="absolute bottom-1 right-2 bg-pink-500 text-white p-1 rounded-full shadow-xs">
              <Heart className="w-3 h-3 fill-white" />
            </span>
          </div>

          <div className="space-y-1">
            <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-pink-700 bg-pink-100 px-3 py-0.5 rounded-full">
              <Cat className="w-3 h-3 text-pink-600" />
              Whiskers&apos; Guided Tour (Step {currentStep + 1} of {GUIDE_STEPS.length})
            </span>
            <h3 className="text-lg font-bold text-stone-900 tracking-tight">
              {step.title}
            </h3>
            <p className="text-xs font-medium text-pink-700">{step.subtitle}</p>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-4 text-center">
          <p className="text-sm text-stone-700 leading-relaxed font-medium">
            {step.description}
          </p>

          <div className="rounded-2xl bg-pink-50 border border-pink-200/80 p-3 text-xs font-semibold text-pink-900 flex items-center justify-center gap-2">
            <Cat className="w-4 h-4 text-pink-600 shrink-0" />
            <span>{step.tip}</span>
          </div>
        </div>

        {/* Modal Footer Controls */}
        <div className="px-6 py-4 border-t border-pink-100 bg-pink-50/40 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={currentStep === 0}
            onClick={handlePrev}
            className="inline-flex items-center gap-1 px-4 py-2.5 text-xs font-medium text-stone-700 bg-white border border-pink-200 rounded-xl hover:bg-pink-50 disabled:opacity-30 transition-colors cursor-pointer min-h-[44px]"
          >
            <ChevronLeft className="w-4 h-4" />
            Previous
          </button>

          <div className="flex items-center gap-1.5">
            {GUIDE_STEPS.map((_, idx) => (
              <span
                key={idx}
                className={`h-1.5 rounded-full transition-all ${
                  idx === currentStep ? 'w-6 bg-pink-500' : 'w-1.5 bg-pink-200'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={handleNext}
            className="inline-flex items-center gap-1 px-6 py-2.5 text-xs font-semibold text-white bg-pink-500 hover:bg-pink-600 rounded-xl transition-colors cursor-pointer min-h-[44px] shadow-sm"
          >
            {isLast ? "Let's Ship!" : 'Next'}
            {!isLast && <ChevronRight className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
};

import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  ArrowDown,
  ArrowRight,
  CalendarDays,
  Check,
  Clock,
  Coins,
  Pin,
  Sparkles,
  StickyNote,
  TrendingUp,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { ChangeLogModal } from './ChangeLogModal';

interface LandingPageProps {
  signingIn: boolean;
  authError: string;
  onGoogleSignIn: () => void;
  isAuthenticated?: boolean;
  intendedPath?: string;
  onOpenWorkspace?: () => void;
  onNavigate?: (to: string) => void;
}

type PreviewViewTab = 'table' | 'calendar' | 'velocity';
type PreviewCurrency = 'INR' | 'USD' | 'EUR';
type PreviewStack = 'fullstack' | 'ai' | 'systems';

const FEE_SPLIT_PREVIEW: Record<
  PreviewCurrency,
  { total: string; share: string; settled: string }
> = {
  INR: { total: '₹1,200', share: '₹300 / member', settled: '3 of 4 paid' },
  USD: { total: '$48', share: '$12 / member', settled: '3 of 4 paid' },
  EUR: { total: '€40', share: '€10 / member', settled: '3 of 4 paid' },
};

const SKILL_MATCH_PREVIEW: Record<
  PreviewStack,
  { title: string; source: string; fit: string; note: string }
> = {
  fullstack: {
    title: 'BuildWithAI Product Sprint',
    source: 'Devpost · 4d left',
    fit: '95% match',
    note: 'Matches React, TypeScript & real-time UI',
  },
  ai: {
    title: 'Multimodal Agents Hackathon',
    source: 'Devpost · 2d left',
    fit: '97% match',
    note: 'Matches Python, Gemini API & agents',
  },
  systems: {
    title: 'Cloud Native Infra Challenge',
    source: 'Unstop · 6d left',
    fit: '93% match',
    note: 'Matches Go, containers & SQL',
  },
};

export const LandingPage: React.FC<LandingPageProps> = ({
  signingIn,
  authError,
  onGoogleSignIn,
  isAuthenticated = false,
  intendedPath = '',
  onOpenWorkspace,
  onNavigate,
}) => {
  const [previewTab, setPreviewTab] = useState<PreviewViewTab>('table');
  const [previewCurrency, setPreviewCurrency] = useState<PreviewCurrency>('INR');
  const [previewStack, setPreviewStack] = useState<PreviewStack>('fullstack');
  const [isDocsOpen, setIsDocsOpen] = useState(false);
  const [logoFlown, setLogoFlown] = useState(() => {
    if (typeof window === 'undefined') return true;
    return sessionStorage.getItem('crewtrack_logo_flown') === 'true';
  });

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setLogoFlown(true);
      return;
    }
    if (!logoFlown) {
      const timer = setTimeout(() => {
        setLogoFlown(true);
        sessionStorage.setItem('crewtrack_logo_flown', 'true');
      }, 950);
      return () => clearTimeout(timer);
    }
  }, [logoFlown]);

  const handleLinkClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    path: string,
    sectionId?: string,
  ) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (onNavigate) {
      onNavigate(sectionId ? `${path}#${sectionId}` : path);
      return;
    }
    if (sectionId) {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handlePrimaryAction = () => {
    if (isAuthenticated && onOpenWorkspace) {
      onOpenWorkspace();
    } else {
      onGoogleSignIn();
    }
  };

  const feePreview = FEE_SPLIT_PREVIEW[previewCurrency];
  const stackPreview = SKILL_MATCH_PREVIEW[previewStack];

  return (
    <div className="min-h-screen bg-[#F5F5F4] text-stone-900 flex flex-col">
      {/* Top Navigation Bar (Strict 3-Zone Contract) */}
      <header className="sticky top-0 z-30 bg-[#F5F5F4]/90 backdrop-blur-md border-b border-stone-200/70">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-3.5 flex items-center justify-between gap-8">
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, '/', 'top')}
            className="whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900 rounded-lg"
          >
            <BrandLogo size="md" />
          </a>

          <nav
            aria-label="Landing navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-stone-600"
          >
            <a
              href="/features"
              onClick={(e) => handleLinkClick(e, '/features', 'features')}
              className="hover:text-stone-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="/workflow"
              onClick={(e) => handleLinkClick(e, '/workflow', 'workflow')}
              className="hover:text-stone-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Workflow
            </a>
            <a
              href="/#ai-match"
              onClick={(e) => handleLinkClick(e, '/', 'ai-match')}
              className="hover:text-stone-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Skill Match
            </a>
            <a
              href="/team-ledger"
              onClick={(e) => handleLinkClick(e, '/team-ledger', 'workspace')}
              className="hover:text-stone-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Team Ledger
            </a>
            <button
              type="button"
              onClick={() => setIsDocsOpen(true)}
              className="hover:text-stone-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 bg-transparent border-none cursor-pointer p-0 text-sm font-medium text-stone-600"
            >
              ChangeLog &amp; Docs
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handlePrimaryAction}
              disabled={signingIn}
              className="px-4 py-2 text-sm font-medium text-stone-900 bg-white border border-stone-200 rounded-xl hover:bg-stone-50 hover:border-stone-300 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900"
            >
              {isAuthenticated ? 'Open Workspace' : signingIn ? 'Signing in...' : 'Sign in'}
            </button>
          </div>
        </div>
      </header>

      <main
        id="top"
        className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-20 sm:space-y-24"
      >
        {/* Hero Stage: Dot-Grid Canvas + Minimal Focal Stack + Tactile Corner Vignettes */}
        <section
          aria-labelledby="hero-heading"
          className="relative rounded-3xl border border-stone-200/90 bg-white overflow-hidden px-6 sm:px-10 py-16 sm:py-24 lg:py-28 min-h-[520px] lg:min-h-[620px] flex items-center justify-center shadow-xs"
          style={{
            backgroundImage: 'radial-gradient(#d6d3d1 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
        >
          {/* Crisp radial clarity over dot grid + whisper-soft warm coral ambient glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.97)_0%,rgba(255,255,255,0.78)_48%,rgba(255,255,255,0.18)_100%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[520px] h-[220px] rounded-full bg-[#F25C2A]/[0.07] blur-3xl"
          />

          {/* Top-Left Vignette: Pinned Quick Note + Checkmark Tile */}
          <div
            aria-hidden="true"
            className="hidden xl:block absolute top-10 left-10 w-56 -rotate-6 select-none pointer-events-none"
          >
            <div className="relative bg-[#FEF3C7] border border-amber-200/90 rounded-sm p-4 shadow-md">
              <span className="w-3 h-3 rounded-full bg-[#F25C2A] border-2 border-white shadow-xs absolute -top-1.5 left-1/2 -translate-x-1/2" />
              <p className="text-xs leading-relaxed text-stone-800 font-medium">
                Keep track of hackathon deadlines, meeting minutes, and fee splits in one shared
                workspace.
              </p>
            </div>
            <div className="relative -mt-4 ml-4 w-12 h-12 rounded-xl bg-white border border-stone-200 shadow-lg flex items-center justify-center rotate-6">
              <span className="w-7 h-7 rounded-lg bg-[#F25C2A] text-white flex items-center justify-center">
                <Check className="w-4 h-4 stroke-[2.5]" />
              </span>
            </div>
          </div>

          {/* Top-Right Vignette: Clock Tile + Deadlines Card */}
          <div
            aria-hidden="true"
            className="hidden xl:block absolute top-10 right-10 w-60 rotate-6 select-none pointer-events-none"
          >
            <div className="relative bg-white border border-stone-200/90 rounded-2xl p-4 shadow-md">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-semibold text-stone-900">Deadlines</span>
                <span className="text-xs font-mono text-[#F25C2A] font-medium">2d left</span>
              </div>
              <div className="rounded-xl bg-stone-50 p-3 space-y-1.5">
                <p className="text-xs font-semibold text-stone-900">Round 1 Pitch Due</p>
                <p className="text-xs text-stone-500">Demo video &amp; repo link</p>
                <div className="pt-1 flex items-center justify-between text-xs font-mono tabular-nums">
                  <span className="text-stone-500">Closes</span>
                  <span className="text-[#F25C2A] font-semibold">18:00 - 23:59</span>
                </div>
              </div>
            </div>
            <div className="absolute -left-7 top-10 w-12 h-12 rounded-xl bg-white border border-stone-200 shadow-lg flex items-center justify-center -rotate-12">
              <svg viewBox="0 0 36 36" className="w-8 h-8">
                <circle cx="18" cy="18" r="14" fill="#F5F5F4" stroke="#1C1917" strokeWidth="2" />
                <line
                  x1="18"
                  y1="18"
                  x2="18"
                  y2="10"
                  stroke="#1C1917"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <line
                  x1="18"
                  y1="18"
                  x2="24"
                  y2="21"
                  stroke="#F25C2A"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <circle cx="18" cy="18" r="1.5" fill="#1C1917" />
              </svg>
            </div>
          </div>

          {/* Bottom-Left Vignette: Active Opportunities Pipeline Card */}
          <div
            aria-hidden="true"
            className="hidden xl:block absolute bottom-6 left-10 w-60 -rotate-3 select-none pointer-events-none"
          >
            <div className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-md space-y-3">
              <p className="text-xs font-semibold text-stone-900">Active Opportunities</p>
              <div className="rounded-xl bg-stone-50 p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-2 font-medium text-stone-800 truncate">
                    <span className="w-4 h-4 rounded-xs bg-[#F25C2A] text-white text-[11px] font-mono font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <span className="truncate">BuildWithAI Sprint</span>
                  </span>
                  <span className="text-xs font-mono tabular-nums text-stone-500">80%</span>
                </div>
                <div className="h-1.5 w-full bg-stone-200 rounded-full overflow-hidden">
                  <div className="h-full w-4/5 bg-[#F25C2A] rounded-full" />
                </div>
              </div>
              <div className="rounded-xl bg-stone-50 p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-2 font-medium text-stone-800 truncate">
                    <span className="w-4 h-4 rounded-xs bg-emerald-600 text-white text-[11px] font-mono font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <span className="truncate">Systems SWE Intern</span>
                  </span>
                  <span className="text-xs font-mono tabular-nums text-emerald-700">100%</span>
                </div>
                <div className="h-1.5 w-full bg-stone-200 rounded-full overflow-hidden">
                  <div className="h-full w-full bg-emerald-600 rounded-full" />
                </div>
              </div>
            </div>
          </div>

          {/* Bottom-Right Vignette: Platforms & Feeds Card */}
          <div
            aria-hidden="true"
            className="hidden xl:block absolute bottom-6 right-10 w-60 rotate-3 select-none pointer-events-none"
          >
            <div className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-md space-y-3">
              <p className="text-xs font-semibold text-stone-900">Platforms &amp; Feeds</p>
              <div className="flex items-center justify-center gap-2.5 pt-1 pb-2">
                <div className="w-15 h-15 rounded-xl bg-white border border-stone-200 shadow-sm flex flex-col items-center justify-center -rotate-6">
                  <span className="w-6 h-6 rounded-md bg-[#1C4980] text-white text-[11px] font-bold flex items-center justify-center">
                    U
                  </span>
                  <span className="text-[10px] font-medium text-stone-600 mt-1">Unstop</span>
                </div>
                <div className="w-15 h-15 rounded-xl bg-white border border-stone-200 shadow-sm flex flex-col items-center justify-center z-10 -translate-y-1">
                  <span className="w-6 h-6 rounded-md bg-[#003E54] text-white text-[11px] font-bold flex items-center justify-center">
                    D
                  </span>
                  <span className="text-[10px] font-medium text-stone-600 mt-1">Devpost</span>
                </div>
                <div className="w-15 h-15 rounded-xl bg-white border border-stone-200 shadow-sm flex flex-col items-center justify-center rotate-6">
                  <span className="w-6 h-6 rounded-md bg-[#F25C2A] text-white flex items-center justify-center">
                    <CalendarDays className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-[10px] font-medium text-stone-600 mt-1">.ICS</span>
                </div>
              </div>
            </div>
          </div>

          {/* Flying Logo Animation Overlay (Plays once on initial load) */}
          {!logoFlown && (
            <motion.div
              initial={{
                position: 'fixed',
                top: '24px',
                left: '36px',
                width: '32px',
                height: '32px',
                borderRadius: '12px',
                scale: 0.85,
                rotate: -12,
                zIndex: 60,
                opacity: 1,
              }}
              animate={{
                top: '215px',
                left: 'calc(50% - 32px)',
                width: '64px',
                height: '64px',
                borderRadius: '16px',
                scale: 1,
                rotate: 0,
                opacity: [1, 1, 1, 0.95],
              }}
              transition={{
                duration: 0.85,
                ease: [0.16, 1, 0.3, 1],
              }}
              className="relative overflow-hidden bg-white border border-stone-200/80 shadow-xl pointer-events-none flex items-center justify-center"
            >
              <img
                src="/assets/aistudio/CrewTrack_One_Brand_Presentation_6c20d651.png"
                alt="CrewTrack One"
                referrerPolicy="no-referrer"
                className="w-[471%] h-[314%] max-w-none absolute -left-[351%] -top-[98.5%] select-none pointer-events-none"
              />
            </motion.div>
          )}

          {/* Center Hero Focal Stack */}
          <div className="relative z-10 max-w-xl mx-auto text-center space-y-6">
            <div className="flex justify-center">
              {logoFlown ? (
                <motion.div
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.3 }}
                >
                  <BrandLogo
                    variant="icon"
                    size="xl"
                    className="drop-shadow-md transition-transform duration-200 hover:scale-[1.03]"
                  />
                </motion.div>
              ) : (
                <div className="w-16 h-16 rounded-2xl opacity-0" />
              )}
            </div>

            <motion.div
              initial={logoFlown ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: logoFlown ? 0 : 0.65, duration: 0.6, ease: 'easeOut' }}
              className="space-y-6"
            >
              <h1
                id="hero-heading"
                className="text-4xl sm:text-5xl lg:text-[3.5rem] font-bold tracking-tight leading-[1.06] text-balance"
              >
                <span className="block text-stone-900">Think, plan, and track</span>
                <span className="block text-stone-400">all in one place</span>
              </h1>

              <p className="text-base sm:text-lg text-stone-600 max-w-md mx-auto leading-relaxed">
                Track. Participate. Grow. Manage team hackathons, internships, fee splits, and meeting
                notes inside one calm workspace.
              </p>

              {intendedPath && !isAuthenticated && (
                <p className="text-xs font-medium text-[#F25C2A]">
                  Sign in with Google to continue to <span className="font-mono">{intendedPath}</span>
                </p>
              )}

              <div className="pt-1 flex flex-col items-center gap-3">
                <div className="flex flex-wrap items-center justify-center gap-4">
                  <button
                    type="button"
                    onClick={handlePrimaryAction}
                    disabled={signingIn}
                    className="inline-flex items-center justify-center gap-2.5 px-6 py-3 text-sm font-semibold text-white bg-[#F25C2A] hover:bg-[#e05222] rounded-xl shadow-sm disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[46px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900"
                  >
                    {!isAuthenticated && (
                      <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="currentColor"
                          d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                        />
                      </svg>
                    )}
                    {isAuthenticated
                      ? 'Go to Dashboard'
                      : signingIn
                        ? 'Connecting Google Account...'
                        : 'Continue with Google'}
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <a
                    href="/features"
                    onClick={(e) => handleLinkClick(e, '/features', 'features')}
                    className="inline-flex items-center gap-1.5 px-2 py-2 text-sm font-medium text-stone-600 hover:text-stone-900 transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
                  >
                    See how it works
                    <ArrowDown className="w-3.5 h-3.5" />
                  </a>
                </div>

                <p className="text-xs text-stone-500">
                  Real-time Firestore sync · Invite teammates with one code
                </p>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="max-w-md mx-auto p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700"
                >
                  {authError}
                </div>
              )}
            </motion.div>
          </div>
        </section>

        {/* Section 1: Minimal Interactive Capabilities Bento */}
        <section id="features" className="space-y-8">
          <div className="max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-stone-900 text-balance">
              01. Built for student squads and hackathon crews
            </h2>
            <p className="text-sm sm:text-base text-stone-600 mt-2 leading-relaxed">
              Replace scattered chat links and spreadsheets with one shared opportunity ledger from
              registration to demo day.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Bento 1 (7 cols): Scheduling Views + Velocity */}
            <article className="lg:col-span-7 bg-white border border-stone-200/80 rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#F25C2A]">
                    <CalendarDays className="w-4 h-4" />
                    <span>Deadlines &amp; Views</span>
                  </div>

                  <div
                    role="tablist"
                    aria-label="Preview scheduling views"
                    className="inline-flex items-center gap-1 p-1 bg-stone-100 rounded-xl"
                  >
                    {(
                      [
                        { id: 'table', label: 'Table' },
                        { id: 'calendar', label: 'Calendar' },
                        { id: 'velocity', label: 'Velocity' },
                      ] as Array<{ id: PreviewViewTab; label: string }>
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={previewTab === tab.id}
                        onClick={() => setPreviewTab(tab.id)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                          previewTab === tab.id
                            ? 'bg-white text-stone-900 shadow-xs'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-lg font-semibold text-stone-900">
                    Table, card, and calendar views with urgent quick sort
                  </h3>
                  <p className="text-sm text-stone-600 leading-relaxed">
                    Surface deadlines closing within 7 days, inspect 30-day team velocity, and export
                    events straight to .ICS calendars.
                  </p>
                </div>

                {/* Single Clean Focal Visual */}
                <div className="rounded-xl bg-stone-50/90 px-4 py-3.5">
                  {previewTab === 'table' ? (
                    <div className="divide-y divide-stone-200/70">
                      <div className="pb-2 flex items-center justify-between gap-3 text-xs">
                        <span className="font-medium text-stone-900 truncate">
                          Smart India Hackathon
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[#F25C2A] font-semibold shrink-0">
                          <Clock className="w-3.5 h-3.5" />
                          2d left
                        </span>
                      </div>
                      <div className="pt-2 flex items-center justify-between gap-3 text-xs">
                        <span className="font-medium text-stone-700 truncate">
                          Google STEP Internship
                        </span>
                        <span className="font-mono tabular-nums text-stone-500 shrink-0">
                          5d left
                        </span>
                      </div>
                    </div>
                  ) : previewTab === 'calendar' ? (
                    <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-mono tabular-nums">
                      {[
                        { day: '02', state: 'idle' },
                        { day: '03', state: 'urgent' },
                        { day: '04', state: 'idle' },
                        { day: '05', state: 'urgent' },
                        { day: '06', state: 'idle' },
                        { day: '07', state: 'idle' },
                        { day: '08', state: 'active' },
                      ].map((cell) => (
                        <div
                          key={cell.day}
                          className={`py-2 rounded-lg font-medium ${
                            cell.state === 'urgent'
                              ? 'bg-[#F25C2A] text-white'
                              : cell.state === 'active'
                                ? 'bg-stone-900 text-white'
                                : 'bg-white text-stone-600'
                          }`}
                        >
                          {cell.day}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex items-end justify-between gap-4">
                      <div className="flex items-end gap-1.5 h-11 flex-1">
                        {[25, 40, 32, 58, 48, 74, 66, 92, 80, 100].map((pct, idx) => (
                          <div
                            key={idx}
                            className="flex-1 rounded-t-xs"
                            style={{
                              height: `${pct}%`,
                              backgroundColor: idx >= 7 ? '#F25C2A' : '#1C1917',
                              opacity: idx >= 7 ? 1 : 0.16 + idx * 0.08,
                            }}
                          />
                        ))}
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-stone-700 shrink-0">
                        <TrendingUp className="w-3.5 h-3.5 text-[#F25C2A]" />
                        30d velocity
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-stone-100 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500 font-mono tabular-nums">
                <span>Table + Cards + Calendar</span>
                <span aria-hidden="true">·</span>
                <span>Browser deadline alerts</span>
              </div>
            </article>

            {/* Bento 2 (5 cols): Fee Ledger */}
            <article className="lg:col-span-5 bg-white border border-stone-200/80 rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-medium text-emerald-700">
                    <Coins className="w-4 h-4" />
                    <span>Fee Ledger</span>
                  </div>

                  <div
                    role="tablist"
                    aria-label="Preview fee split currency"
                    className="inline-flex items-center gap-1 p-1 bg-stone-100 rounded-xl"
                  >
                    {(['INR', 'USD', 'EUR'] as PreviewCurrency[]).map((cur) => (
                      <button
                        key={cur}
                        type="button"
                        role="tab"
                        aria-selected={previewCurrency === cur}
                        onClick={() => setPreviewCurrency(cur)}
                        className={`px-2.5 py-1 text-xs font-mono font-medium rounded-lg transition-colors cursor-pointer ${
                          previewCurrency === cur
                            ? 'bg-white text-stone-900 shadow-xs'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        {cur}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-lg font-semibold text-stone-900">
                    Split registration fees without awkward follow-ups
                  </h3>
                  <p className="text-sm text-stone-600 leading-relaxed">
                    Rebalance team or per-member fees across 5 currencies and mark each teammate Paid,
                    Pending, or Waived.
                  </p>
                </div>

                <div className="rounded-xl bg-stone-50/90 px-4 py-3.5 flex items-baseline justify-between gap-3">
                  <div>
                    <p className="text-xl font-bold font-mono tabular-nums text-stone-900">
                      {feePreview.total}
                    </p>
                    <p className="text-xs font-mono tabular-nums text-stone-500 mt-0.5">
                      {feePreview.share}
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums font-medium text-emerald-700">
                    {feePreview.settled}
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-stone-100 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500 font-mono tabular-nums">
                <span>5 currencies</span>
                <span aria-hidden="true">·</span>
                <span>Automatic member splits</span>
              </div>
            </article>

            {/* Bento 3 (5 cols): AI Skill Match */}
            <article
              id="ai-match"
              className="lg:col-span-5 bg-white border border-stone-200/80 rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#F25C2A]">
                    <Sparkles className="w-4 h-4" />
                    <span>AI Skill Match</span>
                  </div>

                  <div
                    role="tablist"
                    aria-label="Preview skill stacks"
                    className="inline-flex items-center gap-1 p-1 bg-stone-100 rounded-xl"
                  >
                    {(
                      [
                        { id: 'fullstack', label: 'Web' },
                        { id: 'ai', label: 'AI/ML' },
                        { id: 'systems', label: 'Cloud' },
                      ] as Array<{ id: PreviewStack; label: string }>
                    ).map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        role="tab"
                        aria-selected={previewStack === s.id}
                        onClick={() => setPreviewStack(s.id)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                          previewStack === s.id
                            ? 'bg-white text-stone-900 shadow-xs'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-lg font-semibold text-stone-900">
                    Discover hackathons &amp; internships matched to your stack
                  </h3>
                  <p className="text-sm text-stone-600 leading-relaxed">
                    Scan live Unstop, Devpost, and web search listings against your skills and
                    import top picks in one click.
                  </p>
                </div>

                <div className="rounded-xl bg-stone-50/90 px-4 py-3.5 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-stone-900 truncate">
                      {stackPreview.title}
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-[#F25C2A] shrink-0">
                      {stackPreview.fit}
                    </span>
                  </div>
                  <p className="text-xs text-stone-500">
                    {stackPreview.source} · {stackPreview.note}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-stone-100 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500 font-mono tabular-nums">
                <span>Skill-based scoring</span>
                <span aria-hidden="true">·</span>
                <span>1-click workspace import</span>
              </div>
            </article>

            {/* Bento 4 (7 cols): Quick Notes, Resources & Activity */}
            <article
              id="workspace"
              className="lg:col-span-7 bg-white border border-stone-200/80 rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6"
            >
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-xs font-medium text-stone-700">
                  <StickyNote className="w-4 h-4" />
                  <span>Notes, Resources &amp; Activity</span>
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-lg font-semibold text-stone-900">
                    Shared meeting minutes, starter repos, and live team feed
                  </h3>
                  <p className="text-sm text-stone-600 leading-relaxed">
                    Capture Quick Notes right on the dashboard, save pitch decks in Resources, and
                    keep everyone aligned with the chronological Activity Feed.
                  </p>
                </div>

                <div className="rounded-xl bg-stone-50/90 border border-stone-200/70 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-900">
                      <Pin className="w-3.5 h-3.5 text-[#F25C2A]" />
                      Sprint Sync Minutes
                    </p>
                    <p className="text-xs text-stone-600">
                      Aarav owns API integration · Diya records 3-min demo before 8 PM
                    </p>
                  </div>
                  <span className="text-xs font-mono text-stone-500 shrink-0">Pinned</span>
                </div>
              </div>

              <div className="pt-3 border-t border-stone-100 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500 font-mono tabular-nums">
                <span>Pinned meeting notes</span>
                <span aria-hidden="true">·</span>
                <span>Shared repo links</span>
                <span aria-hidden="true">·</span>
                <span>Audit activity stream</span>
              </div>
            </article>
          </div>
        </section>

        {/* Section 2: Clean 3-Step Workflow Strip */}
        <section
          id="workflow"
          className="bg-white border border-stone-200/80 rounded-3xl p-6 sm:p-9 space-y-8"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-stone-900">
                02. From invite code to submission day in three steps
              </h2>
              <p className="text-sm text-stone-600 mt-1">
                Every squad workspace stays synchronized in real time across desktop and mobile.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-stone-500 shrink-0">
              Up to 50 teammates / team
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-6 border-t border-stone-100">
            <div className="space-y-2">
              <p className="text-xs font-mono tabular-nums text-[#F25C2A] font-semibold">01</p>
              <h3 className="text-sm font-semibold text-stone-900">Create or join a team</h3>
              <p className="text-sm text-stone-600 leading-relaxed">
                Sign in with Google, pick your default currency, and share one CREW- invite code
                with your squad.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-mono tabular-nums text-[#F25C2A] font-semibold">02</p>
              <h3 className="text-sm font-semibold text-stone-900">Import or match events</h3>
              <p className="text-sm text-stone-600 leading-relaxed">
                Paste a link or screenshot to auto-fill details, pull from Unstop/Devpost, or run AI
                Skill Match.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-mono tabular-nums text-[#F25C2A] font-semibold">03</p>
              <h3 className="text-sm font-semibold text-stone-900">Ship before deadlines</h3>
              <p className="text-sm text-stone-600 leading-relaxed">
                Assign teammate roles, settle entry fees, capture meeting minutes, and monitor
                upcoming close dates.
              </p>
            </div>
          </div>
        </section>

        {/* Section 3: Closing Conversion Banner */}
        <section
          className="relative overflow-hidden bg-stone-900 text-white rounded-3xl px-6 sm:px-10 py-10 sm:py-12 flex flex-col md:flex-row md:items-center justify-between gap-6"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.12) 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
        >
          <div className="flex items-start gap-4 max-w-xl">
            <BrandLogo variant="icon" size="lg" darkSurface className="hidden sm:inline-flex shrink-0 mt-0.5" />
            <div className="space-y-2">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-balance">
                Ready to run your team&apos;s season in CrewTrack One?
              </h2>
              <p className="text-sm text-stone-300 leading-relaxed">
                Launch your shared workspace in seconds with Google sign-in and invite your squad.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handlePrimaryAction}
            disabled={signingIn}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#F25C2A] hover:bg-[#e05222] rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[46px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            {isAuthenticated
              ? 'Open Dashboard'
              : signingIn
                ? 'Connecting...'
                : 'Open CrewTrack One'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </section>

        {/* Section 4: Minimal Documentation & ChangeLog Modal Trigger */}
        <section id="docs" className="bg-white border border-stone-200/80 rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-xl">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#c94418]">
              <Sparkles className="w-3.5 h-3.5 text-[#F25C2A]" />
              Documentation &amp; Release History
            </span>
            <h2 className="text-xl font-bold tracking-tight text-stone-900">
              Interactive Page-Flip Docs &amp; ChangeLog (From Day 1 Plan)
            </h2>
            <p className="text-sm text-stone-600 leading-relaxed">
              Keep the landing page clean. Open our interactive Kokonut UI page-flip reader and complete chronological release log in a dedicated view.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsDocsOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-stone-900 hover:bg-stone-800 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[44px]"
          >
            Open Docs &amp; ChangeLog
            <ArrowRight className="w-4 h-4" />
          </button>
        </section>

        {/* ChangeLog & Page-Flip Modal */}
        <ChangeLogModal isOpen={isDocsOpen} onClose={() => setIsDocsOpen(false)} />
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-stone-200/80 mt-16">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone-500">
          <div className="flex items-center gap-3">
            <BrandLogo size="sm" />
            <span className="hidden sm:inline text-stone-300" aria-hidden="true">
              ·
            </span>
            <span className="hidden sm:inline">Track. Participate. Grow.</span>
          </div>

          <div className="flex items-center gap-6">
            <a
              href="/features"
              onClick={(e) => handleLinkClick(e, '/features', 'features')}
              className="hover:text-stone-900 transition-colors"
            >
              Features
            </a>
            <a
              href="/workflow"
              onClick={(e) => handleLinkClick(e, '/workflow', 'workflow')}
              className="hover:text-stone-900 transition-colors"
            >
              Workflow
            </a>
            <a
              href="/#ai-match"
              onClick={(e) => handleLinkClick(e, '/', 'ai-match')}
              className="hover:text-stone-900 transition-colors"
            >
              Skill Match
            </a>
            <a
              href="/#docs"
              onClick={(e) => handleLinkClick(e, '/', 'docs')}
              className="hover:text-stone-900 transition-colors"
            >
              Docs &amp; ChangeLog
            </a>
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="hover:text-stone-900 transition-colors cursor-pointer"
            >
              {isAuthenticated ? 'Workspace' : 'Sign in'}
            </button>
          </div>
          <span>&copy; {new Date().getFullYear()} CrewTrack One</span>
        </div>
      </footer>
    </div>
  );
};

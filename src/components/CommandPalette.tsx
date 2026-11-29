import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpenText,
  CalendarDays,
  Coins,
  Download,
  FolderGit2,
  History,
  Home,
  LayoutGrid,
  Plus,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { getDeadlineInfo } from '../lib/opportunityUtils';
import { STATUS_LABELS, type Opportunity, type SidebarTab } from '../types/tracker';

interface CommandPaletteProps {
  isOpen: boolean;
  opportunities: Opportunity[];
  onClose: () => void;
  onSelectTab: (tab: SidebarTab) => void;
  onSelectOpp: (opp: Opportunity) => void;
  onAddOpportunity: () => void;
  onImportOpportunities: () => void;
}

interface PaletteItem {
  id: string;
  group: 'Quick Actions' | 'Go To' | 'Opportunities';
  label: string;
  subtitle?: string;
  accent?: boolean;
  icon: React.ReactNode;
  onTrigger: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  opportunities,
  onClose,
  onSelectTab,
  onSelectOpp,
  onAddOpportunity,
  onImportOpportunities,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setActiveIndex(0);
    const id = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(id);
  }, [isOpen]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();

    const quickActions: PaletteItem[] = [
      {
        id: 'action-add-opp',
        group: 'Quick Actions',
        label: 'Add Opportunity',
        subtitle: 'Log a new hackathon or internship',
        accent: true,
        icon: <Plus className="w-4 h-4" />,
        onTrigger: () => {
          onClose();
          onAddOpportunity();
        },
      },
      {
        id: 'action-import',
        group: 'Quick Actions',
        label: 'Import from Unstop / Devpost',
        subtitle: 'Pull live listings into your workspace',
        icon: <Download className="w-4 h-4" />,
        onTrigger: () => {
          onClose();
          onImportOpportunities();
        },
      },
    ];

    const navTargets: PaletteItem[] = [
      {
        id: 'nav-dashboard',
        group: 'Go To',
        label: 'Overview',
        subtitle: 'Team metrics, timeline, notes & activity',
        icon: <Home className="w-4 h-4" />,
        onTrigger: () => {
          onClose();
          onSelectTab('dashboard');
        },
      },
      {
        id: 'nav-overview',
        group: 'Go To',
        label: 'Opportunities',
        subtitle: 'All joined hackathons & internships',
        icon: <LayoutGrid className="w-4 h-4" />,
        onTrigger: () => {
          onClose();
          onSelectTab('overview');
        },
      },
      {
        id: 'nav-matches',
        group: 'Go To',
        label: 'AI Skill Match',
        subtitle: 'Discover events matching your stack',
        icon: <Sparkles className="w-4 h-4 text-[#F25C2A]" />,
        onTrigger: () => {
          onClose();
          onSelectTab('matches');
        },
      },
      {
        id: 'nav-payments',
        group: 'Go To',
        label: 'Payments Monitor',
        subtitle: 'Split entry fees & track settlements',
        icon: <Coins className="w-4 h-4" />,
        onTrigger: () => {
          onClose();
          onSelectTab('payments');
        },
      },
      {
        id: 'nav-resources',
        group: 'Go To',
        label: 'Resources',
        subtitle: 'Shared starter repos, decks & links',
        icon: <FolderGit2 className="w-4 h-4" />,
        onTrigger: () => {
          onClose();
          onSelectTab('resources');
        },
      },
      {
        id: 'nav-logbook',
        group: 'Go To',
        label: 'Development Logbook',
        subtitle: 'Day-by-day engineering history',
        icon: <BookOpenText className="w-4 h-4" />,
        onTrigger: () => {
          onClose();
          onSelectTab('logbook');
        },
      },
      {
        id: 'nav-team',
        group: 'Go To',
        label: 'Team & Roster',
        subtitle: 'Members, specialties & invite code',
        icon: <Users className="w-4 h-4" />,
        onTrigger: () => {
          onClose();
          onSelectTab('team');
        },
      },
      {
        id: 'nav-changelog',
        group: 'Go To',
        label: 'ChangeLogs & Docs',
        subtitle: 'Interactive guide & release Version History',
        icon: <History className="w-4 h-4" />,
        onTrigger: () => {
          onClose();
          onSelectTab('changelog');
        },
      },
    ];

    const oppItems: PaletteItem[] = opportunities
      .filter((o) => o.status !== 'archived')
      .slice(0, q ? 30 : 5)
      .map((opp) => {
        const deadline = getDeadlineInfo(opp.lastDate);
        return {
          id: `opp-${opp.id}`,
          group: 'Opportunities',
          label: opp.title,
          subtitle: [
            opp.organizer || 'Organizer TBD',
            STATUS_LABELS[opp.status],
            deadline.label,
          ].join(' · '),
          icon: <CalendarDays className="w-4 h-4" />,
          onTrigger: () => {
            onClose();
            onSelectOpp(opp);
          },
        };
      });

    const all = [...quickActions, ...navTargets, ...oppItems];
    if (!q) return all;

    return all.filter((item) => {
      const hay = `${item.label} ${item.subtitle || ''} ${item.group}`.toLowerCase();
      return hay.includes(q);
    });
  }, [query, opportunities, onClose, onSelectTab, onSelectOpp, onAddOpportunity, onImportOpportunities]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, items.length]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (items.length === 0 ? 0 : (prev + 1) % items.length));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          items.length === 0 ? 0 : (prev - 1 + items.length) % items.length,
        );
      } else if (e.key === 'Enter' && items[activeIndex]) {
        e.preventDefault();
        items[activeIndex].onTrigger();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, items, activeIndex, onClose]);

  if (!isOpen) return null;

  const groups: Array<'Quick Actions' | 'Go To' | 'Opportunities'> = [
    'Quick Actions',
    'Go To',
    'Opportunities',
  ];

  let flatCounter = -1;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4">
      <div
        className="fixed inset-0 bg-stone-900/35 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick search and commands"
        className="relative z-10 w-full max-w-xl bg-white border border-stone-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[75vh]"
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-stone-200/80">
          <Search className="w-4 h-4 text-stone-400 shrink-0" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search opportunities, jump to a view, or run an action..."
            className="flex-1 text-sm text-stone-900 placeholder:text-stone-400 bg-transparent focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center text-stone-400 hover:text-stone-900 rounded-lg hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto py-2 px-2 space-y-3">
          {items.length === 0 ? (
            <div className="py-12 text-center text-sm text-stone-500">
              No matching commands or opportunities.
            </div>
          ) : (
            groups.map((group) => {
              const groupItems = items.filter((i) => i.group === group);
              if (groupItems.length === 0) return null;

              return (
                <div key={group} className="space-y-1">
                  <p className="px-3 pt-1 text-[11px] font-semibold text-stone-500">
                    {group}
                  </p>
                  {groupItems.map((item) => {
                    flatCounter += 1;
                    const idx = flatCounter;
                    const active = idx === activeIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={item.onTrigger}
                        className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer min-h-[44px] ${
                          active
                            ? 'bg-stone-100 text-stone-900'
                            : 'text-stone-700 hover:bg-stone-50'
                        }`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                              item.accent
                                ? 'bg-[#F25C2A] text-white'
                                : 'bg-stone-100 text-stone-700'
                            }`}
                          >
                            {item.icon}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-sm font-medium text-stone-900 truncate">
                              {item.label}
                            </span>
                            {item.subtitle && (
                              <span className="block text-xs text-stone-500 truncate">
                                {item.subtitle}
                              </span>
                            )}
                          </span>
                        </span>
                        <ArrowRight
                          className={`w-3.5 h-3.5 shrink-0 transition-opacity ${
                            active ? 'text-stone-700 opacity-100' : 'opacity-0'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>

        <footer className="px-4 py-2.5 border-t border-stone-200/80 bg-stone-50/70 flex items-center justify-between text-[11px] text-stone-500 font-mono">
          <span>↑↓ Navigate · Enter Open</span>
          <span>Esc Close</span>
        </footer>
      </div>
    </div>
  );
};

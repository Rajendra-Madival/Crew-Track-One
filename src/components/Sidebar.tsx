import React from 'react';
import type { User } from 'firebase/auth';
import {
  Briefcase,
  Clock,
  Coins,
  FolderGit2,
  Home,
  LayoutGrid,
  LogOut,
  PlusCircle,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { TAB_TO_PATH } from '../lib/router';
import type { SidebarTab, TeamWorkspace } from '../types/tracker';
import { BrandLogo } from './BrandLogo';

interface SidebarProps {
  activeTab: SidebarTab;
  onSelectTab: (tab: SidebarTab) => void;
  activeTeam: TeamWorkspace;
  teams: TeamWorkspace[];
  onSwitchTeam: (teamId: string) => void;
  onOpenCreateOrJoin: () => void;
  counts: {
    all: number;
    hackathons: number;
    internships: number;
    urgent: number;
    pendingPayments: number;
    resources: number;
    members: number;
  };
  user: User;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  activeTeam,
  teams,
  onSwitchTeam,
  onOpenCreateOrJoin,
  counts,
  user,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}) => {
  const navItems: Array<{
    id: SidebarTab;
    label: string;
    count?: number;
    icon: React.ReactNode;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <Home className="w-4 h-4 shrink-0" /> },
    {
      id: 'overview',
      label: 'All Joined',
      count: counts.all,
      icon: <LayoutGrid className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'hackathons',
      label: 'Hackathons',
      count: counts.hackathons,
      icon: <Trophy className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'internships',
      label: 'Internships',
      count: counts.internships,
      icon: <Briefcase className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'payments',
      label: 'Payments',
      count: counts.pendingPayments,
      icon: <Coins className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'urgent',
      label: 'Urgent Deadlines',
      count: counts.urgent,
      icon: <Clock className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'resources',
      label: 'Resources',
      count: counts.resources,
      icon: <FolderGit2 className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'matches',
      label: 'AI Skill Match',
      icon: <Sparkles className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'team',
      label: 'Team & Roster',
      count: counts.members,
      icon: <Users className="w-4 h-4 shrink-0" />,
    },
  ];

  return (
    <>
      {/* Desktop Slim Icon Rail (matching calm minimalist aesthetic) */}
      <aside className="hidden lg:flex flex-col items-center justify-between py-4 px-2.5 w-16 shrink-0 sticky top-20 h-[calc(100vh-5.5rem)]">
        <div className="bg-white border border-stone-200/80 rounded-full py-2 px-1.5 flex flex-col items-center gap-1.5">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <a
                key={item.id}
                href={TAB_TO_PATH[item.id]}
                title={item.count !== undefined ? `${item.label} (${item.count})` : item.label}
                aria-label={item.label}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                  e.preventDefault();
                  onSelectTab(item.id);
                }}
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-stone-900 text-white'
                    : 'text-stone-500 hover:bg-stone-100 hover:text-stone-900'
                }`}
              >
                {item.icon}
              </a>
            );
          })}
        </div>

        <div className="bg-white border border-stone-200/80 rounded-full py-2 px-1.5 flex flex-col items-center gap-1.5">
          <button
            type="button"
            title="Create or join another team"
            aria-label="Create or join another team"
            onClick={onOpenCreateOrJoin}
            className="w-10 h-10 rounded-full flex items-center justify-center text-stone-500 hover:bg-stone-100 hover:text-stone-900 transition-colors cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
          </button>
          <button
            type="button"
            title="Sign out"
            aria-label="Sign out"
            onClick={onSignOut}
            className="w-10 h-10 rounded-full flex items-center justify-center text-stone-500 hover:bg-stone-100 hover:text-stone-900 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-stone-900/30"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50 h-full w-72 bg-white border-r border-stone-200 flex flex-col">
            <div className="px-5 py-4 border-b border-stone-200 space-y-3">
              <BrandLogo size="md" />

              {teams.length > 1 ? (
                <select
                  aria-label="Active team workspace"
                  value={activeTeam.id}
                  onChange={(e) => onSwitchTeam(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-medium text-stone-900 bg-stone-50 border border-stone-200 rounded-xl"
                >
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl">
                  <p className="text-sm font-medium text-stone-900 truncate">{activeTeam.name}</p>
                  <p className="text-xs text-stone-500 font-mono tabular-nums mt-0.5">
                    {activeTeam.inviteCode}
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  onOpenCreateOrJoin();
                  onCloseMobile();
                }}
                className="w-full inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-stone-600 hover:text-stone-900 rounded-lg cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                Create or join another team
              </button>
            </div>

            <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Workspace sections">
              {navItems.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <a
                    key={item.id}
                    href={TAB_TO_PATH[item.id]}
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                      e.preventDefault();
                      onSelectTab(item.id);
                      onCloseMobile();
                    }}
                    className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm font-medium rounded-xl transition-colors cursor-pointer min-h-[44px] ${
                      isActive
                        ? 'bg-stone-900 text-white'
                        : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      {item.icon}
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.count !== undefined && (
                      <span className="text-xs font-mono tabular-nums opacity-80">
                        {item.count}
                      </span>
                    )}
                  </a>
                );
              })}
            </nav>

            <div className="p-4 border-t border-stone-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-stone-900 truncate">
                  {user.displayName || 'Teammate'}
                </p>
                <p className="text-xs text-stone-500 truncate">{user.email}</p>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Sign out"
                className="p-2 text-stone-500 hover:text-stone-900 rounded-lg cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

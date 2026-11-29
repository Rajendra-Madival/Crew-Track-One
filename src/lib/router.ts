import { useCallback, useEffect, useState } from 'react';
import type { SidebarTab } from '../types/tracker';

export type ViewMode = 'table' | 'cards' | 'calendar';
export type SortMode = 'deadline' | 'updated' | 'fee';

export const TAB_TO_PATH: Record<SidebarTab, string> = {
  dashboard: '/dashboard',
  overview: '/opportunities',
  hackathons: '/hackathons',
  internships: '/internships',
  payments: '/payments',
  urgent: '/urgent',
  resources: '/resources',
  logbook: '/logbook',
  matches: '/skill-match',
  team: '/team',
  changelog: '/changelog',
};

export const TAB_TITLES: Record<SidebarTab, string> = {
  dashboard: 'Dashboard',
  overview: 'Opportunities',
  hackathons: 'Hackathons',
  internships: 'Internships',
  payments: 'Payments Monitor',
  urgent: 'Urgent Deadlines',
  resources: 'Resources',
  logbook: 'Development Logbook',
  matches: 'AI Skill Match',
  team: 'Team & Roster',
  changelog: 'ChangeLog & Docs',
};

const PATH_TO_TAB: Record<string, SidebarTab> = {
  '/dashboard': 'dashboard',
  '/opportunities': 'overview',
  '/hackathons': 'hackathons',
  '/internships': 'internships',
  '/payments': 'payments',
  '/urgent': 'urgent',
  '/resources': 'resources',
  '/logbook': 'logbook',
  '/skill-match': 'matches',
  '/matches': 'matches',
  '/team': 'team',
  '/changelog': 'changelog',
};

const LANDING_SECTION_PATHS: Record<string, string> = {
  '/features': 'features',
  '/workflow': 'workflow',
  '/team-ledger': 'workspace',
  '/welcome': '',
  '/landing': '',
};

export interface OpportunityQueryState {
  view: ViewMode;
  status: string;
  urgency: string;
  fee: string;
  member: string;
  sort: SortMode;
  q: string;
}

export interface ParsedRoute {
  kind: 'root' | 'landing' | 'tab' | 'opportunity-detail' | 'onboarding' | 'not-found';
  pathname: string;
  tab: SidebarTab;
  opportunityId: string | null;
  sectionHash: string;
  query: OpportunityQueryState;
}

function normalizePathname(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '/') return '/';
  const noTrailing = trimmed.replace(/\/+$/, '');
  return noTrailing || '/';
}

function parseQuery(search: string): OpportunityQueryState {
  const params = new URLSearchParams(search);
  const viewRaw = params.get('view');
  const view: ViewMode =
    viewRaw === 'cards' || viewRaw === 'calendar' ? viewRaw : 'table';
  const sortRaw = params.get('sort');
  const sort: SortMode =
    sortRaw === 'updated' || sortRaw === 'fee' ? sortRaw : 'deadline';

  return {
    view,
    status: params.get('status') || 'active',
    urgency: params.get('urgency') || 'all',
    fee: params.get('fee') || 'all',
    member: params.get('member') || 'all',
    sort,
    q: params.get('q') || '',
  };
}

export function buildOpportunitySearch(query: Partial<OpportunityQueryState>): string {
  const params = new URLSearchParams();
  if (query.view && query.view !== 'table') params.set('view', query.view);
  if (query.status && query.status !== 'active') params.set('status', query.status);
  if (query.urgency && query.urgency !== 'all') params.set('urgency', query.urgency);
  if (query.fee && query.fee !== 'all') params.set('fee', query.fee);
  if (query.member && query.member !== 'all') params.set('member', query.member);
  if (query.sort && query.sort !== 'deadline') params.set('sort', query.sort);
  if (query.q && query.q.trim()) params.set('q', query.q.trim());
  const str = params.toString();
  return str ? `?${str}` : '';
}

export function parseLocation(
  rawPathname: string,
  search: string,
  hash: string,
): ParsedRoute {
  const pathname = normalizePathname(rawPathname);
  const query = parseQuery(search);
  const cleanHash = hash.replace(/^#/, '');

  if (pathname === '/') {
    return {
      kind: 'root',
      pathname,
      tab: 'dashboard',
      opportunityId: null,
      sectionHash: cleanHash,
      query,
    };
  }

  if (pathname in LANDING_SECTION_PATHS) {
    return {
      kind: 'landing',
      pathname,
      tab: 'dashboard',
      opportunityId: null,
      sectionHash: LANDING_SECTION_PATHS[pathname] || cleanHash,
      query,
    };
  }

  if (pathname === '/onboarding') {
    return {
      kind: 'onboarding',
      pathname,
      tab: 'dashboard',
      opportunityId: null,
      sectionHash: '',
      query,
    };
  }

  if (pathname.startsWith('/opportunities/')) {
    const idPart = decodeURIComponent(pathname.slice('/opportunities/'.length)).trim();
    if (idPart && !idPart.includes('/')) {
      return {
        kind: 'opportunity-detail',
        pathname,
        tab: 'overview',
        opportunityId: idPart,
        sectionHash: '',
        query,
      };
    }
  }

  if (pathname in PATH_TO_TAB) {
    return {
      kind: 'tab',
      pathname,
      tab: PATH_TO_TAB[pathname],
      opportunityId: null,
      sectionHash: '',
      query,
    };
  }

  return {
    kind: 'not-found',
    pathname,
    tab: 'dashboard',
    opportunityId: null,
    sectionHash: '',
    query,
  };
}

export function getRouteTitle(route: ParsedRoute, isAuthenticated: boolean): string {
  if (route.kind === 'landing' || (route.kind === 'root' && !isAuthenticated)) {
    return 'CrewTrack One — Team Hackathon & Internship Workspace';
  }
  if (route.kind === 'onboarding') {
    return 'Workspace Setup · CrewTrack One';
  }
  if (route.kind === 'opportunity-detail') {
    return 'Opportunity Details · CrewTrack One';
  }
  if (route.kind === 'not-found') {
    return 'Page Not Found · CrewTrack One';
  }
  return `${TAB_TITLES[route.tab]} · CrewTrack One`;
}

export function useAppRouter() {
  const [route, setRoute] = useState<ParsedRoute>(() => {
    if (typeof window === 'undefined') {
      return parseLocation('/', '', '');
    }
    return parseLocation(
      window.location.pathname,
      window.location.search,
      window.location.hash,
    );
  });

  useEffect(() => {
    const sync = () => {
      setRoute(
        parseLocation(
          window.location.pathname,
          window.location.search,
          window.location.hash,
        ),
      );
    };
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener('hashchange', sync);
    };
  }, []);

  const navigate = useCallback(
    (to: string, options?: { replace?: boolean; preserveScroll?: boolean }) => {
      if (typeof window === 'undefined') return;
      const targetUrl = new URL(to, window.location.origin);
      const nextFull = `${targetUrl.pathname}${targetUrl.search}${targetUrl.hash}`;
      const currentFull = `${window.location.pathname}${window.location.search}${window.location.hash}`;

      if (nextFull !== currentFull) {
        if (options?.replace) {
          window.history.replaceState(null, '', nextFull);
        } else {
          window.history.pushState(null, '', nextFull);
        }
      }

      const parsed = parseLocation(
        targetUrl.pathname,
        targetUrl.search,
        targetUrl.hash,
      );
      setRoute(parsed);

      if (parsed.sectionHash) {
        window.requestAnimationFrame(() => {
          const el = document.getElementById(parsed.sectionHash);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        });
      } else if (!options?.preserveScroll) {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    [],
  );

  return { route, navigate };
}

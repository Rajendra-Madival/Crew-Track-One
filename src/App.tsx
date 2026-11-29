import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  Bell,
  CalendarDays,
  ChevronDown,
  Download,
  HelpCircle,
  History,
  Home,
  LayoutGrid,
  List,
  LogOut,
  Menu,
  Plus,
  PlusCircle,
  Search,
  SlidersHorizontal,
  Sparkles,
  Users,
} from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { BrandLogo } from './components/BrandLogo';
import { CatGuideModal } from './components/CatGuideModal';
import { ChangeLogView } from './components/ChangeLogView';
import { CommandPalette } from './components/CommandPalette';
import { DashboardHome } from './components/DashboardHome';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './components/LandingPage';
import { LogbookView } from './components/LogbookView';
import { MetricsStrip } from './components/MetricsStrip';
import { NotificationCenter } from './components/NotificationCenter';
import { OpportunityCalendar } from './components/OpportunityCalendar';
import { OpportunityCards } from './components/OpportunityCards';
import { OpportunityDrawer } from './components/OpportunityDrawer';
import { OpportunityModal } from './components/OpportunityModal';
import { OpportunityTable } from './components/OpportunityTable';
import { PaymentsMonitorView } from './components/PaymentsMonitorView';
import { PlatformImportModal, type PlatformListing } from './components/PlatformImportModal';
import { ResourcesView } from './components/ResourcesView';
import { Sidebar } from './components/Sidebar';
import { SkillMatchView, type SkillMatchedOpportunity } from './components/SkillMatchView';
import { TeamRosterView } from './components/TeamRosterView';
import { TeamSwitchModal } from './components/TeamSwitchModal';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import {
  buildWorkspaceNotifications,
  getBrowserAlertsPreference,
  loadReadAlertIds,
  saveReadAlertIds,
  setBrowserAlertsPreference,
} from './lib/notifications';
import { getDeadlineInfo, rebalanceParticipantShares } from './lib/opportunityUtils';
import {
  buildOpportunitySearch,
  getRouteTitle,
  TAB_TO_PATH,
  useAppRouter,
  type OpportunityQueryState,
  type SortMode,
  type ViewMode,
} from './lib/router';
import {
  deleteLogbookEntry,
  deleteOpportunity,
  deleteTeamNote,
  deleteTeamResource,
  ensureUserProfile,
  fetchUserTeams,
  regenerateInviteCode,
  saveLogbookEntry,
  saveOpportunity,
  saveTeamNote,
  saveTeamResource,
  seedSampleOpportunities,
  setActiveTeam,
  toggleTeamNotePinned,
  toggleTeamResourcePinned,
  updateMemberDetails,
  updateOpportunityParticipants,
  updateOpportunitySplits,
  updateOpportunityStatus,
  updateTeamSettings,
} from './services/workspaceService';
import {
  STATUS_LABELS,
  type AppNotification,
  type CurrencyCode,
  type LogbookEntry,
  type LogbookEntryInput,
  type Opportunity,
  type OpportunityInput,
  type OpportunityParticipant,
  type OpportunityStatus,
  type SidebarTab,
  type TeamActivity,
  type TeamMember,
  type TeamNote,
  type TeamNoteInput,
  type TeamResource,
  type TeamResourceInput,
  type TeamWorkspace,
  type UserProfile,
} from './types/tracker';

function WorkspaceApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [teams, setTeams] = useState<TeamWorkspace[]>([]);
  const [activeTeamId, setActiveTeamId] = useState<string>('');
  const [activeTeam, setActiveTeamDoc] = useState<TeamWorkspace | null>(null);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [resources, setResources] = useState<TeamResource[]>([]);
  const [activities, setActivities] = useState<TeamActivity[]>([]);
  const [notes, setNotes] = useState<TeamNote[]>([]);
  const [logbookEntries, setLogbookEntries] = useState<LogbookEntry[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [resourcesLoading, setResourcesLoading] = useState(false);
  const [activitiesLoading, setActivitiesLoading] = useState(false);
  const [notesLoading, setNotesLoading] = useState(false);
  const [logbookLoading, setLogbookLoading] = useState(false);

  const { route, navigate } = useAppRouter();
  const activeTab = route.tab;
  const selectedOppId = route.opportunityId;
  const viewMode: ViewMode = route.query.view;
  const searchQuery = route.query.q;
  const statusFilter = route.query.status;
  const urgencyFilter = route.query.urgency;
  const feeFilter = route.query.fee;
  const memberFilter = route.query.member;
  const sortBy: SortMode = route.query.sort;
  const lastListPathRef = useRef<string>('/opportunities');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingOpp, setEditingOpp] = useState<Opportunity | null>(null);
  const [draftOpp, setDraftOpp] = useState<Partial<OpportunityInput> | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [teamSwitchOpen, setTeamSwitchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (route.kind === 'tab') {
      lastListPathRef.current = `${route.pathname}${buildOpportunitySearch(route.query)}`;
    }
  }, [route]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = getRouteTitle(route, Boolean(user && activeTeam));
    }
  }, [route, user, activeTeam]);

  useEffect(() => {
    if (user && activeTeam && (route.kind === 'root' || route.kind === 'onboarding')) {
      navigate('/dashboard', { replace: true });
    }
  }, [user, activeTeam, route.kind, navigate]);

  // Global Cmd/Ctrl+K or '/' command palette shortcut (Jakob's Law)
  useEffect(() => {
    if (!user || !activeTeam) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setAccountMenuOpen(false);
        setCommandOpen((prev) => !prev);
      } else if (
        e.key === '/' &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement) &&
        !(e.target instanceof HTMLSelectElement) &&
        !(e.target instanceof HTMLElement && e.target.isContentEditable)
      ) {
        e.preventDefault();
        setAccountMenuOpen(false);
        setCommandOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [user, activeTeam]);

  // Close account dropdown on outside click or Escape
  useEffect(() => {
    if (!accountMenuOpen) return;
    const handlePointer = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountMenuOpen(false);
    };
    window.addEventListener('mousedown', handlePointer);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handlePointer);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [accountMenuOpen]);

  const setActiveTab = (tab: SidebarTab, queryOverride?: Partial<OpportunityQueryState>) => {
    const search = queryOverride ? buildOpportunitySearch(queryOverride) : '';
    navigate(`${TAB_TO_PATH[tab]}${search}`);
  };

  const updateQuery = (patch: Partial<OpportunityQueryState>) => {
    const next: OpportunityQueryState = { ...route.query, ...patch };
    const basePath =
      route.kind === 'opportunity-detail' ? route.pathname : TAB_TO_PATH[activeTab];
    navigate(`${basePath}${buildOpportunitySearch(next)}`, {
      replace: true,
      preserveScroll: true,
    });
  };

  const setSelectedOppId = (id: string | null) => {
    if (id) {
      if (route.kind === 'tab') {
        lastListPathRef.current = `${route.pathname}${buildOpportunitySearch(route.query)}`;
      }
      navigate(`/opportunities/${encodeURIComponent(id)}`, { preserveScroll: true });
    } else {
      navigate(lastListPathRef.current || '/opportunities', { preserveScroll: true });
    }
  };

  const setViewMode = (mode: ViewMode) => updateQuery({ view: mode });
  const setSearchQuery = (q: string) => updateQuery({ q });
  const setStatusFilter = (status: string) => updateQuery({ status });
  const setUrgencyFilter = (urgency: string) => updateQuery({ urgency });
  const setFeeFilter = (fee: string) => updateQuery({ fee });
  const setMemberFilter = (member: string) => updateQuery({ member });
  const setSortBy = (sort: SortMode) => updateQuery({ sort });

  const [notifOpen, setNotifOpen] = useState(false);
  const [readAlertIds, setReadAlertIds] = useState<Set<string>>(new Set());
  const [browserAlertsEnabled, setBrowserAlertsEnabled] = useState<boolean>(() =>
    getBrowserAlertsPreference(),
  );
  const [browserPermStatus, setBrowserPermStatus] = useState('');
  const pushedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setUserProfile(null);
        setTeams([]);
        setActiveTeamId('');
        setActiveTeamDoc(null);
        setMembers([]);
        setOpportunities([]);
        setResources([]);
        setActivities([]);
        setNotes([]);
        setLogbookEntries([]);
        setAuthLoading(false);
        return;
      }

      try {
        const profile = await ensureUserProfile(firebaseUser);
        setUserProfile(profile);
        const list = await fetchUserTeams(profile.teamIds || []);
        setTeams(list);
        const resolvedTeamId =
          profile.activeTeamId && list.some((t) => t.id === profile.activeTeamId)
            ? profile.activeTeamId
            : list[0]?.id || '';
        setActiveTeamId(resolvedTeamId);
      } finally {
        setAuthLoading(false);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!user || !activeTeamId) {
      setActiveTeamDoc(null);
      setMembers([]);
      setOpportunities([]);
      setResources([]);
      setActivities([]);
      setNotes([]);
      setLogbookEntries([]);
      return;
    }

    setReadAlertIds(loadReadAlertIds(activeTeamId));
    setDataLoading(true);
    setResourcesLoading(true);
    setActivitiesLoading(true);
    setNotesLoading(true);
    setLogbookLoading(true);
    const teamPath = `teams/${activeTeamId}`;
    const membersPath = `teams/${activeTeamId}/members`;
    const oppsPath = `teams/${activeTeamId}/opportunities`;
    const resourcesPath = `teams/${activeTeamId}/resources`;
    const activitiesPath = `teams/${activeTeamId}/activities`;
    const notesPath = `teams/${activeTeamId}/notes`;
    const logbookPath = `teams/${activeTeamId}/logbook`;

    const unsubTeam = onSnapshot(
      doc(db, 'teams', activeTeamId),
      (snap) => {
        if (snap.exists()) {
          const teamData = snap.data() as TeamWorkspace;
          setActiveTeamDoc(teamData);
          setTeams((prev) =>
            prev.some((t) => t.id === teamData.id)
              ? prev.map((t) => (t.id === teamData.id ? teamData : t))
              : [...prev, teamData],
          );
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, teamPath),
    );

    const unsubMembers = onSnapshot(
      collection(db, 'teams', activeTeamId, 'members'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as TeamMember);
        setMembers(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, membersPath),
    );

    const unsubOpps = onSnapshot(
      collection(db, 'teams', activeTeamId, 'opportunities'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Opportunity);
        setOpportunities(list);
        setDataLoading(false);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, oppsPath),
    );

    const unsubResources = onSnapshot(
      collection(db, 'teams', activeTeamId, 'resources'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as TeamResource);
        setResources(list);
        setResourcesLoading(false);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, resourcesPath),
    );

    const unsubActivities = onSnapshot(
      query(
        collection(db, 'teams', activeTeamId, 'activities'),
        orderBy('createdAt', 'desc'),
        limit(40),
      ),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as TeamActivity);
        setActivities(list);
        setActivitiesLoading(false);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, activitiesPath),
    );

    const unsubNotes = onSnapshot(
      query(
        collection(db, 'teams', activeTeamId, 'notes'),
        orderBy('createdAt', 'desc'),
        limit(50),
      ),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as TeamNote);
        setNotes(list);
        setNotesLoading(false);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, notesPath),
    );

    const unsubLogbook = onSnapshot(
      query(
        collection(db, 'teams', activeTeamId, 'logbook'),
        orderBy('dayNumber', 'asc'),
      ),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as LogbookEntry);
        setLogbookEntries(list);
        setLogbookLoading(false);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, logbookPath),
    );

    return () => {
      unsubTeam();
      unsubMembers();
      unsubOpps();
      unsubResources();
      unsubActivities();
      unsubNotes();
      unsubLogbook();
    };
  }, [user, activeTeamId]);

  const notifications = useMemo(() => {
    if (!user) return [];
    return buildWorkspaceNotifications(opportunities, user.uid, readAlertIds);
  }, [opportunities, user, readAlertIds]);

  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  useEffect(() => {
    if (!browserAlertsEnabled) return;
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    const criticalUnread = notifications.filter(
      (n) => !n.read && n.severity === 'critical' && !pushedIdsRef.current.has(n.id),
    );
    for (const alert of criticalUnread.slice(0, 2)) {
      pushedIdsRef.current.add(alert.id);
      try {
        new Notification(alert.title, { body: alert.detail });
      } catch {
        // Ignore browser notification restrictions inside embedded frames
      }
    }
  }, [notifications, browserAlertsEnabled]);

  const handleToggleBrowserAlerts = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setBrowserPermStatus('Browser notifications are not supported on this device.');
      return;
    }

    if (browserAlertsEnabled) {
      setBrowserAlertsEnabled(false);
      setBrowserAlertsPreference(false);
      setBrowserPermStatus('Browser alerts paused.');
      return;
    }

    if (Notification.permission === 'granted') {
      setBrowserAlertsEnabled(true);
      setBrowserAlertsPreference(true);
      setBrowserPermStatus('Browser alerts enabled for critical deadlines.');
      return;
    }

    if (Notification.permission === 'denied') {
      setBrowserPermStatus('Notifications are blocked in your browser site settings.');
      return;
    }

    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      setBrowserAlertsEnabled(true);
      setBrowserAlertsPreference(true);
      setBrowserPermStatus('Browser alerts enabled.');
    } else {
      setBrowserPermStatus('Permission not granted. In-app alerts remain active.');
    }
  };

  const handleMarkNotifRead = (id: string) => {
    if (!activeTeamId) return;
    setReadAlertIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      saveReadAlertIds(activeTeamId, next);
      return next;
    });
  };

  const handleMarkAllNotifsRead = () => {
    if (!activeTeamId) return;
    setReadAlertIds((prev) => {
      const next = new Set(prev);
      for (const n of notifications) next.add(n.id);
      saveReadAlertIds(activeTeamId, next);
      return next;
    });
  };

  const handleSelectNotification = (notif: AppNotification) => {
    setNotifOpen(false);
    if (notif.targetTab === 'payments') {
      lastListPathRef.current = TAB_TO_PATH.payments;
    }
    setSelectedOppId(notif.opportunityId);
  };

  const handleTeamReady = async (teamId: string) => {
    if (!user) return;
    const profile = await ensureUserProfile(user);
    setUserProfile(profile);
    const list = await fetchUserTeams(profile.teamIds || []);
    setTeams(list);
    setActiveTeamId(teamId);
    setActiveTab('dashboard');
  };

  const handleSwitchTeam = async (teamId: string) => {
    if (!user) return;
    if (selectedOppId) {
      setSelectedOppId(null);
    }
    setActiveTeamId(teamId);
    await setActiveTeam(user.uid, teamId);
  };

  const currentMember = useMemo(
    () => members.find((m) => m.uid === user?.uid),
    [members, user],
  );
  const isAdmin = currentMember?.role === 'admin' || activeTeam?.ownerId === user?.uid;

  const sidebarCounts = useMemo(() => {
    const active = opportunities.filter((o) => o.status !== 'archived');
    let pendingPayments = 0;
    for (const o of active) {
      if (!o.isFree && o.feeAmount > 0) {
        pendingPayments += o.participants.filter(
          (p) => p.paymentStatus === 'pending' && p.feeShare > 0,
        ).length;
      }
    }
    return {
      all: active.length,
      hackathons: active.filter((o) => o.type === 'hackathon').length,
      internships: active.filter((o) => o.type === 'internship').length,
      urgent: active.filter((o) => {
        const d = getDeadlineInfo(o.lastDate).daysLeft;
        return d !== null && d >= 0 && d <= 7;
      }).length,
      pendingPayments,
      resources: resources.length,
      logbook: logbookEntries.length,
      members: members.length,
    };
  }, [opportunities, members, resources, logbookEntries]);

  const filteredOpportunities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = opportunities.filter((opp) => {
      if (activeTab === 'hackathons' && opp.type !== 'hackathon') return false;
      if (activeTab === 'internships' && opp.type !== 'internship') return false;
      if (activeTab === 'urgent') {
        if (opp.status === 'archived') return false;
        const d = getDeadlineInfo(opp.lastDate).daysLeft;
        if (d === null || d > 7) return false;
      }

      if (statusFilter === 'active' && opp.status === 'archived') return false;
      if (statusFilter !== 'all' && statusFilter !== 'active' && opp.status !== statusFilter) {
        return false;
      }

      if (urgencyFilter !== 'all') {
        const d = getDeadlineInfo(opp.lastDate).daysLeft;
        if (urgencyFilter === 'today' && d !== 0) return false;
        if (urgencyFilter === '48h' && (d === null || d < 0 || d > 2)) return false;
        if (urgencyFilter === '7d' && (d === null || d < 0 || d > 7)) return false;
        if (urgencyFilter === 'overdue' && (d === null || d >= 0)) return false;
      }

      if (feeFilter !== 'all') {
        const hasPending =
          !opp.isFree && opp.participants.some((p) => p.paymentStatus === 'pending');
        if (feeFilter === 'free' && !opp.isFree) return false;
        if (feeFilter === 'paid-events' && opp.isFree) return false;
        if (feeFilter === 'pending' && !hasPending) return false;
      }

      if (memberFilter !== 'all' && !opp.participants.some((p) => p.uid === memberFilter)) {
        return false;
      }

      if (q) {
        const hay = [
          opp.title,
          opp.organizer,
          opp.tracks,
          opp.location,
          opp.rewardSummary,
          ...opp.participants.map((p) => `${p.name} ${p.role}`),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'fee') {
        const fa = a.isFree ? 0 : a.feeAmount;
        const fb = b.isFree ? 0 : b.feeAmount;
        return fb - fa;
      }
      if (sortBy === 'updated') {
        const ta = (a.updatedAt as { seconds?: number })?.seconds ?? 0;
        const tb = (b.updatedAt as { seconds?: number })?.seconds ?? 0;
        return tb - ta;
      }
      const da = a.lastDate || '9999-12-31';
      const dbStr = b.lastDate || '9999-12-31';
      return da.localeCompare(dbStr);
    });
  }, [
    opportunities,
    activeTab,
    statusFilter,
    urgencyFilter,
    feeFilter,
    memberFilter,
    searchQuery,
    sortBy,
  ]);

  const selectedOpp = useMemo(
    () => opportunities.find((o) => o.id === selectedOppId) ?? null,
    [opportunities, selectedOppId],
  );

  if (route.kind === 'not-found') {
    return (
      <div className="min-h-screen bg-[#F5F5F4] flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-stone-200/80 rounded-2xl p-8 text-center space-y-5">
          <div className="flex justify-center">
            <BrandLogo size="lg" variant="icon" />
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-mono tabular-nums text-[#F25C2A] font-semibold">404</p>
            <h1 className="text-xl font-bold tracking-tight text-stone-900">Page not found</h1>
            <p className="text-sm text-stone-500">
              No CrewTrack One route matches <span className="font-mono">{route.pathname}</span>.
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => navigate(user && activeTeam ? '/dashboard' : '/')}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-stone-900 rounded-full hover:bg-stone-800 transition-colors cursor-pointer min-h-[42px]"
            >
              {user && activeTeam ? 'Go to Dashboard' : 'Back to Home'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (user && activeTeam && route.kind === 'landing') {
    return (
      <LandingPage
        signingIn={false}
        authError=""
        isAuthenticated
        onGoogleSignIn={() => navigate('/dashboard')}
        onOpenWorkspace={() => navigate('/dashboard')}
        onNavigate={navigate}
      />
    );
  }

  if (!user || authLoading || !activeTeamId || !activeTeam) {
    if (user && !authLoading && activeTeamId && !activeTeam && dataLoading) {
      return (
        <div className="min-h-screen bg-[#F5F5F4] flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-white border border-stone-200 rounded-2xl p-8 space-y-4">
            <div className="h-5 w-36 bg-stone-200 rounded animate-pulse" />
            <div className="h-4 w-64 bg-stone-100 rounded animate-pulse" />
            <div className="h-10 w-full bg-stone-100 rounded animate-pulse" />
          </div>
        </div>
      );
    }

    const intendedPath =
      route.kind === 'tab' || route.kind === 'opportunity-detail'
        ? `${route.pathname}${buildOpportunitySearch(route.query)}`
        : '';

    return (
      <AuthGate
        user={user}
        authLoading={authLoading || Boolean(user && !userProfile)}
        intendedPath={intendedPath}
        onNavigate={navigate}
        onTeamReady={handleTeamReady}
      />
    );
  }

  const handleSaveOpp = async (data: OpportunityInput, existing?: Opportunity) => {
    const id = await saveOpportunity(activeTeam.id, user.uid, data, existing);
    setSelectedOppId(id);
  };

  const handleStatusChange = async (oppId: string, status: OpportunityStatus) => {
    const target = opportunities.find((o) => o.id === oppId);
    await updateOpportunityStatus(activeTeam.id, oppId, status, {
      title: target?.title,
      prevStatus: target?.status,
    });
  };

  const handleParticipantsUpdate = async (
    oppId: string,
    participants: OpportunityParticipant[],
  ) => {
    const target = opportunities.find((o) => o.id === oppId);
    const prevMap = new Map((target?.participants ?? []).map((p) => [p.uid, p]));
    const payChanged = participants.filter((p) => {
      const prev = prevMap.get(p.uid);
      return prev && prev.paymentStatus !== p.paymentStatus;
    });
    const feeChanged = participants.some((p) => {
      const prev = prevMap.get(p.uid);
      return prev && prev.feeShare !== p.feeShare;
    });

    const isPaymentUpdate = payChanged.length > 0 || feeChanged;
    const detail =
      payChanged.length === 1
        ? `${payChanged[0].name} marked ${payChanged[0].paymentStatus}`
        : payChanged.length > 1
          ? `Updated payment status for ${payChanged.length} members`
          : feeChanged
            ? 'Updated member fee shares'
            : undefined;

    await updateOpportunityParticipants(
      activeTeam.id,
      oppId,
      participants,
      target?.isFree ?? false,
      {
        title: target?.title,
        targetType: isPaymentUpdate ? 'payment' : 'opportunity',
        detail,
      },
    );
  };

  const handleCalculateSplits = async (
    oppId: string,
    params: {
      isFree: boolean;
      feeAmount: number;
      feePerMember: boolean;
      participants: OpportunityParticipant[];
    },
  ) => {
    const target = opportunities.find((o) => o.id === oppId);
    await updateOpportunitySplits(activeTeam.id, oppId, params, {
      title: target?.title,
    });
  };

  const handleUpdateSingleParticipant = async (
    opp: Opportunity,
    participantUid: string,
    patch: Partial<OpportunityParticipant>,
  ) => {
    const targetMember = opp.participants.find((p) => p.uid === participantUid);
    const next = opp.participants.map((p) =>
      p.uid === participantUid ? { ...p, ...patch } : p,
    );
    await updateOpportunityParticipants(activeTeam.id, opp.id, next, opp.isFree, {
      title: opp.title,
      targetType: patch.paymentStatus ? 'payment' : 'opportunity',
      detail: patch.paymentStatus
        ? `${targetMember?.name || 'Member'} marked ${patch.paymentStatus}`
        : undefined,
    });
  };

  const handleDeleteOpp = async (oppId: string) => {
    const target = opportunities.find((o) => o.id === oppId);
    await deleteOpportunity(activeTeam.id, oppId, { title: target?.title });
    setSelectedOppId(null);
  };

  const handleSeedSamples = async () => {
    setSeeding(true);
    try {
      await seedSampleOpportunities(activeTeam.id, user, activeTeam.currency);
    } finally {
      setSeeding(false);
    }
  };

  const handleQuickPlatformImport = async (listing: PlatformListing) => {
    const selfMember = members.find((m) => m.uid === user.uid);
    const initialParticipants: OpportunityParticipant[] = selfMember
      ? rebalanceParticipantShares(
          [
            {
              uid: selfMember.uid,
              name: selfMember.displayName,
              role:
                selfMember.specialty ||
                (listing.type === 'internship' ? 'Applicant' : 'Team Lead'),
              feeShare: 0,
              paymentStatus: listing.isFree ? 'waived' : 'pending',
            },
          ],
          listing.isFree,
          listing.feeAmount,
          listing.feePerMember,
          true,
        )
      : [];

    const payload: OpportunityInput = {
      title: listing.title,
      type: listing.type,
      organizer: listing.organizer,
      status: 'registered',
      lastDate: listing.lastDate,
      eventStartDate: listing.eventStartDate,
      eventEndDate: listing.eventEndDate,
      isFree: listing.isFree,
      feeAmount: listing.feeAmount,
      currency: listing.currency,
      feePerMember: listing.feePerMember,
      rewardSummary: listing.rewardSummary,
      mode: listing.mode,
      location: listing.location,
      officialUrl: listing.officialUrl,
      submissionUrl: '',
      teamSizeMin: listing.teamSizeMin,
      teamSizeMax: listing.teamSizeMax,
      tracks: listing.tracks,
      notes: listing.notes,
      participants: initialParticipants,
    };

    await saveOpportunity(activeTeam.id, user.uid, payload, undefined, {
      detail: `Imported from ${listing.platform === 'devpost' ? 'Devpost' : 'Unstop'}`,
    });
  };

  const handleQuickSkillMatchImport = async (match: SkillMatchedOpportunity) => {
    const selfMember = members.find((m) => m.uid === user.uid);
    const initialParticipants: OpportunityParticipant[] = selfMember
      ? rebalanceParticipantShares(
          [
            {
              uid: selfMember.uid,
              name: selfMember.displayName,
              role:
                selfMember.specialty ||
                (match.type === 'internship' ? 'Applicant' : 'Team Lead'),
              feeShare: 0,
              paymentStatus: match.isFree ? 'waived' : 'pending',
            },
          ],
          match.isFree,
          match.feeAmount,
          match.feePerMember,
          true,
        )
      : [];

    const payload: OpportunityInput = {
      title: match.title,
      type: match.type,
      organizer: match.organizer,
      status: 'researching',
      lastDate: match.lastDate,
      eventStartDate: match.eventStartDate,
      eventEndDate: match.eventEndDate,
      isFree: match.isFree,
      feeAmount: match.feeAmount,
      currency: match.currency,
      feePerMember: match.feePerMember,
      rewardSummary: match.rewardSummary,
      mode: match.mode,
      location: match.location,
      officialUrl: match.officialUrl,
      submissionUrl: '',
      teamSizeMin: match.teamSizeMin,
      teamSizeMax: match.teamSizeMax,
      tracks: match.tracks,
      notes: [match.matchReason, match.notes].filter(Boolean).join('\n\n'),
      participants: initialParticipants,
    };

    await saveOpportunity(activeTeam.id, user.uid, payload, undefined, {
      detail: `AI skill match (${match.matchScore}%) from ${match.sourcePlatform}`,
    });
  };

  const handleSaveResource = async (
    input: TeamResourceInput,
    existing?: TeamResource,
  ) => {
    await saveTeamResource(activeTeam.id, user, input, existing);
  };

  const handleToggleResourcePinned = async (resource: TeamResource) => {
    await toggleTeamResourcePinned(activeTeam.id, resource.id, !resource.pinned, {
      title: resource.title,
    });
  };

  const handleDeleteResource = async (resourceId: string) => {
    const target = resources.find((r) => r.id === resourceId);
    await deleteTeamResource(activeTeam.id, resourceId, { title: target?.title });
  };

  const handleSaveNote = async (input: TeamNoteInput, existing?: TeamNote) => {
    await saveTeamNote(activeTeam.id, user, input, existing);
  };

  const handleToggleNotePinned = async (note: TeamNote) => {
    await toggleTeamNotePinned(activeTeam.id, note.id, !note.pinned, {
      category: note.category,
      preview: note.content,
    });
  };

  const handleDeleteNote = async (noteId: string) => {
    const target = notes.find((n) => n.id === noteId);
    await deleteTeamNote(activeTeam.id, noteId, {
      category: target?.category,
      preview: target?.content,
    });
  };

  const handleSaveLogbookEntry = async (
    input: LogbookEntryInput,
    existing?: LogbookEntry,
  ) => {
    await saveLogbookEntry(activeTeam.id, user, input, existing);
  };

  const handleDeleteLogbookEntry = async (entry: LogbookEntry) => {
    await deleteLogbookEntry(activeTeam.id, entry.id, {
      dayNumber: entry.dayNumber,
      title: entry.title,
    });
  };

  const topTabs: Array<{ id: SidebarTab; label: string }> = [
    { id: 'dashboard', label: 'Overview' },
    { id: 'overview', label: 'Opportunities' },
    { id: 'payments', label: 'Payments' },
    { id: 'resources', label: 'Resources' },
    { id: 'logbook', label: 'Logbook' },
    { id: 'team', label: 'Team' },
  ];

  const isEventsTab =
    activeTab === 'overview' ||
    activeTab === 'hackathons' ||
    activeTab === 'internships' ||
    activeTab === 'urgent';

  return (
    <div className="min-h-screen bg-[#F5F5F4] flex flex-col">
      <CatGuideModal onNavigateTab={setActiveTab} />
      {/* Unified Top Navigation Bar */}
      <header className="sticky top-0 z-20 bg-[#F5F5F4]/95 backdrop-blur-md border-b border-stone-200/70 px-4 sm:px-6 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          {/* Zone 1: Brand Wordmark + Mobile/Tablet Drawer Trigger */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center text-stone-700 bg-white border border-stone-200/80 rounded-xl hover:bg-stone-50 transition-colors cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <a
              href="/dashboard"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                e.preventDefault();
                setActiveTab('dashboard');
              }}
              className="flex items-center text-left cursor-pointer whitespace-nowrap shrink-0"
            >
              <BrandLogo size="sm" />
            </a>
          </div>

          {/* Zone 2: Primary Desktop Navigation */}
          <nav
            aria-label="Primary sections"
            className="hidden lg:flex items-center gap-1 p-1 bg-white border border-stone-200/80 rounded-xl"
          >
            {topTabs.map((tab) => {
              const isActive =
                tab.id === activeTab || (tab.id === 'overview' && isEventsTab);
              return (
                <a
                  key={tab.id}
                  href={TAB_TO_PATH[tab.id]}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                    e.preventDefault();
                    setActiveTab(tab.id);
                  }}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[32px] inline-flex items-center ${
                    isActive
                      ? 'bg-stone-900 text-white'
                      : 'text-stone-600 hover:text-stone-900 hover:bg-stone-50'
                  }`}
                >
                  {tab.label}
                </a>
              );
            })}
          </nav>

          {/* Zone 3: Familiar Compact Utility Zone (Search, Alerts, Workspace & Account Menu) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Quick search and commands (Cmd+K)"
              className="hidden sm:inline-flex items-center justify-between gap-3 min-h-[40px] px-3 text-xs text-stone-500 bg-white border border-stone-200/80 rounded-xl hover:bg-stone-50 hover:text-stone-900 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5 text-stone-500" />
                <span>Quick jump...</span>
              </span>
              <kbd className="hidden md:inline-block px-1.5 py-0.5 text-[10px] font-mono text-stone-500 bg-stone-100 rounded border border-stone-200/80">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label={`Open notifications (${unreadNotifCount} unread)`}
              className="relative min-h-[40px] min-w-[40px] px-2.5 inline-flex items-center justify-center gap-1 text-stone-700 bg-white border border-stone-200/80 rounded-xl hover:bg-stone-50 transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifCount > 0 && (
                <span className="text-xs font-mono tabular-nums font-semibold text-[#F25C2A]">
                  {unreadNotifCount}
                </span>
              )}
            </button>

            <div className="relative" ref={accountMenuRef}>
              <button
                type="button"
                aria-expanded={accountMenuOpen}
                aria-haspopup="menu"
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 bg-white border border-stone-200/80 rounded-xl hover:bg-stone-50 transition-colors cursor-pointer min-h-[40px]"
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'User'}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 rounded-lg object-cover"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-lg bg-stone-200 text-stone-700 text-xs font-semibold flex items-center justify-center">
                    {(user.displayName || 'U').slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="hidden sm:inline text-xs font-medium text-stone-800 max-w-[115px] truncate">
                  {activeTeam.name}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-stone-500 shrink-0" />
              </button>

              {accountMenuOpen && (
                <div
                  role="menu"
                  aria-label="Workspace and account menu"
                  className="absolute right-0 mt-2 w-64 bg-white border border-stone-200 rounded-2xl shadow-xl py-2 z-40"
                >
                  <div className="px-4 py-2.5 border-b border-stone-100">
                    <p className="text-xs font-semibold text-stone-900 truncate">
                      {user.displayName || 'Teammate'}
                    </p>
                    <p className="text-[11px] text-stone-500 truncate">{user.email}</p>
                  </div>

                  {teams.length > 1 && (
                    <div className="px-3 py-2 border-b border-stone-100 space-y-1">
                      <label
                        htmlFor="account-menu-team-select"
                        className="block px-1 text-[11px] font-medium text-stone-500"
                      >
                        Active Team
                      </label>
                      <select
                        id="account-menu-team-select"
                        value={activeTeam.id}
                        onChange={(e) => {
                          void handleSwitchTeam(e.target.value);
                          setAccountMenuOpen(false);
                        }}
                        className="w-full text-xs font-medium text-stone-900 bg-stone-50 border border-stone-200 rounded-lg px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-stone-900"
                      >
                        {teams.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="py-1 px-1.5 space-y-0.5">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        setActiveTab('matches');
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 hover:text-stone-900 rounded-xl cursor-pointer min-h-[38px]"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#F25C2A]" />
                      AI Skill Match
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        setActiveTab('team');
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 hover:text-stone-900 rounded-xl cursor-pointer min-h-[38px]"
                    >
                      <Users className="w-3.5 h-3.5 text-stone-500" />
                      Team &amp; Roster
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        setTeamSwitchOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 hover:text-stone-900 rounded-xl cursor-pointer min-h-[38px]"
                    >
                      <PlusCircle className="w-3.5 h-3.5 text-stone-500" />
                      Create or Join Team
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        setActiveTab('changelog');
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 hover:text-stone-900 rounded-xl cursor-pointer min-h-[38px]"
                    >
                      <History className="w-3.5 h-3.5 text-stone-500" />
                      ChangeLogs &amp; Docs
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        window.dispatchEvent(new CustomEvent('crewtrack:open-guide'));
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 hover:text-stone-900 rounded-xl cursor-pointer min-h-[38px]"
                    >
                      <HelpCircle className="w-3.5 h-3.5 text-stone-500" />
                      Workspace Welcome Tour
                    </button>
                  </div>

                  <div className="pt-1 mt-1 border-t border-stone-100 px-1.5">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        void signOut(auth);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 rounded-xl cursor-pointer min-h-[38px]"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className="flex-1 max-w-7xl w-full mx-auto flex">
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          activeTeam={activeTeam}
          teams={teams}
          onSwitchTeam={handleSwitchTeam}
          onOpenCreateOrJoin={() => setTeamSwitchOpen(true)}
          counts={sidebarCounts}
          user={user}
          onSignOut={() => signOut(auth)}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <main className="flex-1 min-w-0 px-4 sm:px-6 py-6 pb-20 lg:pb-10 space-y-6">
          {activeTab === 'dashboard' ? (
            <DashboardHome
              userName={user.displayName || user.email?.split('@')[0] || 'there'}
              currentUserId={user.uid}
              isAdmin={isAdmin}
              opportunities={opportunities}
              resources={resources}
              activities={activities}
              activitiesLoading={activitiesLoading}
              notes={notes}
              notesLoading={notesLoading}
              members={members}
              defaultCurrency={activeTeam.currency}
              onNavigateTab={setActiveTab}
              onSelectOpp={(opp) => setSelectedOppId(opp.id)}
              onFilterByMember={(uid) => {
                if (members.some((m) => m.uid === uid)) {
                  setActiveTab('overview', { member: uid });
                } else {
                  setActiveTab('overview');
                }
              }}
              onOpenAddModal={() => {
                setEditingOpp(null);
                setDraftOpp(null);
                setModalOpen(true);
              }}
              onOpenImportModal={() => setImportModalOpen(true)}
              onOpenSkillMatch={() => setActiveTab('matches')}
              onSeedSamples={handleSeedSamples}
              onSaveNote={handleSaveNote}
              onToggleNotePinned={handleToggleNotePinned}
              onDeleteNote={handleDeleteNote}
              seeding={seeding}
            />
          ) : activeTab === 'matches' ? (
            <SkillMatchView
              currentMember={currentMember}
              existingOpportunities={opportunities}
              defaultCurrency={activeTeam.currency}
              onSaveProfileSkills={async (specialtyText) => {
                if (!currentMember) return;
                await updateMemberDetails(activeTeam.id, currentMember, {
                  specialty: specialtyText,
                });
              }}
              onQuickImportMatch={handleQuickSkillMatchImport}
              onCustomizeMatch={(draft) => {
                setEditingOpp(null);
                setDraftOpp(draft);
                setModalOpen(true);
              }}
            />
          ) : activeTab === 'payments' ? (
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-stone-900">
                    Payments Monitor
                  </h1>
                  <p className="text-sm text-stone-500 mt-0.5">
                    Track fee shares across teammates and mark payments settled.
                  </p>
                </div>
              </div>
              <PaymentsMonitorView
                opportunities={opportunities}
                members={members}
                defaultCurrency={activeTeam.currency}
                onSelectOpp={(opp) => setSelectedOppId(opp.id)}
                onUpdateParticipantPayment={handleUpdateSingleParticipant}
                onCalculateSplits={handleCalculateSplits}
              />
            </div>
          ) : activeTab === 'resources' ? (
            <ResourcesView
              resources={resources}
              loading={resourcesLoading}
              currentUserId={user.uid}
              isAdmin={isAdmin}
              onSaveResource={handleSaveResource}
              onTogglePinned={handleToggleResourcePinned}
              onDeleteResource={handleDeleteResource}
            />
          ) : activeTab === 'logbook' ? (
            <LogbookView
              entries={logbookEntries}
              loading={logbookLoading}
              onSaveEntry={handleSaveLogbookEntry}
              onDeleteEntry={handleDeleteLogbookEntry}
            />
          ) : activeTab === 'changelog' ? (
            <ChangeLogView />
          ) : activeTab === 'team' ? (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-stone-900">
                    Team &amp; Roster
                  </h1>
                  <p className="text-sm text-stone-500 mt-0.5">
                    Manage members, specialties, and workspace invite codes.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setTeamSwitchOpen(true)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200/80 rounded-xl hover:bg-stone-50 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
                >
                  <PlusCircle className="w-4 h-4 text-stone-600" />
                  Create or Join Team
                </button>
              </div>
              <TeamRosterView
                team={activeTeam}
                members={members}
                opportunities={opportunities}
                currentUserId={user.uid}
                isAdmin={isAdmin}
                onUpdateSettings={(updates: { name: string; currency: CurrencyCode }) =>
                  updateTeamSettings(activeTeam.id, updates)
                }
                onRegenerateInvite={() => regenerateInviteCode(activeTeam, user)}
                onUpdateMember={(member, updates) =>
                  updateMemberDetails(activeTeam.id, member, updates)
                }
              />
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-stone-900">
                    {activeTab === 'hackathons'
                      ? 'Hackathons'
                      : activeTab === 'internships'
                        ? 'Internships'
                        : activeTab === 'urgent'
                          ? 'Urgent Deadlines'
                          : 'All Joined Opportunities'}
                  </h1>
                  <p className="text-sm text-stone-500 mt-0.5">
                    Filter by stage, deadline, fee status, or teammate role.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setImportModalOpen(true)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-stone-700 bg-white border border-stone-200/80 rounded-xl hover:bg-stone-50 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[44px]"
                  >
                    <Download className="w-4 h-4 text-stone-600" />
                    Import
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEditingOpp(null);
                      setDraftOpp(null);
                      setModalOpen(true);
                    }}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#F25C2A] rounded-xl hover:bg-[#e05222] shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[44px]"
                  >
                    <Plus className="w-4 h-4" />
                    Add Opportunity
                  </button>
                </div>
              </div>

              {/* Opportunity Scope Quick Switcher + View Mode (Law of Proximity) */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div
                  role="tablist"
                  aria-label="Opportunity scope"
                  className="inline-flex items-center gap-1 p-1 bg-white border border-stone-200/80 rounded-xl overflow-x-auto max-w-full"
                >
                  {(
                    [
                      { id: 'overview', label: 'All Joined', count: sidebarCounts.all },
                      { id: 'hackathons', label: 'Hackathons', count: sidebarCounts.hackathons },
                      { id: 'internships', label: 'Internships', count: sidebarCounts.internships },
                      { id: 'urgent', label: 'Urgent', count: sidebarCounts.urgent },
                    ] as Array<{ id: SidebarTab; label: string; count: number }>
                  ).map((scope) => {
                    const active = activeTab === scope.id;
                    return (
                      <button
                        key={scope.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveTab(scope.id)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[36px] ${
                          active
                            ? 'bg-stone-900 text-white'
                            : 'text-stone-600 hover:text-stone-900 hover:bg-stone-50'
                        }`}
                      >
                        <span>{scope.label}</span>
                        <span
                          className={`font-mono tabular-nums ${
                            active ? 'text-stone-300' : 'text-stone-500'
                          }`}
                        >
                          {scope.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="inline-flex items-center p-1 bg-stone-100 border border-stone-200/70 rounded-xl shrink-0">
                  <button
                    type="button"
                    onClick={() => setViewMode('table')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[36px] ${
                      viewMode === 'table'
                        ? 'bg-white text-stone-900 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                    Table
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('cards')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[36px] ${
                      viewMode === 'cards'
                        ? 'bg-white text-stone-900 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    Cards
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('calendar')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[36px] ${
                      viewMode === 'calendar'
                        ? 'bg-white text-stone-900 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    <CalendarDays className="w-3.5 h-3.5" />
                    Calendar
                  </button>
                </div>
              </div>

              <MetricsStrip
                opportunities={opportunities}
                defaultCurrency={activeTeam.currency}
              />

              {/* Streamlined Filter Bar (Hick's Law: 3 primary controls upfront, secondary filters expandable) */}
              {(() => {
                const secondaryFilterCount =
                  (statusFilter !== 'active' ? 1 : 0) +
                  (feeFilter !== 'all' ? 1 : 0) +
                  (memberFilter !== 'all' ? 1 : 0);
                const filtersExpanded = showMoreFilters || secondaryFilterCount > 0;

                return (
                  <div className="space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                      <div className="relative flex-1 sm:max-w-sm">
                        <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="search"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search events, organizers, teammates..."
                          className="w-full pl-10 pr-3 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[42px]"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <select
                          aria-label="Filter by deadline urgency"
                          value={urgencyFilter}
                          onChange={(e) => setUrgencyFilter(e.target.value)}
                          className="px-3.5 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[42px]"
                        >
                          <option value="all">Deadline: Any</option>
                          <option value="today">Closes Today</option>
                          <option value="48h">Next 48 Hours</option>
                          <option value="7d">Next 7 Days</option>
                          <option value="overdue">Overdue</option>
                        </select>

                        <select
                          aria-label="Sort opportunities"
                          value={sortBy}
                          onChange={(e) => setSortBy(e.target.value as 'deadline' | 'updated' | 'fee')}
                          className="px-3.5 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[42px]"
                        >
                          <option value="deadline">Sort: Soonest Deadline</option>
                          <option value="fee">Sort: Highest Fee</option>
                          <option value="updated">Sort: Recently Updated</option>
                        </select>

                        <button
                          type="button"
                          aria-expanded={filtersExpanded}
                          onClick={() => setShowMoreFilters((prev) => !prev)}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl border transition-colors cursor-pointer min-h-[42px] whitespace-nowrap shrink-0 ${
                            filtersExpanded || secondaryFilterCount > 0
                              ? 'bg-stone-900 text-white border-stone-900'
                              : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                          }`}
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          <span>More Filters</span>
                          {secondaryFilterCount > 0 && (
                            <span className="font-mono tabular-nums text-[#F25C2A]">
                              {secondaryFilterCount}
                            </span>
                          )}
                        </button>
                      </div>
                    </div>

                    {filtersExpanded && (
                      <div className="p-3 bg-white border border-stone-200/80 rounded-xl flex flex-wrap items-center gap-2.5">
                        <select
                          aria-label="Filter by stage"
                          value={statusFilter}
                          onChange={(e) => setStatusFilter(e.target.value)}
                          className="px-3 py-2 text-xs font-medium text-stone-700 bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[38px]"
                        >
                          <option value="active">Stage: All Active</option>
                          <option value="all">Stage: Include Archived</option>
                          {Object.entries(STATUS_LABELS).map(([val, label]) => (
                            <option key={val} value={val}>
                              Stage: {label}
                            </option>
                          ))}
                        </select>

                        <select
                          aria-label="Filter by fee status"
                          value={feeFilter}
                          onChange={(e) => setFeeFilter(e.target.value)}
                          className="px-3 py-2 text-xs font-medium text-stone-700 bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[38px]"
                        >
                          <option value="all">Fees: All</option>
                          <option value="free">Free Only</option>
                          <option value="paid-events">Paid Events</option>
                          <option value="pending">Has Pending Payments</option>
                        </select>

                        <select
                          aria-label="Filter by teammate"
                          value={memberFilter}
                          onChange={(e) => setMemberFilter(e.target.value)}
                          className="px-3 py-2 text-xs font-medium text-stone-700 bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[38px]"
                        >
                          <option value="all">Teammate: All</option>
                          {members.map((m) => (
                            <option key={m.uid} value={m.uid}>
                              {m.displayName}
                            </option>
                          ))}
                        </select>

                        {secondaryFilterCount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              updateQuery({ status: 'active', fee: 'all', member: 'all' });
                              setShowMoreFilters(false);
                            }}
                            className="px-3 py-2 text-xs font-medium text-stone-600 hover:text-stone-900 cursor-pointer min-h-[38px]"
                          >
                            Reset extra filters
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}


              {dataLoading ? (
                <div className="bg-white border border-stone-200/80 rounded-2xl divide-y divide-stone-200">
                  {[1, 2, 3, 4].map((row) => (
                    <div key={row} className="px-5 py-4 flex items-center justify-between gap-4">
                      <div className="space-y-1.5 flex-1">
                        <div className="h-4 w-56 bg-stone-200 rounded animate-pulse" />
                        <div className="h-3 w-40 bg-stone-100 rounded animate-pulse" />
                      </div>
                      <div className="h-4 w-20 bg-stone-100 rounded animate-pulse" />
                    </div>
                  ))}
                </div>
              ) : filteredOpportunities.length === 0 ? (
                <div className="bg-white border border-stone-200/80 rounded-2xl px-6 py-14 text-center">
                  <h2 className="text-base font-semibold text-stone-900">
                    {opportunities.length === 0
                      ? 'No hackathons or internships logged yet'
                      : 'No opportunities match your filters'}
                  </h2>
                  <p className="text-sm text-stone-500 max-w-md mx-auto mt-1.5">
                    {opportunities.length === 0
                      ? 'Click Add Opportunity to log your first hackathon or internship.'
                      : 'Try clearing your search query or adjusting the dropdown filters.'}
                  </p>

                  <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingOpp(null);
                        setDraftOpp(null);
                        setModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-[#F25C2A] rounded-xl hover:bg-[#e05222] shadow-xs transition-colors cursor-pointer min-h-[44px]"
                    >
                      <Plus className="w-4 h-4" />
                      Add Opportunity
                    </button>

                    <button
                      type="button"
                      onClick={() => setImportModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-stone-700 bg-white border border-stone-200 rounded-xl hover:bg-stone-50 transition-colors cursor-pointer min-h-[44px]"
                    >
                      <Download className="w-4 h-4 text-stone-600" />
                      Import Unstop / Devpost
                    </button>

                    {opportunities.length === 0 && (
                      <button
                        type="button"
                        disabled={seeding}
                        onClick={handleSeedSamples}
                        className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-medium text-stone-700 bg-white border border-stone-200 rounded-xl hover:bg-stone-50 disabled:opacity-60 transition-colors cursor-pointer min-h-[40px]"
                      >
                        <Sparkles className="w-4 h-4 text-[#F25C2A]" />
                        {seeding ? 'Adding examples...' : 'Load 3 Starter Examples'}
                      </button>
                    )}
                  </div>
                </div>
              ) : viewMode === 'table' ? (
                <OpportunityTable
                  opportunities={filteredOpportunities}
                  onSelect={(opp) => setSelectedOppId(opp.id)}
                  onStatusChange={handleStatusChange}
                />
              ) : viewMode === 'cards' ? (
                <OpportunityCards
                  opportunities={filteredOpportunities}
                  onSelect={(opp) => setSelectedOppId(opp.id)}
                />
              ) : (
                <OpportunityCalendar
                  opportunities={filteredOpportunities}
                  onSelect={(opp) => setSelectedOppId(opp.id)}
                />
              )}
            </div>
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (Jakob's Law + Fitts's Law: Home, Events, +Add, Search, More) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-stone-200 grid grid-cols-5 h-16 px-1"
      >
        <a
          href={TAB_TO_PATH.dashboard}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            setActiveTab('dashboard');
          }}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium min-h-[44px] ${
            activeTab === 'dashboard' ? 'text-[#F25C2A]' : 'text-stone-600'
          }`}
        >
          <Home className="w-4 h-4" />
          <span>Home</span>
        </a>

        <a
          href={TAB_TO_PATH.overview}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            setActiveTab('overview');
          }}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium min-h-[44px] ${
            isEventsTab ? 'text-[#F25C2A]' : 'text-stone-600'
          }`}
        >
          <LayoutGrid className="w-4 h-4" />
          <span>Events</span>
        </a>

        <button
          type="button"
          onClick={() => {
            setEditingOpp(null);
            setDraftOpp(null);
            setModalOpen(true);
          }}
          aria-label="Add opportunity"
          className="flex items-center justify-center cursor-pointer"
        >
          <span className="w-12 h-11 rounded-2xl bg-[#F25C2A] hover:bg-[#e05222] text-white shadow-sm flex items-center justify-center transition-colors">
            <Plus className="w-5 h-5" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => setCommandOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-stone-600 min-h-[44px] cursor-pointer"
        >
          <Search className="w-4 h-4" />
          <span>Search</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium min-h-[44px] cursor-pointer ${
            activeTab === 'payments' ||
            activeTab === 'resources' ||
            activeTab === 'logbook' ||
            activeTab === 'matches' ||
            activeTab === 'team'
              ? 'text-[#F25C2A]'
              : 'text-stone-600'
          }`}
        >
          <Menu className="w-4 h-4" />
          <span>More</span>
        </button>
      </nav>

      <CommandPalette
        isOpen={commandOpen}
        opportunities={opportunities}
        onClose={() => setCommandOpen(false)}
        onSelectTab={setActiveTab}
        onSelectOpp={(opp) => setSelectedOppId(opp.id)}
        onAddOpportunity={() => {
          setEditingOpp(null);
          setDraftOpp(null);
          setModalOpen(true);
        }}
        onImportOpportunities={() => setImportModalOpen(true)}
      />

      <NotificationCenter
        isOpen={notifOpen}
        notifications={notifications}
        browserAlertsEnabled={browserAlertsEnabled}
        onClose={() => setNotifOpen(false)}
        onMarkRead={handleMarkNotifRead}
        onMarkAllRead={handleMarkAllNotifsRead}
        onToggleBrowserAlerts={handleToggleBrowserAlerts}
        browserPermissionStatus={browserPermStatus}
        onSelectNotification={handleSelectNotification}
      />

      <OpportunityDrawer
        opportunity={selectedOpp}
        members={members}
        isAdmin={isAdmin}
        currentUserId={user.uid}
        onClose={() => setSelectedOppId(null)}
        onEdit={(opp) => {
          setEditingOpp(opp);
          setModalOpen(true);
        }}
        onStatusChange={handleStatusChange}
        onUpdateParticipants={handleParticipantsUpdate}
        onDelete={handleDeleteOpp}
      />

      <OpportunityModal
        isOpen={modalOpen}
        editingOpp={editingOpp}
        initialDraft={draftOpp}
        members={members}
        defaultCurrency={activeTeam.currency}
        currentUserId={user.uid}
        onClose={() => {
          setModalOpen(false);
          setEditingOpp(null);
          setDraftOpp(null);
        }}
        onSave={handleSaveOpp}
      />

      <PlatformImportModal
        isOpen={importModalOpen}
        existingOpportunities={opportunities}
        defaultCurrency={activeTeam.currency}
        onClose={() => setImportModalOpen(false)}
        onQuickImport={handleQuickPlatformImport}
        onCustomizeImport={(draft) => {
          setImportModalOpen(false);
          setEditingOpp(null);
          setDraftOpp(draft);
          setModalOpen(true);
        }}
      />

      <TeamSwitchModal
        isOpen={teamSwitchOpen}
        user={user}
        onClose={() => setTeamSwitchOpen(false)}
        onTeamReady={handleTeamReady}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}

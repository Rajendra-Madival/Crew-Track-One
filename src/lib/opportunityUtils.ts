import {
  BLUEPRINT_LIMITS,
  CURRENCY_META,
  type CurrencyCode,
  type DeadlineInfo,
  type FeeSummary,
  type Opportunity,
  type OpportunityInput,
  type OpportunityParticipant,
  type ParticipationMode,
} from '../types/tracker';

export function getDeadlineInfo(lastDateStr: string): DeadlineInfo {
  if (!lastDateStr || !/^\d{4}-\d{2}-\d{2}$/.test(lastDateStr)) {
    return {
      daysLeft: null,
      label: 'No deadline',
      formattedDate: 'TBD',
      urgency: 'none',
    };
  }

  const [y, m, d] = lastDateStr.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffMs = target.getTime() - today.getTime();
  const daysLeft = Math.round(diffMs / (1000 * 60 * 60 * 24));

  const formattedDate = target.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  if (daysLeft < 0) {
    return {
      daysLeft,
      label: `${Math.abs(daysLeft)}d overdue`,
      formattedDate,
      urgency: 'overdue',
    };
  }
  if (daysLeft === 0) {
    return {
      daysLeft: 0,
      label: 'Closes today',
      formattedDate,
      urgency: 'critical',
    };
  }
  if (daysLeft <= 2) {
    return {
      daysLeft,
      label: `Due in ${daysLeft}d`,
      formattedDate,
      urgency: 'critical',
    };
  }
  if (daysLeft <= 7) {
    return {
      daysLeft,
      label: `Due in ${daysLeft}d`,
      formattedDate,
      urgency: 'soon',
    };
  }
  return {
    daysLeft,
    label: `${daysLeft}d left`,
    formattedDate,
    urgency: 'upcoming',
  };
}

export function formatMoney(amount: number, currency: CurrencyCode): string {
  const symbol = CURRENCY_META[currency]?.symbol ?? '';
  const rounded = Math.round(amount * 100) / 100;
  return `${symbol}${rounded.toLocaleString('en-US', {
    minimumFractionDigits: Number.isInteger(rounded) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function calculateFeeSummary(opp: Pick<Opportunity, 'isFree' | 'feeAmount' | 'feePerMember' | 'participants'>): FeeSummary {
  if (opp.isFree || opp.feeAmount <= 0) {
    return {
      totalTeamFee: 0,
      perMemberSuggested: 0,
      paidAmount: 0,
      pendingAmount: 0,
      waivedAmount: 0,
      paidCount: opp.participants.filter((p) => p.paymentStatus === 'paid').length,
      pendingCount: 0,
      waivedCount: opp.participants.filter((p) => p.paymentStatus === 'waived').length,
    };
  }

  const count = Math.max(1, opp.participants.length);
  const totalTeamFee = opp.feePerMember ? opp.feeAmount * count : opp.feeAmount;
  const perMemberSuggested = opp.feePerMember
    ? opp.feeAmount
    : Math.round((opp.feeAmount / count) * 100) / 100;

  let paidAmount = 0;
  let pendingAmount = 0;
  let waivedAmount = 0;
  let paidCount = 0;
  let pendingCount = 0;
  let waivedCount = 0;

  for (const participant of opp.participants) {
    const share = Number.isFinite(participant.feeShare) ? Math.max(0, participant.feeShare) : 0;
    if (participant.paymentStatus === 'paid') {
      paidAmount += share;
      paidCount += 1;
    } else if (participant.paymentStatus === 'waived') {
      waivedAmount += share;
      waivedCount += 1;
    } else {
      pendingAmount += share;
      pendingCount += 1;
    }
  }

  return {
    totalTeamFee,
    perMemberSuggested,
    paidAmount,
    pendingAmount,
    waivedAmount,
    paidCount,
    pendingCount,
    waivedCount,
  };
}

export function toInputDate(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    const year = parsed.getUTCFullYear();
    if (year >= 2000 && year <= 2100) {
      return `${year}-${String(parsed.getUTCMonth() + 1).padStart(2, '0')}-${String(parsed.getUTCDate()).padStart(2, '0')}`;
    }
  }
  return '';
}

export type SplitStatusMode = 'preserve-paid' | 'reset-pending' | 'keep';

export function rebalanceParticipantShares(
  participants: OpportunityParticipant[],
  isFree: boolean,
  feeAmount: number,
  feePerMember: boolean,
  statusMode: SplitStatusMode | boolean = 'preserve-paid',
): OpportunityParticipant[] {
  if (participants.length === 0) return [];
  const safeFee = Number.isFinite(feeAmount) ? Math.max(0, feeAmount) : 0;
  const resolvedMode: SplitStatusMode =
    typeof statusMode === 'boolean' ? (statusMode ? 'preserve-paid' : 'keep') : statusMode;

  const resolvePaidStatus = (current: OpportunityParticipant['paymentStatus']) => {
    if (resolvedMode === 'keep') return current;
    if (resolvedMode === 'reset-pending') return 'pending' as const;
    return current === 'paid' ? ('paid' as const) : ('pending' as const);
  };

  if (isFree || safeFee <= 0) {
    return participants.map((p) => ({
      ...p,
      feeShare: 0,
      paymentStatus: resolvedMode === 'keep' ? p.paymentStatus : 'waived',
    }));
  }

  if (feePerMember) {
    const perPerson = Math.round(safeFee * 100) / 100;
    return participants.map((p) => ({
      ...p,
      feeShare: perPerson,
      paymentStatus: resolvePaidStatus(p.paymentStatus),
    }));
  }

  // Distribute flat team fee evenly across participants with exact cent remainder handling
  const count = participants.length;
  const totalCents = Math.round(safeFee * 100);
  const baseCents = Math.floor(totalCents / count);
  const remainderCents = totalCents - baseCents * count;

  return participants.map((p, index) => {
    const cents = baseCents + (index < remainderCents ? 1 : 0);
    return {
      ...p,
      feeShare: cents / 100,
      paymentStatus: resolvePaidStatus(p.paymentStatus),
    };
  });
}

export function sanitizeParticipants(
  rawParticipants: OpportunityParticipant[],
  isFree: boolean,
): OpportunityParticipant[] {
  const clampStr = (val: string, max: number) => (val ?? '').trim().slice(0, max);
  const safeNum = (val: number, min: number, max: number) => {
    if (!Number.isFinite(val)) return min;
    return Math.min(max, Math.max(min, val));
  };

  return (rawParticipants ?? [])
    .slice(0, BLUEPRINT_LIMITS.PARTICIPANTS_MAX)
    .map((p) => ({
      uid: clampStr(p.uid, 128),
      name: clampStr(p.name, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX) || 'Teammate',
      role: clampStr(p.role, 60) || 'Member',
      feeShare: isFree ? 0 : Math.round(safeNum(p.feeShare, 0, BLUEPRINT_LIMITS.MAX_FEE) * 100) / 100,
      paymentStatus: ['paid', 'pending', 'waived'].includes(p.paymentStatus)
        ? p.paymentStatus
        : isFree
          ? 'waived'
          : 'pending',
    }));
}

export function sanitizeOpportunityInput(input: OpportunityInput): OpportunityInput {
  const clampStr = (val: string, max: number) => (val ?? '').trim().slice(0, max);
  const safeNum = (val: number, min: number, max: number) => {
    if (!Number.isFinite(val)) return min;
    return Math.min(max, Math.max(min, val));
  };

  const teamSizeMin = Math.round(safeNum(input.teamSizeMin, 1, 50));
  const teamSizeMax = Math.max(teamSizeMin, Math.round(safeNum(input.teamSizeMax, teamSizeMin, 50)));
  const isFree = Boolean(input.isFree);
  const feeAmount = isFree ? 0 : Math.round(safeNum(input.feeAmount, 0, BLUEPRINT_LIMITS.MAX_FEE) * 100) / 100;
  const currency: CurrencyCode = ['INR', 'USD', 'EUR', 'GBP', 'SGD'].includes(input.currency)
    ? input.currency
    : 'INR';
  const mode: ParticipationMode = ['online', 'in-person', 'hybrid'].includes(input.mode)
    ? input.mode
    : 'online';

  const participants = sanitizeParticipants(input.participants ?? [], isFree);

  return {
    title: clampStr(input.title, BLUEPRINT_LIMITS.TITLE_MAX) || 'Untitled Opportunity',
    type: input.type === 'internship' ? 'internship' : 'hackathon',
    organizer: clampStr(input.organizer, BLUEPRINT_LIMITS.ORGANIZER_MAX),
    status: ['researching', 'registered', 'submitted', 'shortlisted', 'selected', 'archived'].includes(input.status)
      ? input.status
      : 'researching',
    lastDate: clampStr(input.lastDate, BLUEPRINT_LIMITS.DATE_MAX),
    eventStartDate: clampStr(input.eventStartDate, BLUEPRINT_LIMITS.DATE_MAX),
    eventEndDate: clampStr(input.eventEndDate, BLUEPRINT_LIMITS.DATE_MAX),
    isFree,
    feeAmount,
    currency,
    feePerMember: Boolean(input.feePerMember),
    rewardSummary: clampStr(input.rewardSummary, BLUEPRINT_LIMITS.REWARD_MAX),
    mode,
    location: clampStr(input.location, BLUEPRINT_LIMITS.LOCATION_MAX),
    officialUrl: clampStr(input.officialUrl, BLUEPRINT_LIMITS.URL_MAX),
    submissionUrl: clampStr(input.submissionUrl, BLUEPRINT_LIMITS.URL_MAX),
    teamSizeMin,
    teamSizeMax,
    tracks: clampStr(input.tracks, BLUEPRINT_LIMITS.TRACKS_MAX),
    notes: clampStr(input.notes, BLUEPRINT_LIMITS.NOTES_MAX),
    participants,
  };
}

export function formatEventWindow(start: string, end: string): string {
  const fmt = (s: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
  };
  if (start && end && start !== end) return `${fmt(start)} – ${fmt(end)}`;
  if (start) return fmt(start);
  if (end) return `Ends ${fmt(end)}`;
  return 'Dates TBD';
}

import { formatMoney, getDeadlineInfo } from './opportunityUtils';
import type { AppNotification, Opportunity } from '../types/tracker';

export function buildWorkspaceNotifications(
  opportunities: Opportunity[],
  currentUserId: string,
  readIds: Set<string>,
): AppNotification[] {
  const alerts: AppNotification[] = [];

  for (const opp of opportunities) {
    if (opp.status === 'archived') continue;

    const deadline = getDeadlineInfo(opp.lastDate);
    if (deadline.daysLeft !== null && deadline.daysLeft <= 7) {
      const id = `deadline:${opp.id}:${opp.lastDate}`;
      let severity: AppNotification['severity'] = 'warning';
      let title = `${opp.title} closes in ${deadline.daysLeft}d`;

      if (deadline.daysLeft < 0) {
        severity = 'critical';
        title = `${opp.title} deadline passed (${Math.abs(deadline.daysLeft)}d ago)`;
      } else if (deadline.daysLeft === 0) {
        severity = 'critical';
        title = `${opp.title} closes today`;
      } else if (deadline.daysLeft <= 2) {
        severity = 'critical';
      }

      alerts.push({
        id,
        category: 'deadline',
        severity,
        title,
        detail: `${opp.type === 'hackathon' ? 'Hackathon' : 'Internship'} · Last date ${deadline.formattedDate}`,
        opportunityId: opp.id,
        read: readIds.has(id),
      });
    }

    if (!opp.isFree && opp.feeAmount > 0) {
      const myShare = opp.participants.find(
        (p) => p.uid === currentUserId && p.paymentStatus === 'pending' && p.feeShare > 0,
      );
      if (myShare) {
        const id = `pay-self:${opp.id}:${myShare.feeShare}`;
        alerts.push({
          id,
          category: 'payment',
          severity: 'warning',
          title: `Your fee share is pending for ${opp.title}`,
          detail: `${formatMoney(myShare.feeShare, opp.currency)} due · Role: ${myShare.role}`,
          opportunityId: opp.id,
          targetTab: 'payments',
          read: readIds.has(id),
        });
      } else {
        const pendingOthers = opp.participants.filter((p) => p.paymentStatus === 'pending');
        if (pendingOthers.length > 0) {
          const pendingTotal = pendingOthers.reduce((acc, p) => acc + (p.feeShare || 0), 0);
          if (pendingTotal > 0) {
            const id = `pay-team:${opp.id}:${pendingOthers.length}:${pendingTotal}`;
            alerts.push({
              id,
              category: 'payment',
              severity: 'info',
              title: `${pendingOthers.length} pending fee ${pendingOthers.length === 1 ? 'share' : 'shares'} on ${opp.title}`,
              detail: `${formatMoney(pendingTotal, opp.currency)} awaiting collection`,
              opportunityId: opp.id,
              targetTab: 'payments',
              read: readIds.has(id),
            });
          }
        }
      }
    }
  }

  const severityOrder = { critical: 0, warning: 1, info: 2 };
  return alerts.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);
}

const READ_STORAGE_PREFIX = 'crewtrack_read_alerts_';
const PUSH_PREF_KEY = 'crewtrack_browser_alerts';

export function loadReadAlertIds(teamId: string): Set<string> {
  try {
    const raw = localStorage.getItem(`${READ_STORAGE_PREFIX}${teamId}`);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

export function saveReadAlertIds(teamId: string, ids: Set<string>): void {
  try {
    localStorage.setItem(`${READ_STORAGE_PREFIX}${teamId}`, JSON.stringify([...ids].slice(-200)));
  } catch {
    // Ignore storage quota errors
  }
}

export function getBrowserAlertsPreference(): boolean {
  try {
    return localStorage.getItem(PUSH_PREF_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setBrowserAlertsPreference(enabled: boolean): void {
  try {
    localStorage.setItem(PUSH_PREF_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore
  }
}

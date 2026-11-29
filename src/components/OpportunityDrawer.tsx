import React, { useEffect, useState } from 'react';
import {
  Calendar,
  CalendarPlus,
  Download,
  ExternalLink,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  UserMinus,
  X,
} from 'lucide-react';
import {
  buildGoogleCalendarUrl,
  downloadOpportunityIcs,
  getCalendarTargets,
  type CalendarExportTarget,
} from '../lib/calendarExport';
import {
  calculateFeeSummary,
  formatEventWindow,
  formatMoney,
  getDeadlineInfo,
  rebalanceParticipantShares,
} from '../lib/opportunityUtils';
import {
  ROLE_SUGGESTIONS,
  STATUS_LABELS,
  type Opportunity,
  type OpportunityParticipant,
  type OpportunityStatus,
  type PaymentStatus,
  type TeamMember,
} from '../types/tracker';
import { DropdownWithCustom } from './DropdownWithCustom';

interface OpportunityDrawerProps {
  opportunity: Opportunity | null;
  members: TeamMember[];
  isAdmin: boolean;
  currentUserId: string;
  onClose: () => void;
  onEdit: (opp: Opportunity) => void;
  onStatusChange: (oppId: string, status: OpportunityStatus) => Promise<void>;
  onUpdateParticipants: (oppId: string, participants: OpportunityParticipant[]) => Promise<void>;
  onDelete: (oppId: string) => Promise<void>;
}

export const OpportunityDrawer: React.FC<OpportunityDrawerProps> = ({
  opportunity,
  members,
  isAdmin,
  currentUserId,
  onClose,
  onEdit,
  onStatusChange,
  onUpdateParticipants,
  onDelete,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [selectedMemberToAdd, setSelectedMemberToAdd] = useState('');
  const [customMemberName, setCustomMemberName] = useState('');
  const [customMemberRole, setCustomMemberRole] = useState('Team Lead');
  const [calendarTarget, setCalendarTarget] = useState<CalendarExportTarget>('deadline');
  const [drawerError, setDrawerError] = useState('');

  useEffect(() => {
    if (!opportunity) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [opportunity, onClose]);

  if (!opportunity) return null;

  const deadline = getDeadlineInfo(opportunity.lastDate);
  const feeSummary = calculateFeeSummary(opportunity);
  const calendarTargets = getCalendarTargets(opportunity);
  const effectiveCalendarTarget: CalendarExportTarget =
    calendarTarget === 'event' && calendarTargets.hasEventWindow
      ? 'event'
      : calendarTargets.hasDeadline
        ? 'deadline'
        : 'event';
  const googleCalUrl = buildGoogleCalendarUrl(opportunity, effectiveCalendarTarget);
  const isArchivedLocked = opportunity.status === 'archived' && !isAdmin;
  const canDelete = isAdmin || opportunity.createdBy === currentUserId;

  const assignedUids = new Set(opportunity.participants.map((p) => p.uid));
  const unassignedMembers = members.filter((m) => !assignedUids.has(m.uid));

  const persistParticipants = async (next: OpportunityParticipant[]) => {
    setDrawerError('');
    setBusy(true);
    try {
      await onUpdateParticipants(opportunity.id, next);
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : 'Failed to update teammates.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddAssignedMember = async () => {
    if (opportunity.participants.length >= 15) return;

    let newParticipant: OpportunityParticipant | null = null;
    if (selectedMemberToAdd) {
      const m = members.find((item) => item.uid === selectedMemberToAdd);
      if (m) {
        newParticipant = {
          uid: m.uid,
          name: m.displayName,
          role: m.specialty || customMemberRole || 'Full-Stack',
          feeShare: 0,
          paymentStatus: opportunity.isFree ? 'waived' : 'pending',
        };
      }
    } else if (customMemberName.trim()) {
      newParticipant = {
        uid: `ext-${Date.now().toString(36)}`,
        name: customMemberName.trim().slice(0, 120),
        role: customMemberRole.trim() || 'Full-Stack',
        feeShare: 0,
        paymentStatus: opportunity.isFree ? 'waived' : 'pending',
      };
    }

    if (!newParticipant) return;

    const merged = [...opportunity.participants, newParticipant];
    const rebalanced = rebalanceParticipantShares(
      merged,
      opportunity.isFree,
      opportunity.feeAmount,
      opportunity.feePerMember,
    );
    setSelectedMemberToAdd('');
    setCustomMemberName('');
    await persistParticipants(rebalanced);
  };

  const handleRemoveParticipant = async (uid: string) => {
    const filtered = opportunity.participants.filter((p) => p.uid !== uid);
    const rebalanced = rebalanceParticipantShares(
      filtered,
      opportunity.isFree,
      opportunity.feeAmount,
      opportunity.feePerMember,
    );
    await persistParticipants(rebalanced);
  };

  const handleUpdateParticipantField = async (
    uid: string,
    patch: Partial<OpportunityParticipant>,
  ) => {
    const next = opportunity.participants.map((p) => (p.uid === uid ? { ...p, ...patch } : p));
    await persistParticipants(next);
  };

  const handleSplitEvenly = async () => {
    const rebalanced = rebalanceParticipantShares(
      opportunity.participants,
      opportunity.isFree,
      opportunity.feeAmount,
      opportunity.feePerMember,
    );
    await persistParticipants(rebalanced);
  };

  const handleDeleteClick = async () => {
    setBusy(true);
    setDrawerError('');
    try {
      await onDelete(opportunity.id);
      setConfirmDelete(false);
      onClose();
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : 'Unable to delete opportunity.');
    } finally {
      setBusy(false);
    }
  };

  const deadlineTone =
    deadline.urgency === 'overdue' || deadline.urgency === 'critical'
      ? 'text-red-600'
      : deadline.urgency === 'soon'
        ? 'text-[#F25C2A]'
        : 'text-stone-900';

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-stone-900/25 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        aria-label="Opportunity details"
        className="relative z-10 w-full sm:max-w-2xl bg-white border-l border-stone-200 h-full flex flex-col overflow-hidden"
      >
        <header className="px-5 sm:px-6 py-4 border-b border-stone-200/80 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <p className="text-xs font-medium text-stone-500 capitalize">
              {[opportunity.type, opportunity.mode, opportunity.location]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <h2 className="text-lg sm:text-xl font-bold text-stone-900 mt-1 text-balance">
              {opportunity.title}
            </h2>
            {opportunity.organizer && (
              <p className="text-sm text-stone-600 mt-0.5">{opportunity.organizer}</p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isArchivedLocked && (
              <button
                type="button"
                onClick={() => onEdit(opportunity)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-xl hover:bg-stone-50 transition-colors cursor-pointer min-h-[40px]"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close details"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-xl transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-6 space-y-8">
          {drawerError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
              {drawerError}
            </div>
          )}

          {isArchivedLocked && (
            <div className="p-3 bg-stone-100 border border-stone-200 rounded-xl text-xs text-stone-600">
              This opportunity is archived. Only workspace admins can modify or restore archived
              entries.
            </div>
          )}

          {/* Key Info Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-6 border-b border-stone-200/80">
            <div>
              <span className="text-xs text-stone-500 block">Last Date</span>
              <span className={`text-sm font-mono tabular-nums font-semibold mt-0.5 block ${deadlineTone}`}>
                {deadline.label}
              </span>
              <span className="text-xs text-stone-500 font-mono tabular-nums">
                {deadline.formattedDate}
              </span>
            </div>

            <div>
              <span className="text-xs text-stone-500 block">Event Window</span>
              <span className="text-sm font-medium text-stone-900 mt-0.5 block font-mono tabular-nums">
                {formatEventWindow(opportunity.eventStartDate, opportunity.eventEndDate)}
              </span>
              <span className="text-xs text-stone-500">
                Team size: {opportunity.teamSizeMin}–{opportunity.teamSizeMax}
              </span>
            </div>

            <div>
              <span className="text-xs text-stone-500 block">Registration Fee</span>
              <span className="text-sm font-mono tabular-nums font-semibold text-stone-900 mt-0.5 block">
                {opportunity.isFree
                  ? 'Free'
                  : formatMoney(feeSummary.totalTeamFee, opportunity.currency)}
              </span>
              <span className="text-xs text-stone-500">
                {opportunity.isFree
                  ? 'No cost'
                  : opportunity.feePerMember
                    ? `${formatMoney(opportunity.feeAmount, opportunity.currency)} / person`
                    : 'Flat team fee'}
              </span>
            </div>

            <div>
              <label htmlFor="drawer-stage" className="text-xs text-stone-500 block">
                Current Stage
              </label>
              <select
                id="drawer-stage"
                disabled={isArchivedLocked || busy}
                value={opportunity.status}
                onChange={(e) => onStatusChange(opportunity.id, e.target.value as OpportunityStatus)}
                className="mt-1 w-full text-xs font-medium text-stone-900 bg-white border border-stone-200 rounded-lg px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-stone-900 disabled:opacity-60"
              >
                {Object.entries(STATUS_LABELS).map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Links, Rewards & Notes */}
          <section className="space-y-4">
            <h3 className="text-sm font-semibold text-stone-900">Important Information</h3>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-stone-500">Prize Pool / Stipend</dt>
                <dd className="text-stone-900 font-medium mt-0.5">
                  {opportunity.rewardSummary || 'Not specified'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-stone-500">Tracks / Focus Areas</dt>
                <dd className="text-stone-900 mt-0.5">{opportunity.tracks || 'Open / General'}</dd>
              </div>
            </dl>

            {(opportunity.officialUrl || opportunity.submissionUrl || calendarTargets.hasAnyDate) && (
              <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {(opportunity.officialUrl || opportunity.submissionUrl) && (
                  <div className="space-y-2">
                    <span className="text-xs font-medium text-stone-500 block">
                      Event &amp; Submission Links
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {opportunity.officialUrl && (
                        <a
                          href={opportunity.officialUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#F25C2A] rounded-xl hover:bg-[#e05222] transition-colors min-h-[40px]"
                        >
                          Official Event Page
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      {opportunity.submissionUrl && (
                        <a
                          href={opportunity.submissionUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-xl hover:bg-stone-50 transition-colors min-h-[40px]"
                        >
                          Submission / Repo
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {calendarTargets.hasAnyDate && (
                  <div className="space-y-2">
                    <span className="text-xs font-medium text-stone-500 block">
                      Add to Calendar
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {calendarTargets.hasDeadline && calendarTargets.hasEventWindow && (
                        <select
                          aria-label="Choose date to export to calendar"
                          value={effectiveCalendarTarget}
                          onChange={(e) => setCalendarTarget(e.target.value as CalendarExportTarget)}
                          className="text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[40px]"
                        >
                          <option value="deadline">Deadline Date</option>
                          <option value="event">Event Dates</option>
                        </select>
                      )}

                      {googleCalUrl && (
                        <a
                          href={googleCalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-xl hover:bg-stone-50 transition-colors min-h-[40px]"
                        >
                          <CalendarPlus className="w-3.5 h-3.5 text-[#F25C2A]" />
                          Google Calendar
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => downloadOpportunityIcs(opportunity, 'all')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-xl hover:bg-stone-50 transition-colors cursor-pointer min-h-[40px]"
                      >
                        <Download className="w-3.5 h-3.5 text-stone-600" />
                        Export .ics
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {opportunity.notes && (
              <div className="pt-2">
                <span className="text-xs text-stone-500 block mb-1.5">Team Notes &amp; Checklist</span>
                <div className="p-4 bg-stone-50/80 border border-stone-200/80 rounded-2xl text-sm text-stone-700 whitespace-pre-wrap leading-relaxed">
                  {opportunity.notes}
                </div>
              </div>
            )}
          </section>

          {/* Teammates & Fee Split Ledger */}
          <section className="space-y-4 pt-6 border-t border-stone-200/80">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-stone-900">Teammates &amp; Fee Split</h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  {opportunity.isFree
                    ? `${opportunity.participants.length} assigned · No registration fee`
                    : `${formatMoney(feeSummary.paidAmount, opportunity.currency)} paid · ${formatMoney(feeSummary.pendingAmount, opportunity.currency)} pending`}
                </p>
              </div>
              {!opportunity.isFree && opportunity.participants.length > 0 && !isArchivedLocked && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSplitEvenly}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-xl hover:bg-stone-50 transition-colors cursor-pointer min-h-[36px]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Split Evenly
                </button>
              )}
            </div>

            {opportunity.participants.length === 0 ? (
              <p className="text-sm text-stone-500 py-4 border border-dashed border-stone-200 rounded-2xl text-center">
                No teammates assigned to this opportunity yet. Add members below.
              </p>
            ) : (
              <div className="border border-stone-200/80 rounded-2xl divide-y divide-stone-100">
                {opportunity.participants.map((p) => (
                  <div
                    key={p.uid}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="text-sm font-medium text-stone-900 truncate">{p.name}</p>
                      <div className="sm:w-48">
                        <DropdownWithCustom
                          compact
                          disabled={isArchivedLocked || busy}
                          ariaLabel={`Role for ${p.name}`}
                          value={p.role}
                          options={ROLE_SUGGESTIONS}
                          onChange={(nextRole) => {
                            if (nextRole !== p.role) {
                              handleUpdateParticipantField(p.uid, { role: nextRole || 'Member' });
                            }
                          }}
                          maxLength={60}
                          placeholder="Custom role..."
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {!opportunity.isFree && (
                        <input
                          key={`${p.uid}-${p.feeShare}`}
                          type="number"
                          min={0}
                          step="any"
                          disabled={isArchivedLocked || busy}
                          defaultValue={p.feeShare}
                          onBlur={(e) => {
                            const parsed = parseFloat(e.target.value);
                            if (Number.isFinite(parsed) && parsed >= 0 && parsed !== p.feeShare) {
                              handleUpdateParticipantField(p.uid, { feeShare: parsed });
                            }
                          }}
                          aria-label={`Fee share for ${p.name}`}
                          className="w-20 text-right text-xs font-mono tabular-nums text-stone-900 bg-white border border-stone-200 rounded-lg px-2 py-2 focus:outline-none focus:ring-2 focus:ring-stone-900"
                        />
                      )}

                      <select
                        disabled={isArchivedLocked || busy}
                        value={p.paymentStatus}
                        onChange={(e) =>
                          handleUpdateParticipantField(p.uid, {
                            paymentStatus: e.target.value as PaymentStatus,
                          })
                        }
                        aria-label={`Payment status for ${p.name}`}
                        className={`text-xs font-medium border rounded-lg px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-stone-900 ${
                          p.paymentStatus === 'paid'
                            ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                            : p.paymentStatus === 'waived'
                              ? 'text-stone-600 bg-stone-50 border-stone-200'
                              : 'text-[#c94418] bg-[#F25C2A]/10 border-[#F25C2A]/25'
                        }`}
                      >
                        <option value="pending">Pending</option>
                        <option value="paid">Paid</option>
                        <option value="waived">Waived</option>
                      </select>

                      {!isArchivedLocked && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleRemoveParticipant(p.uid)}
                          title={`Remove ${p.name}`}
                          aria-label={`Remove ${p.name}`}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center text-stone-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors cursor-pointer"
                        >
                          <UserMinus className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {!isArchivedLocked && opportunity.participants.length < 15 && (
              <div className="pt-2 flex flex-col sm:flex-row gap-2">
                {unassignedMembers.length > 0 ? (
                  <select
                    value={selectedMemberToAdd}
                    onChange={(e) => setSelectedMemberToAdd(e.target.value)}
                    aria-label="Select teammate to assign"
                    className="flex-1 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[42px]"
                  >
                    <option value="">Choose team member...</option>
                    {unassignedMembers.map((m) => (
                      <option key={m.uid} value={m.uid}>
                        {m.displayName} ({m.specialty || 'Member'})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={customMemberName}
                    onChange={(e) => setCustomMemberName(e.target.value)}
                    placeholder="Add participant name"
                    className="flex-1 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[42px]"
                  />
                )}

                <div className="sm:w-44">
                  <DropdownWithCustom
                    ariaLabel="Participant role"
                    value={customMemberRole}
                    options={ROLE_SUGGESTIONS}
                    onChange={setCustomMemberRole}
                    maxLength={60}
                    placeholder="Custom role..."
                  />
                </div>

                <button
                  type="button"
                  disabled={busy || (!selectedMemberToAdd && !customMemberName.trim())}
                  onClick={handleAddAssignedMember}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-stone-900 rounded-xl hover:bg-stone-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap min-h-[40px]"
                >
                  <Plus className="w-4 h-4" />
                  Assign
                </button>
              </div>
            )}
          </section>

          {/* Footer Delete Zone */}
          {canDelete && (
            <section className="pt-6 border-t border-stone-200/80 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-xs text-stone-500">
                <Calendar className="w-3.5 h-3.5" />
                <span>
                  {opportunity.isFree
                    ? 'Free entry'
                    : `Total team obligation: ${formatMoney(feeSummary.totalTeamFee, opportunity.currency)}`}
                </span>
              </div>

              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 hover:text-red-700 cursor-pointer py-2"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete opportunity
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-red-600 font-medium">Confirm delete?</span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleDeleteClick}
                    className="px-3 py-1.5 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 cursor-pointer"
                  >
                    Yes, delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-3 py-1.5 text-xs font-medium text-stone-600 bg-stone-100 rounded-lg hover:bg-stone-200 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </section>
          )}
        </div>
      </aside>
    </div>
  );
};

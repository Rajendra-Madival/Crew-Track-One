import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, Check, ExternalLink, RefreshCw } from 'lucide-react';
import {
  calculateFeeSummary,
  formatMoney,
  getDeadlineInfo,
  rebalanceParticipantShares,
  type SplitStatusMode,
} from '../lib/opportunityUtils';
import type {
  CurrencyCode,
  Opportunity,
  OpportunityParticipant,
  PaymentStatus,
  TeamMember,
} from '../types/tracker';

interface PaymentsMonitorViewProps {
  opportunities: Opportunity[];
  members: TeamMember[];
  defaultCurrency: CurrencyCode;
  onSelectOpp: (opp: Opportunity) => void;
  onUpdateParticipantPayment: (
    opp: Opportunity,
    participantUid: string,
    patch: Partial<OpportunityParticipant>,
  ) => Promise<void>;
  onCalculateSplits: (
    oppId: string,
    params: {
      isFree: boolean;
      feeAmount: number;
      feePerMember: boolean;
      participants: OpportunityParticipant[];
    },
  ) => Promise<void>;
}

function formatHumanError(err: unknown): string {
  if (!(err instanceof Error)) return 'Unable to update fee splits.';
  try {
    const parsed = JSON.parse(err.message);
    if (parsed?.error) return String(parsed.error);
  } catch {
    // Plain error string
  }
  return err.message;
}

export const PaymentsMonitorView: React.FC<PaymentsMonitorViewProps> = ({
  opportunities,
  members,
  defaultCurrency,
  onSelectOpp,
  onUpdateParticipantPayment,
  onCalculateSplits,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentStatus>('all');
  const [memberFilter, setMemberFilter] = useState<string>('all');
  const [oppFilter, setOppFilter] = useState<string>('all');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Calculate Splits state
  const activeOpps = useMemo(
    () => opportunities.filter((o) => o.status !== 'archived'),
    [opportunities],
  );

  const paidOpps = useMemo(
    () => activeOpps.filter((o) => !o.isFree && o.feeAmount > 0),
    [activeOpps],
  );

  const splitCandidateOpps = useMemo(() => {
    const freeOpps = activeOpps.filter((o) => o.isFree || o.feeAmount <= 0);
    return [...paidOpps, ...freeOpps];
  }, [activeOpps, paidOpps]);

  const [selectedSplitOppId, setSelectedSplitOppId] = useState<string>('');
  const [splitFeeInput, setSplitFeeInput] = useState<string>('0');
  const [splitPerMember, setSplitPerMember] = useState<boolean>(false);
  const [splitStatusMode, setSplitStatusMode] = useState<SplitStatusMode>('preserve-paid');
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [splitBusy, setSplitBusy] = useState(false);
  const [batchBusy, setBatchBusy] = useState(false);
  const [splitFeedback, setSplitFeedback] = useState<{
    tone: 'success' | 'error';
    message: string;
  } | null>(null);

  // Keep selectedSplitOppId pointing at a valid active opportunity
  useEffect(() => {
    if (splitCandidateOpps.length === 0) {
      setSelectedSplitOppId('');
      return;
    }
    const stillExists = splitCandidateOpps.some((o) => o.id === selectedSplitOppId);
    if (!stillExists) {
      setSelectedSplitOppId(splitCandidateOpps[0].id);
    }
  }, [splitCandidateOpps, selectedSplitOppId]);

  const selectedSplitOpp = useMemo(
    () => splitCandidateOpps.find((o) => o.id === selectedSplitOppId) ?? null,
    [splitCandidateOpps, selectedSplitOppId],
  );

  // Sync calculator controls whenever the chosen event changes
  useEffect(() => {
    if (!selectedSplitOpp) return;
    setSplitFeeInput(String(selectedSplitOpp.isFree ? 0 : selectedSplitOpp.feeAmount));
    setSplitPerMember(Boolean(selectedSplitOpp.feePerMember));
    if (selectedSplitOpp.participants.length > 0) {
      setSelectedUids(selectedSplitOpp.participants.map((p) => p.uid));
    } else {
      setSelectedUids(members.slice(0, 15).map((m) => m.uid));
    }
  }, [selectedSplitOpp?.id]);

  // Combined roster for the selected event (workspace members + any external participants on that event)
  const selectableRoster = useMemo(() => {
    const map = new Map<
      string,
      { uid: string; name: string; defaultRole: string; existing?: OpportunityParticipant }
    >();

    const existingMap = new Map(
      (selectedSplitOpp?.participants ?? []).map((p) => [p.uid, p]),
    );

    for (const m of members) {
      map.set(m.uid, {
        uid: m.uid,
        name: m.displayName,
        defaultRole: m.specialty || (selectedSplitOpp?.type === 'internship' ? 'Applicant' : 'Member'),
        existing: existingMap.get(m.uid),
      });
    }

    for (const p of selectedSplitOpp?.participants ?? []) {
      if (!map.has(p.uid)) {
        map.set(p.uid, {
          uid: p.uid,
          name: p.name,
          defaultRole: p.role || 'Member',
          existing: p,
        });
      }
    }

    return [...map.values()];
  }, [members, selectedSplitOpp]);

  const unbalancedPaidOpps = useMemo(() => {
    return paidOpps.filter((opp) => {
      if (opp.participants.length === 0) return false;
      const summary = calculateFeeSummary(opp);
      const actualAssigned = opp.participants.reduce(
        (sum, p) => sum + (Number.isFinite(p.feeShare) ? p.feeShare : 0),
        0,
      );
      const hasWaivedOnPaid = opp.participants.some((p) => p.paymentStatus === 'waived');
      return Math.abs(actualAssigned - summary.totalTeamFee) > 0.02 || hasWaivedOnPaid;
    });
  }, [paidOpps]);

  const parsedSplitFee = Math.max(0, parseFloat(splitFeeInput) || 0);
  const splitCurrency = selectedSplitOpp?.currency ?? defaultCurrency;
  const activeParticipantCount = selectedUids.length;
  const totalFeePreview = splitPerMember
    ? parsedSplitFee * activeParticipantCount
    : parsedSplitFee;
  const perMemberPreview =
    activeParticipantCount > 0
      ? splitPerMember
        ? parsedSplitFee
        : parsedSplitFee / activeParticipantCount
      : 0;

  const toggleSplitMember = (uid: string) => {
    setSplitFeedback(null);
    setSelectedUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : prev.length < 15 ? [...prev, uid] : prev,
    );
  };

  const handleCalculateSplits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSplitOpp) return;
    setSplitFeedback(null);

    if (selectedUids.length === 0) {
      setSplitFeedback({
        tone: 'error',
        message: 'Select at least one participating member to calculate fee splits.',
      });
      return;
    }

    const baseParticipants: OpportunityParticipant[] = selectableRoster
      .filter((item) => selectedUids.includes(item.uid))
      .slice(0, 15)
      .map((item) => ({
        uid: item.uid,
        name: item.existing?.name || item.name,
        role: item.existing?.role || item.defaultRole,
        feeShare: item.existing?.feeShare ?? 0,
        paymentStatus: item.existing?.paymentStatus ?? (parsedSplitFee <= 0 ? 'waived' : 'pending'),
      }));

    const isFreeNow = parsedSplitFee <= 0;
    const nextParticipants = rebalanceParticipantShares(
      baseParticipants,
      isFreeNow,
      parsedSplitFee,
      splitPerMember,
      splitStatusMode,
    );

    setSplitBusy(true);
    try {
      await onCalculateSplits(selectedSplitOpp.id, {
        isFree: isFreeNow,
        feeAmount: isFreeNow ? 0 : parsedSplitFee,
        feePerMember: isFreeNow ? false : splitPerMember,
        participants: nextParticipants,
      });

      if (isFreeNow) {
        setSplitFeedback({
          tone: 'success',
          message: `Updated ${selectedSplitOpp.title} to Free (${nextParticipants.length} members set to Waived).`,
        });
      } else {
        const pendingCount = nextParticipants.filter((p) => p.paymentStatus === 'pending').length;
        const paidCount = nextParticipants.filter((p) => p.paymentStatus === 'paid').length;
        const statusSummary =
          paidCount > 0
            ? `${pendingCount} Pending, ${paidCount} Paid`
            : `${pendingCount} Pending`;
        setSplitFeedback({
          tone: 'success',
          message: `Calculated ${formatMoney(totalFeePreview, splitCurrency)} across ${nextParticipants.length} ${
            nextParticipants.length === 1 ? 'member' : 'members'
          } (${formatMoney(perMemberPreview, splitCurrency)} each · ${statusSummary}).`,
        });
      }
    } catch (err) {
      setSplitFeedback({
        tone: 'error',
        message: formatHumanError(err),
      });
    } finally {
      setSplitBusy(false);
    }
  };

  const handleSyncAllPaidSplits = async () => {
    const targets = unbalancedPaidOpps.length > 0 ? unbalancedPaidOpps : paidOpps;
    if (targets.length === 0) return;

    setSplitFeedback(null);
    setBatchBusy(true);
    try {
      let updatedCount = 0;
      for (const opp of targets) {
        if (opp.participants.length === 0) continue;
        const nextParticipants = rebalanceParticipantShares(
          opp.participants,
          false,
          opp.feeAmount,
          opp.feePerMember,
          'preserve-paid',
        );
        await onCalculateSplits(opp.id, {
          isFree: false,
          feeAmount: opp.feeAmount,
          feePerMember: opp.feePerMember,
          participants: nextParticipants,
        });
        updatedCount += 1;
      }
      setSplitFeedback({
        tone: 'success',
        message: `Recalculated even splits and synced statuses across ${updatedCount} paid ${
          updatedCount === 1 ? 'event' : 'events'
        }.`,
      });
    } catch (err) {
      setSplitFeedback({
        tone: 'error',
        message: formatHumanError(err),
      });
    } finally {
      setBatchBusy(false);
    }
  };

  const ledgerRows = useMemo(() => {
    const rows: Array<{
      opp: Opportunity;
      participant: OpportunityParticipant;
    }> = [];
    for (const opp of paidOpps) {
      for (const participant of opp.participants) {
        rows.push({ opp, participant });
      }
    }
    return rows;
  }, [paidOpps]);

  const totals = useMemo(() => {
    let total = 0;
    let paid = 0;
    let pending = 0;
    let waived = 0;

    for (const { participant } of ledgerRows) {
      const amt = Number.isFinite(participant.feeShare) ? participant.feeShare : 0;
      total += amt;
      if (participant.paymentStatus === 'paid') paid += amt;
      else if (participant.paymentStatus === 'waived') waived += amt;
      else pending += amt;
    }
    return { total, paid, pending, waived };
  }, [ledgerRows]);

  const memberBalances = useMemo(() => {
    const map = new Map<
      string,
      { name: string; paid: number; pending: number; paidCount: number; pendingCount: number }
    >();

    for (const m of members) {
      map.set(m.uid, { name: m.displayName, paid: 0, pending: 0, paidCount: 0, pendingCount: 0 });
    }

    for (const { participant } of ledgerRows) {
      const existing = map.get(participant.uid) ?? {
        name: participant.name,
        paid: 0,
        pending: 0,
        paidCount: 0,
        pendingCount: 0,
      };
      if (participant.paymentStatus === 'paid') {
        existing.paid += participant.feeShare || 0;
        existing.paidCount += 1;
      } else if (participant.paymentStatus === 'pending') {
        existing.pending += participant.feeShare || 0;
        existing.pendingCount += 1;
      }
      map.set(participant.uid, existing);
    }

    return [...map.entries()].map(([uid, info]) => ({ uid, ...info }));
  }, [members, ledgerRows]);

  const filteredRows = useMemo(() => {
    return ledgerRows.filter(({ opp, participant }) => {
      if (statusFilter !== 'all' && participant.paymentStatus !== statusFilter) return false;
      if (memberFilter !== 'all' && participant.uid !== memberFilter) return false;
      if (oppFilter !== 'all' && opp.id !== oppFilter) return false;
      return true;
    });
  }, [ledgerRows, statusFilter, memberFilter, oppFilter]);

  const handleStatusUpdate = async (
    opp: Opportunity,
    uid: string,
    paymentStatus: PaymentStatus,
  ) => {
    const key = `${opp.id}:${uid}`;
    setBusyKey(key);
    try {
      await onUpdateParticipantPayment(opp, uid, { paymentStatus });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Financial Summary */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-px bg-stone-200/80 border border-stone-200/80 rounded-2xl overflow-hidden">
        <div className="bg-white px-5 py-4">
          <p className="text-xs font-medium text-stone-500">Total Assigned Fees</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-stone-900 mt-1">
            {formatMoney(totals.total, defaultCurrency)}
          </p>
          <p className="text-xs text-stone-500 mt-1">Across {paidOpps.length} paid events</p>
        </div>
        <div className="bg-white px-5 py-4">
          <p className="text-xs font-medium text-stone-500">Collected / Paid</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {formatMoney(totals.paid, defaultCurrency)}
          </p>
          <p className="text-xs text-stone-500 mt-1">Settled by teammates</p>
        </div>
        <div className="bg-white px-5 py-4">
          <p className="text-xs font-medium text-stone-500">Pending Collection</p>
          <p
            className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
              totals.pending > 0 ? 'text-[#F25C2A]' : 'text-stone-900'
            }`}
          >
            {formatMoney(totals.pending, defaultCurrency)}
          </p>
          <p className="text-xs text-stone-500 mt-1">Awaiting payment</p>
        </div>
        <div className="bg-white px-5 py-4">
          <p className="text-xs font-medium text-stone-500">Waived / Sponsored</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-stone-700 mt-1">
            {formatMoney(totals.waived, defaultCurrency)}
          </p>
          <p className="text-xs text-stone-500 mt-1">Exempted shares</p>
        </div>
      </section>

      {/* Calculate Splits Panel */}
      <section className="bg-white border border-stone-200/80 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-stone-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
              <Calculator className="w-4 h-4 text-[#F25C2A]" />
              Calculate Splits
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Divide an event&apos;s registration fee by participating members and update payment statuses automatically.
            </p>
          </div>

          {paidOpps.length > 0 && (
            <button
              type="button"
              disabled={batchBusy || splitBusy}
              onClick={handleSyncAllPaidSplits}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-xl hover:bg-stone-50 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[36px]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${batchBusy ? 'animate-spin' : ''}`} />
              {unbalancedPaidOpps.length > 0
                ? `Sync ${unbalancedPaidOpps.length} Unbalanced ${
                    unbalancedPaidOpps.length === 1 ? 'Event' : 'Events'
                  }`
                : 'Recalculate All Paid Events'}
            </button>
          )}
        </div>

        {splitCandidateOpps.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-stone-500">
            Log a hackathon or internship first to calculate and track teammate fee splits.
          </div>
        ) : (
          <form onSubmit={handleCalculateSplits} className="p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5">
              <div className="lg:col-span-4">
                <label
                  htmlFor="split-event-select"
                  className="block text-xs font-medium text-stone-600 mb-1"
                >
                  Opportunity
                </label>
                <select
                  id="split-event-select"
                  value={selectedSplitOppId}
                  onChange={(e) => {
                    setSplitFeedback(null);
                    setSelectedSplitOppId(e.target.value);
                  }}
                  className="w-full px-3 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[42px]"
                >
                  {splitCandidateOpps.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.title} ({o.isFree || o.feeAmount <= 0 ? 'Free' : formatMoney(o.feeAmount, o.currency)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-3">
                <label
                  htmlFor="split-fee-input"
                  className="block text-xs font-medium text-stone-600 mb-1"
                >
                  Registration Fee ({splitCurrency})
                </label>
                <input
                  id="split-fee-input"
                  type="number"
                  min={0}
                  max={10000000}
                  step="any"
                  value={splitFeeInput}
                  onChange={(e) => {
                    setSplitFeedback(null);
                    setSplitFeeInput(e.target.value);
                  }}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[42px]"
                />
              </div>

              <div className="lg:col-span-2">
                <label
                  htmlFor="split-basis-select"
                  className="block text-xs font-medium text-stone-600 mb-1"
                >
                  Fee Structure
                </label>
                <select
                  id="split-basis-select"
                  value={splitPerMember ? 'member' : 'team'}
                  onChange={(e) => {
                    setSplitFeedback(null);
                    setSplitPerMember(e.target.value === 'member');
                  }}
                  className="w-full px-3 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[42px]"
                >
                  <option value="team">Total Team Fee</option>
                  <option value="member">Per Member Fee</option>
                </select>
              </div>

              <div className="lg:col-span-3">
                <label
                  htmlFor="split-status-mode"
                  className="block text-xs font-medium text-stone-600 mb-1"
                >
                  Status Update Rule
                </label>
                <select
                  id="split-status-mode"
                  value={splitStatusMode}
                  onChange={(e) => {
                    setSplitFeedback(null);
                    setSplitStatusMode(e.target.value as SplitStatusMode);
                  }}
                  className="w-full px-3 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[42px]"
                >
                  <option value="preserve-paid">Keep Paid, set others Pending</option>
                  <option value="reset-pending">Reset all shares to Pending</option>
                </select>
              </div>
            </div>

            {/* Participating Members Picker */}
            <div className="pt-3 border-t border-stone-100 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-stone-600">
                  Participating Members ({activeParticipantCount} selected)
                </span>
                {selectableRoster.length > 1 && (
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setSplitFeedback(null);
                        setSelectedUids(selectableRoster.slice(0, 15).map((r) => r.uid));
                      }}
                      className="text-xs font-medium text-stone-600 hover:text-stone-900 cursor-pointer"
                    >
                      Select all ({Math.min(15, selectableRoster.length)})
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {selectableRoster.map((person) => {
                  const checked = selectedUids.includes(person.uid);
                  const currentStatus = person.existing?.paymentStatus;
                  return (
                    <label
                      key={person.uid}
                      className="inline-flex items-center gap-2 text-sm text-stone-800 cursor-pointer min-h-[36px]"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSplitMember(person.uid)}
                        className="w-4 h-4 rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                      />
                      <span className={checked ? 'font-medium text-stone-900' : 'text-stone-600'}>
                        {person.name}
                      </span>
                      {checked && currentStatus === 'paid' && splitStatusMode === 'preserve-paid' && (
                        <span className="text-xs text-emerald-700 font-medium">· Paid</span>
                      )}
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Live Preview & Submit CTA */}
            <div className="pt-3 border-t border-stone-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs font-mono tabular-nums text-stone-600">
                {activeParticipantCount === 0
                  ? 'Select at least 1 member above to calculate split shares.'
                  : parsedSplitFee <= 0
                    ? `Free entry · ${activeParticipantCount} ${
                        activeParticipantCount === 1 ? 'member' : 'members'
                      } will be marked Waived (${formatMoney(0, splitCurrency)})`
                    : splitPerMember
                      ? `${formatMoney(parsedSplitFee, splitCurrency)} / member × ${activeParticipantCount} ${
                          activeParticipantCount === 1 ? 'member' : 'members'
                        } = ${formatMoney(totalFeePreview, splitCurrency)} total`
                      : `Total ${formatMoney(parsedSplitFee, splitCurrency)} ÷ ${activeParticipantCount} ${
                          activeParticipantCount === 1 ? 'member' : 'members'
                        } = ${formatMoney(perMemberPreview, splitCurrency)} / member`}
              </p>

              <button
                type="submit"
                disabled={splitBusy || batchBusy || activeParticipantCount === 0}
                className="inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#F25C2A] rounded-xl hover:bg-[#e05222] shadow-xs disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[44px]"
              >
                <Calculator className="w-4 h-4" />
                {splitBusy ? 'Calculating...' : 'Calculate Splits'}
              </button>
            </div>

            {splitFeedback && (
              <p
                className={`text-xs ${
                  splitFeedback.tone === 'error' ? 'text-red-600' : 'text-emerald-700 font-medium'
                }`}
              >
                {splitFeedback.message}
              </p>
            )}
          </form>
        )}
      </section>

      {/* Per-Member Balance Summary */}
      <section className="bg-white border border-stone-200/80 rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-stone-200/80">
          <h2 className="text-sm font-semibold text-stone-900">Member Balance Summary</h2>
        </div>
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {memberBalances.map((mb) => (
            <div
              key={mb.uid}
              className="px-4 py-3 rounded-xl bg-stone-50/70 border border-stone-200/60 flex flex-col justify-between gap-1.5"
            >
              <p className="text-sm font-medium text-stone-900 truncate">{mb.name}</p>
              <div className="flex items-center justify-between text-xs">
                <span className="text-emerald-700 font-mono tabular-nums">
                  Paid: {formatMoney(mb.paid, defaultCurrency)}
                </span>
                <span
                  className={`font-mono tabular-nums font-medium ${
                    mb.pending > 0 ? 'text-[#F25C2A]' : 'text-stone-500'
                  }`}
                >
                  Due: {formatMoney(mb.pending, defaultCurrency)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Filterable Payment Ledger */}
      <section className="bg-white border border-stone-200/80 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-stone-200/80 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-stone-900">Payment Ledger</h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Update individual payment status or select an event above to recalculate fee splits.
              {unbalancedPaidOpps.length > 0 && (
                <span className="text-[#F25C2A] font-medium">
                  {' '}
                  · {unbalancedPaidOpps.length}{' '}
                  {unbalancedPaidOpps.length === 1 ? 'event has' : 'events have'} unbalanced shares
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by payment status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | PaymentStatus)}
              className="px-3 py-1.5 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[36px]"
            >
              <option value="all">Status: All</option>
              <option value="pending">Pending Only</option>
              <option value="paid">Paid Only</option>
              <option value="waived">Waived Only</option>
            </select>

            <select
              aria-label="Filter by teammate"
              value={memberFilter}
              onChange={(e) => setMemberFilter(e.target.value)}
              className="px-3 py-1.5 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[36px]"
            >
              <option value="all">Teammate: All</option>
              {members.map((m) => (
                <option key={m.uid} value={m.uid}>
                  {m.displayName}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by event"
              value={oppFilter}
              onChange={(e) => setOppFilter(e.target.value)}
              className="px-3 py-1.5 text-xs font-medium text-stone-700 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[36px] max-w-[200px]"
            >
              <option value="all">Event: All Paid Events</option>
              {paidOpps.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredRows.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-stone-900">No matching fee records</p>
            <p className="text-xs text-stone-500 mt-1">
              {paidOpps.length === 0
                ? 'All currently logged opportunities are free. Use Calculate Splits above to add a fee or split across members.'
                : 'Adjust your dropdown filters above to view other payment records.'}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-stone-200/80 bg-stone-50/70 text-xs font-medium text-stone-500">
                    <th className="py-3 px-5">Opportunity</th>
                    <th className="py-3 px-3">Teammate</th>
                    <th className="py-3 px-3">Last Date</th>
                    <th className="py-3 px-3 text-right">Share</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 text-sm">
                  {filteredRows.map(({ opp, participant }) => {
                    const deadline = getDeadlineInfo(opp.lastDate);
                    const key = `${opp.id}:${participant.uid}`;
                    const isBusy = busyKey === key;

                    return (
                      <tr key={key} className="hover:bg-stone-50/70">
                        <td className="py-3.5 px-5 max-w-[260px]">
                          <button
                            type="button"
                            onClick={() => onSelectOpp(opp)}
                            className="font-semibold text-stone-900 hover:text-[#F25C2A] text-left truncate block max-w-full cursor-pointer transition-colors"
                          >
                            {opp.title}
                          </button>
                          <span className="text-xs text-stone-500">
                            {opp.organizer || 'Organizer TBD'}
                          </span>
                        </td>
                        <td className="py-3.5 px-3">
                          <p className="text-xs font-medium text-stone-900">{participant.name}</p>
                          <p className="text-xs text-stone-500">{participant.role}</p>
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap text-xs font-mono tabular-nums text-stone-600">
                          {deadline.formattedDate}
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap text-right text-xs font-mono tabular-nums font-semibold text-stone-900">
                          {formatMoney(participant.feeShare, opp.currency)}
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <select
                            disabled={isBusy}
                            value={participant.paymentStatus}
                            onChange={(e) =>
                              handleStatusUpdate(
                                opp,
                                participant.uid,
                                e.target.value as PaymentStatus,
                              )
                            }
                            aria-label={`Payment status for ${participant.name} in ${opp.title}`}
                            className={`text-xs font-medium border rounded-lg px-2.5 py-1.5 cursor-pointer min-h-[34px] ${
                              participant.paymentStatus === 'paid'
                                ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                                : participant.paymentStatus === 'waived'
                                  ? 'text-stone-600 bg-stone-50 border-stone-200'
                                  : 'text-[#c94418] bg-[#F25C2A]/10 border-[#F25C2A]/25'
                            }`}
                          >
                            <option value="pending">Pending</option>
                            <option value="paid">Paid</option>
                            <option value="waived">Waived</option>
                          </select>
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          {participant.paymentStatus === 'pending' ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleStatusUpdate(opp, participant.uid, 'paid')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer whitespace-nowrap min-h-[34px]"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Mark Paid
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onSelectOpp(opp)}
                              className="inline-flex items-center gap-1 text-xs text-stone-500 hover:text-stone-900 cursor-pointer whitespace-nowrap"
                            >
                              Details
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-stone-100">
              {filteredRows.map(({ opp, participant }) => {
                const key = `${opp.id}:${participant.uid}`;
                const isBusy = busyKey === key;

                return (
                  <div key={key} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onSelectOpp(opp)}
                          className="text-sm font-semibold text-stone-900 text-left truncate block max-w-full"
                        >
                          {opp.title}
                        </button>
                        <p className="text-xs text-stone-500 mt-0.5">
                          {participant.name} · {participant.role}
                        </p>
                      </div>
                      <span className="text-sm font-mono tabular-nums font-semibold text-stone-900 shrink-0">
                        {formatMoney(participant.feeShare, opp.currency)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <select
                        disabled={isBusy}
                        value={participant.paymentStatus}
                        onChange={(e) =>
                          handleStatusUpdate(
                            opp,
                            participant.uid,
                            e.target.value as PaymentStatus,
                          )
                        }
                        className="flex-1 min-h-[44px] text-xs font-medium text-stone-800 bg-white border border-stone-200 rounded-xl px-3"
                      >
                        <option value="pending">Pending</option>
                        <option value="paid">Paid</option>
                        <option value="waived">Waived</option>
                      </select>

                      {participant.paymentStatus === 'pending' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleStatusUpdate(opp, participant.uid, 'paid')}
                          className="min-h-[44px] px-4 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl whitespace-nowrap"
                        >
                          Mark Paid
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
};

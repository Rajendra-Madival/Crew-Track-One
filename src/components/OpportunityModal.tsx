import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Loader2, Sparkles, X } from 'lucide-react';
import {
  formatMoney,
  rebalanceParticipantShares,
  toInputDate,
} from '../lib/opportunityUtils';
import {
  CURRENCY_META,
  LOCATION_PRESETS,
  ORGANIZER_PRESETS,
  ROLE_SUGGESTIONS,
  STATUS_LABELS,
  TEAM_SIZE_OPTIONS,
  TRACK_PRESETS,
  type CurrencyCode,
  type Opportunity,
  type OpportunityInput,
  type OpportunityParticipant,
  type OpportunityStatus,
  type OpportunityType,
  type ParticipationMode,
  type TeamMember,
} from '../types/tracker';
import { DropdownWithCustom } from './DropdownWithCustom';
import {
  buildAutoFillSummary,
  QuickCaptureBox,
  type ExtractedDraft,
  type ExtractResponseMeta,
} from './QuickCaptureBox';

interface OpportunityModalProps {
  isOpen: boolean;
  editingOpp: Opportunity | null;
  initialDraft?: Partial<OpportunityInput> | null;
  members: TeamMember[];
  defaultCurrency: CurrencyCode;
  currentUserId: string;
  onClose: () => void;
  onSave: (data: OpportunityInput, existingOpp?: Opportunity) => Promise<void>;
}

type FeeBasisOption = 'free' | 'team' | 'member';

export const OpportunityModal: React.FC<OpportunityModalProps> = ({
  isOpen,
  editingOpp,
  initialDraft,
  members,
  defaultCurrency,
  currentUserId,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [type, setType] = useState<OpportunityType>('hackathon');
  const [organizer, setOrganizer] = useState('');
  const [status, setStatus] = useState<OpportunityStatus>('registered');
  const [lastDate, setLastDate] = useState('');
  const [eventStartDate, setEventStartDate] = useState('');
  const [eventEndDate, setEventEndDate] = useState('');
  const [feeBasis, setFeeBasis] = useState<FeeBasisOption>('free');
  const [feeAmount, setFeeAmount] = useState('0');
  const [currency, setCurrency] = useState<CurrencyCode>(defaultCurrency);
  const [rewardSummary, setRewardSummary] = useState('');
  const [mode, setMode] = useState<ParticipationMode>('online');
  const [location, setLocation] = useState('Remote');
  const [officialUrl, setOfficialUrl] = useState('');
  const [submissionUrl, setSubmissionUrl] = useState('');
  const [teamSizeMin, setTeamSizeMin] = useState('1');
  const [teamSizeMax, setTeamSizeMax] = useState('4');
  const [tracks, setTracks] = useState('');
  const [notes, setNotes] = useState('');
  const [participants, setParticipants] = useState<OpportunityParticipant[]>([]);
  const [autoSplit, setAutoSplit] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [inlineScraping, setInlineScraping] = useState(false);
  const [inlineLinkStatus, setInlineLinkStatus] = useState('');
  const [inlineLinkError, setInlineLinkError] = useState('');
  const [showMoreDetails, setShowMoreDetails] = useState(false);

  const syncParticipantsForFee = (
    list: OpportunityParticipant[],
    nextIsFree: boolean,
    nextFeeAmount: number,
    nextFeePerMember: boolean,
  ) => rebalanceParticipantShares(list, nextIsFree, nextFeeAmount, nextFeePerMember, true);

  const applyExtractedFields = (d: ExtractedDraft, _meta?: ExtractResponseMeta) => {
    if (d.title) setTitle(d.title);
    if (d.type === 'hackathon' || d.type === 'internship') setType(d.type);
    if (d.organizer) setOrganizer(d.organizer);

    const normLast = toInputDate(d.lastDate);
    if (normLast) setLastDate(normLast);
    const normStart = toInputDate(d.eventStartDate);
    if (normStart) setEventStartDate(normStart);
    const normEnd = toInputDate(d.eventEndDate);
    if (normEnd) setEventEndDate(normEnd);

    const extractedAmount =
      typeof d.feeAmount === 'number' && Number.isFinite(d.feeAmount) && d.feeAmount > 0
        ? Math.round(d.feeAmount * 100) / 100
        : 0;

    let nextBasis: FeeBasisOption;
    if (d.feeType === 'free' || d.feeType === 'team' || d.feeType === 'member') {
      nextBasis = extractedAmount > 0 && d.feeType === 'free' ? 'team' : d.feeType;
    } else if (extractedAmount > 0 || d.isFree === false) {
      nextBasis = d.feePerMember ? 'member' : 'team';
    } else {
      nextBasis = 'free';
    }

    const nextIsFree = nextBasis === 'free';
    const nextFeePerMember = nextBasis === 'member';
    const nextAmount = nextIsFree ? 0 : extractedAmount;

    setFeeBasis(nextBasis);
    setFeeAmount(String(nextAmount));
    setAutoSplit(true);
    setParticipants((prev) =>
      syncParticipantsForFee(prev, nextIsFree, nextAmount, nextFeePerMember),
    );

    if (d.currency && ['INR', 'USD', 'EUR', 'GBP', 'SGD'].includes(d.currency)) {
      setCurrency(d.currency as CurrencyCode);
    }
    if (d.rewardSummary) setRewardSummary(d.rewardSummary);
    if (d.mode && ['online', 'in-person', 'hybrid'].includes(d.mode)) {
      setMode(d.mode as ParticipationMode);
    }
    if (d.location) setLocation(d.location);
    if (d.officialUrl) setOfficialUrl(d.officialUrl);
    if (typeof d.teamSizeMin === 'number') setTeamSizeMin(String(Math.max(1, d.teamSizeMin)));
    if (typeof d.teamSizeMax === 'number') setTeamSizeMax(String(Math.max(1, d.teamSizeMax)));
    if (d.tracks) setTracks(d.tracks);
    if (d.notes) setNotes(d.notes);
    if (normStart || normEnd || d.location || d.tracks || d.notes) {
      setShowMoreDetails(true);
    }
  };

  const handleInlineAutoFillFromUrl = async () => {
    const trimmed = officialUrl.trim();
    if (!trimmed) {
      setInlineLinkError('Enter a URL above first.');
      setInlineLinkStatus('');
      return;
    }
    setInlineScraping(true);
    setInlineLinkError('');
    setInlineLinkStatus('');
    try {
      const res = await fetch('/api/auto-fill-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: trimmed,
          defaultCurrency,
        }),
      });
      const rawText = await res.text();
      let json: {
        data?: ExtractedDraft;
        meta?: ExtractResponseMeta;
        error?: string;
      } = {};
      try {
        json = JSON.parse(rawText);
      } catch {
        throw new Error(
          res.ok
            ? 'Received an unexpected response from the extraction service.'
            : `Auto-fill failed (HTTP ${res.status}). Please try again.`,
        );
      }
      if (!res.ok) {
        throw new Error(json.error || 'Unable to auto-fill from this link.');
      }
      const extracted = (json.data || {}) as ExtractedDraft;
      applyExtractedFields(extracted, json.meta);
      setInlineLinkStatus(buildAutoFillSummary(extracted, defaultCurrency, json.meta));
    } catch (err) {
      setInlineLinkError(err instanceof Error ? err.message : 'Unable to auto-fill from link.');
    } finally {
      setInlineScraping(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setFormError('');
    setInlineLinkError('');
    setInlineLinkStatus('');
    setAutoSplit(true);

    if (editingOpp) {
      setShowMoreDetails(true);
      setTitle(editingOpp.title);
      setType(editingOpp.type);
      setOrganizer(editingOpp.organizer);
      setStatus(editingOpp.status);
      setLastDate(toInputDate(editingOpp.lastDate));
      setEventStartDate(toInputDate(editingOpp.eventStartDate));
      setEventEndDate(toInputDate(editingOpp.eventEndDate));
      setFeeBasis(editingOpp.isFree ? 'free' : editingOpp.feePerMember ? 'member' : 'team');
      setFeeAmount(String(editingOpp.feeAmount));
      setCurrency(editingOpp.currency);
      setRewardSummary(editingOpp.rewardSummary);
      setMode(editingOpp.mode);
      setLocation(editingOpp.location);
      setOfficialUrl(editingOpp.officialUrl);
      setSubmissionUrl(editingOpp.submissionUrl);
      setTeamSizeMin(String(editingOpp.teamSizeMin));
      setTeamSizeMax(String(editingOpp.teamSizeMax));
      setTracks(editingOpp.tracks);
      setNotes(editingOpp.notes);
      setParticipants(editingOpp.participants);
    } else {
      setShowMoreDetails(false);
      setTitle('');
      setType('hackathon');
      setOrganizer('');
      setStatus('registered');
      setLastDate('');
      setEventStartDate('');
      setEventEndDate('');
      setFeeBasis('free');
      setFeeAmount('0');
      setCurrency(defaultCurrency);
      setRewardSummary('');
      setMode('online');
      setLocation('Remote');
      setOfficialUrl('');
      setSubmissionUrl('');
      setTeamSizeMin('1');
      setTeamSizeMax('4');
      setTracks('');
      setNotes('');
      const selfMember = members.find((m) => m.uid === currentUserId);
      setParticipants(
        selfMember
          ? [
              {
                uid: selfMember.uid,
                name: selfMember.displayName,
                role: selfMember.specialty || 'Team Lead',
                feeShare: 0,
                paymentStatus: 'waived',
              },
            ]
          : [],
      );

      if (initialDraft) {
        applyExtractedFields(initialDraft);
      }
    }
  }, [isOpen, editingOpp, initialDraft, defaultCurrency, members, currentUserId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isFree = feeBasis === 'free';
  const feePerMember = feeBasis === 'member';
  const parsedFeeNum = isFree ? 0 : Math.max(0, parseFloat(feeAmount) || 0);

  const handleFeeBasisChange = (nextBasis: FeeBasisOption) => {
    const nextIsFree = nextBasis === 'free';
    const nextFeePerMember = nextBasis === 'member';
    const nextFeeStr = nextIsFree ? '0' : feeAmount;
    const nextFeeNum = nextIsFree ? 0 : Math.max(0, parseFloat(nextFeeStr) || 0);

    setFeeBasis(nextBasis);
    if (nextIsFree) setFeeAmount('0');
    if (autoSplit) {
      setParticipants((prev) =>
        syncParticipantsForFee(prev, nextIsFree, nextFeeNum, nextFeePerMember),
      );
    }
  };

  const handleFeeAmountChange = (nextVal: string) => {
    setFeeAmount(nextVal);
    if (autoSplit) {
      const nextFeeNum = Math.max(0, parseFloat(nextVal) || 0);
      setParticipants((prev) => syncParticipantsForFee(prev, isFree, nextFeeNum, feePerMember));
    }
  };

  const toggleMember = (member: TeamMember) => {
    const exists = participants.some((p) => p.uid === member.uid);
    let next: OpportunityParticipant[];
    if (exists) {
      next = participants.filter((p) => p.uid !== member.uid);
    } else {
      next = [
        ...participants,
        {
          uid: member.uid,
          name: member.displayName,
          role: member.specialty || (type === 'internship' ? 'Applicant' : 'Full-Stack'),
          feeShare: 0,
          paymentStatus: isFree || parsedFeeNum <= 0 ? 'waived' : 'pending',
        },
      ];
    }
    setParticipants(
      autoSplit ? syncParticipantsForFee(next, isFree, parsedFeeNum, feePerMember) : next,
    );
  };

  const handleSelectAllMembers = () => {
    const existingByUid = new Map(participants.map((p) => [p.uid, p]));
    const next: OpportunityParticipant[] = members.slice(0, 15).map((m) => {
      const existing = existingByUid.get(m.uid);
      if (existing) return existing;
      return {
        uid: m.uid,
        name: m.displayName,
        role: m.specialty || (type === 'internship' ? 'Applicant' : 'Full-Stack'),
        feeShare: 0,
        paymentStatus: isFree || parsedFeeNum <= 0 ? 'waived' : 'pending',
      };
    });
    setParticipants(
      autoSplit ? syncParticipantsForFee(next, isFree, parsedFeeNum, feePerMember) : next,
    );
  };

  const updateRole = (uid: string, role: string) => {
    setParticipants((prev) => prev.map((p) => (p.uid === uid ? { ...p, role } : p)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!title.trim()) {
      setFormError('Opportunity title is required.');
      return;
    }

    const numericFee = isFree ? 0 : Math.max(0, parseFloat(feeAmount) || 0);
    const minSize = Math.max(1, parseInt(teamSizeMin, 10) || 1);
    const maxSize = Math.max(minSize, parseInt(teamSizeMax, 10) || minSize);

    const balancedParticipants = autoSplit
      ? syncParticipantsForFee(participants, isFree, numericFee, feePerMember)
      : participants;

    const payload: OpportunityInput = {
      title: title.trim(),
      type,
      organizer: organizer.trim(),
      status,
      lastDate: lastDate.trim(),
      eventStartDate: eventStartDate.trim(),
      eventEndDate: eventEndDate.trim(),
      isFree,
      feeAmount: numericFee,
      currency,
      feePerMember,
      rewardSummary: rewardSummary.trim(),
      mode,
      location: location.trim(),
      officialUrl: officialUrl.trim(),
      submissionUrl: submissionUrl.trim(),
      teamSizeMin: minSize,
      teamSizeMax: maxSize,
      tracks: tracks.trim(),
      notes: notes.trim(),
      participants: balancedParticipants,
    };

    setSaving(true);
    try {
      await onSave(payload, editingOpp ?? undefined);
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save opportunity.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
      <div className="fixed inset-0 bg-stone-900/30 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={editingOpp ? 'Edit Opportunity' : 'Add Opportunity'}
        className="relative z-10 w-full sm:max-w-2xl max-h-[92dvh] sm:max-h-[90vh] bg-white border border-stone-200/80 rounded-t-2xl sm:rounded-2xl flex flex-col overflow-hidden"
      >
        <header className="px-5 sm:px-6 py-4 border-b border-stone-200/80 flex items-center justify-between shrink-0">
          <h2 className="text-base sm:text-lg font-bold text-stone-900">
            {editingOpp ? 'Edit Opportunity' : 'Log Joined Hackathon or Internship'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-6">
          {!editingOpp && (
            <QuickCaptureBox
              defaultCurrency={defaultCurrency}
              onExtracted={applyExtractedFields}
              submitLabel="Auto-Fill"
            />
          )}

          {formError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
              {formError}
            </div>
          )}

          {/* Core Details with Dropdowns */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-stone-600 mb-1">
                Opportunity Title *
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Smart India Hackathon or Cloud Engineering Intern"
                className="w-full px-3 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Category</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as OpportunityType)}
                className="w-full px-3 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900"
              >
                <option value="hackathon">Hackathon</option>
                <option value="internship">Internship</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Current Stage</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as OpportunityStatus)}
                className="w-full px-3 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900"
              >
                {Object.entries(STATUS_LABELS).map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <DropdownWithCustom
              label="Organizer / Platform"
              value={organizer}
              options={ORGANIZER_PRESETS}
              onChange={setOrganizer}
              maxLength={140}
              placeholder="Enter organizer or company name..."
            />

            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">
                Prize Pool / Stipend
              </label>
              <input
                type="text"
                maxLength={160}
                value={rewardSummary}
                onChange={(e) => setRewardSummary(e.target.value)}
                placeholder="e.g. ₹1,00,000 Pool or ₹40k/mo Stipend"
                className="w-full px-3 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900"
              />
            </div>
          </div>

          {/* Essential Deadlines & Registration Link (Law of Proximity) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-stone-200/80">
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">
                Last Date to Apply
              </label>
              <input
                type="date"
                value={lastDate}
                onChange={(e) => setLastDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[42px]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-stone-600 mb-1">
                Official Registration URL
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  maxLength={500}
                  value={officialUrl}
                  onChange={(e) => setOfficialUrl(e.target.value)}
                  placeholder="https://..."
                  className="flex-1 px-3 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[42px]"
                />
                <button
                  type="button"
                  disabled={inlineScraping || !officialUrl.trim()}
                  onClick={() => void handleInlineAutoFillFromUrl()}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-stone-800 bg-stone-100 border border-stone-200 rounded-xl hover:bg-stone-200/80 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[42px]"
                >
                  {inlineScraping ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Fetching...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5 text-[#F25C2A]" />
                      Fetch Details
                    </>
                  )}
                </button>
              </div>
              {inlineLinkError && <p className="text-xs text-red-600 mt-1.5">{inlineLinkError}</p>}
              {inlineLinkStatus && !inlineLinkError && (
                <p className="text-xs text-emerald-700 mt-1.5">{inlineLinkStatus}</p>
              )}
            </div>
          </div>

          {/* Fees with Dropdown Basis & Auto-Split Preview */}
          <div className="pt-4 border-t border-stone-200/80 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">Fee Type</label>
                <select
                  value={feeBasis}
                  onChange={(e) => handleFeeBasisChange(e.target.value as FeeBasisOption)}
                  className="w-full px-3 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[42px]"
                >
                  <option value="free">Free Entry (No Fee)</option>
                  <option value="team">Flat Team Fee (Split Evenly)</option>
                  <option value="member">Per Teammate Fee</option>
                </select>
              </div>

              {!isFree && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-stone-600 mb-1">Amount</label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={feeAmount}
                      onChange={(e) => handleFeeAmountChange(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[42px]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-600 mb-1">
                      Currency
                    </label>
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                      className="w-full px-3 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 min-h-[42px]"
                    >
                      {Object.entries(CURRENCY_META).map(([code, meta]) => (
                        <option key={code} value={code}>
                          {meta.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}
            </div>

            {!isFree && parsedFeeNum > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 bg-stone-50 border border-stone-200/80 rounded-xl text-xs">
                <span className="text-stone-700 font-mono tabular-nums">
                  {participants.length === 0
                    ? 'Select teammates below to split this fee automatically.'
                    : feePerMember
                      ? `${formatMoney(parsedFeeNum, currency)} × ${participants.length} ${
                          participants.length === 1 ? 'teammate' : 'teammates'
                        } = ${formatMoney(parsedFeeNum * participants.length, currency)} total`
                      : `Total ${formatMoney(parsedFeeNum, currency)} ÷ ${participants.length} ${
                          participants.length === 1 ? 'teammate' : 'teammates'
                        } = ${formatMoney(parsedFeeNum / participants.length, currency)} each`}
                </span>
                <label className="inline-flex items-center gap-2 text-stone-600 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={autoSplit}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setAutoSplit(checked);
                      if (checked) {
                        setParticipants((prev) =>
                          syncParticipantsForFee(prev, isFree, parsedFeeNum, feePerMember),
                        );
                      }
                    }}
                    className="w-4 h-4 rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                  />
                  Auto-divide in Payments
                </label>
              </div>
            )}
          </div>

          {/* Progressive Disclosure for Secondary Schedule & Logistics (Hick's Law) */}
          <div className="pt-4 border-t border-stone-200/80 space-y-4">
            <button
              type="button"
              aria-expanded={showMoreDetails}
              onClick={() => setShowMoreDetails((prev) => !prev)}
              className="w-full flex items-center justify-between gap-3 px-4 py-2.5 text-xs font-medium text-stone-700 bg-stone-50 hover:bg-stone-100 border border-stone-200/80 rounded-xl transition-colors cursor-pointer min-h-[40px]"
            >
              <span>
                {showMoreDetails
                  ? 'Hide extra schedule, location, tracks & repo links'
                  : 'Optional: Event window, location, tracks & repo link'}
              </span>
              {showMoreDetails ? (
                <ChevronUp className="w-4 h-4 text-stone-500 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-stone-500 shrink-0" />
              )}
            </button>

            {showMoreDetails && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Event / Start Date
                  </label>
                  <input
                    type="date"
                    value={eventStartDate}
                    onChange={(e) => setEventStartDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">End Date</label>
                  <input
                    type="date"
                    value={eventEndDate}
                    onChange={(e) => setEventEndDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">Mode</label>
                  <select
                    value={mode}
                    onChange={(e) => setMode(e.target.value as ParticipationMode)}
                    className="w-full px-3 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900"
                  >
                    <option value="online">Online / Remote</option>
                    <option value="in-person">In-Person</option>
                    <option value="hybrid">Hybrid</option>
                  </select>
                </div>

                <DropdownWithCustom
                  label="Location"
                  value={location}
                  options={LOCATION_PRESETS}
                  onChange={setLocation}
                  maxLength={140}
                  placeholder="Enter city or venue..."
                />

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Submission / GitHub Repo URL
                  </label>
                  <input
                    type="url"
                    maxLength={500}
                    value={submissionUrl}
                    onChange={(e) => setSubmissionUrl(e.target.value)}
                    placeholder="https://github.com/..."
                    className="w-full px-3 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900"
                  />
                </div>

                <DropdownWithCustom
                  label="Tracks / Domain"
                  value={tracks}
                  options={TRACK_PRESETS}
                  onChange={setTracks}
                  maxLength={300}
                  placeholder="Enter tracks or comma-separated skills..."
                />

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-stone-600 mb-1">
                      Min Team Size
                    </label>
                    <select
                      value={teamSizeMin}
                      onChange={(e) => {
                        const nextMin = e.target.value;
                        setTeamSizeMin(nextMin);
                        if (parseInt(teamSizeMax, 10) < parseInt(nextMin, 10)) {
                          setTeamSizeMax(nextMin);
                        }
                      }}
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900"
                    >
                      {TEAM_SIZE_OPTIONS.map((n) => (
                        <option key={n} value={String(n)}>
                          {n} {n === 1 ? 'member' : 'members'}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-600 mb-1">
                      Max Team Size
                    </label>
                    <select
                      value={teamSizeMax}
                      onChange={(e) => setTeamSizeMax(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900"
                    >
                      {TEAM_SIZE_OPTIONS.filter((n) => n >= (parseInt(teamSizeMin, 10) || 1)).map(
                        (n) => (
                          <option key={n} value={String(n)}>
                            {n} {n === 1 ? 'member' : 'members'}
                          </option>
                        ),
                      )}
                    </select>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Teammate Assignment */}
          {members.length > 0 && (
            <div className="pt-4 border-t border-stone-200/80 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-stone-800">
                  Participating Teammates &amp; Roles ({participants.length} selected)
                </span>
                {members.length > 1 && (
                  <button
                    type="button"
                    onClick={handleSelectAllMembers}
                    className="text-xs font-medium text-stone-600 hover:text-stone-900 cursor-pointer"
                  >
                    Select all ({Math.min(15, members.length)})
                  </button>
                )}
              </div>
              <div className="divide-y divide-stone-200/60 bg-stone-50/70 rounded-xl">
                {members.map((m) => {
                  const assigned = participants.find((p) => p.uid === m.uid);
                  return (
                    <div
                      key={m.uid}
                      className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <label className="flex items-center gap-2.5 text-sm text-stone-900 cursor-pointer min-w-0 min-h-[36px]">
                        <input
                          type="checkbox"
                          checked={Boolean(assigned)}
                          onChange={() => toggleMember(m)}
                          className="w-4 h-4 rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                        />
                        <span className="truncate font-medium">{m.displayName}</span>
                      </label>

                      {assigned && (
                        <div className="flex items-center gap-2.5 sm:justify-end">
                          {!isFree && parsedFeeNum > 0 && (
                            <span className="text-xs font-mono tabular-nums text-stone-600 whitespace-nowrap">
                              {formatMoney(assigned.feeShare, currency)} ·{' '}
                              <span
                                className={
                                  assigned.paymentStatus === 'paid'
                                    ? 'text-emerald-700 font-medium'
                                    : 'text-[#c94418] font-medium'
                                }
                              >
                                {assigned.paymentStatus === 'paid' ? 'Paid' : 'Pending'}
                              </span>
                            </span>
                          )}
                          <div className="w-44 sm:w-44">
                            <DropdownWithCustom
                              compact
                              ariaLabel={`Role for ${m.displayName}`}
                              value={assigned.role}
                              options={ROLE_SUGGESTIONS}
                              onChange={(nextRole) => updateRole(m.uid, nextRole)}
                              maxLength={60}
                              placeholder="Custom role..."
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Notes */}
          <div className="pt-4 border-t border-stone-200/80">
            <label className="block text-xs font-medium text-stone-600 mb-1">
              Important Notes, Eligibility &amp; Round Details
            </label>
            <textarea
              rows={3}
              maxLength={4000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Eligibility rules, pitch deck requirements, travel reimbursement, mentor schedule..."
              className="w-full px-3 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900"
            />
          </div>

          <footer className="sticky bottom-0 z-10 -mx-5 sm:-mx-6 -mb-5 px-5 sm:px-6 py-4 bg-white/95 backdrop-blur-sm border-t border-stone-200/80 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-sm font-medium text-stone-700 bg-white border border-stone-200 rounded-xl hover:bg-stone-50 transition-colors cursor-pointer min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 text-sm font-semibold text-white bg-[#F25C2A] rounded-xl hover:bg-[#e05222] shadow-xs disabled:opacity-60 transition-colors cursor-pointer min-h-[44px]"
            >
              {saving ? 'Saving...' : editingOpp ? 'Save Changes' : 'Save Opportunity'}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ImagePlus,
  Link2,
  Loader2,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  compressImageFileToDataUrl,
  createEmptyFeatureItem,
  findDuplicateDayConflict,
  formatDayBadge,
  formatFeatureIndex,
  getNextDayNumber,
  normalizeExternalScreenshotUrl,
} from '../lib/logbookUtils';
import {
  BLUEPRINT_LIMITS,
  LOGBOOK_CATEGORIES,
  LOGBOOK_PHASE_SUGGESTIONS,
  LOGBOOK_STATUS_LABELS,
  type LogbookAttachment,
  type LogbookCategory,
  type LogbookEntry,
  type LogbookEntryInput,
  type LogbookFeatureItem,
  type LogbookStatus,
} from '../types/tracker';

interface LogbookEntryModalProps {
  isOpen: boolean;
  editingEntry: LogbookEntry | null;
  initialDraft: LogbookEntryInput | null;
  existingEntries: LogbookEntry[];
  onClose: () => void;
  onSave: (input: LogbookEntryInput, existingEntry?: LogbookEntry) => Promise<void>;
  onSwitchToExistingDay: (entry: LogbookEntry) => void;
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function buildDefaultState(
  existingEntries: LogbookEntry[],
  editingEntry: LogbookEntry | null,
  initialDraft: LogbookEntryInput | null,
): LogbookEntryInput {
  if (editingEntry) {
    return {
      dayNumber: editingEntry.dayNumber,
      date: editingEntry.date,
      phase: editingEntry.phase,
      title: editingEntry.title,
      summary: editingEntry.summary,
      status: editingEntry.status,
      sourceType: editingEntry.sourceType,
      sourceRef: editingEntry.sourceRef,
      notes: editingEntry.notes,
      features:
        editingEntry.features.length > 0
          ? editingEntry.features.map((f) => ({ ...f }))
          : [createEmptyFeatureItem()],
      attachments: (editingEntry.attachments || []).map((a) => ({ ...a })),
    };
  }
  if (initialDraft) {
    return {
      ...initialDraft,
      features:
        initialDraft.features.length > 0
          ? initialDraft.features.map((f) => ({ ...f }))
          : [createEmptyFeatureItem()],
      attachments: (initialDraft.attachments || []).map((a) => ({ ...a })),
    };
  }
  return {
    dayNumber: getNextDayNumber(existingEntries),
    date: getTodayIso(),
    phase: 'Core Features',
    title: '',
    summary: '',
    status: 'completed',
    sourceType: 'manual',
    sourceRef: '',
    notes: '',
    features: [createEmptyFeatureItem()],
    attachments: [],
  };
}

export const LogbookEntryModal: React.FC<LogbookEntryModalProps> = ({
  isOpen,
  editingEntry,
  initialDraft,
  existingEntries,
  onClose,
  onSave,
  onSwitchToExistingDay,
}) => {
  const [form, setForm] = useState<LogbookEntryInput>(() =>
    buildDefaultState(existingEntries, editingEntry, initialDraft),
  );
  const [confirmedDraft, setConfirmedDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [externalUrl, setExternalUrl] = useState('');
  const [externalLabel, setExternalLabel] = useState('');
  const [attachmentError, setAttachmentError] = useState('');
  const [compressing, setCompressing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setForm(buildDefaultState(existingEntries, editingEntry, initialDraft));
      setConfirmedDraft(false);
      setError('');
      setExternalUrl('');
      setExternalLabel('');
      setAttachmentError('');
    }
  }, [isOpen, editingEntry, initialDraft, existingEntries]);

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

  const conflict = useMemo(
    () =>
      findDuplicateDayConflict(
        existingEntries,
        form.dayNumber,
        form.date,
        editingEntry?.id,
      ),
    [existingEntries, form.dayNumber, form.date, editingEntry],
  );

  if (!isOpen) return null;

  const isGitHubDraft = form.sourceType === 'github_draft' && !editingEntry;
  const conflictTarget = conflict.dayConflict || conflict.dateConflict;

  const updateFeature = (index: number, patch: Partial<LogbookFeatureItem>) => {
    setForm((prev) => ({
      ...prev,
      features: prev.features.map((f, idx) => (idx === index ? { ...f, ...patch } : f)),
    }));
  };

  const addFeature = () => {
    if (form.features.length >= BLUEPRINT_LIMITS.LOG_FEATURES_MAX) return;
    setForm((prev) => ({
      ...prev,
      features: [...prev.features, createEmptyFeatureItem({ status: prev.status })],
    }));
  };

  const removeFeature = (index: number) => {
    if (form.features.length <= 1) return;
    setForm((prev) => ({
      ...prev,
      features: prev.features.filter((_, idx) => idx !== index),
    }));
  };

  const handleAddExternalScreenshot = () => {
    setAttachmentError('');
    if (form.attachments.length >= BLUEPRINT_LIMITS.LOG_ATTACHMENTS_MAX) {
      setAttachmentError(`Maximum ${BLUEPRINT_LIMITS.LOG_ATTACHMENTS_MAX} screenshots per day entry.`);
      return;
    }
    try {
      const cleanUrl = normalizeExternalScreenshotUrl(externalUrl);
      const nextAtt: LogbookAttachment = {
        id: `att-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        label:
          externalLabel.trim().slice(0, BLUEPRINT_LIMITS.LOG_ATT_LABEL_MAX) ||
          `Screenshot ${form.attachments.length + 1}`,
        url: cleanUrl,
        kind: 'url',
      };
      setForm((prev) => ({
        ...prev,
        attachments: [...prev.attachments, nextAtt],
      }));
      setExternalUrl('');
      setExternalLabel('');
    } catch (err) {
      setAttachmentError(err instanceof Error ? err.message : 'Invalid screenshot URL.');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAttachmentError('');

    if (form.attachments.length >= BLUEPRINT_LIMITS.LOG_ATTACHMENTS_MAX) {
      setAttachmentError(`Maximum ${BLUEPRINT_LIMITS.LOG_ATTACHMENTS_MAX} screenshots per day entry.`);
      return;
    }

    setCompressing(true);
    try {
      const compressedDataUrl = await compressImageFileToDataUrl(file);
      const baseName = file.name.replace(/\.[^.]+$/, '').slice(0, BLUEPRINT_LIMITS.LOG_ATT_LABEL_MAX);
      const nextAtt: LogbookAttachment = {
        id: `att-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        label: baseName || `Screenshot ${form.attachments.length + 1}`,
        url: compressedDataUrl,
        kind: 'upload',
      };
      setForm((prev) => ({
        ...prev,
        attachments: [...prev.attachments, nextAtt],
      }));
    } catch (err) {
      setAttachmentError(err instanceof Error ? err.message : 'Unable to process image.');
    } finally {
      setCompressing(false);
    }
  };

  const removeAttachment = (attId: string) => {
    setForm((prev) => ({
      ...prev,
      attachments: prev.attachments.filter((a) => a.id !== attId),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (conflictTarget) {
      setError(
        conflict.dayConflict
          ? `${formatDayBadge(form.dayNumber)} already exists. Edit that day to append features instead of creating a duplicate.`
          : `An entry for ${form.date} already exists. Edit that day to keep your timeline consolidated.`,
      );
      return;
    }

    if (isGitHubDraft && !confirmedDraft) {
      setError('Please confirm that you reviewed this imported GitHub draft before saving.');
      return;
    }

    setSubmitting(true);
    try {
      await onSave(form, editingEntry ?? undefined);
      onClose();
    } catch (err) {
      if (err instanceof Error) {
        try {
          const parsed = JSON.parse(err.message);
          setError(parsed?.error || err.message);
        } catch {
          setError(err.message);
        }
      } else {
        setError('Unable to save logbook entry.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="logbook-modal-title"
    >
      <div className="w-full max-w-3xl max-h-[90vh] bg-white border border-stone-200 rounded-2xl shadow-xl flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-stone-200/80 flex items-center justify-between gap-4">
          <div>
            <h2 id="logbook-modal-title" className="text-base font-bold text-stone-900">
              {editingEntry
                ? `Edit ${formatDayBadge(editingEntry.dayNumber)} Entry`
                : isGitHubDraft
                  ? 'Review GitHub Draft Entry'
                  : 'New Development Day Entry'}
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Group multiple features worked on during a single development day.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close entry editor"
            className="p-2 text-stone-400 hover:text-stone-700 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {error && (
            <div className="px-3.5 py-2.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl">
              {error}
            </div>
          )}

          {conflictTarget && (
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">
                    {conflict.dayConflict
                      ? `${formatDayBadge(conflict.dayConflict.dayNumber)} is already logged (${conflict.dayConflict.title})`
                      : `${conflict.dateConflict?.date} is already logged as ${formatDayBadge(conflict.dateConflict?.dayNumber || 1)}`}
                  </p>
                  <p className="text-amber-800 mt-0.5">
                    One development day can hold up to {BLUEPRINT_LIMITS.LOG_FEATURES_MAX} features. Append new features directly to the existing day instead.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSwitchToExistingDay(conflictTarget)}
                className="px-3 py-1.5 text-xs font-semibold text-stone-900 bg-white border border-amber-300 rounded-lg hover:bg-amber-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Edit &amp; Append Feature
              </button>
            </div>
          )}

          {/* Core Day Metadata */}
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Development Day *
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-stone-400 pointer-events-none">
                    DAY
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={BLUEPRINT_LIMITS.LOG_DAY_MAX}
                    required
                    value={form.dayNumber}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        dayNumber: Math.max(1, parseInt(e.target.value || '1', 10) || 1),
                      }))
                    }
                    className="w-full pl-12 pr-3 py-2 text-sm font-mono tabular-nums text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Date *
                </label>
                <input
                  type="date"
                  required
                  value={form.date}
                  onChange={(e) => setForm((prev) => ({ ...prev, date: e.target.value }))}
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Day Status
                </label>
                <select
                  value={form.status}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      status: e.target.value as LogbookStatus,
                    }))
                  }
                  className="w-full px-3.5 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900"
                >
                  {Object.entries(LOGBOOK_STATUS_LABELS).map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Entry Title *
                </label>
                <input
                  type="text"
                  required
                  maxLength={BLUEPRINT_LIMITS.LOG_TITLE_MAX}
                  value={form.title}
                  onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="e.g. Application Architecture & Auth"
                  className="w-full px-3.5 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Development Phase *
                </label>
                <input
                  type="text"
                  required
                  list="logbook-phase-suggestions"
                  maxLength={BLUEPRINT_LIMITS.LOG_PHASE_MAX}
                  value={form.phase}
                  onChange={(e) => setForm((prev) => ({ ...prev, phase: e.target.value }))}
                  placeholder="e.g. Foundation, Core Features, UI Polish"
                  className="w-full px-3.5 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900"
                />
                <datalist id="logbook-phase-suggestions">
                  {LOGBOOK_PHASE_SUGGESTIONS.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Short Summary
              </label>
              <textarea
                rows={2}
                maxLength={BLUEPRINT_LIMITS.LOG_SUMMARY_MAX}
                value={form.summary}
                onChange={(e) => setForm((prev) => ({ ...prev, summary: e.target.value }))}
                placeholder="Brief summary of what moved forward on this development day..."
                className="w-full px-3.5 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 resize-none"
              />
            </div>
          </div>

          {/* Features Grouped Under This Day */}
          <div className="pt-4 border-t border-stone-200/80 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-stone-900">
                  Features Worked On ({form.features.length}/{BLUEPRINT_LIMITS.LOG_FEATURES_MAX})
                </h3>
                <p className="text-xs text-stone-500">
                  Group each distinct feature, enhancement, or bug fix under this day.
                </p>
              </div>
              <button
                type="button"
                disabled={form.features.length >= BLUEPRINT_LIMITS.LOG_FEATURES_MAX}
                onClick={addFeature}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-800 bg-stone-100 hover:bg-stone-200/80 disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Feature
              </button>
            </div>

            <div className="space-y-4">
              {form.features.map((feat, idx) => (
                <div
                  key={feat.id}
                  className="p-4 bg-stone-50/70 border border-stone-200/80 rounded-xl space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-semibold text-[#c94418]">
                      {formatFeatureIndex(idx)}
                    </span>
                    {form.features.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeFeature(idx)}
                        className="inline-flex items-center gap-1 text-xs text-stone-500 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-1">
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Feature Title *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={BLUEPRINT_LIMITS.LOG_FEAT_TITLE_MAX}
                        value={feat.title}
                        onChange={(e) => updateFeature(idx, { title: e.target.value })}
                        placeholder="e.g. Dashboard Filters"
                        className="w-full px-3 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Category
                      </label>
                      <select
                        value={feat.category}
                        onChange={(e) =>
                          updateFeature(idx, { category: e.target.value as LogbookCategory })
                        }
                        className="w-full px-3 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900"
                      >
                        {LOGBOOK_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Status
                      </label>
                      <select
                        value={feat.status}
                        onChange={(e) =>
                          updateFeature(idx, { status: e.target.value as LogbookStatus })
                        }
                        className="w-full px-3 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900"
                      >
                        {Object.entries(LOGBOOK_STATUS_LABELS).map(([val, label]) => (
                          <option key={val} value={val}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Changes Made (one bullet per line)
                    </label>
                    <textarea
                      rows={3}
                      maxLength={BLUEPRINT_LIMITS.LOG_FEAT_CHANGES_MAX}
                      value={feat.changes}
                      onChange={(e) => updateFeature(idx, { changes: e.target.value })}
                      placeholder="- Added timeline filtering by phase and category&#10;- Connected Firestore live updates"
                      className="w-full px-3 py-2 text-xs text-stone-900 bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Technologies Involved (comma-separated)
                      </label>
                      <input
                        type="text"
                        maxLength={BLUEPRINT_LIMITS.LOG_FEAT_TECH_MAX}
                        value={feat.technologies}
                        onChange={(e) => updateFeature(idx, { technologies: e.target.value })}
                        placeholder="React, TypeScript, Firestore, Express"
                        className="w-full px-3 py-2 text-xs text-stone-900 bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Bugs Fixed (optional)
                      </label>
                      <input
                        type="text"
                        maxLength={BLUEPRINT_LIMITS.LOG_FEAT_BUGS_MAX}
                        value={feat.bugsFixed}
                        onChange={(e) => updateFeature(idx, { bugsFixed: e.target.value })}
                        placeholder="Fixed mobile header overflow & stale query state"
                        className="w-full px-3 py-2 text-xs text-stone-900 bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Feature Notes / Technical Decisions (optional)
                    </label>
                    <input
                      type="text"
                      maxLength={BLUEPRINT_LIMITS.LOG_FEAT_NOTES_MAX}
                      value={feat.notes}
                      onChange={(e) => updateFeature(idx, { notes: e.target.value })}
                      placeholder="Why this approach was chosen or follow-up considerations"
                      className="w-full px-3 py-2 text-xs text-stone-900 bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Optional Day Notes & Screenshots */}
          <div className="pt-4 border-t border-stone-200/80 space-y-4">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1">
                Technical Notes / Architecture Reflections (optional)
              </label>
              <textarea
                rows={2}
                maxLength={BLUEPRINT_LIMITS.LOG_NOTES_MAX}
                value={form.notes}
                onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                placeholder="Broader tradeoffs, lessons learned, or context for future teammates..."
                className="w-full px-3.5 py-2 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900 resize-none"
              />
            </div>

            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-stone-900">
                    Screenshots &amp; Visual Attachments ({form.attachments.length}/{BLUEPRINT_LIMITS.LOG_ATTACHMENTS_MAX})
                  </h3>
                  <p className="text-xs text-stone-500">
                    Upload local screenshots (auto-compressed &le; 140 KB) or attach external image URLs.
                  </p>
                </div>

                <div className="shrink-0">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={compressing || form.attachments.length >= BLUEPRINT_LIMITS.LOG_ATTACHMENTS_MAX}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-stone-800 bg-stone-100 hover:bg-stone-200/80 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                  >
                    {compressing ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Compressing...
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5" />
                        Upload Screenshot
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Link2 className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={externalUrl}
                    onChange={(e) => setExternalUrl(e.target.value)}
                    placeholder="https://... (external screenshot URL)"
                    className="w-full pl-8 pr-3 py-2 text-xs text-stone-900 bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900"
                  />
                </div>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.LOG_ATT_LABEL_MAX}
                  value={externalLabel}
                  onChange={(e) => setExternalLabel(e.target.value)}
                  placeholder="Caption (optional)"
                  className="sm:w-44 px-3 py-2 text-xs text-stone-900 bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-stone-900"
                />
                <button
                  type="button"
                  disabled={!externalUrl.trim() || form.attachments.length >= BLUEPRINT_LIMITS.LOG_ATTACHMENTS_MAX}
                  onClick={handleAddExternalScreenshot}
                  className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-medium text-stone-800 bg-white border border-stone-200 rounded-lg hover:bg-stone-50 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  Add URL
                </button>
              </div>

              {attachmentError && (
                <p className="text-xs font-medium text-red-600">{attachmentError}</p>
              )}

              {form.attachments.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {form.attachments.map((att) => (
                    <div
                      key={att.id}
                      className="border border-stone-200 rounded-xl overflow-hidden bg-stone-50"
                    >
                      <div className="h-24 bg-stone-100 relative overflow-hidden">
                        <img
                          src={att.url}
                          alt={att.label}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => removeAttachment(att.id)}
                          aria-label={`Remove ${att.label}`}
                          className="absolute top-1.5 right-1.5 p-1 bg-stone-900/80 text-white rounded-md hover:bg-stone-900 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] text-stone-600">
                        <span className="truncate font-medium">{att.label}</span>
                        <span className="font-mono text-stone-400 shrink-0">
                          {att.kind === 'upload' ? 'Compressed' : 'URL'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {isGitHubDraft && (
            <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-xl space-y-2">
              <div className="text-xs text-stone-600">
                <span className="font-semibold text-stone-900">Source Provenance:</span>{' '}
                <span className="font-mono">{form.sourceRef || 'GitHub Commit Draft'}</span>
              </div>
              <label className="inline-flex items-start gap-2 text-xs font-medium text-stone-800 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={confirmedDraft}
                  onChange={(e) => setConfirmedDraft(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-stone-300 text-stone-900 focus:ring-stone-900"
                />
                <span>
                  I have reviewed this commit-generated draft and confirm the features, categories, and status are accurate.
                </span>
              </label>
            </div>
          )}

          <div className="sticky bottom-0 z-10 -mx-5 sm:-mx-6 -mb-5 px-5 sm:px-6 py-4 bg-white/95 backdrop-blur-sm border-t border-stone-200/80 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-sm font-medium text-stone-700 bg-white border border-stone-200 rounded-xl hover:bg-stone-50 transition-colors cursor-pointer min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || Boolean(conflictTarget)}
              className="px-6 py-2.5 text-sm font-semibold text-white bg-[#F25C2A] rounded-xl hover:bg-[#e05222] shadow-xs disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap min-h-[44px]"
            >
              {submitting
                ? 'Saving...'
                : editingEntry
                  ? 'Save Changes'
                  : isGitHubDraft
                    ? 'Confirm & Publish Day'
                    : 'Publish Day Entry'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

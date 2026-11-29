import React, { useMemo, useState } from 'react';
import { Check, Pencil, Pin, Plus, StickyNote, Trash2, X } from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  NOTE_CATEGORY_LABELS,
  type NoteCategory,
  type TeamNote,
  type TeamNoteInput,
} from '../types/tracker';

interface QuickNotesSectionProps {
  notes: TeamNote[];
  loading?: boolean;
  currentUserId: string;
  isAdmin: boolean;
  onSaveNote: (input: TeamNoteInput, existing?: TeamNote) => Promise<void>;
  onTogglePinned: (note: TeamNote) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
}

type NoteFilter = 'all' | NoteCategory;

const CATEGORIES: NoteCategory[] = ['meeting', 'brainstorm', 'general'];

const CATEGORY_PLACEHOLDERS: Record<NoteCategory, string> = {
  meeting: 'Jot down meeting minutes, decisions, or next action items...',
  brainstorm: 'Drop a hackathon pitch, feature idea, or tech stack thought...',
  general: 'Leave a quick workspace reminder or note for teammates...',
};

function getTimestampMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'object') {
    const obj = ts as { seconds?: number; nanoseconds?: number; toMillis?: () => number };
    if (typeof obj.toMillis === 'function') return obj.toMillis();
    if (typeof obj.seconds === 'number') {
      return obj.seconds * 1000 + Math.floor((obj.nanoseconds ?? 0) / 1_000_000);
    }
  }
  return 0;
}

function formatRelativeTime(ms: number): string {
  if (!ms) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export const QuickNotesSection: React.FC<QuickNotesSectionProps> = ({
  notes,
  loading = false,
  currentUserId,
  isAdmin,
  onSaveNote,
  onTogglePinned,
  onDeleteNote,
}) => {
  const [filter, setFilter] = useState<NoteFilter>('all');
  const [category, setCategory] = useState<NoteCategory>('meeting');
  const [content, setContent] = useState('');
  const [pinOnCreate, setPinOnCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCategory, setEditCategory] = useState<NoteCategory>('general');
  const [editContent, setEditContent] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyNoteId, setBusyNoteId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const sortedNotes = useMemo(() => {
    return [...notes].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return getTimestampMs(b.createdAt) - getTimestampMs(a.createdAt);
    });
  }, [notes]);

  const counts = useMemo(() => {
    return {
      all: sortedNotes.length,
      meeting: sortedNotes.filter((n) => n.category === 'meeting').length,
      brainstorm: sortedNotes.filter((n) => n.category === 'brainstorm').length,
      general: sortedNotes.filter((n) => n.category === 'general').length,
    };
  }, [sortedNotes]);

  const filteredNotes = useMemo(() => {
    if (filter === 'all') return sortedNotes;
    return sortedNotes.filter((n) => n.category === filter);
  }, [sortedNotes, filter]);

  const visibleNotes = showAll ? filteredNotes : filteredNotes.slice(0, 5);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = content.trim();
    if (!trimmed || saving) return;

    setSaving(true);
    setError('');
    try {
      await onSaveNote({
        category,
        content: trimmed,
        pinned: pinOnCreate,
      });
      setContent('');
      setPinOnCreate(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save note right now.');
    } finally {
      setSaving(false);
    }
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      if (content.trim() && !saving) {
        void handleSubmit(e as unknown as React.FormEvent);
      }
    }
  };

  const startEdit = (note: TeamNote) => {
    setEditingId(note.id);
    setEditCategory(note.category);
    setEditContent(note.content);
    setConfirmDeleteId(null);
    setError('');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditContent('');
  };

  const handleSaveEdit = async (note: TeamNote) => {
    const trimmed = editContent.trim();
    if (!trimmed || editSaving) return;

    setEditSaving(true);
    setError('');
    try {
      await onSaveNote(
        {
          category: editCategory,
          content: trimmed,
          pinned: note.pinned,
        },
        note,
      );
      setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update note.');
    } finally {
      setEditSaving(false);
    }
  };

  const handleTogglePin = async (note: TeamNote) => {
    if (busyNoteId) return;
    setBusyNoteId(note.id);
    setError('');
    try {
      await onTogglePinned(note);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update pin state.');
    } finally {
      setBusyNoteId(null);
    }
  };

  const handleDelete = async (noteId: string) => {
    if (busyNoteId) return;
    setBusyNoteId(noteId);
    setError('');
    try {
      await onDeleteNote(noteId);
      setConfirmDeleteId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete note.');
    } finally {
      setBusyNoteId(null);
    }
  };

  const filterTabs: Array<{ id: NoteFilter; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'meeting', label: 'Meeting' },
    { id: 'brainstorm', label: 'Brainstorm' },
    { id: 'general', label: 'General' },
  ];

  return (
    <section
      id="quick-notes-section"
      className="bg-white border border-stone-200/80 rounded-2xl overflow-hidden"
    >
      {/* Header + Filter Tabs */}
      <div className="px-5 py-4 border-b border-stone-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-stone-900">Quick Notes</h2>
            <span className="text-xs font-mono tabular-nums text-stone-500">
              {notes.length}
            </span>
          </div>
          <p className="text-xs text-stone-500 mt-0.5">
            Capture meeting minutes, brainstorm ideas, and quick workspace reminders
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Filter quick notes"
          className="flex items-center gap-1 overflow-x-auto p-1 bg-stone-100 rounded-xl no-scrollbar self-start lg:self-auto"
        >
          {filterTabs.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <span>{tab.label}</span>
                  <span className={active ? 'text-stone-500' : 'text-stone-500'}>
                    {counts[tab.id]}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Inline Note Composer */}
      <form
        onSubmit={handleSubmit}
        className="px-5 py-4 border-b border-stone-200/80 bg-stone-50/40 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1 p-1 bg-white border border-stone-200/80 rounded-xl">
            {CATEGORIES.map((cat) => {
              const selected = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selected
                      ? 'bg-[#F25C2A]/10 text-[#c94418] font-semibold'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {NOTE_CATEGORY_LABELS[cat]}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setPinOnCreate((v) => !v)}
            aria-pressed={pinOnCreate}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[36px] ${
              pinOnCreate
                ? 'bg-stone-900 text-white border-stone-900'
                : 'bg-white text-stone-600 border-stone-200 hover:text-stone-900 hover:bg-stone-50'
            }`}
          >
            <Pin className="w-3.5 h-3.5" />
            {pinOnCreate ? 'Pinned on post' : 'Pin note'}
          </button>
        </div>

        <div>
          <label htmlFor="quick-note-input" className="sr-only">
            Write a quick note
          </label>
          <textarea
            id="quick-note-input"
            rows={2}
            value={content}
            maxLength={BLUEPRINT_LIMITS.NOTE_CONTENT_MAX}
            onChange={(e) => setContent(e.target.value)}
            onKeyDown={handleComposerKeyDown}
            placeholder={CATEGORY_PLACEHOLDERS[category]}
            className="w-full px-3.5 py-2.5 text-sm text-stone-900 bg-white border border-stone-200 rounded-xl resize-y min-h-[68px] focus:outline-none focus:ring-2 focus:ring-stone-900"
          />
        </div>

        {error && (
          <p className="text-xs font-medium text-red-600" role="alert">
            {error}
          </p>
        )}

        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-stone-500 font-mono tabular-nums">
            {content.length}/{BLUEPRINT_LIMITS.NOTE_CONTENT_MAX} · Ctrl+Enter to post
          </span>

          <button
            type="submit"
            disabled={!content.trim() || saving}
            className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#F25C2A] rounded-xl hover:bg-[#e05222] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <Plus className="w-3.5 h-3.5" />
            {saving ? 'Posting...' : 'Post Note'}
          </button>
        </div>
      </form>

      {/* Notes List */}
      {loading ? (
        <div className="divide-y divide-stone-100">
          {[1, 2].map((row) => (
            <div key={row} className="px-5 py-4 space-y-2">
              <div className="h-3.5 w-3/4 bg-stone-200 rounded animate-pulse" />
              <div className="h-3 w-48 bg-stone-100 rounded animate-pulse" />
            </div>
          ))}
        </div>
      ) : visibleNotes.length === 0 ? (
        <div className="px-6 py-10 text-center">
          <div className="w-10 h-10 rounded-2xl bg-stone-100 text-stone-500 flex items-center justify-center mx-auto mb-2.5">
            <StickyNote className="w-4 h-4" />
          </div>
          <p className="text-sm font-medium text-stone-900">
            {notes.length === 0 ? 'No quick notes yet' : 'No notes in this category'}
          </p>
          <p className="text-xs text-stone-500 mt-1 max-w-md mx-auto">
            {notes.length === 0
              ? 'Use the composer above to jot down meeting minutes, hackathon ideas, or quick reminders for your team.'
              : 'Switch back to All or post a new note under this category.'}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-stone-100">
          {visibleNotes.map((note) => {
            const canModify = isAdmin || note.authorUid === currentUserId;
            const isEditing = editingId === note.id;
            const isConfirmingDelete = confirmDeleteId === note.id;
            const tsMs = getTimestampMs(note.createdAt);

            return (
              <article
                key={note.id}
                className="px-5 py-3.5 hover:bg-stone-50/50 transition-colors"
              >
                {isEditing ? (
                  <div className="space-y-2.5">
                    <div className="inline-flex items-center gap-1 p-1 bg-stone-100 rounded-xl">
                      {CATEGORIES.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setEditCategory(cat)}
                          className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            editCategory === cat
                              ? 'bg-white text-stone-900 shadow-xs'
                              : 'text-stone-600 hover:text-stone-900'
                          }`}
                        >
                          {NOTE_CATEGORY_LABELS[cat]}
                        </button>
                      ))}
                    </div>

                    <textarea
                      rows={3}
                      value={editContent}
                      maxLength={BLUEPRINT_LIMITS.NOTE_CONTENT_MAX}
                      onChange={(e) => setEditContent(e.target.value)}
                      className="w-full px-3 py-2 text-sm text-stone-900 bg-white border border-stone-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-900"
                    />

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={cancelEdit}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-stone-600 bg-white border border-stone-200 rounded-xl hover:bg-stone-50 cursor-pointer whitespace-nowrap shrink-0 min-h-[34px]"
                      >
                        <X className="w-3.5 h-3.5" />
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={!editContent.trim() || editSaving}
                        onClick={() => handleSaveEdit(note)}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-semibold text-white bg-stone-900 rounded-xl hover:bg-stone-800 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0 min-h-[34px]"
                      >
                        <Check className="w-3.5 h-3.5" />
                        {editSaving ? 'Saving...' : 'Save'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="text-sm text-stone-800 leading-relaxed whitespace-pre-wrap break-words">
                        {note.content}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-500">
                        {note.pinned && (
                          <>
                            <span className="font-medium text-[#F25C2A]">Pinned</span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span className="font-medium text-stone-700">
                          {NOTE_CATEGORY_LABELS[note.category]}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{note.authorName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-xs text-stone-500">
                          {formatRelativeTime(tsMs)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleTogglePin(note)}
                        disabled={busyNoteId === note.id}
                        title={note.pinned ? 'Unpin note' : 'Pin note to top'}
                        aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
                        className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                          note.pinned
                            ? 'text-[#F25C2A] bg-[#F25C2A]/10 hover:bg-[#F25C2A]/15'
                            : 'text-stone-400 hover:text-stone-700 hover:bg-stone-100'
                        }`}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>

                      {canModify && !isConfirmingDelete && (
                        <>
                          <button
                            type="button"
                            onClick={() => startEdit(note)}
                            title="Edit note"
                            aria-label="Edit note"
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-xl transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(note.id)}
                            title="Delete note"
                            aria-label="Delete note"
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center text-stone-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}

                      {canModify && isConfirmingDelete && (
                        <div className="flex items-center gap-1 pl-1">
                          <button
                            type="button"
                            disabled={busyNoteId === note.id}
                            onClick={() => handleDelete(note.id)}
                            className="px-2.5 py-1 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                          >
                            {busyNoteId === note.id ? '...' : 'Delete'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 text-xs font-medium text-stone-600 hover:text-stone-900 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Footer Show More / Fewer */}
      {filteredNotes.length > 5 && (
        <div className="px-5 py-2.5 border-t border-stone-100 bg-stone-50/40 flex items-center justify-between">
          <span className="text-xs text-stone-500 tabular-nums">
            Showing {visibleNotes.length} of {filteredNotes.length} notes
          </span>
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="text-xs font-medium text-stone-700 hover:text-stone-900 cursor-pointer whitespace-nowrap shrink-0 py-1"
          >
            {showAll ? 'Show fewer' : 'Show all notes'}
          </button>
        </div>
      )}
    </section>
  );
};

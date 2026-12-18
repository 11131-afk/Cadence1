import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { CalisthenicsSplit, WorkoutNote } from '../types/cadence';

interface WorkoutNoteSheetProps {
  isOpen: boolean;
  editingNote: WorkoutNote | null;
  onClose: () => void;
  onSave: (data: { title: string; body: string; split: CalisthenicsSplit; pinned: boolean }) => void;
  onDelete?: (id: string) => void;
}

const SPLITS: CalisthenicsSplit[] = ['Push', 'Pull', 'Skills', 'Legs & Core'];

export const WorkoutNoteSheet: React.FC<WorkoutNoteSheetProps> = ({
  isOpen,
  editingNote,
  onClose,
  onSave,
  onDelete,
}) => {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [split, setSplit] = useState<CalisthenicsSplit>('Skills');
  const [pinned, setPinned] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
    if (editingNote) {
      setTitle(editingNote.title);
      setBody(editingNote.body);
      setSplit(editingNote.split);
      setPinned(editingNote.pinned);
    } else {
      setTitle('');
      setBody('');
      setSplit('Skills');
      setPinned(false);
    }
  }, [editingNote, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    const trimmedBody = body.trim();
    if (!trimmedTitle && !trimmedBody) return;
    onSave({
      title: trimmedTitle || 'Skill Cue',
      body: trimmedBody,
      split,
      pinned,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="workout-note-sheet-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#151922] border-t sm:border border-slate-200 dark:border-slate-800 p-5 sm:p-6 pb-[calc(1.75rem+env(safe-area-inset-bottom,0px))] sm:pb-6 shadow-2xl max-h-[90dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-5 sm:hidden" />

        <div className="flex items-center justify-between gap-4 mb-5">
          <h3 id="workout-note-sheet-title" className="text-lg font-semibold text-slate-900 dark:text-white">
            {editingNote ? 'Edit Skill Cue' : 'New Skill Cue'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="workout-note-title" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              Title
            </label>
            <input
              id="workout-note-title"
              type="text"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="False grip transition, hollow line, or elbow lockout"
              className="w-full min-h-[48px] px-4 rounded-xl bg-slate-100 dark:bg-[#1D2330] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-base font-medium border border-transparent focus:border-[#007AFF] focus:bg-white dark:focus:bg-[#151922] focus:outline-none transition-colors"
            />
          </div>

          <div>
            <label htmlFor="workout-note-body" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              Technique &amp; Progression Notes
            </label>
            <textarea
              id="workout-note-body"
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Scapular depression held steady for 15s on parallettes..."
              className="w-full p-4 rounded-xl bg-slate-100 dark:bg-[#1D2330] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-base sm:text-sm leading-relaxed border border-transparent focus:border-[#007AFF] focus:bg-white dark:focus:bg-[#151922] focus:outline-none transition-colors resize-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 dark:bg-[#1D2330] rounded-xl">
              {SPLITS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSplit(s)}
                  className={`min-h-[38px] px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    split === s
                      ? 'bg-white dark:bg-[#2A3142] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {s === 'Legs & Core' ? 'Legs/Core' : s}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setPinned((p) => !p)}
              className={`min-h-[44px] px-4 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                pinned
                  ? 'border-[#007AFF] bg-[#007AFF]/10 text-[#007AFF] dark:text-[#0A84FF]'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {pinned ? 'Pinned' : 'Pin Cue'}
            </button>
          </div>

          {editingNote && onDelete && confirmDelete ? (
            <div
              role="alertdialog"
              aria-labelledby="confirm-delete-note-title"
              className="rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 p-3.5 space-y-3"
            >
              <div>
                <p
                  id="confirm-delete-note-title"
                  className="text-sm font-semibold text-rose-900 dark:text-rose-200"
                >
                  Are you sure you want to delete this cue?
                </p>
                <p className="mt-0.5 text-xs text-rose-700 dark:text-rose-300">
                  “{editingNote.title}” will be removed from your skill cues.
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="flex-1 min-h-[48px] px-4 rounded-xl bg-white dark:bg-[#1D2330] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-[#262E3F] transition-colors whitespace-nowrap"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDelete(editingNote.id);
                    onClose();
                  }}
                  className="flex-1 min-h-[48px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  Delete Cue
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 pt-2">
              {editingNote && onDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[48px] px-5 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 text-sm font-medium hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors whitespace-nowrap"
                >
                  Delete
                </button>
              )}
              <button
                type="submit"
                className="flex-1 min-h-[48px] rounded-xl bg-[#007AFF] hover:bg-[#0066D6] active:scale-[0.99] text-white text-sm font-semibold transition-all whitespace-nowrap"
              >
                {editingNote ? 'Save Cue' : 'Save Skill Cue'}
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
};

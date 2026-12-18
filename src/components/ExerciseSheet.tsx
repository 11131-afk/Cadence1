import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { CalisthenicsExercise, CalisthenicsSplit } from '../types/cadence';

interface ExerciseSheetProps {
  isOpen: boolean;
  editingExercise: CalisthenicsExercise | null;
  weightUnit: 'kg' | 'lbs';
  onClose: () => void;
  onSave: (data: {
    name: string;
    split: CalisthenicsSplit;
    progression: string;
    sets: number;
    targetType: 'reps' | 'hold';
    targetValue: number;
    addedWeight: number;
  }) => void;
  onDelete?: (id: string) => void;
}

const SPLITS: CalisthenicsSplit[] = ['Push', 'Pull', 'Skills', 'Legs & Core'];

export const ExerciseSheet: React.FC<ExerciseSheetProps> = ({
  isOpen,
  editingExercise,
  weightUnit,
  onClose,
  onSave,
  onDelete,
}) => {
  const [name, setName] = useState('');
  const [split, setSplit] = useState<CalisthenicsSplit>('Push');
  const [progression, setProgression] = useState('Bodyweight');
  const [sets, setSets] = useState(4);
  const [targetType, setTargetType] = useState<'reps' | 'hold'>('reps');
  const [targetValue, setTargetValue] = useState('10');
  const [addedWeight, setAddedWeight] = useState('0');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
    if (editingExercise) {
      setName(editingExercise.name);
      setSplit(editingExercise.split);
      setProgression(editingExercise.progression);
      setSets(editingExercise.sets);
      setTargetType(editingExercise.targetType);
      setTargetValue(String(editingExercise.targetValue));
      setAddedWeight(String(editingExercise.addedWeight));
    } else {
      setName('');
      setSplit('Push');
      setProgression('Bodyweight');
      setSets(4);
      setTargetType('reps');
      setTargetValue('10');
      setAddedWeight('0');
    }
  }, [editingExercise, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onSave({
      name: trimmed,
      split,
      progression: progression.trim() || 'Bodyweight',
      sets: Math.max(1, Math.min(8, sets)),
      targetType,
      targetValue: Math.max(1, Number(targetValue) || (targetType === 'hold' ? 15 : 8)),
      addedWeight: Math.max(0, Number(addedWeight) || 0),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="exercise-sheet-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#151922] border-t sm:border border-slate-200 dark:border-slate-800 p-5 sm:p-6 pb-[calc(1.75rem+env(safe-area-inset-bottom,0px))] sm:pb-6 shadow-2xl max-h-[90dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-5 sm:hidden" />

        <div className="flex items-center justify-between gap-4 mb-5">
          <h3 id="exercise-sheet-title" className="text-lg font-semibold text-slate-900 dark:text-white">
            {editingExercise ? 'Edit Movement' : 'Add Calisthenics Movement'}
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
            <label htmlFor="exercise-name" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              Movement or Skill
            </label>
            <input
              id="exercise-name"
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Muscle-Up, Planche Lean, or Handstand Hold"
              className="w-full min-h-[48px] px-4 rounded-xl bg-slate-100 dark:bg-[#1D2330] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-base border border-transparent focus:border-[#007AFF] focus:bg-white dark:focus:bg-[#151922] focus:outline-none transition-colors"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              Focus Split
            </span>
            <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 dark:bg-[#1D2330] rounded-xl">
              {SPLITS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSplit(s)}
                  className={`min-h-[40px] px-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap truncate ${
                    split === s
                      ? 'bg-white dark:bg-[#2A3142] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {s === 'Legs & Core' ? 'Legs/Core' : s}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="exercise-progression" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Progression / Setup
              </label>
              <input
                id="exercise-progression"
                type="text"
                value={progression}
                onChange={(e) => setProgression(e.target.value)}
                placeholder="Tuck, Rings, Floor"
                className="w-full min-h-[48px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#1D2330] text-slate-900 dark:text-white text-base sm:text-sm border border-transparent focus:border-[#007AFF] focus:outline-none"
              />
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Target Mode
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-[#1D2330] rounded-xl min-h-[48px]">
                <button
                  type="button"
                  onClick={() => setTargetType('reps')}
                  className={`rounded-lg text-xs font-medium transition-colors ${
                    targetType === 'reps'
                      ? 'bg-white dark:bg-[#2A3142] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Reps
                </button>
                <button
                  type="button"
                  onClick={() => setTargetType('hold')}
                  className={`rounded-lg text-xs font-medium transition-colors ${
                    targetType === 'hold'
                      ? 'bg-white dark:bg-[#2A3142] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Hold (s)
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="exercise-sets" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Sets
              </label>
              <select
                id="exercise-sets"
                value={sets}
                onChange={(e) => setSets(Number(e.target.value))}
                className="w-full min-h-[48px] px-3 rounded-xl bg-slate-100 dark:bg-[#1D2330] text-slate-900 dark:text-white font-mono text-base sm:text-sm border border-transparent focus:border-[#007AFF] focus:outline-none"
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="exercise-target" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                {targetType === 'hold' ? 'Hold (sec)' : 'Reps / Set'}
              </label>
              <input
                id="exercise-target"
                type="number"
                min="1"
                value={targetValue}
                onChange={(e) => setTargetValue(e.target.value)}
                className="w-full min-h-[48px] px-3 rounded-xl bg-slate-100 dark:bg-[#1D2330] text-slate-900 dark:text-white font-mono text-base sm:text-sm border border-transparent focus:border-[#007AFF] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="exercise-weight" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Added ({weightUnit})
              </label>
              <input
                id="exercise-weight"
                type="number"
                min="0"
                step="0.5"
                value={addedWeight}
                onChange={(e) => setAddedWeight(e.target.value)}
                className="w-full min-h-[48px] px-3 rounded-xl bg-slate-100 dark:bg-[#1D2330] text-slate-900 dark:text-white font-mono text-base sm:text-sm border border-transparent focus:border-[#007AFF] focus:outline-none"
              />
            </div>
          </div>

          {editingExercise && onDelete && confirmDelete ? (
            <div
              role="alertdialog"
              aria-labelledby="confirm-delete-exercise-title"
              className="rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 p-3.5 space-y-3"
            >
              <div>
                <p
                  id="confirm-delete-exercise-title"
                  className="text-sm font-semibold text-rose-900 dark:text-rose-200"
                >
                  Are you sure you want to delete {editingExercise.name}?
                </p>
                <p className="mt-0.5 text-xs text-rose-700 dark:text-rose-300">
                  This removes the exercise and its logged sets from your workout plan.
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
                    onDelete(editingExercise.id);
                    onClose();
                  }}
                  className="flex-1 min-h-[48px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 active:scale-[0.99] text-white text-sm font-semibold transition-all whitespace-nowrap"
                >
                  Delete Exercise
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 pt-2">
              {editingExercise && onDelete && (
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
                {editingExercise ? 'Save Movement' : 'Add Movement'}
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  DAY_ACTIVITY_PRESETS,
  DAY_FOCUS_META,
  DAY_FOCUS_OPTIONS,
} from '../data/defaults';
import type {
  DayFocusType,
  WeekdayNumber,
  WeekdayScheduleEntry,
} from '../types/cadence';

interface DayFocusSheetProps {
  isOpen: boolean;
  weekdayLabel: string;
  weekdayNumber: WeekdayNumber;
  currentEntry: WeekdayScheduleEntry;
  onClose: () => void;
  onSave: (weekdayNumber: WeekdayNumber, entry: WeekdayScheduleEntry) => void;
}

function isActivityFocus(focus: DayFocusType): focus is 'Cardio' | 'Sports' | 'Rest' {
  return focus === 'Cardio' || focus === 'Sports' || focus === 'Rest';
}

export const DayFocusSheet: React.FC<DayFocusSheetProps> = ({
  isOpen,
  weekdayLabel,
  weekdayNumber,
  currentEntry,
  onClose,
  onSave,
}) => {
  const [selectedFocus, setSelectedFocus] = useState<DayFocusType>(currentEntry.focus);
  const [activityLabel, setActivityLabel] = useState<string>(currentEntry.activityLabel ?? '');

  useEffect(() => {
    if (isOpen) {
      setSelectedFocus(currentEntry.focus);
      setActivityLabel(currentEntry.activityLabel ?? '');
    }
  }, [isOpen, weekdayNumber, currentEntry]);

  if (!isOpen) return null;

  const meta = DAY_FOCUS_META[selectedFocus];
  const showActivityPresets = isActivityFocus(selectedFocus);
  const presets = showActivityPresets ? DAY_ACTIVITY_PRESETS[selectedFocus] : [];

  const handleSelectFocus = (nextFocus: DayFocusType) => {
    setSelectedFocus(nextFocus);
    if (!isActivityFocus(nextFocus)) {
      setActivityLabel('');
    } else if (nextFocus !== selectedFocus) {
      setActivityLabel(
        nextFocus === currentEntry.focus
          ? currentEntry.activityLabel ?? ''
          : DAY_ACTIVITY_PRESETS[nextFocus][0] ?? ''
      );
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = activityLabel.trim();
    onSave(weekdayNumber, {
      focus: selectedFocus,
      ...(showActivityPresets && trimmed ? { activityLabel: trimmed } : {}),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="day-focus-sheet-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#151922] border-t sm:border border-slate-200 dark:border-slate-800 p-5 sm:p-6 pb-[calc(1.75rem+env(safe-area-inset-bottom,0px))] sm:pb-6 shadow-2xl max-h-[90dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-5 sm:hidden" />

        <div className="flex items-center justify-between gap-4 mb-5">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Weekly Schedule</p>
            <h3 id="day-focus-sheet-title" className="text-lg font-semibold text-slate-900 dark:text-white">
              {weekdayLabel} Focus
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
              Choose Focus (or keep current)
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {DAY_FOCUS_OPTIONS.map((focus) => {
                const active = selectedFocus === focus;
                return (
                  <button
                    key={focus}
                    type="button"
                    onClick={() => handleSelectFocus(focus)}
                    className={`min-h-[44px] px-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap truncate border ${
                      active
                        ? 'bg-[#007AFF] dark:bg-[#0A84FF] border-[#007AFF] dark:border-[#0A84FF] text-white shadow-sm'
                        : 'bg-slate-100 dark:bg-[#1D2330] border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-[#262E3F]'
                    }`}
                  >
                    {focus}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-1 border-t border-slate-100 dark:border-slate-800/80">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{meta.title}</p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{meta.subtitle}</p>
          </div>

          {showActivityPresets && (
            <div className="space-y-3">
              <div>
                <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                  Quick Presets
                </span>
                <div className="flex flex-wrap gap-2">
                  {presets.map((preset) => {
                    const isSelectedPreset = activityLabel.trim().toLowerCase() === preset.toLowerCase();
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setActivityLabel(preset)}
                        className={`min-h-[40px] px-3 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                          isSelectedPreset
                            ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                            : 'bg-slate-100 dark:bg-[#1D2330] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#262E3F]'
                        }`}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="day-activity-label"
                  className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
                >
                  Custom Activity Label (Optional)
                </label>
                <input
                  id="day-activity-label"
                  type="text"
                  value={activityLabel}
                  onChange={(e) => setActivityLabel(e.target.value)}
                  placeholder={
                    selectedFocus === 'Cardio'
                      ? 'e.g. 5K Tempo Run or Jump Rope'
                      : selectedFocus === 'Sports'
                        ? 'e.g. Indoor Bouldering or Futsal'
                        : 'e.g. Shoulder Prehab or Full Rest'
                  }
                  className="w-full min-h-[48px] px-4 rounded-xl bg-slate-100 dark:bg-[#1D2330] text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-base sm:text-sm border border-transparent focus:border-[#007AFF] focus:bg-white dark:focus:bg-[#151922] focus:outline-none transition-colors"
                />
              </div>
            </div>
          )}

          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-sm font-medium hover:bg-slate-50 dark:hover:bg-[#1D2330] transition-colors whitespace-nowrap"
            >
              Keep Current
            </button>
            <button
              type="submit"
              className="flex-1 min-h-[48px] rounded-xl bg-[#007AFF] hover:bg-[#0066D6] active:scale-[0.99] text-white text-sm font-semibold transition-all whitespace-nowrap"
            >
              Save {weekdayLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

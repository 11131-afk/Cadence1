import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronRight, Plus, SlidersHorizontal, Timer, X } from 'lucide-react';
import {
  DAY_ACTIVITY_PRESETS,
  DAY_FOCUS_META,
  getRollingWeekDates,
  resolveExerciseProgression,
} from '../data/defaults';
import type {
  CalisthenicsExercise,
  CalisthenicsSplit,
  DayActivityLog,
  DayFocusType,
  WeekdayNumber,
  WeekdaySchedule,
} from '../types/cadence';
import {
  doesExerciseMeetMinimum,
  XP_VALUES,
  type AthleteProgress,
} from '../utils/xpSystem';

interface WorkoutsViewProps {
  selectedDateKey: string;
  onSelectDateKey: (key: string) => void;
  exercises: CalisthenicsExercise[];
  weekdaySchedule: WeekdaySchedule;
  dayActivityLogs: Record<string, DayActivityLog>;
  weightUnit: 'kg' | 'lbs';
  dailySetGoal: number;
  defaultRestSeconds: number;
  athleteProgress: AthleteProgress;
  onToggleSet: (exerciseId: string, dateKey: string, setIndex: number) => void;
  onOpenNewExercise: () => void;
  onEditExercise: (exercise: CalisthenicsExercise) => void;
  onQuickStartTimer: (label: string, seconds: number, kind: 'Rest' | 'Hold') => void;
  onOpenChangeDayFocus: (day: { weekdayNumber: WeekdayNumber; weekdayLabel: string }) => void;
  onSaveDayActivity: (log: DayActivityLog) => void;
}

const SPLITS: ('All' | CalisthenicsSplit)[] = ['All', 'Push', 'Pull', 'Skills', 'Legs & Core'];
const DURATION_OPTIONS = [15, 20, 30, 45, 60, 90] as const;
const INTENSITY_OPTIONS: ('Easy' | 'Moderate' | 'Hard')[] = ['Easy', 'Moderate', 'Hard'];

function isCalisthenicsSplit(focus: DayFocusType): focus is CalisthenicsSplit {
  return focus === 'Push' || focus === 'Pull' || focus === 'Skills' || focus === 'Legs & Core';
}

function isActivityDay(focus: DayFocusType): focus is 'Cardio' | 'Sports' | 'Rest' {
  return focus === 'Cardio' || focus === 'Sports' || focus === 'Rest';
}

export const WorkoutsView: React.FC<WorkoutsViewProps> = ({
  selectedDateKey,
  onSelectDateKey,
  exercises,
  weekdaySchedule,
  dayActivityLogs,
  weightUnit,
  dailySetGoal,
  defaultRestSeconds,
  athleteProgress,
  onToggleSet,
  onOpenNewExercise,
  onEditExercise,
  onQuickStartTimer,
  onOpenChangeDayFocus,
  onSaveDayActivity,
}) => {
  const [splitFilter, setSplitFilter] = useState<'All' | CalisthenicsSplit>('All');
  const [lastLogged, setLastLogged] = useState<{
    exercise: CalisthenicsExercise;
    dateKey: string;
  } | null>(null);
  const weekDays = useMemo(() => getRollingWeekDates(), []);

  const selectedDayInfo = weekDays.find((d) => d.key === selectedDateKey) ?? weekDays[3];
  const todayDayInfo = weekDays.find((d) => d.isToday) ?? weekDays[3];

  const selectedEntry = weekdaySchedule[selectedDayInfo.weekdayNumber] ?? { focus: 'Full Body' as DayFocusType };
  const selectedFocus = selectedEntry.focus;
  const selectedMeta = DAY_FOCUS_META[selectedFocus];
  const isSpecialActivityDay = isActivityDay(selectedFocus);
  const existingLog = dayActivityLogs[selectedDateKey];

  const [activityName, setActivityName] = useState<string>('');
  const [durationMinutes, setDurationMinutes] = useState<number>(30);
  const [intensity, setIntensity] = useState<'Easy' | 'Moderate' | 'Hard'>('Moderate');
  const [activityNotes, setActivityNotes] = useState<string>('');

  // Auto-sync calisthenics split filter when switching days or changing a day's focus
  useEffect(() => {
    if (isCalisthenicsSplit(selectedFocus)) {
      setSplitFilter(selectedFocus);
    } else {
      setSplitFilter('All');
    }
  }, [selectedDateKey, selectedFocus]);

  // Clear quick rest bar when switching days
  useEffect(() => {
    setLastLogged(null);
  }, [selectedDateKey]);

  // Sync activity logger draft with existing log or scheduled day presets
  useEffect(() => {
    if (!isActivityDay(selectedFocus)) return;
    if (existingLog && existingLog.focus === selectedFocus) {
      setActivityName(existingLog.activityName);
      setDurationMinutes(existingLog.durationMinutes ?? (selectedFocus === 'Rest' ? 15 : 30));
      setIntensity(existingLog.intensity ?? (selectedFocus === 'Rest' ? 'Easy' : 'Moderate'));
      setActivityNotes(existingLog.notes ?? '');
    } else {
      const defaultPreset =
        selectedEntry.activityLabel?.trim() || DAY_ACTIVITY_PRESETS[selectedFocus][0] || selectedFocus;
      setActivityName(defaultPreset);
      setDurationMinutes(selectedFocus === 'Rest' ? 15 : 30);
      setIntensity(selectedFocus === 'Rest' ? 'Easy' : 'Moderate');
      setActivityNotes('');
    }
  }, [selectedDateKey, selectedFocus, selectedEntry.activityLabel, existingLog]);

  const filteredExercises = useMemo(() => {
    return splitFilter === 'All' ? exercises : exercises.filter((ex) => ex.split === splitFilter);
  }, [exercises, splitFilter]);

  const { setsCompletedToday, totalRepsToday, totalHoldSecondsToday } = useMemo(() => {
    let setsCount = 0;
    let reps = 0;
    let holdSecs = 0;
    for (const ex of exercises) {
      const doneIndices = ex.completedSetsByDate[selectedDateKey] ?? [];
      setsCount += doneIndices.length;
      if (ex.targetType === 'reps') {
        reps += doneIndices.length * ex.targetValue;
      } else {
        holdSecs += doneIndices.length * ex.targetValue;
      }
    }
    return {
      setsCompletedToday: setsCount,
      totalRepsToday: reps,
      totalHoldSecondsToday: holdSecs,
    };
  }, [exercises, selectedDateKey]);

  const setGoalRatio = Math.min(1, dailySetGoal > 0 ? setsCompletedToday / dailySetGoal : 0);
  const exercisesDoneCount = exercises.filter((ex) => {
    const done = ex.completedSetsByDate[selectedDateKey] ?? [];
    return done.length >= ex.sets;
  }).length;
  const exerciseRatio = exercises.length > 0 ? exercisesDoneCount / exercises.length : 0;

  const isActivityCompletedToday = Boolean(existingLog?.completed && existingLog.focus === selectedFocus);

  const ringRadius = 20;
  const ringCircumference = 2 * Math.PI * ringRadius;

  const handleSetTap = (ex: CalisthenicsExercise, idx: number) => {
    const currentlyDone = (ex.completedSetsByDate[selectedDateKey] ?? []).includes(idx);
    onToggleSet(ex.id, selectedDateKey, idx);
    if (!currentlyDone) {
      setLastLogged({ exercise: ex, dateKey: selectedDateKey });
    }
  };

  const handleSaveOrToggleActivity = (nextCompleted: boolean) => {
    if (!isActivityDay(selectedFocus)) return;
    const cleanName =
      activityName.trim() ||
      selectedEntry.activityLabel?.trim() ||
      DAY_ACTIVITY_PRESETS[selectedFocus][0] ||
      selectedFocus;

    onSaveDayActivity({
      dateKey: selectedDateKey,
      focus: selectedFocus,
      activityName: cleanName,
      durationMinutes,
      intensity: selectedFocus === 'Rest' ? 'Easy' : intensity,
      completed: nextCompleted,
      notes: activityNotes.trim() || undefined,
      updatedAt: new Date().toISOString(),
    });
  };

  const isActivityDraftDirty =
    isActivityCompletedToday &&
    existingLog !== undefined &&
    (existingLog.activityName !== activityName.trim() ||
      (existingLog.durationMinutes ?? 30) !== durationMinutes ||
      (existingLog.intensity ?? 'Moderate') !== (selectedFocus === 'Rest' ? 'Easy' : intensity) ||
      (existingLog.notes ?? '') !== activityNotes.trim());

  const logActionLabel =
    selectedFocus === 'Cardio'
      ? isActivityCompletedToday
        ? 'Cardio Logged'
        : 'Log Cardio'
      : selectedFocus === 'Sports'
        ? isActivityCompletedToday
          ? 'Sport Logged'
          : 'Log Sport'
        : isActivityCompletedToday
          ? 'Rest Logged'
          : 'Log Rest Day';

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
            {selectedDayInfo.isToday
              ? 'Today is'
              : `Today is ${todayDayInfo.weekdayLabel} · Viewing`}
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
            {selectedDayInfo.weekdayLabel}
          </h2>
          <p className="mt-0.5 text-xs font-medium font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
            Lv. {athleteProgress.athleteLevel} · {athleteProgress.currentRank.name} ·{' '}
            {athleteProgress.totalXp.toLocaleString()} XP
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenNewExercise}
          className="cadence-tap-target inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] active:scale-[0.98] text-white text-sm font-medium transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007AFF]"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Add Skill</span>
        </button>
      </div>

      {/* Horizontal 7-Day Weekday Scroller (day-of-week + scheduled focus) */}
      <div
        className="grid grid-cols-7 gap-1.5 py-1"
        role="tablist"
        aria-label="Select training day of the week"
      >
        {weekDays.map((day) => {
          const isSelected = day.key === selectedDateKey;
          const entry = weekdaySchedule[day.weekdayNumber] ?? { focus: 'Full Body' as DayFocusType };
          const focusShort = DAY_FOCUS_META[entry.focus].shortLabel;

          return (
            <button
              key={day.key}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onSelectDateKey(day.key)}
              className={`min-h-[60px] px-0.5 py-1.5 flex flex-col items-center justify-center rounded-xl transition-all focus-visible:outline-2 focus-visible:outline-[#007AFF] ${
                isSelected
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm'
                  : 'bg-white dark:bg-[#151922] text-slate-600 dark:text-slate-400 border border-slate-200/80 dark:border-slate-800/80 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span className="text-xs font-semibold leading-tight">{day.dayShort}</span>
              <span
                className={`mt-0.5 text-[10px] font-medium leading-tight truncate max-w-full ${
                  isSelected
                    ? 'text-white/85 dark:text-slate-700'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {focusShort}
              </span>
              {day.isToday && (
                <span
                  className={`mt-0.5 text-[9px] font-semibold leading-tight ${
                    isSelected
                      ? 'text-[#60A5FA] dark:text-[#007AFF]'
                      : 'text-[#007AFF] dark:text-[#0A84FF]'
                  }`}
                >
                  Today
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Scheduled Day Focus Banner */}
      <div className="bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
            {selectedDayInfo.weekdayLabel} Plan
            {selectedEntry.activityLabel ? ` · ${selectedEntry.activityLabel}` : ''}
          </p>
          <p className="mt-0.5 text-base font-bold tracking-tight text-slate-900 dark:text-white truncate">
            {selectedMeta.title}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
            {selectedMeta.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            onOpenChangeDayFocus({
              weekdayNumber: selectedDayInfo.weekdayNumber,
              weekdayLabel: selectedDayInfo.weekdayLabel,
            })
          }
          className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#1D2330] hover:bg-slate-200/80 dark:hover:bg-[#262E3F] text-slate-800 dark:text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
          <span>Change</span>
        </button>
      </div>

      {/* Cardio / Sports / Rest Activity Logger */}
      {isSpecialActivityDay && (
        <section
          aria-label={`${selectedFocus} activity logger`}
          className="bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 space-y-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {selectedFocus} Check-In · {selectedDayInfo.weekdayLabel}
              </p>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                {activityName.trim() || selectedMeta.title}
              </h3>
            </div>
            <span
              className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                isActivityCompletedToday
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-400 dark:text-slate-500'
              }`}
            >
              {isActivityCompletedToday ? 'Completed' : 'Planned'}
            </span>
          </div>

          <div className="space-y-3">
            <div>
              <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Activity
              </span>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {DAY_ACTIVITY_PRESETS[selectedFocus].map((preset) => {
                  const active = activityName.trim().toLowerCase() === preset.toLowerCase();
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setActivityName(preset)}
                      className={`min-h-[38px] px-3 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                          : 'bg-slate-100 dark:bg-[#1D2330] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#262E3F]'
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                value={activityName}
                onChange={(e) => setActivityName(e.target.value)}
                aria-label={`${selectedFocus} activity name`}
                placeholder={`Custom ${selectedFocus.toLowerCase()} activity`}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#1D2330] text-base sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-transparent focus:border-[#007AFF] focus:bg-white dark:focus:bg-[#151922] focus:outline-none transition-colors"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                  Duration
                </span>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 p-1 bg-slate-100 dark:bg-[#1D2330] rounded-xl">
                  {DURATION_OPTIONS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setDurationMinutes(mins)}
                      className={`min-h-[40px] rounded-lg text-xs font-mono font-semibold tabular-nums transition-colors ${
                        durationMinutes === mins
                          ? 'bg-white dark:bg-[#2A3142] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
              </div>

              {selectedFocus !== 'Rest' ? (
                <div>
                  <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                    Intensity
                  </span>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-[#1D2330] rounded-xl">
                    {INTENSITY_OPTIONS.map((level) => (
                      <button
                        key={level}
                        type="button"
                        onClick={() => setIntensity(level)}
                        className={`min-h-[38px] rounded-lg text-xs font-medium transition-colors ${
                          intensity === level
                            ? 'bg-white dark:bg-[#2A3142] text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {level}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="rest-notes-input"
                    className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
                  >
                    Recovery Note (Optional)
                  </label>
                  <input
                    id="rest-notes-input"
                    type="text"
                    value={activityNotes}
                    onChange={(e) => setActivityNotes(e.target.value)}
                    placeholder="Sleep, stretching, or joint check"
                    className="w-full min-h-[46px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#1D2330] text-base sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-transparent focus:border-[#007AFF] focus:outline-none"
                  />
                </div>
              )}
            </div>

            {selectedFocus !== 'Rest' && (
              <div>
                <label
                  htmlFor="activity-notes-input"
                  className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
                >
                  Session Notes (Optional)
                </label>
                <input
                  id="activity-notes-input"
                  type="text"
                  value={activityNotes}
                  onChange={(e) => setActivityNotes(e.target.value)}
                  placeholder={
                    selectedFocus === 'Cardio'
                      ? 'Distance, pace, or intervals completed'
                      : 'Match highlights, score, or how joints felt'
                  }
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#1D2330] text-base sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-transparent focus:border-[#007AFF] focus:outline-none"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleSaveOrToggleActivity(!isActivityCompletedToday)}
              className={`flex-1 min-h-[44px] px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] whitespace-nowrap ${
                isActivityCompletedToday
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-[#007AFF] hover:bg-[#0066D6] text-white'
              }`}
            >
              {isActivityCompletedToday && <Check className="w-4 h-4 shrink-0 stroke-[2.5]" />}
              <span>{logActionLabel}</span>
            </button>

            {isActivityDraftDirty && (
              <button
                type="button"
                onClick={() => handleSaveOrToggleActivity(true)}
                className="min-h-[44px] px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Save Update
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                onQuickStartTimer(
                  activityName.trim() || selectedMeta.title,
                  durationMinutes * 60,
                  selectedFocus === 'Rest' ? 'Rest' : 'Hold'
                )
              }
              className="min-h-[44px] px-4 rounded-xl bg-slate-100 dark:bg-[#1D2330] hover:bg-slate-200 dark:hover:bg-[#262E3F] text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Timer className="w-4 h-4 shrink-0" />
              <span className="font-mono tabular-nums">{durationMinutes}m Timer</span>
            </button>
          </div>
        </section>
      )}

      {/* 2-Column Calisthenics Metric Summary */}
      <div className="grid grid-cols-2 gap-3">
        {isSpecialActivityDay ? (
          <div className="bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                {selectedFocus} Status
              </p>
              <p className="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white truncate">
                {isActivityCompletedToday ? 'Done' : 'Pending'}
              </p>
              <p className="mt-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                {durationMinutes}m{selectedFocus !== 'Rest' ? ` · ${intensity}` : ' · Recovery'}
              </p>
            </div>
            <svg className="w-11 h-11 sm:w-12 sm:h-12 -rotate-90 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
              <circle
                cx="24"
                cy="24"
                r={ringRadius}
                fill="none"
                stroke="currentColor"
                strokeWidth="4.5"
                className="text-slate-100 dark:text-slate-800"
              />
              <circle
                cx="24"
                cy="24"
                r={ringRadius}
                fill="none"
                stroke="currentColor"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringCircumference * (1 - (isActivityCompletedToday ? 1 : 0))}
                className="text-[#007AFF] dark:text-[#0A84FF] transition-all duration-300"
              />
            </svg>
          </div>
        ) : (
          <div className="bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">Sets Logged</p>
              <p className="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white font-mono tabular-nums">
                {setsCompletedToday}/{dailySetGoal}
              </p>
              <p className="mt-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">
                {Math.round(setGoalRatio * 100)}% goal
              </p>
            </div>
            <svg className="w-11 h-11 sm:w-12 sm:h-12 -rotate-90 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
              <circle
                cx="24"
                cy="24"
                r={ringRadius}
                fill="none"
                stroke="currentColor"
                strokeWidth="4.5"
                className="text-slate-100 dark:text-slate-800"
              />
              <circle
                cx="24"
                cy="24"
                r={ringRadius}
                fill="none"
                stroke="currentColor"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringCircumference * (1 - setGoalRatio)}
                className="text-[#007AFF] dark:text-[#0A84FF] transition-all duration-300"
              />
            </svg>
          </div>
        )}

        <div className="bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">Reps &amp; Holds</p>
            <p className="mt-1 text-lg sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white font-mono tabular-nums whitespace-nowrap">
              {totalRepsToday}r · {totalHoldSecondsToday}s
            </p>
            <p className="mt-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">
              {exercisesDoneCount}/{exercises.length} skills
            </p>
          </div>
          <svg className="w-11 h-11 sm:w-12 sm:h-12 -rotate-90 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
            <circle
              cx="24"
              cy="24"
              r={ringRadius}
              fill="none"
              stroke="currentColor"
              strokeWidth="4.5"
              className="text-slate-100 dark:text-slate-800"
            />
            <circle
              cx="24"
              cy="24"
              r={ringRadius}
              fill="none"
              stroke="currentColor"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringCircumference * (1 - exerciseRatio)}
              className="text-emerald-600 dark:text-emerald-400 transition-all duration-300"
            />
          </svg>
        </div>
      </div>

      {/* Quick Rest Trigger Bar after logging a set */}
      {lastLogged && lastLogged.dateKey === selectedDateKey && (
        <div className="bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl px-4 py-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">Set logged</p>
            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {lastLogged.exercise.name}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                onQuickStartTimer(`${lastLogged.exercise.name} · Rest`, defaultRestSeconds, 'Rest');
                setLastLogged(null);
              }}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold whitespace-nowrap shrink-0 active:scale-[0.98] transition-transform"
            >
              <Timer className="w-3.5 h-3.5" />
              <span>Rest {defaultRestSeconds}s</span>
            </button>
            <button
              type="button"
              onClick={() => setLastLogged(null)}
              aria-label="Dismiss rest prompt"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Calisthenics Skills Section Heading + Split Segmented Filter */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {isSpecialActivityDay ? 'Optional Calisthenics Skills' : 'Focus Movements'}
          </h3>
          <span className="text-xs text-slate-400 dark:text-slate-500 font-mono tabular-nums">
            {filteredExercises.length} shown
          </span>
        </div>

        <div className="grid grid-cols-5 gap-1 p-1 bg-slate-200/70 dark:bg-[#151922] border border-transparent dark:border-slate-800/80 rounded-xl">
          {SPLITS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSplitFilter(s)}
              className={`min-h-[38px] px-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap truncate ${
                splitFilter === s
                  ? 'bg-white dark:bg-[#232938] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {s === 'Legs & Core' ? 'Legs/Core' : s}
            </button>
          ))}
        </div>
      </div>

      {/* Calisthenics Movement & Skill Logger List */}
      <div className="bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl overflow-hidden">
        {filteredExercises.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-white">No movements in {splitFilter}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Add a bodyweight movement or isometric skill hold.
            </p>
            <button
              type="button"
              onClick={onOpenNewExercise}
              className="mt-4 inline-flex items-center justify-center min-h-[44px] px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold"
            >
              Add Skill
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredExercises.map((ex) => {
              const completedIndices = ex.completedSetsByDate[selectedDateKey] ?? [];
              const allDone = completedIndices.length >= ex.sets;
              const { level } = resolveExerciseProgression(ex);
              const { meetsMinimum, unitLabel } = doesExerciseMeetMinimum(ex);
              const setXp = meetsMinimum
                ? XP_VALUES.qualifyingSet + (ex.addedWeight > 0 ? XP_VALUES.weightedSetBonus : 0)
                : XP_VALUES.practiceSet;
              const targetSummary =
                ex.targetType === 'hold' ? `${ex.sets} × ${ex.targetValue}s hold` : `${ex.sets} × ${ex.targetValue} reps`;
              const loadSummary =
                ex.addedWeight > 0 ? `+${ex.addedWeight} ${weightUnit}` : ex.progression;

              return (
                <li key={ex.id} className="px-4 py-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onEditExercise(ex)}
                      className="flex-1 min-w-0 text-left focus-visible:outline-2 focus-visible:outline-[#007AFF] rounded-lg"
                    >
                      <p
                        className={`text-sm font-semibold truncate ${
                          allDone
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {ex.name}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                        {ex.split} · Lv.{level} · {targetSummary} · {loadSummary} · +{setXp} XP/set
                      </p>
                      {!meetsMinimum && (
                        <p className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-400 truncate">
                          Below {unitLabel} min · practice XP only
                        </p>
                      )}
                    </button>

                    {ex.targetType === 'hold' && (
                      <button
                        type="button"
                        onClick={() =>
                          onQuickStartTimer(`${ex.name} · ${ex.progression}`, ex.targetValue, 'Hold')
                        }
                        aria-label={`Start ${ex.targetValue} second hold timer for ${ex.name}`}
                        className="cadence-tap-target min-h-[44px] px-3 rounded-xl bg-[#007AFF]/10 dark:bg-[#0A84FF]/15 text-[#007AFF] dark:text-[#0A84FF] text-xs font-mono font-semibold inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
                      >
                        <Timer className="w-3.5 h-3.5" />
                        <span>{ex.targetValue}s</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onEditExercise(ex)}
                      aria-label={`Edit ${ex.name}`}
                      className="cadence-tap-target min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200 transition-colors shrink-0"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Interactive Set Checkboxes sized for iPhone 14 thumbs */}
                  <div className="flex items-center gap-2 flex-wrap">
                    {Array.from({ length: ex.sets }).map((_, idx) => {
                      const isSetDone = completedIndices.includes(idx);
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleSetTap(ex, idx)}
                          aria-label={`${ex.name} set ${idx + 1}`}
                          aria-pressed={isSetDone}
                          className={`cadence-tap-target min-w-[44px] min-h-[44px] px-3 rounded-xl font-mono text-xs font-semibold tabular-nums flex items-center justify-center gap-1 transition-all active:scale-95 ${
                            isSetDone
                              ? 'bg-[#007AFF] dark:bg-[#0A84FF] text-white shadow-sm'
                              : 'bg-slate-100 dark:bg-[#1D2330] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#262E3F]'
                          }`}
                        >
                          {isSetDone ? <Check className="w-3.5 h-3.5 stroke-[2.5]" /> : <span>S{idx + 1}</span>}
                        </button>
                      );
                    })}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};

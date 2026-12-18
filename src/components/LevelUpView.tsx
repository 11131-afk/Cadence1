import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Award,
  Check,
  ChevronDown,
  Lock,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { inferDefaultLadder, resolveExerciseProgression } from '../data/defaults';
import type { CalisthenicsExercise, CalisthenicsSplit } from '../types/cadence';
import {
  ATHLETE_RANKS,
  formatRankBracket,
  getExerciseLevelReadiness,
  XP_VALUES,
  type AthleteProgress,
} from '../utils/xpSystem';

export interface AiDifficultyAdaptation {
  direction: 'harder' | 'easier' | 'calibrated';
  newName: string;
  newProgression: string;
  newLevel: number;
  newSets: number;
  newTargetType: 'reps' | 'hold';
  newTargetValue: number;
  newAddedWeight: number;
  reason: string;
  coachingCue: string;
}

interface LevelUpViewProps {
  exercises: CalisthenicsExercise[];
  weightUnit: 'kg' | 'lbs';
  athleteProgress: AthleteProgress;
  onSetExerciseLevel: (exerciseId: string, nextLevel: number) => void;
  onBoostTarget: (exerciseId: string) => void;
  onApplyAiAdaptation: (exerciseId: string, adaptation: AiDifficultyAdaptation) => void;
  onRestoreExerciseSnapshot: (snapshot: CalisthenicsExercise) => void;
  onUpdateExerciseLadder: (exerciseId: string, nextLadder: string[]) => void;
  onResetLevelUp: () => void;
}

const SPLITS: ('All' | CalisthenicsSplit)[] = ['All', 'Push', 'Pull', 'Skills', 'Legs & Core'];

export const LevelUpView: React.FC<LevelUpViewProps> = ({
  exercises,
  weightUnit,
  athleteProgress,
  onSetExerciseLevel,
  onBoostTarget,
  onApplyAiAdaptation,
  onRestoreExerciseSnapshot,
  onUpdateExerciseLadder,
  onResetLevelUp,
}) => {
  const [splitFilter, setSplitFilter] = useState<'All' | CalisthenicsSplit>('All');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [ranksExpanded, setRanksExpanded] = useState(false);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [pendingStepBack, setPendingStepBack] = useState<{
    exerciseId: string;
    toLevel: number;
    stepName: string;
  } | null>(null);
  const [editingLadderId, setEditingLadderId] = useState<string | null>(null);
  const [ladderDraft, setLadderDraft] = useState<string[]>([]);

  const [capacityDrafts, setCapacityDrafts] = useState<Record<string, number>>({});
  const [adaptingId, setAdaptingId] = useState<string | null>(null);
  const [adaptErrors, setAdaptErrors] = useState<Record<string, string>>({});
  const [adaptResults, setAdaptResults] = useState<
    Record<
      string,
      {
        adaptation: AiDifficultyAdaptation;
        previousSnapshot: CalisthenicsExercise;
      }
    >
  >({});

  const filteredExercises = useMemo(() => {
    return splitFilter === 'All' ? exercises : exercises.filter((ex) => ex.split === splitFilter);
  }, [exercises, splitFilter]);

  const { totalLevelsUnlocked, totalPossibleLevels } = useMemo(() => {
    let unlocked = 0;
    let possible = 0;
    for (const ex of exercises) {
      const { level, maxLevel } = resolveExerciseProgression(ex);
      unlocked += level;
      possible += maxLevel;
    }
    return { totalLevelsUnlocked: unlocked, totalPossibleLevels: possible };
  }, [exercises]);

  const masteryRatio = totalPossibleLevels > 0 ? totalLevelsUnlocked / totalPossibleLevels : 0;
  const {
    totalXp,
    athleteLevel,
    xpIntoLevel,
    xpForNextLevel,
    levelProgressPct,
    currentRank,
    nextRank,
    levelsToNextRank,
    breakdown,
  } = athleteProgress;

  const getCapacityValue = (ex: CalisthenicsExercise) => {
    return capacityDrafts[ex.id] ?? ex.targetValue;
  };

  const handleAdjustCapacity = (ex: CalisthenicsExercise, delta: number) => {
    const current = getCapacityValue(ex);
    const next = Math.max(1, Math.min(300, current + delta));
    setCapacityDrafts((prev) => ({ ...prev, [ex.id]: next }));
  };

  const computeDeterministicAdaptation = (
    ex: CalisthenicsExercise,
    achievablePerSet: number
  ): AiDifficultyAdaptation => {
    const { ladder, level, maxLevel, currentStepName } = resolveExerciseProgression(ex);
    const isHold = ex.targetType === 'hold';
    const margin = isHold ? 8 : 3;

    if (achievablePerSet >= ex.targetValue + margin || (!isHold && achievablePerSet > 12 && level < maxLevel)) {
      const nextLevel = level < maxLevel ? level + 1 : level;
      const nextProgression = ladder[nextLevel - 1] || currentStepName;
      const bumpedWeight =
        nextLevel === level && ex.addedWeight >= 0
          ? Math.round((ex.addedWeight + (weightUnit === 'lbs' ? 5 : 2.5)) * 2) / 2
          : ex.addedWeight;
      const nextTarget =
        nextLevel > level
          ? isHold
            ? Math.max(10, Math.round(ex.targetValue * 0.85))
            : Math.max(5, Math.min(10, ex.targetValue - 2))
          : isHold
            ? Math.min(60, achievablePerSet + 5)
            : Math.min(20, achievablePerSet + 2);

      return {
        direction: 'harder',
        newName: ex.name,
        newProgression: nextProgression,
        newLevel: nextLevel,
        newSets: Math.min(6, Math.max(3, ex.sets)),
        newTargetType: ex.targetType,
        newTargetValue: nextTarget,
        newAddedWeight: bumpedWeight,
        reason:
          nextLevel > level
            ? `Your clean capacity (${achievablePerSet}${isHold ? 's' : ' reps'}) beats the ${ex.targetValue}${isHold ? 's' : 'r'} target, so you are ready for Lv.${nextLevel} (${nextProgression}).`
            : `Already at top stage with ${achievablePerSet}${isHold ? 's' : ' reps'}, so progressive overload was increased.`,
        coachingCue: isHold
          ? 'Keep ribs stacked, squeeze glutes, and brace hard through the entire hold.'
          : 'Control a 2-second eccentric on every rep and pause cleanly at full range.',
      };
    }

    if (achievablePerSet < ex.targetValue || achievablePerSet < (isHold ? 10 : 5)) {
      const nextLevel = level > 1 ? level - 1 : level;
      const nextProgression = ladder[nextLevel - 1] || currentStepName;
      const nextTarget = isHold
        ? Math.max(10, Math.min(30, achievablePerSet + 2))
        : Math.max(5, Math.min(12, achievablePerSet + 1));

      return {
        direction: 'easier',
        newName: ex.name,
        newProgression: nextProgression,
        newLevel: nextLevel,
        newSets: Math.max(3, ex.sets),
        newTargetType: ex.targetType,
        newTargetValue: nextTarget,
        newAddedWeight: nextLevel < level ? 0 : Math.max(0, ex.addedWeight - (weightUnit === 'lbs' ? 5 : 2.5)),
        reason:
          nextLevel < level
            ? `Clean capacity (${achievablePerSet}${isHold ? 's' : ' reps'}) is under target, stepping down to Lv.${nextLevel} (${nextProgression}) to build crisp volume.`
            : `Adjusted working target toward your ${achievablePerSet}${isHold ? 's' : ' rep'} clean capacity to preserve strict form.`,
        coachingCue: 'Stop 1–2 reps shy of form breakdown and keep scapular control locked in.',
      };
    }

    return {
      direction: 'calibrated',
      newName: ex.name,
      newProgression: currentStepName,
      newLevel: level,
      newSets: Math.min(6, Math.max(3, ex.sets)),
      newTargetType: ex.targetType,
      newTargetValue: isHold ? Math.max(10, achievablePerSet + 2) : Math.max(5, achievablePerSet + 1),
      newAddedWeight: ex.addedWeight,
      reason: `Your clean capacity (${achievablePerSet}${isHold ? 's' : ' reps'}) aligns well with Lv.${level}; added a small progressive nudge.`,
      coachingCue: 'Match rep speed across all sets before advancing to the next stage.',
    };
  };

  const handleAiAdapt = async (ex: CalisthenicsExercise) => {
    if (adaptingId) return;
    const { ladder, level, maxLevel, currentStepName } = resolveExerciseProgression(ex);
    const achievablePerSet = getCapacityValue(ex);
    const snapshot: CalisthenicsExercise = {
      ...ex,
      completedSetsByDate: { ...ex.completedSetsByDate },
      levelLadder: ex.levelLadder ? [...ex.levelLadder] : undefined,
    };

    setAdaptingId(ex.id);
    setAdaptErrors((prev) => {
      const next = { ...prev };
      delete next[ex.id];
      return next;
    });

    try {
      let adaptation: AiDifficultyAdaptation | null = null;

      if (typeof navigator === 'undefined' || navigator.onLine) {
        try {
          const res = await fetch('/api/levelup/adapt', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              exercise: {
                id: ex.id,
                name: ex.name,
                split: ex.split,
                progression: currentStepName,
                level,
                maxLevel,
                levelLadder: ladder,
                sets: ex.sets,
                targetType: ex.targetType,
                targetValue: ex.targetValue,
                addedWeight: ex.addedWeight,
              },
              achievablePerSet,
              weightUnit,
            }),
          });

          const rawText = await res.text();
          const data = rawText
            ? (JSON.parse(rawText) as Partial<AiDifficultyAdaptation> & { error?: string })
            : {};

          if (res.ok && data.newProgression && data.reason) {
            adaptation = data as AiDifficultyAdaptation;
          }
        } catch {
          // Network/offline error: fall back cleanly to deterministic tuner below
        }
      }

      const resolved = adaptation ?? computeDeterministicAdaptation(ex, achievablePerSet);
      onApplyAiAdaptation(ex.id, resolved);
      setCapacityDrafts((prev) => ({ ...prev, [ex.id]: resolved.newTargetValue }));
      setAdaptResults((prev) => ({
        ...prev,
        [ex.id]: { adaptation: resolved, previousSnapshot: snapshot },
      }));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to adapt exercise.';
      setAdaptErrors((prev) => ({ ...prev, [ex.id]: msg }));
    } finally {
      setAdaptingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Scaling XP · Ranks · AI Progression
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Level Up
          </h2>
        </div>

        <button
          type="button"
          onClick={() => setConfirmResetAll((v) => !v)}
          aria-expanded={confirmResetAll}
          className="cadence-tap-target min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 text-rose-600 dark:text-rose-400 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors shrink-0 whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset Level</span>
        </button>
      </div>

      {confirmResetAll && (
        <div
          role="alertdialog"
          aria-labelledby="confirm-reset-levelup-title"
          className="rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 p-4 space-y-3"
        >
          <div>
            <p
              id="confirm-reset-levelup-title"
              className="text-sm font-semibold text-rose-900 dark:text-rose-200"
            >
              Are you sure you want to reset Level Up?
            </p>
            <p className="mt-1 text-xs text-rose-700 dark:text-rose-300 leading-relaxed">
              This resets every exercise back to Lv. 1 and clears your logged sets and XP back to
              Level 1 (Novice). Your saved movements and skill cues are kept.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setConfirmResetAll(false)}
              className="cadence-tap-target flex-1 min-h-[48px] px-4 rounded-xl bg-white dark:bg-[#1D2330] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-[#262E3F] transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onResetLevelUp();
                setConfirmResetAll(false);
                setPendingStepBack(null);
                setAdaptResults({});
                setAdaptErrors({});
                setExpandedId(null);
              }}
              className="cadence-tap-target flex-1 min-h-[48px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 active:scale-[0.99] text-white text-xs font-semibold transition-all whitespace-nowrap"
            >
              Reset Level Up
            </button>
          </div>
        </div>
      )}

      {/* Athlete Rank & XP Hero Card */}
      <section
        aria-label="Athlete Level and Rank"
        className="bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <Award className={`w-4 h-4 shrink-0 ${currentRank.accentClass}`} />
              <span className={currentRank.accentClass}>{currentRank.name}</span>
              <span className="text-slate-400 dark:text-slate-500" aria-hidden="true">·</span>
              <span className="text-slate-500 dark:text-slate-400 truncate">{currentRank.title}</span>
            </div>
            <p className="mt-1 text-2xl font-bold tracking-tight font-mono tabular-nums text-slate-900 dark:text-white">
              Level {athleteLevel}
              <span className="ml-2 text-sm font-semibold text-slate-500 dark:text-slate-400">
                {totalXp.toLocaleString()} XP
              </span>
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {nextRank && levelsToNextRank
                ? `${levelsToNextRank} ${levelsToNextRank === 1 ? 'level' : 'levels'} to ${nextRank.name} (Lv. ${nextRank.minLevel})`
                : 'Highest rank reached'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setRanksExpanded((v) => !v)}
            aria-expanded={ranksExpanded}
            className="cadence-tap-target min-h-[44px] px-3 rounded-xl bg-slate-100 dark:bg-[#1D2330] hover:bg-slate-200 dark:hover:bg-[#262E3F] text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 shrink-0 transition-colors whitespace-nowrap"
          >
            <span>Ranks &amp; XP</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${ranksExpanded ? 'rotate-180' : ''}`}
            />
          </button>
        </div>

        {/* XP Bar to Next Athlete Level */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            <span>
              {xpIntoLevel.toLocaleString()} / {xpForNextLevel.toLocaleString()} XP to Lv. {athleteLevel + 1}
            </span>
            <span className="font-semibold text-[#007AFF] dark:text-[#0A84FF]">
              {levelProgressPct}%
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-[#1D2330] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#007AFF] dark:bg-[#0A84FF] transition-all duration-300"
              style={{ width: `${levelProgressPct}%` }}
            />
          </div>
        </div>

        {/* Quick XP Breakdown Strip */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
          <div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Sets</p>
            <p className="font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white">
              +{breakdown.setsXp}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Workouts</p>
            <p className="font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white">
              +{breakdown.workoutsXp}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Level Ups</p>
            <p className="font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white">
              +{breakdown.levelUpsXp}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Activities</p>
            <p className="font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white">
              +{breakdown.activitiesXp}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Timers</p>
            <p className="font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white">
              +{breakdown.timersXp}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Streak &amp; Cues</p>
            <p className="font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white">
              +{breakdown.streakXp + breakdown.cuesXp}
            </p>
          </div>
        </div>

        {/* Expandable Rank Ladder & Scaling XP Rules */}
        {ranksExpanded && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 space-y-4">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Rank Ladder by Level
              </p>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {ATHLETE_RANKS.map((rank) => {
                  const isCurrent = rank.id === currentRank.id;
                  const isUnlocked = athleteLevel >= rank.minLevel;
                  return (
                    <li key={rank.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0 flex items-center gap-2">
                        {isUnlocked ? (
                          <Check className={`w-3.5 h-3.5 shrink-0 ${rank.accentClass}`} />
                        ) : (
                          <Lock className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
                        )}
                        <span
                          className={`font-semibold truncate ${
                            isCurrent
                              ? rank.accentClass
                              : isUnlocked
                                ? 'text-slate-900 dark:text-white'
                                : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {rank.name}
                        </span>
                        <span className="text-slate-400 dark:text-slate-500 truncate hidden sm:inline">
                          · {rank.title}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                        {formatRankBracket(rank)}
                        {isCurrent ? ' · Current' : ''}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <p className="font-semibold text-slate-800 dark:text-slate-100">
                Progressive Difficulty &amp; XP
              </p>
              <p>
                · Each Athlete Level scales faster in XP required, and each skill progression stage
                requires more sets (1×, 2×, 3×, 4× sets) and a higher per-set minimum (5→13 reps or
                10→30s holds).
              </p>
              <p>
                · Qualifying Set: <span className="font-mono font-semibold">+{XP_VALUES.qualifyingSet} XP</span>{' '}
                (+{XP_VALUES.weightedSetBonus} XP weighted) · Workout Clear:{' '}
                <span className="font-mono font-semibold">+{XP_VALUES.completedExerciseWorkout} XP</span>{' '}
                · Daily Goal:{' '}
                <span className="font-mono font-semibold">+{XP_VALUES.dailyGoalBonus} XP</span>
              </p>
              <p>
                · Skill Level Ups earn{' '}
                <span className="font-mono font-semibold">+150 to +300 XP</span> depending on stage.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Overall Progression Summary */}
      <div className="bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 space-y-2.5">
        <div className="flex items-baseline justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Skill Ladder Mastery</p>
            <p className="mt-0.5 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
              {totalLevelsUnlocked} / {totalPossibleLevels} stages
            </p>
          </div>
          <span className="text-sm font-semibold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
            {Math.round(masteryRatio * 100)}%
          </span>
        </div>

        <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-[#1D2330] overflow-hidden">
          <div
            className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400 transition-all duration-300"
            style={{ width: `${Math.round(masteryRatio * 100)}%` }}
          />
        </div>
      </div>

      {/* Split Segmented Filter */}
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

      {/* Dedicated Level Up & AI Difficulty Tuner Card for Each Exercise */}
      {filteredExercises.length === 0 ? (
        <div className="bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-8 text-center">
          <p className="text-sm font-medium text-slate-900 dark:text-white">No exercises in {splitFilter}</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Add a movement in Train to unlock its progression ladder.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredExercises.map((ex) => {
            const { ladder, level, maxLevel, currentStepName, nextStepName } =
              resolveExerciseProgression(ex);
            const readiness = getExerciseLevelReadiness(ex);
            const isExpanded = expandedId === ex.id;
            const isMaxed = level >= maxLevel;
            const capacityVal = getCapacityValue(ex);
            const isAdapting = adaptingId === ex.id;
            const adaptError = adaptErrors[ex.id];
            const adaptResult = adaptResults[ex.id];

            const targetSummary =
              ex.targetType === 'hold'
                ? `${ex.sets} × ${ex.targetValue}s hold`
                : `${ex.sets} × ${ex.targetValue} reps`;

            return (
              <section
                key={ex.id}
                aria-label={`${ex.name} level up`}
                className="bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 space-y-3.5"
              >
                {/* Exercise Level Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {ex.split} · Lv. {level} of {maxLevel} · {targetSummary}
                      {ex.addedWeight > 0 ? ` · +${ex.addedWeight} ${weightUnit}` : ''}
                    </p>
                    <h3 className="mt-0.5 text-base font-semibold text-slate-900 dark:text-white truncate">
                      {ex.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#007AFF] dark:text-[#0A84FF] font-medium truncate">
                      Current: {currentStepName}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 -mr-2 -mt-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (editingLadderId === ex.id) {
                          setEditingLadderId(null);
                        } else {
                          setEditingLadderId(ex.id);
                          setLadderDraft([...ladder]);
                          setExpandedId(ex.id);
                        }
                      }}
                      aria-label={`Customize ${ex.name} progression ladder`}
                      className={`cadence-tap-target min-h-[44px] px-2.5 flex items-center gap-1 rounded-xl text-xs font-semibold transition-colors ${
                        editingLadderId === ex.id
                          ? 'bg-[#007AFF]/10 text-[#007AFF] dark:text-[#0A84FF]'
                          : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Ladder</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : ex.id)}
                      aria-expanded={isExpanded}
                      aria-label={isExpanded ? `Hide ${ex.name} ladder` : `Show ${ex.name} ladder`}
                      className="cadence-tap-target min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200 transition-colors"
                    >
                      <ChevronDown
                        className={`w-4 h-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                      />
                    </button>
                  </div>
                </div>

                {/* Scaling Minimum Rep/Time Gate & Readiness Bar */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    <span>
                      {readiness.totalSetsLogged}/{readiness.requiredSets} sets · Min {readiness.unitLabel}
                    </span>
                    <span className="truncate">
                      {isMaxed ? 'Top progression' : `Next: ${nextStepName}`}
                    </span>
                  </div>

                  <div className="grid grid-cols-5 gap-1.5">
                    {ladder.map((stepName, idx) => {
                      const stepNum = idx + 1;
                      const reached = stepNum <= level;
                      const isCurrent = stepNum === level;
                      return (
                        <button
                          key={`${ex.id}-lv-${stepNum}`}
                          type="button"
                          onClick={() => {
                            if (stepNum < level) {
                              setPendingStepBack({
                                exerciseId: ex.id,
                                toLevel: stepNum,
                                stepName,
                              });
                            } else {
                              setPendingStepBack(null);
                              onSetExerciseLevel(ex.id, stepNum);
                            }
                          }}
                          title={stepName}
                          aria-label={`Set ${ex.name} to level ${stepNum}: ${stepName}`}
                          aria-pressed={isCurrent}
                          className={`min-h-[38px] rounded-lg font-mono text-xs font-semibold tabular-nums flex items-center justify-center gap-1 transition-colors ${
                            isCurrent
                              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                              : reached
                                ? 'bg-[#007AFF]/15 dark:bg-[#0A84FF]/20 text-[#007AFF] dark:text-[#0A84FF]'
                                : 'bg-slate-100 dark:bg-[#1D2330] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {stepNum < level ? <Check className="w-3 h-3 stroke-[2.5]" /> : null}
                          <span>Lv.{stepNum}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#1D2330] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400 transition-all duration-300"
                      style={{ width: `${readiness.readinessPct}%` }}
                    />
                  </div>

                  {!isMaxed && !readiness.meetsMinimum && (
                    <p className="text-xs text-amber-700 dark:text-amber-400">
                      Lv.{level} requires at least {readiness.unitLabel} per set to unlock +{readiness.xpReward} XP Level Up.
                    </p>
                  )}
                </div>

                {/* AI Difficulty Adapter based on achievable reps/hold time per set */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`capacity-${ex.id}`}
                      className="text-xs font-medium text-slate-600 dark:text-slate-300"
                    >
                      Clean {ex.targetType === 'hold' ? 'seconds' : 'reps'} you can do per set
                    </label>
                    <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                      Target: {ex.targetValue}
                      {ex.targetType === 'hold' ? 's' : 'r'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#1D2330]">
                      <button
                        type="button"
                        onClick={() => handleAdjustCapacity(ex, ex.targetType === 'hold' ? -5 : -1)}
                        aria-label={`Decrease achievable ${ex.targetType === 'hold' ? 'seconds' : 'reps'} for ${ex.name}`}
                        className="cadence-tap-target min-w-[40px] min-h-[40px] rounded-lg bg-white dark:bg-[#2A3142] text-slate-800 dark:text-white flex items-center justify-center shadow-sm"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>

                      <input
                        id={`capacity-${ex.id}`}
                        type="number"
                        min={1}
                        max={300}
                        value={capacityVal}
                        onChange={(e) => {
                          const v = Math.max(1, Math.min(300, Number(e.target.value) || 1));
                          setCapacityDrafts((prev) => ({ ...prev, [ex.id]: v }));
                        }}
                        className="w-14 text-center bg-transparent font-mono text-base sm:text-sm font-bold tabular-nums text-slate-900 dark:text-white focus:outline-none"
                      />

                      <button
                        type="button"
                        onClick={() => handleAdjustCapacity(ex, ex.targetType === 'hold' ? 5 : 1)}
                        aria-label={`Increase achievable ${ex.targetType === 'hold' ? 'seconds' : 'reps'} for ${ex.name}`}
                        className="cadence-tap-target min-w-[40px] min-h-[40px] rounded-lg bg-white dark:bg-[#2A3142] text-slate-800 dark:text-white flex items-center justify-center shadow-sm"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={isAdapting || Boolean(adaptingId)}
                      onClick={() => void handleAiAdapt(ex)}
                      className="cadence-tap-target flex-1 min-w-[160px] min-h-[44px] px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-50 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>{isAdapting ? 'Adapting...' : 'AI Adjust Difficulty'}</span>
                    </button>
                  </div>

                  {adaptError && (
                    <div
                      role="alert"
                      className="text-xs text-rose-600 dark:text-rose-400 flex items-center justify-between gap-2 pt-1"
                    >
                      <span>{adaptError}</span>
                      <button
                        type="button"
                        onClick={() => void handleAiAdapt(ex)}
                        className="font-semibold underline shrink-0"
                      >
                        Retry
                      </button>
                    </div>
                  )}

                  {adaptResult && (
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-semibold ${
                            adaptResult.adaptation.direction === 'harder'
                              ? 'text-[#007AFF] dark:text-[#0A84FF]'
                              : adaptResult.adaptation.direction === 'easier'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {adaptResult.adaptation.direction === 'harder'
                            ? 'AI Made Harder'
                            : adaptResult.adaptation.direction === 'easier'
                              ? 'AI Made Easier'
                              : 'AI Calibrated'}
                          {' · '}
                          Lv.{adaptResult.adaptation.newLevel} ({adaptResult.adaptation.newSets} ×{' '}
                          {adaptResult.adaptation.newTargetValue}
                          {adaptResult.adaptation.newTargetType === 'hold' ? 's' : 'r'})
                        </span>

                        <button
                          type="button"
                          onClick={() => {
                            onRestoreExerciseSnapshot(adaptResult.previousSnapshot);
                            setAdaptResults((prev) => {
                              const next = { ...prev };
                              delete next[ex.id];
                              return next;
                            });
                          }}
                          className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white underline shrink-0"
                        >
                          Undo
                        </button>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                        {adaptResult.adaptation.reason}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                        Cue: {adaptResult.adaptation.coachingCue}
                      </p>
                    </div>
                  )}
                </div>

                {/* Custom Progression Ladder Editor OR Expandable Read-Only Ladder */}
                {editingLadderId === ex.id ? (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                        Customize Progression Ladder (2–8 stages)
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          setLadderDraft(inferDefaultLadder(ex.name, ex.progression, ex.targetType))
                        }
                        className="text-xs font-medium text-[#007AFF] dark:text-[#0A84FF] hover:underline"
                      >
                        Reset Default
                      </button>
                    </div>

                    <div className="space-y-2">
                      {ladderDraft.map((stageText, idx) => (
                        <div key={`${ex.id}-draft-${idx}`} className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-semibold text-slate-400 dark:text-slate-500 w-9 shrink-0">
                            Lv.{idx + 1}
                          </span>
                          <input
                            type="text"
                            value={stageText}
                            onChange={(e) => {
                              const val = e.target.value;
                              setLadderDraft((prev) =>
                                prev.map((item, i) => (i === idx ? val : item))
                              );
                            }}
                            aria-label={`Stage ${idx + 1} name`}
                            className="flex-1 min-w-0 min-h-[40px] px-3 rounded-xl bg-slate-100 dark:bg-[#1D2330] text-base sm:text-xs text-slate-900 dark:text-white border border-transparent focus:border-[#007AFF] focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => {
                              if (idx === 0) return;
                              setLadderDraft((prev) => {
                                const next = [...prev];
                                [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                return next;
                              });
                            }}
                            aria-label={`Move stage ${idx + 1} up`}
                            className="min-w-[36px] min-h-[36px] rounded-lg bg-slate-100 dark:bg-[#1D2330] text-slate-600 dark:text-slate-300 disabled:opacity-30 flex items-center justify-center"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === ladderDraft.length - 1}
                            onClick={() => {
                              if (idx >= ladderDraft.length - 1) return;
                              setLadderDraft((prev) => {
                                const next = [...prev];
                                [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                                return next;
                              });
                            }}
                            aria-label={`Move stage ${idx + 1} down`}
                            className="min-w-[36px] min-h-[36px] rounded-lg bg-slate-100 dark:bg-[#1D2330] text-slate-600 dark:text-slate-300 disabled:opacity-30 flex items-center justify-center"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={ladderDraft.length <= 2}
                            onClick={() =>
                              setLadderDraft((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label={`Remove stage ${idx + 1}`}
                            className="min-w-[36px] min-h-[36px] rounded-lg text-rose-500 disabled:opacity-30 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center justify-center"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        disabled={ladderDraft.length >= 8}
                        onClick={() =>
                          setLadderDraft((prev) => [
                            ...prev,
                            `Stage ${prev.length + 1} ${ex.name}`,
                          ])
                        }
                        className="min-h-[40px] px-3 rounded-xl bg-slate-100 dark:bg-[#1D2330] text-slate-700 dark:text-slate-200 disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Stage</span>
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingLadderId(null)}
                          className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const cleaned = ladderDraft
                              .map((s, idx) => s.trim() || `Stage ${idx + 1}`)
                              .slice(0, 8);
                            if (cleaned.length >= 2) {
                              onUpdateExerciseLadder(ex.id, cleaned);
                            }
                            setEditingLadderId(null);
                          }}
                          className="min-h-[40px] px-4 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-semibold"
                        >
                          Save Ladder
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  isExpanded && (
                    <ol className="pt-2 border-t border-slate-100 dark:border-slate-800/80 divide-y divide-slate-100 dark:divide-slate-800/80">
                      {ladder.map((stepName, idx) => {
                        const stepNum = idx + 1;
                        const isCurrent = stepNum === level;
                        const isDone = stepNum < level;
                        return (
                          <li key={`${ex.id}-ol-${idx}-${stepName}`} className="py-2 flex items-center justify-between gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                if (stepNum < level) {
                                  setPendingStepBack({
                                    exerciseId: ex.id,
                                    toLevel: stepNum,
                                    stepName,
                                  });
                                } else {
                                  setPendingStepBack(null);
                                  onSetExerciseLevel(ex.id, stepNum);
                                }
                              }}
                              className="flex-1 min-h-[36px] text-left flex items-center gap-2.5 text-xs"
                            >
                              <span
                                className={`font-mono font-semibold tabular-nums w-8 shrink-0 ${
                                  isCurrent
                                    ? 'text-[#007AFF] dark:text-[#0A84FF]'
                                    : isDone
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-slate-400 dark:text-slate-500'
                                }`}
                              >
                                Lv.{stepNum}
                              </span>
                              <span
                                className={
                                  isCurrent
                                    ? 'font-semibold text-slate-900 dark:text-white'
                                    : isDone
                                      ? 'text-slate-500 dark:text-slate-400 line-through'
                                      : 'text-slate-600 dark:text-slate-300'
                                }
                              >
                                {stepName}
                              </span>
                            </button>
                            {isCurrent && (
                              <span className="text-[11px] font-medium text-[#007AFF] dark:text-[#0A84FF] shrink-0">
                                Active
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  )
                )}

                {/* Level Up & Step Back Action Buttons */}
                {pendingStepBack?.exerciseId === ex.id ? (
                  <div
                    role="alertdialog"
                    aria-labelledby={`confirm-stepback-${ex.id}`}
                    className="rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 p-3 space-y-2.5"
                  >
                    <p
                      id={`confirm-stepback-${ex.id}`}
                      className="text-xs font-semibold text-rose-900 dark:text-rose-200"
                    >
                      Are you sure? Step {ex.name} back to Lv.{pendingStepBack.toLevel} (
                      {pendingStepBack.stepName})?
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPendingStepBack(null)}
                        className="cadence-tap-target flex-1 min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#1D2330] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-[#262E3F] transition-colors whitespace-nowrap"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSetExerciseLevel(ex.id, pendingStepBack.toLevel);
                          setPendingStepBack(null);
                        }}
                        className="cadence-tap-target flex-1 min-h-[44px] px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                      >
                        Confirm Step Back
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5 pt-1">
                    {level > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setPendingStepBack({
                            exerciseId: ex.id,
                            toLevel: level - 1,
                            stepName: ladder[level - 2] ?? 'Previous Stage',
                          })
                        }
                        className="cadence-tap-target min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#1D2330] text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-slate-200 dark:hover:bg-[#262E3F] transition-colors whitespace-nowrap shrink-0"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Step Back</span>
                      </button>
                    )}

                    {!isMaxed ? (
                      <button
                        type="button"
                        disabled={!readiness.canLevelUp}
                        onClick={() => onSetExerciseLevel(ex.id, level + 1)}
                        className={`cadence-tap-target flex-1 min-h-[44px] px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all truncate ${
                          readiness.canLevelUp
                            ? 'bg-[#007AFF] hover:bg-[#0066D6] active:scale-[0.99] text-white'
                            : 'bg-slate-100 dark:bg-[#1D2330] text-slate-500 dark:text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        {readiness.canLevelUp ? (
                          <>
                            <span className="truncate">
                              Level Up to {nextStepName} · +{readiness.xpReward} XP
                            </span>
                            <ArrowUpRight className="w-4 h-4 shrink-0" />
                          </>
                        ) : !readiness.meetsMinimum ? (
                          <span className="truncate">Need ≥ {readiness.unitLabel}/set</span>
                        ) : (
                          <span className="truncate">
                            Log {readiness.setsRemaining} more {readiness.setsRemaining === 1 ? 'set' : 'sets'} ({readiness.totalSetsLogged}/{readiness.requiredSets})
                          </span>
                        )}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onBoostTarget(ex.id)}
                        className="cadence-tap-target flex-1 min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap"
                      >
                        <span>
                          Boost Target ({ex.targetType === 'hold' ? '+5s hold' : '+2 reps'})
                        </span>
                        <ArrowUpRight className="w-4 h-4 shrink-0" />
                      </button>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};

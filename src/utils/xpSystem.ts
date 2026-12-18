import { formatDateKey, resolveExerciseProgression } from '../data/defaults';
import type {
  CalisthenicsExercise,
  DayActivityLog,
  TimedWorkoutSession,
  WorkoutNote,
} from '../types/cadence';

export const MIN_REPS_PER_SET = 5;
export const MIN_HOLD_SECONDS_PER_SET = 10;

export interface AthleteRank {
  id: string;
  name: string;
  title: string;
  minLevel: number;
  maxLevel: number | null;
  accentClass: string;
}

export const ATHLETE_RANKS: AthleteRank[] = [
  {
    id: 'novice',
    name: 'Novice',
    title: 'Foundation Builder',
    minLevel: 1,
    maxLevel: 2,
    accentClass: 'text-slate-600 dark:text-slate-300',
  },
  {
    id: 'apprentice',
    name: 'Apprentice',
    title: 'Bar & Ring Initiate',
    minLevel: 3,
    maxLevel: 5,
    accentClass: 'text-sky-600 dark:text-sky-400',
  },
  {
    id: 'athlete',
    name: 'Calisthenics Athlete',
    title: 'Strict Form Specialist',
    minLevel: 6,
    maxLevel: 9,
    accentClass: 'text-[#007AFF] dark:text-[#0A84FF]',
  },
  {
    id: 'kinetic',
    name: 'Kinetic Specialist',
    title: 'Weighted & Static Mover',
    minLevel: 10,
    maxLevel: 14,
    accentClass: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    id: 'gravity',
    name: 'Gravity Defier',
    title: 'Lever & Handstand Master',
    minLevel: 15,
    maxLevel: 19,
    accentClass: 'text-indigo-600 dark:text-indigo-400',
  },
  {
    id: 'apex',
    name: 'Apex Gymnast',
    title: 'Elite Bodyweight Control',
    minLevel: 20,
    maxLevel: 29,
    accentClass: 'text-amber-600 dark:text-amber-400',
  },
  {
    id: 'sovereign',
    name: 'Iron Sovereign',
    title: 'Grandmaster of Leverage',
    minLevel: 30,
    maxLevel: null,
    accentClass: 'text-rose-600 dark:text-rose-400',
  },
];

export const XP_VALUES = {
  qualifyingSet: 25,
  practiceSet: 10,
  weightedSetBonus: 5,
  completedExerciseWorkout: 60,
  dailyGoalBonus: 100,
  successfulLevelUpBase: 150,
  successfulLevelUpStepBonus: 50,
  cardioOrSportsSession: 75,
  cardioOrSportsHardBonus: 25,
  restRecoveryLog: 40,
  timedHoldSession: 20,
  timedRestSession: 10,
  timedIntervalSession: 30,
  skillCue: 20,
  pinnedSkillCueBonus: 10,
  streakDayBonus: 30,
} as const;

/**
 * Accelerating XP curve: each athlete level requires substantially more XP
 * than the previous level (Lv.1->2 = 355 XP, Lv.2->3 = 545 XP, Lv.5->6 = 1215 XP, etc.).
 */
export function getXpRequiredForLevel(level: number): number {
  const safeLevel = Math.max(1, level);
  return Math.round(200 + safeLevel * 110 + Math.pow(safeLevel, 1.45) * 45);
}

/**
 * Progressive XP reward for advancing an exercise from `currentLevel` -> `currentLevel + 1`.
 */
export function getLevelUpRewardXp(fromLevel: number): number {
  return (
    XP_VALUES.successfulLevelUpBase +
    Math.max(0, fromLevel - 1) * XP_VALUES.successfulLevelUpStepBonus
  );
}

/**
 * Progressive minimum reps or hold time per set scales up at higher skill levels:
 * - Reps: Lv.1 = 5, Lv.2 = 7, Lv.3 = 9, Lv.4 = 11, Lv.5 = 13
 * - Holds: Lv.1 = 10s, Lv.2 = 15s, Lv.3 = 20s, Lv.4 = 25s, Lv.5 = 30s
 */
export function getMinimumPerSetForLevel(
  targetType: 'reps' | 'hold',
  level: number
): { minRequired: number; unitLabel: string } {
  const safeLevel = Math.max(1, level);
  const minRequired =
    targetType === 'hold'
      ? MIN_HOLD_SECONDS_PER_SET + (safeLevel - 1) * 5
      : MIN_REPS_PER_SET + (safeLevel - 1) * 2;
  return {
    minRequired,
    unitLabel: targetType === 'hold' ? `${minRequired}s hold` : `${minRequired} reps`,
  };
}

export function getRankForLevel(level: number): AthleteRank {
  for (let i = ATHLETE_RANKS.length - 1; i >= 0; i--) {
    if (level >= ATHLETE_RANKS[i].minLevel) {
      return ATHLETE_RANKS[i];
    }
  }
  return ATHLETE_RANKS[0];
}

export function getNextRank(level: number): AthleteRank | null {
  const current = getRankForLevel(level);
  const idx = ATHLETE_RANKS.findIndex((r) => r.id === current.id);
  return idx >= 0 && idx < ATHLETE_RANKS.length - 1 ? ATHLETE_RANKS[idx + 1] : null;
}

export function formatRankBracket(rank: AthleteRank): string {
  return rank.maxLevel === null ? `Lv. ${rank.minLevel}+` : `Lv. ${rank.minLevel}–${rank.maxLevel}`;
}

export function doesExerciseMeetMinimum(ex: CalisthenicsExercise): {
  meetsMinimum: boolean;
  minRequired: number;
  unitLabel: string;
} {
  const { level } = resolveExerciseProgression(ex);
  const { minRequired, unitLabel } = getMinimumPerSetForLevel(ex.targetType, level);
  return {
    meetsMinimum: ex.targetValue >= minRequired,
    minRequired,
    unitLabel,
  };
}

export function getExerciseLevelReadiness(ex: CalisthenicsExercise) {
  const { level, maxLevel } = resolveExerciseProgression(ex);
  const { meetsMinimum, minRequired, unitLabel } = doesExerciseMeetMinimum(ex);
  const totalSetsLogged = Object.values(ex.completedSetsByDate).reduce(
    (sum, list) => sum + list.length,
    0
  );
  // Each progression level requires more completed sets than the previous level (1x, 2x, 3x, 4x sets)
  const requiredSets = Math.max(1, ex.sets) * level;
  const hasEnoughSets = totalSetsLogged >= requiredSets;
  const setsRemaining = Math.max(0, requiredSets - totalSetsLogged);
  const readinessPct = meetsMinimum
    ? Math.min(100, Math.round((totalSetsLogged / requiredSets) * 100))
    : 0;
  const xpReward = getLevelUpRewardXp(level);

  return {
    level,
    maxLevel,
    meetsMinimum,
    minRequired,
    unitLabel,
    totalSetsLogged,
    requiredSets,
    hasEnoughSets,
    setsRemaining,
    readinessPct,
    xpReward,
    canLevelUp: level < maxLevel && meetsMinimum && hasEnoughSets,
  };
}

export interface XpBreakdown {
  setsXp: number;
  workoutsXp: number;
  levelUpsXp: number;
  activitiesXp: number;
  timersXp: number;
  cuesXp: number;
  streakXp: number;
}

export interface AthleteProgress {
  totalXp: number;
  athleteLevel: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  levelProgressPct: number;
  currentRank: AthleteRank;
  nextRank: AthleteRank | null;
  levelsToNextRank: number | null;
  currentStreak: number;
  qualifyingSetsCount: number;
  practiceSetsCount: number;
  completedWorkoutsCount: number;
  successfulLevelUpsCount: number;
  breakdown: XpBreakdown;
}

export function computeAthleteProgress({
  exercises,
  sessions,
  notes,
  dayActivityLogs,
  dailySetGoal,
}: {
  exercises: CalisthenicsExercise[];
  sessions: TimedWorkoutSession[];
  notes: WorkoutNote[];
  dayActivityLogs: Record<string, DayActivityLog>;
  dailySetGoal: number;
}): AthleteProgress {
  let setsXp = 0;
  let workoutsXp = 0;
  let levelUpsXp = 0;
  let activitiesXp = 0;
  let timersXp = 0;
  let cuesXp = 0;

  let qualifyingSetsCount = 0;
  let practiceSetsCount = 0;
  let completedWorkoutsCount = 0;
  let successfulLevelUpsCount = 0;

  const dailySetTotals: Record<string, number> = {};
  const activeDates = new Set<string>();

  for (const ex of exercises) {
    const { meetsMinimum } = doesExerciseMeetMinimum(ex);
    const { level } = resolveExerciseProgression(ex);
    const highestEarned = Math.max(level, ex.highestLevel ?? level);
    const levelsUnlockedAboveBase = Math.max(0, highestEarned - 1);
    successfulLevelUpsCount += levelsUnlockedAboveBase;
    for (let stage = 1; stage < highestEarned; stage++) {
      levelUpsXp += getLevelUpRewardXp(stage);
    }

    for (const [dateKey, indices] of Object.entries(ex.completedSetsByDate)) {
      const count = indices.length;
      if (count <= 0) continue;

      activeDates.add(dateKey);
      dailySetTotals[dateKey] = (dailySetTotals[dateKey] ?? 0) + count;

      if (meetsMinimum) {
        qualifyingSetsCount += count;
        const perSet =
          XP_VALUES.qualifyingSet + (ex.addedWeight > 0 ? XP_VALUES.weightedSetBonus : 0);
        setsXp += count * perSet;

        if (count >= ex.sets) {
          completedWorkoutsCount += 1;
          workoutsXp += XP_VALUES.completedExerciseWorkout;
        }
      } else {
        practiceSetsCount += count;
        setsXp += count * XP_VALUES.practiceSet;
      }
    }
  }

  for (const totalSetsOnDay of Object.values(dailySetTotals)) {
    if (totalSetsOnDay >= dailySetGoal) {
      workoutsXp += XP_VALUES.dailyGoalBonus;
    }
  }

  for (const log of Object.values(dayActivityLogs)) {
    if (!log.completed) continue;
    activeDates.add(log.dateKey);
    if (log.focus === 'Rest') {
      activitiesXp += XP_VALUES.restRecoveryLog;
    } else {
      const intenseBonus =
        log.intensity === 'Hard' || (log.durationMinutes ?? 0) >= 45
          ? XP_VALUES.cardioOrSportsHardBonus
          : 0;
      activitiesXp += XP_VALUES.cardioOrSportsSession + intenseBonus;
    }
  }

  for (const s of sessions) {
    if (s.kind === 'Hold') {
      timersXp +=
        s.durationSeconds >= MIN_HOLD_SECONDS_PER_SET
          ? XP_VALUES.timedHoldSession
          : XP_VALUES.practiceSet;
    } else if (s.kind === 'Interval') {
      timersXp += XP_VALUES.timedIntervalSession;
    } else {
      timersXp += XP_VALUES.timedRestSession;
    }
  }

  for (const n of notes) {
    cuesXp += XP_VALUES.skillCue + (n.pinned ? XP_VALUES.pinnedSkillCueBonus : 0);
  }

  const today = new Date();
  const todayKey = formatDateKey(today);
  let currentStreak = 0;
  let offset = activeDates.has(todayKey) ? 0 : -1;
  while (true) {
    const dt = new Date(today);
    dt.setDate(today.getDate() + offset);
    if (!activeDates.has(formatDateKey(dt))) break;
    currentStreak += 1;
    offset -= 1;
  }

  const streakXp = currentStreak * XP_VALUES.streakDayBonus;

  const totalXp =
    setsXp + workoutsXp + levelUpsXp + activitiesXp + timersXp + cuesXp + streakXp;

  let athleteLevel = 1;
  let remainingXp = totalXp;
  while (remainingXp >= getXpRequiredForLevel(athleteLevel)) {
    remainingXp -= getXpRequiredForLevel(athleteLevel);
    athleteLevel += 1;
  }

  const xpForNextLevel = getXpRequiredForLevel(athleteLevel);
  const levelProgressPct = Math.min(
    100,
    Math.max(0, Math.round((remainingXp / xpForNextLevel) * 100))
  );
  const currentRank = getRankForLevel(athleteLevel);
  const nextRank = getNextRank(athleteLevel);
  const levelsToNextRank = nextRank ? Math.max(1, nextRank.minLevel - athleteLevel) : null;

  return {
    totalXp,
    athleteLevel,
    xpIntoLevel: remainingXp,
    xpForNextLevel,
    levelProgressPct,
    currentRank,
    nextRank,
    levelsToNextRank,
    currentStreak,
    qualifyingSetsCount,
    practiceSetsCount,
    completedWorkoutsCount,
    successfulLevelUpsCount,
    breakdown: {
      setsXp,
      workoutsXp,
      levelUpsXp,
      activitiesXp,
      timersXp,
      cuesXp,
      streakXp,
    },
  };
}

export interface DailyXpVolumePoint {
  dateKey: string;
  dayShort: string;
  isToday: boolean;
  setsCompleted: number;
  xpEarned: number;
  hasActivity: boolean;
}

export function computeWeeklyXpAndVolumeTrend({
  exercises,
  sessions,
  dayActivityLogs,
  dailySetGoal,
  days = 7,
}: {
  exercises: CalisthenicsExercise[];
  sessions: TimedWorkoutSession[];
  dayActivityLogs: Record<string, DayActivityLog>;
  dailySetGoal: number;
  days?: number;
}): DailyXpVolumePoint[] {
  const today = new Date();
  const todayKey = formatDateKey(today);
  const points: DailyXpVolumePoint[] = [];

  for (let offset = -(days - 1); offset <= 0; offset++) {
    const dt = new Date(today);
    dt.setDate(today.getDate() + offset);
    const dateKey = formatDateKey(dt);
    const dayShort = dt.toLocaleDateString('en-US', { weekday: 'short' });

    let setsCompleted = 0;
    let xpEarned = 0;

    for (const ex of exercises) {
      const count = (ex.completedSetsByDate[dateKey] ?? []).length;
      if (count <= 0) continue;
      setsCompleted += count;
      const { meetsMinimum } = doesExerciseMeetMinimum(ex);
      if (meetsMinimum) {
        const perSet =
          XP_VALUES.qualifyingSet + (ex.addedWeight > 0 ? XP_VALUES.weightedSetBonus : 0);
        xpEarned += count * perSet;
        if (count >= ex.sets) {
          xpEarned += XP_VALUES.completedExerciseWorkout;
        }
      } else {
        xpEarned += count * XP_VALUES.practiceSet;
      }
    }

    if (setsCompleted >= dailySetGoal) {
      xpEarned += XP_VALUES.dailyGoalBonus;
    }

    const log = dayActivityLogs[dateKey];
    let hasActivity = false;
    if (log?.completed) {
      hasActivity = true;
      if (log.focus === 'Rest') {
        xpEarned += XP_VALUES.restRecoveryLog;
      } else {
        const intenseBonus =
          log.intensity === 'Hard' || (log.durationMinutes ?? 0) >= 45
            ? XP_VALUES.cardioOrSportsHardBonus
            : 0;
        xpEarned += XP_VALUES.cardioOrSportsSession + intenseBonus;
      }
    }

    for (const s of sessions) {
      if (s.dateKey !== dateKey) continue;
      if (s.kind === 'Hold') {
        xpEarned +=
          s.durationSeconds >= MIN_HOLD_SECONDS_PER_SET
            ? XP_VALUES.timedHoldSession
            : XP_VALUES.practiceSet;
      } else if (s.kind === 'Interval') {
        xpEarned += XP_VALUES.timedIntervalSession;
      } else {
        xpEarned += XP_VALUES.timedRestSession;
      }
    }

    points.push({
      dateKey,
      dayShort,
      isToday: dateKey === todayKey,
      setsCompleted,
      xpEarned,
      hasActivity,
    });
  }

  return points;
}


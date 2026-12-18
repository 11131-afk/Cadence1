import type {
  AppSettings,
  CalisthenicsExercise,
  DayFocusType,
  TimedWorkoutSession,
  WeekdayNumber,
  WeekdaySchedule,
  WorkoutNote,
} from '../types/cadence';

export function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getRollingWeekDates(anchor = new Date()): {
  key: string;
  dayShort: string;
  isToday: boolean;
  weekdayLabel: string;
  weekdayNumber: WeekdayNumber;
}[] {
  const todayKey = formatDateKey(anchor);
  const days: {
    key: string;
    dayShort: string;
    isToday: boolean;
    weekdayLabel: string;
    weekdayNumber: WeekdayNumber;
  }[] = [];

  for (let offset = -3; offset <= 3; offset++) {
    const dt = new Date(anchor);
    dt.setDate(anchor.getDate() + offset);
    const key = formatDateKey(dt);
    days.push({
      key,
      dayShort: dt.toLocaleDateString('en-US', { weekday: 'short' }),
      isToday: key === todayKey,
      weekdayLabel: dt.toLocaleDateString('en-US', { weekday: 'long' }),
      weekdayNumber: dt.getDay() as WeekdayNumber,
    });
  }
  return days;
}

export const DAY_FOCUS_OPTIONS: DayFocusType[] = [
  'Push',
  'Pull',
  'Skills',
  'Legs & Core',
  'Full Body',
  'Cardio',
  'Sports',
  'Rest',
];

export const DAY_FOCUS_META: Record<
  DayFocusType,
  { shortLabel: string; title: string; subtitle: string }
> = {
  Push: {
    shortLabel: 'Push',
    title: 'Push Day',
    subtitle: 'Dips, pike push-ups, and pressing strength',
  },
  Pull: {
    shortLabel: 'Pull',
    title: 'Pull Day',
    subtitle: 'Pull-ups, rows, and explosive pulling',
  },
  Skills: {
    shortLabel: 'Skills',
    title: 'Skills & Statics',
    subtitle: 'Handstands, levers, L-sits, and clean holds',
  },
  'Legs & Core': {
    shortLabel: 'Legs',
    title: 'Legs & Core',
    subtitle: 'Single-leg strength, compression, and core stability',
  },
  'Full Body': {
    shortLabel: 'Full',
    title: 'Full Calisthenics',
    subtitle: 'Balanced push, pull, skills, and legs session',
  },
  Cardio: {
    shortLabel: 'Cardio',
    title: 'Cardio & Conditioning',
    subtitle: 'Aerobic base, intervals, or jump rope endurance',
  },
  Sports: {
    shortLabel: 'Sports',
    title: 'Sports Session',
    subtitle: 'Field, court, swimming, climbing, or match play',
  },
  Rest: {
    shortLabel: 'Rest',
    title: 'Rest & Recovery',
    subtitle: 'Full recovery day or light joint mobility flow',
  },
};

export const DAY_ACTIVITY_PRESETS: Record<'Cardio' | 'Sports' | 'Rest', string[]> = {
  Cardio: ['Zone 2 Run', 'Jump Rope', 'Sprint Intervals', 'Cycling', 'Rowing'],
  Sports: ['Football', 'Basketball', 'Climbing', 'Swimming', 'Tennis'],
  Rest: ['Full Rest', 'Mobility Flow', 'Shoulder & Wrist Prehab', 'Walk & Stretch'],
};

export const DEFAULT_WEEKDAY_SCHEDULE: WeekdaySchedule = {
  0: { focus: 'Rest', activityLabel: 'Mobility Flow' },
  1: { focus: 'Push' },
  2: { focus: 'Pull' },
  3: { focus: 'Cardio', activityLabel: 'Jump Rope' },
  4: { focus: 'Skills' },
  5: { focus: 'Legs & Core' },
  6: { focus: 'Sports', activityLabel: 'Football' },
};

const todayKey = formatDateKey(new Date());
const yesterday = new Date();
yesterday.setDate(yesterday.getDate() - 1);
const yesterdayKey = formatDateKey(yesterday);

export function inferDefaultLadder(name: string, progression: string, targetType: 'reps' | 'hold'): string[] {
  const lower = name.toLowerCase();
  if (lower.includes('pull-up') || lower.includes('pullup')) {
    return ['Negative Pull-Ups', 'Strict Pull-Ups', 'Chest-to-Bar Pull-Ups', 'Weighted Pull-Ups', 'Explosive Muscle-Up Pulls'];
  }
  if (lower.includes('dip')) {
    return ['Ring Support Hold', 'Parallel Bar Dips', 'Gymnastic Ring Dips', 'RTO Ring Dips', 'Weighted Ring Dips'];
  }
  if (lower.includes('pike') || lower.includes('handstand push')) {
    return ['Floor Pike Push-Up', 'Elevated Feet Pike', 'Wall Handstand Push-Up', 'Deficit Wall HSPU', 'Freestanding HSPU'];
  }
  if (lower.includes('front lever')) {
    return ['Tuck Front Lever', 'Adv. Tuck Front Lever', 'One-Leg Front Lever', 'Straddle Front Lever', 'Full Front Lever'];
  }
  if (lower.includes('back lever')) {
    return ['German Hang', 'Tuck Back Lever', 'Adv. Tuck Back Lever', 'Straddle Back Lever', 'Full Back Lever'];
  }
  if (lower.includes('l-sit') || lower.includes('v-sit')) {
    return ['Tuck L-Sit', 'Single-Leg L-Sit', 'Parallettes L-Sit', 'Floor V-Sit', 'Full Manna Prep'];
  }
  if (lower.includes('pistol') || lower.includes('squat')) {
    return ['Box-Assisted Pistol', 'Counterweight Pistol', 'Bodyweight Pistol Squat', 'Tempo Pause Pistol', 'Weighted Pistol Squat'];
  }
  if (lower.includes('handstand')) {
    return ['Wall Chest-to-Wall', 'Wall Heel Pulls', 'Freestanding Kick-Up', '30s Freestanding Hold', 'One-Arm Shift Prep'];
  }
  if (lower.includes('planche')) {
    return ['Planche Lean', 'Tuck Planche', 'Adv. Tuck Planche', 'Straddle Planche', 'Full Planche'];
  }
  if (lower.includes('muscle-up') || lower.includes('muscle up')) {
    return ['High Pull + Dip', 'Banded Muscle-Up', 'Strict False-Grip Muscle-Up', 'Slow Tempo Muscle-Up', 'Weighted Muscle-Up'];
  }
  if (targetType === 'hold') {
    return [`Assisted ${name}`, `Tuck ${name}`, progression || `Standard ${name}`, `Extended ${name}`, `Full Mastery ${name}`];
  }
  return [`Assisted ${name}`, progression || `Strict ${name}`, `Tempo ${name}`, `High-Volume ${name}`, `Weighted ${name}`];
}

export function resolveExerciseProgression(ex: CalisthenicsExercise) {
  const ladder =
    ex.levelLadder && ex.levelLadder.length >= 2
      ? ex.levelLadder
      : inferDefaultLadder(ex.name, ex.progression, ex.targetType);
  const maxLevel = ladder.length;
  const inferredIndex = ladder.findIndex(
    (step) => step.toLowerCase() === ex.progression.toLowerCase()
  );
  const rawLevel = ex.level ?? (inferredIndex >= 0 ? inferredIndex + 1 : 2);
  const level = Math.min(maxLevel, Math.max(1, rawLevel));
  const currentStepName = ladder[level - 1] ?? ex.progression;
  const nextStepName = level < maxLevel ? ladder[level] : null;
  const prevStepName = level > 1 ? ladder[level - 2] : null;

  return {
    ladder,
    level,
    maxLevel,
    currentStepName,
    nextStepName,
    prevStepName,
  };
}

export const INITIAL_EXERCISES: CalisthenicsExercise[] = [
  {
    id: 'cal-1',
    name: 'Strict Pull-Ups',
    split: 'Pull',
    progression: 'Strict Pull-Ups',
    level: 2,
    levelLadder: ['Negative Pull-Ups', 'Strict Pull-Ups', 'Chest-to-Bar Pull-Ups', 'Weighted Pull-Ups', 'Explosive Muscle-Up Pulls'],
    sets: 4,
    targetType: 'reps',
    targetValue: 10,
    addedWeight: 0,
    completedSetsByDate: {
      [yesterdayKey]: [0, 1, 2, 3],
      [todayKey]: [0, 1],
    },
  },
  {
    id: 'cal-2',
    name: 'Ring Dips',
    split: 'Push',
    progression: 'Gymnastic Ring Dips',
    level: 3,
    levelLadder: ['Ring Support Hold', 'Parallel Bar Dips', 'Gymnastic Ring Dips', 'RTO Ring Dips', 'Weighted Ring Dips'],
    sets: 4,
    targetType: 'reps',
    targetValue: 12,
    addedWeight: 0,
    completedSetsByDate: {
      [yesterdayKey]: [0, 1, 2, 3],
      [todayKey]: [],
    },
  },
  {
    id: 'cal-3',
    name: 'Pike Push-Ups',
    split: 'Push',
    progression: 'Elevated Feet Pike',
    level: 2,
    levelLadder: ['Floor Pike Push-Up', 'Elevated Feet Pike', 'Wall Handstand Push-Up', 'Deficit Wall HSPU', 'Freestanding HSPU'],
    sets: 3,
    targetType: 'reps',
    targetValue: 8,
    addedWeight: 0,
    completedSetsByDate: {},
  },
  {
    id: 'cal-4',
    name: 'Front Lever Hold',
    split: 'Skills',
    progression: 'Adv. Tuck Front Lever',
    level: 2,
    levelLadder: ['Tuck Front Lever', 'Adv. Tuck Front Lever', 'One-Leg Front Lever', 'Straddle Front Lever', 'Full Front Lever'],
    sets: 4,
    targetType: 'hold',
    targetValue: 15,
    addedWeight: 0,
    completedSetsByDate: {
      [todayKey]: [0],
    },
  },
  {
    id: 'cal-5',
    name: 'L-Sit Hold',
    split: 'Skills',
    progression: 'Parallettes L-Sit',
    level: 3,
    levelLadder: ['Tuck L-Sit', 'Single-Leg L-Sit', 'Parallettes L-Sit', 'Floor V-Sit', 'Full Manna Prep'],
    sets: 4,
    targetType: 'hold',
    targetValue: 20,
    addedWeight: 0,
    completedSetsByDate: {
      [yesterdayKey]: [0, 1, 2],
    },
  },
  {
    id: 'cal-6',
    name: 'Pistol Squats',
    split: 'Legs & Core',
    progression: 'Bodyweight Pistol Squat',
    level: 3,
    levelLadder: ['Box-Assisted Pistol', 'Counterweight Pistol', 'Bodyweight Pistol Squat', 'Tempo Pause Pistol', 'Weighted Pistol Squat'],
    sets: 3,
    targetType: 'reps',
    targetValue: 8,
    addedWeight: 0,
    completedSetsByDate: {},
  },
];

export const INITIAL_TIMED_SESSIONS: TimedWorkoutSession[] = [
  {
    id: 'ts-1',
    label: 'Front Lever Hold · Adv. Tuck',
    durationSeconds: 15,
    kind: 'Hold',
    completedAt: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
    dateKey: todayKey,
  },
  {
    id: 'ts-2',
    label: 'Strict Pull-Ups · Rest',
    durationSeconds: 90,
    kind: 'Rest',
    completedAt: new Date(Date.now() - 1000 * 60 * 40).toISOString(),
    dateKey: todayKey,
  },
];

export const INITIAL_WORKOUT_NOTES: WorkoutNote[] = [
  {
    id: 'wn-1',
    title: 'Handstand alignment cue',
    body: 'Push tall through shoulders, stack ribs over pelvis, and grip the floor with fingertips to arrest overbalance.',
    split: 'Skills',
    pinned: true,
    dateKey: todayKey,
    updatedAt: new Date(Date.now() - 1000 * 60 * 80).toISOString(),
  },
  {
    id: 'wn-2',
    title: 'Muscle-up transition progression',
    body: 'Keep false grip locked above the rings and pull explosively to sternum height before rotating elbows over.',
    split: 'Pull',
    pinned: false,
    dateKey: yesterdayKey,
    updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 16).toISOString(),
  },
  {
    id: 'wn-3',
    title: 'Ring dip hollow body line',
    body: 'Turn rings out 30 degrees at lockout, depress scapulae, and keep ankles together.',
    split: 'Push',
    pinned: false,
    dateKey: yesterdayKey,
    updatedAt: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  soundEnabled: true,
  weightUnit: 'kg',
  defaultRestSeconds: 90,
  dailySetGoal: 16,
  iphoneScreenMode: 'auto',
  textSize: 'default',
  highContrast: false,
  reduceMotion: false,
  boldText: false,
  largeTapTargets: false,
  spokenCues: false,
};

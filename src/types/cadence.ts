export type CalisthenicsSplit = 'Push' | 'Pull' | 'Skills' | 'Legs & Core';

export type WeekdayNumber = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type DayFocusType =
  | 'Push'
  | 'Pull'
  | 'Skills'
  | 'Legs & Core'
  | 'Full Body'
  | 'Cardio'
  | 'Sports'
  | 'Rest';

export interface WeekdayScheduleEntry {
  focus: DayFocusType;
  activityLabel?: string;
}

export type WeekdaySchedule = Record<WeekdayNumber, WeekdayScheduleEntry>;

export interface DayActivityLog {
  dateKey: string;
  focus: DayFocusType;
  activityName: string;
  durationMinutes?: number;
  intensity?: 'Easy' | 'Moderate' | 'Hard';
  completed: boolean;
  notes?: string;
  updatedAt: string;
}

export interface CalisthenicsExercise {
  id: string;
  name: string;
  split: CalisthenicsSplit;
  progression: string; // e.g., "Bodyweight", "Adv. Tuck", "Rings", "Weighted"
  sets: number;
  targetType: 'reps' | 'hold';
  targetValue: number; // reps count or hold duration in seconds
  addedWeight: number; // 0 for pure bodyweight, >0 for weighted calisthenics
  completedSetsByDate: Record<string, number[]>; // YYYY-MM-DD -> 0-based set indices completed
  level?: number; // 1-based current progression level
  highestLevel?: number; // Highest level earned so XP is never lost when stepping back
  levelLadder?: string[]; // Ordered calisthenics progressions for leveling up
}

export type TimerKind = 'Rest' | 'Hold' | 'Interval';

export interface IntervalConfig {
  presetId: string;
  presetName: string;
  workSeconds: number;
  restSeconds: number;
  totalRounds: number;
  currentRound: number;
  phase: 'Work' | 'Rest';
}

export interface TimedWorkoutSession {
  id: string;
  label: string;
  durationSeconds: number;
  kind: TimerKind;
  completedAt: string; // ISO timestamp
  dateKey: string; // YYYY-MM-DD
}

export interface WorkoutNote {
  id: string;
  title: string;
  body: string;
  split: CalisthenicsSplit;
  pinned: boolean;
  dateKey: string;
  updatedAt: string;
}

export type CoachAction =
  | {
      type: 'add_exercise';
      exercise: {
        name: string;
        split: CalisthenicsSplit;
        progression: string;
        sets: number;
        targetType: 'reps' | 'hold';
        targetValue: number;
        addedWeight: number;
      };
    }
  | {
      type: 'update_exercise';
      id?: string;
      matchName?: string;
      patch: Partial<{
        name: string;
        split: CalisthenicsSplit;
        progression: string;
        sets: number;
        targetType: 'reps' | 'hold';
        targetValue: number;
        addedWeight: number;
      }>;
    }
  | {
      type: 'remove_exercise';
      id?: string;
      matchName?: string;
    }
  | {
      type: 'replace_workout_plan';
      exercises: {
        name: string;
        split: CalisthenicsSplit;
        progression: string;
        sets: number;
        targetType: 'reps' | 'hold';
        targetValue: number;
        addedWeight: number;
      }[];
    }
  | {
      type: 'configure_timer';
      mode: 'Rest' | 'Hold';
      seconds: number;
      label: string;
      autoStart: boolean;
      saveAsDefaultRest?: boolean;
    }
  | {
      type: 'add_skill_cue';
      cue: {
        title: string;
        body: string;
        split: CalisthenicsSplit;
        pinned: boolean;
      };
    }
  | {
      type: 'update_skill_cue';
      id?: string;
      matchTitle?: string;
      patch: Partial<{
        title: string;
        body: string;
        split: CalisthenicsSplit;
        pinned: boolean;
      }>;
    }
  | {
      type: 'remove_skill_cue';
      id?: string;
      matchTitle?: string;
    }
  | {
      type: 'level_up_exercise';
      id?: string;
      matchName?: string;
      direction?: 'up' | 'down';
    }
  | {
      type: 'set_day_focus';
      weekday: WeekdayNumber;
      focus: DayFocusType;
      activityLabel?: string;
    };

export interface CoachMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  actionSummaries?: string[];
  createdAt: string;
}

export type AppTab = 'workouts' | 'timer' | 'levelup' | 'history' | 'coach' | 'iphone';

export type IphoneScreenMode = 'auto' | 'iphone14' | 'iphone14pro' | 'iphone14promax';

export interface AppSettings {
  theme: 'light' | 'dark';
  soundEnabled: boolean;
  weightUnit: 'kg' | 'lbs';
  defaultRestSeconds: number;
  dailySetGoal: number;
  iphoneScreenMode: IphoneScreenMode;
  textSize: 'default' | 'large' | 'xlarge';
  highContrast: boolean;
  reduceMotion: boolean;
  boldText: boolean;
  largeTapTargets: boolean;
  spokenCues: boolean;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  isGuest?: boolean;
}

export interface CadenceUserState {
  exercises: CalisthenicsExercise[];
  sessions: TimedWorkoutSession[];
  notes: WorkoutNote[];
  weekdaySchedule: WeekdaySchedule;
  dayActivityLogs: Record<string, DayActivityLog>;
  settings: AppSettings;
  coachMessages: CoachMessage[];
  updatedAt?: string;
}


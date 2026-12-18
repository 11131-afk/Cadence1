import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Dumbbell,
  History,
  LogIn,
  MessageSquareText,
  Moon,
  Pause,
  PictureInPicture2,
  Play,
  Smartphone,
  Sun,
  Timer,
  TrendingUp,
  UserCheck,
  X,
} from 'lucide-react';
import { AccountSheet } from './components/AccountSheet';
import { CoachView } from './components/CoachView';
import { DayFocusSheet } from './components/DayFocusSheet';
import { ExerciseSheet } from './components/ExerciseSheet';
import { FloatingTimerOverlay } from './components/FloatingTimerOverlay';
import { HistoryView } from './components/HistoryView';
import { IOSSetupView } from './components/IOSSetupView';
import { LevelUpView, type AiDifficultyAdaptation } from './components/LevelUpView';
import { OfflineIndicator, OnlineStatusBadge, PWAInstallButton } from './components/PWAInstallButton';
import { ScreenSaverModal } from './components/ScreenSaverModal';
import { INTERVAL_PRESETS, TimerView, type IntervalPreset } from './components/TimerView';
import { WorkoutNoteSheet } from './components/WorkoutNoteSheet';
import { WorkoutsView } from './components/WorkoutsView';
import {
  DEFAULT_SETTINGS,
  DEFAULT_WEEKDAY_SCHEDULE,
  formatDateKey,
  INITIAL_EXERCISES,
  INITIAL_TIMED_SESSIONS,
  INITIAL_WORKOUT_NOTES,
  resolveExerciseProgression,
} from './data/defaults';
import { useLocalStorage } from './hooks/useLocalStorage';
import { useLockScreenTimer } from './hooks/useLockScreenTimer';
import { usePipTimer } from './hooks/usePipTimer';
import { authSyncProvider } from './services/authSync';
import type {
  AppSettings,
  AppTab,
  AuthUser,
  CadenceUserState,
  CalisthenicsExercise,
  CalisthenicsSplit,
  CoachAction,
  CoachMessage,
  DayActivityLog,
  IntervalConfig,
  TimedWorkoutSession,
  TimerKind,
  WeekdayNumber,
  WeekdaySchedule,
  WeekdayScheduleEntry,
  WorkoutNote,
} from './types/cadence';
import {
  triggerCountdownTick,
  triggerIntervalCue,
  triggerTactileFeedback,
} from './utils/haptics';
import {
  computeAthleteProgress,
  doesExerciseMeetMinimum,
  getLevelUpRewardXp,
  XP_VALUES,
} from './utils/xpSystem';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('workouts');
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() => formatDateKey(new Date()));

  const [exercises, setExercises] = useLocalStorage<CalisthenicsExercise[]>(
    'cadence_calisthenics_exercises_v1',
    INITIAL_EXERCISES
  );
  const [sessions, setSessions] = useLocalStorage<TimedWorkoutSession[]>(
    'cadence_calisthenics_sessions_v1',
    INITIAL_TIMED_SESSIONS
  );
  const [notes, setNotes] = useLocalStorage<WorkoutNote[]>(
    'cadence_calisthenics_notes_v1',
    INITIAL_WORKOUT_NOTES
  );
  const [rawSettings, setSettings] = useLocalStorage<AppSettings>(
    'cadence_calisthenics_settings_v1',
    DEFAULT_SETTINGS
  );
  const settings: AppSettings = useMemo(
    () => ({ ...DEFAULT_SETTINGS, ...rawSettings }),
    [rawSettings]
  );
  const [coachMessages, setCoachMessages] = useLocalStorage<CoachMessage[]>(
    'cadence_calisthenics_coach_v1',
    []
  );
  const [weekdaySchedule, setWeekdaySchedule] = useLocalStorage<WeekdaySchedule>(
    'cadence_weekday_schedule_v1',
    DEFAULT_WEEKDAY_SCHEDULE
  );
  const [dayActivityLogs, setDayActivityLogs] = useLocalStorage<Record<string, DayActivityLog>>(
    'cadence_day_logs_v1',
    {}
  );

  const [exerciseSheetOpen, setExerciseSheetOpen] = useState(false);
  const [editingExercise, setEditingExercise] = useState<CalisthenicsExercise | null>(null);

  const [noteSheetOpen, setNoteSheetOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<WorkoutNote | null>(null);

  const [dayFocusSheetTarget, setDayFocusSheetTarget] = useState<{
    weekdayNumber: WeekdayNumber;
    weekdayLabel: string;
  } | null>(null);

  const [screenSaverOpen, setScreenSaverOpen] = useState(false);
  const [floatingOverlayOpen, setFloatingOverlayOpen] = useState(false);
  const [accountSheetOpen, setAccountSheetOpen] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const skipNextSyncRef = useRef(true);

  const [timerState, setTimerState] = useLocalStorage<{
    kind: TimerKind;
    totalSeconds: number;
    secondsLeft: number;
    remainingMs?: number | null;
    running: boolean;
    endAt: number | null;
    label: string;
    intervalConfig?: IntervalConfig | null;
  }>('cadence_active_timer_v1', {
    kind: 'Rest',
    totalSeconds: settings.defaultRestSeconds,
    secondsLeft: settings.defaultRestSeconds,
    remainingMs: null,
    running: false,
    endAt: null,
    label: 'Between-set rest',
    intervalConfig: null,
  });

  const completedEndAtRef = useRef<number | null>(null);
  const lastBeepSecondRef = useRef<number | null>(null);

  const timerKind = timerState.kind;
  const timerTotalSeconds = timerState.totalSeconds;
  const timerSecondsLeft = timerState.secondsLeft;
  const timerRunning = timerState.running;
  const timerEndAt = timerState.endAt;
  const timerLabel = timerState.label;
  const timerIntervalConfig = timerState.intervalConfig ?? null;

  const setTimerLabel = useCallback(
    (nextLabel: string) => {
      setTimerState((prev) => ({ ...prev, label: nextLabel }));
    },
    [setTimerState]
  );

  const todayKey = formatDateKey(new Date());
  const todayWeekday = new Date().toLocaleDateString('en-US', { weekday: 'long' });
  const todayWeekdayShort = new Date().toLocaleDateString('en-US', { weekday: 'short' });

  const iphoneScreenMode = settings.iphoneScreenMode ?? 'auto';
  const isForcedIphoneMode = iphoneScreenMode !== 'auto';
  const iphoneFrameMaxWidthClass =
    iphoneScreenMode === 'iphone14'
      ? 'max-w-[390px]'
      : iphoneScreenMode === 'iphone14pro'
        ? 'max-w-[393px]'
        : iphoneScreenMode === 'iphone14promax'
          ? 'max-w-[430px]'
          : '';
  const iphoneFrameDimensionClass =
    iphoneScreenMode === 'iphone14'
      ? 'max-w-[390px] lg:w-[390px] lg:h-[844px]'
      : iphoneScreenMode === 'iphone14pro'
        ? 'max-w-[393px] lg:w-[393px] lg:h-[852px]'
        : iphoneScreenMode === 'iphone14promax'
          ? 'max-w-[430px] lg:w-[430px] lg:h-[932px]'
          : '';
  const hasDynamicIsland = iphoneScreenMode === 'iphone14pro' || iphoneScreenMode === 'iphone14promax';

  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const [xpToast, setXpToast] = useState<{ title: string; subtitle: string } | null>(null);

  const announceEvent = useCallback(
    (text: string) => {
      setLiveAnnouncement(text);
      if (settings.spokenCues && typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(text);
          utterance.rate = 1.05;
          window.speechSynthesis.speak(utterance);
        } catch {
          // Ignore SpeechSynthesis errors in restricted contexts
        }
      }
    },
    [settings.spokenCues]
  );

  const athleteProgress = useMemo(
    () =>
      computeAthleteProgress({
        exercises,
        sessions,
        notes,
        dayActivityLogs,
        dailySetGoal: settings.dailySetGoal,
      }),
    [exercises, sessions, notes, dayActivityLogs, settings.dailySetGoal]
  );

  const prevAthleteLevelRef = useRef<number | null>(null);
  const prevAthleteRankIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (prevAthleteLevelRef.current === null) {
      prevAthleteLevelRef.current = athleteProgress.athleteLevel;
      prevAthleteRankIdRef.current = athleteProgress.currentRank.id;
      return;
    }

    const prevLevel = prevAthleteLevelRef.current;
    const prevRankId = prevAthleteRankIdRef.current;

    if (athleteProgress.athleteLevel > prevLevel) {
      const rankChanged = athleteProgress.currentRank.id !== prevRankId;
      const title = rankChanged
        ? `Rank Up: ${athleteProgress.currentRank.name}!`
        : `Athlete Level ${athleteProgress.athleteLevel}!`;
      const subtitle = rankChanged
        ? `Reached Level ${athleteProgress.athleteLevel} · ${athleteProgress.currentRank.title}`
        : `${athleteProgress.currentRank.name} · ${athleteProgress.totalXp.toLocaleString()} XP total`;
      setXpToast({ title, subtitle });
      announceEvent(`${title} ${subtitle}`);
    }

    prevAthleteLevelRef.current = athleteProgress.athleteLevel;
    prevAthleteRankIdRef.current = athleteProgress.currentRank.id;
  }, [athleteProgress, announceEvent]);

  useEffect(() => {
    if (!xpToast) return;
    const timer = window.setTimeout(() => setXpToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [xpToast]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', settings.theme === 'dark');
    root.classList.toggle('a11y-text-lg', settings.textSize === 'large');
    root.classList.toggle('a11y-text-xl', settings.textSize === 'xlarge');
    root.classList.toggle('a11y-high-contrast', Boolean(settings.highContrast));
    root.classList.toggle('a11y-reduce-motion', Boolean(settings.reduceMotion));
    root.classList.toggle('a11y-bold-text', Boolean(settings.boldText));
    root.classList.toggle('a11y-large-targets', Boolean(settings.largeTapTargets));

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', settings.theme === 'dark' ? '#0B0D12' : '#F5F6F8');
    }
    const metaStatusBar = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
    if (metaStatusBar) {
      metaStatusBar.setAttribute('content', settings.theme === 'dark' ? 'black-translucent' : 'default');
    }
  }, [
    settings.theme,
    settings.textSize,
    settings.highContrast,
    settings.reduceMotion,
    settings.boldText,
    settings.largeTapTargets,
  ]);

  const handleTactile = useCallback(
    (type: 'tap' | 'complete' | 'chime') => {
      triggerTactileFeedback(type, settings.soundEnabled);
    },
    [settings.soundEnabled]
  );

  const getCurrentStateSnapshot = useCallback(
    (): CadenceUserState => ({
      exercises,
      sessions,
      notes,
      weekdaySchedule,
      dayActivityLogs,
      settings,
      coachMessages,
    }),
    [exercises, sessions, notes, weekdaySchedule, dayActivityLogs, settings, coachMessages]
  );

  const applyServerState = useCallback(
    (serverState: CadenceUserState | null) => {
      if (!serverState) return;
      skipNextSyncRef.current = true;
      if (Array.isArray(serverState.exercises)) setExercises(serverState.exercises);
      if (Array.isArray(serverState.sessions)) setSessions(serverState.sessions);
      if (Array.isArray(serverState.notes)) setNotes(serverState.notes);
      if (serverState.weekdaySchedule) setWeekdaySchedule(serverState.weekdaySchedule);
      if (serverState.dayActivityLogs) setDayActivityLogs(serverState.dayActivityLogs);
      if (serverState.settings) setSettings({ ...DEFAULT_SETTINGS, ...serverState.settings });
      if (Array.isArray(serverState.coachMessages)) setCoachMessages(serverState.coachMessages);
      if (serverState.updatedAt) setLastSyncedAt(serverState.updatedAt);
    },
    [
      setExercises,
      setSessions,
      setNotes,
      setWeekdaySchedule,
      setDayActivityLogs,
      setSettings,
      setCoachMessages,
    ]
  );

  const syncAccountState = useCallback(async () => {
    if (!authUser) return;
    setIsSyncing(true);
    try {
      const { syncedAt } = await authSyncProvider.syncState(getCurrentStateSnapshot());
      setLastSyncedAt(syncedAt);
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        setAuthUser(null);
      }
    } finally {
      setIsSyncing(false);
    }
  }, [authUser, getCurrentStateSnapshot]);

  // Restore signed-in session on startup
  useEffect(() => {
    let cancelled = false;
    const loadSession = async () => {
      try {
        const data = await authSyncProvider.getSession();
        if (cancelled) return;
        if (data.user) {
          setAuthUser(data.user);
          if (data.state) {
            applyServerState(data.state);
          }
        }
      } catch {
        // Offline / server unavailable
      }
    };
    void loadSession();
    return () => {
      cancelled = true;
    };
    // Run once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced auto-sync when signed in
  useEffect(() => {
    if (!authUser) return;
    if (skipNextSyncRef.current) {
      skipNextSyncRef.current = false;
      return;
    }
    const id = window.setTimeout(() => {
      void syncAccountState();
    }, 900);
    return () => window.clearTimeout(id);
  }, [authUser, exercises, sessions, notes, weekdaySchedule, dayActivityLogs, settings, coachMessages, syncAccountState]);

  const handleAuthenticated = useCallback(
    (user: AuthUser, serverState: CadenceUserState | null, mode: 'signin' | 'signup') => {
      handleTactile('complete');
      setAuthUser(user);
      if (mode === 'signin' && serverState) {
        applyServerState(serverState);
      } else if (serverState?.updatedAt) {
        setLastSyncedAt(serverState.updatedAt);
      }
      setXpToast({
        title: mode === 'signup' ? `Welcome, ${user.name}!` : `Signed in as ${user.name}`,
        subtitle:
          mode === 'signup'
            ? 'Account created & progress saved'
            : serverState
              ? 'Loaded your saved workouts & XP'
              : 'Account connected',
      });
    },
    [applyServerState, handleTactile]
  );

  const handleSignedOut = useCallback(() => {
    handleTactile('tap');
    setAuthUser(null);
    setLastSyncedAt(null);
    setXpToast({
      title: 'Signed Out',
      subtitle: 'Local mode active on this device',
    });
  }, [handleTactile]);

  const handleToggleSet = (exerciseId: string, dateKey: string, setIndex: number) => {
    const targetEx = exercises.find((e) => e.id === exerciseId);
    const currentCount = targetEx ? (targetEx.completedSetsByDate[dateKey] ?? []).length : 0;
    const exists = targetEx ? (targetEx.completedSetsByDate[dateKey] ?? []).includes(setIndex) : false;

    if (targetEx && !exists) {
      const { meetsMinimum } = doesExerciseMeetMinimum(targetEx);
      const setXp = meetsMinimum
        ? XP_VALUES.qualifyingSet + (targetEx.addedWeight > 0 ? XP_VALUES.weightedSetBonus : 0)
        : XP_VALUES.practiceSet;
      const finishedAll = currentCount + 1 === targetEx.sets && meetsMinimum;
      announceEvent(
        finishedAll
          ? `${targetEx.name} workout complete! Plus ${setXp + XP_VALUES.completedExerciseWorkout} XP.`
          : `${targetEx.name} set logged. Plus ${setXp} XP.`
      );
    }

    setExercises((prev) =>
      prev.map((ex) => {
        if (ex.id !== exerciseId) return ex;
        const current = ex.completedSetsByDate[dateKey] ?? [];
        const hasSet = current.includes(setIndex);
        handleTactile(hasSet ? 'tap' : 'complete');
        const nextForDate = hasSet
          ? current.filter((idx) => idx !== setIndex)
          : [...current, setIndex].sort((a, b) => a - b);
        return {
          ...ex,
          completedSetsByDate: {
            ...ex.completedSetsByDate,
            [dateKey]: nextForDate,
          },
        };
      })
    );
  };

  const handleSaveExercise = (data: {
    name: string;
    split: CalisthenicsSplit;
    progression: string;
    sets: number;
    targetType: 'reps' | 'hold';
    targetValue: number;
    addedWeight: number;
  }) => {
    handleTactile('complete');
    if (editingExercise) {
      setExercises((prev) =>
        prev.map((ex) => (ex.id === editingExercise.id ? { ...ex, ...data } : ex))
      );
    } else {
      const next: CalisthenicsExercise = {
        id: `cal-${Date.now()}`,
        ...data,
        completedSetsByDate: {},
      };
      setExercises((prev) => [...prev, next]);
    }
    setEditingExercise(null);
  };

  const handleDeleteExercise = (id: string) => {
    handleTactile('tap');
    setExercises((prev) => prev.filter((ex) => ex.id !== id));
    setEditingExercise(null);
  };

  const handleCompleteTimedSession = useCallback(
    (label: string, durationSeconds: number, kind: TimerKind) => {
      const entry: TimedWorkoutSession = {
        id: `ts-${Date.now()}`,
        label,
        durationSeconds,
        kind,
        completedAt: new Date().toISOString(),
        dateKey: formatDateKey(new Date()),
      };
      setSessions((prev) => [entry, ...prev]);
    },
    [setSessions]
  );

  const handleTimerToggleRun = useCallback(() => {
    handleTactile('tap');
    lastBeepSecondRef.current = null;
    completedEndAtRef.current = null;
    setTimerState((prev) => {
      if (prev.running) {
        const remMs = prev.endAt
          ? Math.max(1000, prev.endAt - Date.now())
          : prev.secondsLeft * 1000;
        const remaining = Math.max(1, Math.ceil(remMs / 1000));
        return {
          ...prev,
          running: false,
          endAt: null,
          remainingMs: remMs,
          secondsLeft: remaining,
        };
      }
      const remMs =
        prev.remainingMs && prev.remainingMs > 0
          ? prev.remainingMs
          : (prev.secondsLeft > 0 ? prev.secondsLeft : prev.totalSeconds) * 1000;
      const remaining = Math.max(1, Math.ceil(remMs / 1000));
      return {
        ...prev,
        running: true,
        endAt: Date.now() + remMs,
        remainingMs: null,
        secondsLeft: remaining,
      };
    });
  }, [handleTactile, setTimerState]);

  const { isPipSupported, isPipActive, pipError, togglePip, closePip } = usePipTimer({
    kind: timerKind,
    totalSeconds: timerTotalSeconds,
    secondsLeft: timerSecondsLeft,
    isRunning: timerRunning,
    sessionLabel: timerLabel,
    endAt: timerEndAt,
  });

  const anyFloatActive = isPipActive || floatingOverlayOpen;

  const handleToggleFloat = useCallback(async () => {
    handleTactile('tap');
    if (floatingOverlayOpen) {
      setFloatingOverlayOpen(false);
      return;
    }
    if (isPipActive) {
      await togglePip();
      return;
    }
    if (isPipSupported) {
      const opened = await togglePip();
      if (opened) return;
    }
    setFloatingOverlayOpen(true);
  }, [floatingOverlayOpen, handleTactile, isPipActive, isPipSupported, togglePip]);

  const { lockScreenEnabled, toggleLockScreen, notifyTimerComplete } = useLockScreenTimer({
    kind: timerKind,
    totalSeconds: timerTotalSeconds,
    secondsLeft: timerSecondsLeft,
    isRunning: timerRunning,
    sessionLabel: timerLabel,
    endAt: timerEndAt,
    onToggleRun: handleTimerToggleRun,
  });

  // Wall-clock sync: survives iPhone screen lock, sleep, and background app switching
  useEffect(() => {
    if (!timerRunning || !timerEndAt) return;

    const syncFromWallClock = () => {
      const remaining = Math.ceil((timerEndAt - Date.now()) / 1000);
      if (remaining >= 1 && remaining <= 3 && lastBeepSecondRef.current !== remaining) {
        lastBeepSecondRef.current = remaining;
        triggerCountdownTick(remaining as 3 | 2 | 1, settings.soundEnabled);
      }

      if (remaining <= 0) {
        if (completedEndAtRef.current === timerEndAt) return;
        completedEndAtRef.current = timerEndAt;
        lastBeepSecondRef.current = null;

        if (timerKind === 'Interval' && timerIntervalConfig) {
          const { workSeconds, restSeconds, totalRounds, currentRound, phase, presetName } =
            timerIntervalConfig;

          if (phase === 'Work' && restSeconds > 0) {
            const nextEnd = Date.now() + restSeconds * 1000;
            setTimerState((prev) => ({
              ...prev,
              totalSeconds: restSeconds,
              secondsLeft: restSeconds,
              running: true,
              endAt: nextEnd,
              intervalConfig: prev.intervalConfig
                ? { ...prev.intervalConfig, phase: 'Rest' }
                : null,
            }));
            triggerIntervalCue('rest', settings.soundEnabled);
            announceEvent(`Rest ${restSeconds} seconds`);
            return;
          }

          if (currentRound < totalRounds) {
            const nextRound = currentRound + 1;
            const nextEnd = Date.now() + workSeconds * 1000;
            setTimerState((prev) => ({
              ...prev,
              totalSeconds: workSeconds,
              secondsLeft: workSeconds,
              running: true,
              endAt: nextEnd,
              intervalConfig: prev.intervalConfig
                ? { ...prev.intervalConfig, currentRound: nextRound, phase: 'Work' }
                : null,
            }));
            triggerIntervalCue('work', settings.soundEnabled);
            announceEvent(`Round ${nextRound} of ${totalRounds}`);
            return;
          }

          const labelText = timerLabel.trim() || presetName || 'Interval Circuit';
          const totalCircuitSecs = (workSeconds + restSeconds) * totalRounds;
          setTimerState((prev) => ({
            ...prev,
            totalSeconds: workSeconds,
            secondsLeft: workSeconds,
            running: false,
            endAt: null,
            intervalConfig: prev.intervalConfig
              ? { ...prev.intervalConfig, currentRound: 1, phase: 'Work' }
              : null,
          }));
          triggerIntervalCue('done', settings.soundEnabled);
          handleCompleteTimedSession(labelText, totalCircuitSecs, 'Interval');
          void notifyTimerComplete(labelText, 'Interval');
          announceEvent(`${labelText} complete. Plus ${XP_VALUES.timedIntervalSession} XP.`);
          return;
        }

        const labelText =
          timerLabel.trim() || (timerKind === 'Hold' ? 'Isometric Hold' : 'Rest Timer');

        setTimerState((prev) => ({
          ...prev,
          running: false,
          endAt: null,
          secondsLeft: prev.totalSeconds,
        }));
        handleTactile('chime');
        handleCompleteTimedSession(labelText, timerTotalSeconds, timerKind);
        void notifyTimerComplete(labelText, timerKind);
        announceEvent(`${labelText} ${timerKind} complete.`);
        return;
      }

      setTimerState((prev) =>
        prev.secondsLeft === remaining ? prev : { ...prev, secondsLeft: remaining }
      );
    };

    syncFromWallClock();
    const interval = window.setInterval(syncFromWallClock, 250);
    window.addEventListener('visibilitychange', syncFromWallClock);
    window.addEventListener('pageshow', syncFromWallClock);
    window.addEventListener('focus', syncFromWallClock);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('visibilitychange', syncFromWallClock);
      window.removeEventListener('pageshow', syncFromWallClock);
      window.removeEventListener('focus', syncFromWallClock);
    };
  }, [
    timerRunning,
    timerEndAt,
    timerLabel,
    timerKind,
    timerTotalSeconds,
    timerIntervalConfig,
    settings.soundEnabled,
    setTimerState,
    handleTactile,
    handleCompleteTimedSession,
    notifyTimerComplete,
    announceEvent,
  ]);

  // Keep browser tab title synced with live countdown
  useEffect(() => {
    if (!timerRunning) {
      document.title = 'Cadence — iPhone 14 Calisthenics';
      return;
    }
    const mins = Math.floor(timerSecondsLeft / 60);
    const secs = timerSecondsLeft % 60;
    const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    document.title = `${formatted} · ${timerLabel || timerKind} — Cadence`;
  }, [timerRunning, timerSecondsLeft, timerLabel, timerKind]);

  const handleQuickStartTimer = (label: string, seconds: number, kind: 'Rest' | 'Hold') => {
    handleTactile('tap');
    completedEndAtRef.current = null;
    lastBeepSecondRef.current = null;
    setTimerState({
      kind,
      totalSeconds: seconds,
      secondsLeft: seconds,
      running: true,
      endAt: Date.now() + seconds * 1000,
      label,
      intervalConfig: null,
    });
    if (window.innerWidth < 1280) {
      setActiveTab('timer');
    }
  };

  const handleTimerSwitchMode = (nextKind: TimerKind) => {
    handleTactile('tap');
    lastBeepSecondRef.current = null;
    completedEndAtRef.current = null;
    if (nextKind === 'Interval') {
      const def = INTERVAL_PRESETS[0];
      setTimerState({
        kind: 'Interval',
        totalSeconds: def.workSeconds,
        secondsLeft: def.workSeconds,
        running: false,
        endAt: null,
        label: def.presetName,
        intervalConfig: {
          presetId: def.id,
          presetName: def.presetName,
          workSeconds: def.workSeconds,
          restSeconds: def.restSeconds,
          totalRounds: def.totalRounds,
          currentRound: 1,
          phase: 'Work',
        },
      });
      return;
    }
    const nextSeconds = nextKind === 'Hold' ? 20 : settings.defaultRestSeconds;
    setTimerState({
      kind: nextKind,
      totalSeconds: nextSeconds,
      secondsLeft: nextSeconds,
      running: false,
      endAt: null,
      label: nextKind === 'Hold' ? 'L-Sit / Front Lever Hold' : 'Between-set rest',
      intervalConfig: null,
    });
  };

  const handleSelectIntervalPreset = (preset: IntervalPreset) => {
    handleTactile('tap');
    lastBeepSecondRef.current = null;
    completedEndAtRef.current = null;
    setTimerState({
      kind: 'Interval',
      totalSeconds: preset.workSeconds,
      secondsLeft: preset.workSeconds,
      running: false,
      endAt: null,
      label: preset.presetName,
      intervalConfig: {
        presetId: preset.id,
        presetName: preset.presetName,
        workSeconds: preset.workSeconds,
        restSeconds: preset.restSeconds,
        totalRounds: preset.totalRounds,
        currentRound: 1,
        phase: 'Work',
      },
    });
  };

  const handleTimerSelectPreset = (secs: number) => {
    handleTactile('tap');
    lastBeepSecondRef.current = null;
    setTimerState((prev) => ({
      ...prev,
      totalSeconds: secs,
      secondsLeft: secs,
      running: false,
      endAt: null,
    }));
  };

  const handleTimerSetDuration = useCallback(
    (secs: number) => {
      const clamped = Math.max(1, Math.min(3599, Math.round(secs)));
      lastBeepSecondRef.current = null;
      setTimerState((prev) => ({
        ...prev,
        totalSeconds: clamped,
        secondsLeft: clamped,
        remainingMs: null,
        running: false,
        endAt: null,
      }));
    },
    [setTimerState]
  );

  const handleTimerAdjustSeconds = (delta: number) => {
    handleTactile('tap');
    lastBeepSecondRef.current = null;
    setTimerState((prev) => {
      if (prev.running && prev.endAt) {
        const currentRem = Math.max(1, Math.ceil((prev.endAt - Date.now()) / 1000));
        const nextRem = Math.max(5, currentRem + delta);
        return {
          ...prev,
          secondsLeft: nextRem,
          remainingMs: null,
          endAt: Date.now() + nextRem * 1000,
          totalSeconds: Math.max(prev.totalSeconds, nextRem),
        };
      }
      const next = Math.max(5, prev.secondsLeft + delta);
      return {
        ...prev,
        secondsLeft: next,
        remainingMs: null,
        totalSeconds: next > prev.totalSeconds ? next : prev.totalSeconds,
      };
    });
  };

  const handleTimerReset = () => {
    handleTactile('tap');
    lastBeepSecondRef.current = null;
    completedEndAtRef.current = null;
    setTimerState((prev) => {
      if (prev.kind === 'Interval' && prev.intervalConfig) {
        return {
          ...prev,
          running: false,
          endAt: null,
          remainingMs: null,
          totalSeconds: prev.intervalConfig.workSeconds,
          secondsLeft: prev.intervalConfig.workSeconds,
          intervalConfig: {
            ...prev.intervalConfig,
            currentRound: 1,
            phase: 'Work',
          },
        };
      }
      return {
        ...prev,
        running: false,
        endAt: null,
        remainingMs: null,
        secondsLeft: prev.totalSeconds,
      };
    });
  };

  const handleTimerLogNow = () => {
    handleTactile('complete');
    lastBeepSecondRef.current = null;
    const elapsed =
      timerKind === 'Interval' && timerIntervalConfig
        ? (timerIntervalConfig.workSeconds + timerIntervalConfig.restSeconds) *
          timerIntervalConfig.totalRounds
        : Math.max(5, timerTotalSeconds - timerSecondsLeft || timerTotalSeconds);
    handleCompleteTimedSession(
      timerLabel.trim() ||
        (timerKind === 'Hold'
          ? 'Isometric Hold'
          : timerKind === 'Interval'
            ? 'Interval Circuit'
            : 'Rest Timer'),
      elapsed,
      timerKind
    );
    handleTimerReset();
  };

  const handleSaveNote = (data: {
    title: string;
    body: string;
    split: CalisthenicsSplit;
    pinned: boolean;
  }) => {
    handleTactile('complete');
    const now = new Date().toISOString();
    if (editingNote) {
      setNotes((prev) =>
        prev.map((n) => (n.id === editingNote.id ? { ...n, ...data, updatedAt: now } : n))
      );
    } else {
      const next: WorkoutNote = {
        id: `wn-${Date.now()}`,
        ...data,
        dateKey: selectedDateKey,
        updatedAt: now,
      };
      setNotes((prev) => [next, ...prev]);
    }
    setEditingNote(null);
  };

  const handleDeleteNote = (id: string) => {
    handleTactile('tap');
    setNotes((prev) => prev.filter((n) => n.id !== id));
    setEditingNote(null);
  };

  const handleTogglePinNote = (id: string) => {
    handleTactile('tap');
    setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, pinned: !n.pinned } : n)));
  };

  const handleUpdateSettings = (patch: Partial<AppSettings>) => {
    handleTactile('tap');
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const handleSaveDayFocus = (weekdayNumber: WeekdayNumber, entry: WeekdayScheduleEntry) => {
    handleTactile('complete');
    setWeekdaySchedule((prev) => ({
      ...prev,
      [weekdayNumber]: entry,
    }));
  };

  const handleSaveDayActivity = (log: DayActivityLog) => {
    handleTactile(log.completed ? 'complete' : 'tap');
    setDayActivityLogs((prev) => ({
      ...prev,
      [log.dateKey]: log,
    }));
  };

  const handleExportData = () => {
    handleTactile('complete');
    const payload = {
      exportedAt: new Date().toISOString(),
      exercises,
      sessions,
      notes,
      weekdaySchedule,
      dayActivityLogs,
      settings,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `cadence-calisthenics-${todayKey}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleResetDemoData = () => {
    handleTactile('tap');
    setExercises(INITIAL_EXERCISES);
    setSessions(INITIAL_TIMED_SESSIONS);
    setNotes(INITIAL_WORKOUT_NOTES);
    setWeekdaySchedule(DEFAULT_WEEKDAY_SCHEDULE);
    setDayActivityLogs({});
    setSettings(DEFAULT_SETTINGS);
  };

  const handleResetEverything = useCallback(async () => {
    handleTactile('tap');
    skipNextSyncRef.current = true;
    completedEndAtRef.current = null;
    lastBeepSecondRef.current = null;
    prevAthleteLevelRef.current = 1;
    prevAthleteRankIdRef.current = 'novice';

    const cleanExercises: CalisthenicsExercise[] = INITIAL_EXERCISES.map((ex) => {
      const { ladder } = resolveExerciseProgression(ex);
      return {
        ...ex,
        level: 1,
        highestLevel: 1,
        levelLadder: ladder,
        progression: ladder[0] ?? ex.progression,
        addedWeight: 0,
        completedSetsByDate: {},
      };
    });

    setExercises(cleanExercises);
    setSessions([]);
    setNotes([]);
    setWeekdaySchedule(DEFAULT_WEEKDAY_SCHEDULE);
    setDayActivityLogs({});
    setSettings(DEFAULT_SETTINGS);
    setCoachMessages([]);
    setSelectedDateKey(formatDateKey(new Date()));
    setTimerState({
      kind: 'Rest',
      totalSeconds: DEFAULT_SETTINGS.defaultRestSeconds,
      secondsLeft: DEFAULT_SETTINGS.defaultRestSeconds,
      remainingMs: null,
      running: false,
      endAt: null,
      label: 'Between-set rest',
      intervalConfig: null,
    });

    setScreenSaverOpen(false);
    setFloatingOverlayOpen(false);
    setExerciseSheetOpen(false);
    setEditingExercise(null);
    setNoteSheetOpen(false);
    setEditingNote(null);
    setDayFocusSheetTarget(null);
    setAccountSheetOpen(false);
    await closePip();

    if (authUser) {
      setIsSyncing(true);
      try {
        const { syncedAt } = await authSyncProvider.syncState({
          exercises: cleanExercises,
          sessions: [],
          notes: [],
          weekdaySchedule: DEFAULT_WEEKDAY_SCHEDULE,
          dayActivityLogs: {},
          settings: DEFAULT_SETTINGS,
          coachMessages: [],
        });
        setLastSyncedAt(syncedAt);
      } catch {
        // Keep local reset even if offline sync fails
      } finally {
        setIsSyncing(false);
      }
    }

    setXpToast({
      title: 'Everything Reset',
      subtitle: authUser
        ? `Fresh start · Lv. 1 Novice · Account kept (${authUser.name})`
        : 'Fresh start · Lv. 1 Novice · 0 XP',
    });
    announceEvent('Everything has been reset while keeping your account signed in.');
  }, [
    announceEvent,
    authUser,
    closePip,
    handleTactile,
    setCoachMessages,
    setDayActivityLogs,
    setExercises,
    setNotes,
    setSessions,
    setSettings,
    setTimerState,
    setWeekdaySchedule,
  ]);

  const handleResetLevelUp = useCallback(() => {
    handleTactile('tap');
    setExercises((prev) =>
      prev.map((ex) => {
        const { ladder } = resolveExerciseProgression(ex);
        return {
          ...ex,
          level: 1,
          highestLevel: 1,
          levelLadder: ladder,
          progression: ladder[0] ?? ex.progression,
          completedSetsByDate: {},
        };
      })
    );
    setSessions([]);
    setDayActivityLogs({});
    setXpToast({
      title: 'Level Up Reset',
      subtitle: 'All skills reset to Lv. 1 · Rank Novice',
    });
    announceEvent('Level up progress reset to Level 1 Novice.');
  }, [announceEvent, handleTactile, setDayActivityLogs, setExercises, setSessions]);

  const handleSetExerciseLevel = useCallback(
    (exerciseId: string, nextLevel: number) => {
      const targetEx = exercises.find((e) => e.id === exerciseId);
      if (targetEx) {
        const { ladder, maxLevel, level } = resolveExerciseProgression(targetEx);
        const clamped = Math.min(maxLevel, Math.max(1, nextLevel));
        const prevHighest = Math.max(level, targetEx.highestLevel ?? level);
        const earnedNewStage = clamped > prevHighest;
        handleTactile(clamped > level ? 'complete' : 'tap');
        if (earnedNewStage) {
          const rewardXp = getLevelUpRewardXp(level);
          const nextName = ladder[clamped - 1] ?? targetEx.progression;
          setXpToast({
            title: `Level Up: ${nextName}`,
            subtitle: `${targetEx.name} · +${rewardXp} XP`,
          });
          announceEvent(
            `Leveled up ${targetEx.name} to ${nextName}. Plus ${rewardXp} XP.`
          );
        }
      }

      setExercises((prev) =>
        prev.map((ex) => {
          if (ex.id !== exerciseId) return ex;
          const { ladder, maxLevel, level } = resolveExerciseProgression(ex);
          const clamped = Math.min(maxLevel, Math.max(1, nextLevel));
          const prevHighest = Math.max(level, ex.highestLevel ?? level);
          return {
            ...ex,
            level: clamped,
            highestLevel: Math.max(prevHighest, clamped),
            levelLadder: ladder,
            progression: ladder[clamped - 1] ?? ex.progression,
          };
        })
      );
    },
    [announceEvent, exercises, handleTactile, setExercises]
  );

  const handleBoostTarget = useCallback(
    (exerciseId: string) => {
      handleTactile('complete');
      setExercises((prev) =>
        prev.map((ex) => {
          if (ex.id !== exerciseId) return ex;
          const bump = ex.targetType === 'hold' ? 5 : 2;
          return { ...ex, targetValue: ex.targetValue + bump };
        })
      );
    },
    [handleTactile, setExercises]
  );

  const handleApplyAiAdaptation = useCallback(
    (exerciseId: string, adaptation: AiDifficultyAdaptation) => {
      handleTactile('complete');
      const targetEx = exercises.find((e) => e.id === exerciseId);
      if (targetEx) {
        const { level } = resolveExerciseProgression(targetEx);
        const dirText =
          adaptation.direction === 'harder'
            ? 'Harder'
            : adaptation.direction === 'easier'
              ? 'Easier'
              : 'Calibrated';
        const rx = `${adaptation.newSets}×${adaptation.newTargetValue}${
          adaptation.newTargetType === 'hold' ? 's' : 'r'
        }`;
        const prevHighest = Math.max(level, targetEx.highestLevel ?? level);
        const bonusNote =
          adaptation.newLevel > prevHighest ? ` · +${getLevelUpRewardXp(level)} XP` : '';
        setXpToast({
          title: `AI ${dirText}: ${adaptation.newProgression}`,
          subtitle: `${rx}${bonusNote}`,
        });
        announceEvent(
          `Adjusted ${targetEx.name} to ${adaptation.newProgression}, ${adaptation.newSets} sets of ${adaptation.newTargetValue}.`
        );
      }

      setExercises((prev) =>
        prev.map((ex) => {
          if (ex.id !== exerciseId) return ex;
          const { ladder, maxLevel, level } = resolveExerciseProgression(ex);
          const nextLevel = Math.min(maxLevel, Math.max(1, adaptation.newLevel));
          const updatedLadder = [...ladder];
          updatedLadder[nextLevel - 1] = adaptation.newProgression;
          const prevHighest = Math.max(level, ex.highestLevel ?? level);
          return {
            ...ex,
            name: adaptation.newName || ex.name,
            progression: adaptation.newProgression,
            level: nextLevel,
            highestLevel: Math.max(prevHighest, nextLevel),
            levelLadder: updatedLadder,
            sets: adaptation.newSets,
            targetType: adaptation.newTargetType,
            targetValue: adaptation.newTargetValue,
            addedWeight: adaptation.newAddedWeight,
          };
        })
      );
    },
    [announceEvent, exercises, handleTactile, setExercises]
  );

  const handleRestoreExerciseSnapshot = useCallback(
    (snapshot: CalisthenicsExercise) => {
      handleTactile('tap');
      setExercises((prev) => prev.map((ex) => (ex.id === snapshot.id ? snapshot : ex)));
    },
    [handleTactile, setExercises]
  );

  const handleUpdateExerciseLadder = useCallback(
    (exerciseId: string, nextLadder: string[]) => {
      handleTactile('complete');
      setExercises((prev) =>
        prev.map((ex) => {
          if (ex.id !== exerciseId) return ex;
          const currentLevel = Math.min(nextLadder.length, Math.max(1, ex.level ?? 1));
          const highestLevel = Math.min(
            nextLadder.length,
            Math.max(currentLevel, ex.highestLevel ?? currentLevel)
          );
          return {
            ...ex,
            level: currentLevel,
            highestLevel,
            levelLadder: nextLadder,
            progression: nextLadder[currentLevel - 1] ?? ex.progression,
          };
        })
      );
      setXpToast({
        title: 'Progression Ladder Saved',
        subtitle: `${nextLadder.length} custom stages updated`,
      });
    },
    [handleTactile, setExercises]
  );

  const handleApplyCoachActions = useCallback(
    (actions: CoachAction[]) => {
      const now = new Date().toISOString();
      const findMatchIndex = <T extends { id: string }>(
        list: T[],
        getLabel: (item: T) => string,
        id?: string,
        matchText?: string
      ): number => {
        if (id) {
          const byId = list.findIndex((item) => item.id === id);
          if (byId !== -1) return byId;
        }
        const q = matchText?.trim().toLowerCase();
        if (!q) return -1;
        const exact = list.findIndex((item) => getLabel(item).toLowerCase() === q);
        if (exact !== -1) return exact;
        return list.findIndex((item) => getLabel(item).toLowerCase().includes(q));
      };

      for (const action of actions) {
        if (action.type === 'add_exercise') {
          const next: CalisthenicsExercise = {
            id: `cal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            ...action.exercise,
            completedSetsByDate: {},
          };
          setExercises((prev) => [...prev, next]);
        } else if (action.type === 'update_exercise') {
          setExercises((prev) => {
            const idx = findMatchIndex(prev, (ex) => ex.name, action.id, action.matchName);
            if (idx === -1) return prev;
            return prev.map((ex, i) => (i === idx ? { ...ex, ...action.patch } : ex));
          });
        } else if (action.type === 'remove_exercise') {
          setExercises((prev) => {
            const idx = findMatchIndex(prev, (ex) => ex.name, action.id, action.matchName);
            if (idx === -1) return prev;
            return prev.filter((_, i) => i !== idx);
          });
        } else if (action.type === 'replace_workout_plan') {
          const nextPlan: CalisthenicsExercise[] = action.exercises.map((ex, idx) => ({
            id: `cal-${Date.now()}-${idx}`,
            ...ex,
            completedSetsByDate: {},
          }));
          setExercises(nextPlan);
        } else if (action.type === 'configure_timer') {
          const autoStart = Boolean(action.autoStart);
          completedEndAtRef.current = null;
          setTimerState({
            kind: action.mode,
            totalSeconds: action.seconds,
            secondsLeft: action.seconds,
            running: autoStart,
            endAt: autoStart ? Date.now() + action.seconds * 1000 : null,
            label: action.label,
          });
          if (action.saveAsDefaultRest && action.mode === 'Rest') {
            const clampedDefault = Math.min(300, Math.max(30, action.seconds));
            setSettings((prev) => ({ ...prev, defaultRestSeconds: clampedDefault }));
          }
        } else if (action.type === 'add_skill_cue') {
          const nextCue: WorkoutNote = {
            id: `wn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            ...action.cue,
            dateKey: selectedDateKey,
            updatedAt: now,
          };
          setNotes((prev) => [nextCue, ...prev]);
        } else if (action.type === 'update_skill_cue') {
          setNotes((prev) => {
            const idx = findMatchIndex(prev, (n) => n.title, action.id, action.matchTitle);
            if (idx === -1) return prev;
            return prev.map((n, i) => (i === idx ? { ...n, ...action.patch, updatedAt: now } : n));
          });
        } else if (action.type === 'remove_skill_cue') {
          setNotes((prev) => {
            const idx = findMatchIndex(prev, (n) => n.title, action.id, action.matchTitle);
            if (idx === -1) return prev;
            return prev.filter((_, i) => i !== idx);
          });
        } else if (action.type === 'level_up_exercise') {
          const delta = action.direction === 'down' ? -1 : 1;
          setExercises((prev) => {
            const idx = findMatchIndex(prev, (ex) => ex.name, action.id, action.matchName);
            if (idx === -1) return prev;
            return prev.map((ex, i) => {
              if (i !== idx) return ex;
              const { ladder, level, maxLevel } = resolveExerciseProgression(ex);
              const nextLevel = Math.min(maxLevel, Math.max(1, level + delta));
              return {
                ...ex,
                level: nextLevel,
                levelLadder: ladder,
                progression: ladder[nextLevel - 1] ?? ex.progression,
              };
            });
          });
        } else if (action.type === 'set_day_focus') {
          setWeekdaySchedule((prev) => ({
            ...prev,
            [action.weekday]: {
              focus: action.focus,
              ...(action.activityLabel ? { activityLabel: action.activityLabel } : {}),
            },
          }));
        }
      }
    },
    [selectedDateKey, setExercises, setNotes, setSettings, setTimerState, setWeekdaySchedule]
  );

  const timerMins = Math.floor(timerSecondsLeft / 60);
  const timerSecs = timerSecondsLeft % 60;
  const formattedLiveTabTime = `${String(timerMins).padStart(2, '0')}:${String(timerSecs).padStart(2, '0')}`;

  const mobileNavItems: { id: AppTab; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'workouts', label: 'Train', Icon: Dumbbell },
    { id: 'timer', label: 'Timer', Icon: Timer },
    { id: 'levelup', label: 'Level Up', Icon: TrendingUp },
    { id: 'history', label: 'Skills', Icon: History },
    { id: 'coach', label: 'Coach', Icon: MessageSquareText },
  ];

  const desktopNavItems: { id: AppTab; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
    ...mobileNavItems,
    { id: 'iphone', label: 'iPhone Setup', Icon: Smartphone },
  ];

  return (
    <div
      className={`min-h-dvh bg-[#F5F6F8] dark:bg-[#0B0D12] text-slate-900 dark:text-slate-100 flex flex-col ${
        isForcedIphoneMode
          ? `${iphoneFrameDimensionClass} w-full mx-auto lg:min-h-0 lg:max-h-[94dvh] lg:my-4 lg:rounded-[52px] lg:border-[6px] lg:border-slate-900 dark:lg:border-slate-800 lg:shadow-2xl lg:overflow-hidden lg:relative`
          : 'lg:flex-row'
      }`}
    >
      {/* Desktop Sidebar Rail */}
      <aside
        className={
          isForcedIphoneMode
            ? 'hidden'
            : 'hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white dark:bg-[#151922] border-r border-slate-200/80 dark:border-slate-800/80 px-4 py-6'
        }
      >
        <div className="flex items-center justify-between gap-2 px-2 mb-6">
          <div className="flex items-center gap-3 min-w-0">
            <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="Cadence Icon" className="w-9 h-9 rounded-xl shadow-sm shrink-0" />
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              Cadence
            </span>
          </div>
          <OnlineStatusBadge />
        </div>

        <p className="px-3.5 pb-3 text-xs font-medium text-slate-500 dark:text-slate-400">
          Today is {todayWeekday}
        </p>

        <nav className="flex-1 space-y-1" aria-label="Primary navigation">
          {desktopNavItems.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  handleTactile('tap');
                  setActiveTab(id);
                }}
                className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#007AFF]/10 dark:bg-[#0A84FF]/15 text-[#007AFF] dark:text-[#0A84FF]'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1D2330] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="flex-1 text-left">{label}</span>
                {id === 'timer' && timerRunning && (
                  <span className="font-mono text-xs font-semibold tabular-nums text-[#007AFF] dark:text-[#0A84FF]">
                    {formattedLiveTabTime}
                  </span>
                )}
                {id === 'levelup' && (
                  <span className="font-mono text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                    Lv.{athleteProgress.athleteLevel}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="pt-4 border-t border-slate-100 dark:border-slate-800/80 space-y-2.5">
          <button
            type="button"
            onClick={() => {
              handleTactile('tap');
              setAccountSheetOpen(true);
            }}
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#007AFF]/10 dark:bg-[#0A84FF]/15 text-[#007AFF] dark:text-[#0A84FF] text-xs font-semibold flex items-center justify-between hover:bg-[#007AFF]/15 transition-colors"
          >
            <span className="truncate">{authUser ? authUser.name : 'Sign In / Sync'}</span>
            {authUser ? <UserCheck className="w-4 h-4 shrink-0" /> : <LogIn className="w-4 h-4 shrink-0" />}
          </button>

          <PWAInstallButton onOpenSetupTab={() => setActiveTab('iphone')} />

          <button
            type="button"
            onClick={() =>
              handleUpdateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
            }
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#1D2330] text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center justify-between hover:bg-slate-200 dark:hover:bg-[#262E3F] transition-colors"
          >
            <span>{settings.theme === 'dark' ? 'Dark Appearance' : 'Light Appearance'}</span>
            {settings.theme === 'dark' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>
        </div>
      </aside>

      {/* iPhone 14 / 14 Pro Compact Sticky Top App Bar */}
      <header
        className={`${
          isForcedIphoneMode ? 'lg:static lg:shrink-0' : 'lg:hidden'
        } sticky top-0 z-30 pt-safe bg-[#F5F6F8]/90 dark:bg-[#0B0D12]/90 backdrop-blur-md border-b border-slate-200/70 dark:border-slate-800/70`}
      >
        {isForcedIphoneMode && (
          <div className="hidden lg:flex items-center justify-between px-5 pt-2.5 pb-1">
            <span className="text-[11px] font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
              {iphoneScreenMode === 'iphone14pro'
                ? '393×852'
                : iphoneScreenMode === 'iphone14promax'
                  ? '430×932'
                  : '390×844'}
            </span>
            {hasDynamicIsland ? (
              <div
                aria-hidden="true"
                className="w-[114px] h-[28px] rounded-full bg-black border border-slate-800/80 shadow-inner flex items-center justify-end pr-2.5"
              >
                <span className="w-2.5 h-2.5 rounded-full bg-slate-900 ring-1 ring-slate-700/60" />
              </div>
            ) : (
              <div
                aria-hidden="true"
                className="w-[108px] h-[22px] rounded-b-2xl bg-black border-x border-b border-slate-800/80"
              />
            )}
            <button
              type="button"
              onClick={() => handleUpdateSettings({ iphoneScreenMode: 'auto' })}
              className="px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-800 text-[10px] font-mono text-slate-700 dark:text-slate-200 font-semibold hover:opacity-80"
            >
              Exit
            </button>
          </div>
        )}
        <div className="h-[52px] px-3 sm:px-4 flex items-center justify-between gap-1 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="w-7 h-7 rounded-lg shrink-0" />
            <span className="font-display text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-white truncate">
              Cadence
            </span>
          </div>

          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
            <span className="sm:hidden">{todayWeekdayShort}</span>
            <span className="hidden sm:inline">{todayWeekday}</span>
          </span>

          <div className="flex items-center gap-0.5 shrink-0">
            <PWAInstallButton compact onOpenSetupTab={() => setActiveTab('iphone')} />
            <button
              type="button"
              onClick={() => {
                handleTactile('tap');
                setAccountSheetOpen(true);
              }}
              aria-label={authUser ? `Account: ${authUser.name}` : 'Sign in or create account'}
              className={`min-w-[38px] sm:min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl transition-colors ${
                authUser
                  ? 'text-[#007AFF] dark:text-[#0A84FF]'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
              }`}
            >
              {authUser ? <UserCheck className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                handleTactile('tap');
                setActiveTab('iphone');
              }}
              aria-label="iPhone 14 Pro setup and preferences"
              className={`min-w-[38px] sm:min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl transition-colors ${
                activeTab === 'iphone'
                  ? 'text-[#007AFF] dark:text-[#0A84FF] bg-[#007AFF]/10 dark:bg-[#0A84FF]/15'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
              }`}
            >
              <Smartphone className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                handleUpdateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
              }
              aria-label={settings.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="min-w-[38px] sm:min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/60 transition-colors"
            >
              {settings.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Live Countdown Strip while browsing other tabs or paused mid-countdown */}
      {(timerRunning || timerSecondsLeft < timerTotalSeconds) && (
        <div
          className={`sticky top-[calc(52px+env(safe-area-inset-top,0px))] ${
            isForcedIphoneMode ? 'lg:static lg:shrink-0' : 'lg:top-0 lg:pl-64'
          } z-20 bg-[#007AFF]/10 dark:bg-[#0A84FF]/15 backdrop-blur-md border-b border-[#007AFF]/20 dark:border-[#0A84FF]/25 ${
            activeTab === 'timer'
              ? 'hidden'
              : activeTab === 'workouts' && !isForcedIphoneMode
                ? 'xl:hidden'
                : ''
          }`}
        >
          <div className="max-w-5xl mx-auto px-3 sm:px-6 lg:px-10 h-12 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                handleTactile('tap');
                setActiveTab('timer');
              }}
              className="min-w-0 min-h-[44px] flex-1 flex items-center gap-2 text-left"
            >
              <Timer className="w-4 h-4 text-[#007AFF] dark:text-[#0A84FF] shrink-0" />
              <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white shrink-0">
                {formattedLiveTabTime}
              </span>
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
                {timerLabel || timerKind}
                {timerRunning && timerEndAt
                  ? ` · Ends ${new Date(timerEndAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}`
                  : ' · Paused'}
              </span>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void handleToggleFloat()}
                className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  anyFloatActive
                    ? 'bg-[#007AFF] dark:bg-[#0A84FF] text-white'
                    : 'bg-white/90 dark:bg-[#151922] text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700'
                }`}
              >
                <PictureInPicture2 className="w-3.5 h-3.5 shrink-0" />
                <span>{anyFloatActive ? 'Floating' : 'Float'}</span>
              </button>

              <button
                type="button"
                onClick={handleTimerToggleRun}
                aria-label={timerRunning ? 'Pause timer' : 'Resume timer'}
                className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl bg-white/90 dark:bg-[#151922] text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700 inline-flex items-center justify-center gap-1 text-xs font-semibold transition-colors"
              >
                {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{timerRunning ? 'Pause' : 'Resume'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className={`flex-1 ${isForcedIphoneMode ? 'lg:overflow-y-auto no-scrollbar' : 'lg:pl-64'}`}>
        <div
          className={`mx-auto pt-4 ${
            isForcedIphoneMode
              ? 'px-3.5 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] lg:pb-6'
              : 'max-w-5xl px-3.5 sm:px-6 lg:px-10 lg:pt-10 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] lg:pb-12'
          }`}
        >
          {activeTab === 'workouts' && (
            <div className={isForcedIphoneMode ? '' : 'grid grid-cols-1 xl:grid-cols-12 gap-8 items-start'}>
              <div className={isForcedIphoneMode ? '' : 'xl:col-span-7'}>
                <WorkoutsView
                  selectedDateKey={selectedDateKey}
                  onSelectDateKey={(k) => {
                    handleTactile('tap');
                    setSelectedDateKey(k);
                  }}
                  exercises={exercises}
                  weekdaySchedule={weekdaySchedule}
                  dayActivityLogs={dayActivityLogs}
                  weightUnit={settings.weightUnit}
                  dailySetGoal={settings.dailySetGoal}
                  defaultRestSeconds={settings.defaultRestSeconds}
                  athleteProgress={athleteProgress}
                  onToggleSet={handleToggleSet}
                  onOpenNewExercise={() => {
                    handleTactile('tap');
                    setEditingExercise(null);
                    setExerciseSheetOpen(true);
                  }}
                  onEditExercise={(ex) => {
                    handleTactile('tap');
                    setEditingExercise(ex);
                    setExerciseSheetOpen(true);
                  }}
                  onQuickStartTimer={handleQuickStartTimer}
                  onOpenChangeDayFocus={(day) => {
                    handleTactile('tap');
                    setDayFocusSheetTarget(day);
                  }}
                  onSaveDayActivity={handleSaveDayActivity}
                />
              </div>

              {!isForcedIphoneMode && (
                <div className="hidden xl:block xl:col-span-5">
                <TimerView
                  todayKey={todayKey}
                  kind={timerKind}
                  totalSeconds={timerTotalSeconds}
                  secondsLeft={timerSecondsLeft}
                  isRunning={timerRunning}
                  sessionLabel={timerLabel}
                  endAt={timerEndAt}
                  intervalConfig={timerIntervalConfig}
                  soundEnabled={settings.soundEnabled}
                  sessions={sessions}
                  isPipSupported={true}
                  isPipActive={anyFloatActive}
                  pipError={pipError}
                  lockScreenEnabled={lockScreenEnabled}
                  onSwitchMode={handleTimerSwitchMode}
                  onSelectPreset={handleTimerSelectPreset}
                  onSelectIntervalPreset={handleSelectIntervalPreset}
                  onSetDuration={handleTimerSetDuration}
                  onAdjustSeconds={handleTimerAdjustSeconds}
                  onLabelChange={setTimerLabel}
                  onToggleRun={handleTimerToggleRun}
                  onReset={handleTimerReset}
                  onLogNow={handleTimerLogNow}
                  onToggleSound={() =>
                    handleUpdateSettings({ soundEnabled: !settings.soundEnabled })
                  }
                  onTogglePip={() => void handleToggleFloat()}
                  onOpenScreenSaver={() => {
                    handleTactile('tap');
                    setScreenSaverOpen(true);
                  }}
                  onToggleLockScreen={() => void toggleLockScreen()}
                />
                </div>
              )}
            </div>
          )}

          {activeTab === 'timer' && (
            <div className="max-w-xl mx-auto lg:mx-0">
              <TimerView
                todayKey={todayKey}
                kind={timerKind}
                totalSeconds={timerTotalSeconds}
                secondsLeft={timerSecondsLeft}
                isRunning={timerRunning}
                sessionLabel={timerLabel}
                endAt={timerEndAt}
                intervalConfig={timerIntervalConfig}
                soundEnabled={settings.soundEnabled}
                sessions={sessions}
                isPipSupported={isPipSupported || true}
                isPipActive={anyFloatActive}
                pipError={pipError}
                lockScreenEnabled={lockScreenEnabled}
                onSwitchMode={handleTimerSwitchMode}
                onSelectPreset={handleTimerSelectPreset}
                onSelectIntervalPreset={handleSelectIntervalPreset}
                onSetDuration={handleTimerSetDuration}
                onAdjustSeconds={handleTimerAdjustSeconds}
                onLabelChange={setTimerLabel}
                onToggleRun={handleTimerToggleRun}
                onReset={handleTimerReset}
                onLogNow={handleTimerLogNow}
                onToggleSound={() =>
                  handleUpdateSettings({ soundEnabled: !settings.soundEnabled })
                }
                onTogglePip={() => void handleToggleFloat()}
                onOpenScreenSaver={() => {
                  handleTactile('tap');
                  setScreenSaverOpen(true);
                }}
                onToggleLockScreen={() => void toggleLockScreen()}
              />
            </div>
          )}

          {activeTab === 'levelup' && (
            <div className="max-w-2xl mx-auto lg:mx-0">
              <LevelUpView
                exercises={exercises}
                weightUnit={settings.weightUnit}
                athleteProgress={athleteProgress}
                onSetExerciseLevel={handleSetExerciseLevel}
                onBoostTarget={handleBoostTarget}
                onApplyAiAdaptation={handleApplyAiAdaptation}
                onRestoreExerciseSnapshot={handleRestoreExerciseSnapshot}
                onUpdateExerciseLadder={handleUpdateExerciseLadder}
                onResetLevelUp={handleResetLevelUp}
              />
            </div>
          )}

          {activeTab === 'history' && (
            <div className="max-w-2xl mx-auto lg:mx-0">
              <HistoryView
                exercises={exercises}
                sessions={sessions}
                notes={notes}
                dayActivityLogs={dayActivityLogs}
                dailySetGoal={settings.dailySetGoal}
                onOpenNewNote={() => {
                  handleTactile('tap');
                  setEditingNote(null);
                  setNoteSheetOpen(true);
                }}
                onEditNote={(note) => {
                  handleTactile('tap');
                  setEditingNote(note);
                  setNoteSheetOpen(true);
                }}
                onTogglePin={handleTogglePinNote}
              />
            </div>
          )}

          {activeTab === 'coach' && (
            <div className="max-w-2xl mx-auto lg:mx-0">
              <CoachView
                exercises={exercises}
                notes={notes}
                weekdaySchedule={weekdaySchedule}
                dayActivityLogs={dayActivityLogs}
                weightUnit={settings.weightUnit}
                defaultRestSeconds={settings.defaultRestSeconds}
                messages={coachMessages}
                onUpdateMessages={setCoachMessages}
                onApplyActions={handleApplyCoachActions}
                onTactile={handleTactile}
              />
            </div>
          )}

          {activeTab === 'iphone' && (
            <div className="max-w-2xl mx-auto lg:mx-0">
              <IOSSetupView
                settings={settings}
                authUser={authUser}
                lastSyncedAt={lastSyncedAt}
                isSyncing={isSyncing}
                onUpdateSettings={handleUpdateSettings}
                onOpenAccountSheet={() => {
                  handleTactile('tap');
                  setAccountSheetOpen(true);
                }}
                onExportData={handleExportData}
                onResetDemoData={handleResetDemoData}
                onResetEverything={handleResetEverything}
              />
            </div>
          )}
        </div>
      </main>

      {/* iPhone 14 / 14 Pro Fixed Bottom Tab Bar */}
      <nav
        aria-label="iPhone tab bar"
        className={`${
          isForcedIphoneMode
            ? `fixed bottom-0 left-0 right-0 ${iphoneFrameMaxWidthClass} mx-auto lg:static lg:w-full lg:shrink-0`
            : 'lg:hidden fixed bottom-0 left-0 right-0'
        } z-30 pb-safe bg-white/92 dark:bg-[#151922]/92 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800/80`}
      >
        <div className="grid grid-cols-5 h-[58px]">
          {mobileNavItems.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  handleTactile('tap');
                  setActiveTab(id);
                }}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-[#007AFF] ${
                  active
                    ? 'text-[#007AFF] dark:text-[#0A84FF]'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span
                  className={`text-[11px] font-medium tracking-tight whitespace-nowrap ${
                    id === 'timer' && timerRunning ? 'font-mono tabular-nums font-semibold' : ''
                  }`}
                >
                  {id === 'timer' && timerRunning ? formattedLiveTabTime : label}
                </span>
              </button>
            );
          })}
        </div>
        {isForcedIphoneMode && (
          <div className="hidden lg:flex items-center justify-center pt-0.5 pb-2" aria-hidden="true">
            <div className="w-[134px] h-[5px] rounded-full bg-slate-900/75 dark:bg-white/75" />
          </div>
        )}
      </nav>

      {/* Bottom Sheets & Modals */}
      <ExerciseSheet
        isOpen={exerciseSheetOpen}
        editingExercise={editingExercise}
        weightUnit={settings.weightUnit}
        onClose={() => {
          setExerciseSheetOpen(false);
          setEditingExercise(null);
        }}
        onSave={handleSaveExercise}
        onDelete={handleDeleteExercise}
      />

      <WorkoutNoteSheet
        isOpen={noteSheetOpen}
        editingNote={editingNote}
        onClose={() => {
          setNoteSheetOpen(false);
          setEditingNote(null);
        }}
        onSave={handleSaveNote}
        onDelete={handleDeleteNote}
      />

      <DayFocusSheet
        isOpen={Boolean(dayFocusSheetTarget)}
        weekdayLabel={dayFocusSheetTarget?.weekdayLabel ?? todayWeekday}
        weekdayNumber={dayFocusSheetTarget?.weekdayNumber ?? (new Date().getDay() as WeekdayNumber)}
        currentEntry={
          dayFocusSheetTarget
            ? weekdaySchedule[dayFocusSheetTarget.weekdayNumber] ?? { focus: 'Full Body' }
            : { focus: 'Full Body' }
        }
        onClose={() => setDayFocusSheetTarget(null)}
        onSave={handleSaveDayFocus}
      />

      <FloatingTimerOverlay
        isOpen={floatingOverlayOpen}
        kind={timerKind}
        totalSeconds={timerTotalSeconds}
        secondsLeft={timerSecondsLeft}
        isRunning={timerRunning}
        sessionLabel={timerLabel}
        endAt={timerEndAt}
        onToggleRun={handleTimerToggleRun}
        onClose={() => setFloatingOverlayOpen(false)}
      />

      <ScreenSaverModal
        isOpen={screenSaverOpen}
        kind={timerKind}
        totalSeconds={timerTotalSeconds}
        secondsLeft={timerSecondsLeft}
        isRunning={timerRunning}
        sessionLabel={timerLabel}
        endAt={timerEndAt}
        onToggleRun={handleTimerToggleRun}
        onClose={() => setScreenSaverOpen(false)}
      />

      <AccountSheet
        isOpen={accountSheetOpen}
        user={authUser}
        lastSyncedAt={lastSyncedAt}
        isSyncing={isSyncing}
        onClose={() => setAccountSheetOpen(false)}
        onAuthenticated={handleAuthenticated}
        onSignedOut={handleSignedOut}
        onSyncNow={syncAccountState}
        getCurrentStateSnapshot={getCurrentStateSnapshot}
      />

      {xpToast && (
        <div
          role="status"
          className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] lg:bottom-6 right-4 left-4 sm:left-auto sm:w-80 z-40 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-3 shadow-lg flex items-center justify-between gap-3"
        >
          <div className="min-w-0 flex items-center gap-2.5">
            <Award className="w-5 h-5 text-[#60A5FA] dark:text-[#007AFF] shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-bold truncate">{xpToast.title}</p>
              <p className="text-[11px] opacity-85 truncate">{xpToast.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setXpToast(null)}
            aria-label="Dismiss notification"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg opacity-75 hover:opacity-100 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      <OfflineIndicator />
    </div>
  );
}

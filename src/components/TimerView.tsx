import React from 'react';
import {
  CheckCircle2,
  Lock,
  Maximize2,
  Minus,
  Pause,
  PictureInPicture2,
  Play,
  Plus,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { IntervalConfig, TimedWorkoutSession, TimerKind } from '../types/cadence';

export interface IntervalPreset {
  id: string;
  shortLabel: string;
  presetName: string;
  workSeconds: number;
  restSeconds: number;
  totalRounds: number;
}

export const INTERVAL_PRESETS: IntervalPreset[] = [
  {
    id: 'emom-10',
    shortLabel: 'EMOM 10',
    presetName: 'EMOM 10 min',
    workSeconds: 60,
    restSeconds: 0,
    totalRounds: 10,
  },
  {
    id: 'emom-5',
    shortLabel: 'EMOM 5',
    presetName: 'EMOM 5 min',
    workSeconds: 60,
    restSeconds: 0,
    totalRounds: 5,
  },
  {
    id: 'tabata',
    shortLabel: 'Tabata',
    presetName: 'Tabata 20/10',
    workSeconds: 20,
    restSeconds: 10,
    totalRounds: 8,
  },
  {
    id: 'circuit-40-20',
    shortLabel: '40/20',
    presetName: 'Circuit 40/20',
    workSeconds: 40,
    restSeconds: 20,
    totalRounds: 6,
  },
  {
    id: 'circuit-45-15',
    shortLabel: '45/15',
    presetName: 'Circuit 45/15',
    workSeconds: 45,
    restSeconds: 15,
    totalRounds: 5,
  },
];

interface TimerViewProps {
  todayKey: string;
  kind: TimerKind;
  totalSeconds: number;
  secondsLeft: number;
  isRunning: boolean;
  sessionLabel: string;
  endAt: number | null;
  intervalConfig: IntervalConfig | null;
  soundEnabled: boolean;
  sessions: TimedWorkoutSession[];
  isPipSupported: boolean;
  isPipActive: boolean;
  pipError: string | null;
  lockScreenEnabled: boolean;
  onSwitchMode: (nextKind: TimerKind) => void;
  onSelectPreset: (secs: number) => void;
  onSelectIntervalPreset: (preset: IntervalPreset) => void;
  onSetDuration: (secs: number) => void;
  onAdjustSeconds: (delta: number) => void;
  onLabelChange: (label: string) => void;
  onToggleRun: () => void;
  onReset: () => void;
  onLogNow: () => void;
  onToggleSound: () => void;
  onTogglePip: () => void;
  onOpenScreenSaver: () => void;
  onToggleLockScreen: () => void;
}

const REST_PRESETS = [45, 60, 90, 120, 180];
const HOLD_PRESETS = [10, 15, 20, 30, 45];
const LONG_PRESETS = [900, 1200, 1800, 2700, 3600];

export const TimerView: React.FC<TimerViewProps> = ({
  todayKey,
  kind,
  totalSeconds,
  secondsLeft,
  isRunning,
  sessionLabel,
  endAt,
  intervalConfig,
  soundEnabled,
  sessions,
  isPipSupported,
  isPipActive,
  pipError,
  lockScreenEnabled,
  onSwitchMode,
  onSelectPreset,
  onSelectIntervalPreset,
  onSetDuration,
  onAdjustSeconds,
  onLabelChange,
  onToggleRun,
  onReset,
  onLogNow,
  onToggleSound,
  onTogglePip,
  onOpenScreenSaver,
  onToggleLockScreen,
}) => {
  const isLongTimer = kind !== 'Interval' && totalSeconds >= 300;
  const stepDelta = isLongTimer ? 60 : kind === 'Hold' ? 5 : 15;
  const stepLabel = stepDelta >= 60 ? `${stepDelta / 60}m` : `${stepDelta}s`;

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const formattedTime = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const sliderTotal = isRunning ? totalSeconds : secondsLeft;
  const sliderMins = Math.min(59, Math.floor(sliderTotal / 60));
  const sliderSecs = Math.min(59, sliderTotal % 60);

  const handleSliderChange = (nextMins: number, nextSecs: number) => {
    const safeMins = Math.max(0, Math.min(59, nextMins));
    const safeSecs =
      safeMins === 0 ? Math.max(1, Math.min(59, nextSecs)) : Math.max(0, Math.min(59, nextSecs));
    onSetDuration(safeMins * 60 + safeSecs);
  };

  const endTimeLabel =
    kind === 'Interval' && intervalConfig
      ? `Round ${intervalConfig.currentRound}/${intervalConfig.totalRounds} · ${intervalConfig.phase}`
      : isRunning && endAt
        ? `Ends ${new Date(endAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
        : secondsLeft < totalSeconds
          ? 'Paused'
          : `${kind} ready`;

  const progress =
    totalSeconds > 0
      ? Math.min(1, Math.max(0, (totalSeconds - secondsLeft) / totalSeconds))
      : 0;
  const radius = 92;
  const circumference = 2 * Math.PI * radius;

  const activePresets = isLongTimer ? LONG_PRESETS : kind === 'Hold' ? HOLD_PRESETS : REST_PRESETS;
  const todaySessions = sessions.filter((s) => s.dateKey === todayKey);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Rest · Isometrics · EMOM &amp; Circuits
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Training Timer
          </h2>
        </div>

        <button
          type="button"
          aria-pressed={soundEnabled}
          onClick={onToggleSound}
          className={`cadence-tap-target min-h-[44px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors shrink-0 whitespace-nowrap ${
            soundEnabled
              ? 'bg-white dark:bg-[#151922] border-slate-200/80 dark:border-slate-800/80 text-slate-800 dark:text-slate-100'
              : 'bg-slate-100 dark:bg-[#1D2330] border-transparent text-slate-500 dark:text-slate-400'
          }`}
        >
          {soundEnabled ? (
            <Volume2 className="w-4 h-4 text-[#007AFF] dark:text-[#0A84FF] shrink-0" />
          ) : (
            <VolumeX className="w-4 h-4 shrink-0" />
          )}
          <span>{soundEnabled ? 'Beeps On' : 'Muted'}</span>
        </button>
      </div>

      {/* Main Timer Surface */}
      <div className="bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 rounded-3xl p-4 sm:p-6 flex flex-col items-center">
        {/* 3-Mode Switcher */}
        <div className="w-full max-w-sm grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-[#1D2330] rounded-xl mb-3">
          {(['Rest', 'Hold', 'Interval'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onSwitchMode(m)}
              className={`min-h-[40px] px-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                kind === m
                  ? 'bg-white dark:bg-[#2A3142] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {m === 'Hold' ? 'Hold' : m === 'Interval' ? 'Intervals' : 'Set Rest'}
            </button>
          ))}
        </div>

        {/* Preset Segmented Control */}
        {kind === 'Interval' ? (
          <div className="w-full max-w-sm space-y-2">
            <div className="grid grid-cols-5 gap-1 p-1 bg-slate-100 dark:bg-[#1D2330] rounded-xl">
              {INTERVAL_PRESETS.map((preset) => {
                const isSelected = intervalConfig?.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onSelectIntervalPreset(preset)}
                    className={`min-h-[38px] px-1 rounded-lg text-[11px] font-mono font-semibold tabular-nums transition-colors whitespace-nowrap truncate ${
                      isSelected
                        ? 'bg-white dark:bg-[#2A3142] text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {preset.shortLabel}
                  </button>
                );
              })}
            </div>
            {intervalConfig && (
              <p className="text-center text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {intervalConfig.presetName} · {intervalConfig.workSeconds}s work
                {intervalConfig.restSeconds > 0 ? ` / ${intervalConfig.restSeconds}s rest` : ' every min'} ·{' '}
                {intervalConfig.totalRounds} rounds
              </p>
            )}
          </div>
        ) : (
          <div className="w-full max-w-sm grid grid-cols-5 gap-1 p-1 bg-slate-100 dark:bg-[#1D2330] rounded-xl">
            {activePresets.map((secsPreset) => {
              const label = secsPreset >= 120 ? `${Math.round(secsPreset / 60)}m` : `${secsPreset}s`;
              return (
                <button
                  key={secsPreset}
                  type="button"
                  onClick={() => onSelectPreset(secsPreset)}
                  className={`min-h-[38px] rounded-lg text-xs font-mono font-medium tabular-nums transition-colors ${
                    totalSeconds === secsPreset
                      ? 'bg-white dark:bg-[#2A3142] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}

        {/* Circular SVG Ring */}
        <div className="relative my-6 flex items-center justify-center">
          <svg className="w-56 h-56 -rotate-90" viewBox="0 0 216 216" aria-hidden="true">
            <circle
              cx="108"
              cy="108"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="10"
              className="text-slate-100 dark:text-slate-800"
            />
            <circle
              cx="108"
              cy="108"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={circumference * (1 - progress)}
              className={
                kind === 'Hold' || (kind === 'Interval' && intervalConfig?.phase === 'Work')
                  ? 'text-emerald-600 dark:text-emerald-400 transition-all duration-300'
                  : kind === 'Interval'
                    ? 'text-amber-500 dark:text-amber-400 transition-all duration-300'
                    : 'text-[#007AFF] dark:text-[#0A84FF] transition-all duration-300'
              }
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
            <span className="text-5xl font-semibold tracking-tight text-slate-900 dark:text-white font-mono tabular-nums">
              {formattedTime}
            </span>
            <span className="mt-1.5 text-xs font-medium font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {endTimeLabel}
            </span>
          </div>
        </div>

        {/* Quick -/+ Stepper & Precision Sliders for Rest / Hold */}
        {kind !== 'Interval' && (
          <>
            <div className="flex items-center gap-3 mb-5">
              <button
                type="button"
                onClick={() => onAdjustSeconds(-stepDelta)}
                className="min-h-[44px] px-4 rounded-xl bg-slate-100 dark:bg-[#1D2330] text-slate-700 dark:text-slate-200 text-xs font-mono font-semibold inline-flex items-center gap-1 hover:bg-slate-200 dark:hover:bg-[#262E3F] transition-colors"
              >
                <Minus className="w-3.5 h-3.5" />
                <span>{stepLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => onAdjustSeconds(stepDelta)}
                className="min-h-[44px] px-4 rounded-xl bg-slate-100 dark:bg-[#1D2330] text-slate-700 dark:text-slate-200 text-xs font-mono font-semibold inline-flex items-center gap-1 hover:bg-slate-200 dark:hover:bg-[#262E3F] transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{stepLabel}</span>
              </button>
            </div>

            <div className="w-full max-w-sm mb-5 space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800/80">
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label htmlFor="timer-minutes-slider" className="font-medium text-slate-600 dark:text-slate-300">
                    Minutes
                  </label>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                    {sliderMins} min
                  </span>
                </div>
                <input
                  id="timer-minutes-slider"
                  type="range"
                  min={0}
                  max={59}
                  step={1}
                  value={sliderMins}
                  onChange={(e) => handleSliderChange(Number(e.target.value), sliderSecs)}
                  className="cadence-range w-full"
                />
                <div className="flex justify-between text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500 -mt-1">
                  <span>0</span>
                  <span>15</span>
                  <span>30</span>
                  <span>45</span>
                  <span>59</span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <label htmlFor="timer-seconds-slider" className="font-medium text-slate-600 dark:text-slate-300">
                    Seconds
                  </label>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                    {sliderSecs} sec
                  </span>
                </div>
                <input
                  id="timer-seconds-slider"
                  type="range"
                  min={sliderMins === 0 ? 1 : 0}
                  max={59}
                  step={1}
                  value={sliderMins === 0 ? Math.max(1, sliderSecs) : sliderSecs}
                  onChange={(e) => handleSliderChange(sliderMins, Number(e.target.value))}
                  className="cadence-range w-full"
                />
                <div className="flex justify-between text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500 -mt-1">
                  <span>{sliderMins === 0 ? '1' : '0'}</span>
                  <span>15</span>
                  <span>30</span>
                  <span>45</span>
                  <span>59</span>
                </div>
              </div>
            </div>
          </>
        )}

        {/* Session Label Input */}
        <div className="w-full max-w-sm mb-5">
          <label htmlFor="timer-exercise-label" className="sr-only">
            Skill, circuit, or rest label
          </label>
          <input
            id="timer-exercise-label"
            type="text"
            value={sessionLabel}
            onChange={(e) => onLabelChange(e.target.value)}
            placeholder="Skill hold, EMOM movement, or rest label"
            className="w-full min-h-[44px] px-4 text-center rounded-xl bg-slate-100 dark:bg-[#1D2330] text-slate-900 dark:text-white placeholder:text-slate-400 text-base sm:text-sm font-medium border border-transparent focus:border-[#007AFF] focus:outline-none"
          />
        </div>

        {/* Primary Controls */}
        <div className="w-full max-w-sm flex items-center gap-3">
          <button
            type="button"
            onClick={onReset}
            aria-label="Reset timer"
            className="min-w-[48px] min-h-[48px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-[#1D2330] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#252C3C] transition-colors"
          >
            <RotateCcw className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={onToggleRun}
            className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] active:scale-[0.98] text-white text-sm font-semibold transition-all whitespace-nowrap"
          >
            {isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isRunning ? 'Pause' : `Start ${kind}`}</span>
          </button>

          <button
            type="button"
            onClick={onLogNow}
            aria-label="Log completed timer"
            className="min-w-[48px] min-h-[48px] px-3.5 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1D2330] text-xs font-medium transition-colors whitespace-nowrap"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>Log</span>
          </button>
        </div>

        <p className="mt-3 text-[11px] text-slate-400 dark:text-slate-500 text-center">
          {soundEnabled
            ? '3-2-1 audio countdown beeps and finish chime active.'
            : 'Audio beeps muted (tap Beeps On above to enable).'}
        </p>
      </div>

      {/* Lock Screen & Other Apps Display Controls */}
      <div className="bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Lock Screen &amp; Other Apps Display
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Keep the wall-clock countdown visible over other apps or on your screen while resting.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={onTogglePip}
            className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              isPipActive
                ? 'bg-[#007AFF] dark:bg-[#0A84FF] text-white'
                : 'bg-slate-100 dark:bg-[#1D2330] text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#262E3F]'
            }`}
          >
            <PictureInPicture2 className="w-4 h-4 shrink-0" />
            <span>{isPipActive ? 'Overlay Active' : 'Float Over Apps'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenScreenSaver}
            className="min-h-[44px] px-3 rounded-xl bg-slate-100 dark:bg-[#1D2330] text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#262E3F] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Maximize2 className="w-4 h-4 shrink-0" />
            <span>Screen Saver</span>
          </button>

          <button
            type="button"
            aria-pressed={lockScreenEnabled}
            onClick={onToggleLockScreen}
            className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              lockScreenEnabled
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-100 dark:bg-[#1D2330] text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#262E3F]'
            }`}
          >
            <Lock className="w-4 h-4 shrink-0" />
            <span>{lockScreenEnabled ? 'Lock Card On' : 'Lock Screen Card'}</span>
          </button>
        </div>

        {pipError && (
          <p className="text-xs text-rose-600 dark:text-rose-400">{pipError}</p>
        )}

        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
          {lockScreenEnabled
            ? 'Lock Screen Card is active via iOS media controls (pauses music while enabled) and sends a finish alert when complete.'
            : 'Float Over Apps opens a Picture-in-Picture mini timer without pausing music. Lock Screen Card shows the live countdown when locked (pauses music while active).'}
        </p>
      </div>

      {/* Today's Completed Holds, Intervals & Rests */}
      <div className="bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Logged Timers Today
          </h3>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
            {todaySessions.length} {todaySessions.length === 1 ? 'entry' : 'entries'}
          </span>
        </div>

        {todaySessions.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            No holds, circuits, or rest timers logged yet today.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {todaySessions.map((session) => {
              const timeStr = new Date(session.completedAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              });
              const durText =
                session.durationSeconds >= 120
                  ? `${Math.round(session.durationSeconds / 60)}m`
                  : `${session.durationSeconds}s`;
              return (
                <li key={session.id} className="px-4 py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{session.label}</p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {timeStr} · {session.kind}
                    </p>
                  </div>
                  <span
                    className={`text-sm font-semibold font-mono tabular-nums shrink-0 ${
                      session.kind === 'Hold'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : session.kind === 'Interval'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-[#007AFF] dark:text-[#0A84FF]'
                    }`}
                  >
                    {durText}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};

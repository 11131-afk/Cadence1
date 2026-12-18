import React, { useEffect, useState } from 'react';
import { Pause, Play, X } from 'lucide-react';
import type { TimerKind } from '../types/cadence';

interface ScreenSaverModalProps {
  isOpen: boolean;
  kind: TimerKind;
  totalSeconds: number;
  secondsLeft: number;
  isRunning: boolean;
  sessionLabel: string;
  endAt: number | null;
  onToggleRun: () => void;
  onClose: () => void;
}

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

export const ScreenSaverModal: React.FC<ScreenSaverModalProps> = ({
  isOpen,
  kind,
  totalSeconds,
  secondsLeft,
  isRunning,
  sessionLabel,
  endAt,
  onToggleRun,
  onClose,
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [wakeLockActive, setWakeLockActive] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      setWakeLockActive(false);
      return;
    }

    let sentinel: WakeLockSentinelLike | null = null;
    let cancelled = false;

    const acquireWakeLock = async () => {
      const nav = navigator as unknown as NavigatorWithWakeLock;
      if (!nav.wakeLock) return;
      try {
        sentinel = await nav.wakeLock.request('screen');
        if (!cancelled) setWakeLockActive(true);
      } catch {
        if (!cancelled) setWakeLockActive(false);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void acquireWakeLock();
      }
    };

    void acquireWakeLock();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (sentinel) {
        sentinel.release().catch(() => {});
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const formattedCountdown = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const currentWallClock = new Date(nowMs).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
  const endWallClock =
    isRunning && endAt
      ? new Date(endAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : null;

  const progress =
    totalSeconds > 0
      ? Math.min(1, Math.max(0, (totalSeconds - secondsLeft) / totalSeconds))
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-black text-white flex flex-col justify-between px-6 py-8 pt-safe pb-safe select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Always-on timer screen saver"
    >
      {/* Top Bar: Current Wall Clock + Close */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-400">
            {wakeLockActive ? 'Screen Awake' : 'Always-On Display'}
          </p>
          <p className="text-2xl font-semibold font-mono tabular-nums text-white">
            {currentWallClock}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Exit screen saver"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Center Hero Countdown */}
      <div className="flex flex-col items-center text-center space-y-5 my-auto">
        <p
          className={`text-sm font-semibold tracking-wide ${
            kind === 'Hold'
              ? 'text-emerald-400'
              : kind === 'Interval'
                ? 'text-amber-400'
                : 'text-[#0A84FF]'
          }`}
        >
          {kind === 'Hold' ? 'Isometric Hold' : kind === 'Interval' ? 'EMOM / Circuit' : 'Set Rest'}
        </p>

        <div className="text-[80px] sm:text-[96px] leading-none font-bold font-mono tabular-nums tracking-tight text-white">
          {formattedCountdown}
        </div>

        <div className="space-y-1 max-w-xs">
          <p className="text-base font-medium text-slate-200 truncate">
            {sessionLabel.trim() ||
              (kind === 'Hold'
                ? 'Isometric Hold'
                : kind === 'Interval'
                  ? 'Interval Circuit'
                  : 'Between-set rest')}
          </p>
          <p className="text-xs font-mono tabular-nums text-slate-400">
            {endWallClock
              ? `Ends at ${endWallClock}`
              : isRunning
                ? 'Running'
                : secondsLeft < totalSeconds
                  ? 'Paused'
                  : 'Ready'}
          </p>
        </div>

        <div className="w-full max-w-xs h-1.5 rounded-full bg-white/15 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              kind === 'Hold'
                ? 'bg-emerald-400'
                : kind === 'Interval'
                  ? 'bg-amber-400'
                  : 'bg-[#0A84FF]'
            }`}
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>
      </div>

      {/* Bottom Thumb Zone Control */}
      <div className="flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={onToggleRun}
          className="min-h-[48px] px-8 rounded-2xl bg-white text-black text-sm font-semibold inline-flex items-center gap-2 active:scale-[0.98] transition-transform"
        >
          {isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          <span>{isRunning ? 'Pause' : `Start ${kind}`}</span>
        </button>

        <button
          type="button"
          onClick={onClose}
          className="min-h-[48px] px-6 rounded-2xl bg-white/10 hover:bg-white/20 text-white text-sm font-medium transition-colors"
        >
          Exit
        </button>
      </div>
    </div>
  );
};

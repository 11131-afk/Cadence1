import React, { useEffect, useRef, useState } from 'react';
import { GripHorizontal, Pause, Play, X } from 'lucide-react';
import type { TimerKind } from '../types/cadence';

interface FloatingTimerOverlayProps {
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

export const FloatingTimerOverlay: React.FC<FloatingTimerOverlayProps> = ({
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
  const [pos, setPos] = useState<{ x: number; y: number }>(() => ({
    x: typeof window !== 'undefined' ? Math.max(12, window.innerWidth - 268) : 16,
    y: 84,
  }));

  const dragStartRef = useRef<{
    pointerX: number;
    pointerY: number;
    startX: number;
    startY: number;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [isOpen]);

  if (!isOpen) return null;

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const formattedCountdown = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const currentClock = new Date(nowMs).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  const endClock =
    isRunning && endAt
      ? new Date(endAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : null;

  const progress =
    totalSeconds > 0
      ? Math.min(1, Math.max(0, (totalSeconds - secondsLeft) / totalSeconds))
      : 0;

  const accentText =
    kind === 'Hold'
      ? 'text-emerald-400'
      : kind === 'Interval'
        ? 'text-amber-400'
        : 'text-[#0A84FF]';

  const accentBg =
    kind === 'Hold'
      ? 'bg-emerald-400'
      : kind === 'Interval'
        ? 'bg-amber-400'
        : 'bg-[#0A84FF]';

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startX: pos.x,
      startY: pos.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.pointerX;
    const dy = e.clientY - dragStartRef.current.pointerY;
    const maxX = Math.max(12, window.innerWidth - 264);
    const maxY = Math.max(12, window.innerHeight - 150);
    setPos({
      x: Math.min(maxX, Math.max(12, dragStartRef.current.startX + dx)),
      y: Math.min(maxY, Math.max(12, dragStartRef.current.startY + dy)),
    });
  };

  const handlePointerUp = () => {
    dragStartRef.current = null;
  };

  return (
    <div
      role="region"
      aria-label="Floating countdown overlay"
      style={{ transform: `translate3d(${pos.x}px, ${pos.y}px, 0)` }}
      className="fixed top-0 left-0 z-50 w-[252px] rounded-2xl bg-[#0B0D12]/95 text-white border border-slate-700/80 shadow-2xl backdrop-blur-md p-3.5 select-none"
    >
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing touch-none pb-2"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <GripHorizontal className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span className={`text-[11px] font-semibold truncate ${accentText}`}>
            {kind === 'Hold' ? 'Hold' : kind === 'Interval' ? 'Interval' : 'Rest'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[11px] font-mono tabular-nums text-slate-400">
            {currentClock}
          </span>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onClose}
            aria-label="Close floating timer"
            className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-300"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-3xl font-bold font-mono tabular-nums tracking-tight leading-none">
            {formattedCountdown}
          </p>
          <p className="mt-1 text-[11px] text-slate-300 truncate">
            {sessionLabel || kind}
            {endClock ? ` · Ends ${endClock}` : isRunning ? '' : ' · Paused'}
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleRun}
          aria-label={isRunning ? 'Pause floating timer' : 'Resume floating timer'}
          className="min-w-[40px] min-h-[40px] rounded-xl bg-white text-slate-900 flex items-center justify-center active:scale-95 transition-transform shrink-0"
        >
          {isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
        </button>
      </div>

      <div className="mt-2.5 h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${accentBg}`}
          style={{ width: `${Math.round(progress * 100)}%` }}
        />
      </div>
    </div>
  );
};

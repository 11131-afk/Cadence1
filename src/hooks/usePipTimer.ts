import { useCallback, useEffect, useRef, useState } from 'react';
import type { TimerKind } from '../types/cadence';

interface UsePipTimerOptions {
  kind: TimerKind;
  totalSeconds: number;
  secondsLeft: number;
  isRunning: boolean;
  sessionLabel: string;
  endAt: number | null;
}

interface WebKitVideoElement extends HTMLVideoElement {
  webkitSupportsPresentationMode?: (mode: string) => boolean;
  webkitSetPresentationMode?: (mode: string) => void;
  webkitPresentationMode?: string;
}

function formatClockTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function usePipTimer({
  kind,
  totalSeconds,
  secondsLeft,
  isRunning,
  sessionLabel,
  endAt,
}: UsePipTimerOptions) {
  const [isPipSupported, setIsPipSupported] = useState(false);
  const [isPipActive, setIsPipActive] = useState(false);
  const [pipError, setPipError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<WebKitVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const testVideo = document.createElement('video') as WebKitVideoElement;
    const testCanvas = document.createElement('canvas');
    const canCapture = typeof testCanvas.captureStream === 'function';
    const supportsStandard =
      Boolean(document.pictureInPictureEnabled) &&
      typeof testVideo.requestPictureInPicture === 'function';
    const supportsWebkit =
      typeof testVideo.webkitSupportsPresentationMode === 'function' &&
      testVideo.webkitSupportsPresentationMode('picture-in-picture');

    setIsPipSupported(canCapture && (supportsStandard || supportsWebkit));
  }, []);

  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    // Background
    ctx.fillStyle = '#0B0D12';
    ctx.fillRect(0, 0, w, h);

    const accent = kind === 'Hold' ? '#10B981' : kind === 'Interval' ? '#F59E0B' : '#0A84FF';
    const liveSeconds =
      isRunning && endAt ? Math.max(0, Math.ceil((endAt - Date.now()) / 1000)) : secondsLeft;
    const progress =
      totalSeconds > 0
        ? Math.min(1, Math.max(0, (totalSeconds - liveSeconds) / totalSeconds))
        : 0;

    // Top row: mode + current wall clock
    ctx.fillStyle = accent;
    ctx.font = '600 22px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    const modeTitle =
      kind === 'Hold'
        ? 'Cadence · Isometric Hold'
        : kind === 'Interval'
          ? 'Cadence · Interval Circuit'
          : 'Cadence · Set Rest';
    ctx.fillText(modeTitle, 36, 28);

    ctx.fillStyle = '#94A3B8';
    ctx.textAlign = 'right';
    ctx.font = '500 22px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(formatClockTime(Date.now()), w - 36, 28);

    // Center hero countdown
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 124px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(formatCountdown(liveSeconds), w / 2, h / 2 - 8);

    // Label + End time
    const defaultLabel =
      kind === 'Hold' ? 'Isometric Hold' : kind === 'Interval' ? 'Interval Circuit' : 'Set Rest';
    const cleanLabel = (sessionLabel || defaultLabel).slice(0, 32);
    const statusText = isRunning && endAt
      ? `${cleanLabel}  ·  Ends ${formatClockTime(endAt)}`
      : `${cleanLabel}  ·  Paused`;

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '500 22px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textBaseline = 'bottom';
    ctx.fillText(statusText, w / 2, h - 54);

    // Progress bar track
    const barX = 36;
    const barY = h - 32;
    const barW = w - 72;
    const barH = 10;
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 5);
    ctx.fill();

    if (progress > 0) {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.roundRect(barX, barY, Math.max(10, barW * progress), barH, 5);
      ctx.fill();
    }
  }, [endAt, isRunning, kind, secondsLeft, sessionLabel, totalSeconds]);

  // Keep canvas frames refreshed while PiP is active
  useEffect(() => {
    if (!isPipActive) return;
    drawFrame();
    const id = window.setInterval(drawFrame, 500);
    return () => window.clearInterval(id);
  }, [isPipActive, drawFrame]);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const closePip = useCallback(async () => {
    const video = videoRef.current;
    try {
      if (document.pictureInPictureElement === video && document.exitPictureInPicture) {
        await document.exitPictureInPicture();
      } else if (
        video?.webkitPresentationMode === 'picture-in-picture' &&
        video.webkitSetPresentationMode
      ) {
        video.webkitSetPresentationMode('inline');
      }
    } catch {
      // Ignore exit errors
    } finally {
      setIsPipActive(false);
      stopStream();
    }
  }, [stopStream]);

  const togglePip = useCallback(async (): Promise<boolean> => {
    setPipError(null);
    if (isPipActive) {
      await closePip();
      return true;
    }

    try {
      if (!canvasRef.current) {
        const canvas = document.createElement('canvas');
        canvas.width = 640;
        canvas.height = 360;
        canvasRef.current = canvas;
      }

      if (!videoRef.current) {
        const video = document.createElement('video') as WebKitVideoElement;
        video.muted = true;
        video.playsInline = true;
        video.autoplay = true;
        video.style.position = 'fixed';
        video.style.width = '1px';
        video.style.height = '1px';
        video.style.opacity = '0.001';
        video.style.pointerEvents = 'none';
        video.style.bottom = '0';
        video.style.right = '0';

        video.addEventListener('leavepictureinpicture', () => {
          setIsPipActive(false);
          stopStream();
        });
        video.addEventListener('webkitpresentationmodechanged', () => {
          if (video.webkitPresentationMode !== 'picture-in-picture') {
            setIsPipActive(false);
            stopStream();
          }
        });

        document.body.appendChild(video);
        videoRef.current = video;
      }

      drawFrame();
      const stream = canvasRef.current.captureStream(2);
      streamRef.current = stream;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();

      const video = videoRef.current;
      if (
        typeof video.webkitSupportsPresentationMode === 'function' &&
        video.webkitSupportsPresentationMode('picture-in-picture') &&
        video.webkitSetPresentationMode
      ) {
        video.webkitSetPresentationMode('picture-in-picture');
        setIsPipActive(true);
        return true;
      } else if (typeof video.requestPictureInPicture === 'function') {
        await video.requestPictureInPicture();
        setIsPipActive(true);
        return true;
      } else {
        stopStream();
        return false;
      }
    } catch {
      stopStream();
      return false;
    }
  }, [closePip, drawFrame, isPipActive, stopStream]);

  useEffect(() => {
    return () => {
      stopStream();
      if (videoRef.current && videoRef.current.parentNode) {
        videoRef.current.parentNode.removeChild(videoRef.current);
        videoRef.current = null;
      }
    };
  }, [stopStream]);

  return {
    isPipSupported,
    isPipActive,
    pipError,
    togglePip,
    closePip,
  };
}

import { useCallback, useEffect, useRef, useState } from 'react';
import type { TimerKind } from '../types/cadence';

interface UseLockScreenTimerOptions {
  kind: TimerKind;
  totalSeconds: number;
  secondsLeft: number;
  isRunning: boolean;
  sessionLabel: string;
  endAt: number | null;
  onToggleRun: () => void;
}

function createSilentWavUrl(): string {
  const sampleRate = 8000;
  const numSamples = 8000; // 1 second silent 8-bit PCM
  const buffer = new ArrayBuffer(44 + numSamples);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true); // byte rate
  view.setUint16(32, 1, true); // block align
  view.setUint16(34, 8, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, numSamples, true);

  // 0x80 is zero-amplitude silence for unsigned 8-bit PCM
  const bytes = new Uint8Array(buffer, 44);
  bytes.fill(0x80);

  const blob = new Blob([buffer], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatClockTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function useLockScreenTimer({
  kind,
  totalSeconds,
  secondsLeft,
  isRunning,
  sessionLabel,
  endAt,
  onToggleRun,
}: UseLockScreenTimerOptions) {
  const [lockScreenEnabled, setLockScreenEnabled] = useState(false);
  const [notificationStatus, setNotificationStatus] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const wavUrlRef = useRef<string | null>(null);
  const toggleRunRef = useRef(onToggleRun);
  toggleRunRef.current = onToggleRun;

  const ensureAudioElement = useCallback(() => {
    if (typeof document === 'undefined') return null;
    if (!wavUrlRef.current) {
      wavUrlRef.current = createSilentWavUrl();
    }
    if (!audioRef.current) {
      const audio = new Audio(wavUrlRef.current);
      audio.loop = true;
      audio.setAttribute('playsinline', '');
      audioRef.current = audio;
    }
    return audioRef.current;
  }, []);

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = 'none';
    }
  }, []);

  const syncMediaSessionMetadata = useCallback(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const liveSeconds =
      isRunning && endAt ? Math.max(0, Math.ceil((endAt - Date.now()) / 1000)) : secondsLeft;
    const defaultAlbum =
      kind === 'Hold' ? 'Isometric Hold' : kind === 'Interval' ? 'EMOM / Circuit' : 'Set Rest';
    const cleanLabel = sessionLabel.trim() || defaultAlbum;
    const countdown = formatCountdown(liveSeconds);
    const subtitle = isRunning && endAt
      ? `Cadence · Ends ${formatClockTime(endAt)}`
      : `Cadence · ${kind} Timer`;

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: `${countdown} · ${cleanLabel}`,
        artist: subtitle,
        album: defaultAlbum,
        artwork: [
          { src: `${import.meta.env.BASE_URL}pwa-192x192.png`, sizes: '192x192', type: 'image/png' },
          { src: `${import.meta.env.BASE_URL}pwa-512x512.png`, sizes: '512x512', type: 'image/png' },
        ],
      });

      navigator.mediaSession.playbackState = isRunning ? 'playing' : 'paused';

      if (typeof navigator.mediaSession.setPositionState === 'function' && totalSeconds > 0) {
        const elapsed = Math.min(totalSeconds, Math.max(0, totalSeconds - liveSeconds));
        navigator.mediaSession.setPositionState({
          duration: totalSeconds,
          playbackRate: isRunning ? 1 : 0,
          position: elapsed,
        });
      }
    } catch {
      // Ignore MediaSession errors on partial browser implementations
    }
  }, [endAt, isRunning, kind, secondsLeft, sessionLabel, totalSeconds]);

  useEffect(() => {
    if (!lockScreenEnabled) {
      stopAudio();
      return;
    }

    const audio = ensureAudioElement();
    if (!audio) return;

    if (isRunning) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }

    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.setActionHandler('play', () => {
          toggleRunRef.current();
        });
        navigator.mediaSession.setActionHandler('pause', () => {
          toggleRunRef.current();
        });
      } catch {
        // Ignore unsupported action handlers
      }
    }

    syncMediaSessionMetadata();
  }, [ensureAudioElement, isRunning, lockScreenEnabled, stopAudio, syncMediaSessionMetadata]);

  // Keep Lock Screen MediaSession title updated while running
  useEffect(() => {
    if (!lockScreenEnabled || !isRunning) return;
    const id = window.setInterval(syncMediaSessionMetadata, 1000);
    return () => window.clearInterval(id);
  }, [isRunning, lockScreenEnabled, syncMediaSessionMetadata]);

  const toggleLockScreen = useCallback(async () => {
    const next = !lockScreenEnabled;
    setLockScreenEnabled(next);

    if (next) {
      // Prime audio element directly within user gesture so iOS allows background playback
      const audio = ensureAudioElement();
      if (audio) {
        audio.play().then(() => {
          if (!isRunning) audio.pause();
        }).catch(() => {});
      }
      if (typeof window !== 'undefined' && 'Notification' in window) {
        if (Notification.permission === 'default') {
          try {
            const perm = await Notification.requestPermission();
            setNotificationStatus(perm);
          } catch {
            // Ignore notification permission errors
          }
        } else {
          setNotificationStatus(Notification.permission);
        }
      }
    } else {
      stopAudio();
    }
  }, [ensureAudioElement, isRunning, lockScreenEnabled, stopAudio]);

  const notifyTimerComplete = useCallback(
    async (label: string, completedKind: TimerKind) => {
      if (typeof window === 'undefined' || !('Notification' in window)) return;
      if (Notification.permission !== 'granted') return;

      const title = `${completedKind} Complete`;
      const body = `${label} finished.`;

      try {
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.ready;
          if (reg && typeof reg.showNotification === 'function') {
            await reg.showNotification(title, {
              body,
              icon: `${import.meta.env.BASE_URL}pwa-192x192.png`,
              badge: `${import.meta.env.BASE_URL}pwa-192x192.png`,
              tag: 'cadence-timer-done',
            });
            return;
          }
        }
        new Notification(title, {
          body,
          icon: `${import.meta.env.BASE_URL}pwa-192x192.png`,
        });
      } catch {
        // Ignore notification errors in restricted contexts
      }
    },
    []
  );

  useEffect(() => {
    return () => {
      stopAudio();
      if (wavUrlRef.current) {
        URL.revokeObjectURL(wavUrlRef.current);
        wavUrlRef.current = null;
      }
    };
  }, [stopAudio]);

  return {
    lockScreenEnabled,
    notificationStatus,
    toggleLockScreen,
    notifyTimerComplete,
  };
}

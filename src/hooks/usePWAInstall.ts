import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

function detectIOSModel(): string {
  if (typeof window === 'undefined') return 'iPhone 14';
  const w = Math.min(window.screen.width, window.screen.height);
  const h = Math.max(window.screen.width, window.screen.height);
  if (w === 393 && h === 852) return 'iPhone 14 Pro';
  if (w === 430 && h === 932) return 'iPhone 14 Pro Max';
  if (w === 390 && h === 844) return 'iPhone 14';
  if (w === 428 && h === 926) return 'iPhone 14 Plus';
  return 'iPhone 14 / Pro';
}

export function getStandaloneAppUrl(): {
  url: string;
  isDevHost: boolean;
  isPreviewHost: boolean;
} {
  if (typeof window === 'undefined') {
    return { url: '', isDevHost: false, isPreviewHost: false };
  }
  const { host, origin } = window.location;
  const isDevHost = host.startsWith('ais-dev-');
  const isPreviewHost = isDevHost || host.startsWith('ais-pre-');
  const basePath = import.meta.env.BASE_URL || '/';
  const normalizedUrl = basePath === '/' ? origin : `${origin}${basePath}`;
  return { url: normalizedUrl, isDevHost, isPreviewHost };
}

export type ManifestStatus = 'checking' | 'ready' | 'error';
export type OfflineCacheStatus = 'checking' | 'ready' | 'preview';

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isIOSSafari, setIsIOSSafari] = useState(false);
  const [isInIframe, setIsInIframe] = useState(false);
  const [iosDeviceName, setIosDeviceName] = useState('iPhone 14');
  const [manifestStatus, setManifestStatus] = useState<ManifestStatus>('checking');
  const [offlineCacheStatus, setOfflineCacheStatus] = useState<OfflineCacheStatus>('checking');

  useEffect(() => {
    const checkStandalone = () =>
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    setIsInstalled(checkStandalone());

    let embedded = false;
    try {
      embedded = window.self !== window.top;
    } catch {
      embedded = true;
    }
    setIsInIframe(embedded);

    const ua = window.navigator.userAgent.toLowerCase();
    const isIOSDevice =
      /iphone|ipad|ipod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    setIsIOS(isIOSDevice);
    setIosDeviceName(detectIOSModel());

    const isNonSafariIOSBrowser =
      /crios|fxios|edgios|opios|gsa|fban|fbav|instagram|ddg|duckduckgo|linkedin|twitter|line|micromessenger/.test(
        ua
      );
    const isSafari = /safari/.test(ua) && !isNonSafariIOSBrowser;
    setIsIOSSafari(isIOSDevice && isSafari);

    // Verify Web App Manifest reachability and standalone configuration
    let cancelled = false;
    const verifyReadiness = async () => {
      try {
        const res = await fetch(`${import.meta.env.BASE_URL}manifest.webmanifest`, {
          cache: 'no-store',
        });
        if (!res.ok) throw new Error('Manifest unavailable');
        const json = (await res.json()) as { display?: string };
        if (!cancelled) {
          setManifestStatus(json?.display === 'standalone' ? 'ready' : 'error');
        }
      } catch {
        if (!cancelled) setManifestStatus('error');
      }

      if (!import.meta.env.PROD) {
        if (!cancelled) setOfflineCacheStatus('preview');
        return;
      }

      if ('serviceWorker' in navigator) {
        try {
          const reg = await navigator.serviceWorker.getRegistration();
          if (!cancelled) {
            setOfflineCacheStatus(reg?.active || navigator.serviceWorker.controller ? 'ready' : 'checking');
          }
          if (!reg?.active) {
            await navigator.serviceWorker.ready;
            if (!cancelled) setOfflineCacheStatus('ready');
          }
        } catch {
          if (!cancelled) setOfflineCacheStatus('preview');
        }
      } else if (!cancelled) {
        setOfflineCacheStatus('preview');
      }
    };
    void verifyReadiness();

    const standaloneMql = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = () => setIsInstalled(checkStandalone());
    standaloneMql.addEventListener?.('change', handleDisplayModeChange);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      cancelled = true;
      standaloneMql.removeEventListener?.('change', handleDisplayModeChange);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const shareAppLink = useCallback(async (): Promise<'shared' | 'copied' | 'cancelled'> => {
    const { url } = getStandaloneAppUrl();
    if (!url) return 'cancelled';

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Cadence — iPhone 14 Calisthenics',
          text: 'Open Cadence in Safari and tap Share → Add to Home Screen (Open as Web App ON).',
          url,
        });
        return 'shared';
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') {
          return 'cancelled';
        }
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      return 'copied';
    } catch {
      return 'cancelled';
    }
  }, []);

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    isIOSSafari,
    isInIframe,
    iosDeviceName,
    manifestStatus,
    offlineCacheStatus,
    canNativeShare,
    install,
    shareAppLink,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  PlusSquare,
  Share,
  ToggleRight,
  WifiOff,
  X,
} from 'lucide-react';
import { getStandaloneAppUrl, useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  onOpenSetupTab?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  onOpenSetupTab,
}) => {
  const {
    isInstallable,
    isInstalled,
    isIOS,
    isIOSSafari,
    isInIframe,
    iosDeviceName,
    canNativeShare,
    install,
    shareAppLink,
  } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const { url: appUrl, isPreviewHost } = getStandaloneAppUrl();

  const handleCopyUrl = async () => {
    if (!appUrl) return;
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2200);
    } catch {
      // Clipboard blocked in restricted contexts
    }
  };

  const handleShareLink = async () => {
    const result = await shareAppLink();
    if (result === 'copied') {
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2200);
    }
  };

  if (isInstalled) {
    if (compact) return null;
    return (
      <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span className="whitespace-nowrap">Installed as Standalone App</span>
      </div>
    );
  }

  if (isInstallable && !isInIframe) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] active:scale-[0.98] text-white text-sm font-medium transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007AFF]"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Install App</span>
      </button>
    );
  }

  const handlePress = () => {
    if (isIOS || isInIframe) {
      setShowIOSGuide(true);
    } else if (onOpenSetupTab) {
      onOpenSetupTab();
    } else {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handlePress}
        className={
          compact
            ? 'inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2 rounded-xl bg-[#007AFF]/10 hover:bg-[#007AFF]/15 text-[#007AFF] dark:bg-[#0A84FF]/15 dark:text-[#0A84FF] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#007AFF]'
            : 'inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#007AFF]'
        }
      >
        <Share className="w-4 h-4 shrink-0" />
        <span>{compact ? 'Install' : 'Install as iPhone App'}</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#151922] border-t sm:border border-slate-200 dark:border-slate-800 p-5 sm:p-6 pb-[calc(1.75rem+env(safe-area-inset-bottom,0px))] sm:pb-6 shadow-2xl max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-5 sm:hidden" />

            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 id="ios-install-title" className="text-lg font-semibold text-slate-900 dark:text-white">
                  Install Cadence as an App
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Full-screen standalone app for {iosDeviceName} (no Safari address bar).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close install guide"
                className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-full text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {(isInIframe || isPreviewHost || (isIOS && !isIOSSafari)) && (
              <div className="mt-4 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900/60 p-3.5 space-y-2.5">
                <div className="flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  <span>
                    {isPreviewHost ? (
                      <>
                        You are viewing the private AI Studio preview link, which shows a Google cookie check / 403 block on iPhone. Sync to a free <strong className="font-semibold">GitHub</strong> repo to deploy on <strong className="font-semibold">GitHub Pages</strong> ($0, no credit card), then open that link in{' '}
                        <strong className="font-semibold">Safari</strong>.
                      </>
                    ) : isInIframe ? (
                      <>
                        Open Cadence directly in its own browser tab before installing on your Home Screen:
                      </>
                    ) : (
                      <>
                        You&apos;re not in <strong className="font-semibold">Apple Safari</strong>. Open this link in Safari so iOS can install Cadence as a full standalone app:
                      </>
                    )}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {canNativeShare ? (
                    <button
                      type="button"
                      onClick={() => void handleShareLink()}
                      className="flex-1 min-h-[44px] px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Share className="w-3.5 h-3.5 shrink-0" />
                      <span>Send Link to iPhone</span>
                    </button>
                  ) : (
                    <a
                      href={appUrl || '/'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 min-h-[44px] px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      <span>Open in Browser Tab</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleCopyUrl()}
                    className="min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-[#1D2330] border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-100 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedUrl ? 'Copied' : 'Copy Link'}</span>
                  </button>
                </div>
              </div>
            )}

            <ol className="mt-5 space-y-4 text-sm text-slate-700 dark:text-slate-300">
              <li className="flex items-start gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#007AFF]/10 text-[#007AFF] dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]">
                  <Share className="w-4 h-4" />
                </span>
                <span>
                  In <strong className="font-semibold text-slate-900 dark:text-white">Safari</strong> on your public GitHub Pages URL, tap the <strong className="font-semibold text-slate-900 dark:text-white">Share</strong> button in the bottom toolbar.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#007AFF]/10 text-[#007AFF] dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]">
                  <PlusSquare className="w-4 h-4" />
                </span>
                <span>
                  Scroll down and tap <strong className="font-semibold text-slate-900 dark:text-white">Add to Home Screen</strong>.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  <ToggleRight className="w-4 h-4" />
                </span>
                <span>
                  Make sure <strong className="font-semibold text-slate-900 dark:text-white">&ldquo;Open as Web App&rdquo;</strong> is switched <strong className="font-semibold text-slate-900 dark:text-white">ON</strong>, then tap <strong className="font-semibold text-slate-900 dark:text-white">Add</strong> so it opens like a native App Store app.
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-6 w-full min-h-[48px] rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold hover:opacity-90 active:scale-[0.99] transition-all"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OnlineStatusBadge: React.FC = () => {
  const isOnline = useOnlineStatus();

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap ${
        isOnline
          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
          : 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
      }`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          isOnline ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'
        }`}
      />
      <span>{isOnline ? 'Online' : 'Offline'}</span>
    </span>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] lg:bottom-6 left-4 right-4 sm:left-auto sm:right-6 z-40 flex items-center gap-2.5 rounded-xl bg-amber-600 text-white px-4 py-2.5 text-xs font-medium shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>Offline Mode — Changes are saved locally on this device</span>
    </div>
  );
};

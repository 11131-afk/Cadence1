import React, { useState } from 'react';
import { AlertTriangle, Check, Cloud, Copy, Download, ExternalLink, Moon, PlusSquare, RotateCcw, Share, Smartphone, Sun, ToggleRight, Trash2, UserCheck, Volume2, VolumeX } from 'lucide-react';
import { getStandaloneAppUrl, usePWAInstall } from '../hooks/usePWAInstall';
import type { AppSettings, AuthUser, IphoneScreenMode } from '../types/cadence';
import { OnlineStatusBadge, PWAInstallButton } from './PWAInstallButton';

const SCREEN_MODE_OPTIONS: {
  id: IphoneScreenMode;
  label: string;
  spec: string;
}[] = [
  { id: 'auto', label: 'Auto', spec: 'Responsive' },
  { id: 'iphone14', label: 'iPhone 14', spec: '390 × 844' },
  { id: 'iphone14pro', label: 'iPhone 14 Pro', spec: '393 × 852 · Island' },
  { id: 'iphone14promax', label: '14 Pro Max', spec: '430 × 932 · Large' },
];

interface IOSSetupViewProps {
  settings: AppSettings;
  authUser: AuthUser | null;
  lastSyncedAt: string | null;
  isSyncing: boolean;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onOpenAccountSheet: () => void;
  onExportData: () => void;
  onResetDemoData: () => void;
  onResetEverything: () => Promise<void> | void;
}

export const IOSSetupView: React.FC<IOSSetupViewProps> = ({
  settings,
  authUser,
  lastSyncedAt,
  isSyncing,
  onUpdateSettings,
  onOpenAccountSheet,
  onExportData,
  onResetDemoData,
  onResetEverything,
}) => {
  const {
    isInstalled,
    isIOS,
    isIOSSafari,
    isInIframe,
    iosDeviceName,
    manifestStatus,
    offlineCacheStatus,
    canNativeShare,
    shareAppLink,
  } = usePWAInstall();
  const [confirmResetWorkouts, setConfirmResetWorkouts] = useState(false);
  const [confirmResetEverything, setConfirmResetEverything] = useState(false);
  const [isResettingAll, setIsResettingAll] = useState(false);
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

  const environmentLabel = isInstalled
    ? `Installed Standalone App (${iosDeviceName})`
    : isPreviewHost
      ? 'Preview Mode · Deploy free via GitHub Pages for iPhone'
      : isInIframe
        ? 'Embedded View · Open in Safari to install'
        : isIOSSafari
          ? `${iosDeviceName} Safari · Ready to add to Home Screen`
          : isIOS
            ? `${iosDeviceName} Browser · Open in Safari to install`
            : 'Public URL · Open in iPhone Safari to install';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2.5">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {iosDeviceName} &amp; Account
          </p>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {iosDeviceName === 'iPhone 14 Pro' ? 'iPhone 14 Pro Setup' : 'iPhone 14 Setup'}
          </h2>
        </div>
        <OnlineStatusBadge />
      </div>

      {/* Account Sign In & Progress Sync */}
      <div className="bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-4 flex items-center justify-between gap-4">
        <div className="min-w-0 flex items-center gap-3">
          <div className="w-11 h-11 rounded-full bg-[#007AFF]/10 dark:bg-[#0A84FF]/15 text-[#007AFF] dark:text-[#0A84FF] flex items-center justify-center shrink-0">
            {authUser ? <UserCheck className="w-5 h-5" /> : <Cloud className="w-5 h-5" />}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {authUser ? authUser.name : 'Sign In & Sync Progress'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {authUser
                ? `${authUser.email}${
                    isSyncing
                      ? ' · Syncing…'
                      : lastSyncedAt
                        ? ` · Synced ${new Date(lastSyncedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}`
                        : ''
                  }`
                : 'Create an account or sign in to save XP & workouts'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenAccountSheet}
          className="cadence-tap-target min-h-[44px] px-4 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-semibold shrink-0 whitespace-nowrap transition-colors"
        >
          {authUser ? 'Manage' : 'Sign In'}
        </button>
      </div>

      {/* iPhone 14 Home Screen Install Card */}
      <div className="bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <img
              src={`${import.meta.env.BASE_URL}apple-touch-icon.png`}
              alt="Cadence iPhone 14 App Icon"
              className="w-14 h-14 rounded-2xl shadow-sm shrink-0"
            />
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">Cadence Calisthenics</h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{environmentLabel}</p>
            </div>
          </div>
          <PWAInstallButton />
        </div>

        {/* Live Standalone Readiness */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
          <div className="py-2 flex items-center justify-between gap-3">
            <span className="text-slate-600 dark:text-slate-400">Public Standalone URL</span>
            <span
              className={`font-semibold whitespace-nowrap ${
                !isPreviewHost
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {!isPreviewHost ? 'Ready' : 'Publish Required'}
            </span>
          </div>
          <div className="py-2 flex items-center justify-between gap-3">
            <span className="text-slate-600 dark:text-slate-400">iOS Web App Manifest</span>
            <span
              className={`font-semibold whitespace-nowrap ${
                manifestStatus === 'ready'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : manifestStatus === 'error'
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {manifestStatus === 'ready'
                ? 'Loaded'
                : manifestStatus === 'error'
                  ? 'Unavailable'
                  : 'Checking…'}
            </span>
          </div>
          <div className="py-2 flex items-center justify-between gap-3">
            <span className="text-slate-600 dark:text-slate-400">Offline App Cache</span>
            <span
              className={`font-semibold whitespace-nowrap ${
                offlineCacheStatus === 'ready'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {offlineCacheStatus === 'ready'
                ? 'Cached Offline'
                : offlineCacheStatus === 'preview'
                  ? 'Activates on Publish'
                  : 'Preparing…'}
            </span>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
          {(isInIframe || isPreviewHost || (isIOS && !isIOSSafari)) && !isInstalled && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900/60 p-3.5 space-y-2.5">
              <div className="flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span>
                  {isPreviewHost
                    ? 'The AI Studio preview URL sits behind Google security cookies, which triggers the "Action required" / 403 block on iPhone. Push to a free GitHub Pages site (zero billing or credit card required), then open your github.io link in Apple Safari.'
                    : isInIframe
                      ? 'Open Cadence in its own Safari tab before tapping Share → Add to Home Screen.'
                      : 'Only Apple Safari installs Cadence as a full standalone app on iPhone. Open this link in Safari first.'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {canNativeShare ? (
                  <button
                    type="button"
                    onClick={() => void handleShareLink()}
                    className="min-h-[44px] px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Share className="w-3.5 h-3.5" />
                    <span>Send Link to iPhone</span>
                  </button>
                ) : (
                  <a
                    href={appUrl || '/'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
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

          {!isPreviewHost && !isInstalled && (
            <div className="flex flex-wrap items-center gap-2">
              {canNativeShare && (
                <button
                  type="button"
                  onClick={() => void handleShareLink()}
                  className="cadence-tap-target min-h-[44px] px-3.5 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Share className="w-3.5 h-3.5" />
                  <span>Send Link to iPhone</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleCopyUrl()}
                className="cadence-tap-target min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#1D2330] text-slate-800 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedUrl ? 'Copied Link' : 'Copy Published Link'}</span>
              </button>
            </div>
          )}

          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Install Like an App Store App on iPhone 14 / 14 Pro
          </p>
          <ol className="space-y-2.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            <li className="flex items-center gap-2.5">
              <Smartphone className="w-4 h-4 text-[#007AFF] dark:text-[#0A84FF] shrink-0" />
              <span>Open your free GitHub Pages (or public) URL directly in <strong className="font-semibold text-slate-900 dark:text-white">Safari</strong> on iPhone.</span>
            </li>
            <li className="flex items-center gap-2.5">
              <Share className="w-4 h-4 text-[#007AFF] dark:text-[#0A84FF] shrink-0" />
              <span>Tap the Share button in Safari&apos;s bottom toolbar.</span>
            </li>
            <li className="flex items-center gap-2.5">
              <PlusSquare className="w-4 h-4 text-[#007AFF] dark:text-[#0A84FF] shrink-0" />
              <span>Tap &ldquo;Add to Home Screen&rdquo;.</span>
            </li>
            <li className="flex items-center gap-2.5">
              <ToggleRight className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Verify <strong className="font-semibold text-slate-900 dark:text-white">&ldquo;Open as Web App&rdquo;</strong> is switched ON, then tap Add so it launches full-screen offline.</span>
            </li>
          </ol>
        </div>
      </div>

      {/* Training & Display Preferences */}
      <div className="bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800/80">
        {/* Screen Size Mode */}
        <div className="p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 dark:text-white">Screen Size Mode</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Lock layout &amp; Dynamic Island safe areas for iPhone 14 Pro ({typeof window !== 'undefined' ? `${window.innerWidth}×${window.innerHeight}` : '393×852'})
              </p>
            </div>
            {typeof window !== 'undefined' && (
              <span className="shrink-0 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#1D2330] text-[10px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                {window.innerWidth}×{window.innerHeight}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {SCREEN_MODE_OPTIONS.map((opt) => {
              const active = settings.iphoneScreenMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onUpdateSettings({ iphoneScreenMode: opt.id })}
                  className={`min-h-[48px] px-3 py-2 rounded-xl border text-left transition-colors ${
                    active
                      ? 'bg-[#007AFF]/10 dark:bg-[#0A84FF]/15 border-[#007AFF] dark:border-[#0A84FF] text-[#007AFF] dark:text-[#0A84FF]'
                      : 'bg-slate-50 dark:bg-[#1D2330] border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#262E3F]'
                  }`}
                >
                  <p className="text-xs font-semibold leading-tight truncate">{opt.label}</p>
                  <p className="mt-0.5 text-[10px] font-mono opacity-80 leading-tight truncate">
                    {opt.spec}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Weight Unit */}
        <div className="p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900 dark:text-white">Added Weight Unit</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">Used for weighted dips, pull-ups, and vests</p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#1D2330] rounded-xl shrink-0">
            {(['kg', 'lbs'] as const).map((unit) => (
              <button
                key={unit}
                type="button"
                onClick={() => onUpdateSettings({ weightUnit: unit })}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-mono font-semibold transition-colors ${
                  settings.weightUnit === unit
                    ? 'bg-white dark:bg-[#2A3142] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {unit}
              </button>
            ))}
          </div>
        </div>

        {/* Default Rest Duration */}
        <div className="p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900 dark:text-white">Default Rest Timer</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">Quick-rest duration after logging a set</p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#1D2330] rounded-xl shrink-0">
            {[60, 90, 120].map((secs) => (
              <button
                key={secs}
                type="button"
                onClick={() => onUpdateSettings({ defaultRestSeconds: secs })}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-mono font-semibold tabular-nums transition-colors ${
                  settings.defaultRestSeconds === secs
                    ? 'bg-white dark:bg-[#2A3142] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {secs}s
              </button>
            ))}
          </div>
        </div>

        {/* Daily Set Goal */}
        <div className="p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900 dark:text-white">Daily Set Goal</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">Target working sets per session</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({ dailySetGoal: Math.max(5, settings.dailySetGoal - 3) })
              }
              aria-label="Decrease daily set goal"
              className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-100 dark:bg-[#1D2330] text-slate-900 dark:text-white font-semibold text-base"
            >
              -
            </button>
            <span className="w-10 text-center text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
              {settings.dailySetGoal}
            </span>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({ dailySetGoal: Math.min(40, settings.dailySetGoal + 3) })
              }
              aria-label="Increase daily set goal"
              className="min-w-[44px] min-h-[44px] rounded-xl bg-slate-100 dark:bg-[#1D2330] text-slate-900 dark:text-white font-semibold text-base"
            >
              +
            </button>
          </div>
        </div>

        {/* Theme */}
        <div className="p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900 dark:text-white">Appearance</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">iPhone 14 OLED dark or daylight mode</p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#1D2330] rounded-xl shrink-0">
            <button
              type="button"
              onClick={() => onUpdateSettings({ theme: 'light' })}
              className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg text-xs font-medium transition-colors ${
                settings.theme === 'light'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>Light</span>
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ theme: 'dark' })}
              className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg text-xs font-medium transition-colors ${
                settings.theme === 'dark'
                  ? 'bg-[#2A3142] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>Dark</span>
            </button>
          </div>
        </div>

        {/* Sound & Tactile Feedback */}
        <div className="p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {settings.soundEnabled ? (
              <Volume2 className="w-4 h-4 text-[#007AFF] dark:text-[#0A84FF] shrink-0" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-400 shrink-0" />
            )}
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">Tactile Chimes</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Audio &amp; haptic cue on set &amp; rest end</p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={settings.soundEnabled}
            aria-label="Toggle tactile chimes"
            onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
            className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
              settings.soundEnabled ? 'bg-[#007AFF] dark:bg-[#0A84FF]' : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                settings.soundEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Accessibility Settings */}
      <div className="space-y-2.5">
        <h3 className="px-0.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
          Accessibility
        </h3>
        <div className="bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800/80">
          {/* Text Size */}
          <div className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 dark:text-white">Text Size</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Scale typography for easier reading</p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#1D2330] rounded-xl shrink-0">
              {([
                { id: 'default', label: 'Default' },
                { id: 'large', label: 'Large' },
                { id: 'xlarge', label: 'XL' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ textSize: opt.id })}
                  className={`min-h-[38px] px-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    settings.textSize === opt.id
                      ? 'bg-white dark:bg-[#2A3142] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* High Contrast */}
          <div className="p-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 dark:text-white">High Contrast</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Stronger borders, text contrast, and focus rings</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.highContrast}
              aria-label="Toggle high contrast"
              onClick={() => onUpdateSettings({ highContrast: !settings.highContrast })}
              className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                settings.highContrast ? 'bg-[#007AFF] dark:bg-[#0A84FF]' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                  settings.highContrast ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Bold Text */}
          <div className="p-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 dark:text-white">Bold Text</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Heavier labels for mid-workout legibility</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.boldText}
              aria-label="Toggle bold text"
              onClick={() => onUpdateSettings({ boldText: !settings.boldText })}
              className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                settings.boldText ? 'bg-[#007AFF] dark:bg-[#0A84FF]' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                  settings.boldText ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Larger Touch Targets */}
          <div className="p-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 dark:text-white">Larger Touch Targets</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Bigger set buttons &amp; timers (54px+) for easier tapping</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.largeTapTargets}
              aria-label="Toggle larger touch targets"
              onClick={() => onUpdateSettings({ largeTapTargets: !settings.largeTapTargets })}
              className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                settings.largeTapTargets ? 'bg-[#007AFF] dark:bg-[#0A84FF]' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                  settings.largeTapTargets ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Reduce Motion */}
          <div className="p-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 dark:text-white">Reduce Motion</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Disable transitions, spring scaling, and smooth scroll</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.reduceMotion}
              aria-label="Toggle reduce motion"
              onClick={() => onUpdateSettings({ reduceMotion: !settings.reduceMotion })}
              className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                settings.reduceMotion ? 'bg-[#007AFF] dark:bg-[#0A84FF]' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                  settings.reduceMotion ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Spoken Workout Cues */}
          <div className="p-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 dark:text-white">Spoken Workout Cues</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Speak set logs, timer finishes, XP, and level-ups aloud</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.spokenCues}
              aria-label="Toggle spoken workout cues"
              onClick={() => onUpdateSettings({ spokenCues: !settings.spokenCues })}
              className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                settings.spokenCues ? 'bg-[#007AFF] dark:bg-[#0A84FF]' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                  settings.spokenCues ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>
      </div>

      {/* Data Controls */}
      <div className="space-y-3">
        <h3 className="px-0.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
          Data Controls
        </h3>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onExportData}
            className="cadence-tap-target min-h-[48px] px-4 rounded-xl bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 text-slate-800 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-[#1D2330] transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>Export Log</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setConfirmResetEverything(false);
              setConfirmResetWorkouts(true);
            }}
            className="cadence-tap-target min-h-[48px] px-4 rounded-xl bg-white dark:bg-[#151922] border border-slate-200/80 dark:border-slate-800/80 text-slate-800 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-[#1D2330] transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Restore Sample Data</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setConfirmResetWorkouts(false);
            setConfirmResetEverything(true);
          }}
          className="cadence-tap-target w-full min-h-[48px] px-4 rounded-xl bg-white dark:bg-[#151922] border border-rose-200/90 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 text-xs font-semibold inline-flex items-center justify-center gap-2 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
        >
          <Trash2 className="w-4 h-4" />
          <span>Reset Everything</span>
        </button>

        {confirmResetWorkouts && (
          <div
            role="alertdialog"
            aria-labelledby="confirm-reset-workouts-title"
            className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 p-4 space-y-3"
          >
            <div>
              <p
                id="confirm-reset-workouts-title"
                className="text-sm font-semibold text-amber-950 dark:text-amber-200"
              >
                Are you sure you want to restore sample workouts?
              </p>
              <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                This restores the starter sample exercises, weekly schedule, timer logs, and settings.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmResetWorkouts(false)}
                className="cadence-tap-target flex-1 min-h-[48px] px-4 rounded-xl bg-white dark:bg-[#1D2330] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-[#262E3F] transition-colors whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetDemoData();
                  setConfirmResetWorkouts(false);
                }}
                className="cadence-tap-target flex-1 min-h-[48px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                Restore Samples
              </button>
            </div>
          </div>
        )}

        {confirmResetEverything && (
          <div
            role="alertdialog"
            aria-labelledby="confirm-reset-everything-title"
            className="rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 p-4 space-y-3"
          >
            <div>
              <p
                id="confirm-reset-everything-title"
                className="text-sm font-semibold text-rose-900 dark:text-rose-200"
              >
                Are you sure you want to reset everything?
              </p>
              <p className="mt-0.5 text-xs text-rose-700 dark:text-rose-300 leading-relaxed">
                This permanently clears all logged workouts, XP &amp; rank (back to Lv. 1 Novice), timer sessions, skill notes, Coach chat, schedule, and settings while keeping your login account.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={isResettingAll}
                onClick={() => setConfirmResetEverything(false)}
                className="cadence-tap-target flex-1 min-h-[48px] px-4 rounded-xl bg-white dark:bg-[#1D2330] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-[#262E3F] transition-colors whitespace-nowrap"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isResettingAll}
                onClick={async () => {
                  setIsResettingAll(true);
                  try {
                    await onResetEverything();
                  } finally {
                    setIsResettingAll(false);
                    setConfirmResetEverything(false);
                  }
                }}
                className="cadence-tap-target flex-1 min-h-[48px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                {isResettingAll ? 'Resetting…' : 'Confirm Reset All'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

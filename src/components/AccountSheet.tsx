import React, { useEffect, useState } from 'react';
import { CheckCircle2, Cloud, LogOut, RefreshCw, Sparkles, UserCheck, X } from 'lucide-react';
import { authSyncProvider } from '../services/authSync';
import type { AuthUser, CadenceUserState } from '../types/cadence';

interface AccountSheetProps {
  isOpen: boolean;
  user: AuthUser | null;
  lastSyncedAt: string | null;
  isSyncing: boolean;
  onClose: () => void;
  onAuthenticated: (user: AuthUser, serverState: CadenceUserState | null, mode: 'signin' | 'signup') => void;
  onSignedOut: () => void;
  onSyncNow: () => Promise<void>;
  getCurrentStateSnapshot: () => CadenceUserState;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const AccountSheet: React.FC<AccountSheetProps> = ({
  isOpen,
  user,
  lastSyncedAt,
  isSyncing,
  onClose,
  onAuthenticated,
  onSignedOut,
  onSyncNow,
  getCurrentStateSnapshot,
}) => {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setPassword('');
      setConfirmSignOut(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (mode === 'signup' && !cleanName) {
      setError('Please enter your display name.');
      return;
    }
    if (!cleanEmail || !password) {
      setError('Please enter both your email address and password.');
      return;
    }
    if (!EMAIL_RE.test(cleanEmail)) {
      setError('Please enter a valid email address (for example, name@example.com).');
      return;
    }
    if (mode === 'signup' && password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const result =
        mode === 'signup'
          ? await authSyncProvider.signUp({
              name: cleanName,
              email: cleanEmail,
              password,
              initialState: getCurrentStateSnapshot(),
            })
          : await authSyncProvider.signIn({
              email: cleanEmail,
              password,
            });

      onAuthenticated(result.user, result.state ?? null, mode);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuestMode = async () => {
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const result = await authSyncProvider.continueAsGuest(getCurrentStateSnapshot());
      onAuthenticated(result.user, result.state, 'signup');
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to start guest session.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await authSyncProvider.signOut();
      onSignedOut();
      setConfirmSignOut(false);
      onClose();
    } catch {
      setError('Unable to sign out right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const formattedSyncTime = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-sheet-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#151922] border-t sm:border border-slate-200 dark:border-slate-800 p-5 sm:p-6 pb-[calc(1.75rem+env(safe-area-inset-bottom,0px))] sm:pb-6 shadow-2xl max-h-[90dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mb-5 sm:hidden" />

        <div className="flex items-center justify-between gap-4 mb-5">
          <div>
            <h3 id="account-sheet-title" className="text-lg font-semibold text-slate-900 dark:text-white">
              {user ? 'Cadence Account' : mode === 'signin' ? 'Sign In to Cadence' : 'Create Cadence Account'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {user
                ? 'Sync workouts, XP, ranks, and skill ladders across sessions'
                : 'Save your workouts, XP, ranks, and custom ladders to your account'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {user ? (
          <div className="space-y-4">
            <div className="rounded-2xl bg-slate-50 dark:bg-[#1D2330] p-4 space-y-2">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-[#007AFF] dark:bg-[#0A84FF] text-white font-bold text-base flex items-center justify-center shrink-0">
                  {user.name.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {user.name}
                    </p>
                    {user.isGuest && (
                      <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 shrink-0">
                        Demo
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{user.email}</p>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    {isSyncing
                      ? 'Syncing progress…'
                      : user.isGuest
                        ? 'Demo mode active (local sync)'
                        : 'Account sync active'}
                  </span>
                </span>
                {formattedSyncTime && (
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    Saved {formattedSyncTime}
                  </span>
                )}
              </div>
            </div>

            {error && (
              <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 rounded-xl px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="button"
              disabled={isSyncing}
              onClick={() => void onSyncNow()}
              className="cadence-tap-target w-full min-h-[48px] px-4 rounded-xl bg-[#007AFF] hover:bg-[#0066D6] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Syncing…' : 'Sync Progress Now'}</span>
            </button>

            {confirmSignOut ? (
              <div
                role="alertdialog"
                className="rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 p-3.5 space-y-3"
              >
                <p className="text-xs font-semibold text-rose-900 dark:text-rose-200">
                  Are you sure you want to sign out? Your saved progress remains safely stored in your account.
                </p>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setConfirmSignOut(false)}
                    className="flex-1 min-h-[44px] px-3 rounded-xl bg-white dark:bg-[#1D2330] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleSignOut()}
                    className="flex-1 min-h-[44px] px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                  >
                    Sign Out
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmSignOut(true)}
                className="cadence-tap-target w-full min-h-[48px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1D2330] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-[#1D2330] rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setError(null);
                }}
                className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'signin'
                    ? 'bg-white dark:bg-[#2A3142] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError(null);
                }}
                className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'signup'
                    ? 'bg-white dark:bg-[#2A3142] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Create Account
              </button>
            </div>

            {mode === 'signup' && (
              <div>
                <label htmlFor="auth-name" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                  Display Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex"
                  className="w-full min-h-[48px] px-4 rounded-xl bg-slate-100 dark:bg-[#1D2330] text-slate-900 dark:text-white text-base border border-transparent focus:border-[#007AFF] focus:bg-white dark:focus:bg-[#151922] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="athlete@example.com"
                className="w-full min-h-[48px] px-4 rounded-xl bg-slate-100 dark:bg-[#1D2330] text-slate-900 dark:text-white text-base border border-transparent focus:border-[#007AFF] focus:bg-white dark:focus:bg-[#151922] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full min-h-[48px] px-4 rounded-xl bg-slate-100 dark:bg-[#1D2330] text-slate-900 dark:text-white text-base border border-transparent focus:border-[#007AFF] focus:bg-white dark:focus:bg-[#151922] focus:outline-none"
              />
            </div>

            {error && (
              <p
                role="alert"
                className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 rounded-xl px-3 py-2"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="cadence-tap-target w-full min-h-[48px] rounded-xl bg-[#007AFF] hover:bg-[#0066D6] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              {mode === 'signup' ? <Cloud className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
              <span>
                {submitting
                  ? mode === 'signup'
                    ? 'Creating Account…'
                    : 'Signing In…'
                  : mode === 'signup'
                    ? 'Create Account & Save Progress'
                    : 'Sign In & Load Progress'}
              </span>
            </button>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleGuestMode()}
                className="cadence-tap-target w-full min-h-[44px] rounded-xl bg-slate-100 dark:bg-[#1D2330] hover:bg-slate-200 dark:hover:bg-[#262E3F] text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#007AFF] dark:text-[#0A84FF]" />
                <span>Continue in Demo / Guest Mode</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

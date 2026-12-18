import React from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

if (import.meta.env.PROD) {
  try {
    registerSW({
      immediate: true,
      onRegisterError() {
        // Ignore service worker registration errors in restricted mobile WebViews
      },
    });
  } catch {
    // Continue without SW if browser restricts registration
  }
} else if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  // Unregister any stale dev-sw.js that can interfere with iOS Safari preview loading
  navigator.serviceWorker
    .getRegistrations()
    .then((regs) => {
      for (const reg of regs) {
        void reg.unregister();
      }
    })
    .catch(() => {});
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class MobileSafeErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh bg-[#F5F6F8] dark:bg-[#0B0D12] text-slate-900 dark:text-white flex items-center justify-center p-6">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#151922] border border-slate-200 dark:border-slate-800 p-6 text-center space-y-4 shadow-sm">
            <h1 className="text-lg font-bold">Cadence hit a display hiccup</h1>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Tap reload below to refresh the screen cleanly. Your workout progress stays saved.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[48px] rounded-xl bg-[#007AFF] text-white text-sm font-semibold"
            >
              Reload Cadence
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <MobileSafeErrorBoundary>
    <App />
  </MobileSafeErrorBoundary>
);

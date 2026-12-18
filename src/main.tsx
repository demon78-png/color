import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/shared/ErrorBoundary.tsx';
import './index.css';

declare global {
  interface Window {
    __CSG_BOOTED__?: boolean;
  }
}

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  if (import.meta.env.DEV) {
    // Ensure stale VitePWA dev service workers never serve cached modules or blank pages during development.
    void navigator.serviceWorker
      .getRegistrations()
      .then((registrations) =>
        Promise.all(registrations.map((registration) => registration.unregister())),
      )
      .catch(() => undefined);

    if ('caches' in window) {
      void window.caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter(
                (key) =>
                  key.includes('workbox') ||
                  key.includes('app-local-runtime') ||
                  key.includes('precache'),
              )
              .map((key) => window.caches.delete(key)),
          ),
        )
        .catch(() => undefined);
    }
  } else {
    const UPDATE_CHECK_MIN_INTERVAL_MS = 30 * 60 * 1000;
    let lastUpdateCheckAt = Date.now();
    let swRegistration: ServiceWorkerRegistration | undefined;

    try {
      const updateSW = registerSW({
        immediate: true,
        onRegisteredSW(_swUrl, registration) {
          swRegistration = registration;
        },
        onNeedRefresh() {
          window.dispatchEvent(new CustomEvent('csg:pwa-update-available'));
        },
      });

      const maybeCheckForUpdate = () => {
        if (!swRegistration || !navigator.onLine) return;
        if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
        const now = Date.now();
        if (now - lastUpdateCheckAt < UPDATE_CHECK_MIN_INTERVAL_MS) return;
        lastUpdateCheckAt = now;
        void swRegistration.update().catch(() => undefined);
      };

      document.addEventListener('visibilitychange', maybeCheckForUpdate);
      window.addEventListener('online', maybeCheckForUpdate);

      window.addEventListener('csg:pwa-apply-update', () => {
        void updateSW(true);
      });
    } catch {
      // Ignore service worker registration errors in restricted iframe/browser contexts
    }
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  window.__CSG_BOOTED__ = true;
  createRoot(rootEl).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>,
  );
}

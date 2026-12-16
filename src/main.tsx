import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/shared/ErrorBoundary.tsx';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const UPDATE_CHECK_MIN_INTERVAL_MS = 30 * 60 * 1000;
  let lastUpdateCheckAt = Date.now();
  let swRegistration: ServiceWorkerRegistration | undefined;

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
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);

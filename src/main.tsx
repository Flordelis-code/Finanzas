import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import { App } from './app/App';
import { ensureSeed } from './data/seed';
import { refreshQuotes } from './fx/quotes';
import { runRecurring } from './data/templates';
import { todayISO } from './ui/dates';

registerSW({ immediate: true });

// Sin zoom con dos dedos (iPhone ignora a veces user-scalable=no) ni con Ctrl+rueda en la compu.
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
}
document.addEventListener(
  'touchmove',
  (e) => {
    if (e.touches.length > 1) e.preventDefault();
  },
  { passive: false },
);
window.addEventListener(
  'wheel',
  (e) => {
    if (e.ctrlKey) e.preventDefault();
  },
  { passive: false },
);

// Pedimos almacenamiento persistente para que el navegador no borre IndexedDB.
void navigator.storage?.persist?.();

// Cotizaciones en segundo plano (sin bloquear el arranque).
void refreshQuotes();
window.addEventListener('online', () => void refreshQuotes());

// Recurrentes automáticas: al abrir y cada vez que la app vuelve a primer plano.
const tick = () => void runRecurring(todayISO());
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && tick());

void ensureSeed().finally(() => {
  tick();
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});

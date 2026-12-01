import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import { App } from './app/App';
import { ensureSeed } from './data/seed';

registerSW({ immediate: true });

// Pedimos almacenamiento persistente para que el navegador no borre IndexedDB.
void navigator.storage?.persist?.();

void ensureSeed().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});

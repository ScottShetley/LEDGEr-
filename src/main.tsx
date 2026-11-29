import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import 'leaflet/dist/leaflet.css';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Register Service Worker for PWA offline capabilities and immediately check for updates
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((registration) => {
        registration.update().catch(() => {});
        if (process.env.NODE_ENV === 'production') {
          console.log('Tactical PWA ServiceWorker registered successfully:', registration.scope);
        } else {
          console.log('PWA ServiceWorker ready:', registration.scope);
        }
      })
      .catch((err) => {
        if (process.env.NODE_ENV === 'production') {
          console.warn('ServiceWorker registration error:', err);
        }
      });
  });
}


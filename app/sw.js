// Service worker: fa funzionare K-alendar anche senza connessione.
// - con la connessione si scarica sempre la versione più nuova di app e dati, e se ne tiene una copia;
// - senza connessione si usa l'ultima copia salvata.

const VERSION = 'k-alendar-0.13.0';
const SHELL = [
  './',
  'index.html',
  'css/style.css',
  'js/main.js',
  'js/core.js',
  'js/store.js',
  'js/i18n.js',
  'js/guide.js',
  'js/events.js',
  'js/reminders.js',
  'js/reports.js',
  'js/facts.js',
  'js/labels.js', 'js/widget-style.js',
  'icon.svg',
  'apple-touch-icon.png',
  'icon-192.png',
  'icon-512.png',
  'manifest.webmanifest',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.includes('/cal/')) return; // calendari in abbonamento: solo dalla rete
  // prima la rete (così si vede subito la versione nuova), poi la copia salvata se si è offline
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true })),
  );
});

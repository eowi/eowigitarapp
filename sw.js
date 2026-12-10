const CACHE_NAME = 'kozmos-asistan-v17';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css',
  './js/app.js',
  './js/data/kozmosSpec.js',
  './js/data/starterPresets.js',
  './js/modules/storage.js',
  './js/modules/geminiService.js',
  './js/modules/kozmosUI.js',
  './js/modules/playSheet.js',
  './js/modules/audioEngine.js',
  './js/modules/tuner.js',
  './js/modules/metronome.js',
  './js/modules/musicTheory.js',
  './js/modules/chordDiagram.js',
  './js/modules/fretboardUI.js',
  './js/modules/repertoireUI.js',
  './js/modules/wakeLock.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Never intercept API / Worker / external requests
  if (url.origin !== self.location.origin || url.hostname.includes('googleapis.com')) {
    return;
  }

  if (event.request.method !== 'GET') return;

  // Network-First strategy: always grab fresh updates when online, fall back to cache offline
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});

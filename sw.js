// Offline cache pro mobilní instalaci (PWA). Při změně souborů zvyš verzi.
const CACHE = 'chronozona-v8';
const FILES = ['./', './index.html', './manifest.webmanifest', './js/engine.js', './js/villageData.js', './js/stranitex.js', './js/world.js', './js/game.js', './js/minigames.js', './js/commentator.js', './js/main.js', './js/open.js', './js/gfx.js', './js/mx.js',
  './assets/mapa.jpg', './assets/rg_avatar.jpg', './assets/rg_logo.png', './assets/icon-192.png', './assets/icon-512.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request))));

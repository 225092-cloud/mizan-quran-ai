/**
 * Mizan Quran AI — Service Worker (Web Push + audio cache)
 * Location: project root (served as /sw.js)
 */
const CACHE = 'miza-audio-v1';
const AUDIO_FILES = ['assets/audio/salawat-ar-male.mp3'];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.all(AUDIO_FILES.map((u) => cache.add(u).catch(() => {})))
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Cache-first for the saved voice recording only (no other request is touched)
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin === self.location.origin && url.pathname.endsWith('/salawat-ar-male.mp3')) {
    event.respondWith(
      caches.match(event.request).then((hit) => hit || fetch(event.request))
    );
  }
});

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = {}; }
  const title = data.title || 'ميزان';
  const options = {
    body: data.body || '',
    dir: 'rtl',
    lang: 'ar',
    tag: data.tag || 'miza-reminder',
    renotify: true,
    data: { url: data.url || './index.html', kind: data.kind || '' }
  };

  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    // If the app is open and visible, the page's own timer already shows the reminder.
    if (wins.some((w) => w.visibilityState === 'visible')) return;
    await self.registration.showNotification(title, options);
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || './index.html';
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if ('focus' in w) return w.focus();
    }
    if (self.clients.openWindow) return self.clients.openWindow(target);
  })());
});

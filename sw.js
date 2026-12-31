/* Traversen-Scanner – Service Worker: immer zuerst aus dem Netz laden (Updates sofort sichtbar),
   ohne Netz die zuletzt geladene Version. Live-Verbindungen und fremde Adressen (Firebase, ntfy) werden nie zwischengespeichert. */
const CACHE = 'traversen-scanner-v1';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './qr-lesen.js'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).catch(() => {})); });
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('traversen-scanner-') && k !== CACHE).map(k => caches.delete(k))))
    .catch(() => {}).then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  try { if (new URL(req.url).origin !== self.location.origin) return; } catch (x) { return; }
  if (/\.(onnx|wasm|mjs)$/.test(new URL(req.url).pathname)) return;   // Texterkennung: speichert die App selbst
  if ((req.headers.get('accept') || '').indexOf('text/event-stream') >= 0) return;
  const net = fetch(req).then(res => {
    if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); }
    return res;
  });
  const old = () => caches.match(req, { ignoreSearch: true }).then(m => m || (req.mode === 'navigate' ? caches.match('./index.html') : undefined));
  // 2026-12-31 d: Netz da, aber es kommt nichts an (schwaches WLAN): nach 4 Sekunden mit der gespeicherten Version starten, statt minutenlang leer zu bleiben.
  // Nur für die Seite selbst und Skripte – die Suche nach einer neuen Version fragt weiter immer das Netz.
  const slow = req.mode === 'navigate' || req.destination === 'script' ? new Promise(r => setTimeout(r, 4000)).then(old).catch(() => undefined).then(m => m || net) : net;
  e.waitUntil(net.catch(() => {}));
  e.respondWith(Promise.race([net, slow]).catch(() => old().then(m => m || Response.error())));
});

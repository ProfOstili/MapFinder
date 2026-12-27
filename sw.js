// Service worker: rende MapFinder installabile e utilizzabile senza internet.
// Strategia "prima la rete": online prende sempre la versione aggiornata (e la mette
// in cache); offline usa l'ultima copia salvata. Mappe e salvataggi non passano di qui:
// stanno nella cartella MapFinder sul PC.

const CACHE = 'mapfinder-app';
const FILE = [
  './',
  'index.html',
  'giocatori.html',
  'manifest.webmanifest',
  'css/stile.css',
  'js/backup.js',
  'js/bottino.js',
  'js/calibrazione.js',
  'js/cartella.js',
  'js/config.js',
  'js/dati.js',
  'js/diario.js',
  'js/editor.js',
  'js/gruppo.js',
  'js/negozio.js',
  'js/schede.js',
  'js/ping.js',
  'js/iniziativa.js',
  'js/ricordare.js',
  'js/porte.js',
  'js/sessione.js', 'js/quest.js',
  'js/geometria.js',
  'js/giocatori.js',
  'js/immagine.js',
  'js/installa.js',
  'js/master.js',
  'js/nebbia.js',
  'js/orologio.js',
  'js/salvataggio.js',
  'js/stato.js',
  'icone/apple-touch-icon.png',
  'icone/favicon-32.png',
  'icone/icona-192.png',
  'icone/icona-512.png',
  'icone/icona-maschera-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const risposta = await fetch(r, { cache: 'no-cache' });
      if (risposta.ok) cache.put(r, risposta.clone());
      return risposta;
    } catch {
      const copia = await cache.match(r, { ignoreSearch: true });
      if (copia) return copia;
      throw new Error('offline e non in cache');
    }
  })());
});

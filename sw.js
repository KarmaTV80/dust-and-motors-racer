// Dust & Motors: service worker per giocare anche senza connessione.
// Il gioco (index.html) viene preso dalla rete quando c'è, così gli aggiornamenti arrivano subito;
// offline si usa la copia salvata. Motore 3D, font e icone si salvano al primo avvio e poi restano.
const CACHE = 'dust-motors-v12';   // v12: foto di caricamento rifatte (gomme fuori dalla carrozzeria), fisica3d con tampone posteriore
const CORE = [
  './',
  './index.html',
  './fisica3d.js',
  './alieni.js',
  './navicelle.js',
  './texture/roccia.webp',
  './texture/asfalto.webp',
  './texture/asfalto_danni.webp',
  './texture/sasso.webp',
  './texture/muro.webp',
  './texture/ghiaia.webp',
  './texture/neve.webp',
  './texture/coppi.webp',
  './texture/tegole.webp',
  './texture/ardesia.webp',
  './texture/assi.webp',
  './texture/corteccia_pino.webp',
  './texture/corteccia_abete.webp',
  './texture/corteccia_quercia.webp',
  './texture/corteccia_ulivo.webp',
  './texture/corteccia_palma.webp',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './anteprime-menu/pilota.webp',
  './anteprime-menu/comandi.webp',
  './anteprime-menu/schermo.webp',
  './anteprime-menu/record.webp',
  './anteprime-menu/garage.webp',
  './anteprime-stage/stage-16.webp',
  './anteprime-stage/stage-17.webp',
  './anteprime-stage/stage-18.webp',
  './anteprime-stage/stage-19.webp',
  './anteprime-stage/stage-20.webp',
  './anteprime-stage/stage-21.webp',
  './anteprime-stage/stage-22.webp',
  './anteprime-stage/stage-23.webp',
  './anteprime-stage/stage-24.webp',
  './anteprime-stage/stage-25.webp',
  './anteprime-stage/stage-28.webp',
  './anteprime-stage/stage-14.webp',
  './anteprime-stage/stage-26.webp',
  './anteprime-stage/stage-27.webp',
  './anteprime-stage/stage-15.webp',
  './caricamento/copertina.webp',
  './caricamento/logo.webp',
  './caricamento/karma.webp',
  './caricamento/stage-16.webp',
  './caricamento/stage-17.webp',
  './caricamento/stage-18.webp',
  './caricamento/stage-19.webp',
  './caricamento/stage-20.webp',
  './caricamento/stage-21.webp',
  './caricamento/stage-22.webp',
  './caricamento/stage-23.webp',
  './caricamento/stage-24.webp',
  './caricamento/stage-25.webp',
  './caricamento/stage-28.webp',
  './caricamento/stage-14.webp',
  './caricamento/stage-26.webp',
  './caricamento/stage-27.webp',
  './caricamento/stage-15.webp'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      // (le risorse di altri siti arrivano "opache": cache.add le rifiuta, quindi si scaricano e si salvano a mano)
      .then(c => Promise.all(CORE.map(u => {
        const req = new Request(u, { mode: u.startsWith('http') ? 'no-cors' : 'same-origin' });
        return fetch(req).then(res => (res.ok || res.type === 'opaque') ? c.put(u, res) : null).catch(() => {});
      })))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Le musiche si caricano "a pezzi" (richieste Range del lettore audio): il file intero si scarica e si
// salva la prima volta, poi i pezzi richiesti si ritagliano dalla copia salvata (funziona anche offline).
async function rangeResponse(req) {
  const cache = await caches.open(CACHE);
  let full = await cache.match(req.url);
  if (!full) {
    const r = await fetch(req.url);
    if (!r.ok) return r;
    await cache.put(req.url, r.clone());
    full = r;
  }
  const buf = await full.arrayBuffer(), size = buf.byteLength;
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '');
  let start = 0, end = size - 1;
  if (m && m[1] !== '') { start = parseInt(m[1], 10); if (m[2] !== '') end = Math.min(parseInt(m[2], 10), size - 1); }
  else if (m && m[2] !== '') { start = Math.max(0, size - parseInt(m[2], 10)); }   // ultimi N byte
  return new Response(buf.slice(start, end + 1), {
    status: 206, statusText: 'Partial Content',
    headers: {
      'Content-Type': full.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Range': 'bytes ' + start + '-' + end + '/' + size,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes'
    }
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (req.headers.has('range')) { e.respondWith(rangeResponse(req).catch(() => fetch(req))); return; }
  const url = new URL(req.url);
  const isPage = req.mode === 'navigate' || (url.origin === location.origin && url.pathname.endsWith('.html'));
  // modelli 3D (.glb) e motori registrati (cartella motori): anche loro prima dalla rete, così quando un
  // file viene aggiornato arriva quello nuovo (offline la copia salvata)
  if (url.origin === location.origin && (url.pathname.endsWith('.glb') || url.pathname.includes('/motori/'))) {
    e.respondWith(
      fetch(req)
        .then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; })
        .catch(() => caches.match(req))
    );
    return;
  }
  if (isPage) {
    // prima la rete (versione aggiornata), poi la copia salvata
    e.respondWith(
      fetch(req)
        .then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./index.html', copy)); return res; })
        .catch(() => caches.match('./index.html').then(r => r || caches.match('./')))
    );
    return;
  }
  // tutto il resto: prima la copia salvata, poi la rete (e si salva per la prossima volta)
  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res && (res.ok || res.type === 'opaque')) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    // (senza rete va bene anche la copia salvata con un altro ?v=)
    }).catch(e => caches.match(req, { ignoreSearch: true }).then(r => { if (r) return r; throw e; })))
  );
});

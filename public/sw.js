// TriviGalaxia — service worker.
// Estrategia: SIEMPRE red primero (revalidando con el servidor: `cache: 'no-cache'`), y la caché solo como
// respaldo cuando no hay conexión. Así la app nunca se queda atascada en una versión vieja:
//   · cada respuesta buena de la red sustituye a la copia guardada, si ha cambiado (lo dice su ETag);
//   · al publicar un SW nuevo (cambia VERSION o cualquier byte de este archivo) se activa al momento
//     (skipWaiting + clients.claim) y se borran las cachés de versiones anteriores;
//   · /api, /ws y /healthz jamás pasan por la caché;
//   · las imágenes y los sonidos de las preguntas (/img/q, /img/foto, /snd/q, /snd/audio) no cambian nunca: los lleva la
//     caché normal del navegador, y también los dibujos y la música de /torres (docs/TORRES.md §6) y todo /birds, que son 30 MB (docs/BIRDS.md §5). Pasarlos por aquí los volvería a pedir (adiós precarga) y dejaría copia de lo de los profes.
// Si algo fuera mal, visitar /?sw=off desregistra el SW y vacía las cachés (lo hace app.js).

const VERSION = 'v2';
const CACHE = `trivigalaxia-${VERSION}`;
const PAGE = '/index.html?precarga=1';      // la página, con la lista de todo lo que hace falta para arrancar (server/lib/preloads.js)
const NET_TIMEOUT_MS = 6000;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    try {
      const page = await fetch(PAGE, { cache: 'reload' });
      if (page.ok) await (await caches.open(CACHE)).put('/index.html', page);
    } catch { /* sin red al instalar: se llenará con el uso */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n.startsWith('trivigalaxia-') && n !== CACHE).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
  if (event.data?.keep) event.waitUntil(keep(event.data.keep));
  if (event.data === 'clearCaches') event.waitUntil(caches.keys().then((ns) => Promise.all(ns.map((n) => caches.delete(n)))));
});

/** Lo que nunca pasa por la caché: la API, la sonda de «¿ha vuelto la conexión?» (una copia mentiría), este archivo y las imágenes y los sonidos de las preguntas y del juego de torres, y Multiplica Birds entero. */
const isLive = (url) => url.origin !== self.location.origin || url.pathname === '/api' || url.pathname.startsWith('/api/') || url.pathname.startsWith('/ws')
  || url.pathname === '/sw.js' || url.pathname === '/healthz' || /^\/(maps|img\/(q|foto)|snd\/(q|audio)|torres\/(dibujos|musica)|birds)\//.test(url.pathname);

/**
 * En la primera visita todo se descarga antes de que este archivo mande, y no quedaría copia de nada: la página dice qué ha
 * usado (app.js) y se guarda desde la caché del navegador. Sin esto, recargar con el servidor apagado deja la pantalla vacía.
 */
async function keep(urls) {
  const cache = await caches.open(CACHE);
  await Promise.all([...new Set(urls)].filter((url) => !isLive(new URL(url))).map(async (url) => {
    if (await cache.match(url)) return;
    const res = await fetch(url, { cache: 'force-cache' });
    if (res.status === 200 && res.type === 'basic') await cache.put(url, res);
  }).map((saved) => saved.catch(() => {})));
}

let lastNews = 0;      // la última vez que la red ha contestado a algo

/**
 * Espera a `promise` mientras la red dé señales de vida: se rinde tras `ms` sin que llegue NADA. Al abrir, el juego pide más de cien
 * archivos a la vez; con la red lenta, los últimos esperan su turno, y darles la copia de antes mezclaría dos versiones al actualizar.
 */
function whileAlive(promise, ms) {
  const asked = Date.now();
  return new Promise((resolve, reject) => {
    let timer;
    const check = () => {
      const left = Math.max(asked, lastNews) + ms - Date.now();
      if (left > 0) timer = setTimeout(check, left); else reject(new Error('timeout'));
    };
    check();
    promise.finally(() => clearTimeout(timer)).then(resolve, reject);
  });
}

/** ¿Es lo mismo que ya está guardado? Volver a escribirlo todo en cada visita era casi la mitad del trabajo de este archivo. */
const unchanged = (res, copy) => !!copy && !!res.headers.get('etag') && res.headers.get('etag') === copy.headers.get('etag');

async function networkFirst(request, { navigation = false } = {}) {
  const cache = await caches.open(CACHE);
  const key = navigation ? '/index.html' : request;
  let cached = await cache.match(key, { ignoreSearch: navigation });
  if (navigation && !await cache.match('/js/app.js')) cached = undefined;   // la página sola, sin el programa, no sirve de copia
  const net = fetch(navigation ? new Request(PAGE, { cache: 'no-cache', credentials: 'same-origin' }) : new Request(request, { cache: 'no-cache' }))
    .then((res) => {
      lastNews = Date.now();
      // solo se guardan respuestas completas y correctas del propio origen
      if (res && res.ok && res.status === 200 && res.type === 'basic' && !unchanged(res, cached)) cache.put(key, res.clone()).catch(() => {});
      return res;
    });
  try {
    // con copia de respaldo no esperamos eternamente a una red muda; sin copia, lo que tarde
    return await (cached ? whileAlive(net, NET_TIMEOUT_MS) : net);
  } catch (err) {
    if (cached) { net.catch(() => {}); return cached; }
    if (navigation) {
      return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MultiGalaxia</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0B1030;color:#fff;font:700 1.2rem system-ui;text-align:center;padding:1rem"><p>Ahora no hay conexión con el juego.<br>En cuanto vuelva, seguimos solos.</p><script>setTimeout(() => location.reload(), 5000)</script>',
        { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }
    throw err;
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (isLive(url)) return;
  if (req.headers.has('range')) return;
  if (req.mode === 'navigate') { event.respondWith(networkFirst(req, { navigation: true })); return; }
  event.respondWith(networkFirst(req));
});

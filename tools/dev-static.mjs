#!/usr/bin/env node
// TriviGalaxia — servidor estático de DESARROLLO (sin dependencias).
// Sirve public/ en /, shared/ en /shared y content/ en /content (solo lectura),
// con los content-type correctos y fallback a index.html para rutas sin extensión.
//
//   node tools/dev-static.mjs [puerto] [--no-stubs] [--strict-csp]
//   PORT=4201 node tools/dev-static.mjs
//
//   http://localhost:4201/#/dev/kit              galería de componentes
//   http://localhost:4201/#/dev/maqueta-inicio   maqueta del centro del juego
//   http://localhost:4201/#/dev/maqueta-partida  maqueta de la pantalla de pregunta
//   http://localhost:4201/dev/art.html           galería de arte
//
// --strict-csp quita 'unsafe-inline' de style-src (comprueba que nada depende de style="" ni de <style> generados).
//
// Extra de desarrollo: si se pide un módulo de vista que todavía no existe
// (/js/views/<algo>.js) responde 200 con un módulo vacío marcado como «pendiente»,
// de modo que el router muestre su pantalla de «en construcción» sin ensuciar la
// consola con un 404. Se desactiva con --no-stubs. /api/me responde 200 { user: null, devStatic: true } y el resto de /api/* 503 JSON.
import http from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const PORT = Number(args.find((a) => /^\d+$/.test(a)) ?? process.env.PORT ?? 4201);
const STUBS = !args.includes('--no-stubs');
const STRICT = args.includes('--strict-csp');

const MOUNTS = [
  ['/shared/', path.join(ROOT, 'shared')],
  ['/content/', path.join(ROOT, 'content')],
  ['/', path.join(ROOT, 'public')],
];

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

// La misma política estricta que tendrá el servidor real: así cualquier inline se detecta ya.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  STRICT ? "style-src 'self'" : "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self' ws: wss:",
  "media-src 'self' data: blob:",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const baseHeaders = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': CSP,
};

async function fileFor(urlPath) {
  for (const [prefix, dir] of MOUNTS) {
    if (!urlPath.startsWith(prefix)) continue;
    const rel = urlPath.slice(prefix.length);
    const abs = path.resolve(dir, rel);
    if (abs !== dir && !abs.startsWith(dir + path.sep)) return null; // nada de ../
    try {
      const st = await stat(abs);
      if (st.isFile()) return { abs, st };
      if (st.isDirectory()) {
        const idx = path.join(abs, 'index.html');
        const st2 = await stat(idx);
        if (st2.isFile()) return { abs: idx, st: st2 };
      }
    } catch { /* siguiente montaje */ }
    if (prefix !== '/') return null;
  }
  return null;
}

function send(res, status, headers, body) {
  res.writeHead(status, { ...baseHeaders, ...headers });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    let p;
    try { p = decodeURIComponent(url.pathname); } catch { return send(res, 400, { 'Content-Type': 'text/plain' }, 'Bad request'); }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      if (p.startsWith('/api/')) {
        return send(res, 503, { 'Content-Type': TYPES['.json'] }, JSON.stringify({ error: { code: 'no_server', message: 'El servidor del juego no está en marcha (modo maqueta).' } }));
      }
      return send(res, 405, { 'Content-Type': 'text/plain' }, 'Method not allowed');
    }
    if (p === '/api/me') {
      // «sin sesión» en modo maqueta (200 para no ensuciar la consola); el cliente puede simular un jugador (session.devMock)
      return send(res, 200, { 'Content-Type': TYPES['.json'] }, JSON.stringify({ user: null, notices: {}, newDay: null, devStatic: true, serverTime: new Date().toISOString() }));
    }
    if (p.startsWith('/api/')) {
      return send(res, 503, { 'Content-Type': TYPES['.json'] }, JSON.stringify({ error: { code: 'no_server', message: 'El servidor del juego no está en marcha (modo maqueta).' } }));
    }
    let found = await fileFor(p);
    const ext = path.extname(p).toLowerCase();
    if (!found && STUBS && /^\/js\/views\/[\w./-]+\.js$/.test(p)) {
      return send(res, 200, { 'Content-Type': TYPES['.js'], 'X-Dev-Stub': '1' },
        '// dev-static: esta vista aún no existe\nexport const pending = true;\nexport default null;\n');
    }
    if (!found && !ext) found = await fileFor('/index.html'); // fallback SPA
    if (!found) return send(res, 404, { 'Content-Type': 'text/plain; charset=utf-8' }, 'No encontrado');
    const type = TYPES[path.extname(found.abs).toLowerCase()] ?? 'application/octet-stream';
    const headers = { ...baseHeaders, 'Content-Type': type, 'Content-Length': found.st.size };
    if (found.abs.endsWith('sw.js')) headers['Service-Worker-Allowed'] = '/';
    res.writeHead(200, headers);
    if (req.method === 'HEAD') return res.end();
    createReadStream(found.abs).on('error', () => res.destroy()).pipe(res);
  } catch (err) {
    send(res, 500, { 'Content-Type': 'text/plain; charset=utf-8' }, 'Error: ' + err.message);
  }
});

server.listen(PORT, () => {
  console.log(`[dev-static] http://localhost:${PORT}  (public/ en /, shared/ en /shared, content/ en /content)${STRICT ? '  [CSP estricta]' : ''}\n  kit:      http://localhost:${PORT}/#/dev/kit\n  maquetas: http://localhost:${PORT}/#/dev/maqueta-inicio · http://localhost:${PORT}/#/dev/maqueta-partida\n  arte:     http://localhost:${PORT}/dev/art.html`);
});
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => server.close(() => process.exit(0)));

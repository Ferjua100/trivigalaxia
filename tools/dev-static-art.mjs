#!/usr/bin/env node
// TriviGalaxia — servidor estático mínimo para la GALERÍA DE ARTE (public/dev/art.html).
//   node tools/dev-static-art.mjs [puerto]      (por defecto 4202)
// Sirve public/ en /, shared/ en /shared y content/ en /content con una CSP ESTRICTA
// (sin 'unsafe-inline' ni en scripts ni en estilos) para garantizar que el arte no depende de inline.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.argv[2] ?? process.env.PORT ?? 4202);
const MOUNTS = [['/shared/', 'shared'], ['/content/', 'content'], ['/', 'public']];
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json; charset=utf-8',
};
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; object-src 'none'; base-uri 'self'";

http.createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/') p = '/dev/art.html';
    const [prefix, dir] = MOUNTS.find(([m]) => p.startsWith(m));
    const base = path.join(ROOT, dir);
    const file = path.normalize(path.join(base, p.slice(prefix.length)));
    if (!file.startsWith(base)) throw Object.assign(new Error('fuera'), { code: 'ENOENT' });
    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-store', 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff',
    });
    res.end(body);
  } catch (e) {
    res.writeHead(e.code === 'ENOENT' || e.code === 'EISDIR' ? 404 : 500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(e.code === 'ENOENT' || e.code === 'EISDIR' ? 'No encontrado' : 'Error');
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Galería de arte: http://127.0.0.1:${PORT}/dev/art.html`));

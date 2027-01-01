// Servidor de la muestra. Sirve la carpeta planeta/ en /maqueta/… y, para la pantalla del clan, los estilos y el código del juego (solo lectura).
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import path from 'node:path';
const S = '/tmp/claude-0/s/056496056383/scratchpad/', PR = S + 'clan/proyecto/', T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.json': 'application/json' };
const CSP = "default-src 'self'; img-src 'self' data: blob:; media-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'";   // la misma idea que en el juego: nada de estilos ni código metidos en la página
const donde = (u) => (u.startsWith('/maqueta/') || u.startsWith('/pruebas/') || u.startsWith('/capturas/') ? S + 'planeta' + u : u.startsWith('/maquetas/') ? S + 'clan' + u : u.startsWith('/shared/') ? PR + u.slice(1) : PR + 'public' + u);
http.createServer(async (q, r) => {
  const u = path.normalize(decodeURIComponent(q.url.split('?')[0])); if (u.includes('..')) { r.writeHead(400); return r.end(); }
  try { const b = await readFile(donde(u)); r.writeHead(200, { 'content-type': T[path.extname(u)] || 'application/octet-stream', 'cache-control': 'no-cache', 'content-security-policy': CSP }); r.end(b); } catch { r.writeHead(404, { 'content-type': 'text/plain' }); r.end('no está'); }
}).listen(Number(process.argv[2] || 5952), '127.0.0.1');

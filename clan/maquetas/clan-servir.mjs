// Servidor de las maquetas del clan: node clan-servir.mjs [puerto]. /maquetas/… = esta carpeta; lo demás, el juego de verdad (proyecto/public y /shared).
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const AQUI = path.dirname(fileURLToPath(import.meta.url)), PRO = path.join(AQUI, '..', 'proyecto');
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json' };
http.createServer(async (q, r) => {
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  const [raiz, resto] = p.startsWith('/maquetas/') ? [AQUI, p.slice(10)] : p.startsWith('/shared/') ? [path.join(PRO, 'shared'), p.slice(8)] : [path.join(PRO, 'public'), p.slice(1)];
  const f = path.join(raiz, resto);
  if (!f.startsWith(raiz)) { r.writeHead(403).end(); return; }
  try { const b = await readFile(f); r.writeHead(200, { 'content-type': T[path.extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(b); } catch { r.writeHead(404).end('no'); }
}).listen(Number(process.argv[2] ?? 5934), '127.0.0.1');

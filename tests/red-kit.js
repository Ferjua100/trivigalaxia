// Una red mala delante del servidor de las pruebas, para mirar cómo cargan los juegos (docs/BIRDS.md §5, docs/ROYALE.md §5).
import http from 'node:http';

const duerme = (ms) => new Promise((r) => { setTimeout(r, ms); });

/**
 * La red de en medio: un servidor delante del de verdad, para que la caché del navegador funcione como siempre (con page.route se apaga).
 * `red.regla(ruta, vez)` dice qué le pasa a cada petición: 'cuelga' no contesta nunca · 502 · 'corta' se va a mitad · 'amedias' llega entera pero rota · 'gotea' muy despacio · nada, normal.
 */
export async function conRed(t, srv) {
  const red = { regla: () => null, veces: {}, pedidas: [] }, destino = new URL(srv.url);
  const server = http.createServer((req, res) => {
    const ruta = req.url.split('?')[0], que = red.regla(ruta, red.veces[ruta] = (red.veces[ruta] ?? 0) + 1); red.pedidas.push(ruta);
    if (que === 'cuelga') { req.resume(); return; }
    if (que === 502) { req.resume(); res.writeHead(502, { 'content-type': 'text/html' }).end('<h1>Bad gateway</h1>'); return; }
    const otra = http.request({ host: destino.hostname, port: destino.port, method: req.method, path: req.url, headers: req.headers }, async (r) => {
      if (/^\/(birds|royale)\/v1\//.test(ruta)) r.headers['cache-control'] = 'public, max-age=2592000';      // como publicado (server/index.js, cacheControlFor)
      const trozos = [];
      if (!que) { res.writeHead(r.statusCode, r.headers); r.pipe(res); return; }
      for await (const x of r) trozos.push(x);
      const todo = Buffer.concat(trozos), mitad = todo.subarray(0, todo.length >> 1);
      if (que === 'amedias') { res.writeHead(200, { ...r.headers, 'content-length': mitad.length }).end(mitad); return; }
      res.writeHead(200, r.headers);
      if (que === 'corta') { res.write(mitad); setTimeout(() => res.destroy(), 200); return; }
      for (let i = 0, n = 24; i < n; i++) { res.write(todo.subarray(Math.floor((todo.length * i) / n), Math.floor((todo.length * (i + 1)) / n))); await duerme(1000); }
      res.end();
    });
    otra.on('error', () => res.destroy()); req.pipe(otra);
  });
  await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
  t.after(() => { server.closeAllConnections(); server.close(); });
  red.url = `http://127.0.0.1:${server.address().port}`;
  return red;
}

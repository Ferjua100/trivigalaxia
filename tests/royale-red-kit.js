// El servidor en línea de Operation Royale SIN la web: la pasarela, la red, el almacén y el lector de reglas de verdad, para pasarle las pruebas de red del juego de origen
// (tools/royale/pruebas-de-red.mjs) y probar las piezas sueltas. Por HTTP hace lo justo del emulador de Firebase que usan esas pruebas: leer y poner como administrador y cambiar las reglas.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { fuera } from '../shared/royale/arbol.js';
import { uidDe } from '../shared/royale/linea.js';
import { createRateLimiter } from '../server/lib/rateLimit.js';
import { createGateway } from '../server/realtime/gateway.js';
import { SERVIDOR, creaAlmacen } from '../server/realtime/royale-lib/almacen.js';
import { creaArbitro } from '../server/realtime/royale-lib/arbitro.js';
import { ponRed } from '../server/realtime/royale-lib/red.js';
import { creaReglas } from '../server/realtime/royale-lib/reglas.js';
import { creaTaller } from '../server/realtime/royale-lib/taller.js';

/** @param {{ port?: number, reglas: object, trozos?: number, pone?: (almacen) => void, arbitra?: boolean }} o  arbitra: con el árbitro puesto; cada pase distinto (`?pase=`) es una persona */
export async function banco({ port = 0, reglas, trozos = 45, pone = () => {}, arbitra = false }) {
  const gente = new Map(), finales = [], log = { info() {}, debug() {}, warn: console.warn, error: console.error };
  const persona = (pase) => { if (!gente.has(pase)) gente.set(pase, gente.size + 1); return gente.get(pase); };
  const gateway = createGateway({
    config: { TRUST_PROXY: false, WS_MAX_PAYLOAD: 16 * 1024, WS_HEARTBEAT_MS: 30_000 }, log, now: Date.now, limiter: createRateLimiter({ enabled: false }),
    auth: { sessions: { tokenFromCookieHeader: (pase) => pase, resolve: (pase) => ({ userId: persona(pase), tokenHash: pase }), onRevoke() {}, exists: () => true } },
    services: { users: { getById: (id) => ({ id }), toPublic: (user) => user } },
  });
  const almacen = creaAlmacen({ reglas: creaReglas(reglas), now: Date.now });
  pone(almacen);
  let arbitro = null, reloj = null;
  if (arbitra) {
    arbitro = creaArbitro({ almacen, taller: creaTaller(), log, tope: () => true, alAcabar: (final) => finales.push(final) });
    reloj = setInterval(() => arbitro.sigue(performance.now() + 20), 50);
  }
  const deQuien = (conn) => ({ uid: uidDe(conn.userId), token: { firebase: { sign_in_provider: 'anonymous' } } });
  ponRed(gateway.channel('royale', { rate: { windowMs: 5000, max: 150 }, perUser: 4 }), {
    entra: (conn) => ({ almacen, espera: arbitro?.espera, auth: deQuien(conn), saludo: { uid: deQuien(conn).uid } }),
    sale(conn, adios) { for (const [ruta, valor] of adios) almacen.escribe(deQuien(conn), [[ruta, valor]]); },
  }, { trozos });

  async function administra(req, res) {
    const ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\//, '').replace(/\.json$/, '');
    let cuerpo = '';
    for await (const trozo of req) cuerpo += trozo;
    const di = (estado, dato) => { res.writeHead(estado, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(dato)); };
    if (req.headers.authorization !== 'Bearer owner') { const { error, valor } = almacen.lee(null, ruta); return di(error ? 401 : 200, error ? { error: 'Permission denied' } : fuera(valor)); }
    if (ruta.startsWith('emulator/')) return di(200, {});      // «borra las cuentas»: no hay
    if (ruta === '.settings/rules') { almacen.reglas = creaReglas(JSON.parse(cuerpo)); return di(200, { status: 'ok' }); }
    if (req.method === 'GET') return di(200, fuera(almacen.lee(SERVIDOR, ruta).valor));
    const valor = req.method === 'DELETE' ? null : JSON.parse(cuerpo);
    const { error, por } = almacen.escribe(SERVIDOR, req.method === 'PATCH' ? Object.entries(valor).map(([trozo, x]) => [`${ruta}/${trozo}`, x]) : [[ruta, valor]]);
    return di(error ? 400 : 200, error ? { error: por } : valor);
  }
  const server = http.createServer((req, res) => { administra(req, res).catch((error) => { res.writeHead(400); res.end(JSON.stringify({ error: error.message })); }); });
  server.prependListener('upgrade', (req) => { req.headers.cookie = new URL(req.url, 'http://x').searchParams.get('pase'); delete req.headers.origin; });
  gateway.attach(server);
  await new Promise((bien) => { server.listen(port, '127.0.0.1', bien); });
  return { almacen, gateway, finales, port: server.address().port, async close() { clearInterval(reloj); await gateway.close(); server.close(); } };
}

/** Una carpeta con la forma del paquete `firebase` de npm que por dentro es nuestro cliente: las pruebas del original la piden con MR_FIREBASE_SDK_DIR. */
export function paqueteDeFirebase() {
  const raiz = mkdtempSync(join(tmpdir(), 'royale-sdk-')), cliente = pathToFileURL(new URL('../royale/casa/juego/firebase.js', import.meta.url).pathname).href;
  const codigo = `import { conexion } from '${cliente}';
if (process.env.RITMO) conexion.ritmo = Number(process.env.RITMO);
export * from '${cliente}';
export const connectAuthEmulator = () => {};
export const connectDatabaseEmulator = (base, host, port) => { base.url = \`ws://\${host}:\${port}/ws?canal=royale&pase=\${Math.random().toString(36).slice(2)}\`; };
`;
  for (const parte of ['app', 'auth', 'database']) {
    const dir = join(raiz, 'node_modules/firebase', parte, 'dist');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'index.mjs'), codigo);
  }
  return { raiz, quita: () => rmSync(raiz, { recursive: true, force: true }) };
}

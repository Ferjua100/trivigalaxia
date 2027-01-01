// El servidor de pruebas: la pasarela DE VERDAD de la web + red.js, y por HTTP lo justo del emulador de Firebase que usan las pruebas del original (leer y poner como administrador, cambiar las reglas).
import http from 'node:http'; import { readFileSync } from 'node:fs'; import { randomBytes } from 'node:crypto';
import { creaReglas } from './reglas.js'; import { creaAlmacen } from './almacen.js'; import registra from './red.js'; import { fuera } from './arbol.js';
const WEB = process.env.WEB || '/tmp/claude-0/s/056496056383/scratchpad/royale-igual/proyecto';
export const JUEGO = process.env.ROYALE || '/home/user/ferjua100/multiplication-royale';
export async function banco({ port = 9000, limite = false, espejo = null } = {}) {
  const { createGateway } = await import(`${WEB}/server/realtime/gateway.js`), { createRateLimiter } = await import(`${WEB}/server/lib/rateLimit.js`);
  const log = { info() {}, debug() {}, warn: console.warn, error: console.error };
  const ctx = { config: { TRUST_PROXY: false, WS_MAX_PAYLOAD: 16 * 1024, WS_HEARTBEAT_MS: 30_000 }, log, now: Date.now, limiter: createRateLimiter({ enabled: limite }),
    auth: { sessions: { tokenFromCookieHeader: () => null, resolve: () => null, onRevoke() {}, exists: () => true } }, services: { users: {} } };
  const server = http.createServer(), A = creaAlmacen({ reglas: creaReglas(readFileSync(`${JUEGO}/database.rules.json`, 'utf8')) }), gente = new Map();
  const real = createGateway(ctx); ctx.gateway = real;
  const nuevoUid = () => randomBytes(21).toString('base64url').replace(/[-_]/g, 'x'), pases = gente, cuentas = new Map();                       // pase → persona · correo → persona
  const ficha = (p) => ({ uid: p.uid, token: { ...(p.email ? { email: p.email } : {}), firebase: { sign_in_provider: p.email ? 'password' : 'anonymous' } } });
  registra(ctx, { almacen: A, espejo, quien: (conn, s) => { const k = s && pases.has(s) ? s : randomBytes(12).toString('hex'); if (!pases.has(k)) pases.set(k, { uid: nuevoUid() }); conn.data.pase = k; return { ...ficha(pases.get(k)), secreto: k }; } });
  real.on('ry_cuenta', (conn, m) => {
    let p = pases.get(conn.data.pase); const no = (error) => conn.send({ t: 'ry_cuenta', id: m.id, error });
    if (m.k === 'une' || m.k === 'crea') { if (cuentas.has(m.email)) return no('auth/email-already-in-use'); if (m.k === 'crea') p = { uid: nuevoUid() }; Object.assign(p, { email: m.email, pass: m.pass }); cuentas.set(m.email, p); }
    else if (m.k === 'entra' || m.k === 'comprueba') { const c = cuentas.get(m.email); if (!c || c.pass !== m.pass || (m.k === 'comprueba' && c !== p)) return no(c ? 'auth/wrong-password' : 'auth/invalid-credential'); p = c; }
    else if (m.k === 'cambia') p.pass = m.pass; else if (m.k === 'borra') { cuentas.delete(p.email); p = { uid: nuevoUid() }; }
    if (pases.get(conn.data.pase) !== p) { conn.data.pase = randomBytes(12).toString('hex'); pases.set(conn.data.pase, p); }
    Object.assign(conn.data.royale.auth, ficha(p)); return conn.send({ t: 'ry_cuenta', id: m.id, uid: p.uid, email: p.email, s: conn.data.pase });
  }, { guests: true });
  const llaves = http.createServer((q, r) => { cuentas.clear(); r.end('{}'); }); if (port === 9000 || port === 9002) llaves.listen(port + 99, '127.0.0.1').on('error', () => {});
  server.on('upgrade', (req) => { req.url = `/ws?guest=${randomBytes(16).toString('hex')}`; delete req.headers.origin; }); ctx.gateway.attach(server);
  server.on('request', async (req, res) => {
    const u = new URL(req.url, 'http://x'), ruta = decodeURIComponent(u.pathname).replace(/^\//, '').replace(/\.json$/, ''), jefe = req.headers.authorization === 'Bearer owner';
    let b = ''; for await (const c of req) b += c;
    const di = (s, o) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    if (!jefe) return A.lee(null, ruta).error ? di(401, { error: 'Permission denied' }) : di(200, fuera(A.lee(null, ruta).v));
    if (ruta === '.settings/rules') { try { A.reglas = creaReglas(b); await espejo?.reglas(b); return di(200, { status: 'ok' }); } catch (e) { return di(400, { error: e.message }); } }
    if (req.method === 'GET') return di(200, fuera(A.lee(true, ruta).v));
    const v = req.method === 'DELETE' ? null : JSON.parse(b), r = A.escribe(true, req.method === 'PATCH' ? Object.entries(v).map(([k, x]) => [`${ruta}/${k}`, x]) : [[ruta, v]]);
    espejo?.(req.method === 'PATCH' ? 'u' : 's', true, ruta, v, r);
    return di(r.error ? 400 : 200, r.error ? { error: r.por } : v);
  });
  await new Promise((ok) => { server.listen(port, '127.0.0.1', ok); });
  return { A, pases, gateway: ctx.gateway, port: server.address().port, async close() { await ctx.gateway.close(); server.close(); llaves.close(); } };
}

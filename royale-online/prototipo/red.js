// Lado servidor: módulo con la forma de server/realtime/*.js. Todo va por la pasarela /ws que ya existe.
import { consulta, en, partes } from './arbol.js';
const MAX_TROZOS = 45;
/** quien(conn, secreto) → { uid, token, secreto? }: en la web sale de la cuenta (la cookie); en las pruebas, de un secreto. */
export default function registra(ctx, { almacen: A, quien, espejo = null }) {
  const { gateway } = ctx, limpia = (v) => v ?? null;
  const de = (conn) => (conn.data.royale ??= { auth: null, oye: new Map(), adios: new Map(), trozos: null, sale: [] });
  const salida = (conn, d) => { if (d.sale.length) { conn.send({ t: 'ry', m: d.sale }); d.sale = []; } d.plan = false; };
  const manda = (conn, d, x) => { d.sale.push(x); if (!d.plan) { d.plan = true; queueMicrotask(() => salida(conn, d)); } };
  function op(conn, d, x) {
    const [k, id, ruta, v] = x, R = (error, extra) => manda(conn, d, ['r', id, error ?? null, ...(extra === undefined ? [] : [extra])]);
    if (k === 'x') { d.oye.get(id)?.(); d.oye.delete(id); return; }
    if (typeof ruta !== 'string' || ruta.length > 800) return R('invalid');
    if (k === 'l') {
      if (d.oye.size >= 200 || d.oye.has(id)) return manda(conn, d, ['e', id, 'too_many']);
      const off = A.escucha(d.auth, ruta, (cambios, todo) => manda(conn, d, cambios ? ['d', id, cambios] : ['v', id, limpia(todo)]), () => { d.oye.delete(id); manda(conn, d, ['e', id, 'permission_denied']); });
      if (off) d.oye.set(id, off); else manda(conn, d, ['e', id, 'permission_denied']);
      espejo?.('l', d.auth, ruta, null, off ? null : 'no'); return;
    }
    if (k === 'g') { const r = A.lee(d.auth, ruta); if (r.error) return R(r.error); return R(null, v && r.v !== null ? (() => { const o = {}; for (const c of consulta(r.v, v)) o[c] = r.v[c]; return o; })() : limpia(r.v)); }
    if (k === 'o') { if (v === 'c') { for (const p of d.adios.keys()) if (p === ruta || p.startsWith(`${ruta}/`)) d.adios.delete(p); } else if (d.adios.size < 50) d.adios.set(ruta, x[4]); return R(); }
    let r;
    if (k === 's') r = A.escribe(d.auth, [[ruta, v]]);
    else if (k === 'u') r = A.escribe(d.auth, Object.entries(v || {}).map(([p, y]) => [`${ruta}/${p}`, y]));
    else if (k === 't') r = A.compara(d.auth, ruta, v, x[4]);
    else return R('invalid');
    if (r.error !== 'datastale') espejo?.(k, d.auth, ruta, k === 't' ? x[4] : v, r);
    return R(r.error, r.error === 'datastale' ? { v: limpia(r.v), ciego: r.ciego } : r.error ? undefined : k === 't' ? en(A.datos, partes(ruta)) : undefined);
  }
  gateway.on('ry_hola', (conn, msg) => { const d = de(conn), a = quien(conn, msg.s); d.auth = { uid: a.uid, token: a.token }; conn.send({ t: 'ry_hola', uid: a.uid, s: a.secreto, now: A.now() }); }, { guests: true });
  const recibe = (conn, m) => { const d = de(conn); if (!d.auth || !Array.isArray(m) || m.length > 400) return; for (const x of m) if (Array.isArray(x)) op(conn, d, x); };
  gateway.on('ry', (conn, msg) => recibe(conn, msg.m), { guests: true });
  // Un mensaje de más de 16 KB llega en trozos.
  gateway.on('ry_t', (conn, msg) => {
    const d = de(conn); if (msg.i === 0) d.trozos = []; if (!d.trozos || msg.i !== d.trozos.length || msg.n > MAX_TROZOS || typeof msg.s !== 'string') { conn.close(1008, 'trozos'); return; }
    d.trozos.push(msg.s); if (d.trozos.length === msg.n) { const s = d.trozos.join(''); d.trozos = null; recibe(conn, JSON.parse(s)); }
  }, { guests: true });
  gateway.onDisconnect((conn) => {
    const d = conn.data.royale; if (!d) return;
    for (const off of d.oye.values()) off();
    for (const [ruta, v] of d.adios) { const r = A.escribe(d.auth, [[ruta, v]]); espejo?.('s', d.auth, ruta, v, r); }
  });
}

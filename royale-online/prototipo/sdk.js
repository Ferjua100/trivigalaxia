// El «Firebase» de mentira: los mismos nombres que src/vendor/firebase.js, hablando con nuestro servidor. 10 KB en lugar de 254.
import { claves, consulta, en, esNodo, fuera, igual, normal, ordenClave, partes, pon } from './arbol.js';
const fallo = (c) => Object.assign(new Error(c === 'permission_denied' ? 'PERMISSION_DENIED: Permission denied' : c), { code: c === 'permission_denied' ? 'PERMISSION_DENIED' : c });
const TROZO = 12_000, LENTO = /\/(ack|sum)\/[^/]+$/, guarda = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v); } catch { return null; } };
export const AJUSTES = { ritmoMs: 120, url: null };                                // los «sigo aquí» (30 por segundo) se juntan: salen 8

class Foto {
  constructor(ref, v) { this.ref = ref; this._v = v ?? null; }
  get key() { return this.ref.key; } get size() { return claves(this._v).length; }
  val() { return fuera(this._v); } exists() { return this._v !== null; } hasChildren() { return esNodo(this._v); }
  hasChild(p) { return en(this._v, partes(p)) !== null; } child(p) { return new Foto(child(this.ref, p), en(this._v, partes(p))); }
  forEach(fn) { for (const k of claves(this._v)) if (fn(this.child(k)) === true) return true; return false; } toJSON() { return this.val(); }
}
class Ref { constructor(db, ps, q = null) { this.db = db; this.ps = ps; this.q = q; } get key() { return this.ps.at(-1) ?? null; } get ruta() { return this.ps.join('/'); } get parent() { return this.ps.length ? new Ref(this.db, this.ps.slice(0, -1)) : null; } toString() { return `/${this.ruta}`; } }

class Base {
  constructor(app) { this.app = app; this.url = null; this.ws = null; this.listo = false; this.parada = false; this.desfase = 0; this.id = 1; this.oye = new Map(); this.esperan = new Map(); this.cola = []; this.ultima = -1e9; this.uid = null; this.secreto = null; this.entrando = []; this.vuelta = 0; this.estado = new Set(); this.horas = new Set(); this.tramites = new Map(); }
  ahora() { return Date.now() + this.desfase; }
  abre() {
    if (this.ws || this.parada || !this.quiere) return;
    const ws = this.ws = new WebSocket(this.url || AJUSTES.url || `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    const cae = () => { if (this.ws !== ws) return; this.ws = null; this.corta(); if (!this.parada) this.reloj = setTimeout(() => this.abre(), Math.min(4000, 300 * 2 ** this.vuelta++)); };
    ws.onclose = cae; ws.onerror = () => { if (ws.readyState !== 1) cae(); };
    ws.onmessage = ({ data }) => { if (this.ws !== ws) return; const m = JSON.parse(data); if (m.t === 'hello') { this.t0 = Date.now(); ws.send(JSON.stringify({ t: 'ry_hola', s: this.secreto })); } else if (m.t === 'ry_hola') this.entra(m); else if (m.t === 'ry_cuenta') { const f = this.tramites.get(m.id); this.tramites.delete(m.id); f?.(m); } else if (m.t === 'ry') { for (const x of m.m) this.llega(x); } else if (m.t === 'error' && m.code === 'rate_limited') { console.warn('[red] demasiados mensajes: se vuelve a empezar'); ws.close(); } };
  }
  entra(m) {
    this.desfase = m.now + (Date.now() - this.t0) / 2 - Date.now(); this.uid = m.uid; this.secreto = m.s ?? null; this.vuelta = 0; this.listo = true;
    this.cola = []; for (const o of this.oye.values()) this.cola.push(['l', o.id, o.ruta]);
    for (const p of this.esperan.values()) this.cola.push(p.x);                     // lo que no se confirmó se repite, en orden
    this.envia(); for (const f of this.entrando.splice(0)) f(); for (const f of this.horas) f(this.desfase); for (const f of this.estado) f(true);
  }
  corta() { const era = this.listo; this.listo = false; clearTimeout(this.plan); this.plan = null; if (era) for (const f of this.estado) f(false); }
  /** x: lo que se manda. Si es una escritura, `sets` se ve aquí al momento. */
  pide(x, sets = null, lento = false) {
    if (JSON.stringify(x).length > TROZO * 40) return Promise.reject(fallo('permission_denied'));   // demasiado grande: el servidor no lo querría
    return new Promise((resolve, reject) => {
      const id = x[1], p = { x, sets, resolve, reject };
      if (lento) for (const [k, q] of this.esperan) if (q.lento && !q.fuera && q.x[2] === x[2]) { this.esperan.delete(k); this.cola = this.cola.filter((y) => y !== q.x); q.reemplaza = true; p.resolve = (v) => { resolve(v); q.resolve(v); }; p.reject = (e) => { reject(e); q.reject(e); }; }
      p.lento = lento; this.esperan.set(id, p); this.cola.push(x);
      if (sets) this.mira(sets);
      this.abre(); this.luego(!lento);
    });
  }
  luego(ya) {
    if (!this.listo) return;
    const falta = ya ? 0 : this.ultima + AJUSTES.ritmoMs - performance.now();
    if (falta > 0) this.plan ??= setTimeout(() => this.envia(), falta); else if (!this.pronto) { this.pronto = true; queueMicrotask(() => this.envia()); }
  }
  envia() {
    this.pronto = false; clearTimeout(this.plan); this.plan = null; if (!this.listo || !this.cola.length) return;
    const m = this.cola; this.cola = []; for (const x of m) { const p = this.esperan.get(x[1]); if (p?.x === x) p.fuera = true; }
    const s = JSON.stringify(m); this.ultima = performance.now();
    if (s.length <= TROZO) this.ws.send(`{"t":"ry","m":${s}}`); else for (let i = 0, n = Math.ceil(s.length / TROZO); i < n; i++) this.ws.send(JSON.stringify({ t: 'ry_t', i, n, s: s.slice(i * TROZO, (i + 1) * TROZO) }));
  }
  llega([k, id, a, b]) {
    if (k === 'r') { const p = this.esperan.get(id); if (!p) return; this.esperan.delete(id); if (p.sets) this.mira(p.sets); if (a) p.reject(Object.assign(fallo(a), { dato: b })); else p.resolve(b); return; }
    const o = [...this.oye.values()].find((y) => y.id === id); if (!o) return;
    if (k === 'v') o.srv = normal(a, 0); else if (k === 'd') for (const [r, v] of a) o.srv = pon(o.srv ?? null, partes(r), normal(v, 0));
    else if (k === 'e') { this.oye.delete(o.ruta); for (const s of [...o.subs]) { s.fin = true; if (s.cancela) s.cancela(fallo(a)); else console.warn(`[red] sin permiso: /${o.ruta}`); } return; }
    this.emite(o);
  }
  /** Lo que dice el servidor más lo mío que aún no ha confirmado. */
  valor(o) {
    let v = o.srv;
    for (const p of this.esperan.values()) for (const [ps, x] of p.sets || []) {
      if (ps.length <= o.ps.length ? ps.every((c, i) => c === o.ps[i]) : false) v = en(x, o.ps.slice(ps.length));
      else if (v !== undefined && o.ps.every((c, i) => c === ps[i])) v = pon(v, ps.slice(o.ps.length), x);
    }
    return v;
  }
  mira(sets) { for (const o of [...this.oye.values()]) if (sets.some(([ps]) => { const n = Math.min(ps.length, o.ps.length); for (let i = 0; i < n; i++) if (ps[i] !== o.ps[i]) return false; return true; })) this.emite(o); }
  emite(o) { const v = this.valor(o); if (v !== undefined) for (const s of [...o.subs]) this.avisa(o, s, v); }
  avisa(o, s, v) {
    if (s.fin) return; const antes = s.v; s.v = v;
    if (s.tipo === 'v') { if (antes === undefined || !igual(antes, v)) llama(s.fn, new Foto(s.ref, v)); return; }
    let prev = null; for (const k of claves(v)) { if (en(antes ?? null, [k]) === null && !s.fin) llama(s.fn, new Foto(child(s.ref, k), v[k]), prev); prev = k; }
  }
  suscribe(ref, tipo, fn, cancela) {
    const s = { ref, tipo, fn, cancela, v: undefined, fin: false }; let o = this.oye.get(ref.ruta);
    if (!o) { o = { id: this.id++, ruta: ref.ruta, ps: ref.ps, srv: undefined, subs: new Set() }; this.oye.set(ref.ruta, o); if (this.listo) { this.cola.push(['l', o.id, o.ruta]); this.luego(true); } this.abre(); }
    o.subs.add(s); queueMicrotask(() => { const v = this.valor(o); if (v !== undefined && s.v === undefined) this.avisa(o, s, v); });
    return () => { if (s.fin) return; s.fin = true; o.subs.delete(s); if (!o.subs.size && this.oye.get(o.ruta) === o) { this.oye.delete(o.ruta); if (this.listo) { this.cola.push(['x', o.id]); this.luego(true); } } };
  }
  info(que, fn) { const set = que === 'connected' ? this.estado : this.horas, de = (v) => fn(new Foto(new Ref(this, ['.info', que]), v)); set.add(de); queueMicrotask(() => { if (set.has(de)) de(que === 'connected' ? this.listo : this.desfase); }); return () => set.delete(de); }
  cierra() { this.parada = true; clearTimeout(this.reloj); const ws = this.ws; this.ws = null; ws?.close(); this.corta(); }
}
const llama = (fn, ...a) => { try { fn(...a); } catch (e) { console.error('[red]', e); } };

// ───── app y cuenta
export const initializeApp = (config, name = '[DEFAULT]') => ({ config, name, db: null });
export const deleteApp = async (app) => { app.db?.envia(); app.db?.cierra(); };
export const inMemoryPersistence = 'memoria', indexedDBLocalPersistence = 'idb', browserLocalPersistence = 'local';
export const initializeAuth = (app, { persistence } = {}) => ({ app, currentUser: null, memoria: [persistence].flat()[0] === 'memoria', oyentes: new Set(), authStateReady: async () => {} });
export const connectAuthEmulator = () => {};
const usuario = (auth, uid, email = null) => { auth.currentUser = uid ? { uid, auth, isAnonymous: !email, email, getIdToken: async () => 'x' } : null; for (const f of auth.oyentes) f(auth.currentUser); return { user: auth.currentUser }; };
export async function signInAnonymously(auth) {
  const db = getDatabase(auth.app), k = `ry:${auth.app.name}`; if (!auth.memoria) db.secreto = guarda(k); db.quiere = true;
  if (!db.listo) await new Promise((ok) => { db.entrando.push(ok); db.abre(); });
  if (!auth.memoria && db.secreto) guarda(k, db.secreto);
  return usuario(auth, db.uid);
}
export const onAuthStateChanged = (auth, fn) => { auth.oyentes.add(fn); queueMicrotask(() => fn(auth.currentUser)); return () => auth.oyentes.delete(fn); };
export const signOut = async (auth) => { usuario(auth, null); };
// Cuentas con apodo y PIN: en MultiGalaxia no hacen falta (la cuenta es la de la web). Están para poder pasar TODAS las pruebas del original.
const tramite = async (auth, k, d) => {
  const db = getDatabase(auth.app); db.quiere = true; if (!db.listo) await new Promise((ok) => { db.entrando.push(ok); db.abre(); });
  const m = await new Promise((ok) => { const id = db.id++; db.tramites.set(id, ok); db.ws.send(JSON.stringify({ t: 'ry_cuenta', id, k, ...d })); });
  if (m.error) throw Object.assign(new Error(m.error), { code: m.error });
  db.uid = m.uid; db.secreto = m.s; if (!auth.memoria) guarda(`ry:${auth.app.name}`, m.s); return m;
};
export const EmailAuthProvider = { credential: (email, pass) => ({ email, pass }) };
export const linkWithCredential = async (u, c) => { const m = await tramite(u.auth, 'une', c); return usuario(u.auth, m.uid, m.email); };
export const signInWithEmailAndPassword = async (auth, email, pass) => { const m = await tramite(auth, 'entra', { email, pass }); return usuario(auth, m.uid, m.email); };
export const createUserWithEmailAndPassword = async (auth, email, pass) => { const m = await tramite(auth, 'crea', { email, pass }); return usuario(auth, m.uid, m.email); };
export const reauthenticateWithCredential = async (u, c) => { await tramite(u.auth, 'comprueba', c); return { user: u }; };
export const updatePassword = async (u, pass) => { await tramite(u.auth, 'cambia', { pass }); };
export const deleteUser = async (u) => { await tramite(u.auth, 'borra', {}); usuario(u.auth, null); };

// ───── base de datos
export const getDatabase = (app) => (app.db ??= new Base(app));
export const connectDatabaseEmulator = (db, host, port) => { db.url = `ws://${host}:${port}/ws`; };
export const ref = (db, ruta = '') => new Ref(db, partes(ruta));
export const child = (r, p) => new Ref(r.db, [...r.ps, ...partes(p)]);
export const serverTimestamp = () => ({ '.sv': 'timestamp' });
export const query = (r, ...c) => new Ref(r.db, r.ps, Object.assign({}, r.q, ...c));
export const orderByChild = (p) => ({ o: `c:${p}` }), orderByKey = () => ({ o: 'k' }), orderByValue = () => ({ o: 'v' }), startAt = (s) => ({ s }), endAt = (e) => ({ e }), limitToFirst = (f) => ({ f }), limitToLast = (l) => ({ l });
const crudo = (v) => { if (v === undefined) throw new Error('undefined no se puede guardar'); return JSON.parse(JSON.stringify(v, function (k, x) { if (x === undefined && !Array.isArray(this)) throw new Error(`«${k}» es undefined`); return x; })); };
export const set = async (r, v) => { const c = crudo(v); await r.db.pide(['s', r.db.id++, r.ruta, c], [[r.ps, normal(c, r.db.ahora())]], LENTO.test(r.ruta)); };
export const remove = (r) => set(r, null);
export const update = async (r, v) => { const c = crudo(v); await r.db.pide(['u', r.db.id++, r.ruta, c], Object.entries(c).map(([p, x]) => [[...r.ps, ...partes(p)], normal(x, r.db.ahora())])); };
export const get = async (r) => { const q = r.q && Object.keys(r.q).length ? r.q : null; if (!r.db.listo && r.db.vuelta > 3) throw new Error('Client is offline'); return new Foto(r, normal(await r.db.pide(['g', r.db.id++, r.ruta, q]), 0)); };
const filtra = (r, v) => { if (!r.q || !esNodo(v)) return v; const o = Object.create(null); for (const k of consulta(v, r.q)) o[k] = v[k]; return o; };
const oye = (r, tipo, fn, cancela) => (r.ps[0] === '.info' ? r.db.info(r.ps[1] === 'connected' ? 'connected' : 'hora', fn) : r.db.suscribe(r, tipo, r.q && tipo === 'v' ? (s) => fn(new Foto(r, filtra(r, s._v))) : fn, typeof cancela === 'function' ? cancela : null));
export const onValue = (r, fn, cancela) => oye(r, 'v', fn, cancela), onChildAdded = (r, fn, cancela) => oye(r, 'h', fn, cancela), off = () => {};
const LETRAS = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz'; let antes = 0, cola = [];
const clave = (t) => { const igualHora = t === antes; antes = t; let s = ''; for (let i = 0; i < 8; i++) { s = LETRAS[t % 64] + s; t = Math.floor(t / 64); } if (!igualHora) cola = Array.from({ length: 12 }, () => Math.floor(Math.random() * 64)); else { let i = 11; while (i >= 0 && cola[i] === 63) cola[i--] = 0; cola[i]++; } return s + cola.map((n) => LETRAS[n]).join(''); };
export function push(r, v) { const n = child(r, clave(Math.floor(r.db.ahora()))); if (v === undefined) return n; const p = set(n, v); return Object.assign(n, { then: (a, b) => p.then(() => a(new Ref(r.db, n.ps)), b) }); }
export async function runTransaction(r, fn) {
  const o = r.db.oye.get(r.ruta), v0 = o && r.db.valor(o); let cur = v0 === undefined ? null : v0;
  for (let i = 0; i < 25; i++) {
    const n = fn(fuera(cur)); if (n === undefined) { if (i || v0 !== undefined) return { committed: false, snapshot: new Foto(r, cur) }; cur = normal(await r.db.pide(['g', r.db.id++, r.ruta]).catch(() => null), 0); if (cur === null) return { committed: false, snapshot: new Foto(r, null) }; continue; }
    try { return { committed: true, snapshot: new Foto(r, normal(await r.db.pide(['t', r.db.id++, r.ruta, fuera(cur), crudo(n)]), 0)) }; } catch (e) { if (e.code !== 'datastale') throw e; if (e.dato?.ciego) throw fallo('permission_denied'); cur = normal(e.dato?.v, 0); }
  }
  throw new Error('maxretry');
}
export const onDisconnect = (r) => { const pon1 = (ruta, v) => r.db.pide(['o', r.db.id++, ruta, 's', v]).then(() => {}); return { set: async (v) => pon1(r.ruta, crudo(v)), remove: async () => pon1(r.ruta, null), update: async (v) => { for (const [p, x] of Object.entries(crudo(v))) await pon1(`${r.ruta}/${p}`, x); }, cancel: () => r.db.pide(['o', r.db.id++, r.ruta, 'c']).then(() => {}) }; };
export const goOffline = (db) => db.cierra(), goOnline = (db) => { db.parada = false; db.abre(); };
void ordenClave;

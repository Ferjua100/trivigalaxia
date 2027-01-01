// Multiplica Birds en la web · LA CUENTA: monedas, cofres, adornos, ayudas y lo ya pagado (docs/BIRDS.md §6). Son del servidor; aquí solo se enseñan.
// El juego no suma nada por su cuenta: dice qué ha pasado en cada partida y pinta lo que le contestan. Módulo sin Phaser: se carga también en Node.
//
//   Cuenta.datos                  lo último que ha dicho el servidor (la forma, en docs/API.md §32)
//   Cuenta.empieza(escena)        al montar un nivel · Cuenta.apunta(respuesta) con cada cuenta · Cuenta.acaba(fin, …) al terminar → lo que paga
//   Cuenta.contar()               lo encontrado hasta ahora, en totales
//   Cuenta.abre(id)  ·  Cuenta.gasta(ayuda)  ·  Cuenta.tienda(donde)
import EventBus from '../src/core/EventBus.js';
import SaveManager from '../src/core/SaveManager.js';
import { AYUDAS, PAGOS } from '../../shared/birds/economia.js';
import { puente } from './puente.js';

const NADA = Object.freeze({
  profe: false, monedas: 0, candados: { candados: 0, calculo: 0, cuenta: 0 }, faltanParaGran: 3, todo: false, hoy: {}, cofres: [], adornos: [], busca: null, trozos: 0,
  ayudas: { pista: 0, pajaro: 0, escudo: 0 }, compradas: {}, estrellas: {}, mundos: [], retos: {}, legendarios: [], guaridas: [], pajaros: [], dichos: {},
});
/** Cada dibujo del juego, con el nombre que le da la cuenta. */
export const CAJA = Object.freeze({ madera: 'wood', plata: 'silver', oro: 'gold', epico: 'epic', legendario: 'legend' });
/** Muchas menos de las 400 que admite el servidor: en Entrenamiento no hay final, y cada tanda es una partida. */
const TANDA = 300;
const deJuego = Object.fromEntries(Object.entries(AYUDAS).map(([id, a]) => [a.juego, id]));
const entero = (n) => (Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0);

let datos = { ...NADA, ...puente.cuenta }, partida = null, contado = '', totales = () => ({});

/** El juego mira lo suyo en su partida: se le pone ahí lo de la cuenta. Nada de esto vale al guardar: el servidor lo quita. */
function espejo() {
  const s = SaveManager.get();
  Object.assign((s.player ??= {}), { coins: datos.monedas, gems: 0, xp: 0, level: 1 });
  s.inventory = Object.fromEntries(Object.entries(AYUDAS).map(([id, a]) => [a.juego, datos.ayudas[id] ?? 0]));
  (s.cosmetics ??= {}).owned = [...datos.adornos]; (s.skins ??= {}).owned = [...datos.adornos];
  for (const id of datos.pajaros) if (!s.birds.unlocked.includes(id)) s.birds.unlocked.push(id);
  for (const [id, n] of Object.entries(datos.estrellas)) {
    if (!/^\d+-\d+$/.test(id) || !n) continue;                     // lo que la cuenta tiene por superado lo está, aunque su partida se haya quedado atrás
    const era = s.progress.levels[id] ?? { stars: 0, best: 0 };
    if (!era.done || era.stars < n) s.progress.levels[id] = { ...era, stars: Math.max(era.stars || 0, n), done: true };
  }
  for (const id of datos.dichos.album ?? []) ((s.album ??= {}).claimed ??= {})[id] ||= 1;
  if (datos.profe) { s.progress.unlockAll = true; s.endgame.unlockAll = true; s.endgame.unlocked = true; }
}

/** Qué partida es para el servidor, o null si no es ninguna (pruebas del propio juego). */
function cual(escena) {
  const nivel = (id) => ({ tipo: 'nivel', nivel: id }), reto = (id) => ({ tipo: 'reto', nivel: id });
  switch (escena.mode) {
    case 'training': case 'free': return { tipo: 'entrenar' };
    case 'campaign': return nivel(escena.level.id);
    case 'secret': return nivel(escena.secretId);
    case 'ascended': return nivel(`A${String(escena.level.id).replace(/^A/, '')}`);
    case 'challenge': return reto(escena.challengeId);
    case 'legendary': return reto(escena.run?.challengeId ?? escena.run?.id);
    case 'lair': return reto(escena.run?.bossId);
    case 'tower': return { tipo: 'sinfin', nivel: 'torre' };
    case 'survival': return { tipo: 'sinfin', nivel: 'supervivencia' };
    default: return null;
  }
}

export const Cuenta = {
  get datos() { return datos; },
  get monedas() { return datos.monedas; },
  tiene: (id) => datos.adornos.includes(id),
  /** Cuántas monedas caben en el bote de este nivel: se cobra una sola vez, al superarlo la primera. */
  cabe: () => (partida?.tipo === 'nivel' && !datos.profe && !datos.estrellas[partida.nivel] ? PAGOS.bote : 0),
  get jugando() { return partida; },

  /** Lo que ha cambiado en la cuenta, venga de aquí o de la página. */
  pon(nueva) {
    if (!nueva) return;
    const antes = datos;
    datos = { ...NADA, ...nueva };
    espejo();
    if (antes.monedas !== datos.monedas) EventBus.emit('coins:changed', { coins: datos.monedas, delta: datos.monedas - antes.monedas, source: 'progression' });
    for (const [id, a] of Object.entries(AYUDAS)) if (antes.ayudas[id] !== datos.ayudas[id]) EventBus.emit('inventory:changed', { id: a.juego, count: datos.ayudas[id] });
    for (const id of datos.adornos) if (!antes.adornos.includes(id)) EventBus.emit('cosmetic:owned', { id });
    EventBus.emit('cuenta', datos);
  },
  espejo,
  /** Quién sabe contar lo encontrado (birds/casa/juego/index.js): desde aquí haría un círculo de imports. */
  cuentaCon(f) { totales = f; },

  // ---------- Una partida ----------
  empieza(escena) {
    this.deja();
    const que = cual(escena);
    if (!que || (que.tipo !== 'entrenar' && !que.nivel)) return;
    const { difficulty, maxTable } = SaveManager.getSettings();
    partida = { ...que, dificultad: difficulty, tabla: maxTable === 12 ? 12 : 10, respuestas: [], enemigos: 0, objetos: 0, pajaros: new Set(), escena, mano: puente.empezar?.(que) };
    escena.events.once('shutdown', () => { if (partida?.escena === escena) this.deja(); });
  },
  /** `value`: lo contestado, tal cual. Corrige el servidor. */
  apunta({ q, value, ms, timeout }, candado = false) {
    if (!partida || !q) return;
    const r = { a: q.a, b: q.b, dicho: timeout || !Number.isInteger(value) ? null : value, ms: entero(ms) };
    if (q.hidden === 'a' || q.hidden === 'b') r.falta = q.hidden;
    if (candado) r.candado = true;
    partida.respuestas.push(r);
    if (partida.tipo !== 'nivel' && partida.respuestas.length >= TANDA) { const { escena } = partida; this.acaba('sale'); this.empieza(escena); }
  },
  lanza(id) { partida?.pajaros.add(id); },
  coge() { if (partida) partida.objetos++; },
  /** @returns {Promise<{ pago, pendiente }>} `pago`: null si no ha llegado; `pendiente`: se mandará cuando haya conexión */
  async acaba(fin, { estrellas = 0, bote = 0, enemigos = 0 } = {}) {
    const p = partida; partida = null;
    if (!p?.mano) return { pago: null, pendiente: false };
    const { tipo, nivel, dificultad, tabla, respuestas, objetos } = p;
    const r = await puente.acabar(p.mano, { tipo, ...(nivel && { nivel }), fin, estrellas: entero(estrellas), bote: entero(bote), dificultad, tabla, respuestas, enemigos: entero(enemigos || p.escena.kills), objetos, pajaros: [...p.pajaros] });
    this.pon(r?.cuenta);
    return { pago: r?.pago ?? null, pendiente: !!r?.pendiente };
  },
  /** Se ha salido a mitad, o la página se cierra. Lo contestado le sirve al profe. */
  deja() { if (partida) this.acaba('sale').then(() => this.contar()).catch(() => {}); },

  async contar() {
    const ahora = totales(), dicho = JSON.stringify(ahora);
    if (datos.profe || dicho === contado || !puente.contar) return null;
    const r = await puente.contar(ahora);
    if (!r) return null;
    contado = dicho; this.pon(r.cuenta);
    return r;
  },

  // ---------- Cofres y ayudas ----------
  /** @returns {Promise<{ adorno, trozos, junto, ayuda } | null>} null si no se ha podido: el cofre sigue sin abrir */
  async abre(id) { const r = await puente.cofre?.(id); this.pon(r?.cuenta); return r?.sale ?? null; },
  /** La usa ya: se descuenta aquí, y el servidor lo apunta. */
  gasta(juego) {
    const id = deJuego[juego], quedan = datos.ayudas[id] ?? 0;
    if (!quedan) return false;
    this.pon({ ...datos, ayudas: { ...datos.ayudas, [id]: quedan - 1 } });
    EventBus.emit('powerup:used', { id: juego });
    puente.gastar?.(id);
    return true;
  },
  /** A la tienda de la web. `donde`: { ver: 'ayudas' } o { articulo: id de adorno }. */
  tienda(donde = {}) { puente.tienda?.(donde); },
};
export default Cuenta;

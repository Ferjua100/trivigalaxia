// Multiplica Birds: la partida de cada cuenta (docs/BIRDS.md §4) y lo que paga (§6). El juego se juega entero en el navegador: la partida solo se guarda, y no
// da nada. Lo que da monedas, cofres y adornos pasa por services/birds/: partidas, cofres, adornos y ayudas.
import { gunzip } from 'node:zlib';
import { promisify } from 'node:util';
import { BIRDS, PARTIDA, problema, sinEconomia } from '../../shared/birds/contrato.js';
import { errors } from '../lib/errors.js';
import { crearAdornos } from './birds/adornos.js';
import { crearAyudas } from './birds/ayudas.js';
import { crearCofres } from './birds/cofres.js';
import { crearCuenta } from './birds/cuenta.js';
import { crearPartidas } from './birds/partidas.js';
import { mergeRewards } from './rewards.js';

const descomprime = promisify(gunzip);
const NO_VALE = 'Esa partida no se puede guardar.', GRANDE = 'La partida ocupa demasiado.';

/** @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number }} ctx */
export default function createBirdsService(ctx) {
  const { db } = ctx;
  const sql = {
    read: db.prepare('SELECT rev, save FROM birds_saves WHERE user_id = ?'),
    head: db.prepare('SELECT rev, writer, seq, version FROM birds_saves WHERE user_id = ?'),
    write: db.prepare(`INSERT INTO birds_saves (user_id, rev, writer, seq, version, save, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (user_id) DO UPDATE SET rev = excluded.rev, writer = excluded.writer, seq = excluded.seq, version = excluded.version, save = excluded.save, updated_at = excluded.updated_at`),
  };

  /** De lo que ha llegado (comprimido o no) al texto que se guarda: vuelto a escribir por el servidor, sin adornos. */
  async function open(body) {
    let text = body;
    if (body[0] === 0x1f && body[1] === 0x8b) {
      try { text = await descomprime(body, { maxOutputLength: PARTIDA.maxBytes }); } catch (e) { throw e.code === 'ERR_BUFFER_TOO_LARGE' ? errors.payloadTooLarge(GRANDE) : errors.validation(NO_VALE); }
    }
    if (text.length > PARTIDA.maxBytes) throw errors.payloadTooLarge(GRANDE);
    let save;
    try { save = JSON.parse(text.toString('utf8')); } catch { throw errors.validation(NO_VALE); }
    const why = problema(save);
    if (why) throw errors.validation(NO_VALE, { reason: why });
    return { version: save.version, text: JSON.stringify(sinEconomia(save)) };
  }

  /** @returns {{ rev: number, save: string | null }} `save`: el JSON, tal como está escrito */
  const read = (userId) => sql.read.get(userId) ?? { rev: 0, save: null };

  /**
   * Guarda, si lo que llega sigue a lo que hay: o lo manda quien escribió lo último, o parte de esa misma `rev`. Si no, en otro ordenador se ha jugado
   * después: 409, y quien llega tarde carga la buena.
   */
  async function write(userId, { rev, writer, seq }, body) {
    const { version, text } = await open(body);
    return ctx.tx(() => {
      const last = sql.head.get(userId);
      if (last?.writer === writer && seq <= last.seq) return { rev: last.rev };                 // ya estaba, o es uno viejo que ha tardado más
      if (last && ((last.writer !== writer && last.rev !== rev) || version < last.version)) throw errors.conflict('Has jugado en otro ordenador. Cargamos tu partida más nueva.', { reason: 'newer', rev: last.rev });
      const next = (last?.rev ?? 0) + 1;
      sql.write.run(userId, next, writer, seq, version, text, ctx.now());
      return { rev: next };
    });
  }

  // ───────────────────────── lo que paga ─────────────────────────
  const cuenta = crearCuenta(ctx), partidas = crearPartidas(ctx, cuenta), cofres = crearCofres(ctx, cuenta), adornos = crearAdornos(ctx, cuenta), ayudas = crearAyudas(ctx, cuenta);
  const profe = (userId) => ctx.services.access.opensAll(userId);
  /** Apagado por un profe, no se empieza ni se compra nada; lo empezado se cobra, y lo ganado se abre (docs/BIRDS.md §6). */
  const encendido = (userId) => ctx.services.control.assertMode(BIRDS, { teacher: profe(userId) });
  const ver = (userId) => cuenta.vista(cuenta.lee(userId), { profe: profe(userId) });
  /** Hace algo en una sola transacción y contesta con ello y con la cuenta como ha quedado. */
  const hace = (userId, que) => ctx.tx(() => { const { rewards, ...sale } = que(); return { ...sale, ...(rewards && { rewards: mergeRewards(...[rewards].flat()) }), cuenta: ver(userId) }; });

  return {
    read, write, ver,
    /** Los números de lo hecho en Birds, para logros, misiones, títulos y perfil. */
    hechos: (userId) => cuenta.hechos(cuenta.lee(userId)),
    /** Al abrir el juego. La primera vez, su cofre de bienvenida. */
    entrar(userId) {
      encendido(userId);
      if (profe(userId)) return hace(userId, () => ({ reserva: [] }));
      return hace(userId, () => { const c = cuenta.lee(userId); cuenta.daCofre(c, 'bienvenida'); cuenta.guarda(c); partidas.limpia(userId); return { reserva: partidas.reserva(userId) }; });
    },
    empezar(userId, que) { encendido(userId); return profe(userId) ? { run: null } : ctx.tx(() => ({ run: partidas.empezar(userId, que) })); },
    cerrar: (userId, run, r) => hace(userId, () => (profe(userId) ? partidas.deProfe() : partidas.cerrar(userId, run, r))),
    abrirCofre: (userId, id) => hace(userId, () => cofres.abrir(userId, id)),
    contar: (userId, dicho) => hace(userId, () => (profe(userId) ? { cofres: [], adornos: [] } : cofres.contar(userId, dicho))),
    comprarAdorno(userId, id) { encendido(userId); ctx.services.access.assertWorthBuying(userId); return hace(userId, () => adornos.comprar(userId, id)); },
    buscarAdorno(userId, id) { encendido(userId); ctx.services.access.assertWorthBuying(userId); return hace(userId, () => adornos.buscar(userId, id)); },
    comprarAyuda(userId, id, clave) { encendido(userId); ctx.services.access.assertWorthBuying(userId); return hace(userId, () => ayudas.comprar(userId, id, clave)); },
    gastarAyuda: (userId, id, clave) => hace(userId, () => (profe(userId) ? { gastada: true } : ayudas.gastar(userId, id, clave))),
  };
}

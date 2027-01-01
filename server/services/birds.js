// Multiplica Birds: la partida de cada cuenta (docs/BIRDS.md §4) y lo que paga (§6). El juego se juega entero en el navegador: la partida solo se guarda, y no
// da nada. Lo que da monedas, cofres y adornos pasa por services/birds/: partidas, cofres, adornos y ayudas.
import { BIRDS, PARTIDA, problema, sinEconomia } from '../../shared/birds/contrato.js';
import { crearPartidaGuardada } from '../lib/partida-guardada.js';
import { crearAdornos } from './birds/adornos.js';
import { crearAyudas } from './birds/ayudas.js';
import { crearCofres } from './birds/cofres.js';
import { crearCuenta } from './birds/cuenta.js';
import { crearPartidas } from './birds/partidas.js';
import { mergeRewards } from './rewards.js';

/** @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number }} ctx */
export default function createBirdsService(ctx) {
  const { read, write } = crearPartidaGuardada(ctx, { tabla: 'birds_saves', PARTIDA, problema, version: (save) => save.version, limpia: sinEconomia });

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

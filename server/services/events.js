// Bus de eventos de juego. Los motores de partida EMITEN; misiones, logros y desbloqueos ESCUCHAN.
// Es síncrono: los oyentes se ejecutan dentro de la misma transacción que quien emite, y lo que
// devuelven (un objeto `rewards` parcial con lo que YA han otorgado: logros, misiones, monedas...)
// se acumula y se devuelve a quien emitió para que lo incluya en su respuesta.
//
// Vocabulario (userId siempre es el primer argumento de emit, no va dentro de data):
//   'answer'          { packId, difficulty, correct, ms, streak, mode, online }
//   'game_end'        { mode, online, packIds, difficulty, correct, total, perfect, score, maxStreak, place, players, won, expired? }
//   'adventure_level' { packId, level, stars, newStars, boss, passed, firstClear }
//   'daily_done'      { correct, total, score }
//   'survival_end'    { correct }
//   'timeattack_end'  { correct }
//   'ladder_end'      { step, finalStep, outcome, top, cleanStep, lifelines }   Escalera estelar (docs/ESCALERA.md §4.8)
//   'review_done'     { correct, cleared }
//   'login_day'       { days }
//   'purchase'        { kind, id, currency, price }
//   'pack_owned'      { packId, totalOwned }
//   'level_up'        { level }
//   'chest_opened'    { chestId }
//   'trophies'        { trophies, leagueId }
//   'friend_added'    { totalFriends }
// De los crucigramas (docs/CRUCIGRAMAS.md §6.5): no emiten 'answer' ni 'game_end', que son del Trivial.
//   'crossword_done'  { kind: 'map'|'daily'|'sent'|'giant'|'expert', map, zone, n, stars, newStars, helps, told, guessed, rows, own, first, onTime, streak, zoneDone, mapDone }
//   'crossword_online' { mode: 'race'|'duo', quick, won, place, players, rows, own }
//   'crossword_sent'  { to }
//   'crossword_task'  { rows, own, first }      el de unos deberes (docs/DEBERES.md §7): no cuenta para la barra, las misiones ni los logros de los demás; sí para el clan
// De los clásicos (docs/CLASICOS.md §9): tampoco emiten 'answer' ni 'game_end'.
//   'classic_end'     { game, variant, won, players, reason }      solo partidas de verdad (PRIZES.real) · `won`: con alguien más que haya jugado
//   'calc_answer'     { ok, skill, level } | { ok: true, side: true }      una operación contestada, o un «¿Y tú?» bien
//   'chess_learn'     { kind: 'lesson'|'mate'|'cometela', item, n }      la primera vez que hace una lección o un reto de ajedrez; `n`, cuántos de esos lleva con este
// De Multiplica Birds (docs/BIRDS.md §6): tampoco emite 'answer' ni 'game_end'; sus cuentas salen en 'calc_answer'.
//   'birds_run'       { tipo, id, mundo, gana, estrellas, nuevo, algoNuevo, perfecto, bien, mal, racha, tablas: { [tabla]: bien }, jefe, enemigos, pajaros: [id], objetos, acabada }   una partida que vale · `acabada`: no se ha salido a la mitad
//   'birds_progress'  { adornos: [id] }      tiene algo más: niveles, adornos o lo encontrado. Los números, en services.birds.hechos(userId)
// De Operation Royale (docs/ROYALE.md §6): tampoco emite 'answer' ni 'game_end'; sus cuentas salen en 'calc_answer'.
//   'royale_end'      { tipo: 'batalla'|'touchdown'|'entreno'|'reto'|'diario'|'practica', linea, gana, rendida }   ha terminado algo, solo (al guardarse la partida) o en línea (al acabar)
// Qué cuenta como haber terminado una partida para el clan de la clase lo dice UNA función: gameOf() de shared/clan.js (docs/CLAN.md §5.1).
import { emptyRewards, mergeRewards } from './rewards.js';

export const GAME_EVENTS = Object.freeze([
  'answer', 'game_end', 'adventure_level', 'daily_done', 'survival_end', 'timeattack_end', 'ladder_end', 'review_done',
  'login_day', 'purchase', 'pack_owned', 'level_up', 'chest_opened', 'trophies', 'friend_added',
  'crossword_done', 'crossword_online', 'crossword_sent', 'crossword_task',
  'classic_end', 'calc_answer', 'chess_learn',
  'birds_run', 'birds_progress', 'royale_end',
]);

const MAX_DEPTH = 8; // un oyente puede provocar más eventos (logro → planeta → logro...), pero con tope

/**
 * @param {{ db: import('better-sqlite3').Database, log: any }} ctx
 */
export default function createEventsService(ctx) {
  /** @type {Map<string, Array<{ handler: Function, name: string }>>} */
  const listeners = new Map();
  let depth = 0;

  /**
   * Registra un oyente. `handler(userId, data, type)` es SÍNCRONO y puede devolver un objeto rewards
   * parcial (p. ej. { achievements: [...], coins: 20 }) con lo que ya ha otorgado, o nada.
   * Si lanza, se deshacen solo SUS escrituras (savepoint), se registra el error y el juego sigue.
   * @param {string} type  uno de GAME_EVENTS (se admiten tipos nuevos; avisa si no está en la lista)
   * @param {(userId: number, data: object, type: string) => (object|void)} handler
   * @param {{ name?: string }} [opts] nombre para los logs
   * @returns {() => void} función para darse de baja
   */
  function on(type, handler, { name = handler.name || 'anónimo' } = {}) {
    if (typeof type !== 'string' || !type || typeof handler !== 'function') throw new TypeError('events.on(type, handler)');
    if (!GAME_EVENTS.includes(type)) ctx.log.warn(`events.on: tipo de evento no estándar «${type}»`);
    const entry = { handler, name };
    if (!listeners.has(type)) listeners.set(type, []);
    listeners.get(type).push(entry);
    return () => {
      const list = listeners.get(type) ?? [];
      const index = list.indexOf(entry);
      if (index >= 0) list.splice(index, 1);
    };
  }

  /**
   * Emite un evento y devuelve las recompensas acumuladas de todos los oyentes (objeto rewards
   * completo; vacío si nadie devolvió nada). Los invitados (userId null) no generan eventos.
   * @param {string} type
   * @param {number} userId
   * @param {object} [data]
   * @returns {import('./rewards.js').Rewards}
   */
  function emit(type, userId, data = {}) {
    let total = emptyRewards();
    const list = listeners.get(type);
    if (!list?.length || userId === null || userId === undefined) return total;
    if (depth >= MAX_DEPTH) {
      ctx.log.error(`events.emit: demasiada profundidad emitiendo «${type}»; se ignora`);
      return total;
    }
    depth++;
    try {
      for (const { handler, name } of [...list]) {
        try {
          const result = ctx.db.transaction(() => handler(userId, data, type))();
          if (result && typeof result === 'object') total = mergeRewards(total, result);
        } catch (err) {
          ctx.log.error(`oyente «${name}» de «${type}» ha fallado:`, err);
        }
      }
    } finally {
      depth--;
    }
    return total;
  }

  return { on, emit, listenerCount: (type) => listeners.get(type)?.length ?? 0, GAME_EVENTS };
}

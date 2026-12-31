// TriviGalaxia · «El Gran Viaje» en línea · CONSTANTES COMUNES al servidor y al cliente (contrato: docs/TABLERO-ONLINE.md).
//
// Ni DOM, ni reloj, ni azar. Las reglas del tablero están en ./reglas.js y los mapas en ./mapas/; las sorpresas y los objetos, en
// ./mecanicas.js, con sus números en RULES. Aquí va lo que hace falta para jugarlo entre varios: nombres de los mensajes, fases y
// lo que dura cada una, qué se anima y cuánto tarda, límites, minijuegos y premios. Si hay que cambiar un número, se cambia aquí:
// ni el servidor ni las pantallas llevan ninguno escrito.
import { DIFFICULTIES, gradeToDifficulty } from '../constants.js';
import { timeFactor } from '../formats.js';
import { MAPS } from './mapas/datos.js';
import { MAP_MODES, VOTE_SECONDS, VOTE_GRACE_MS } from './eleccion-reglas.js';

export { BOARD_CLIENT } from './version.js';
/** El modo: id de su interruptor (CONTROL.switchableModes), de `mode` en el historial y de `game` en las salas. */
export const BOARD_MODE = Object.freeze({ id: 'board', name: 'El Gran Viaje', icon: '🪐', minPlayers: 2, maxPlayers: 6 });

const freezeAll = (o) => { for (const v of Object.values(o)) if (v && typeof v === 'object') freezeAll(v); return Object.freeze(o); };

// ═════════════════════════ La sala ═════════════════════════
export const BOARD_CONFIG = freezeAll({
  emblems: [3, 4, 6],                    // tantos planetas como emblemas
  clocks: [0, 20, 30, 40],               // minutos; 0 = sin reloj
  difficulties: [1, 2, 3],               // aquí no hay Experto
  minQuestions: 10,                      // un planeta vale si tiene al menos estas en cada nivel (en los paquetes propios, en total)
});
/** Emblemas que se proponen a quien crea la sala: tres. Con cuatro, entre cuatro personas, se va a casi una hora (medido: MINUTES). */
export const proposedEmblems = () => 3;
/**
 * Con cuántas personas se propone ya puesto un reloj, y cuál: sin él, entre cinco o seis se va a una hora. Lo pone el
 * servidor en la espera (`room.clockAuto`) mientras quien manda no toque el reloj ni encienda la partida rápida; se ve y se puede quitar.
 */
export const CROWD = freezeAll({ people: 5, clock: 40 });
/** Dificultad de un curso para este juego: la suya, sin pasar de Difícil. */
export const boardDifficulty = (grade) => Math.min(3, gradeToDifficulty(grade));

/**
 * La configuración de una sala. `packs`, vacía: el cliente la llena con una propuesta al azar de los que ofrece GET /api/board/options.
 * @typedef {{ map:{ modo:'sorteo'|'voto'|'fijo', mapa:string|null }, emblems:3|4|6, packs:string[], surprise:boolean, minis:boolean, clock:0|20|30|40, quick:boolean, hurry:boolean }} BoardConfig
 *   quick: «Partida rápida»: se puede parar en una estación que falta al pasar por ella. Apagada, a una estación se llega con el número justo
 *   hurry: «Decidir deprisa»: cada decisión, con el tiempo corto de su fase y el reloj a la vista. Apagado, un minuto (BOARD_TIMES.decideMs)
 */
export const defaultConfig = () => ({ map: { modo: 'sorteo', mapa: null }, emblems: proposedEmblems(), packs: [], surprise: true, minis: true, clock: 0, quick: false, hurry: false });
/**
 * Aplica un parche a una configuración y dice qué falla. La usan los dos lados: el servidor antes de aceptar, la pantalla para apagar
 * «¡Crear sala!». No mira si los planetas son de quien los elige: eso solo lo sabe el servidor.
 * @returns {{ config: BoardConfig, problem: { field:string, message:string }|null }}
 */
export function mergeConfig(current, patch = {}) {
  const next = { ...current, map: { ...current.map }, packs: [...current.packs] };
  const bad = (field, message) => ({ config: current, problem: { field, message } });
  if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) return bad('config', 'La configuración no es válida.');
  if (patch.map !== undefined) {
    const { modo, mapa = null } = patch.map ?? {};
    if (!MAP_MODES.includes(modo)) return bad('map', 'Elige cómo sale el mapa.');
    if (modo === 'fijo' && !MAPS.some((m) => m.id === mapa)) return bad('map', 'Elige un mapa.');
    next.map = { modo, mapa: modo === 'fijo' ? mapa : null };
  }
  if (patch.emblems !== undefined) { if (!BOARD_CONFIG.emblems.includes(patch.emblems)) return bad('emblems', 'Puedes jugar con 3, 4 o 6 emblemas.'); next.emblems = patch.emblems; }
  if (patch.clock !== undefined) { if (!BOARD_CONFIG.clocks.includes(patch.clock)) return bad('clock', 'Ese reloj no vale.'); next.clock = patch.clock; }
  for (const key of ['surprise', 'minis', 'quick', 'hurry']) if (patch[key] !== undefined) { if (typeof patch[key] !== 'boolean') return bad(key, 'Elige sí o no.'); next[key] = patch[key]; }
  if (patch.packs !== undefined) {
    if (!Array.isArray(patch.packs) || !patch.packs.every((id) => typeof id === 'string' && id.length <= 64) || new Set(patch.packs).size !== patch.packs.length) return bad('packs', 'Hay un planeta repetido o que no existe.');
    next.packs = [...patch.packs];
  }
  if (next.packs.length !== next.emblems) return { config: next, problem: { field: 'packs', message: `Elige ${next.emblems} planetas.` } };
  return { config: next, problem: null };
}
/** «Con todo» | «Solo el tablero» | null si solo se ha apagado una de las dos cosas. */
export const extrasOf = ({ surprise, minis }) => (surprise && minis ? 'todo' : !surprise && !minis ? 'tablero' : null);
/**
 * Minutos de media de una partida, [con 3, con 4, con 6 emblemas], según cuántos juegan. Medidos con el servidor de verdad y jugadores de mentira
 * a ritmo supuesto de niño, que tarda de 6 a 12 s en cada decisión: 90 partidas por casilla, los tres mapas por igual (docs/TABLERO-ONLINE.md §13). `justo`: a la estación se llega con
 * el número exacto · `rapida`: se puede parar al pasar. Si cambian los tiempos o las reglas hay que volver a medirlos.
 */
const MINUTES = freezeAll({
  todo: {
    justo: { 2: [28, 36, 48], 3: [34, 45, 58], 4: [43, 53, 73], 5: [54, 63, 83], 6: [60, 74, 104] },
    rapida: { 2: [23, 25, 34], 3: [30, 33, 44], 4: [36, 42, 55], 5: [44, 52, 66], 6: [49, 62, 77] },
  },
  sorpresa: {
    justo: { 2: [27, 35, 46], 3: [34, 44, 57], 4: [43, 52, 75], 5: [53, 64, 90], 6: [59, 72, 103] },
    rapida: { 2: [20, 25, 32], 3: [27, 32, 44], 4: [33, 39, 52], 5: [41, 49, 62], 6: [47, 58, 76] },
  },
  minis: {
    justo: { 2: [37, 48, 56], 3: [48, 57, 73], 4: [55, 69, 90], 5: [68, 86, 111], 6: [79, 98, 127] },
    rapida: { 2: [25, 31, 36], 3: [33, 38, 47], 4: [40, 46, 57], 5: [50, 58, 71], 6: [56, 66, 82] },
  },
  tablero: {
    justo: { 2: [38, 48, 61], 3: [52, 61, 78], 4: [65, 79, 98], 5: [73, 92, 115], 6: [82, 106, 139] },
    rapida: { 2: [23, 28, 33], 3: [31, 36, 44], 4: [38, 44, 55], 5: [47, 56, 68], 6: [53, 64, 80] },
  },
});
/**
 * Lo que dura más o menos, para decirlo («unos 35 min»): redondeado a 5 y, con reloj, no más que el reloj.
 * @param {number} [people]  cuántos sois. Al crear la sala, entre cuatro
 */
export function minutesOf(config, emblems = config.emblems, people = 4) {
  const usual = MINUTES[extrasOf(config) ?? (config.surprise ? 'sorpresa' : 'minis')][config.quick ? 'rapida' : 'justo'][Math.min(BOARD_MODE.maxPlayers, Math.max(BOARD_MODE.minPlayers, people))][BOARD_CONFIG.emblems.indexOf(emblems)];
  return Math.max(5, 5 * Math.round((config.clock ? Math.min(usual, config.clock) : usual) / 5));
}

// ═════════════════════════ Mensajes (WebSocket) ═════════════════════════
/** Del cliente. Todos llevan `rid`; los de partida, además, `seq`. */
export const C2S = freezeAll({
  session: 'bd_session_get',
  create: 'bd_room_create', join: 'bd_room_join', resume: 'bd_room_resume', leave: 'bd_room_leave',
  config: 'bd_room_config', difficulty: 'bd_difficulty', start: 'bd_start', vote: 'bd_vote', skip: 'bd_skip', again: 'bd_again', kick: 'bd_kick',
  invite: 'bd_invite', inviteReply: 'bd_invite_reply', emote: 'bd_emote', guess: 'bd_guess',
  roll: 'bd_roll', retry: 'bd_retry', item: 'bd_item', number: 'bd_number', go: 'bd_go', lever: 'bd_lever', planet: 'bd_planet',
  answer: 'bd_answer', next: 'bd_next', station: 'bd_station', play: 'bd_play', card: 'bd_card', here: 'bd_here',
});
/** Del servidor. */
export const S2C = freezeAll({
  session: 'bd_session', room: 'bd_room', left: 'bd_room_left',
  answered: 'bd_answered', taken: 'bd_taken', mini: 'bd_mini',
  invite: 'bd_invite', inviteSent: 'bd_invite_sent', inviteResult: 'bd_invite_result', emote: 'bd_emote', guess: 'bd_guess',
});
/** Códigos de error propios (llegan en `{ t:'error', rid, code, message, details }`). Los demás son los de las otras salas. */
export const BOARD_ERRORS = freezeAll({
  stale: 'stale',                        // `seq` viejo: la partida ya va por otro sitio. No es un fallo: se tira y se pinta lo último que llegó
  notYourTurn: 'not_your_turn',
  packsShort: 'packs_short',             // details.packIds: planetas que ya no valen (apagados o sin preguntas)
});

// ═════════════════════════ Fases ═════════════════════════
export const ROOM_PHASES = Object.freeze(['lobby', 'map', 'playing', 'paused', 'finished']);
/** Momentos de `room.phase === 'map'`: se vota, la luz salta entre las tarjetas y se presenta el elegido. */
export const MAP_STAGES = freezeAll({ vote: { ms: VOTE_SECONDS * 1000, allInMs: VOTE_GRACE_MS }, draw: { ms: 6000 }, show: { ms: 6000 } });

/**
 * Las fases de una partida: `game.phase`.
 *   ms      lo que dura, después de las animaciones; null: se calcula al empezarla (viaja siempre en `game.ms`)
 *   decide  hay que elegir algo: dura BOARD_TIMES.decideMs, y `ms` solo con «Decidir deprisa»
 *   who     quién puede hacer algo: 'turn' (quien juega) · 'all' · null
 *   does    los mensajes que valen (claves de C2S); `next` es solo «Seguir», para no esperar
 */
export const GAME_PHASES = freezeAll({
  turno:             { ms: 15_000, decide: true, who: 'turn', does: ['roll', 'retry', 'item'] },
  numero:            { ms: 10_000, decide: true, who: 'turn', does: ['number'] },   // solo Dos dados: ¿con cuál te quedas?
  destino:           { ms: 15_000, decide: true, who: 'turn', does: ['go', 'item'] },   // `item`: el Empujón
  palanca:           { ms: 10_000, decide: true, who: 'turn', does: ['lever'] },
  planeta:           { ms: 10_000, decide: true, who: 'turn', does: ['planet'] },   // casilla de Lumi
  pregunta:          { ms: null, who: 'turn', does: ['answer'] },                   // los demás la miran
  solucion:          { ms: 6_000, who: 'turn', does: ['next'] },                               // si alguien mira, BOARD_TIMES.readMs como mínimo
  'ballena-pregunta': { ms: null, who: 'all', does: ['answer'] },
  'ballena-segunda':  { ms: null, who: 'all', does: ['answer', 'station'] },        // quien falló contesta otra; quien acertó, elige
  'ballena-elige':    { ms: 12_000, decide: true, who: 'all', does: ['station'] },
  'mini-explica':     { ms: 6_000, who: null, does: [] },                           // la primera vez que sale ese juego: MINI.firstExplainMs
  'mini-juega':       { ms: null, who: 'all', does: ['play'] },
  'mini-solucion':    { ms: 8_000, who: 'all', does: ['next'] },                    // más si hay más que leer (MINI.solutionMaxMs); con «Seguir» de todos, se acaba
  'mini-objeto':      { ms: 5_000, decide: true, who: 'all', does: ['card'] },
  fin:               { ms: null, who: null, does: [] },
});
export const BOARD_TIMES = freezeAll({
  decideMs: 60_000,                      // para cada decisión (no para el turno entero); en cuanto se elige, se sigue
  lastMs: 15_000,                        // el reloj de una decisión no se ve hasta que queda esto
  readMs: 4_000,                         // con alguien mirando, la solución dura al menos esto aunque se pulse «Seguir» antes
  graceMs: 500,                          // vale lo que llegue hasta este rato después del final
  whaleChooseMs: 12_000,                 // `ballena-segunda` dura al menos esto: es lo que tiene para elegir quien ya acertó
  resumeMinMs: 10_000,                   // tras una actualización, lo que le queda como mínimo a cualquier fase con reloj
  idleTurns: 2,                          // turnos seguidos sin tocar nada para pasar a «Descansando»
});
/** Lo que se tiene para contestar: el de la dificultad y el formato, como en las demás salas. */
export const answerMs = (difficulty, t) => Math.round(DIFFICULTIES[difficulty].seconds * 1000 * timeFactor(t));

// ═════════════════════════ Lo que se anima ═════════════════════════
/**
 * `game.events`: lo que ha pasado desde el mensaje anterior, en orden. El servidor suma animMs(events) al reloj de la fase; las
 * pantallas lo reproducen en ese tiempo. Lo que tarda cada cosa, aquí y solo aquí. Forma exacta de cada uno: docs/TABLERO-ONLINE.md §5.
 */
export const ANIM = freezeAll({
  ronda: 1600, anuncio: 1400, turno: 700, salta: 1200, objeto: 1000,
  dado: 1600, paso: 340, llega: 220, remolino: 1500, cometa: 1000, estrella: 1500, palanca: 1400,
  pregunta: 1500, emblema: 2600,
  tren: { conGente: 8000, vacio: 2600 }, giro: { conGente: 2600, vacio: 1000 }, ballena: { viaje: 5200, vacia: 3000 },
  justo: 900, estrellita: 700, regalo: 1700,
  mini: 900, premio: 900, baja: 900, fin: 1200,
  first: { anuncio: 2000, tren: 3400, giro: 2000, remolino: 1200, cometa: 1200 },      // lo que se añade la primera vez de la partida (`first: true` en el suceso)
  max: 14_000,                           // tope de una tanda entera
});
export const EVENT_TYPES = Object.freeze(['ronda', 'anuncio', 'turno', 'salta', 'objeto', 'dado', 'mueve', 'remolino', 'cometa', 'estrella', 'palanca', 'pregunta', 'emblema', 'tren', 'giro', 'ballena', 'mini', 'premio', 'justo', 'estrellita', 'regalo', 'baja', 'fin']);
/** Milisegundos de un suceso, con lo que se le añade la primera vez: hay que entender qué es. Lanza con uno que no existe: así un tipo nuevo no se cuela sin su tiempo. */
export const eventMs = (event) => usualMs(event) + (event.first ? ANIM.first[event.t] ?? 0 : 0);
function usualMs(event) {
  switch (event.t) {
    case 'mueve': return event.path.length * ANIM.paso + ANIM.llega;
    case 'tren': return event.moves.length ? ANIM.tren.conGente : ANIM.tren.vacio;
    case 'giro': return event.moves.some((m) => m.moved) ? ANIM.giro.conGente : ANIM.giro.vacio;
    case 'ballena': return event.moves.some((m) => m.moved) ? ANIM.ballena.viaje : ANIM.ballena.vacia;
    default:
      if (typeof ANIM[event.t] !== 'number' || event.t === 'max') throw new TypeError(`eventMs: no hay ningún suceso «${event.t}»`);
      return ANIM[event.t];
  }
}
export const animMs = (events) => Math.min(ANIM.max, events.reduce((ms, event) => ms + eventMs(event), 0));

// ═════════════════════════ Minijuegos ═════════════════════════
export const MINI = freezeAll({
  firstExplainMs: 11_000,                // lo que tarda la voz en leer el más largo, con lo que se gana
  quietMs: 10_000,                       // si nadie toca nada, se cierra
  solutionMaxMs: 15_000,                 // ver las soluciones: lo que pida leerlas, con este tope
  resumePeekMs: 3_000,                   // Estrellas dormidas: al volver de una pausa o de una caída se enseñan otra vez
});
/**
 * El catálogo. `together`: lo juegan juntos (si no, cada uno) · `since`: el BOARD_CLIENT que lo trae · `ask`: el formato de sus preguntas.
 * Los textos son los de REGLAS §4: los dice el guía de quien mira, en la explicación.
 * `playMs`: que dé tiempo con un panel táctil, donde cada clic cuesta más de un segundo (medido: docs/TABLERO-ONLINE.md §8.2).
 */
export const MINIS = freezeAll({
  cielo:     { id: 'cielo', name: 'Encender el cielo', text: '¿Verdad o mentira? Cada acierto enciende una estrella.', together: true, since: 1, ask: 'truefalse', goal: 0.7, playMs: 24_000 },
  motor:     { id: 'motor', name: 'A todo motor', text: '¡Escribid las respuestas! Cada acierto enciende un motor de la nave.', together: true, since: 1, ask: 'write', goal: 0.6, playMs: 30_000 },
  fila:      { id: 'fila', name: 'Todos en fila', text: 'Cada uno tiene una tarjeta: poned todas en orden.', together: true, since: 1, ask: 'order', tries: 2, playMs: 40_000, easyMs: 45_000, freeMs: 8_000 },
  luces:     { id: 'luces', name: 'Luces falsas', text: 'Apaga las respuestas falsas. ¡La buena, déjala encendida!', together: false, since: 1, ask: 'multiple', parts: 2, playMs: 18_000, easyParts: 1, easyMs: 28_000, goal: 3, easyGoal: 2 },
  estrellas: { id: 'estrellas', name: 'Estrellas dormidas', text: 'Míralas bien: se duermen, y hay que despertar las parejas.', together: false, since: 1, ask: 'match', lookMs: [9_000, 14_000], lookPairMs: 3_000, playMs: 28_000, pairs: 4, easyPairs: 3, misses: 1, maxMisses: 5 },
  caza:      { id: 'caza', name: 'Caza el cometa', text: 'Pasan cuatro cometas: atrapa el bueno.', together: false, since: 1, ask: 'multiple', parts: 2, playMs: 15_000, tries: 2, goal: 3 },
});
export const MINI_IDS = Object.freeze(Object.keys(MINIS));

// ═════════════════════════ Final y premios ═════════════════════════
/** Por qué acaba una partida. 'solo': se ha quedado una persona sola; ahí no gana nadie. */
export const END_REASONS = Object.freeze(['estrella', 'reloj', 'solo']);
/**
 * Una mención verdadera y distinta para cada uno al final, sin puestos (REGLAS §3 y §10). `stat`: el contador de la partida que la da
 * (docs/TABLERO-ONLINE.md §9); se reparten de más raras a más corrientes. La última vale siempre.
 */
export const MENTIONS = freezeAll([
  { id: 'ballena', stat: 'whaleRides', text: 'Quien más ha viajado en la ballena' },
  { id: 'tren', stat: 'trainRides', text: 'Quien más ha viajado en el tren' },
  { id: 'orbita', stat: 'orbitRides', text: 'Quien más vueltas ha dado con la órbita' },
  { id: 'remolinos', stat: 'worms', text: 'Quien más remolinos ha cruzado' },
  { id: 'cometas', stat: 'comets', text: 'Quien más cometas ha encontrado' },
  { id: 'objetos', stat: 'itemsUsed', text: 'Quien más trucos del dado ha usado' },
  { id: 'adivina', stat: 'guesses', text: 'Quien más números ha adivinado' },
  { id: 'segunda', stat: 'secondRight', text: 'Quien más ha acertado a la segunda' },
  { id: 'casillas', stat: 'steps', text: 'Quien más casillas ha recorrido' },
  { id: 'respuestas', stat: 'answered', text: 'Quien más preguntas ha contestado' },
  { id: 'viaje', stat: null, text: 'Ha hecho el viaje entero' },
]);
/**
 * Premios (docs/TABLERO-ONLINE.md §9). La experiencia y las monedas de cada acierto son las de siempre (ECONOMY × mult). Las monedas
 * pasan además por el tope diario de partidas. `minAnswered` y `minMinutes`: con menos no se cobra ni la participación ni la victoria.
 */
export const BOARD_PRIZES = freezeAll({ minAnswered: 0.5, minMinutes: 5, minRounds: 3, paidWinsPerDay: 3 });
/** Por qué no se ha cobrado algo (`you.paid.why`), dicho sin reñir ni señalar a nadie. null: se ha cobrado todo lo que tocaba. */
export const UNPAID = freezeAll({
  corta: 'Ha sido un viaje cortito: los premios son por las preguntas que has contestado.',
  pocas: 'Los premios son por las preguntas que has contestado. ¡En la próxima, contesta más!',
  tope: 'Hoy ya has cobrado tus tres victorias. ¡Seguid jugando por gusto!',
  rival: '¡Has ganado! Las monedas de ganar llegan cuando al menos dos contestáis la mitad de vuestras preguntas.',
});
/** Límites de frecuencia, además del general de la pasarela (60 mensajes cada 5 s). */
export const BOARD_RATES = freezeAll({
  create: { windowMs: 60_000, max: 10 }, join: { windowMs: 60_000, max: 20 }, config: { windowMs: 10_000, max: 20 }, invite: { windowMs: 60_000, max: 12 },
  emote: { windowMs: 10_000, max: 5 }, act: { windowMs: 10_000, max: 30 }, play: { windowMs: 10_000, max: 40 },
});

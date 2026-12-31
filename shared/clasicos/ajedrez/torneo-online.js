// Clásicos · AJEDREZ · TORNEO · LO QUE COMPARTEN el servidor y las pantallas (docs/TORNEO-AJEDREZ.md §5, §6, §8 y §12): nombres de los mensajes, momentos,
// topes, lo que dura cada cosa, premios y errores. Ni DOM, ni azar, ni reloj. Las reglas (parejas, puntos, cuadro, lo que cabe en una clase) están en
// ./torneo.js. Si hay que cambiar un número, se cambia aquí: ni el servidor ni las pantallas llevan ninguno escrito.
//
//   CHESS_TOURNAMENT                                  el torneo: su nombre en `already_in_room` (game), su hub y cuánta gente
//   KINDS · MODES · createProblem(data)               qué se puede crear (`ct_create`), y qué le falta a un `ct_create`
//   PHASES · STAGES · PAIRS_BEFORE · PAUSES           los momentos (§6): `tour.phase`, `tour.stage` y `tour.paused.by`
//   TABLE_STATES · CUP_STATES · YOU_STATES · YOU_CUP · WHYS · MOMENTS · FLAGS · MISSING · GAME_CUP · TOUR_STATES
//   C2S · S2C · REPLIES · HOST_DOES · TABLE_DOES · LATER_TABLES · MISSING_DOES · RESULTS · LEFT
//   TIMINGS · REVEAL · LIMITS · RATES · PRIZES · ERRORS · RESTING
export { CHESS_TOURNAMENT_CLIENT } from './version.js';
import { LESSON, MINUTES } from './torneo.js';

const freezeAll = (o) => { for (const v of Object.values(o)) if (v && typeof v === 'object') freezeAll(v); return Object.freeze(o); };
const SECOND = 1000, MINUTE = 60_000;

// ═════════════════════════ El torneo ═════════════════════════
/**
 * `game`: lo que dice `already_in_room` en `details.game` y entiende online/room-path.js · `hub`: el servicio (ctx.services), que es también su nombre
 * en GAMES de shared-seats.js · `switches`: los interruptores del profe que mandan (§5); no hay ninguno nuevo.
 */
export const CHESS_TOURNAMENT = freezeAll({
  game: 'chessTournament', hub: 'chessTournaments', name: 'Torneo de ajedrez', cup: 'Copa de Ajedrez',
  min: 4, minLater: 2, max: { class: 40, friends: 16 },             // 4 o más el primer día; los demás, 2
  switches: { class: ['classics', 'chess'], friends: ['classics', 'chess', 'tournament'] },
});
export const KINDS = Object.freeze(['class', 'friends']);
/** 'days': por jornadas, se guarda y sigue otro día · 'today': todo seguido. Son el mismo torneo (§1). */
export const MODES = Object.freeze(['days', 'today']);
/** Lo que se elige al crear. `days`: 1, lunes … 7, domingo. `until`: hora de acabar, en ms (solo «Hoy» y en clase). `lesson`: solo en clase y por jornadas. */
export const CREATE = freezeAll({
  minutes: [...MINUTES], perDay: [1, 2], days: [1, 2, 3, 4, 5, 6, 7], lesson: { ...LESSON }, titleMax: 24, untilMaxMs: 180 * MINUTE,
  defaults: { class: { mode: 'days', perDay: 2, lesson: LESSON.usual, minutes: 7, help: true }, friends: { mode: 'today', minutes: 5, help: true } },
});
const isInt = (x, min, max) => Number.isInteger(x) && x >= min && x <= max;
/**
 * Lo que no vale de un `ct_create`, mirando solo la forma: { field, message }, o null. Que la clase sea suya, que el título no lleve palabrotas, que
 * quepa otro torneo y que lo elegido quepa en la clase lo mira el servidor. @param {object} data el mensaje, sin `t` ni `rid` @param {number} [now]
 */
export function createProblem(data, now = Date.now()) {
  const bad = (field, message) => ({ field, message });
  if (data === null || typeof data !== 'object' || Array.isArray(data)) return bad('config', 'Ese torneo no vale.');
  const KEYS = ['kind', 'groupId', 'mode', 'days', 'perDay', 'until', 'lesson', 'minutes', 'rounds', 'help', 'title'], other = Object.keys(data).find((key) => !KEYS.includes(key));
  if (other !== undefined) return bad(other.slice(0, 30), 'Esa opción del torneo no existe.');
  const { kind, groupId, mode, days, perDay, until, lesson, minutes, rounds, help, title } = data, friends = kind === 'friends';
  if (!KINDS.includes(kind)) return bad('kind', 'Elige con quién es el torneo.');
  if (groupId !== undefined && groupId !== null && (friends || !isInt(groupId, 1, Number.MAX_SAFE_INTEGER))) return bad('groupId', friends ? 'Un torneo con amigos no es de ninguna clase.' : 'Elige la clase.');      // en clase, sin `groupId`: «Con código» (§5)
  if (!MODES.includes(mode)) return bad('mode', 'Elige si es de hoy o por jornadas.');
  if (mode === 'days' ? !(Array.isArray(days) && days.length <= 7 && days.every((d) => CREATE.days.includes(d)) && new Set(days).size === days.length) : days !== undefined) return bad('days', 'Elige qué días jugáis.');
  if (mode === 'days' ? !(perDay === undefined || CREATE.perDay.includes(perDay)) : perDay !== undefined) return bad('perDay', 'Elige una ronda al día o dos.');
  if (until !== undefined && until !== null && (friends || mode !== 'today' || !Number.isSafeInteger(until) || until <= now || until > now + CREATE.untilMaxMs)) return bad('until', 'Esa hora no vale.');
  if (lesson !== undefined && (friends || mode !== 'days' || !isInt(lesson, LESSON.min, LESSON.max) || lesson % LESSON.step)) return bad('lesson', `Tu clase dura entre ${LESSON.min} y ${LESSON.max} minutos.`);
  if (!CREATE.minutes.includes(minutes)) return bad('minutes', 'Elige 5, 7 o 10 minutos por persona.');
  if (rounds !== undefined && rounds !== null && !isInt(rounds, 2, 5)) return bad('rounds', 'Ese número de rondas no vale.');
  if (typeof help !== 'boolean') return bad('help', 'Elige con ayudas o sin ellas.');
  if (title !== undefined && (typeof title !== 'string' || [...title].length > CREATE.titleMax || (friends && title.trim()))) return bad('title', friends ? 'Solo los torneos de clase llevan título.' : `El título tiene ${CREATE.titleMax} letras como mucho.`);
  return null;
}

// ═════════════════════════ Momentos (§6) ═════════════════════════
/** `tour.phase` de un torneo abierto, en el orden en que pasan. `resume` solo si hay partidas a medias; `semis`, solo con cuadro; `dayend`, al cerrar un día. */
export const PHASES = Object.freeze(['lobby', 'resume', 'pairs', 'round', 'between', 'dayend', 'cup', 'semis', 'final', 'ceremony']);
/** En qué tramo se está (`tour.stage`): hace falta porque `pairs` y `between` se repiten en los tres. */
export const STAGES = Object.freeze(['rounds', 'semis', 'final']);
/** «¿Con quién te toca?» va ANTES DE CADA uno de estos: también antes de las semifinales y de la final. */
export const PAIRS_BEFORE = Object.freeze(['round', 'semis', 'final']);
/** Los momentos en los que se juega: hay mesas en `tour.tables`. */
export const PLAYING = Object.freeze(['resume', 'round', 'semis', 'final']);
/** Quién ha parado los relojes (`tour.paused.by`): el docente · un reinicio del servidor («Han vuelto 18 de 19») · se ha caído media clase. */
export const PAUSES = Object.freeze(['host', 'restart', 'net']);
/** Una mesa en la lista (`tour.tables[].state`). Sin quién ha ganado. */
export const TABLE_STATES = Object.freeze(['playing', 'paused', 'saved', 'done']);
/** Una partida del cuadro (`cup.semis[].state`, `cup.final.state`). 'tie': tablas, y va a haber cortita (12 s); luego sigue 'playing' con `leg: 2`. */
export const CUP_STATES = Object.freeze(['wait', 'playing', 'tie', 'saved', 'done']);
/** `you.state` · `you.cup`: lo suyo en el cuadro. 'semis' y 'final': la juega. 'silver' y 'bronze': la medalla que ya tiene. */
export const YOU_STATES = Object.freeze(['playing', 'waiting', 'resting', 'done', 'late']);
export const YOU_CUP = Object.freeze(['semis', 'final', 'silver', 'bronze']);
/** Qué deshizo el empate por entrar (`cup.why`, `host.cut.out[].why`): TIES de ./torneo.js sin 'points'. En pantalla, 'deep' se dice igual que 'power'. */
export const WHYS = Object.freeze(['played', 'power', 'among', 'ahead', 'deep', 'luck']);
/** `tour.moments[].kind` (§6.6). `id`: a quién se nombra (quien gana; en tablas, una de las dos personas) · `text`: la frase, ya escrita. */
export const MOMENTS = Object.freeze(['mate', 'pass', 'point', 'draw', 'best']);
/** Por qué se marca sola una mesa en los mandos (`host.flags[].why`): 3 minutos sin mover · se le ha ido internet. */
export const FLAGS = Object.freeze(['idle', 'net']);
/** Qué partida no se puede jugar porque falta alguien (`host.missing.what`): las semifinales · una semifinal guardada · la final. */
export const MISSING = Object.freeze(['semis', 'resume', 'final']);
/** La columna `cup` de chess_tournament_games. 'short': la cortita; no da puntos, y fromBase la salta. Su tablero es SHORT_N más el de su partida. */
export const GAME_CUP = Object.freeze(['', 'semi', 'final', 'short']);
export const SHORT_N = 100;
/** La columna `state` de chess_tournaments y la de chess_tournament_games. */
export const TOUR_STATES = Object.freeze(['waiting', 'playing', 'done', 'stopped']);
export const GAME_STATES = Object.freeze(['playing', 'saved', 'done', 'rest']);
/** chess_tournament_players.paid: nada · terminar · terminar y copa. */
export const PAID = Object.freeze({ none: 0, finish: 1, cup: 2 });

// ═════════════════════════ Mensajes (§8) ═════════════════════════
/** Del cliente (§8.1). Lo que no esté aquí se rechaza. La partida se juega con los `tb_…` de siempre. */
export const C2S = freezeAll({
  create: 'ct_create', open: 'ct_open', join: 'ct_join', board: 'ct_board', resume: 'ct_resume', leave: 'ct_leave', start: 'ct_start',
  do: 'ct_do', table: 'ct_table', missing: 'ct_missing', look: 'ct_look', invite: 'ct_invite',
});
/**
 * Del servidor. `state` y `boards` son los de §8.2 y §8.3. Los demás no están en el contrato y hacen falta para contestar (paso 0):
 *   made        { id }                                  el torneo ya existe (aún cerrado): se abre con `ct_open`
 *   left        { code, reason }                        ya no está dentro: reason, una de LEFT
 *   opened      { id, code, kind, title, round, stage } a la clase conectada, al abrir el día: «¡Empieza la ronda 3!», con «Entrar» (§13). Solo con ?ajedrez=1
 *   invite      { id, code, from: { id, username, equipped }, expiresAt }   con amigos; se acepta con `ct_join { code }`
 *   inviteSent  { id, userId, expiresAt }
 */
export const S2C = freezeAll({ state: 'ct_state', boards: 'ct_boards', made: 'ct_made', left: 'ct_left', opened: 'ct_opened', invite: 'ct_invite', inviteSent: 'ct_invite_sent' });
/** Con qué se contesta a cada mensaje: es el que lleva de vuelta el `rid`. */
export const REPLIES = freezeAll({
  ct_create: S2C.made, ct_open: S2C.state, ct_join: S2C.state, ct_board: S2C.state, ct_resume: S2C.state, ct_leave: S2C.left, ct_start: S2C.state,
  ct_do: S2C.state, ct_table: S2C.state, ct_missing: S2C.state, ct_look: S2C.boards, ct_invite: S2C.inviteSent,
});
/**
 * `ct_do { do }`. 'next': lo que viene (la ronda, las semifinales o la final), sin esperar, o «Una ronda más» en `dayend` · 'cup': «Semifinales ahora» (con 7
 * o menos, «Ir a la final ahora») · 'later': «Acabar por hoy», con `tables` · 'stop': «Terminar sin final». Con amigos (§6.4), solo lo de `friends`, y pausar, entre rondas.
 */
export const HOST_DOES = freezeAll({ class: ['pause', 'resume', 'next', 'cup', 'later', 'stop'], friends: ['pause', 'resume', 'later'] });
/** `ct_do { do: 'later', tables }`: guardar las partidas, o que sean tablas. Las del cuadro se guardan siempre (§4.8). Con amigos, siempre 'save'. */
export const LATER_TABLES = Object.freeze(['save', 'draw']);
/** `ct_table { n, do }`: parar su reloj · seguir · 2 minutos más a cada reloj · dejarla para otro día · poner el resultado (`result`) · deshacerlo (8 s). */
export const TABLE_DOES = Object.freeze(['pause', 'resume', 'time', 'save', 'result', 'undo']);
/** `ct_table { result }`, y lo que avisa una mesa al acabar (`ended.won`): siempre uno de los tres. Una partida del cuadro no admite 'draw' del docente. */
export const RESULTS = Object.freeze(['w', 'b', 'draw']);
/** `ct_missing { do }`: esperar a otro día · que entre quien va después. */
export const MISSING_DOES = Object.freeze(['wait', 'next']);
/** Por qué deja de estar dentro (`ct_left.reason`), con su frase. null: no hace falta decir nada. */
export const LEFT = freezeAll({
  left: null, dayend: 'El torneo sigue otro día.', finished: null, stopped: 'El torneo se ha terminado.', mode_off: 'El ajedrez está descansando.',
  not_allowed: 'Ahora no puedes jugar en línea.', elsewhere: 'Has seguido el torneo en otro sitio.', deleted: 'Este torneo ya no existe.',
});

// ═════════════════════════ Lo que dura cada cosa ═════════════════════════
/** Lo que tardan las caras en volar a su sitio en la pizarra, y lo que el servidor se calla mientras: ni `cup` ni `you.cup` a los portátiles, solo `reveal: true` (§6). */
export const REVEAL = freezeAll({ flyMs: 6500, holdMs: 7 * SECOND });
export const TIMINGS = freezeAll({
  pairsMs: { class: 15 * SECOND, friends: 8 * SECOND },      // «¿Con quién te toca?»: antes de cada ronda, de las semifinales y de la final
  betweenMs: 30 * SECOND, betweenCupMs: 15 * SECOND,          // entre rondas · tras la última ronda y tras las semifinales, y a `cup`
  dayendMs: 60 * SECOND, cupMs: 15 * SECOND, revealMs: REVEAL.holdMs, ceremonyMs: 60 * SECOND,
  tieMs: 12 * SECOND,                                         // «¡Empate! Otra partida cortita»: `state: 'tie'`, y sigue con `leg: 2`
  replayMs: 12 * SECOND, replayMoves: 5,                      // la ceremonia empieza repitiendo las cinco últimas jugadas de la final
  resumeMs: 6 * MINUTE, resumeCupMs: 11 * MINUTE,             // lo más que dura `resume`; si hay una semifinal a medias (y algo más con cortita)
  lateMs: 3 * MINUTE,                                         // quien llega en los 3 primeros minutos de una ronda aún se sienta; pasados, se apunta el +1 de descansar
  firstMoveMs: MINUTE,                                        // la primera jugada de la partida, aparte; pasado, corre su reloj
  savedBankMs: 3 * MINUTE,                                    // al guardar para otro día, lo más que queda en cada reloj (las del cuadro y con amigos, enteros)
  bothGoneMs: 3 * MINUTE,                                     // se van las dos personas («Hoy»): tablas. Solo con el torneo en marcha y más de la mitad conectada
  missingFriendsMs: 2 * MINUTE,                               // con amigos, si falta alguien del cuadro, entra quien va después
  netWindowMs: 10 * SECOND, netShare: 0.5,                    // si en 10 s se cae la mitad o más, pausa 'net'; sigue cuando vuelve más de la mitad
  emptyMs: 10 * MINUTE,                                       // sin nadie, en pausa 'net' o con el docente fuera: se guarda todo y se cierra
  restart: { share: 0.8, maxMs: 90 * SECOND, turnMs: 10 * SECOND },      // tras un reinicio: en pausa hasta que vuelvan 8 de cada 10 o pasen 90 s; a quien le tocaba, 10 s al menos
  writeMs: 10 * SECOND,                                       // cada cuánto se escriben las jugadas de las mesas en juego (`batchPeek`)
  tableCloseMs: 15 * SECOND,                                  // una mesa del torneo se cierra 15 s después de acabar
  undoMs: 8 * SECOND, tablePauseMs: 3 * MINUTE, moreMs: 2 * MINUTE, idleMs: 3 * MINUTE,      // deshacer un resultado · el reloj parado vuelve solo · «2 minutos más» · «3 min sin mover»
  stateMs: 150, lobbyStateMs: 500, boardsMs: 500,             // los cambios se juntan; los tableros en pequeño, como mucho cada medio segundo
  mateMs: 5 * SECOND, mateGapMs: 30 * SECOND, passMs: 5 * SECOND, medalMs: 5 * SECOND,      // en la pizarra, a pantalla completa; y el bronce, en su portátil
  inviteMs: MINUTE,
  movesDays: 60, staleDays: 120,                              // las jugadas se borran a los 60 días de acabar; sin tocar en 120, pasa a `stopped`
});

// ═════════════════════════ Topes ═════════════════════════
export const LIMITS = freezeAll({
  open: 6,                                 // torneos abiertos a la vez en el servidor (`ct_full`); además reservan sitio en LIMITS.tables de las mesas
  groupOpen: 1, groupUnfinished: 2,        // por clase: uno abierto a la vez (`ct_has_open`) y dos sin acabar (`ct_two`)
  hostUnfinished: 5,                       // sin acabar, por persona que crea
  look: 5,                                 // mesas que se miran a la vez (`ct_look`)
  ahead: 6, aheadShare: 1 / 3,             // «Van delante hoy»: mientras quepan en 6 nombres y no pasen de un tercio de la gente
  best: 3,                                 // «Lo mejor de la ronda»: tres personas
  entryMisses: 2,                          // se puede faltar a dos rondas y entrar en el cuadro (enough, en ./torneo.js)
  invites: 8,
  bytes: { people: 9216, host: 3072, state: 3072, boards: 3072 },      // §8.6: `ct_state` con `people` · lo que añade `host` · sin `people` · `ct_boards` con 20 mesas
});
/** Por persona. Los códigos fallados cuentan como en las demás salas (60 por minuto y dirección). */
export const RATES = freezeAll({ other: { windowMs: 10 * SECOND, max: 20 }, create: { windowMs: MINUTE, max: 5 }, join: { windowMs: MINUTE, max: 20 }, invite: { windowMs: MINUTE, max: 10 } });

// ═════════════════════════ Premios (§12) ═════════════════════════
/** Las cifras del torneo del Trivial. `real`: partidas DE VERDAD (PRIZES.real de las mesas: 2 minutos y 4 jugadas propias) para cobrar. Las medallas no pagan. */
export const PRIZES = freezeAll({ finishCoins: 40, finishXp: 60, cupCoins: 40, real: 2, cupPeople: 4, finishPerDay: 3, cupPerDay: { class: 2, friends: 1 }, reason: 'chess_tournament' });
/** `place` en la vitrina y en chess_tournament_players: Copa, plata y bronce (terceras, normalmente dos). De ahí para atrás no se guarda. */
export const PLACES = freezeAll({ gold: 1, silver: 2, bronze: 3 });
export const ACHIEVEMENTS = freezeAll({ finish: 'ajedrez-torneo', cup: 'ajedrez-copa' });

// ═════════════════════════ Errores (§8.5) ═════════════════════════
/** Los propios, con su frase. Los demás son los de las otras salas: not_host, wrong_phase, already_in_room, client_outdated, validation, rate_limited. */
export const ERRORS = freezeAll({
  ct_full: 'Ahora mismo no cabe otro torneo. Prueba en un ratito.',
  ct_class_only: 'Este torneo es de una clase. Pide a tu profe el código de la clase.',
  ct_closed: 'El torneo sigue otro día.',
  ct_few: 'Hacen falta 4 personas.',
  ct_has_open: 'Esta clase ya tiene un torneo abierto.',
  ct_two: 'Esta clase ya tiene dos torneos sin acabar.',
});
/** Con uno de los interruptores que mandan apagado (§5). */
export const RESTING = 'El ajedrez está descansando';
/** `already_in_room` sin `details`: alguna de sus pestañas es de una versión anterior y no sabría adónde ir (§7.2 y §11). */
export const ALREADY_ELSEWHERE = 'Ya estás en un torneo. Recarga la página para volver.';

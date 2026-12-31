// Clásicos · CONSTANTES COMUNES al servidor y a las pantallas (contrato: docs/CLASICOS.md §5 a §7).
//
// Nombres de los mensajes, errores con su frase, límites, tiempos de la mesa y lo que tarda en verse cada cosa. Ni DOM, ni reloj, ni un
// solo import. Un nombre o un número de aquí no se escribe en ningún otro sitio. Los tiempos de una jugada de cartas (turno, color, pillar…)
// son del juego y están en TIMES, de ./cartas.js.
//
//   CLASSICS_MODE · CLASSIC_GAMES · gameBySlug       los juegos que hay
//   C2S · S2C · newRid · RID                         mensajes, y el número que lleva cada petición
//   ROOM_PHASES · CARD_PHASES · PAUSE_KINDS · CARD_MOVES · LOOSE   fases y jugadas
//   EVENTS · DRAW_WHY · END_REASONS · MOMENTS        lo que ha pasado
//   ERRORS · LEFT                                    códigos de error y por qué se sale de una mesa, con su frase
//   LIMITS · RATES · TABLE_TIMES                     límites y tiempos de la mesa
//   ANIM · eventMs                                   lo que tarda en verse cada suceso
//   CALM_EMOTES                                      los emojis que dan ánimos. Ya no lo usa ninguna pantalla de esta versión, pero sí las de la publicada: se queda mientras haya pestañas suyas abiertas

const freezeAll = (o) => { for (const v of Object.values(o)) if (v && typeof v === 'object') freezeAll(v); return Object.freeze(o); };
const SECOND = 1000, MINUTE = 60_000;

// ═════════════════════════ Los juegos ═════════════════════════
/** El modo: su interruptor (CONTROL.switchableModes), su clave en `notices` de GET /api/me, `mode` en la presencia y `game` en room-path. */
export const CLASSICS_MODE = 'classics';
/** `id`: en el código y en los mensajes · `slug`: en las direcciones · `mode`: su interruptor, además del de todos · `client`: el TABLES_CLIENT que lo trae · `variants`: las colas de la partida rápida. */
export const CLASSIC_GAMES = freezeAll({
  cards: { id: 'cards', slug: 'cartas', name: 'La Última Carta', mode: 'cards', client: 1, variants: ['classic', 'calc'] },
  chess: { id: 'chess', slug: 'ajedrez', name: 'Ajedrez', mode: 'chess', client: 2, variants: ['classic'] },
  draw: { id: 'draw', slug: 'dibuja', name: 'Dibuja y adivina', mode: 'draw', client: 3, variants: [] },
});
/** El juego de una dirección (`/clasicos/:juego/crear`). null si no existe: se vuelve al menú. */
export const gameBySlug = (slug) => Object.values(CLASSIC_GAMES).find((game) => game.slug === slug) ?? null;

// ═════════════════════════ Mensajes (WebSocket) ═════════════════════════
/** Del cliente. Todos llevan `rid`; `tb_act` de turno, además, `turnSeq`. Qué lleva cada uno: §6.1. */
export const C2S = freezeAll({
  session: 'tb_session_get', create: 'tb_create', join: 'tb_join', watch: 'tb_watch', resume: 'tb_resume', leave: 'tb_leave',
  config: 'tb_config', start: 'tb_start', kick: 'tb_kick', level: 'tb_level', again: 'tb_again', here: 'tb_here', finish: 'tb_finish', mute: 'tb_mute',
  invite: 'tb_invite', inviteReply: 'tb_invite_reply', queue: 'tb_queue', queueLeave: 'tb_queue_leave', emote: 'tb_emote', act: 'tb_act',
  me: 'tb_me', tell: 'tb_tell', class: 'tb_class', classDo: 'tb_class_do',      // mesas de una clase (docs/DIBUJA.md §4)
});
/** Del servidor. Los errores llegan como siempre: `{ t:'error', rid, code, message, details }`. */
export const S2C = freezeAll({
  session: 'tb_session', room: 'tb_room', left: 'tb_left', did: 'tb_did',
  invite: 'tb_invite', inviteSent: 'tb_invite_sent', inviteResult: 'tb_invite_result', queue: 'tb_queue', emote: 'tb_emote',
  called: 'tb_called', classAll: 'tb_class_all', classOne: 'tb_class_one',
});

/** La forma de un `rid`: `t` + seis letras de esta carga de página + `-` + contador. */
export const RID = /^t[a-z]{6}-[1-9]\d{0,8}$/;
const page = Array.from(globalThis.crypto.getRandomValues(new Uint8Array(6)), (n) => 'abcdefghijkmnpqrstuvwxyz'[n % 24]).join('');
let rids = 0;
/**
 * El número de una petición: uno nuevo cada vez, el mismo al reenviarla tras reconectar. Las seis letras hacen que, al recargar, el
 * contador vuelva a 1 sin que el servidor lo tome por una petición que ya hizo. Nunca empieza por `v`, que es de El Gran Viaje.
 */
export const newRid = () => `t${page}-${++rids}`;

// ═════════════════════════ Fases y jugadas ═════════════════════════
/** `room.phase`. En `paused` está parado todo: con `alone`, porque queda una sola persona; sin él, porque el servidor acaba de volver. */
export const ROOM_PHASES = Object.freeze(['lobby', 'playing', 'paused', 'finished']);
/** `state.phase` y `clock.kind` de La Última Carta. */
export const CARD_PHASES = Object.freeze(['play', 'drawn', 'color', 'solve', 'doubt', 'end']);
/** … y los `clock.kind` sin turno de nadie (`clock.seat: null`): entre rondas y, con la partida acabada y dos que quieren otra, la revancha. */
export const PAUSE_KINDS = Object.freeze(['between', 'again']);
/** Las jugadas de `tb_act.move`: qué lleva cada `type` además de él. Un `?` al final: no siempre. */
export const CARD_MOVES = freezeAll({
  play: ['card', 'color?', 'swapWith?'], draw: [], keep: [], color: ['color'], answer: ['n', 'value'], accept: [], doubt: [],
  call: ['window?'], catch: ['window'], side: ['n', 'value'],
});
/** Las sueltas: no miran `turnSeq` ni reinician el reloj de quien juega (§5.5). */
export const LOOSE = Object.freeze(['call', 'catch', 'side']);
/** `value` de una respuesta: entero, de cero a esto. Otra cosa es `validation` y no gasta el intento. */
export const VALUE_MAX = 99_999;

// ═════════════════════════ Lo que ha pasado ═════════════════════════
/** Los sucesos de `events` (los de cartas.js). Qué lleva cada uno: §6.4. */
export const EVENTS = Object.freeze(['deal', 'flip', 'turn', 'play', 'solved', 'draw', 'keep', 'color', 'skipped', 'direction', 'swap', 'rotate', 'reshuffle', 'call', 'caught', 'doubt', 'doubted', 'bell', 'left', 'rest', 'back', 'end']);
/** Por qué se roba (`draw.why`). */
export const DRAW_WHY = Object.freeze(['turn', '+2', '+4', 'late', 'wrong', 'bluff', 'doubt']);
/** Por qué ha acabado (`final.reason`). `broken`: esa mesa se ha estropeado y se paga lo hecho. */
export const END_REASONS = Object.freeze(['empty', 'clock', 'stuck', 'alone', 'broken']);
/**
 * «Lo mejor de la partida» (`final.moments`: { id, n, seat?, text? }), siempre bueno, de lo más raro a lo más corriente. `own`: es de quien lo
 * recibe y lleva su `seat`; los de la mesa no llevan. `one`: la frase con n = 1. `{text}`: la operación, solo al haberla domado.
 */
export const MOMENTS = freezeAll({
  streak: { own: true, text: 'Tu mejor racha: {n} seguidas' },
  tamed: { own: true, text: 'Has domado {text}' },
  doubts: { own: true, one: 'Has cazado un farol', text: 'Has cazado {n} faroles' },
  caught: { own: true, one: 'Has pillado una vez', text: 'Has pillado {n} veces' },
  calls: { own: true, one: 'Has avisado a tiempo', text: 'Has avisado a tiempo {n} veces' },
  played: { own: true, one: 'Has echado una carta', text: 'Has echado {n} cartas' },
  directions: { own: false, one: 'Hubo un cambio de sentido', text: 'Hubo {n} cambios de sentido' },
  wilds: { own: false, one: 'Hubo un cambio de color', text: 'Hubo {n} cambios de color' },
});

// ═════════════════════════ Errores ═════════════════════════
/**
 * Los errores que puede contestar una mesa, con la frase que se enseña si el servidor no tiene una más precisa. Los que ya existían significan
 * lo mismo que en las otras salas; los de control.assertMode llevan la suya.
 */
export const ERRORS = freezeAll({
  validation: 'Hay algún dato que no es correcto.', rate_limited: '¡Vas muy rápido! Espera un poquito y vuelve a intentarlo.',
  room_not_found: 'No hay ninguna sala con ese código. Revisa que esté bien escrito.', room_full: 'Esa sala está llena. ¿Miras cómo juegan?',
  already_in_room: 'Ya estás en una partida. Termínala o sal de ella antes de entrar en otra.', not_in_room: 'No estás en ninguna sala.',
  not_host: 'Solo quien manda en la sala puede hacer eso.', not_enough_players: 'Hace falta otra persona para empezar.',
  not_friends: 'Solo puedes invitar a tus amigos.', friend_offline: 'Ahora mismo no está en línea.', friend_unavailable: 'Ahora mismo no puede jugar en línea.',
  invite_expired: 'Esa invitación ya no vale.', online_off: 'Pídele a tu profe que te deje jugar en línea.', online_private_only: 'Solo puedes jugar en salas con código.',
  server_restarting: 'El juego se está actualizando. Volvemos enseguida.', client_outdated: 'Hay una versión nueva del juego. Recarga la página.',
  internal: 'Algo ha fallado en la nave. Inténtalo de nuevo.',
  // los nuevos
  tables_full: 'Ahora mismo no cabe ni una mesa más. Prueba en un ratito.', banned: 'No puedes volver a entrar en esta sala.',
  game_in_progress: 'La partida ya ha empezado y no se puede mirar.', wrong_phase: 'Eso solo se puede hacer antes de empezar.',
  not_now: 'Eso ahora no toca.', not_your_turn: 'Todavía no te toca.', not_playable: 'Esa carta ahora no vale.', color: 'Elige un color.',
  illegal: 'Esa jugada no vale.', promo: 'Elige en qué se convierte tu peón.',
  no_class: 'Para jugar necesitas estar en una clase. Pídele el código a tu profe.', other_class: 'Esa mesa es de otra clase.',
  other_table: 'En esa mesa juega quien ha puesto tu profe. Pregúntale cuál es la tuya.',
  class_wait: 'Se juega cuando tu profe abre las mesas.', class_off: 'Así lo ha puesto tu profe por ahora. ¡Hay más juegos!',
  stale: 'La mesa ya ha cambiado.', emote_wait: 'Ese emote ahora no toca.',
});
/** Dos frases que no salen solas de su código. */
export const ALREADY_ELSEWHERE = 'Ya estás en otra mesa. Recarga la página para volver.';          // already_in_room sin `details`: alguna de sus pestañas es de una versión anterior (§15)
export const LEVEL_TOO_LOW = 'Elige desde un curso menos que el tuyo.';                             // validation de tb_level, `details.field: 'level'`
/** Por qué deja de estar en una mesa (`tb_left.reason`). null: no hace falta decir nada. */
export const LEFT = freezeAll({
  left: null, kicked: 'Quien manda te ha sacado de esta sala.', moved: 'Tu profe te ha sacado de esta mesa. Mira si te ha puesto en otra.', closed: 'La sala se ha cerrado.', idle: 'La sala se ha cerrado porque nadie la usaba.',
  mode_off: 'Así lo ha puesto tu profe por ahora. ¡Hay más juegos!', elsewhere: 'Has seguido la partida en otro sitio.', not_allowed: 'Ahora no puedes jugar en línea.',
  class: 'Esa mesa es de una clase en la que ya no estás.', teacher: 'Tu profe ha cerrado la mesa. Lo que habías hecho cuenta.',
  no_watch: 'Quien manda ha elegido que esta partida no se pueda mirar.',
  lost: 'El juego se ha actualizado y esta mesa no se ha podido guardar. ¡Lo sentimos! Podéis empezar otra.',
  broken: 'Esta mesa se ha estropeado. ¡Lo sentimos! Lo que habíais hecho cuenta.', timeout: 'No quedaba nadie en la mesa y se ha cerrado. Lo que habíais hecho cuenta.',
});

// ═════════════════════════ Límites y tiempos de la mesa ═════════════════════════
export const LIMITS = freezeAll({
  tables: 120,                       // entre todos los clásicos (`tables_full`)
  watchers: 10,                      // mirando, por mesa
  roomBytes: 4096,                   // un `tb_room` jugando: 8 personas y 20 cartas
  finalBytes: 12_288,                // … y en `finished`
  stateBytes: 65_536,                // el estado de un juego, en JSON
  rids: 8,                           // peticiones que recuerda cada asiento
  trace: 30,                         // últimos cambios que recuerda cada mesa, por si acaba en `broken`
  calcList: 40,                      // operaciones de `final.you.calc.list`, las últimas
  resisted: 5,                       // … y de `resisted`
  moments: 3,                        // … y de `final.moments`
  invites: 8,                        // invitaciones sin contestar a la vez
  breakAfter: 5,                     // revanchas seguidas antes de «¿Un descansito?»
});
/** Mensajes por persona, además del general de la pasarela. `act`: también las sueltas. */
export const RATES = freezeAll({
  create: { windowMs: MINUTE, max: 10 }, join: { windowMs: MINUTE, max: 20 }, config: { windowMs: 10 * SECOND, max: 20 }, invite: { windowMs: MINUTE, max: 12 },
  emote: { windowMs: 10 * SECOND, max: 5 }, act: { windowMs: 10 * SECOND, max: 40 },
  class: { windowMs: 10 * SECOND, max: 40 },      // lo que manda el profe con toda la clase delante
});
/** Tiempos de la mesa, en milisegundos. Los del juego los da su adaptador. */
export const TABLE_TIMES = freezeAll({
  awayShownMs: 6 * SECOND,           // sin conexión: cuándo lo ven los demás («Volviendo…»)
  absentTurnMs: 45 * SECOND,         // en su turno se le espera esto, una sola vez por partida
  lobbySeatMs: 45 * SECOND,          // en la espera se le guarda el sitio
  restAfter: 2,                      // turnos seguidos sin tocar nada hasta «Descansando»
  aloneFinishMs: 45 * SECOND,        // a solas: desde cuándo vale `tb_finish` (`alone.canFinishAt`)
  aloneMaxMs: 3 * MINUTE,            // … y cuándo se termina sola
  emptyMs: 3 * MINUTE,               // nadie conectado con la partida en marcha: se paga y se cierra
  againMs: 10 * SECOND, againAllMs: 3 * SECOND,      // revancha: desde que hay dos que sí; y si ya lo han dicho todos los que están
  againStayMs: 30 * SECOND,          // … y donde sigue toda la mesa (`stay`, en el adaptador), mientras alguien no haya contestado: que dé tiempo a ver la galería
  lobbyIdleMs: 30 * MINUTE, finishedMs: 10 * MINUTE, quickFinishedMs: 90 * SECOND,      // cuándo se borra la mesa
  bankLagMs: 500,                    // reloj por persona: cortesía por la red
  askHereMs: 5 * MINUTE, giveUpMs: 6 * MINUTE,      // sin reloj: «¿Sigues ahí?», y el turno por perdido
  inviteMs: MINUTE,
  stopMaxMs: 10 * MINUTE,            // parada por el profe: como mucho esto, por si se le olvida
  queueFull: 4, queueMs: 6 * SECOND, queueOtherMs: 20 * SECOND, queueNobodyMs: MINUTE,  // cola: con cuatro, ya; con menos, a los 6 s; hay gente en la otra; no hay nadie
  restartMaxMs: 15 * MINUTE, restartWaitMs: 30 * SECOND, resumeTurnMs: 10 * SECOND,     // al volver el servidor: más tarde se pierde; se espera a todos; lo que recupera quien jugaba
  calmMs: 4 * SECOND,                // la calma de los emotes: cuánto dura desde que se ha visto algo que le da rabia a alguien (docs/EMOTES.md §8)
});
export const CALM_EMOTES = Object.freeze(['👍', '💪', '❤️']);

// ═════════════════════════ Lo que tarda en verse ═════════════════════════
/** Milisegundos de cada suceso de cartas (§10.7). Lo que no está no se espera. El turno empieza a contar detrás; jugar se puede desde el principio. */
export const ANIM = freezeAll({
  deal: 3000, flip: 330, play: 520, drawEach: 380, reshuffle: 600, color: 600, direction: 700, skipped: 700, swap: 1600, rotate: 1600, caught: 700, doubted: 900, bell: 1500,
  max: 3000,                         // un solo suceso, como mucho
});
/** Lo que tarda uno. `solved` no se espera: el «¡Bien!» es solo de quien calcula, y su cortesía ya cuenta desde que se quita (TIMES.right). */
export const eventMs = ({ t, n }) => (t === 'draw' ? Math.min(ANIM.max, n * ANIM.drawEach) : EVENTS.includes(t) ? ANIM[t] ?? 0 : 0);

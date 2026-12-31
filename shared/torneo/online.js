// TriviGalaxia · Modo torneo · CONSTANTES COMUNES al servidor y al cliente (contrato: docs/TORNEO.md §7 y §8).
//
// Ni DOM, ni azar. Las reglas (parejas, copas, desempates, menciones) están en ./reglas.js. Aquí va lo demás: nombres de los mensajes,
// opciones, lo que dura cada cosa, límites y premios. Si hay que cambiar un número, se cambia aquí: ni el servidor ni las pantallas
// llevan ninguno escrito.
import { GALAXY, galaxyMinutes } from './galaxia.js';

export { TOURNAMENT_CLIENT } from './version.js';
export { GALAXY, galaxyMinutes }; // la Copa Galaxia (§24): el porqué de su archivo, en él

const freezeAll = (o) => { for (const v of Object.values(o)) if (v && typeof v === 'object') freezeAll(v); return Object.freeze(o); };

/** El modo: id de su interruptor (solo con amigos), de `mode` en el historial y de `game` en las salas. */
export const TOURNAMENT_MODE = freezeAll({ id: 'tournament', name: 'Torneo', icon: '🏆', minPlayers: 4, maxPlayers: 16, classMaxPlayers: 40 });
export const KINDS = Object.freeze(['class', 'friends']);

// ═════════════════════════ Opciones ═════════════════════════
export const PACES = freezeAll({ corto: { questions: 3 }, normal: { questions: 5 }, sesion: { questions: 5, legs: 2, second: { rounds: 2 } } }); // con amigos: corto y normal
export const pacesOf = (kind) => Object.keys(PACES).filter((id) => kind === 'class' || !PACES[id].legs);
export const TOURNAMENT_CONFIG = freezeAll({
  pace: 'normal', packIds: [], maxPacks: 6, difficulty: 'auto', // 'auto' | 1 | 2 | 3 | 4
  rounds: null, roundsOptions: [1, 2, 3, 4], questions: null, questionsOptions: [3, 5],
  calm: false, surprises: true, cheers: true, fans: true, crowd: true, slowMentions: true, until: null, untilMaxMs: 10_800_000, title: '', titleMax: 24, // until: hora del reloj en ms; la calcula el navegador del profe
  galaxy: false, // la Copa Galaxia (§24): apagada de salida, y solo en clase
});
/** Lo que se elige (y se guarda) de TOURNAMENT_CONFIG; lo demás son topes y listas. */
export const CONFIG_KEYS = Object.freeze(['pace', 'packIds', 'difficulty', 'rounds', 'questions', 'calm', 'surprises', 'cheers', 'fans', 'crowd', 'slowMentions', 'until', 'title']);
/** Las que solo están en la configuración cuando se ponen: sin ellas es, letra por letra, la de siempre, y la sabe leer la versión anterior del juego (§24.9). */
export const EXTRA_KEYS = Object.freeze(['galaxy']);
export const SECONDS = freezeAll({ 1: 25, 2: 20, 3: 20, 4: 20 });   // por dificultad, a room.config.seconds; cada formato multiplica con su timeFactor
export const CALM = 1.5;                                             // «Con calma»: por cuánto se multiplican
export const MIXED = freezeAll({ on: true, kinds: ['friends'], cycle: 2, maxDifficulty: 3 }); // cada cual a su nivel (§5.5)

// ═════════════════════════ Rondas, copas y parejas ═════════════════════════
export const LEAGUE = freezeAll({ auto: 3, short: 2, easyFrom: 24, winPoints: 2, neutralPoints: 1, secondLeg: 2 });
export const CUPS = freezeAll({ ids: ['cometa', 'estrella', 'luna'], twoFrom: 8, threeFrom: 12, quartersFrom: 24, quartersFromShort: 28, maxForSemis: 9 });
/** Por orden alfabético, siempre: no es un orden de mérito. */
export const CUP_NAMES = freezeAll({ cometa: 'Copa Cometa', estrella: 'Copa Estrella', luna: 'Copa Luna' });
export const TIE = freezeAll({ max: 2 });
export const SPECIALS = Object.freeze(['dos-rumbos', 'eclipse', 'manos', 'puente']);
export const BRIDGE = freezeAll({ fixedFromRounds: 2, goal: 0.5 });
export const PAIRING = freezeAll({ met: 40, trio: 15, tries: 6 });

// ═════════════════════════ El cielo, la grada y los ratos ═════════════════════════
export const SKY = freezeAll({ color: 0.60, star: 0.78, lightWeight: 2, crowdWeight: 2, retry: 1, hunt: 1, hintMax: 0.6, guessOptions: 4, roundFrom: 12, roundBig: 100, roundSmall: 25 });
export const SHAPES = Object.freeze(['ballena', 'cohete', 'velero', 'gato', 'seta', 'corona', 'dragon', 'tortuga', 'buho', 'pulpo', 'jirafa', 'tetera']);
export const CROWD = freezeAll({ goal: 0.60 });
export const BATCHES = freezeAll({ class: 3, friends: 1, spare: 2 });
export const HUNT = freezeAll({ perWait: 3, apartClass: 6, apartFriends: 12 });
export const IDLE = freezeAll({ blanksToStopWaiting: 2, nobodyMs: 8_000, watchdogMs: 5_000 });
/** Saludos de la espera y ánimos de la grada. Viajan por su número: aquí no se escribe nada a mano. */
export const HELLOS = Object.freeze(['¡Hola!', '¡A por ello!', '¡Suerte!', '¡Que gane el mejor duelo!', '¡Vengo con ganas!', '¡Nos divertimos!']);
export const CHEERS = Object.freeze(['👍', '🎉', '💪', '❤️', '¡Vamos!', '¡Qué duelo!', '¡Ánimo a los dos!', '¡Bien jugado!']);
/** Las 20 menciones (§4.9). {n}: una luz redonda · {planeta}: nombre del planeta · {nombre}: otra persona. */
export const MENTIONS = freezeAll([
  { id: 'remontada', text: 'La remontada del torneo' },
  { id: 'todas', text: 'Todas las luces de un duelo' },
  { id: 'desempate', text: 'Ganó en el desempate' },
  { id: 'racha', text: 'La racha más larga' },
  { id: 'segunda', text: 'A la segunda, sí' },
  { id: 'cuerda', text: 'No soltó la cuerda' },
  { id: 'manos', text: 'Manos de inventar' },
  { id: 'calma', text: 'Se lo piensa y acierta' },
  { id: 'rayo', text: 'Un rayo cuando hace falta' },
  { id: 'mas', text: 'De menos a más' },
  { id: 'grada', text: 'La voz de la grada' },
  { id: 'siempre', text: 'Luces en todas las rondas' },
  { id: 'primera', text: 'La primera luz del torneo' },
  { id: 'ultima', text: 'La última luz del cielo' },
  { id: 'luz', text: 'Encendió la luz {n}' },
  { id: 'planeta', text: 'Luces en {planeta}' },
  { id: 'puente', text: 'Cruzó el Puente con {nombre}' },
  { id: 'igualado', text: 'Duelo igualadísimo con {nombre}' },
  { id: 'duelo', text: 'Buen duelo con {nombre}' },
  { id: 'sumado', text: 'Se ha sumado a la fiesta' },
]);

// ═════════════════════════ Fases y tiempos ═════════════════════════
/** `teams` y `galaxy`, solo si se juega la Copa Galaxia (§24): los equipos, y las preguntas. */
export const PHASES = Object.freeze(['lobby', 'intro', 'draw', 'vs', 'pick', 'duels', 'recap', 'cups', 'fans', 'final', 'teams', 'galaxy', 'ceremony', 'finished']);
export const SCENES = Object.freeze(['telon', 'cielo', 'copa', 'galaxia', 'momentos', 'aplauso']);
export const TIMINGS = freezeAll({
  introHostGoneMs: 60_000, introShortMs: 8_000, vsPerCupMs: 3_000, drawMs: 8_000, drawFixedMs: 5_000, vsMs: 6_000, pickMs: 8_000, afterDuelsMs: 1_500,
  recapMs: 10_000, cupsMs: 20_000, cupsShortMs: 12_000, fansMs: 12_000, teamsMs: 15_000, teamsShortMs: 12_000,
  duel: { countdownMs: 3_000, revealMinMs: 3_000, revealMs: { 1: 10_000, 2: 7_000, 3: 7_000, 4: 7_000 }, finalRevealMs: { 1: 8_000, 2: 6_000, 3: 6_000, 4: 6_000 }, lastRevealMs: 8_000, eclipseRevealMs: 13_000, scoreboardMs: 500, tiePosterMs: 3_000 },
  ceremony: { class: { telon: 8_000, cielo: 22_000, copa: 15_000, galaxia: 15_000, trio: 6_000, pagina: 10_000, aplauso: 10_000 },
              short: { telon: 5_000, cielo: 12_000, copa: 8_000, galaxia: 8_000, seis: 4_000 },
              friends: { telon: 6_000, cielo: 15_000, copa: 12_000, trio: 4_000 } },
  pingMs: 5_000, muteMs: 10_000, privateOfferMs: 60_000, hurryMs: 240_000,
  awayMs: 45_000, holdMs: 6_000, resumeFriendsMs: 30_000, emptyMs: 180_000, hostGoneMs: 180_000,
  lobbyIdleMs: 1_800_000, betweenLegsMs: 1_800_000, pauseMaxMs: 10_800_000, finishedMs: 600_000, inviteMs: 60_000,
  pulseMs: 500, momentMs: 10_000,
});
export const LIMITS = freezeAll({ tournaments: 12, createPerMin: 5, joinPerMin: 20, otherPer10s: 30, cheersPer10s: 4, invitesPending: 8,
  maxBytes: { people: 8192, state: 6144, ceremony: 7168, galaxy: 7424, pulse: 1228 } }); // galaxy: la ceremonia y el final, con la Copa Galaxia
export const TOURNAMENT_PRIZES = freezeAll({ classCoins: 1, classXp: 10, finishCoins: 40, finishXp: 60, cupCoins: 40, minAnswered: 0.5, minAnswers: 6, minRounds: 2,
  minPeople: 4, minAccounts: 2, rivalAnswered: 0.5, finishPerDay: 3, cupPerDay: { friends: 1, class: 2 },
  galaxyCoins: 20, galaxyPerDay: 1 }); // a cada persona del equipo que gana la Copa Galaxia (§24.8)
export const TITLES_FALLBACK = freezeAll({ class: 'En clase', friends: 'Con amigos' });

// ═════════════════════════ Mensajes (§8) ═════════════════════════
/** Del cliente. La respuesta del duelo va por el `answer` de siempre. */
export const C2S = freezeAll({
  session: 'to_session', create: 'to_create', join: 'to_join', resume: 'to_resume', leave: 'to_leave', config: 'to_config', hello: 'to_hello', start: 'to_start',
  pick: 'to_pick', ready: 'to_ready', extra: 'to_extra', guess: 'to_guess', cheer: 'to_cheer', fan: 'to_fan', here: 'to_here', host: 'to_host',
  private: 'to_private', again: 'to_again', invite: 'to_invite', inviteReply: 'to_invite_reply',
});
/** Del servidor. El duelo llega además en el `room` de siempre, con `room.mode === DUEL_MODE`. */
export const S2C = freezeAll({
  session: 'to_session', people: 'to_people', state: 'to_state', ok: 'to_ok', extra: 'to_extra', pulse: 'to_pulse', moment: 'to_moment', cheers: 'to_cheers', watch: 'to_watch',
  left: 'to_left', kicked: 'to_kicked', closed: 'to_closed', invite: 'to_invite', inviteSent: 'to_invite_sent', inviteResult: 'to_invite_result', inviteClosed: 'to_invite_closed',
});
/** Modo interno de la sala de un duelo: nadie la crea ni la busca, y no está en ONLINE_MODES. */
export const DUEL_MODE = 'duel';
/** Lo que puede hacer quien manda (`to_host { do }`). Con amigos, solo lo de `friends`. */
export const HOST_DOES = freezeAll({ class: ['pause', 'hush', 'resume', 'next', 'shorter', 'final', 'end', 'leg', 'lock', 'kick', 'until', 'fast', 'galaxy'], friends: ['lock', 'kick', 'end'] });
/** Códigos de error propios. Los demás son los de las otras salas. */
export const TOURNAMENT_ERRORS = freezeAll({ notEnoughQuestions: 'not_enough_questions', busy: 'tournaments_busy' });
export const BUSY_MESSAGE = 'Ahora hay muchos torneos. Prueba en un rato.';

// ═════════════════════════ Cuentas ═════════════════════════
/** Lo que enseña la pantalla: «unos N minutos». roundsLeague y roundsCup salen de plan(). */
const PER_ROUND = freezeAll({ 5: [2.5, 2.9, 3.05], 3: [1.75, 2.05, 2.2] });     // menos de 12 personas · menos de 24 · 24 o más
const CALM_CLASS = 1.45;        // en clase, con calma: lo que tardan contestando con el panel táctil de un portátil (docs/TORNEO.md §4.3)
export function minutesOf({ people, roundsLeague, roundsCup, questions, difficulty = 2, calm = false, short = false, friends = false, galaxy = false }) {
  const size = people < 12 ? 0 : people < 24 ? 1 : 2;
  const round = PER_ROUND[questions][size] * (difficulty === 1 ? 1.19 : 1) * (!calm ? 1 : friends ? 1.03 : CALM_CLASS);
  return Math.round((roundsLeague + roundsCup - 1) * round + (short ? 2.9 : friends ? 3.2 : 4.4) + (galaxy ? galaxyMinutes({ questions, difficulty, calm, short }) : 0));
}

/** La configuración de salida. */
export const defaultConfig = () => ({ ...Object.fromEntries(CONFIG_KEYS.map((key) => [key, TOURNAMENT_CONFIG[key]])), packIds: [] });

const bad = (field, message) => { throw Object.assign(new Error(message), { field }); };
const FLAGS = ['calm', 'surprises', 'cheers', 'fans', 'crowd', 'slowMentions'];
/**
 * `base` con los cambios de `patch`, limpia y validada; no toca ninguno de los dos. Lanza `{ field, message }` si algo no vale. Mira solo la
 * forma: que los planetas existan y se puedan usar, que la dificultad esté encendida y que el título no lleve palabrotas lo mira el servidor.
 * @param {'class'|'friends'} kind @param {object|null} base la que hay; sin ella, la de salida @param {object} patch @param {number} [now]
 */
export function mergeConfig(kind, base, patch = {}, now = Date.now()) {
  if (!KINDS.includes(kind)) bad('kind', 'Ese torneo no existe.');
  const next = { ...defaultConfig(), ...base };
  next.packIds = [...next.packIds];
  if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) bad('config', 'La configuración no es válida.');
  const unknown = Object.keys(patch).find((key) => !CONFIG_KEYS.includes(key) && !EXTRA_KEYS.includes(key));
  if (unknown !== undefined) bad(unknown.slice(0, 30), 'Esa opción del torneo no existe.');
  if (patch.pace !== undefined) { if (!pacesOf(kind).includes(patch.pace)) bad('pace', 'Elige cuánto dura el torneo.'); next.pace = patch.pace; }
  if (patch.packIds !== undefined) {
    const ids = patch.packIds;
    if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string' && id.length >= 1 && id.length <= 60) || new Set(ids).size !== ids.length) bad('packIds', 'Hay un planeta repetido o que no existe.');
    if (ids.length > TOURNAMENT_CONFIG.maxPacks) bad('packIds', `Elige ${TOURNAMENT_CONFIG.maxPacks} planetas como mucho.`);
    next.packIds = [...ids];
  }
  if (patch.difficulty !== undefined) { if (![1, 2, 3, 4, 'auto'].includes(patch.difficulty)) bad('difficulty', 'Esa dificultad no existe.'); next.difficulty = patch.difficulty; }
  for (const [key, options, message] of [['rounds', TOURNAMENT_CONFIG.roundsOptions, 'Elige entre 1 y 4 rondas.'], ['questions', TOURNAMENT_CONFIG.questionsOptions, 'Elige 3 o 5 preguntas.']]) {
    if (patch[key] !== undefined) { if (patch[key] !== null && !options.includes(patch[key])) bad(key, message); next[key] = patch[key]; }
  }
  for (const key of FLAGS) if (patch[key] !== undefined) { if (typeof patch[key] !== 'boolean') bad(key, 'Elige sí o no.'); next[key] = patch[key]; }
  if (patch.galaxy !== undefined) {
    if (typeof patch.galaxy !== 'boolean') bad('galaxy', 'Elige sí o no.');
    if (patch.galaxy && !GALAXY.kinds.includes(kind)) bad('galaxy', 'La Copa Galaxia es para los torneos de clase.');
    if (patch.galaxy) next.galaxy = true; else delete next.galaxy; // apagada, no está
  }
  if (patch.until !== undefined) {
    const { until } = patch;
    if (until !== null && (kind !== 'class' || !Number.isSafeInteger(until) || until <= now || until > now + TOURNAMENT_CONFIG.untilMaxMs)) bad('until', 'Esa hora no vale.');
    next.until = until;
  }
  if (patch.title !== undefined) {
    if (typeof patch.title !== 'string') bad('title', 'Ese título no vale. Prueba con otro.');
    const title = patch.title.normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Cs}]+/gu, '').replace(/\s+/g, ' ').trim();
    if (kind !== 'class' && title) bad('title', 'Solo los torneos de clase llevan título.');
    if ([...title].length > TOURNAMENT_CONFIG.titleMax) bad('title', `El título tiene ${TOURNAMENT_CONFIG.titleMax} letras como mucho.`);
    next.title = title;
  }
  return next;
}

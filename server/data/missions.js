// Definiciones de las misiones diarias y semanales (SPEC §6) y su reparto determinista.
// El progreso lo mueve services/missions.js escuchando el bus de eventos de juego.
//
// Cada misión:
//   id, period ('daily' | 'weekly'), group (para no repetir tema en el mismo reparto), icon, name,
//   target, reward (lote para rewards.grant: { coins, xp, gems }),
//   helps (opcional): ayudas de crucigramas que da además al recogerla, { column: 1 }
//   kind:   'count'    suma lo que devuelve el manejador
//           'max'      se queda con el valor más alto visto (récord en una partida, combo...)
//           'distinct' cuenta claves distintas (planetas, días); el manejador devuelve una clave o varias
//   events: { <evento del bus>: (data, info) => valor }   info = { day } (día de juego actual)
//           Un valor falsy (0, false, null, []) significa «este evento no cuenta».
//   requires (opcional): { online: true }  solo si el control parental permite Batalla rápida
//                        { packs: n }      solo si el jugador tiene al menos n planetas
//                        { wrong: n }      solo si tiene al menos n preguntas pendientes de repaso
//                        { modes: [...] }  solo si el profe tiene encendido alguno de esos modos (services/control.js)
//                        { crosswords: true } solo a quien juega a los crucigramas (docs/CRUCIGRAMAS.md §6.5)
//   days (opcional)      días distintos de juego que hacen falta: no sirve de recambio si ya no quedan bastantes
import { createRng } from '../lib/rng.js';

export const MISSIONS_PER_PERIOD = 3;
export const DAILY_BONUS_CHEST = 'wood'; // premio por reclamar las 3 diarias
export const FAST_ANSWER_MS = 5000;      // «respuesta rápida» en misiones y logros

const official = (packId) => (typeof packId === 'string' && !packId.includes(':') ? packId : null); // los paquetes propios no cuentan

const correctAnswers = (target, extra) => ({ kind: 'count', target, events: { answer: (d) => d.correct }, ...extra });
// Una Escalera estelar cuenta como partida jugada desde el primer peldaño subido: caer en la primera pregunta es un solo toque,
// y veinte toques no pueden completar «Juega 20 partidas» (docs/ESCALERA.md §4.8).
const gamesPlayed = (target, extra) => ({ kind: 'count', target, events: { game_end: (d) => d.total > 0 && (d.mode !== 'ladder' || d.correct > 0) }, ...extra });
const combo = (target, extra) => ({ kind: 'max', target, events: { answer: (d) => (d.correct ? d.streak : 0) }, ...extra });
const fastAnswers = (target, extra) => ({ kind: 'count', target, events: { answer: (d) => d.correct && d.ms <= FAST_ANSWER_MS }, ...extra });
const perfectGames = (target, extra) => ({ kind: 'count', target, events: { game_end: (d) => d.perfect && d.total >= 5 }, ...extra });
const distinctPacks = (target, extra) => ({ kind: 'distinct', target, requires: { packs: target }, events: { answer: (d) => official(d.packId) }, ...extra });
const points = (target, extra) => ({ kind: 'count', target, events: { game_end: (d) => d.score }, ...extra });
const adventureLevels = (target, extra) => ({ kind: 'count', target, requires: { modes: ['adventure'] }, events: { adventure_level: (d) => d.passed }, ...extra });
const adventureStars = (target, extra) => ({ kind: 'count', target, requires: { modes: ['adventure'] }, events: { adventure_level: (d) => (d.passed ? d.stars : 0) }, ...extra });

const crosswords = (events, target, extra) => ({ kind: 'count', target, requires: { crosswords: true }, events: { crossword_done: events }, ...extra });
const ownWords = (d) => (d.first ? d.own : 0); // repetir uno ya hecho no cuenta

const daily = (id, group, icon, name, reward, spec) => ({ id, period: 'daily', group, icon, name, reward, ...spec });
const weekly = (id, group, icon, name, reward, spec) => ({ id, period: 'weekly', group, icon, name, reward, ...spec });

/** Misiones diarias: pensadas para completarse en 15-30 minutos de juego. */
const DAILY = [
  daily('d-aciertos-20', 'aciertos', '🎯', 'Acierta 20 preguntas', { coins: 40, xp: 30 }, correctAnswers(20)),
  daily('d-aciertos-35', 'aciertos', '🧠', 'Acierta 35 preguntas', { coins: 60, xp: 40 }, correctAnswers(35)),
  daily('d-partidas-3', 'partidas', '🎮', 'Juega 3 partidas', { coins: 40, xp: 30 }, gamesPlayed(3)),
  daily('d-partidas-5', 'partidas', '🕹️', 'Juega 5 partidas', { coins: 60, xp: 40 }, gamesPlayed(5)),
  daily('d-puntos-3000', 'partidas', '💥', 'Consigue 3000 puntos entre todas tus partidas', { coins: 50, xp: 30 }, points(3000)),
  daily('d-combo-5', 'combo', '⚡', 'Consigue un combo de 5 aciertos seguidos', { coins: 40, xp: 30 }, combo(5)),
  daily('d-combo-8', 'combo', '🌩️', 'Consigue un combo de 8 aciertos seguidos', { coins: 60, xp: 40 }, combo(8)),
  daily('d-rapidas-10', 'velocidad', '💨', 'Acierta 10 preguntas en menos de 5 segundos', { coins: 50, xp: 30 }, fastAnswers(10)),
  daily('d-perfecta-1', 'perfecta', '💯', 'Termina 1 partida sin ningún fallo', { coins: 60, xp: 40 }, perfectGames(1)),
  daily('d-planetas-3', 'explorar', '🪐', 'Juega en 3 planetas distintos', { coins: 50, xp: 30 }, distinctPacks(3)),
  daily('d-reto-diario', 'reto', '📅', 'Completa el reto diario', { coins: 50, xp: 30 },
    { kind: 'count', target: 1, requires: { modes: ['daily'] }, events: { daily_done: () => 1 } }),
  daily('d-campana-2', 'campana', '🚩', 'Supera 2 niveles de la Campaña', { coins: 50, xp: 40 }, adventureLevels(2)),
  daily('d-estrellas-5', 'campana', '⭐', 'Gana 5 estrellas en la Campaña', { coins: 60, xp: 40 }, adventureStars(5)),
  daily('d-supervivencia-10', 'modos', '❤️', 'Acierta 10 preguntas en una partida de Supervivencia', { coins: 50, xp: 40 },
    { kind: 'max', target: 10, requires: { modes: ['survival'] }, events: { survival_end: (d) => d.correct } }),
  daily('d-contrarreloj-8', 'modos', '⏱️', 'Acierta 8 preguntas en un Contrarreloj', { coins: 50, xp: 40 },
    { kind: 'max', target: 8, requires: { modes: ['timeattack'] }, events: { timeattack_end: (d) => d.correct } }),
  daily('d-escalera-5', 'modos', '🪜', 'Sube 5 peldaños en una partida de Escalera estelar', { coins: 50, xp: 40 },
    { kind: 'max', target: 5, requires: { modes: ['ladder'] }, events: { ladder_end: (d) => d.step } }),
  daily('d-repaso-1', 'repaso', '🔁', 'Completa 1 partida de Repaso', { coins: 40, xp: 40 },
    { kind: 'count', target: 1, requires: { wrong: 10, modes: ['review'] }, events: { review_done: () => 1 } }),
  daily('d-online-1', 'online', '⚔️', 'Juega 1 batalla online', { coins: 50, xp: 40 },
    { kind: 'count', target: 1, requires: { online: true, modes: ['quick'] }, events: { game_end: (d) => d.online && d.mode === 'quick' } }),
  // Crucigramas. Van al final y solo entran en el reparto de quien juega a ellos: a los demás no les cambia nada.
  daily('d-cruci-hechos-2', 'cruci-hacer', '🧩', 'Termina 2 crucigramas', { coins: 50, xp: 40 }, crosswords((d) => d.first, 2)),
  daily('d-cruci-estrellas-5', 'cruci-hacer', '⭐', 'Gana 5 estrellas en crucigramas', { coins: 50, xp: 40 }, crosswords((d) => d.newStars, 5)),
  daily('d-cruci-filas-12', 'cruci-palabras', '✏️', 'Acierta 12 palabras de crucigrama', { coins: 40, xp: 30 }, crosswords(ownWords, 12)),
  daily('d-cruci-diario', 'cruci-reto', '📅', 'Completa el crucigrama del día', { coins: 50, xp: 30 }, crosswords((d) => d.onTime, 1)),
  daily('d-cruci-secreta-1', 'cruci-reto', '🔮', 'Adivina una palabra secreta antes de tiempo', { coins: 50, xp: 40 }, crosswords((d) => d.guessed && d.first, 1)),
];

/** Misiones semanales: un objetivo para toda la semana (de lunes a domingo). */
const WEEKLY = [
  weekly('w-aciertos-150', 'aciertos', '🎯', 'Acierta 150 preguntas', { coins: 200, xp: 100, gems: 2 }, correctAnswers(150)),
  weekly('w-partidas-20', 'partidas', '🎮', 'Juega 20 partidas', { coins: 200, xp: 100, gems: 2 }, gamesPlayed(20)),
  weekly('w-puntos-20000', 'partidas', '💥', 'Suma 20 000 puntos entre todas tus partidas', { coins: 200, xp: 100, gems: 2 }, points(20000)),
  weekly('w-combo-10', 'combo', '🌩️', 'Consigue un combo de 10 aciertos seguidos', { coins: 200, xp: 100, gems: 2 }, combo(10)),
  weekly('w-rapidas-50', 'velocidad', '💨', 'Acierta 50 preguntas en menos de 5 segundos', { coins: 200, xp: 100, gems: 2 }, fastAnswers(50)),
  weekly('w-perfectas-3', 'perfecta', '💯', 'Termina 3 partidas sin ningún fallo', { coins: 250, xp: 120, gems: 3 }, perfectGames(3)),
  weekly('w-planetas-4', 'explorar', '🪐', 'Juega en 4 planetas distintos', { coins: 200, xp: 100, gems: 2 }, distinctPacks(4)),
  weekly('w-dias-4', 'constancia', '🗓️', 'Juega al menos una partida 4 días distintos', { coins: 250, xp: 120, gems: 3 },
    // como «Juega N partidas»: una Escalera estelar cuenta desde el primer peldaño (caer en la primera es un solo toque)
    { kind: 'distinct', target: 4, days: 4, events: { game_end: (d, info) => (d.mode !== 'ladder' || d.correct > 0) && info.day } }),
  weekly('w-reto-3', 'reto', '📅', 'Completa el reto diario 3 días', { coins: 200, xp: 100, gems: 2 },
    { kind: 'count', target: 3, days: 3, requires: { modes: ['daily'] }, events: { daily_done: () => 1 } }),
  weekly('w-campana-8', 'campana', '🚩', 'Supera 8 niveles de la Campaña', { coins: 250, xp: 120, gems: 3 }, adventureLevels(8)),
  weekly('w-estrellas-15', 'campana', '⭐', 'Gana 15 estrellas en la Campaña', { coins: 250, xp: 120, gems: 3 }, adventureStars(15)),
  weekly('w-supervivencia-15', 'modos', '❤️', 'Acierta 15 preguntas en una partida de Supervivencia', { coins: 200, xp: 100, gems: 2 },
    { kind: 'max', target: 15, requires: { modes: ['survival'] }, events: { survival_end: (d) => d.correct } }),
  weekly('w-online-3', 'online', '🏅', 'Gana 3 batallas online', { coins: 250, xp: 120, gems: 3 },
    { kind: 'count', target: 3, requires: { online: true, modes: ['quick', 'private'] }, events: { game_end: (d) => d.online && d.won } }),
  weekly('w-cruci-hechos-10', 'cruci-hacer', '🧩', 'Termina 10 crucigramas', { coins: 200, xp: 100, gems: 2 }, crosswords((d) => d.first, 10, { helps: { column: 1 } })),
  weekly('w-cruci-filas-60', 'cruci-palabras', '✏️', 'Acierta 60 palabras de crucigrama', { coins: 200, xp: 100, gems: 2 }, crosswords(ownWords, 60)),
  weekly('w-cruci-diario-4', 'cruci-reto', '📅', 'Completa el crucigrama del día 4 días', { coins: 250, xp: 120, gems: 3 },
    { kind: 'distinct', target: 4, days: 4, requires: { crosswords: true }, events: { crossword_done: (d, info) => d.onTime && info.day } }),
];

export const MISSIONS = Object.freeze([...DAILY, ...WEEKLY].map((mission) => Object.freeze(mission)));
export const MISSIONS_BY_ID = new Map(MISSIONS.map((mission) => [mission.id, mission]));
export const missionsOf = (period) => MISSIONS.filter((mission) => mission.period === period);
/** Eventos del bus que mueven alguna misión. */
export const MISSION_EVENTS = Object.freeze([...new Set(MISSIONS.flatMap((mission) => Object.keys(mission.events)))]);

export const isCrossword = (mission) => Boolean(mission?.requires?.crosswords);

/** ¿Puede tocarle esta misión a un jugador con ese perfil { online, packs, wrong, modesOff?, crosswords? }? */
export function isEligible(mission, profile) {
  const req = mission.requires;
  if (!req) return true;
  if (req.crosswords && (!profile.crosswords || profile.modesOff?.includes('crosswords'))) return false;
  if (req.online && !profile.online) return false;
  if (req.packs && profile.packs < req.packs) return false;
  if (req.wrong && profile.wrong < req.wrong) return false;
  if (req.modes && profile.modesOff && req.modes.every((mode) => profile.modesOff.includes(mode))) return false;
  return true;
}

/**
 * ¿Se puede terminar todavía una misión ya repartida? Solo mira lo que el profe haya apagado (modos y planetas) y si
 * queda algo que repasar: el resto del perfil no quita misiones ya repartidas.
 * @param {object} mission
 * @param {string[]} seen  claves ya contadas (misiones de planetas distintos)
 * @param {{ modesOff: string[], packIds: string[], wrong: number }} now  packIds: sus planetas encendidos
 */
export function isPossible(mission, seen, { modesOff, packIds, wrong }) {
  const { modes, packs, wrong: needsWrong } = mission.requires ?? {};
  if (isCrossword(mission) && modesOff.includes('crosswords')) return false;
  if (modes?.every((mode) => modesOff.includes(mode))) return false;
  if (needsWrong && wrong === 0) return false;
  return !packs || new Set([...seen, ...packIds]).size >= mission.target;
}

/**
 * Misión de recambio para una que se ha vuelto imposible: determinista, distinta de las que ya tiene y, si se puede,
 * de otro tema. null si no hay ninguna. De crucigramas, nunca más de las que le tocan (profile.crosswords).
 * @param {'daily'|'weekly'} period
 * @param {string} seed
 * @param {object} profile
 * @param {{ takenIds: string[], canUse: (mission: object) => boolean }} opts  takenIds: las del periodo, también la que se cambia
 */
export function pickReplacement(period, seed, profile, { takenIds, canUse }) {
  const groups = new Set(takenIds.map((id) => MISSIONS_BY_ID.get(id)?.group));
  const crosswordsFull = takenIds.filter((id) => isCrossword(MISSIONS_BY_ID.get(id))).length >= (profile.crosswords ?? 0);
  const candidates = createRng(seed).shuffle(missionsOf(period).filter((mission) => !takenIds.includes(mission.id)
    && !(isCrossword(mission) && crosswordsFull) && isEligible(mission, profile) && canUse(mission)));
  return candidates.find((mission) => !groups.has(mission.group)) ?? candidates[0] ?? null;
}

/**
 * Reparto determinista: misma semilla (usuario + día o semana) → mismas misiones.
 * Se procura que las elegidas sean de grupos distintos para que el día sea variado.
 * `profile.crosswords` (0 a 3): cuántas son de crucigramas. Se eligen aparte: el resto sale igual que si no existieran.
 * @param {'daily'|'weekly'} period
 * @param {string} seed
 * @param {{ online: boolean, packs: number, wrong: number, crosswords?: number }} profile
 * @param {number} [count]
 * @returns {object[]} definiciones elegidas, en orden de hueco (slot)
 */
export function pickMissions(period, seed, profile, count = MISSIONS_PER_PERIOD) {
  const usual = pickFrom(missionsOf(period).filter((mission) => !isCrossword(mission) && isEligible(mission, profile)), createRng(seed), count);
  if (!profile.crosswords) return usual;
  const rng = createRng(`${seed}:crucigramas`);
  const own = pickFrom(missionsOf(period).filter((mission) => isCrossword(mission) && isEligible(mission, profile)), rng, Math.min(count, profile.crosswords));
  const slots = rng.sample(usual.map((_, slot) => slot), own.length); // en qué huecos van
  return usual.map((mission, slot) => (slots.includes(slot) ? own[slots.indexOf(slot)] : mission));
}

function pickFrom(missions, rng, count) {
  const shuffled = rng.shuffle(missions);
  const picked = [];
  const groups = new Set();
  for (const mission of shuffled) {
    if (picked.length >= count) break;
    if (groups.has(mission.group)) continue;
    picked.push(mission);
    groups.add(mission.group);
  }
  for (const mission of shuffled) {
    if (picked.length >= count) break;
    if (!picked.includes(mission)) picked.push(mission);
  }
  return picked;
}

/**
 * Aplica el valor devuelto por un manejador al progreso de una misión.
 * @param {object} mission definición
 * @param {{ progress: number, seen: string[] }} state
 * @param {any} value
 * @returns {{ progress: number, seen: string[] }|null} estado nuevo, o null si no cambia
 */
export function applyProgress(mission, state, value) {
  if (!value) return null;
  if (mission.kind === 'distinct') {
    const keys = (Array.isArray(value) ? value : [value]).filter((key) => typeof key === 'string' && key && !state.seen.includes(key));
    if (!keys.length) return null;
    const seen = [...state.seen, ...new Set(keys)];
    return { progress: seen.length, seen };
  }
  const amount = value === true ? 1 : Math.floor(Number(value));
  if (!Number.isFinite(amount) || amount <= 0) return null;
  if (mission.kind === 'max') return amount > state.progress ? { progress: amount, seen: state.seen } : null;
  return { progress: state.progress + amount, seen: state.seen };
}

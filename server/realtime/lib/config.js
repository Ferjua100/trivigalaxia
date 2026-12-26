// Reglas del juego online que no están en shared/constants.js y configuración de las salas
// (valores por defecto y validación de lo que envía el anfitrión).
import { DIFFICULTIES, DIFFICULTY_AUTO, DIFFICULTY_IDS, ONLINE_MODES, ROOM } from '../../../shared/constants.js';
import { FORMATS_VERSION } from '../../../shared/formats.js';
import { DUEL_MODE, TOURNAMENT_MODE } from '../../../shared/torneo/online.js';
import { AppError, errors } from '../../lib/errors.js';
import { v } from '../../lib/validate.js';
import { isBadName } from '../../lib/names.js';
import { containsProfanity } from '../../lib/profanity.js';

export const ONLINE_RULES = Object.freeze({
  powerups: Object.freeze(['fifty', 'double', 'freeze']), // los únicos comodines del juego online (efecto personal)
  teamCounts: Object.freeze([2, 3, 4]),
  paces: Object.freeze(['auto', 'manual']),
  maxPacksPerRoom: 60,                  // todos los planetas del juego (clase con cuenta de profe) + paquetes propios
  titleMax: 40,
  guestNameMin: 2,
  guestNameMax: 16,
  // Letras latinas (con tildes, ñ, ç, ü...), números y espacios sueltos: «Lucía G», «Equipo 3», «Àlex».
  // Nada de cirílico, griego, ancho completo ni letras «matemáticas»: se verían iguales que las
  // latinas y el filtro de palabras malsonantes no las leería («рuta» con р cirílica).
  guestNameRegex: /^[A-Za-z0-9\u00C0-\u024F]+(?: [A-Za-z0-9\u00C0-\u024F]+)*$/,
  classParticipationCoinsPerCorrect: 1, // modo clase: recompensa pequeña en monedas
  // La experiencia, como en cualquier otra partida (10 por acierto): el modo clase es donde más juegan los niños de un cole,
  // y con 5 una clase de cinco preguntas no llegaba ni al nivel 2 del Camino (docs/NIVELES.md §5).
  classXpPerCorrect: 10,
  minAnsweredShare: 0.5,                // hay que contestar al menos la mitad para cobrar la participación
  teamNames: Object.freeze(['Equipo Cometa', 'Equipo Nebulosa', 'Equipo Meteoro', 'Equipo Aurora']),
  teamColors: Object.freeze(['#4CC9F0', '#F72585', '#FFD166', '#80ED99']),
});

/**
 * La sala de un duelo del modo torneo (docs/TORNEO.md §5.2): la abre el torneo con hub.openDuel(). Nadie la crea, la busca ni entra en ella por
 * su código, y no está en ONLINE_MODES, que es lo que sale en las pantallas y en las estadísticas.
 */
export const DUEL = DUEL_MODE;
const DUEL_ROOM = Object.freeze({ id: DUEL, minPlayers: 1, maxPlayers: TOURNAMENT_MODE.classMaxPlayers });
/** Lo que se sabe de un modo de sala, también del interno. */
export const modeOf = (mode) => ONLINE_MODES[mode] ?? (mode === DUEL ? DUEL_ROOM : undefined);

/** Error propio del tiempo real: `new RtError('room_full', 'La sala está llena.')`. */
export const rtError = (code, message, status = 409, details = undefined) => new AppError(code, message, status, details);

/** Configuración inicial de una sala privada o de clase. */
export function defaultRoomConfig(ctx, mode) {
  const isClass = mode === 'class';
  const { control } = ctx.services;
  return {
    packIds: control.activeFreeIds(),
    difficulty: isClass ? control.effectiveDifficulty(2) : DIFFICULTY_AUTO,
    questionCount: 10,
    seconds: 20,
    powerups: !isClass,
    teams: false,
    teamCount: 2,
    pace: 'auto',
    emotes: !isClass,
    title: '',
  };
}

/** Configuración fija de una Batalla rápida. */
export function quickRoomConfig({ packIds, difficulty }) {
  return {
    packIds, difficulty, questionCount: ONLINE_MODES.quick.questions, seconds: DIFFICULTIES[difficulty].seconds,
    powerups: false, teams: false, teamCount: 2, pace: 'auto', emotes: true, title: '',
  };
}

/**
 * Paquete que no es un planeta oficial (paquetes de profe, 'custom:<id>'). Los sirve un proveedor
 * de preguntas de otra área: él decide si existe y si este jugador lo puede usar. Si el servicio de
 * paquetes de profe está cargado se le pregunta a él, que da mensajes más claros.
 */
function assertUsableProviderPack(ctx, hostUserId, packId) {
  const { questions, customPacks } = ctx.services;
  try {
    if (packId.startsWith('custom:') && typeof customPacks?.requirePlayable === 'function') {
      customPacks.requirePlayable(hostUserId, packId);
      return;
    }
    const sample = questions.pickQuestions({ userId: hostUserId, packIds: [packId], difficulty: 'any', count: 1, avoidSeen: false, formats: FORMATS_VERSION, sounds: ctx.services.control.isSoundsOn() });
    if (!sample.length) throw errors.validation('Ese paquete todavía no tiene preguntas.');
  } catch (err) {
    if (err instanceof AppError && err.code === 'locked') throw errors.locked(err.message, { field: 'packIds', ...err.details }); // apagado, o aún sin comprar
    const message = err instanceof AppError && err.code === 'validation' ? err.message : 'Ese paquete propio no existe o no es tuyo.';
    throw errors.validation(message, { field: 'packIds' });
  }
}

/**
 * ¿Puede el anfitrión usar ese paquete? Planetas suyos (los de un profe, todos) o paquetes propios accesibles para él. Con
 * `anyPlanet` (profe en una sala de clase) vale cualquier planeta del juego, aunque no sea suyo. Los apagados
 * en el Panel del profe no valen para nadie. Con `stays` (ya estaba puesto en la sala) vale aunque quien manda ahora no lo tenga: se lo dejó puesto
 * quien mandaba antes, y al cambiar otra cosa de la lista tiene que poder seguir.
 */
function assertUsablePack(ctx, hostUserId, packId, { anyPlanet = false, stays = false } = {}) {
  const { packs, access, control, customPacks, questions } = ctx.services;
  if (questions.isProviderPack(packId)) {
    if (stays && packId.startsWith('custom:') && customPacks?.isRoomPack?.(packId, hostUserId)) return undefined;
    return assertUsableProviderPack(ctx, hostUserId, packId);
  }
  if (!packs.get(packId)) throw errors.validation('Uno de los planetas elegidos no existe.', { field: 'packIds' });
  control.assertPackOn(packId, { teacher: anyPlanet });
  if (!anyPlanet && !stays && !access.canPlay(hostUserId, packId)) throw errors.locked('Solo puedes elegir planetas que ya sean tuyos.', { field: 'packIds' });
  return undefined;
}

/** Texto del error `teacher_required` (403): crear o dirigir una clase sin cuenta de profe. */
export const TEACHER_REQUIRED_MESSAGE = 'El modo clase es para profes. Se activa en la Zona de adultos.';

/** ¿Es una cuenta de profe? (decisión del dueño, SPEC §10: solo los profes usan el modo clase). */
export const isTeacher = (ctx, userId) => userId !== null && userId !== undefined && Boolean(ctx.services.users.getById(userId)?.isTeacher);

/** Lanza 403 `teacher_required` si la cuenta no es de profe. */
export function assertTeacher(ctx, userId) {
  if (!isTeacher(ctx, userId)) throw rtError('teacher_required', TEACHER_REQUIRED_MESSAGE, 403);
}

// `packs` viaja en las instantáneas (config.packs): se admite y se ignora para que el cliente pueda devolver la configuración tal cual.
const CONFIG_KEYS = Object.freeze(['packIds', 'difficulty', 'questionCount', 'seconds', 'powerups', 'teams', 'teamCount', 'pace', 'emotes', 'title', 'packs']);

/**
 * Aplica sobre `current` los cambios que pide el anfitrión y devuelve la configuración nueva ya
 * validada. Solo se tocan las claves presentes en `patch`.
 * @param {object} ctx
 * @param {{ mode: 'private'|'class', hostUserId: number, current: object, patch: object }} input
 */
export function applyConfigPatch(ctx, { mode, hostUserId, current, patch }) {
  const body = v.object(patch, 'configuración', { field: 'config' });
  const unknown = Object.keys(body).find((key) => !CONFIG_KEYS.includes(key));
  if (unknown !== undefined) throw errors.validation('Esa opción de la sala no existe.', { field: `config.${unknown.slice(0, 30)}` });
  const next = { ...current };
  if (body.packIds !== undefined) {
    next.packIds = v.array(body.packIds, 'planetas', { field: 'packIds', min: 1, max: ONLINE_RULES.maxPacksPerRoom, unique: true, of: (id, name) => v.string(id, name, { field: 'packIds', min: 1, max: 60 }) });
    // En el modo clase el profe puede elegir los planetas de todo el juego (no solo los suyos). En sala
    // privada (y en Batalla rápida, que no se configura) solo valen los planetas propios y los que ya estaban puestos.
    const anyPlanet = mode === 'class' && isTeacher(ctx, hostUserId);
    for (const packId of next.packIds) assertUsablePack(ctx, hostUserId, packId, { anyPlanet, stays: current.packIds.includes(packId) });
  }
  if (body.difficulty !== undefined) {
    next.difficulty = v.oneOf(body.difficulty, 'dificultad', [...DIFFICULTY_IDS, DIFFICULTY_AUTO], { field: 'difficulty' });
    ctx.services.control.assertDifficulty(next.difficulty, { teacher: mode === 'class' });
  }
  if (body.questionCount !== undefined) next.questionCount = v.oneOf(body.questionCount, 'número de preguntas', ROOM.questionCounts, { field: 'questionCount' });
  if (body.seconds !== undefined) next.seconds = v.oneOf(body.seconds, 'segundos', ROOM.secondsOptions, { field: 'seconds' });
  if (body.teams !== undefined) next.teams = v.boolean(body.teams, 'equipos', { field: 'teams' });
  if (body.teamCount !== undefined) next.teamCount = v.oneOf(body.teamCount, 'número de equipos', ONLINE_RULES.teamCounts, { field: 'teamCount' });
  if (body.emotes !== undefined) next.emotes = v.boolean(body.emotes, 'emotes', { field: 'emotes' });
  if (mode === 'class') {
    if (body.pace !== undefined) next.pace = v.oneOf(body.pace, 'ritmo', ONLINE_RULES.paces, { field: 'pace' });
    if (body.title !== undefined) {
      next.title = v.string(body.title, 'título', { field: 'title', max: ONLINE_RULES.titleMax });
      if (containsProfanity(next.title)) throw errors.validation('Ese título no vale. Prueba con otro.', { field: 'title' });
    }
    if (body.powerups === true) throw errors.validation('En el modo clase no hay comodines.', { field: 'powerups' });
  } else if (body.powerups !== undefined) {
    next.powerups = v.boolean(body.powerups, 'comodines', { field: 'powerups' });
  }
  return next;
}

/**
 * Quita de una sala en espera lo que ya no se puede usar: planetas y paquetes de profe apagados o borrados (si no queda
 * ninguno, los planetas gratuitos encendidos) y la dificultad apagada (la encendida más alta que no la supere).
 * @returns {object} la misma configuración si no hay nada que cambiar
 */
export function withoutSwitchedOff(ctx, config, hostUserId) {
  const { control, customPacks } = ctx.services;
  const isUsable = (id) => (customPacks && id.startsWith('custom:') ? customPacks.isRoomPack(id, hostUserId) : control.isPackOn(id));
  const packIds = config.packIds.filter(isUsable);
  const difficulty = control.effectiveDifficulty(config.difficulty);
  if (packIds.length === config.packIds.length && difficulty === config.difficulty) return config;
  return { ...config, packIds: packIds.length ? packIds : control.activeFreeIds(), difficulty };
}

/**
 * ¿Solo letras que, sin tildes, son a-z o ñ? (cifras ASCII y espacios aparte). Deja fuera ø, ß, ł, æ...
 * del bloque latino extendido, que el filtro de palabras malsonantes tampoco sabría leer.
 */
const plainLatin = (name) => /^[a-z0-9ñ ]+$/.test(name.toLowerCase().replace(/ñ/g, '\u0001').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replaceAll('\u0001', 'ñ'));

/** Valida el nombre de un invitado del modo clase. Devuelve el nombre limpio. */
export function parseGuestName(value) {
  const name = v.string(value, 'nombre', { field: 'name', min: ONLINE_RULES.guestNameMin, max: ONLINE_RULES.guestNameMax }).replace(/\s+/g, ' ').normalize('NFC');
  if (!ONLINE_RULES.guestNameRegex.test(name) || !plainLatin(name)) throw rtError('bad_name', 'El nombre solo puede tener letras, números y espacios.', 400, { field: 'name' });
  if (isBadName(name)) throw rtError('bad_name', 'Ese nombre no vale. ¡Elige otro más simpático!', 400, { field: 'name' });
  return name;
}

/** Código de sala con el formato correcto (en mayúsculas) o error de validación. */
export function parseRoomCode(value) {
  const code = v.string(value, 'código', { field: 'code', min: 1, max: 12 }).toUpperCase();
  const valid = code.length === ROOM.codeLength && [...code].every((char) => ROOM.codeAlphabet.includes(char));
  if (!valid) throw errors.validation(`El código tiene ${ROOM.codeLength} letras o números.`, { field: 'code' });
  return code;
}

/** Datos visibles de los paquetes de una sala (planetas oficiales y paquetes de profe). */
export function describePacks(ctx, packIds, hostUserId) {
  const { packs, questions } = ctx.services;
  return packIds.map((id) => {
    const pack = packs.get(id);
    if (pack) return { id, name: pack.name, subject: pack.subject, emoji: pack.emoji, colors: pack.colors, style: pack.style, custom: false };
    const meta = questions.isProviderPack(id) ? customPackMeta(ctx, id) : null;
    return { id, name: meta?.name ?? 'Paquete propio', subject: meta && meta.authorId !== hostUserId ? 'Paquete del profe' : 'Paquete propio', emoji: meta?.emoji ?? '✏️', colors: meta?.colors ?? null, style: meta?.style ?? null, custom: true };
  });
}

/** Nombre y aspecto de un paquete de profe (el permiso ya se miró al elegirlo), si ese servicio (otra área) está cargado. */
function customPackMeta(ctx, packId) {
  try {
    const meta = ctx.services.customPacks?.lookOf?.(packId);
    return meta && typeof meta.name === 'string' ? meta : null;
  } catch {
    return null;
  }
}

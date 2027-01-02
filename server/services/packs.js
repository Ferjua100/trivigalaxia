// Planetas (paquetes de preguntas oficiales): carga desde CONTENT_DIR, propiedad por usuario y
// desbloqueos. Los paquetes se cargan UNA vez al arrancar y quedan en memoria, congelados.
// Encima de lo publicado van los cambios del profe (docs/AVISOS.md §2): este es el ÚNICO sitio que los aplica. list() y get() sirven los planetas ya
// compuestos: con las preguntas cambiadas y sin las apagadas.
// Los planetas de temporada (`unlock: { type: 'season', value: '<temporada>' }`) esperan fuera hasta que se abra la suya con openSeasons(): mientras tanto
// para todo el juego es como si no existieran (docs/TEMPORADAS.md §2).
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ADVENTURE, DIFFICULTY_IDS, levelFromXp } from '../../shared/constants.js';
import { validateFormatPack, validateHandsPack, validateImagePack, validateMapPack, validatePack, validateSoundPack } from '../../tools/validate-packs.mjs';
import { errors } from '../lib/errors.js';
import { composeQuestions, judgeFix } from '../lib/questionFixes.js';
import { gameDay } from '../lib/dates.js';
import { checkTap } from './custom/maps.js';
import { loadCatalog } from './images.js';
import { loadMapCatalog } from './maps.js';
import { emptyRewards, mergeRewards } from './rewards.js';
import { loadSoundCatalog } from './sounds.js';

export const UNLOCK_TYPES = Object.freeze(['free', 'coins', 'gems', 'level', 'stars', 'streak', 'achievement', 'season']);
export const AUTO_UNLOCK_TYPES = Object.freeze(['level', 'stars', 'streak', 'achievement']);
const PUBLIC_DIR = fileURLToPath(new URL('../../public', import.meta.url));
const PACK_ID_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * @typedef {object} Question  pregunta interna (¡contiene la respuesta! nunca se envía tal cual)
 * @property {string} id
 * @property {string} packId
 * @property {1|2|3|4} d
 * @property {'multiple'|'truefalse'|'match'|'order'|'write'|'tap'|'clock'|'pay'} t  unir, ordenar y escribir, en docs/FORMATOS.md §1; tocar el mapa, en
 *           docs/MAPAS.md §2; poner el reloj y pagar, con sus campos propios (HANDS_KEYS), en docs/HACER.md §2
 * @property {string} q
 * @property {string[]} [o]        4 opciones ('multiple'), o las tarjetas en su orden bueno ('order')
 * @property {number|boolean|string|string[]} [a]  índice correcto en `o`, booleano, lo que hay que escribir ('write'), las zonas que valen ('tap'), las
 *           horas que valen ('clock') o los céntimos que hay que juntar ('pay')
 * @property {string[]} [l]        columnas de 'match': l[i] va con r[i]; `li` y `ri`, las referencias de sus dibujos
 * @property {string[]} [r]
 * @property {string} x            explicación
 * @property {string} [img]        referencia de la imagen de la pregunta (docs/IMAGENES.md §3), con su `alt`
 * @property {string} [alt]
 * @property {string[]} [oi]       referencias de las imágenes de las opciones o tarjetas, en el orden de `o`
 * @property {string} [snd]        referencia del sonido (docs/SONIDO.md §1), con lo que se oye en `say`: nunca viajan antes de contestar
 * @property {string} [say]
 * @property {string} [map]        'tap': clave del mapa, con la de su chincheta (`pin`) y hacia dónde mira (`look`). Ninguna viaja al cliente
 * @property {string} [pin]
 * @property {string} [look]
 */

/**
 * @typedef {object} Pack
 * @property {string} id
 * @property {number} order
 * @property {string} name
 * @property {string} subject
 * @property {string} description
 * @property {string} emoji
 * @property {string[]} colors
 * @property {string} style
 * @property {{ type: string, price?: number, value?: number|string }} unlock
 * @property {boolean} maps         planeta de mapas (docs/MAPAS.md §7): en una partida solo suya, la mitad son de tocar
 * @property {boolean} listening    planeta de escuchar, `"sounds": true` en el manifiesto (docs/SONIDO.md §3): en una partida solo suya y con sonido, 4 de cada 10 son de escuchar
 * @property {Question[]} questions
 * @property {Record<1|2|3|4, Question[]>} byDifficulty
 * @property {Record<1|2|3|4, number>} questionCounts
 */

function validManifestEntry(entry) {
  if (!entry || typeof entry !== 'object') return 'no es un objeto';
  if (typeof entry.id !== 'string' || !PACK_ID_REGEX.test(entry.id) || entry.id.length > 40) return 'id no válido';
  if (typeof entry.name !== 'string' || !entry.name.trim()) return 'falta "name"';
  const unlock = entry.unlock;
  if (!unlock || !UNLOCK_TYPES.includes(unlock.type)) return 'unlock.type no válido';
  if (['coins', 'gems'].includes(unlock.type) && !(Number.isInteger(unlock.price) && unlock.price > 0)) return 'unlock.price no válido';
  if (['level', 'stars', 'streak'].includes(unlock.type) && !(Number.isInteger(unlock.value) && unlock.value > 0)) return 'unlock.value no válido';
  if (['achievement', 'season'].includes(unlock.type) && (typeof unlock.value !== 'string' || !unlock.value)) return 'unlock.value no válido';
  return null;
}

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}

const MIN_IMAGE_ONLY = 30; // por dificultad: con menos, un planeta de solo imágenes (Banderas) no da para jugar

/**
 * Preguntas de un planeta que van aparte de las de texto. Que no haya archivo no es un error, y si alguna está mal (o su
 * dibujo no está en images.json) se juega con las demás: el planeta tiene siempre sus 400 de texto (menos los `imageOnly`).
 * @param {string} file @param {string} id @param {string} label cómo se llaman en los avisos
 * @param {(data: unknown) => { valid: object[], errors: string[] }} validate
 */
function loadExtraQuestions(file, id, label, validate, log) {
  if (!existsSync(file)) return [];
  try {
    const data = JSON.parse(readFileSync(file, 'utf8'));
    const { valid, errors: problems } = validate(data);
    const total = data?.questions?.length ?? 0;
    if (valid.length < total || !total) log.warn(`planeta «${id}»: ${valid.length} de ${total} preguntas ${label} valen (p. ej. ${problems[0]})`);
    return valid;
  } catch (err) {
    log.warn(`planeta «${id}»: no se han podido leer sus preguntas ${label}: ${err.message}`);
    return [];
  }
}

/** Con imagen: image-questions/<id>.json (docs/IMAGENES.md). */
const loadImageQuestions = (contentDir, { id, imageOnly, maps }, catalog, log) => loadExtraQuestions(
  join(contentDir, 'image-questions', `${id}.json`), id, 'con imagen', (data) => validateImagePack(data, id, (ref) => catalog.has(ref), { imageOnly, maps }), log,
);

/** De unir, ordenar y escribir: format-questions/<id>.json (docs/FORMATOS.md). */
const loadFormatQuestions = (contentDir, { id, maps }, catalog, log) => loadExtraQuestions(
  join(contentDir, 'format-questions', `${id}.json`), id, 'de formatos nuevos', (data) => validateFormatPack(data, id, (ref) => catalog.has(ref), { maps }), log,
);

/** De tocar el mapa: map-questions/<id>.json (docs/MAPAS.md). Se saltan las que nombran un mapa o una zona que no está en el catálogo. */
const loadMapQuestions = (contentDir, { id, maps }, mapCatalog, log) => loadExtraQuestions(
  join(contentDir, 'map-questions', `${id}.json`), id, 'de tocar el mapa', (data) => validateMapPack(data, id, (map) => mapCatalog.get(map) ?? null, { maps }), log,
);

/** De contestar haciendo (poner el reloj y pagar): hands-questions/<id>.json (docs/HACER.md). */
const loadHandsQuestions = (contentDir, id, catalog, log) => loadExtraQuestions(
  join(contentDir, 'hands-questions', `${id}.json`), id, 'de contestar haciendo', (data) => validateHandsPack(data, id, (ref) => catalog.has(ref)), log,
);

/** Con sonido: sound-questions/<id>.json (docs/SONIDO.md). */
const loadSoundQuestions = (contentDir, id, catalog, sounds, log) => loadExtraQuestions(
  join(contentDir, 'sound-questions', `${id}.json`), id, 'con sonido', (data) => validateSoundPack(data, id, (ref) => catalog.has(ref), (ref) => sounds.has(ref)), log,
);

/** Preguntas de texto de un planeta (packs/<id>.json). Lanza un Error si no hay archivo o tiene algo mal. */
function loadTextQuestions(contentDir, id) {
  const file = join(contentDir, 'packs', `${id}.json`);
  if (!existsSync(file)) throw new Error('no existe su archivo de preguntas');
  let data;
  try {
    data = JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    throw new Error(`JSON inválido (${err.message})`);
  }
  const { errors: problems } = validatePack(data, id);
  if (problems.length) throw new Error(`${problems.length} errores de validación (p. ej. ${problems[0]})`);
  return data.questions;
}

/**
 * Lee manifiesto + paquetes de `contentDir`, cada uno con sus preguntas con imagen, de formatos nuevos, con sonido, de tocar el mapa y de contestar
 * haciendo detrás de las de texto. Los que falten o no pasen validatePack se omiten con aviso.
 * @param {string} contentDir @param {any} [log] @param {string} [publicDir] donde tienen que estar los archivos de los mapas
 * @returns {{ packs: Pack[], skipped: Array<{ id: string, reason: string }>, rules?: object }} rules: con qué se comprueba una pregunta suelta (lib/questionFixes.js)
 */
export function loadPacks(contentDir, log = console, publicDir = PUBLIC_DIR) {
  const skipped = [];
  const skip = (id, reason) => { skipped.push({ id, reason }); log.warn(`planeta «${id}» omitido: ${reason}`); };
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(join(contentDir, 'packs.manifest.json'), 'utf8'));
  } catch (err) {
    log.warn(`no se ha podido leer el manifiesto de planetas en ${contentDir}: ${err.message}`);
    return { packs: [], skipped };
  }
  const packs = [];
  const catalog = loadCatalog(contentDir, log);
  const sounds = loadSoundCatalog(contentDir, log);
  const mapCatalog = loadMapCatalog(contentDir, publicDir, log);
  const seen = new Set();
  for (const [index, entry] of (Array.isArray(manifest?.packs) ? manifest.packs : []).entries()) {
    const id = typeof entry?.id === 'string' ? entry.id : `#${index}`;
    const problem = validManifestEntry(entry);
    if (problem) { skip(id, `manifiesto: ${problem}`); continue; }
    if (seen.has(id)) { skip(id, 'id repetido en el manifiesto'); continue; }
    seen.add(id);
    const imageOnly = entry.imageOnly === true, maps = entry.maps === true, hands = entry.hands === true, listening = entry.sounds === true;
    const kind = { id, imageOnly, maps };
    let text = [];
    try {
      if (!imageOnly) text = loadTextQuestions(contentDir, id);
    } catch (err) {
      skip(id, err.message);
      continue;
    }
    const pictures = loadImageQuestions(contentDir, kind, catalog, log);
    const questions = [
      ...text, ...pictures, ...loadFormatQuestions(contentDir, kind, catalog, log), ...loadSoundQuestions(contentDir, id, catalog, sounds, log),
      ...loadMapQuestions(contentDir, kind, mapCatalog, log), ...loadHandsQuestions(contentDir, id, catalog, log),
    ].map((q) => ({ ...q, packId: id }));
    const byDifficulty = Object.fromEntries(DIFFICULTY_IDS.map((d) => [d, questions.filter((q) => q.d === d)]));
    const fewest = Math.min(...DIFFICULTY_IDS.map((d) => pictures.filter((q) => q.d === d).length));
    if (imageOnly && fewest < MIN_IMAGE_ONLY) { skip(id, `solo hay ${fewest} preguntas que valgan en alguna dificultad`); continue; }
    packs.push(deepFreeze({
      id,
      order: Number.isFinite(entry.order) ? entry.order : index + 1,
      name: entry.name,
      subject: String(entry.subject ?? ''),
      description: String(entry.description ?? ''),
      emoji: String(entry.emoji ?? '🪐'),
      colors: Array.isArray(entry.colors) ? entry.colors.map(String) : [],
      style: String(entry.style ?? 'rings'),
      unlock: { ...entry.unlock },
      maps,
      hands,
      listening,
      questions,
      byDifficulty,
      questionCounts: Object.fromEntries(DIFFICULTY_IDS.map((d) => [d, byDifficulty[d].length])),
    }));
  }
  packs.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const rules = { hasImage: (ref) => catalog.has(ref), hasSound: (ref) => sounds.has(ref), mapOf: (map) => mapCatalog.get(map) ?? null, checkMap: (raw, found) => checkTap(raw, mapCatalog, found) };
  return { packs, skipped, rules };
}

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, config: object, log: any, services: any }} ctx
 */
export default function createPacksService(ctx) {
  const { db } = ctx;
  const loaded = loadPacks(ctx.config.CONTENT_DIR, ctx.log, ctx.config.PUBLIC_DIR);
  /** @type {Map<string, Pack>} */
  const every = new Map(loaded.packs.map((p) => [p.id, p]));
  /** Temporadas que ya se han abierto alguna vez. Vacío: los planetas de temporada no se ven, no se compran, no se regalan y no salen en ninguna partida. @type {Set<string>} */
  let seasons = new Set();
  const isOut = (pack) => pack.unlock.type !== 'season' || seasons.has(pack.unlock.value);
  /** Los que existen para el juego ahora mismo, tal como se publicaron. */
  let out = loaded.packs.filter(isOut);
  /** El mismo, si ya existe para el juego. */
  const published = (packId) => { const pack = every.get(packId); return pack && isOut(pack) ? pack : null; };
  const publishedQuestions = new Map(loaded.packs.flatMap((p) => p.questions.map((q) => [q.id, q])));
  /** Lo que se sirve: lo publicado con los cambios del profe. @type {{ list: Pack[], byId: Map<string, Pack>, made: Map<string, string> }} */
  let served = { list: out, byId: new Map(out.map((p) => [p.id, p])), made: new Map() };
  /** Los cambios guardados de preguntas que existen, por su id (judgeFix). @type {Map<string, object>} */
  let fixes = new Map();
  let revision = 0;
  const freeIds = loaded.packs.filter((p) => p.unlock.type === 'free').map((p) => p.id);
  ctx.log.info(`planetas cargados: ${loaded.packs.length} (${loaded.packs.map((p) => p.id).join(', ') || 'ninguno'})`);
  const waiting = loaded.packs.filter((p) => !isOut(p));
  if (waiting.length) ctx.log.info(`planetas que esperan a su temporada: ${waiting.map((p) => p.id).join(', ')}`);

  const sql = {
    owned: db.prepare('SELECT pack_id AS id FROM owned_packs WHERE user_id = ?'),
    owns: db.prepare('SELECT 1 FROM owned_packs WHERE user_id = ? AND pack_id = ?'),
    add: db.prepare('INSERT INTO owned_packs (user_id, pack_id, source, acquired_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING'),
    adventure: db.prepare(`SELECT pack_id AS packId, COALESCE(SUM(stars), 0) AS stars, COALESCE(SUM(stars >= 1), 0) AS levelsCleared,
      COALESCE(MAX(CASE WHEN stars >= 1 THEN level END), 0) AS maxLevel FROM adventure_progress WHERE user_id = ? GROUP BY pack_id`),
    trial: db.prepare('SELECT trial_pack_id AS packId FROM daily_state WHERE user_id = ? AND day = ?'),
  };

  /**
   * Pone los cambios del profe encima de lo publicado (filas de question_fixes). Solo se rehacen los planetas que cambian. Lo que no se puede aplicar
   * (la publicada ya es otra, o el cambio ya no vale) no se borra: sale la publicada y se dice (`stale`).
   * @param {Array<{ questionId: string, baseHash: string, off: number, changes: string|null, updatedAt: number }>} rows
   */
  function setFixes(rows) {
    const next = new Map();
    for (const row of [...rows].sort((a, b) => a.updatedAt - b.updatedAt || (a.questionId < b.questionId ? -1 : 1))) {
      const original = publishedQuestions.get(row.questionId);
      if (original) next.set(row.questionId, judgeFix(original, row, loaded.rules, fixes.get(row.questionId)));
    }
    const byPack = Map.groupBy(next.values(), ({ original }) => original.packId), made = new Map();
    const list = out.map((pack) => {
      const own = byPack.get(pack.id) ?? [];
      if (!own.length) return pack;
      const kept = composeQuestions(pack, own);
      for (const { original } of kept.refused) ctx.log.warn(`pregunta «${original.id}»: el profe la apagó, pero sigue encendida: a su planeta le quedarían muy pocas`);
      const recipe = JSON.stringify(own.map(({ original, row, off, stale }) => [original.id, off, stale ? null : row.changes]));
      made.set(pack.id, recipe);
      if (served.made.get(pack.id) === recipe && served.byId.has(pack.id)) return served.byId.get(pack.id);
      const byDifficulty = Object.fromEntries(DIFFICULTY_IDS.map((d) => [d, kept.questions.filter((q) => q.d === d)]));
      return deepFreeze({ ...pack, questions: kept.questions, byDifficulty, questionCounts: Object.fromEntries(DIFFICULTY_IDS.map((d) => [d, byDifficulty[d].length])) });
    });
    fixes = next;
    served = { list, byId: new Map(list.map((pack) => [pack.id, pack])), made };
    revision += 1;
  }
  const storedFixes = () => db.prepare('SELECT question_id AS questionId, base_hash AS baseHash, off, changes, updated_at AS updatedAt FROM question_fixes').all();

  /**
   * Dice qué temporadas están abiertas o ya pasaron: sus planetas empiezan a existir. Lo llama el calendario de temporadas al arrancar y al cambiar de día.
   * Abrir no da el planeta a nadie: eso es de rewards.grant() y de la tienda. Nunca quita a nadie lo suyo, porque una temporada pasada sigue en la lista.
   * @param {Iterable<string>} ids @returns {boolean} true si ha cambiado algo
   */
  function openSeasons(ids) {
    const next = new Set(ids);
    if (next.size === seasons.size && [...next].every((id) => seasons.has(id))) return false;
    seasons = next;
    out = loaded.packs.filter(isOut);
    setFixes(storedFixes());
    return true;
  }

  // Ya al construirse: ningún servicio llega a ver lo publicado sin los cambios.
  setFixes(storedFixes());
  const stale = [...fixes.values()].filter((fix) => fix.stale).length;
  if (fixes.size) ctx.log.info(`preguntas cambiadas o apagadas por el profe: ${fixes.size}${stale ? ` (${stale} sin aplicar: el juego trae otra)` : ''}`);

  /** La pregunta tal como se publicó, o null. */
  const original = (questionId) => publishedQuestions.get(questionId) ?? null;
  /** La de ahora, con el cambio del profe; también si está apagada: puede haber partidas en marcha con ella. Quien ELIGE por id mira además isQuestionOff. */
  const current = (questionId) => fixes.get(questionId)?.current ?? original(questionId);
  const isQuestionOff = (questionId) => fixes.get(questionId)?.off === true;

  /** Todos los planetas disponibles (cargados y válidos), en el orden del manifiesto. @returns {Pack[]} */
  const list = () => served.list;

  /** Un planeta por id, o null si no existe o no se pudo cargar. @returns {Pack|null} */
  const get = (packId) => served.byId.get(packId) ?? null;

  /** Como get() pero lanza 'not_found'. @returns {Pack} */
  function getOrThrow(packId) {
    const pack = get(packId);
    if (!pack) throw errors.notFound('Ese planeta no existe.');
    return pack;
  }

  /** Metadatos públicos de un planeta (sin preguntas). */
  function toPublic(pack) {
    const { id, order, name, subject, description, emoji, colors, style, unlock, questionCounts } = pack;
    return { id, order, name, subject, description, emoji, colors, style, unlock, questionCounts };
  }

  /**
   * ids de los planetas del usuario (solo planetas cargados). Los 'free' son siempre suyos.
   * @returns {string[]} en el orden del manifiesto
   */
  function ownedIds(userId) {
    const owned = new Set(freeIds);
    for (const row of sql.owned.all(userId)) if (published(row.id)) owned.add(row.id);
    return out.filter((p) => owned.has(p.id)).map((p) => p.id);
  }

  /** ¿El planeta es del usuario? (los gratuitos siempre). */
  function owns(userId, packId) {
    const pack = published(packId);
    if (!pack) return false;
    return pack.unlock.type === 'free' || Boolean(sql.owns.get(userId, packId));
  }

  /**
   * Marca un planeta como propio SIN emitir eventos (operación de bajo nivel).
   * Para dárselo a un jugador usa rewards.grant(userId, { packs: [id] }), que emite 'pack_owned'.
   * @returns {boolean} true si es nuevo; false si ya lo tenía. Lanza 'not_found' si el planeta no existe.
   */
  function addOwned(userId, packId, source = 'grant') {
    const pack = getOrThrow(packId);
    const inserted = sql.add.run(userId, packId, String(source), ctx.now()).changes > 0;
    // Un planeta gratuito ya contaba como propio: no es «nuevo» aunque se cree la fila.
    return inserted && pack.unlock.type !== 'free';
  }

  /**
   * Datos del usuario necesarios para calcular desbloqueos; calcúlalo una vez si vas a recorrer muchos planetas.
   * @returns {{ user: object, level: number, stars: number, streak: number, achievements: Set<string>, owned: Set<string> }}
   */
  function unlockContext(user) {
    const { progression } = ctx.services;
    return {
      user,
      level: levelFromXp(user.xp).level,
      stars: progression.totalStars(user.id),
      streak: user.loginDays,
      achievements: progression.achievementIds(user.id),
      owned: new Set(ownedIds(user.id)),
    };
  }

  /**
   * Progreso hacia el desbloqueo de un planeta, con forma uniforme para cualquier tipo:
   *   { type, owned, current, target, done, price?, value? }
   * - free:        current = target = 1, done = true
   * - coins/gems:  current = saldo del jugador, target = price, done = le llega para comprarlo
   * - level:       current = nivel, target = value
   * - stars:       current = estrellas de Aventura, target = value
   * - streak:      current = días que ha venido (seguidos o no), target = value
   * - achievement: current = 0|1, target = 1, value = id del logro
   * - season:      current = 0|1 (1 = ya lo tiene), target = 1, value = id de la temporada
   * `done` significa «cumple el requisito» (en coins/gems todavía hay que comprarlo).
   * @param {object} user  User interno
   * @param {Pack} pack
   * @param {ReturnType<typeof unlockContext>} [context] opcional, para no recalcular
   */
  function unlockProgress(user, pack, context = unlockContext(user)) {
    const { unlock } = pack;
    const base = { type: unlock.type, owned: context.owned.has(pack.id) };
    const progress = (current, target, extra = {}) => ({ ...base, current: Math.min(current, target), target, done: current >= target, ...extra });
    switch (unlock.type) {
      case 'free': return progress(1, 1);
      case 'coins': return { ...base, current: user.coins, target: unlock.price, done: user.coins >= unlock.price, price: unlock.price };
      case 'gems': return { ...base, current: user.gems, target: unlock.price, done: user.gems >= unlock.price, price: unlock.price };
      case 'level': return progress(context.level, unlock.value, { value: unlock.value });
      case 'stars': return progress(context.stars, unlock.value, { value: unlock.value });
      case 'streak': return progress(context.streak, unlock.value, { value: unlock.value });
      case 'achievement': return progress(context.achievements.has(unlock.value) ? 1 : 0, 1, { value: unlock.value });
      case 'season': return progress(base.owned ? 1 : 0, 1, { value: unlock.value });
      default: return { ...base, current: 0, target: 1, done: false };
    }
  }

  /**
   * Concede los planetas de desbloqueo automático (level/stars/streak/achievement) cuyo requisito
   * ya se cumple. Los apagados por el profe esperan a que se enciendan. Idempotente. Emite 'pack_owned' por cada uno (vía rewards.grant).
   * @returns {import('./rewards.js').Rewards} rewards con `packs` = ids recién concedidos (+ lo de los oyentes)
   */
  function checkAutoUnlocks(userId) {
    const { users, rewards, control, progression } = ctx.services;
    return ctx.tx(() => {
      const user = users.getById(userId);
      if (!user) return emptyRewards();
      const context = unlockContext(user);
      // Mientras se le pagan varios niveles de golpe, el planeta de un nivel espera a que le llegue su turno (progression.js).
      context.level = progression.unlockLevel(userId, context.level);
      let out = emptyRewards();
      for (const pack of control.activePacks()) {
        if (!AUTO_UNLOCK_TYPES.includes(pack.unlock.type) || context.owned.has(pack.id)) continue;
        if (!unlockProgress(user, pack, context).done) continue;
        out = mergeRewards(out, rewards.grant(userId, { packs: [pack.id] }, { reason: pack.unlock.type }));
      }
      return out;
    });
  }

  /**
   * Progreso de Aventura por planeta: Map packId → { stars, levelsCleared, maxLevel }.
   * maxLevel = nivel más alto superado (≥ 1★); el jefe es el nivel ADVENTURE.levelsPerPlanet.
   */
  function adventureSummary(userId) {
    return new Map(sql.adventure.all(userId).map((row) => [row.packId, { stars: row.stars, levelsCleared: row.levelsCleared, maxLevel: row.maxLevel }]));
  }

  /**
   * Todos los planetas con el estado del usuario. `off`: apagado por el profe; qué se enseña de los apagados lo
   * decide quien llama (control.isPackVisible), porque los totales de la colección cuentan siempre todos.
   * `byTeacher`: no es suyo, pero lo tiene abierto por ser profe (services/access.js).
   * @param {object} user User interno
   */
  function listForUser(user) {
    const context = unlockContext(user);
    const adventure = adventureSummary(user.id);
    const { access } = ctx.services, all = access.opensAll(user);
    const maxStars = ADVENTURE.levelsPerPlanet * 3;
    return list().map((pack) => {
      const progress = adventure.get(pack.id) ?? { stars: 0, levelsCleared: 0, maxLevel: 0 };
      return {
        ...toPublic(pack),
        ...access.field('owned', context.owned.has(pack.id), all),
        off: !ctx.services.control.isPackOn(pack.id),
        unlockProgress: { ...unlockProgress(user, pack, context), ...(all && { owned: true }) },
        adventure: {
          stars: progress.stars,
          maxStars,
          levelsCleared: progress.levelsCleared,
          levels: ADVENTURE.levelsPerPlanet,
          bossBeaten: progress.maxLevel >= ADVENTURE.levelsPerPlanet,
        },
      };
    });
  }

  /** Planeta usado hoy en la «prueba del día» (null si aún no se ha usado). */
  const trialPackToday = (userId) => sql.trial.get(userId, gameDay(ctx.now()))?.packId ?? null;

  return {
    list, get, getOrThrow, toPublic, ownedIds, owns, addOwned, unlockContext, unlockProgress, checkAutoUnlocks,
    adventureSummary, listForUser, trialPackToday,
    setFixes, original, current, isQuestionOff,
    /** Cómo está el cambio guardado de una pregunta ({ row, current, off, stale… }, lib/questionFixes.js), o null si no lo hay. */
    fixOf: (questionId) => fixes.get(questionId) ?? null,
    /** Las que se tocaron y ahora vienen publicadas de otra manera. */
    staleIds: () => [...fixes.values()].filter((fix) => fix.stale).map(({ original: { id } }) => id),
    /** ¿Hay alguna apagada? */
    anyQuestionOff: () => [...fixes.values()].some((fix) => fix.off),
    /** Sube con cada setFixes(). */
    revision: () => revision,
    /** Los planetas tal como se publicaron, sin los cambios del profe: para lo que no va de jugar (la biblioteca de sonidos). */
    published: () => out,
    openSeasons,
    /** ids de todos los cargados, también los que esperan a su temporada. */
    allIds: Object.freeze(loaded.packs.map((p) => p.id)),
    /** Con qué se comprueba una pregunta suelta. */
    rules: loaded.rules,
    /** ids de los planetas gratuitos cargados. */
    freeIds: () => [...freeIds],
    /** Planetas del manifiesto que no se pudieron cargar: [{ id, reason }]. */
    skipped: () => loaded.skipped,
  };
}

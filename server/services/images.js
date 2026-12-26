// Imágenes de las preguntas (docs/IMAGENES.md): el ÚNICO sitio que convierte una referencia ('bandera:it', 'foto:<id>') en
// lo que ve el cliente ({ src, w, h }), y el almacén de las fotos que suben los profes.
//   · Dibujos del juego: content/images.json (referencia → fichero de public/img/q). Los que además están en
//     content/biblioteca.json los pueden usar los profes en sus paquetes. Que falten esos ficheros no impide arrancar.
//     Ninguno de los dos se publica: dicen qué es cada dibujo, y con eso se sabría la respuesta de muchas preguntas.
//   · Fotos: tabla custom_images; se sirven en GET /img/foto/<id>.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { WRITE_MAX_LENGTH, isNewFormat } from '../../shared/formats.js';
import { isHands, publicHands } from '../../shared/hands.js';
import { errors } from '../lib/errors.js';
import { PHOTO_LIMITS, cleanPhoto } from '../lib/photo.js';
import { normalizeText } from './custom/text.js';

export const DEFAULT_ALT = 'Imagen de la pregunta';
export const PHOTO_QUOTA = Object.freeze({ perTeacher: 40 * 1024 * 1024, total: 250 * 1024 * 1024 });
const DAY_MS = 86_400_000;
const PHOTO_GRACE_MS = DAY_MS;       // lo recién subido puede estar todavía en el editor, sin guardar
const PHOTO_PREFIX = 'foto:';
const PHOTO_ID = /^[0-9a-f]{32}$/;
const PHOTO_IN_TEXT = /foto:([0-9a-f]{32})/g;
const PHOTO_NAME = /^Foto [1-5](?: \(\d\))?$/;  // lo que pone custom/validate.js a una respuesta (o tarjeta) con foto y sin texto
const FILE_NAME = /^[a-z0-9]+\.(?:svg|webp)$/;
const GONE = Object.freeze({ src: null, w: null, h: null }); // la imagen ya no existe: el cliente enseña el texto

// Dibujos que se ponen para ver si se reconocen: decir su nombre ya es medio contestar.
const TOLD_BY_LOOK = new Set(['Banderas', 'Siluetas']);
const COMMON_WORDS = new Set('a al con de del el en es la las lo los no o para por que se sin su sus un una y'.split(' '));
/** Palabras de un texto que dicen algo, sin tildes y en singular a ojo («Gallinas» → «gallina»). */
const wordsOf = (text) => (normalizeText(text).match(/[\p{L}\p{N}]+/gu) ?? []).filter((word) => !COMMON_WORDS.has(word)).map((word) => word.replace(/(?<=\p{L}{3})s$/u, ''));
const DEFAULT_NAME = Object.freeze({ photo: 'Foto', drawing: 'Dibujo' });

/** Lista en el orden en que se ha servido (sin orden, tal cual). */
const inOrder = (list, order) => (order ? order.map((i) => list[i]) : [...list]);

const megas = (bytes) => Math.round(bytes / 1024 / 1024);

/** Lee un JSON opcional. Si falta o está roto se avisa y se sigue sin él. */
function readOptional(file, log) {
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    log.warn(`imágenes: no se ha podido leer ${file}: ${err.message}`);
    return null;
  }
}

/** content/images.json → Map referencia → { src, w, h }. Las entradas que no tienen buena pinta se saltan. */
export function loadCatalog(contentDir, log = console) {
  const catalog = new Map();
  for (const [ref, entry] of Object.entries(readOptional(join(contentDir, 'images.json'), log) ?? {})) {
    if (!FILE_NAME.test(entry?.f ?? '') || !(entry.w > 0) || !(entry.h > 0)) continue;
    catalog.set(ref, Object.freeze({ src: `/img/q/${entry.f}`, w: entry.w, h: entry.h }));
  }
  return catalog;
}

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, config: object, log: any, registry: any, services: any }} ctx
 */
export default function createImagesService(ctx) {
  const { db } = ctx;
  const catalog = loadCatalog(ctx.config.CONTENT_DIR, ctx.log);
  const listed = readOptional(join(ctx.config.CONTENT_DIR, 'biblioteca.json'), ctx.log);
  /** Dibujos que pueden usar los profes, en el orden en que se enseñan. Con sus nombres: solo para cuentas de profe. */
  const library = (Array.isArray(listed) ? listed : []).filter((item) => catalog.has(item?.ref))
    .map(({ ref, name, tags, cat }) => ({ ref, src: catalog.get(ref).src, name: String(name ?? ''), tags: Array.isArray(tags) ? tags : [], cat: String(cat ?? '') }));
  const names = new Map(library.map((item) => [item.ref, item.name]));
  const toldByLook = new Set(library.filter((item) => TOLD_BY_LOOK.has(item.cat)).map((item) => item.ref));
  const sql = {
    size: db.prepare('SELECT w, h FROM custom_images WHERE id = ?'),
    owner: db.prepare('SELECT user_id AS userId FROM custom_images WHERE id = ?'),
    file: db.prepare('SELECT type, data FROM custom_images WHERE id = ?'),
    insert: db.prepare('INSERT INTO custom_images (id, user_id, type, w, h, bytes, created_at, data) VALUES (@id, @userId, @type, @w, @h, @bytes, @now, @data)'),
    bytesOf: db.prepare('SELECT COALESCE(SUM(bytes), 0) AS n FROM custom_images WHERE user_id = ?'),
    bytes: db.prepare('SELECT COALESCE(SUM(bytes), 0) AS n FROM custom_images'),
    olderThan: db.prepare('SELECT id FROM custom_images WHERE created_at <= ?').pluck(),
    remove: db.prepare('DELETE FROM custom_images WHERE id = ?'),
    // Todo lo guardado que puede nombrar una foto. Las partidas a medias, porque llevan copia de las preguntas que cambian.
    uses: [
      "SELECT COALESCE(img, '') || COALESCE(oi, '') || COALESCE(extra, '') FROM custom_questions WHERE img IS NOT NULL OR oi IS NOT NULL OR extra IS NOT NULL",
      "SELECT questions FROM homework WHERE instr(questions, 'foto:') > 0",
      "SELECT report FROM class_reports WHERE instr(report, 'foto:') > 0",
      "SELECT state FROM solo_games WHERE instr(state, 'foto:') > 0",
      "SELECT value FROM app_kv WHERE key = 'solo:parked' AND instr(value, 'foto:') > 0", // apartadas al apagar: aquí aún no han vuelto (services/games.js)
      "SELECT state FROM saved_rooms WHERE instr(state, 'foto:') > 0", // al arrancar se limpia antes de recuperar las salas (AULA §4)
      "SELECT state FROM board_saved_rooms WHERE instr(state, 'foto:') > 0",
      "SELECT body FROM assignment_texts WHERE media = 1 AND instr(body, 'foto:') > 0", // las de los deberes nuevos (docs/DEBERES.md §5)
    ].map((query) => db.prepare(query).pluck()),
  };

  // ───────────────────────── de referencia a imagen ─────────────────────────

  const photoId = (ref) => (ref.startsWith(PHOTO_PREFIX) && PHOTO_ID.test(ref.slice(PHOTO_PREFIX.length)) ? ref.slice(PHOTO_PREFIX.length) : null);

  /** Imagen de una referencia, o { src: null } si ya no existe. */
  function resolve(ref) {
    const id = photoId(String(ref));
    if (!id) return catalog.get(ref) ?? GONE;
    const row = sql.size.get(id);
    return row ? { src: `/img/foto/${id}`, w: row.w, h: row.h } : GONE;
  }

  /**
   * Los campos `image`, `optionImages` y `map` que acompañan SIEMPRE a `q` y `options` (null si no hay). Nunca llevan la referencia.
   * En los formatos nuevos `optionImages` es siempre null: cada dibujo va dentro de su tarjeta (ver cards).
   * El mapa de las de tocar lo pone services/maps.js.
   * @param {{ t?: string, img?: string, alt?: string, oi?: string[], map?: string, pin?: string, look?: string }|null} q  pregunta interna o copia guardada (ver copyOf)
   * @param {number[]|object|null} [order]  orden en que se han servido las opciones (el mismo que se usa con `o`)
   */
  function fields(q, order = null) {
    const { src, w, h } = q?.img ? resolve(q.img) : GONE;
    const oi = isNewFormat(q?.t) ? null : q?.oi ?? null;
    return {
      image: q?.img ? { src, alt: q.alt || DEFAULT_ALT, w, h } : null,
      optionImages: oi && inOrder(oi, order).map((ref) => ({ ...resolve(ref) })),
      ...ctx.services.maps.fields(q),
    };
  }

  /** Tarjetas públicas { text, image } de una columna. `refs` ya va en el mismo orden que `texts`. */
  const toCards = (texts, refs) => texts.map((text, i) => ({ text, image: refs?.[i] ? { ...resolve(refs[i]) } : null }));
  const servedCards = (texts = [], refs = null, order = null, hidden = false) => toCards(cardTexts(texts, refs, order, hidden), refs && inOrder(refs, order));

  /**
   * Los campos propios de los formatos nuevos, tal como los ve el jugador (docs/FORMATOS.md §3 y docs/HACER.md §3); {} en los de siempre.
   * @param {object} q pregunta interna
   * @param {{ left: number[], right: number[] }|number[]|null} [order] orden servido (el de la clave); sin él, el orden bueno: solo para el profe
   * @param {boolean} [hidden] sin los nombres de dibujo que dan la respuesta (ver tellsAnswer): mientras no se haya corregido
   */
  function cards(q, order = null, hidden = false) {
    if (q.t === 'match') return { left: servedCards(q.l, q.li, order?.left, hidden), right: servedCards(q.r, q.ri, order?.right, hidden) };
    if (q.t === 'order') return { items: servedCards(q.o, q.oi, order, hidden), ends: q.ends ?? null };
    if (q.t === 'write') return { kind: q.kind, unit: q.unit ?? null, maxLength: WRITE_MAX_LENGTH[q.kind] ?? WRITE_MAX_LENGTH.text };
    if (isHands(q)) return { hands: publicHands(q) };
    return {};
  }

  /** ¿El texto es el nombre que el juego le ha puesto a ese dibujo (entero, recortado o con «(2)»)? Lo que escribe el profe se respeta. */
  function isGivenName(ref, text) {
    const name = names.get(ref), base = text.replace(/ \(\d+\)$/, '');
    return name !== undefined && (base === name || (base.length > 20 && name.startsWith(base)));
  }

  /**
   * ¿Los nombres que el juego ha puesto a los dibujos dan la respuesta? Sí en banderas y siluetas, al unir si se repite una palabra
   * de su pareja («Bandera de Italia» con «Italia»), y en las demás si el enunciado nombra a alguna («¿Cuál es el trombón?»).
   * Solo en paquetes de profe: en las del juego, cada texto se ha escrito pensando en quien no ve el dibujo.
   */
  function tellsAnswer(q) {
    if (!String(q.id).startsWith('custom:')) return false;
    const columns = q.t === 'match' ? [[q.l, q.li, q.r], [q.r, q.ri, q.l]] : [[q.o, q.oi, null]];
    return columns.some(([texts, refs, mates]) => {
      if (!refs) return false;
      const given = texts.map((text, i) => (isGivenName(refs[i], text) ? wordsOf(text) : null));
      if (given.some((words, i) => words && toldByLook.has(refs[i]))) return true;
      const inAll = (word) => given.every((words) => words?.includes(word));
      return given.some((words, i) => words?.some((word) => !inAll(word) && wordsOf(mates ? mates[i] : q.q ?? '').includes(word)));
    });
  }

  /**
   * Textos de las opciones en el orden en que se sirven. Una foto sin texto se llama «Foto 1»… por su sitio en la PANTALLA: con
   * el número guardado se sabría en qué orden las puso el profe (la buena, casi siempre la primera). Con `hidden`, tampoco se
   * dice el nombre de los dibujos: «Dibujo 1»…
   * @param {string[]} texts  @param {string[]|null|undefined} refs  @param {number[]|null} [given]  @param {boolean} [hidden]
   */
  function cardTexts(texts, refs, given, hidden = false) {
    const order = given ?? texts.map((_, i) => i);
    const unnamed = order.map((i) => {
      if (isPhoto(refs?.[i])) return PHOTO_NAME.test(texts[i]) ? DEFAULT_NAME.photo : null;
      return hidden && refs?.[i] && isGivenName(refs[i], texts[i]) ? DEFAULT_NAME.drawing : null;
    });
    const written = new Set(order.filter((_, at) => !unnamed[at]).map((i) => texts[i].toLowerCase()));
    return order.map((i, at) => {
      if (!unnamed[at]) return texts[i];
      const name = `${unnamed[at]} ${at + 1}`;
      return written.has(name.toLowerCase()) ? `${name} (2)` : name;
    });
  }

  const optionTexts = (q, order, hidden = false) => cardTexts(q.o, q.oi, order, hidden);

  /**
   * Los textos de verdad de lo que se ha servido, para enseñarlos al corregir, o null si ya estaban a la vista.
   * @returns {string[]|{ left: string[], right: string[] }|null} en el orden en que se sirvieron
   */
  function hiddenTexts(q, order) {
    if (!order || !tellsAnswer(q)) return null;
    return q.t === 'match' ? { left: cardTexts(q.l, q.li, order.left), right: cardTexts(q.r, q.ri, order.right) } : cardTexts(q.o, q.oi, order);
  }

  /** Lo que hay que guardar de una pregunta junto a la copia de su texto (deberes, informes): solo las claves que tenga. */
  function copyOf(q, order = null) {
    return {
      ...(q?.img && { img: q.img, alt: q.alt ?? '' }),
      ...(q?.oi && { oi: inOrder(q.oi, order) }),
      ...(q?.li && { li: inOrder(q.li, order?.left) }),
      ...(q?.ri && { ri: inOrder(q.ri, order?.right) }),
      ...ctx.services.maps.copyOf(q),
    };
  }

  /**
   * Vista pública (con `image`, `optionImages`, `map` y, si las hay, tarjetas) → lo que se guarda de ella: los textos y las
   * referencias, en vez de unas direcciones que pueden cambiar o desaparecer. present() hace el camino de vuelta.
   */
  function stored({ image, optionImages, map, ...view }, q, order = null) {
    const texts = Object.fromEntries(['left', 'right', 'items'].filter((side) => Array.isArray(view[side])).map((side) => [side, view[side].map(({ text }) => ({ text }))]));
    return { ...view, ...texts, ...copyOf(q, order) };
  }

  /** Copia guardada con copyOf → la misma sin referencias y con `image`, `optionImages` y los dibujos de las tarjetas. Vale para las de antes, sin imagen. */
  function present({ img, alt, oi, li, ri, map, pin, look, ...rest }) {
    const again = (side, refs) => (Array.isArray(rest[side]) ? { [side]: toCards(rest[side].map(({ text }) => text), refs) } : {});
    return { ...rest, ...fields({ t: rest.t, img, alt, oi, map, pin, look }), ...again('left', li), ...again('right', ri), ...again('items', oi) };
  }

  /** Direcciones para precargar una pregunta, por orden alfabético: el orden no dice nada de las respuestas. */
  function preload(q) {
    const refs = q ? [q.img, ...(q.oi ?? []), ...(q.li ?? []), ...(q.ri ?? [])].filter(Boolean) : [];
    return [...new Set([...refs.map((ref) => resolve(ref).src), ...ctx.services.maps.preload(q)])].filter(Boolean).sort();
  }

  /**
   * ¿Puede usar ese profe esa imagen en un paquete suyo? Los dibujos de la biblioteca y las fotos que ha subido él.
   * @returns {{ name: string }|{ error: string }} name = nombre del dibujo ('' en las fotos)
   */
  function check(userId, ref) {
    if (typeof ref !== 'string') return { error: 'Esa imagen no vale.' };
    if (names.has(ref)) return { name: names.get(ref) };
    if (!ref.startsWith(PHOTO_PREFIX)) return { error: 'Ese dibujo no está en la biblioteca del juego.' };
    const id = photoId(ref);
    if (id && sql.owner.get(id)?.userId === userId) return { name: '' };
    return { error: 'Esa foto no está entre las tuyas. Las fotos no viajan en los archivos: vuelve a subirla.' };
  }

  const isPhoto = (ref) => typeof ref === 'string' && ref.startsWith(PHOTO_PREFIX);

  // ───────────────────────── fotos ─────────────────────────

  const isFull = (userId, bytes) => {
    if (sql.bytesOf.get(userId).n + bytes > PHOTO_QUOTA.perTeacher) return 'image_quota';
    return sql.bytes.get().n + bytes > PHOTO_QUOTA.total ? 'image_quota_total' : null;
  };

  /**
   * Guarda una foto ya comprobada y limpia. Al llegar al tope se intenta antes hacer sitio con las que ya no se usan.
   * @param {number} userId  @param {Buffer} body
   * @returns {{ ref: string, src: string, w: number, h: number }}
   */
  function addPhoto(userId, body) {
    const { type, data, w, h } = cleanPhoto(body);
    if (isFull(userId, data.length)) cleanup();
    const full = isFull(userId, data.length);
    if (full === 'image_quota') {
      throw errors.conflict(`Tus fotos ya ocupan ${megas(PHOTO_QUOTA.perTeacher)} MB, que es el máximo. Quita alguna de tus paquetes o usa los dibujos del juego.`, { reason: full, max: PHOTO_QUOTA.perTeacher });
    }
    if (full) throw errors.conflict('Ahora mismo no caben más fotos en el juego. Usa los dibujos del juego o avisa a quien lo mantiene.', { reason: full });
    const id = randomBytes(16).toString('hex');
    sql.insert.run({ id, userId, type, w, h, bytes: data.length, now: ctx.now(), data });
    return { ref: PHOTO_PREFIX + id, src: `/img/foto/${id}`, w, h };
  }

  /** Foto para servirla: { type, data }, o null. */
  const photoFile = (id) => (PHOTO_ID.test(id) ? sql.file.get(id) ?? null : null);

  /**
   * Borra las fotos con más de un día que ya no usa ninguna pregunta, deber, informe ni partida en marcha.
   * @returns {number} cuántas ha borrado
   */
  function cleanup() {
    const unused = new Set(sql.olderThan.all(ctx.now() - PHOTO_GRACE_MS));
    const keep = (text) => { for (const [, id] of text.matchAll(PHOTO_IN_TEXT)) unused.delete(id); };
    if (unused.size) keep(JSON.stringify(ctx.services.online?.questionsInPlay?.() ?? []));
    if (unused.size) keep(JSON.stringify(ctx.services.boardRooms?.questionsInPlay?.() ?? []));
    if (unused.size) keep(JSON.stringify(ctx.services.tournaments?.questionsInPlay?.() ?? []));
    for (const query of sql.uses) {
      if (!unused.size) return 0;
      for (const text of query.iterate()) keep(text);
    }
    ctx.tx(() => { for (const id of unused) sql.remove.run(id); });
    if (unused.size) ctx.log.info(`fotos sin usar borradas: ${unused.size}`);
    return unused.size;
  }

  function init() {
    const run = () => { try { cleanup(); } catch (err) { ctx.log.error('fallo borrando las fotos sin usar:', err); } };
    run();
    const timer = setInterval(run, DAY_MS);
    timer.unref();
    ctx.registry.onClose(() => clearInterval(timer));
  }

  return { fields, cards, optionTexts, tellsAnswer, hiddenTexts, copyOf, stored, present, preload, check, isPhoto, library: () => library, addPhoto, photoFile, cleanup, init, PHOTO_LIMITS };
}

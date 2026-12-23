// Imágenes de las preguntas (docs/IMAGENES.md): el ÚNICO sitio que convierte una referencia ('bandera:it', 'foto:<id>') en
// lo que ve el cliente ({ src, w, h }), y el almacén de las fotos que suben los profes.
//   · Dibujos del juego: content/images.json (referencia → fichero de public/img/q). Los que además están en
//     content/biblioteca.json los pueden usar los profes en sus paquetes. Que falten esos ficheros no impide arrancar.
//     Ninguno de los dos se publica: dicen qué es cada dibujo, y con eso se sabría la respuesta de muchas preguntas.
//   · Fotos: tabla custom_images; se sirven en GET /img/foto/<id>.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { errors } from '../lib/errors.js';
import { PHOTO_LIMITS, cleanPhoto } from '../lib/photo.js';

export const DEFAULT_ALT = 'Imagen de la pregunta';
export const PHOTO_QUOTA = Object.freeze({ perTeacher: 40 * 1024 * 1024, total: 250 * 1024 * 1024 });
const DAY_MS = 86_400_000;
const PHOTO_GRACE_MS = DAY_MS;       // lo recién subido puede estar todavía en el editor, sin guardar
const PHOTO_PREFIX = 'foto:';
const PHOTO_ID = /^[0-9a-f]{32}$/;
const PHOTO_IN_TEXT = /foto:([0-9a-f]{32})/g;
const PHOTO_NAME = /^Foto [1-4](?: \(\d\))?$/;  // lo que pone custom/validate.js a una respuesta con foto y sin texto
const FILE_NAME = /^[a-z0-9]+\.(?:svg|webp)$/;
const GONE = Object.freeze({ src: null, w: null, h: null }); // la imagen ya no existe: el cliente enseña el texto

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
      "SELECT COALESCE(img, '') || COALESCE(oi, '') FROM custom_questions WHERE img IS NOT NULL OR oi IS NOT NULL",
      "SELECT questions FROM homework WHERE instr(questions, 'foto:') > 0",
      "SELECT report FROM class_reports WHERE instr(report, 'foto:') > 0",
      "SELECT state FROM solo_games WHERE instr(state, 'foto:') > 0",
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
   * Los campos `image` y `optionImages` que acompañan SIEMPRE a `q` y `options` (null si no hay). Nunca llevan la referencia.
   * @param {{ img?: string, alt?: string, oi?: string[] }|null} q  pregunta interna o copia guardada (ver copyOf)
   * @param {number[]|null} [order]  orden en que se han servido las opciones (el mismo que se usa con `o`)
   */
  function fields(q, order = null) {
    const { src, w, h } = q?.img ? resolve(q.img) : GONE;
    const oi = q?.oi ?? null;
    return {
      image: q?.img ? { src, alt: q.alt || DEFAULT_ALT, w, h } : null,
      optionImages: oi && (order ? order.map((i) => oi[i]) : oi).map((ref) => ({ ...resolve(ref) })),
    };
  }

  /**
   * Textos de las opciones en el orden en que se sirven. Una foto sin texto se llama «Foto 1»… por su sitio en la PANTALLA: con
   * el número guardado se sabría en qué orden las puso el profe (la buena, casi siempre la primera).
   * @param {{ o: string[], oi?: string[] }} q  @param {number[]} order
   */
  function optionTexts(q, order) {
    const unnamed = order.map((i) => isPhoto(q.oi?.[i]) && PHOTO_NAME.test(q.o[i]));
    const written = new Set(order.filter((_, at) => !unnamed[at]).map((i) => q.o[i].toLowerCase()));
    return order.map((i, at) => {
      if (!unnamed[at]) return q.o[i];
      const name = `Foto ${at + 1}`;
      return written.has(name.toLowerCase()) ? `${name} (2)` : name;
    });
  }

  /** Lo que hay que guardar de una pregunta junto a la copia de su texto (deberes, informes): solo las claves que tenga. */
  function copyOf(q, order = null) {
    return {
      ...(q?.img && { img: q.img, alt: q.alt ?? '' }),
      ...(q?.oi && { oi: order ? order.map((i) => q.oi[i]) : [...q.oi] }),
    };
  }

  /** Copia guardada con copyOf → la misma sin referencias y con `image` y `optionImages`. Vale para las de antes, sin imagen. */
  const present = ({ img, alt, oi, ...rest }) => ({ ...rest, ...fields({ img, alt, oi }) });

  /** Direcciones para precargar una pregunta, por orden alfabético: el orden no dice nada de las respuestas. */
  function preload(q) {
    const refs = q ? [q.img, ...(q.oi ?? [])].filter(Boolean) : [];
    return [...new Set(refs.map((ref) => resolve(ref).src))].filter(Boolean).sort();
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

  return { fields, optionTexts, copyOf, present, preload, check, isPhoto, library: () => library, addPhoto, photoFile, cleanup, init, PHOTO_LIMITS };
}

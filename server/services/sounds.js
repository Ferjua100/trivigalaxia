// Sonidos de las preguntas (docs/SONIDO.md): el ÚNICO sitio que convierte una referencia ('voz-en:umbrella', 'audio:<id>')
// en lo que oye el cliente ({ src, ms }), y el almacén de los sonidos que graban o suben los profes. Es a los sonidos lo
// que services/images.js a las fotos.
//   · Sonidos del juego: content/sounds.json (referencia → fichero de public/snd/q). No se publica: las referencias dicen
//     qué se oye. Que falte no impide arrancar: se juega sin esas preguntas.
//   · Sonidos de los profes: tabla custom_sounds; se sirven en GET /snd/audio/<id>.
// Antes de contestar solo viaja `sound`. Ni `snd` (la referencia) ni `say` (lo que se oye) salen de aquí hasta corregir.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { leadFor } from '../../shared/sounds.js';
import { AUDIO_LIMITS, cleanSound } from '../lib/audio.js';
import { errors } from '../lib/errors.js';

export const SOUND_QUOTA = Object.freeze({ perTeacher: 40 * 1024 * 1024, total: 250 * 1024 * 1024 });
const DAY_MS = 86_400_000;
const SOUND_GRACE_MS = DAY_MS;       // lo recién subido puede estar todavía en el editor, sin guardar
const AUDIO_PREFIX = 'audio:';
const AUDIO_ID = /^[0-9a-f]{32}$/;
const AUDIO_IN_TEXT = /audio:([0-9a-f]{32})/g;
const FILE_NAME = /^[a-z0-9]+\.mp3$/;
const GONE = Object.freeze({ src: null, ms: 0 }); // el sonido ya no existe: el cliente ofrece «Ahora no puedo oír»

const megas = (bytes) => Math.round(bytes / 1024 / 1024);

/** content/sounds.json → Map referencia → { src, ms }. Las entradas que no tienen buena pinta se saltan. */
export function loadSoundCatalog(contentDir, log = console) {
  const file = join(contentDir, 'sounds.json');
  const catalog = new Map();
  if (!existsSync(file)) return catalog;
  try {
    for (const [ref, entry] of Object.entries(JSON.parse(readFileSync(file, 'utf8')) ?? {})) {
      if (!FILE_NAME.test(entry?.f ?? '') || !(entry.ms > 0)) continue;
      catalog.set(ref, Object.freeze({ src: `/snd/q/${entry.f}`, ms: Math.round(entry.ms) }));
    }
  } catch (err) {
    log.warn(`sonidos: no se ha podido leer ${file}: ${err.message}`);
  }
  return catalog;
}

/**
 * content/biblioteca-sonidos.json → [{ ref, name, tags, cat }]: los sonidos pensados para los profes, con sus palabras de búsqueda. Que
 * falte no pasa nada: la biblioteca lleva entonces solo los de las preguntas.
 */
export function loadSoundLibrary(contentDir, log = console) {
  const file = join(contentDir, 'biblioteca-sonidos.json');
  if (!existsSync(file)) return [];
  try {
    return JSON.parse(readFileSync(file, 'utf8')).filter((item) => item?.ref && item.name && item.cat);
  } catch (err) {
    log.warn(`sonidos: no se ha podido leer ${file}: ${err.message}`);
    return [];
  }
}

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, config: object, log: any, registry: any, services: any }} ctx
 */
export default function createSoundsService(ctx) {
  const { db } = ctx;
  const catalog = loadSoundCatalog(ctx.config.CONTENT_DIR, ctx.log);
  let library = null;
  const sql = {
    length: db.prepare('SELECT ms FROM custom_sounds WHERE id = ?').pluck(),
    owner: db.prepare('SELECT user_id FROM custom_sounds WHERE id = ?').pluck(),
    file: db.prepare('SELECT data FROM custom_sounds WHERE id = ?').pluck(),
    insert: db.prepare('INSERT INTO custom_sounds (id, user_id, ms, bytes, created_at, data) VALUES (@id, @userId, @ms, @bytes, @now, @data)'),
    bytesOf: db.prepare('SELECT COALESCE(SUM(bytes), 0) FROM custom_sounds WHERE user_id = ?').pluck(),
    bytes: db.prepare('SELECT COALESCE(SUM(bytes), 0) FROM custom_sounds').pluck(),
    olderThan: db.prepare('SELECT id FROM custom_sounds WHERE created_at <= ?').pluck(),
    remove: db.prepare('DELETE FROM custom_sounds WHERE id = ?'),
    // Todo lo guardado que puede nombrar un sonido de un profe (lo mismo que en las fotos).
    uses: [
      "SELECT snd FROM custom_questions WHERE snd LIKE 'audio:%'",
      "SELECT questions FROM homework WHERE instr(questions, 'audio:') > 0",
      "SELECT report FROM class_reports WHERE instr(report, 'audio:') > 0",
      "SELECT state FROM solo_games WHERE instr(state, 'audio:') > 0",
      "SELECT value FROM app_kv WHERE key = 'solo:parked' AND instr(value, 'audio:') > 0", // apartadas al apagar: aquí aún no han vuelto (services/games.js)
      "SELECT state FROM saved_rooms WHERE instr(state, 'audio:') > 0", // al arrancar se limpia antes de recuperar las salas (AULA §4)
      "SELECT state FROM board_saved_rooms WHERE instr(state, 'audio:') > 0",
      "SELECT body FROM assignment_texts WHERE media = 1 AND instr(body, 'audio:') > 0", // las de los deberes nuevos (docs/DEBERES.md §5)
    ].map((query) => db.prepare(query).pluck()),
  };

  // ───────────────────────── de referencia a sonido ─────────────────────────

  const audioId = (ref) => (ref.startsWith(AUDIO_PREFIX) && AUDIO_ID.test(ref.slice(AUDIO_PREFIX.length)) ? ref.slice(AUDIO_PREFIX.length) : null);

  /** Sonido de una referencia, o { src: null, ms: 0 } si ya no existe. */
  function resolve(ref) {
    const id = audioId(String(ref));
    if (!id) return catalog.get(ref) ?? GONE;
    const ms = sql.length.get(id);
    return ms ? { src: `/snd/audio/${id}`, ms } : GONE;
  }

  const has = (q) => Boolean(q?.snd);

  /**
   * El campo `sound` ({ src, ms } o null) que acompaña SIEMPRE a `image`, y, ya corregida, `say` (qué se oía).
   * @param {{ snd?: string, say?: string }|null} q  pregunta interna o copia guardada (ver copyOf)
   * @param {{ solved?: boolean }} [o]
   */
  const fields = (q, { solved = false } = {}) => ({ sound: has(q) ? { ...resolve(q.snd) } : null, ...(solved && has(q) && { say: q.say ?? '' }) });

  /** ¿Lleva un sonido que ya no existe? Pasa si quien lo grabó borra su cuenta. */
  const isGone = (q) => has(q) && !resolve(q.snd).src;

  /** Lo que se espera antes de que corra el reloj de esa pregunta: el sonido entero y un poco más (0 si no lleva). */
  const leadMs = (q) => (has(q) ? leadFor(resolve(q.snd).ms) : 0);

  /** Lo que hay que guardar de una pregunta junto a la copia de su texto (deberes, informes, última partida). */
  const copyOf = (q) => (has(q) ? { snd: q.snd, say: q.say ?? '' } : {});

  /** Vista pública → lo que se guarda de ella: la referencia en vez de una dirección que puede desaparecer. */
  const stored = ({ sound, say, ...view }, q) => ({ ...view, ...copyOf(q) });

  /** Copia guardada con copyOf → la misma sin la referencia, con `sound` y `say`. Vale para las de antes, sin sonido. */
  const present = ({ snd, say, ...rest }) => ({ ...rest, ...fields({ snd, say }, { solved: true }) });

  /** Direcciones para precargar el sonido de una pregunta. */
  const preload = (q) => (has(q) ? [resolve(q.snd).src].filter(Boolean) : []);

  // ───────────────────────── biblioteca ─────────────────────────

  /**
   * Sonidos del juego que pueden usar los profes: los de content/biblioteca-sonidos.json y, detrás, los de las preguntas
   * oficiales, con lo que se oye como nombre y el planeta como grupo. Dice qué es cada sonido: solo para cuentas de profe.
   */
  function libraryItems() {
    if (!library) {
      library = new Map();
      for (const { ref, name, tags = [], cat } of loadSoundLibrary(ctx.config.CONTENT_DIR, ctx.log)) {
        if (catalog.has(ref)) library.set(ref, Object.freeze({ ref, ...resolve(ref), name, tags, cat }));
      }
      for (const pack of ctx.services.packs.published()) { // una pregunta apagada no quita su sonido de la biblioteca
        for (const q of pack.questions) if (has(q) && !library.has(q.snd)) library.set(q.snd, Object.freeze({ ref: q.snd, ...resolve(q.snd), name: q.say, cat: pack.name }));
      }
    }
    return library;
  }

  /**
   * ¿Puede usar ese profe ese sonido en un paquete suyo? Los de la biblioteca y los que ha subido él.
   * @returns {{ name: string }|{ error: string }} name = qué se oye, para proponerlo ('' en los suyos)
   */
  function check(userId, ref) {
    if (typeof ref !== 'string') return { error: 'Ese sonido no vale.' };
    const known = libraryItems().get(ref);
    if (known) return { name: known.name };
    if (!ref.startsWith(AUDIO_PREFIX)) return { error: 'Ese sonido no está en la biblioteca del juego.' };
    const id = audioId(ref);
    if (id && sql.owner.get(id) === userId) return { name: '' };
    return { error: 'Ese sonido no está entre los tuyos. Los sonidos no viajan en los archivos: vuelve a grabarlo o a subirlo.' };
  }

  const isAudio = (ref) => typeof ref === 'string' && ref.startsWith(AUDIO_PREFIX);

  // ───────────────────────── sonidos de los profes ─────────────────────────

  const isFull = (userId, bytes) => {
    if (sql.bytesOf.get(userId) + bytes > SOUND_QUOTA.perTeacher) return 'sound_quota';
    return sql.bytes.get() + bytes > SOUND_QUOTA.total ? 'sound_quota_total' : null;
  };

  /**
   * Guarda un sonido ya comprobado y limpio. Al llegar al tope se intenta antes hacer sitio con los que ya no se usan.
   * @param {number} userId  @param {Buffer} body
   * @returns {{ ref: string, src: string, ms: number }}
   */
  function addSound(userId, body) {
    const { data, ms } = cleanSound(body);
    if (isFull(userId, data.length)) cleanup();
    const full = isFull(userId, data.length);
    if (full === 'sound_quota') {
      throw errors.conflict(`Tus sonidos ya ocupan ${megas(SOUND_QUOTA.perTeacher)} MB, que es el máximo. Quita alguno de tus paquetes o usa los sonidos del juego.`, { reason: full, max: SOUND_QUOTA.perTeacher });
    }
    if (full) throw errors.conflict('Ahora mismo no caben más sonidos en el juego. Usa los sonidos del juego o avisa a quien lo mantiene.', { reason: full });
    const id = randomBytes(16).toString('hex');
    sql.insert.run({ id, userId, ms, bytes: data.length, now: ctx.now(), data });
    return { ref: AUDIO_PREFIX + id, src: `/snd/audio/${id}`, ms };
  }

  /** WAV de un sonido de profe para servirlo, o null. */
  const soundFile = (id) => (AUDIO_ID.test(id) ? sql.file.get(id) ?? null : null);

  /**
   * Borra los sonidos con más de un día que ya no usa ninguna pregunta, deber, informe ni partida en marcha.
   * @returns {number} cuántos ha borrado
   */
  function cleanup() {
    const unused = new Set(sql.olderThan.all(ctx.now() - SOUND_GRACE_MS));
    const keep = (text) => { for (const [, id] of text.matchAll(AUDIO_IN_TEXT)) unused.delete(id); };
    if (unused.size) keep(JSON.stringify(ctx.services.online?.questionsInPlay?.() ?? []));
    if (unused.size) keep(JSON.stringify(ctx.services.boardRooms?.questionsInPlay?.() ?? []));
    if (unused.size) keep(JSON.stringify(ctx.services.tournaments?.questionsInPlay?.() ?? []));
    for (const query of sql.uses) {
      if (!unused.size) return 0;
      for (const text of query.iterate()) keep(text);
    }
    ctx.tx(() => { for (const id of unused) sql.remove.run(id); });
    if (unused.size) ctx.log.info(`sonidos sin usar borrados: ${unused.size}`);
    return unused.size;
  }

  function init() {
    const run = () => { try { cleanup(); } catch (err) { ctx.log.error('fallo borrando los sonidos sin usar:', err); } };
    run();
    const timer = setInterval(run, DAY_MS);
    timer.unref();
    ctx.registry.onClose(() => clearInterval(timer));
  }

  return {
    has, isGone, fields, leadMs, copyOf, stored, present, preload, check, isAudio, library: () => [...libraryItems().values()],
    addSound, soundFile, cleanup, init, AUDIO_LIMITS,
  };
}

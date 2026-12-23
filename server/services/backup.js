// Copia de seguridad que un profe descarga en su ordenador desde la Zona de adultos (docs/AULA.md §1). Rutas en
// routes/adultsBackup.js; la copia en sí, en lib/dbCopy.js.
//
// Cómo va: se pide con la contraseña de adultos → un PROCESO APARTE la prepara y la comprueba en DATA_DIR/copia-temporal
// (con una base grande, hacerlo aquí pararía el juego) → el cliente pregunta cómo va → cuando está lista, la descarga el
// navegador con un enlace de un solo uso, que solo vale para la misma sesión. Una copia a la vez en todo el juego.
//
// El archivo temporal se borra siempre: al acabar, si la descarga se corta, si nadie la recoge, si algo falla, al cerrar el
// servidor y, por si se cortó de golpe, al arrancar. Las copias de DATA_DIR/backups son de tools/backup-db.mjs: ni se miran.
import { fork } from 'node:child_process';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createReadStream, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { DB_FILENAME } from '../db/index.js';
import { fileStamp, toIso } from '../lib/dates.js';
import { RESERVE_BYTES, clearTempDir, megas, removeCopyAsync } from '../lib/dbCopy.js';
import { AppError, errors } from '../lib/errors.js';
import { assertTeacher } from './groups/common.js';

export const TEMP_DIRNAME = 'copia-temporal';
/** app_kv: JSON { at (ms), bytes } de la última copia que se envió entera. */
const LAST_KEY = 'backup:last';
const PROCESS_FILE = fileURLToPath(new URL('../lib/backupProcess.js', import.meta.url));

export const BACKUP_RULES = Object.freeze({
  limit: { windowMs: 3_600_000, max: 6 },   // copias por hora en todo el juego
  prepareMs: 900_000,                       // más de esto preparándola: se da por colgada
  readyMs: 180_000,                         // lista y sin recoger: se borra
  idleMs: 120_000,                          // descarga parada (sin que pase ningún byte): se corta
});

const ACTIVE = new Set(['preparing', 'ready', 'downloading']);
const token = () => randomBytes(32).toString('base64url');
function sameToken(given, good) {
  const a = Buffer.from(String(given)), b = Buffer.from(good);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * @param {{ db: import('better-sqlite3').Database, now: () => number, config: { DATA_DIR: string }, auth: any, limiter: any, services: any, registry: any, log: any }} ctx
 */
export default function createBackupService(ctx) {
  const inMemory = ctx.config.DATA_DIR === ':memory:';
  const dir = join(ctx.config.DATA_DIR, TEMP_DIRNAME);
  const rules = { ...BACKUP_RULES };
  const readKv = ctx.db.prepare('SELECT value FROM app_kv WHERE key = ?');
  const writeKv = ctx.db.prepare('INSERT INTO app_kv (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at');
  /**
   * La copia en marcha o la última terminada (sin archivo).
   * state: 'preparing' → 'ready' → 'downloading' → 'done'; o 'cut' (descarga cortada), 'expired' (nadie la recogió) o 'failed'.
   */
  let job = null;
  let closing = false;
  /** Borrado del último archivo temporal: la copia siguiente lo espera, para contar con ese sitio en el disco. */
  let removing = Promise.resolve();

  if (!inMemory) {
    try {
      if (clearTempDir(dir)) ctx.log.warn('Copia de seguridad: se ha borrado una copia temporal que se quedó a medias.');
    } catch (err) {
      ctx.log.error(`Copia de seguridad: no se ha podido vaciar ${dir} (${err.code ?? err.message}).`);
    }
  }

  const active = () => (job && ACTIVE.has(job.state) ? job : null);
  const requireTeacher = (user) => assertTeacher(user, 'La copia de seguridad solo la puede descargar una cuenta de profe.');
  const ownedBy = (entry, user, sessionHash) => entry.userId === user.id && entry.sessionHash === sessionHash;
  /** ¿Sigue teniendo permiso quien la pidió? (que se le acaben los 10 minutos a medias no la corta; salir de la zona, sí) */
  const allowed = (entry) => entry.alive() && ctx.services.users.getById(entry.userId)?.isTeacher === true;

  /** Da la copia por terminada y borra su archivo, sin parar el juego mientras tanto. */
  function finish(entry, state, error = null) {
    clearTimeout(entry.timer);
    entry.state = state;
    entry.error = error;
    removing = removeCopyAsync(entry.file).catch((err) => {
      ctx.log.error(`Copia de seguridad: no se ha podido borrar el archivo temporal (${err.code ?? err.message}). Se borrará al reiniciar.`);
    });
  }

  /** Quien la pidió ha salido de la zona (o ya no es profe): se anula. */
  const cancel = (entry) => finish(entry, 'expired', { reason: 'closed', message: 'La copia se ha anulado porque se cerró la Zona de adultos antes de descargarla. Descarga otra.' });

  function view(entry) {
    if (!entry) return null;
    return {
      id: entry.id, state: entry.state, name: entry.name, bytes: entry.bytes, error: entry.error,
      downloadUrl: entry.state === 'ready' ? `/api/adults/backup/file/${entry.ticket}` : null,
    };
  }

  function lastDownload() {
    try {
      const saved = JSON.parse(readKv.get(LAST_KEY)?.value ?? 'null');
      return Number.isFinite(saved?.at) ? { at: toIso(saved.at), bytes: saved.bytes ?? null } : null;
    } catch {
      return null;
    }
  }

  /** Qué decirle al profe si no ha salido. El detalle técnico va solo al registro. */
  function failure(answer) {
    if (answer?.reason === 'no_space') {
      ctx.limiter.refund('adults-backup', 'all');   // no ha llegado a copiarse: puede repetir en cuanto haya sitio
      const sizes = answer.needed ? ` Ocupa ${megas(answer.needed)} MB y quedan ${megas(answer.free)} MB libres (hay que dejar ${megas(RESERVE_BYTES)} MB para que el juego siga guardando).` : '';
      return { reason: 'no_space', message: `La copia no cabe en el disco del servidor.${sizes} Quien lo gestiona puede borrar copias antiguas o ampliar el disco. Los datos del juego están bien.` };
    }
    if (answer?.reason === 'damaged') return { reason: 'damaged', message: 'La copia no ha salido bien y se ha borrado. Repítela; si vuelve a pasar, avisa a quien gestiona el servidor.' };
    return { reason: 'failed', message: 'No se ha podido hacer la copia. Vuelve a intentarlo; si sigue igual, avisa a quien gestiona el servidor.' };
  }

  /** Lanza el proceso que la prepara. La promesa acaba con él, pero solo la espera el cierre: el cliente pregunta después cómo va. */
  async function prepare(entry) {
    await removing;
    if (closing) return finish(entry, 'failed', failure(null));
    let answer = null;
    // execArgv vacío: con `npm run dev` se heredaría --watch y no terminaría nunca.
    const child = fork(PROCESS_FILE, [join(ctx.config.DATA_DIR, DB_FILENAME), entry.file], { execArgv: [], stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
    entry.child = child;
    entry.timer = setTimeout(() => child.kill('SIGKILL'), rules.prepareMs);
    entry.timer.unref();
    child.on('message', (message) => { answer = message; });
    await new Promise((resolve) => {
      child.on('error', (err) => { answer ??= { ok: false, reason: 'failed', message: err.message }; if (child.pid === undefined) resolve(); });
      child.once('close', resolve);   // 'close' y no 'exit': para entonces ya ha llegado su mensaje
    });

    entry.child = null;
    if (closing) return finish(entry, 'failed', failure(null));
    if (!allowed(entry)) return cancel(entry);
    if (!answer?.ok) {
      ctx.log.error(`Copia de seguridad: no se ha podido preparar (${answer?.message ?? 'el proceso se ha cortado o ha tardado demasiado'}).`);
      return finish(entry, 'failed', failure(answer));
    }
    clearTimeout(entry.timer);
    entry.bytes = answer.bytes;
    entry.state = 'ready';
    entry.timer = setTimeout(() => finish(entry, 'expired'), rules.readyMs);
    entry.timer.unref();
  }

  /** Lanza 409 si hay otra copia en marcha que no es de esta sesión. Una lista que ya nadie va a recoger no estorba. */
  function assertFree(user, sessionHash) {
    const current = active();
    if (!current || ownedBy(current, user, sessionHash)) return;
    if (current.state === 'ready' && (current.userId === user.id || !allowed(current))) return finish(current, 'expired');
    throw errors.conflict('Ahora mismo se está haciendo otra copia de seguridad. Espera un par de minutos y vuelve a intentarlo.', { reason: 'backup_busy' });
  }

  ctx.registry.onClose(async () => {
    closing = true;
    const current = active();
    if (current?.state === 'preparing') {
      current.child?.kill('SIGKILL');
      await current.prepared;
    } else if (current) {
      finish(current, 'expired');
    }
    await removing;
  });

  return {
    rules,   // los tests acortan las esperas

    /** Apartado «Copia de seguridad»: la última descarga completa y, si la hay, la copia de esta sesión en marcha. */
    status(user, sessionHash) {
      requireTeacher(user);
      const own = active() && ownedBy(job, user, sessionHash) ? job : null;
      if (own?.state === 'ready' && !allowed(own)) cancel(own);     // salió de la zona y ha vuelto a entrar
      else if (own?.child && !allowed(own)) own.child.kill('SIGKILL');
      return { available: !inMemory, last: lastDownload(), job: view(own) };
    },

    /**
     * Empieza una copia. La contraseña de adultos se comprueba siempre, con los límites de siempre. Pulsar dos veces no
     * hace dos: la segunda devuelve la que ya está en marcha.
     * @param {{ id: number, isTeacher: boolean }} user @param {string} sessionHash
     * @param {unknown} password sin validar @param {{ ip?: string, alive: () => boolean }} from alive: el de requireSession()
     */
    async start(user, sessionHash, password, { ip = '', alive }) {
      requireTeacher(user);
      if (inMemory) throw errors.conflict('Este servidor no guarda los datos en un disco, así que no hay nada que copiar.', { reason: 'backup_unavailable' });
      assertFree(user, sessionHash);
      await ctx.auth.adultPassword.check(password, { userId: user.id, ip: String(ip), field: 'password' });
      // Desde aquí, sin ningún await: dos peticiones a la vez no pueden pasar las dos.
      requireTeacher(ctx.services.users.getById(user.id));
      if (closing || !alive()) throw new AppError('adult_required', 'La sesión de adulto se ha cerrado. Vuelve a entrar en la Zona de adultos.', 403, { reason: 'invalid' });
      assertFree(user, sessionHash);
      if (active()) return { job: view(active()) };
      ctx.limiter.consume('adults-backup', 'all', rules.limit, `Ya se han hecho ${rules.limit.max} copias de seguridad en la última hora, que son las máximas.`);
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      const id = token();
      const entry = job = {
        id, ticket: token(), userId: user.id, sessionHash, alive, state: 'preparing', error: null,
        name: `trivigalaxia-${fileStamp(ctx.now())}.db`, bytes: null, file: join(dir, `${id}.db`), timer: null, child: null, prepared: null,
      };
      entry.prepared = prepare(entry).catch((err) => {
        ctx.log.error('Copia de seguridad: no se ha podido preparar:', err);
        finish(entry, 'failed', failure(null));
      });
      return { job: view(entry) };
    },

    /** Cómo va una copia. Solo se lo dice a la sesión que la pidió. */
    job(user, sessionHash, id) {
      if (!job || !sameToken(id, job.id) || !ownedBy(job, user, sessionHash)) throw errors.notFound('Esa copia ya no está. Pide otra.', { reason: 'backup_gone' });
      return { job: view(job), last: lastDownload() };
    },

    /**
     * Envía la copia. El enlace vale una sola vez y solo para la sesión que la pidió. Se da por descargada cuando ha salido
     * el último byte hacia el navegador (o hacia el proxy que haya delante: más allá no se puede saber).
     * @param {import('express').Response} res
     */
    async download(user, sessionHash, ticket, res) {
      const entry = job;
      if (!entry || entry.state !== 'ready' || !sameToken(ticket, entry.ticket) || !ownedBy(entry, user, sessionHash)) {
        throw errors.notFound('Este enlace ya no vale. Vuelve a la Zona de adultos y pide otra copia.', { reason: 'backup_gone' });
      }
      if (!allowed(entry)) {
        cancel(entry);
        throw errors.forbidden('Ya no tienes permiso para descargar esta copia.');
      }
      clearTimeout(entry.timer);
      entry.state = 'downloading';
      res.set({
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${entry.name}"`,
        'Content-Length': String(entry.bytes),
        'Cache-Control': 'no-store, no-transform',   // no-transform: sin comprimir por el camino, para que se vea cuánto falta
        'Accept-Ranges': 'none',
      });
      res.setTimeout(rules.idleMs, () => res.destroy());
      try {
        await pipeline(createReadStream(entry.file), res);
        writeKv.run(LAST_KEY, JSON.stringify({ at: ctx.now(), bytes: entry.bytes }), ctx.now());
        finish(entry, 'done');
        ctx.log.info(`Copia de seguridad descargada desde la Zona de adultos (${megas(entry.bytes)} MB).`);
      } catch (err) {
        finish(entry, 'cut');
        res.destroy();
        ctx.log.warn(`Copia de seguridad: la descarga se ha cortado (${err.code ?? err.message}).`);
      }
    },
  };
}

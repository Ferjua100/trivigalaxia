// Multiplica Birds (docs/BIRDS.md §4): la partida de cada cuenta. El juego se juega entero en el navegador; aquí solo se guarda, y no da nada de la web.
import { gunzip } from 'node:zlib';
import { promisify } from 'node:util';
import { PARTIDA, problema } from '../../shared/birds/contrato.js';
import { errors } from '../lib/errors.js';

const descomprime = promisify(gunzip);
const NO_VALE = 'Esa partida no se puede guardar.', GRANDE = 'La partida ocupa demasiado.';

/** @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number }} ctx */
export default function createBirdsService(ctx) {
  const { db } = ctx;
  const sql = {
    read: db.prepare('SELECT rev, save FROM birds_saves WHERE user_id = ?'),
    head: db.prepare('SELECT rev, writer, seq, version FROM birds_saves WHERE user_id = ?'),
    write: db.prepare(`INSERT INTO birds_saves (user_id, rev, writer, seq, version, save, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (user_id) DO UPDATE SET rev = excluded.rev, writer = excluded.writer, seq = excluded.seq, version = excluded.version, save = excluded.save, updated_at = excluded.updated_at`),
  };

  /** De lo que ha llegado (comprimido o no) al texto que se guarda: vuelto a escribir por el servidor, sin adornos. */
  async function open(body) {
    let text = body;
    if (body[0] === 0x1f && body[1] === 0x8b) {
      try { text = await descomprime(body, { maxOutputLength: PARTIDA.maxBytes }); } catch (e) { throw e.code === 'ERR_BUFFER_TOO_LARGE' ? errors.payloadTooLarge(GRANDE) : errors.validation(NO_VALE); }
    }
    if (text.length > PARTIDA.maxBytes) throw errors.payloadTooLarge(GRANDE);
    let save;
    try { save = JSON.parse(text.toString('utf8')); } catch { throw errors.validation(NO_VALE); }
    const why = problema(save);
    if (why) throw errors.validation(NO_VALE, { reason: why });
    return { version: save.version, text: JSON.stringify(save) };
  }

  /** @returns {{ rev: number, save: string | null }} `save`: el JSON, tal como está escrito */
  const read = (userId) => sql.read.get(userId) ?? { rev: 0, save: null };

  /**
   * Guarda, si lo que llega sigue a lo que hay: o lo manda quien escribió lo último, o parte de esa misma `rev`. Si no, en otro ordenador se ha jugado
   * después: 409, y quien llega tarde carga la buena.
   */
  async function write(userId, { rev, writer, seq }, body) {
    const { version, text } = await open(body);
    return ctx.tx(() => {
      const last = sql.head.get(userId);
      if (last?.writer === writer && seq <= last.seq) return { rev: last.rev };                 // ya estaba, o es uno viejo que ha tardado más
      if (last && ((last.writer !== writer && last.rev !== rev) || version < last.version)) throw errors.conflict('Has jugado en otro ordenador. Cargamos tu partida más nueva.', { reason: 'newer', rev: last.rev });
      const next = (last?.rev ?? 0) + 1;
      sql.write.run(userId, next, writer, seq, version, text, ctx.now());
      return { rev: next };
    });
  }

  return { read, write };
}

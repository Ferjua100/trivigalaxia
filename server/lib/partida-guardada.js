// La partida de un juego que la trae hecha de casa (Multiplica Birds, Multiplication Royale): una por cuenta, tal como él la escribe. El juego se juega entero en el
// navegador: aquí solo se guarda, y no da nada. Todas las tablas tienen la misma forma (server/db/migrations/690_birds.js).
import { gunzip } from 'node:zlib';
import { promisify } from 'node:util';
import { asyncHandler, readBinary } from './http.js';
import { errors } from './errors.js';

const descomprime = promisify(gunzip);
const NO_VALE = 'Esa partida no se puede guardar.', GRANDE = 'La partida ocupa demasiado.';

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number }} ctx
 * @param {object} juego { tabla, PARTIDA: { maxBytes }, problema(save), version(save), limpia(save)? }     `limpia`: lo que no se guarda, fuera (sus monedas)
 */
export function crearPartidaGuardada(ctx, { tabla, PARTIDA, problema, version, limpia = (save) => save }) {
  const { db } = ctx;
  const sql = {
    read: db.prepare(`SELECT rev, save FROM ${tabla} WHERE user_id = ?`),
    head: db.prepare(`SELECT rev, writer, seq, version FROM ${tabla} WHERE user_id = ?`),
    write: db.prepare(`INSERT INTO ${tabla} (user_id, rev, writer, seq, version, save, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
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
    return { suya: version(save), text: JSON.stringify(limpia(save)) };
  }

  return {
    /** @returns {{ rev: number, save: string | null }} `save`: el JSON, tal como está escrito */
    read: (userId) => sql.read.get(userId) ?? { rev: 0, save: null },

    /**
     * Guarda, si lo que llega sigue a lo que hay: o lo manda quien escribió lo último, o parte de esa misma `rev`. Si no, en otro ordenador se ha jugado
     * después: 409, y quien llega tarde carga la buena.
     */
    async write(userId, { rev, writer, seq }, body) {
      const { suya, text } = await open(body);
      return ctx.tx(() => {
        const last = sql.head.get(userId);
        if (last?.writer === writer && seq <= last.seq) return { rev: last.rev };                 // ya estaba, o es uno viejo que ha tardado más
        if (last && ((last.writer !== writer && last.rev !== rev) || suya < last.version)) throw errors.conflict('Has jugado en otro ordenador. Cargamos tu partida más nueva.', { reason: 'newer', rev: last.rev });
        const next = (last?.rev ?? 0) + 1;
        sql.write.run(userId, next, writer, seq, suya, text, ctx.now());
        return { rev: next };
      });
    },
  };
}

const WRITE_LIMIT = Object.freeze({ windowMs: 60_000, max: 40 }), READ_LIMIT = Object.freeze({ windowMs: 60_000, max: 40 });
/**
 * Sus dos rutas: GET /save → { rev, save, … } y PUT /save?rev=&writer=&seq= → { rev }, con el JSON del guardado en el cuerpo, comprimido con gzip o sin comprimir.
 * Todo lo del juego lleva además `user`, el número de la cuenta para la que se abrió: en otra pestaña puede haber entrado otra persona, y la sesión ya es suya.
 * @param {object} o { nombre, partida: lo de arriba, maxZip, mas(userId)?: { clave: JSON ya escrito } que va al lado de la partida }
 */
export function rutasDePartida(ctx, router, { nombre, partida, maxZip, mas = () => ({}) }) {
  router.use(ctx.auth.requireAuth);
  router.use((req, _res, next) => next(req.query.user === undefined || Number(req.query.user) === req.user.id ? undefined : errors.unauthorized()));

  router.get('/save', (req, res) => {
    ctx.limiter.consume(`${nombre}-read`, req.user.id, READ_LIMIT);
    const { rev, save } = partida.read(req.user.id), alLado = Object.entries(mas(req.user.id)).map(([k, json]) => `,"${k}":${json}`).join('');
    res.type('json').send(`{"rev":${rev},"save":${save ?? 'null'}${alLado}}`);      // ya es JSON: no se abre para volverlo a escribir
  });

  router.put('/save', asyncHandler(async (req, res) => {
    ctx.limiter.consume(`${nombre}-write`, req.user.id, WRITE_LIMIT);
    const { writer } = req.query, rev = Number(req.query.rev), seq = Number(req.query.seq);
    if (!/^[0-9a-f]{16}$/.test(writer) || !Number.isSafeInteger(rev) || rev < 0 || !Number.isSafeInteger(seq) || seq < 1 || !req.is('application/octet-stream')) throw errors.validation();
    const body = await readBinary(req, res, { maxBytes: maxZip, timeoutMs: 30_000, tooLarge: GRANDE, tooSlow: 'La partida está tardando demasiado en llegar.' });
    res.json(await partida.write(req.user.id, { rev, writer, seq }, body));
  }));
}

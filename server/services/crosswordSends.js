// Enviar un crucigrama a un amigo (docs/CRUCIGRAMAS.md §6.7): lo que uno ya ha terminado, para que el otro lo juegue y se vean los
// dos resultados. Aquí están la bandeja, los topes y los gestos; jugarlo es cosa de services/crosswords.js, que pregunta con
// forPlay() y avisa con onDone(). Sin texto libre: solo gestos de una lista cerrada.
import { CROSSWORDS, SEND_GESTURES, parsePuzzleId } from '../../shared/crosswords.js';
import { parseJson } from '../db/index.js';
import { gameDay, toIso } from '../lib/dates.js';
import { errors } from '../lib/errors.js';

const DAY_MS = 86_400_000;
/** Lo caducado y lo terminado se quedan a la vista estos días; después se borran. */
const KEEP_MS = 14 * DAY_MS;
const LIST_MAX = 60;
/** Los de hoy, en los datos de quien envía: { day, n, to: { [amigo]: n } }. No se cuentan filas porque quien los recibe puede borrarlas. */
const SENT_KEY = 'cw:sends';
/** Los ids salen del reloj: así ninguno se repite aunque se borre el último (de ellos cuelgan las jugadas 's-<id>' y sus premios). */
const ID_FROM = Date.UTC(2026, 0, 1);

/** @param {object} ctx contexto del servidor */
export default function createCrosswordSendsService(ctx) {
  const { db } = ctx;
  const COLUMNS = `s.id, s.from_user AS fromUser, s.to_user AS toUser, s.puzzle, s.from_result AS fromResult, s.to_result AS toResult, s.from_gesture AS fromGesture,
    s.to_gesture AS toGesture, s.from_seen AS fromSeen, s.to_seen AS toSeen, s.created_at AS createdAt, s.expires_at AS expiresAt`;
  const sql = {
    get: db.prepare(`SELECT ${COLUMNS} FROM crossword_sends s WHERE s.id = ?`),
    received: db.prepare(`SELECT ${COLUMNS} FROM crossword_sends s WHERE s.to_user = ? ORDER BY s.created_at DESC, s.id DESC LIMIT ${LIST_MAX}`),
    sent: db.prepare(`SELECT ${COLUMNS} FROM crossword_sends s WHERE s.from_user = ? ORDER BY s.created_at DESC, s.id DESC LIMIT ${LIST_MAX}`),
    open: db.prepare(`SELECT ${COLUMNS} FROM crossword_sends s WHERE s.to_user = ? AND s.to_result IS NULL AND s.expires_at > ?`),
    insert: db.prepare(`INSERT INTO crossword_sends (id, from_user, to_user, puzzle, day, from_result, created_at, expires_at)
      VALUES (@id, @from, @to, @puzzle, @day, @result, @now, @expires)`),
    done: db.prepare('UPDATE crossword_sends SET to_result = ?, finished_at = ?, from_seen = 0, to_seen = 1 WHERE id = ? AND to_result IS NULL'),
    fromGesture: db.prepare('UPDATE crossword_sends SET from_gesture = ?, to_seen = 0 WHERE id = ? AND from_gesture IS NULL'),
    toGesture: db.prepare('UPDATE crossword_sends SET to_gesture = ?, from_seen = 0 WHERE id = ? AND to_gesture IS NULL'),
    seenFrom: db.prepare('UPDATE crossword_sends SET from_seen = 1 WHERE from_user = ? AND from_seen = 0'),
    seenTo: db.prepare('UPDATE crossword_sends SET to_seen = 1 WHERE to_user = ? AND to_seen = 0'),
    remove: db.prepare('DELETE FROM crossword_sends WHERE id = ?'),
    removeUnfinished: db.prepare('DELETE FROM crossword_plays WHERE user_id = ? AND play = ? AND stars = 0'),
    play: db.prepare('SELECT state IS NOT NULL AS started FROM crossword_plays WHERE user_id = ? AND play = ?'),
    old: db.prepare('SELECT id, to_user AS toUser FROM crossword_sends WHERE COALESCE(finished_at, expires_at) < ?'),
    removePlay: db.prepare('DELETE FROM crossword_plays WHERE user_id = ? AND play = ?'),
  };
  let cleanedDay = null, lastId = 0;

  const { crosswordContent: content } = ctx.services;
  const users = () => ctx.services.users;
  const areFriends = (a, b) => ctx.services.presence.areFriends(a, b);
  const blocked = (user) => user?.onlinePermission === 'off';
  /** Un diario enviado se juega en su propia jugada, la del calendario. */
  const playOf = (send) => (parsePuzzleId(send.puzzle)?.kind === 'daily' ? send.puzzle : `s-${send.id}`);
  const expired = (send) => send.toResult === null && send.expiresAt <= ctx.now();
  const conflict = (reason, message) => errors.conflict(message, { reason });

  function assertOn() {
    if (!content.available) throw errors.notFound('Los crucigramas no están disponibles.');
    ctx.services.control.assertMode('crosswords');
  }
  /** Lanza si a este jugador no le dejan jugar con otros. */
  const assertAllowed = (user) => ctx.services.online.assertAllowed(user, 'room');

  function statusOf(send) {
    if (send.toResult !== null) return 'done';
    if (expired(send)) return 'expired';
    return sql.play.get(send.toUser, playOf(send))?.started ? 'started' : 'pending';
  }

  /** Lo que ve uno de los dos; null si ya no se le puede enseñar (dejaron de ser amigos sin terminarlo, o ese crucigrama ya no existe). */
  function view(send, userId) {
    const mine = send.fromUser === userId;
    const friend = users().getById(mine ? send.toUser : send.fromUser);
    const where = parsePuzzleId(send.puzzle), puzzle = content.get(send.puzzle), done = send.toResult !== null;
    if (!friend || !where) return null;
    const friends = areFriends(send.fromUser, send.toUser);
    if (!done && (!friends || !puzzle)) return null;
    return {
      id: send.id, play: playOf(send), puzzle: send.puzzle, map: puzzle?.map ?? where.map ?? null, kind: where.kind, n: where.n ?? null, day: where.day ?? null,
      rows: puzzle?.rows.map((row) => row.key.length) ?? [], status: statusOf(send), mine, friend: users().toPublic(friend),
      // lo que hizo quien lo envió no se enseña hasta terminarlo: así no presiona
      results: { from: mine || done ? parseJson(send.fromResult) : null, to: parseJson(send.toResult) },
      gestures: friends ? { from: send.fromGesture, to: send.toGesture } : { from: null, to: null },
      canGesture: done && friends && (mine ? send.fromGesture : send.toGesture) === null,
      news: !(mine ? send.fromSeen : send.toSeen), createdAt: toIso(send.createdAt), expiresAt: toIso(send.expiresAt),
    };
  }

  // ───────── topes ─────────

  function sentToday(userId) {
    const day = gameDay(ctx.now()), saved = users().getData(userId, SENT_KEY);
    return saved?.day === day ? saved : { day, n: 0, to: {} };
  }
  const leftToday = (userId) => Math.max(0, CROSSWORDS.sendsPerDay - sentToday(userId).n);

  /** Una vez al día, al mirar la lista: fuera lo caducado o terminado hace tiempo, con su jugada. */
  function cleanUp() {
    const day = gameDay(ctx.now());
    if (cleanedDay === day) return;
    cleanedDay = day;
    ctx.tx(() => {
      for (const { id, toUser } of sql.old.all(ctx.now() - KEEP_MS)) { sql.removePlay.run(toUser, `s-${id}`); sql.remove.run(id); }
    });
  }

  // ───────── lo que piden las rutas ─────────

  function list(user) {
    assertOn();
    cleanUp();
    if (blocked(user)) return { allowed: false, received: [], sent: [], leftToday: 0 };
    const views = (rows) => rows.map((send) => view(send, user.id)).filter(Boolean);
    return { allowed: true, received: views(sql.received.all(user.id)), sent: views(sql.sent.all(user.id)), leftToday: leftToday(user.id) };
  }

  /** Envía a `toId` lo que `user` terminó en su jugada `play` ('pirata-07', 'd-…' o 's-…': uno recibido se reenvía). */
  function send(user, play, toId) {
    assertOn();
    assertAllowed(user);
    const result = ctx.services.crosswords?.lastResult(user.id, play);
    const where = result && parsePuzzleId(result.puzzle);
    if (!where || where.kind === 'online' || !content.get(result.puzzle)) throw conflict('not_finished', 'Primero termínalo tú y luego se lo envías.');
    const friend = users().getById(toId);
    if (!friend || !areFriends(user.id, toId)) throw conflict('not_friends', 'Solo puedes enviárselo a tus amigos.');
    if (blocked(friend)) throw conflict('friend_unavailable', 'Ahora no se le puede enviar. Prueba con otro amigo.');
    const { puzzle, ...mark } = result;
    const row = ctx.tx(() => {
      const count = sentToday(user.id);
      if (count.n >= CROSSWORDS.sendsPerDay) throw errors.rateLimited(`Hoy ya has enviado ${CROSSWORDS.sendsPerDay}. ¡Mañana más!`, { reason: 'sends_day' });
      if ((count.to[toId] ?? 0) >= CROSSWORDS.sendsPerFriendPerDay) {
        throw errors.rateLimited(`Hoy ya le has enviado ${CROSSWORDS.sendsPerFriendPerDay}. Mañana le puedes enviar más.`, { reason: 'sends_friend' });
      }
      if (where.kind === 'daily' && ctx.services.crosswords.isDone(toId, puzzle)) throw conflict('already_played', `${friend.username} ya ha hecho ese crucigrama del día.`);
      const waiting = sql.open.all(toId, ctx.now()).filter((other) => areFriends(other.fromUser, toId));
      if (waiting.some((other) => other.fromUser === user.id && other.puzzle === puzzle)) throw conflict('already_sent', 'Ya se lo has enviado y aún no lo ha terminado.');
      if (waiting.length >= CROSSWORDS.sendsPending) throw conflict('inbox_full', `${friend.username} tiene muchos crucigramas esperando. Deja que haga alguno.`);
      const now = ctx.now();
      lastId = Math.max(lastId + 1, now - ID_FROM);
      while (sql.get.get(lastId)) lastId += 1;
      sql.insert.run({ id: lastId, from: user.id, to: toId, puzzle, day: count.day, result: JSON.stringify(mark), now, expires: now + CROSSWORDS.sendDays * DAY_MS });
      users().setData(user.id, SENT_KEY, { day: count.day, n: count.n + 1, to: { ...count.to, [toId]: (count.to[toId] ?? 0) + 1 } });
      ctx.services.events.emit('crossword_sent', user.id, { to: toId });
      return sql.get.get(lastId);
    });
    ctx.gateway.sendToUser(toId, { t: 'cw_send_new', id: row.id, from: users().toPublic(user) });
    return { send: view(row, user.id), leftToday: leftToday(user.id) };
  }

  /** El envío, si es de los suyos. */
  function own(user, id) {
    const row = sql.get.get(id);
    if (!row || (row.fromUser !== user.id && row.toUser !== user.id)) throw errors.notFound('Ese crucigrama ya no está.');
    return row;
  }

  /** Un gesto para el otro: uno por persona y envío, cuando ya se ven los dos resultados. */
  function gesture(user, id, i) {
    assertAllowed(user);
    const row = own(user, id), mine = row.fromUser === user.id, other = mine ? row.toUser : row.fromUser;
    if (row.toResult === null) throw conflict('not_finished', 'Espera a que lo termine.');
    if (!areFriends(user.id, other)) throw conflict('not_friends', 'Ya no sois amigos.');
    if (!(mine ? sql.fromGesture : sql.toGesture).run(i, id).changes) throw conflict('gesture_sent', 'Ya le has contestado.');
    ctx.gateway.sendToUser(other, { t: 'cw_send_gesture', id, from: users().toPublic(user), i });
    return { send: view(sql.get.get(id), user.id) };
  }

  function markSeen(user) {
    ctx.tx(() => { sql.seenFrom.run(user.id); sql.seenTo.run(user.id); });
    return { news: countNews(user.id) };
  }

  /** Quien lo recibe lo descarta: se borra, sin decírselo a nadie. */
  function discard(user, id) {
    const row = own(user, id);
    if (row.toUser !== user.id) throw errors.forbidden('Solo lo puede quitar quien lo ha recibido.');
    ctx.tx(() => {
      sql.removeUnfinished.run(user.id, `s-${id}`);
      sql.remove.run(id);
    });
    return { deleted: true };
  }

  // ───────── lo que pide services/crosswords.js ─────────

  /** El envío que se juega en 's-<id>': { id, puzzle, from }; null si no es suyo, ha caducado o ya no son amigos. */
  function forPlay(userId, id) {
    const row = sql.get.get(id);
    if (!row || row.toUser !== userId || expired(row) || !areFriends(row.fromUser, userId)) return null;
    if (row.toResult === null && blocked(users().getById(userId))) return null;
    const from = users().getById(row.fromUser);
    return from ? { id: row.id, puzzle: row.puzzle, from: users().toPublic(from) } : null;
  }

  /**
   * Ha terminado una jugada: contesta su envío (o todos los que le habían mandado de ese diario). Se llama DENTRO de la transacción
   * del final; los avisos salen después de confirmarla.
   * @returns {Array<{ id: number, from: object, result: object }>} con lo que hizo quien se lo envió
   */
  function onDone(userId, { play, puzzle, result }) {
    const sent = /^s-(\d+)$/.exec(play);
    const answered = (sent ? [sql.get.get(Number(sent[1]))] : sql.open.all(userId, ctx.now()).filter((row) => row.puzzle === puzzle && parsePuzzleId(puzzle)?.kind === 'daily'))
      .filter((row) => row && row.toUser === userId && row.toResult === null && !expired(row) && areFriends(row.fromUser, userId));
    const out = [];
    for (const row of answered) {
      sql.done.run(JSON.stringify(result), ctx.now(), row.id);
      ctx.services.activity.incrCounter(row.fromUser, 'cw:sent_done');
      ctx.services.crosswordHelps?.grant(userId, 'sent', row.id);
      const lot = ctx.services.crosswordHelps?.grant(row.fromUser, 'sent', row.id) ?? null;
      setImmediate(() => tellDone(row, lot));
      out.push({ id: row.id, from: users().toPublic(users().getById(row.fromUser)), result: parseJson(row.fromResult) });
    }
    return out;
  }
  /** Ya fuera de la transacción. Si se deshizo, no hay nada que contar. */
  function tellDone({ id, fromUser, toUser }, lot) {
    try {
      const user = users().getById(toUser);
      if (user && sql.get.get(id)?.toResult) ctx.gateway.sendToUser(fromUser, { t: 'cw_send_done', id, from: users().toPublic(user), helps: lot });
    } catch (err) {
      ctx.log.warn(`crucigramas: no se ha podido avisar de que han terminado un envío: ${err.message}`);
    }
  }

  /** Lo que le espera: crucigramas de amigos por jugar, y resultados o gestos que aún no ha visto. */
  function countNews(userId) {
    if (blocked(users().getById(userId))) return 0;
    const now = ctx.now();
    const toPlay = sql.open.all(userId, now).filter((row) => content.get(row.puzzle) && areFriends(row.fromUser, userId)).length;
    const unseen = [...sql.received.all(userId).filter((row) => !row.toSeen), ...sql.sent.all(userId).filter((row) => !row.fromSeen)].filter((row) => row.toResult !== null).length;
    return toPlay + unseen;
  }

  return { list, send, gesture, markSeen, discard, forPlay, onDone, countNews, gestures: SEND_GESTURES.length };
}

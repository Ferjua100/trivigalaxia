// Enviar un crucigrama a un amigo (docs/CRUCIGRAMAS.md §6.7): lo que uno ya ha terminado, para que el otro lo juegue y se vean los
// dos resultados. Aquí están la bandeja, los topes y los gestos; jugarlo es cosa de services/crosswords.js, que pregunta con
// forPlay() y avisa con onDone(). Los mensajes secretos (§12, services/crosswordMessages.js) son un envío más: su `puzzle` es
// 'm-<id>' y pasan por aquí para que compartan bandeja, topes y gestos.
import { CROSSWORDS, SEND_GESTURES, allowsSending, parsePuzzleId } from '../../shared/crosswords.js';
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
    s.to_gesture AS toGesture, s.from_seen AS fromSeen, s.to_seen AS toSeen, s.created_at AS createdAt, s.expires_at AS expiresAt, s.to_hidden AS toHidden, s.gesture_held AS gestureHeld`;
  const sql = {
    get: db.prepare(`SELECT ${COLUMNS} FROM crossword_sends s WHERE s.id = ?`),
    openDaily: db.prepare(`SELECT ${COLUMNS} FROM crossword_sends s WHERE s.to_user = ? AND s.puzzle = ? AND s.to_result IS NULL AND s.expires_at > ?`),
    received: db.prepare(`SELECT ${COLUMNS} FROM crossword_sends s WHERE s.to_user = ? AND s.to_hidden = 0 ORDER BY s.created_at DESC, s.id DESC LIMIT ${LIST_MAX}`),
    sent: db.prepare(`SELECT ${COLUMNS} FROM crossword_sends s WHERE s.from_user = ? ORDER BY s.created_at DESC, s.id DESC LIMIT ${LIST_MAX}`),
    open: db.prepare(`SELECT ${COLUMNS} FROM crossword_sends s WHERE s.to_user = ? AND s.to_result IS NULL AND s.to_hidden = 0 AND s.expires_at > ?`),
    // Lo que `from` cree que `to` tiene sin terminar: lo que le llegó y lo que no, que para quien lo mandó es igual.
    openFrom: db.prepare(`SELECT ${COLUMNS} FROM crossword_sends s WHERE s.to_user = @to AND s.from_user = @from AND s.to_result IS NULL AND s.expires_at > @now`),
    insert: db.prepare(`INSERT INTO crossword_sends (id, from_user, to_user, puzzle, day, from_result, created_at, expires_at)
      VALUES (@id, @from, @to, @puzzle, @day, @result, @now, @expires)`),
    done: db.prepare('UPDATE crossword_sends SET to_result = @result, finished_at = @now, from_seen = @quiet, to_seen = 1 WHERE id = @id AND to_result IS NULL'),
    fromGesture: db.prepare('UPDATE crossword_sends SET from_gesture = @i, to_seen = CASE WHEN @quiet THEN to_seen ELSE 0 END WHERE id = @id AND from_gesture IS NULL'),
    toGesture: db.prepare('UPDATE crossword_sends SET to_gesture = @i, from_seen = CASE WHEN @quiet THEN from_seen ELSE 0 END WHERE id = @id AND to_gesture IS NULL'),
    seenFrom: db.prepare('UPDATE crossword_sends SET from_seen = 1 WHERE from_user = ? AND from_seen = 0'),
    seenTo: db.prepare('UPDATE crossword_sends SET to_seen = 1 WHERE to_user = ? AND to_seen = 0'),
    remove: db.prepare('DELETE FROM crossword_sends WHERE id = ?'),
    hide: db.prepare('UPDATE crossword_sends SET to_hidden = 1 WHERE id = ?'),
    holdGesture: db.prepare('UPDATE crossword_sends SET gesture_held = gesture_held | ? WHERE id = ?'),
    removeFinished: db.prepare('DELETE FROM crossword_plays WHERE user_id = ? AND play = ? AND state IS NULL'),
    removeUnfinished: db.prepare('DELETE FROM crossword_plays WHERE user_id = ? AND play = ? AND stars = 0'),
    play: db.prepare('SELECT state IS NOT NULL AS started FROM crossword_plays WHERE user_id = ? AND play = ?'),
    old: db.prepare('SELECT id, to_user AS toUser FROM crossword_sends WHERE COALESCE(finished_at, expires_at) < ?'),
  };
  let cleanedDay = null, lastId = 0;

  const { crosswordContent: content } = ctx.services;
  const users = () => ctx.services.users;
  const areFriends = (a, b) => ctx.services.presence.areFriends(a, b);
  const blocked = (user) => user?.onlinePermission === 'off';
  /** ¿`to` se ha quejado de `from`? Entonces no le llega nada suyo, y `from` lo ve todo como siempre (docs/CRUCIGRAMAS.md §12.1). */
  const quiet = (from, to) => Boolean(ctx.services.crosswordMessages?.isQuiet(from, to));
  /** Un diario enviado se juega en su propia jugada, la del calendario. */
  const playOf = (send) => (parsePuzzleId(send.puzzle)?.kind === 'daily' ? send.puzzle : `s-${send.id}`);
  const expired = (send) => send.toResult === null && send.expiresAt <= ctx.now();
  const conflict = (reason, message) => errors.conflict(message, { reason });
  /** El id de su mensaje secreto; null si es un crucigrama ya hecho. */
  const messageOf = (send) => { const where = parsePuzzleId(send.puzzle); return where?.kind === 'message' ? where.id : null; };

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

  /** Lo que ve uno de los dos; null si ya no se le puede enseñar (dejaron de ser amigos sin terminarlo, o ese crucigrama ya no existe). El texto
   * de un mensaje, a quien lo recibe, solo cuando lo ha resuelto. */
  function view(send, userId) {
    const mine = send.fromUser === userId;
    const friend = users().getById(mine ? send.toUser : send.fromUser);
    const where = parsePuzzleId(send.puzzle), puzzle = content.get(send.puzzle), done = send.toResult !== null;
    if (!friend || !where) return null;
    const friends = areFriends(send.fromUser, send.toUser);
    if (!done && (!friends || !puzzle)) return null;
    return {
      id: send.id, play: playOf(send), puzzle: send.puzzle, map: puzzle?.map ?? where.map ?? null, kind: where.kind, n: where.n ?? null, day: where.day ?? null,
      // la miniatura de la postal: el largo de cada fila y por qué casilla la cruza la columna secreta
      rows: puzzle?.rows.map((row) => row.key.length) ?? [], at: puzzle?.rows.map((row) => row.at) ?? [], status: statusOf(send), mine, friend: users().toPublic(friend),
      // lo que hizo quien lo envió no se enseña hasta terminarlo: así no presiona
      results: { from: mine || done ? parseJson(send.fromResult) : null, to: parseJson(send.toResult) },
      message: where.kind === 'message' ? { text: mine || done ? puzzle?.secret.w ?? null : null } : null,
      gestures: friends ? { from: mine || !(send.gestureHeld & 1) ? send.fromGesture : null, to: !mine || !(send.gestureHeld & 2) ? send.toGesture : null } : { from: null, to: null },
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

  /**
   * Una vez al día, al mirar la lista: fuera lo caducado o terminado hace tiempo, con su jugada si no la acabó. Una acabada se queda:
   * es lo que dice que ese crucigrama ya lo ha hecho.
   */
  function cleanUp() {
    const day = gameDay(ctx.now());
    if (cleanedDay === day) return;
    cleanedDay = day;
    ctx.tx(() => {
      for (const { id, toUser } of sql.old.all(ctx.now() - KEEP_MS)) { sql.removeUnfinished.run(toUser, `s-${id}`); sql.remove.run(id); }
    });
  }

  // ───────── lo que piden las rutas ─────────

  function list(user) {
    assertOn();
    cleanUp();
    if (blocked(user)) return { allowed: false, received: [], sent: [], leftToday: 0, quiet: [] };
    const views = (rows) => rows.map((send) => view(send, user.id)).filter(Boolean);
    return { allowed: true, received: views(sql.received.all(user.id)), sent: views(sql.sent.all(user.id)), leftToday: leftToday(user.id), quiet: ctx.services.crosswordMessages?.quietList(user.id) ?? [] };
  }

  /** Lanza si `user` no puede enviarle nada a `friend` (User o null): apagado, sin permiso, o no son amigos. */
  function assertReach(user, friend) {
    assertOn();
    assertAllowed(user);
    if (!friend || !areFriends(user.id, friend.id)) throw conflict('not_friends', 'Solo puedes enviárselo a tus amigos.');
    if (blocked(friend)) throw conflict('friend_unavailable', 'Ahora no se le puede enviar. Prueba con otro amigo.');
  }
  /** Lo que tiene por hacer `userId`, contado como lo ve `fromId`: lo suyo cuenta aunque no le haya llegado. Si no, los avisos de «ya se lo has enviado» y «tiene muchos» le dirían que hay una queja. */
  const waitingFor = (userId, fromId) => [...sql.open.all(userId, ctx.now()).filter((other) => other.fromUser !== fromId && areFriends(other.fromUser, userId)), ...sql.openFrom.all({ to: userId, from: fromId, now: ctx.now() })];
  const leftForFriend = (userId, friendId) => Math.max(0, CROSSWORDS.sendsPerFriendPerDay - (sentToday(userId).to[friendId] ?? 0));
  /** Lanza si hoy ya no caben más, suyos o en la bandeja de su amigo. */
  function assertRoom(user, friend) {
    if (!leftToday(user.id)) throw errors.rateLimited(`Hoy ya has enviado ${CROSSWORDS.sendsPerDay}. ¡Mañana más!`, { reason: 'sends_day' });
    if (!leftForFriend(user.id, friend.id)) throw errors.rateLimited(`Hoy ya le has enviado ${CROSSWORDS.sendsPerFriendPerDay}. Mañana le puedes enviar más.`, { reason: 'sends_friend' });
    if (waitingFor(friend.id, user.id).length >= CROSSWORDS.sendsPending) throw conflict('inbox_full', `${friend.username} tiene muchos crucigramas esperando. Deja que haga alguno.`);
  }

  /**
   * Guarda el envío y lo cuenta en los topes del día. Va dentro de una transacción. @returns la fila
   * `mark`: lo que hizo quien lo envía · `hidden`: a su amigo no le llega; quien lo envía lo ve como todos los demás
   */
  function place(user, friend, { puzzle, mark, hidden = false }) {
    assertRoom(user, friend);
    const count = sentToday(user.id), now = ctx.now();
    lastId = Math.max(lastId + 1, now - ID_FROM);
    while (sql.get.get(lastId)) lastId += 1;
    sql.insert.run({ id: lastId, from: user.id, to: friend.id, puzzle, day: count.day, result: JSON.stringify(mark), now, expires: now + CROSSWORDS.sendDays * DAY_MS });
    if (hidden) sql.hide.run(lastId);
    users().setData(user.id, SENT_KEY, { day: count.day, n: count.n + 1, to: { ...count.to, [friend.id]: (count.to[friend.id] ?? 0) + 1 } });
    ctx.services.events.emit('crossword_sent', user.id, { to: friend.id });
    return sql.get.get(lastId);
  }
  /** Ya guardado: avisa a quien lo recibe y devuelve lo que ve quien lo ha enviado. */
  function announce(user, row) {
    if (!row.toHidden) ctx.gateway.sendToUser(row.toUser, { t: 'cw_send_new', id: row.id, from: users().toPublic(user), ...(messageOf(row) && { kind: 'message' }) });
    return { send: view(row, user.id), leftToday: leftToday(user.id) };
  }

  /** Envía a `toId` lo que `user` terminó en su jugada `play` ('pirata-07', 'd-…' o 's-…': uno recibido se reenvía, menos un mensaje). */
  function send(user, play, toId) {
    assertOn();
    assertAllowed(user);
    const asked = parsePuzzleId(play)?.kind;
    if (asked === 'giant' || asked === 'expert') throw conflict('not_sendable', `${asked === 'giant' ? 'Los gigantes' : 'Los de experto'} no se pueden enviar. Prueba con otro crucigrama.`);
    const result = ctx.services.crosswords?.lastResult(user.id, play);
    const where = result && parsePuzzleId(result.puzzle);
    if (where?.kind === 'message') throw conflict('not_forwardable', 'Un mensaje secreto es solo para ti. Si quieres, escribe uno nuevo.');
    if (!where || !allowsSending(where.kind) || !content.get(result.puzzle)) throw conflict('not_finished', 'Primero termínalo tú y luego se lo envías.');
    const friend = users().getById(toId);
    assertReach(user, friend);
    const { puzzle, ...mark } = result;
    const row = ctx.tx(() => {
      if (where.kind === 'daily' && ctx.services.crosswords.isDone(toId, puzzle)) throw conflict('already_played', `${friend.username} ya ha hecho ese crucigrama del día.`);
      if (waitingFor(toId, user.id).some((other) => other.fromUser === user.id && other.puzzle === puzzle)) throw conflict('already_sent', 'Ya se lo has enviado y aún no lo ha terminado.');
      return place(user, friend, { puzzle, mark, hidden: quiet(user.id, toId) });
    });
    return announce(user, row);
  }

  /** El envío, si es de los suyos. */
  function own(user, id) {
    const row = sql.get.get(id);
    if (!row || (row.fromUser !== user.id && (row.toUser !== user.id || row.toHidden))) throw errors.notFound('Ese crucigrama ya no está.');
    return row;
  }

  /** Un gesto para el otro: uno por persona y envío, cuando ya se ven los dos resultados. */
  function gesture(user, id, i) {
    assertAllowed(user);
    const row = own(user, id), mine = row.fromUser === user.id, other = mine ? row.toUser : row.fromUser;
    if (row.toResult === null) throw conflict('not_finished', 'Espera a que lo termine.');
    if (!areFriends(user.id, other)) throw conflict('not_friends', 'Ya no sois amigos.');
    const held = quiet(user.id, other) || (mine && Boolean(row.toHidden));
    if (!(mine ? sql.fromGesture : sql.toGesture).run({ i, id, quiet: held ? 1 : 0 }).changes) throw conflict('gesture_sent', 'Ya le has contestado.');
    if (held) sql.holdGesture.run(mine ? 1 : 2, id); else ctx.gateway.sendToUser(other, { t: 'cw_send_gesture', id, from: users().toPublic(user), i });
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
    if (!row || row.toUser !== userId || row.toHidden || expired(row) || !areFriends(row.fromUser, userId)) return null;
    if (row.toResult === null && blocked(users().getById(userId))) return null;
    const from = users().getById(row.fromUser);
    return from ? { id: row.id, puzzle: row.puzzle, from: users().toPublic(from) } : null;
  }

  /**
   * Ha terminado una jugada: contesta su envío (o todos los que le habían mandado de ese diario). Se llama DENTRO de la transacción
   * del final; los avisos salen después de confirmarla.
   * @param {{ play: string, puzzle: string, result: object, first?: boolean }} o first: no lo había terminado nunca, por ninguna vía
   * @returns {Array<{ id: number, from: object, result: object }>} con lo que hizo quien se lo envió
   */
  function onDone(userId, { play, puzzle, result, first = true }) {
    const sent = /^s-(\d+)$/.exec(play), daily = !sent && parsePuzzleId(puzzle)?.kind === 'daily';
    const answered = (sent ? [sql.get.get(Number(sent[1]))] : daily ? sql.openDaily.all(userId, puzzle, ctx.now()) : [])
      .filter((row) => row && row.toUser === userId && row.toResult === null && !expired(row) && areFriends(row.fromUser, userId));
    const out = [];
    for (const row of answered) {
      // Si quien lo mandó se ha quejado de quien lo termina, el resultado se queda en su lista, sin aviso ni novedad con su nombre.
      const silent = quiet(userId, row.fromUser);
      sql.done.run({ result: JSON.stringify(result), now: ctx.now(), quiet: silent ? 1 : 0, id: row.id });
      if (messageOf(row)) ctx.services.crosswordMessages?.markSolved(messageOf(row));
      if (first) ctx.services.activity.incrCounter(row.fromUser, 'cw:sent_done');   // uno que su amigo ya había hecho no cuenta otra vez
      ctx.services.emotes?.earned(row.fromUser, 'crossword_sent');
      if (!row.toHidden) ctx.services.crosswordHelps?.grant(userId, 'sent', row.id);
      const lot = ctx.services.crosswordHelps?.grant(row.fromUser, 'sent', row.id) ?? null;
      if (!silent) setImmediate(() => tellDone(row, lot));
      // El del día que no le llegó también lo ha hecho, por su cuenta: quien lo mandó lo ve terminado, como siempre, y aquí no se le nombra.
      if (!row.toHidden) out.push({ id: row.id, from: users().toPublic(users().getById(row.fromUser)), result: parseJson(row.fromResult) });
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

  // ───────── lo que pide services/crosswordMessages.js ─────────

  /** Un mensaje que `user` ha recibido, con su `messageId`; también si ya lo había quitado con una queja. */
  function receivedMessage(user, id) {
    const row = sql.get.get(id), messageId = row && messageOf(row);
    if (!messageId || row.toUser !== user.id) throw errors.notFound('Ese crucigrama ya no está.');
    return { ...row, messageId };
  }
  const canReport = (userId, id) => { const row = sql.get.get(id); return Boolean(row && row.toUser === userId && !row.toHidden && messageOf(row)); };
  /**
   * Lo quita de la vista de quien lo recibió. `row`: su `id` y su `toUser`. La fila se queda: quien lo mandó tiene que seguir viendo lo mismo que antes. La jugada
   * terminada se borra, que lleva el texto; una a medias no, porque quien lo mandó lo vería volver a «sin empezar».
   */
  function hide(row) {
    sql.hide.run(row.id);
    sql.removeFinished.run(row.toUser, `s-${row.id}`);
  }
  /** Una queja se lleva todo lo de `from` que `to` no haya terminado, también los crucigramas ya hechos. */
  const hideWaiting = (from, to) => { for (const row of sql.openFrom.all({ from, to, now: ctx.now() })) if (!row.toHidden) hide(row); };
  const viewOf = (user, id) => view(own(user, id), user.id);

  return {
    list, send, gesture, markSeen, discard, forPlay, onDone, countNews, gestures: SEND_GESTURES.length,
    assertOn, assertReach, assertRoom, place, announce, leftToday, leftForFriend, receivedMessage, canReport, hide, hideWaiting, viewOf,
  };
}

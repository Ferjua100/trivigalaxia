// Mensajes secretos (docs/CRUCIGRAMAS.md §12): un alumno elige a un amigo, escribe un mensaje corto (o toca uno preparado) y aquí se
// monta un crucigrama con él en la columna dorada. Una vez enviado es un envío más: la bandeja, los topes y los gestos son de
// services/crosswordSends.js, y jugarlo, de services/crosswords.js, que lo abre con puzzle().
//
// Es texto entre menores, el registro está abierto a cualquiera y el filtro deja pasar más de la mitad de lo que hace daño sin
// palabras feas. Por eso con SUS PALABRAS solo se escriben dos alumnos que están ahora en una misma clase, son amigos, y con el
// interruptor del profe encendido (nace apagado). Todo se comprueba aquí al montar y otra vez al enviar; el cliente no decide nada.
// La lectura del profe está en services/messageReviews.js.
//
// OJO: el texto y la solución no salen de aquí hacia quien lo recibe antes de que lo resuelva: ni en la bandeja, ni en los avisos, ni
// en el registro del servidor. Y quien lo manda no se entera nunca de una queja: no añadas nada que se la deje adivinar.
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { clueLevel } from '../../shared/crosswords.js';
import { readBanks } from '../../tools/crosswords/bank.mjs';
import { parseJson } from '../db/index.js';
import { boardView, newBoard } from '../lib/crosswordBoard.js';
import { toIso } from '../lib/dates.js';
import { AppError, errors } from '../lib/errors.js';
import { MESSAGE_LIMITS, MESSAGE_REASONS, checkMessage, helpMessage } from '../lib/messageFilter.js';
import { EXTRA_BANK, buildMessage, messagePhrase, messageRows, messageWords, openMessage, prepareMessageBanks, withTexts } from '../lib/messagePuzzle.js';

const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY_MS = 24 * HOUR;
/** Los números de los mensajes. `keepDays`: lo enviado y lo parado; si cambia, cambia también la página de privacidad. */
export const MESSAGE_RULES = Object.freeze({ keepDays: 60, draftMs: 30 * MINUTE, strikes: 5, strikesMs: HOUR, pauseMs: 15 * MINUTE, helpPerDay: 20 });
const PURGE_EVERY_MS = 6 * HOUR;
/** user_kv de quien escribe: { strikes: [ms], pausedUntil: ms|null }. */
const STRIKES_KEY = 'cw:messages';
const NOTE = 'Tu profe puede leer los mensajes.';

const conflict = (reason, message) => errors.conflict(message, { reason });
/** Para comparar con los preparados: sin tildes, signos ni mayúsculas, y con la Ñ como N, que muchos teclados no la tienen a mano. */
const sameText = (text) => messageWords(text).join(' ').replaceAll('Ñ', 'N');

/** @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, log: any, config: any, registry: any, gateway: any, services: any }} ctx */
export default function createCrosswordMessagesService(ctx) {
  const { db } = ctx;
  const { crosswordContent: content, control } = ctx.services;
  const sql = {
    insert: db.prepare(`INSERT INTO crossword_messages (from_user, to_user, status, own, text, reason, level, map, board, phrase, held, created_at)
      VALUES (@from, @to, @status, @own, @text, @reason, @level, @map, @board, @phrase, @held, @now)`),
    setSend: db.prepare('UPDATE crossword_messages SET send_id = ? WHERE id = ?'),
    board: db.prepare('SELECT map, board, phrase FROM crossword_messages WHERE id = ? AND board IS NOT NULL'),
    previous: db.prepare("SELECT text FROM crossword_messages WHERE from_user = ? AND to_user = ? AND status = 'sent' AND own = 1 ORDER BY id DESC LIMIT 3").pluck(),
    boardsOf: db.prepare("SELECT board FROM crossword_messages WHERE to_user = ? AND status = 'sent' ORDER BY id DESC LIMIT 3").pluck(),
    solved: db.prepare('UPDATE crossword_messages SET solved_at = ? WHERE id = ? AND solved_at IS NULL'),
    report: db.prepare('UPDATE crossword_messages SET reported_at = ?, reviewed_at = NULL WHERE id = ? AND reported_at IS NULL'),
    // Una queja que aún no han visto en todas las clases que la tienen (o que no la tiene ninguna).
    openReport: db.prepare(`SELECT 1 FROM crossword_messages m WHERE m.from_user = ? AND m.to_user = ? AND m.reported_at IS NOT NULL AND m.reviewed_at IS NULL
      AND (EXISTS (SELECT 1 FROM crossword_message_groups l WHERE l.message_id = m.id AND l.reviewed_at IS NULL)
        OR NOT EXISTS (SELECT 1 FROM crossword_message_groups l WHERE l.message_id = m.id)) LIMIT 1`),
    waiting: db.prepare(`SELECT id AS messageId, send_id AS id, to_user AS toUser FROM crossword_messages
      WHERE from_user = @from AND to_user = COALESCE(@to, to_user) AND own >= @own AND status = 'sent' AND solved_at IS NULL AND held IS NULL AND reported_at IS NULL`),
    hold: db.prepare('UPDATE crossword_messages SET held = ? WHERE id = ?'),
    helpToday: db.prepare("SELECT COUNT(*) FROM crossword_messages WHERE from_user = ? AND reason = 'help' AND created_at > ?").pluck(),
    purge: db.prepare('DELETE FROM crossword_messages WHERE created_at < ?'),
    // Clases de @a, y si @b está también ahora mismo. Las de una cuenta que ha dejado de ser de profe no cuentan.
    groupsOf: db.prepare(`SELECT g.id AS groupId, EXISTS (SELECT 1 FROM class_group_members b WHERE b.group_id = a.group_id AND b.user_id = @b) AS both
      FROM class_group_members a JOIN class_groups g ON g.id = a.group_id JOIN users t ON t.id = g.teacher_id AND t.is_teacher = 1 WHERE a.user_id = @a`),
    link: db.prepare('INSERT OR IGNORE INTO crossword_message_groups (group_id, message_id, both) VALUES (?, ?, ?)'),
    teachersOf: db.prepare(`SELECT g.id AS groupId, g.teacher_id AS teacherId FROM crossword_message_groups l JOIN class_groups g ON g.id = l.group_id WHERE l.message_id = ?`),
    // Sin mirar si sigue en la clase: si no, bastaría con salirse para volver a escribir.
    stopped: db.prepare(`SELECT 1 FROM crossword_message_stops s JOIN class_groups g ON g.id = s.group_id JOIN users t ON t.id = g.teacher_id AND t.is_teacher = 1 WHERE s.user_id = ? LIMIT 1`),
  };

  /** La vista previa de cada jugador, una como mucho. En memoria: lo que no se envía no se guarda. */
  const drafts = new Map();
  const proposals = loadProposals();
  const byText = new Map((proposals?.grupos ?? []).flatMap((group) => group.mensajes.map((text) => [sameText(text), text])));
  const prepared = proposals && loadBanks();

  function loadProposals() {
    const file = join(ctx.config.CONTENT_DIR, 'crosswords', 'mensajes.json');
    if (!content?.available || !existsSync(file)) return null;
    try {
      return JSON.parse(readFileSync(file, 'utf8'));
    } catch (err) {
      ctx.log.warn(`mensajes secretos: no se han podido leer los preparados (${err.message}). El juego sigue sin mensajes.`);
      return null;
    }
  }
  function loadBanks() {
    const dir = join(ctx.config.CONTENT_DIR, 'crosswords'), { banks } = readBanks(dir), extra = join(dir, `${EXTRA_BANK}.json`);
    if (existsSync(extra)) banks[EXTRA_BANK] = JSON.parse(readFileSync(extra, 'utf8'));
    else ctx.log.warn('mensajes secretos: falta el banco extra; los que llevan K, W o X pueden no salir.');
    return prepareMessageBanks(banks);
  }

  const users = () => ctx.services.users;
  const sends = () => ctx.services.crosswordSends;

  function assertReady() {
    if (!prepared) throw errors.notFound('Los mensajes secretos no están disponibles.');
  }

  // ───────────────────────── quién puede ─────────────────────────

  /** Clases de `a`: [{ groupId, both }]. `both`: está también `b`. */
  const groupsOf = (a, b) => sql.groupsOf.all({ a, b });
  /** Clases en las que están los dos. */
  const sharedGroups = (a, b) => groupsOf(a, b).filter((group) => group.both);
  const isStopped = (userId) => Boolean(sql.stopped.get(userId));
  function pausedUntil(userId) {
    const until = users().getData(userId, STRIKES_KEY)?.pausedUntil ?? null;
    return until > ctx.now() ? until : null;
  }

  /**
   * Por qué `user` no puede escribir a `friend` con sus palabras; null si puede. 'friend': no comparten clase, o uno es profe.
   * Una queja NO se mira aquí: sabe que comparten clase, así que cualquier diferencia le diría quién se ha quejado. Lo que escriba
   * a esa persona sale como siempre, pero no le llega (send).
   * @returns {null|'off'|'friend'|'paused'}
   */
  function ownBlock(user, friend) {
    if (!control.isMessagesOn()) return 'off';
    if (user.isTeacher || friend.isTeacher || !sharedGroups(user.id, friend.id).length) return 'friend';
    return pausedUntil(user.id) ? 'paused' : null;
  }
  function assertOwn(user, friend) {
    const why = ownBlock(user, friend);
    if (why === 'off') throw conflict('own_off', 'Ahora no se puede escribir con tus palabras. Elige un mensaje preparado.');
    if (why === 'friend') throw conflict('own_friend', 'A esta persona solo le puedes mandar mensajes preparados.');
    if (why === 'paused') throw pauseError(pausedUntil(user.id));
  }
  function pauseError(until) {
    const seconds = Math.max(1, Math.ceil((until - ctx.now()) / 1000)), minutes = Math.ceil(seconds / 60);
    return errors.rateLimited(`Vamos a parar un poco. Podrás escribir con tus palabras dentro de ${minutes === 1 ? '1 minuto' : `${minutes} minutos`}.`,
      { reason: 'paused', pausedUntil: toIso(until), retryAfterSeconds: seconds });
  }
  function assertNotStopped(user) {
    if (isStopped(user.id)) throw errors.locked('Tu profe ha parado tus mensajes por ahora. Habla con tu profe.', { reason: 'messages_stopped' });
  }

  // ───────────────────────── el filtro y lo que queda parado ─────────────────────────

  /** Avisa a los profes que pueden ver ese mensaje. Sin nombres ni texto: eso lo piden al abrir la clase. */
  function alertTeachers(messageId, kind, urgent) {
    for (const { groupId, teacherId } of sql.teachersOf.all(messageId)) ctx.gateway.sendToUser(teacherId, { t: 'cw_message_alert', groupId, kind, urgent });
  }

  /** Guarda un mensaje y lo une a esas clases ([{ groupId, both }]): sus profes, y nadie más, podrán leerlo. */
  function insert(row, groups) {
    const id = Number(sql.insert.run({ reason: null, level: null, map: null, board: null, phrase: null, held: null, now: ctx.now(), ...row }).lastInsertRowid);
    for (const { groupId, both } of groups) sql.link.run(groupId, id, both);
    return id;
  }
  const typedText = (text) => text.replace(/\s+/g, ' ').trim().slice(0, MESSAGE_LIMITS.maxInput);

  /**
   * Parece que pide ayuda: no se envía, y lo ve su profe. Se mira antes que ningún permiso: si acaban de apagar los mensajes o está en
   * pausa, sigue siendo igual de importante. Lo ven los profes de quien lo escribe, aunque su amigo no sea de esa clase (entonces no
   * saben a quién se lo escribía). Solo se promete que lo verá su profe si es verdad.
   */
  function askingForHelp(user, friend, text, level) {
    const groups = user.isTeacher || !friend || friend.id === user.id ? [] : groupsOf(user.id, friend.id);
    const toTeacher = groups.length > 0 && sql.helpToday.get(user.id, ctx.now() - DAY_MS) < MESSAGE_RULES.helpPerDay;
    if (toTeacher) {
      const id = ctx.tx(() => insert({ from: user.id, to: friend.id, status: 'stopped', own: 1, text: typedText(text), reason: 'help', level }, groups));
      alertTeachers(id, 'help', level === 'alta');
    }
    return new AppError('message_help', helpMessage(toTeacher, level), 400, { toTeacher });
  }

  /** Lo para el filtro: queda para el profe y cuenta para la pausa. Devuelve el error que ve el niño, que no dice qué ha saltado. */
  function stopMessage(user, friend, text, { reason, message }) {
    const now = ctx.now();
    const until = ctx.tx(() => {
      insert({ from: user.id, to: friend.id, status: 'stopped', own: 1, text: typedText(text), reason }, sharedGroups(user.id, friend.id));
      const recent = (users().getData(user.id, STRIKES_KEY)?.strikes ?? []).filter((at) => at > now - MESSAGE_RULES.strikesMs);
      const strikes = [...recent, now], paused = strikes.length >= MESSAGE_RULES.strikes ? now + MESSAGE_RULES.pauseMs : null;
      users().setData(user.id, STRIKES_KEY, { strikes: paused ? [] : strikes, pausedUntil: paused });
      return paused;
    });
    return new AppError('message_stopped', message, 400, { pausedUntil: toIso(until) });
  }

  const formatError = (reason, message) => new AppError('message_format', message, 400, { reason, field: 'text' });
  const previousOf = (from, to) => sql.previous.all(from, to).reverse();

  /** Lo escrito con sus palabras, con permisos y filtro. Lanza, o devuelve el texto limpio. `result`: lo que ha dicho checkMessage. */
  function assertOwnText(user, friend, text, result) {
    assertOwn(user, friend);
    if (result.ok) return result.text;
    throw MESSAGE_REASONS.format.includes(result.reason) ? formatError(result.reason, result.message) : stopMessage(user, friend, text, result);
  }

  // ───────────────────────── escribir ─────────────────────────

  /** GET /api/crosswords/messages: lo que necesita la pantalla de escribir. */
  function options(user) {
    assertReady();
    sends().assertOn();
    const allowed = user.onlinePermission !== 'off', stopped = isStopped(user.id), leftToday = allowed ? sends().leftToday(user.id) : 0;
    const friends = !allowed ? [] : ctx.services.presence.friendIds(user.id).map((id) => users().getById(id)).filter((friend) => friend && friend.onlinePermission !== 'off');
    return {
      allowed, canSend: allowed && !stopped && leftToday > 0, stopped, leftToday, pausedUntil: toIso(pausedUntil(user.id)),
      limits: { letters: MESSAGE_LIMITS.maxLetters, words: MESSAGE_LIMITS.maxWords, wordLetters: MESSAGE_LIMITS.maxWordLetters, minLetters: MESSAGE_LIMITS.minLetters },
      note: NOTE, maps: ctx.services.crosswords.openMaps(user.id),
      groups: proposals.grupos.map(({ id, nombre, mensajes }) => ({ id, name: nombre, messages: mensajes })),
      friends: friends.map((friend) => {
        const why = ownBlock(user, friend);
        return { friend: users().toPublic(friend), own: why === null, why, leftToday: Math.min(leftToday, sends().leftForFriend(user.id, friend.id)) };
      }).sort((a, b) => a.friend.username.localeCompare(b.friend.username, 'es')),
    };
  }

  function assertMap(user, map) {
    if (!ctx.services.crosswords.openMaps(user.id).includes(map)) throw errors.locked('Ese fondo todavía no lo tienes abierto.', { reason: 'map' });
    return map;
  }

  const imageOf = (ref) => { const { image } = ctx.services.images.fields({ img: ref, alt: 'Dibujo de la pista' }); return image?.src ? image : null; };
  /** El tablero entero y resuelto, con las pistas que leerá su amigo. Solo para quien lo ha escrito. */
  function solvedView(puzzle, friend) {
    const board = { ...newBoard(puzzle), rows: puzzle.rows.map((row) => ({ cells: row.key, by: 'me', tries: 0, removed: null })), secret: { known: true, by: null, hidden: 0, tries: 0 } };
    return boardView(puzzle, board, { clues: clueLevel(friend.grade, friend.settings.crosswordClues), image: imageOf });
  }

  /** POST /api/crosswords/messages/preview: comprueba, monta uno y lo guarda para enviarlo. Pedirlo otra vez cambia las palabras. */
  function preview(user, { to, text, map }) {
    assertReady();
    const friend = users().getById(to), proposal = byText.get(sameText(text)) ?? null;
    const result = proposal ? null : checkMessage(text, { previous: friend ? previousOf(user.id, friend.id) : [] });
    if (result?.reason === 'help') throw askingForHelp(user, friend, text, result.level);
    sends().assertReach(user, friend);
    assertNotStopped(user);
    const message = proposal ? proposal.toLocaleUpperCase('es') : assertOwnText(user, friend, text, result);
    sends().assertRoom(user, friend);

    const before = drafts.get(user.id);
    const open = ctx.services.crosswords.openMaps(user.id);
    const background = map ? assertMap(user, map) : open.includes(before?.map) ? before.map : open[0];
    // se evitan las palabras de los últimos que ha recibido y las de la vista previa anterior
    const seen = [...sql.boardsOf.all(friend.id).map((board) => parseJson(board)), before?.board].filter(Boolean).flatMap(messageRows);
    const seed = randomUUID();
    const built = buildMessage(prepared, { message, clues: clueLevel(friend.grade, friend.settings.crosswordClues), map: background, seed, seen });
    if (!built.ok) {
      throw built.reason === 'rare' ? formatError('rare', `Hay demasiadas ${built.letter} en tu mensaje. ¿Lo dices de otra forma?`)
        : formatError('build', 'Con ese mensaje no sale un crucigrama. ¿Lo dices de otra forma?');
    }
    const draft = {
      token: randomUUID(), expiresAt: ctx.now() + MESSAGE_RULES.draftMs, to: friend.id, own: !proposal, typed: text, text: message, map: background,
      board: withTexts(prepared, built.board), phrase: messagePhrase(proposals, message, seed), sendId: null,
    };
    drafts.set(user.id, draft);
    return {
      token: draft.token, expiresAt: toIso(draft.expiresAt), to: users().toPublic(friend), text: message, own: draft.own, map: background, leftToday: sends().leftToday(user.id),
      board: solvedView(openDraft(draft), friend),
    };
  }
  const openDraft = ({ board, phrase, map }) => ({ ...openMessage(prepared, board, { id: 'vista-previa', phrase }), map });

  /** POST /api/crosswords/messages: envía ese tablero, el que ha visto. Con la misma ficha no se envía dos veces. */
  function send(user, { token, map }) {
    assertReady();
    const draft = drafts.get(user.id);
    if (!draft || draft.token !== token || draft.expiresAt <= ctx.now()) throw conflict('preview_gone', 'Esa vista previa ya no vale. Móntalo otra vez.');
    if (draft.sendId !== null) return { send: sends().viewOf(user, draft.sendId), leftToday: sends().leftToday(user.id) };

    // Entre montar y enviar puede haber cambiado todo: amistad, clase, interruptor, pausa y los mensajes de antes.
    const friend = users().getById(draft.to);
    sends().assertReach(user, friend);
    assertNotStopped(user);
    if (draft.own) {
      const result = checkMessage(draft.typed, { previous: previousOf(user.id, friend.id) });
      if (result.reason === 'help') throw askingForHelp(user, friend, draft.typed, result.level);
      assertOwnText(user, friend, draft.typed, result);
    }
    const background = map ? assertMap(user, map) : draft.map;
    // Con una queja sin ver no le llega, y quien lo manda lo ve enviado como cualquier otro. Cuenta en los topes, y su profe lo lee.
    const held = draft.own && sql.openReport.get(user.id, friend.id) ? 'report' : null;
    const row = ctx.tx(() => {
      const id = insert({ from: user.id, to: friend.id, status: 'sent', held, own: draft.own ? 1 : 0, text: draft.text, map: background, board: JSON.stringify(draft.board), phrase: draft.phrase },
        sharedGroups(user.id, friend.id));
      const sent = sends().place(user, friend, { puzzle: `m-${id}`, mark: null, hidden: held !== null });
      sql.setSend.run(sent.id, id);
      return sent;
    });
    Object.assign(draft, { sendId: row.id, board: null });
    return sends().announce(user, row);
  }

  // ───────────────────────── recibir ─────────────────────────

  /** El Puzzle de un mensaje enviado (crosswordContent.get('m-<id>')); null si ya no está. Lleva la solución. */
  function puzzle(id) {
    const row = prepared && sql.board.get(id);
    const opened = row && openMessage(prepared, parseJson(row.board), { id: `m-${id}`, phrase: row.phrase });
    return opened ? { ...opened, map: row.map } : null;
  }

  /** Lo que lleva de más la vista de una partida que es un mensaje (§12.3). `from`: quien lo mandó, si aún son amigos. */
  function playInfo(user, sendId, from, shown) {
    const friend = from && users().getById(from.id);
    return {
      text: shown.secret.known ? shown.secret.word : null,
      canReply: Boolean(friend) && friend.onlinePermission !== 'off' && user.onlinePermission !== 'off' && control.isModeOn('crosswords'),
      canReport: sends().canReport(user.id, sendId),
    };
  }

  /** Lo de `from` que nadie ha resuelto todavía deja de estar en la bandeja de `to` (null: de nadie); `own`: solo lo escrito con sus palabras. */
  function withhold(from, to, { why, own }) {
    for (const row of sql.waiting.all({ from, to, own: own ? 1 : 0 })) {
      sql.hold.run(why, row.messageId);
      sends().hide(row);
    }
  }

  /** «Esto no me ha gustado». Se lleva también lo demás que esa persona le había escrito y no ha abierto. Vale con todo apagado, y repetirlo no hace nada. Quien lo mandó no recibe ningún aviso. */
  function report(user, sendId) {
    const row = sends().receivedMessage(user, sendId);
    const isNew = ctx.tx(() => {
      sends().hide(row);
      if (!sql.report.run(ctx.now(), row.messageId).changes) return false;
      // Además de las clases de cuando se escribió, las de ahora: si no, podría no verlo nadie.
      if (!user.isTeacher) for (const { groupId } of sharedGroups(user.id, row.fromUser)) sql.link.run(groupId, row.messageId, 1);
      withhold(row.fromUser, user.id, { why: 'report', own: true });
      return true;
    });
    const toTeacher = sql.teachersOf.all(row.messageId).length > 0;
    if (isNew) alertTeachers(row.messageId, 'report', false);
    return {
      reported: true, toTeacher,
      message: `${toTeacher ? 'Lo hemos quitado y se lo hemos dicho a tu profe. A quien lo mandó no le diremos nada.'
        : 'Lo hemos quitado. Si te ha hecho sentir mal, cuéntaselo a una persona mayor.'} También puedes quitar a esa persona de tus amigos.`,
    };
  }

  // ───────────────────────── limpieza ─────────────────────────

  /** Fuera lo de hace más de 60 días, con su envío y su jugada (lo hace el disparador de la migración 530), y las vistas previas caducadas. */
  function purge() {
    for (const [userId, draft] of drafts) if (draft.expiresAt <= ctx.now()) drafts.delete(userId);
    return ctx.tx(() => sql.purge.run(ctx.now() - MESSAGE_RULES.keepDays * DAY_MS).changes);
  }

  function init() {
    purge();
    const timer = setInterval(() => {
      try { purge(); } catch (err) { ctx.log.error('mensajes secretos: no se han podido borrar los antiguos:', err); }
    }, PURGE_EVERY_MS);
    timer.unref();
    ctx.registry.onClose(() => { clearInterval(timer); drafts.clear(); });
  }

  return {
    available: Boolean(prepared), options, preview, send, report, puzzle, playInfo, purge, init, isStopped, withhold,
    markSolved: (id) => { sql.solved.run(ctx.now(), id); },
  };
}

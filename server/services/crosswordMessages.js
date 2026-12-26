// Mensajes secretos (docs/CRUCIGRAMAS.md §12): un alumno elige a un amigo, escribe un mensaje corto (o toca uno preparado) y aquí se
// monta un crucigrama con él en la columna dorada. Una vez enviado es un envío más: la bandeja, los topes y los gestos son de
// services/crosswordSends.js, y jugarlo, de services/crosswords.js, que lo abre con puzzle().
//
// Es texto entre menores, el registro está abierto a cualquiera y el filtro deja pasar más de la mitad de lo que hace daño sin
// palabras feas. Por eso con SUS PALABRAS solo se escriben dos alumnos que están ahora en una misma clase, los dos con el visto bueno de
// su profe en ella, que son amigos, y con el interruptor del profe encendido (nace apagado). Los preparados de cariño, solo entre
// compañeros de clase. Todo se comprueba aquí al montar y otra vez al enviar; el cliente no decide nada.
// La lectura del profe está en services/messageReviews.js.
//
// OJO: el texto y la solución no salen de aquí hacia quien lo recibe antes de que lo resuelva: ni en la bandeja, ni en los avisos, ni
// en el registro del servidor. Y quien lo manda no se entera nunca de una queja: no añadas nada que se la deje adivinar. Quien la pone deja
// de recibir TODO lo de esa persona (isQuiet): mensajes, crucigramas, gestos, invitaciones y solicitudes de amistad.
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { clueLevel } from '../../shared/crosswords.js';
import { FIRST_MAPS, readBanks } from '../../tools/crosswords/bank.mjs';
import { parseJson } from '../db/index.js';
import { boardView, newBoard } from '../lib/crosswordBoard.js';
import { toIso } from '../lib/dates.js';
import { AppError, errors } from '../lib/errors.js';
import { MESSAGE_LIMITS, MESSAGE_REASONS, checkMessage, helpMessage } from '../lib/messageFilter.js';
import { EXTRA_BANK, buildMessage, messagePhrase, messageRows, messageWords, messageShelf, openMessage, withTexts } from '../lib/messagePuzzle.js';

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
  // ¿Hay un profe que todavía tenga que ver alguna queja de `q.user_id` sobre `q.other_id`?
  const TEACHER_LOOKS = `EXISTS (SELECT 1 FROM crossword_messages m JOIN crossword_message_groups l ON l.message_id = m.id AND l.reviewed_at IS NULL
    JOIN class_groups g ON g.id = l.group_id JOIN users t ON t.id = g.teacher_id AND t.is_teacher = 1
    WHERE m.from_user = q.other_id AND m.to_user = q.user_id AND m.reported_at IS NOT NULL)`;
  const sql = {
    insert: db.prepare(`INSERT INTO crossword_messages (from_user, to_user, status, own, classmates, text, reason, level, map, board, phrase, held, created_at)
      VALUES (@from, @to, @status, @own, @classmates, @text, @reason, @level, @map, @board, @phrase, @held, @now)`),
    setSend: db.prepare('UPDATE crossword_messages SET send_id = ? WHERE id = ?'),
    board: db.prepare('SELECT map, board, phrase FROM crossword_messages WHERE id = ? AND board IS NOT NULL'),
    previous: db.prepare("SELECT text FROM crossword_messages WHERE from_user = ? AND to_user = ? AND status = 'sent' AND own = 1 ORDER BY id DESC LIMIT 3").pluck(),
    boardsOf: db.prepare("SELECT board FROM crossword_messages WHERE to_user = ? AND status = 'sent' ORDER BY id DESC LIMIT 3").pluck(),
    solved: db.prepare('UPDATE crossword_messages SET solved_at = ? WHERE id = ? AND solved_at IS NULL'),
    report: db.prepare('UPDATE crossword_messages SET reported_at = ?, reviewed_at = NULL WHERE id = ? AND reported_at IS NULL'),
    quiet: db.prepare(`SELECT q.created_at AS createdAt, ${TEACHER_LOOKS} AS byTeacher, COALESCE(f.accepted_at, f.created_at) AS friendsSince FROM crossword_message_quiet q
      LEFT JOIN friends f ON f.user_a = MIN(q.user_id, q.other_id) AND f.user_b = MAX(q.user_id, q.other_id) AND f.status = 'accepted'
      WHERE q.user_id = @to AND q.other_id = @from`),
    quietOf: db.prepare('SELECT other_id FROM crossword_message_quiet WHERE user_id = ? ORDER BY created_at DESC').pluck(),
    quietAll: db.prepare('SELECT user_id AS "to", other_id AS "from" FROM crossword_message_quiet'),
    setQuiet: db.prepare(`INSERT INTO crossword_message_quiet (user_id, other_id, created_at) VALUES (@to, @from, @now)
      ON CONFLICT (user_id, other_id) DO UPDATE SET created_at = excluded.created_at`),
    endQuiet: db.prepare('DELETE FROM crossword_message_quiet WHERE user_id = @to AND other_id = @from'),
    // Quejas de esa pareja que nadie ha dado por vistas todavía.
    openReport: db.prepare('SELECT 1 FROM crossword_messages WHERE from_user = @from AND to_user = @to AND reported_at IS NOT NULL AND reviewed_at IS NULL LIMIT 1'),
    orphanReports: db.prepare('SELECT id FROM crossword_messages WHERE from_user = @from AND to_user = @to AND reported_at IS NOT NULL AND reviewed_at IS NULL').pluck(),
    settleReports: db.prepare('UPDATE crossword_messages SET reviewed_at = @now WHERE from_user = @from AND to_user = @to AND reported_at IS NOT NULL AND reviewed_at IS NULL'),
    waiting: db.prepare(`SELECT id AS messageId, send_id AS id, to_user AS toUser FROM crossword_messages
      WHERE from_user = @from AND to_user = COALESCE(@to, to_user) AND status = 'sent' AND solved_at IS NULL AND held IS NULL AND reported_at IS NULL`),
    // Sin terminar, solo para compañeros, y ya no lo son (con sus palabras: o a uno le falta el visto bueno).
    apart: db.prepare(`SELECT m.id AS messageId, m.send_id AS id, m.to_user AS toUser FROM crossword_messages m
      WHERE m.classmates = 1 AND m.status = 'sent' AND m.solved_at IS NULL AND m.held IS NULL AND m.reported_at IS NULL AND NOT EXISTS (
        SELECT 1 FROM class_group_members a JOIN class_group_members b ON b.group_id = a.group_id AND b.user_id = m.to_user
          JOIN class_groups g ON g.id = a.group_id JOIN users t ON t.id = g.teacher_id AND t.is_teacher = 1
          JOIN users ua ON ua.id = a.user_id AND ua.is_teacher = 0 JOIN users ub ON ub.id = b.user_id AND ub.is_teacher = 0
        WHERE a.user_id = m.from_user AND (m.own = 0 OR (a.message_ok_at IS NOT NULL AND b.message_ok_at IS NOT NULL)))`),
    hold: db.prepare('UPDATE crossword_messages SET held = ? WHERE id = ?'),
    helpToday: db.prepare("SELECT COUNT(*) FROM crossword_messages WHERE from_user = ? AND reason = 'help' AND created_at > ?").pluck(),
    purge: db.prepare('DELETE FROM crossword_messages WHERE created_at < ?'),
    // Clases de @a, si @b está también ahora mismo, y si cada uno tiene en ella el visto bueno. Las de una cuenta que ha dejado de ser de profe no cuentan.
    groupsOf: db.prepare(`SELECT g.id AS groupId, b.user_id IS NOT NULL AS both, a.message_ok_at IS NOT NULL AS aOk, b.message_ok_at IS NOT NULL AS bOk
      FROM class_group_members a JOIN class_groups g ON g.id = a.group_id JOIN users t ON t.id = g.teacher_id AND t.is_teacher = 1
      LEFT JOIN class_group_members b ON b.group_id = a.group_id AND b.user_id = @b WHERE a.user_id = @a`),
    link: db.prepare('INSERT OR IGNORE INTO crossword_message_groups (group_id, message_id, both) VALUES (?, ?, ?)'),
    teachersOf: db.prepare(`SELECT g.id AS groupId, g.teacher_id AS teacherId FROM crossword_message_groups l JOIN class_groups g ON g.id = l.group_id
      JOIN users t ON t.id = g.teacher_id AND t.is_teacher = 1 WHERE l.message_id = ?`),
    // Sin mirar si sigue en la clase: si no, bastaría con salirse para volver a escribir.
    stopped: db.prepare(`SELECT 1 FROM crossword_message_stops s JOIN class_groups g ON g.id = s.group_id JOIN users t ON t.id = g.teacher_id AND t.is_teacher = 1 WHERE s.user_id = ? LIMIT 1`),
  };

  /** La vista previa de cada jugador, una como mucho. En memoria: lo que no se envía no se guarda. */
  const drafts = new Map();
  const proposals = loadProposals();
  /** ¿Es de los que solo se mandan entre compañeros? `soloClase`: el grupo entero (true) o esos mensajes. */
  const onlyClass = ({ soloClase }, text) => soloClase === true || Boolean(soloClase?.includes(text));
  const byText = new Map((proposals?.grupos ?? []).flatMap((group) => group.mensajes.map((text) => [sameText(text), { text, classmates: onlyClass(group, text) }])));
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
    const dir = join(ctx.config.CONTENT_DIR, 'crosswords'), { banks } = readBanks(dir, [...new Set([...FIRST_MAPS, ...content.maps])]), extra = join(dir, `${EXTRA_BANK}.json`);
    if (existsSync(extra)) banks[EXTRA_BANK] = JSON.parse(readFileSync(extra, 'utf8'));
    else ctx.log.warn('mensajes secretos: falta el banco extra; los que llevan K, W o X pueden no salir.');
    return messageShelf(banks);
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
  /** ¿Son compañeros de clase? Una cuenta de profe no es compañera de nadie. */
  const areClassmates = (user, friend) => !user.isTeacher && !friend.isTeacher && sharedGroups(user.id, friend.id).length > 0;
  const isStopped = (userId) => Boolean(sql.stopped.get(userId));
  function pausedUntil(userId) {
    const until = users().getData(userId, STRIKES_KEY)?.pausedUntil ?? null;
    return until > ctx.now() ? until : null;
  }

  /**
   * ¿No le llega a `to` nada de `from`? Desde que se queja hasta que lo ve su profe (byTeacher). Si no hay profe que pueda verlo (no comparten
   * clase, la han borrado o el mensaje ya no está), hasta que la quite quien se quejó o dejen de ser amigos: volver a serlo empieza de cero.
   */
  function isQuiet(from, to) {
    const row = sql.quiet.get({ from, to });
    return Boolean(row && (row.byTeacher || (row.friendsSince !== null && row.friendsSince <= row.createdAt)));
  }
  /** De qué amigos no le llega nada a `userId`, para quien se quejó y para nadie más. `byTeacher`: lo está mirando su profe, y no se puede quitar. */
  function quietList(userId) {
    return sql.quietOf.all(userId).filter((from) => isQuiet(from, userId) && ctx.services.presence.areFriends(from, userId))
      .map((from) => ({ id: from, username: users().getById(from).username, byTeacher: Boolean(sql.quiet.get({ from, to: userId }).byTeacher) }));
  }
  /** Quien se quejó vuelve a querer recibir lo de esa persona. Lo que no le llegó no vuelve. */
  function endQuiet(user, from) {
    return ctx.tx(() => {
      if (sql.quiet.get({ from, to: user.id })?.byTeacher) throw conflict('teacher_looks', 'Tu profe todavía lo tiene que mirar. Si quieres cambiarlo, díselo.');
      sql.settleReports.run({ from, to: user.id, now: ctx.now() });
      sql.endQuiet.run({ from, to: user.id });
      return { quiet: quietList(user.id) };
    });
  }
  /** Una queja de `to` que no tenía profe que la mirara (no compartían clase, o se borró) pasa a los de las clases que comparten ahora. */
  function passToTeachers(from, to) {
    const groups = sharedGroups(from, to);
    if (!groups.length || users().getById(to).isTeacher || sql.quiet.get({ from, to })?.byTeacher) return;
    for (const id of sql.orphanReports.all({ from, to })) {
      for (const { groupId } of groups) sql.link.run(groupId, id, 1);
      alertTeachers(id, 'report', false);
    }
  }
  /** Un profe ha visto (o borrado) una queja de `to` sobre `from`. Si no queda otra por ver, vuelve a llegarle lo nuevo. */
  function reportSeen(from, to) { if (!sql.openReport.get({ from, to })) sql.endQuiet.run({ from, to }); }

  /**
   * Por qué `user` no puede escribir a `friend` con sus palabras; null si puede. 'friend': no comparten clase, o uno es profe. 'waiting': en
   * ninguna clase de los dos tiene el visto bueno; 'waiting_friend': él sí, pero no los dos en la misma.
   * Una queja NO se mira aquí: sabe que comparten clase, así que cualquier diferencia le diría quién se ha quejado. Lo que escriba
   * a esa persona sale como siempre, pero no le llega (send).
   * @returns {null|'off'|'friend'|'waiting'|'waiting_friend'|'paused'}
   */
  function ownBlock(user, friend) {
    if (!control.isMessagesOn()) return 'off';
    if (!areClassmates(user, friend)) return 'friend';
    const shared = sharedGroups(user.id, friend.id);
    if (!shared.some((group) => group.aOk && group.bOk)) return shared.some((group) => group.aOk) ? 'waiting_friend' : 'waiting';
    return pausedUntil(user.id) ? 'paused' : null;
  }
  function assertOwn(user, friend) {
    const why = ownBlock(user, friend);
    if (why === 'off') throw conflict('own_off', 'Ahora no se puede escribir con tus palabras. Elige un mensaje preparado.');
    if (why === 'friend') throw conflict('own_friend', 'A esta persona solo le puedes mandar mensajes preparados.');
    if (why === 'waiting') throw conflict('own_waiting', 'Cuando tu profe te dé el visto bueno podrás escribir con tus palabras. Mientras, elige un mensaje preparado.');
    if (why === 'waiting_friend') throw conflict('own_waiting', 'Cuando tu profe os dé el visto bueno a los dos, podréis escribiros con vuestras palabras. Mientras, elige un mensaje preparado.');
    if (why === 'paused') throw pauseError(pausedUntil(user.id));
  }
  function pauseError(until) {
    const seconds = Math.max(1, Math.ceil((until - ctx.now()) / 1000)), minutes = Math.ceil(seconds / 60);
    return errors.rateLimited(`Vamos a parar un poco. Podrás escribir con tus palabras dentro de ${minutes === 1 ? '1 minuto' : `${minutes} minutos`}.`,
      { reason: 'paused', pausedUntil: toIso(until), retryAfterSeconds: seconds });
  }
  /** Los preparados de cariño: con el profe de los dos como responsable, y no con cualquiera de internet que haya aceptado como amigo. */
  function assertProposal(user, friend, { classmates }) {
    if (classmates && !areClassmates(user, friend)) throw conflict('class_only', 'Ese mensaje es solo para gente de tu clase. Elige otro.');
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
    const id = Number(sql.insert.run({ reason: null, level: null, map: null, board: null, phrase: null, held: null, classmates: row.own, now: ctx.now(), ...row }).lastInsertRowid);
    for (const { groupId, both } of groups) sql.link.run(groupId, id, both);
    return id;
  }
  const typedText = (text, max = MESSAGE_LIMITS.maxInput) => text.replace(/\s+/g, ' ').trim().slice(0, max);

  /**
   * Parece que pide ayuda: no se envía, y lo ve su profe. Se mira antes que ningún permiso: si acaban de apagar los mensajes o está en
   * pausa, sigue siendo igual de importante. Lo ven los profes de quien lo escribe, aunque su amigo no sea de esa clase (entonces no
   * saben a quién se lo escribía). Solo se promete que lo verá su profe si es verdad.
   * `pieces`: si lo ha dicho entre varios mensajes, cuántos de los de antes. Se guardan delante, para que se entienda: «ME QUIERO / morir».
   */
  function askingForHelp(user, friend, typed, { level, pieces = 0 }) {
    const text = [...(pieces ? previousOf(user.id, friend.id).slice(-pieces) : []), typed].join(' / ');
    const groups = user.isTeacher || !friend || friend.id === user.id ? [] : groupsOf(user.id, friend.id);
    const toTeacher = groups.length > 0 && sql.helpToday.get(user.id, ctx.now() - DAY_MS) < MESSAGE_RULES.helpPerDay;
    if (toTeacher) {
      const id = ctx.tx(() => insert({ from: user.id, to: friend.id, status: 'stopped', own: 1, text: typedText(text, MESSAGE_LIMITS.maxHelp), reason: 'help', level }, groups));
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
    const views = friends.map((friend) => {
      const why = ownBlock(user, friend);
      return { friend: users().toPublic(friend), own: why === null, why, classmate: areClassmates(user, friend), leftToday: Math.min(leftToday, sends().leftForFriend(user.id, friend.id)) };
    }).sort((a, b) => a.friend.username.localeCompare(b.friend.username, 'es'));
    const some = views.some((view) => view.classmate);      // sin ningún compañero entre sus amigos, los de cariño ni se mandan
    const groups = proposals.grupos.map((group) => ({ id: group.id, name: group.nombre, messages: group.mensajes.filter((text) => some || !onlyClass(group, text)) }));
    return {
      allowed, canSend: allowed && !stopped && leftToday > 0, stopped, leftToday, pausedUntil: toIso(pausedUntil(user.id)),
      limits: { letters: MESSAGE_LIMITS.maxLetters, words: MESSAGE_LIMITS.maxWords, wordLetters: MESSAGE_LIMITS.maxWordLetters, minLetters: MESSAGE_LIMITS.minLetters },
      note: NOTE, maps: ctx.services.crosswords.openMaps(user.id),
      groups: groups.filter((group) => group.messages.length),
      classOnly: some ? proposals.grupos.flatMap((group) => group.mensajes.filter((text) => onlyClass(group, text))) : [],
      friends: views,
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
    if (result?.reason === 'help') throw askingForHelp(user, friend, text, result);
    sends().assertReach(user, friend);
    assertNotStopped(user);
    if (proposal) assertProposal(user, friend, proposal);
    const message = proposal ? proposal.text.toLocaleUpperCase('es') : assertOwnText(user, friend, text, result);
    sends().assertRoom(user, friend);

    const before = drafts.get(user.id);
    const open = ctx.services.crosswords.openMaps(user.id);
    const background = map ? assertMap(user, map) : open.includes(before?.map) ? before.map : open[0];
    // se evitan las palabras de los últimos que ha recibido y las de la vista previa anterior
    const seen = [...sql.boardsOf.all(friend.id).map((board) => parseJson(board)), before?.board].filter(Boolean).flatMap(messageRows);
    const seed = randomUUID();
    const built = buildMessage(prepared(background), { message, clues: clueLevel(friend.grade, friend.settings.crosswordClues), map: background, seed, seen });
    if (!built.ok) {
      throw built.reason === 'rare' ? formatError('rare', `Hay demasiadas ${built.letter} en tu mensaje. ¿Lo dices de otra forma?`)
        : formatError('build', 'Con ese mensaje no sale un crucigrama. ¿Lo dices de otra forma?');
    }
    const draft = {
      token: randomUUID(), expiresAt: ctx.now() + MESSAGE_RULES.draftMs, to: friend.id, own: !proposal, classmates: proposal?.classmates ?? true, typed: text, text: message, map: background,
      board: withTexts(prepared(background), built.board), phrase: messagePhrase(proposals, message, seed), sendId: null,
    };
    drafts.set(user.id, draft);
    return {
      token: draft.token, expiresAt: toIso(draft.expiresAt), to: users().toPublic(friend), text: message, own: draft.own, map: background, leftToday: sends().leftToday(user.id),
      board: solvedView(openDraft(draft), friend),
    };
  }
  const openDraft = ({ board, phrase, map }) => ({ ...openMessage(prepared(map), board, { id: 'vista-previa', phrase }), map });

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
      if (result.reason === 'help') throw askingForHelp(user, friend, draft.typed, result);
      assertOwnText(user, friend, draft.typed, result);
    } else assertProposal(user, friend, draft);
    const background = map ? assertMap(user, map) : draft.map;
    // Con una queja no le llega, tampoco uno preparado, y quien lo manda lo ve enviado como cualquier otro. Cuenta en los topes, y su profe lo lee.
    const held = isQuiet(user.id, friend.id) ? 'report' : null;
    const row = ctx.tx(() => {
      const id = insert({ from: user.id, to: friend.id, status: 'sent', held, own: draft.own ? 1 : 0, classmates: draft.classmates ? 1 : 0, text: draft.text, map: background, board: JSON.stringify(draft.board), phrase: draft.phrase },
        sharedGroups(user.id, friend.id));
      const sent = sends().place(user, friend, { puzzle: `m-${id}`, mark: null, hidden: held !== null });
      sql.setSend.run(sent.id, id);
      return sent;
    });
    if (held) passToTeachers(user.id, friend.id);
    Object.assign(draft, { sendId: row.id, board: null });
    return sends().announce(user, row);
  }

  // ───────────────────────── recibir ─────────────────────────

  /** El Puzzle de un mensaje enviado (crosswordContent.get('m-<id>')); null si ya no está. Lleva la solución. */
  function puzzle(id) {
    const row = prepared && sql.board.get(id);
    const opened = row && openMessage(prepared(), parseJson(row.board), { id: `m-${id}`, phrase: row.phrase });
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

  const takeBack = (rows, why) => { for (const row of rows) { sql.hold.run(why, row.messageId); sends().hide(row); } };
  /** Los mensajes de `from` que nadie ha resuelto todavía dejan de estar en la bandeja de `to` (null: de nadie). */
  const withhold = (from, to, why) => takeBack(sql.waiting.all({ from, to }), why);
  /** Alguien ha salido de una clase, o ha dejado de haberla: lo que solo vale entre compañeros y sigue sin resolver se retira. Se llama también al arrancar. */
  function takeBackApart() { ctx.tx(() => takeBack(sql.apart.all(), 'class')); }

  /** «Esto no me ha gustado». Desde ahora no le llega nada de esa persona, y se lleva lo que no hubiera terminado. Vale con todo apagado, y repetirlo no hace nada. Quien lo mandó no recibe ningún aviso. */
  function report(user, sendId) {
    const row = sends().receivedMessage(user, sendId);
    const isNew = ctx.tx(() => {
      sends().hide(row);
      if (!sql.report.run(ctx.now(), row.messageId).changes) return false;
      // Además de las clases de cuando se escribió, las de ahora: si no, podría no verlo nadie.
      if (!user.isTeacher) for (const { groupId } of sharedGroups(user.id, row.fromUser)) sql.link.run(groupId, row.messageId, 1);
      sql.setQuiet.run({ from: row.fromUser, to: user.id, now: ctx.now() });
      withhold(row.fromUser, user.id, 'report');
      sends().hideWaiting(row.fromUser, user.id);
      return true;
    });
    const friend = ctx.services.presence.areFriends(user.id, row.fromUser) ? users().getById(row.fromUser) : null;
    const toTeacher = sql.teachersOf.all(row.messageId).length > 0;
    if (isNew) alertTeachers(row.messageId, 'report', false);
    return {
      reported: true, toTeacher, friend: friend && { id: friend.id, username: friend.username },
      message: [
        toTeacher ? 'Lo hemos quitado y se lo hemos dicho a tu profe. A quien lo mandó no le diremos nada.' : 'Lo hemos quitado. Si te ha hecho sentir mal, cuéntaselo a una persona mayor.',
        toTeacher ? 'Hasta que tu profe lo mire, no te llegará nada más de esa persona.' : friend && 'Desde ahora no te llegará nada de esa persona, hasta que lo cambies en «De tus amigos» o dejéis de ser amigos. No lo sabrá.',
        friend && 'Si la quitas de tus amigos, tampoco te llegarán sus solicitudes en un mes.',
      ].filter(Boolean).join(' '),
    };
  }

  // ───────────────────────── limpieza ─────────────────────────

  /** Fuera lo de hace más de 60 días, con su envío y su jugada (lo hace el disparador de la migración 530), y las vistas previas caducadas. */
  function purge() {
    for (const [userId, draft] of drafts) if (draft.expiresAt <= ctx.now()) drafts.delete(userId);
    return ctx.tx(() => {
      const gone = sql.purge.run(ctx.now() - MESSAGE_RULES.keepDays * DAY_MS).changes;
      for (const { from, to } of sql.quietAll.all()) if (!isQuiet(from, to)) sql.endQuiet.run({ from, to });      // dejaron de ser amigos
      return gone;
    });
  }

  function init() {
    purge();
    takeBackApart();
    const timer = setInterval(() => {
      try { purge(); } catch (err) { ctx.log.error('mensajes secretos: no se han podido borrar los antiguos:', err); }
    }, PURGE_EVERY_MS);
    timer.unref();
    ctx.registry.onClose(() => { clearInterval(timer); drafts.clear(); });
  }

  return {
    available: Boolean(prepared), options, preview, send, report, puzzle, playInfo, purge, init, isStopped, withhold, takeBackApart, isQuiet, quietList, endQuiet, reportSeen,
    markSolved: (id) => { sql.solved.run(ctx.now(), id); },
  };
}

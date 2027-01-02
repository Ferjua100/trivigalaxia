// El chat del clan de la clase (docs/CLAN.md §7 a §13), lado de la clase: lo que ve cada cual, escribir, quejarse y pedir ayuda. Lo del profe, en clanChatTeacher.js.
// Quién puede y a quién le llega NO se decide aquí: clanAccess.js, en cada mensaje. El horario, en clanHours.js; las frases, en clanPhrases.js; el ritmo, en
// clanPace.js; las tarjetas de partida, en clanCards.js; el filtro de lo que se escribe, en lib/chatFilter.js.
//
// OJO:
//   · Pedir ayuda se mira ANTES que el horario, el silencio, el freno o «solo frases», y nunca sale al chat.
//   · Quien escribió algo no se entera de que alguien se ha quejado, ni de que está escondido: su historial se lo sigue dando como enviado. No añadas nada que lo delate.
//   · Lo escrito no va nunca al registro del servidor ni en un aviso.
import { CLAN } from '../../shared/clan.js';
import { parseJson } from '../db/index.js';
import { gameDay, msUntilNextGameDay } from '../lib/dates.js';
import { AppError, errors } from '../lib/errors.js';
import { callNames, checkChat, tidyChat } from '../lib/chatFilter.js';
import { helpMessage } from '../lib/messageFilter.js';
import { v } from '../lib/validate.js';
import { chatState, closeNow, courseDays, parseHours, saysOf, spainMs } from './clanHours.js';
import { MESSAGE_RULES } from './crosswordMessages.js';

const RULES = CLAN.chat, DAY_MS = 86_400_000, PURGE_EVERY_MS = 6 * 3_600_000, HELP_AGAIN_MS = 10 * 60_000;
const letters = (text) => text.normalize('NFD').toLowerCase().replace(/[^\p{L}\d]/gu, ''), sameWords = (a, b) => letters(a) === letters(b);
export const KINDS = Object.freeze(['phrase', 'own', 'emote', 'game']);
const HELP_SAYS = 'Se lo hemos dicho a tu profe. Puede tardar en verlo. Si es urgente, díselo ahora a una persona mayor que tengas cerca.';
/** Lo que el profe todavía tiene que ver y por eso no caduca: una petición de ayuda, o una queja. */
const WAITS = `((m.status = 'stopped' AND m.reason = 'help' AND m.reviewed_at IS NULL) OR EXISTS (SELECT 1 FROM clan_reports r WHERE r.message_id = m.id AND r.reviewed_at IS NULL))`;

const wrong = (reason, message) => new AppError('message_format', message, 400, { reason, field: 'body' });

/** @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, log: any, gateway: any, limiter: any, registry: any, services: any }} ctx */
export default function createClanChatService(ctx) {
  const { db } = ctx;
  const sql = {
    create: db.prepare('INSERT INTO clan_chat (group_id, enabled, text_mode, hours, created_at, updated_at) VALUES (@groupId, @enabled, @textMode, @hours, @now, @now)'),
    row: db.prepare('SELECT * FROM clan_chat WHERE group_id = ?'),
    save: db.prepare(`UPDATE clan_chat SET enabled = @enabled, text_mode = @text_mode, fallback = @fallback, hours = @hours, hand_open = @hand_open, hand_until = @hand_until, updated_at = @now WHERE group_id = @group_id`),
    unseen: db.prepare('UPDATE clan_chat SET unseen_at = COALESCE(unseen_at, ?) WHERE group_id = ?'),
    look: db.prepare('UPDATE clan_chat SET unseen_at = NULL WHERE group_id = ? AND unseen_at IS NOT NULL'),
    insert: db.prepare(`INSERT INTO clan_messages (group_id, user_id, kind, body, status, reason, level, look, created_at) VALUES (@groupId, @userId, @kind, @body, @status, @reason, @level, @look, @now)`),
    get: db.prepare('SELECT * FROM clan_messages WHERE id = ? AND group_id = ?'),
    // Lo que puede leer un alumno: lo enviado y, de lo suyo, también lo escondido y lo que le ha quitado su profe. `not`: de quién no quiere ver nada.
    page: Object.fromEntries(['ASC', 'DESC'].map((order) => [order, db.prepare(`SELECT * FROM clan_messages m WHERE m.group_id = @groupId AND m.id < @before AND m.id > @after AND m.created_at >= @since AND m.kind <> 'help'
      AND (m.status = 'sent' OR (m.user_id = @me AND m.status IN ('hidden', 'removed'))) AND (m.kind IN ('teacher', 'system') OR m.user_id NOT IN (SELECT value FROM json_each(@not)))
      ORDER BY m.id ${order} LIMIT ${RULES.page + 1}`)])),
    newer: db.prepare(`SELECT 1 FROM clan_messages m WHERE m.group_id = @groupId AND m.id > @after AND m.created_at >= @since AND m.status = 'sent' AND m.user_id <> @me
      AND (m.kind IN ('teacher', 'system') OR m.user_id NOT IN (SELECT value FROM json_each(@not))) LIMIT 1`),
    okAt: db.prepare('SELECT message_ok_at FROM class_group_members WHERE group_id = ? AND user_id = ?').pluck(),
    today: db.prepare("SELECT COUNT(*) FROM clan_messages WHERE user_id = ? AND group_id = ? AND created_at >= ? AND status <> 'stopped'").pluck(),
    often: db.prepare(`SELECT json_extract(body, '$.id') AS id FROM clan_messages WHERE user_id = ? AND group_id = ? AND kind = 'phrase' GROUP BY 1 ORDER BY COUNT(*) DESC, MAX(id) DESC LIMIT 6`).pluck(),
    who: db.prepare('SELECT id, username, equipped_avatar AS avatar, equipped_frame AS frame FROM users WHERE id = ?'),
    names: db.prepare('SELECT u.username, m.alias FROM class_group_members m JOIN users u ON u.id = m.user_id WHERE m.group_id = ? AND u.id <> ?'),
    limit: db.prepare('SELECT own_off AS ownOff, muted, muted_until AS mutedUntil FROM clan_limits WHERE group_id = ? AND user_id = ?'),
    stoppedHere: db.prepare('SELECT 1 FROM crossword_message_stops WHERE group_id = ? AND user_id = ?'),
    pin: db.prepare('UPDATE clan_chat SET pinned_id = ?, pinned_until = ? WHERE group_id = ?'),
    read: db.prepare('SELECT last_id AS lastId, dot_off AS dotOff FROM clan_reads WHERE group_id = ? AND user_id = ?'),
    setRead: db.prepare(`INSERT INTO clan_reads (group_id, user_id, last_id) VALUES (@groupId, @userId, (SELECT COALESCE(MAX(id), 0) FROM clan_messages WHERE group_id = @groupId AND id <= @id))
      ON CONFLICT (group_id, user_id) DO UPDATE SET last_id = MAX(last_id, excluded.last_id)`),
    setDot: db.prepare('INSERT INTO clan_reads (group_id, user_id, dot_off) VALUES (@groupId, @userId, @off) ON CONFLICT (group_id, user_id) DO UPDATE SET dot_off = excluded.dot_off'),
    dotOff: db.prepare('SELECT user_id FROM clan_reads WHERE group_id = ? AND dot_off = 1').pluck(),
    helpLately: db.prepare("SELECT body FROM clan_messages WHERE user_id = ? AND group_id = ? AND kind = 'own' AND reason = 'help' AND reviewed_at IS NULL AND created_at > ?").pluck(),
    helpToday: db.prepare("SELECT COUNT(*) FROM clan_messages WHERE user_id = ? AND reason = 'help' AND created_at > ?").pluck(),
    helpWaits: db.prepare("SELECT 1 FROM clan_messages WHERE group_id = ? AND user_id = ? AND kind = 'help' AND reviewed_at IS NULL"),
    setStatus: db.prepare('UPDATE clan_messages SET status = @status, removed_at = @at WHERE id = @id'),
    report: db.prepare('INSERT OR IGNORE INTO clan_reports (message_id, user_id, created_at) VALUES (?, ?, ?)'),
    // Quejas de ese mensaje que pueden esconderlo: las 3 primeras de cada persona en el día en que la puso
    hiders: db.prepare(`SELECT COUNT(*) FROM clan_reports r WHERE r.message_id = @id AND (SELECT COUNT(*) FROM clan_reports o WHERE o.user_id = r.user_id AND o.created_at >= @from
      AND (o.created_at < r.created_at OR (o.created_at = r.created_at AND o.message_id <= r.message_id))) <= ${RULES.hidesPerDay}`).pluck(),
    idsOf: db.prepare("SELECT id FROM clan_messages WHERE group_id = ? AND user_id = ? AND created_at >= ? AND kind NOT IN ('help', 'teacher', 'system')").pluck(),
    purge: db.prepare(`DELETE FROM clan_messages WHERE id IN (SELECT m.id FROM clan_messages m WHERE m.created_at < @open OR (NOT ${WAITS} AND (m.created_at < @marked
      OR (m.created_at < @plain AND m.status = 'sent' AND m.look = 0 AND NOT EXISTS (SELECT 1 FROM clan_reports r WHERE r.message_id = m.id)))))`),
    crowded: db.prepare('SELECT group_id AS groupId, COUNT(*) AS n FROM clan_messages GROUP BY group_id HAVING n > ?'),
    trim: db.prepare(`DELETE FROM clan_messages WHERE id IN (SELECT m.id FROM clan_messages m WHERE m.group_id = ? AND NOT ${WAITS} ORDER BY m.id LIMIT ?)`),
  };
  const access = () => ctx.services.clanAccess, live = () => ctx.services.clanLive, pace = () => ctx.services.clanPace, phrases = () => ctx.services.clanPhrases, cards = () => ctx.services.clanCards, complaints = () => ctx.services.complaints;
  /** El usuario de ahora, no el de cuando se conectó. */
  const userOf = (id) => ctx.services.users.getById(id);

  // ───────────────────────── ajustes y horario ─────────────────────────

  const handOf = (row) => (row.hand_open === null ? null : { open: row.hand_open === 1, until: row.hand_until });
  const hoursOf = (row) => parseJson(row.hours, CLAN.chat.hours);
  const holidaysOf = (teacherId) => ctx.services.assignments?.parts.plans.holidaysOf(teacherId, gameDay(ctx.now())) ?? [];

  /** ¿Está abierto AHORA? Se calcula cada vez: a las 20:00:01 no entra nada, aunque el reloj de los avisos vaya tarde. */
  function openState(state) {
    if (!state.chatOn) return { open: false, by: 'off', until: null, next: null };
    return chatState(hoursOf(state.chat), handOf(state.chat), ctx.now(), holidaysOf(state.group.teacherId));
  }
  /** ¿Pueden escribir con sus palabras? Encendido por el profe, y si pasa una semana de curso sin mirar lo que hay, no: solo frases hasta que mire (§9.1). */
  function ownNow({ chat, group }) {
    if (!RULES.ownReady || chat.text_mode !== 'own') return false;
    return !(chat.fallback === 1 && chat.unseen_at !== null && courseDays(chat.unseen_at, ctx.now(), holidaysOf(group.teacherId)) > RULES.unseenDays);
  }

  function parseSettings(input) {
    const textMode = v.oneOf(input.textMode, 'cómo escriben', ['phrases', 'own'], { field: 'textMode', default: null });
    if (textMode === 'own' && !RULES.ownReady) throw errors.conflict('Por ahora, en el chat solo se puede escribir con frases.', { reason: 'clan_phrases_only' });
    return {
      chat: v.boolean(input.chat, 'El chat de la clase', { field: 'chat', default: null }), textMode, fallback: v.boolean(input.fallback, 'Si paso una semana sin mirarlo', { field: 'fallback', default: null }),
      hours: input.hours === undefined || input.hours === null ? null : parseHours(input.hours),
    };
  }
  /** A quien tiene el chat abierto, cómo está ahora. Después de guardar: quien llama puede estar a mitad de una transacción. */
  const tellSoon = (groupId) => { setImmediate(() => { if (db.open) live()?.state(groupId); }); };
  function save(row, patch) { sql.save.run({ ...row, ...patch, now: ctx.now() }); tellSoon(row.group_id); return sql.row.get(row.group_id); }

  /** La fila de una clase que acaba de preparar su clan. Dentro de la transacción de clan.prepare(). Nace con frases y con el horario de fábrica. */
  function create(groupId, input = {}) {
    const { chat, textMode, hours } = parseSettings(input);
    sql.create.run({ groupId, enabled: chat === false ? 0 : 1, textMode: textMode ?? 'phrases', hours: JSON.stringify(hours ?? CLAN.chat.hours), now: ctx.now() });
  }
  /** Lo que cambia el profe. Dentro de la transacción de clan.update(), que luego llama a clanAccess.gone(). Cambiar el horario borra lo hecho a mano. */
  function update(groupId, patch) {
    const { chat, textMode, fallback, hours } = parseSettings(patch), row = sql.row.get(groupId);
    if (!row || [chat, textMode, fallback, hours].every((one) => one === null)) return;
    save(row, {
      ...(chat !== null && { enabled: chat ? 1 : 0 }), ...(textMode && { text_mode: textMode }), ...(fallback !== null && { fallback: fallback ? 1 : 0 }),
      ...(hours && { hours: JSON.stringify(hours), hand_open: null, hand_until: null }),
    });
    if (textMode === 'own') sql.look.run(groupId);      // lo enciende desde su pestaña: lo está mirando
  }

  const requireChat = (groupId) => {
    const state = access().stateOf(groupId);
    if (!state.chat) throw errors.conflict('Primero hay que preparar el clan.', { reason: 'clan_not_ready' });
    if (!state.on) throw errors.conflict('El clan de esta clase está apagado.', { reason: 'clan_off' });
    return state;
  };
  /** «Abrir ahora», a cualquier hora: `minutes`, o null = hasta que lo cierre. Si el chat estaba apagado, lo enciende. */
  function open(groupId, minutes) {
    const { chat } = requireChat(groupId);
    const row = save(chat, { enabled: 1, hand_open: 1, hand_until: minutes === null ? null : ctx.now() + minutes * 60_000 });
    if (!chat.enabled) live()?.dot(groupId, 'clan');
    return settingsOf(row);
  }
  /** «Cerrar», en el acto. Se abre en el rato siguiente de su horario, salvo con `stay`. */
  function close(groupId, { stay = false } = {}) {
    const { chat, group } = requireChat(groupId), hand = closeNow(hoursOf(chat), ctx.now(), holidaysOf(group.teacherId), { stay });
    return settingsOf(save(chat, { hand_open: hand && 0, hand_until: hand?.until ?? null }));
  }

  /** Lo del chat en la pestaña «Clan» del profe. @param row la fila de clan_chat */
  function settingsOf(row) {
    const state = { ...access().stateOf(row.group_id), chat: row }, now = openState({ ...state, chatOn: state.on && row.enabled === 1 }), hand = handOf(row);
    return {
      on: row.enabled === 1, textMode: row.text_mode, ownReady: RULES.ownReady, ownNow: ownNow(state), fallback: row.fallback === 1, hours: hoursOf(row),
      hand: hand && (hand.until === null || hand.until > ctx.now()) ? hand : null, state: now, says: now.by === 'off' ? 'Apagado.' : saysOf(now, ctx.now()),
    };
  }

  // ───────────────────────── lo que ve cada cual ─────────────────────────

  function limitsOf(groupId, userId) {
    const row = sql.limit.get(groupId, userId), muted = row?.muted === 1 && (row.mutedUntil === null || row.mutedUntil > ctx.now());
    return { ownOff: row?.ownOff === 1, muted, mutedUntil: muted ? row.mutedUntil : null };
  }
  const canOwn = (state, userId, { ownOff }) => ownNow(state) && !ownOff && !sql.stoppedHere.get(state.group.id, userId);

  /** `clan_state` para una persona (§16.2). Sin decir quién más está mirando, ni cuántos. */
  function stateFor(userId, groupId) {
    const state = access().stateOf(groupId), mode = state.chat && ownNow(state) ? 'own' : 'phrases';
    if (state.group?.teacherId === userId) return { ...openState(state), mode, me: { own: true, muted: false, mutedUntil: null, wait: 0, pausedUntil: null } };
    const limits = limitsOf(groupId, userId);
    return { ...openState(state), mode, me: { own: Boolean(state.chat) && canOwn(state, userId, limits), muted: limits.muted, mutedUntil: limits.mutedUntil, wait: pace().wait(groupId, userId), pausedUntil: ctx.services.crosswordMessages?.pausedUntil(userId) ?? null } };
  }

  /** De quién no le llega nada a `userId` en esa clase. Nunca su profe. */
  const notFrom = (userId, teacherId) => { const ids = complaints().hiddenTo(userId); ids.delete(teacherId); return JSON.stringify([...ids]); };
  /** Desde cuándo puede leer: 7 días, y nunca lo de antes de su visto bueno. */
  const since = (userId, groupId) => Math.max(ctx.now() - RULES.seeDays * DAY_MS, sql.okAt.get(groupId, userId) ?? 0);

  function bodyOf(row) {
    if (row.kind === 'phrase' || row.kind === 'system') return parseJson(row.body, {});
    return row.kind === 'game' ? cards().view(parseJson(row.body, {})) : row.body;
  }
  /** Un mensaje como sale por la red. `viewerId`: quien lo pide; sin él (clan_msg) no lleva `mine`. `removed`: se lo ha quitado su profe; solo lo sabe quien lo escribió. */
  function toMessage(row, viewerId = null, teacherId = access().stateOf(row.group_id).group.teacherId) {
    const gone = row.status === 'removed' && viewerId !== teacherId;
    return {
      id: row.id, kind: row.kind, body: gone ? null : bodyOf(row), by: row.kind === 'system' ? null : { ...sql.who.get(row.user_id), teacher: row.user_id === teacherId }, at: row.created_at,
      ...(viewerId !== null && { mine: row.kind !== 'system' && row.user_id === viewerId }), ...(gone && { removed: true }),
    };
  }

  /** `after`: los que faltan, de viejo a nuevo. Si no, los últimos, o los de antes de `before`. */
  function readPage(userId, groupId, teacherId, { before = null, after = null } = {}) {
    const up = after !== null, rows = sql.page[up ? 'ASC' : 'DESC'].all({ groupId, me: userId, not: notFrom(userId, teacherId), since: since(userId, groupId), before: before ?? Number.MAX_SAFE_INTEGER, after: after ?? 0 });
    const page = rows.slice(0, RULES.page);
    return { rows: up ? page : page.reverse(), more: rows.length > RULES.page };
  }

  /** GET /api/clan/:id/chat. Cerrado también se lee. */
  function view(user, groupId, { before = null, after = null } = {}) {
    const state = access().check(user, groupId, 'chat'), { teacherId } = state.group, { rows, more } = readPage(user.id, groupId, teacherId, { before, after }), read = sql.read.get(groupId, user.id);
    const pin = state.chat.pinned_id !== null && state.chat.pinned_until > ctx.now() ? sql.get.get(state.chat.pinned_id, groupId) : null;
    return {
      messages: rows.map((row) => toMessage(row, user.id, teacherId)), more, state: stateFor(user.id, groupId), pinned: pin?.status === 'sent' ? toMessage(pin, user.id, teacherId) : null,
      phrases: phrases().forUser(userOf(user.id), sql.often.all(user.id, groupId)), dotOff: read?.dotOff === 1, lastRead: read?.lastId ?? 0,
    };
  }
  /** Lo que le falta a quien vuelve de un corte; null si es demasiado y tiene que recargar. */
  function missed(userId, groupId, after) {
    const { teacherId } = access().stateOf(groupId).group, { rows, more } = readPage(userId, groupId, teacherId, { after });
    return more ? null : rows.map((row) => { const { mine, ...message } = toMessage(row, userId, teacherId); void mine; return message; });
  }

  const markRead = (userId, groupId, id) => { sql.setRead.run({ groupId, userId, id }); };
  function setDotOff(user, groupId, off) {
    access().check(user, groupId, 'chat');
    sql.setDot.run({ groupId, userId: user.id, off: off ? 1 : 0 });
    return { dotOff: off };
  }
  /** ¿Tiene algo del chat sin leer? Para el punto del escudo. Con «No avisarme», nunca. */
  function hasNew(userId, groupId) {
    if (access().whyNot({ id: userId }, groupId, 'chat')) return false;
    const read = sql.read.get(groupId, userId), { teacherId } = access().stateOf(groupId).group;
    return read?.dotOff !== 1 && sql.newer.get({ groupId, me: userId, after: read?.lastId ?? 0, since: since(userId, groupId), not: notFrom(userId, teacherId) }) !== undefined;
  }

  // ───────────────────────── escribir ─────────────────────────

  const store = (row) => Number(sql.insert.run({ status: 'sent', reason: null, level: null, look: 0, now: ctx.now(), ...row, body: typeof row.body === 'string' ? row.body : JSON.stringify(row.body) }).lastInsertRowid);
  /** Al profe, sin nombres ni texto: lo lee al abrir la clase. */
  const alertTeacher = (group, kind, urgent) => { ctx.gateway.sendToUser(group.teacherId, { t: 'clan_alert', groupId: group.id, kind, urgent }); };
  /** Sale a quien tiene el chat abierto y puede verlo; a los demás, el punto. */
  function deliver(groupId, id, userId) {
    const m = toMessage(sql.get.get(id, groupId));
    live()?.send(groupId, { t: 'clan_msg', m }, { authorId: userId });
    live()?.dot(groupId, 'chat', userId);
  }

  /** Está en una partida de clase o en el torneo del aula: lee, pero no escribe. */
  function inClass(userId) {
    const key = `u${userId}`, { online, tournaments, chessTournaments, tableRooms } = ctx.services;
    const room = online?.seatOfKey(key)?.room, table = tableRooms?.seatOfKey(key)?.room;
    return (room?.mode === 'class' && room.phase !== 'finished') || tournaments?.roomOf(key)?.kind === 'class' || chessTournaments?.roomOf?.(key)?.kind === 'class' || Boolean(table?.group && table.byTeacher);
  }
  function asksForHelp(user, state, raw, { level, pieces }) {
    const text = [...(pieces ? pace().recent(user.id).slice(-pieces).map((one) => one.text) : []), tidyChat(raw)].join(' / ');
    // lo mismo otra vez, sin que el profe haya visto la primera: ya la tiene arriba. Repetirla no tapa lo de los demás, y a quien la pide se le contesta igual
    if (sql.helpLately.all(user.id, state.group.id, ctx.now() - HELP_AGAIN_MS).some((body) => sameWords(body, text))) return new AppError('message_help', helpMessage(true, level), 400, { toTeacher: true });
    const toTeacher = sql.helpToday.get(user.id, ctx.now() - DAY_MS) < MESSAGE_RULES.helpPerDay;
    if (toTeacher) {
      store({ groupId: state.group.id, userId: user.id, kind: 'own', body: text, status: 'stopped', reason: 'help', level });
      alertTeacher(state.group, 'help', level === 'alta');
    }
    return new AppError('message_help', helpMessage(toTeacher, level), 400, { toTeacher });
  }
  function stopped(user, state, raw, { reason, message }) {
    const until = ctx.tx(() => {
      store({ groupId: state.group.id, userId: user.id, kind: 'own', body: tidyChat(raw), status: 'stopped', reason });
      return ctx.services.crosswordMessages?.strike(user.id) ?? null;
    });
    if (reason === 'threat') alertTeacher(state.group, 'threat', true); else live()?.toUser(state.group.id, state.group.teacherId, { t: 'clan_gone', ids: [] });      // si lo está leyendo, que lo vea ya
    return new AppError('message_stopped', message, 400, { reason, pausedUntil: until });
  }
  const slow = (waitMs, message = 'Espera un poquito para escribir otra vez.') => new AppError('clan_slow', message, 429, { waitMs: Math.ceil(waitMs) });

  /**
   * clan_say. Devuelve { id, deliver }: `deliver()` lo reparte, para que quien lo escribió reciba antes su clan_said. Con un `cid` repetido, el id de la otra vez.
   * @param {{ kind: string, body: any, sure?: boolean, cid?: string|null }} msg
   */
  function say(userId, groupId, { kind, body, sure = false, cid = null }) {
    const state = access().check({ id: userId }, groupId, 'chat'), user = userOf(userId);
    v.oneOf(kind, 'mensaje', KINDS, { field: 'kind' });
    const already = cid && pace().byCid(userId, `${groupId} ${cid}`);
    if (already) return { id: already, deliver: () => {} };
    if (state.teacher) {      // el profe, desde el mismo sitio: como en su pestaña
      if (kind === 'emote' || kind === 'game') throw errors.validation('Desde tu cuenta puedes mandar un texto o una frase.', { field: 'kind' });
      const sent = sayAsTeacher(user, state, kind === 'own' ? { text: body } : { phrase: body?.id, v: body?.v });
      if (cid) pace().setCid(userId, `${groupId} ${cid}`, sent.id);
      return sent;
    }

    let read = null;
    if (kind === 'own') {
      const raw = v.string(body, 'mensaje', { field: 'body', trim: false, max: 2000 }), rate = ctx.limiter.hit('clan-own', userId, { windowMs: 60_000, max: 30 });
      if (!rate.allowed) throw slow(rate.retryAfterMs);
      read = checkChat(raw, { recent: pace().recent(userId), names: sql.names.all(groupId, userId).concat({ username: state.group.teacher, alias: null }).flatMap(callNames), now: ctx.now(), sure });
      if (read.action === 'help') throw asksForHelp(user, state, raw, read);      // antes que nada
    }

    const limits = limitsOf(groupId, userId), now = openState(state);
    if (limits.muted) throw new AppError('clan_muted', 'Tu profe te ha puesto en pausa. Puedes leer, jugar y ayudar al clan como siempre.', 403, { mutedUntil: limits.mutedUntil });
    if (!now.open) throw new AppError('clan_closed', 'El chat está cerrado. Puedes leer.', 403, { next: now.next });
    if (inClass(userId)) throw new AppError('clan_in_class', 'Estás en una partida de clase. Cuando acabe, sigues.', 403);
    if (kind === 'own') {
      if (!canOwn(state, userId, limits)) throw new AppError('clan_phrases_only', 'Ahora se escribe con las frases.', 403);
      const pausedUntil = ctx.services.crosswordMessages?.pausedUntil(userId);
      if (pausedUntil) throw errors.rateLimited('Un descanso de 15 minutos para escribir. Las frases las tienes ahí.', { reason: 'paused', pausedUntil });
    }

    const wait = pace().wait(groupId, userId, kind);
    if (wait > 0) throw slow(wait);
    if (sql.today.get(userId, groupId, spainMs(`${gameDay(ctx.now())} 00:00`)) >= RULES.perDay) throw slow(msUntilNextGameDay(ctx.now()), 'Por hoy ya has escrito mucho. Mañana, más.');

    const saved = { phrase: () => phrases().parse(user, body), emote: () => parseEmote(userId, body), game: () => parseCard(userId, groupId, body), own: () => (read.ok ? read.text : null) }[kind]();
    if (kind === 'own' && !read.ok) {
      if (read.action === 'format') throw wrong(read.reason, read.message);
      if (read.action === 'ask') throw new AppError('clan_ask', read.message, 409);
      throw stopped(user, state, body, read);
    }
    const key = kind === 'own' ? `own ${read.text.toLocaleLowerCase('es')}` : `${kind} ${JSON.stringify(saved)}`, greeting = kind === 'phrase' && phrases().isGreeting(saved.id);
    if (pace().repeated(groupId, userId, key, greeting)) throw wrong('same', 'Eso ya lo has dicho.');

    const id = ctx.tx(() => {
      const mid = store({ groupId, userId, kind, body: saved, look: read?.look ? 1 : 0 });
      if (!live()?.isWatching(groupId, state.group.teacherId)) sql.unseen.run(ctx.now(), groupId);
      return mid;
    });
    pace().add(groupId, userId, { kind, key, greeting, text: kind === 'own' ? read.text : null });
    if (cid) pace().setCid(userId, `${groupId} ${cid}`, id);
    if (kind === 'game') cards().track({ id, groupId, userId, at: ctx.now() }, saved);
    return { id, deliver: () => deliver(groupId, id, userId) };
  }
  function parseEmote(userId, id) {
    const { emotes, control } = ctx.services, emote = typeof id === 'string' ? emotes.find(id) : null;
    if (!emote || !control.isEmotesOn()) throw errors.validation('Ese emote ahora no se puede mandar.', { field: 'body' });
    if (emote.pica) throw new AppError('emote_not_here', 'Ese emote es para las partidas. Aquí podría sentarle mal a alguien.', 400);
    if (!emotes.has(userId, id)) throw new AppError('emote_locked', `«${emote.name}» todavía no es tuyo.`, 403);
    return emote.id;
  }
  function parseCard(userId, groupId, body) {
    const card = cards().parse(userId, body), ask = card.ask === null ? null : sql.get.get(card.ask, groupId);
    return { ...card, ask: ask?.user_id === userId && ask.kind === 'phrase' ? ask.id : null };
  }

  /** Lo que escribe el profe: a cualquier hora, también cerrado. Su texto, o una de sus frases, que se guarda ya puesta. `pin`: fijo hasta que acabe mañana. */
  function sayAsTeacher(user, state, { text = null, phrase = null, v: value = null, pin = false }) {
    const raw = phrase === null ? v.string(text, 'mensaje', { field: 'text', trim: false, max: 2000 }) : phrases().text(phrases().parse({ id: user.id, isTeacher: true }, { id: phrase, v: value }));
    const read = checkChat(raw, { teacher: true });
    if (!read.ok) throw read.action === 'format' ? wrong(read.reason, read.message) : new AppError('message_stopped', read.message, 400, { reason: read.reason });
    const groupId = state.group.id;
    const id = ctx.tx(() => {
      const mid = store({ groupId, userId: user.id, kind: 'teacher', body: read.text });
      if (pin) sql.pin.run(mid, spainMs(`${gameDay(ctx.now() + msUntilNextGameDay(ctx.now()) + DAY_MS + 3_600_000)} 00:00`), groupId);
      return mid;
    });
    return { id, deliver: () => deliver(groupId, id, user.id) };
  }

  /** Un aviso del juego en el chat: { id: 'mission' | 'named' | 'level', …datos }. Sin nadie dentro. El punto lo manda quien lo llama. */
  function system(groupId, what) {
    const state = access().stateOf(groupId);
    if (!state.chatOn) return;
    const id = store({ groupId, userId: state.group.teacherId, kind: 'system', body: what });
    live()?.send(groupId, { t: 'clan_msg', m: toMessage(sql.get.get(id, groupId)) });
  }

  // ───────────────────────── quejarse, pedir ayuda y borrar lo suyo ─────────────────────────

  /** Un mensaje que esa persona puede ver; si no, 404. */
  function requireSeen(user, groupId, id) {
    const { group } = access().check(user, groupId, 'chat'), row = sql.get.get(id, groupId);
    if (!row || row.kind === 'help' || row.created_at < since(user.id, groupId) || !(row.status === 'sent' || (row.user_id === user.id && row.status === 'hidden'))) throw errors.notFound('Ese mensaje ya no está.');
    return { row, group };
  }

  /** «Esto no me ha gustado». Deja de ver TODO lo de esa persona hasta que el profe lo mire; con dos quejas, se esconde a la clase. Quien lo escribió no nota nada. */
  function report(user, groupId, id) {
    const { row, group } = requireSeen(user, groupId, id);
    if (row.user_id === user.id || row.kind === 'teacher' || row.kind === 'system') throw errors.validation('Ese mensaje no se puede marcar.', { field: 'id' });
    const hide = ctx.tx(() => {
      if (!sql.report.run(id, user.id, ctx.now()).changes) return null;
      complaints().add(row.user_id, user.id);
      // si el profe ya dijo «Dejarlo», las nuevas le llegan, pero ya no lo esconden
      if (row.status !== 'sent' || row.reviewed_at !== null || sql.hiders.get({ id, from: spainMs(`${gameDay(ctx.now())} 00:00`) }) < RULES.hideAt) return false;
      sql.setStatus.run({ id, status: 'hidden', at: null });
      return true;
    });
    if (hide === null) return { ok: true };
    live()?.toUser(groupId, user.id, { t: 'clan_gone', ids: sql.idsOf.all(groupId, row.user_id, since(user.id, groupId)) });
    if (hide) live()?.send(groupId, { t: 'clan_gone', ids: [id] }, { except: [row.user_id, group.teacherId] });
    alertTeacher(group, 'report', false);
    return { ok: true };
  }

  /** «Quiero hablar con mi profe»: sin escribir nada, también cerrado, en pausa o silenciado. Uno pendiente a la vez. */
  function help(user, groupId) {
    const { group, teacher } = access().check(user, groupId, 'chat');
    if (teacher) throw errors.validation('Este botón es para la clase.');
    if (!sql.helpWaits.get(groupId, user.id)) {
      store({ groupId, userId: user.id, kind: 'help', body: '', status: 'stopped', reason: 'help', level: 'media' });
      alertTeacher(group, 'help', false);
    }
    return { ok: true, message: HELP_SAYS };
  }

  /** Borra lo suyo para todos; su profe lo sigue viendo. */
  function removeOwn(user, groupId, id) {
    const { row } = requireSeen(user, groupId, id);
    if (row.user_id !== user.id || row.kind === 'system') throw errors.notFound('Ese mensaje ya no está.');
    sql.setStatus.run({ id, status: 'self_removed', at: ctx.now() });
    cards().forget(id);
    live()?.send(groupId, { t: 'clan_gone', ids: [id] });
    return { ok: true };
  }

  /** El profe está mirando: la semana vuelve a empezar y, si se había pasado a frases, su texto vuelve. */
  function look(groupId) { if (sql.look.run(groupId).changes) tellSoon(groupId); }

  // ───────────────────────── limpieza y reloj ─────────────────────────

  /** §22. Se limpia también al arrancar, antes de enseñar nada. */
  function purge() {
    const now = ctx.now();
    return ctx.tx(() => {
      let gone = sql.purge.run({ open: now - RULES.keepOpenDays * DAY_MS, marked: now - RULES.keepMarkedDays * DAY_MS, plain: now - RULES.keepDays * DAY_MS }).changes;
      for (const { groupId, n } of sql.crowded.all(RULES.maxPerClass)) gone += sql.trim.run(groupId, n - RULES.maxPerClass).changes;
      return gone;
    });
  }
  const last = new Map();
  /** Cada 15 s: a los chats que alguien tiene abiertos, si ha cambiado algo (abre, cierra, pasa a frases). */
  function tick() {
    const groups = live()?.openGroups() ?? [];
    for (const groupId of last.keys()) if (!groups.includes(groupId)) last.delete(groupId);
    for (const groupId of groups) {
      const state = access().stateOf(groupId), key = JSON.stringify([openState(state), Boolean(state.chat) && ownNow(state)]), before = last.get(groupId);
      last.set(groupId, key);
      if (before !== undefined && before !== key) live().state(groupId);
    }
    pace().sweep();
  }
  function init() {
    purge();
    const safely = (fn, what) => () => { try { fn(); } catch (err) { ctx.log.error(`clan: ${what}:`, err); } };
    const timers = [setInterval(safely(purge, 'no se han podido borrar los mensajes antiguos'), PURGE_EVERY_MS), setInterval(safely(tick, 'fallo en el reloj del chat'), RULES.tickMs)];
    for (const timer of timers) timer.unref();
    ctx.registry.onClose(() => { for (const timer of timers) clearInterval(timer); });
  }

  return {
    init, create, update, open, close, settingsOf, stateFor, view, missed, markRead, setDotOff, hasNew, say, sayAsTeacher, system, report, help, removeOwn, look, purge, tick,
    /** Antes de mirar lo que manda: a quien no es de la clase no se le dice nada más. */
    assertIn: (user, groupId) => access().check(user, groupId, 'chat'),
    requireChat, toMessage, limitsOf, holidaysOf, ownNow, dotOff: (groupId) => sql.dotOff.all(groupId), phraseText: (body) => phrases().text(body),
    alertsFor: (teacherId) => ctx.services.clanChatTeacher.alertsFor(teacherId), unseenFor: (teacherId) => ctx.services.clanChatTeacher.unseenFor(teacherId),
  };
}

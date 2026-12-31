// «Esta pregunta está mal» (docs/AVISOS.md): los avisos de los jugadores y lo que hace con ellos el profe: editar la pregunta, apagarla o decir que está bien.
//
// Una pregunta del juego la cambia cualquier profe y vale para todo el juego: el cambio se guarda en question_fixes y lo aplica services/packs.js encima de lo
// publicado. Las de un paquete de profe solo las ve su autor, que las arregla en su editor de siempre. Las reglas de lo que se puede escribir: lib/questionFixes.js.
import { answerText, rightAnswer } from '../../shared/formats.js';
import { REPORT_LIMITS, REPORT_REASON_IDS, REPORT_TEXTS, applyChanges, editableKeys, fixedNotes } from '../../shared/question-reports.js';
import { gameDay, toIso } from '../lib/dates.js';
import { errors } from '../lib/errors.js';
import { checkChange, hashOf, markOf, missingWithout } from '../lib/questionFixes.js';
import { v } from '../lib/validate.js';

const TEXTS = Object.freeze({
  gone: 'No encontramos esa pregunta.',
  meanwhile: 'Otro profe acaba de cambiar esta pregunta. Mira cómo ha quedado.',
  tooFew: 'No se puede apagar: a este planeta le quedarían muy pocas preguntas de esta dificultad. Puedes editarla.',
  useEditor: 'Esta pregunta es de un paquete tuyo: se cambia en su editor.',
});
const ID_MAX = 80;
/** 'custom:12:345' → { packId: 'custom:12', number: 12, question: 345 }, o null si no es de un paquete de profe. */
function ownPlace(questionId) {
  const [, number, question] = /^custom:(\d{1,15}):(\d{1,15})$/.exec(questionId) ?? [];
  return question === undefined ? null : { packId: `custom:${number}`, number: Number(number), question: Number(question) };
}
/** Lo que se devuelve al escribir para saber que nadie la ha tocado entre medias: la huella de la que sale ahora y si está apagada. */
const versionOf = (q, off) => `${hashOf(q)}${off ? '-off' : ''}`;

/** @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, limiter: any, registry: any, services: any }} ctx */
export default function createQuestionReportsService(ctx) {
  const { db } = ctx;
  const IDS = 'question_id IN (SELECT value FROM json_each(@ids))';
  const sql = {
    mine: db.prepare('SELECT content_hash AS hash FROM question_reports WHERE user_id = ? AND question_id = ?'),
    today: db.prepare('SELECT COUNT(*) FROM question_reports WHERE user_id = ? AND day = ?').pluck(),
    add: db.prepare(`INSERT INTO question_reports (user_id, question_id, pack_id, reason, content_hash, day, created_at, closed_at) VALUES (@userId, @questionId, @packId, @reason, @hash, @day, @now, @closedAt)
      ON CONFLICT (user_id, question_id) DO UPDATE SET reason = excluded.reason, content_hash = excluded.content_hash, day = excluded.day, created_at = excluded.created_at, closed_at = excluded.closed_at`),
    close: db.prepare('UPDATE question_reports SET closed_at = ? WHERE question_id = ? AND closed_at IS NULL'),
    openIds: db.prepare('SELECT DISTINCT question_id FROM question_reports WHERE closed_at IS NULL').pluck(),
    open: db.prepare('SELECT question_id AS id, COUNT(*) AS n, MAX(created_at) AS last FROM question_reports WHERE closed_at IS NULL GROUP BY question_id'),
    reached: db.prepare(`SELECT 1 FROM seen_questions WHERE user_id = @userId AND question_id = @questionId
      UNION ALL SELECT 1 FROM class_group_members m JOIN class_groups g ON g.id = m.group_id JOIN custom_packs p ON p.user_id = g.teacher_id WHERE m.user_id = @userId AND p.id = @number LIMIT 1`).pluck(),
    ownPacks: db.prepare('SELECT p.id FROM custom_packs p JOIN users u ON u.id = p.user_id WHERE p.user_id = ? AND u.is_teacher = 1').pluck(),
    ownQuestion: db.prepare('SELECT 1 FROM custom_questions q JOIN custom_packs p ON p.id = q.pack_id JOIN users u ON u.id = p.user_id WHERE q.id = ? AND q.pack_id = ? AND p.user_id = ? AND u.is_teacher = 1').pluck(),
    totals: db.prepare(`SELECT question_id AS id, SUM(closed_at IS NULL) AS open, SUM(closed_at IS NOT NULL) AS before, MAX(created_at) AS last, MAX(CASE WHEN closed_at IS NULL THEN created_at END) AS lastOpen
      FROM question_reports WHERE ${IDS} GROUP BY question_id`),
    reasons: db.prepare(`SELECT question_id AS id, reason, COUNT(*) AS n FROM question_reports WHERE closed_at IS NULL AND ${IDS} GROUP BY question_id, reason`),
    // Quién ha avisado, los últimos primero. El «nombre en clase», solo de alumnos de una clase de quien mira.
    people: db.prepare(`SELECT * FROM (SELECT r.question_id AS id, u.username, r.reason, r.created_at AS at, ROW_NUMBER() OVER (PARTITION BY r.question_id ORDER BY r.created_at DESC, r.user_id) AS place,
        (SELECT MIN(m.alias) FROM class_group_members m JOIN class_groups g ON g.id = m.group_id WHERE m.user_id = r.user_id AND g.teacher_id = @viewerId) AS alias
      FROM question_reports r JOIN users u ON u.id = r.user_id WHERE r.closed_at IS NULL AND r.${IDS}) WHERE place <= ${REPORT_LIMITS.people} ORDER BY place`),
    fixes: db.prepare('SELECT question_id AS questionId, base_hash AS baseHash, off, changes, updated_at AS updatedAt FROM question_fixes'),
    fixInfo: db.prepare('SELECT f.updated_at AS at, u.username AS by FROM question_fixes f LEFT JOIN users u ON u.id = f.updated_by WHERE f.question_id = ?'),
    saveFix: db.prepare(`INSERT INTO question_fixes (question_id, pack_id, base_hash, off, changes, updated_by, created_at, updated_at) VALUES (@questionId, @packId, @baseHash, @off, @changes, @userId, @now, @now)
      ON CONFLICT (question_id) DO UPDATE SET pack_id = excluded.pack_id, base_hash = excluded.base_hash, off = excluded.off, changes = excluded.changes, updated_by = excluded.updated_by, updated_at = excluded.updated_at`),
    dropFix: db.prepare('DELETE FROM question_fixes WHERE question_id = ?'),
  };

  // ───────────────────────── avisar ─────────────────────────

  /**
   * Un aviso. Nunca devuelve nada de la pregunta. Repetirlo no falla ni suma, salvo que la pregunta haya cambiado desde entonces.
   * De una que el profe ya ha cambiado puede avisar quien aún ve la de antes (unos deberes ya mandados, una partida empezada): se guarda como visto, y podrá avisar de la nueva.
   * @param {object} user User interno @param {{ questionId: string, reason: string, rev?: string }} input rev: la versión que vio (reportRev) @returns {{ ok: true, already: boolean }}
   */
  function report(user, input) {
    // Se cuentan todas las peticiones, pero lo que esté mal se dice con su motivo.
    const pace = ctx.limiter.hit('question-report', user.id, { windowMs: 60_000, max: REPORT_LIMITS.perMinute });
    const body = v.object(input);
    const questionId = v.string(body.questionId, 'pregunta', { field: 'questionId', min: 1, max: ID_MAX });
    const reason = v.oneOf(body.reason, 'motivo', REPORT_REASON_IDS, { field: 'reason' }), rev = v.string(body.rev, 'versión', { field: 'rev', max: ID_MAX, default: '' });
    ctx.services.control.assertReports(user);
    const { questions, packs } = ctx.services, q = questions.getQuestion(questionId), own = ownPlace(questionId);
    if (own ? !q || !reaches(user, questionId, own) : !q) {
      if (own) return { ok: true, already: false };                    // de un paquete que no le toca: ni se apunta ni se le dice si existe
      throw errors.notFound(TEXTS.gone);
    }
    const now = hashOf(q), isOld = packs.isQuestionOff(questionId) || (rev !== '?' && Boolean(packs.fixOf(questionId)) && rev !== markOf(packs.original(questionId), q)), had = sql.mine.get(user.id, questionId)?.hash;
    const hash = isOld ? `vieja ${rev}` : now, day = gameDay(ctx.now()), already = had === hash || (isOld && had === now);
    if (!already && !user.isTeacher && sql.today.get(user.id, day) >= REPORT_LIMITS.perDay) throw errors.rateLimited(REPORT_TEXTS.limit, { reason: 'daily_limit' });
    if (!pace.allowed) throw errors.rateLimited(undefined, { retryAfterSeconds: Math.ceil(pace.retryAfterMs / 1000) });
    if (!already) sql.add.run({ userId: user.id, questionId, packId: q.packId, reason, hash, day, now: ctx.now(), closedAt: isOld ? ctx.now() : null });
    return { ok: true, already };
  }

  /** ¿Ha podido ver esa pregunta de un paquete? La ha contestado, lo puede jugar o es alumno de quien lo hizo. */
  const reaches = (user, questionId, { packId, number }) => ctx.services.customPacks.describe(packId, user.id) !== null || sql.reached.get({ userId: user.id, questionId, number }) !== undefined;

  // ───────────────────────── lo que ve el profe ─────────────────────────

  /** ¿Le toca a ese profe? Las del juego, a todos; las de un paquete, a su autor. Devuelve un filtro para muchas. */
  function seenBy(viewerId) {
    const { packs, questions } = ctx.services, own = new Set(sql.ownPacks.all(viewerId));
    return (id) => (packs.original(id) ? true : own.has(ownPlace(id)?.number) && questions.getQuestion(id) !== null);
  }

  /** Las que tocó el profe y el juego trae ahora cambiadas: sale la nueva, y hasta que alguien diga «Vale» están por mirar. */
  const staleIds = () => ctx.services.packs.staleIds();
  /** Cuántas preguntas tiene por mirar (el número del Panel): con avisos, o cambiadas por el juego. */
  function pendingCount(viewerId) {
    const ids = new Set([...sql.openIds.all(), ...staleIds()]);
    return ids.size ? [...ids].filter(seenBy(viewerId)).length : 0;
  }

  /** Nombre y aspecto de su planeta o paquete. */
  const lookOf = (packId) => ctx.services.packs.get(packId) ?? ctx.services.customPacks.lookOf(packId);
  const zonesOf = (q) => (q.t === 'tap' ? ctx.services.maps.list().maps.find((map) => map.id === q.map)?.zones.map(({ key, n, name }) => ({ key, n, name })) ?? [] : null);
  /** Como la entiende el editor de los paquetes. Una vieja que ya no se puede pintar no estropea la lista. */
  function editorView(q) {
    return ctx.services.customPacks.editorView(q, { id: q.id, position: null });
  }
  function mineOf({ original, row }) {
    try {
      const changes = JSON.parse(row.changes);
      return changes ? editorView(applyChanges(original, changes)) : null;
    } catch {
      return null;
    }
  }

  /** Las preguntas de esos ids, con sus avisos y su cambio (Item, docs/AVISOS.md §4.2). @param {number} viewerId @param {string[]} ids */
  function itemsOf(viewerId, ids) {
    const { packs, questions, maps } = ctx.services, bound = { ids: JSON.stringify(ids) };
    const totals = new Map(sql.totals.all(bound).map((row) => [row.id, row]));
    const reasons = Map.groupBy(sql.reasons.all(bound), ({ id }) => id), people = Map.groupBy(sql.people.all({ ...bound, viewerId }), ({ id }) => id);
    return ids.map((id) => {
      const q = questions.getQuestion(id), look = lookOf(q.packId), own = ownPlace(id), fix = own ? null : packs.fixOf(id), info = fix && sql.fixInfo.get(id), had = totals.get(id);
      const off = packs.isQuestionOff(id), changed = Boolean(fix?.changes), named = maps.named(q);
      return {
        id, packId: q.packId, packName: look?.name ?? '', emoji: look?.emoji ?? '🪐', colors: look?.colors ?? [], style: look?.style ?? 'rings', t: q.t, d: q.d, custom: Boolean(own),
        editPath: own && `#/paquetes/${own.number}?pregunta=${own.question}`,
        state: off ? 'off' : changed ? 'changed' : 'original', stale: Boolean(fix?.stale), version: versionOf(q, off),
        question: editorView(q), original: changed ? editorView(fix.original) : null, mine: fix?.stale ? mineOf(fix) : null,
        editable: own ? [] : editableKeys(q), notes: own ? [] : fixedNotes(q), zones: zonesOf(q),
        text: q.q, options: q.t === 'multiple' ? [...q.o] : null, answer: answerText(named, rightAnswer(q)), explanation: q.x ?? '',
        reports: {
          open: had?.open ?? 0, before: had?.before ?? 0, reasons: Object.fromEntries((reasons.get(id) ?? []).map(({ reason, n }) => [reason, n])),
          people: (people.get(id) ?? []).map(({ username, alias, reason, at }) => ({ username, alias: alias ?? null, reason, at: toIso(at) })),
        },
        lastAt: toIso(had?.lastOpen ?? had?.last ?? null), changedAt: toIso(info?.at ?? null), changedBy: info?.by ?? null,
      };
    });
  }
  const itemOf = (viewerId, id) => itemsOf(viewerId, [id])[0];

  /**
   * Las listas del Panel. `open`: por mirar; primero las que el juego trae cambiadas y luego las más avisadas. `fixed`: las cambiadas y las apagadas, por fecha.
   * @param {number} viewerId @param {{ list: 'open'|'fixed', after: number }} how `after`: cuántas se han visto ya
   */
  function list(viewerId, { list: which, after }) {
    const { packs, control } = ctx.services, sees = seenBy(viewerId);
    const stale = new Set(staleIds()), told = sql.open.all(), rest = [...stale].filter((id) => !told.some((one) => one.id === id)).map((id) => ({ id, n: 0, last: 0 }));
    const open = [...told, ...rest].filter(({ id }) => sees(id)).sort((a, b) => stale.has(b.id) - stale.has(a.id) || b.n - a.n || b.last - a.last || (a.id < b.id ? -1 : 1));
    const fixed = sql.fixes.all().filter(({ questionId }) => packs.original(questionId)).sort((a, b) => b.updatedAt - a.updatedAt || (a.questionId < b.questionId ? -1 : 1));
    const all = which === 'fixed' ? fixed.map(({ questionId }) => questionId) : open.map(({ id }) => id), until = after + REPORT_LIMITS.listed;
    return { on: control.isReportsOn(), counts: { open: open.length, fixed: fixed.length }, items: itemsOf(viewerId, all.slice(after, until)), next: until < all.length ? until : null };
  }

  /** La pregunta existe y le toca a ese profe. Una de un paquete ajeno «no existe». */
  function assertSeen(viewerId, id) {
    if (ctx.services.packs.original(id)) return;
    const own = ownPlace(id);
    if (!own || !sql.ownQuestion.get(own.question, own.number, viewerId)) throw errors.notFound(TEXTS.gone);
  }

  function get(viewerId, id) {
    assertSeen(viewerId, id);
    return itemOf(viewerId, id);
  }

  // ───────────────────────── lo que hace el profe ─────────────────────────

  /** Solo las del juego se cambian aquí. @returns {{ original: object, fix: object|null, off: boolean }} */
  function changeable(viewerId, id) {
    assertSeen(viewerId, id);
    const { packs } = ctx.services, original = packs.original(id), own = ownPlace(id);
    if (!original) throw errors.conflict(TEXTS.useEditor, { reason: 'use_editor', editPath: `#/paquetes/${own.number}?pregunta=${own.question}` });
    return { original, fix: packs.fixOf(id), off: packs.isQuestionOff(id) };
  }

  /** ¿Es la que tenía delante? Si otro profe la ha tocado, se le enseña cómo está. */
  function assertVersion(viewerId, id, version) {
    const { packs } = ctx.services;
    if (version !== versionOf(packs.current(id), packs.isQuestionOff(id))) throw errors.conflict(TEXTS.meanwhile, { reason: 'changed_meanwhile', item: itemOf(viewerId, id) });
  }
  const readVersion = (body) => v.string(body.version, 'versión', { field: 'version', min: 1, max: ID_MAX });

  /** ¿Lo guardado ya es justo eso? Entonces no hay nada que cambiar. */
  const isSame = (fix, { off, changes }) => (fix ? !fix.stale && fix.off === off && Boolean(fix.row.off) === off && (fix.changes || off) && (fix.row.changes ?? null) === (changes && JSON.stringify(changes)) : !off && !changes);

  /**
   * Escribe cómo queda una pregunta y lo aplica. Todo o nada: si falla la base, en memoria sigue lo de antes.
   * @param {{ off: boolean, changes: object|null }} next sin nada de lo uno ni de lo otro, vuelve a ser la publicada @param {{ seen?: boolean }} [o] seen: sus avisos quedan vistos
   */
  function write(viewerId, original, next, { seen = false } = {}) {
    const { packs, games, control } = ctx.services, { id, packId } = original, now = ctx.now();
    const rows = ctx.tx(() => {
      games.keepQuestion(packs.current(id));
      if (next.off || next.changes) sql.saveFix.run({ questionId: id, packId, baseHash: hashOf(original), off: next.off ? 1 : 0, changes: next.changes && JSON.stringify(next.changes), userId: viewerId, now });
      else sql.dropFix.run(id);
      if (seen) sql.close.run(now, id);
      return sql.fixes.all();
    });
    packs.setFixes(rows);
    control.applyChange();
  }

  /** «Editar»: guarda los campos que vengan, la enciende y da sus avisos por vistos. @param {{ version: string, change: object }} input */
  function edit(viewerId, id, input) {
    const { original, fix } = changeable(viewerId, id), body = v.object(input), version = readVersion(body);
    const checked = checkChange(original, fix?.changes ?? null, v.object(body.change, 'cambios', { field: 'change' }), ctx.services.packs.rules);
    const next = { off: false, changes: checked.changes ?? null };
    if (!checked.errors && isSame(fix, next)) {
      sql.close.run(ctx.now(), id);
      return itemOf(viewerId, id);
    }
    assertVersion(viewerId, id, version);
    if (checked.errors) throw errors.validation(checked.errors[0].message, { field: checked.errors[0].field, errors: checked.errors });
    write(viewerId, original, next, { seen: true });
    return itemOf(viewerId, id);
  }

  /** Apagarla (y dar sus avisos por vistos) o volver a encenderla. Conserva lo editado. @param {{ version: string, off: boolean }} input */
  function setOff(viewerId, id, input) {
    const { original, fix, off } = changeable(viewerId, id), body = v.object(input), version = readVersion(body), wanted = v.boolean(body.off, 'apagada', { field: 'off' });
    const next = { off: wanted, changes: fix?.changes ?? null };
    // Una que no se pudo apagar al arrancar (a su planeta le quedarían pocas) tiene la fila pero está encendida: encenderla es quitarle la marca.
    if (wanted === off && Boolean(fix?.row.off && !fix.stale) === wanted) {
      if (wanted) sql.close.run(ctx.now(), id);
      return itemOf(viewerId, id);
    }
    assertVersion(viewerId, id, version);
    const pack = ctx.services.packs.get(original.packId);
    if (wanted && missingWithout(pack.questions, original, pack)) throw errors.conflict(TEXTS.tooFew, { reason: 'too_few' });
    write(viewerId, original, next, { seen: wanted });
    return itemOf(viewerId, id);
  }

  /** «Volver a la original», encendida. También es el «Vale» de cuando el juego trae ya otra. @param {{ version: string }} input */
  function restore(viewerId, id, input) {
    const { original, fix } = changeable(viewerId, id), version = readVersion(v.object(input));
    if (fix) {
      assertVersion(viewerId, id, version);
      write(viewerId, original, { off: false, changes: null });
    }
    return itemOf(viewerId, id);
  }

  /** «Está bien»: sus avisos quedan vistos. Vale también para las de un paquete suyo. */
  function dismiss(viewerId, id) {
    assertSeen(viewerId, id);
    sql.close.run(ctx.now(), id);
    return itemOf(viewerId, id);
  }

  function init() {
    ctx.registry.addMeNotice('questionReports', (user) => (user.isTeacher ? pendingCount(user.id) : null));
  }

  return { report, list, get, edit, setOff, restore, dismiss, pendingCount, init };
}

// Deberes de «Mis clases» (docs/CLASES.md): el profe los prepara con preguntas FIJADAS (se guarda copia), los
// manda a uno o varios grupos y ve los resultados; el alumno los hace como partida individual (modo 'homework').
// Los intentos (empezar, guardar cada respuesta, terminar) están en groups/attempts.js.
import { DIFFICULTIES, DIFFICULTY_IDS, GROUPS } from '../../shared/constants.js';
import { FORMATS_VERSION, answerText, formatsLevel, isNewFormat, rightAnswer } from '../../shared/formats.js';
import { HANDS_KEYS, isHands, solutionOf } from '../../shared/hands.js';
import { textWithSound } from '../../shared/sounds.js';
import { parseJson } from '../db/index.js';
import { distributionCells, distributionOf } from '../lib/answerStats.js';
import { errors } from '../lib/errors.js';
import { addDays, gameDay, isDay, toIso } from '../lib/dates.js';
import { createRng } from '../lib/rng.js';
import { v } from '../lib/validate.js';
import { tablesToCsv } from './classReports.js';
import { createAttempts } from './groups/attempts.js';
import { ASSIGNED_SQL, byName, parseText, percent, reasonError, summarizeAttempts } from './groups/common.js';
import { isTap } from './maps.js';
import { mixFormats, takeTurns } from './questions.js';

const MAX_PACKS = 60;
const DONE_SHOWN = 20;            // deberes ya hechos que ve el alumno
const ANY_COUNT = 1_000_000;      // pickQuestions: «todas las que haya»
const SUMMARY_COLUMNS = `h.id, h.group_id AS groupId, h.title, h.packs, h.pack_ids AS packIds, h.difficulty, h.question_count AS questionCount,
  h.due_day AS dueDay, h.repeatable, h.closed_at AS closedAt, h.created_at AS createdAt, instr(h.questions, '"snd":') > 0 AS withSounds`;

const packIdsOf = (value) => v.array(value, 'planetas', { field: 'packIds', min: 1, max: MAX_PACKS, unique: true, of: (id, name) => v.string(id, name, { field: 'packIds', min: 1, max: 40 }) });
const questionId = (field) => (id, name) => v.string(id, name, { field, min: 1, max: 80 });

/** Lo que hay que copiar de una pregunta según su tipo (los dibujos, el mapa y el sonido los copian images.copyOf y sounds.copyOf). */
const COPIED = { multiple: ['o'], truefalse: [], match: ['l', 'r'], order: ['o', 'ends'], write: ['kind', 'unit', 'ok'], tap: [], ...HANDS_KEYS };
const contentOf = (q) => Object.fromEntries((COPIED[q.t] ?? COPIED.multiple).filter((key) => q[key] !== undefined && q[key] !== null).map((key) => [key, q[key]]));

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, gateway: any, services: any, registry: any }} ctx
 */
export default function createHomeworkService(ctx) {
  const { db } = ctx;
  const attempts = createAttempts(ctx);
  // Lo que un alumno tiene mandado: grupos cuyo profe sigue siendo de profe.
  const OF_STUDENT = `FROM class_group_members m JOIN class_groups g ON g.id = m.group_id JOIN users t ON t.id = g.teacher_id AND t.is_teacher = 1
    JOIN homework h ON h.group_id = g.id`;
  const sql = {
    insert: db.prepare(`INSERT INTO homework (group_id, title, pack_ids, packs, difficulty, question_ids, questions, question_count, due_day, repeatable, created_at)
      VALUES (@groupId, @title, @packIds, @packs, @difficulty, @questionIds, @questions, @questionCount, @dueDay, @repeatable, @now)`),
    count: db.prepare('SELECT COUNT(*) AS n FROM homework WHERE group_id = ?'),
    owned: db.prepare(`SELECT ${SUMMARY_COLUMNS} FROM homework h JOIN class_groups g ON g.id = h.group_id WHERE h.id = ? AND g.teacher_id = ?`),
    questions: db.prepare('SELECT questions FROM homework WHERE id = ?'),
    listOfGroup: db.prepare(`SELECT ${SUMMARY_COLUMNS}, COALESCE(s.members, 0) AS memberCount, COALESCE(s.done, 0) AS doneCount, COALESCE(s.open, 0) AS openCount, s.avgBest
      FROM homework h LEFT JOIN (SELECT homeworkId, COUNT(*) AS members, SUM(done) AS done, SUM(attempts > 0 AND NOT done) AS open, AVG(bestPct) AS avgBest
        FROM (${ASSIGNED_SQL}) GROUP BY homeworkId) s ON s.homeworkId = h.id
      WHERE h.group_id = @groupId AND (@id IS NULL OR h.id = @id) ORDER BY h.id DESC`),
    update: db.prepare('UPDATE homework SET title = @title, due_day = @dueDay, repeatable = @repeatable, closed_at = @closedAt WHERE id = @id'),
    remove: db.prepare('DELETE FROM homework WHERE id = ?'),
    finishedAttempts: db.prepare('SELECT id, finished_at AS finishedAt FROM homework_attempts WHERE homework_id = ? AND finished_at IS NOT NULL'),
    setLate: db.prepare('UPDATE homework_attempts SET late = ? WHERE id = ?'),
    // Una fila por alumno e intento. Las respuestas solo hacen falta del primer intento y del abierto.
    results: db.prepare(`SELECT m.user_id AS userId, m.alias, u.username, u.equipped_avatar AS avatar, a.number, a.correct, a.total, a.late,
        a.finished_at AS finishedAt, CASE WHEN a.number = 1 OR a.finished_at IS NULL THEN a.answers END AS answers
      FROM class_group_members m JOIN users u ON u.id = m.user_id LEFT JOIN homework_attempts a ON a.homework_id = @id AND a.user_id = m.user_id
      WHERE m.group_id = @groupId AND (a.id IS NOT NULL OR m.joined_day <= @dueDay) ORDER BY m.user_id, a.number`),

    ofStudent: db.prepare(`SELECT ${SUMMARY_COLUMNS}, g.name AS groupName, COUNT(a.id) AS attempts, MAX(a.finished_at IS NOT NULL) AS done,
        MAX(CASE WHEN a.finished_at IS NOT NULL THEN a.correct END) AS bestCorrect, MAX(a.finished_at) AS finishedAt,
        (SELECT json_array_length(o.answers) FROM homework_attempts o WHERE o.homework_id = h.id AND o.user_id = m.user_id AND o.finished_at IS NULL) AS openAnswered
      ${OF_STUDENT} LEFT JOIN homework_attempts a ON a.homework_id = h.id AND a.user_id = m.user_id
      WHERE m.user_id = ? GROUP BY h.id
      HAVING MAX(a.finished_at IS NOT NULL) = 1 OR (h.closed_at IS NULL AND (COUNT(a.id) > 0 OR m.joined_day <= h.due_day))`),
    pending: db.prepare(`SELECT COUNT(*) AS n ${OF_STUDENT}
      WHERE m.user_id = @userId AND h.closed_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM homework_attempts a WHERE a.homework_id = h.id AND a.user_id = @userId AND a.finished_at IS NOT NULL)
        AND (m.joined_day <= h.due_day OR EXISTS (SELECT 1 FROM homework_attempts a WHERE a.homework_id = h.id AND a.user_id = @userId))`),
    ofMember: db.prepare(`SELECT h.id, h.title, h.due_day AS dueDay, a.number, a.correct, a.total, a.late, a.finished_at AS finishedAt
      FROM class_group_members m JOIN homework h ON h.group_id = m.group_id LEFT JOIN homework_attempts a ON a.homework_id = h.id AND a.user_id = m.user_id
      WHERE m.group_id = ? AND m.user_id = ? AND (a.id IS NOT NULL OR m.joined_day <= h.due_day) ORDER BY h.id DESC, a.number`),
  };

  const today = () => gameDay(ctx.now());

  // ───────────────────────── preparar (profe) ─────────────────────────

  /** Nombre y aspecto de un planeta (cualquiera del juego que esté encendido) o de un paquete propio del profe. Lanza si no vale. */
  function describePack(teacherId, packId) {
    const { packs, customPacks, control } = ctx.services;
    const pack = packs.get(packId);
    if (pack) control.assertPackOn(packId, { teacher: true });
    if (pack) return { id: pack.id, name: pack.name, emoji: pack.emoji, colors: pack.colors, style: pack.style, custom: false };
    if (!packId.startsWith('custom:')) throw errors.validation('Uno de los planetas elegidos no existe.', { field: 'packIds' });
    const own = customPacks.requirePlayable(teacherId, packId);
    return { id: own.id, name: own.name, emoji: own.emoji, colors: own.colors, style: own.style, custom: true };
  }

  const describePacks = (teacherId, packIds) => packIds.map((id) => describePack(teacherId, id));

  /** Todas las preguntas de esos paquetes con esa dificultad, barajadas. Las de sonido, solo si están encendidas en el Panel del profe. */
  const poolOf = (teacherId, packIds, difficulty, { formats = FORMATS_VERSION, sounds = true } = {}) => ctx.services.questions.pickQuestions({
    userId: teacherId, packIds, difficulty, count: ANY_COUNT, avoidSeen: false, formats, sounds: sounds && ctx.services.control.isSoundsOn(), mix: false,
  });

  /** Dificultad de unos deberes NUEVOS: tiene que estar encendida (los ya mandados se hacen enteros igualmente). */
  function parseDifficulty(value) {
    const difficulty = v.oneOf(value, 'dificultad', DIFFICULTY_IDS, { field: 'difficulty' });
    ctx.services.control.assertDifficulty(difficulty, { teacher: true });
    return difficulty;
  }

  /** Pregunta con su solución y el nombre del paquete (solo para el profe). Las tarjetas de unir y ordenar van en su orden bueno, y al tocar el mapa,
   * `a` y `correct` son los números de las zonas que valen, con sus `names`. Al poner el reloj y al pagar, `a` es la respuesta buena con la forma de una respuesta y
   * `solution`, lo que hace falta para explicarla (docs/HACER.md §3). */
  function teacherQuestion(q, packNames) {
    const { images, sounds, maps } = ctx.services;
    const zones = isTap(q) ? maps.correct(q) : null;
    return {
      id: q.id, packId: q.packId, packName: packNames.get(q.packId) ?? '', d: q.d, t: q.t, q: q.q, o: isNewFormat(q.t) ? null : q.o ?? null, ...images.fields(q),
      ...images.cards(q), ...(q.t === 'write' && { ok: q.ok ?? [] }), a: zones ?? rightAnswer(q), ...(zones && { correct: zones, names: maps.texts(q) }), ...(isHands(q) && { solution: solutionOf(q) }), x: q.x ?? '', ...sounds.fields(q, { solved: true }),
    };
  }

  /**
   * Propone preguntas. `keepIds` conserva las que ya gustan EN SU POSICIÓN (null = hueco por rellenar); las que ya
   * no valgan (otro planeta, otra dificultad, borradas) también se cambian. `formats` es el nivel que sabe enseñar esa pestaña
   * (formatsLevel): las de otros formatos no se proponen. Con sonido, solo si se piden con `withSounds: true` (la casilla «Con preguntas
   * de sonido», apagada de entrada).
   * @returns {{ questions: object[], available: number }}
   */
  function preview(teacherId, input) {
    const packIds = packIdsOf(input.packIds);
    const difficulty = parseDifficulty(input.difficulty);
    const count = v.oneOf(input.count, 'número de preguntas', GROUPS.homeworkCounts, { field: 'count' });
    const keep = v.array(input.keepIds, 'preguntas elegidas', { field: 'keepIds', default: [], max: 100, of: (id, name) => (id === null ? null : questionId('keepIds')(id, name)) });
    const excluded = new Set(v.array(input.excludeIds, 'preguntas descartadas', { field: 'excludeIds', default: [], max: 2000, of: questionId('excludeIds') }));
    const packNames = new Map(describePacks(teacherId, packIds).map((pack) => [pack.id, pack.name]));
    const formats = formatsLevel(input.formats);
    const sounds = v.boolean(input.withSounds, 'con preguntas de sonido', { field: 'withSounds', default: false });
    const pool = poolOf(teacherId, packIds, difficulty, { formats, sounds });
    const byId = new Map(pool.map((q) => [q.id, q]));
    const kept = new Set();
    const slots = Array.from({ length: count }, (_, i) => {
      const q = keep[i] ? byId.get(keep[i]) : null;
      if (!q || kept.has(q.id)) return null;
      kept.add(q.id);
      return q;
    });
    const fresh = pool.filter((q) => !kept.has(q.id) && !excluded.has(q.id));
    const available = kept.size + fresh.length;
    if (available < count) {
      // ¿Con las de sonido llegarían? Entonces se dice cómo ponerlas.
      const { control, questions } = ctx.services;
      const muted = sounds && control.isSoundsOn() ? [] : questions.pickQuestions({
        userId: teacherId, packIds, difficulty, count: ANY_COUNT, avoidSeen: false, formats, sounds: true, mix: false,
      }).filter((q) => q.snd && !excluded.has(q.id));
      const hint = !muted.length ? '' : control.isSoundsOn() ? ' Hay más con sonido: marca «Con preguntas de sonido».' : ' Hay más con sonido, pero están apagadas en el Panel del profe.';
      throw reasonError('not_enough_questions', (available
        ? `Solo quedan ${available} preguntas con esos planetas y esa dificultad. Elige más planetas, otra dificultad o menos preguntas.`
        : 'No hay preguntas con esos planetas y esa dificultad. Prueba con otros.') + hint, { available, soundQuestions: muted.length });
    }
    // En unos deberes solo de paquetes de profe no hay tope de formatos nuevos ni de sonidos: manda lo que haya.
    const onlyTeacherPacks = packIds.every(ctx.services.questions.isProviderPack);
    // Solo con planetas de mapas, la mitad son de tocar, y solo con Tictac y Hucha, 4 de cada 10 son de hacer (y con Compás y sonido, de escuchar): no gastan ese tope.
    const rule = ctx.services.questions.mixOf(packIds, formats, sounds);
    const own = rule.own && Math.max(0, rule.share(count) - slots.filter(rule.own).length);
    const room = onlyTeacherPacks ? Infinity : Math.max(0, rule.cap(count) - slots.filter((q) => isNewFormat(q?.t) && !rule.own?.(q)).length);
    const soundRoom = onlyTeacherPacks ? Infinity : Math.max(0, rule.sounds(count) - slots.filter((q) => q?.snd).length);
    // Quien marca la casilla espera oír algo: en una lista nueva entran primero las de sonido, hasta su tope. Al cambiar una suelta, no: tocaría siempre otra igual.
    const ranked = sounds && !kept.size && !onlyTeacherPacks ? [...fresh.filter((q) => q.snd), ...fresh.filter((q) => !q.snd)] : fresh;
    const turns = takeTurns(ranked, createRng(), { tier: (q) => ranked !== fresh && !q.snd, had: slots }); // por igual de cada planeta, contando las que se quedan
    const added = createRng().shuffle(mixFormats(turns, count - kept.size, room, soundRoom, own, rule.own ?? undefined));
    return { questions: slots.map((q) => teacherQuestion(q ?? added.pop(), packNames)), available };
  }

  function parseDueDay(value) {
    const from = today();
    const until = addDays(from, GROUPS.homeworkMaxDays);
    // addDays normaliza: un «31 de febrero» no se queda igual.
    if (!isDay(value) || addDays(value, 0) !== value) throw errors.validation('Elige la fecha de entrega.', { field: 'dueDay' });
    if (value < from || value > until) throw errors.validation(`La fecha de entrega tiene que estar entre hoy y dentro de ${GROUPS.homeworkMaxDays} días.`, { field: 'dueDay', from, until });
    return value;
  }

  const parseTitle = (value) => parseText(value, 'título', { field: 'title', max: GROUPS.homeworkTitleMax });

  /** Las preguntas elegidas, en su orden y tal como están ahora. Todas tienen que ser de esos paquetes y dificultad. */
  function chosenQuestions(teacherId, { packIds, difficulty, questionIds }) {
    if (!GROUPS.homeworkCounts.includes(questionIds.length)) {
      throw errors.validation(`Unos deberes tienen ${GROUPS.homeworkCounts.join(', ').replace(/, (\d+)$/, ' o $1')} preguntas.`, { field: 'questionIds' });
    }
    const byId = new Map(poolOf(teacherId, packIds, difficulty).map((q) => [q.id, q]));
    const stale = questionIds.filter((id) => !byId.has(id));
    // Las ha podido apagar otro profe mientras se preparaban.
    const muted = !ctx.services.control.isSoundsOn() && stale.some((id) => ctx.services.questions.getQuestion(id)?.snd);
    if (stale.length) throw errors.validation(muted ? 'Las preguntas con sonido se han apagado en el Panel del profe. Cambia las que hay por otras.' : 'Alguna de las preguntas ya no vale. Cámbiala y vuelve a intentarlo.', { field: 'questionIds', reason: 'stale_questions', ids: stale });
    return questionIds.map((id) => copyOf(byId.get(id)));
  }

  /** Lo que se guarda de una pregunta mandada: la copia lleva la solución. La usan también los deberes nuevos (docs/DEBERES.md §5). */
  function copyOf(question) {
    const { id, packId, d, t, q, a, x } = question;
    return { id, packId, d, t, q, ...contentOf(question), ...ctx.services.images.copyOf(question), ...ctx.services.sounds.copyOf(question), ...(a !== undefined && { a }), x: x ?? '' };
  }

  /** Manda los deberes a uno o varios grupos (cada uno con su copia) y avisa a los alumnos conectados. */
  function create(teacherId, input) {
    const { groups } = ctx.services;
    const groupIds = v.array(input.groupIds, 'clases', { field: 'groupIds', min: 1, max: GROUPS.maxPerTeacher, unique: true, of: (id, name) => v.id(id, name, { field: 'groupIds' }) });
    const title = parseTitle(input.title);
    const packIds = packIdsOf(input.packIds);
    const difficulty = parseDifficulty(input.difficulty);
    const questionIds = v.array(input.questionIds, 'preguntas', { field: 'questionIds', min: 1, max: 100, unique: true, of: questionId('questionIds') });
    const dueDay = parseDueDay(input.dueDay);
    const repeatable = v.boolean(input.repeatable, 'se pueden repetir', { field: 'repeatable', default: true });
    const created = ctx.tx(() => {
      const targets = groupIds.map((id) => groups.requireOwned(teacherId, id));
      const packs = describePacks(teacherId, packIds);
      const questions = chosenQuestions(teacherId, { packIds, difficulty, questionIds });
      return targets.map((group) => {
        if (sql.count.get(group.id).n >= GROUPS.maxHomeworkPerGroup) {
          throw errors.conflict(`«${group.name}» ya tiene ${GROUPS.maxHomeworkPerGroup} deberes, que es el máximo. Borra alguno antiguo.`, { reason: 'max_homework', max: GROUPS.maxHomeworkPerGroup, groupId: group.id });
        }
        const id = Number(sql.insert.run({
          groupId: group.id, title, packIds: JSON.stringify(packIds), packs: JSON.stringify(packs), difficulty,
          questionIds: JSON.stringify(questionIds), questions: JSON.stringify(questions), questionCount: questions.length,
          dueDay, repeatable: repeatable ? 1 : 0, now: ctx.now(),
        }).lastInsertRowid);
        return { group, row: rowsOfGroup(group.id, id)[0] };
      });
    });
    for (const { group, row } of created) announce(group, row);
    return created.map(({ row }) => row);
  }

  /** Aviso en tiempo real a los alumnos del grupo que estén conectados (a nadie más). */
  function announce(group, homework) {
    const msg = { t: 'homework_new', homeworkId: homework.id, title: homework.title, groupName: group.name };
    for (const userId of ctx.services.groups.memberIds(group.id)) ctx.gateway.sendToUser(userId, msg);
  }

  // ───────────────────────── consultar y cambiar (profe) ─────────────────────────

  function toRow(row) {
    return {
      id: row.id,
      groupId: row.groupId,
      title: row.title,
      packIds: parseJson(row.packIds, []),
      packs: parseJson(row.packs, []),
      difficulty: row.difficulty,
      questionCount: row.questionCount,
      dueDay: row.dueDay,
      repeatable: Boolean(row.repeatable),
      withSounds: Boolean(row.withSounds), // hacen falta altavoces o auriculares
      closed: row.closedAt !== null,
      overdue: today() > row.dueDay,
      createdAt: toIso(row.createdAt),
      memberCount: row.memberCount,
      doneCount: row.doneCount,
      openCount: row.openCount,
      avgBestPct: row.avgBest === null ? null : Math.round(row.avgBest),
    };
  }

  /** Deberes de un grupo, los más nuevos primero (o solo el `id` indicado). Una consulta para toda la lista. */
  const rowsOfGroup = (groupId, id = null) => sql.listOfGroup.all({ groupId, id }).map(toRow);

  function requireOwned(teacherId, id) {
    const row = sql.owned.get(id, teacherId);
    if (!row) throw errors.notFound('No encontramos esos deberes.');
    return row;
  }

  function update(teacherId, id, input) {
    return ctx.tx(() => {
      const row = requireOwned(teacherId, id);
      const next = { id, title: row.title, dueDay: row.dueDay, repeatable: row.repeatable, closedAt: row.closedAt };
      const given = ['title', 'dueDay', 'repeatable', 'closed'].filter((key) => input[key] !== undefined);
      if (!given.length) throw errors.validation('No has cambiado nada.');
      if (given.includes('title')) next.title = parseTitle(input.title);
      if (given.includes('dueDay') && input.dueDay !== row.dueDay) next.dueDay = parseDueDay(input.dueDay);
      if (given.includes('repeatable')) next.repeatable = v.boolean(input.repeatable, 'se pueden repetir', { field: 'repeatable' }) ? 1 : 0;
      if (given.includes('closed')) next.closedAt = v.boolean(input.closed, 'cerrados', { field: 'closed' }) ? row.closedAt ?? ctx.now() : null;
      sql.update.run(next);
      // Con otra fecha, quién llegó «fuera de plazo» también cambia.
      if (next.dueDay !== row.dueDay) for (const a of sql.finishedAttempts.all(id)) sql.setLate.run(gameDay(a.finishedAt) > next.dueDay ? 1 : 0, a.id);
      return rowsOfGroup(row.groupId, id)[0];
    });
  }

  /** Borra los deberes y sus intentos. Lo que ya ganaron los alumnos se conserva. */
  function remove(teacherId, id) {
    requireOwned(teacherId, id);
    sql.remove.run(id);
  }

  /** Filas (alumno × intento) → un alumno por entrada, con sus intentos ya resumidos. */
  function groupBy(rows, keyOf) {
    const map = new Map();
    for (const row of rows) {
      const key = keyOf(row);
      if (!map.has(key)) map.set(key, { ...row, list: [] });
      if (row.number !== null) map.get(key).list.push(row);
    }
    return [...map.values()];
  }

  function toResult(entry, homework) {
    const s = summarizeAttempts(entry.list);
    const shown = s.best ?? s.open;
    return {
      userId: entry.userId,
      username: entry.username,
      alias: entry.alias,
      avatar: entry.avatar,
      status: s.status,
      attempts: s.attempts,
      firstPct: s.firstPct,
      bestPct: s.bestPct,
      correct: shown?.correct ?? 0,
      total: homework.questionCount,
      answered: s.best ? s.best.total : s.open ? parseJson(s.open.answers, []).length : 0,
      late: s.delivered ? Boolean(s.delivered.late) : Boolean(s.open) && today() > homework.dueDay,
      finishedAt: toIso(s.delivered?.finishedAt ?? null),
    };
  }

  /** Cuenta las respuestas del PRIMER intento de cada alumno, terminado o no. */
  function questionStats(questions, students) {
    const stats = new Map(questions.map((q) => [q.id, { answers: 0, correct: 0, given: [] }]));
    for (const { list } of students) {
      const first = list.find((a) => a.number === 1);
      for (const given of parseJson(first?.answers, [])) {
        const line = stats.get(given.id);
        if (!line) continue;
        line.answers += 1;
        if (given.correct) line.correct += 1;
        line.given.push(given.answer);
      }
    }
    for (const q of questions) stats.get(q.id).distribution = distributionOf(q, stats.get(q.id).given, ctx.services.maps);
    return stats;
  }

  /** Informe completo: resultados por alumno y por pregunta. */
  function detail(teacherId, id) {
    const homework = requireOwned(teacherId, id);
    const { groups } = ctx.services;
    const group = groups.requireOwned(teacherId, homework.groupId);
    const row = rowsOfGroup(homework.groupId, id)[0];
    const students = groupBy(sql.results.all({ id, groupId: homework.groupId, dueDay: homework.dueDay }), (r) => r.userId);
    const questions = parseJson(sql.questions.get(id).questions, []);
    const stats = questionStats(questions, students);
    const packNames = new Map(row.packs.map((pack) => [pack.id, pack.name]));
    return {
      homework: row,
      group: { id: group.id, name: group.name, color: group.color },
      results: students.map((entry) => toResult(entry, homework)).sort(byName),
      questions: questions.map((q) => {
        const line = stats.get(q.id);
        return { ...teacherQuestion(q, packNames), answers: line.answers, correct: line.correct, correctPct: percent(line.correct, line.answers), distribution: line.distribution };
      }),
    };
  }

  const STATUS_TEXT = { pending: 'Sin empezar', started: 'A medias', done: 'Hecho' };

  function csv(teacherId, id) {
    const { homework, results, questions } = detail(teacherId, id);
    const originals = new Map(parseJson(sql.questions.get(id).questions, []).map((q) => [q.id, ctx.services.maps.named(q)]));
    const students = [
      ['Alumno', 'Nombre en clase', 'Estado', 'Fuera de plazo', 'Intentos', 'Primer intento (%)', 'Mejor intento (%)', 'Aciertos', 'Contestadas', 'Preguntas', 'Terminado'],
      ...results.map((r) => [r.username, r.alias, STATUS_TEXT[r.status], r.late ? 'Sí' : 'No', r.attempts, r.firstPct, r.bestPct, r.correct, r.answered, r.total, r.finishedAt ? gameDay(Date.parse(r.finishedAt)) : '']),
    ];
    const cells = questions.map((q) => distributionCells(originals.get(q.id), q.distribution));
    const columns = Array.from({ length: Math.max(4, ...cells.map((list) => list.length)) }, (_, i) => 'ABCDEF'[i]);
    const byQuestion = [
      ['N.º', 'Pregunta', 'Planeta', 'Dificultad', 'Respuesta correcta', '% de acierto (primer intento)', 'Aciertos', 'Respuestas',
        ...columns.flatMap((letter) => [`Opción ${letter}`, `Votos ${letter}`])],
      ...questions.map((q, i) => [i + 1, textWithSound(q), q.packName, DIFFICULTIES[q.d].name, answerText(originals.get(q.id), rightAnswer(originals.get(q.id))), q.correctPct, q.correct, q.answers, ...cells[i].flat()]),
    ];
    return { filename: `deberes-${homework.id}.csv`, body: tablesToCsv([students, byQuestion]) };
  }

  /** Deberes de UN alumno del grupo para su ficha (los más nuevos primero). */
  function ofMember(groupId, userId) {
    return groupBy(sql.ofMember.all(groupId, userId), (r) => r.id).map((entry) => {
      const s = summarizeAttempts(entry.list);
      const late = s.delivered ? Boolean(s.delivered.late) : Boolean(s.open) && today() > entry.dueDay;
      return { id: entry.id, title: entry.title, dueDay: entry.dueDay, status: s.status, bestPct: s.bestPct, firstPct: s.firstPct, attempts: s.attempts, late };
    });
  }

  // ───────────────────────── alumno ─────────────────────────

  function toStudent(row) {
    const done = Boolean(row.done);
    const open = row.openAnswered !== null;
    const closed = row.closedAt !== null;
    return {
      id: row.id,
      groupId: row.groupId,
      groupName: row.groupName,
      title: row.title,
      packs: parseJson(row.packs, []),
      difficulty: row.difficulty,
      questionCount: row.questionCount,
      dueDay: row.dueDay,
      overdue: today() > row.dueDay,
      closed,
      repeatable: Boolean(row.repeatable),
      withSounds: Boolean(row.withSounds),
      status: done ? 'done' : open ? 'started' : 'pending',
      answered: open ? row.openAnswered : done ? row.questionCount : 0,
      attempts: row.attempts,
      bestCorrect: row.bestCorrect,
      bestPct: done ? percent(row.bestCorrect, row.questionCount) : null,
      total: row.questionCount,
      canPlay: !closed && (!done || open || Boolean(row.repeatable)),
      firstRewardPending: !done,
    };
  }

  /** Lo que ve el alumno: primero lo que falta (por fecha) y después los últimos hechos. */
  function forStudent(userId) {
    const rows = sql.ofStudent.all(userId);
    const todo = rows.filter((row) => !row.done).sort((a, b) => a.dueDay.localeCompare(b.dueDay) || a.id - b.id);
    const done = rows.filter((row) => row.done).sort((a, b) => b.finishedAt - a.finishedAt || b.id - a.id).slice(0, DONE_SHOWN);
    return { homework: [...todo, ...done].map(toStudent), pending: todo.length };
  }

  const pendingCount = (userId) => sql.pending.get({ userId }).n;
  /** Los de los deberes nuevos (docs/DEBERES.md §7.4). Si algo falla ahí, el globo rojo enseña los de siempre: /me no puede caerse por esto. */
  function newPending(userId) {
    try { return ctx.services.assignments?.pendingCount(userId) ?? 0; } catch (err) {
      if (err?.code !== 'not_implemented') ctx.log.error('fallo contando los deberes nuevos pendientes:', err);
      return 0;
    }
  }
  ctx.registry.addMeNotice('homeworkPending', (user) => pendingCount(user.id) + newPending(user.id));

  return {
    /** Piezas que usan los deberes nuevos (services/assignments/): describir paquetes, elegir, copiar y enseñar una pregunta a su docente. */
    tools: { describePack, describePacks, poolOf, copyOf, teacherQuestion, parseDueDay, rowsOfGroup },
    preview, create, update, remove, detail, csv, rowsOfGroup, ofMember,
    forStudent, pendingCount,
    // Para services/games.js (modo 'homework')
    gameSetup: attempts.gameSetup, saveAnswer: attempts.saveAnswer, closeSegment: attempts.closeSegment, takeBonus: attempts.takeBonus,
  };
}

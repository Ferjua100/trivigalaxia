// Deberes de «Mis clases» (docs/CLASES.md): prepararlos, hacerlos a trozos, repetirlos, premios, plazos e informes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DIFFICULTIES, ECONOMY, GROUPS } from '../../shared/constants.js';
import { startTestServer } from '../helpers.js';
import { assertNoLeak, startGame } from '../solo-kit.js';
import { abandon, answerSome, dayIn, doHomework, fails, mine, newGroup, newStudent, newTeacher, ok, sendHomework, startHomework, wallet } from '../clases-kit.js';

const COINS = Math.round(ECONOMY.coinsPerCorrect * DIFFICULTIES[1].mult);
const XP = Math.round(ECONOMY.xpPerCorrect * DIFFICULTIES[1].mult);

async function start(t) {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const profe = await newTeacher(srv);
  const group = await newGroup(profe);
  const student = await newStudent(srv, group);
  return { srv, profe, group, student };
}
const report = (profe, homework) => ok(profe.client.get(`/api/groups/homework/${homework.id}`));

test('preparar deberes: propone, cambia una sola pregunta en su sitio y avisa si no hay bastantes', async (t) => {
  const { srv, profe, group } = await start(t);
  const preview = (body) => profe.client.post('/api/groups/homework/preview', { packIds: ['gamma', 'delta'], difficulty: 2, count: 10, ...body });
  // Gamma y delta no son suyos: para mandar deberes no hace falta tenerlos.
  const first = await ok(preview());
  assert.equal(first.questions.length, 10);
  assert.equal(first.available, 200);
  assert.deepEqual(Object.keys(first.questions[0]).sort(), ['a', 'd', 'id', 'image', 'map', 'o', 'optionImages', 'packId', 'packName', 'q', 'sound', 't', 'x']);
  assert.ok(first.questions.every((q) => q.d === 2 && ['gamma', 'delta'].includes(q.packId)));

  const ids = first.questions.map((q) => q.id);
  const keepIds = ids.map((id, i) => (i === 3 ? null : id));
  const second = await ok(preview({ keepIds, excludeIds: [ids[3]] }));
  assert.deepEqual(second.questions.map((q) => q.id).filter((_, i) => i !== 3), ids.filter((_, i) => i !== 3), 'las demás no se mueven');
  assert.notEqual(second.questions[3].id, ids[3]);
  assert.equal(second.available, 199);

  const err = await fails(preview({ packIds: ['gamma'], count: 20, excludeIds: Array.from({ length: 85 }, (_, i) => `gamma-2-${String(i + 1).padStart(3, '0')}`) }), 409, 'not_enough_questions');
  assert.deepEqual([err.details.reason, err.details.available], ['not_enough_questions', 15]);
  for (const [body, field] of [[{ packIds: [] }, 'packIds'], [{ packIds: ['nada'] }, 'packIds'], [{ difficulty: 5 }, 'difficulty'], [{ difficulty: 'auto' }, 'difficulty'], [{ count: 7 }, 'count']]) {
    assert.equal((await fails(preview(body), 400, 'validation')).details.field, field);
  }

  const base = { groupIds: [group.id], title: 'Ríos', packIds: ['gamma', 'delta'], difficulty: 2, questionIds: ids, dueDay: dayIn(srv, 2) };
  const create = (body) => profe.client.post('/api/groups/homework', { ...base, ...body });
  for (const [body, field] of [
    [{ title: '' }, 'title'], [{ title: 'x'.repeat(51) }, 'title'], [{ groupIds: [] }, 'groupIds'], [{ questionIds: ids.slice(0, 7) }, 'questionIds'], [{ questionIds: [...ids.slice(1), 'alfa-2-001'] }, 'questionIds'],
    [{ questionIds: [...ids.slice(1), ids[1]] }, 'questionIds'], [{ dueDay: dayIn(srv, -1) }, 'dueDay'], [{ dueDay: dayIn(srv, GROUPS.homeworkMaxDays + 1) }, 'dueDay'], [{ dueDay: '2027-02-31' }, 'dueDay'], [{ dueDay: 'mañana' }, 'dueDay'],
  ]) {
    assert.equal((await fails(create(body), 400, 'validation')).details.field, field, JSON.stringify(body));
  }
  const other = await newGroup(profe, { name: '4.º A' });
  const { homework } = await ok(create({ groupIds: [group.id, other.id] }));
  assert.deepEqual(homework.map((h) => h.groupId), [group.id, other.id]);
  assert.deepEqual([homework[0].questionCount, homework[0].repeatable, homework[0].closed, homework[0].overdue, homework[0].memberCount, homework[1].memberCount], [10, true, false, false, 1, 0]);
  assert.deepEqual(homework[0].packs.map((p) => [p.id, p.custom]), [['gamma', false], ['delta', false]]);
  assert.equal((await ok(profe.client.get('/api/groups'))).groups[0].homeworkOpen, 1);
});

test('hacer los deberes: sin tiempo ni comodines, sin tener el planeta, sin filtrar la solución y con el resumen completo', async (t) => {
  const { srv, profe, group, student } = await start(t);
  const homework = await sendHomework(srv, profe, group, { packIds: ['gamma'], count: 10 });
  const before = (await ok(student.client.get('/api/me'))).user.settings;
  const [listed] = (await mine(student)).homework;
  assert.deepEqual([listed.id, listed.status, listed.answered, listed.total, listed.attempts, listed.bestPct, listed.canPlay, listed.firstRewardPending], [homework.id, 'pending', 0, 10, 0, null, true, true]);
  assert.deepEqual(Object.keys(listed).sort(), ['answered', 'attempts', 'bestCorrect', 'bestPct', 'canPlay', 'closed', 'difficulty', 'dueDay', 'firstRewardPending', 'groupId', 'groupName', 'id', 'overdue', 'packs', 'questionCount', 'repeatable', 'status', 'title', 'total', 'withSounds']);

  const game = await startGame(student.client, { mode: 'homework', homeworkId: homework.id });
  assert.deepEqual([game.game.mode, game.game.total, game.game.difficulty, game.game.powerups.allowed, game.question.timeLimitMs, game.question.remainingMs], ['homework', 10, 1, false, null, null]);
  assert.deepEqual(game.game.homework, { id: homework.id, title: 'Tarea', groupName: group.name, attempt: 1, answeredBefore: 0, totalQuestions: 10, rewarded: true, packs: homework.packs });
  assert.match((await fails(student.client.post('/api/games/current/powerup', { powerup: 'fifty' }), 409, 'conflict')).message, /deberes/);
  await fails(student.client.post('/api/games/current/finish'), 409, 'conflict');
  const busy = await fails(student.client.post('/api/games', { mode: 'classic', packIds: ['alfa'] }), 409, 'game_in_progress');
  assert.deepEqual([busy.details.mode, busy.details.homeworkId], ['homework', homework.id]);
  assert.equal((await ok(student.client.get('/api/me'))).notices.soloGame.homeworkId, homework.id);

  const { body: end, ids } = await answerSome(student, game, { decide: (n) => n !== 2 });
  assertNoLeak(end);
  assert.equal(new Set(ids).size, 10);
  const { summary, rewards } = end;
  assert.deepEqual(summary.homework, { id: homework.id, title: 'Tarea', attempt: 1, finished: true, rewarded: true, answered: 10, correct: 9, total: 10, pct: 90, bestPct: 90, late: false, bonusCoins: GROUPS.homeworkCoins, repeatable: true });
  assert.deepEqual([summary.records, summary.earnings.answerCoins, summary.earnings.homeworkCoins, summary.earnings.answerXp, summary.earnings.completionXp, summary.earnings.perfectCoins], [null, 9 * COINS, GROUPS.homeworkCoins, 9 * XP, 0, 0]);
  assert.ok(rewards.coins >= 9 * COINS + GROUPS.homeworkCoins);
  assert.deepEqual((await ok(student.client.get('/api/games/last'))).result.summary, summary);

  // No cambia lo que el jugador tenía elegido, ni gana el planeta, ni sale en récords ni en estadísticas por modo.
  const me = await ok(student.client.get('/api/me'));
  assert.deepEqual(me.user.settings, before);
  assert.equal(me.notices.homeworkPending, 0);
  assert.equal(srv.services.packs.owns(student.id, 'gamma'), false);
  const { records } = await ok(student.client.get('/api/games/records'));
  assert.equal(Object.hasOwn(records.modes, 'homework'), false);
  const stats = await ok(student.client.get('/api/stats'));
  assert.equal(JSON.stringify(stats).includes('homework'), false);
  assert.equal((stats.stats ?? stats).totals.answers, 10, 'las respuestas sí cuentan');
  await fails(student.client.patch('/api/me/settings', { lastMode: 'homework' }), 400, 'validation');
  assert.equal(srv.db.prepare("SELECT COUNT(*) AS n FROM game_history WHERE user_id = ? AND mode = 'homework'").get(student.id).n, 1);
  assert.equal(srv.db.prepare('SELECT SUM(points) AS n FROM leaderboard_weekly WHERE user_id = ?').get(student.id).n, summary.score);
});

test('a trozos: dejarlos, caducar o contestar «no lo sé» no pierde nada ni paga dos veces', async (t) => {
  const { srv, profe, group, student } = await start(t);
  const homework = await sendHomework(srv, profe, group, { count: 10 });
  const startCoins = wallet(srv, student).coins;
  const history = () => srv.db.prepare('SELECT correct, total, perfect, score FROM game_history WHERE user_id = ?').all(student.id);
  const weekly = () => srv.db.prepare('SELECT COALESCE(SUM(points), 0) AS n FROM leaderboard_weekly WHERE user_id = ?').get(student.id).n;

  // Primer tramo: 3 aciertos y se sale.
  const one = await answerSome(student, await startHomework(student, homework), { count: 3 });
  const left = await abandon(student);
  assert.deepEqual([left.summary.abandoned, left.summary.homework.finished, left.summary.homework.answered, left.summary.homework.pct, left.summary.homework.bonusCoins], [true, false, 3, null, 0]);
  assert.equal(left.summary.earnings.answerCoins, 3 * COINS);
  assert.deepEqual([history().length, weekly()], [0, 0]);
  assert.deepEqual((({ status, answered, attempts }) => ({ status, answered, attempts }))((await mine(student)).homework[0]), { status: 'started', answered: 3, attempts: 1 });
  assert.equal((await ok(student.client.get('/api/me'))).notices.homeworkPending, 1);

  // Segundo tramo: un «no lo sé» y un acierto; caduca por inactividad con una pregunta en pantalla.
  const again = await startHomework(student, homework);
  assert.deepEqual([again.game.total, again.game.homework.attempt, again.game.homework.answeredBefore], [7, 1, 3]);
  const two = await answerSome(student, again, { count: 2, decide: (n) => (n === 1 ? null : true) });
  srv.advanceTime(20 * 60_000);
  srv.services.games.sweep();
  assert.equal((await ok(student.client.get('/api/games/current'))).game, null);

  // Abrir y salir sin contestar nada no da nada.
  await startHomework(student, homework);
  assert.equal((await abandon(student)).rewards.coins, 0);

  // Tercer tramo: el resto.
  const third = await startHomework(student, homework);
  assert.equal(third.game.total, 5);
  const three = await answerSome(student, third);
  const all = [...one.ids, ...two.ids, ...three.ids];
  assert.equal(new Set(all).size, 10, 'ninguna pregunta sale dos veces en el mismo intento');
  const { summary } = three.body;
  assert.deepEqual([summary.homework.finished, summary.homework.answered, summary.homework.correct, summary.homework.pct, summary.answers.length], [true, 10, 9, 90, 5]);
  const fromGames = srv.db.prepare("SELECT SUM(delta) AS n FROM wallet_log WHERE user_id = ? AND currency = 'coins' AND reason = 'game:homework'").get(student.id).n;
  assert.equal(fromGames, 9 * COINS + GROUPS.homeworkCoins, 'cada acierto se paga una vez, y la bonificación también');
  assert.ok(wallet(srv, student).coins >= startCoins + fromGames);
  assert.deepEqual(history().map((g) => [g.correct, g.total, g.perfect]), [[9, 10, 0]], 'una sola partida, con el intento entero');
  assert.equal(weekly(), history()[0].score);

  const { results } = await report(profe, homework);
  assert.deepEqual([results[0].status, results[0].attempts, results[0].firstPct, results[0].bestPct, results[0].correct, results[0].answered], ['done', 1, 90, 90, 9, 10]);
});

test('un reinicio del servidor en mitad de los deberes no pierde respuestas', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'tg-clases-'));
  const config = { DATA_DIR: join(root, 'data') };
  let srv = await startTestServer({ config });
  t.after(async () => { await srv.close(); rmSync(root, { recursive: true, force: true }); });
  const profe = await newTeacher(srv);
  const group = await newGroup(profe);
  const student = await newStudent(srv, group);
  const homework = await sendHomework(srv, profe, group);
  const reopen = async () => {
    await srv.close();
    srv = await startTestServer({ config });
    return { client: await srv.login(student.username), id: student.id };
  };

  // Reinicio normal: la partida guardada sigue donde estaba.
  const { body } = await answerSome(student, await startHomework(student, homework), { count: 2 });
  let again = await reopen();
  const resumed = await ok(again.client.get('/api/games/current'));
  assert.deepEqual([resumed.question.id, resumed.game.homework.id], [body.question.id, homework.id]);
  await answerSome(again, resumed, { count: 1 });

  // Y si la partida guardada se perdiera, el intento es lo que manda: sigue con las que faltan.
  srv.db.prepare('DELETE FROM solo_games').run();
  again = await reopen();
  const next = await startHomework(again, homework);
  assert.deepEqual([next.game.total, next.game.homework.answeredBefore, next.game.homework.attempt], [2, 3, 1]);
  assert.equal((await answerSome(again, next)).body.summary.homework.pct, 100);
});

test('perfectos: se mira el intento entero, no solo el último tramo', async (t) => {
  const { srv, profe, group, student } = await start(t);
  const perfect = (who) => srv.services.activity.getCounter(who.id, 'perfect_games');
  const failedFirst = await sendHomework(srv, profe, group, { count: 10 });
  await answerSome(student, await startHomework(student, failedFirst), { count: 1, decide: () => false });
  await abandon(student);
  assert.equal((await doHomework(student, failedFirst)).body.summary.perfect, false);
  assert.equal(perfect(student), 0);
  const inTwo = await sendHomework(srv, profe, group, { count: 10 });
  await answerSome(student, await startHomework(student, inTwo), { count: 5 });
  await abandon(student);
  assert.equal((await doHomework(student, inTwo)).body.summary.perfect, true);
  assert.equal(perfect(student), 1);
});

test('repetir: cuenta la mejor nota y no da monedas, XP, puntos, misiones ni logros', async (t) => {
  const { srv, profe, group, student } = await start(t);
  const homework = await sendHomework(srv, profe, group);
  await doHomework(student, homework, (n) => n <= 2);
  const before = { wallet: wallet(srv, student), me: (await ok(student.client.get('/api/me'))).user.xp };
  const counters = srv.services.activity.getCounters(student.id);
  const weekly = srv.db.prepare('SELECT * FROM leaderboard_weekly').all();
  const missions = srv.db.prepare('SELECT * FROM missions_state WHERE user_id = ?').all(student.id);

  const again = await startHomework(student, homework);
  assert.deepEqual([again.game.homework.attempt, again.game.homework.rewarded, again.game.total], [2, false, 5]);
  const { body } = await answerSome(student, again);
  assert.deepEqual([body.rewards.coins, body.rewards.xp, body.rewards.missions, body.rewards.achievements], [0, 0, [], []]);
  assert.deepEqual([body.summary.homework.attempt, body.summary.homework.rewarded, body.summary.homework.pct, body.summary.homework.bestPct, body.summary.homework.bonusCoins], [2, false, 100, 100, 0]);
  assert.equal(body.summary.counted, true);
  assert.deepEqual({ wallet: wallet(srv, student), me: (await ok(student.client.get('/api/me'))).user.xp }, before);
  assert.deepEqual(srv.services.activity.getCounters(student.id), counters);
  assert.deepEqual(srv.db.prepare('SELECT * FROM leaderboard_weekly').all(), weekly);
  assert.deepEqual(srv.db.prepare('SELECT * FROM missions_state WHERE user_id = ?').all(student.id), missions);
  assert.equal(srv.db.prepare('SELECT SUM(answers) AS n FROM answer_stats WHERE user_id = ?').get(student.id).n, 10, 'en las estadísticas sí');

  // Una tercera a medias: sigue «hecho», y la nota sigue siendo la mejor.
  await answerSome(student, await startHomework(student, homework), { count: 1, decide: () => false });
  await abandon(student);
  const { results, homework: row, questions } = await report(profe, homework);
  assert.deepEqual([results[0].status, results[0].attempts, results[0].firstPct, results[0].bestPct], ['done', 3, 40, 100]);
  assert.deepEqual([row.doneCount, row.openCount, row.avgBestPct, row.memberCount], [1, 0, 100, 1]);
  assert.equal(questions.reduce((n, q) => n + q.answers, 0), 5, 'por pregunta solo cuenta el primer intento');
  assert.equal(questions.reduce((n, q) => n + q.correct, 0), 2);
  const [listed] = (await mine(student)).homework;
  assert.deepEqual([listed.status, listed.answered, listed.total, listed.canPlay], ['done', 1, 5, true]);

  // Sin permiso para repetir no se empieza otro intento, pero el que está a medias se puede acabar.
  await ok(profe.client.patch(`/api/groups/homework/${homework.id}`, { repeatable: false }));
  await doHomework(student, homework);
  const err = await fails(student.client.post('/api/games', { mode: 'homework', homeworkId: homework.id }), 409, 'homework_done');
  assert.equal(err.details.reason, 'homework_done');
  assert.equal((await mine(student)).homework[0].canPlay, false);
});

test('informe: los votos se cuentan por la opción ORIGINAL aunque cada alumno las vea barajadas', async (t) => {
  const { srv, profe, group, student } = await start(t);
  const second = await newStudent(srv, group);
  const homework = await sendHomework(srv, profe, group, { count: 20 });
  const chosen = new Map(); // id → texto elegido por cada alumno
  for (const who of [student, second]) {
    let body = await startHomework(who, homework);
    let n = 0;
    while (body.question) {
      const q = body.question;
      const answer = q.t === 'truefalse' ? n % 2 === 0 : n % 4;
      chosen.set(q.id, [...(chosen.get(q.id) ?? []), q.t === 'truefalse' ? answer : q.options[answer]]);
      body = await ok(who.client.post('/api/games/current/answer', { seq: q.seq, answer, advance: true }));
      n += 1;
    }
  }
  const { questions } = await report(profe, homework);
  assert.equal(questions.length, 20);
  for (const q of questions) {
    const votes = chosen.get(q.id);
    const count = (value) => votes.filter((v) => v === value).length;
    if (q.t === 'truefalse') assert.deepEqual(q.distribution, { true: count(true), false: count(false) });
    else assert.deepEqual(q.distribution, q.o.map(count));
    const right = q.t === 'truefalse' ? q.a : q.o[q.a];
    assert.deepEqual([q.answers, q.correct, q.correctPct], [2, count(right), count(right) * 50]);
  }
});

test('plazo: fuera de fecha se pueden hacer marcados; cerrados, no; y cambiar la fecha lo recalcula', async (t) => {
  const { srv, profe, group, student } = await start(t);
  const onTime = await newStudent(srv, group);
  const homework = await sendHomework(srv, profe, group, { dueIn: 1 });
  srv.advanceDays(1);
  assert.equal((await doHomework(onTime, homework, (n) => n !== 1)).body.summary.homework.late, false, 'el último día entero vale');
  srv.advanceDays(1);
  const late = await doHomework(student, homework);
  assert.deepEqual([late.body.summary.homework.late, late.body.summary.homework.bonusCoins], [true, GROUPS.homeworkCoins]);
  const lateOf = async () => Object.fromEntries((await report(profe, homework)).results.map((r) => [r.userId, r.late]));
  assert.deepEqual(await lateOf(), { [student.id]: true, [onTime.id]: false });

  // Practicar después de la fecha mejora la nota, pero no convierte en tarde lo entregado a tiempo.
  const resultOf = async () => (await report(profe, homework)).results.find((r) => r.userId === onTime.id);
  const before = await resultOf();
  await doHomework(onTime, homework);
  const after = await resultOf();
  assert.deepEqual([before.bestPct, after.bestPct, after.attempts, after.late, after.finishedAt], [80, 100, 2, false, before.finishedAt]);
  const patch = (body) => profe.client.patch(`/api/groups/homework/${homework.id}`, body);
  assert.equal((await ok(patch({ dueDay: homework.dueDay, title: 'Igual' }))).homework.overdue, true, 'reenviar la fecha que ya tenía vale aunque haya pasado');
  assert.equal((await fails(patch({ dueDay: dayIn(srv, -3) }), 400, 'validation')).details.field, 'dueDay');
  assert.equal((await ok(patch({ dueDay: dayIn(srv, 5), title: 'Con más días' }))).homework.overdue, false);
  assert.deepEqual(await lateOf(), { [student.id]: false, [onTime.id]: false });
  await fails(patch({}), 400, 'validation');

  // Quien entra cuando ya habían vencido no los tiene pendientes ni cuenta en el informe.
  srv.advanceDays(6);
  const newcomer = await newStudent(srv, group);
  assert.deepEqual([(await mine(newcomer)).pending, (await report(profe, homework)).homework.memberCount], [0, 2]);

  assert.equal((await ok(patch({ closed: true }))).homework.closed, true);
  assert.equal((await fails(student.client.post('/api/games', { mode: 'homework', homeworkId: homework.id }), 409, 'homework_closed')).details.reason, 'homework_closed');
  assert.deepEqual((({ closed, canPlay, status }) => [closed, canPlay, status])((await mine(student)).homework[0]), [true, false, 'done']);
  assert.equal((await ok(patch({ closed: false }))).homework.closed, false);
});

test('deberes cerrados, borrados, alumno fuera o clase borrada con la partida en marcha: se termina sin error y con premio', async (t) => {
  const { srv, profe, group } = await start(t);
  const cases = {
    cerrar: (h) => profe.client.patch(`/api/groups/homework/${h.id}`, { closed: true }),
    borrar: (h) => profe.client.delete(`/api/groups/homework/${h.id}`),
    salir: (h, student) => student.client.delete(`/api/groups/mine/${group.id}`),
    'borrar la clase': () => profe.client.delete(`/api/groups/${group.id}`),
  };
  for (const [name, action] of Object.entries(cases)) {
    const student = await newStudent(srv, group);
    const homework = await sendHomework(srv, profe, group);
    const { body } = await answerSome(student, await startHomework(student, homework), { count: 2 });
    await ok(action(homework, student));
    const resumed = await ok(student.client.get('/api/games/current'));
    assert.equal(resumed.question.id, body.question.id, name);
    const { body: end } = await answerSome(student, resumed);
    assert.deepEqual([end.finished, end.summary.homework.finished, end.summary.homework.correct, end.summary.homework.bonusCoins, end.summary.homework.repeatable], [true, true, 5, GROUPS.homeworkCoins, false], name);
    const res = await student.client.post('/api/games', { mode: 'homework', homeworkId: homework.id });
    assert.deepEqual([res.status, res.body.error.code], name === 'cerrar' ? [409, 'homework_closed'] : [404, 'not_found'], name);
    await ok(student.client.get('/api/me'));
  }
  await fails((await srv.registerUser()).client.post('/api/games', { mode: 'homework' }), 400, 'validation');
});

test('salir y volver a la clase: se recuperan los intentos', async (t) => {
  const { srv, profe, group, student } = await start(t);
  const homework = await sendHomework(srv, profe, group);
  await answerSome(student, await startHomework(student, homework), { count: 2 });
  await abandon(student);
  await ok(student.client.delete(`/api/groups/mine/${group.id}`));
  assert.equal((await report(profe, homework)).results.length, 0, 'el profe deja de ver sus datos');
  srv.advanceDays(10); // vuelve con los deberes ya vencidos, pero los tenía empezados
  await ok(student.client.post('/api/groups/join', { code: group.code }));
  assert.equal((await mine(student)).homework[0].answered, 2);
  assert.equal((await startHomework(student, homework)).game.total, 3);
});

test('premios: la bonificación, en 3 deberes al día; las monedas, con el tope diario de partidas', async (t) => {
  const { srv, profe, group, student } = await start(t);
  const all = [];
  for (let i = 0; i < GROUPS.homeworkBonusPerDay + 2; i++) all.push(await sendHomework(srv, profe, group, { title: `Tarea ${i}`, dueIn: 10 }));
  const bonus = async (h) => (await doHomework(student, h)).body.summary.homework.bonusCoins;
  const paid = [];
  for (const h of all.slice(0, -1)) paid.push(await bonus(h));
  assert.deepEqual(paid, [...Array(GROUPS.homeworkBonusPerDay).fill(GROUPS.homeworkCoins), 0]);
  srv.advanceDays(1);
  srv.services.wallet.addGameCoins(student.id, ECONOMY.dailyGameCoinCap - 5, 'test');
  const { body } = await doHomework(student, all.at(-1));
  assert.deepEqual([body.rewards.coins, body.rewards.coinsCapped, body.summary.homework.bonusCoins], [5, true, 0]);
  assert.equal(srv.services.wallet.gameCoinsRemaining(student.id), 0);
});

test('paquetes propios: el alumno los hace, y el informe no cambia si se editan o se borran', async (t) => {
  const { srv, profe, group, student } = await start(t);
  const { pack } = await ok(profe.client.post('/api/custom-packs', { name: 'Nuestro pueblo' }));
  const made = [];
  for (let i = 1; i <= 5; i++) made.push((await ok(profe.client.post(`/api/custom-packs/${pack.id}/questions`, { d: 1, t: 'multiple', q: `Pregunta del pueblo ${i}`, o: [`Mal a${i}`, `Correcta ${i}`, `Mal b${i}`, `Mal c${i}`], a: 1, x: `Porque sí ${i}` }))).question);
  const packId = `custom:${pack.id}`;
  await fails((await newTeacher(srv)).client.post('/api/groups/homework/preview', { packIds: [packId], difficulty: 1, count: 5 }), 404, 'not_found');
  const homework = await sendHomework(srv, profe, group, { packIds: [packId] });
  assert.deepEqual([homework.packs[0].name, homework.packs[0].custom], ['Nuestro pueblo', true]);

  const game = await startHomework(student, homework);
  assert.equal(game.game.homework.packs[0].name, 'Nuestro pueblo');
  const { body: half } = await answerSome(student, game, { count: 2 });
  assert.equal(half.result.explanation.startsWith('Porque sí'), true);
  // El profe cambia una pregunta y después borra el paquete, con la partida en marcha.
  await ok(profe.client.put(`/api/custom-packs/${pack.id}/questions/${made[0].id}`, { d: 1, t: 'truefalse', q: 'Otra cosa', a: true }));
  await ok(profe.client.delete(`/api/custom-packs/${pack.id}`));
  await abandon(student);
  const { body: end } = await answerSome(student, await startHomework(student, homework));
  assert.deepEqual([end.summary.homework.finished, end.summary.homework.correct], [true, 5]);
  assert.ok(end.summary.answers.every((a) => a.q.startsWith('Pregunta del pueblo') && a.options.length === 4));
  await doHomework(student, homework); // repetir también
  const { questions } = await report(profe, homework);
  assert.deepEqual(questions.map((q) => [q.packName, q.correctPct, q.distribution[1], q.o.length]), Array(5).fill(['Nuestro pueblo', 100, 1, 4]));
  assert.equal(srv.db.prepare('SELECT COUNT(*) AS n FROM answer_stats WHERE user_id = ?').get(student.id).n, 0, 'los paquetes propios no entran en el seguimiento');
});

test('paquete propio cambiado entre la vista previa y mandar: se avisa de qué preguntas ya no valen y no se manda nada', async (t) => {
  const { profe, group, srv } = await start(t);
  const { pack } = await ok(profe.client.post('/api/custom-packs', { name: 'Nuestro barrio' }));
  for (let i = 1; i <= 7; i++) await ok(profe.client.post(`/api/custom-packs/${pack.id}/questions`, { d: 1, t: 'truefalse', q: `Frase del barrio ${i}`, a: true }));
  const packIds = [`custom:${pack.id}`];
  const { questions } = await ok(profe.client.post('/api/groups/homework/preview', { packIds, difficulty: 1, count: 5 }));
  const ids = questions.map((q) => q.id);
  const send = () => profe.client.post('/api/groups/homework', { groupIds: [group.id], title: 'Tarea', packIds, difficulty: 1, questionIds: ids, dueDay: dayIn(srv, 1) });
  const path = (id) => `/api/custom-packs/${pack.id}/questions/${id.split(':')[2]}`;
  await ok(profe.client.delete(path(ids[0])));
  await ok(profe.client.put(path(ids[1]), { d: 2, t: 'truefalse', q: 'Ahora es más difícil', a: true }));
  const { details } = await fails(send(), 400, 'validation');
  assert.deepEqual([details.field, details.reason, details.ids], ['questionIds', 'stale_questions', ids.slice(0, 2)]);
  assert.equal((await ok(profe.client.get(`/api/groups/${group.id}`))).homework.length, 0);
  // Al pedir otra vez la lista, las que siguen valiendo no se mueven de sitio.
  const again = await ok(profe.client.post('/api/groups/homework/preview', { packIds, difficulty: 1, count: 5, keepIds: ids }));
  assert.deepEqual(again.questions.slice(2).map((q) => q.id), ids.slice(2));
  await ok(profe.client.delete(`/api/custom-packs/${pack.id}`));
  await fails(send(), 404, 'not_found');
});

test('los avisos en directo llegan solo a los alumnos de esa clase', async (t) => {
  const { srv, profe, group, student } = await start(t);
  const outsider = await newStudent(srv, await newGroup(profe, { name: 'Otra' }));
  const [inside, outside] = [await srv.connectWs({ client: student.client }), await srv.connectWs({ client: outsider.client })];
  const homework = await sendHomework(srv, profe, group);
  assert.deepEqual(await inside.waitFor('homework_new'), { t: 'homework_new', homeworkId: homework.id, title: 'Tarea', groupName: group.name });
  await ok(outsider.client.get('/api/me'));
  assert.equal(outside.messages.some((m) => m.t === 'homework_new'), false);
});

test('CSV de resultados: con «;», BOM, sin fórmulas y con el nombre en clase', async (t) => {
  const { srv, profe, group, student } = await start(t);
  await newStudent(srv, group);
  await ok(profe.client.patch(`/api/groups/${group.id}/members/${student.id}`, { alias: '=Ana' }));
  const homework = await sendHomework(srv, profe, group, { title: 'Ríos' });
  await doHomework(student, homework, (n) => n !== 1);
  const res = await profe.client.get(`/api/groups/homework/${homework.id}/csv`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /^text\/csv/);
  assert.match(res.headers.get('content-disposition'), /^attachment; filename="deberes-\d+\.csv"$/);
  const raw = Buffer.from(await (await fetch(`${srv.url}/api/groups/homework/${homework.id}/csv`, { headers: { cookie: profe.client.cookieHeader() } })).arrayBuffer());
  assert.deepEqual([...raw.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  const [students, questions] = res.text.replace(/^\uFEFF/, '').split('\r\n\r\n').map((table) => table.trim().split('\r\n'));
  assert.equal(students[0], 'Alumno;Nombre en clase;Estado;Fuera de plazo;Intentos;Primer intento (%);Mejor intento (%);Aciertos;Contestadas;Preguntas;Terminado');
  assert.ok(students.includes(`${student.username};'=Ana;Hecho;No;1;80;80;4;5;5;${dayIn(srv)}`), res.text);
  assert.ok(students.some((row) => row.includes(';Sin empezar;')));
  assert.equal(questions.length, 6);
});

test('el orden de las preguntas cambia de un alumno a otro, pero son las mismas', async (t) => {
  const { srv, profe, group, student } = await start(t);
  const second = await newStudent(srv, group);
  const homework = await sendHomework(srv, profe, group, { count: 20 });
  const [a, b] = [(await doHomework(student, homework)).ids, (await doHomework(second, homework)).ids];
  assert.notDeepEqual(a, b);
  assert.deepEqual([...a].sort(), [...b].sort());
});

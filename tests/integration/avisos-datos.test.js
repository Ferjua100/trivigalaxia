// Los avisos y los cambios del profe tras apagar y encender el juego, con el mismo contenido o con otro, al exportar y borrar cuentas, y si una versión anterior toca el Panel (docs/AVISOS.md §3 y §5).
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeQuestions } from '../helpers.js';
import { rebootable } from '../deberes-jugar.js';
import { newClass } from '../deberes-kit.js';
import { ALL_TYPES, fails, ok, questionsIn, report, setup, teacherApi } from '../avisos-kit.js';
import { sendAnswer, startGame } from '../solo-kit.js';

const NEW_TEXT = '¿Cuál es la buena de verdad?';
const again = (who) => teacherApi(who);

test('reinicio con el mismo contenido: siguen los cambios, los avisos y la partida empezada antes del cambio', async (t) => {
  const game = await rebootable(t, { packs: ALL_TYPES }), { one } = questionsIn(game.srv);
  let teacher = await game.srv.registerUser({ teacher: true }), pupil = await game.srv.registerUser();
  const { question } = await startGame(pupil.client, { mode: 'classic', packIds: ['alfa'], difficulty: 1 }), old = game.srv.services.packs.original(question.id);
  const [changed, off] = [one('multiple', 2), one('truefalse', 2)], panel = again(teacher);
  await ok(panel.edit(question.id, old.t === 'truefalse' ? { a: !old.a } : { q: NEW_TEXT, a: (old.a + 1) % 4 }));
  await ok(panel.edit(changed.id, { q: NEW_TEXT })); await ok(panel.off(off.id));
  await ok(report(pupil, one('write', 2).id));
  await ok(teacher.client.patch('/api/teacher/control', { reports: false }));

  [teacher, pupil] = await game.reboot(teacher, pupil);
  const { packs } = game.srv.services, { served } = questionsIn(game.srv);
  assert.deepEqual([packs.current(changed.id).q, served().has(off.id), packs.isQuestionOff(off.id)], [NEW_TEXT, false, true]);
  assert.deepEqual((await again(teacher).list()).counts, { open: 1, fixed: 3 });
  assert.equal((await ok(pupil.client.get('/api/me'))).control.reportsOff, true);
  const back = await ok(pupil.client.get('/api/games/current?views=99'));
  assert.equal(back.question.q, question.q);
  assert.equal((await ok(sendAnswer(pupil.client, back.question, true))).result.correct, true);
});

test('reinicio con otro contenido: manda la publicada y se dice; la que ya no está no se enseña y vuelve si vuelve', async (t) => {
  const questions = makeQuestions('beta'), options = { packs: [{ id: 'beta', unlock: { type: 'free' }, questions }] }, game = await rebootable(t, options);
  let teacher = await game.srv.registerUser({ teacher: true }), panel = again(teacher);
  const [fixed, kept, off] = questions.filter((q) => q.t === 'multiple' && q.d === 1), tf = questions.filter((q) => q.t === 'truefalse' && q.d === 1);
  await ok(panel.edit(fixed.id, { q: NEW_TEXT })); await ok(panel.edit(kept.id, { x: 'Una explicación nueva.' }));
  await ok(panel.off(off.id)); await ok(panel.off(tf[0].id));

  // La versión nueva trae corregidas la primera y la apagada, y en el sitio de la de verdadero o falso hay otra con otro número.
  options.packs[0].questions = questions.map((q) => (q.id === fixed.id || q.id === off.id ? { ...q, x: 'El juego la trae ya corregida.' } : q.id === tf[0].id ? { ...q, id: 'beta-1-000' } : q));
  [teacher] = await game.reboot(teacher); panel = again(teacher);
  const { packs } = game.srv.services;
  assert.ok(packs.get('beta'), JSON.stringify(packs.skipped()));
  const { items, counts } = await panel.list('fixed');
  assert.equal(counts.fixed, 3, 'la que ya no está no se enseña');
  // Las que el juego trae cambiadas están también por mirar, las primeras, y cuentan en el número de Inicio y del Panel.
  const pupil = await game.srv.registerUser(), count = async () => (await ok(teacher.client.get('/api/me'))).notices.questionReports;
  await ok(report(pupil, tf[1].id));
  const waiting = await panel.list();
  assert.deepEqual([waiting.items.map(({ stale }) => stale), waiting.counts.open, await count()], [[true, true, false], 3, 3]);
  const by = Object.fromEntries(items.map((item) => [item.id, item]));
  assert.deepEqual([by[fixed.id].stale, by[fixed.id].state, by[fixed.id].question.q, by[fixed.id].question.x, by[fixed.id].mine.q], [true, 'original', fixed.q, 'El juego la trae ya corregida.', NEW_TEXT]);
  assert.deepEqual([by[off.id].stale, by[off.id].state, by[off.id].mine, packs.isQuestionOff(off.id)], [true, 'original', null, false]);
  assert.deepEqual([by[kept.id].stale, by[kept.id].state, by[kept.id].mine], [false, 'changed', null]);
  assert.equal(game.srv.db.prepare('SELECT COUNT(*) FROM question_fixes').pluck().get(), 4, 'al arrancar no se escribe nada');
  // «Vale» quita el aviso; editarla parte de la nueva.
  assert.equal((await ok(panel.restore(off.id))).item.stale, false);
  assert.equal(await count(), 2);
  const edited = (await ok(panel.edit(fixed.id, { q: '¿Y ahora cuál es la buena?' }))).item;
  assert.deepEqual([edited.stale, edited.state, edited.question.x], [false, 'changed', 'El juego la trae ya corregida.']);

  options.packs[0].questions = questions;
  [teacher] = await game.reboot(teacher); panel = again(teacher);
  assert.equal(game.srv.services.packs.isQuestionOff(tf[0].id), true, 'al volver la pregunta, sigue apagada');
  assert.equal((await panel.item(fixed.id)).stale, true);
});

test('una versión anterior no mira las tablas; si toca el Panel, el botón vuelve encendido y los cambios siguen', async (t) => {
  const game = await rebootable(t, { packs: ALL_TYPES }), { one } = questionsIn(game.srv), { id } = one('multiple');
  let teacher = await game.srv.registerUser({ teacher: true });
  await ok(again(teacher).off(id)); await ok(teacher.client.patch('/api/teacher/control', { reports: false, modes: { wheel: false } }));
  // Lo que deja guardado la anterior al cambiar algo: todo lo que conoce, sin reportsOff.
  const { db } = game.srv, { reportsOff, ...known } = JSON.parse(db.prepare("SELECT value FROM app_kv WHERE key = 'teacher:control'").pluck().get());
  assert.equal(reportsOff, true);
  db.prepare("UPDATE app_kv SET value = ? WHERE key = 'teacher:control'").run(JSON.stringify(known));
  [teacher] = await game.reboot(teacher);
  const control = await ok(teacher.client.get('/api/teacher/control'));
  assert.deepEqual([control.reports, control.modes.find((mode) => mode.id === 'wheel').on, (await again(teacher).item(id)).state], [true, false, 'off']);
});

test('una apagada que ya no cabe (el juego trae menos) sigue encendida, y se puede quitar la marca', async (t) => {
  const { srv, panel } = await setup(t), { packs } = srv.services, beta = packs.published().find(({ id }) => id === 'beta').byDifficulty[1];
  for (const { id } of beta.slice(0, 20)) await ok(panel.off(id));
  const last = beta[30].id;
  srv.db.prepare("INSERT INTO question_fixes (question_id, pack_id, base_hash, off, changes, created_at, updated_at) SELECT ?, pack_id, ?, 1, NULL, 9e12, 9e12 FROM question_fixes LIMIT 1").run(last, (await panel.item(last)).version);
  packs.setFixes(srv.db.prepare('SELECT question_id AS questionId, base_hash AS baseHash, off, changes, updated_at AS updatedAt FROM question_fixes').all());
  const item = await panel.item(last);
  assert.deepEqual([item.state, item.stale, packs.isQuestionOff(last)], ['original', false, false]);
  await fails(panel.off(last), 409, 'conflict');
  await ok(panel.off(last, false));
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM question_fixes').pluck().get(), 20);
});

test('exportar y borrar: la alumna, sus avisos sin saber qué se hizo con ellos; el profe, además lo que cambió, y el cambio se queda sin su nombre', async (t) => {
  const { srv, teacher, one, panel } = await setup(t), { students: [ana] } = await newClass(srv, { people: 1, teacher }), other = teacherApi(await srv.registerUser({ teacher: true })), { id } = one('multiple'), { accountData } = srv.services;
  await ok(report(ana, id)); await ok(report(teacher, id)); await ok(panel.edit(id, { q: NEW_TEXT }));
  await ok(report(teacher, one('write').id));
  const kid = accountData.exportUser(ana.id).tables, grown = accountData.exportUser(teacher.id).tables;
  assert.deepEqual(kid.question_reports.map(({ created_at: at, ...row }) => row), [{ user_id: ana.id, question_id: id, pack_id: 'alfa', reason: 'respuesta-mal', day: '2031-03-10' }]);
  assert.equal(kid.question_fixes, undefined);
  assert.deepEqual([grown.question_reports.length, grown.question_fixes.map((row) => [row.question_id, row.changes, 'base_hash' in row])], [2, [[id, { q: NEW_TEXT }, false]]]);

  srv.services.accountData.deleteUser(ana.id);
  assert.deepEqual(accountData.remainingRows(ana.id), {});
  assert.equal((await other.item(id)).reports.before, 1);
  accountData.deleteUser(teacher.id);
  assert.deepEqual(accountData.remainingRows(teacher.id), {});
  const item = await other.item(id);
  assert.deepEqual([item.state, item.question.q, item.changedBy, item.reports.before], ['changed', NEW_TEXT, null, 0]);
});

// Preguntas con sonido jugando solo (docs/SONIDO.md §3): lo que viaja, el margen para oírlo, topes, «Ahora no puedo oír», repaso,
// Campaña, Supervivencia, y el interruptor del profe y el ajuste de cada uno.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ADVENTURE, DIFFICULTIES } from '../../shared/constants.js';
import { LEAD_EXTRA_MS, leadFor } from '../../shared/sounds.js';
import { isNewFormat } from '../../shared/formats.js';
import { cacheControlFor } from '../../server/index.js';
import { startTestServer } from '../helpers.js';
import { TEST_SOUNDS, makeSoundQuestions } from '../fixtures/packs.js';
import { abandon, newTeacher } from '../clases-kit.js';
import { NOW, assertNoSound, assertSound, gameWithSound, onlyFresh, setSounds, startSoundServer } from '../sonidos-kit.js';
import { assertNoLeak, fails, installFakeClock, ok, playToEnd, sendAnswer, startGame } from '../solo-kit.js';

const questionOf = (srv, view) => srv.services.questions.getQuestion(view.id);
const heard = (srv, list) => list.filter((q) => questionOf(srv, q).snd);
const noSound = (who, question) => who.client.post('/api/games/current/no-sound', { seq: question.seq });
const current = (who, query = 'formats=1&sounds=1') => who.client.get(`/api/games/current?${query}`);

test('partida rápida: como mucho 2 de 10, sin decir qué suena hasta corregir, y se ve igual al reanudar y en el resumen', async (t) => {
  const srv = await startSoundServer(t);
  const player = await srv.registerUser();
  onlyFresh(srv, player.id, (q) => Boolean(q.snd) || isNewFormat(q.t));
  let { question } = await startGame(player.client, { mode: 'classic', packIds: ['alfa'], difficulty: 1, ...NOW });
  const seen = [];
  let end;
  while (question) {
    const q = questionOf(srv, question);
    seen.push(q);
    assertNoSound(question);
    assertSound(srv, question, q);
    const lead = q.snd ? leadFor(TEST_SOUNDS[q.snd].ms) : 0;
    assert.ok(question.leadMs <= lead && question.leadMs > lead - 1000, `${question.leadMs} de ${lead}`);
    assert.equal(question.canSkipSound, Boolean(q.snd));
    const again = await ok(current(player));
    assertNoSound(again);
    assert.deepEqual(again.question.sound, question.sound);
    const body = await ok(sendAnswer(player.client, question, true));
    assert.equal(body.result.say, q.snd ? q.say : undefined, 'al corregir sí se dice');
    if (body.finished) { end = body; break; }
    const resumed = await ok(current(player));
    assert.deepEqual([resumed.lastQuestion.sound, resumed.result.say], [question.sound, q.snd ? q.say : undefined]);
    const next = await ok(player.client.post('/api/games/current/next'));
    if (next.finished) end = next;
    ({ question } = next);
  }
  assert.deepEqual([seen.length, seen.filter((q) => q.snd).length], [10, 2]);
  assert.ok(seen.filter((q) => isNewFormat(q.t)).length <= 3);
  assert.ok(seen.every((q, i) => !i || !(q.snd || isNewFormat(q.t)) || !(seen[i - 1].snd || isNewFormat(seen[i - 1].t))), 'nunca dos especiales seguidas');
  const check = (answers) => answers.forEach((entry, i) => { assertSound(srv, entry, seen[i]); assert.equal(entry.say, seen[i].snd ? seen[i].say : undefined); });
  check(end.summary.answers);
  const last = (await ok(player.client.get('/api/games/last'))).result;
  check(last.summary.answers);
  assert.doesNotMatch(JSON.stringify(last), /ruido:/, 'la referencia no sale nunca');
});

test('el reloj no corre mientras suena: rapidez, límite, Congelar, segunda oportunidad y contestar antes de que acabe', async (t) => {
  const srv = await startSoundServer(t);
  const clock = installFakeClock(srv.ctx);
  const classic = (q) => q.t === 'multiple';
  const ms = (game) => game.question.sound.ms;
  const LIMIT = DIFFICULTIES[1].seconds * 1000;

  const early = await gameWithSound(srv, { want: classic });
  assert.deepEqual([early.question.leadMs, early.question.remainingMs, early.question.timeLimitMs], [ms(early) + LEAD_EXTRA_MS, LIMIT, LIMIT]);
  clock.advance(500);
  const during = await ok(current(early));
  assert.deepEqual([during.question.leadMs, during.question.remainingMs], [early.question.leadMs - 500, LIMIT]);
  const quick = await ok(sendAnswer(early.client, early.question, true));
  assert.equal(quick.result.ms, 0, 'contestar antes de que acabe es la máxima rapidez, no más');

  const late = await gameWithSound(srv, { want: classic });
  clock.advance(late.question.leadMs + 4000);
  const slow = await ok(sendAnswer(late.client, late.question, true));
  assert.equal(slow.result.ms, 4000);
  assert.ok(slow.result.points < quick.result.points);

  const limit = await gameWithSound(srv, { want: classic });
  clock.advance(limit.question.leadMs + LIMIT - 100);
  assert.equal((await ok(sendAnswer(limit.client, limit.question, true))).result.correct, true, 'el límite también se corre');
  const over = await gameWithSound(srv, { want: classic });
  clock.advance(over.question.leadMs + LIMIT + 5000);
  assert.equal((await ok(sendAnswer(over.client, over.question, true))).result.timedOut, true);

  const frozen = await gameWithSound(srv, { want: classic });
  srv.services.inventory.addPowerup(frozen.id, 'freeze', 1);
  const effect = await ok(frozen.client.post('/api/games/current/powerup', { seq: frozen.question.seq, powerup: 'freeze' }));
  assert.deepEqual([effect.question.leadMs, effect.question.remainingMs], [frozen.question.leadMs, LIMIT + 10_000], 'Congelar mientras suena no se pierde');
  clock.advance(frozen.question.leadMs + LIMIT + 8000);
  assert.equal((await ok(sendAnswer(frozen.client, frozen.question, true))).result.correct, true);

  const shielded = await gameWithSound(srv, { want: classic });
  srv.services.inventory.addPowerup(shielded.id, 'shield', 1);
  await ok(shielded.client.post('/api/games/current/powerup', { seq: shielded.question.seq, powerup: 'shield' }));
  clock.advance(100);
  const retry = await ok(sendAnswer(shielded.client, shielded.question, false));
  assert.deepEqual([retry.question.secondChance, retry.question.leadMs, retry.question.remainingMs], [true, shielded.question.leadMs - 100, LIMIT]);
  assertNoSound(retry.question);
  assert.equal(retry.result?.say, undefined, 'el escudo no descubre lo que suena');
});

test('«Ahora no puedo oír»: gratis, una vez, y ya no salen más; no sirve para esquivar', async (t) => {
  const srv = await startSoundServer(t);
  const clock = installFakeClock(srv.ctx);
  const game = await gameWithSound(srv);
  await fails(noSound(game, { seq: game.question.seq + 1 }), 409, 'conflict');
  const swapped = await ok(noSound(game, game.question));
  assertNoLeak(swapped);
  assert.deepEqual([swapped.soundSkipped, swapped.question.number, swapped.question.sound, swapped.question.canSkipSound, swapped.question.leadMs], [true, 1, null, false, 0]);
  assert.ok(swapped.question.seq > game.question.seq);
  assert.equal(swapped.question.remainingMs, swapped.question.timeLimitMs);
  assert.equal((await fails(noSound(game, swapped.question), 409, 'conflict')).details.reason, 'no_sound');
  assert.equal((await fails(sendAnswer(game.client, game.question), 409, 'conflict')).details.reason, 'not_current', 'la de antes ya no se puede contestar');
  const { end, questions } = await playToEnd(game.client, swapped.question, () => true);
  assert.deepEqual([questions.length, heard(srv, questions).length], [10, 0], 'las otras 10, sin sonido');
  assert.deepEqual([end.summary.total, end.summary.correct, end.summary.perfect], [10, 10, true], 'no cuenta como fallo');

  // En la siguiente partida vuelven a salir, y se puede volver a usar.
  const { question } = await startGame(game.client, { mode: 'classic', packIds: ['alfa'], difficulty: 1, ...NOW });
  assert.ok(question);
  await abandon(game);

  const late = await gameWithSound(srv);
  clock.advance(late.question.leadMs + late.question.timeLimitMs + 5000);
  assert.equal((await fails(noSound(late, late.question), 409, 'conflict')).details.reason, 'time_over');

  const done = await gameWithSound(srv);
  await ok(sendAnswer(done.client, done.question, false));
  assert.equal((await fails(noSound(done, done.question), 409, 'conflict')).details.reason, 'no_question');

  // El doble que ya había puesto pasa a la nueva.
  const paid = await gameWithSound(srv);
  srv.services.inventory.addPowerup(paid.id, 'double', 1);
  await ok(paid.client.post('/api/games/current/powerup', { seq: paid.question.seq, powerup: 'double' }));
  const kept = await ok(noSound(paid, paid.question));
  assert.deepEqual([kept.question.double, kept.question.powerup], [true, 'double']);
  // 50/50 y Congelar solo valían para la que se va: vuelven a su sitio y se puede usar otro en la nueva.
  for (const powerup of ['fifty', 'freeze']) {
    const spent = await gameWithSound(srv, { want: (q) => q.t === 'multiple' });
    srv.services.inventory.addPowerup(spent.id, powerup, 1);
    const owned = () => srv.services.inventory.getPowerups(spent.id)[powerup];
    const before = owned();
    const use = (question) => spent.client.post('/api/games/current/powerup', { seq: question.seq, powerup });
    await ok(use(spent.question));
    assert.equal(owned(), before - 1);
    const fresh = await ok(noSound(spent, spent.question));
    assert.deepEqual([fresh.question.powerup, fresh.game.powerups.remainingInGame, fresh.game.powerups.inventory[powerup], owned()], [null, 3, before, before], powerup);
  }
  // Con el escudo ya gastado en ella sería esquivar un fallo.
  const wrong = await gameWithSound(srv, { want: (q) => q.t === 'multiple' });
  srv.services.inventory.addPowerup(wrong.id, 'shield', 1);
  await ok(wrong.client.post('/api/games/current/powerup', { seq: wrong.question.seq, powerup: 'shield' }));
  const second = await ok(sendAnswer(wrong.client, wrong.question, false));
  assert.deepEqual([second.question.secondChance, second.question.canSkipSound], [true, false]);
  assert.equal((await fails(noSound(wrong, second.question), 409, 'conflict')).details.reason, 'not_allowed');
  await fails(srv.client().post('/api/games/current/no-sound', { seq: 1 }), 401, 'unauthorized');
});

test('quién las recibe: pestañas antiguas y quien no las quiere, no; en Contrarreloj, Reto diario y jefes, nadie', async (t) => {
  const srv = await startSoundServer(t);
  const start = async (body, prepare = () => {}) => {
    const player = await srv.registerUser();
    onlyFresh(srv, player.id, (q) => Boolean(q.snd));
    prepare(player);
    const { question } = await startGame(player.client, { mode: 'classic', packIds: ['alfa'], difficulty: 1, formats: 1, ...body });
    const { questions } = await playToEnd(player.client, question, () => true, { max: 30 });
    return heard(srv, questions).length;
  };
  assert.equal(await start({ sounds: 1 }), 2);
  assert.equal(await start({}), 0, 'pestaña antigua');
  assert.equal(await start({ sounds: 0 }), 0);
  assert.equal(await start({ sounds: 1 }, (p) => srv.services.users.updateSettings(p.id, { questionSounds: false })), 0, 'apagadas en Ajustes');

  const player = await srv.registerUser();
  onlyFresh(srv, player.id, (q) => Boolean(q.snd));
  for (const body of [{ mode: 'timeattack', packIds: ['alfa'], difficulty: 1 }, { mode: 'daily' }]) {
    let { question } = await startGame(player.client, { ...body, ...NOW });
    for (let i = 0; i < 9 && question; i++) {
      assert.equal(questionOf(srv, question).snd, undefined, body.mode);
      ({ question } = await ok(sendAnswer(player.client, question, true, { advance: true })));
    }
    if (question) await abandon(player);
  }
  // Supervivencia: salen, con tope en cada tramo de 10 y nunca seguidas.
  const survivor = await srv.registerUser();
  onlyFresh(srv, survivor.id, (q) => Boolean(q.snd));
  let { question } = await startGame(survivor.client, { mode: 'survival', packIds: ['alfa'], difficulty: 1, ...NOW });
  const seen = [];
  while (seen.length < 25) {
    seen.push(Boolean(questionOf(srv, question).snd));
    ({ question } = await ok(sendAnswer(survivor.client, question, true, { advance: true })));
  }
  assert.ok(seen.filter(Boolean).length >= 3);
  for (let i = 0; i < seen.length; i++) assert.ok(seen.slice(i, i + 10).filter(Boolean).length <= 2 && !(seen[i] && seen[i + 1]), JSON.stringify(seen));
});

test('Campaña: niveles normales sí, jefes no', async (t) => {
  const srv = await startSoundServer(t);
  const player = await srv.registerUser();
  const seen = { normal: 0, boss: 0 };
  for (let level = 1; level <= ADVENTURE.levelsPerPlanet; level++) {
    onlyFresh(srv, player.id, (q) => Boolean(q.snd));
    const started = await startGame(player.client, { mode: 'adventure', packId: 'alfa', level, ...NOW });
    const { questions } = await playToEnd(player.client, started.question);
    seen[level === ADVENTURE.levelsPerPlanet ? 'boss' : 'normal'] += heard(srv, questions).length;
  }
  assert.ok(seen.normal > 0);
  assert.equal(seen.boss, 0);
});

test('interruptor del profe: nadie recibe más, la partida empezada termina con las suyas, y vuelven al encenderlo', async (t) => {
  const srv = await startSoundServer(t);
  const profe = await newTeacher(srv);
  const nina = await srv.registerUser();
  await fails(nina.client.patch('/api/teacher/control', { sounds: false }), 403, 'teacher_required');
  await fails(profe.client.patch('/api/teacher/control', { sounds: 'no' }), 400, 'validation');
  const started = await gameWithSound(srv);
  const ws = await srv.connectWs({ client: nina.client });
  assert.equal((await ok(nina.client.get('/api/me'))).control.soundsOff, false);
  const { sounds } = await setSounds(profe, false).then((body) => body.panel ?? body);
  assert.equal(sounds, false);
  assert.equal((await ws.waitFor('control_changed')).control.soundsOff, true, 'aviso en vivo');
  assert.equal((await ok(nina.client.get('/api/me'))).control.soundsOff, true);

  assertSound(srv, (await ok(current(started))).question);
  const { questions } = await playToEnd(started.client, started.question);
  assert.equal(heard(srv, questions).length, 2, 'la empezada termina como empezó');
  for (const mode of ['classic', 'survival']) {
    onlyFresh(srv, nina.id, (q) => Boolean(q.snd));
    let { question } = await startGame(nina.client, { mode, packIds: ['alfa'], difficulty: 1, ...NOW });
    for (let i = 0; i < 9 && question; i++) {
      assert.equal(question.sound, null);
      ({ question } = await ok(sendAnswer(nina.client, question, true, { advance: true })));
    }
    if (question) await abandon(nina);
  }
  await setSounds(profe, true);
  assert.equal((await ws.waitFor('control_changed', { where: (m) => !m.control.soundsOff })).control.soundsOff, false);
  onlyFresh(srv, nina.id, (q) => Boolean(q.snd));
  const { question } = await startGame(nina.client, { mode: 'classic', packIds: ['alfa'], difficulty: 2, ...NOW });
  assert.ok(heard(srv, (await playToEnd(nina.client, question)).questions).length > 0);
});

test('repaso: entran como cualquier fallo; apagadas se guardan sin salir; «no puedo oír» las cambia o las quita', async (t) => {
  const srv = await startSoundServer(t);
  const profe = await newTeacher(srv);
  const player = await srv.registerUser();
  const { activity } = srv.services;
  const all = srv.services.packs.get('alfa').questions;
  const fail = (list, who = player) => list.forEach((q) => activity.recordAnswer({ userId: who.id, questionId: q.id, packId: 'alfa', difficulty: q.d, correct: false, ms: 1000, streak: 0, mode: 'classic' }));
  const withSound = all.filter((q) => q.snd && !isNewFormat(q.t)).slice(0, 2);
  const without = all.filter((q) => !q.snd && !isNewFormat(q.t)).slice(0, 6);
  fail([...withSound, ...without]);
  const count = async () => (await ok(player.client.get('/api/me'))).user.reviewCount ?? srv.services.review.count(player.id);
  assert.equal(srv.services.review.count(player.id), 8);
  await setSounds(profe, false);
  assert.equal(srv.services.review.count(player.id), 6);
  await setSounds(profe, true);
  srv.services.users.updateSettings(player.id, { questionSounds: false });
  assert.equal(await count(), 6);
  srv.services.users.updateSettings(player.id, { questionSounds: true });

  let started = await startGame(player.client, { mode: 'review', ...NOW });
  assert.equal(started.game.total, 8);
  assert.equal(started.question.sound && questionOf(srv, started.question).snd ? 1 : 0, started.question.sound ? 1 : 0);
  // Una pestaña antigua no puede seguirla; una que las tiene apagadas, sí.
  await fails(current(player, 'formats=1'), 409, 'client_outdated');
  assert.equal((await ok(current(player, 'formats=1&sounds=0'))).game.total, 8);
  let { question } = started;
  while (!question.sound) ({ question } = await ok(sendAnswer(player.client, question, true, { advance: true })));
  const skipped = await ok(noSound(player, question));
  assert.deepEqual([skipped.question?.sound ?? null, skipped.game.total <= 7], [null, true], 'no hay más fallos que poner: las de sonido se quitan');
  if (skipped.question) assert.equal(heard(srv, (await playToEnd(player.client, skipped.question)).questions).length, 0);

  // Solo hay de sonido: sin ellas no hay repaso, y se dice por qué.
  const only = await srv.registerUser();
  fail(all.filter((q) => q.snd).slice(0, 1), only);
  await fails(only.client.post('/api/games', { mode: 'review', formats: 1 }), 409, 'client_outdated');
  started = await startGame(only.client, { mode: 'review', ...NOW });
  const ended = await ok(noSound(only, started.question));
  assert.deepEqual([ended.finished, ended.question, ended.summary.answers.length], [true, null, 0], 'no queda ninguna: se acaba sin fallos');
  assert.deepEqual([ended.rewards?.coins ?? 0, srv.services.review.count(only.id)], [0, 1], 'ni premio, ni se da por aprendida');
});

test('un planeta (de prueba) de solo sonidos: mensaje claro para cada caso', async (t) => {
  const srv = await startSoundServer(t);
  const profe = await newTeacher(srv);
  const nina = await srv.registerUser();
  const { packs } = srv.services;
  const alfa = packs.get('alfa');
  const real = packs.get;
  const muted = { ...alfa, questions: alfa.questions.filter((q) => q.snd), byDifficulty: Object.fromEntries(Object.entries(alfa.byDifficulty).map(([d, list]) => [d, list.filter((q) => q.snd)])) };
  packs.get = (id) => (id === 'alfa' ? muted : real(id));
  const post = (body) => nina.client.post('/api/games', { mode: 'classic', packIds: ['alfa'], difficulty: 1, ...body });
  await fails(post({ formats: 1 }), 409, 'client_outdated');
  const off = await fails(post({ formats: 1, sounds: 0 }), 409, 'conflict');
  assert.deepEqual([off.details.reason, off.message], ['sounds_muted', 'Aquí solo hay preguntas con sonido, y las tienes apagadas. Enciéndelas en Ajustes › «Preguntas con sonido».']);
  assert.match((await fails(nina.client.post('/api/games', { mode: 'timeattack', packIds: ['alfa'], difficulty: 1, ...NOW }), 409, 'conflict')).message, /llevan sonido/);
  await setSounds(profe, false);
  const locked = await fails(post(NOW), 403, 'locked');
  assert.equal(locked.details.reason, 'sounds_off');
  assert.match(locked.message, /tu profe las ha apagado/);
});

test('una partida guardada por la versión anterior sigue, con una pestaña antigua o nueva, y el interruptor sobrevive a un reinicio', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'tg-sonidos-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const packs = [{ id: 'alfa', soundQuestions: makeSoundQuestions('alfa') }];
  const first = await startTestServer({ packs, config: { DATA_DIR: dir } });
  const profe = await newTeacher(first);
  await setSounds(profe, false);
  const player = await first.registerUser({ username: 'DeAntes' });
  const { question } = await startGame(player.client, { mode: 'classic', packIds: ['alfa'], difficulty: 1, formats: 1 });
  // Como la guardaba la versión anterior: sin nada de sonidos.
  const row = first.db.prepare('SELECT rowid AS id, state FROM solo_games').get();
  const state = JSON.parse(row.state);
  delete state.sounds; delete state.cannotHear; delete state.current.startsAt;
  first.db.prepare('UPDATE solo_games SET state = ? WHERE rowid = ?').run(JSON.stringify(state), row.id);
  await first.close();

  const srv = await startTestServer({ packs, config: { DATA_DIR: dir } });
  t.after(() => srv.close());
  assert.equal(srv.services.control.isSoundsOn(), false);
  const client = await srv.login('DeAntes');
  const again = await ok(client.get('/api/games/current?formats=1'));
  assert.deepEqual([again.question.id, again.question.leadMs, again.question.sound], [question.id, 0, null]);
  const { questions } = await playToEnd(client, again.question);
  assert.equal(heard(srv, questions).length, 0);
});

test('los archivos de /snd/q se guardan para siempre en el navegador y el micrófono solo es para esta página', async (t) => {
  assert.match(cacheControlFor('/snd/q/500000000001.mp3', true), /max-age=31536000.*immutable/);
  assert.doesNotMatch(cacheControlFor('/js/app.js', true), /immutable/);
  const srv = await startSoundServer(t);
  assert.match((await fetch(srv.url)).headers.get('permissions-policy'), /microphone=\(self\)/);
});

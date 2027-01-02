// La energía del clan de la clase (docs/CLAN.md §5): cuánto vale cada partida, los topes, subir de nivel, los 14 días y que no se sume sin jugar ni repitiendo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLAN, levelOf } from '../../shared/clan.js';
import { addDays, gameDay, weekStart } from '../../server/lib/dates.js';
import { createClan, enter, fails, ok, setup } from '../clan-kit.js';
import { answerSome, newGroup, newStudent, newTeacher } from '../clases-kit.js';
import { jugador } from '../royale-kit.js';
import { startGame } from '../solo-kit.js';

const MONDAY = '2027-01-11T09:00:00Z';
const clanOf = (srv, clase) => srv.db.prepare('SELECT * FROM clans WHERE group_id = ?').get(clase.id);
const shareOf = (srv, clase, who) => srv.db.prepare('SELECT energy FROM clan_step_share WHERE group_id = ? AND user_id = ?').pluck().get(clase.id, who.id) ?? 0;
/** Una partida terminada, como la cuenta el juego. */
const play = (srv, who, type = 'classic_end', data = { game: 'cards' }) => srv.services.events.emit(type, who.id, data);
/** Un paso tan caro que no se llena, para ver lo que suma cada partida. */
const dear = (srv, clase) => srv.db.prepare('UPDATE clans SET step = 51, step_cost = 52 WHERE group_id = ?').run(clase.id);
const front = (who, clase) => ok(who.client.get(`/api/clan/${clase.id}`));
async function at(t, n, opts) { const all = await setup(t, { n, ...opts }); all.srv.setNow(MONDAY); all.srv.db.prepare('UPDATE users SET last_seen_at = ?').run(all.srv.ctx.now()); all.srv.db.prepare('UPDATE clans SET step_at = ?').run(all.srv.ctx.now()); all.srv.db.prepare('UPDATE sessions SET expires_at = 9e15').run(); return all; }

test('5, 4, 3, 2, 1 y nada más en la semana, seguidas o en varios días y del juego que sean; el lunes, otra vez', async (t) => {
  const { srv, clase, kids: [ana, beto] } = await at(t, 2);
  dear(srv, clase);
  const energy = () => clanOf(srv, clase).energy, games = [['game_end', { total: 5 }], ['crossword_done', { first: true, own: 0, rows: 9 }], ['classic_end', {}], ['birds_run', { acabada: true, gana: true, bien: 3, mal: 1 }], ['royale_end', { rendida: false }], ['crossword_online', {}]];
  const given = [];
  for (const [type, data] of games) { const before = energy(); play(srv, ana, type, data); given.push(energy() - before); }
  assert.deepEqual(given, [5, 4, 3, 2, 1, 0]);
  srv.db.prepare('UPDATE clans SET energy = 0').run(); dear(srv, clase); srv.db.prepare('DELETE FROM clan_step_share').run();
  for (let day = 0; day < 6; day++) { play(srv, beto); srv.advanceDays(1); }
  assert.equal(energy(), 15, 'repartidas, lo mismo');
  srv.advanceDays(1);      // lunes
  play(srv, ana); assert.equal(energy(), 20);
  assert.equal(srv.db.prepare('SELECT MAX(games) FROM clan_days').pluck().get(), 5, 'más de cinco al día no se apunta');
});

test('lo que no es una partida terminada no suma, y no hay ninguna ruta que sume', async (t) => {
  const { srv, profe, clase, kids: [ana] } = await at(t, 1);
  for (const [type, data] of [['game_end', { total: 4 }], ['game_end', { total: 9, expired: true }], ['crossword_done', { first: false, own: 1, rows: 9 }], ['birds_run', { acabada: false, bien: 4, mal: 0 }], ['birds_run', { acabada: true, gana: false, bien: 0, mal: 0 }], ['royale_end', { rendida: true }], ['chess_learn', { kind: 'mate', n: 1 }], ['answer', { correct: true, packId: 'alfa' }], ['calc_answer', { ok: true }]]) play(srv, ana, type, data);
  play(srv, profe);      // una cuenta de profe no ayuda
  for (const path of ['', '/energy', '/claim', '/seen']) await ana.client.post(`/api/clan/${clase.id}${path}`, { energy: 99, level: 9, games: 5 });
  assert.equal(clanOf(srv, clase).energy, 0); assert.equal(clanOf(srv, clase).step, 0);
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM clan_days').pluck().get(), 0);
});

test('de verdad: una partida de TriviGalaxia y una batalla de Royale suman una vez, aunque se manden dos', async (t) => {
  const { srv, clase, kids: [ana, beto] } = await at(t, 2);
  dear(srv, clase);
  const game = await startGame(ana.client, { mode: 'classic', packIds: ['alfa'], difficulty: 1, count: 5 });
  const { body } = await answerSome(ana, game, { decide: () => false });
  assert.ok(body.finished ?? body.summary ?? !body.question);
  assert.equal(clanOf(srv, clase).energy, 5, 'fallar todo también es jugar');
  await ana.client.post('/api/games/current/finish'); await ana.client.post('/api/games/current/abandon');
  assert.equal(clanOf(srv, clase).energy, 5);
  const yo = await jugador(srv, beto);
  yo.hace('batalla', [{ modeId: 'classic', result: 'lose', crowns: 0, enemyCrowns: 3, durationSec: 100, mathCorrect: 3, mathWrong: 0, arenaId: 'reino_aprendices', difficulty: 'normal', cardsPlayed: [] }]);
  const sobre = yo.sobre();
  await yo.manda(sobre); await yo.manda(sobre, { repetida: true });
  assert.equal(clanOf(srv, clase).energy, 10);
});

test('nadie llena un paso en solitario; entre dos, sí: sube el nivel, sobra lo que sobra y se vacían los topes', async (t) => {
  const { srv, clase, kids: [ana, beto] } = await at(t, 2);
  assert.equal(clanOf(srv, clase).step_cost, 1.5 * CLAN.energy.minPeople, 'menos de cuatro cuentan como cuatro');
  for (let i = 0; i < 5; i++) play(srv, ana);
  assert.deepEqual([clanOf(srv, clase).step, clanOf(srv, clase).energy, shareOf(srv, clase, ana)], [0, 3, 3]);
  play(srv, beto);      // su tope también es 3
  const { step, energy, step_cost: cost } = clanOf(srv, clase);
  assert.deepEqual([step, energy, cost], [1, 0, 12]);
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM clan_step_share').pluck().get(), 0);
  const { clan, levelUp, energy: bar } = await front(ana, clase);
  assert.deepEqual([clan.level, levelUp, bar], [2, { from: 1, to: 2 }, { percent: 0, rays: 5 }]);
  await ok(ana.client.post(`/api/clan/${clase.id}/seen`, { level: 99 }));
  assert.equal((await front(ana, clase)).levelUp, null); assert.ok((await front(beto, clase)).levelUp);
  assert.equal(srv.db.prepare('SELECT step_seen FROM clan_people WHERE user_id = ?').pluck().get(ana.id), 1, 'nunca más allá de lo que hay');
  await fails(ana.client.post(`/api/clan/${clase.id}/seen`, { level: 0 }), 400, 'validation');
});

test('lo que sobra pasa al paso siguiente; la meta no sube si llega gente, y baja si hay menos', async (t) => {
  const { srv, clase, kids } = await at(t, 6);
  const cost = clanOf(srv, clase).step_cost;
  assert.equal(cost, 9);
  for (let i = 0; i < 2; i++) await newStudent(srv, clase);
  play(srv, kids[0]); assert.equal(clanOf(srv, clase).step_cost, 9);
  play(srv, kids[1]); play(srv, kids[2]);
  assert.deepEqual([clanOf(srv, clase).step, clanOf(srv, clase).energy], [1, 5]);      // 4,5 + 4,5 llenan el paso; los 5 de la tercera, al siguiente
  const now = clanOf(srv, clase).step_cost;
  srv.db.prepare('UPDATE users SET last_seen_at = 1 WHERE id IN (?, ?)').run(kids[4].id, kids[5].id);
  play(srv, kids[3]);
  assert.ok(clanOf(srv, clase).step_cost < now);
});

test('dos pasos de golpe: se dice una vez, con el último nivel', async (t) => {
  const { srv, clase, kids: [ana, beto] } = await at(t, 2);
  const said = []; srv.services.clanChat.system = (groupId, what) => said.push({ groupId, ...what });
  srv.db.prepare('UPDATE clans SET energy = 18').run();      // como si sobrara para dos: cuestan 6 y 12
  play(srv, ana);
  assert.equal(clanOf(srv, clase).step, 2);
  assert.deepEqual(said, [{ groupId: clase.id, id: 'level', level: levelOf(2) }]);
  play(srv, beto); assert.equal(said.length, 1);
});

test('si el chat fallara al contarlo, la energía no se pierde', async (t) => {
  const { srv, clase, kids: [ana, beto] } = await at(t, 2);
  srv.services.clanChat.system = () => { throw new Error('roto'); };
  play(srv, ana); play(srv, beto);
  assert.equal(clanOf(srv, clase).step, 1);
});

test('14 días sin subir: entra alguien y sube uno, aunque entren dos a la vez; un profe no lo mueve', async (t) => {
  const { srv, profe, clase, kids: [ana, beto] } = await at(t, 2);
  play(srv, ana);
  srv.advanceDays(13); await ok(ana.client.get('/api/me')); assert.equal(clanOf(srv, clase).step, 0);
  srv.advanceDays(1);
  await ok(profe.client.get('/api/me')); await ok(profe.client.get(`/api/clan/${clase.id}`)); assert.equal(clanOf(srv, clase).step, 0);
  await Promise.all([ok(ana.client.get('/api/me')), ok(beto.client.get(`/api/clan/${clase.id}`))]);
  assert.deepEqual([clanOf(srv, clase).step, clanOf(srv, clase).energy], [1, 0]);
  srv.db.prepare('UPDATE sessions SET expires_at = 9e15').run(); srv.advanceDays(90); await ok(ana.client.get('/api/me'));
  assert.equal(clanOf(srv, clase).step, 2, 'tras un verano, uno; no seis');
});

test('en seis clases: cuenta entera en todas, y la semana es la de la persona', async (t) => {
  const { srv, clase, kids: [ana] } = await at(t, 1);
  const others = [];
  for (let i = 0; i < 5; i++) { const profe = await newTeacher(srv), one = await newGroup(profe); await ok(ana.client.post('/api/groups/join', { code: one.code })); await createClan(profe, one, [ana]); others.push(one); }
  for (const one of [clase, ...others]) dear(srv, one);
  play(srv, ana); play(srv, ana);
  for (const one of [clase, ...others]) assert.equal(clanOf(srv, one).energy, 9);
});

test('19 personas: una sola, a tope, no sube nada en diez semanas más que lo de los 14 días; en clase, varios niveles el primer día', async (t) => {
  const { srv, clase, kids } = await at(t, 19);
  for (let week = 0; week < 10; week++) { srv.db.prepare('UPDATE users SET last_seen_at = ?').run(srv.ctx.now()); for (let i = 0; i < 5; i++) play(srv, kids[0]); srv.advanceDays(7); }
  assert.equal(clanOf(srv, clase).step, 0);
  for (let i = 0; i < 3; i++) for (const kid of kids) play(srv, kid);
  assert.ok(clanOf(srv, clase).step >= 2);
  const said = srv.db.prepare("SELECT body FROM clan_messages WHERE kind = 'system'").pluck().all().map((body) => JSON.parse(body)).filter(({ id }) => id === 'level');
  assert.equal(said.at(-1).level, levelOf(clanOf(srv, clase).step), 'y el chat lo cuenta');
});

test('sin clan no se apunta nada; apagado, tampoco', async (t) => {
  const { srv, profe, clase, kids: [ana] } = await setup(t, { n: 1, clan: false });
  play(srv, ana); assert.equal(srv.db.prepare('SELECT COUNT(*) FROM clan_days').pluck().get(), 0);
  await createClan(profe, clase, [ana]); await ok(profe.client.patch(`/api/groups/${clase.id}/clan`, { enabled: false }));
  play(srv, ana); assert.equal(srv.db.prepare('SELECT COUNT(*) FROM clan_days').pluck().get(), 0);
});

test('los días duran cinco semanas; la barra va de 5 en 5 y nunca dice 100', async (t) => {
  const { srv, clase, kids: [ana] } = await at(t, 1);
  const today = gameDay(srv.ctx.now()), add = srv.db.prepare('INSERT INTO clan_days (user_id, day, games) VALUES (?, ?, 1)');
  for (const back of [0, 34, 35, 60]) add.run(ana.id, addDays(today, -back));
  assert.equal(srv.services.clanEnergy.purge(), 2);
  assert.equal(weekStart(today), today);
  for (const [energy, percent] of [[0, 0], [0.5, 5], [3, 50], [5.99, 95]]) { srv.db.prepare('UPDATE clans SET energy = ?').run(energy); assert.equal((await front(ana, clase)).energy.percent, percent); }
});

test('al crear el clan, el primer paso se calcula con quien acaba de recibir el visto bueno', async (t) => {
  const { srv, profe, clase, kids } = await setup(t, { n: 8, clan: false });
  srv.db.prepare("UPDATE class_group_members SET joined_day = '2026-09-10'").run();
  await createClan(profe, clase, kids);
  assert.equal(clanOf(srv, clase).step_cost, 12);
  for (const kid of kids) await enter(kid, clase);
});

// Las misiones de toda la clase (docs/CLAN.md §6): con qué suman, el premio igual para todos, los topes, lo apagado y que nadie vea quién ayuda menos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLAN } from '../../shared/clan.js';
import { CLAN_MISSIONS } from '../../server/data/clanMissions.js';
import { createClan, enter, ok, setup } from '../clan-kit.js';
import { newGroup, newStudent, newTeacher } from '../clases-kit.js';
import { jugador } from '../royale-kit.js';

const MONDAY = '2027-01-11T09:00:00Z', { coins: COINS } = CLAN.missions;
const emit = (srv, who, type, data, times = 1) => { for (let i = 0; i < times; i++) srv.services.events.emit(type, who.id, data); };
const calc = (srv, who, times) => emit(srv, who, 'calc_answer', { ok: true }, times);
const see = (who, clase) => ok(who.client.get(`/api/clan/${clase.id}/missions`));
const claim = (who, clase) => ok(who.client.post(`/api/clan/${clase.id}/claim`));
const slot = ({ now }, id) => now.find((one) => one.slot === id);
const coinsOf = (srv, who) => srv.services.users.getWallet(who.id).coins;
const openRow = (srv, clase, id) => srv.db.prepare('SELECT * FROM clan_missions WHERE group_id = ? AND slot = ? AND done_at IS NULL').get(clase.id, id);
async function at(t, n, opts) { const all = await setup(t, { n, crosswords: true, ...opts }); all.srv.setNow(MONDAY); all.srv.db.prepare('UPDATE users SET last_seen_at = ?').run(all.srv.ctx.now()); all.srv.db.prepare('UPDATE clans SET step_at = ?').run(all.srv.ctx.now()); all.srv.db.prepare('UPDATE sessions SET expires_at = 9e15').run(); return all; }
const { per } = CLAN_MISSIONS.find(({ id }) => id === 'cabeza'), MINE = per * CLAN.missions.shareTimes;      // con 4 personas son 4 × per cuentas, y cada una pone 3 × per como mucho
const doShort = (srv, [a, b]) => { calc(srv, a, MINE); calc(srv, b, MINE); };

test('al entrar hay dos, a cero, y mirarlas no escribe nada', async (t) => {
  const { srv, clase, kids: [ana] } = await at(t, 4);
  const view = await see(ana, clase);
  assert.deepEqual(view.now.map(({ id, slot: where, coins, mineFull }) => [id, where, coins, mineFull]), [['triatlon', 'big', COINS, false], ['cabeza', 'short', COINS, false]]);
  assert.deepEqual(view.now[0].parts, [{ id: 'trivial', label: 'TriviGalaxia', percent: 0, done: false, href: '#/jugar' }, { id: 'crosswords', label: 'Crucigramas', percent: 0, done: false, href: '#/crucigramas' }, { id: 'classics', label: 'Clásicos', percent: 0, done: false, href: '#/clasicos' }]);
  assert.deepEqual([view.done, view.rewards], [[], 0]);
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM clan_missions').pluck().get(), 0);
});

test('a quien se va de la clase con un premio sin recoger se le da al irse, una vez', async (t) => {
  const { srv, profe, clase, kids: [ana, beto, carla] } = await at(t, 4);
  calc(srv, ana, 2 * MINE); calc(srv, beto, 2 * MINE);
  const was = [ana, carla].map((who) => coinsOf(srv, who));
  await ok(profe.client.delete(`/api/groups/${clase.id}/members/${carla.id}`));
  assert.deepEqual([ana, carla].map((who) => coinsOf(srv, who)), [was[0], was[1] + COINS]);
  await ok(profe.client.delete(`/api/groups/${clase.id}`));
  assert.deepEqual([ana, carla].map((who) => coinsOf(srv, who)), [was[0] + COINS, was[1] + COINS]);
});

test('completarla: lo mismo para toda la clase, también para quien no ha hecho nada; recogerla dos veces no da más', async (t) => {
  const { srv, profe, clase, kids } = await at(t, 4), [ana, beto, carla] = kids;
  const said = []; srv.services.clanChat.system = (groupId, what) => said.push(what);
  const late = await newStudent(srv, clase);      // aún sin visto bueno: también es de la clase
  calc(srv, ana, 2 * MINE);
  const half = slot(await see(ana, clase), 'short');
  assert.deepEqual([half.parts[0].percent, half.mineFull], [60, true], 'su tope: tres quintos');
  assert.equal(slot(await see(beto, clase), 'short').mineFull, false);
  calc(srv, beto, 2 * MINE);
  assert.deepEqual(said, [{ id: 'mission', mission: 'cabeza', coins: COINS }]);
  const prizes = srv.db.prepare('SELECT user_id, coins FROM clan_rewards ORDER BY user_id').all();
  assert.deepEqual(prizes, [...kids, late].map(({ id }) => ({ user_id: id, coins: COINS })).sort((a, b) => a.user_id - b.user_id));
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM clan_mission_share WHERE part = ?').pluck().get('calc'), 0, 'lo de cada cual se borra');

  assert.equal((await ok(carla.client.get(`/api/clan/${clase.id}`))).rewards, 1);
  assert.equal((await ok(carla.client.get('/api/me'))).notices.clans[0].dot, true);
  const before = coinsOf(srv, carla);
  const first = await claim(carla, clase), again = await claim(carla, clase);
  assert.deepEqual([first.claimed, first.rewards.coins, again.claimed, again.rewards.coins], [1, COINS, 0, 0]);
  assert.equal(coinsOf(srv, carla), before + COINS);
  assert.deepEqual((await see(carla, clase)).done, [{ id: 'cabeza', name: 'Cabeza y cartas', day: '2027-01-11', coins: COINS, claimed: true }]);
  await ok(profe.client.get('/api/me')); const hers = coinsOf(srv, profe);      // entrar un día nuevo ya da lo suyo
  assert.equal((await claim(profe, clase)).claimed, 0); assert.equal(coinsOf(srv, profe), hers);
});

test('la siguiente entra al día siguiente, y es otra', async (t) => {
  const { srv, clase, kids } = await at(t, 4);
  doShort(srv, kids);
  assert.equal(slot(await see(kids[0], clase), 'short'), undefined);
  calc(srv, kids[2], MINE); assert.equal(openRow(srv, clase, 'short'), undefined);
  srv.advanceDays(1);
  assert.equal(slot(await see(kids[0], clase), 'short').id, 'repaso');
  emit(srv, kids[0], 'review_done', { correct: 9, cleared: 5 }); emit(srv, kids[1], 'review_done', { correct: 9, cleared: 9 });
  srv.advanceDays(1);
  assert.equal(slot(await see(kids[0], clase), 'short').id, 'cabeza');
});

test('dos premios por semana, sumando todos sus clanes: la tercera sale completada y sin monedas', async (t) => {
  const { srv, clase, kids } = await at(t, 4), [ana, beto] = kids;
  doShort(srv, kids); srv.advanceDays(1);
  emit(srv, ana, 'review_done', { cleared: 6 }); emit(srv, beto, 'review_done', { cleared: 6 });
  const other = await newTeacher(srv), second = await newGroup(other), mates = [];
  for (let i = 0; i < 3; i++) mates.push(await newStudent(srv, second));
  await ok(ana.client.post('/api/groups/join', { code: second.code })); await createClan(other, second, [ana, ...mates]); await enter(ana, second);
  doShort(srv, mates);
  const coins = (who, where) => srv.db.prepare('SELECT r.coins FROM clan_rewards r JOIN clan_missions m ON m.id = r.mission_id WHERE r.user_id = ? AND m.group_id = ? ORDER BY r.mission_id').pluck().all(who.id, where.id);
  assert.deepEqual([coins(ana, clase), coins(ana, second), coins(mates[0], second)], [[COINS, COINS], [0], [COINS]]);
  const got = await claim(ana, second);
  assert.deepEqual([got.claimed, got.rewards.coins], [3, 2 * COINS], 'recoge lo de todos a la vez');
  srv.advanceDays(7); doShort(srv, kids.slice(2));
  assert.deepEqual(coins(ana, clase).at(-1), COINS, 'otra semana');
});

test('triatlón: cada juego en lo suyo, hasta tres por persona; los otros juegos no estorban', async (t) => {
  const { srv, clase, kids: [ana, beto] } = await at(t, 4);
  emit(srv, ana, 'game_end', { total: 5 }, 9); emit(srv, ana, 'game_end', { total: 3 }, 9); emit(srv, ana, 'birds_run', { acabada: true, gana: true, bien: 4, mal: 0 }, 3);
  assert.deepEqual(JSON.parse(openRow(srv, clase, 'big').progress), { trivial: 3, crosswords: 0, classics: 0 });
  emit(srv, beto, 'game_end', { total: 5 }, 9);
  assert.deepEqual(JSON.parse(openRow(srv, clase, 'big').progress), { trivial: 4, crosswords: 0, classics: 0 });
  const { mission } = await ok(ana.client.get(`/api/clan/${clase.id}`));
  assert.equal(mission.id, 'cabeza', 'en la portada, una en la que aún pueda ayudar');
  for (const who of [ana, beto]) { emit(srv, who, 'crossword_online', {}, 2); emit(srv, who, 'classic_end', {}, 2); }
  assert.equal(openRow(srv, clase, 'big'), undefined);
});

test('la vuelta a la galaxia: aciertos en los planetas de la clase, los que tiene más gente', async (t) => {
  const { srv, clase, kids } = await at(t, 4);
  for (const kid of kids) emit(srv, kid, 'game_end', { total: 5 });
  for (const kid of kids) { emit(srv, kid, 'crossword_online', {}); emit(srv, kid, 'classic_end', {}); }
  srv.advanceDays(1);
  const { parts } = slot(await see(kids[0], clase), 'big');
  assert.ok(parts.length >= 2 && parts.length <= 8); assert.ok(parts.every(({ href }) => href.startsWith('#/planeta/')));
  const [{ id }] = parts;
  emit(srv, kids[0], 'answer', { packId: id, correct: false }, 4); emit(srv, kids[0], 'answer', { packId: id, correct: true }, 20); emit(srv, kids[0], 'answer', { packId: 'custom:1', correct: true }, 3);
  assert.equal(JSON.parse(openRow(srv, clase, 'big').progress)[id], 5);
});

test('lo apagado en el Panel: una parte se da por hecha, pero no regala la misión; si era todo, entra otra', async (t) => {
  const { srv, profe, clase, kids: [ana, beto] } = await at(t, 4);
  const panel = (modes) => ok(profe.client.patch('/api/teacher/control', { modes }));
  calc(srv, ana, 15);
  emit(srv, ana, 'game_end', { total: 5 }, 3);
  await panel({ crosswords: false, classics: false });
  const big = slot(await see(ana, clase), 'big');
  assert.deepEqual(big.parts.map(({ done, href }) => [done, href]), [[false, '#/jugar'], [true, null], [true, null]]);
  assert.ok(openRow(srv, clase, 'big'), 'apagar no completa nada');
  await panel({ crosswords: true, classics: true, review: false });
  srv.db.prepare("UPDATE clan_missions SET mission = 'repaso', goal = '{\"review\":8}', progress = '{\"review\":3}', share = '{\"review\":6}' WHERE slot = 'short'").run();
  assert.equal(slot(await see(beto, clase), 'short').id, 'cabeza');
  calc(srv, beto, 1);
  assert.equal(openRow(srv, clase, 'short').mission, 'cabeza');
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM clan_rewards').pluck().get(), 0);
});

test('la rebaja no paga sola: hace falta que alguien de la clase juegue', async (t) => {
  const { srv, clase, kids: [ana] } = await at(t, 4);
  calc(srv, ana, 1);
  srv.advanceDays(120);
  await see(ana, clase); await ok(ana.client.get('/api/me'));
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM clan_rewards').pluck().get(), 0);
  calc(srv, ana, 1);
  assert.equal(srv.db.prepare("SELECT COUNT(*) FROM clan_missions WHERE mission = 'cabeza' AND done_at IS NOT NULL").pluck().get(), 1);
});

test('de verdad: las cuentas de una batalla de Operation Royale cuentan, y mandarla dos veces no las repite', async (t) => {
  const { srv, clase, kids: [ana] } = await at(t, 4), yo = await jugador(srv, ana);
  yo.hace('batalla', [{ modeId: 'classic', result: 'win', crowns: 1, enemyCrowns: 0, durationSec: 100, mathCorrect: 3, mathWrong: 0, arenaId: 'reino_aprendices', difficulty: 'normal', cardsPlayed: [] }]);
  const sobre = yo.sobre(); await yo.manda(sobre);
  const before = openRow(srv, clase, 'big')?.progress; await yo.manda(sobre, { repetida: true });
  assert.ok(before); assert.equal(openRow(srv, clase, 'big').progress, before);
});

test('el emote «¡Equipo!» llega con el primer premio, cuando esté dibujado', async (t) => {
  const { EMOTES } = await import('../../shared/emotes.js');
  const { srv, clase, kids } = await at(t, 4), [ana] = kids;
  srv.services.emotes.setDrawn(EMOTES);
  await ok(ana.client.get('/api/me')); doShort(srv, kids); await ok(ana.client.get('/api/me'));
  assert.equal(srv.services.emotes.owns(ana.id, 'pina'), false);
  assert.ok((await claim(ana, clase)).rewards.emotes.includes('pina'));
});

test('ninguna respuesta a un alumno, ni a su profe, dice quién ayuda ni cuántos', async (t) => {
  const { srv, profe, clase, kids } = await at(t, 4), [ana, beto] = kids;
  calc(srv, beto, MINE); emit(srv, beto, 'game_end', { total: 5 }, 3); calc(srv, ana, 1);
  const texts = [];
  for (const path of ['', '/missions', '/vote']) texts.push((await ana.client.get(`/api/clan/${clase.id}${path}`)).text);
  for (const path of ['', '/vote']) texts.push((await profe.client.get(`/api/groups/${clase.id}/clan${path}`)).text);
  texts.push(JSON.stringify((await ok(ana.client.get('/api/me'))).notices.clans));
  for (const text of texts) { assert.ok(!text.includes(beto.username ?? beto.user.username)); assert.doesNotMatch(text, /share|amount|user_?id|people|goal|progress|active/i); }
});

// Torneo de ajedrez · el REST (docs/TORNEO-AJEDREZ.md §8.4) y la vitrina, por HTTP y con sesiones de verdad: quién puede ver qué. Los torneos están
// escritos a mano en la base (tests/torneo-ajedrez-datos-kit.js); lo que hace cada cosa por dentro, en tests/unit/torneo-ajedrez-datos*.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPrizes } from '../../server/realtime/tournament-chess-lib/prizes.js';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { TEST_ADULT_PASSWORD, startTestServer } from '../helpers.js';
import { newGroup, newStudent, newTeacher } from '../clases-kit.js';
import { classOf8, writer } from '../torneo-ajedrez-datos-kit.js';

async function setup(t) {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const teacher = await newTeacher(srv), other = await newTeacher(srv), group = await newGroup(teacher), kids = [];
  for (let i = 0; i < 8; i++) kids.push(await newStudent(srv, group));
  const stranger = await srv.registerUser(), people = kids.map((kid) => ({ id: kid.user.id })), w = () => writer(srv.ctx.db, srv.ctx.now() - 3_600_000);
  const get = async ({ client }, path) => { const res = await client.get(`/api/chess-tournaments${path}`); return [res.status, res.body]; };
  return { srv, teacher, other, group, kids, stranger, people, w, get, prizes: createPrizes({ ctx: srv.ctx }) };
}

test('sin sesión no hay nada; y cada cual ve lo suyo: quien juega, su tarjeta; el docente de la clase, la pestaña y el detalle', async (t) => {
  const { srv, teacher, other, group, kids, stranger, people, w, get } = await setup(t), [ana] = kids;
  const { id } = classOf8(w(), people, { host: teacher.user.id, group: group.id, title: 'Torneo de invierno', live: { code: 'KM7RT' } });
  for (const path of ['/mine', `/group/${group.id}`, `/${id}`]) assert.equal((await srv.client().get(`/api/chess-tournaments${path}`)).status, 401, path);
  assert.equal((await srv.client().patch(`/api/chess-tournaments/${id}`, { minutes: 5 })).status, 401);
  assert.equal((await srv.client().delete(`/api/chess-tournaments/${id}`)).status, 401);

  const [status, mine] = await get(ana, '/mine');
  assert.equal(status, 200);
  assert.deepEqual(mine.tournaments.map((one) => [one.id, one.title, one.group.name, one.joined, one.mine, one.code, one.stage, one.you]), [[id, 'Torneo de invierno', '3.º B', true, false, 'KM7RT', 'final', { wins: 4, games: 5, gone: false }]]);
  assert.deepEqual(mine.tournaments[0].cup.final.won, null, 'quién gana la final no sale por aquí mientras el torneo no haya acabado');
  assert.deepEqual(mine.people.map((p) => Object.keys(p).sort()), Array(4).fill(['equipped', 'id', 'username']), 'la gente del cuadro, sin el nombre que le pone su docente');
  assert.deepEqual((await get(stranger, '/mine'))[1], { tournaments: [], people: [] });
  assert.deepEqual((await get(teacher, '/mine'))[1].tournaments.map((one) => [one.id, one.mine, one.you]), [[id, true, null]]);

  // la pestaña «Torneos» y el detalle: solo su docente
  const [, tab] = await get(teacher, `/group/${group.id}`);
  assert.deepEqual([tab.running.map((one) => one.id), tab.finished, tab.people.length, 'name' in tab.people[0]], [[id], [], 4, true]);
  const [, detail] = await get(teacher, `/${id}`);
  assert.deepEqual([detail.tournament.id, detail.rounds.length, detail.table.length, detail.people.length], [id, 5, 8, 8]);
  for (const who of [ana, other, stranger]) {
    assert.equal((await get(who, `/group/${group.id}`))[0], 404);
    assert.equal((await get(who, `/${id}`))[0], 404);
    assert.equal((await who.client.patch(`/api/chess-tournaments/${id}`, { minutes: 5 })).status, 404);
    assert.equal((await who.client.delete(`/api/chess-tournaments/${id}`)).status, 404);
  }
  for (const bad of ['x', '0', '-1', '1.5', '99999']) assert.ok([400, 404].includes((await get(teacher, `/${bad}`))[0]), bad);
  assert.doesNotMatch(JSON.stringify(mine), /"half"|"table"|"luck"/, 'a quien juega no le llega ni un punto, ni suyo, desde que hay cuadro');
});

test('cambiarlo y borrarlo por HTTP: lo que no vale dice qué campo; abierto no se borra', async (t) => {
  const { teacher, group, people, w, srv } = await setup(t);
  const { id } = classOf8(w(), people, { host: teacher.user.id, group: group.id, title: 'Torneo de invierno', live: { code: 'KM7RT' } });
  const patch = (body) => teacher.client.patch(`/api/chess-tournaments/${id}`, body);
  const ok = await patch({ days: [1, 3], perDay: 1, lesson: 50, minutes: 10, title: 'La Copa de 3.º B' });
  assert.equal(ok.status, 200, ok.text);
  assert.deepEqual((({ days, perDay, lesson, minutes, title }) => ({ days, perDay, lesson, minutes, title }))(ok.body.tournament), { days: [1, 3], perDay: 1, lesson: 50, minutes: 10, title: 'La Copa de 3.º B' });
  const bad = await patch({ minutes: 6 });
  assert.deepEqual([bad.status, bad.body.error.code, bad.body.error.details?.field], [400, 'validation', 'minutes']);
  const open = await teacher.client.delete(`/api/chess-tournaments/${id}`);
  assert.deepEqual([open.status, open.body.error.details?.reason], [409, 'open']);
  w().set(id, { live: null });
  assert.deepEqual((await teacher.client.delete(`/api/chess-tournaments/${id}`)).body, { removed: true });
  assert.equal(srv.ctx.db.prepare('SELECT COUNT(*) FROM chess_tournament_games').pluck().get(), 0);
  assert.equal((await teacher.client.delete(`/api/chess-tournaments/${id}`)).status, 404);
});

test('la vitrina por HTTP: la Copa entre las copas y las medallas aparte; en el perfil que ven los demás, solo la Copa y el mes', async (t) => {
  const { srv, teacher, group, kids, people, w, prizes } = await setup(t), [ana, , carla, , , , , hugo] = kids;
  const { id } = classOf8(w(), people, { host: teacher.user.id, group: group.id, title: 'Torneo de invierno' });
  prizes.pay(id);
  const mine = async ({ client }) => (await client.get('/api/tournaments/mine')).body;
  const hers = await mine(carla);
  assert.deepEqual(hers.cups.map(({ cup, title }) => [cup, title]), [['ajedrez', '3.º B']]);
  assert.deepEqual(hers.chess.map(({ place, title }) => [place, title]), [[1, '3.º B']]);
  assert.deepEqual((await mine(ana)).chess.map(({ place }) => place), [2]);
  assert.deepEqual([(await mine(ana)).cups, (await mine(hugo)).chess], [[], []]);
  const seen = async (who, whom) => (await who.client.get(`/api/profile/${encodeURIComponent(whom.user.username)}`)).body.profile;
  assert.deepEqual((await seen(hugo, carla)).tournamentCups.map(({ cup }) => cup), ['ajedrez']);
  assert.deepEqual(Object.keys((await seen(hugo, carla)).tournamentCups[0]).sort(), ['cup', 'month']);
  assert.deepEqual((await seen(hugo, ana)).tournamentCups, [], 'las medallas no se enseñan a nadie más');
  assert.doesNotMatch(JSON.stringify(await seen(hugo, carla)), /3\.º B|invierno/);
  // y el monedero: 80 para quien gana, 40 para los demás
  const coins = (kid) => srv.ctx.db.prepare("SELECT COALESCE(SUM(delta), 0) FROM wallet_log WHERE user_id = ? AND reason = 'chess_tournament'").pluck().get(kid.user.id);
  assert.deepEqual([coins(carla), coins(ana), coins(hugo)], [80, 40, 40]);
});

test('la copia de seguridad lleva las tres tablas del torneo, y en ellas no hay ningún nombre', async (t) => {
  const { srv, teacher, group, kids, people, w, prizes } = await setup(t), headers = await srv.adultHeaders(teacher.client);
  prizes.pay(classOf8(w(), people, { host: teacher.user.id, group: group.id, title: 'Torneo de invierno' }).id);
  const { job } = (await teacher.client.post('/api/adults/backup', { password: TEST_ADULT_PASSWORD }, headers)).body;
  let ready = job;
  for (let i = 0; i < 100 && ready.state === 'preparing'; i += 1) { await new Promise((done) => setTimeout(done, 100)); ready = (await teacher.client.get(`/api/adults/backup/job/${job.id}`)).body.job; }
  const file = await fetch(srv.url + ready.downloadUrl, { headers: { cookie: teacher.client.cookieHeader() } }), saved = join(srv.root, 'copia.db');
  writeFileSync(saved, Buffer.from(await file.arrayBuffer()));
  const copy = new Database(saved, { readonly: true });
  t.after(() => copy.close());
  const rows = ['chess_tournaments', 'chess_tournament_players', 'chess_tournament_games'].map((table) => copy.prepare(`SELECT * FROM ${table}`).all());
  assert.deepEqual(rows.map(({ length }) => length), [1, 8, 21]);
  assert.deepEqual(rows[1].map(({ place }) => place).filter(Boolean).sort(), [1, 2, 3, 3], 'con la Copa y las medallas');
  for (const { user } of [...kids, teacher]) assert.ok(!JSON.stringify(rows).includes(user.username), user.username);
});

// Modo torneo: la vitrina, lo que ven los demás, el informe del profe, y borrar, exportar y copiar (docs/TORNEO.md §8.6, §10 y §11.3).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { TEST_ADULT_PASSWORD, startTestServer } from '../helpers.js';
import { createPrizes } from '../../server/realtime/tournament-lib/prizes.js';
import { abrir, OPTS } from '../navegador-kit.js';

const NOON = Date.parse('2027-01-13T11:00:00Z');       // miércoles, 13 de enero
let turn = 0;

async function setup(t) {
  const srv = await startTestServer();
  t.after(() => srv.close());
  srv.setNow(NOON);
  const teacher = await srv.registerUser({ teacher: true, username: 'ProfeMarga' }), kids = [];
  for (const username of ['Zoe', 'Ñandú', 'Álvaro', 'Bea']) kids.push(await srv.registerUser({ username }));
  const prizes = createPrizes({ ctx: srv.ctx });
  /** Un torneo jugado por los cuatro (y, en clase, un invitado). Gana el primero de `winners`. */
  const play = ({ kind = 'class', title = '4.º B', cup = 'luna', people = [], ...more } = {}) => {
    const now = srv.ctx.now(), [q, vf] = srv.services.questions.pickQuestions({ packIds: ['alfa'], difficulty: 2, count: 100, seed: 'torneo', fill: true }).sort((a, b) => a.t.localeCompare(b.t)).filter((one, i, all) => one.t !== all[i - 1]?.t);
    const all = [...kids.map(({ user }, i) => ({ id: `t${i + 1}`, user })), ...(kind === 'class' ? [{ id: 't9', user: null }] : [])];
    return prizes.settle({
      tournament: { kind, title, hostId: (kind === 'class' ? teacher : kids[0]).user.id, code: 'KM7RT', packs: ['alfa'], difficulty: 2, pace: 'normal', lights: 90, shape: 'gato', stage: 2, colors: ['#17CFC0', '#FFD34D'], startedAt: now - 900_000 + (turn += 1), finishedAt: now, ...more },
      people: all.map(({ id, user }, i) => ({
        id, userId: user?.id ?? null, name: user?.username ?? '=Lucas', isGuest: !user, here: true, lights: 20 - i, duels: 5, answers: Array.from({ length: 20 }, (_, n) => ({ correct: n < 12 + i, difficulty: 2, crowd: false })), asked: 24, answered: 20,
        cup: i === 0 ? cup : null, rivalAnswered: i === 0 ? 1 : null, comebacks: 0, notGivingUp: false, mention: [{ id: 'luz', arg: 100 }, { id: 'duelo', arg: 't1' }, { id: 'planeta', arg: 'alfa' }, { id: 'racha', arg: null }, { id: 'calma', arg: null }][i],
        seal: i === 0, star: i === 3 ? -1 : i, rounds: 5, blank: 4, home: { duels: 5, lights: 20 - i, shape: 'gato', learned: q.x, ask: q.q }, eventRewards: null, ...people[i],
      })),
      entries: [
        { key: q.id, q, options: q.o, order: [0, 1, 2, 3], votes: [1, 0, 3, 0], blank: 1, correct: 3, answered: 4 },
        { key: vf.id, q: vf, options: null, order: null, votes: [3, 1], blank: 0, correct: 3, answered: 4 },
      ],
    });
  };
  const mine = async ({ client }, query = '') => { const res = await client.get(`/api/tournaments/mine${query}`); assert.equal(res.status, 200, res.text); return res.body; };
  return { srv, teacher, kids, play, mine };
}

test('«Mi vitrina»: copas y estampas, lo último primero, con la clase y el día; vacía, sin nada', async (t) => {
  const { srv, kids, play, mine } = await setup(t), [zoe, nandu, alvaro, bea] = kids;
  assert.deepEqual(await mine(zoe), { cups: [], chess: [], stamps: [], next: null });      // `chess`: lo de los torneos de ajedrez (tests/**/torneo-ajedrez-datos*)
  assert.equal((await srv.client().get('/api/tournaments/mine')).status, 401);
  play();
  srv.advanceDays(1);
  play({ kind: 'friends', title: '', cup: 'cometa', shape: 'cohete', stage: 3 });
  const drawing = { shape: 'gato', stage: 2, colors: ['#17CFC0', '#FFD34D'], title: '4.º B', day: '13 de enero' }, second = { shape: 'cohete', stage: 3, colors: ['#17CFC0', '#FFD34D'], title: 'Con amigos', day: '14 de enero' };
  assert.deepEqual(await mine(zoe), {
    cups: [{ cup: 'cometa', ...second }, { cup: 'luna', ...drawing }], chess: [],
    stamps: [{ ...second, lights: 90, mention: 'Encendió la luz 100', seal: true, star: 0, cup: 'cometa' }, { ...drawing, lights: 90, mention: 'Encendió la luz 100', seal: true, star: 0, cup: 'luna' }], next: null,
  });
  const seen = await Promise.all([nandu, alvaro, bea].map(async (kid) => { const { cups, stamps } = await mine(kid); return [cups.length, stamps[1].mention, stamps[1].star]; }));
  assert.deepEqual(seen, [[0, 'Un buen duelo', 1], [0, 'Luces en Planeta alfa', 2], [0, 'La racha más larga', null]], 'sin copa no hay copa, y nunca el nombre de nadie');
});

test('#/perfil?ver=vitrina baja hasta la vitrina, aunque llegue antes de que la pantalla acabe de entrar', OPTS, async (t) => {
  const { srv, kids: [zoe], play } = await setup(t); play();
  const page = await abrir(t, srv, zoe, '#/ayuda', { width: 360, height: 640, reducedMotion: 'no-preference' }); if (!page) return;
  for (let i = 0; i < 2; i++) {      // la segunda, con todo ya en la memoria del navegador
    await page.evaluate(() => { location.hash = '#/perfil?ver=vitrina'; });
    await page.waitForFunction(() => { const top = document.querySelector('#vitrina .perfil-vit__s, #vitrina li')?.getBoundingClientRect().top; return top > 0 && top < innerHeight; }, null, { timeout: 15_000 });
    await page.waitForTimeout(600);
    assert.ok(await page.evaluate(() => scrollY > 200), 'y ahí se queda');
    await page.evaluate(() => { location.hash = '#/ayuda'; }); await page.waitForTimeout(700);
  }
  assert.deepEqual(page.fallos, []);
});

test('la vitrina va de 24 en 24, y las copas llegan todas con la primera página', async (t) => {
  const { srv, kids: [zoe], play, mine } = await setup(t);
  for (let i = 0; i < 30; i += 1) { play({ title: '' }); srv.advanceTime(i % 3 ? 0 : 3_600_000); }       // algunos, en el mismo instante
  const first = await mine(zoe), second = await mine(zoe, `?before=${first.next}`);
  assert.deepEqual([first.cups.length, first.stamps.length, second.cups.length, second.stamps.length, second.next], [30, 24, 0, 6, null]);
  assert.equal(first.stamps[0].title, 'En clase');
  for (const bad of ['hola', '1', '-1-2', "1-1'"]) assert.equal((await zoe.client.get(`/api/tournaments/mine?before=${encodeURIComponent(bad)}`)).status, 400, bad);
});

test('en el perfil, los demás ven la copa y el mes: ni la clase, ni el día, ni las estampas', async (t) => {
  const { srv, kids: [zoe, nandu], play } = await setup(t);
  play();
  srv.advanceDays(20);
  play({ cup: 'estrella' });
  const { status, body } = await nandu.client.get('/api/profile/Zoe');
  assert.equal(status, 200);
  assert.deepEqual(body.profile.tournamentCups, [{ cup: 'estrella', month: 'febrero' }, { cup: 'luna', month: 'enero' }]);
  assert.ok(!JSON.stringify(body).includes('4.º B'));
  assert.deepEqual((await zoe.client.get(`/api/profile/${encodeURIComponent('Ñandú')}`)).body.profile.tournamentCups, []);
  for (let i = 0; i < 14; i += 1) play();
  assert.equal((await nandu.client.get('/api/profile/Zoe')).body.profile.tournamentCups.length, 12, 'doce como mucho');
});

test('la Copa Galaxia, en la vitrina de quien llevaba el equipo: delante de la suya, y los demás, el mes; al exportar, sus dos columnas', async (t) => {
  const { srv, kids: [zoe, nandu, alvaro], play, mine } = await setup(t);
  play({ people: [{ galaxy: { lead: true, share: 1 } }, { galaxy: { lead: false, share: 1 } }] });
  srv.advanceDays(20);
  play({ people: [{}, { galaxy: { lead: true, share: 0.2 } }] });
  const cups = async (kid) => (await mine(kid)).cups.map(({ cup, title, day }) => [cup, title, day]);
  assert.deepEqual(await cups(zoe), [['luna', '4.º B', '2 de febrero'], ['galaxia', '4.º B', '13 de enero'], ['luna', '4.º B', '13 de enero']]);
  assert.deepEqual(await cups(nandu), [['galaxia', '4.º B', '2 de febrero']], 'la guarda quien lo llevaba, aunque no la cobre; en el otro, solo iba en el equipo');
  assert.deepEqual((await mine(zoe)).stamps.map(({ cup }) => cup), ['luna', 'luna'], 'en la estampa, la suya');
  const seen = await alvaro.client.get('/api/profile/Zoe');
  assert.deepEqual(seen.body.profile.tournamentCups, [{ cup: 'luna', month: 'febrero' }, { cup: 'galaxia', month: 'enero' }, { cup: 'luna', month: 'enero' }]);
  assert.ok(!JSON.stringify(seen.body).includes('4.º B'));
  assert.deepEqual(srv.services.accountData.exportUser(nandu.user.id).tables.tournament_players.map(({ galaxy, galaxy_paid }) => [galaxy, galaxy_paid]).sort(), [[1, 1], [2, 0]]);
});

test('para crear: planetas con sus niveles, minutos y límites; en clase, solo un profe', async (t) => {
  const { srv, teacher, kids: [zoe] } = await setup(t), get = ({ client }, kind) => client.get(`/api/tournaments/options?kind=${kind}`);
  const friends = await get(zoe, 'friends'), group = await get(teacher, 'class');
  assert.equal(friends.status, 200, friends.text);
  const alfa = friends.body.packs.find(({ id }) => id === 'alfa');
  assert.deepEqual([alfa.name, alfa.enough], ['Planeta alfa', { 1: true, 2: true, 3: true, 4: true }]);
  assert.deepEqual([friends.body.paces.map(({ id }) => id), group.body.paces.map(({ id }) => id)], [['corto', 'normal'], ['corto', 'normal', 'sesion']]);
  const minutes = Object.fromEntries(group.body.paces.map((pace) => [pace.id, pace.minutes]));
  assert.ok(minutes.corto < minutes.normal && minutes.normal < 25 && minutes.sesion > minutes.normal * 1.5, JSON.stringify(minutes));
  assert.deepEqual([friends.body.limits.maxPlayers, group.body.limits.maxPlayers, friends.body.limits.maxPacks], [16, 40, 6]);
  assert.ok(group.body.packs.length > friends.body.packs.length, 'un profe, con todos los planetas');
  assert.equal((await get(zoe, 'class')).body.error.code, 'teacher_required');
  assert.equal((await get(zoe, 'otro')).status, 400);
  srv.services.control.update(teacher.user.id, { modes: { tournament: false }, difficulties: { 4: false } });
  assert.equal((await get(zoe, 'friends')).body.error.details.reason, 'mode_off');
  assert.deepEqual((await get(teacher, 'class')).body.difficulties, [1, 2, 3], 'el de clase no se apaga con el de amigos');
});

test('el informe del profe: por orden alfabético, con «Aciertos» y «Luces», también en el CSV', async (t) => {
  const { teacher, kids: [zoe], play } = await setup(t), { reportId } = play();
  assert.ok(reportId);
  const { report } = (await teacher.client.get(`/api/class-reports/${reportId}`)).body, list = (await teacher.client.get('/api/class-reports')).body.reports;
  assert.deepEqual([report.kind, report.title, report.roomCode, list[0].title, list[0].playerCount], ['tournament', 'Torneo · 4.º B', 'KM7RT', 'Torneo · 4.º B', 5]);
  assert.deepEqual(report.players.map(({ name }) => name), ['=Lucas', 'Álvaro', 'Bea', 'Ñandú', 'Zoe']);
  assert.equal(report.summary.lights, 90, 'las del cielo, como dice la ceremonia');
  for (const player of report.players) { assert.equal(player.place, null); assert.ok(!('score' in player) && player.avgMs === null); }
  assert.deepEqual(report.questions.map(({ t: type, distribution }) => [type, distribution]), [['multiple', [1, 0, 3, 0]], ['truefalse', { true: 3, false: 1 }]]);
  const csv = await teacher.client.get(`/api/class-reports/${reportId}/csv`), lines = csv.text.replace('\uFEFF', '').split('\r\n');
  assert.equal(lines[0], 'Alumno;Tipo;Aciertos;Luces;Respondidas;Preguntas;% de acierto;Tiempo medio (s)');
  assert.deepEqual(lines.slice(1, 6), ["'=Lucas;Invitado;16;16;20;24;67;", 'Álvaro;Cuenta;14;18;20;24;58;', 'Bea;Cuenta;15;17;20;24;63;', 'Ñandú;Cuenta;13;19;20;24;54;', 'Zoe;Cuenta;12;20;20;24;50;']);
  assert.doesNotMatch(csv.text, /Puesto|Puntos/);
  assert.equal((await zoe.client.get(`/api/class-reports/${reportId}`)).status, 404, 'solo lo ve su profe');
  assert.equal((await teacher.client.delete(`/api/class-reports/${reportId}`)).status, 200, 'y lo puede borrar, con los nombres de los invitados');
});

test('borrar la cuenta de quien jugó: se va su vitrina y su nombre; el torneo de los demás sigue', async (t) => {
  const { srv, teacher, kids: [zoe, nandu], play, mine } = await setup(t), { reportId } = play();
  assert.equal(srv.services.accountData.deleteUser(zoe.user.id).deleted, true);
  assert.deepEqual(srv.services.accountData.remainingRows(zoe.user.id), {});
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM tournament_players WHERE user_id = ?').pluck().get(zoe.user.id), 0);
  const { report } = (await teacher.client.get(`/api/class-reports/${reportId}`)).body;
  assert.ok(report.players.some(({ name }) => name === 'Jugador eliminado') && !report.players.some(({ name }) => name === 'Zoe'));
  assert.equal((await mine(nandu)).stamps.length, 1);
});

test('borrar la cuenta del profe: el nombre de la clase desaparece de todas las vitrinas, y las copas se quedan', async (t) => {
  const { srv, teacher, kids: [zoe], play, mine } = await setup(t);
  play();
  srv.services.accountData.deleteUser(teacher.user.id);
  assert.deepEqual((await mine(zoe)).cups.map(({ cup, title }) => [cup, title]), [['luna', 'En clase']]);
  assert.deepEqual(srv.db.prepare('SELECT host_user_id, title FROM tournaments').all(), [{ host_user_id: null, title: '' }]);
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM class_reports').pluck().get(), 0);
});

test('exportar: cada cual se lleva sus estampas, sin nada de los demás; el profe, sus torneos', async (t) => {
  const { srv, teacher, kids: [zoe, nandu], play } = await setup(t);
  play();
  const { tables } = srv.services.accountData.exportUser(nandu.user.id), text = JSON.stringify(tables);
  assert.deepEqual([tables.tournament_players.length, tables.tournament_players[0].mention, tables.tournaments], [1, 'duelo', undefined]);
  assert.ok(!text.includes('Zoe') && !text.includes('Lucas'), 'el rival del «buen duelo» no sale');
  assert.equal(srv.services.accountData.exportUser(teacher.user.id).tables.tournaments[0].title, '4.º B');
  assert.equal(srv.services.accountData.exportUser(zoe.user.id).tables.tournament_players[0].cup, 'luna');
});

test('la copia de seguridad lleva la vitrina, y en ella no hay ningún nombre', async (t) => {
  const { srv, teacher, play } = await setup(t), headers = await srv.adultHeaders(teacher.client);
  play();
  const { job } = (await teacher.client.post('/api/adults/backup', { password: TEST_ADULT_PASSWORD }, headers)).body;
  let ready = job;
  for (let i = 0; i < 100 && ready.state === 'preparing'; i += 1) { await new Promise((done) => setTimeout(done, 100)); ready = (await teacher.client.get(`/api/adults/backup/job/${job.id}`)).body.job; }
  const file = await fetch(srv.url + ready.downloadUrl, { headers: { cookie: teacher.client.cookieHeader() } }), saved = join(srv.root, 'copia.db');
  writeFileSync(saved, Buffer.from(await file.arrayBuffer()));
  const copy = new Database(saved, { readonly: true });
  t.after(() => copy.close());
  const rows = ['tournaments', 'tournament_players'].map((table) => copy.prepare(`SELECT * FROM ${table}`).all());
  assert.deepEqual(rows.map(({ length }) => length), [1, 4], 'cuatro cuentas; el invitado, no');
  for (const name of ['Zoe', 'Ñandú', 'Álvaro', 'Bea', 'Lucas', 'Marga']) assert.ok(!JSON.stringify(rows).includes(name), name);
  assert.equal(copy.prepare('SELECT COUNT(*) FROM saved_rooms').pluck().get(), 0);
});

test('historial y estadísticas: un torneo es una partida, sin puntos semanales', async (t) => {
  const { srv, kids: [zoe], play } = await setup(t);
  play();
  const { body } = await zoe.client.get('/api/stats'), mode = body.byMode.find(({ mode: id }) => id === 'tournament');
  assert.deepEqual([mode.name, mode.games, mode.wins, mode.bestScore, mode.bestCorrect], ['Torneo', 1, 1, 20, 12]);
  assert.equal(srv.db.prepare('SELECT COALESCE(SUM(points), 0) FROM leaderboard_weekly').pluck().get(), 0);
  assert.equal((await zoe.client.get('/api/online/history')).body.matches.length, 0, 'no va al historial de las salas');
});

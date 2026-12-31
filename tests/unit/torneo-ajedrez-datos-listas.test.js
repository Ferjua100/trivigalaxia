// Torneo de ajedrez · LAS LISTAS (docs/TORNEO-AJEDREZ.md §8.4 y §9.2): lo que ve cada cual fuera del torneo —el menú del Ajedrez, Mis clases y el
// detalle del docente—, y cambiar o borrar uno cerrado. Con torneos escritos a mano en la base (tests/torneo-ajedrez-datos-kit.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPrizes } from '../../server/realtime/tournament-chess-lib/prizes.js';
import { createTestContext } from '../helpers.js';
import { classOf8, friendsOf4, writer } from '../torneo-ajedrez-datos-kit.js';
import { stateProblems } from '../torneo-ajedrez-forma.js';
import { EXAMPLES } from '../../public/dev/torneo-ajedrez-ejemplos.js';

async function start(t, n = 8) {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const people = Array.from({ length: n }, () => tc.createUser()), teacher = tc.createUser({ teacher: true }), other = tc.createUser({ teacher: true });
  const group = tc.services.groups.create(teacher.id, { name: '3.º B' });
  const enrol = (who, alias = null) => tc.db.prepare('INSERT INTO class_group_members (group_id, user_id, alias, joined_at, joined_day) VALUES (?, ?, ?, 1, ?)').run(group.id, who.id, alias, '2026-01-01');
  for (const who of people) enrol(who);
  return { ...tc, people, teacher, other, group, enrol, w: () => writer(tc.db, tc.ctx.now() - 3_600_000), records: tc.services.chessTournamentRecords, prizes: createPrizes({ ctx: tc.ctx }) };
}
/** Tres rondas de un torneo de clase de 8, sin cuadro todavía: a 3 · c, e, g 2 · b 1 · d 1 (el punto de descansar la tercera) · f ½ · h 1 (½ de unas tablas y ½ por faltar a la tercera). */
function threeRounds(W, people, o = {}) {
  const [a, b, c, d, e, f, g, h] = people, id = W.tour({ rounds: 3, round: 3, ...o });
  W.join(id, people);
  W.game(id, 1, 1, a, b, 'w'); W.game(id, 1, 2, c, d, 'w'); W.game(id, 1, 3, e, f, 'w'); W.game(id, 1, 4, g, h, 'w');
  W.game(id, 2, 1, a, c, 'w'); W.game(id, 2, 2, e, g, 'w'); W.game(id, 2, 3, b, d, 'w'); W.game(id, 2, 4, f, h, 'draw');
  W.game(id, 3, 1, a, e, 'w'); W.game(id, 3, 2, c, b, 'w'); W.game(id, 3, 3, g, f, 'w'); W.rest(id, 3, d);
  return id;
}
/** Un `ct_state` de los ejemplos, con ese cuadro puesto: si la forma lo admite, lo pinta cuadroDe(). */
const cupProblems = (cup) => { const msg = structuredClone(Object.values(EXAMPLES).find((m) => m.tour.cup?.semis && m.tour.phase === 'semis' && m.you === null && !m.host)); msg.tour.cup = cup; return stateProblems(msg).filter((line) => /cup/.test(line) && !/no está entre las mesas/.test(line)); };

test('la tarjeta de quien juega: lo suyo y nada de nadie más; la ve también quien es de la clase y aún no ha entrado', async (t) => {
  const { people, teacher, other, group, enrol, w, records, createUser } = await start(t), [a, b, , d, , , , h] = people;
  const id = threeRounds(w(), people, { host: teacher, group, title: 'Torneo de invierno', live: { code: 'KM7RT', phase: 'between' } });
  const { tournaments: [card], people: shown } = records.mine(a);
  assert.deepEqual({ ...card, createdAt: null, updatedAt: null, played: null }, {
    id, kind: 'class', mode: 'days', title: 'Torneo de invierno', group: { id: group.id, name: '3.º B' }, hostId: teacher.id, mine: false, joined: true, state: 'playing', open: true, code: 'KM7RT',
    days: [2, 4], perDay: 2, lesson: 45, minutes: 7, help: true, round: 3, rounds: 3, semis: true, stage: 'rounds', people: 8, saved: 0, played: null, cup: null, createdAt: null, updatedAt: null,
    you: { half: 6, wins: 3, games: 3, gone: false },
  });
  assert.deepEqual(card.played.flatMap(({ rounds, semis, final }) => [...rounds, semis, final]).filter((x) => x !== false), [1, 2, 3], 'los días ya jugados, con la forma de tour.days');
  assert.ok(card.played.every(({ day }) => /^\d{4}-\d{2}-\d{2}$/.test(day)));
  assert.ok(!Number.isNaN(Date.parse(card.createdAt)) && !Number.isNaN(Date.parse(card.updatedAt)));
  assert.deepEqual(shown, []);
  assert.deepEqual(records.mine(b).tournaments[0].you, { half: 2, wins: 1, games: 3, gone: false });
  assert.deepEqual(records.mine(d).tournaments[0].you, { half: 2, wins: 0, games: 2, gone: false }, 'descansar da un punto');
  assert.deepEqual(records.mine(h).tournaments[0].you, { half: 2, wins: 0, games: 2, gone: false }, 'la ronda a la que faltó no tiene fila: medio punto, rehecho al leer');
  assert.doesNotMatch(JSON.stringify(records.mine(b)), /"half":6|"table"|"luck"|"results"|"games":\[|"won"|"white"/, 'de las demás personas no viaja ni un punto');
  // quien es de la clase y no ha entrado todavía: la ve, sin código y sin puntos. Quien no es de la clase, no
  const late = createUser(), stranger = createUser();
  enrol(late);
  const [theirs] = records.mine(late).tournaments;
  assert.deepEqual([theirs.id, theirs.joined, theirs.mine, theirs.code, theirs.open, theirs.you], [id, false, false, null, true, null]);
  assert.deepEqual(records.mine(stranger), { tournaments: [], people: [] });
  assert.deepEqual(records.mine(other), { tournaments: [], people: [] }, 'otro docente tampoco');
  const [hers] = records.mine(teacher).tournaments;
  assert.deepEqual([hers.mine, hers.joined, hers.code, hers.you], [true, false, 'KM7RT', null], 'quien lo lleva no juega');
});

test('lo que cambia en la tarjeta: sin empezar, cerrado, con partidas a medias, por rondas, y acabado', async (t) => {
  const { people, teacher, group, w, records } = await start(t), [a, b, c, d] = people, W = w();
  const fresh = W.tour({ host: teacher, group, state: 'waiting' });
  assert.deepEqual((({ state, open, code, round, rounds, semis, stage, people: n, you }) => ({ state, open, code, round, rounds, semis, stage, n, you }))(records.mine(a).tournaments[0]),
    { state: 'waiting', open: false, code: null, round: 0, rounds: null, semis: null, stage: 'rounds', n: 0, you: null }, 'antes de la ronda 1 no se sabe si habrá semifinales');
  W.set(fresh, { state: 'stopped' });
  // la ronda 2 a medias: una mesa jugando (cuenta medio punto, y la ronda no está cerrada: a quien no está aún no se le apunta la falta) y otra guardada
  const id = W.tour({ host: teacher, group, rounds: 3, round: 2 });
  W.join(id, [a, b, c, d]); W.game(id, 1, 1, a, b, 'w'); W.game(id, 1, 2, c, d, 'draw'); W.game(id, 2, 1, a, c, 'playing');
  assert.deepEqual([a, b, c, d].map((who) => records.mine(who).tournaments[0].you.half), [3, 0, 2, 1]);
  assert.deepEqual([records.mine(a).tournaments[0].semis, records.mine(a).tournaments[0].saved], [false, 0], 'cuatro personas en la ronda 1: sin semifinales');
  W.set(id, { round: 2 }); w().game(id, 2, 2, b, d, 'saved');
  assert.equal(records.mine(teacher).tournaments[0].saved, 1);
  // acabado o parado: ya no es «mío sin acabar»
  for (const state of ['done', 'stopped']) { W.set(id, { state }); assert.deepEqual(records.mine(a).tournaments, []); }
  // como mucho 12, lo abierto primero
  for (let i = 0; i < 14; i++) W.tour({ host: teacher, group, state: 'waiting', live: i === 3 ? { code: 'QX4HN' } : null });
  const many = records.mine(teacher).tournaments;
  assert.deepEqual([many.length, many[0].open, many[1].open], [12, true, false]);
});

test('el cuadro en la tarjeta: con la forma de ct_state, sin decir quién llegó por delante ni quién gana la final antes de tiempo', async (t) => {
  const { people, teacher, group, w, records } = await start(t), [a, b, c, , e, , g] = people, W = w();
  const id = threeRounds(W, people, { host: teacher, group });
  const cupOf = () => records.mine(a).tournaments[0].cup, game = (o) => ({ n: null, ids: [null, null], state: 'wait', leg: 1, first: null, won: null, ...o });
  // recién hecho: nadie se ha sentado. Las personas, por número de cuenta, no por orden de llegada (g llegó 4.ª y a, 1.ª)
  W.set(id, { cup: { semis: [[g.id, a.id], [e.id, c.id]], final: null, minutes: 10, missed: [] } });
  assert.deepEqual(cupOf(), { semis: [game({ ids: [a.id, g.id] }), game({ ids: [c.id, e.id] })], final: game(), minutes: 10, why: null });
  assert.deepEqual(cupProblems(cupOf()), []);
  assert.deepEqual(records.mine(a).people.map((p) => p.id).sort(), [a.id, c.id, e.id, g.id].sort(), 'con la gente del cuadro, para pintarlo');
  assert.deepEqual(records.mine(a).tournaments[0].you, { wins: 3, games: 3, gone: false }, 'desde que hay cuadro no se dicen los puntos');
  // semifinales en juego: por colores. Una acaba en tablas (va a haber cortita) y la otra la gana g
  W.set(id, { round: 4 }); W.game(id, 4, 1, g, a, 'playing', { cup: 'semi' }); W.game(id, 4, 2, c, e, 'draw', { cup: 'semi' });
  assert.deepEqual(cupOf().semis, [game({ n: 1, ids: [g.id, a.id], state: 'playing' }), game({ n: 2, ids: [c.id, e.id], state: 'tie', first: e.id })]);
  assert.equal(records.mine(a).tournaments[0].stage, 'semis');
  W.short(id, 4, 2, e, c, 'saved');
  assert.deepEqual(cupOf().semis[1], game({ n: 2, ids: [c.id, e.id], state: 'saved', leg: 2, first: e.id }), 'la cortita, guardada a medias');
  assert.deepEqual(cupProblems(cupOf()), []);
  // acaban las dos: la final se va rellenando, cada hueco con quien viene de su semifinal
  const done = classOf8(w(), people, { host: teacher, group, round: 4, cup: { semis: [[a.id, g.id], [c.id, e.id]], final: null, minutes: 7, missed: [] } });
  w().set(id, { state: 'stopped' });
  const mid = () => records.mine(b).tournaments[0].cup;
  assert.deepEqual([mid().semis.map(({ state, leg, won }) => [state, leg, won]), mid().final.ids], [[['done', 1, a.id], ['done', 2, c.id]], [a.id, c.id]]);
  // la final, jugada (round 5 ya está escrita): quién la gana no sale hasta que el torneo ha acabado
  w().set(done.id, { round: 5, cup: { semis: [[a.id, g.id], [c.id, e.id]], final: [a.id, c.id], minutes: 7, missed: [] } });
  assert.deepEqual(mid().final, game({ n: 1, ids: [a.id, c.id], state: 'done', won: null }));
  assert.equal(records.mine(b).tournaments[0].stage, 'final');
  const days = records.mine(b).tournaments[0].played;
  assert.deepEqual([days.flatMap(({ rounds }) => rounds), days.some(({ semis }) => semis), days.some(({ final }) => final)], [[1, 2, 3], true, true], 'las rondas en que se juega el cuadro no son «la ronda 4»');
  assert.deepEqual(cupProblems(mid()), []);
  w().set(done.id, { state: 'done' });
  assert.equal(records.ofGroup(teacher.id, group.id).finished.find((one) => one.id === done.id).cup.final.won, c.id);
});

test('Mis clases, pestaña Torneos: solo el docente de esa clase; lo que está en marcha, lo acabado con su podio, y la gente con su nombre de clase', async (t) => {
  const { db, people, teacher, other, group, w, records, prizes } = await start(t), [a, , c, , e, , g] = people;
  db.prepare('UPDATE class_group_members SET alias = ? WHERE user_id = ?').run('Carla P.', c.id);
  const done = classOf8(w(), people, { host: teacher, group, title: 'El de otoño' }).id; prizes.pay(done);
  w().set(done, { state: 'done', finished_at: Date.now() });
  const running = threeRounds(w(), people, { host: teacher, group, title: 'El de invierno' }), stopped = w().tour({ host: teacher, group, state: 'stopped', title: 'El que no acabó' });
  w().tour({ host: other, group: null, title: 'De otra clase' });
  const seen = records.ofGroup(teacher.id, group.id);
  assert.deepEqual(seen.running.map(({ id, title, mine, people: n }) => [id, title, mine, n]), [[running, 'El de invierno', true, 8]]);
  assert.deepEqual(seen.finished.map(({ id, title, state, people: n, rounds, champion, medals }) => ({ id, title, state, n, rounds, champion, medals })).sort((x, y) => x.id - y.id), [
    { id: done, title: 'El de otoño', state: 'done', n: 8, rounds: 3, champion: c.id, medals: { silver: a.id, bronze: [e.id, g.id] } },
    { id: stopped, title: 'El que no acabó', state: 'stopped', n: 0, rounds: null, champion: null, medals: { silver: null, bronze: [] } }]);
  assert.ok(seen.finished.every(({ finishedAt }) => !Number.isNaN(Date.parse(finishedAt))));
  assert.deepEqual(seen.people.map(({ id, name }) => [id, name]).sort((x, y) => x[0] - y[0]), [[a.id, a.username], [c.id, 'Carla P.'], [e.id, e.username], [g.id, g.username]]);
  assert.deepEqual(Object.keys(seen.people[0]).sort(), ['equipped', 'id', 'name', 'username']);
  assert.throws(() => records.ofGroup(other.id, group.id), { status: 404 });
  assert.throws(() => records.ofGroup(a.id, group.id), { status: 404 });
});

test('el detalle es del docente que lo montó: rondas, resultados y puntos. Para nadie más existe, tampoco para quien lleva uno con amigos', async (t) => {
  const { people, teacher, other, group, w, records } = await start(t), [a, b, c, d, e, f, g, h] = people;
  const id = threeRounds(w(), people, { host: teacher, group, title: 'El de invierno' }), seen = records.detail(teacher.id, id);
  assert.deepEqual([seen.tournament.id, seen.tournament.title, seen.tournament.mine], [id, 'El de invierno', true]);
  assert.deepEqual(seen.rounds.map(({ round, stage, games, rest, off }) => [round, stage, games.length, rest, off]), [[1, 'rounds', 4, null, []], [2, 'rounds', 4, null, []], [3, 'rounds', 3, d.id, [h.id]]]);
  const { startedAt, endedAt, ...first } = seen.rounds[0].games[0];
  assert.deepEqual(first, { n: 1, cup: '', white: a.id, black: b.id, state: 'done', won: 'w', reason: 'mate', plies: 18 });
  assert.equal(Date.parse(endedAt) - Date.parse(startedAt), 5 * 60_000, 'lo que ha durado de verdad: con esto se corrigen los minutos que se proponen (§17)');
  // los puntos, de quien va delante a quien va detrás, con las faltas rehechas
  assert.deepEqual(seen.table.map(({ id: who, half }) => [who, half]).slice(0, 1), [[a.id, 6]]);
  assert.deepEqual(Object.fromEntries(seen.table.map(({ id: who, half, wins, games, here }) => [who, [half, wins, games, here]])),
    { [a.id]: [6, 3, 3, 3], [b.id]: [2, 1, 3, 3], [c.id]: [4, 2, 3, 3], [d.id]: [2, 0, 2, 3], [e.id]: [4, 2, 3, 3], [f.id]: [1, 0, 3, 3], [g.id]: [4, 2, 3, 3], [h.id]: [2, 0, 2, 2] });
  assert.deepEqual(seen.table.map(({ half }) => half), [...seen.table.map(({ half }) => half)].sort((x, y) => y - x));
  assert.equal(seen.people.length, 8);
  for (const who of [other, a]) assert.throws(() => records.detail(who.id, id), { status: 404 });
  for (const bad of [0, 999, 1.5, 'x', null]) assert.throws(() => records.detail(teacher.id, bad), { status: 404 });
  // con amigos, quien lo crea juega y no ve los puntos de nadie
  const friends = friendsOf4(w(), [a, b, c, d]);
  assert.throws(() => records.detail(a.id, friends.id), { status: 404 });
  assert.equal(records.mine(a).tournaments.find((one) => one.id === friends.id).mine, true);
});

test('cambiarlo: días, rondas al día, lo que dura la clase, minutos y título, con las mismas listas que al crearlo', async (t) => {
  const { db, people, teacher, other, group, w, records, services } = await start(t), [a] = people;
  const id = w().tour({ host: teacher, group, title: 'El de invierno', state: 'waiting' }), row = () => db.prepare('SELECT days, per_day, lesson, minutes, title FROM chess_tournaments WHERE id = ?').get(id);
  const told = []; services.chessTournaments.refresh = (n) => told.push(n);      // el hub lo llama `refresh`
  const { tournament } = records.update(teacher.id, id, { days: [5, 1], perDay: 1, lesson: 60, minutes: 10, title: '  Copa de 3.º B ' });
  assert.deepEqual(row(), { days: '15', per_day: 1, lesson: 60, minutes: 10, title: 'Copa de 3.º B' });
  assert.deepEqual([tournament.days, tournament.perDay, tournament.lesson, tournament.minutes, tournament.title], [[1, 5], 1, 60, 10, 'Copa de 3.º B']);
  assert.deepEqual(told, [id], 'se avisa al torneo, por si está abierto: los minutos valen desde la ronda siguiente');
  records.update(teacher.id, id, { minutes: 5 });
  assert.deepEqual(row(), { days: '15', per_day: 1, lesson: 60, minutes: 5, title: 'Copa de 3.º B' }, 'lo que no viene se queda');
  records.update(teacher.id, id, { days: [], title: '' });
  assert.deepEqual([row().days, row().title], ['', '']);
  const was = row();
  for (const [bad, field] of [[{ days: [8] }, 'days'], [{ days: [1, 1] }, 'days'], [{ days: '24' }, 'days'], [{ perDay: 3 }, 'perDay'], [{ lesson: 47 }, 'lesson'], [{ lesson: 25 }, 'lesson'], [{ lesson: 65 }, 'lesson'], [{ minutes: 6 }, 'minutes'],
    [{ minutes: 3 }, 'minutes'], [{ title: 'x'.repeat(25) }, 'title'], [{ title: 7 }, 'title'], [{ title: 'Los putos amos' }, 'title'], [{ rounds: 5 }, 'rounds'], [{ state: 'done' }, 'state'], [{ host_user_id: 1 }, 'host_user_id']]) {
    assert.throws(() => records.update(teacher.id, id, bad), (err) => err.status === 400 && err.details?.field === field, JSON.stringify(bad));
  }
  for (const bad of [null, [], 'x']) assert.throws(() => records.update(teacher.id, id, bad), { status: 400 });
  assert.deepEqual(row(), was);
  for (const who of [other, a]) assert.throws(() => records.update(who.id, id, { minutes: 7 }), { status: 404 });
  // «Hoy» no tiene días; con amigos no hay título ni clase que dure
  const today = w().tour({ host: teacher, group, mode: 'today', days: '' });
  for (const bad of [{ days: [2] }, { perDay: 2 }, { lesson: 45 }]) assert.throws(() => records.update(teacher.id, today, bad), { status: 400 });
  const friends = w().tour({ kind: 'friends', host: a, mode: 'days' });
  for (const bad of [{ title: 'Hola' }, { lesson: 45 }]) assert.throws(() => records.update(a.id, friends, bad), { status: 400 });
  assert.equal(records.update(a.id, friends, { minutes: 10, days: [6] }).tournament.minutes, 10);
  // acabado: ya no
  for (const state of ['done', 'stopped']) { w().set(id, { state }); assert.throws(() => records.update(teacher.id, id, { minutes: 7 }), { status: 409 }); }
});

test('borrarlo: abierto, no; sin acabar, entero; y uno acabado deja las Copas y las medallas en su sitio', async (t) => {
  const { db, people, teacher, other, group, w, records, prizes, services } = await start(t), [a, , c] = people, count = (table, id) => db.prepare(`SELECT COUNT(*) FROM ${table} WHERE ${table === 'chess_tournaments' ? 'id' : 'tournament_id'} = ?`).pluck().get(id);
  const open = threeRounds(w(), people, { host: teacher, group, live: { code: 'KM7RT' } });
  assert.throws(() => records.remove(teacher.id, open), (err) => err.status === 409 && err.details?.reason === 'open');
  for (const who of [other, a]) assert.throws(() => records.remove(who.id, open), { status: 404 });
  w().set(open, { live: null });
  assert.deepEqual(records.remove(teacher.id, open), { removed: true });
  assert.deepEqual(['chess_tournaments', 'chess_tournament_players', 'chess_tournament_games'].map((table) => count(table, open)), [0, 0, 0]);
  assert.throws(() => records.remove(teacher.id, open), { status: 404 });
  const done = classOf8(w(), people, { host: teacher, group, title: 'El de otoño' }).id; prizes.pay(done); w().set(done, { state: 'done', finished_at: Date.now() });
  assert.deepEqual(records.remove(teacher.id, done), { removed: true });
  assert.deepEqual(db.prepare('SELECT host_user_id AS host, group_id AS grp, title, state FROM chess_tournaments WHERE id = ?').get(done), { host: null, grp: null, title: '', state: 'done' });
  assert.deepEqual([count('chess_tournament_players', done), count('chess_tournament_games', done)], [8, 0], 'las partidas se van; lo de cada persona, no');
  assert.deepEqual(services.tournamentRecords.showcase(c.id).chess.map(({ place, title }) => [place, title]), [[1, 'En clase']]);
  assert.deepEqual(records.ofGroup(teacher.id, group.id), { running: [], finished: [], people: [] });
  assert.throws(() => records.detail(teacher.id, done), { status: 404 });
});

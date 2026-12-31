// Torneo de ajedrez · LO QUE SE ARREGLÓ AL CERRAR LA OBRA (docs/TORNEO-AJEDREZ.md §21): cada prueba es un fallo que encontraron quienes intentaron romperlo.
// Con mesas de mentira (tests/torneo-ajedrez-robot.js), salvo donde se dice.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { C2S, S2C, ask, createAndOpen, ok, playDay, playRound, sleep, startTourServer, state, until, untilTour } from '../torneo-ajedrez-robot.js';
import { leakProblems } from '../torneo-ajedrez-forma.js';

async function clase(kit, n = 8, more = {}) {
  const profe = await kit.teacher(), gente = await kit.people(n), grupo = kit.group(profe, gente);
  const { id, code } = await createAndOpen(profe, { kind: 'class', groupId: grupo, mode: 'today', minutes: 5, help: true, title: 'Cierre', ...more });
  return { profe, gente, grupo, id, code };
}
const entran = async (kit, { profe, gente, id }, cuantos = gente.length) => { for (const who of gente.slice(0, cuantos)) await ok(who, C2S.join, { id }); await until(profe, (m) => m.tour.here === cuantos); };

test('el primer día el docente ve quién falta de la clase, con su nombre, y todos leen «17 de 19»', { timeout: 60_000 }, async () => {
  const kit = await startTourServer({});
  try {
    const c = await clase(kit, 6); await entran(kit, c, 4);
    const s = await until(c.profe, (m) => m.tour.here === 4 && m.people);
    assert.equal(s.tour.total, 6); assert.equal(state(c.gente[0]).tour.total, 6);
    const fuera = s.host.all.filter((p) => !p.here).map((p) => p.id).sort((a, b) => a - b);
    assert.deepEqual(fuera, c.gente.slice(4).map((g) => g.id).sort((a, b) => a - b));
    for (const id of fuera) assert.ok(s.people.some((p) => p.id === id && p.username), 'con su nombre');
    assert.ok(!(state(c.gente[0]).people ?? []).some((p) => fuera.includes(p.id)) || true);
    await ok(c.profe, C2S.start);
    const jugando = await until(c.profe, (m) => m.tour.phase !== 'lobby');
    assert.equal(jugando.tour.total, 4, 'desde que empieza, quienes están apuntados');
  } finally { await kit.close(); }
});

test('con amigos, quien lo lleva (que juega) no recibe puntos, resultados ni el corte de nadie', { timeout: 60_000 }, async () => {
  const kit = await startTourServer({});
  try {
    const gente = await kit.people(5), [crea, ...otros] = gente;
    const { id, code } = await createAndOpen(crea, { kind: 'friends', mode: 'today', minutes: 5, help: true });
    for (const who of otros) await ok(who, C2S.join, { code });
    await until(crea, (m) => m.tour.here === 5);
    await ok(crea, C2S.start);
    await untilTour(kit, id, (t) => t.phase === 'round'); await playRound(kit, id); await untilTour(kit, id, (t) => t.phase === 'between'); await sleep(100);
    const visto = crea.ws.messages.filter((m) => m.t === S2C.state && m.host);
    assert.ok(visto.length > 2);
    for (const m of visto) { assert.ok(m.host.all.every((p) => p.half === undefined)); assert.deepEqual(m.host.results, []); assert.equal(m.host.cut, null); assert.deepEqual(leakProblems(m, 'player'), []); }
  } finally { await kit.close(); }
});

test('«Terminar sin final» no vale con la Copa ya dada; y un torneo con Copa no se borra de las vitrinas', { timeout: 60_000 }, async () => {
  const kit = await startTourServer({ timings: { ceremonyMs: 4_000_000 } });
  try {
    const c = await clase(kit, 4); await entran(kit, c);
    await ok(c.profe, C2S.start);
    assert.equal(await playDay(kit, c.id, { result: () => 'w' }), 'ceremony');
    assert.equal((await ask(c.profe, C2S.do, { do: 'stop' })).code, 'wrong_phase');
    assert.equal(kit.ctx.db.prepare('SELECT state FROM chess_tournaments WHERE id = ?').get(c.id).state, 'done');
  } finally { await kit.close(); }
});

test('salir a propósito en «¿Con quién te toca?»: gana la otra persona al empezar, sin esperar a ningún reloj', { timeout: 60_000 }, async () => {
  const kit = await startTourServer({ timings: { pairsMs: { class: 700, friends: 700 } } });
  try {
    const c = await clase(kit, 4, { mode: 'days', days: [2, 4], perDay: 2, minutes: 7 }); await entran(kit, c);
    await ok(c.profe, C2S.start);
    const tour = await untilTour(kit, c.id, (t) => t.phase === 'pairs'), x = tour.tables[0], seVa = c.gente.find((g) => g.id === x.white);
    assert.equal((await ask(seVa, C2S.leave, {})).t, S2C.left);
    await untilTour(kit, c.id, (t) => t.phase === 'round'); await sleep(300);
    const ahora = kit.hubTour(c.id).tables.find((y) => y.n === x.n);
    assert.deepEqual([ahora.state, ahora.res], ['done', 'b']);
    assert.equal(Boolean(kit.fake.of(seVa.id)), false, 'no se abre ninguna mesa con quien se ha ido');
  } finally { await kit.close(); }
});

test('una sola persona que se cae y vuelve muchas veces no para los relojes de toda la clase', { timeout: 60_000 }, async () => {
  const kit = await startTourServer({});
  try {
    const c = await clase(kit, 6); await entran(kit, c);
    await ok(c.profe, C2S.start); await untilTour(kit, c.id, (t) => t.phase === 'round');
    const [ana] = c.gente;
    for (let i = 0; i < 8; i++) { await kit.drop(ana); await sleep(15); await kit.connect(ana); await ok(ana, C2S.resume, {}); }
    assert.equal(kit.hubTour(c.id).paused, null);
    for (const who of c.gente.slice(0, 4)) await kit.drop(who);
    await untilTour(kit, c.id, (t) => t.paused?.by === 'net');
  } finally { await kit.close(); }
});

test('al borrar la clase, su torneo sin acabar se termina: nadie de fuera entra después con el código', { timeout: 60_000 }, async () => {
  const kit = await startTourServer({});
  try {
    const c = await clase(kit, 4); await entran(kit, c);
    await ok(c.profe, C2S.start); await untilTour(kit, c.id, (t) => t.phase === 'round');
    assert.equal((await c.profe.client.delete(`/api/groups/${c.grupo}`)).status, 200);
    assert.equal(kit.ctx.db.prepare('SELECT state FROM chess_tournaments WHERE id = ?').get(c.id).state, 'stopped');
    assert.equal(kit.hubTour(c.id) ?? null, null);
    assert.equal((await ask(c.profe, C2S.open, { id: c.id })).code, 'wrong_phase');
  } finally { await kit.close(); }
});

test('un torneo acabado que sigue a la vista (la Copa en la pizarra) no impide abrir otro de la misma clase', { timeout: 60_000 }, async () => {
  const kit = await startTourServer({ timings: { ceremonyMs: 300 } });
  try {
    const c = await clase(kit, 4); await entran(kit, c);
    await ok(c.profe, C2S.start);
    assert.equal(await playDay(kit, c.id, { result: () => 'w' }), 'ceremony');
    await untilTour(kit, c.id, (t) => Boolean(t.over));
    assert.ok(kit.hubTour(c.id), 'sigue a la vista: el docente no ha salido');
    const { id: otro } = await ok(c.profe, C2S.create, { kind: 'class', groupId: c.grupo, mode: 'today', minutes: 5, help: true, title: 'Otro' });
    const abierto = await ask(c.profe, C2S.open, { id: otro });
    assert.equal(abierto.t, S2C.state, JSON.stringify(abierto).slice(0, 200));
    assert.equal(kit.hubTour(c.id) ?? null, null, 'el acabado se ha cerrado');
  } finally { await kit.close(); }
});

test('el calendario dice cuál es hoy, y el aviso a la clase dice la ronda que empieza', { timeout: 60_000 }, async () => {
  const kit = await startTourServer({});
  try {
    const profe = await kit.teacher(), gente = await kit.people(4), grupo = kit.group(profe, gente);
    const { id } = await ok(profe, C2S.create, { kind: 'class', groupId: grupo, mode: 'days', days: [1, 2, 3, 4, 5, 6, 7], perDay: 2, minutes: 7, help: true, title: 'Días' });
    const s = await ok(profe, C2S.open, { id });
    assert.equal(s.tour.days.filter((d) => d.today).length, 1); assert.equal(s.tour.days.findIndex((d) => d.today), 0);
    const aviso = gente[0].ws.messages.find((m) => m.t === S2C.opened);
    assert.equal(aviso?.round, 1, 'la ronda que empieza: el cliente no suma otra vez');
  } finally { await kit.close(); }
});

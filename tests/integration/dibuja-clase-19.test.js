// Dibuja y adivina · LA CLASE PARA LA QUE SE HACE (docs/DIBUJA.md §18): 19 personas de 3.º, cada una en su portátil, en las cuatro mesas que reparte su profe. De principio a fin y por el
// cable: repartir, empezar todas, dibujar y adivinar, «¡Mirad al profe!», alguien que se cae y vuelve, «Ir acabando» y la galería.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { howFor, tablesFor } from '../../shared/clasicos/dibuja/opciones.js';
import { createWriter } from '../../shared/clasicos/dibuja/tinta.js';
import { C2S, S2C } from '../../shared/clasicos/online.js';
import { classProblems, leakProblems, roomProblems, sizeProblem } from '../fixtures/dibuja-forma.js';
import { SLOW, act, last, ok, sleep, startTableServer, until } from '../mesas-kit.js';

let srv;
// un minuto de dibujo dura tres segundos: así la partida entera cabe en la prueba
before(async () => { srv = await startTableServer({ timings: { ...SLOW, gameScale: 0.05 }, classics: 'real' }); });
after(async () => { await srv.close(); assert.deepEqual(srv.warnings, []); });

test('19 personas de 3.º en cuatro mesas, de principio a fin', async (t) => {
  const teacher = await srv.player({ teacher: true }), people = await srv.players(19, { grade: 3 });
  const group = Number(srv.db.prepare("INSERT INTO class_groups (teacher_id, name, color, code, created_at, updated_at) VALUES (?, '3.º A', 'azul', 'TERCER', 0, 0)").run(teacher.id).lastInsertRowid);
  for (const { id } of people) srv.db.prepare("INSERT INTO class_group_members (group_id, user_id, joined_at, joined_day) VALUES (?, ?, 0, '2026-12-26')").run(group, id);
  assert.deepEqual(tablesFor(19), [5, 5, 5, 4]);
  let from = 0;
  const tables = tablesFor(19).map((n) => people.slice(from, from += n));
  await ok(teacher, C2S.class, { group });
  const { codes } = await ok(teacher, C2S.classDo, { group, do: 'open', tables: tables.map((list) => list.map((p) => p.id)) });
  for (const p of people) p.code = (await until(p, () => true, { t: S2C.called })).called.code;
  for (const p of people) await ok(p, C2S.join, { code: p.code });
  assert.deepEqual(codes.map((code) => people.filter((p) => p.code === code).length), [5, 5, 5, 4]);
  assert.equal((await ok(teacher, C2S.classDo, { group, do: 'start' })).tables, 4);

  const rooms = codes.map((code) => srv.room(code)), problems = new Set(), seen = new Map(), most = { room: 0, final: 0, one: 0, all: 0 };
  const at = (room, seat) => people.find((p) => p.code === room.code && last(p).you?.seat === seat);
  const check = () => {
    for (const who of [...people, teacher]) {
      for (const m of who.ws.messages.slice(seen.get(who) ?? 0)) {
        const bytes = Buffer.byteLength(JSON.stringify(m)), kind = m.t === S2C.room ? (m.final ? 'final' : 'room') : m.t === S2C.classOne ? 'one' : m.t === S2C.classAll ? 'all' : null;
        if (kind) most[kind] = Math.max(most[kind], bytes);
        if (m.t === S2C.room) for (const x of [...roomProblems(m), ...leakProblems(m, srv.room(m.code)?.engine?.t.state), sizeProblem(m)]) if (x) problems.add(x);
        if (kind === 'one' || kind === 'all') for (const x of classProblems(m)) problems.add(x);
      }
      seen.set(who, who.ws.messages.length);
    }
  };
  for (const room of rooms) {      // en 3.º se escribe y no hay ayudas; dos equipos y el camino normal
    const { config, engine: { t: { state } } } = room;
    assert.deepEqual([howFor(config, 3), state.people.some((p) => p.help), state.teams.length, state.len], ['write', false, 2, 27]);
  }
  /** Un paso de una mesa. Acierta la mitad. */
  async function step(room, i) {
    const s = room.engine.t.state;
    if (s.phase === 'look') { for (const d of [...s.drawers]) await act(at(room, d), { type: 'ready', n: s.n }); return; }
    if (s.phase === 'roll') { await act(people.find((p) => p.code === room.code && last(p).state?.you.can.roll), { type: 'roll', n: s.n }); return; }
    if (s.phase !== 'draw') return;                                               // se está enseñando cuál era
    for (const d of s.drawers) at(room, d).ws.send({ t: 'tb_ink', sheet: `${s.n}.${d}`, at: 0, d: createWriter().begin(0, 0, 100, 100) });
    await sleep(8);
    const who = people.find((p) => p.code === room.code && last(p).state?.you.can.guess === 'play');
    if (!who) return;
    room.members.get(last(who).you.id).guessAt = 0;
    await act(who, { type: 'guess', n: s.n, text: 'mesa' });
    room.members.get(last(who).you.id).guessAt = 0;
    if (room.phase === 'playing' && room.engine.t.state.n === s.n && room.engine.t.state.phase === 'draw' && i % 2 === 0) await act(who, { type: 'guess', n: s.n, text: s.card.w });
  }
  /** Juega en todas las mesas a la vez. Una jugada que llega tarde no es un fallo. */
  const play = async (times) => {
    for (let i = 0; i < times && rooms.some((room) => room.phase === 'playing'); i++) {
      for (const room of rooms) if (room.phase === 'playing' && room.engine.phase() === 'playing') await step(room, i).catch((err) => { if (err.code !== 'ERR_ASSERTION') throw err; });
      await sleep(15); check();
    }
  };
  await play(12);
  await srv.drop(teacher); await srv.connect(teacher); seen.set(teacher, 0);        // el profe recarga la página: las vuelve a ver todas, como van
  assert.equal((await ok(teacher, C2S.class, { group })).tables.filter((one) => one.state).length, 4); check();

  await ok(teacher, C2S.classDo, { group, do: 'pause' });                       // «¡Mirad al profe!»
  await until(people[0], (m) => m.draw?.stopped);
  for (const p of people) assert.equal(last(p).phase, 'paused');
  await srv.drop(people[7]); await srv.connect(people[7]);                      // alguien cierra el portátil y vuelve: a su sitio
  assert.equal((await until(people[7], () => true, { t: S2C.session })).table.code, people[7].code);
  await ok(people[7], C2S.resume);
  await ok(teacher, C2S.classDo, { group, do: 'resume' });
  await ok(teacher, C2S.classDo, { group, do: 'bell' });                        // «Ir acabando»
  await sleep(20); check();
  assert.ok(rooms.every((room) => room.phase === 'finished' || room.engine.t.state.ringing));
  await play(1200);
  await sleep(30); check();
  assert.deepEqual([...problems], []);
  for (const p of people) {                                                     // la galería y «¡Bien jugado!», a cada cual
    const { phase, final, state } = last(p);
    assert.equal(phase, 'finished');
    assert.ok(final.you && state.log.length >= 4 && final.best.length >= 1, 'hay galería y algo bueno que decir');
  }
  const [any] = people, { state: { log } } = last(any), sheet = `${log.at(-1).n}.${log.at(-1).drawers[0]}`;
  any.ws.send({ t: 'tb_ink_get', sheet });
  assert.ok((await until(any, (m) => m.sheet === sheet && !m.none, { t: 'tb_ink' })).d.length > 0, 'y se puede volver a ver cada dibujo');
  assert.equal(srv.db.prepare("SELECT COUNT(DISTINCT user_id) FROM classic_games WHERE game = 'draw'").pluck().get(), 19, 'han jugado los 19');
  assert.ok(most.room < 6144 && most.one < 6144 && most.final < 12_288, JSON.stringify(most));
  t.diagnostic(`bytes: ${JSON.stringify(most)} · dibujos por mesa: ${rooms.map((room) => room.engine.t.state.log.length)} · acaban por: ${rooms.map((room) => room.engine.over().reason)}`);
});

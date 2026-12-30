// Dibuja y adivina · todo lo que sale por el cable tiene la forma de docs/DIBUJA.md §4 y no lleva nada que no toque (tests/fixtures/dibuja-forma.js): partidas enteras, con el servidor
// de verdad, de cada manera de jugar; quien juega, quien mira y el profe.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { C2S, S2C } from '../../shared/clasicos/online.js';
import { createWriter } from '../../shared/clasicos/dibuja/tinta.js';
import { SLOW, act, last, ok, sleep, startTableServer } from '../mesas-kit.js';
import { classProblems, leakProblems, roomProblems, sizeProblem } from '../fixtures/dibuja-forma.js';
let srv;
before(async () => { srv = await startTableServer({ timings: { ...SLOW, againMs: 50 }, classics: 'real' }); });
after(async () => { await srv.close(); });
let k = 0;
function clase(teacher, students) {
  const id = Number(srv.db.prepare("INSERT INTO class_groups (teacher_id, name, color, code, created_at, updated_at) VALUES (?, 'Clase', 'azul', ?, ?, ?)").run(teacher.id, `CL${++k}AAAA`.slice(0, 6), Date.now(), Date.now()).lastInsertRowid);
  for (const who of students) srv.db.prepare("INSERT INTO class_group_members (group_id, user_id, joined_at, joined_day) VALUES (?, ?, ?, '2026-12-26')").run(id, who.id, Date.now());
  return id;
}
for (const [name, n, config] of [['equipos', 5, { teams: 2, length: 'short', help: 'on' }], ['todos', 4, { mode: 'all', length: 'short', help: 'on' }], ['duo', 2, { mode: 'duo' }], ['voz', 6, { teams: 3, length: 'short', answer: 'voice' }], ['inglés', 4, { length: 'short', words: 'class', english: 'both' }]]) test(name, async () => {
  const teacher = await srv.player({ teacher: true }), people = await srv.players(n), watcher = await srv.player(), id = clase(teacher, [...people, watcher]);
  const { code } = await ok(people[0], C2S.create, { game: 'draw', config }); for (const who of people.slice(1)) await ok(who, C2S.join, { code });
  await ok(teacher, C2S.class, { group: id });
  await ok(people[0], C2S.start); await ok(watcher, C2S.watch, { code });
  const room = srv.room(code), at = (seat) => people.find((p) => last(p).you?.seat === seat), told = new Set(), seen = new Map(), problems = new Set();
  const check = () => {
    for (const p of [...people, watcher, teacher]) { const from = seen.get(p) ?? 0; for (const m of p.ws.messages.slice(from)) {
      if (m.t === S2C.room) { for (const x of [...roomProblems(m), ...(room.engine ? leakProblems(m, room.engine.t.state) : []), ...(sizeProblem(m) ? [sizeProblem(m)] : [])]) problems.add(x); for (const e of m.events) told.add(e.t); }
      if (m.t === S2C.classAll || m.t === S2C.classOne) for (const x of classProblems(m)) problems.add(x);
    } seen.set(p, p.ws.messages.length); }
  };
  for (let i = 0; i < 260 && room.phase === 'playing'; i++) {
    const st = room.engine.t.state;
    if (st.phase === 'look') for (const d of [...st.drawers]) await act(at(d), { type: 'ready', n: st.n }).catch(() => {});
    else if (st.phase === 'draw') {
      for (const d of st.drawers) at(d).ws.send({ t: 'tb_ink', sheet: `${st.n}.${d}`, at: 0, d: createWriter().begin(0, 0, 100, 100) });
      await sleep(12); check();
      if (st.config.answer === 'voice') { await act(at(st.drawers[0]), { type: 'claim', n: st.n }).catch(() => {}); await sleep(5); check(); }
      else {
        const can = people.filter((p) => last(p).state?.you.can.guess);
        for (const [j, g] of can.entries()) { room.members.get(last(g).you.id).guessAt = 0; await act(g, { type: 'guess', n: st.n, text: j === can.length - 1 || i % 3 === 0 ? st.card.w : ['perro', 'caca', 'mesa'][i % 3] }).catch(() => {}); check(); }
      }
    } else if (st.phase === 'roll') { const r = people.find((p) => last(p).state?.you.can.roll); if (r) await act(r, { type: 'roll', n: st.n }).catch(() => {}); }
    await sleep(8); check();
    if (st.config.mode === 'duo' && i > 12) break;
    if (st.config.answer === 'voice' && i > 40) break;
  }
  const shut = last(watcher), state = room.engine.t.state;      // la propia comprobación: una palabra colada en cualquier sitio, se ve
  if (state.card && shut.state?.n === state.n) for (const leak of [{ word: { w: state.card.w } }, { said: [{ seat: 0, w: state.card.w }] }, { clue: { boxes: [1], tray: [state.card.w], first: null } }]) assert.ok(leakProblems({ ...shut, final: null, state: { ...shut.state, phase: 'draw', ...leak } }, state).length > 0, Object.keys(leak)[0]);
  if (room.phase === 'playing') await ok(teacher, C2S.classDo, { group: id, code, do: 'close' });
  await sleep(30); check();
  assert.deepEqual([...problems], []);
  assert.ok(told.has('turn') && told.has('draw'));
});

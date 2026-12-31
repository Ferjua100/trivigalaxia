// Dibuja y adivina · EL INFORME DE LA CLASE (docs/DIBUJA.md §9.5): quién ha jugado y qué palabras se entienden. Nunca quién la falló ni de quién era el dibujo: se busca en el texto.
import assert from 'node:assert/strict';
import test from 'node:test';
import { addDays, gameDay } from '../../server/lib/dates.js';
import { startTestServer } from '../helpers.js';

const CLASS = { words: 'class', english: 'off', list: null }, MIN = 60_000;
async function start(t, n) {
  const srv = await startTestServer({ rateLimits: false }), { db, services } = srv; t.after(() => srv.close());
  const teacher = await srv.registerUser({ teacher: true }), people = []; for (let i = 0; i < n; i++) people.push((await srv.registerUser()).user);
  const today = gameDay(Date.now()), group = Number(db.prepare("INSERT INTO class_groups (teacher_id, name, color, code, created_at, updated_at) VALUES (?, 'A', 'azul', 'AAAAAA', 0, 0)").run(teacher.user.id).lastInsertRowid);
  for (const { id } of people) db.prepare('INSERT INTO class_group_members (group_id, user_id, joined_at, joined_day) VALUES (?, ?, 0, ?)').run(group, id, addDays(today, -60));
  let games = 0;
  return {
    ...srv, teacher, people, group, today, note: (config, ...said) => services.draw.noteWords(group, { ...CLASS, ...config }, said.map(([w, ok, type = 'naturales']) => ({ w, type, ok }))),
    of: async (query = '') => { const { status, body } = await teacher.client.get(`/api/draw/groups/${group}/words${query}`); assert.equal(status, 200); return body; },
    play(who, o = {}) { const gameId = `g${++games}`; services.classics.settle({ gameId, game: 'draw', variant: 'classic', endedAt: Date.now(), durationMs: 8 * MIN, reason: 'goal', winners: [], people: who.map((user, seat) => ({ userId: user.id, seat, left: false, acts: 6, counts: { guessed: seat } })), ...o }); return gameId; },
  };
}

test('quién ha jugado: cuentan las acabadas desde que cada cual entró en la clase; ni cuántas, ni cuántas ha ganado', async (t) => {
  const { db, group, today, people, play, of } = await start(t, 5), [ana, leo, eva, tom, sol] = people, name = ({ id, username }) => ({ id, name: username });
  const none = await of();
  assert.deepEqual([none.played, none.words, none.missing.length, none.from], [{ n: 0, of: 5 }, [], 5, addDays(today, -29)]);
  play([ana, leo], { winners: [0] }); play([ana, leo], { reason: 'teacher' });
  const left = play([ana, tom]); db.prepare("UPDATE classic_games SET reason = 'left' WHERE game_id = ? AND user_id = ?").run(left, tom.id);      // se fue a mitad
  const old = play([eva, ana]); db.prepare('UPDATE classic_games SET day = ? WHERE game_id = ? AND user_id = ?').run(addDays(today, -20), old, eva.id);
  const cards = play([sol, ana], { reason: 'goal' }); db.prepare("UPDATE classic_games SET game = 'cards' WHERE game_id = ? AND user_id = ?").run(cards, sol.id);      // jugó, pero a otra cosa
  db.prepare("UPDATE class_group_members SET alias = 'Sol R.' WHERE user_id = ?").run(sol.id);
  const month = await of();
  assert.deepEqual(month.played, { n: 3, of: 5 }); assert.deepEqual(month.missing.map((x) => x.name).sort(), ['Sol R.', tom.username].sort());
  const week = await of('?days=7'); assert.deepEqual([week.played, week.missing.length, week.from], [{ n: 2, of: 5 }, 3, addDays(today, -6)]); assert.ok(week.missing.some((x) => x.id === eva.id));
  db.prepare('UPDATE class_group_members SET joined_day = ? WHERE user_id = ?').run(addDays(today, -10), eva.id);      // esa la jugó antes de entrar en la clase
  const all = await of('?days=all'); assert.deepEqual([all.from, all.played], [null, { n: 2, of: 5 }]); assert.ok(all.missing.some((x) => x.id === eva.id));
  assert.deepEqual(Object.keys(all), ['from', 'played', 'missing', 'words']); assert.deepEqual(Object.keys(all.missing[0]), ['id', 'name']);
  assert.ok(!all.missing.some((x) => x.name === name(ana).name));
});

test('las palabras: de la que menos se acierta a la que más, sumadas las del periodo, y con el nombre de su materia', async (t) => {
  const { db, group, today, note, of } = await start(t, 1);
  for (let i = 0; i < 5; i++) note({}, ['raíz', true], ['fotosíntesis', i === 0]);
  note({}, ['tallo', true]); note({ english: 'both' }, ['dog', false, 'vivos']); note({ list: 3 }, ['compás', true, 'lista'], ['compás', false, 'lista']);
  note({ words: 'fun' }, ['seta', false, 'vivos']);      // la versión normal no se apunta
  db.prepare('INSERT INTO draw_words VALUES (?, ?, ?, ?, 3, 3)').run(group, addDays(today, -10), 'naturales', 'fotosíntesis'); db.prepare('INSERT INTO draw_words VALUES (?, ?, ?, ?, 9, 0)').run(group, addDays(today, -40), 'naturales', 'savia');
  const rows = (body) => body.words.map((w) => [w.name, w.word, w.times, w.hits]);
  const { words: [first] } = await of('?days=7'); assert.deepEqual(Object.keys(first), ['type', 'name', 'word', 'times', 'hits']);
  assert.deepEqual(rows(await of('?days=7')), [['En inglés', 'dog', 1, 0], ['Ciencias Naturales', 'fotosíntesis', 5, 1], ['De tus listas', 'compás', 2, 1], ['Ciencias Naturales', 'raíz', 5, 5], ['Ciencias Naturales', 'tallo', 1, 1]]);
  assert.deepEqual(rows(await of()).find((x) => x[1] === 'fotosíntesis'), ['Ciencias Naturales', 'fotosíntesis', 8, 4]);
  assert.deepEqual(rows(await of('?days=all'))[0], ['Ciencias Naturales', 'savia', 9, 0]);
  assert.deepEqual([(await of('?days=30')), (await of())].map((x) => x.words.length), [5, 5]);
});

test('en el texto no sale quién ha fallado, ni de quién era, ni nadie que haya jugado', async (t) => {
  const { people, play, note, of, db } = await start(t, 6), [out, ...rest] = people;
  play(rest); note({}, ['raíz', false], ['tallo', true]);
  const text = JSON.stringify(await of('?days=all'));
  for (const { username } of rest) assert.ok(!text.includes(username), username);
  assert.ok(text.includes(out.username), 'quien falta por jugar, sí');
  assert.deepEqual(db.prepare("SELECT name FROM pragma_table_info('draw_words')").pluck().all(), ['group_id', 'day', 'type', 'word', 'times', 'hits'], 'y es que no está guardado');
});

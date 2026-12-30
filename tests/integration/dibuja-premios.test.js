// Dibuja y adivina · lo que se cobra (docs/DIBUJA.md §11): las cuentas y los trucos entre dos, con partidas inventadas; y al final, contra las mesas de verdad.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createTestContext } from '../helpers.js';

const MIN = 60_000;
async function start(t, n = 2) {
  const tc = await createTestContext();
  t.after(() => tc.close());
  const people = Array.from({ length: n }, () => tc.createUser());
  for (const { id } of people) { tc.db.prepare('UPDATE users SET xp = 90000000 WHERE id = ?').run(id); tc.services.rewards.grant(id, { xp: 1 }, { reason: 'prueba' }); }      // sin niveles que subir
  let games = 0;
  const play = (who, { winners = [], minutes = 8, reason = 'goal', acts = [], words = [], secret = [] } = {}) => {
    const list = who.map((user, seat) => ({ userId: user.id, seat, left: false, acts: acts[seat] ?? 6, side: secret[seat] ?? 0, counts: { guessed: words[seat] ?? 0, understood: 0 } })), gameId = `g${++games}`;
    const out = tc.services.classics.settle({ gameId, game: 'draw', variant: 'classic', endedAt: tc.ctx.now(), durationMs: minutes * MIN, reason, winners, people: list, table: list.map(({ userId, acts: n }) => ({ userId, acts: n })) });
    return who.map((user) => { const row = tc.db.prepare('SELECT coins, xp, paid_win AS win FROM classic_games WHERE user_id = ? AND game_id = ?').get(user.id, gameId); return { row: row && [row.coins, row.xp, row.win], why: out.get(user.id)?.paid.why ?? null }; });
  };
  return { ...tc, people, play };
}

test('las cuentas: acabar, una por palabra hasta quince, ganar, en secreto y las cortitas', async (t) => {
  const { play, people, advanceDays } = await start(t, 4), rows = (o) => { advanceDays(1); return play(people, o).map((x) => x.row); };
  assert.deepEqual(rows({ winners: [0, 1], words: [7, 3, 0, 2] }), [[57, 27, 1], [53, 23, 1], [10, 20, 0], [12, 22, 0]]);
  assert.deepEqual(rows({ words: [40, 15, 0, 0] })[0], [25, 35, 0], 'hasta quince');
  assert.deepEqual(rows({ secret: [2, 30, 0, 0] }).slice(0, 2), [[10, 30, 0], [10, 120, 0]], 'en secreto, experiencia, hasta veinte');
  assert.deepEqual(rows({ minutes: 1.5, winners: [0, 1], words: [9, 9, 9, 9] })[0], [4, 8, 0], 'una cortita: ni palabras ni victoria');
  assert.deepEqual(rows({ reason: 'teacher', words: [4, 0, 0, 0] })[0], [14, 24, 0], 'si la cierra el profe se paga lo jugado');
});
test('para cobrar hacen falta tres dibujos con algo hecho', async (t) => {
  const { play, people } = await start(t, 4), out = play(people, { acts: [3, 2, 6, 6], winners: [0, 1] });
  assert.deepEqual([out[0].row, out[1].row, out[1].why], [[50, 20, 1], [0, 0, 0], 'fewDraw']);
});
test('entre dos no hay truco: a dúo, cinco al día con la misma persona, aunque la otra apenas juegue', async (t) => {
  const { play, people: [ana, leo] } = await start(t, 2);
  for (let i = 0; i < 5; i++) assert.deepEqual(play([ana, leo], { reason: 'duo', words: [20, 20], acts: [9, 1] })[0].row, [25, 35, 0]);
  const [mine, theirs] = play([ana, leo], { reason: 'duo', words: [20, 20], acts: [9, 9] });
  assert.deepEqual([mine.row, mine.why], [[0, 0, 0], 'pair']);
  assert.deepEqual(theirs.row, [25, 35, 0], 'la cuenta es de cada cual: para quien no había cobrado, es la primera');
});
test('no suma nada en lo de calcular, ni sale en la lista de La Última Carta', async (t) => {
  const { play, people, services, db } = await start(t, 4);
  play(people, { winners: [0, 1], secret: [3, 0, 0, 0] });
  services.classics.noteSecret(people[0].id);
  assert.equal(services.activity.getCounter(people[0].id, 'cl:calc:side'), 0);
  assert.equal(services.activity.getCounter(people[0].id, 'cl:draw:games'), 1);
  assert.equal(services.activity.getCounter(people[0].id, 'cl:draw:wins'), 1);
  assert.equal(db.prepare("SELECT COUNT(*) FROM classic_games WHERE game = 'draw'").pluck().get(), 4);
  assert.deepEqual(services.classics.mine(services.users.getById(people[0].id)).last, []);
});
test('los logros: solo de partidas de verdad y pagadas, hasta quince palabras de cada; los tipos se cuentan una vez', async (t) => {
  const { people, services } = await start(t, 4), [ana] = people, count = (key) => services.activity.getCounter(ana.id, `cl:draw:${key}`);
  let n = 0;
  const play = (counts, { minutes = 8, acts = 6 } = {}) => services.classics.settle({ gameId: `x${++n}`, game: 'draw', variant: 'classic', durationMs: minutes * MIN, reason: 'goal', winners: [], people: people.map((p, seat) => ({ userId: p.id, seat, left: false, acts, counts: seat ? {} : counts })) });
  play({ guessed: 40, understood: 3, drawn: 5, run: 4, types: ['vivos', 'rico'], comeback: 1 });
  assert.deepEqual(['guessed', 'understood', 'drawn', 'run', 'types', 'comeback', 'type:vivos'].map(count), [15, 3, 5, 4, 2, 1, 1]);
  play({ guessed: 2, run: 3, types: ['rico', 'fuera'] });
  assert.deepEqual([count('guessed'), count('run'), count('types')], [17, 4, 3]);
  play({ guessed: 9 }, { minutes: 1.5 }); play({ guessed: 9 }, { acts: 2 });
  assert.equal(count('guessed'), 17, 'ni las cortitas ni sin jugar de verdad');
});
test('la cuenta de palabras de la clase: sin nombres, y solo de la versión de clase, en inglés o de la lista', async (t) => {
  const tc = await createTestContext(); t.after(() => tc.close());
  const profe = tc.createUser({ teacher: true }), group = Number(tc.db.prepare("INSERT INTO class_groups (teacher_id, name, color, code, created_at, updated_at) VALUES (?, 'A', 'azul', 'AAAAAA', 0, 0)").run(profe.id).lastInsertRowid), { draw } = tc.services;
  const rows = () => tc.db.prepare('SELECT type, word, times, hits FROM draw_words ORDER BY type, word').all().map((r) => Object.values(r)), base = { words: 'fun', english: 'off', list: null };
  const said = [{ w: 'raíz', type: 'naturales', ok: true }, { w: 'tallo', type: 'naturales', ok: false }];
  draw.noteWords(group, base, said); assert.deepEqual(rows(), []);
  draw.noteWords(group, { ...base, words: 'class' }, said); draw.noteWords(group, { ...base, words: 'class' }, said.slice(0, 1));
  draw.noteWords(group, { ...base, words: 'class', list: 3 }, [{ w: 'compás', type: 'lista', ok: true }]);
  draw.noteWords(group, { ...base, english: 'both' }, [{ w: 'dog', type: 'vivos', ok: true }]);
  assert.deepEqual(rows(), [['en', 'dog', 1, 1], ['lista', 'compás', 1, 1], ['naturales', 'raíz', 2, 2], ['naturales', 'tallo', 1, 0]]);
  tc.db.prepare('DELETE FROM class_groups WHERE id = ?').run(group);
  assert.deepEqual(rows(), [], 'con la clase se va todo');
});

// Dibuja y adivina · LOGROS, EL MARCO Y EL PERFIL (docs/DIBUJA.md §11.3): cada uno se puede conseguir, y por dónde no se consiguen. Las cuentas se cobran con services/classics.js, como en una mesa; lo que cuenta
// cada partida sale de verdad de las reglas (summary), y las mil partidas de tests/dibuja-robots.mjs comprueban que todas las cuentas suben jugando.
import assert from 'node:assert/strict';
import test from 'node:test';
import { TYPE_IDS, defaultConfig } from '../../shared/clasicos/dibuja/opciones.js';
import { act, newGame, summary } from '../../shared/clasicos/dibuja/reglas.js';
import { ACHIEVEMENTS } from '../../server/data/achievements.js';
import { createRng } from '../../server/lib/rng.js';
import { createTestContext } from '../helpers.js';

const MIN = 60_000, DRAW = ACHIEVEMENTS.filter((a) => a.category === 'dibuja');
async function start(t, n = 4) {
  const tc = await createTestContext(); t.after(() => tc.close());
  const people = Array.from({ length: n }, () => tc.createUser()), { classics, achievements, activity } = tc.services; let games = 0;
  return {
    ...tc, ...tc.services, people, count: (user, key) => activity.getCounter(user.id, `cl:draw:${key}`),
    play(who, counts, { winners = [], minutes = 8, acts = 6, ...o } = {}) { return classics.settle({ gameId: `g${++games}`, game: 'draw', variant: 'classic', endedAt: tc.ctx.now(), durationMs: minutes * MIN, reason: 'goal', winners, people: who.map((u, seat) => ({ userId: u.id, seat, left: false, acts, counts: seat ? {} : counts })), ...o }); },
    draw: (user) => achievements.list(user.id).achievements.filter((a) => a.category === 'dibuja'),
  };
}

test('los doce, con sus premios: todos se pueden conseguir hasta el último escalón, y uno da el marco «A lápiz»', async (t) => {
  const { db, people, play, draw, advanceDays, achievements } = await start(t), [ana] = people;
  assert.equal(DRAW.length, 12); assert.equal(draw(ana).length, 12);
  assert.ok(achievements.list(ana.id).categories.some((c) => c.id === 'dibuja' && c.name === 'Dibuja y adivina'));
  const owned = () => db.prepare("SELECT 1 FROM owned_items WHERE user_id = ? AND kind = 'frame' AND item_id = 'a-lapiz'").pluck().get(ana.id);
  assert.equal(owned(), undefined);
  assert.deepEqual(play(people, { understood: 10 }).get(ana.id).rewards.achievements.map((a) => a.id).filter((id) => id.startsWith('dibuja')).sort(), ['dibuja-claros', 'dibuja-primera']);
  assert.equal(owned(), 1, 'con el primer escalón de «Más claro, agua»');
  const best = { guessed: 15, understood: 15, together: 15, secret: 15, english: 15, class: 15, run: 10, duo: 9, comeback: 1, types: TYPE_IDS };
  for (let i = 0; i < 60; i++) { if (i % 4 === 0) advanceDays(1); play(people, best, { winners: [0, 2] }); }
  assert.deepEqual(draw(ana).filter((a) => !a.completed).map((a) => [a.id, a.progress, a.target]), []);
  for (const a of DRAW) for (const { target } of a.tiers) { const text = a.desc(target); assert.ok(/[.!»]$/.test(text) && !/undefined|\{/.test(text) && text.length <= 70, text); }
});

test('en voz alta no suben los de palabras (y escribir una respuesta no se puede); jugar, sí', () => {
  const words = Object.fromEntries(TYPE_IDS.map((id) => [id, Array.from({ length: 40 }, (_, i) => ({ w: `${id}${i}` }))]));
  const of = (config) => { const { state: s } = newGame({ config: { ...defaultConfig(), words: 'class', ...config }, seats: Array.from({ length: 4 }, () => ({ base: 3 })), words }, createRng('a')); assert.equal(act(s, 0, { type: 'guess', n: s.n }, createRng('a')).error, config.answer === 'voice' ? 'not_now' : 'late'); Object.assign(s.stats[0], { guessed: config.answer === 'voice' ? 0 : 5, understood: 5, together: 2, run: 4, drawn: 3, types: ['vivos'] }); s.end = { reason: 'goal', winners: [0] }; return summary(s, 0).counts; };
  const loud = of({ answer: 'voice' }), quiet = of({ answer: 'write' });
  assert.deepEqual(['guessed', 'understood', 'together', 'run', 'class', 'secret'].map((k) => loud[k] ?? 0), [0, 0, 0, 0, 0, 0]); assert.deepEqual(loud.types, []);
  assert.deepEqual([quiet.guessed, quiet.understood, quiet.together, quiet.run, quiet.class, quiet.types], [5, 5, 2, 4, 10, ['vivos']]);
  assert.equal(loud.drawn, 3);
});

test('a dúo siempre con la misma persona: suman las cinco que se pagan al día, y ni una más', async (t) => {
  const { people: [ana, leo], play, count, advanceDays } = await start(t, 2);
  for (let i = 0; i < 9; i++) play([ana, leo], { guessed: 12, understood: 12, duo: i }, { reason: 'duo' });
  assert.deepEqual([count(ana, 'guessed'), count(ana, 'understood'), count(ana, 'duo'), count(ana, 'games')], [60, 60, 4, 9], 'acabarlas, como en los demás juegos, cuenta siempre');
  advanceDays(1); play([ana, leo], { guessed: 1, duo: 9 }, { reason: 'duo' });
  assert.deepEqual([count(ana, 'guessed'), count(ana, 'duo')], [61, 9]);
});

test('«de cada tipo» son los seis: las materias de la versión de clase no valen por un tipo', async (t) => {
  const { people, play, count } = await start(t), [ana] = people;
  play(people, { types: ['lengua', 'mates', 'naturales', 'sociales', 'plastica', 'musica', 'lista'] }); assert.equal(count(ana, 'types'), 0);
  play(people, { types: ['vivos', 'rico'] }); play(people, { types: ['rico', 'fuera'] }); assert.equal(count(ana, 'types'), 3);
});

test('con el juego apagado no salen los que faltan; los ganados, sí', async (t) => {
  const { people, play, draw, control, achievements } = await start(t), [ana] = people, off = { modes: { classics: true, draw: false } };
  play(people, { understood: 10 }); const on = achievements.summary(ana.id), won = draw(ana).filter((a) => a.tier > 0).map((a) => a.id); assert.ok(won.length > 0 && won.length < 12);
  control.update(ana.id, off);
  assert.deepEqual(draw(ana).map((a) => a.id), won); assert.deepEqual(achievements.summary(ana.id), { unlocked: on.unlocked, total: on.total - 12 + won.length });
  assert.deepEqual([achievements.list(ana.id).summary.total, achievements.list(ana.id).summary.unlocked], [on.total - 12 + won.length, on.unlocked]);
  assert.ok(achievements.list(ana.id).categories.some((c) => c.id === 'dibuja')); assert.ok(achievements.featured(ana.id, 50).some((a) => a.id.startsWith('dibuja')));
  control.update(ana.id, { modes: { classics: true, draw: true } }); assert.deepEqual(achievements.summary(ana.id), on);
});
test('a quien no ha ganado ninguno, con el juego apagado no le sale ni la categoría', async (t) => {
  const { people: [ana], draw, control, achievements } = await start(t); control.update(ana.id, { modes: { classics: true, draw: false } });
  assert.equal(draw(ana).length, 0); assert.ok(!achievements.list(ana.id).categories.some((c) => c.id === 'dibuja'));
});

test('el perfil: partidas de dibujar, palabras adivinadas y dibujos que le han adivinado; sin haber jugado, nada', async (t) => {
  const { people, play, classics } = await start(t), [ana, leo] = people;
  assert.equal('draw' in classics.records(ana.id), false);
  play(people, { guessed: 4, understood: 3 }); play(people, { guessed: 9 }, { minutes: 1.5 });
  assert.deepEqual(classics.records(ana.id).draw, { games: 1, guessed: 4, understood: 3 }); assert.deepEqual(classics.records(leo.id).draw, { games: 1, guessed: 0, understood: 0 });
  assert.deepEqual([classics.records(ana.id).played, classics.records(ana.id).won], [0, 0], 'lo de las cartas, como estaba');
});

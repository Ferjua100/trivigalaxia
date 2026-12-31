// Ajedrez: que constantes, rutas, mensajes de ejemplo y lo que manda el servidor cuadren entre sí (docs/AJEDREZ.md §4, §9.1, §14 y §17.1).
// Aquí no se prueba el juego: se vigila que mesas, datos y pantallas hablen de lo mismo. La forma exacta de un `tb_room` está en
// tests/clasicos-forma.js. Esta prueba y los ejemplos son el acuerdo entre todos: si falla, no se cambian ellos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { C2S, CLASSIC_GAMES, S2C, gameBySlug } from '../../shared/clasicos/online.js';
import { PRIZES } from '../../shared/clasicos/premios.js';
import { TABLES_CLIENT } from '../../shared/clasicos/version.js';
import { ENDS, EVENTS } from '../../shared/clasicos/ajedrez/opciones.js';
import { CONTROL } from '../../shared/constants.js';
import { ROUTES } from '../../public/js/core/routes.js';
import { EXAMPLES } from '../../public/dev/ajedrez-ejemplos.js';
import { NO_ROOM, SCENES, makeExample, mesa } from '../ajedrez-ejemplos-kit.js';
import { CHESS_BYTES, roomProblems, sizeProblem } from '../clasicos-forma.js';
import { last, ok, startTableServer } from '../mesas-kit.js';

const rooms = Object.entries(EXAMPLES);
/** Los sitios de un mensaje, sin números de lista. Lo de dentro de un premio es de services/rewards.js: no se mira. */
function paths(value, at = '', out = new Set()) {
  if (Array.isArray(value)) for (const x of value) paths(x, `${at}[]`, out);
  else if (value && typeof value === 'object') for (const [key, x] of Object.entries(value)) { const next = at ? `${at}.${key}` : key; out.add(next); if (key !== 'rewards') paths(x, next, out); }
  return out;
}

test('las constantes, los premios y las direcciones', () => {
  const { chess } = CLASSIC_GAMES;
  assert.equal(gameBySlug('ajedrez'), chess);
  assert.ok(chess.client <= TABLES_CLIENT && CONTROL.switchableModes.includes(chess.mode));
  assert.deepEqual(PRIZES.chess, { perAct: 1, maxActs: 25, lesson: { coins: 15, xp: 15 }, puzzle: { coins: 3, xp: 5 } });
  const mine = ROUTES.filter(([path]) => path.startsWith('/ajedrez') && !path.startsWith('/ajedrez/torneo'));      // las del torneo, en torneo-ajedrez-contrato.test.js
  assert.deepEqual(mine.map(([path]) => path).sort(), ['/ajedrez', '/ajedrez/aprender', '/ajedrez/diploma', '/ajedrez/leccion/:id', '/ajedrez/repasar/:id', '/ajedrez/retos/:kind']);
  for (const [path, file, o] of mine) { assert.equal(o.game, 'classics', path); assert.ok(existsSync(new URL(`../../public/js/views/${file}.js`, import.meta.url)), file); }
});

test('los ejemplos: están todos, con la forma exacta y dentro de su tope', (t) => {
  assert.deepEqual(Object.keys(EXAMPLES), Object.keys(SCENES));
  for (const [name, msg] of rooms) { assert.deepEqual(roomProblems(msg), [], name); assert.equal(sizeProblem(msg), null, name); assert.ok(SCENES[name][2](msg), `${name}: no es lo que dice`); assert.deepEqual(JSON.parse(JSON.stringify(msg)), msg, name); }
  const finals = new Set(rooms.map(([, m]) => m.final && `${m.final.reason} ${m.final.winners}`).filter(Boolean));
  for (const [reason, { won }] of Object.entries(ENDS)) if (!NO_ROOM.includes(reason)) for (const who of won ? ['0', '1'] : ['']) assert.ok(finals.has(`${reason} ${who}`), `ningún ejemplo del final «${reason}», gana «${who}»`);
  t.diagnostic(`${rooms.length} ejemplos; el mayor, ${Math.max(...rooms.map(([, m]) => Buffer.byteLength(JSON.stringify(m))))} de ${CHESS_BYTES} bytes`);
});

test('quitar o añadir un campo en cualquier ejemplo se nota', () => {
  let tried = 0;                       // de `rewards`, que esté: lo de dentro es de services/rewards.js
  const every = (value, visit) => { if (value && typeof value === 'object') for (const key of Object.keys(value)) { if (!Array.isArray(value)) visit(value, key); if (key !== 'rewards') every(value[key], visit); } };
  for (const [name, msg] of rooms) {
    const copy = structuredClone(msg);
    every(copy, (owner, key) => {
      if (key === 'rid' || owner === copy.you.moment) return;       // del momento de los emotes, lo que no pasa no viaja
      const keys = Object.entries(owner);
      delete owner[key]; tried += 1;
      assert.notEqual(roomProblems(copy).length, 0, `${name}: sin «${key}» no se queja nadie`);
      for (const k of Object.keys(owner)) delete owner[k];
      Object.assign(owner, Object.fromEntries(keys));
    });
    assert.deepEqual(copy, msg);
    assert.notEqual(roomProblems({ ...msg, extra: 1 }).length, 0);
    for (const part of ['config', 'clock', 'state', 'final', 'you']) if (msg[part]) assert.notEqual(roomProblems({ ...msg, [part]: { ...msg[part], extra: 1 } }).length, 0, `${name}: ${part}`);
  }
  assert.ok(tried > 3000, String(tried));
});

test('lo que manda el servidor jugando de verdad tiene los mismos campos que los ejemplos', { timeout: 100_000 }, async (t) => {
  const seen = new Set(), types = new Set(), shown = new Set(rooms.flatMap(([, msg]) => [...paths(msg)]));
  let checked = 0, biggest = 0;
  for (const id of ['espera-dos', 'seguir-empezada', 'primera-ajena', 'al-paso-comido', 'propuesta-ajena', 'me-dicen-que-no', 'late-mio', 'sigo-aqui', 'a-solas-terminar', 'en-pausa', 'mirando',
    'final-mate-gano', 'final-rendirse-gano', 'final-tiempo-pierdo', 'final-se-va-pierdo', 'final-ahogado', 'final-guardada', 'final-sin-empezar', 'otra-los-dos', 'otra-empezada']) {
    const { msg, all } = await makeExample(id, true);
    assert.deepEqual([...paths(msg)].filter((x) => x !== 'rid').sort(), [...paths(EXAMPLES[id])].filter((x) => x !== 'rid').sort(), id);
    for (const one of all) {
      assert.deepEqual(roomProblems(one), [], `${id} seq ${one.seq}`); assert.equal(sizeProblem(one), null, id);
      biggest = Math.max(biggest, Buffer.byteLength(JSON.stringify(one))); paths(one, '', seen); for (const e of one.events) types.add(e.t); checked += 1;
    }
  }
  const less = (a, b) => [...a].filter((x) => !b.has(x) && x !== 'rid').sort();
  assert.deepEqual(less(seen, shown), [], 'el servidor manda algo que no está en ningún ejemplo');
  assert.deepEqual(less(shown, seen), [], 'hay ejemplos con algo que el servidor no manda');
  assert.deepEqual(EVENTS.filter((e) => !types.has(e)), [], 'han salido todos los sucesos');
  t.diagnostic(`${checked} mensajes; el mayor, ${biggest} bytes`);
});

test('si se van las dos personas no llega ningún final: la mesa se cierra', async () => {
  const m = await mesa();
  try {
    await m.juega('e2e4 e7e5 g1f3 b8c6');
    for (const who of [m.nora, m.leo]) await m.cae(who);
    await m.pasa(4 * 60_000);
    assert.equal(m.room, undefined);
    await m.vuelve(m.nora);
    assert.deepEqual([last(m.nora, S2C.session).table, last(m.nora)], [null, undefined]);
  } finally { await m.cierra(); }
});

test('cuatro en la cola: de ajedrez son dos mesas; de cartas, una', async () => {
  for (const [game, tables] of [['chess', [2, 2]], ['cards', [4]]]) {
    const srv = await startTableServer({ timings: { queueMs: 300 } });
    try {
      const people = [];
      for (const username of ['Nora', 'Leo', 'Sara', 'Iker']) people.push(await srv.connect(await srv.registerUser({ username, avatar: 'lumi', grade: 3 })));
      for (const who of people) await ok(who, C2S.queue, { game, variants: ['classic'] });
      for (let i = 0; i < 400 && people.some((who) => last(who)?.phase !== 'playing'); i++) await new Promise((resolve) => setTimeout(resolve, 25));
      assert.deepEqual([...srv.hub.rooms.values()].map((room) => room.game), tables.map(() => game));
      assert.deepEqual(people.map((who) => last(who).people.length), people.map(() => tables[0]));
      assert.equal(new Set(people.map((who) => last(who).code)).size, tables.length);
    } finally { await srv.close(); }
  }
});

// Clásicos: que constantes, rutas, mensajes de ejemplo y lo que manda el servidor cuadren entre sí (docs/CLASICOS.md §2, §5.1 y §6).
// Aquí no se prueba el juego: se vigila que quienes hacen las mesas, las cartas y las pantallas hablen de lo mismo. La forma exacta de un
// `tb_room` está en tests/clasicos-forma.js. Esta prueba y los ejemplos son el acuerdo entre todos: si falla, no se cambian ellos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as online from '../../shared/clasicos/online.js';
import { TABLES_CLIENT } from '../../shared/clasicos/version.js';
import * as version from '../../shared/clasicos/version.js';
import { CONTROL, EMOTES } from '../../shared/constants.js';
import { deck } from '../../shared/clasicos/cartas.js';
import { ROUTES } from '../../public/js/core/routes.js';
import { EXAMPLES } from '../../public/dev/clasicos-ejemplos.js';
import cards from '../../server/realtime/tables-lib/games/cards.js';
import { createRng } from '../../server/lib/rng.js';
import raya, { broken } from '../fixtures/juego-raya.js';
import { SCENES, boceto, juego, jugar, mesaDeMentira } from '../clasicos-ejemplos-kit.js';
import { leakProblems, roomProblems, sizeProblem } from '../clasicos-forma.js';

const { C2S, CARD_MOVES, CLASSICS_MODE, CLASSIC_GAMES, ERRORS, EVENTS, LEFT, LIMITS, LOOSE, RID, S2C, eventMs, gameBySlug, newRid } = online;
const ROOT = new URL('../../', import.meta.url), read = (path) => readFileSync(new URL(path, ROOT), 'utf8'), doc = read('docs/CLASICOS.md') + read('docs/AJEDREZ.md') + read('docs/DIBUJA.md');
const rooms = Object.entries(EXAMPLES);
/** Las funciones que tiene que tener un juego (§5.1). `config` y `seats` son objetos; `loose`, una lista. */
const ADAPTER = ['variantOf', 'clock', 'animMs', 'create', 'waiting', 'windows', 'roundKey', 'act', 'timeout', 'alarm', 'alarmAt', 'leave', 'rest', 'unrest', 'over', 'view', 'showEvent', 'summary', 'nextStarter', 'save', 'load'];

/** Los sitios de un mensaje, sin números de lista: `state.you.hand[].op.text`. */
function paths(value, at = '', out = new Set()) {
  if (Array.isArray(value)) for (const x of value) paths(x, `${at}[]`, out);
  else if (value && typeof value === 'object') for (const [key, x] of Object.entries(value)) { const next = at ? `${at}.${key}` : key; out.add(next); if (key !== 'events' && key !== 'rewards') paths(x, next, out); }
  return out;
}

test('las constantes: el juego, su interruptor, sus rutas y los nombres de los mensajes', () => {
  assert.deepEqual([TABLES_CLIENT, Object.keys(version)], [3, ['TABLES_CLIENT']]);
  assert.ok(CONTROL.switchableModes.includes(CLASSICS_MODE));
  assert.deepEqual([gameBySlug('cartas'), gameBySlug('cards'), gameBySlug('toString')], [CLASSIC_GAMES.cards, null, null]);
  for (const [id, game] of Object.entries(CLASSIC_GAMES)) { assert.equal(game.id, id); assert.ok(game.client <= TABLES_CLIENT); }
  assert.deepEqual(ROUTES.filter(([path]) => path.startsWith('/clasicos')).map(([path, file, o]) => [path, file, o.nav ?? null, o.game]).sort(), [
    ['/clasicos', 'clasicos', 'inicio', 'classics'], ['/clasicos/:juego/crear', 'clasicos-crear', null, 'classics'], ['/clasicos/:juego/rapida', 'clasicos-cola', null, 'classics'],
    ['/clasicos/mesa/:code', 'clasicos-sala', null, 'classics'], ['/clasicos/mias', 'clasicos-mias', 'mias', 'classics']]);
  assert.equal(ROUTES.find(([path]) => path === '/clasicos/mesa/:code')[2].music, false);
  for (const list of [Object.values(C2S), Object.values(S2C)]) { assert.equal(new Set(list).size, list.length); for (const t of list) { assert.match(t, /^tb_[a-z_]+$/); assert.ok(doc.includes(t), `${t} sin explicar en el contrato`); } }
  for (const code of Object.keys(ERRORS)) assert.ok(doc.includes(`\`${code}\``), `el error ${code}, sin explicar en el contrato`);
  for (const reason of Object.keys(LEFT)) assert.ok(doc.includes(`'${reason}'`), `tb_left ${reason}, sin explicar en el contrato`);
  assert.ok(online.CALM_EMOTES.every((e) => EMOTES.includes(e)));
  assert.deepEqual(Object.keys(CARD_MOVES).filter((type) => LOOSE.includes(type)), [...LOOSE]);
  for (const t of EVENTS) assert.ok(Number.isInteger(eventMs({ t, n: 7 })), t);
  assert.deepEqual([eventMs({ t: 'draw', n: 2 }), eventMs({ t: 'draw', n: 20 }), eventMs({ t: 'max' }), eventMs({ t: 'solved' })], [760, online.ANIM.max, 0, 0]);
});

test('cada petición lleva un número nuevo, que no se confunde con el de otra carga de página ni con el de otro juego', () => {
  const [a, b] = [newRid(), newRid()];
  assert.match(a, RID); assert.match(b, RID);
  assert.deepEqual([a.slice(0, 8), Number(b.slice(8))], [b.slice(0, 8), Number(a.slice(8)) + 1]);
  for (const no of ['v3', 't-1', 'tkqzpwa-0', 'tkqzpwa-', 'tKQZPWA-1', 'vkqzpwa-1', 'tkqzpwa-1 ']) assert.doesNotMatch(no, RID);
});

test('los 33 ejemplos: están todos, con la forma exacta y dentro de su tope', () => {
  assert.equal(rooms.length, 33);
  assert.deepEqual(Object.keys(EXAMPLES), Object.keys(SCENES));
  for (const [name, msg] of rooms) { assert.deepEqual(roomProblems(msg), [], name); assert.equal(sizeProblem(msg), null, name); assert.deepEqual(JSON.parse(JSON.stringify(msg)), msg, name); }
  const phases = new Set(rooms.flatMap(([, m]) => [m.phase, m.state?.phase]));
  for (const phase of [...online.ROOM_PHASES, ...online.CARD_PHASES]) assert.ok(phases.has(phase), `ningún ejemplo en la fase ${phase}`);
});

test('en ningún ejemplo hay una carta, una operación o un nivel que no sea de quien lo mira', () => {
  const all = deck();
  for (const [name, msg] of rooms) {
    const { state, events, you } = msg, raw = JSON.stringify(msg), mine = new Set((state?.you?.hand ?? []).map((c) => c.id));
    const open = new Set([state?.top, ...mine, ...events.map((e) => e.card)]);
    for (const id of all) if (raw.includes(`"${id}"`)) assert.ok(open.has(id), `${name}: ${id}`);
    for (const id of [...(state?.you?.can ?? []), ...(state?.next?.cards ?? []), state?.you?.drawn].filter(Boolean)) assert.ok(mine.has(id), `${name}: ${id}`);
    if (state) assert.equal(state.counts[you.seat] ?? 0, mine.size, name);
    assert.doesNotMatch(raw, /"(guilty|solving|step|track|tracks|grade|userId|seconds|skill)":/, name);
    assert.equal(raw.match(/calcLevel/g).length, 1, name);
  }
  const { state } = EXAMPLES.mirando;
  assert.deepEqual([state.you, state.side, state.next, state.topOp, Object.keys(state.ask)], [null, null, null, null, ['n', 'seat', 'card']]);
  assert.deepEqual(EXAMPLES['fallo-ajeno'].events[0], { t: 'solved', seat: EXAMPLES['fallo-ajeno'].events[0].seat, ok: false });
  assert.deepEqual(Object.keys(EXAMPLES['fallo-propio'].events[0]), ['t', 'seat', 'ok', 'text', 'result', 'value', 'trick']);
});

test('quitar o añadir un campo en cualquier ejemplo se nota', () => {
  let tried = 0;
  const every = (value, visit) => { if (value && typeof value === 'object') for (const key of Object.keys(value)) { if (!Array.isArray(value)) visit(value, key); every(value[key], visit); } };
  for (const [name, msg] of rooms) {
    const copy = structuredClone(msg);
    every(copy, (owner, key) => {
      if (key === 'rid' || owner === copy.final?.you?.rewards.powerups || owner === copy.you.moment) return;       // del momento de los emotes, lo que no pasa no viaja
      const saved = owner[key], keys = Object.entries(owner);
      delete owner[key]; tried += 1;
      assert.notEqual(roomProblems(copy).length, 0, `${name}: sin «${key}» no se queja nadie`);
      for (const k of Object.keys(owner)) delete owner[k];
      Object.assign(owner, Object.fromEntries(keys)); assert.equal(owner[key], saved);
    });
    assert.deepEqual(copy, msg);
    assert.notEqual(roomProblems({ ...msg, extra: 1 }).length, 0);
    if (msg.state) assert.notEqual(roomProblems({ ...msg, state: { ...msg.state, guilty: false } }).length, 0);
  }
  assert.ok(tried > 3000, String(tried));
});

test('lo que manda el servidor jugando de verdad tiene los mismos campos que los ejemplos, y no enseña nada ajeno', (t) => {
  const seen = new Set(), types = new Set(), shown = new Set(rooms.flatMap(([, msg]) => [...paths(msg)]));
  let checked = 0, biggest = 0, last = 0;
  const look = (table) => {
    for (const seat of [null, ...table.t.people.keys()]) {
      const msg = table.room(seat === null ? 'p9' : `p${seat + 1}`), where = `${JSON.stringify(table.t.config)} seq ${msg.seq} asiento ${seat}`;
      assert.deepEqual([...roomProblems(msg), ...leakProblems(msg, table.t.state, seat)], [], where);
      if (seat === null || msg.state.you.hand.length <= 20) assert.equal(sizeProblem(msg), null, where);
      const bytes = Buffer.byteLength(JSON.stringify(msg)); if (msg.final) last = Math.max(last, bytes); else biggest = Math.max(biggest, bytes);
      paths(msg, '', seen); for (const e of msg.events) types.add(e.t); checked += 1;
    }
  };
  for (let i = 0; i < 96; i++) {
    const calc = i % 2 === 0, n = 2 + (i >> 1) % (calc ? 5 : 7), config = { calc, hand: i % 3 ? 7 : 5, match: i % 8 > 5 ? 'three' : 'one', stack: Boolean(i & 4), sevenZero: Boolean(i & 8), drawUntil: Boolean(i & 16), freeFour: i % 9 === 0, pace: i % 11 ? 'normal' : 'calm', ...(calc && i % 6 === 0 && { kinds: ['tablas', 'retos'], tables: [6, 7, 8] }) };
    const table = mesaDeMentira({ seed: `contrato-${i}`, n, config, watching: [{ id: 'p9', name: 'Sara' }], onChange: (table) => { if (table.t.seq % 9 === i % 9 || table.t.events.some((e) => !types.has(e.t))) look(table); } }).start();
    for (let k = 0; k < 1500 && !table.over(); k++) {
      if (table.t.phase === 'paused') { look(table); if (i % 4) table.unrest(table.t.resting.indexOf(true)); else { table.leave(table.t.resting.indexOf(true)); break; } }
      if (k === 25 && i % 5 === 0 && table.t.clock.seat !== null) table.rest(table.t.clock.seat);
      else jugar(table, { hoard: i % 12 === 1, right: 0.4 + (i % 5) / 8 });
    }
    if (table.over()) look(table);
  }
  const less = (a, b) => [...a].filter((x) => !b.has(x) && x !== 'rid' && x !== 'final.moments[].text').sort();
  assert.deepEqual(less(seen, shown), [], 'el servidor manda algo que no está en ningún ejemplo');
  assert.deepEqual(less(shown, seen), [], 'hay ejemplos con algo que el servidor no manda');
  assert.deepEqual(EVENTS.filter((e) => !types.has(e)), [], 'han salido todos los sucesos');
  t.diagnostic(`${checked} mensajes; el mayor, ${biggest} bytes jugando y ${last} al acabar`);
});

test('se nota si se escapa algo', () => {
  const table = mesaDeMentira({ seed: 'fuga', config: { calc: true } }).start();
  while (!(table.t.state.r.phase === 'solve' && table.t.state.r.solving.seat === 1)) jugar(table);
  const { state } = table.t, msg = table.room('p1'), op = state.ops[state.r.solving.card], bad = (patch) => leakProblems({ ...msg, state: { ...msg.state, ...patch } }, state, 0);
  assert.deepEqual(bad({}), []);
  for (const patch of [{ topOp: op.text }, { x: state.r.deck[0] }, { x: [state.r.hands[2][0]] }, { doubt: { by: 1, color: 'red', guilty: true } }, { ask: { ...msg.state.ask, result: op.result } }]) assert.notEqual(bad(patch).length, 0, JSON.stringify(patch));
});

test('un juego es un adaptador con las funciones de §5.1: el de prueba y el de cartas', () => {
  for (const game of [raya, boceto, juego]) {
    for (const name of ADAPTER) { assert.equal(typeof game[name], 'function', `${game.id}.${name}`); assert.ok(doc.includes(name), name); }
    assert.ok(Array.isArray(game.loose) && game.seats.min >= 2 && game.seats.max(game.config.defaults()) >= game.seats.usual, game.id);
    assert.equal(game.config.merge(game.config.defaults(), {}).problem, null); assert.ok(game.config.merge(game.config.defaults(), 7).problem);
  }
  assert.deepEqual([cards.id, cards.slug, cards.client], ['cards', CLASSIC_GAMES.cards.slug, CLASSIC_GAMES.cards.client]);
});

test('tres en raya: no cambia lo que recibe, vale tras JSON, no lleva horas y tiene lo que pide el ajedrez', () => {
  const freeze = (o) => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(freeze); } return o; };
  const rnd = createRng('raya'), reasons = new Set();
  const step = (state, call) => { const out = call(freeze(state)); assert.ok(!out.error, out.error); assert.deepEqual(raya.load(JSON.parse(JSON.stringify(raya.save(out.state)))), out.state); return out.state; };
  for (let i = 0; i < 300; i++) {
    const { config } = raya.config.merge(raya.config.defaults(), { clock: ['bank', 'turn', 'none'][i % 3] });
    let s = step({ config, seats: [{}, {}], starter: i % 5 ? i % 2 : null }, (o) => raya.create(o, rnd)); const first = s.starter;
    for (let k = 0; k < 80 && !raya.over(s); k++) {
      const { seat, ms } = raya.waiting(s), free = s.b.flatMap((x, at) => (x === null ? [at] : [])), dice = i % 4 ? rnd() : 1;
      assert.ok(ms > 0); assert.deepEqual(raya.act(s, 1 - seat, { type: 'put', at: free[0] }), { error: 'not_your_turn' }); assert.ok(!/\d{9}/.test(JSON.stringify(raya.view(s, seat))), 'ninguna hora');
      const [w] = raya.windows(s);
      if (w && dice < 0.3) s = step(s, (x) => raya.timeout(x, { window: w.key }));
      else if (w && dice < 0.6) s = step(s, (x) => raya.act(x, w.seat, { type: rnd() < 0.5 ? 'accept' : 'decline' }));
      else if (!w && dice < 0.1) s = step(s, (x) => raya.act(x, 1 - seat, { type: 'offer' }));
      else if (dice < 0.62) s = step(s, (x) => raya.act(x, seat, { type: 'resign' }));
      else if (dice < 0.66) s = step(s, (x) => raya.timeout(x, { seat, absent: false }));
      else s = step(s, (x) => raya.act(x, seat, { type: 'put', at: free[Math.floor(rnd() * free.length)] }));
    }
    reasons.add(raya.over(s).reason); assert.equal(raya.nextStarter(s), 1 - first, 'la revancha, con los colores cambiados');
  }
  assert.deepEqual([...reasons].sort(), ['agreed', 'draw', 'flag', 'line', 'resign']);
  assert.throws(() => broken('act').act({}, 0, {}), /a propósito/); assert.equal(broken('act').view, raya.view);
  assert.deepEqual([raya.clock({ clock: 'bank', baseMs: 5, incMs: 1 }), raya.clock({ clock: 'none' })], [{ kind: 'bank', baseMs: 5, incMs: 1 }, { kind: 'none' }]);
});

// La única excepción es el juego de torres, que en su entrega 1 se juega entero en el navegador y no da ningún premio: no hay nada que ganar haciendo
// trampa. Va dentro de su paquete juntado. En la entrega 2 pregunta y corrige el servidor, y la excepción se quita (docs/TORRES.md §3.3).
const TORRES_ALLOWED = 'shared/torres/pregunta.js';
test('calculo.js no llega nunca al navegador', () => {
  const files = ['public/', 'shared/'].flatMap((dir) => readdirSync(new URL(dir, ROOT), { recursive: true }).filter((f) => /\.(js|html)$/.test(f)).map((f) => dir + f));
  assert.ok(files.length > 200);
  const guilty = files.filter((file) => file !== TORRES_ALLOWED && /(from|import|src=)\s*\(?\s*['"`][^'"`\n]*calculo(\.js)?[^'"`\n]*['"`]/.test(read(file)));
  assert.deepEqual(guilty, []);
});

// Clásicos: las opciones de la sala, los premios y los dorsos (docs/CLASICOS.md §3.8, §4.4 y §9).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as C from '../../shared/clasicos/calculo.js';
import * as R from '../../shared/clasicos/cartas.js';
import * as O from '../../shared/clasicos/opciones.js';
import { BACKS, DEFAULT_BACK, PRIZES, UNPAID, backById, backOwned, calcPrize } from '../../shared/clasicos/premios.js';
import { EXAMPLES } from '../../public/dev/clasicos-ejemplos.js';

const base = O.defaultConfig();
const merge = (...patches) => patches.reduce((config, patch) => { const out = O.mergeConfig(config, patch); assert.equal(out.problem, null, JSON.stringify(patch)); return out.config; }, base);
const texts = (config, people) => O.describe(config, people).map((line) => line.text);

test('los tipos de operación y las tablas son los de calculo.js, sin importarlo', () => {
  assert.deepEqual(O.CARD_KINDS.map(({ id, from, below }) => [id, from, below]), Object.entries(C.KINDS).map(([id, k]) => [id, k.from, k.below ?? null]));
  assert.deepEqual(O.CARD_TABLES, C.TABLES);
  assert.deepEqual([...readFileSync(new URL('../../shared/clasicos/opciones.js', import.meta.url), 'utf8').matchAll(/^import .* from '(.+)';$/gm)].map((m) => m[1]), ['./cartas.js']);
  for (const file of ['online', 'premios', 'version']) assert.doesNotMatch(readFileSync(new URL(`../../shared/clasicos/${file}.js`, import.meta.url), 'utf8'), /^import /m, file);
});

test('de salida, la clásica', () => {
  assert.deepEqual(base, { calc: false, hand: 7, match: 'one', stack: false, drawUntil: false, sevenZero: false, freeFour: false, kinds: [], tables: [], pace: 'normal', watch: true });
  assert.notEqual(O.defaultConfig().kinds, base.kinds, 'cada sala, la suya');
  assert.deepEqual(O.rulesOf(base), R.defaultRules());
  assert.deepEqual([O.variantOf(base), O.variantOf(merge({ calc: true }))], ['classic', 'calc']);
  assert.deepEqual(O.HOUSE_RULES.map((rule) => [rule.id, base[rule.id]]), [['stack', false], ['drawUntil', false], ['sevenZero', false], ['freeFour', false]]);
  assert.deepEqual(O.MATCH_OPTIONS.map((m) => m.id), Object.keys(R.MATCHES));
});

test('se cambia por trozos, en su orden, y no toca la de antes', () => {
  const next = merge({ calc: true, kinds: ['division', 'tablas'], tables: [8, 6, 7] }, { pace: 'calm' }, { hand: 5, watch: false });
  assert.deepEqual([next.kinds, next.tables, next.pace, next.hand, next.watch, next.calc], [['tablas', 'division'], [6, 7, 8], 'calm', 5, false, true]);
  assert.deepEqual(base, O.defaultConfig());
  assert.equal(merge({ match: 'long' }, { calc: true }).match, 'three', 'hasta 500 con cálculo sería hora y media');
  assert.deepEqual(merge({ calc: true, kinds: ['suma'] }, { calc: false }).kinds, ['suma'], 'al volver a poner cálculo, lo de antes');
  assert.ok(!('trampa' in merge({ trampa: 1 })), 'lo que no se conoce no entra');
  assert.deepEqual(O.mergeConfig(next).config, next);
});

test('lo que no vale: se dice qué, y se queda la de antes', () => {
  for (const [field, patch] of [['config', null], ['config', 7], ['config', []], ['hand', { hand: 6 }], ['match', { match: 'todas' }], ['match', { match: 'toString' }], ['calc', { calc: 1 }], ['stack', { stack: 'sí' }], ['kinds', { kinds: ['raices'] }], ['kinds', { kinds: ['suma', 'suma'] }],
    ['kinds', { kinds: 'suma' }], ['kinds', { kinds: null }], ['tables', { tables: [1] }], ['tables', { tables: ['7'] }], ['tables', { tables: Array(9).fill(2) }], ['pace', { pace: 'rapido' }], ['watch', { watch: null }]]) {
    const { config, problem } = O.mergeConfig(base, patch);
    assert.equal(problem?.field, field, JSON.stringify(patch)); assert.ok(problem.message); assert.equal(config, base);
  }
  assert.equal(O.mergeConfig(merge({ calc: true }), { match: 'long' }).problem.field, 'match');
});

test('las líneas de la espera', () => {
  assert.deepEqual(texts(base), ['Normal', 'Una ronda, unos 5 min', '7 cartas', 'Reglas de siempre']);
  assert.deepEqual(texts(merge({ calc: true, hand: 5 })), ['Con cálculo', 'Lo de mi curso', 'Una ronda, unos 8 min', '5 cartas', 'Reglas de siempre']);
  assert.deepEqual(texts(merge({ calc: true, kinds: ['tablas', 'division'], tables: [6, 7, 8], pace: 'calm', stack: true, watch: false })), ['Con cálculo', 'Tablas y divisiones', 'Tablas del 6, 7 y 8', 'Una ronda, unos 15 min', '7 cartas', 'Con calma', 'Acumular los +2', 'Sin mirar']);
  assert.deepEqual(texts(merge({ calc: true, kinds: ['tablas'], tables: [7] })).slice(1, 3), ['Tablas', 'La tabla del 7']);
  assert.deepEqual(texts(merge({ calc: true, kinds: ['suma'], tables: [7] })).slice(1, 3), ['Sumas', 'Una ronda, unos 15 min'], 'las tablas solo cuentan con tablas o divisiones');
  assert.notDeepEqual(texts(base, 2), texts(base, 8), 'los minutos, con la gente que hay');
});

test('«Mi nivel»: desde un curso menos que el suyo hasta 6.º', () => {
  assert.deepEqual([1, 2, 3, 6].map(O.levelsFor), [[1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 6], [2, 3, 4, 5, 6], [5, 6]]);
  assert.deepEqual(O.levelsFor(null), [1, 2, 3, 4, 5, 6], 'un profe no tiene curso');
});

test('el consejo de las 5 cartas', () => {
  const calc = merge({ calc: true });
  assert.equal(O.advice(calc, 3), null);
  assert.deepEqual(O.advice(calc, 4), { patch: { hand: 5 }, people: 4, minutes: 8, text: 'Sois 4: con 5 cartas, unos 8 min.', button: 'Cambiar a 5' });
  assert.equal(O.advice(merge({ calc: true, hand: 5 }), 4), null, 'ya está');
  assert.deepEqual([O.advice(base, 6), O.advice(base, 7)?.minutes], [null, 5]);
  assert.equal(O.mergeConfig(calc, O.advice(calc, 4).patch).config.hand, 5);
});

test('roundFromView: con lo que se ve, whyNot() dice lo mismo que en el servidor', () => {
  let asked = 0;
  for (const [name, room] of Object.entries(EXAMPLES)) {
    if (!room.state?.you || room.state.phase !== 'play' || room.state.turn !== room.you.seat) continue;
    const r = O.roundFromView(room), { hand, can } = room.state.you;
    for (const { id } of hand) { const why = R.whyNot(r, room.you.seat, id); assert.equal(why === null, can.includes(id), `${name}: ${id}`); asked += 1; }
    assert.deepEqual(R.playable(r, room.you.seat), can, name);
  }
  assert.ok(asked > 30, String(asked));
  const four = O.roundFromView({ ...EXAMPLES['mi-turno'], config: merge({ stack: true }) });
  four.hands[0] = ['w+4.1', 'b1.1']; four.color = 'blue';
  assert.match(R.whyNot(four, 0, 'w+4.1'), /Acumulando/, 'las reglas de la sala también cuentan');
  assert.doesNotThrow(() => R.whyNot(O.roundFromView(EXAMPLES.mirando), 0, 'r1.1'), 'quien mira no tiene mano, y no se rompe');
});

test('los premios y los dorsos', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((level) => calcPrize(level)), [[3, 10], [3, 10], [4.5, 15], [4.5, 15], [6, 20], [6, 20]].map(([coins, xp]) => ({ coins, xp })));
  assert.deepEqual([PRIZES.play, PRIZES.win.coins, PRIZES.win.perDay, PRIZES.calc.perGame, PRIZES.side.xp, PRIZES.pair], [{ coins: 10, xp: 20 }, 40, 5, 20, 5, { playPerDay: 5, winPerDay: 3, calcPerDay: 60 }]);
  assert.deepEqual(PRIZES.short, { coins: 4, xp: 8, minutes: 1 }); assert.ok(PRIZES.short.coins * PRIZES.real.minutes < PRIZES.play.coins, 'dos cortitas dan menos que una entera');
  assert.ok(Object.values(UNPAID).every((text) => text.length > 20));
  assert.equal(BACKS.length, 10); assert.equal(new Set(BACKS.map((b) => b.id)).size, 10);
  assert.ok(backOwned(DEFAULT_BACK, []), 'el de salida lo tiene todo el mundo');
  assert.ok(!backOwned('confeti', [])); assert.ok(!backOwned('no-existe', [{ id: 'clasicos-primera', tier: 3 }]));
  const seen = (tier) => BACKS.filter((back) => backOwned(back, [{ id: 'clasicos-partidas', tier }])).map((b) => b.id);
  assert.deepEqual([seen(0), seen(1), seen(2), seen(3)], [['galaxia'], ['galaxia', 'confeti'], ['galaxia', 'confeti'], ['galaxia', 'confeti', 'dorado']]);
  assert.equal(backById('lince').tier, 2); assert.equal(backById('otro'), null);
  const doc = readFileSync(new URL('../../docs/CLASICOS.md', import.meta.url), 'utf8');
  for (const b of BACKS) assert.ok(doc.includes(`| \`${b.id}\` | ${b.name} |`) && (b.achievement === null || doc.includes(`| \`${b.achievement}\` |`)), b.id);
});

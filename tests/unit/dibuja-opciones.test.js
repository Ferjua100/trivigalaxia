// Dibuja y adivina: opciones, equipos, camino y mesas de una clase (shared/clasicos/dibuja/opciones.js).
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, it } from 'node:test';
import { createRng } from '../../server/lib/rng.js';
import * as O from '../../shared/clasicos/dibuja/opciones.js';

const base = O.defaultConfig(), set = (patch) => O.mergeConfig(base, patch);

describe('el camino', () => {
  it('salida, meta y una de cada tres, «¡Todos a la vez!»; en las demás se van turnando los tipos', () => {
    for (const length of Object.keys(O.LENGTHS)) for (const teams of [2, 3, 4]) {
      const len = O.lenOf({ length }, teams), way = O.path({ len, types: O.TYPE_IDS, together: 'some' });
      assert.equal(len % 3, 0); assert.equal(way.length, len + 1);
      way.forEach(({ all, type }, at) => { assert.equal(all, at % 3 === 0); assert.equal(type === null, at % 3 === 0); });
      const kinds = way.filter((x) => x.type).map((x) => x.type), count = O.TYPE_IDS.map((id) => kinds.filter((x) => x === id).length);
      assert.ok(Math.max(...count) - Math.min(...count) <= 1, 'salen todos por igual');
      for (let i = 1; i < kinds.length; i++) assert.notEqual(kinds[i], kinds[i - 1]);
    }
  });
  it('siempre a la vez; con un solo tema, todas son de ese tema', () => {
    assert.ok(O.path({ len: 12, types: O.TYPE_IDS, together: 'always' }).every((x) => x.all));
    assert.ok(O.path({ len: 12, types: ['lista'], together: 'some' }).every((x) => x.type === 'lista'));
  });
  it('más equipos, menos casillas: así dura parecido', () => {
    for (const { squares } of Object.values(O.LENGTHS)) assert.ok(squares[2] >= squares[3] && squares[3] >= squares[4]);
  });
});

describe('la configuración', () => {
  it('de salida es la de siempre: por equipos, un minuto, y ayudas solo para 1.º y 2.º', () => {
    assert.deepEqual([base.mode, base.pace, base.help, base.together, base.words], ['teams', 'normal', 'auto', 'some', 'fun']);
    assert.equal(O.timesOf(base).draw, 60_000);
    assert.deepEqual([1, 2, 3, 6, null].map((grade) => O.helped(base, grade)), [true, true, false, false, false]);
    assert.deepEqual([1, 2, 3, null].map((grade) => O.howFor(base, grade)), ['tiles', 'tiles', 'write', 'write']);
    assert.equal(O.howFor(base, 5, 'tiles'), 'tiles'); assert.equal(O.howFor({ ...base, help: 'off' }, 1), 'write'); assert.equal(O.howFor({ ...base, help: 'on' }, 5), 'write');
  });
  it('un parche vale entero o no vale', () => {
    assert.equal(set({ mode: 'all', pace: 'calm' }).config.mode, 'all');
    for (const [key, value] of Object.entries({ mode: 'solo', teams: 5, length: 'x', together: 1, help: null, pace: '', words: 'x', topics: ['a', 'a'], grade: 7, english: 'fr', list: -1, minutes: 7, watch: 'no' })) {
      const { config, problem } = set({ pace: 'calm', [key]: value });
      assert.equal(config, base, key); assert.equal(problem.field, key); assert.ok(problem.message);
    }
    for (const bad of [null, [], 'x', 3]) assert.equal(O.mergeConfig(base, bad).problem.field, 'config');
    assert.equal(set({ topics: Array.from({ length: 7 }, (_, i) => `t${i}`), words: 'class' }).problem.field, 'topics');
    assert.equal(set({ topics: ['__proto__'] }).problem.field, 'topics'); assert.equal(set({ mode: 'constructor' }).problem.field, 'mode');
  });
  it('no se queda con la lista que le dan, y las palabras de siempre no llevan temas', () => {
    const topics = ['agua'], { config } = set({ words: 'class', topics, list: 3 });
    topics.push('otro'); assert.deepEqual(config.topics, ['agua']); assert.equal(config.list, 3); assert.equal(O.variantOf(config), 'class');
    const back = O.mergeConfig(config, { words: 'fun' }).config; assert.deepEqual([back.topics, back.list, O.variantOf(back)], [[], null, 'classic']);
  });
});

describe('cuántas personas', () => {
  it('2, a dúo; 3, todos contra todos; 4 o más, por equipos', () => {
    assert.deepEqual([2, 3, 4, 12].map(O.modeFor), ['duo', 'all', 'teams', 'teams']);
    for (let n = 2; n <= 12; n++) { const config = { ...base, mode: O.modeFor(n) }; assert.equal(O.fits(config, n), null, `${n}`); }
  });
  it('si no va, dice por qué y propone algo que sí va', () => {
    assert.equal(O.fits(base, 1).patch, null);
    for (const mode of Object.keys(O.MODES)) for (const teams of ['auto', 2, 3, 4]) for (let n = 2; n <= 12; n++) {
      const config = { ...base, mode, teams }, no = O.fits(config, n);
      if (no) { assert.ok(no.message && no.button); assert.equal(O.fits(O.mergeConfig(config, no.patch).config, n), null, `${mode} ${teams} ${n}`); }
    }
  });
  it('equipos parejos: nunca una persona sola, y como mucho una de diferencia', () => {
    const rnd = createRng('equipos');
    for (let n = 4; n <= 12; n++) for (const teams of ['auto', 2, 3, 4]) {
      const count = O.teamsFor({ teams }, n), seats = Array.from({ length: n }, () => ({ base: 1 + Math.floor(rnd() * 6), team: rnd() < 0.4 ? Math.floor(rnd() * 4) : null })), list = O.split(seats, count, rnd), sizes = list.map((x) => x.length);
      assert.equal(list.length, count); assert.ok(Math.min(...sizes) >= 2 && Math.max(...sizes) - Math.min(...sizes) <= 1, sizes.join('+'));
      assert.deepEqual(list.flat().sort((a, b) => a - b), seats.map((_, i) => i));
    }
  });
  it('respeta lo que se ha elegido si queda parejo, y si no, mueve a quien menos le importa', () => {
    const rnd = createRng('elegir'), pick = (...teams) => O.split(teams.map((team) => ({ base: 3, team })), 2, rnd);
    for (let k = 0; k < 20; k++) {
      const [a, b] = pick(0, 1, 0, 1); assert.deepEqual([a.sort(), b.sort()], [[0, 2], [1, 3]]);
      const [c] = pick(0, 0, 0, null); assert.equal(c.length, 2); assert.ok(c.every((i) => i < 3), 'los tres querían el mismo');
      const [d] = pick(0, 0, null, null); assert.deepEqual(d.sort(), [0, 1]);
    }
  });
  it('a suertes sale de todo, y los cursos quedan repartidos', () => {
    const rnd = createRng('suertes'), seen = new Set(), gaps = [];
    for (let k = 0; k < 200; k++) { const seats = [6, 6, 1, 1].map((grade) => ({ base: grade })), teams = O.split(seats, 2, rnd); seen.add(teams.map((x) => [...x].sort().join('')).sort().join('|')); gaps.push(Math.abs(teams[0].reduce((n, i) => n + seats[i].base, 0) - teams[1].reduce((n, i) => n + seats[i].base, 0))); }
    assert.deepEqual([...seen].sort(), ['02|13', '03|12']); assert.ok(gaps.every((x) => x === 0));
  });
});

describe('una clase en mesas', () => {
  it('de cuatro en cuatro y alguna de cinco: nadie se queda fuera ni solo', () => {
    assert.deepEqual(O.tablesFor(25), [5, 4, 4, 4, 4, 4]); assert.deepEqual(O.tablesFor(24), [4, 4, 4, 4, 4, 4]); assert.deepEqual(O.tablesFor(11), [6, 5]); assert.deepEqual(O.tablesFor(3), [3]); assert.deepEqual(O.tablesFor(0), []);
    for (let n = 4; n <= 60; n++) { const list = O.tablesFor(n); assert.equal(list.reduce((a, b) => a + b, 0), n); assert.ok(list.every((x) => x >= 4 && x <= (n < 12 ? 7 : 5)), `${n}: ${list}`); for (const x of list) assert.equal(O.fits(base, x), null); }
  });
});

describe('los textos', () => {
  const all = []; const walk = (o) => { for (const v of Object.values(o)) if (typeof v === 'string') all.push(v); else if (v && typeof v === 'object') walk(v); };
  for (const table of [O.MODES, O.TEAMS, O.TYPES, O.HELPS, O.PACES, O.WORDS, O.ENGLISH, O.TOGETHER, O.ENDS, O.MOMENTS]) walk(table);
  it('cortos, y sin dar por hecho niño o niña', () => { for (const text of all) { assert.ok(text.length <= 80, text); assert.ok(!/\b(solo contra|jugador(es)?|niños?|amigos|contento|listo)\b/i.test(text), text); } });
  it('la espera se lee en pocas líneas, y solo dice lo que cambia', () => {
    assert.deepEqual(O.describe(base, 4).map((x) => x.text), ['2 equipos', 'Normal, unos 10 min', 'Palabras de siempre']);
    assert.deepEqual(O.describe({ ...base, mode: 'duo', pace: 'calm' }, 2).map((x) => x.id), ['mode', 'length', 'words', 'pace']);
    assert.equal(O.advice(base, 8), null); assert.equal(O.advice(base, 10).patch.together, 'always'); assert.equal(O.advice({ ...base, together: 'always' }, 10), null);
  });
  it('la última vuelta llega bastante después de lo que suele durar, y si se pone hora, a esa hora', () => {
    for (const pace of ['normal', 'calm']) for (const length of Object.keys(O.LENGTHS)) for (const mode of ['teams', 'all']) for (let n = O.MODES[mode].min; n <= O.MODES[mode].max; n++) {
      const config = { ...base, mode, length, pace }, end = O.endOf(config) / 60_000; assert.ok(end >= O.minutesOf(config, n) * 1.25, `${mode} ${length} ${n}: ${end}`);
    }
    assert.equal(O.endOf({ ...base, minutes: 5 }), 5 * 60_000); assert.equal(O.endOf({ ...base, mode: 'duo' }), null);
  });
  it('dura menos si el profe pone hora', () => { assert.ok(O.minutesOf({ ...base, minutes: 5 }, 4) < O.minutesOf(base, 4)); for (const mode of Object.keys(O.MODES)) for (let n = 2; n <= 12; n++) assert.ok(O.minutesOf({ ...base, mode }, n) > 0); });
  it('el nombre es el nuestro: el comercial no está en ningún archivo de este juego', () => {
    const dir = new URL('../../shared/clasicos/dibuja/', import.meta.url), other = new RegExp(['pic', 'tionary'].join(''), 'i');
    for (const file of readdirSync(dir)) assert.ok(!other.test(readFileSync(new URL(file, dir), 'utf8')), file);
    assert.equal(O.GAME.name, 'Dibuja y adivina');
  });
});

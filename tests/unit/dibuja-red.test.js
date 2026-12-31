// «Dibuja y adivina»: la tinta por la red (public/js/views/dibuja/red.js) contra lo que guarda el servidor (laminas.js), con una red de mentira: retraso, cortes a mitad, mensajes
// que no llegan, el profe que borra y un servidor que se reinicia. Pase lo que pase, al final todo el mundo tiene el mismo dibujo.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { createRng } from '../../server/lib/rng.js';
import { drawsOn, newInk, read, sees, take, wipe } from '../../shared/clasicos/dibuja/laminas.js';
import { WIRE, add, createWriter, cut, drawingFrom, newDrawing } from '../../shared/clasicos/dibuja/tinta.js';

registerHooks({ resolve: (name, context, next) => next(name.startsWith('/shared/') ? new URL(`../..${name}`, import.meta.url).href : name, context) });
const { createRed } = await import('../../public/js/views/dibuja/red.js');

const LAG = 75;
/** Un servidor con una mesa, y la gente que se conecta. Hace lo de tables-lib/ink.js, sin sockets. */
function world(rnd = Math.random) {
  const s = { n: 4, phase: 'draw', all: false, drawers: [0], teams: [], log: [], aside: [], end: null }, people = [];
  const w = {
    s, ink: newInk('g'), people, paused: false, sent: 0, most: 0,
    show(id, part, except) { for (const p of people) if (p !== except && p.bound && sees(s, id, p.seat)) p.hear({ t: WIRE.put, sheet: id, ...(part.v && { v: part.v }), at: part.at, d: part.d }); },
    get(from, { sheet, v, have }) { from.hear(sees(s, sheet, from.seat) ? { t: WIRE.put, sheet, ...read(w.ink, sheet, { v, have }) } : { t: WIRE.put, sheet, none: true }); },
    put(from, { sheet, v, at, d }) {
      const say = (rest) => from.hear({ t: WIRE.got, sheet, ...(v && { v }), ...rest });
      if (drawsOn(s, from.seat) !== sheet) return say({ no: 'late' });
      if (w.paused) return say({ no: 'wait' });
      const got = take(w.ink, s, sheet, { v, at, d }, Date.now());
      say(got.no ? got : { at: got.at + got.d.length });
      if (got.d) w.show(sheet, { v, ...got }, from);
      return undefined;
    },
    wipe(id) { w.show(id, wipe(w.ink, id, Date.now())); },
    join(seat, { lose = 0, lag = LAG } = {}) {
      const on = new Map(), status = new Set(), fire = (set, ...args) => { for (const fn of [...(set ?? [])]) fn(...args); };
      const p = {
        seat, bound: true, line: 1, sent: [], heard: [],
        /** Lo que le llega. Lo que estuviera de camino al cortarse, no. */
        hear(msg) { const { line } = p, text = JSON.stringify(msg); setTimeout(() => { if (line !== p.line) return; const m = JSON.parse(text); p.heard.push(m); fire(on.get(m.t), m); }, lag); },
        cut() { p.line += 1; p.bound = p.ws.connected = false; fire(status, 'reconnecting'); },
        back() { p.line += 1; p.ws.connected = true; fire(status, 'open'); const { line } = p; setTimeout(() => { if (line !== p.line) return; p.bound = true; p.hear({ t: 'tb_room' }); }, lag); },
        ws: {
          connected: true,
          send(type, data) {
            if (!p.ws.connected) return false;
            const { line } = p, msg = JSON.parse(JSON.stringify({ t: type, ...data }));
            p.sent.push(msg); w.sent += 1;
            if (rnd() >= lose) setTimeout(() => { if (line === p.line && p.bound) (type === WIRE.put ? w.put : w.get)(p, msg); }, lag);
            return true;
          },
          on(type, fn) { if (!on.has(type)) on.set(type, new Set()); on.get(type).add(fn); return () => on.get(type).delete(fn); },
          onStatus(fn) { status.add(fn); return () => status.delete(fn); },
        },
      };
      p.red = createRed(p.ws);
      people.push(p);
      return p;
    },
  };
  return w;
}
/** Un lienzo sin pantalla: escribe y suelta un lote cada 125 ms, como el de verdad. */
function hand(p, id, log = '') {
  const writer = createWriter(), lienzo = { drawing: drawingFrom(log), loads: [], load(text) { lienzo.loads.push(text); lienzo.drawing = drawingFrom(text); out = ''; if (lienzo.drawing.pen.open) write(writer.lift()); } };
  let out = '';
  const write = (d) => { assert.equal(add(lienzo.drawing, d).error, undefined); out += d; }, pen = p.red.draw(id, lienzo);
  const flush = () => { if (out) { pen.send(out, lienzo.drawing.log.length - out.length); out = ''; } };
  return { lienzo, pen, writer, write, flush };
}
/** Una lámina sin pantalla. */
function eyes(p, id, log = '') {
  const lamina = { drawing: drawingFrom(log), loads: 0, holes: 0, get have() { return lamina.drawing.log.length; }, load(text) { lamina.loads += 1; lamina.drawing = drawingFrom(text); }, feed(at, d) { const { have } = lamina; if (at > have) { lamina.holes += 1; return false; } return at + d.length <= have || !add(lamina.drawing, d.slice(have - at)).error; } };
  return { lamina, stop: p.red.watch(id, lamina) };
}
/** Una mano que garabatea `ms` milisegundos, con lo que pase en `at(t)`. */
function scribble(h, rnd, ms, at = () => {}) {
  let x = 400, y = 300;
  for (let t = 0; t < ms; t += 25) {
    if (!h.lienzo.drawing.pen.open) h.write(h.writer.begin(Math.floor(rnd() * 11), 1, x = rnd() * 800, y = rnd() * 600)); else if (rnd() < 0.05) { h.write(h.writer.lift()); if (rnd() < 0.2) h.write(h.writer.undo()); } else { x += (rnd() - 0.5) * 60; y += (rnd() - 0.5) * 60; const d = h.writer.point(x, y); if (d) h.write(d); }
    if (t % 125 === 0) h.flush();
    at(t);
    mock.timers.tick(25);
  }
  if (h.lienzo.drawing.pen.open) h.write(h.writer.lift());
  h.flush();
}
const clock = (t) => { mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1_800_000_000_000 }); t.after(() => mock.timers.reset()); };
const wait = (ms) => { for (let t = 0; t < ms; t += 25) mock.timers.tick(25); };

test('con la red bien, cada letra viaja una vez y todo el mundo ve lo mismo', (t) => {
  clock(t);
  const rnd = createRng('bien'), w = world(rnd), a = w.join(0), others = [1, 2, 3, null].map((seat) => eyes(w.join(seat), '4.0')), h = hand(a, '4.0');
  wait(400);
  scribble(h, rnd, 20_000); wait(1000);
  const { log } = h.lienzo.drawing;
  assert.equal(w.ink.sheets['4.0'].log, log);
  for (const { lamina } of others) { assert.deepEqual(lamina.drawing, h.lienzo.drawing); assert.equal(lamina.holes, 0); assert.equal(lamina.loads, 0); }
  const puts = a.sent.filter((m) => m.t === WIRE.put);
  assert.equal(puts.reduce((n, m) => n + m.d.length, 0), log.length, 'ni una letra repetida');
  assert.ok(puts.length <= 20_000 / 125 + 2, `${puts.length} mensajes`);
});

test('el papel en blanco no manda nada, y quien entra tarde lo recibe todo', (t) => {
  clock(t);
  const rnd = createRng('tarde'), w = world(rnd), a = w.join(0), h = hand(a, '4.0');
  wait(3000);
  assert.deepEqual(a.sent.map((m) => m.t), [WIRE.get], 'una pregunta al empezar, y ya');
  let late = null;
  scribble(h, rnd, 8000, (ms) => { if (ms === 4000) late = eyes(w.join(2), '4.0'); });
  wait(600);
  assert.deepEqual(late.lamina.drawing, h.lienzo.drawing);
  const gone = eyes(w.join(3), '3.0');
  wait(6000);
  assert.equal(w.people.at(-1).sent.length, 1, 'una que no puede ver no se pide otra vez');
  gone.stop();
});

test('se corta internet a quien dibuja: sigue dibujando, y al volver sale todo junto', (t) => {
  clock(t);
  const rnd = createRng('corte'), w = world(rnd), a = w.join(0), b = eyes(w.join(1), '4.0'), h = hand(a, '4.0');
  let before = 0;
  wait(300);
  scribble(h, rnd, 16_000, (ms) => { if (ms === 3000) a.cut(); if (ms === 9000) { before = a.sent.length; a.back(); } });
  wait(1500);
  assert.deepEqual(b.lamina.drawing, h.lienzo.drawing);
  assert.equal(h.lienzo.loads.length, 0, 'lo suyo no se toca');
  assert.ok(a.sent[before].d.length > 300, 'los seis segundos, en un mensaje');
});

test('se corta a quien mira: pide lo que le falta, y solo eso', (t) => {
  clock(t);
  const rnd = createRng('mira'), w = world(rnd), a = w.join(0), p = w.join(1), b = eyes(p, '4.0'), h = hand(a, '4.0');
  let have = 0;
  wait(300);
  scribble(h, rnd, 12_000, (ms) => { if (ms === 3000) p.cut(); if (ms === 8000) { have = b.lamina.have; p.back(); } });
  wait(600);
  assert.deepEqual(b.lamina.drawing, h.lienzo.drawing);
  assert.ok(have > 50); assert.equal(b.lamina.loads, 0);
  assert.equal(p.sent.at(-1).have, have);
});

test('se pierden mensajes sin que se corte nada (la pasarela los rechaza): se nota y se arregla', (t) => {
  clock(t);
  for (const seed of ['p1', 'p2', 'p3', 'p4', 'p5', 'p6']) {
    const rnd = createRng(seed), w = world(rnd), a = w.join(0, { lose: 0.3 }), b = eyes(w.join(1, { lose: 0.3 }), '4.0'), h = hand(a, '4.0');
    wait(500);
    scribble(h, rnd, 6000); wait(40_000);                // se pierde uno de cada tres; alguno, cinco veces seguidas
    assert.equal(w.ink.sheets['4.0']?.log, h.lienzo.drawing.log, seed);
    assert.deepEqual(b.lamina.drawing, h.lienzo.drawing);
  }
});

test('con la red muy lenta no se amontonan mensajes: se juntan letras', (t) => {
  clock(t);
  const rnd = createRng('lenta'), w = world(rnd), a = w.join(0, { lag: 1500 }), b = eyes(w.join(1), '4.0'), h = hand(a, '4.0');
  wait(3500);
  const from = a.sent.length;
  scribble(h, rnd, 15_000); wait(8000);
  assert.deepEqual(b.lamina.drawing, h.lienzo.drawing);
  assert.ok(a.sent.length - from <= 40, `${a.sent.length - from} mensajes en 15 s`);
});

test('recarga la página a mitad: recupera su dibujo y sigue', (t) => {
  clock(t);
  const rnd = createRng('recarga'), w = world(rnd), a = w.join(0), b = eyes(w.join(1), '4.0'), h = hand(a, '4.0');
  wait(300);
  scribble(h, rnd, 4000);
  h.write(h.writer.begin(3, 1, 10, 10) + h.writer.point(20, 20)); h.flush(); wait(300);
  h.pen.stop(); a.red.destroy(); a.cut();
  const again = w.join(0), h2 = hand(again, '4.0');
  wait(400);
  assert.equal(h2.lienzo.drawing.log, `${h.lienzo.drawing.log}.`, 'el trazo que estaba a medias se queda como iba');
  scribble(h2, rnd, 3000); wait(500);
  assert.deepEqual(b.lamina.drawing, h2.lienzo.drawing);
});

test('el profe borra la lámina mientras se dibuja: en blanco para todo el mundo, y se puede seguir', (t) => {
  clock(t);
  const rnd = createRng('borra'), w = world(rnd), a = w.join(0), b = eyes(w.join(1), '4.0'), h = hand(a, '4.0');
  let old = '';
  wait(300);
  scribble(h, rnd, 9000, (ms) => { if (ms === 5000) { old = w.ink.sheets['4.0'].log; w.wipe('4.0'); } if (ms === 5000 + 2 * LAG) assert.ok(b.lamina.have < 60, 'ya no se ve'); });
  wait(3000);
  assert.deepEqual(h.lienzo.loads[0], '');
  assert.equal(w.ink.sheets['4.0'].v, 1);
  assert.ok(!w.ink.sheets['4.0'].log.startsWith(old.slice(0, 40)));
  assert.deepEqual(b.lamina.drawing, h.lienzo.drawing);
  assert.equal(w.ink.sheets['4.0'].log, h.lienzo.drawing.log);
});

test('el servidor se reinicia a mitad: vuelve con lo guardado, espera a que siga la partida y no falta nada', (t) => {
  clock(t);
  const rnd = createRng('reinicio'), w = world(rnd), a = w.join(0), p = w.join(1), b = eyes(p, '4.0'), h = hand(a, '4.0');
  wait(300);
  scribble(h, rnd, 14_000, (ms) => {
    if (ms === 4000) { w.ink = JSON.parse(JSON.stringify(w.ink)); w.paused = true; a.cut(); p.cut(); }
    if (ms === 6000) a.back();
    if (ms === 7000) p.back();
    if (ms === 8000) w.paused = false;
  });
  wait(3000);
  assert.deepEqual(b.lamina.drawing, h.lienzo.drawing);
  assert.equal(h.lienzo.loads.length, 0);
});

test('se acaba el minuto: lo que llegue tarde no entra, y no se insiste', (t) => {
  clock(t);
  const rnd = createRng('fin'), w = world(rnd), a = w.join(0), b = eyes(w.join(1), '4.0'), h = hand(a, '4.0');
  wait(300);
  scribble(h, rnd, 3000);
  w.s.phase = 'show';
  const { log } = w.ink.sheets['4.0'];
  scribble(h, rnd, 2000); wait(5000);
  assert.equal(w.ink.sheets['4.0'].log, log);
  assert.equal(b.lamina.drawing.log, log);
  const { length } = a.sent;
  scribble(h, rnd, 2000); wait(5000);
  assert.equal(a.sent.length, length);
});

test('la galería: de una en una, y sin quedarse esperando si alguna no llega', async (t) => {
  clock(t);
  const w = world(() => 1), rnd = createRng('galeria'), ids = [];
  for (let n = 1; n <= 5; n += 1) { const writer = createWriter(); Object.assign(w.s, { n, drawers: [n % 2] }); take(w.ink, w.s, `${n}.${n % 2}`, { at: 0, d: writer.begin(n, 1, rnd() * 800, 50) + writer.lift() }, Date.now()); w.s.log.push({ n, drawers: [n % 2] }); ids.push(`${n}.${n % 2}`); }
  Object.assign(w.s, { phase: 'end', end: { winners: [] } });
  const p = w.join(2), all = Promise.all([...ids, '9.9'].map((id) => p.red.fetch(id)));
  wait(100); assert.equal(p.sent.length, 1);
  wait(2000);
  assert.deepEqual(await all, [...ids.map((id) => w.ink.sheets[id].log), null]);
  const deaf = w.join(3);
  deaf.bound = false;
  const never = deaf.red.fetch(ids[0]);
  wait(12_000);
  assert.equal(await never, null);
  const pending = deaf.red.fetch(ids[1]);
  deaf.red.destroy();
  assert.equal(await pending, null);
});

test('un registro largo cabe en lotes, y un lote nunca parte nada', () => {
  const rnd = createRng('lotes'), writer = createWriter(), d = newDrawing();
  add(d, writer.begin(0, 0, 0, 0));
  for (let k = 0; k < 2900; k += 1) add(d, writer.point(rnd() * 800, rnd() * 600));
  let i = 0, parts = 0;
  while (i < d.log.length) { const j = cut(d.log, i); assert.ok(j > i); i = j; parts += 1; }
  assert.ok(parts >= 2);
});

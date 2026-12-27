// «Dibuja y adivina»: la tinta (shared/clasicos/dibuja/tinta.js). Que un dibujo salga entero de sus letras, que se pueda partir por donde sea y que lo raro se rechace sin romper nada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../server/lib/rng.js';
import {
  COLORS, EDGE, ERASER, LIMITS, PAPER, RUBBERS, SHEET, SIZES, add, check, createWriter, cut, drawingFrom, isBlank, newDrawing, newPen, paperOf, startOf, tidy, widthOf,
} from '../../shared/clasicos/dibuja/tinta.js';

const int = (rnd, a, b) => a + Math.floor(rnd() * (b - a + 1));
/** Un dibujo al azar, como lo escribiría una mano: devuelve sus lotes y lo que tiene que salir al leerlos. */
function scribble(rnd, orders = 30) {
  const w = createWriter(), batches = [], ops = [];
  const place = () => [int(rnd, -EDGE - 40, SHEET.w + EDGE + 40), int(rnd, -EDGE - 40, SHEET.h + EDGE + 40)], held = ([x, y]) => [Math.max(-EDGE, Math.min(SHEET.w + EDGE, x)), Math.max(-EDGE, Math.min(SHEET.h + EDGE, y))];
  for (let k = 0; k < orders; k += 1) {
    const kind = rnd();
    if (kind < 0.6) {
      const c = rnd() < 0.2 ? ERASER : int(rnd, 0, COLORS.length - 1), g = int(rnd, 0, 2), [x, y] = held(place()), op = { k: 'stroke', c, g, pts: [x, y], done: true };
      batches.push(w.begin(c, g, x, y));
      for (let n = int(rnd, 0, 40), px = x, py = y; n > 0; n -= 1) {
        [px, py] = held(rnd() < 0.1 ? place() : [px + int(rnd, -31, 31), py + int(rnd, -31, 31)]);
        const d = w.point(px, py), last = op.pts.slice(-2);
        assert.equal(d === '', px === last[0] && py === last[1], 'solo se calla lo que no se mueve');
        if (d) { op.pts.push(px, py); batches.push(d); }
      }
      batches.push(w.lift());
      ops.push(op);
    } else if (kind < 0.7) { const [c, x, y] = [int(rnd, 0, 11), int(rnd, 0, 799), int(rnd, 0, 599)]; batches.push(w.fill(c, x, y)); ops.push({ k: 'fill', c, x, y }); } else if (kind < 0.78) { const c = int(rnd, 0, 11); batches.push(w.paper(c)); ops.push({ k: 'paper', c }); } else if (kind < 0.84) { batches.push(w.clear()); ops.push({ k: 'clear' }); } else if (ops.length) { batches.push(w.undo()); ops.pop(); }
  }
  return { batches, ops, log: batches.join('') };
}
const plain = (ops) => JSON.parse(JSON.stringify(ops));

test('lo que se escribe es lo que se lee, llegue como llegue', () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    const rnd = createRng(`tinta-${seed}`), { batches, ops, log } = scribble(rnd), one = newDrawing(), other = newDrawing();
    for (const d of batches) assert.equal(add(one, d).error, undefined);
    assert.deepEqual(plain(one.ops), ops);
    for (let i = 0; i < log.length;) { const j = cut(log, i, int(rnd, 7, 90)); assert.ok(j > i); assert.equal(add(other, log.slice(i, j)).error, undefined, 'partido por donde dice cut(), siempre vale'); i = j; }
    assert.deepEqual(other, one);
    assert.deepEqual(drawingFrom(log), one, 'entero de una vez, igual');
    assert.deepEqual(drawingFrom(JSON.parse(JSON.stringify(log))).pen, one.pen);
  }
});

test('las letras de un registro no hay que escaparlas en un JSON, y un punto cercano son dos', () => {
  const { log } = scribble(createRng('json'), 200);
  assert.equal(JSON.stringify(log).length, log.length + 2);
  const w = createWriter();
  assert.equal(w.begin(3, 1, 400, 300).length, 7);
  assert.equal(w.point(431, 269).length, 2);
  assert.equal(w.point(463, 269).length, 5, 'más de 31 de golpe');
  assert.equal(w.point(463.4, 268.6), '', 'no se ha movido ni una medida');
});

test('deshacer: un trazo entero, uno a medias, un relleno, el papel y también la hoja nueva', () => {
  const w = createWriter(), d = newDrawing(), put = (s) => add(d, s);
  put(w.begin(0, 0, 10, 10) + w.point(20, 20) + w.lift() + w.paper(7) + w.fill(4, 5, 5));
  assert.equal(paperOf(d.ops), COLORS[7].hex);
  assert.deepEqual(put(w.undo()), { kept: 2 });
  assert.deepEqual(put(w.undo()), { kept: 1 });
  assert.equal(paperOf(d.ops), PAPER);
  put(w.begin(1, 1, 50, 50) + w.point(60, 60));
  assert.ok(d.pen.open);
  assert.deepEqual(put(w.undo()), { kept: 1 }, 'a medias, el trazo desaparece');
  assert.equal(d.pen.open, false);
  put(w.clear());
  assert.ok(isBlank(d.ops)); assert.equal(startOf(d.ops), 2);
  put(w.undo());
  assert.ok(!isBlank(d.ops), '¿sin querer? vuelve todo');
  put(w.undo());
  assert.equal(put(w.undo()).error, 'order', 'ya no hay nada que deshacer');
  assert.deepEqual(d.ops, []);
  assert.deepEqual(add(d, w.begin(2, 0, 1, 1) + w.lift() + w.undo() + w.undo()), { error: 'order', upTo: 9 }, 'y dice hasta dónde sí');
});

test('la hoja solo está vacía si no hay nada pintado', () => {
  const w = createWriter(), from = (s) => isBlank(drawingFrom(s).ops);
  assert.ok(from('')); assert.ok(from(w.paper(3)), 'un papel de color sin nada encima');
  assert.ok(!from(w.begin(0, 0, 5, 5)), 'un punto ya es algo');
  assert.ok(!from(w.fill(0, 5, 5))); assert.ok(from(w.fill(0, 5, 5) + w.clear() + w.paper(1)));
});

test('grosores: cada útil el suyo', () => {
  assert.deepEqual([0, 1, 2].map((g) => widthOf({ c: 5, g })), [...SIZES]);
  assert.deepEqual([0, 1, 2].map((g) => widthOf({ c: ERASER, g })), [...RUBBERS]);
});

test('los colores no se cambian de sitio: los dibujos llevan su número', () => {
  assert.deepEqual(COLORS.slice(0, 12).map((c) => c.id), ['negro', 'gris', 'marron', 'rojo', 'naranja', 'amarillo', 'verde', 'celeste', 'azul', 'morado', 'rosa', 'blanco']);
  assert.equal(new Set(COLORS.map((c) => c.hex)).size, COLORS.length);
  for (const { name, hex } of COLORS) { assert.match(hex, /^#[0-9A-F]{6}$/); assert.ok(name); }
});

test('lo que no vale se rechaza entero, y el dibujo se queda como estaba', () => {
  const w = createWriter(), good = w.begin(3, 1, 100, 100) + w.point(110, 105) + w.lift(), open = w.begin(3, 1, 100, 100);
  const bad = {
    'no es un texto': [undefined, null, 7, {}, [], ['.'], true, Symbol('x')], vacío: [''], 'más largo que un lote': ['.'.repeat(LIMITS.batch + 1)],
    'letras que no son': ['ñ', ' ', '"', '\u0000', '😀', '~', '%', '~AB', `${open.slice(0, -1)}é`], 'un punto sin apoyar el lápiz': ['hh', 'AKKKK', '.'],
    'un color que no existe': [`~${'M'}BGQGQ`, '*MGQGQ', '=M'], 'un grosor que no existe': ['~ADGQGQ'], 'fuera de la hoja': ['~AA__GQ', '*AAAAA', '*A__GQ', '=_'],
    'partido a mitad de un punto': [open + 'h', open + 'AKK', '~AB', '*AGQ', '='], 'otra cosa sin levantar': [open + w.fill(1, 5, 5), open + open, open + w.clear(), open + w.paper(1)],
  };
  for (const [why, list] of Object.entries(bad)) {
    for (const d of list) {
      const drawing = drawingFrom(good), before = JSON.stringify(drawing);
      assert.ok(add(drawing, d).error, `${why}: ${String(d).slice(0, 20)}`);
      assert.ok(check(drawing.pen, d).error);
      if (d && typeof d === 'string') assert.ok(add(drawing, good + d).error, `${why}, detrás de algo bueno`);
      assert.equal(JSON.stringify(drawing), before);
    }
  }
  for (const junk of ['basura', '%', '~AB', `${open}%`, '<<']) assert.deepEqual(drawingFrom(good + junk).ops[0], junk === '<<' ? undefined : drawingFrom(good).ops[0], 'de un registro estropeado sale lo que se pueda leer');
  assert.deepEqual(drawingFrom('%%%').ops, []);
});

test('basura al azar: ni rompe nada ni se pasa de los topes', () => {
  const signs = '~~.*=<!<ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', rnd = createRng('basura');
  let good = 0;
  for (let k = 0; k < 6000; k += 1) {
    const text = Array.from({ length: int(rnd, 1, 40) }, () => (rnd() < 0.02 ? String.fromCharCode(int(rnd, 0, 0xffff)) : signs[int(rnd, 0, signs.length - 1)])).join('');
    const drawing = drawingFrom(rnd() < 0.5 ? '' : '~ABGQGQ'), before = JSON.stringify(drawing), seen = check(drawing.pen, text), got = add(drawing, text);
    assert.equal(got.error, seen.error);
    if (got.error) { assert.equal(JSON.stringify(drawing), before); continue; }
    good += 1;
    assert.deepEqual(drawing.pen, seen.pen);
    assert.deepEqual(drawingFrom(drawing.log), drawing);
    for (const op of drawing.ops) if (op.k === 'stroke') for (let i = 0; i < op.pts.length; i += 2) assert.ok(op.pts[i] >= -EDGE && op.pts[i] <= SHEET.w + EDGE && op.pts[i + 1] >= -EDGE && op.pts[i + 1] <= SHEET.h + EDGE);
  }
  assert.ok(good > 50, `alguna tiene que valer: ${good}`);
});

test('los topes: se llega y no se pasa, y siempre se puede leer lo que hay', () => {
  const until = (piece, limit) => { const d = newDrawing(); let n = 0; while (!add(d, piece).error) { n += 1; assert.ok(n < 60_000); } assert.equal(add(d, piece).error, limit); assert.equal(drawingFrom(d.log).ops.length, d.ops.length); return { n, d }; };
  const w = createWriter();
  assert.equal(until(w.fill(1, 5, 5), 'full').n, LIMITS.fills);
  assert.equal(until(w.paper(1), 'full').n, LIMITS.orders);
  assert.equal(until(w.begin(0, 0, 5, 5) + w.undo(), 'full').n, LIMITS.undos);
  const long = newDrawing();
  add(long, w.begin(0, 0, 0, 0));
  for (let k = 1; k < LIMITS.stroke; k += 1) assert.equal(add(long, k % 2 ? 'hg' : 'fg').error, undefined);
  assert.equal(add(long, 'hg').error, 'stroke', 'un trazo que no acaba');
  assert.ok(until(w.begin(0, 0, 5, 5) + 'hgfg'.repeat(700) + w.lift(), 'full').d.log.length <= LIMITS.log);
});

test('quien dibuja sin levantar el lápiz no se entera del tope: el trazo se parte solo', () => {
  const w = createWriter(), d = newDrawing();
  add(d, w.begin(8, 2, 0, 300));
  for (let k = 1; k <= LIMITS.stroke * 2 + 10; k += 1) assert.equal(add(d, w.point(400 + (k % 2) * 9, 300)).error, undefined);
  add(d, w.lift());
  assert.equal(d.ops.length, 3);
  for (const op of d.ops) assert.deepEqual([op.c, op.g, op.done], [8, 2, true]);
  assert.deepEqual(d.ops[1].pts.slice(0, 2), d.ops[0].pts.slice(-2), 'sigue donde iba');
});

test('en limpio: solo lo que se ve, en el mismo orden', () => {
  for (let seed = 1; seed <= 40; seed += 1) {
    const { log } = scribble(createRng(`limpio-${seed}`), 40), { ops } = drawingFrom(log), clean = tidy(ops), again = drawingFrom(clean), seen = (list) => plain(list.slice(startOf(list)).filter((op) => op.k !== 'paper'));
    assert.deepEqual(seen(again.ops), seen(ops));
    assert.equal(paperOf(again.ops), paperOf(ops));
    assert.equal(again.log.length, clean.length, 'se entiende entero');
    assert.doesNotMatch(clean, /[<!]/);
    assert.ok(clean.length <= log.length);
    assert.equal(tidy(again.ops), clean);
  }
  assert.equal(tidy([]), '');
});

test('en limpio, un relleno sigue donde estaba: hasta dónde llega depende del papel que había entonces', () => {
  const w = createWriter(), log = w.paper(3) + w.begin(3, 1, 100, 100) + w.point(700, 100) + w.lift() + w.fill(5, 400, 300) + w.paper(6);
  assert.equal(tidy(drawingFrom(log).ops), log);
  assert.equal(tidy(drawingFrom(w.paper(3) + w.begin(3, 1, 100, 100) + w.lift() + w.paper(6)).ops), w.paper(6) + w.begin(3, 1, 100, 100) + w.lift(), 'sin rellenos, basta el último');
});

test('cut: nunca parte nada, nunca se pasa y avisa si no cabe', () => {
  const { log } = scribble(createRng('corte'), 60);
  for (const max of [7, 8, 11, 64, 1000]) {
    let i = 0, parts = 0;
    while (i < log.length) { const j = cut(log, i, max); assert.ok(j > i && j - i <= max); i = j; parts += 1; }
    assert.ok(parts >= log.length / max);
  }
  assert.equal(cut('~ABGQGQ', 0, 6), 0, 'no cabe ni la primera orden');
  assert.equal(cut('~ABGQGQh', 0), 7, 'lo que está a medias se queda para luego');
  assert.equal(cut('', 0), 0);
  assert.equal(newPen().length, 0);
});

// Las sorpresas sobre el tablero (public/js/art/tablero/sorpresas/), sin navegador: que se puedan cargar, que una escena acabe siempre (sola, cortada,
// parada o si algo falla) y pase por su final una sola vez, y que las piezas quietas se dibujen. El movimiento se mira en /dev/tablero-sorpresas.html.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|js)\//.test(name) ? new URL(`../..${name.startsWith('/js/') ? '/public' : ''}${name}`, import.meta.url).href : name, context) });

// Lo justo de DOM: nodos con hijos y animaciones que acaban a su hora.
class FakeAnimation {
  constructor(ms) { this.playState = 'running'; this.finished = new Promise((ok, no) => { this.ok = ok; this.no = no; }); this.left = ms; this.go(); }
  go() { this.from = Date.now(); this.id = setTimeout(() => { this.playState = 'finished'; this.ok(); }, this.left); }
  pause() { if (this.playState !== 'running') { this.playState = 'paused'; return; } clearTimeout(this.id); this.left -= Date.now() - this.from; this.playState = 'paused'; }
  play() { this.playState = 'running'; this.go(); }
  cancel() { clearTimeout(this.id); if (this.playState !== 'idle') { this.playState = 'idle'; this.no(new Error('AbortError')); } }
}
class FakeNode {
  constructor(tag) { this.tagName = tag; this.attrs = new Map(); this.childNodes = []; this.dataset = {}; this.style = {}; }
  setAttribute(k, v) { this.attrs.set(k, String(v)); }
  getAttribute(k) { return this.attrs.get(k) ?? null; }
  appendChild(c) { this.childNodes.push(c); return c; }
  append(...cs) { cs.forEach((c) => this.appendChild(c)); }
  animate(_, o) { return new FakeAnimation(o.duration ?? 0); }
  get classList() { const list = () => (this.getAttribute('class') ?? '').split(/\s+/).filter(Boolean); return { add: (c) => this.setAttribute('class', [...list(), c].join(' ')), contains: (c) => list().includes(c) }; }
  text() { return this.childNodes.map((c) => (typeof c === 'string' ? c : c.data ?? c.text?.() ?? '')).join(''); }
}
globalThis.document = { createElementNS: (_, tag) => new FakeNode(tag), createElement: (tag) => new FakeNode(tag), createTextNode: (data) => ({ data }), documentElement: new FakeNode('html') };

const { scene, bubble, hopFrames } = await import('../../public/js/art/tablero/sorpresas/escena.js');
const { mountSurprise } = await import('../../public/js/art/tablero/sorpresas/index.js');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('una escena acaba sola, antes de su tiempo, y pasa por el final una vez', async () => {
  const s = scene(); let ends = 0; const seen = [], t0 = Date.now();
  await s.run(400, async () => { seen.push('a'); await s.to(new FakeNode('g'), [], { duration: 30 }); seen.push('b'); }, () => { ends++; });
  assert.deepEqual(seen, ['a', 'b']); assert.equal(ends, 1); assert.ok(Date.now() - t0 < 390); assert.equal(s.busy, false);
});

test('cortada a medias: el final se pone enseguida y lo que faltaba no llega a hacerse', async () => {
  const s = scene(); let ends = 0, late = 0;
  const p = s.run(5000, async () => { s.later(60, () => { late++; }); await s.at(100); late++; }, () => { ends++; });
  s.finish(); s.finish();
  await p; await wait(130);
  assert.equal(ends, 1); assert.equal(late, 0);
});

test('si la pantalla va lenta y se pasa del tiempo, o si algo falla, también queda el final', async () => {
  const s = scene(); let ends = 0; const t0 = Date.now();
  await s.run(80, () => s.at(4000), () => { ends++; });
  assert.ok(Date.now() - t0 < 400); assert.equal(ends, 1);
  const { error } = console; let said = 0; console.error = () => { said++; };
  try { await s.run(500, async () => { throw new Error('a propósito'); }, () => { ends++; }); } finally { console.error = error; }
  assert.equal(ends, 2); assert.equal(said, 1);
});

test('empezar otra escena corta la de antes', async () => {
  const s = scene(), order = [];
  const one = s.run(5000, () => s.at(4000), () => order.push('final 1'));
  const two = s.run(300, async () => { order.push('empieza 2'); await s.at(10); }, () => order.push('final 2'));
  await Promise.all([one, two]);
  assert.deepEqual(order, ['final 1', 'empieza 2', 'final 2']);
});

test('parada no avanza, ni el reloj ni lo que se mueve, y lo que ya había acabado no vuelve a empezar', async () => {
  const s = scene(); let done = false; const node = new FakeNode('g'); let first;
  const animate = node.animate.bind(node); node.animate = (...a) => (first = animate(...a));
  const p = s.run(300, async () => { await s.to(node, [], { duration: 20 }); await s.at(60); }, () => { done = true; });
  await wait(45); s.pause(true); await wait(400);
  assert.equal(done, false); assert.equal(first.playState, 'finished');
  s.pause(false); await p;
  assert.equal(done, true);
});

test('un salto va de un sitio al otro exactos, y el globo dice su texto, también boca abajo', () => {
  const f = hopFrames({ x: 10, y: 20, sc: 0.5 }, { x: 110, y: 40, sc: 1 }, 60);
  assert.equal(f[0].transform, 'translate(10px, 20px) scale(0.5)'); assert.equal(f.at(-1).transform, 'translate(110px, 40px) scale(1)');
  assert.match(bubble('¡Ya voy!').text(), /¡Ya voy!/); assert.match(bubble('¡Ya voy!', { below: true }).text(), /¡Ya voy!/);
});

test('con la sorpresa apagada hay una pieza que no hace nada, con la misma interfaz', async () => {
  const base = {}, off = await mountSurprise(null, { mechanic: null, base });
  assert.equal(off.spec(), base); assert.equal(off.preview(3), null); assert.equal(off.tell({}), ''); await off.play({ t: 'giro' }, { ms: 5000 });
  for (const f of ['update', 'pause', 'finish', 'destroy']) off[f]();
});

test('las tres piezas se cargan y dan mount() y su hoja de estilos; el tren, además, los dibujos de la palanca', async () => {
  const [ballena, orbita, tren] = await Promise.all(['ballena', 'orbita', 'tren'].map((m) => import(`../../public/js/art/tablero/sorpresas/${m}.js`)));
  for (const m of [ballena, orbita, tren]) { assert.equal(typeof m.mount, 'function'); assert.equal(m.css, '/css/tablero-sorpresas.css'); }
  const said = (side, vertical) => tren.leverEl(side, { vertical }).getAttribute('aria-label');
  assert.equal(said('izquierda'), 'El tren irá por el lazo de la izquierda'); assert.equal(said('derecha'), 'El tren irá por el lazo de la derecha');
  assert.equal(said('izquierda', true), 'El tren irá por el lazo de arriba'); assert.equal(said('derecha', true), 'El tren irá por el lazo de abajo');
});

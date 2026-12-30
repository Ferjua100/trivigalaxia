// Lo que se ve del tren (public/js/art/tablero/sorpresas/tren.js), sin navegador y sobre los mapas de verdad: que lo encendido, los billetes, los caminos, el
// cartel y las frases digan siempre lo mismo que las reglas (shared/tablero/mecanicas.js). Cómo queda se mira en /dev/tablero-sorpresas.html?mapa=juguete.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import * as M from '../../shared/tablero/mecanicas.js';
import * as D from '../../shared/tablero/mapas/datos.js';
import { tripPacks } from '../../shared/tablero/reglas.js';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|js)\//.test(name) ? new URL(`../..${name.startsWith('/js/') ? '/public' : ''}${name}`, import.meta.url).href : name, context) });

// Un DOM de juguete: nodos que se cuelgan y se quitan, y animaciones que acaban a su hora (o nunca, si se cortan).
class FakeNode {
  constructor(tag) { this.tagName = tag; this.attrs = new Map(); this.childNodes = []; this.dataset = {}; this.style = {}; this.parentNode = null; this.offsetWidth = 800; }
  setAttribute(k, v) { this.attrs.set(k, String(v)); }
  removeAttribute(k) { this.attrs.delete(k); }
  getAttribute(k) { return this.attrs.get(k) ?? null; }
  set className(v) { this.setAttribute('class', v); }
  set textContent(v) { this.replaceChildren({ data: String(v) }); }
  appendChild(c) { c.remove?.(); this.childNodes.push(c); if (c instanceof FakeNode) c.parentNode = this; return c; }
  append(...cs) { cs.forEach((c) => this.appendChild(c)); }
  replaceChildren(...cs) { for (const c of this.childNodes) if (c instanceof FakeNode) c.parentNode = null; this.childNodes = []; this.append(...cs); }
  remove() { if (this.parentNode) this.parentNode.childNodes = this.parentNode.childNodes.filter((c) => c !== this); this.parentNode = null; }
  get firstChild() { return this.childNodes[0] ?? null; }
  get lastChild() { return this.childNodes.at(-1) ?? null; }
  get children() { return this.childNodes.filter((c) => c instanceof FakeNode); }
  get outerHTML() { return `<${this.tagName}${[...this.attrs].map(([k, v]) => ` ${k}="${v}"`).join('')}>${this.childNodes.map((c) => c.outerHTML ?? c.data ?? c).join('')}</${this.tagName}>`; }
  get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n === page; }
  animate(_, { duration = 0 }) { let no; const a = { playState: 'running', pause() {}, play() {} }; a.finished = new Promise((ok, fail) => { no = fail; a.id = setTimeout(() => { a.playState = 'finished'; ok(); }, duration); }); a.cancel = () => { clearTimeout(a.id); if (a.playState === 'running') no(new Error('AbortError')); a.playState = 'idle'; }; return a; }
  get classList() { const list = () => (this.getAttribute('class') ?? '').split(/\s+/).filter(Boolean), put = (all) => this.setAttribute('class', [...new Set(all)].join(' ')); return { contains: (c) => list().includes(c), add: (c) => put([...list(), c]), remove: (c) => put(list().filter((x) => x !== c)), toggle: (c, on = !list().includes(c)) => put(on ? [...list(), c] : list().filter((x) => x !== c)) }; }
  text() { return this.childNodes.map((c) => (typeof c === 'string' ? c : c.data ?? c.text())).join(''); }
  all(cls) { return this.childNodes.flatMap((c) => (c instanceof FakeNode ? [...(c.classList.contains(cls) ? [c] : []), ...c.all(cls)] : [])); }
}
const page = new FakeNode('body');
globalThis.document = { createElementNS: (_, tag) => new FakeNode(tag), createElement: (tag) => new FakeNode(tag), createTextNode: (data) => ({ data }), documentElement: new FakeNode('html'), body: new FakeNode('body') };

const T = await import('../../public/js/art/tablero/sorpresas/tren.js');
const { kit } = await import('../../public/js/art/tablero/base.js'), { defs, g } = await import('../../public/js/art/core.js');

const NAMES = ['Naira', 'Leo', 'Sami', 'Vega', 'Noa', 'Hugo'], PACKS = ['historia', 'cuerpo', 'oceanos', 'records', 'deportes', 'geometria'];
const packs = (n) => tripPacks(PACKS.slice(0, n).map((id) => ({ id, name: `Planeta ${id}`, colors: ['#FFD23F', '#E0912F'] })));
const people = (cells, more = {}) => cells.map((cell, i) => ({ name: NAMES[i], avatar: 'zip', color: '#FF5CA8', mark: 0, cell, emblems: [], ...more[i] }));
/** La pieza sobre un tablero de mentira que solo apunta dónde está cada ficha, en una ronda en la que sale el tren. */
function setUp({ planets = 6, vertical = false, cells, lever = 'izquierda', more, ...rest }) {
  const base = D.boardSpec(D.boardLayout({ mapa: 'juguete', planets, vertical }), packs(planets)), players = people(cells, more), stage = new FakeNode('div'), layers = {}, d = defs(), sounds = [];
  for (const id of ['marks', 'ride', 'air']) stage.append(layers[id] = g());
  const tokens = players.map((p) => { const node = g(); layers.ride.append(node); return { node, cell: p.cell, player: p }; });
  const board = { layers, loose: { loco: g() }, paints: { top: kit(d) }, offsetWidth: 800, tokenAt: (i) => tokens[i], spotsAt: (list) => list.map((id) => ({ x: base.cells[id].x, y: base.cells[id].y, sc: 1 })), lift: (i, to) => to.append(tokens[i].node), land: (list) => { list.forEach((id, i) => { tokens[i].cell = id; layers.ride.append(tokens[i].node); }); }, burst() {} };
  page.replaceChildren(stage);
  const trip = { round: M.RULES.train.every, mechanic: 'tren', minis: true, train: { lever } }, train = T.mount(board, { base, trip, players, you: 0, stage, sound: (id) => sounds.push(id), ...rest });
  const tickets = () => tokens.map((t) => t.node.all('tb-sor-ticket').length), paths = () => layers.marks.all('tb-sor-ruta').length, lit = () => layers.marks.all('is-on').map((n) => /tb-sor-via--(\w+)/.exec(n.getAttribute('class'))[1]);
  return { base, players, trip, train, tokens, stage, layers, sounds, tickets, paths, lit, sign: () => layers.marks.all('tb-sor-anden')[0].text(), card: () => stage.all('tb-sor-cartel')[0]?.text() ?? null };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const rideOf = (m) => ({ t: 'tren', ...M.moveTrain(m.base, m.trip.train, m.players) });

test('la vía encendida es siempre una, la de la palanca, y quien está en ella y ya ha jugado lleva billete', () => {
  for (const planets of [3, 4, 6]) for (const vertical of [false, true]) for (const lever of M.LEVERS) for (const played of [0, 2, 4]) {
    const m = setUp({ planets, vertical, lever, played, cells: [17, 26, 2, 11] }), rides = M.trainRides(m.base, m.players, lever, played);
    assert.deepEqual(m.lit(), [lever]);
    assert.deepEqual(m.tickets(), m.players.map((_, i) => (rides.some((r) => r.player === i) ? 1 : 0)));
    assert.equal(m.paths(), new Set(rides.map((r) => r.to)).size, 'un camino por estación');
    m.train.destroy();
    assert.equal(m.layers.marks.childNodes.length, 0); assert.deepEqual(m.tickets(), [0, 0, 0, 0]);
  }
});

test('quien ya ha saltado por un remolino lleva el billete de donde está, no el de la otra boca', () => {
  const m = setUp({ cells: [24, 2], played: 1 }), from = m.base.cells[24];
  assert.equal(from.kind, 'worm'); assert.ok(from.mate <= 15, 'su pareja está en la otra vía');
  assert.deepEqual(m.tickets(), [1, 0]);
  m.train.aim('derecha'); assert.deepEqual(m.tickets(), [0, 0]);
});

test('el cartel dice cuándo sale: los turnos que faltan, sin contar a quien descansa o se ha ido; en la última ronda, que ya no', () => {
  const m = setUp({ cells: [17, 26, 2, 11], played: 0 }), at = (played, more = {}) => { m.train.update({ trip: m.trip, players: people([17, 26, 2, 11], more), played }); return m.sign(); };
  assert.equal(at(0), 'Sale en4 turnos'); assert.equal(at(3), 'Falta1 turno'); assert.equal(at(4), 'Todos listos¡Ya sale!');
  assert.equal(at(1, { 2: { away: true }, 3: { gone: true } }), 'Falta1 turno');
  m.train.update({ trip: m.trip, players: m.players, played: 4, last: true });
  assert.equal(m.sign(), 'El trenYa no sale'); assert.deepEqual(m.tickets(), [0, 0, 0, 0]); assert.equal(m.train.preview(17), null);
});

test('en una ronda en la que no sale: el cartel dice en cuál, no hay billetes ni promesas, y la palanca cuenta por dónde va cada vía', { skip: M.RULES.train.every < 2 }, () => {
  const m = setUp({ cells: [17, 26, 2, 11], played: 4 }), at = (round) => { m.train.update({ trip: { ...m.trip, round }, players: m.players, played: 4 }); return m.sign(); }, { every } = M.RULES.train;
  assert.deepEqual(m.tickets(), [1, 1, 0, 0]);
  assert.equal(at(every + 1), `Sale en laronda ${2 * every}`); assert.deepEqual(m.tickets(), [0, 0, 0, 0]); assert.equal(m.paths(), 0); assert.equal(m.train.preview(17), null);
  const wait = T.leverWait(m.base, every + 1);
  assert.equal(wait.text, `El tren sale en la ronda ${2 * every}.`);
  assert.deepEqual(wait.stops, { izquierda: 'geometria, deportes y historia', derecha: 'records, cuerpo y oceanos' });
  assert.equal(at(2 * every), 'Todos listos¡Ya sale!'); assert.deepEqual(m.tickets(), [1, 1, 0, 0]); assert.equal(T.leverWait(m.base, 2 * every), null);
});

test('al mirar un botón de la palanca, el mapa enseña esa vía y a quienes dice el servidor; al dejar de mirarlo, vuelve', () => {
  const m = setUp({ cells: [0, 2, 17], played: 1 });
  m.train.update({ trip: m.trip, players: m.players, played: 1, sides: M.leverSides(m.base, m.players, 0) });
  m.train.aim('derecha'); assert.deepEqual(m.lit(), ['derecha']); assert.deepEqual(m.tickets(), [1, 0, 0]);
  m.train.aim(null); assert.deepEqual(m.lit(), ['izquierda']); assert.deepEqual(m.tickets(), [1, 0, 0]);
  // quien elige ha caído en un remolino: aún no ha saltado, y cuenta desde la otra boca; en un cometa no se sabe
  for (const [cell, left, right] of [[14, 1, 0], [12, 0, 0]]) {
    const w = setUp({ cells: [cell], played: 1 }); w.train.update({ trip: w.trip, players: w.players, played: 1, sides: M.leverSides(w.base, w.players, 0) });
    assert.deepEqual(w.tickets(), [left]); w.train.aim('derecha'); assert.deepEqual(w.tickets(), [right]);
  }
});

test('al elegir destino se dice a dónde llevará el tren, y si aún puede cambiar', () => {
  const m = setUp({ cells: [0, 2, 17], played: 0 }), to = M.trainStop(m.base, m.players[0], 'izquierda', 17), name = T.ridesText(m.base, m.players, [{ player: 0, to }]).split(' → ')[1];
  assert.deepEqual(m.train.preview(17), { cell: to, text: `El tren te llevará a ${name}, si no cambia la vía`, sure: false });
  assert.equal(m.train.preview(2), null); assert.equal(m.train.preview(null), null);
});

test('a quién lleva y a dónde se lee igual en todas partes', () => {
  const m = setUp({ cells: [17, 18, 25] }), { base, players } = m, name = (cell) => base.cells[cell].pack.name.replace(/^Planeta /, ''), moves = [{ player: 0, from: 17, to: 21 }, { player: 1, from: 18, to: 21 }, { player: 2, from: 25, to: 29 }];
  assert.equal(T.ridesText(base, players, moves), `Naira y Leo → ${name(21)} · Sami → ${name(29)}`);
  assert.equal(T.ridesEl(base, players, moves).text(), `Naira y Leo→${name(21)}Sami→${name(29)}`);
  assert.equal(m.train.tell({ t: 'tren', moves }), `El tren ha llevado a Naira y Leo a ${name(21)} y Sami a ${name(29)}.`);
  assert.equal(m.train.tell({ t: 'tren', moves: [] }), 'El tren da la vuelta vacío.');
  assert.equal(m.train.tell({ t: 'palanca', lever: 'derecha' }), 'Se enciende la vía de la derecha.');
  assert.equal(T.explainEl({ pack: base.cells[21].pack, player: players[0], still: true }).text().trim(), T.TRAIN_RULE);
});

test('el viaje deja a cada cual en su estación, suena una vez y al final se lee a quién ha llevado; cortado a medias, también', async () => {
  for (const vertical of [false, true]) {
    const m = setUp({ cells: [17, 18, 25, 4], vertical }), event = rideOf(m), after = m.players.map((p, i) => event.moves.find((x) => x.player === i)?.to ?? p.cell);
    const run = m.train.play(event, { ms: 900 });
    await wait(790); assert.match(m.card() ?? '', /Naira y Leo→/);
    await run;
    assert.deepEqual(m.tokens.map((t) => t.cell), after); assert.equal(m.card(), null); assert.deepEqual(m.sounds, ['silbato']); assert.deepEqual(m.tickets(), [0, 0, 0, 0]); assert.equal(m.paths(), 0);
  }
  const m = setUp({ cells: [17, 18, 25, 4] }), event = rideOf(m), run = m.train.play({ ...event, first: true }, { ms: 60_000 });
  await wait(30); assert.ok(m.card().includes(T.TRAIN_RULE)); m.train.finish(); await run;
  assert.deepEqual(m.tokens.map((t) => t.cell), m.players.map((p, i) => event.moves.find((x) => x.player === i)?.to ?? p.cell)); assert.equal(m.card(), null); assert.ok(m.tokens.every((t) => t.node.isConnected));
});

test('vacío, y con «menos movimiento», acaba igual; y la palanca deja encendida la otra vía', async () => {
  const empty = setUp({ cells: [2, 4] }); assert.deepEqual(rideOf(empty).moves, []);
  await empty.train.play(rideOf(empty), { ms: 300 }); assert.deepEqual(empty.tokens.map((t) => t.cell), [2, 4]); assert.deepEqual(empty.sounds, ['silbato']);
  const calm = setUp({ cells: [17, 4], calm: true }), run = calm.train.play(rideOf(calm), { ms: 200 });
  assert.equal(calm.tokens[0].cell, 21); assert.match(calm.card(), /Naira→/); await run; assert.equal(calm.card(), null);
  for (const quiet of [false, true]) { const m = setUp({ cells: [17, 4], calm: quiet }); await m.train.play({ t: 'palanca', player: 0, lever: 'derecha' }, { ms: 120 }); assert.deepEqual(m.lit(), ['derecha']); assert.deepEqual(m.tickets(), [0, 1]); }
  // a quien ha elegido, que ya la tenía encendida al mirar el botón, no se le vuelve atrás
  const m = setUp({ cells: [17, 4] }); m.train.aim('derecha'); const chosen = m.train.play({ t: 'palanca', player: 0, lever: 'derecha' }, { ms: 120 });
  assert.deepEqual(m.lit(), ['derecha']); assert.deepEqual(m.tickets(), [0, 1]); await chosen; assert.deepEqual(m.lit(), ['derecha']);
});

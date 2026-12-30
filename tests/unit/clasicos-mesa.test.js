// La mesa de «La Última Carta», sin navegador: dónde va cada cosa, qué se dice, cuándo sale cada botón y qué se hace con las instantáneas que llegan
// seguidas (docs/CLASICOS.md §10.4, §10.7, §11 y §12). Lo que se ve y se toca, en clasicos-mesa-navegador.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|js)\//.test(name) ? new URL(`../..${name.startsWith('/js/') ? '/public' : ''}${name}`, import.meta.url).href : name, context) });
const box = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear() }; };
for (const k of ['sessionStorage', 'localStorage']) Object.defineProperty(globalThis, k, { value: box(), configurable: true, writable: true });
globalThis.document ??= { documentElement: { classList: { contains: () => false } }, hidden: false, addEventListener() {} };          // ultima.js trae h(), y dom.js mira la raíz al cargar

const V = '../../public/js/views/clasicos-sala/';
const C = await import('../../shared/clasicos/calculo.js');
const { layout, sortHand, seatsAround, orbitMarks, TOUCH } = await import(`${V}colocar.js`);
const { createFlights, dealStep, queueOf, DEAL_MS } = await import(`${V}animar.js`);
const { canSayLast, catchable, lastMove, nextWindow } = await import(`${V}ultima.js`);
const { lineText, poster, readAloud, sayCard, sayOp, sayWhy, spoken, status, whole } = await import(`${V}voz.js`);
const { beamTo, turnOf } = await import(`${V}turno.js`);
const { ANIM, EVENTS } = await import('../../shared/clasicos/online.js');
const { deck } = await import('../../shared/clasicos/cartas.js');
const { EXAMPLES } = await import('../../public/dev/clasicos-ejemplos.js');
const { TAPE } = await import('../../public/dev/clasicos-cinta.js');

const SIZES = [[360, 640], [390, 844], [844, 390], [820, 1180], [1366, 768]];
const PLAYING = Object.entries(EXAMPLES).filter(([, r]) => r.state && ['playing', 'paused'].includes(r.phase));
const copy = (id, change = () => {}) => { const r = structuredClone(EXAMPLES[id]); change(r); return r; };

test('la mano cabe en los cinco tamaños, con 1-7 personas y hasta 40 cartas, y nunca se toca menos de 44', () => {
  for (const [w, h] of SIZES) for (const text of [1, 1.18]) for (let others = 1; others <= 7; others++) for (const calc of [false, true]) for (let cards = 1; cards <= 40; cards++) {
    const L = layout({ w, h, others, cards, calc, text }), at = `${w}×${h} personas ${others} cartas ${cards} cálculo ${calc} letra ${text}`, half = L.hand.cw / 2;
    assert.equal(L.spots.length, cards, at);
    assert.ok(L.hand.cw >= TOUCH - 0.6, `${at}: carta de ${L.hand.cw}`);
    for (let row = 0; row < L.hand.rows; row++) {
      const xs = L.spots.filter((s) => s.row === row).map((s) => s.x).sort((a, b) => a - b);
      for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] >= (L.form === 'flat' ? 37.9 : TOUCH - 0.2), `${at}: asoman ${xs[i] - xs[i - 1]}`);
      if (!L.hand.slide) for (const x of xs) assert.ok(L.hand.left + x - half >= -0.5 && L.hand.left + x + half <= w + 0.5, `${at}: se sale`);
    }
    assert.ok(L.hand.top + L.hand.height <= h, `${at}: la mano se sale por abajo`);
    assert.ok(L.hand.slide || L.hand.width <= w, at);
  }
});
test('con veinte cartas en un móvil de 360 no hace falta deslizar: tres filas y todas a la vista', () => {
  const { hand } = layout({ w: 360, h: 640, others: 7, cards: 20, calc: false });
  assert.deepEqual([hand.rows, hand.slide], [3, false]);
});
test('las caras y las pilas no se salen de la mesa ni se pisan', () => {
  for (const [w, h] of SIZES) for (let others = 1; others <= 7; others++) for (const cards of [1, 7, 14, 20]) {
    const L = layout({ w, h, others, cards, calc: false }), at = `${w}×${h} personas ${others} cartas ${cards}`;
    assert.equal(L.seats.length, others);
    for (const s of L.seats) assert.ok(s.x - L.av / 2 >= 0 && s.x + L.av / 2 <= w && s.y - L.av * 0.8 >= -2, `${at}: ${JSON.stringify(s)}`);
    for (let i = 0; i < others; i++) for (let j = i + 1; j < others; j++) assert.ok(Math.hypot(L.seats[i].x - L.seats[j].x, L.seats[i].y - L.seats[j].y) >= L.av * 1.05, `${at}: dos caras juntas`);
    for (const s of L.seats) for (const p of [L.deck, L.pile]) assert.ok(Math.abs(s.x - p.x) >= L.av / 2 + p.w / 2 - 4 || Math.abs(s.y - L.av * 0.27 - p.y) >= L.av / 2 + p.w * 0.75 - 4, `${at}: una cara encima de una pila`);
    assert.ok(L.pile.y + L.pile.w * 0.75 < L.hand.top, `${at}: la pila encima de la mano`);
    assert.equal(orbitMarks(L).length, 14);
  }
});
// además de los cinco, lo que deja a la vista el navegador de un móvil, y ventanas de portátil bajas
const SCREENS = [...SIZES, [390, 664], [375, 553], [360, 560], [430, 932], [844, 340], [750, 342], [1180, 820], [1366, 625], [1280, 585], [1024, 600], [1024, 500]];
const eachTable = (check) => { for (const [w, h] of SCREENS) for (const text of [1, 1.125, 1.18]) for (let others = 1; others <= 7; others++) for (const cards of [1, 7, 14, 20]) for (const calc of [false, true]) check(layout({ w, h, others, cards, calc, text }), `${w}×${h} letra ${text} personas ${others} cartas ${cards} cálculo ${calc}`, w); };
test('la cara de quien juega crece sin salirse de la pantalla, y su placa no baja más que antes ni llega a las pilas', () => eachTable((L, at, w) => {
  const { deck: a, pile: b } = L, top = a.y - a.w * 0.75, left = a.x - a.w / 2, right = b.x + b.w / 2;
  L.seats.forEach((s, i) => {
    const { face, plate, line, reach, room } = s.turn, bottom = plate.y + plate.hh, inner = Math.min(plate.hw, reach);
    assert.ok(face.y - face.hh >= 0 && face.x - face.hw >= -1 && face.x + face.hw <= w + 1, `${at}: la cara ${i} se sale: ${JSON.stringify(face)}`);
    assert.ok(plate.y - plate.hh - (face.y - L.av * 0.63) >= L.av * 0.45, `${at}: la placa tapa la cara ${i}`);
    if (!line) assert.ok(bottom <= s.y + L.av * 0.095 + Math.max(23, L.av * 0.43) + 0.2, `${at}: con dos renglones, la placa ${i} baja`);
    else assert.ok(bottom <= top + 1 || (s.x < left ? s.x + inner <= left : s.x > right && s.x - inner >= right), `${at}: la placa ${i} encima de una pila: ${JSON.stringify(s)}`);
    assert.ok(room >= 100, `${at}: ${room} para la placa ${i}`);
  });
}));
test('el haz apunta a la cara de quien juega y acaba antes de tocarla; sin sitio para la punta, no se pinta', () => {
  let shown = 0, all = 0;
  eachTable((L, at) => {
    L.seats.forEach((s, i) => {
      const { face, plate } = s.turn, { x, y, r, length, tip } = beamTo(L, i), t = (r * Math.PI) / 180, end = (d) => ({ x: x + Math.cos(t) * d, y: y + Math.sin(t) * d }), hit = end(Math.hypot(face.x - x, face.y - y)), tail = end(length);
      all++; if (!tip) return; shown++;
      assert.ok(Math.hypot(hit.x - face.x, hit.y - face.y) < 3, `${at}: el haz no va a la cara ${i}`);
      for (const o of [face, plate]) assert.ok(Math.abs(tail.x - o.x) >= o.hw || Math.abs(tail.y - o.y) >= o.hh, `${at}: el haz entra en la cara o la placa ${i}`);
      for (const p of [L.deck, L.pile]) assert.ok(Math.abs(tail.x - p.x) > p.w / 2 || Math.abs(tail.y - p.y) > p.w * 0.75, `${at}: la punta, debajo de una pila`);
    });
    const mine = beamTo(L, -1); assert.equal(mine.r, 90); assert.ok(mine.y + mine.length < L.hand.top, at);
  });
  assert.ok(shown > all * 0.6, `el haz solo sale ${shown} veces de ${all}`);
});
test('«¡Te toca!» sale grande: en la mesa, en el hueco de debajo de las pilas; en un móvil, o si ahí no cabe, en mi franja', () => eachTable((L, at) => {
  const { band, y, size, point } = L.mine, half = size * 0.89 + 4;
  if (L.small) return assert.ok(band, `${at}: un móvil`);
  if (band) return;
  assert.ok(size >= 30, `${at}: «¡Te toca!» de ${size}`); assert.ok(y - half >= L.deck.y + L.deck.w * 0.75 && y + half + (point ? size * 0.5 : 0) <= L.hand.top, `${at}: «¡Te toca!» no cabe`);
}));
test('los demás se sientan en el orden en que juegan, empezando por mi izquierda', () => {
  assert.deepEqual(seatsAround([0, 1, 2, 3], 0), [1, 2, 3]); assert.deepEqual(seatsAround([3, 0, 5, 2], 3), [5, 0, 2]);
  assert.deepEqual(seatsAround([2, 0, 1], null), [0, 1, 2]);
});
test('la mano se ordena por color y número, con los comodines al final; si se desliza, delante las que valen', () => {
  const hand = ['w0', 'b5a', 'r9a', 'g0', 'r+2a', 'r2a'].filter((id) => deck().includes(id)), all = deck();
  const sorted = sortHand(all), color = (id) => 'rygbw'.indexOf(id[0]);
  assert.equal(new Set(sorted).size, 108);
  for (let i = 1; i < sorted.length; i++) assert.ok(color(sorted[i]) >= color(sorted[i - 1]));
  assert.deepEqual(sortHand([...hand].reverse()), sortHand(hand), 'no depende de cómo llegue');
  const first = [all.at(-1), all[40]];
  assert.deepEqual(new Set(sortHand(all, { first }).slice(0, 2)), new Set(first));
});

test('las operaciones se dicen con palabras', () => {
  assert.equal(sayOp('7 × 8'), '7 por 8'); assert.equal(sayOp('42 : 6'), '42 entre 6'); assert.equal(sayOp('100 − 7 × 8'), '100 menos 7 por 8');
  assert.equal(sayOp('(6 + 4) × 3'), '6 más 4, entre paréntesis, por 3'); assert.equal(sayOp('50 % de 70'), '50 por ciento de 70');
  // en un truco, los dos puntos de la frase no se leen como una división; los de una división, sí
  assert.equal(sayOp('Por 2 es el doble: 3 + 3 = 6'), 'Por 2 es el doble: 3 más 3 = 6'); assert.equal(sayOp('Cuenta de 5 en 5: 5, 10…'), 'Cuenta de 5 en 5: 5, 10…');
  for (const level of C.LEVELS) for (const kind of C.KIND_IDS) for (let n = 0; n < 10; n++) for (const tables of [null, [2, 7]]) for (const op of C.bank({ n, level, kind, tables }).flat()) {
    const trick = C.trick(op); assert.equal((sayOp(trick).match(/ entre /g) ?? []).length, (trick.match(/[ \u00a0]:[ \u00a0]| entre /g) ?? []).length, `${trick} → ${sayOp(trick)}`);
  }
  for (const [, r] of PLAYING) for (const c of r.state.you?.hand ?? []) if (c.op) assert.doesNotMatch(sayOp(c.op.text), /[×:−+%()²¼]/, c.op.text);
  assert.equal(whole('5 × 7 = 35 y 70 : 2'), '5\u00a0×\u00a07 = 35 y 70\u00a0:\u00a02');
});
test('la línea de estado dice lo del contrato', () => {
  const say = (id, o) => { const s = status(EXAMPLES[id], o); return `${s.title} · ${lineText(s.line)}`; };
  assert.match(say('mi-turno'), /^¡Te toca! · Echa (rojo|amarillo|verde|azul) o un/);
  assert.equal(say('nada-que-echar'), '¡Te toca! · No tienes ninguna: toca el mazo');
  assert.equal(say('robada-vale'), '¡Esta vale! · ¿La echas ahora?');
  assert.equal(say('calcular-yo'), '¡A calcular! · Escribe el resultado');
  assert.equal(say('me-echan-mas4'), '¡Un +4 para ti! · ¿Te lo crees?');
  assert.match(say('calcula-otra'), /^Le toca a (\S+) · \1 hace el cálculo…$/);
  assert.match(say('en-pausa'), /^Mesa en pausa · Esperamos a /); assert.match(say('a-solas'), /^Mesa en pausa/);
  assert.match(say('calcula-otra-siguiente'), /elige ya la tuya$/); assert.match(say('calcula-otra-siguiente', { chosen: 'r1a' }), /Ya tienes la tuya elegida$/);
});
test('a quién le toca, y si después voy yo', () => {
  assert.equal(turnOf(EXAMPLES['turno-ajeno']), 1); assert.equal(turnOf(EXAMPLES['duda-otra']), 2, 'en la duda del +4, quien decide'); assert.equal(turnOf(EXAMPLES['calcula-otra']), 2);
  for (const id of ['en-pausa', 'a-solas', 'entre-rondas']) assert.equal(turnOf(EXAMPLES[id]), null, id);
  const line = (change) => lineText(status(copy('turno-ajeno', change)).line), to = (seat) => (r) => { r.state.turn = r.clock.seat = seat; };
  assert.equal(line(to(3)), 'Después vas tú'); assert.equal(line(to(1)), 'Leo elige carta…');
  assert.equal(line((r) => { to(1)(r); r.state.dir = -1; }), 'Después vas tú', 'hacia el otro lado');
  assert.equal(line((r) => { to(2)(r); r.state.resting[3] = true; }), 'Después vas tú', 'quien descansa no cuenta');
  assert.equal(line((r) => { to(3)(r); r.state.lap = [3]; }), 'Hugo elige carta…', 'en la última vuelta ya he jugado');
  assert.equal(line((r) => { to(3)(r); r.state.phase = 'doubt'; }), 'Hugo se lo piensa…', 'según qué decida, puede cambiar');
  assert.equal(line((r) => { to(1)(r); r.state.gone[2] = r.state.gone[3] = true; }), 'Leo elige carta…', 'entre dos, no hace falta');
  assert.match(spoken(copy('turno-ajeno', (r) => { to(3)(r); r.events = []; })).text, /^Le toca a Hugo\. Después vas tú\.$/);
  assert.equal(readAloud(EXAMPLES['nada-que-echar']), 'Te toca. No tienes ninguna: toca el mazo y roba una');
});
test('cada cambio da un solo aviso, y ninguno dice lo que no me toca', () => {
  for (const [id, room] of [...PLAYING, ...TAPE.map((r, i) => [`cinta ${i}`, r])]) {
    const { text, mine } = spoken(room);
    assert.ok(text.length > 5 && !/undefined|null|NaN|\[object|\.\.(?!\.)/.test(text), `${id}: ${text}`);
    assert.equal(typeof mine, 'boolean');
    if (room.clock?.seat !== room.you.seat && room.state.phase === 'solve') assert.doesNotMatch(text, /¿Cuánto es/, id);
    for (const e of room.events) if (e.t === 'solved' && e.seat !== room.you.seat) assert.doesNotMatch(text, /Era \d|son \d/, id);
    const aloud = readAloud(room);
    assert.ok(aloud === null || !/undefined|[×−]/.test(aloud), `${id}: ${aloud}`);
  }
});
test('al cazar un farol, o a quien no avisa, lo que roba y que me toca se dicen una sola vez', () => {
  const said = (events, you = 0) => spoken(copy('farol-cazado', (r) => { r.events = events; r.you.seat = you; if (you !== 0) r.state.you = null; })).text, by = EXAMPLES['farol-cazado'].events.find((e) => e.t === 'doubted').by, who = EXAMPLES['farol-cazado'].people.find((p) => p.seat === by).name;
  const mine = said([{ t: 'doubted', seat: 0, by, ok: true }, { t: 'draw', seat: by, n: 4, why: 'bluff' }, { t: 'turn', seat: 0 }]);
  assert.equal(mine.match(/Te toca/g).length, 1, mine); assert.equal(mine.match(/roba 4/g).length, 1, mine); assert.ok(mine.startsWith(`¡Era un farol! ${who} roba 4. Te toca. En la mesa, `), mine);
  // si el cartel no dice cuántas roba, el robo se sigue diciendo
  assert.match(said([{ t: 'doubted', seat: 2, by, ok: true }, { t: 'draw', seat: by, n: 4, why: 'bluff' }], null), /ha cazado un farol! .* roba 4\./);
  const late = said([{ t: 'caught', seat: 1, by: 2 }, { t: 'draw', seat: 1, n: 2, why: 'late' }]); assert.equal(late.match(/roba 2/g).length, 1, late);
  // y el de un +2 cualquiera, también
  assert.match(said([{ t: 'draw', seat: 1, n: 2, why: '+2' }]), /roba 2\./);
});
test('todos los sucesos se pueden enseñar sin fallar, mire quien mire', () => {
  const extra = { deal: { n: 7 }, play: { card: deck()[0], color: 'red' }, flip: { card: deck()[0] }, draw: { n: 2, why: 'card' }, skipped: { why: 'skip' }, color: { color: 'blue' }, solved: { ok: false, text: '7 × 8', result: 56, value: 54, trick: 'x' }, caught: { by: 2 }, doubted: { by: 2, ok: true, n: 4 }, doubt: { by: 2, color: 'red' }, swap: { with: 2 }, rotate: { dir: 1 }, end: { winners: [1], rounds: [] } };
  for (const t of EVENTS) for (const seat of [0, 1]) for (const you of [0, null]) {
    const r = copy('mi-turno', (x) => { x.events = [{ t, seat, ...extra[t] }]; x.you.seat = you; if (you === null) x.state.you = null; }), p = poster(r.events[0], r), s = spoken(r).text;
    assert.ok(p === null || (p.text.length > 3 && !/undefined|Alguien/.test(p.text)), `${t}: ${p?.text}`); assert.doesNotMatch(s, /undefined/, t);
  }
});
test('por qué no vale una carta se dice igual que en las reglas, y a la robada solo se puede echar ella', () => {
  const r = EXAMPLES['mi-turno'], bad = r.state.you.hand.find((c) => !r.state.you.can.includes(c.id)).id;
  assert.ok(sayWhy(r, bad).length > 8); for (const id of r.state.you.can) assert.equal(sayWhy(r, id), null);
  const d = EXAMPLES['robada-vale'], other = d.state.you.hand.find((c) => c.id !== d.state.you.drawn).id;
  assert.equal(sayWhy(d, other), 'Ahora solo puedes echar la que has robado.');
  assert.match(sayCard('r7a'), /^7 rojo$/);
});

test('«¡Te pillé!» sale solo en su rato, y solo sobre quien tiene una y no la ha dicho', () => {
  const r = EXAMPLES['ventana-pillar'], w = r.windows.find((x) => x.key.startsWith('late:') && x.seat !== r.you.seat);
  assert.deepEqual(catchable(r, w.from - 1), []); assert.equal(catchable(r, w.from)[0]?.key, w.key); assert.deepEqual(catchable(r, w.until), []);
  assert.deepEqual(catchable(r, w.from, new Set([w.key])), [], 'ya la he pulsado');
  assert.deepEqual(catchable(copy('ventana-pillar', (x) => { x.state.called[w.seat] = true; }), w.from), []);
  assert.deepEqual(catchable(copy('ventana-pillar', (x) => { x.state.counts[w.seat] = 2; }), w.from), []);
  assert.deepEqual(catchable(copy('ventana-pillar', (x) => { x.phase = 'paused'; }), w.from), []);
  assert.deepEqual(catchable(copy('ventana-pillar', (x) => { x.you.seat = null; }), w.from), [], 'quien mira no pilla');
  assert.equal(nextWindow(r, w.from - 5), w.from); assert.equal(nextWindow(r, w.from), w.until); assert.equal(nextWindow(r, w.until), null);
});
test('«¡Última!» sale cuando lo dice el servidor, también al calcular la penúltima', () => {
  for (const [id, r] of PLAYING) assert.equal(canSayLast(r), r.phase === 'playing' && Boolean(r.state.you?.canCall), id);
  assert.equal(canSayLast(EXAMPLES['penultima-calculo']), true);
  assert.deepEqual(lastMove(EXAMPLES['mi-turno']), { type: 'call' });
});

test('una instantánea espera a que acabe lo que se mueve; si llegan más, se salta a la última', () => {
  let t = 0; const seen = [], q = queueOf({ show: (r, { move }) => { seen.push([r.n, move]); return move ? 1000 : 0; }, urgent: (r) => r.now === true, cut: () => seen.push('corta'), hidden: () => false, clock: () => t });
  q.push({ n: 1 }); q.push({ n: 2 }); assert.deepEqual(seen, [[1, true]]);
  q.push({ n: 3 }); assert.deepEqual(seen, [[1, true], 'corta', [2, false]]);
  q.push({ n: 4, now: true }); assert.deepEqual(seen.slice(3), ['corta', [3, false], 'corta', [4, true]], 'si me toca, no espera');
  t = 5000; q.push({ n: 5 }); assert.deepEqual(seen.at(-1), [5, true]);
  q.push({ n: 6 }); q.flush(); assert.deepEqual(seen.at(-1), [6, false]); q.clear();
});
test('en cuanto juego, lo que quedaba de lo de antes se acorta: la mesa no sigue diciendo que me toca', async () => {
  const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); }), seen = [], q = queueOf({ show: (r) => { seen.push(r.n); return r.ms ?? 0; }, urgent: () => false, cut: () => {}, hidden: () => false });
  // se mueve un «+2 para Leo» de tres segundos; juego enseguida, y contesta el servidor antes o después de acortar
  q.push({ n: 1, ms: 3000 }); q.push({ n: 2 }); q.soon(30); assert.deepEqual(seen, [1]); await wait(150); assert.deepEqual(seen, [1, 2]);
  q.push({ n: 3, ms: 3000 }); q.soon(30); q.push({ n: 4 }); await wait(150); assert.deepEqual(seen, [1, 2, 3, 4]);
  q.push({ n: 5, ms: 40 }); q.soon(3000); q.push({ n: 6 }); await wait(200); assert.deepEqual(seen, [1, 2, 3, 4, 5, 6], 'nunca se alarga'); q.clear();
});
test('con la página escondida no se mueve nada, y al volver no se repite', () => {
  let away = true; const seen = [], q = queueOf({ show: (r, { move }) => { seen.push([r.n, move]); return 900; }, urgent: () => false, cut: () => {}, hidden: () => away, clock: () => 0 });
  for (let n = 1; n <= 5; n++) q.push({ n });
  assert.ok(seen.length === 5 && seen.every(([, move]) => !move)); away = false; q.flush(); assert.equal(seen.length, 5);
});
test('con «menos movimiento» no vuela nada: todo llega ya', async () => {
  const done = [], f = createFlights({ append() { throw new Error('no se pinta'); }, replaceChildren() {} }, { still: () => true });
  assert.equal(await f.fly({ from: {}, to: {}, ms: 400, delay: 900, onLand: () => done.push(1) }), true);
  assert.deepEqual([done.length, f.busy], [1, false]);
});
test('repartir entre ocho dura lo mismo que entre dos, o menos', () => { for (const n of [14, 28, 56]) assert.ok(dealStep(n) * n + DEAL_MS <= ANIM.deal + 1, String(n)); });

test('la cinta son 60 seguidas de la misma partida', () => {
  assert.equal(TAPE.length, 60);
  for (let i = 1; i < TAPE.length; i++) { assert.equal(TAPE[i].seq, TAPE[i - 1].seq + 1); assert.equal(TAPE[i].code, TAPE[0].code); }
});
test('las soluciones no llegan al navegador: calculo.js no se importa en public/', () => {
  const root = fileURLToPath(new URL('../../public/', import.meta.url)), bad = [];
  for (const f of readdirSync(root, { recursive: true })) if (/\.(js|html)$/.test(f) && /clasicos/.test(f) && /import[^;]*calculo\.js/.test(readFileSync(root + f, 'utf8'))) bad.push(f);
  assert.deepEqual(bad, []);
});
test('los textos de la mesa están tal cual en el contrato', () => {
  const doc = readFileSync(new URL('../../docs/CLASICOS.md', import.meta.url), 'utf8'), src = readdirSync(new URL('../../public/js/views/clasicos-sala/', import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => readFileSync(new URL(`../../public/js/views/clasicos-sala/${f}`, import.meta.url), 'utf8')).join('\n');
  for (const t of ['¿Qué color pones?', 'Me lo creo', '¡No me lo creo!', 'Te han saltado', '¡Cambio de sentido!', 'Te queda una: ¡dilo!', 'Te quedan 2: echa una y dilo', '¡Le has pillado!', 'Por poco', 'Has puesto', 'La que has echado se queda en la mesa.', 'Esta es para ti', '¡Bien pensado!', 'Esperar un poco más', 'Terminar aquí', 'La mesa está en pausa. No se pierde nada.', 'Se acaba el mazo: a barajar', 'Toca para volver a jugar', '¡Última vuelta! Gana quien tenga menos cartas', 'Se ha acabado el tiempo', 'Repartiendo…', 'Me la quedo', '¡Te pillé!', '¡Última!', '¡Otra vez tú!', 'Después vas tú', 'elige ya la tuya', 'No tienes ninguna: toca el mazo']) {
    assert.ok(doc.includes(t), `no está en el contrato: ${t}`); assert.ok(src.includes(t), `no está en la mesa: ${t}`);
  }
});

// Tocar el mapa en pantalla (docs/MAPAS.md §8): las cuentas de la vista (public/js/ui/map-view.js), con el mapa de prueba y con todos los
// construidos; que al leer en voz alta no se diga nada de más, y que las pantallas no lleven ningún nombre de zona escrito.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { tts } from '../../public/js/core/tts.js';
import { DIRECTIONS, MAP_LIMITS, distanceTo, readyMap } from '../../shared/maps.js';
import { mapFile } from '../fixtures/maps.js';

const root = new URL('../../', import.meta.url);
const FAKE = {      // lo que necesita una página para cargarse
  '/js/art/escalera.js': 'data:text/javascript,export const ladderIcon = () => null',
  '/js/core/dom.js': 'data:text/javascript,export const fmtNumber = String, pick = (list) => list[0]',
};
const place = (spec) => FAKE[spec] ?? (spec.startsWith('/shared/') ? new URL(`.${spec}`, root).href : spec.startsWith('/js/') ? new URL(`public${spec}`, root).href : spec);
registerHooks({ resolve: (spec, context, next) => next(place(spec), context) });
const { between, closerLook, hasSmall, isInView, middleZone, placeTags, readTouch, viewAt, wholeView, zoomAround } = await import('../../public/js/ui/map-view.js');

const map = readyMap(mapFile);
const catalog = existsSync(new URL('content/maps.json', root)) ? JSON.parse(readFileSync(new URL('content/maps.json', root), 'utf8')) : {};
const built = Object.entries(catalog).map(([id, entry]) => [id, readyMap(JSON.parse(readFileSync(new URL(`public/maps/${entry.f}`, root), 'utf8')))]);
const inside = (view, m) => view.x >= -1e-9 && view.y >= -1e-9 && view.x + view.w <= m.w + 1e-9 && view.y + view.h <= m.h + 1e-9;

test('la vista nunca se sale del dibujo ni pasa del tope', () => {
  for (const zoom of [0.2, 1, 1.7, 4, 99]) for (const [x, y] of [[0, 0], [500, 450], [250, 200], [-80, 900]]) {
    const view = viewAt(map, zoom, x, y);
    assert.ok(inside(view, map), `${zoom} ${x},${y}`);
    assert.ok(view.zoom >= 1 && view.zoom <= MAP_LIMITS.zoom);
    assert.ok(Math.abs(view.w / view.h - map.w / map.h) < 1e-9, 'siempre con la forma del dibujo');
  }
  assert.deepEqual(viewAt(map, 1, 10, 10), wholeView(map));
});

test('con el pellizco, lo que hay bajo los dedos no se mueve; de una vista a otra se llega justo', () => {
  const view = zoomAround(map, 3, 250, 200, 0.4, 0.6);
  assert.ok(Math.abs((250 - view.x) / view.w - 0.4) < 1e-9 && Math.abs((200 - view.y) / view.h - 0.6) < 1e-9);
  const from = wholeView(map);
  assert.deepEqual(between(from, view, 1), view);
  const half = between(from, view, 0.5);
  assert.ok(half.zoom > 1 && half.zoom < 3 && inside(half, map));
  assert.ok(isInView(view, 250, 200) && !isInView(view, 5, 5));
});

test('qué hace un toque: con el ratón, lo que hay debajo (y si es diminuto, se acerca); con el dedo, si hay duda, se acerca', () => {
  assert.deepEqual(readTouch(map, 150, 100, 0.7), { zone: 1, zoom: 1 });
  assert.deepEqual(readTouch(map, 490, 10, 0.7), { zone: null, zoom: 1 }, 'en el mar no pasa nada');
  const doubt = readTouch(map, 404, 200, 0.7);                     // entre la casilla 6 y el islote
  assert.ok(doubt.zoom > 1.4, 'se acerca');
  const close = readTouch(map, 407, 200, 0.7 * MAP_LIMITS.zoom);
  assert.equal(close.zone, 10, 'ya de cerca, el islote');
  assert.equal(readTouch(map, 407, 200, 1.2, { precise: true }).zone, 10, 'con el ratón, a la primera');
  const tiny = readTouch(map, 407, 200, 0.7, { precise: true });
  assert.ok(tiny.zone === 10 && tiny.zoom > 1.4, 'si es diminuto, además se acerca para ver si era ese');
  assert.deepEqual(readTouch(map, 407, 200, 0.7, { precise: true, canZoom: false }), { zone: 10, zoom: 1 }, 'al pasar por encima, no');
  assert.deepEqual(readTouch(map, 150, 100, 0.7, { precise: true }), { zone: 1, zoom: 1 }, 'y si es cómoda, el mapa ni se mueve');
  assert.equal(readTouch(map, 404, 200, 0.7, { canZoom: false }).zoom, 1, 'al tope no se pide más');
  assert.ok(hasSmall(map, 0.7) && !hasSmall({ zones: map.zones.slice(0, 9) }, 0.7));
});

test('cada zona de cada mapa se elige con el dedo (360, 390 y 820 px) y con el ratón, tocando en su centro', () => {
  const bad = [];
  for (const [id, m] of [['prueba', map], ...built]) for (const zone of m.zones) {
    for (const [width, height] of [[340, 256], [378, 307], [686, 557]]) {
      const base = Math.min(width / m.w, height / m.h);
      let view = wholeView(m), hit = null;
      for (let i = 0; i < 3 && hit !== zone.n; i += 1) {
        const touch = readTouch(m, zone.x, zone.y, base * view.zoom, { canZoom: view.zoom < 9.9 });
        hit = touch.zone;
        if (touch.zoom > 1) view = viewAt(m, view.zoom * touch.zoom, zone.x, zone.y);
      }
      if (hit !== zone.n) bad.push(`${id} ${zone.n} a ${width} px`);
    }
    if (readTouch(m, zone.x, zone.y, 1.2, { precise: true }).zone !== zone.n) bad.push(`${id} ${zone.n} con el ratón`);
  }
  assert.deepEqual(bad, []);
});

test('dentro del aro de un país diminuto, gana él y no el grande que hay debajo (con ratón y con el dedo)', () => {
  const bad = [];
  for (const [id, m] of built) for (const zone of m.zones.filter(({ ring }) => ring)) for (let turn = 0; turn < 8; turn += 1) {
    const a = (turn * Math.PI) / 4, x = zone.x + Math.cos(a) * zone.ring * 0.9, y = zone.y + Math.sin(a) * zone.ring * 0.9;
    const other = m.zones.some((z) => z !== zone && Math.hypot(x - z.x, y - z.y) <= Math.hypot(x - zone.x, y - zone.y));      // más cerca del centro de otra: es suya
    if (other || x < 1 || y < 1 || x > m.w - 1 || y > m.h - 1) continue;
    if (readTouch(m, x, y, 1.2, { precise: true }).zone !== zone.n) bad.push(`${id} ${zone.n} con el ratón`);
    const touch = readTouch(m, x, y, 0.6);
    if (touch.zone !== zone.n && touch.zoom === 1) bad.push(`${id} ${zone.n} con el dedo`);
  }
  assert.deepEqual(bad, []);
});

test('si el mapa se acerca, repetir el toque en el mismo sitio de la pantalla no elige otra zona', () => {
  const bad = [];
  let zooms = 0;
  for (const [id, m] of [['prueba', map], ...built]) for (const zone of m.zones) for (const width of [340, 378]) {
    const base = width / m.w, first = readTouch(m, zone.x, zone.y, base);
    if (first.zoom === 1) continue;
    zooms += 1;
    const view = zoomAround(m, first.zoom, zone.x, zone.y, zone.x / m.w, zone.y / m.h);      // lo que hace map.js: lo tocado se queda bajo el dedo
    const x = view.x + (zone.x / m.w) * view.w, y = view.y + (zone.y / m.h) * view.h;
    assert.ok(Math.hypot(x - zone.x, y - zone.y) < 1e-6);
    const again = readTouch(m, x, y, base * view.zoom);
    if (again.zone !== zone.n) bad.push(`${id} ${zone.n} a ${width} px`);
  }
  assert.ok(zooms > 0);
  assert.deepEqual(bad, []);
});

test('una zona en la que ya cabe el dedo se elige sin mover el mapa, aunque tenga al lado una diminuta', () => {
  assert.deepEqual(readTouch(map, 399, 200, 0.7), { zone: 6, zoom: 1 }, 'la casilla mide 70 px: junto al islote, pero dentro de ella');
  const africa = built.find(([id]) => id === 'mundo-continentes');
  if (africa) { const [, m] = africa, n = catalog['mundo-continentes'].zones.africa; assert.deepEqual(readTouch(m, n.x, n.y, 328 / m.w), { zone: n.n, zoom: 1 }); }
});

test('en el mapa del tiempo, tocar un símbolo elige su zona, y nunca la de al lado', () => {
  const [, m] = built.find(([id]) => id === 'mapa-tiempo') ?? [];
  for (const [key, zone] of Object.entries(catalog['mapa-tiempo']?.zones ?? {})) for (const [scale, precise] of [[1.2, true], [328 / 640, false]]) {
    let right = 0, wrong = 0, all = 0;
    for (let dx = -20; dx <= 20; dx += 4) for (let dy = -20; dy <= 20; dy += 4) {      // el símbolo queda a la izquierda del centro (tools/images/maps/mapa-tiempo.mjs)
      if (Math.hypot(dx, dy) > 20) continue;
      const got = readTouch(m, zone.x - 23 + dx, zone.y - 6 + dy, scale, { precise }).zone;
      all += 1; right += got === zone.n; wrong += got !== null && got !== zone.n;      // la punta de una nube puede quedar en el mar: ahí no pasa nada
    }
    assert.ok(right / all > 0.7 && wrong / all < 0.03, `${key}: ${right} bien y ${wrong} mal de ${all}`);
  }
});

test('el símbolo de unas islas, que está en el agua, también vale (la tormenta de Baleares)', () => {
  const islands = readyMap({ ...mapFile, zones: [{ n: 1, d: 'M10,10L30,10L30,30L10,30ZM150,10L170,10L170,30L150,30Z', x: 90, y: 60, r: 10, say: 'islas', to: [0, 2, 0, 0] }, { n: 2, d: 'M300,200L400,200L400,300L300,300Z', x: 350, y: 250, r: 50, say: 'tierra', to: [0, 0, 0, 1] }] });
  assert.ok(distanceTo(islands.zones[0], 90, 60) > 0);
  for (const precise of [true, false]) {
    assert.equal(readTouch(islands, 100, 65, 2, { precise }).zone, 1);
    assert.equal(readTouch(islands, 90, 180, 2, { precise }).zone, null);
  }
});

test('con las flechas se llega a todas las zonas desde la primera que se señala', () => {
  for (const [id, m] of [['prueba', map], ...built]) {
    const seen = new Set([middleZone(m)]);
    for (const n of seen) for (const to of m.byNumber.get(n).to.slice(0, DIRECTIONS.length)) if (to) seen.add(to);
    assert.equal(seen.size, m.zones.length, id);
  }
});

test('los nombres no se salen del marco ni se pisan; si no caben, se quedan las que mandan', () => {
  const frame = { w: 370, h: 300 };
  const tag = (x, y, extra = {}) => ({ x, y, w: 130, h: 34, up: 46, side: 20, down: 2, ...extra });
  const hits = (a, b) => a.x < b.x + 130 && b.x < a.x + 130 && a.y < b.y + 34 && b.y < a.y + 34;
  for (const [a, b] of [[[185, 40], [95, 60]], [[5, 5], [60, 20]], [[365, 295], [330, 280]], [[180, 150], [200, 160]]]) {
    const spots = placeTags([tag(...a, { must: true }), tag(...b, { must: true })], frame);
    for (const spot of spots) assert.ok(spot.x >= 0 && spot.y >= 0 && spot.x + 130 <= frame.w && spot.y + 34 <= frame.h, JSON.stringify(spot));
    assert.ok(!hits(...spots), `${a} y ${b}: ${JSON.stringify(spots)}`);
  }
  const crowd = placeTags(Array.from({ length: 30 }, (_, i) => tag(20 + (i % 6) * 65, 20 + Math.floor(i / 6) * 60, { must: i === 0 })), frame);
  assert.ok(crowd[0] && crowd.includes(null), 'sobran nombres: algunos no se ponen');
});

test('al fallar de cerca, el mapa se acerca solo si las dos zonas caben enteras', () => {
  const zone = (x, y, r) => ({ x, y, r, box: [x - r, y - r, x + r, y + r] });
  assert.equal(closerLook(map, zone(100, 100, 30), zone(400, 300, 30), 0.7), null, 'están lejos: se ven bien');
  const view = closerLook(map, zone(230, 200, 30), zone(290, 200, 30), 0.7);
  assert.ok(view.zoom > 1 && inside(view, map));
  assert.equal(closerLook(map, zone(230, 200, 30), zone(290, 200, 220), 0.7), null, 'una es enorme: el mapa entero');
});

test('en voz alta se lee el enunciado y nada más', () => {
  const said = tts.speakFormat.call({ speak: (text) => text }, { t: 'tap', q: 'Toca Galicia.', map: { src: '/maps/0123456789ab.json', w: 1, h: 1, pin: null } });
  assert.equal(said, 'Toca Galicia.');
});

test('el archivo que baja el navegador no dice cómo se llama ninguna zona', () => {
  for (const [id, entry] of Object.entries(catalog)) {
    const text = readFileSync(new URL(`public/maps/${entry.f}`, root), 'utf8');
    const { zones, alt } = JSON.parse(text);
    if (entry.told) continue;                                      // los rótulos ya se leen en el propio dibujo
    const said = [alt, ...zones.map((zone) => zone.say)].join(' ').toLowerCase();
    for (const [key, { name }] of Object.entries(entry.zones)) if (name.length > 5) assert.ok(!said.includes(name.toLowerCase()), `${id}: «${name}» (${key})`);
  }
});

test('en los deberes no hay reloj: pasar una pregunta no dice que se acabó el tiempo', async () => {
  const { explainTitle } = await import('../../public/js/views/partida/textos.js');
  assert.equal(explainTitle({ timedOut: true }, { t: 'tap' }, { calm: true }), 'Sin contestar. Mira:');
  assert.equal(explainTitle({ timedOut: true }, { t: 'tap' }), 'Se acabó el tiempo. Mira:');
});

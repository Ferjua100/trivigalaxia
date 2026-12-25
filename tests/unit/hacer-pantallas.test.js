// Poner el reloj y pagar en pantalla (docs/HACER.md §7-§9): las cuentas de los tamaños (public/js/ui/pay-fit.js) con todos los monederos del juego, que
// la voz no diga nada de más y que cada sitio que enseña una pregunta conozca los dos tipos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import { tts } from '../../public/js/core/tts.js';
import { publicHands } from '../../shared/hands.js';
import { HAND_MADE } from '../hacer-kit.js';

const root = new URL('../../', import.meta.url), read = (path) => readFileSync(new URL(path, root), 'utf8');
const FAKE = { '/js/art/escalera.js': 'data:text/javascript,export const ladderIcon = () => null', '/js/core/dom.js': 'data:text/javascript,export const fmtNumber = String, pick = (list) => list[0], h = () => null, s = () => null' };
const place = (spec, from) => (spec.endsWith('core/dom.js') && from?.includes('/public/js/ui/') ? FAKE['/js/core/dom.js'] : FAKE[spec] ?? (spec.startsWith('/shared/') ? new URL(`.${spec}`, root).href : spec.startsWith('/js/') ? new URL(`public${spec}`, root).href : spec));
registerHooks({ resolve: (spec, context, next) => next(place(spec, context.parentURL), context) });
const { TOUCH, fitPurse, fitTray, flowHeight, groupBox, pileBox } = await import('../../public/js/ui/pay-fit.js');

const purses = readdirSync(new URL('content/hands-questions/', root)).flatMap((file) => JSON.parse(read(`content/hands-questions/${file}`)).questions).concat(HAND_MADE).filter((q) => q.t === 'pay').map((q) => ({ q, purse: publicHands(q).purse }));
const GAP = 8, boxesFit = (boxes, width) => boxes.every((box) => box.w <= width + 0.5);

test('el monedero cabe con la bandeja y ninguna de sus piezas baja de 44 píxeles', () => {
  assert.ok(purses.length > 5);
  for (const { q, purse } of purses) for (const [width, height] of [[318, 300], [350, 470], [440, 300], [700, 900], [900, 640]]) {
    const values = purse.map(([value]) => value), { unit, purse: tall } = fitPurse(values, { width, height, gap: GAP }), boxes = values.map((value) => pileBox(value, unit)), what = `${q.id} en ${width}×${height}`;
    assert.ok(boxes.every((box) => Math.min(box.w, box.h) >= TOUCH) && boxesFit(boxes, width), what);
    assert.ok(tall <= height - 44, `${what}: queda sitio para la bandeja (${tall})`);
  }
  const values = [200, 100, 50, 20, 10], board = fitPurse(values, { width: 640, height: 540, gap: GAP }, { tray: false });
  assert.ok(board.unit > fitPurse(values, { width: 640, height: 540, gap: GAP }).unit, 'en la pizarra, sin bandeja, más grandes');
});

test('en la bandeja caben todas las piezas del monedero: primero se juntan y luego encogen', () => {
  for (const { q, purse } of purses) for (const [width, height] of [[318, 150], [350, 220], [700, 400]]) {
    const { unit, lean, touch, tight } = fitTray(purse, { width, height, gap: GAP, unit: 70 }), boxes = purse.map(([value, n]) => groupBox(value, n, unit, lean, touch));
    assert.ok(unit <= 70 && lean > 0 && touch >= 33 && (touch === TOUCH || tight), q.id);
    assert.ok(boxesFit(boxes, width) && flowHeight(boxes, width, GAP) <= height, `${q.id} en ${width}×${height}`);
  }
  for (const { q, purse } of purses) for (const [value, n] of purse) for (const [width, height] of [[318, 150], [350, 220], [700, 400]]) {      // un montón entero de la misma, bien separadas si se puede
    const { unit, lean, touch } = fitTray([[value, n]], { width, height, gap: GAP, unit: 110, apart: true });
    assert.ok(boxesFit([groupBox(value, n, unit, lean, touch)], width), `${q.id}: ${n} de ${value} se salen de la bandeja en ${width}×${height}`);
  }
  assert.ok(boxesFit([groupBox(20000, 24, ...Object.values(fitTray([[20000, 24]], { width: 200, height: 40, gap: GAP, unit: 60 })))], 200), 'ni en el peor de los casos');
  const few = fitTray([[200, 1], [20, 2]], { width: 400, height: 90, gap: GAP, unit: 80 }), apart = fitTray([[200, 1], [20, 2]], { width: 400, height: 90, gap: GAP, unit: 80, apart: true });
  assert.equal(few.unit, 80); assert.ok(few.lean < 80 && apart.lean > 80, 'la forma buena, si hay sitio, sin montar una moneda en otra');
  assert.equal(fitTray([], { width: 300, height: 100, gap: GAP, unit: 60 }).lean, 0);
  assert.equal(fitTray([[490, 1]], { width: 300, height: 100, gap: GAP, unit: 60 }).lean, 0, 'con algo que no es una moneda termina, no se queda dando vueltas');
});

test('al leer en voz alta solo se lee el enunciado', () => {
  const said = []; const speak = tts.speak; tts.speak = (text) => { said.push(text); return true; };
  try { for (const q of HAND_MADE) tts.speakFormat({ ...q, hands: publicHands(q) }, { force: true }); } finally { tts.speak = speak; }
  assert.equal(said.length, HAND_MADE.length);
  said.forEach((text, i) => { const { q, a, x } = HAND_MADE[i]; assert.ok(!text.includes(x)); assert.ok(!Array.isArray(a) || q.includes(a[0]) || !text.includes(a[0])); assert.equal(text.replace(/\W/g, '').slice(0, 8), q.replace(/\W/g, '').slice(0, 8)); });
});

test('cada sitio que distingue los tipos de pregunta conoce estos dos', () => {
  for (const file of ['partida', 'partida/textos', 'sala/juego', 'viaje-sala/pregunta', 'ayuda/prueba', 'paquetes/comun', 'paquetes/importar', 'dev-kit']) assert.match(read(`public/js/views/${file}.js`), /['"]?clock['"]?[\s\S]*['"]?pay['"]?/, file);
  for (const file of ['clase/proy-juego', 'clase/lineas', 'clase/informe', 'clase/dibujo', 'mis-clases/profe-ficha', 'sala/final']) assert.match(read(`public/js/views/${file}.js`), /isHands|withHands|HandsThumb/, file);
  assert.match(read('public/index.html'), /css\/hands\.css/);
});

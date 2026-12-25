// Quién sale en cada pantalla (docs/GUIAS.md §2): el guía elegido donde se juega; Lumi, siempre, donde se enseña, se cuida o se avisa.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { GUIDES } from '../../shared/guides.js';

const JS = new URL('../../public/js/', import.meta.url);
const lee = (f) => readFileSync(new URL(f, JS), 'utf8');
const todos = readdirSync(JS, { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.js'));
/** Los que empiezan así: 'views/paquetes' vale por la pantalla y por sus piezas. */
const de = (...prefijos) => prefijos.flatMap((p) => { const hay = todos.filter((f) => f === `${p}.js` || f.startsWith(`${p}/`)); assert.ok(hay.length, `no existe ${p}`); return hay; });
const GUIA = /\b(guideEl|createGuide|guideMapEl|guideName|GuideSays|GuideSwitch)\b/, LUMI = /\b(lumiEl|createMascot|lumiMapEl)\b/;

const DE_LUMI = de('views/portada', 'views/registro', 'views/tutorial', 'views/cruci-partida/tutorial', 'views/ayuda', 'online/cruci-message', 'core/fallback',
  'views/adultos', 'views/panel-profe', 'views/paquetes', 'views/paquete-editor', 'views/clase', ...todos.filter((f) => f.startsWith('views/mis-clases/profe-')).map((f) => f.slice(0, -3)));

test('donde se enseña, se cuida o se avisa, siempre Lumi', () => {
  for (const f of DE_LUMI) assert.doesNotMatch(lee(f), GUIA, f);
});

test('ahí, también en las ilustraciones y en la tarjeta de pregunta', () => {
  for (const f of DE_LUMI) {
    for (const [, resto] of lee(f).matchAll(/\bEmptyState\(\{([\s\S]{0,400})/g)) assert.match(resto, /guide: 'lumi'|kind: [^,]*'(conexion|error)'|\bart: /, `${f}: EmptyState({${resto.slice(0, 70)}…`);
    for (const [, resto] of lee(f).matchAll(/\bQuestionCard\(\{([\s\S]{0,400})/g)) assert.match(resto, /guide: 'lumi'/, `${f}: QuestionCard({${resto.slice(0, 70)}…`);
  }
});

test('donde se juega, el guía elegido y no Lumi a mano', () => {
  const juego = de('views/inicio', 'views/modos', 'views/partida', 'views/resultados', 'views/reto-diario', 'views/repaso', 'views/escalera/pausa', 'ui/trivia', 'ui/progress', 'ui/rewards', 'ui/resting',
    'ui/cruci-board', 'art/crucigramas/tablero', 'art/crucigramas/atlas', 'art/crucigramas/portal', 'views/cruci-inicio', 'views/cruci-diario', 'views/cruci-envios', 'views/cruci-mensaje', 'views/cruci-online', 'views/cruci-cola',
    'views/cruci-partida', 'views/cruci-sala/juego', 'views/cruci-sala/espera', 'views/cruci-sala/final', 'views/online', 'views/cola', 'views/sala/lobby', 'views/sala/juego', 'views/sala/final', 'views/amigos', 'online/gifts',
    'views/recompensa-diaria', 'views/misiones', 'views/logros', 'views/estadisticas', 'views/cofres', 'views/ruleta', 'views/tienda', 'views/niveles/comun', 'views/perfil', 'views/mis-clases/alumno').filter((f) => f !== 'views/cruci-partida/tutorial.js');
  for (const f of juego) assert.doesNotMatch(lee(f), LUMI, f);
});

test('la llegada de un guía no se queda encima de la partida siguiente', () => {
  for (const sala of ['sala', 'cruci-sala']) assert.match(lee(`views/${sala}/final.js`), /guideNews\([^;]*\{ signal: /, `${sala}: si empieza otra con la ventana abierta, se quita`);
});

test('con Lumi no se baja el dibujo ni las frases de nadie: solo se piden al vuelo', () => {
  const uno = new RegExp(`from '[^']*/guias/(frases/)?(${GUIDES.map((g) => g.id).join('|')})\\.js'`);
  for (const f of todos) assert.doesNotMatch(lee(f), uno, f);
  assert.doesNotMatch(readFileSync(new URL('../index.html', JS), 'utf8'), /\/guias\//);
});

test('en una partida, el guía se ve también en el móvil y la tableta', () => {
  for (const f of ['views/partida.js', 'views/sala/juego.js']) assert.match(lee(f), /perchGuide\(ctx, lumi, card, layout\.side\)/, f);
  // el punto en que aparece el hueco lateral es el mismo en la hoja y en el código
  const css = readFileSync(new URL('../css/hub.css', JS), 'utf8'), [, ancho] = lee('ui/guides.js').match(/WIDE = '(\(min-width: [\d.]+rem\))'/);
  assert.ok(css.includes(`@media ${ancho} { .gplay__side { display: block`), ancho);
});

test('una hoja de estilos que falla se vuelve a pedir la próxima vez', async () => {
  const links = [];
  const nodo = () => { const on = {}; return { on, addEventListener: (t, fn) => { on[t] = fn; }, remove() { links.splice(links.indexOf(this), 1); }, getAttribute() { return this.href; } }; };
  const antes = globalThis.document;
  globalThis.document = { createElement: nodo, querySelectorAll: () => links, head: { appendChild: (l) => links.push(l) }, documentElement: { classList: { contains: () => false } }, addEventListener() {} };
  globalThis.window ??= globalThis; globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
  try {
    const { useCss } = await import('../../public/js/core/dom.js');
    const uno = useCss('/x.css'); links[0].on.error(); await uno;
    assert.equal(links.length, 0, 'el <link> roto se quita');
    const dos = useCss('/x.css'); assert.equal(links.length, 1); links[0].on.load(); await dos;
    assert.equal(useCss('/x.css'), dos, 'la buena no se repite');
  } finally { globalThis.document = antes; }
});

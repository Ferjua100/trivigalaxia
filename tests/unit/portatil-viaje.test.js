// El Gran Viaje, las cartas y el ajedrez en los portátiles del cole, que con la barra del navegador puesta se quedan en 1366×657, 1366×600 o
// 1280×585: las respuestas, el reloj y el botón principal se ven sin bajar, al fallar se ve cuál era la buena y por qué, y los nombres salen
// enteros. Las páginas de muestra (public/dev) en un navegador de verdad: sin Playwright se salta (PLAYWRIGHT_DIR). La primera no lo necesita.
import test from 'node:test';
import assert from 'node:assert/strict';
import { minutesOf, defaultConfig, MINIS } from '../../shared/tablero/online.js';
import { muestra, OPTS } from '../navegador-kit.js';

const SIZES = [[1366, 657], [1366, 600], [1280, 585]];
const pic = (src, w, h) => ({ src: `/img/q/${src}.svg`, w, h });
const base = { packId: 'historia', d: 3, options: null, image: null, optionImages: null, map: null, sound: null };
/** Las dos que más sitio piden: cuatro respuestas largas con dibujo, y ordenar cinco dibujos. */
const ASK = [
  { answers: '.via-q .answer', mine: 0, q: { ...base, id: 'p-1', t: 'multiple', q: '¿Qué mitad completa el dibujo para que sea simétrico?', options: ['Punta arriba, con la primera fila de 3', 'Punta arriba, pegada a la línea roja', 'Punta arriba, lejos de la línea roja', 'Con la punta abajo'], image: { ...pic('db508f6a4f75', 416, 316), alt: 'Medio dibujo' }, optionImages: ['8f553cfdb423', 'c94f94298bad', 'f40c8438f032', '359316964953'].map((s) => pic(s, 216, 316)) },
    solution: { correctAnswer: 1, explanation: 'La otra mitad es como el reflejo en un espejo puesto en la línea roja: fila a fila, los mismos cuadritos.' } },
  { answers: '.via-q .fmt-card--o', mine: [0, 2, 4, 1, 3], q: { ...base, id: 'p-2', t: 'order', q: 'Ordena las banderas del país que está más al oeste al que está más al este', items: [['Italia', '03ec4432a353'], ['Japón', 'aef87b351f1b'], ['Turquía', 'd3d6fc6829e4'], ['Portugal', 'cd9efa33923e'], ['India', '82d5cf81b6fa']].map(([text, s]) => ({ text, image: pic(s, 640, 427) })), ends: ['Oeste', 'Este'] },
    solution: { correctAnswer: [3, 0, 2, 4, 1], explanation: 'Portugal da al Atlántico. Japón está en el otro extremo, en el Pacífico.' } },
];

/** Lo que no se ve de esos selectores: fuera de la ventana, cortado o detrás de otra cosa. `[]` = todo a la vista. */
const hidden = (page, wanted) => page.evaluate((list) => {
  const bad = [];
  for (const sel of list) {
    const nodes = [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length);
    if (!nodes.length) bad.push(`${sel}: no está`);
    for (const e of nodes) {
      const r = e.getBoundingClientRect(), what = `${sel} «${e.textContent.trim().slice(0, 24)}»`, at = document.elementFromPoint(r.left + r.width / 2, Math.min(innerHeight - 1, r.bottom - Math.min(8, r.height / 2)));
      if (r.top < 0 || r.bottom > innerHeight + 1 || r.left < 0 || r.right > innerWidth + 1) bad.push(`${what}: fuera (${Math.round(r.top)}-${Math.round(r.bottom)} de ${innerHeight})`);
      else if (!at || !(e.contains(at) || at.contains(e))) bad.push(`${what}: tapado por ${at?.getAttribute('class')}`);
    }
  }
  return bad;
}, wanted);
/** Los nombres que acaban en puntos suspensivos o cortados. */
const cut = (page, sel) => page.evaluate((s) => { const all = [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length); return all.length ? all.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent) : ['no hay nombres']; }, sel);
/** Cada tamaño, sin bajar nada: `wanted` se ve y `also` no dice nada malo. */
async function seen(page, wanted, where, also = null) {
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => new Promise((done) => { scrollTo(0, 0); requestAnimationFrame(() => requestAnimationFrame(done)); }));
    await page.waitForTimeout(150);
    assert.deepEqual([...await hidden(page, wanted), ...(await also?.() ?? [])], [], `${where} a ${width}×${height}`);
  }
}

test('los minijuegos dan tiempo con un panel táctil, y lo que dura la partida cuenta con ello', () => {
  assert.deepEqual([MINIS.estrellas.playMs, MINIS.luces.playMs, MINIS.fila.playMs], [28_000, 18_000, 40_000]);
  assert.equal(minutesOf(defaultConfig(), 3, 6), 50);
});

test('El Gran Viaje: pregunta, solución, pasaportes, final y minijuegos, enteros en un portátil', OPTS, async (t) => {
  const m = await muestra(t, { width: 1366, height: 657, extra: '&quieto=1&seis=1' }); if (!m) return;
  const { page, fallos, url } = m, open = async (path, sel) => { await page.goto(new URL(path, url).href); await page.waitForSelector(sel, { timeout: 30_000 }); await page.waitForTimeout(400); };
  await page.waitForTimeout(500);
  await page.evaluate((names) => document.querySelectorAll('.tb-pass').forEach((e, i) => { e.classList.toggle('es-largo', names[i].length > 8); e.querySelector('.tb-pass__name').textContent = names[i]; }), ['NoraEstrellada', 'HugoMarciano77', 'VeraLunaLlena', 'IzanGalaxia', 'AlmaNube', 'LeoCometa']);
  await seen(page, ['.tb-pass__name'], 'seis pasaportes', () => cut(page, '.tb-pass__name'));

  for (const [i, x] of ASK.entries()) for (const phase of ['pregunta', 'solucion']) {
    await page.evaluate(({ x, phase, seq }) => {
      const { E, enviar } = window.muestra, g = structuredClone(E[phase]); g.game.seq = seq; g.game.events = []; g.game.ms = 60_000; g.game.question.try = seq;
      if (phase === 'pregunta') { g.game.endsAt += 60_000; g.you.question = { q: x.q, answer: null, taken: false, solution: null, correct: null, before: null }; }
      else { g.game.question.right = false; g.game.question.next = 'segunda'; g.you.question = { q: x.q, answer: x.mine, taken: true, solution: x.solution, correct: false, before: null }; }
      enviar(g);
    }, { x, phase, seq: 100 + i * 2 + (phase === 'solucion') });
    await page.waitForSelector(phase === 'pregunta' ? x.answers : '.via-q .qcard__explain'); await page.waitForTimeout(1300);
    await seen(page, phase === 'pregunta' ? ['.via-q .qcard__text', x.answers, '.via-q .timer-ring'] : ['.via-q .qcard__explain', x.answers, '.via-seguir .btn'], `${phase} de ${x.q.t}`);
  }

  await open('/dev/viaje-sala.html?ver=fin&quieto=1&soy=u2', '[data-act=salir]');
  await seen(page, ['[data-act=salir]', '.via-final__estado'], 'el final de quien no manda');
  await open('/dev/viaje-minis.html?quieto=1&barra=0&juego=cielo&fase=solucion&d=2&n=4', '.vm-sol__item');
  await seen(page, ['.vm-sol__item'], 'las soluciones de «Encender el cielo»');
  assert.deepEqual(fallos, []);
});

test('cartas y ajedrez: lo que hay que pulsar se ve sin bajar, y los nombres salen enteros', OPTS, async (t) => {
  const m = await muestra(t, { width: 1366, height: 657, extra: '&quieto=1' }); if (!m) return;
  const { page, fallos, url } = m, open = async (path, sel) => { await page.goto(new URL(path, url).href); await page.waitForSelector(sel, { timeout: 30_000 }); await page.waitForTimeout(400); };
  await open('/dev/clasicos-mesa.html?ver=tutorial&tipo=all&quieto=1', '.modal .btn--primary');
  await seen(page, ['.modal .btn--primary'], 'el tutorial', () => page.evaluate(() => [...document.querySelectorAll('.modal, .modal__body')].filter((e) => e.scrollHeight > e.clientHeight + 4 && getComputedStyle(e).overflowY !== 'visible').map((e) => `${e.className} pide bajar ${e.scrollHeight - e.clientHeight}`)));
  await open('/dev/ajedrez-mesa.html?repasar=1&quieto=1', '.re-quien b');
  await page.evaluate(() => { const [a, b] = document.querySelectorAll('.re-quien b'); a.textContent = 'HugoMarciano77'; b.textContent = 'VeraLunaLlena'; });
  await seen(page, ['.re-quien b'], 'repasar una partida de ajedrez', () => cut(page, '.re-quien b'));
  // la última: esta página deja puesto el service worker, y las que vinieran detrás darían «planeta no encontrado»
  await open('/dev/clasicos.html?ver=sala&ej=espera-calculo&quieto=1', '.cla-pie .btn');
  await seen(page, ['.cla-pie .btn'], 'la espera de una mesa');
  assert.deepEqual(fallos, []);
});

// La pregunta en los portátiles del cole, que con la barra del navegador puesta se quedan en 1366×657, 1366×600 o 1280×585: mientras corre el
// tiempo, el enunciado, las respuestas, los comodines y «Comprobar» se ven a la vez y nada los tapa; al fallar, la buena, su explicación y
// «Siguiente». Todo sin bajar la página (docs/CLIENT.md §6.18 bis). Un navegador de verdad: sin Playwright se salta (PLAYWRIGHT_DIR).
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeQuestions, startTestServer } from '../helpers.js';
import { abrir, OPTS } from '../navegador-kit.js';
import { privateRoom, startOnlineServer, waitRoom } from '../rt-kit.js';
import { DIFFICULTIES } from '../../shared/constants.js';
import { secondsHint } from '../../shared/tiempos.js';

const SIZES = [[1366, 657], [1366, 600], [1280, 585]];
const PURSE = '10e+5e+2x2e+2x1e+2x50c+3x20c+2x10c+2x5c';
/** Largas de verdad: así son las de 5.º y 6.º. */
const QUESTIONS = [
  { t: 'multiple', q: 'Al acabar la primera vuelta al mundo, navegando siempre hacia el oeste, la tripulación de Elcano había contado un día de menos. ¿Por qué?', a: 0,
    o: ['Iban en el mismo sentido que el Sol', 'Se quedaron dormidos un día entero', 'Olvidaron que era año bisiesto', 'En el mar los días duran la mitad'], x: 'Persiguiendo al Sol, cada día se alarga un poquito. En una vuelta entera, los poquitos suman 24 horas.' },
  { t: 'truefalse', q: 'Si sumas los ángulos de un triángulo cualquiera, sea grande o pequeño, siempre sale lo mismo: ciento ochenta grados.', a: true, x: 'Recorta las tres esquinas de un triángulo de papel y júntalas: forman una línea recta, que son 180 grados. Prueba con otro.' },
  { t: 'match', q: 'Une cada animal con lo que nos da en la granja.', l: ['Gallina', 'Oveja', 'Vaca', 'Abeja'], r: ['Huevos', 'Lana', 'Leche', 'Miel'], x: 'La abeja también trabaja en la granja: lleva el polen de flor en flor.' },
  { t: 'write', kind: 'number', q: 'Un tren sale con 128 viajeros. En la primera parada bajan 35 y suben 47. ¿Cuántos viajeros lleva ahora?', a: '140', unit: 'viajeros', x: 'Primero quita los que bajan: 93. Después suma los que suben: 140.' },
  { t: 'clock', q: 'Son las 3:40. Pon la hora de dentro de 50 minutos.', base: '3:40', shift: 50, a: ['4:30'], x: 'Con 20 minutos llegas a las 4 en punto. Te quedan 30: las cuatro y media.' },
  { t: 'pay', q: 'Un juego de mesa cuesta 18,95 €. Paga justo.', a: 1895, purse: PURSE, x: 'Empieza por la pieza más grande que quepa, y ve bajando.' },
].map((q, i) => ({ id: `alfa-1-${['030', '001', '201', '202', '501', '502'][i]}`, d: 1, ...q }));
const of = (...kinds) => QUESTIONS.filter((q) => kinds.includes(q.t));
const PACKS = [{ id: 'alfa', questions: makeQuestions('alfa').map((q) => QUESTIONS.find(({ id }) => id === q.id) ?? q), formatQuestions: of('match', 'write'), handsQuestions: of('clock', 'pay') }, { id: 'beta' }];

/** Lo que no se ve: fuera de la ventana, o detrás de otra cosa justo en su centro (la franja opaca del pie). `[]` = todo a la vista. */
const hidden = (page, wanted) => page.evaluate((list) => {
  const bad = [];
  for (const sel of list) {
    const nodes = [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length);
    if (!nodes.length) bad.push(`${sel}: no está`);
    for (const e of nodes) {
      const r = e.getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, Math.min(innerHeight - 1, r.bottom - Math.min(8, r.height / 2)));
      if (r.top < 0 || r.bottom > innerHeight + 1 || r.left < 0 || r.right > innerWidth + 1) bad.push(`${sel}: fuera (${Math.round(r.top)}-${Math.round(r.bottom)} de ${innerHeight})`);
      else if (!at || !(e.contains(at) || at.contains(e))) bad.push(`${sel}: tapado por ${at?.className}`);
    }
  }
  if (scrollY) bad.push(`bajada ${scrollY}`);
  return [...new Set(bad)];
}, wanted);
const settle = (page) => page.evaluate(() => new Promise((ok) => { let n = 6; const tick = () => { n -= 1; if (n) requestAnimationFrame(tick); else ok(); }; tick(); }));
async function everySize(page, wanted, what, bad) {
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height }); await settle(page);
    const out = await hidden(page, wanted);
    if (out.length) bad.push(`${what} a ${width}×${height}: ${out.join(' · ')}`);
  }
}

const PIECES = { multiple: '.answers .answer', truefalse: '.truefalse .answer', match: '.fmt-card', write: '.fmt--write :is(input, .fmt-key)', clock: '.clk__tools .btn', pay: '.pay-pile:not(.is-empty)' };
/** Una respuesta mala para cada una. */
const WRONG = { multiple: 1, truefalse: false, match: [1, 2, 3, 0], write: '139', clock: 300, pay: [1000] };

test('en una partida: a la vez la pregunta, las respuestas y el botón; y al fallar, la buena, por qué y «Siguiente»', OPTS, async (t) => {
  const srv = await startTestServer({ packs: PACKS });
  t.after(() => srv.close());
  const ana = await srv.registerUser({ grade: 5 }), { questions, packs } = srv.services, bad = [];
  questions.pickQuestions = ({ excludeIds = [] }) => { const one = QUESTIONS.find(({ id }) => !excludeIds.includes(id)) ?? QUESTIONS[0]; return [packs.get('alfa').questions.find((q) => q.id === one.id)]; };
  const page = await abrir(t, srv, ana, '#/', { width: 1366, height: 657 }); if (!page) return;
  await page.waitForFunction(() => document.querySelector('#app')?.children.length);
  await page.evaluate(async () => { const { startGame } = await import('/js/core/launch.js'); await startGame({ path: '/jugar', navigate: (to) => { location.hash = `#${to}`; } }, { mode: 'classic', packIds: ['alfa'], difficulty: 1 }); });
  for (const { t: kind, q } of QUESTIONS) {
    await page.waitForFunction((text) => document.querySelector('.qcard__text')?.textContent.replace(/\s/g, ' ') === text && !document.querySelector('.partida.is-next'), q);
    const piece = page.locator(PIECES[kind]).first(), board = !['multiple', 'truefalse'].includes(kind);
    await piece.waitFor(); await page.waitForFunction((s) => !document.querySelector(s)?.disabled, PIECES[kind]);
    await everySize(page, ['.qcard__text', PIECES[kind], '.timer-ring', '.partida-pw', ...(board ? ['.fmt__check'] : [])], kind, bad);
    await page.evaluate(([k, value]) => {
      if (k === 'multiple') return document.querySelector('.partida .answers').press(document.querySelectorAll('.partida .answers .answer')[0].textContent.includes('mismo sentido') ? 1 : 0);
      if (k === 'truefalse') return document.querySelector('.truefalse').press(value);
      const host = document.querySelector('.partida .fmt-host'); host.setValue(value); return host.check();
    }, [kind, WRONG[kind]]);
    await page.waitForSelector('.partida.is-next .qcard__explain:not([hidden])'); await page.waitForFunction(() => !document.querySelector('.fx-verdict, .verdict'), null, { timeout: 5000 }).catch(() => {});
    await everySize(page, ['.qcard__explain', '.gplay__bottom > .btn', board ? PIECES[kind].split(' ')[0].replace(/^\.(clk__tools|pay-pile.*)$/, '.hnd-say').replace('.fmt--write', '.fmt--write.is-revealed') : '.answer.is-correct'], `${kind}, corregida`, bad);
    await page.setViewportSize({ width: 1366, height: 657 });
    await page.locator('.gplay__bottom > .btn:visible').last().click();
  }
  assert.deepEqual(bad, []); assert.deepEqual(page.fallos, []);
});

test('si la explicación no cabe ni recogiéndolo todo, la página baja sola lo justo para verla', OPTS, async (t) => {
  const srv = await startTestServer({ packs: PACKS });
  t.after(() => srv.close());
  const ana = await srv.registerUser({ grade: 5 }), { questions, packs } = srv.services;
  questions.pickQuestions = () => [packs.get('alfa').questions.find((q) => q.id === QUESTIONS[0].id)];
  const page = await abrir(t, srv, ana, '#/', { width: 1280, height: 585 }); if (!page) return;
  await page.waitForFunction(() => document.querySelector('#app')?.children.length);
  await page.evaluate(async () => { document.documentElement.classList.add('large-text'); const { startGame } = await import('/js/core/launch.js'); await startGame({ path: '/jugar', navigate: (to) => { location.hash = `#${to}`; } }, { mode: 'classic', packIds: ['alfa'], difficulty: 1 }); });
  await page.waitForFunction(() => document.querySelector('.answers .answer:not([disabled])'));
  await page.addStyleTag({ content: '.qcard__explain { min-height: 22rem; }' });      // más larga que ninguna
  await page.evaluate(() => { const list = [...document.querySelectorAll('.answers .answer')]; list.find((b) => !b.textContent.includes('mismo sentido')).click(); });
  await page.waitForSelector('.partida.is-next .qcard__explain:not([hidden])'); await page.waitForTimeout(700);
  const seen = await page.evaluate(() => { const top = document.querySelector('.gplay__bottom').getBoundingClientRect().top; return { y: scrollY, right: top - document.querySelector('.answer.is-correct').getBoundingClientRect().bottom, why: top - document.querySelector('.qcard__explain').getBoundingClientRect().bottom, next: innerHeight - document.querySelector('.gplay__bottom > .btn:not([hidden])').getBoundingClientRect().bottom }; });
  assert.ok(seen.y > 0 && seen.right >= 0 && seen.why >= 0 && seen.next >= 0, JSON.stringify(seen));
});

test('en una sala, pagando: el pie no tapa las monedas', OPTS, async (t) => {
  const srv = await startOnlineServer({ packs: PACKS, timings: { secondMs: 5000, revealMs: 30_000 } }), bad = [];
  t.after(() => srv.close());
  srv.services.questions.pickQuestions = () => [{ ...srv.services.packs.get('alfa').questions.find((q) => q.id === QUESTIONS[5].id), packId: 'alfa' }]; srv.online.rng.shuffle = (list) => [...list];
  const [ana, leo] = [await srv.player({ formats: 3 }), await srv.player({ formats: 3 })], code = await privateRoom(ana, [leo], { questionCount: 5 });
  leo.ws.send({ t: 'room_ready', ready: true }); await waitRoom(ana.ws, (r) => r.players.some((p) => p.ready));
  const page = await abrir(t, srv, leo, `#/sala/${code}`, { width: 1366, height: 657 }); if (!page) return;
  await page.waitForTimeout(1200); ana.ws.send({ t: 'room_start' }); await page.waitForSelector('.pay-pile', { timeout: 20_000 }); await page.waitForTimeout(900);
  await everySize(page, ['.qcard__text', '.pay-pile:not(.is-empty)', '.fmt__check'], 'sala', bad);
  assert.deepEqual(bad, []);
  await page.locator('.pay-pile').first().click(); await page.keyboard.press('c');
  await page.waitForSelector('.fmt.is-locked, .fmt.is-revealed');      // «C» comprueba, aunque el foco siga en la moneda
  assert.deepEqual(page.fallos, []);
});

test('Difícil da 20 segundos, y las salas dicen qué quiere decir cada tiempo', () => {
  assert.equal(DIFFICULTIES[3].seconds, 20);
  assert.match(secondsHint(10), /muy rápido.*20/); for (const n of [15, 20, 25, 30]) assert.ok(secondsHint(n), String(n));
});

// «Dibuja y adivina»: LA MESA en un navegador de verdad (docs/DIBUJA.md §14.2 y §18.2). Lo que ve cada pantalla sale de las reglas; de mentira solo es la conexión
// (dibuja-mesa-navegador.kit.js). Que la hoja no se mueva mientras se dibuja, que no se pierda una letra al escribir, y que cada momento se entienda y se pueda hacer.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { OPTS } from '../navegador-kit.js';
import { EXAMPLES } from '../fixtures/dibuja-ejemplos.js';
import { abrirNavegador } from './dibuja-mesa-navegador.kit.js';

const O = { ...OPTS, timeout: 110_000 };
let nav = null;
before(async () => { if (!OPTS.skip) nav = await abrirNavegador().catch(() => null); });
after(() => nav?.cerrar());
async function abrir(t, o) {
  if (!nav) { t.skip('Playwright no tiene navegador'); return null; }
  const p = await nav.pagina(o); t.after(() => p.context.close());
  return p;
}
const montar = (page, partida, who, sala = {}, logs = {}) => page.evaluate(async ([p, w, s, l]) => { window.g = window.kit.partida(p); await window.kit.montar(window.kit.sala(window.g, w, s), { logs: l }); }, [partida, who, sala, logs]);
/** Otra instantánea de la misma partida, con lo que haya cambiado y sus sucesos. */
const llega = (page, who, cambia = {}, sala = {}) => page.evaluate(([w, c, s]) => { Object.assign(window.g.s, c); window.kit.llega(window.kit.sala(window.g, w, s)); return window.kit.pinta(); }, [who, cambia, sala]);
const caja = (page, sel) => page.evaluate((x) => window.kit.caja(x), sel);
/** La casa de ejemplo: un trazo cualquiera que sea legible. */
const trazo = (page) => page.evaluate(async () => { const { createWriter } = await import('/shared/clasicos/dibuja/tinta.js'), w = createWriter(); let d = w.begin(3, 1, 100, 100); for (let i = 1; i < 30; i += 1) d += w.point(100 + i * 12, 100 + (i % 7) * 20); return d + w.lift(); });
async function raya(page, { levanta = true } = {}) {
  const b = await caja(page, '.li-campo');
  await page.mouse.move(b.x + b.w * 0.3, b.y + b.h * 0.3); await page.mouse.down();
  for (let i = 1; i < 12; i += 1) await page.mouse.move(b.x + b.w * (0.3 + i * 0.03), b.y + b.h * (0.3 + (i % 4) * 0.05));
  if (levanta) await page.mouse.up();
}
const foto = async (page, name) => { if (process.env.FOTOS) await page.screenshot({ path: `${process.env.FOTOS}/${name}.png` }); };
const RUIDO = [
  [{ said: [{ seat: 4, w: 'medusa', team: null }] }, [{ t: 'guess', seat: 4, word: 'medusa' }]], [{ said: [{ seat: 4, w: 'medusa', team: null }, { seat: 2, w: 'seta', team: null }] }, [{ t: 'guess', seat: 2, word: 'seta' }]],
  [{}, [{ t: 'left', seat: 5 }]], [{}, [{ t: 'bell' }]], [{ said: Array.from({ length: 8 }, (_, i) => ({ seat: i % 2 ? 2 : 4, w: 'rascacielos', team: null })) }, [{ t: 'wait', team: 1 }]], [{ hint: 2 }, []], [{}, [{ t: 'back', seat: 3 }]],
];

for (const [width, height, name] of [[1366, 657, 'portátil'], [1920, 969, 'ordenador'], [1024, 768, 'tableta tumbada'], [820, 1180, 'tableta de pie'], [390, 844, 'móvil'], [390, 500, 'móvil con el teclado abierto'], [1366, 420, 'portátil muy bajo']]) {
  test(`la hoja no se mueve ni un píxel mientras se dibuja, llegue lo que llegue · ${name}`, O, async (t) => {
    const p = await abrir(t, { width, height, touch: width < 1100 && width !== 1366 }); if (!p) return;
    const { page, fallos } = p;
    for (const [who, partida, sel] of [['NORA', {}, '.li-campo'], ['LEO', {}, '.li-marco .li-hoja'], ['VEGA', {}, '.li-marco .li-hoja'], ['LEO', { how: 'tiles', card: { w: 'gato' }, patch: { tray: [...'otragsm'] } }, '.li-marco .li-hoja']]) {
      await montar(page, partida, who, {}, { '7.0': await trazo(page) }); await page.waitForTimeout(350);
      await page.evaluate(() => window.g.s.people.forEach((x) => { x.help = true; }));
      const was = await caja(page, sel); assert.ok(was, `${who}: hay hoja`);
      for (const [cambia, events] of RUIDO) { await llega(page, who, cambia, { events: who === 'NORA' && events[0]?.t === 'bell' ? [{ t: 'letters', to: 0 }] : events }); assert.deepEqual(await caja(page, sel), was, `${who} ${JSON.stringify(events[0] ?? cambia).slice(0, 60)}`); }
      await page.evaluate(() => { window.kit.contesta = () => ({ t: 'tb_did', ok: true, verdict: 'near', why: 'close' }); window.kit.mesa.emote({ from: 'p2', kind: 'phrase', id: '¡Bien jugado!' }); });
      if (await page.locator('.dib-decir__i').count()) { await page.fill('.dib-decir__i', 'sombrilla'); await page.press('.dib-decir__i', 'Enter'); await page.waitForTimeout(120); assert.equal(await page.locator('.dib-respuesta:visible').count(), 1, 'se le contesta'); assert.deepEqual(await caja(page, sel), was, `${who}: al contestarle`); }
      assert.ok(was.y >= 0 && was.y + was.h <= height + 1 && was.x >= 0 && was.x + was.w <= width + 1, `${who}: la hoja entera, a la vista ${JSON.stringify(was)}`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth <= 0 && document.documentElement.scrollHeight - window.innerHeight <= 0), true, 'no hay que bajar');
    }
    assert.deepEqual(fallos, []);
  });
}

test('cien palabras seguidas con mensajes llegando: ni una letra ni el foco se pierden', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  const { page, fallos } = p, words = Array.from({ length: 100 }, (_, i) => `palabra ${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}`);
  await montar(page, {}, 'LEO');
  await page.evaluate(() => { let k = 0; window.kit.contesta = async () => ({ t: 'tb_did', ok: true, verdict: 'no', why: 'no' }); window.ruido = setInterval(() => { k += 1; Object.assign(window.g.s, { said: [{ seat: k % 2 ? 4 : 0, w: `x${k}`, team: null }], hint: k % 3 }); window.kit.llega(window.kit.sala(window.g, 'LEO', { events: [{ t: 'guess', seat: 4, word: `x${k}` }] })); }, 40); });
  assert.equal(await page.evaluate(() => document.activeElement.className), 'dib-decir__i', 'el cuadro tiene el foco nada más empezar');
  for (const w of words) { await page.keyboard.type(w); await page.keyboard.press('Enter'); }
  const said = await page.evaluate(() => { clearInterval(window.ruido); return { said: window.kit.jugadas.map((x) => x.text), foco: document.activeElement.className }; });
  assert.deepEqual(said.said, words); assert.equal(said.foco, 'dib-decir__i'); assert.deepEqual(fallos, []);
});

test('demasiado deprisa: se manda sola la última; si llega tarde, no se dice nada; si no hay red, vuelve al cuadro', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  const { page } = p; await montar(page, {}, 'LEO');
  await page.evaluate(() => { let n = 0; window.kit.contesta = async () => ((n += 1) < 3 ? { t: 'tb_did', ok: false, why: 'fast', wait: 400 } : { t: 'tb_did', ok: true, verdict: 'near', why: 'close' }); });
  await page.keyboard.type('uno'); await page.keyboard.press('Enter'); await page.keyboard.type('dos'); await page.keyboard.press('Enter');
  await page.waitForSelector('.dib-respuesta.es-caliente');
  assert.deepEqual(await page.evaluate(() => window.kit.jugadas.map((x) => x.text)), ['uno', 'dos', 'dos']); assert.match(await page.textContent('.dib-respuesta'), /Has dicho: dos/);
  await page.evaluate(() => { window.kit.contesta = async () => ({ t: 'tb_did', ok: false, why: 'late' }); });
  await page.keyboard.type('tres'); await page.keyboard.press('Enter'); await page.waitForTimeout(150);
  assert.match(await page.textContent('.dib-respuesta'), /Has dicho: dos/); assert.equal(await page.locator('.dib-aviso:visible').count(), 0);
  await page.evaluate(() => { window.kit.contesta = async () => { throw Object.assign(new Error('Sin conexión'), { code: 'network' }); }; });
  await page.keyboard.type('cuatro'); await page.keyboard.press('Enter'); await page.waitForTimeout(150);
  assert.equal(await page.inputValue('.dib-decir__i'), 'cuatro');
});

test('la tarjeta, con Espacio y con clic mientras se dibuja con el panel; se tapa sola y la palabra no queda a la vista', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  const { page, fallos } = p, vista = () => page.locator('.dib-tarjeta.es-vista').count();
  const reglas = () => page.locator('.dib-reglas li').count();
  await montar(page, { phase: 'look' }, 'NORA', { left: 9, ms: 10, draw: { batch: false } }); assert.equal(await reglas(), 1, 'si no están juntos, «Sin hablar» no va con nadie');
  await montar(page, { phase: 'look', config: { answer: 'voice' } }, 'NORA', { left: 9, ms: 10, draw: { batch: false } }); assert.equal(await reglas(), 3, 'en voz alta, las tres');
  await montar(page, { phase: 'look' }, 'NORA', { left: 9, ms: 10 });
  assert.equal(await vista(), 0); assert.equal(await page.locator('[data-act="a-dibujar"]').isDisabled(), true, 'sin haberla visto no se empieza');
  await page.keyboard.press('Space'); assert.equal(await vista(), 1); await page.keyboard.press('Space'); assert.equal(await vista(), 0);
  await page.click('[data-act="a-dibujar"]'); assert.deepEqual(await page.evaluate(() => window.kit.jugadas), [{ type: 'ready', n: 7 }]);
  await llega(page, 'NORA', { phase: 'draw', ready: [0] }); await page.waitForSelector('.li-campo');
  assert.equal(await vista(), 0); await page.keyboard.press('Space'); assert.equal(await vista(), 1, 'con Espacio, nada más empezar'); await page.keyboard.press('Space');
  await raya(page); const ink = await page.evaluate(() => window.kit.logs['7.0'].length); assert.ok(ink > 10, 'la raya ha salido');
  await page.keyboard.press('Space'); assert.equal(await vista(), 1, 'con Espacio, después de dibujar con la mano'); await page.keyboard.press('Space');
  await page.click('.es-colores [data-v="3"]'); await page.keyboard.press('Space'); assert.equal(await vista(), 1, 'con Espacio, después de elegir un color'); await page.keyboard.press('Space'); assert.equal(await vista(), 0);
  await page.click('.dib-tarjeta'); assert.equal(await vista(), 1, 'con un clic'); await page.waitForTimeout(3800); assert.equal(await vista(), 0, 'se tapa sola');
  await raya(page); assert.ok(await page.evaluate(() => window.kit.logs['7.0'].length) > ink); assert.deepEqual(fallos, []);
});

test('pausa del profe a mitad de un trazo: la raya se queda como iba, y al volver se sigue', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  const { page, fallos } = p; await montar(page, {}, 'NORA');
  await raya(page, { levanta: false });
  await llega(page, 'NORA', {}, { phase: 'paused', draw: { stopped: true } });
  assert.match(await page.textContent('.dib-tapada'), /¡Mirad al profe!/); await page.mouse.up(); await page.waitForTimeout(150);
  const has = await page.evaluate(() => window.kit.logs['7.0']); assert.ok(has.length > 10);
  await raya(page); await page.waitForTimeout(150); assert.equal(await page.evaluate(() => window.kit.logs['7.0']), has, 'en pausa no se dibuja');
  await llega(page, 'NORA', {}); assert.equal(await page.locator('.dib-tapada').count(), 0);
  await raya(page); await page.waitForTimeout(150); const next = await page.evaluate(() => window.kit.logs['7.0']); assert.ok(next.startsWith(has) && next.length > has.length); assert.deepEqual(fallos, []);
});

test('en pausa, lo que se estaba escribiendo sigue ahí al volver', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  const { page } = p; await montar(page, {}, 'LEO'); await page.keyboard.type('para');
  await llega(page, 'LEO', {}, { phase: 'paused', draw: { stopped: true } }); await page.keyboard.type('XX'); await page.keyboard.press('Enter');
  await llega(page, 'LEO'); await page.keyboard.type('guas'); await page.keyboard.press('Enter');
  assert.deepEqual(await page.evaluate(() => window.kit.jugadas.map((x) => x.text)), ['paraguas']);
});

test('lápiz quitado a mitad de un trazo: adivina el dibujo de quien sigue; y «Este no vale» se dice', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  const { page, fallos } = p; await montar(page, {}, 'NORA'); await raya(page, { levanta: false });
  await page.evaluate(() => { window.g.s.people[0].pencil = false; });
  await llega(page, 'NORA', { phase: 'look', n: 8, drawers: [4], ready: [], card: { w: 'mesa' } }, { left: 9, ms: 10, events: [{ t: 'pencil', from: 0, to: null }, { t: 'turn', n: 8 }] }); await page.mouse.up();
  assert.match(await page.textContent('.dib-turno'), /Ahora dibuja ALMA/); assert.match(await page.textContent('.dib-turno'), /Tu profe te ha quitado el lápiz por ahora\. Puedes adivinar\./);
  await llega(page, 'NORA', { phase: 'draw' }); assert.equal(await page.locator('.li-lienzo').count(), 0); assert.match(await page.textContent('.dib__medio'), /Ahora, a adivinar/);
  await page.keyboard.type('mesa'); assert.equal(await page.inputValue('.dib-decir__i'), 'mesa');
  await llega(page, 'NORA', { phase: 'look', n: 9 }, { left: 9, ms: 10, events: [{ t: 'halt', n: 8 }, { t: 'turn', n: 9 }] }); assert.match(await page.textContent('.dib-tapada'), /Este no vale\. ¡Otro!/); assert.deepEqual(fallos, []);
});

test('«Avisar»: quien avisa deja de verlo, puede volver a verlo y sigue adivinando; «¡Sin letras!» le sale a quien dibuja', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  const { page, fallos } = p; await montar(page, {}, 'LEO', {}, { '7.0': await trazo(page) });
  await page.click('[aria-label^="Avisar"]'); await page.click('.modal .dib-avisar__o > :nth-child(2)'); await page.waitForSelector('.dib-tapada');
  assert.deepEqual(await page.evaluate(() => window.kit.otras), [['tell', '7.0']]);
  await page.waitForFunction(() => document.activeElement.className === 'dib-decir__i'); await page.keyboard.type('gato'); await page.keyboard.press('Enter'); assert.equal((await page.evaluate(() => window.kit.jugadas)).at(-1).text, 'gato');
  await page.click('.dib-tapada .btn'); assert.equal(await page.locator('.dib-tapada').count(), 0);
  await page.click('[aria-label^="Avisar"]'); await page.click('.modal .dib-avisar__o > :nth-child(1)'); await page.waitForTimeout(100); assert.equal((await page.evaluate(() => window.kit.jugadas)).at(-1).type, 'letters');
  await montar(page, {}, 'NORA'); await llega(page, 'NORA', {}, { events: [{ t: 'letters', to: 0 }] }); assert.match(await page.textContent('.dib-turno'), /¡Sin letras!/); assert.equal(await page.locator('[aria-label^="Avisar"], .es-gesto').count(), 0, 'quien dibuja no avisa ni manda gestos'); assert.deepEqual(fallos, []);
});

test('acierto: lo dicen todas las pantallas, tira el dado quien toca y con un Intro repetido no se tira solo', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  const { page, fallos } = p, d = await trazo(page), fin = { phase: 'roll', got: [{ seat: 2, early: true }] };
  for (const [who, title, line, dado] of [['LEO', '¡Sigue tu equipo!', '¡La has adivinado tú!', 1], ['NORA', '¡Sigue tu equipo!', 'La ha adivinado LEO', 1], ['VEGA', 'Siguen Las Ceras', 'La ha adivinado LEO', 0], [null, 'Siguen Las Ceras', 'La ha adivinado LEO', 0]]) {
    await montar(page, {}, who, {}, { '7.0': d }); await llega(page, who, fin, { events: [{ t: 'right', seat: 2, team: 0, n: 7, word: 'paraguas' }] });
    const m = await page.evaluate(() => ({ turno: document.querySelector('.dib-turno__t b').textContent, cartel: document.querySelector('.dib-cartel').textContent, dado: document.querySelectorAll('[data-act="tirar"]').length, tinta: [...document.querySelectorAll('.li-marco canvas')].length }));
    assert.equal(m.turno, title); assert.match(m.cartel, /¡Sí! Era PARAGUAS/); assert.ok(m.cartel.includes(line), m.cartel); assert.equal(m.dado, dado); assert.ok(m.tinta > 0);
    if (who === 'LEO') {
      // el Intro de la palabra, repetido, cae en el botón recién salido: se mira en el mismo instante, que una máquina cargada tarda más que ese rato
      await montar(page, {}, who); assert.deepEqual(await page.evaluate(async ([f]) => { Object.assign(window.g.s, f); window.kit.llega(window.kit.sala(window.g, 'LEO')); document.querySelector('[data-act="tirar"]').click(); return window.kit.jugadas; }, [fin]), []);
      await page.waitForTimeout(700); await page.focus('[data-act="tirar"]'); await page.keyboard.press('Enter'); assert.deepEqual(await page.evaluate(() => window.kit.jugadas), [{ type: 'roll', n: 7 }]); }
  }
  assert.deepEqual(fallos, []);
});

test('en secreto: se la guarda sin que salga escrita, y al acabar se le reconoce', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  const { page } = p; await montar(page, {}, 'VEGA'); await page.evaluate(() => { window.kit.contesta = async () => ({ t: 'tb_did', ok: true, verdict: 'right', why: 'right', secret: true }); });
  await page.fill('.dib-decir__i', 'paraguas'); await page.keyboard.press('Enter'); await page.waitForSelector('.dib-secreto.es-bien');
  assert.doesNotMatch(await page.evaluate(() => document.getElementById('view').innerText), /paraguas/i); assert.equal(await page.locator('.dib-decir').count(), 0);
  await llega(page, 'VEGA', { quiet: [1], phase: 'show' }, { events: [{ t: 'show', n: 7, word: 'paraguas', ok: false, also: [1] }] }); assert.match(await page.evaluate(() => document.getElementById('view').innerText), /¡Tú la sabías!/);
});

test('con fichas: se tocan o se escriben, Retroceso quita la última y al llenarse se manda', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  const { page } = p; await montar(page, { how: 'tiles', card: { w: 'gato' }, patch: { tray: [...'otragsm'] } }, 'LEO');
  await page.keyboard.type('gas'); await page.keyboard.press('Backspace'); await page.keyboard.type('t'); await page.click('.dib-letra:not(:disabled)');
  assert.deepEqual(await page.evaluate(() => window.kit.jugadas), [{ type: 'guess', n: 7, text: 'gato' }]);
  await montar(page, { how: 'tiles' }, 'NORA'); assert.equal(await page.locator('.es-colores [data-v]:visible').count(), 6); assert.equal(await page.locator('.es-utiles .li-boton').count(), 3, 'lápiz, cubo y goma'); const was = await caja(page, '.li-campo');
  await page.click('[data-act="mas"]'); assert.equal(await page.locator('.es-colores [data-v]:visible').count(), 6); assert.deepEqual(await caja(page, '.li-campo'), was);
});

test('en voz alta: «¡La tienen!» y, un momento, «Deshacer» en el mismo sitio', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  const { page } = p, voz = { config: { answer: 'voice' } }; await montar(page, voz, 'NORA'); assert.equal(await page.locator('[data-act="tienen"]').isDisabled(), true, 'antes hay que haber dibujado');
  await raya(page); await page.waitForTimeout(250); assert.equal(await page.locator('[data-act="tienen"]').isDisabled(), false, 'con la primera raya, sin que llegue nada'); const was = await caja(page, '[data-act="tienen"]'); await page.click('[data-act="tienen"]'); assert.deepEqual(await page.evaluate(() => window.kit.jugadas), [{ type: 'claim', n: 7 }]);
  await page.evaluate(() => { window.g.s.claims = [{ seat: 0, ripe: false }]; const t0 = Date.now(); window.kit.llega(window.kit.sala(window.g, 'NORA', { room: { windows: [{ key: 'claim:7:0', seat: 0, from: t0, until: t0 + 900 }] } })); });
  const undo = await caja(page, '[data-act="deshacer-tienen"]'); assert.ok(Math.abs(undo.y - was.y) < 3 && Math.abs(undo.h - was.h) < 3, JSON.stringify([was, undo]));
  await page.waitForTimeout(1300); assert.equal(await page.locator('[data-act="deshacer-tienen"]:visible').count(), 0, 'pasado su rato, se va solo');
  await montar(page, voz, 'LEO'); assert.equal(await page.locator('.dib-decir').count(), 0); assert.match(await page.textContent('.dib__medio'), /Dilo en voz alta/);
});

test('un aviso por cosa que pasa, en una sola región; gestos que se pueden callar', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  const { page } = p; await montar(page, {}, 'LEO', { left: 58 }); await page.waitForTimeout(200);
  await page.evaluate(() => { window.oye = []; const v = document.querySelector('[data-voz]'); new MutationObserver(() => { if (v.textContent) window.oye.push(v.textContent); }).observe(v, { childList: true }); });
  await llega(page, 'LEO'); await llega(page, 'LEO'); await page.waitForTimeout(150); assert.deepEqual(await page.evaluate(() => window.oye), [], 'sin novedades, nada');
  await llega(page, 'LEO', { said: [{ seat: 4, w: 'seta', team: null }] }, { events: [{ t: 'guess', seat: 4, word: 'seta' }] }); await page.waitForTimeout(150);
  await llega(page, 'LEO', { phase: 'roll', got: [{ seat: 4, early: true }] }, { events: [{ t: 'right', seat: 4, team: 0, n: 7, word: 'paraguas' }] }); await page.waitForTimeout(150);
  assert.deepEqual(await page.evaluate(() => window.oye), ['ALMA: seta.', '¡Sí! Era paraguas. La ha adivinado ALMA. ¡Sigue tu equipo!']);
  assert.equal(await page.locator('.dib-sala [aria-live]:not([aria-live=off]), .dib-sala [role=status], .dib-sala [role=alert]').count(), 1, 'una sola voz');
  await page.evaluate(() => window.kit.mesa.emote({ from: 'p2', kind: 'emote', id: '👍' })); assert.equal(await page.locator('.dib-globo').count(), 1);
  await page.click('.es-gesto'); await page.click('.dib-gestos__q button[aria-label*="VEGA"]'); await page.keyboard.press('Escape'); assert.equal(await page.locator('.dib-gestos').count(), 0); assert.deepEqual((await page.evaluate(() => window.kit.otras)).at(-1), ['mute', 'p2', true]);
  await page.waitForTimeout(3400); await page.evaluate(() => window.kit.mesa.emote({ from: 'p2', kind: 'emote', id: '👍' })); assert.equal(await page.locator('.dib-globo').count(), 0);
});

test('cada situación que manda el servidor se pinta, sin un fallo y con a quién le toca', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  const { page, fallos } = p; let n = 0;
  for (const [name, room] of Object.entries(EXAMPLES)) {
    if (!/^(look|draw|roll|show|pausa|final) ·/.test(name)) continue; n += 1;
    const m = await page.evaluate(async (r) => {
      const more = Date.now() - r.now, room = { ...r, now: Date.now(), events: [], ...(r.clock && { clock: { ...r.clock, endsAt: r.clock.endsAt && r.clock.endsAt + more } }) };
      if (r.phase === 'finished') { const { log, end, ...s } = r.state, antes = { ...room, phase: 'playing', final: null, clock: null, state: { ...s, phase: 'show', end: null, log: null } }; void log; void end; await window.kit.montar(antes); const fin = window.kit.mesa.end(room); await window.kit.pinta(); void fin; } else await window.kit.montar(room);
      const alto = window.innerHeight, fuera = [...document.querySelectorAll('.dib button:not([hidden]), .dib input')].filter((b) => { const c = b.getBoundingClientRect(); return c.width && (c.bottom > alto + 1 || c.right > window.innerWidth + 1 || c.top < -1 || c.left < -1); }).map((b) => b.getAttribute('aria-label') ?? b.textContent);
      return { turno: document.querySelector('.dib-turno__t b')?.textContent ?? '', texto: document.querySelector('.dib-sala').textContent, fuera };
    }, room);
    assert.ok(m.turno.length > 4, `${name}: a quién le toca`); assert.doesNotMatch(m.texto, /undefined|null|NaN|\[object/, name); assert.deepEqual(m.fuera, [], `${name}: todo lo que se toca, a la vista`);
    assert.deepEqual(fallos.splice(0), [], name);
  }
  assert.ok(n > 40, String(n));
});

test('letra al 200 %, alto contraste y sin movimiento: lo que hay que tocar, a la vista', O, async (t) => {
  for (const clase of ['high-contrast reduce-motion', 'letra-doble']) {
    const p = await abrir(t, { clase }); if (!p) return;
    const { page, fallos } = p; if (clase === 'letra-doble') await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    for (const [partida, who, sel] of [[{ phase: 'look' }, 'NORA', '[data-act="a-dibujar"]'], [{}, 'NORA', '.li-campo'], [{}, 'LEO', '.dib-decir__i'], [{ phase: 'roll', patch: { got: [{ seat: 2, early: true }] } }, 'LEO', '[data-act="tirar"]']]) {
      await montar(page, partida, who, {}, { '7.0': await trazo(page) }); const b = await caja(page, sel); assert.ok(b && b.w > 60 && b.y >= 0 && b.y + b.h <= 658 && b.x >= 0 && b.x + b.w <= 1367, `${clase} ${sel}: ${JSON.stringify(b)}`);
      assert.equal(await page.locator('.dib-turno__t b').isVisible(), true);
    }
    assert.equal(await page.locator('.dib-confeti').count(), clase === 'letra-doble' ? 1 : 0, 'con menos movimiento, sin confeti');
    assert.deepEqual(fallos, []);
  }
});

test('al soltarla no queda nada: ni teclas, ni lienzo, ni avisos', O, async (t) => {
  const p = await abrir(t); if (!p) return;
  const { page, fallos } = p; for (let i = 0; i < 4; i += 1) { await montar(page, {}, i % 2 ? 'LEO' : 'NORA'); await llega(page, i % 2 ? 'LEO' : 'NORA', { phase: 'show' }); }
  await montar(page, {}, 'NORA'); assert.equal(await page.evaluate(() => document.documentElement.classList.contains('sin-atras')), true, 'dibujando, dos dedos de lado no vuelven atrás');
  const m = await page.evaluate(async () => { window.kit.mesa.destroy(); const n = window.kit.mandado.length; window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' })); await new Promise((ok) => { setTimeout(ok, 1500); }); return { hijos: document.querySelector('.dib-sala').childElementCount, mandado: window.kit.mandado.length - n, atras: document.documentElement.classList.contains('sin-atras') }; });
  assert.deepEqual(m, { hijos: 0, mandado: 0, atras: false }); assert.deepEqual(fallos, []);
});

test('quien no ha mirado su palabra la tiene delante, y a dúo se dice que hay otra: hasta que la mira no hay nada más que hacer', O, async (t) => {
  const o = await abrir(t); if (!o) return; const { page, fallos } = o;
  await page.evaluate(() => { const p = window.p = kit.partida({ phase: 'look' }); return kit.montar(kit.sala(p, 'NORA')); });
  await page.evaluate(() => { const p = window.p; p.s.phase = 'draw'; kit.llega(kit.sala(p, 'NORA')); return kit.pinta(); });
  assert.match(await page.locator('.dib-tapada').innerText(), /Primero, mira tu palabra/); assert.equal(await page.locator('.dib-tarjeta.es-nueva').count(), 1); await foto(page, 'sin-mirar');
  await page.keyboard.press('Space'); await page.evaluate(() => kit.pinta()); assert.equal(await page.locator('.dib-tapada').count(), 0); assert.equal(await page.locator('.dib-tarjeta.es-vista').count(), 1); assert.equal(await page.locator('.es-nueva').count(), 0);
  // a dúo, acierta la otra persona y sale otra palabra
  await page.evaluate(() => { const p = window.p = kit.partida({ mode: 'duo' }); return kit.montar(kit.sala(p, 'NORA')); }); assert.equal(await page.locator('.dib-tapada').count(), 0, 'al recargar mientras dibuja, su dibujo sin nada delante');
  await page.evaluate(() => { const p = window.p; p.s.n += 1; p.s.card = { w: 'colador' }; p.s.hits = [1, 0]; kit.llega(kit.sala(p, 'NORA', { events: [{ t: 'right', seat: 1, n: p.s.n - 1, word: 'paraguas' }, { t: 'draw', n: p.s.n }] })); return kit.pinta(); });
  const said = await page.locator('.dib-tapada').innerText(); assert.match(said, /¡Sí! Era PARAGUAS/); assert.match(said, /mira tu palabra nueva/); assert.doesNotMatch(said, /COLADOR/); await foto(page, 'duo-otra');
  await page.click('[data-act=ver-palabra]'); await page.evaluate(() => kit.pinta()); assert.equal(await page.locator('.dib-tapada').count(), 0); assert.deepEqual(fallos, []);
});

test('lo que se lee: si has llegado tarde, que juegas en la siguiente; en «¡Todos a la vez!», que toca adivinar', O, async (t) => {
  const o = await abrir(t); if (!o) return; const { page, fallos } = o, turno = () => page.locator('.dib-turno').innerText();
  await page.evaluate(() => { const p = window.p = kit.partida({}); return kit.montar(kit.sala(p, null, { room: { watching: [{ id: 'p99', name: 'EVA', again: true }] } })); }); assert.match(await turno(), /En la siguiente juegas/);
  for (const phase of ['look', 'draw']) { await page.evaluate((x) => { const p = kit.partida({ all: true, drawers: ['NORA', 'VEGA'], phase: x }); return kit.montar(kit.sala(p, 'LEO')); }, phase); assert.match(await turno(), phase === 'look' ? /Dibujan NORA y VEGA\. ¡Prepárate para adivinar!/ : /Adivina el de NORA, ¡antes que Los Rotus!/); await foto(page, `todos-${phase}`); }
  assert.deepEqual(fallos, []);
});

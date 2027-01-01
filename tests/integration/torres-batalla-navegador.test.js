// Torres · la pantalla de la batalla con el paquete de verdad (public/torres): entera con clics y entera con el teclado, clics con temblor, repetirla
// igual con sus órdenes, entrar y salir diez veces, y que quepa en los portátiles del colegio y en el móvil (docs/TORRES.md §7).
//
// Las batallas enteras van con el reloj del navegador adelantado: el juego hace lo mismo, en menos rato.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { startTestServer } from '../helpers.js';
import { OPTS, abrir } from '../navegador-kit.js';

const MOTOR = new URL('../../shared/torres/src/', import.meta.url).href;
registerHooks({ resolve: (que, donde, sigue) => sigue(que.startsWith('@motor/') ? MOTOR + que.slice(7) : que, donde) });
const { leer, repetir } = await import('../../torres/pantalla/datos.js');

const PORTATIL = { width: 1366, height: 657 }, MOVIL = { width: 390, height: 844, hasTouch: true, isMobile: true };

async function entrar(t, tam) {
  const srv = await startTestServer({ crosswords: true }); t.after(() => srv.close());
  const who = await srv.registerUser();
  srv.db.prepare("UPDATE users SET flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true')) WHERE id = ?").run(who.user.id);
  await who.client.post('/api/daily/claim');      // el premio del día sale encima
  const page = await abrir(t, srv, who, '#/torres', { ...tam, serviceWorkers: 'block' }); if (!page) return null;
  await page.waitForSelector('.torres-menu');
  await page.waitForFunction(() => document.getElementById('app').inert, null, { timeout: 4000 }).catch(() => {});
  for (let quieto = 0, n = 0; quieto < 3 && n < 40; n++) {
    quieto = await page.evaluate(() => { const app = document.getElementById('app'); if (app.inert && !app.contains(document.activeElement)) document.activeElement.click(); return app.inert; }) ? 0 : quieto + 1;
    await page.waitForTimeout(250);
  }
  return page;
}
const batalla = async (page, explicar = false) => {
  await page.evaluate(async (si) => { const g = await import('/js/views/torres/guardado.js'), { session } = await import('/js/core/session.js'); if (!si) g.aprende(session.me.id); location.hash = '#/torres/batalla?mazo=valientes&campo=reino_aprendices&nivel=facil'; }, explicar);
  await page.locator('.tp').waitFor(); if (!explicar)      // locator y no waitForSelector: aquel (y lo que devuelva un elemento) se queda agarrado al nodo, y parecería que no se suelta
     await page.waitForFunction(() => !document.querySelector('.es-cuenta') && !!document.querySelector('.tp-carta:not(.es-cara)'));
};
/** El reloj de la página, a otra marcha. */
const prisa = (page, k) => page.evaluate((k) => {
  const real = performance.now.bind(performance), p0 = real(), raf = requestAnimationFrame.bind(window), plazo = setTimeout.bind(window);
  performance.now = () => p0 + (real() - p0) * k; window.requestAnimationFrame = (f) => raf(() => f(performance.now())); window.setTimeout = (f, ms, ...a) => plazo(f, (ms || 0) / k, ...a);
}, k);
const mirar = (page) => page.evaluate(() => {
  const op = document.querySelector('.tp-op'), abierta = op && !op.hidden;
  return { fin: !op, fase: abierta ? op.dataset.fin ?? 'contesta' : null, cuantas: abierta ? op.querySelectorAll('.tp-op__opcion:not(:disabled)').length : 0, puede: [...document.querySelectorAll('.tp-carta:not(.es-cara)')].map((b) => +b.dataset.hueco) };
});
/** Juega hasta que se acaba; siempre elige una carta que puede pagar. Contesta la primera respuesta: unas veces acierta y otras no. */
async function jugar(page, echar, contestar, seguir) {
  for (let n = 0; n < 1200; n++) {
    const e = await mirar(page); if (e.fin || await page.evaluate(() => !!document.querySelector('.tp-final'))) return n;
    if (e.fase === 'contesta' && e.cuantas) await contestar(n % 4); else if (e.fase === 'mal') await seguir(); else if (!e.fase && e.puede.length) await echar(e.puede[n % e.puede.length], n);
    await page.waitForTimeout(80);
  }
  throw new Error('la batalla no se acaba');
}
/** Echa cartas hasta que sale una operación. */
async function operacion(page, rato = () => page.waitForTimeout(300)) {
  for (let n = 0; n < 60; n++) {
    if (await page.locator('.tp-op:not([hidden]) .tp-op__opcion').count()) return;
    // primero las que traen operación; si no hay ninguna en la mano, otra cualquiera, para que entren nuevas
    const i = await page.evaluate(() => { const cartas = [...document.querySelectorAll('.tp-carta')], pagable = (b) => !b.classList.contains('es-cara'), con = (b) => b.querySelector('.tp-carta__op'); return cartas.findIndex((b) => con(b) && pagable(b)) + 1 || (cartas.some(con) ? 0 : cartas.findIndex(pagable) + 1); }) - 1;
    if (i >= 0) { await page.keyboard.press(String(i + 1)); await page.keyboard.press('Enter'); }
    await rato();
  }
  throw new Error('no sale ninguna operación');
}
const sinPrisa = { timeout: 1500 }, igual = () => {};      // si la operación se cierra sola mientras se va a pulsar, no pasa nada

test('una batalla entera solo con clics cortos: resultado una vez, y con sus órdenes se repite igual', OPTS, async (t) => {
  const page = await entrar(t, PORTATIL); if (!page) return;
  // por la entrada del paquete, para ver lo que devuelve
  await page.evaluate(async () => {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: '/torres/torres.css' }), el = document.createElement('div'); document.head.append(link);
    el.className = 'torres'; for (const [k, v] of Object.entries({ position: 'fixed', inset: '0', 'z-index': '9999', background: '#111' })) el.style.setProperty(k, v); document.body.append(el);
    const { montar, CONTRATO } = await import('/torres/torres.js'); window.resultados = []; window.CONTRATO = CONTRATO;
    window.mando = await montar(el, { mazo: 'valientes', campo: 'bosque_encantado', nivel: 'normal', curso: 3, semilla: 20261, version: 'prueba', sonido: { efectos: 0, musica: 0 }, menosMovimiento: true, alAcabar: (r) => window.resultados.push(r), alSalir() {} });
  });
  await prisa(page, 5);
  const campo = await page.locator('.tp-lienzo').boundingBox();
  await jugar(page, async (i, n) => {
    await page.locator('.tp-carta').nth(i).click({ delay: 20, ...sinPrisa }).catch(igual);
    await page.mouse.click(campo.x + campo.width * [0.2, 0.8, 0.35, 0.68][n % 4], campo.y + campo.height * [0.62, 0.62, 0.74, 0.72][n % 4], { delay: 20 });
  }, (i) => page.locator('.tp-op__opcion').nth(i).click({ delay: 20, ...sinPrisa }).catch(igual), () => page.locator('.tp-op .tp-boton').click(sinPrisa).catch(igual));
  await page.waitForFunction(() => window.resultados.length); await page.waitForTimeout(1200);
  const [r, ...otros] = await page.evaluate(() => window.resultados);
  assert.equal(otros.length, 0, 'alAcabar, una sola vez');
  assert.ok(r.cartas > 5 && r.ordenes.length >= r.cartas, `${r.cartas} cartas`); assert.ok(r.preguntas.bien + r.preguntas.mal > 0); assert.equal(r.respuestas.length, r.preguntas.bien + r.preguntas.mal);
  assert.ok(r.ordenes.length <= 200 && JSON.stringify(r.ordenes).length <= 8192, `${r.ordenes.length} órdenes, ${JSON.stringify(r.ordenes).length} letras`);
  const datos = leer(JSON.parse(readFileSync(new URL('../../public/torres/contenido.json', import.meta.url), 'utf8'))), otra = repetir(datos, r);
  assert.deepEqual({ resultado: otra.resultado, motivo: otra.motivo, estrellas: otra.estrellas, estrellasRival: otra.estrellasRival }, { resultado: r.resultado, motivo: r.motivo, estrellas: r.estrellas, estrellasRival: r.estrellasRival });
  assert.equal(await page.evaluate(() => { window.mando.desmontar(); window.mando.desmontar(); return document.querySelector('.torres').childElementCount; }), 0);
});

test('una batalla entera solo con el teclado, y «Otra vez» con Intro', OPTS, async (t) => {
  const page = await entrar(t, { width: 1280, height: 585 }); if (!page) return;
  await batalla(page); await prisa(page, 5);
  const teclas = async (...l) => { for (const k of l) await page.keyboard.press(k); };
  await jugar(page, (i, n) => teclas(String(i + 1), ['ArrowLeft', 'ArrowDown', 'ArrowRight'][n % 3], 'Enter'), (i) => teclas(String(i + 1)), () => teclas('Enter'));
  await page.waitForSelector('.torres-fin');
  assert.match(await page.locator('.torres-fin').innerText(), /Has acertado \d+ de \d+ operaciones/);
  await teclas('Enter'); await page.waitForSelector('.tp');
  assert.equal(await page.locator('.torres-fin').count(), 0);
});

test('clics con temblor: la carta se elige, fuera no se suelta y en el campo se coloca', OPTS, async (t) => {
  const page = await entrar(t, PORTATIL); if (!page) return;
  await batalla(page);
  const elegida = () => page.evaluate(() => document.querySelector('.tp-carta.es-elegida')?.dataset.hueco ?? null);
  const centro = async (s) => { const r = await page.locator(s).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const [cx, cy] = await centro('.tp-lienzo'), temblor = async (x, y, px) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + px, y + 3); await page.mouse.up(); await page.waitForTimeout(80); };
  for (const px of [16, 30]) for (const i of [0, 3]) { await temblor(...await centro(`.tp-carta[data-hueco="${i}"]`), px); assert.equal(await elegida(), String(i), `temblor de ${px}`); }
  // arrastrada y soltada fuera del campo: sigue elegida
  const [x, y] = await centro('.tp-carta[data-hueco="3"]'); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 120, y + 60, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(80);
  assert.equal(await elegida(), '3');
  // en el lado de la máquina, no se coloca y sigue elegida (si no es de las que van a cualquier sitio)
  const tropa = await page.evaluate(() => [...document.querySelectorAll('.tp-carta:not(.es-cara)')].findIndex((b) => !/Flechas/.test(b.textContent))), nombre = await page.locator('.tp-carta').nth(tropa).getAttribute('aria-label');
  await temblor(...await centro(`.tp-carta[data-hueco="${tropa}"]`), 16); await page.mouse.click(cx, cy - 150, { delay: 20 }); await page.waitForTimeout(80);
  assert.equal(await elegida(), String(tropa)); assert.match(await page.locator('.tp-consejo').innerText(), /Ahí no se puede/);
  await temblor(cx - 100, cy + 90, 30);
  await page.waitForFunction(([i, n]) => document.querySelector('.tp-op:not([hidden])') || document.querySelectorAll('.tp-carta')[i].getAttribute('aria-label') !== n, [tropa, nombre], { timeout: 3000 });
  assert.equal(await elegida(), null);
});

test('la primera vez se explica en la propia batalla, parada, y se puede saltar; después ya no sale', OPTS, async (t) => {
  const page = await entrar(t, PORTATIL); if (!page) return;
  await batalla(page, true); await page.waitForSelector('.tp-guia:not([hidden])');
  const hora = () => page.locator('.tp-reloj b').innerText();
  assert.equal(await hora(), '2:30'); await page.waitForTimeout(1500); assert.equal(await hora(), '2:30', 'parada mientras se explica');
  await page.keyboard.press('1'); assert.match(await page.locator('.tp-guia').innerText(), /tu lado del campo/);
  await page.locator('.tp-guia .tp-boton').click(); await page.waitForFunction(() => document.querySelector('.tp-reloj b').textContent !== '2:30');
  assert.equal(await page.locator('.tp-guia:not([hidden])').count(), 0);
  const cuentas = await page.evaluate(async () => { const g = await import('/js/views/torres/guardado.js'); g.aprende('una'); g.guardar('una', { mazo: 'bosque', campo: 'volcan_dragones', nivel: 'dificil' }); return [g.yaSabe('una'), g.yaSabe('otra'), g.guardado('una').mazo, g.guardado('otra').mazo]; });
  assert.deepEqual(cuentas, [true, false, 'bosque', 'valientes'], 'dos cuentas en el mismo equipo no comparten nada');
});

test('entrar y salir diez veces: ni nodos, ni oyentes, ni aparatos de sonido de más', OPTS, async (t) => {
  const page = await entrar(t, PORTATIL); if (!page) return;
  await page.evaluate(() => { const A = window.AudioContext; window.sonando = 0; window.AudioContext = class extends A { constructor(...a) { super(...a); window.sonando++; } close() { window.sonando--; return super.close(); } }; });
  const cdp = await page.context().newCDPSession(page); await cdp.send('Performance.enable');
  const medir = async () => { await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage'); const { metrics } = await cdp.send('Performance.getMetrics'), de = (n) => metrics.find((m) => m.name === n).value; return { nodos: de('Nodes'), oyentes: de('JSEventListeners'), mb: de('JSHeapUsedSize') / 2 ** 20 }; };
  const vuelta = async () => {
    await batalla(page); await page.keyboard.press('1'); await page.keyboard.press('Enter'); await page.waitForTimeout(150);
    await page.locator('.tp-salir').click(); await page.getByRole('button', { name: 'Salir', exact: true }).last().click(); await page.locator('.torres-menu').waitFor(); await page.waitForTimeout(500);
  };
  await vuelta(); await vuelta(); const antes = await medir();
  for (let i = 0; i < 10; i++) await vuelta();
  const ahora = await medir(); t.diagnostic(JSON.stringify({ antes, ahora }));
  assert.equal(await page.evaluate(() => window.sonando), 0);
  assert.ok(ahora.oyentes - antes.oyentes <= 10, `oyentes: ${antes.oyentes} → ${ahora.oyentes}`); assert.ok(ahora.nodos - antes.nodos <= 200, `nodos: ${antes.nodos} → ${ahora.nodos}`); assert.ok(ahora.mb - antes.mb < 6, `memoria: ${antes.mb} → ${ahora.mb} MB`);
});

test('cabe todo: el campo entero, y nada encima del campo ni fuera de la pantalla', OPTS, async (t) => {
  const page = await entrar(t, PORTATIL); if (!page) return;
  await batalla(page);
  for (const [width, height] of [[1366, 657], [1366, 600], [1280, 585], [1536, 730], [1920, 969], [1024, 768], [1080, 810], [1180, 820], [1280, 800], [1280, 720], [1100, 657], [844, 390], [390, 844], [820, 1180]]) {
    await page.setViewportSize({ width, height }); await page.waitForTimeout(250);
    const v = await page.evaluate(() => {
      const caja = (e) => e.getBoundingClientRect(), campo = caja(document.querySelector('.tp-campo')), op = document.querySelector('.tp-op'), cosas = [...document.querySelectorAll('.tp-lado, .tp-marcador, .tp-estrellas, .tp-carta, .tp-energia, .tp-consejo, .tp-salir, .tp-siguiente, .tp-teclas')].filter((e) => e.offsetParent);
      op.hidden = false; const pisa = [...cosas, op].filter((e) => { const r = caja(e); return r.width && r.left < campo.right - 1 && r.right > campo.left + 1 && r.top < campo.bottom - 1 && r.bottom > campo.top + 1; }), fuera = [...cosas, op].filter((e) => { const r = caja(e); return r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }); op.hidden = true;
      return { alto: campo.height / innerHeight, pisa: pisa.map((e) => e.className), fuera: fuera.map((e) => e.className), forma: document.querySelector('.tp').dataset.forma, salir: Math.min(caja(document.querySelector('.tp-salir')).height, caja(document.querySelector('.tp-salir')).width) };
    });
    const donde = `${width}×${height}`;
    assert.deepEqual([v.pisa, v.fuera], [[], []], donde); assert.ok(v.salir >= 44, `${donde}: Salir, ${v.salir}`);
    assert.equal(v.forma, width > height ? 'lados' : 'columna', donde); if (width > height) assert.ok(v.alto > 0.99, `${donde}: el campo, a toda la altura (${v.alto})`); else assert.ok(v.alto > 0.6, `${donde}: ${v.alto}`);
  }
});

test('con la letra fácil y la grande a la vez, la cuenta cabe entera en una línea y el consejo no mueve las cartas', OPTS, async (t) => {
  const page = await entrar(t, PORTATIL); if (!page) return;
  await page.evaluate(() => document.documentElement.classList.add('large-text', 'dyslexia')); await batalla(page);
  const arriba = () => page.evaluate(() => Math.round(document.querySelector('.tp-mano').getBoundingClientRect().top)), antes = await arriba();
  for (const k of ['1', '2', '3', '4']) { await page.keyboard.press(k); await page.waitForTimeout(60); assert.equal(await arriba(), antes, `carta ${k}`); }
  await page.keyboard.press('Escape');
  await operacion(page);
  for (const [width, height] of [[1366, 657], [1280, 585], [1024, 768], [390, 844]]) {
    await page.setViewportSize({ width, height }); await page.waitForTimeout(200);
    const m = await page.evaluate(() => { const q = document.querySelector('.tp-op__cuenta'); return [q.scrollWidth - q.clientWidth, q.textContent, parseFloat(getComputedStyle(q).fontSize)]; });
    assert.ok(m[0] <= 0 && m[2] >= 18, `${width}×${height}: ${m}`);
  }
});

test('con la operación abierta, Intro sobre «Salir» pregunta y la batalla se para; el sonido se quita y se pone; recargar avisa y no repite la explicación', OPTS, async (t) => {
  const page = await entrar(t, PORTATIL); if (!page) return;
  await page.clock.install(); await batalla(page, true); await page.locator('.tp-guia .tp-boton').click(); await page.clock.runFor(2600);
  const suena = () => page.evaluate(async () => { const { settings } = await import('/js/core/settings.js'); return settings.get('sfxOn') || settings.get('musicOn'); });
  await page.locator('.tp-sonido').click(); assert.equal(await suena(), false); assert.equal(await page.locator('.tp-sonido').getAttribute('aria-pressed'), 'false');
  await page.locator('.tp-sonido').click(); assert.equal(await suena(), true);
  await operacion(page, () => page.clock.runFor(400));
  await page.locator('.tp-salir').focus(); await page.keyboard.press('Enter'); await page.locator('[role=alertdialog]').waitFor();
  const hora = () => page.locator('.tp-reloj b').innerText(), antes = await hora(); await page.clock.runFor(9000); assert.equal(await hora(), antes, 'parada con la pregunta delante');
  await page.keyboard.press('1'); assert.equal(await page.locator('.tp-op[data-fin]').count(), 0, 'la tecla no contesta la operación tapada');
  await page.locator('.modal .btn', { hasText: 'Seguir jugando' }).click(); await page.clock.runFor(600);
  await page.keyboard.press('1'); await page.clock.runFor(200); assert.equal(await page.locator('.tp-op[data-fin]').count(), 1);
  await page.clock.runFor(12_000);
  const avisos = []; page.on('dialog', (d) => { avisos.push(d.type()); d.accept(); });
  await page.reload(); await page.waitForSelector('.tp'); assert.deepEqual(avisos, ['beforeunload']);
  assert.equal(await page.locator('.tp-guia:not([hidden])').count(), 0);
});

test('la primera vez, con una carta que cuesta más de lo que hay, dice que se elija otra', OPTS, async (t) => {
  const page = await entrar(t, PORTATIL); if (!page) return;
  await page.evaluate(async () => {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: '/torres/torres.css' }), el = document.createElement('div'); document.head.append(link);
    el.className = 'torres'; for (const [k, v] of Object.entries({ position: 'fixed', inset: '0', 'z-index': '9999' })) el.style.setProperty(k, v); document.body.append(el);
    const { montar } = await import('/torres/torres.js');
    for (let semilla = 1; semilla < 40; semilla++) {
      window.mando = await montar(el, { mazo: 'dragones', campo: 'reino_aprendices', nivel: 'facil', curso: 3, semilla, version: 'prueba', sonido: { efectos: 0, musica: 0 }, menosMovimiento: true, explicar: true, alAcabar() {}, alSalir() {} });
      if ([...el.querySelectorAll('.tp-carta')].some((b) => /Reina/.test(b.getAttribute('aria-label')))) return; window.mando.desmontar();
    }
  });
  const guia = page.locator('.tp-guia'); await page.locator('.tp-carta', { hasText: 'Reina' }).click(); assert.match(await guia.innerText(), /Esa gasta 6 y ahora tienes 5 de energía\. Elige otra/);
  const r = await page.locator('.tp-lienzo').boundingBox(); await page.mouse.click(r.x + r.width * 0.8, r.y + r.height * 0.65); assert.match(await guia.innerText(), /Elige otra/);
  await page.locator('.tp-carta:not(.es-cara)').first().click(); assert.match(await guia.innerText(), /tu lado del campo/);
  await page.mouse.click(r.x + r.width * 0.8, r.y + r.height * 0.65); await page.waitForFunction(() => /energía se llena sola/.test(document.querySelector('.tp-guia').textContent));
});

test('en el móvil, con el dedo: elegir, colocar y contestar', OPTS, async (t) => {
  const page = await entrar(t, MOVIL); if (!page) return;
  await batalla(page); const r = await page.locator('.tp-lienzo').boundingBox();
  for (let n = 0; n < 40 && !(await page.locator('.tp-op:not([hidden])').count()); n++) {
    const c = page.locator('.tp-carta:not(.es-cara):has(.tp-carta__op)').first(); if (await c.count()) { await c.tap(); await page.touchscreen.tap(r.x + r.width * 0.75, r.y + r.height * 0.65); }
    await page.waitForTimeout(300);
  }
  await page.locator('.tp-op__opcion').first().tap(); await page.waitForSelector('.tp-op[data-fin]');
});

test('el poder que se lanza a mano: sale al acertar, y al fallar se dice que no sale', OPTS, async (t) => {
  const page = await entrar(t, PORTATIL); if (!page) return;
  await page.evaluate(async () => {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: '/torres/torres.css' }), el = document.createElement('div'); document.head.append(link);
    el.className = 'torres'; for (const [k, v] of Object.entries({ position: 'fixed', inset: '0', 'z-index': '9999' })) el.style.setProperty(k, v); document.body.append(el);
    let n = 0; const preguntas = { pedir: async () => ({ id: `p${++n}`, texto: '2 × 3', opciones: [6, 5, 8, 9], segundos: 60 }), contestar: async (id, valor) => ({ bien: valor === 6, resultado: 6, truco: null }) };
    const { montar } = await import('/torres/torres.js');
    // una semilla con la Reina Dragona en la primera mano
    for (let semilla = 1; semilla < 40; semilla++) {
      window.mando = await montar(el, { mazo: 'dragones', campo: 'reino_aprendices', nivel: 'facil', curso: 3, semilla, version: 'prueba', sonido: { efectos: 0, musica: 0 }, menosMovimiento: true, preguntas, alAcabar() {}, alSalir() {} });
      if ([...el.querySelectorAll('.tp-carta')].some((b) => /Reina/.test(b.getAttribute('aria-label')))) return; window.mando.desmontar();
    }
  });
  await prisa(page, 4);
  const reina = page.locator('.tp-carta', { hasText: 'Reina' }), final = page.locator('.tp-op__final'), poder = page.locator('.tp-poder:not(:disabled)');
  const contesta = async (n, que) => { await page.locator('.tp-op__opcion').first().waitFor(); await page.keyboard.press(String(n)); await page.locator('.tp-op[data-fin]').waitFor(); assert.match(await final.innerText(), que); };
  await page.waitForFunction(() => !document.querySelector('.es-cuenta') && [...document.querySelectorAll('.tp-carta:not(.es-cara)')].some((b) => /Reina/.test(b.textContent)));
  await reina.click(); for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
  await contesta(1, /Sale con mucha más fuerza/);
  await poder.waitFor(); await page.keyboard.press('5'); await contesta(2, /Era 6\. Esta vez el poder no sale/); await page.locator('.tp-op .tp-boton').click();
  await page.locator('.tp-poder:disabled').waitFor();      // descansa la mitad, y otra vez
  await poder.waitFor(); await page.keyboard.press('5'); await contesta(1, /Lanza su poder/);
});

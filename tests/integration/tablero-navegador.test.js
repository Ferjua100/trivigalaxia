// «El Gran Viaje» en un navegador de verdad: la pregunta se ve SIEMPRE, no solo la primera vez. Es la prueba que habría pillado el panel invisible.
// Playwright no es una dependencia del juego: si no está, se salta. Para usar uno de otra carpeta:
//   PLAYWRIGHT_DIR=/carpeta/con/node_modules/ node --test tests/integration/tablero-navegador.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OPTS, muestra } from '../navegador-kit.js';

test('la pregunta y su solución se ven y están encima, una tras otra, también al volver enseguida', OPTS, async (t) => {
  const m = await muestra(t); if (!m) return;
  const { page, fallos, pon } = m;
  const mira = () => page.evaluate(() => {
    const panel = document.querySelector('.via-q'), text = panel?.querySelector('.qcard__text'); if (!text) return { hay: false };
    let op = 1; for (let n = text; n; n = n.parentElement) op *= +getComputedStyle(n).opacity;
    const r = text.getBoundingClientRect(); return { hay: true, op, encima: text.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) };
  });
  const seVe = async (que) => {
    let v; for (let n = 0; n < 40; n++) { v = await mira(); if (v.hay && v.op > 0.99 && v.encima) return; await page.waitForTimeout(100); }
    assert.fail(`${que}: ${JSON.stringify(v)}`);
  };
  let seq = 100;
  for (let n = 1; n <= 4; n++) {
    await pon('pregunta', seq++); await seVe(`pregunta ${n}`);
    await pon('solucion', seq++); await seVe(`solución ${n}`);
    await pon('turno', seq++);
    // las dos últimas llegan antes de que el panel acabe de irse
    if (n < 3) { const t0 = Date.now(); let hay = true; while (hay && Date.now() - t0 < 6000) { await page.waitForTimeout(100); hay = (await mira()).hay; } assert.equal(hay, false, 'en el turno ya no hay pregunta'); } else await page.waitForTimeout(90);
  }
  assert.deepEqual(fallos, []);
});

test('si la red falla justo al cargar un minijuego, se prueba otra vez y su cartel nunca se queda tapando el tablero', OPTS, async (t) => {
  let cortes = 0, corta = true;
  const m = await muestra(t, { before: (page) => page.route('**/js/views/viaje-minis/index.js', (route) => { if (!corta) return route.continue(); cortes++; return route.abort(); }) }); if (!m) return;
  const { page, fallos, pon } = m, capas = () => page.evaluate(() => ({ capas: document.querySelectorAll('.via-mini').length, cartel: !!document.querySelector('.via-mini .via-cargando'), quieto: document.querySelector('.tb__side').inert, tirar: !!document.querySelector('.via-turno button') }));
  await pon('mini-explica', 100); await page.waitForFunction(() => document.querySelector('.via-mini .via-cargando'));
  await pon('mini-cielo', 101); await page.waitForTimeout(300);
  assert.equal((await capas()).capas, 1, 'nunca dos, una encima de otra');
  // la red sigue caída hasta que acaba el minijuego: al volver al tablero no queda nada encima
  await pon('turno', 102); await page.waitForTimeout(300);
  assert.deepEqual(await capas(), { capas: 0, cartel: false, quieto: false, tirar: true });
  assert.ok(cortes >= 2);
  // en el siguiente vuelve la red a mitad: entra solo, sin esperar a otra fase
  await pon('mini-explica', 103); await page.waitForFunction(() => document.querySelector('.via-mini .via-cargando'));
  corta = false; await page.waitForFunction(() => document.querySelector('.via-mini .vm'), null, { timeout: 10_000 });
  assert.deepEqual([(await capas()).capas, (await capas()).cartel], [1, false]);
  await pon('turno', 104); await page.waitForTimeout(300);
  assert.deepEqual(await capas(), { capas: 0, cartel: false, quieto: false, tirar: true });
  assert.deepEqual(fallos, []);
});

test('girar el móvil mientras llegan jugadas no rompe nada', OPTS, async (t) => {
  const m = await muestra(t, { width: 390, height: 844, touch: true }); if (!m) return;
  const { page, fallos, pon } = m; let seq = 200;
  for (let n = 0; n < 8; n++) {
    await page.setViewportSize(n % 2 ? { width: 390, height: 844 } : { width: 844, height: 390 });
    for (const id of ['turno', 'destino', 'palanca', 'turno']) { await pon(id, seq++); await page.waitForTimeout(15 * n); }
  }
  await page.waitForFunction(() => document.querySelector('.via-turno button') && document.querySelector('.tb-board'));
  assert.deepEqual(fallos, []);
});

test('en el móvil, la barra del tiempo no pisa las opciones, tampoco si la animación de entrada se queda parada', OPTS, async (t) => {
  const m = await muestra(t, { width: 390, height: 844, touch: true }); if (!m) return;
  const { page, pon } = m; let seq = 300;
  for (const id of ['palanca', 'destino', 'justo']) {
    await pon(id, seq++); await page.waitForSelector('.tb-dest');
    const mal = await page.evaluate(() => {
      for (const b of document.querySelectorAll('.tb-dest')) for (const a of b.getAnimations()) { a.pause(); a.currentTime = 0; }
      const bar = document.querySelector('.via-turno .via-reloj:not([hidden])').getBoundingClientRect();
      return [...document.querySelectorAll('.tb-dest')].map((b) => Math.round(b.getBoundingClientRect().bottom - bar.top)).filter((x) => x > 1);
    });
    assert.deepEqual(mal, [], id);
  }
});

test('acompaña el guía elegido, y solo se baja el suyo; con Lumi, ninguno', OPTS, async (t) => {
  for (const guia of ['lumi', 'olmo']) {
    const pedidos = [], m = await muestra(t, { extra: `&guia=${guia}`, before: (page) => page.on('request', (r) => { const id = r.url().match(/\/guias\/(?:frases\/)?(\w+)\.(?:js|css)/)?.[1]; if (id) pedidos.push(id); }) }); if (!m) return;
    const { page, fallos, pon } = m, quien = (sitio) => page.waitForSelector(`${sitio} svg${guia === 'lumi' ? '.tg-lumi:not(.tg-guia)' : `.tg-guia--${guia}`}`, { state: 'attached', timeout: 15_000 });
    await quien('.via-aviso');
    await pon('mini-explica', 400); await quien('.via-mini');
    const bajados = () => [...new Set(pedidos)].filter((id) => ['brasa', 'olmo', 'tinta', 'suspiro', 'tuerca', 'cometa'].includes(id));
    assert.deepEqual(bajados(), guia === 'lumi' ? [] : [guia]);
    await pon('fin', 401); await quien('.via-final__guia');
    await page.waitForSelector('.tb-vic__row .via-final__suyo.tg-guia--olmo, .tb-vic__row .via-final__suyo .tg-guia--olmo', { state: 'attached' });      // Leo lleva a Olmo
    assert.deepEqual(bajados(), ['olmo'], 'en el final, además, solo los de quien ha jugado');
    assert.deepEqual(fallos, []);
  }
});

test('si el tren lleva a más gente a tu misma estación, se dice una vez', OPTS, async (t) => {
  const m = await muestra(t); if (!m) return;
  const { page, fallos } = m;
  await page.evaluate(() => {      // la palanca dice con las mismas palabras a quién llevaría
    const { E, enviar } = window.muestra, x = structuredClone(E.palanca), { index } = x.you, to = x.game.now.sides.izquierda.concat(x.game.now.sides.derecha).find((r) => r.to != null).to;
    x.game.seq = 500; x.game.events = []; x.game.ms = 60_000; x.game.endsAt += 60_000; x.game.turn = index;
    x.game.now.sides = { izquierda: [0, 1, 2].map((player) => ({ player, to })), derecha: [{ player: index, to }] };
    enviar(x);
  });
  await page.waitForSelector('.via-palanca');
  const textos = (await page.locator('.via-palanca .tb-dest').evaluateAll((all) => all.map((b) => b.getAttribute('aria-label')))).join(' / ');
  assert.match(textos, /¡Te lleva a (\S+), con \S+ y \S+!/);
  assert.match(textos, /¡Te lleva a \S+!/);
  assert.doesNotMatch(textos, /Y a /);
  assert.deepEqual(fallos, []);
});

test('el premio del minijuego: se dice antes de jugar, y quien no lo supera ve algo suyo mientras los demás eligen; todo, también en voz alta', OPTS, async (t) => {
  const m = await muestra(t, { before: (page) => page.addInitScript(() => {
    localStorage.setItem('tg:prefs:v1', JSON.stringify({ voice: true }));
    window.dicho = []; const { speechSynthesis } = window; speechSynthesis.speak = (u) => window.dicho.push(u.text);
  }) }); if (!m) return;
  const { page, fallos, pon } = m, dicho = (texto) => page.waitForFunction((x) => window.dicho.some((y) => y.includes(x)) && document.querySelector('.vm > .sr-only').textContent.includes(x), texto, { timeout: 15_000 });      // la voz y el lector de pantalla
  await pon('mini-explica', 500); await page.waitForSelector('.vm-ex__bubble');
  assert.match(await page.locator('.vm-ex__bubble').textContent(), /Si lo conseguís, elegís un truco para el dado\./);
  await dicho('Si lo conseguís, elegís un truco');
  await pon('mini-objeto', 501); await page.waitForSelector('.vo-card');
  assert.equal(await page.locator('.vo-card').count(), 3);
  await dicho('¿Con cuál te quedas?');
  await pon('turno', 502); await page.waitForSelector('.via-mini', { state: 'detached' });
  await pon('mini-espera', 503); await page.waitForSelector('.vm-prize .vm-watch');
  assert.equal(await page.locator('.vo-card').count(), 0);
  assert.match(await page.locator('.vm-prize').textContent(), /Están eligiendo truco….*(estrellitas|Tú sigues con el tuyo)/);
  await dicho('Están eligiendo truco…');
  // con las tres encendidas y el hueco vacío, le toca al empezar su turno
  await pon('turno', 504); await page.waitForSelector('.via-mini', { state: 'detached' });
  await page.evaluate(() => { const { E, enviar } = window.muestra, x = structuredClone(E['mini-espera']), me = x.game.players.find((p) => p.id === x.you.id); x.game.seq = 505; x.game.events = []; Object.assign(me, { item: null, hits: 3 }); enviar(x); });
  await dicho('Tus 3 estrellitas te dan uno en tu turno.');
  // al acabar, en los seis: «truco» si toca elegirlo y «a la próxima» si no
  const frases = await page.evaluate(async () => {
    const { closing } = await import('/js/views/viaje-minis/cierre.js'), { MINIS } = await import('/shared/tablero/online.js');
    return Object.entries(MINIS).flatMap(([id, { together }]) => [true, false, undefined].map((well) => { const { title, line } = closing({ id, together, shared: {} }, { well, solution: [] }, { own: null, hits: new Map() }); return { id, well, texto: `${title} ${line ?? ''}` }; }));
  });
  assert.equal(frases.length, 18);
  for (const { id, well, texto } of frases) assert.match(texto, well ? /onseguido!.*¡a elegir tu truco!/ : /El truco, ¡a la próxima!/, `${id}, ${well}`);
  assert.deepEqual(fallos, []);
});

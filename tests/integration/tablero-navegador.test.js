// «El Gran Viaje» en un navegador de verdad: la pregunta se ve SIEMPRE, no solo la primera vez. Es la prueba que habría pillado el panel invisible.
// Playwright no es una dependencia del juego: si no está, se salta. Para usar uno de otra carpeta:
//   PLAYWRIGHT_DIR=/carpeta/con/node_modules/ node --test tests/integration/tablero-navegador.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OPTS, abrir, muestra } from '../navegador-kit.js';
import { last, onTurn, reach, SLOW, startBoardServer, until } from '../tablero-kit.js';
import { RULES } from '../../shared/tablero/mecanicas.js';
import { BOARD_TIMES } from '../../shared/tablero/online.js';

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

// Los emotes de la rueda llevan a otros guías y piden los suyos: aquí se cortan, que se mira lo que pide el tablero
test('acompaña el guía elegido, y solo se baja el suyo; con Lumi, ninguno', OPTS, async (t) => {
  for (const guia of ['lumi', 'olmo']) {
    const pedidos = [], m = await muestra(t, { extra: `&guia=${guia}`, before: async (page) => { await page.route(/\/js\/art\/emotes\/(?!index\.js)/, (r) => r.abort()); page.on('request', (r) => { const id = r.url().match(/\/guias\/(?:frases\/)?(\w+)\.(?:js|css)/)?.[1]; if (id) pedidos.push(id); }); } }); if (!m) return;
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

test('los billetes y la palanca se ponen al día aunque la fase no cambie: alguien se va, o suena el reloj de la partida', OPTS, async (t) => {
  const m = await muestra(t, { ver: 'palanca', extra: '&ronda=2&quieto=1', espera: '.via-palanca' }); if (!m) return;
  const { page, fallos } = m, billetes = () => page.evaluate(() => window.muestra.pantalla && document.querySelectorAll('[aria-description^="Tiene billete"]').length);
  const pon = (cambio) => page.evaluate(({ se, reloj }) => {
    const { E, enviar } = window.muestra, x = structuredClone(E.palanca), { game } = x; Object.assign(game, { seq: 700, events: [], lastRound: !!reloj }); game.trip.round = 2;
    Object.assign(game.players[1], { cell: 22, away: !se, gone: !!se }); game.now.sides = { izquierda: [{ player: 0, from: 0, to: 21 }, ...(se ? [] : [{ player: 1, from: 22, to: 25 }])], derecha: [{ player: 0, from: 0, to: 6 }] }; enviar(x);
  }, cambio);
  await pon({}); await page.waitForFunction(() => document.querySelectorAll('[aria-description^="Tiene billete"]').length === 2);
  await pon({ se: true }); await page.waitForTimeout(300); assert.equal(await billetes(), 1);
  assert.match(await page.locator('.via-palanca .tb-dest').first().getAttribute('aria-label'), /¡Te llevaría a \S+!$/);
  await pon({ se: true, reloj: true }); await page.waitForTimeout(300); assert.equal(await billetes(), 0, 'es la última ronda: el tren ya no sale');
  assert.deepEqual(fallos, []); if (RULES.train.every !== 2) return;
  // el tren ya ha pasado y viene un minijuego: el cartel no dice que esté a punto de salir otra vez
  await page.evaluate(() => { const { E, enviar } = window.muestra, x = structuredClone(E['mini-explica']); Object.assign(x.game, { seq: 701, events: [], mapa: 'juguete', trip: { ...E.palanca.game.trip, round: 2 } }); enviar(x); });
  await page.waitForFunction((n) => document.querySelector('.tb-sor-train').getAttribute('aria-label') === `El tren sale en la ronda ${n}`, 4);
  assert.deepEqual(fallos, []);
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
  assert.match(textos, /¡Te llevaría a (\S+), con \S+ y \S+!/);
  assert.match(textos, /¡Te llevaría a \S+!/);
  assert.doesNotMatch(textos, /Y a /);
  assert.deepEqual(fallos, []);
});

/** Lo que se puede pulsar, escribir o alcanzar con el tabulador en las respuestas. */
const alcanzables = (page) => page.locator('.via-respuestas').evaluate((el) => [...el.querySelectorAll('button, input, [tabindex]')].filter((n) => n.checkVisibility() && !n.disabled && n.tabIndex >= 0).map((n) => n.className));
const PUNTOS = /\bpuntos?\b/i;

test('dos personas: contesta quien tira, y quien mira ve la misma pregunta sin poder tocarla y luego qué ha contestado', OPTS, async (t) => {
  const srv = await startBoardServer({ timings: SLOW });
  t.after(() => srv.close());
  const { questions } = srv.hub, { forTurn } = questions;
  questions.forTurn = (...args) => { for (let n = 0; ; n++) { const served = forTurn(...args); if (n > 200 || [...served.values()][0].question.t === 'multiple') return served; } };
  const people = await srv.players(2), stage = await reach(srv, people, 'pregunta'); stage.mute = true;
  const who = onTurn(people), other = people.find((p) => p !== who), name = (p) => last(p).room.players.find((x) => x.id === last(p).you.id).name;
  const ruta = `#/online/viaje/${stage.code}`, juega = await abrir(t, srv, who, ruta); if (!juega) return;
  const mira = await abrir(t, srv, other, ruta, { height: 657 });
  await Promise.all([juega, mira].map((page) => page.waitForSelector('.via-q .answer', { timeout: 30_000 })));
  const texts = (page) => page.locator('.via-q .answer__text').allTextContents();
  assert.deepEqual(await texts(mira), await texts(juega), 'las mismas opciones, en el mismo orden');
  assert.match(await juega.locator('.tb-q__who').textContent(), /¡Contestas tú!/);
  assert.match(await mira.locator('.tb-q__who').textContent(), new RegExp(`Le toca a ${name(who)}`));
  assert.equal((await alcanzables(juega)).length, 4);
  assert.deepEqual(await alcanzables(mira), []);
  await mira.keyboard.press('1');
  await mira.locator('.via-q .answer').first().click({ force: true });
  assert.equal(await mira.locator('.answer.is-selected').count(), 0);
  // mientras, lo suyo: qué número saldrá y los gestos
  await mira.locator('.via-mientras .via-adivina button').nth(2).click();
  await mira.waitForSelector('.via-adivina [data-n="3"][aria-pressed=true]');
  await mira.locator('.via-mientras .sala-tray__toggle').click();
  await mira.locator('.via-mientras .emote-b:visible').first().click();
  assert.equal(srv.room(stage.code).game.phase, 'pregunta', 'y no ha contestado por nadie');
  await juega.locator('.via-q .answer').nth(1).click();
  await Promise.all([juega, mira].map((page) => page.waitForSelector('.via-q .qcard.is-explained', { timeout: 15_000 })));
  assert.match(await mira.locator('.tb-q__who').textContent(), new RegExp(`Respuesta de ${name(who)}`));
  assert.equal(await mira.locator('.answer:has(.via-suya)').evaluate((el) => [...el.parentElement.children].indexOf(el)), 1, 'su cara, en la que ha elegido');
  assert.match(await mira.locator('.qcard__explain').textContent(), new RegExp(`${name(who)}!`));
  assert.equal(await mira.locator('[data-act=seguir]').count(), 0);
  assert.equal(await juega.locator('[data-act=seguir]').count(), 1);
  for (const page of [juega, mira]) { assert.doesNotMatch(await page.locator('body').innerText(), PUNTOS); assert.deepEqual(page.fallos, []); }
  assert.deepEqual(srv.warnings, []);
});

test('quien mira no puede tocar la respuesta en ningún tipo de pregunta', OPTS, async (t) => {
  const m = await muestra(t, { ver: 'pregunta-mira', espera: '.via-q.es-mira' }); if (!m) return;
  for (const tipo of ['larga', 'verdadero', 'unir', 'ordenar', 'escribir', 'numero', 'reloj', 'digital', 'pagar', 'mapa&mapa=01d2f60498cf']) {
    await m.page.goto(`${m.url}&tipo=${tipo}`); await m.page.waitForSelector('.via-q.es-mira .via-respuestas > :not([hidden])');
    assert.deepEqual(await alcanzables(m.page), [], tipo);
    assert.equal(await m.page.locator('.via-q .fmt__check:visible').count(), 0, tipo);
  }
  assert.deepEqual(m.fallos, []);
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

test('el minuto para decidir no enseña el reloj hasta los últimos segundos; en la ronda en que no sale el tren, la palanca lo dice; la voz va sola donde se contesta, y «Seguir» se queda pulsado', OPTS, async (t) => {
  const m = await muestra(t, { extra: '&quieto=1' }); if (!m) return;
  const { page, fallos, pon } = m, reloj = page.getByLabel('Tiempo para decidir');
  const manda = (id, seq, cambio) => page.evaluate(({ id, seq, cambio }) => { const { E, enviar } = window.muestra, x = structuredClone(E[id]), { queda, ronda, deprisa } = cambio; Object.assign(x.game, { seq, events: [] }); if (queda) x.game.endsAt = 1_800_000_000_000 + queda * 1000; if (deprisa) x.game.ms = queda * 1000; if (ronda) { x.game.trip.round = ronda; x.game.now.sides = { izquierda: [], derecha: [] }; } enviar(x); }, { id, seq, cambio });
  const { lastMs } = BOARD_TIMES;
  await manda('destino', 600, { queda: lastMs / 1000 + 4 }); await page.waitForSelector('.tb-dest');
  assert.equal(await reloj.isVisible(), false);
  await reloj.waitFor({ state: 'visible', timeout: 10_000 });
  assert.ok(Number(await reloj.textContent()) <= lastMs / 1000);
  await page.waitForFunction(() => document.querySelector('.tb').textContent.includes('Te quedan 15 segundos para decidir.'));
  await manda('destino', 601, { queda: 15, deprisa: true }); await page.waitForTimeout(300);
  assert.equal(await reloj.isVisible(), true, 'con «Decidir deprisa», desde el principio');
  await manda('palanca', 602, { ronda: 3 }); await page.waitForFunction(() => document.querySelector('.via-turno').textContent.includes('El tren sale en la ronda 4.'));
  assert.match(await page.getByRole('region', { name: 'Turno' }).textContent(), /Pasa por Fauna y Cronos.*Pasa por Cosmos/);
  const voz = () => page.evaluate(() => window.muestra.log.filter(([x]) => x === 'voz').length);
  await pon('pregunta', 603); await page.waitForFunction(() => window.muestra.log.some(([x]) => x === 'voz'));
  await pon('solucion', 604); await page.locator('[data-act=seguir]').click();
  assert.equal(await page.locator('[data-act=seguir]').textContent(), '¡Seguimos!'); assert.equal(await page.locator('[data-act=seguir]').isDisabled(), true);
  await pon('turno', 605); await page.waitForSelector('.via-q', { state: 'detached' });
  const antes = await voz(); await pon('pregunta-mira', 606); await page.waitForSelector('.via-q.es-mira'); await page.waitForTimeout(600);
  assert.equal(await voz(), antes, 'a quien mira no se le lee sola');
  await page.locator('.via-q .qcard__speak').click(); assert.equal(await voz(), antes + 1, 'pero puede pedirlo');
  assert.deepEqual(fallos, []);
});

test('si a quien juega se le corta la conexión a media fase, quien espera lo lee en su tarjeta; y al volver, lo de antes', OPTS, async (t) => {
  const m = await muestra(t, { extra: '&quieto=1' }); if (!m) return;
  const { page, fallos } = m, dice = (re) => page.waitForFunction((src) => new RegExp(src).test(document.querySelector('.via-turno .tb-turn__msg')?.textContent ?? ''), re.source, { timeout: 8000 });
  // la misma fase (misma `seq`) otra vez: solo cambia si está conectado. Así llega cuando se le cae la red mientras elige
  const manda = (conectado) => page.evaluate((conectado) => { const { E, enviar } = window.muestra, x = structuredClone(E.destino); Object.assign(x.game, { seq: 700, events: [], turn: 1, endsAt: conectado ? x.game.endsAt + 60_000 : null }); x.room.players[1].connected = conectado; enviar(x); }, conectado);
  await manda(true); await dice(/Elige a dónde va/);
  await manda(false); await dice(/Se le ha cortado la conexión/);
  assert.equal(await page.getByLabel('Tiempo para decidir').isVisible(), false, 'y sin reloj: se le espera');
  await manda(true); await dice(/Elige a dónde va/);
  assert.deepEqual(fallos, []);
});

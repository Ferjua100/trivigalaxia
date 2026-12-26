// Las pantallas de quien juega un torneo (docs/TORNEO.md §12 y §17), en un navegador de verdad. Primero, una a una, con la página de muestra
// (/dev/torneo.html?paso=…): la sala de verdad con un servidor de mentira. Después, un torneo de amigos entero contra el servidor.
// Pide Playwright, como guias-navegador.test.js; sin él se salta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { abrir, OPTS } from '../navegador-kit.js';
import { classroom, last, sleep, until } from '../torneo-aula.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const libre = () => new Promise((res, rej) => { const s = net.createServer(); s.on('error', rej); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); }); });

/** La página de muestra. `ve(paso, extra)` la abre en una pantalla; lo que pide al servidor de mentira, en `pide()`. */
async function muestra(t, size = { width: 360, height: 640 }) {
  const port = await libre(), web = spawn(process.execPath, ['tools/dev-static.mjs', String(port)], { cwd: ROOT, stdio: 'ignore' }), url = `http://localhost:${port}`;
  t.after(() => web.kill());
  for (let n = 0; n < 60 && !await fetch(`${url}/dev/torneo.html`).then((r) => r.ok, () => false); n++) await sleep(100);
  const page = await abrir(t, { url }, { client: { cookies: new Map() } }, 'dev/torneo.html?paso=espera', size); if (!page) return null;
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load|404|Loading media from/.test(m.text())) page.fallos.push(m.text()); });
  const ve = async (paso, extra = '') => {
    await page.goto(`${url}/dev/torneo.html?paso=${paso}&quieto=1${extra}`);
    await page.waitForSelector('.tor-sala[data-screen], .tor-ami__campos', { timeout: 20_000 });
    await page.waitForTimeout(250);
  };
  return { page, ve, pide: (type) => page.evaluate((one) => window.movil.pide.filter(({ t }) => t === one), type) };
}
const texto = (page, sel) => page.locator(sel).first().innerText();

/** Lo que no cabe: la página que se desplaza, el texto que se sale o queda cortado y los botones que no se aciertan con el dedo. */
const apuros = (page, scroll) => page.evaluate((scrolls) => {
  const out = [], d = document.documentElement, root = document.querySelector('.tor-encima:not([hidden])') ?? document.querySelector('.tor-sala__sitio, .tor-ami');
  if (!scrolls && d.scrollHeight > innerHeight + 1) out.push(`se desplaza ${d.scrollHeight - innerHeight} px`);
  if (d.scrollWidth > innerWidth + 1) out.push('se sale de ancho');
  for (const e of root.querySelectorAll('*')) {
    if (!e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) || e.closest('[aria-hidden=true], .sr-only')) continue;
    const r = e.getBoundingClientRect(), text = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!r.width) continue;
    if (e.matches('button, a') && !e.disabled && !e.closest('.is-reveal, .is-corrected') && (r.height < 43.5 || r.width < 43.5)) out.push(`botón pequeño: ${e.className} ${Math.round(r.width)}×${Math.round(r.height)}`);
    if (e.matches('button, a') && (r.right > innerWidth + 1 || r.left < -1)) out.push(`botón que se sale: ${e.className}`);
    if (text && (r.right > innerWidth + 1 || r.left < -1)) out.push(`se sale: «${e.textContent.slice(0, 40)}»`);
    if (text && getComputedStyle(e).overflow !== 'visible' && e.scrollWidth > e.clientWidth + 1) out.push(`cortado: «${e.textContent.slice(0, 40)}»`);
  }
  return out;
}, scroll);
const UNO = ['crear', 'espera', 'espera-amigos', 'espera-invitado', 'como', 'sorteo', 'regla', 'vs', 'vs-trio', 'vs-trio-manos', 'vs-copa', 'rumbos', 'duelo', 'contestado', 'bien', 'casi', 'ultima', 'ultima-amigos', 'puente-trio', 'trio', 'desempate', 'duelo-puente', 'puente-casi', 'duelo-eclipse', 'duelo-rumbos'];
const DOS = ['reloj', 'reloj-casi', 'pagar', 'pagar-casi', 'unir', 'unir-casi', 'ordena', 'ordena-casi', 'escribir', 'escribir-casi', 'vf', 'resultado', 'grada', 'desquite', 'cazaluces', 'ordena5', 'ordena5-casi', 'puente-ordena5', 'larga-casi', 'largavf-casi', 'cielo-amigos', 'momentos-amigos', 'cazaluces-dibujos', 'llegar-tarde', 'sera', 'tocopa', 'pronostico', 'finalista', 'final-vs', 'final-presenta', 'final', 'final-grada', 'final-grada-bien', 'final-mira', 'mencion', 'fin', 'fin-invitado', 'fin-amigos', 'pausa', 'silencio', 'dormido'];

for (const [name, pasos] of [['de la espera al duelo', UNO], ['el reloj, las monedas y de ahí a la fiesta', DOS]]) {
  test(`a 360×640 todo cabe y se lee, ${name}`, OPTS, async (t) => {
    const s = await muestra(t); if (!s) return;
    const bad = [];
    for (const paso of pasos) { await s.ve(paso); for (const one of await apuros(s.page, false)) bad.push(`${paso}: ${one}`); }
    assert.deepEqual(bad, []);
    assert.deepEqual(s.page.fallos, []);
  });
}

for (const [donde, width, height] of [['tableta', 768, 1024], ['un portátil bajo', 1366, 768]]) test(`en ${donde}, la grada cabe con Cazaluces, su dibujo, la explicación y los ánimos`, OPTS, async (t) => {
  const s = await muestra(t, { width, height }); if (!s) return;
  for (const paso of ['cazaluces', 'cazaluces-figura']) {
    await s.ve(paso);
    assert.deepEqual(await apuros(s.page, false), [], paso);
    await s.page.locator('.tor-extra__o button').first().click(); await s.page.locator('.tor-extra__more button').waitFor();
    assert.deepEqual(await apuros(s.page, false), [], `${paso}, ya contestada`);
  }
  assert.deepEqual(s.page.fallos, []);
});

test('con letra grande, «¡Listo!» queda fijo abajo; y ningún texto se sale', OPTS, async (t) => {
  const s = await muestra(t); if (!s) return;
  for (const paso of ['bien', 'casi', 'puente-casi', 'pagar-casi', 'mapa-casi', 'reloj-casi']) {
    await s.ve(paso, '&letra=grande');
    const box = await s.page.locator('[data-act=listo]').boundingBox();
    assert.ok(box.y > 0 && box.y + box.height <= 640, `${paso}: el botón se ve (${JSON.stringify(box)})`);
    assert.deepEqual(await apuros(s.page, true), [], paso);
  }
  assert.deepEqual(s.page.fallos, []);
});

test('un duelo de tres dice que ganan dos, también en una ronda sorpresa; en «Cómo va», las copas y los duelos que son', OPTS, async (t) => {
  const s = await muestra(t); if (!s) return;
  const { page } = s;
  for (const paso of ['vs-trio', 'vs-trio-manos']) { await s.ve(paso); assert.match(await texto(page, '.tor-vs__abajo'), /Ganan dos/, paso); assert.match(await page.locator('.sr-only[aria-live], [role=status].sr-only').allInnerTexts().then((all) => all.join(' ')), /Ganan dos/, `${paso}, hablado`); }
  assert.match(await texto(page, '.tor-vs__abajo'), /Manos a la obra/);
  await s.ve('puente-trio');
  assert.match(await texto(page, '.tor-hudp__t'), /Jugáis juntos: [^ ]+, [^ ]+ y tú/);
  await s.ve('como');
  assert.equal(await page.locator('.tor-como__c svg').count(), 3);
  await page.evaluate(async () => { const { tournaments: to } = await import('/js/online/tournament-client.js'); window.movil.di({ t: 'to_state', now: Date.now(), seq: 1e6, tour: { ...to.tour, plan: { duels: 2, cups: 3 } }, you: to.you }); });
  await page.waitForFunction(() => /Después de 2 duelos/.test(document.querySelector('.tor-como').textContent), null, { timeout: 5000 });
  assert.deepEqual(page.fallos, []);
});

test('el resultado del Puente: sin ninguna tabla no hay fiesta, y cruzando de tres en tres caben las tres caras', OPTS, async (t) => {
  const s = await muestra(t); if (!s) return;
  await s.ve('grada');
  const mira = (bridge, rivals) => s.page.evaluate(async ([b, who]) => {
    const { ResultScreen } = await import('/js/views/torneo-sala/grada.js'), { tournaments: to } = await import('/js/online/tournament-client.js'), sounds = [], lines = [];
    let confetti = 0;
    document.documentElement.classList.remove('reduce-motion');
    const env = { to, ctx: { sfx: { play: (name) => sounds.push(name) }, fx: { confetti: () => { confetti += 1; } } }, live: (text) => lines.push(text) };
    const { el } = ResultScreen(env, { done: { id: 'r3d1', rivals: who, lights: b.planks ? 1 : 0, theirs: who.map(() => 0), won: b.planks >= b.goal, tie: false, comeback: false, special: 'puente', bridge: b } });
    document.querySelector('.tor-sala__sitio').replaceChildren(el);
    const art = el.querySelector('.tor-puente').getBoundingClientRect(), faces = [...el.querySelectorAll('.tor-puente > svg')].map((face) => face.getBoundingClientRect());
    return { text: el.innerText, sounds, party: confetti, live: lines.join(' '), faces: faces.map(({ left, right }) => left >= art.left - 1 && right <= art.right + 1) };
  }, [bridge, rivals]);
  const none = await mira({ planks: 0, goal: 6 }, ['t5']), some = await mira({ planks: 3, goal: 6 }, ['t5']), all = await mira({ planks: 9, goal: 9 }, ['t5', 't6']);
  assert.match(none.text, /¡Qué puente más difícil!/); assert.doesNotMatch(none.text, /clavado|Buen equipo|Buen trozo|brillas/);
  assert.deepEqual([none.party, none.sounds, some.party, some.sounds], [0, [], 0, []], 'sin confeti ni sonido de victoria');
  assert.match(some.text, /¡Buen equipo!/); assert.doesNotMatch(some.text, /clavado/);
  assert.match(all.text, /¡Habéis cruzado!/); assert.deepEqual([all.party, all.sounds], [1, ['win']]);
  assert.deepEqual([none.faces, all.faces], [[true, true], [true, true, true]]);
  assert.deepEqual(s.page.fallos, []);
});

test('las respuestas van en orden propio: la tecla y el color, con el sitio; al servidor, el índice de siempre', OPTS, async (t) => {
  const s = await muestra(t, { width: 1366, height: 768 }); if (!s) return;
  await s.ve('duelo');
  const { page } = s, seen = await page.locator('.tor-duelo .answer:visible').evaluateAll((all) => all.map((one) => one.querySelector('.answer__text')?.textContent.trim() ?? one.textContent.trim()));
  const real = await page.evaluate(async () => (await import('/js/online/room-client.js')).roomClient.room.round.question.options);
  assert.deepEqual([...seen].sort(), [...real].sort());
  await s.ve('duelo');
  assert.deepEqual(await page.locator('.tor-duelo .answer:visible').evaluateAll((all) => all.map((one) => one.querySelector('.answer__text')?.textContent.trim() ?? one.textContent.trim())), seen, 'al recargar, el mismo orden');
  assert.equal(await page.evaluate(() => document.activeElement.className.includes('qcard')), true, 'el foco, en el enunciado');
  await page.keyboard.press('2');
  await page.waitForFunction(() => window.movil.pide.some(({ t }) => t === 'answer'));
  assert.equal((await s.pide('answer'))[0].answer, real.indexOf(seen[1]), 'la tecla 2 es la segunda de esta pantalla');
  await s.ve('vf');
  assert.deepEqual(await page.locator('.tor-duelo .answer:visible').evaluateAll((all) => all.map((one) => one.textContent.trim().replace(/[VF]$/, ''))), ['Verdadero', 'Falso'], 'estas dos no se mueven');
  // Dos rumbos, con 1-3
  await s.ve('rumbos');
  await page.keyboard.press('2');
  await page.waitForFunction(() => window.movil.pide.some(({ t }) => t === 'to_pick'));
  assert.equal((await s.pide('to_pick'))[0].pack, await page.locator('.tor-rumbos__g button').nth(1).getAttribute('data-pack'));
  assert.deepEqual(page.fallos, []);
});

test('cada toque pide lo suyo: listo, desquite, ánimos, ¿qué será?, pronóstico, saludo y «¿Sigues ahí?»', OPTS, async (t) => {
  const s = await muestra(t); if (!s) return;
  const { page } = s, pedido = async (type) => { await page.waitForFunction((one) => window.movil.pide.some(({ t }) => t === one), type, { timeout: 5000 }); return (await s.pide(type)).at(-1); };
  await s.ve('casi');
  assert.equal(await page.locator('.tor-duelo').getByText('✗').count(), 0, 'un fallo no lleva cruz');
  await page.click('[data-act=listo]');
  assert.equal(typeof (await pedido('to_ready')).index, 'number');
  await page.waitForFunction(() => /Esperando a/.test(document.querySelector('[data-act=listo]').textContent));

  await s.ve('desquite');
  const answers = page.locator('.tor-extra__o button');
  const n = await answers.evaluateAll((all) => all.findIndex((one) => one.dataset.value === '0'));
  await answers.nth(n).click();
  assert.equal((await pedido('to_extra')).answer, 0);
  await page.waitForSelector('.tor-extra .is-done, .tor-extra.is-done');
  await page.locator('.tor-entre__tabs button').nth(1).click();
  await page.locator('[data-cheer]').first().click();
  assert.equal((await pedido('to_cheer')).i, 0);
  await page.click('[data-act=frases]');
  assert.match(await page.locator('[data-cheer]').first().innerText(), /¡/);

  await s.ve('sera'); await page.locator('[data-shape]').nth(1).click(); await pedido('to_guess'); await page.waitForSelector('[data-shape].is-on, [data-shape][aria-pressed=true]');
  await s.ve('pronostico'); await page.locator('.tor-pron__op').nth(2).click(); const fan = await pedido('to_fan'); assert.ok(fan.cup && fan.who);
  await s.ve('espera'); await page.locator('[data-hello="2"]').click(); assert.equal((await pedido('to_hello')).i, 2);
  await s.ve('dormido'); await page.locator('.tor-aqui .btn').click(); await pedido('to_here');
  await s.ve('fin-amigos'); await page.click('[data-act=uno-corto]'); assert.equal((await pedido('to_again')).pace, 'corto');
  assert.deepEqual(page.fallos, []);
});

test('se corta la conexión y vuelve; otra pantalla se queda con el sitio y se recupera con «Seguir aquí»', OPTS, async (t) => {
  const s = await muestra(t); if (!s) return;
  const { page } = s;
  await s.ve('duelo');
  await page.evaluate(() => window.movil.corta());
  await page.waitForFunction(() => /conexión|Volviendo|Reconect/i.test(document.body.innerText), null, { timeout: 8000 });
  await page.evaluate(() => window.movil.vuelve());
  await page.waitForFunction(() => !/Se ha cortado|Volviendo|Reconect/i.test(document.body.innerText) && document.querySelector('.tor-duelo .answer:not(:disabled)'), null, { timeout: 20_000 });
  await page.evaluate(() => window.movil.fuera('replaced'));
  await page.waitForSelector('[data-act=seguir-aqui]');
  await page.click('[data-act=seguir-aqui]');
  await page.waitForSelector('.tor-sala[data-screen=duel] .answer');
  assert.deepEqual(page.fallos, []);
});

test('un torneo de amigos entero desde las pantallas: crear, invitar, aceptar, jugar, recargar y otro más', { ...OPTS, timeout: 180_000 }, async (t) => {
  const room = await classroom(t, { people: 3, kind: 'friends', scale: 0.12, start: false, config: { pace: 'corto' } }), { srv } = room;
  const ana = await srv.registerUser(), leo = await srv.registerUser();
  await ana.client.post('/api/friends/requests', { username: leo.username });
  assert.equal((await leo.client.post(`/api/friends/requests/${ana.id}/accept`)).status, 200);
  // Ana crea el suyo con tres toques
  const page = await abrir(t, srv, ana, '#/torneo'); if (!page) return;
  await page.locator('[data-act=crear]').click();
  await page.waitForSelector('.tor-sala[data-screen=lobby]', { timeout: 15_000 });
  const code = new URL(page.url()).hash.split('/')[2];
  assert.match(code, /^[A-Z0-9]{5}$/);
  // Leo está en otra pantalla y le llega la invitación
  const otra = await abrir(t, srv, leo, '#/ayuda', { width: 360, height: 640 });
  await until(() => srv.ctx.gateway.connections().some((c) => c.key === `u${leo.id}` && c.open), 'Leo está conectado', 15_000); await sleep(800);
  await page.click('[data-act=invitar]');
  await page.locator('.modal').getByRole('button', { name: /Invitar/ }).first().click();
  await otra.waitForSelector('.onglobal-invite', { timeout: 15_000 });
  assert.match(await texto(otra, '.onglobal-invite'), /Torneo/);
  await otra.click('.onglobal-invite [data-act=unirme]');
  await otra.waitForSelector('.tor-sala[data-screen=lobby]', { timeout: 15_000 });
  const tour = srv.services.tournaments.rooms.get(code);
  assert.equal([...tour.people.values()].filter(({ left }) => !left).length, 2);

  // y entra en el de sus amigos, que se juega entero
  assert.deepEqual([page.fallos, otra.fallos], [[], []]);
  await otra.evaluate(() => { location.hash = '#/online'; });
  await otra.locator('.modal .btn').last().click({ timeout: 8000 }).catch(() => {});
  await until(() => [...tour.people.values()].filter(({ left }) => !left).length === 1, 'Leo ha salido', 10_000);
  await otra.evaluate((to) => { location.hash = `#/torneo/${to}`; }, room.code);
  await otra.waitForSelector('.tor-sala[data-screen=lobby]', { timeout: 15_000 });
  await until(() => [...room.tour().people.values()].filter(({ left }) => !left).length === 4, 'Leo ya está con sus amigos', 10_000);      // la pantalla puede ir por delante del servidor
  await room.start();
  let reloaded = false;
  const seen = new Set(), end = Date.now() + 100_000;
  while (Date.now() < end) {
    const screen = await otra.evaluate(() => document.querySelector('.tor-sala')?.dataset.screen ?? '').catch(() => '');
    seen.add(screen);
    if (screen === 'finished') break;
    if (screen === 'duel' && !reloaded) { reloaded = true; await otra.reload(); await otra.waitForFunction(() => document.querySelector('.tor-sala')?.dataset.screen, null, { timeout: 15_000 }); }
    await otra.evaluate(() => { for (const sel of ['.tor-duelo .answer:not(:disabled)', '[data-act=listo]:not(:disabled)', '.tor-rumbos__g button']) document.querySelector(sel)?.click(); }).catch(() => {});
    await sleep(60);
  }
  for (const screen of ['vs', 'duel', 'finished']) assert.ok(seen.has(screen), `pasa por «${screen}»: ${[...seen]}`);
  await until(() => last(room.host).you.prizes, 'hay premios');
  await otra.waitForSelector('[data-act=salir-fin]');
  assert.match(await texto(otra, '.tor-sala'), /Para contar en casa/);
  assert.equal(await otra.locator('[data-act=otro]').count(), 0, 'eso, solo quien lo creó');
  await room.host.ws.send({ t: 'to_again', rid: 'otro', pace: 'corto' });
  await otra.waitForSelector('.tor-sala[data-screen=lobby]', { timeout: 15_000 });      // y se entra sin hacer nada
  assert.deepEqual([page.fallos, otra.fallos], [[], []]);
});

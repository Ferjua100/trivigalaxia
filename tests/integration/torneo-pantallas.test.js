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

/* ───── la Copa Galaxia (docs/TORNEO.md §24) ───── */
const COPA = ['equipos-llevo', 'equipos-voy', 'equipos-sustituye', 'equipos-llevo-sustituye', 'copa-cuenta', 'copa-llevo', 'copa-voy', 'copa-contestada', 'copa-se-cae', 'copa-sin-conexion', 'copa-bien', 'copa-casi', 'copa-ultima', 'copa-empate', 'copa-empate-mira', 'copa-acaba', 'copa-mira', 'ceremonia-galaxia', 'ceremonia-equipo', 'fin-galaxia', 'fin-equipo', 'fin-equipo-ya', 'fin-equipo-poco', 'fin-equipo-invitado'];
/** Las palabras de §3 que no se dicen a nadie, y las que el dueño no quiere en la Copa. */
const NUNCA = /elimin|perd(?:er|ido|edor)|derrot|último puesto|capit[aá]n(?!a_)|campe[oó]n|\bniñ[oa]s?\b|igualad/i;

for (const [width, height] of [[1366, 657], [1366, 600], [1280, 585], [360, 640], [390, 844], [820, 1180], [1920, 1080]]) test(`la Copa Galaxia cabe entera a ${width}×${height}, con nombres de 16 letras y equipos de 3 a 14`, OPTS, async (t) => {
  const s = await muestra(t, { width, height }); if (!s) return;
  const bad = [];
  for (const paso of [...COPA, ...['equipos-llevo', 'equipos-voy', 'equipos-llevo-sustituye'].flatMap((id) => [`${id}&equipo=3`, `${id}&equipo=9`, `${id}&equipo=14`])]) {
    await s.ve(paso, '&nombres=largos');
    if (/bien|casi|acaba/.test(paso)) await s.page.waitForTimeout(1200);          // con la explicación ya puesta
    for (const one of await apuros(s.page, false)) bad.push(`${paso}: ${one}`);
    const [top, text] = await s.page.evaluate(() => [document.querySelector('.tor-hudg')?.getBoundingClientRect().height ?? 0, document.querySelector('.tor-sala').innerText]);
    if (top > 110.5) bad.push(`${paso}: la cabecera mide ${top}`);
    if (NUNCA.test(text)) bad.push(`${paso}: ${text.match(NUNCA)[0]}`);
  }
  assert.deepEqual(bad, []);
  assert.deepEqual(s.page.fallos, []);
});

test('la pantalla final con letra grande: en los portátiles cabe entera; en el móvil, «Salir» siempre a la vista', OPTS, async (t) => {
  const s = await muestra(t, { width: 1366, height: 657 }); if (!s) return;
  for (const [width, height] of [[1366, 657], [1366, 600], [1280, 585], [360, 640]]) for (const paso of ['fin-galaxia', 'fin-otros', 'fin-equipo']) {
    await s.page.setViewportSize({ width, height }); await s.ve(paso, '&nombres=largos&letra=grande');
    const [baja, sale] = await s.page.evaluate(() => [document.scrollingElement.scrollHeight - innerHeight, document.querySelector('[data-act=salir-fin]').getBoundingClientRect().bottom - innerHeight]);
    assert.ok(sale <= 0, `${width}×${height} ${paso}: «Salir», ${sale} px por debajo`); if (width > 800) assert.ok(baja <= 1, `${width}×${height} ${paso}: baja ${baja} px`);
  }
  await s.page.setViewportSize({ width: 360, height: 640 }); await s.ve('copa-sin-conexion', '&nombres=largos&letra=grande');
  assert.ok(await s.page.evaluate(() => document.scrollingElement.scrollHeight - innerHeight) <= 1, 'el aviso de quien lleva el equipo cabe');
  assert.deepEqual(s.page.fallos, []);
});

test('la Copa Galaxia de principio a fin: qué lee y qué oye quien va en un equipo, sin nombrar a los demás ni decir quién gana', OPTS, async (t) => {
  const s = await muestra(t, { width: 1366, height: 657 }); if (!s) return;
  const { page, ve, pide } = s, ir = (id) => page.evaluate((one) => window.movil.ir(one), id), oye = (text) => page.waitForFunction((one) => document.querySelector('.tor-sala > .sr-only').textContent === one, text, { timeout: 5000 });
  await ve('equipos-voy');
  assert.equal(await texto(page, '.tor-equipo h1'), 'Vas en el equipo de Trasto.'); assert.equal(await texto(page, '.tor-equipo__regla'), 'Una luz si acierta Trasto. Otra si acierta al menos la mitad del equipo.');
  assert.equal(await texto(page, '.tor-equipo li.is-yo'), 'Galleta'); assert.equal(await page.locator('.tor-equipo [aria-current=true]').count(), 1);
  assert.equal(await page.evaluate(() => document.activeElement.tagName), 'H1', 'el foco, en el título'); await oye('Vas en el equipo de Trasto');
  // con la cuenta, la misma pantalla: no se vuelve a hacer
  await page.evaluate(() => { document.querySelector('.tor-equipo').dataset.misma = '1'; });
  await ir('copa-cuenta'); await page.waitForFunction(() => /Empieza en [123]$/.test(document.querySelector('.tor-cuenta').textContent));
  assert.equal(await page.locator('.tor-equipo[data-misma]').count(), 1);
  // la pregunta: solo mi equipo
  await ir('copa-voy'); await page.locator('.tor-duelo .answer:not(:disabled)').first().waitFor();
  const arriba = page.locator('.tor-hudg [role=img][aria-label^="Equipo"]');
  assert.equal(await arriba.getAttribute('aria-label'), 'Equipo de Trasto: 4 luces.'); assert.equal((await page.locator('.tor-hudg__l').innerText()).replace(/\s+/g, ' ').replaceAll(' ×2', ''), 'Trasto Equipo');
  assert.equal(await page.locator('.tor-hudg .tor-luces').count(), 2); assert.doesNotMatch(await texto(page, '.tor-duelo'), /Quasar|Pixelina|Esperando/);
  assert.equal(await page.locator('[data-act=listo]').isVisible(), false);
  await page.keyboard.press('1'); await page.waitForFunction(() => window.movil.pide.some(({ t }) => t === 'answer')); assert.equal((await pide('answer')).length, 1);
  assert.equal(await texto(page, '.tor-duelo__dice'), '¡Enviada! Ahora lo vemos.');
  await ir('copa-bien'); await page.waitForFunction(() => /para el equipo/.test(document.querySelector('.tor-duelo__dice').textContent));
  assert.equal(await texto(page, '.tor-duelo__dice'), '¡Eso es! Tu acierto cuenta para el equipo.'); await oye('Has acertado. Tu equipo lleva 6 luces.');
  assert.equal(await page.locator('[data-act=listo]').isVisible(), false, 'pasa sola, como la Gran Final');
  // el desempate de otras dos personas: mirar, sin nada que tocar
  await ir('copa-empate-mira'); await page.locator('.tor-mira__empate').waitFor();
  // mientras se anuncia, la sala aún lleva la pregunta de antes: no se enseña como si fuera la del desempate
  const cambia = (phase) => page.evaluate(async (to) => { const { EXAMPLES } = await import('/dev/torneo-ejemplos.js'); const msg = structuredClone(EXAMPLES.galaxy.rooms['tie-watch']); msg.room.phase = to; window.movil.di(msg); }, phase);
  assert.equal(await page.locator('.tor-mira__p').count(), 1); await cambia('scoreboard'); await page.locator('.tor-mira__p').waitFor({ state: 'detached' });
  assert.equal(await page.locator('.tor-mira__empate').count(), 1); await cambia('question'); await page.locator('.tor-mira__p').waitFor();
  assert.equal((await texto(page, '.tor-mira__empate')).replace(/\s+/g, ' '), '¡Empate! Una pregunta más, solo para Trasto y Quasar. Gana quien acierte antes.'); await oye('Empate. Una pregunta más para Trasto y Quasar. Gana quien acierte antes.');
  assert.equal(await page.locator('.tor-mira button').count(), 0);
  assert.deepEqual(await page.locator('.tor-mira__equipos [role=img][aria-label^="Equipo"]').evaluateAll((all) => all.map((one) => one.getAttribute('aria-label').split(':')[0])), ['Equipo de Trasto', 'Equipo de Quasar', 'Equipo de Pixelina'], 'en el orden en que llegan, no por luces');
  // se cierra la sala: se queda lo que había
  await page.evaluate(() => window.movil.di({ t: 'room_closed', code: 'QF7KM', reason: 'duel_over' })); await page.locator('.tor-mira__fin').waitFor();
  assert.equal(await texto(page, '.tor-mira__fin'), '¡Y ya está! Mira a la pizarra.');
  await ir('ceremonia-equipo'); await page.locator('.tor-mia').waitFor(); assert.match((await texto(page, '.tor-mia')).replace(/\s+/g, ' '), /¡Tu equipo gana la Copa Galaxia! El equipo de Trasto\./); await oye('¡Tu equipo gana la Copa Galaxia!');
  assert.deepEqual(page.fallos, []);
});

test('la Copa Galaxia: las frases de cada momento, letra por letra, y a quien no la gana no se le dice nada', OPTS, async (t) => {
  const s = await muestra(t, { width: 1366, height: 600 }); if (!s) return;
  const { page, ve } = s, dice = async (paso, sel, text) => { await ve(paso); await page.waitForFunction(([where, want]) => document.querySelector(where)?.innerText.replace(/\s+/g, ' ').trim() === want, [sel, text], { timeout: 4000 }).catch(() => {}); assert.equal((await texto(page, sel)).replace(/\s+/g, ' ').trim(), text, paso); };
  const nota = '.tor-res__galaxia';
  await dice('equipos-llevo', '.tor-equipo h1', '¡Llevas un equipo!'); assert.equal(await texto(page, '.tor-equipo__regla'), 'Una luz si aciertas tú. Otra si acierta al menos la mitad del equipo.');
  assert.match(await page.locator('.tor-sala > .sr-only').textContent(), /^Llevas un equipo: .+ y /);
  await dice('equipos-llevo-sustituye', '.tor-equipo__por', 'Llevas el equipo de la Copa Luna: Pixelina no está.');
  await ve('equipos-sustituye'); assert.equal(await page.locator('.tor-equipo__por').count(), 0, 'eso solo se le dice a quien lo lleva');
  await dice('copa-llevo', '.tor-hudg h2', 'Equipo de Pixelina'); assert.match(await texto(page, '.tor-hudg__l'), /^Tú/);
  await dice('copa-sin-conexion', '.tor-duelo__dice', 'La luz de Trasto va con la del equipo hasta que vuelva.');
  assert.equal(await page.locator('.tor-hudg__cara.is-lejos').count(), 1);
  await dice('copa-se-cae', '.tor-duelo__dice', 'Elige una respuesta'); assert.equal(await page.locator('.tor-hudg__cara.is-lejos').count(), 1, 'si acaba de caerse, su cara se apaga, pero su luz aún es suya');
  await dice('copa-ultima', '.tor-duelo__dice', 'Última pregunta. Vale doble.');
  await dice('copa-empate', '.tor-empate p', 'Una más. Si acertáis los dos, gana quien haya contestado antes.');
  await dice('copa-acaba', '.tor-duelo__dice.is-ult', '¡Y ya está! Mira a la pizarra.').catch(async () => { await page.waitForTimeout(1500); assert.equal(await texto(page, '.tor-duelo__dice'), '¡Y ya está! Mira a la pizarra.'); });
  assert.equal(await page.locator('.tor-sala[data-screen=duel]').count(), 1, 'la última corrección no se quita');
  await ve('copa-casi'); await page.waitForTimeout(1200); assert.equal(await page.locator('.tor-duelo__dice').isVisible(), false, 'de quien no acierta no se dice nada: la buena y la explicación');
  await dice('ceremonia-galaxia', '.tor-mia h1', '¡La Copa Galaxia es tuya!'); assert.match(await texto(page, '.tor-mia'), /Y la Copa Cometa también\./);
  await dice('fin-galaxia', '.tor-res h1', '¡La Copa Cometa y la Copa Galaxia son tuyas!'); assert.equal(await texto(page, nota), 'La Copa Galaxia va a tu vitrina. Y 20 monedas para ti.'); assert.equal(await page.locator('.tor-res__copa').count(), 2);
  await dice('fin-equipo', nota, 'Tu equipo ha ganado la Copa Galaxia: 20 monedas para ti.');
  await dice('fin-equipo-ya', nota, 'Tu equipo ha ganado la Copa Galaxia. Sus monedas de hoy ya las tienes.');
  await dice('fin-equipo-poco', nota, 'Tu equipo ha ganado la Copa Galaxia. Sus monedas son para quien contesta la mitad o más.');
  await dice('fin-equipo-invitado', nota, 'Tu equipo ha ganado la Copa Galaxia.'); assert.match(await texto(page, '.tor-res'), /Con una cuenta, tu estampa se queda guardada\./);
  await dice('fin-otros', '.tor-res h1', '¡La Copa Luna es tuya!'); assert.doesNotMatch(await texto(page, '.tor-sala'), /Galaxia/);
  assert.deepEqual(page.fallos, []);
});

test('la Copa Galaxia con letra grande y alto contraste; y una luz encendida se distingue por la forma', OPTS, async (t) => {
  const s = await muestra(t, { width: 1366, height: 657 }); if (!s) return;
  for (const extra of ['&letra=grande&nombres=largos', '&contraste=alto&nombres=largos']) for (const paso of ['equipos-voy', 'copa-voy', 'copa-bien', 'copa-empate-mira', 'fin-equipo']) {
    await s.ve(paso, extra);
    assert.deepEqual((await apuros(s.page, true)), [], `${paso}${extra}`);
  }
  await s.ve('copa-voy', '&contraste=alto');
  // la encendida va llena de color; la apagada es un aro: el fondo de dentro es otro
  const [on, off] = await s.page.evaluate(() => ['.is-on', '.is-off'].map((sel) => getComputedStyle(document.querySelector(`.tor-hudg .tor-luces > ${sel}`)).backgroundImage));
  assert.match(on, /gradient/); assert.equal(off, 'none');
  assert.deepEqual(s.page.fallos, []);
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

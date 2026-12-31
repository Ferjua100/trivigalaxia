// La pizarra del torneo en un navegador de verdad (docs/TORNEO.md §12.3): quien enseña crea el torneo desde el Modo clase y lo lleva hasta el final sin
// tocar el ratón, con gente que contesta por su cuenta. Y, con el guion de /dev/torneo-pizarra.html, que todo cabe con mucha gente y nombres largos.
// Pide Playwright, como torneo-navegador.test.js; sin él se salta. Con TORNEO_FOTOS=/carpeta guarda una captura de cada pantalla.
import test from 'node:test';
import assert from 'node:assert/strict';
import { abrir, muestra, OPTS } from '../navegador-kit.js';
import { correctAnswerFor, wrongAnswerFor } from '../helpers.js';
import { sleep, startTournamentServer } from '../torneo-kit.js';
import { C2S, S2C } from '../../shared/torneo/online.js';

/** Alguien que juega solo: contesta a todo, y acierta casi siempre. */
function juega(who, i) {
  let n = 0;
  const answer = (question) => { try { return ((n += 1) + i) % 4 ? correctAnswerFor(question) : wrongAnswerFor(question); } catch { return 0; } };
  const send = (t, data = {}) => { if (who.ws.ws.readyState === 1) who.ws.send({ t, ...data }); };
  let asked = null;
  who.ws.ws.on('message', (raw) => {
    const msg = JSON.parse(raw.toString());
    if (msg.t === S2C.state) { if (msg.you.status === 'idle') send(C2S.here); if (msg.you.extra && !msg.you.duel) send(C2S.extra, { id: msg.you.extra.id, answer: answer(msg.you.extra.question) }); }
    if (msg.t !== 'room' || msg.room.phase !== 'question' || msg.room.paused || !msg.you || msg.you.answered) return;
    const key = `${msg.room.code}:${msg.room.round.index}`; if (key === asked) return;
    asked = key; setTimeout(() => send('answer', { index: msg.room.round.index, answer: answer(msg.room.round.question) }), 40 + (i * 67) % 260);
  });
}
/** Lo que está mal en la pantalla de ahora: lo que se sale, los nombres cortados y los más pequeños de lo que se lee desde el fondo. */
const mira = () => {
  const screen = document.querySelector('.tor-piz'); if (!screen) return [];
  const box = screen.getBoundingClientRect(), rem = parseFloat(getComputedStyle(document.documentElement).fontSize), out = [];
  if (screen.scrollHeight > screen.clientHeight + 2 || screen.scrollWidth > screen.clientWidth + 2) out.push(`se sale: ${screen.className}`);
  for (const name of screen.querySelectorAll('[data-fit]')) {
    if (!name.offsetParent) continue;
    const at = name.getBoundingClientRect(), size = parseFloat(getComputedStyle(name).fontSize);
    if (name.scrollWidth > name.clientWidth + 1 || at.bottom > box.bottom + 2) out.push(`cortado: ${name.textContent}`);
    const card = name.closest('.tor-duelo')?.getBoundingClientRect(); if (card && at.bottom > card.bottom + 1) out.push(`se sale de su duelo: ${name.textContent}`);
    if (size < (/^M+$/.test(name.textContent) ? 0.75 : 1.2) * rem - 0.5) out.push(`pequeño: ${name.textContent}, ${(size / rem).toFixed(2)} rem`);
  }
  return out;
};

test('del Modo clase a la ceremonia, solo con el teclado', OPTS, async (t) => {
  const srv = await startTournamentServer(); t.after(() => srv.close());
  srv.tournaments.setTimings({ scale: 0.12 });
  const profe = await srv.registerUser(); srv.services.users.setTeacher(profe.id, true);
  const page = await abrir(t, srv, profe, '#/clase?tab=torneo'); if (!page) return;
  const foto = async (name) => { if (process.env.TORNEO_FOTOS) await page.screenshot({ path: `${process.env.TORNEO_FOTOS}/${name}.png` }); };
  await page.locator('[data-act=crear-torneo]:not([disabled])').waitFor({ timeout: 20_000 }); await foto('00-crear');
  assert.equal(await page.locator('.clase-tabs .tabs__list').first().evaluate((el) => el.scrollWidth > el.clientWidth + 1), false, 'las tres pestañas caben enteras');
  await page.locator('[data-act=crear-torneo]').press('Enter');
  await page.locator('.tor-espera').waitFor({ timeout: 20_000 });
  const code = new URL(page.url()).hash.split('/').pop();
  assert.match(code, /^[A-Z0-9]{5}$/);
  assert.equal(await page.locator('[data-act=empezar]').isDisabled(), true, 'sin gente no se empieza');

  const people = [];
  for (let i = 0; i < 6; i++) { const who = i % 3 ? await srv.person() : await srv.guest(`Vega${i}`); people.push(who); juega(who, i); who.ws.send({ t: C2S.join, code, ...(who.guest && { name: who.username }) }); await who.ws.waitFor(S2C.state); }
  await page.waitForFunction(() => document.querySelectorAll('.tor-espera [data-fit]').length === 6); await foto('01-espera');

  // cada pantalla por la que pasa, y lo que nunca puede enseñar
  await page.evaluate(() => {
    window.pasa = [];
    new MutationObserver(() => {
      const screen = document.querySelector('.tor-piz'); if (!screen) return;
      const name = [...screen.classList].find((c) => c.startsWith('tor-') && !['tor-piz', 'tor-plena'].includes(c)) ?? 'carta';
      if (window.pasa.at(-1) !== name) window.pasa.push(name);
      if (screen.querySelector('.tor-duelo') && /fall|acert/i.test(screen.textContent)) window.pasa.push('SE HA CHIVADO');
    }).observe(document.querySelector('.tor-pizarra'), { childList: true, subtree: true, characterData: true });
  });
  await page.keyboard.press('Enter');
  await page.locator('.tor-como').waitFor({ timeout: 15_000 }); await foto('02-como');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.pasa.includes('tor-rondas') || window.pasa.includes('tor-sera'), null, { timeout: 15_000 }); await foto('03-ronda');

  // la pausa, con la barra espaciadora: a pantalla completa, y nadie pierde el sitio
  await page.keyboard.press('Space');
  await page.locator('.tor-capa:not([hidden]) [data-act=seguir]').waitFor({ timeout: 5000 });
  assert.equal(srv.tournaments.rooms.get(code).paused?.by, 'host');
  await page.keyboard.press('Space');
  await page.locator('.tor-capa').waitFor({ state: 'hidden', timeout: 5000 });
  assert.equal(srv.tournaments.rooms.get(code).paused, null);

  const seen = new Set(); let shots = 4;
  for (let n = 0; n < 700 && !await page.locator('.tor-fin').count(); n++) {
    const [name, bad] = await page.evaluate(`[window.pasa.at(-1), (${mira})()]`);
    if (!seen.has(name)) { seen.add(name); await page.waitForTimeout(150); await foto(`${String(shots++).padStart(2, '0')}-${name}`); }
    if (bad.length) { await sleep(500); const [now, still] = await page.evaluate(`[window.pasa.at(-1), (${mira})()]`); if (now === name) assert.deepEqual(still, [], name); }     // recién puesta aún se está midiendo
    await sleep(100);
  }
  await page.locator('.tor-fin').waitFor({ timeout: 5000 }); await foto('99-fin');
  const pasa = await page.evaluate(() => window.pasa);
  for (const name of ['tor-reparto', 'tor-cuadro', 'tor-presenta', 'tor-gran', 'tor-ceremonia', 'tor-fin']) assert.ok(pasa.includes(name), `${name}: ${pasa.join(' → ')}`);
  assert.ok(!pasa.includes('SE HA CHIVADO'));

  // entrando por «Crear», la hoja de la pizarra va detrás de las piezas: si no, los avatares que vuelan en la ceremonia empujaban la pantalla entera
  const hojas = await page.evaluate(() => [...document.querySelectorAll('link[rel=stylesheet]')].map((one) => one.getAttribute('href').split('/').pop()));
  assert.ok(hojas.indexOf('torneo-pizarra.css') > Math.max(hojas.indexOf('torneo-piezas.css'), hojas.indexOf('torneo-escenas.css')), hojas.join(' '));
  assert.equal(await page.evaluate(() => { const box = document.createElement('section'), face = document.createElement('span'); box.className = 'tor-piz tor-ceremonia'; face.className = 'tor-cara tor-vuelo'; box.append(face); document.body.append(box); const { position } = getComputedStyle(face); box.remove(); return position; }), 'absolute');
  // el informe no se abre delante de la clase: se dice dónde está
  assert.equal(await page.locator('[data-act=informe]').count(), 0); assert.match(await page.locator('.tor-fin').innerText(), /El informe está en «Mis informes»/);
  const { reports } = await (await fetch(`${srv.url}/api/class-reports`, { headers: { cookie: [...profe.client.cookies].map((c) => c.join('=')).join('; ') } })).json();
  assert.equal(reports.length, 1); assert.equal(reports[0].kind, 'tournament');
  // al irse por un enlace a otra parte, el «ya te has salido» que llega del servidor no se adelanta y le cambia el destino
  await page.evaluate(() => { location.hash = '#/clase?tab=informes'; });
  await page.locator('[data-act=ver-informe]').first().click({ timeout: 10_000 }); await page.waitForFunction(() => location.hash.includes('informe='));
  assert.deepEqual(page.fallos, []);
});

test('si se recarga la pizarra a mitad, vuelve a la misma pantalla; y en el Modo clase, el aviso lleva a ella', OPTS, async (t) => {
  const srv = await startTournamentServer(); t.after(() => srv.close());
  const profe = await srv.registerUser(); srv.services.users.setTeacher(profe.id, true);
  const page = await abrir(t, srv, profe, '#/clase?tab=torneo'); if (!page) return;
  await page.locator('[data-act=crear-torneo]:not([disabled])').waitFor({ timeout: 20_000 });
  await page.locator('[data-act=crear-torneo]').click();
  await page.locator('.tor-espera').waitFor({ timeout: 20_000 });
  const code = new URL(page.url()).hash.split('/').pop();
  for (let i = 0; i < 4; i++) { const who = await srv.person(); who.ws.send({ t: C2S.join, code }); await who.ws.waitFor(S2C.state); }
  await page.waitForFunction(() => document.querySelectorAll('.tor-espera [data-fit]').length === 4);
  await page.locator('[data-act=empezar]').click(); await page.locator('.tor-como').waitFor({ timeout: 15_000 });
  await page.reload(); await page.locator('.tor-como').waitFor({ timeout: 20_000 });
  // «Una ronda menos», y lo que se lee cambia
  const rounds = srv.tournaments.rooms.get(code).plan.roundsLeague, dice = (n) => page.waitForFunction((text) => document.querySelector('.tor-como').textContent.includes(text), `Después de ${n} duelos`, { timeout: 5000 });
  await dice(rounds); await page.mouse.move(300, 300); await page.mouse.move(420, 420, { steps: 4 });
  await page.locator('[data-act=una-menos]').click(); await dice(rounds - 1);
  assert.equal(srv.tournaments.rooms.get(code).phase, 'intro');
  const other = await page.context().newPage(); await other.goto(`${srv.url}/#/clase`);
  await other.locator('[data-act=volver-torneo]').click({ timeout: 20_000 });
  await other.locator('.tor-como').waitFor({ timeout: 20_000 });
  await page.locator('[data-act=aqui]').waitFor({ timeout: 10_000 });         // la de antes lo dice, y no se pelean
  assert.deepEqual(page.fallos, []);
});

// Con click() de Playwright no se nota nada: salta al botón sin que salga la barra. Hay que ir como va una persona, y esperar.
for (const touch of [false, true]) test(`la barra del profe no tapa los botones grandes, y se esconde sola: ${touch ? 'con el dedo' : 'con el ratón'}`, OPTS, async (t) => {
  const { page, url, fallos } = await muestra(t, { touch }) ?? {}; if (!page) return;
  const bar = page.locator('.tor-barra'), asked = () => page.evaluate(() => JSON.stringify(window.guion.pedido));
  const spot = async (selector) => { const box = await page.locator(selector).boundingBox(); return [box.x + box.width / 2, box.y + box.height / 2]; };
  /** Saca la barra, va al botón, espera a que la barra esté puesta del todo y pulsa. */
  const pulsa = async (selector) => {
    if (touch) { await page.touchscreen.tap(30, 30); await page.waitForTimeout(400); }
    const [x, y] = await spot(selector);
    if (!touch) { await page.mouse.move(x - 260, y - 120); await page.mouse.move(x, y, { steps: 12 }); await page.waitForTimeout(400); }
    assert.match(await bar.getAttribute('class'), /is-on/, 'la barra está puesta');
    assert.deepEqual(await spot(selector), [x, y], `${selector} no se mueve al salir la barra`);
    assert.equal(await page.evaluate(([px, py, to]) => Boolean(document.elementFromPoint(px, py)?.closest(to)), [x, y, selector]), true, `${selector}: no hay nada encima`);
    if (touch) await page.touchscreen.tap(x, y); else { await page.mouse.down(); await page.mouse.up(); }
  };
  for (const [width, height] of [[1366, 768], [1920, 1080], [1280, 800], [1024, 768]]) {
    await page.setViewportSize({ width, height });
    await page.goto(new URL('/dev/torneo-pizarra.html?n=25&paso=como&quieto=1', url).href);
    await page.locator('.tor-como').waitFor({ timeout: 20_000 }); await page.waitForTimeout(500);
    for (const key of ['p', 's']) {
      await page.keyboard.press(key); await page.locator('.tor-capa:not([hidden]) [data-act=seguir]').waitFor({ timeout: 5000 });
      await pulsa('[data-act=seguir]'); await page.locator('.tor-capa').waitFor({ state: 'hidden', timeout: 5000 });
      assert.match(await asked(), /resume/, `${width}×${height}, ${key}`);
    }
    await pulsa('[data-act=vamos]');
    assert.match(await asked(), /next/, `${width}×${height}`);
    assert.deepEqual(await page.evaluate(`(${mira})()`), [], `${width}×${height}`);
  }
  if (touch) return;
  // el ratón parado encima no la deja puesta, ni el foco que vuelve a ella al cerrar una ventana
  await page.mouse.move(400, 700, { steps: 5 });
  assert.match(await bar.getAttribute('class'), /is-on/);
  await page.waitForFunction(() => !document.querySelector('.tor-barra').classList.contains('is-on'), null, { timeout: 6000 });
  await page.keyboard.press('a'); await page.locator('.tor-gente').waitFor(); await page.keyboard.press('Escape');
  await page.locator('.tor-gente').waitFor({ state: 'detached' });
  await page.waitForFunction(() => !document.querySelector('.tor-barra').classList.contains('is-on'), null, { timeout: 10_000 });
  assert.deepEqual(fallos, []);
});

test('con cuatro o con cuarenta, y nombres de dieciséis letras, todo cabe y se lee en las dos pizarras', OPTS, async (t) => {
  const { page, url, fallos } = await muestra(t) ?? {}; if (!page) return;
  for (const [width, height] of [[1366, 768], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    for (const paso of ['n=40&paso=espera', 'n=28&paso=espera', 'n=40&paso=ronda', 'n=25&paso=ronda', 'n=40&paso=reparto', 'n=27&paso=semis', 'n=28&paso=semis', 'n=25&paso=fans', 'n=25&paso=final', 'n=4&paso=final']) {
      await page.goto(new URL(`/dev/torneo-pizarra.html?${paso}&nombres=largos&quieto=1`, url).href);
      await page.locator('.tor-piz [data-fit]').first().waitFor({ timeout: 20_000 });
      let bad = []; for (let n = 0; n < 8; n++) { await page.waitForTimeout(250); bad = await page.evaluate(`(${mira})()`); if (!bad.length) break; }
      assert.deepEqual(bad, [], `${width}×${height} ${paso}`);
    }
  }
  assert.deepEqual(fallos, []);
});

// Con 15, 17 o 19 personas hay tres filas de tarjetas y una es de tres: ahí los nombres de los tres quedaban por debajo de la suya, en cualquier pantalla
test('con quince o con diecinueve, el duelo de tres enseña sus tres nombres', OPTS, async (t) => {
  const { page, url, fallos } = await muestra(t, { width: 1366, height: 657 }) ?? {}; if (!page) return;
  for (const people of [15, 19]) {
    await page.goto(new URL(`/dev/torneo-pizarra.html?n=${people}&paso=ronda&nombres=largos&quieto=1`, url).href);
    await page.locator('.tor-duelo.is-tres [data-fit]').first().waitFor({ timeout: 20_000 });
    let bad = []; for (let n = 0; n < 8; n++) { await page.waitForTimeout(250); bad = await page.evaluate(`(${mira})()`); if (!bad.length) break; }
    assert.deepEqual(bad, [], `con ${people}`);
  }
  assert.deepEqual(fallos, []);
});

/* ───── la Copa Galaxia (docs/TORNEO.md §24), con el guion: de 8 personas (equipos de 3) a 40 (de 12 y 13) ───── */
for (const [width, height] of [[1366, 657], [1366, 600], [1280, 585], [1920, 1080]]) test(`la Copa Galaxia cabe y se lee en la pizarra a ${width}×${height}, sin números de luces`, OPTS, async (t) => {
  const { page, url, fallos } = await muestra(t, { width, height }) ?? {}; if (!page) return;
  for (const n of [8, 11, 12, 19, 25, 28, 40]) for (const paso of ['equipos', 'equipos&falta=1', 'copa-galaxia', 'copa-galaxia&pregunta=5&corregida', 'copa-galaxia&desempate', 'galaxia']) {
    await page.goto(new URL(`/dev/torneo-pizarra.html?n=${n}&paso=${paso}&galaxia=on&nombres=largos&quieto=1`, url).href);
    await page.locator('.tor-equipos, .tor-galaxia, .tor-ceremonia[data-scene=galaxia] .tor-podio__crew').first().waitFor({ timeout: 20_000 });
    let bad = []; for (let k = 0; k < 8; k++) { await page.waitForTimeout(200); bad = await page.evaluate(`(${mira})()`); if (!bad.length) break; }
    assert.deepEqual(bad, [], `${n} ${paso}`);
    if (paso.startsWith('copa')) {
      const strips = await page.locator('.tor-tiras-gx > article').evaluateAll((all) => all.map((one) => [one.innerText.replace('×2', ''), one.getAttribute('role'), one.getAttribute('aria-label')]));
      assert.equal(strips.length, n < 12 ? 2 : 3);
      for (const [text, role, label] of strips) { assert.doesNotMatch(text.replaceAll('×2', ''), /\d/, 'ni un número'); assert.equal(role, 'img'); assert.match(label, /^Equipo de .+: \d+ (luz|luces)\.$/); }
    }
  }
  assert.deepEqual(fallos, []);
});

test('el reloj de la Gran Final y de la Copa Galaxia dice los segundos que quedan', OPTS, async (t) => {
  const { page, url, fallos } = await muestra(t, { width: 1920, height: 1080 }) ?? {}; if (!page) return;
  const segundos = async () => Number(await page.locator('.tor-cab .timer-ring__num').innerText());
  for (const paso of ['final', 'copa-galaxia']) {
    await page.goto(new URL(`/dev/torneo-pizarra.html?n=19&paso=${paso}&quieto=1`, url).href);
    await page.locator('.tor-cab .timer-ring').waitFor({ timeout: 20_000 }); await page.waitForTimeout(500);
    const now = await segundos(); assert.ok(now > 5 && now <= 30, `${paso}: ${now}`);
    assert.equal(await page.locator('.tor-cab .timer-ring.is-danger').count(), 0, paso);
  }
  assert.deepEqual(fallos, []);
});

test('al corregir una pregunta con dibujo, el dibujo sigue viéndose, y la explicación no tapa el enunciado', OPTS, async (t) => {
  const { page, url, fallos } = await muestra(t) ?? {}; if (!page) return;
  for (const [width, height] of [[1366, 657], [1366, 600], [1280, 585], [1920, 1080]]) for (const paso of ['n=19&paso=final', 'n=5&paso=final', 'n=19&paso=copa-galaxia']) {
    await page.setViewportSize({ width, height });
    await page.goto(new URL(`/dev/torneo-pizarra.html?${paso}&dibujo=1&corregida=1&quieto=1`, url).href);
    await page.locator('.tor-gran .qcard__explain').waitFor({ timeout: 20_000 }); await page.waitForTimeout(500);
    const at = await page.evaluate(() => { const box = (sel) => document.querySelector(`.tor-gran ${sel}`).getBoundingClientRect(), card = box('.qcard'), text = box('.qcard__text'), why = box('.qcard__explain'), pic = box('.qcard__pic'); return { pic: pic.height / innerHeight, debajo: why.top - text.bottom, dentro: card.bottom - Math.max(why.bottom, pic.bottom), lado: why.left - pic.right }; });
    assert.ok(at.pic > 0.15 && at.debajo >= -1 && at.dentro >= 0 && at.lado > 0, `${width}×${height} ${paso}: ${JSON.stringify(at)}`);
  }
  assert.deepEqual(fallos, []);
});

test('«Vuestros momentos», de seis en seis, y la Copa Galaxia, con sus luces, caben enteros', OPTS, async (t) => {
  const { page, url, fallos } = await muestra(t) ?? {}; if (!page) return;
  for (const [width, height] of [[1366, 657], [1366, 600], [1280, 585], [1920, 1080]]) for (const [paso, sel] of [['momentos&corto=1', '.tor-momentos li'], ['galaxia', '.tor-ceremonia__titulo p']]) {
    await page.setViewportSize({ width, height });
    await page.goto(new URL(`/dev/torneo-pizarra.html?n=19&paso=${paso}&nombres=largos&quieto=1`, url).href);
    await page.locator(sel).first().waitFor({ timeout: 20_000 }); await page.waitForTimeout(700);
    if (sel.endsWith('li')) assert.equal(await page.locator(sel).count(), 6); else assert.match(await page.locator(sel).innerText(), /^Ha encendido \d+ luces\.$/);
    const bad = await page.evaluate(() => [...document.querySelectorAll('.tor-ceremonia :is(h1, h2, h3, p, b)')].filter((el) => el.offsetParent && el.textContent.trim()).filter((el) => { const at = el.getBoundingClientRect(); return at.top < 0 || at.left < 0 || at.bottom > innerHeight || at.right > innerWidth; }).map((el) => el.textContent));
    assert.deepEqual(bad, [], `${width}×${height} ${paso}`);
  }
  assert.deepEqual(fallos, []);
});

test('la barra con la Copa Galaxia: once botones en una fila, su estado y sus confirmaciones; apagada, como siempre', OPTS, async (t) => {
  const { page, url, fallos } = await muestra(t, { width: 1280, height: 585 }) ?? {}; if (!page) return;
  const ve = async (query) => { await page.goto(new URL(`/dev/torneo-pizarra.html?n=19&quieto=1&${query}`, url).href); await page.locator('.tor-piz').first().waitFor({ timeout: 20_000 }); await page.waitForTimeout(400); await page.keyboard.press('Tab'); await page.waitForTimeout(300); };
  const botones = () => page.locator('.tor-barra__boton').evaluateAll((all) => all.filter((one) => one.offsetParent).map((one) => { const { y, width, height } = one.getBoundingClientRect(); return { act: one.dataset.act, y: Math.round(y), chico: width < 44 || height < 44, corta: one.scrollWidth > one.clientWidth + 1 || one.scrollHeight > one.clientHeight + 1 }; }));
  for (const [width, height] of [[1280, 585], [1366, 600], [1366, 657], [1920, 1080]]) {
    await page.setViewportSize({ width, height }); await ve('paso=ronda&galaxia=on');
    const all = await botones(); assert.equal(all.length, 11); assert.equal(new Set(all.map(({ y }) => y)).size, 1, 'en una fila'); assert.deepEqual(all.filter(({ chico, corta }) => chico || corta), [], `${width}×${height}`);
  }
  for (const [state, text, button] of [['on', 'Al final, la Copa Galaxia.', 'Quitar la Copa Galaxia'], ['skip', 'Sin Copa Galaxia.', 'Poner la Copa Galaxia'], ['people', 'Sin Copa Galaxia: hacen falta más personas.'], ['cups', 'Sin Copa Galaxia: hacen falta dos copas con quien las ha ganado.'], ['time', 'Sin Copa Galaxia: no da tiempo.'], ['part', 'La Copa Galaxia, al acabar la segunda parte.']]) {
    await ve(`paso=ronda&galaxia=${state}`);
    assert.equal(await page.locator('.tor-barra__galaxia').innerText(), text);
    if (button) assert.equal(await page.locator('[data-act=copa-galaxia]').innerText(), button); else assert.equal(await page.locator('[data-act=copa-galaxia]').isVisible(), false, state);
  }
  await ve('paso=ronda&galaxia=on'); await page.locator('[data-act=copa-galaxia]').press('Enter');
  assert.deepEqual(await page.evaluate(() => window.guion.pedido), ['host', { do: 'galaxy', on: false }]);
  for (const [paso, act, title, text] of [['final', 'siguiente', '¿Pasamos a la Copa Galaxia?', 'La Gran Final se cierra con las luces que haya ahora.'], ['copa-galaxia', 'siguiente', '¿Pasamos a la ceremonia?', 'Las copas ya ganadas no cambian.'], ['ronda', 'final', '¡Directos a la Gran Final!', 'La Copa Galaxia no se juega; puedes volver a ponerla en la barra.'], ['equipos', 'acabar', '¿Acabar el torneo ya?', 'Sin Copa Galaxia: iréis directos a la ceremonia, con las copas que ya se han ganado. Lo jugado cuenta.']]) {
    await ve(`paso=${paso}&galaxia=on`); await page.locator(`.tor-barra [data-act=${act}]`).press('Enter');
    const said = await page.locator('.modal').innerText(); assert.ok(said.includes(title) && said.includes(text), `${paso}: ${said}`);
  }
  await ve('paso=ronda'); assert.equal((await botones()).length, 10); assert.equal(await page.locator('.tor-barra__galaxia:visible').count(), 0);
  assert.deepEqual(fallos, []);
});

test('al crear, la Copa Galaxia sale apagada y a la vista; puesta, cuenta sus minutos y dice cuándo no cabe', OPTS, async (t) => {
  const { page, url, fallos } = await muestra(t, { width: 1366, height: 657 }) ?? {}; if (!page) return;
  await page.goto(new URL('/dev/torneo-pizarra.html?panel=1&quieto=1', url).href);
  const sw = page.getByRole('switch', { name: /^Copa Galaxia/ }); await sw.waitFor({ timeout: 20_000 });
  const minutos = async () => Number((await page.locator('.tor-asi').innerText()).match(/Unos (\d+) minutos/)[1]);
  assert.equal(await sw.getAttribute('aria-checked'), 'false'); assert.doesNotMatch(await page.locator('.tor-asi').innerText(), /Galaxia/);
  assert.match(await sw.innerText(), /Al acabar, una final por equipos para toda la clase\. Unos \d minutos más\. Hacen falta ocho personas\./);
  const before = await minutos(); await sw.press('Space');
  assert.equal(await sw.getAttribute('aria-checked'), 'true'); assert.match(await page.locator('.tor-asi').innerText(), /La Copa Galaxia\nPor equipos: juega toda la clase\./);
  assert.ok(await minutos() - before >= 2, 'los minutos de la Copa entran en la cuenta');
  await page.goto(new URL('/dev/torneo-pizarra.html?n=19&paso=espera&quieto=1', url).href); await page.locator('[data-act=ajustes]').click(); await sw.waitFor(); await sw.press('Space'); await page.locator('[data-act=guardar]').click();
  assert.deepEqual(await page.evaluate(() => window.guion.pedido), ['config', { config: { galaxy: true } }]);
  assert.deepEqual(fallos, []);
});

test('de la pizarra a un torneo con amigos, y al revés, sin recargar: cada pantalla con su hoja de estilo', OPTS, async (t) => {
  const srv = await startTournamentServer(); t.after(() => srv.close());
  const profe = await srv.registerUser(); srv.services.users.setTeacher(profe.id, true);
  const page = await abrir(t, srv, profe, '#/clase?tab=torneo'); if (!page) return;
  const listas = () => page.evaluate(() => [...document.styleSheets].filter(({ href, disabled }) => !disabled && /views\/torneo(-pizarra)?\.css$/.test(href ?? '')).map(({ href }) => href.split('/').pop()));
  const ir = async (hash, sel) => { await page.evaluate((to) => { location.hash = to; }, hash); await page.locator(sel).first().waitFor({ timeout: 20_000 }); };
  await page.locator('[data-act=crear-torneo]:not([disabled])').waitFor({ timeout: 20_000 });
  assert.deepEqual(await listas(), ['torneo-pizarra.css']);
  await ir('#/torneo', '[data-act=crear]:not([disabled])');
  assert.deepEqual(await listas(), ['torneo.css']);
  await page.locator('[data-act=crear]').click(); await page.locator('.tor-sala[data-screen=lobby] .tor-barra').waitFor({ timeout: 20_000 });
  assert.equal(await page.locator('.tor-sala .tor-barra').first().evaluate((el) => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)', 'su cabecera no coge el fondo de la barra del profe');
  await page.locator('.tor-sala .tor-barra button').first().click(); await page.getByRole('button', { name: 'Salir', exact: true }).last().click({ timeout: 3000 }).catch(() => {}); await page.locator('.tor-sala').waitFor({ state: 'detached', timeout: 10_000 });
  await ir('#/clase?tab=torneo', '[data-act=crear-torneo]:not([disabled])');
  assert.deepEqual(await listas(), ['torneo-pizarra.css']);
  assert.deepEqual(page.fallos, []);
});

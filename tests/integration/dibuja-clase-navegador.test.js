// «Dibuja y adivina» · LA CLASE ENTERA (docs/DIBUJA.md §18.3): 19 personas de 3.º y su profe contra el servidor de verdad, a 1366×657. Nora, Leo y el profe, con navegador y como en un portátil
// sin ratón (clic para apoyar el lápiz y clic para levantarlo); los demás, robots. Los tiempos van tres veces más deprisa. Sin Playwright, se salta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRobot } from '../dibuja-robots.mjs';
import { textsOf } from '../fixtures/dibuja-forma.js';
import { O, clase, pausa } from '../unit/dibuja-entrar-navegador-kit.js';

const SPEED = 3, foto = async (p, name) => { if (process.env.FOTOS) await p.screenshot({ path: `${process.env.FOTOS}/${name}.png` }); };
const until = async (fn, what, ms = 40_000) => { for (let n = 0; n < ms / 100; n += 1) { const x = await fn(); if (x) return x; await pausa(100); } return assert.fail(what); };

/** La clase, con los robots en marcha. */
async function entra(t) {
  const c = await clase(t, { people: 19, speed: SPEED, timings: { againStayMs: 8000 } }), [nora, leo] = c.people, wrong = [], robots = [];
  for (const who of c.people.slice(2)) robots.push(createRobot(c.srv, await c.srv.connect(who), { speed: SPEED, note: (_, m) => { if (m.t === 'error' && !['late', 'not_now'].includes(m.code)) wrong.push(`${m.code}: ${m.message}`); } }));
  const timer = setInterval(() => { for (const r of robots) if (r.ws.ws.readyState === 1) r.step(); }, 60); t.after(() => clearInterval(timer));
  const profe = await c.abre(c.teacher, `#/mis-clases/${c.group}/dibuja`), n = await c.abre(nora, '#/inicio'), l = await c.abre(leo, '#/inicio');
  const roomOf = (who) => [...c.srv.hub.rooms.values()].find((r) => !r.closed && [...r.members.values()].some((m) => m.userId === who.id && !m.left)), stateOf = (who) => roomOf(who)?.engine?.t.state;
  return { ...c, nora, leo, wrong, profe, n, l, roomOf, stateOf };
}
/** Juega como una persona: mira la tarjeta, dibuja con clics, escribe lo que es y tira el dado. `right`: si acierta. */
function juega(page, who, c, { right = 0.7 } = {}) {
  const did = new Set(), done = { draws: 0, says: 0, rolls: 0, stop: false }, room = () => c.roomOf(who);
  const once = async (key, fn) => { const s = c.stateOf(who), id = `${room()?.gameId}:${s?.n}:${key}`; if (did.has(id)) return; did.add(id); await fn(s).catch(() => {}); };
  done.end = (async () => {
    while (!done.stop && !page.isClosed()) {
      await pausa(120);
      const scene = await page.evaluate(() => ({ is: document.querySelector('.dib')?.dataset.escena ?? '', look: Boolean(document.querySelector('[data-act=ver-palabra]')), roll: Boolean(document.querySelector('[data-act=tirar]:not(:disabled)')) })).catch(() => ({})), s = c.stateOf(who);
      if (!s) continue;
      if (scene.look) await page.click('[data-act=ver-palabra]', { timeout: 1500 }).catch(() => {});
      else if (scene.is === 'antes') await once(`antes ${s.card.w}`, async () => { await page.keyboard.press('Space'); await page.click('[data-act=a-dibujar]', { timeout: 2500 }); });
      else if (scene.is === 'dibuja') await once('raya', async () => {
        const b = await page.locator('.li-campo').first().boundingBox({ timeout: 1500 }), at = (x, y) => [b.x + b.width * x, b.y + b.height * y];
        for (const [x0, y0] of [[0.2, 0.3], [0.5, 0.35], [0.35, 0.6]]) { await page.mouse.move(...at(x0, y0)); await page.mouse.click(...at(x0, y0)); for (let k = 1; k <= 8; k += 1) await page.mouse.move(...at(x0 + 0.02 * k, y0 + 0.08 * Math.sin(k / 2))); await page.mouse.click(...at(x0 + 0.16, y0)); }
        done.draws += 1;
      });
      else if (scene.is === 'adivina' && s.phase === 'draw' && s.inked.length) await once('digo', async ({ card }) => { await pausa(700); await page.keyboard.type(Math.random() < right ? card.w : 'zanahoria'); await page.keyboard.press('Enter'); done.says += 1; });
      else if (scene.roll) await once('tiro', async () => { await pausa(700); await page.click('[data-act=tirar]', { timeout: 1500 }); done.rolls += 1; });
    }
  })();
  return done;
}
/** Lo que le ha llegado por el cable a ese navegador, para buscar la palabra después. */
function escucha(page) { const got = []; page.on('websocket', (ws) => ws.on('framereceived', ({ payload }) => { const text = String(payload); if (text.includes('"tb_')) got.push(JSON.parse(text)); })); return got; }

test('19 y su profe: reparte, empiezan, «¡Mirad al profe!», «Este no vale», uno se cae y vuelve, «Ir acabando», la galería y otra', O, async (t) => {
  const c = await entra(t), { profe, n, l, nora, leo } = c;
  // el profe: a qué se juega, y a repartir. Todo con clics
  await profe.waitForSelector('.dib-reparto'); await until(async () => (await profe.locator('.dib-reparto__q [aria-checked=true]').count()) === 19, 'están los 19');
  await profe.click('[data-k=cambiar]'); await profe.locator('.dib-cambiar').getByText('Corta', { exact: true }).click(); await profe.locator('.dib-cambiar').getByRole('button', { name: '¡Vale!' }).click(); await profe.waitForSelector('.dib-cambiar', { state: 'detached' });
  await foto(profe, 'clase-repartir'); await profe.click('[data-k=repartir]'); await profe.waitForSelector('.dib-profe');
  assert.deepEqual([...c.srv.hub.rooms.values()].map((r) => r.reserved.length).sort(), [4, 5, 5, 5]);
  for (const p of [n, l]) { await p.reload(); }
  const heard = escucha(l);
  for (const p of [n, l]) { await p.locator('.dib-tumesa button').click({ timeout: 30_000 }); await p.waitForSelector('.dib-espera'); }
  await until(async () => /Han entrado 19 de 19/.test(await profe.locator('.dib-profe__c').innerText()), 'han entrado todos'); await foto(profe, 'clase-esperando');
  await profe.click('[data-k=empezar]'); const a = juega(n, nora, c), b = juega(l, leo, c);
  await until(() => c.stateOf(nora)?.log.length >= 1 && a.draws + b.draws + a.says + b.says > 1, 'juegan'); const games = [c.roomOf(nora).gameId, c.roomOf(leo).gameId];
  // «¡Mirad al profe!»: se paran todas y se dice en cada pantalla
  await profe.click('[data-k=pausa]'); for (const p of [n, l]) await p.waitForFunction(() => /¡Mirad al profe!/.test(document.querySelector('.dib')?.textContent ?? '')); await foto(n, 'clase-mirad'); await foto(profe, 'clase-parada');
  await profe.click('[data-k=pausa]'); await until(() => [...c.srv.hub.rooms.values()].every((r) => !r.engine.t.stopped), 'siguen');
  // «Este no vale», en la mesa de Nora: dos toques, y sigue otro dibujo
  const drawing = await until(() => { const s = c.stateOf(nora); return s?.phase === 'draw' && s.inked.length && s.n; }, 'dibujan en la mesa de Nora'), card = profe.locator(`.dib-vista[data-id="${c.roomOf(nora).code}"]`);
  await card.locator('.dib-orden', { hasText: 'Este no vale' }).click(); await card.locator('.dib-orden.es-seguro').click(); await until(() => (c.stateOf(nora)?.n ?? 99) > drawing || c.roomOf(nora).phase === 'finished', 'otro dibujo');
  // a Leo se le corta la conexión: vuelve solo, a su sitio
  const seat = [...c.roomOf(leo).members.values()].find((m) => m.userId === leo.id).seat; for (const conn of c.srv.ctx?.gateway?.connectionsOfUser(leo.id) ?? c.srv.hub.ctx.gateway.connectionsOfUser(leo.id)) conn.ws.terminate();
  await until(() => [...c.roomOf(leo).members.values()].find((m) => m.userId === leo.id)?.connected, 'Leo vuelve'); assert.equal([...c.roomOf(leo).members.values()].find((m) => m.userId === leo.id).seat, seat);
  await foto(profe, 'clase-jugando'); assert.ok(games.every(Boolean));
  // «Ir acabando»: acaban todas, y ninguna empieza otra
  await profe.click('[data-k=acabando]'); await until(() => [...c.srv.hub.rooms.values()].every((r) => r.phase === 'finished'), 'acaban las cuatro', 75_000);
  for (const p of [n, l]) { await p.waitForSelector('.dib-final', { timeout: 20_000 }); assert.match(await p.locator('.dib-final__estado').innerText(), /Hasta aquí por hoy/); assert.equal(await p.locator('[data-act=otra]').isVisible(), false); }
  await n.waitForSelector('.dib-cuadro'); await foto(n, 'clase-final'); await foto(profe, 'clase-acabadas');
  // la palabra, buscada en todo lo que le ha llegado a Leo mientras no la podía saber
  const log = c.stateOf(leo).log, secret = heard.filter((m) => m.t === 'tb_room' && m.state && !m.state.word && ['look', 'draw'].includes(m.state.phase)); assert.ok(secret.length > 5);
  for (const m of secret) { const w = log.find((x) => x.n === m.state.n)?.w; if (w) assert.ok(!textsOf(m).some((x) => x.toLowerCase() === w.toLowerCase()), `se ha visto «${w}» en el dibujo ${m.state.n}`); }
  // y a esa mesa, el profe le deja otra
  await card.getByRole('button', { name: 'Que jueguen otra' }).click(); await n.locator('[data-act=otra]').click(); await until(() => c.roomOf(nora).phase === 'playing', 'juegan otra', 25_000); await n.waitForSelector('.dib');
  a.stop = b.stop = true; await Promise.all([a.end, b.end]);
  assert.deepEqual([profe.fallos, n.fallos, l.fallos, c.wrong, c.srv.warnings], [[], [], [], [], []]);
});

test('quien se sale se ve «Sin mesa»; el profe le pone otra vez, mira y entra en la siguiente', O, async (t) => {
  const c = await entra(t), { profe, n, nora, leo } = c;
  await c.reparte([[nora, ...c.people.slice(2, 5)], [leo, ...c.people.slice(5, 9)]], { length: 'short' }); await profe.reload(); await profe.waitForSelector('.dib-profe');
  await n.reload(); await n.locator('.dib-tumesa button').click({ timeout: 30_000 }); await until(() => c.roomOf(nora)?.members.size === 4, 'han entrado'); await c.orden('start', { code: c.roomOf(nora).code }); const { code } = c.roomOf(nora); await n.waitForSelector('.dib');
  await n.keyboard.press('Escape'); await pausa(300); assert.equal(await n.locator('.dib').count(), 1);
  await n.locator('.dib [aria-label="Salir de la partida"]').click(); await n.locator('.modal').getByRole('button', { name: 'Salir', exact: true }).click(); await until(() => !c.roomOf(nora), 'se ha ido');
  const loose = profe.locator('.dib-profe__s'); await loose.getByText('Nora', { exact: true }).waitFor({ timeout: 15_000 }); await foto(profe, 'clase-sin-mesa');
  await loose.getByText('Nora', { exact: true }).click(); await loose.locator(`[data-k="a-${code}"]`).click();
  await n.locator('.dib-tumesa button').click({ timeout: 20_000 }); await n.waitForSelector('.dib'); await n.waitForFunction(() => /En la siguiente juegas/.test(document.querySelector('.dib-turno').textContent)); await foto(n, 'clase-llega-tarde');
  await until(async () => !(await loose.isVisible()) || !/Nora/.test(await loose.innerText()), 'ya no sale sin mesa');
  await profe.locator(`.dib-vista[data-id="${code}"] .dib-vista__b`).click(); await profe.waitForFunction(() => /Nora mira y entra en la siguiente/.test(document.querySelector('.dib-sola')?.textContent ?? '')); await foto(profe, 'clase-una-mesa');
  assert.deepEqual([profe.fallos, n.fallos, c.srv.warnings], [[], [], []]);
});

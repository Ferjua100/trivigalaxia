// Los emotes de principio a fin, como en casa o en clase: dos personas, cada una en su navegador, acaban una partida de cada familia y una gana un emote. Sale su ventana, lo pone en
// la rueda, lo manda desde el mismo final y la otra pantalla lo ve (docs/EMOTES.md §3, §4 y §6). FOTOS=<carpeta> deja capturas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { xpToNext } from '../../shared/constants.js';
import { DEFAULT_WHEEL, findEmote } from '../../shared/emotes.js';
import { sala } from '../clasicos-navegadores-kit.js';
import { startCruciServer } from '../cruci-kit.js';
import { count, emotesOf, notice } from '../emotes-kit.js';
import { correctAnswerFor, wrongAnswerFor } from '../helpers.js';
import { startTableServer } from '../mesas-kit.js';
import { OPTS as BASE, abrir } from '../navegador-kit.js';
import { startOnlineServer } from '../rt-kit.js';
import { SLOW, startBoardServer } from '../tablero-kit.js';

const OPTS = { ...BASE, timeout: 300_000 }, SIZES = [{ width: 1366, height: 657 }, { width: 1366, height: 600 }], NAMES = ['Lucía', 'Bruno'];
const pages = [];
const hasta = async (fn, what, ms = 20_000) => {
  for (let n = 0; n < ms / 50; n++) { const x = await fn(); if (x) return x; await new Promise((r) => { setTimeout(r, 50); }); }
  for (const [i, page] of pages.entries()) await foto(page, `atasco-${i}`);
  return assert.fail(what);
};
const foto = async (page, name) => { if (process.env.FOTOS) await page.screenshot({ path: path.join(process.env.FOTOS, `ganar-${name}.png`) }); };
const visto = (srv, who) => srv.db.prepare("UPDATE users SET flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true'), '$.onlineIntroSeen', json('true'), '$.classicsCardsSeen', json('true')) WHERE id = ?").run(who.id);
/** Le faltan unos puntos para el nivel 20. */
const casiVeinte = (srv, who) => { let xp = -1; for (let n = 1; n < 20; n++) xp += xpToNext(n); srv.db.prepare('UPDATE users SET xp = ? WHERE id = ?').run(xp, who.id); };

/** Dos cuentas, cada una con su ventana, en la misma sala: la abre la segunda con `crea` y se entra por su dirección. */
async function dos(t, srv, ruta, crea) {
  t.after(() => srv.close());
  const people = [];
  for (const username of NAMES) { const who = await srv.registerUser({ username }); visto(srv, who); people.push(who); }
  const [lucia, bruno] = people, b = await abrir(t, srv, bruno, '#/online', { ...SIZES[1], serviceWorkers: 'block' });
  if (!b) return null;
  await hasta(() => srv.ctx.gateway.connections().some((c) => c.key === `u${bruno.id}` && c.open), 'no se conecta'); await b.waitForTimeout(500);
  const code = await b.evaluate(crea);
  await b.evaluate((to) => { location.hash = to; }, `#/${ruta}/${code}`);
  const l = await abrir(t, srv, lucia, `#/${ruta}/${code}`, { ...SIZES[0], serviceWorkers: 'block' });
  pages.splice(0, pages.length, l, b);
  return { srv, lucia, bruno, l, b, code };
}
const listos = async ({ l, b }) => {
  await l.locator('[data-act=listo]').click({ timeout: 20_000 });
  await b.locator('[data-act=empezar]:not([disabled]):not([aria-disabled=true])').click({ timeout: 20_000 });
};

/** Desde el final: los premios de siempre, la ventana del emote, su sitio en la rueda, mandarlo y verlo enfrente. */
async function gana({ lucia, l, b }, em, name) {
  const { name: titulo } = findEmote(em), ventana = l.locator('.emote-nuevo');
  await hasta(async () => {
    if (await ventana.count()) return true;
    await l.locator('.rewards button, .guia-nuevo [data-act=seguir], .modal:not(.emote-nuevo) .modal__actions .btn').last().click({ timeout: 100 }).catch(() => {});
    return false;
  }, `${name}: no sale la ventana del emote`, 40_000);
  await l.waitForTimeout(500); await foto(l, `${name}-1-ventana`);
  assert.ok((await ventana.innerText()).includes(titulo), await ventana.innerText());
  await ventana.locator('[data-act=poner]').click();
  await l.locator('.em-poner [data-hueco="0"]').waitFor(); await l.waitForTimeout(400); await foto(l, `${name}-2-hueco`);
  await l.locator('.em-poner [data-hueco="0"]').click();
  await l.locator('.em-poner').waitFor({ state: 'detached' });
  assert.deepEqual((await emotesOf(lucia)).wheel, DEFAULT_WHEEL.with(0, em)); assert.equal(await notice(lucia), null, 'celebrado');
  // la rueda de la sala ya lo lleva, sin salir del final
  const boton = l.locator(`.emote-b[data-em="${em}"]:visible`);
  if (!await boton.count()) await l.locator('.sala-tray__toggle:visible, .is-gesto:visible').first().click();
  await boton.waitFor(); await hasta(async () => await boton.getAttribute('aria-disabled') !== 'true', `${name}: «${titulo}» está apagado`);
  for (let k = 0; k < 10 && await b.locator('.modal, .rewards').count(); k++) { await b.keyboard.press('Escape'); await b.locator('.rewards button').last().click({ timeout: 100 }).catch(() => {}); await b.waitForTimeout(400); }
  for (const page of [b, l]) await page.evaluate(async (id) => (await import('/js/art/emotes/index.js')).loadEmote(id), em);      // con el dibujo ya bajado: si tarda más de 400 ms sale el emoji (§11), y eso no se mira aquí
  await foto(l, `${name}-3-rueda`); await boton.click();
  for (const page of [b, l]) { await page.locator(`.emote-globo.es-${em} svg`).waitFor({ timeout: 8000 }); await page.waitForTimeout(350); await foto(page, `${name}-4-${page === b ? 'enfrente' : 'propio'}`); }
  assert.match(await b.locator(`.emote-globo.es-${em}`).textContent(), /Lucía|Nora/); assert.equal(await b.locator('.emote-chocala').count(), 0);
  assert.equal(await l.locator('.toast--error').count(), 0);
  for (const page of [l, b]) assert.deepEqual(page.fallos, []);
}

test('Trivial: «¡Me parto!» con la décima partida', OPTS, async (t) => {
  const srv = await startOnlineServer({ timings: { countdownMs: 300, revealMs: 900, scoreboardMs: 300, secondMs: 1000 } });
  const s = await dos(t, srv, 'sala', async () => { const { roomClient } = await import('/js/online/room-client.js'); await roomClient.createRoom('private', { questionCount: 5 }); return roomClient.room.code; });
  if (!s) return;
  count(srv, s.lucia, { games: 9 });
  await listos(s);
  // Lucía falla y Bruno acierta: al acabar no va por delante de nadie, y puede reírse
  for (let n = 0; n < 5; n++) {
    for (const [page, pick] of [[s.l, wrongAnswerFor], [s.b, correctAnswerFor]]) {
      const q = await hasta(() => page.evaluate(async (i) => { const { roomClient } = await import('/js/online/room-client.js'); const { phase, round } = roomClient.room ?? {}; return phase === 'question' && round?.index === i ? round.question : null; }, n), `la pregunta ${n + 1} no llega a su pantalla`);
      const want = pick(q); await page.locator('.answer:enabled').nth(typeof want === 'boolean' ? Number(!want) : want).click({ timeout: 15_000 });
    }
  }
  await gana(s, 'risa', 'trivial');
});

test('crucigrama a dúo: «El bip-bop» al subir al nivel 20', OPTS, async (t) => {
  const srv = await startCruciServer();
  const s = await dos(t, srv, 'crucigramas/sala', async () => { const { cruciRooms: c } = await import('/js/online/cruci-client.js'); await c.createRoom('duo', 1); return c.room.code; });
  if (!s) return;
  casiVeinte(srv, s.lucia);
  await listos(s);
  await hasta(() => srv.rooms.rooms.get(s.code).phase === 'playing', 'no empieza');
  await s.l.waitForSelector('.cru-pista');
  const { rows } = srv.solution(s.code), left = () => srv.rooms.rooms.get(s.code).phase === 'playing';
  for (const [i, word] of rows.entries()) {
    const page = i % 2 ? s.b : s.l;
    if (!left()) break;
    await page.locator('.cru-fila').nth(i).locator('.cru-celda').first().click();
    for (const c of word) { if (c === 'Ñ') await page.locator('.cru-teclado').getByRole('button', { name: 'Eñe' }).click(); else await page.keyboard.press(c); }
    await page.waitForTimeout(700);
  }
  await hasta(() => !left(), 'no se acaba el crucigrama');
  await gana(s, 'baile', 'crucigramas');
});

test('El Gran Viaje: «Hula-planeta» con el primero que se termina', OPTS, async (t) => {
  const srv = await startBoardServer({ timings: { ...SLOW, animScale: 0.2 } });
  const s = await dos(t, srv, 'online/viaje', async () => { const { boardRooms: c } = await import('/js/online/board-client.js'); await c.create({ emblems: 3, packs: ['uno', 'dos', 'tres'], map: { modo: 'fijo', mapa: 'juguete' } }); return c.room.code; });
  if (!s) return;
  await s.l.waitForSelector('.via-sitio'); await hasta(() => srv.room(s.code).players.size === 2, 'no entra');
  await s.b.locator('[data-act=despegar]').click({ timeout: 20_000 });
  await hasta(() => srv.room(s.code).phase === 'playing', 'no despega', 40_000);
  // unos turnos tocando lo que haya que tocar, hasta que cada cual haya contestado algo
  const TOCA = '.via-turno__slot button, .tb-turn__slot button, .tb-dest, .via-q .answer, [data-act=seguir], .via-turno button';
  const stats = () => [...srv.room(s.code).players.values()].map((p) => p.stats.answered);
  await hasta(async () => { for (const page of [s.l, s.b]) await page.locator(TOCA).locator('visible=true').first().click({ timeout: 250 }).catch(() => {}); return stats().every((n) => n > 0); }, 'nadie contesta nada', 90_000);
  const { game } = srv.room(s.code); game.playedMs += 6 * 60_000; game.trip.round = Math.max(3, game.trip.round);      // como si hubiera durado lo que dura
  srv.hub.game.finish(srv.room(s.code), []);
  await gana(s, 'hula', 'viaje');
});

test('La Última Carta: «¡Me cayó el +4!» con la décima partida, perdiéndola', OPTS, async (t) => {
  const s = await sala(t, { n: 2, sizes: SIZES }); if (!s) return;
  const { settle } = s.srv.services.classics; s.srv.services.classics.settle = (game) => settle({ ...game, durationMs: Math.max(130_000, game.durationMs) });
  count(s.srv, s.people[0], { 'cl:cards:games': 9 });
  await s.abre({ config: { hand: 7 } });
  for (let k = 0; k < 30 && s.room().phase === 'playing' && s.state().r.hands[0].length > 2; k++) await s.turno();      // con las de siempre, para que cuente; la suya no se acaba: es la que tiene que perder
  if (s.room().phase === 'playing') { s.pon({ turn: 1, top: 'r5.1', hands: { 0: ['b1.1', 'g2.1', 'y3.1'], 1: ['r7.1'] } }); await s.juega(12); await s.hasta(() => false, { max: 200 }).catch((e) => { if (s.room().phase === 'playing') throw e; }); }
  await s.ver(s.pages[0], '.cla-final');
  await gana({ srv: s.srv, lucia: s.people[0], l: s.pages[0], b: s.pages[1] }, 'mascuatro', 'cartas');
});

test('ajedrez: «¡Ay, mi rey!» con la décima partida, tras un mate', OPTS, async (t) => {
  const srv = await startTableServer({ timings: { animScale: 0 }, classics: 'real' });
  const s = await dos(t, srv, 'clasicos/mesa', async () => { const { tables: c } = await import('/js/online/tables-client.js'); await c.create('chess', { white: 0, time: '10+0' }); return c.room.code; });
  if (!s) return;
  const { settle } = srv.services.classics; srv.services.classics.settle = (game) => settle({ ...game, durationMs: Math.max(130_000, game.durationMs) });
  count(srv, s.lucia, { 'cl:chess:games': 9 });
  await hasta(() => [...srv.room(s.code).members.values()].length === 2, 'no entra');
  await s.b.locator('.cla-espera .btn, .cla-pie .btn', { hasText: /Empezar|Jugar|Repartir/ }).last().click({ timeout: 20_000 });
  const blancas = async (page) => page.evaluate(() => document.querySelector('.aj-mesa [data-c]').dataset.c === 'a8');
  for (const page of [s.l, s.b]) await page.waitForSelector('.aj-mesa [data-c="e4"]', { timeout: 20_000 });
  await s.l.waitForTimeout(600);
  // gana Bruno, lleve las que lleve: el mate del pastor con blancas; con negras, el mismo al revés
  const game = await blancas(s.b) ? 'e2e4 e7e5 f1c4 b8c6 a2a3 a7a6 d1h5 g8f6 h5f7' : 'a2a3 e7e5 b1c3 f8c5 h2h3 a7a6 a3a4 d8h4 a4a5 h4f2';
  for (const [i, move] of game.split(' ').entries()) {
    const page = (i % 2 === 0) === await blancas(s.b) ? s.b : s.l;
    await page.waitForFunction((k) => document.querySelector('.aj-mesa')?.dataset.jugadas === String(k), i, { timeout: 15_000 });
    await page.locator(`.aj-mesa [data-c="${move.slice(0, 2)}"]`).click(); await page.locator(`.aj-mesa [data-c="${move.slice(2)}"]`).click();
    await page.locator('.aj-aviso [data-act=mover]').click({ timeout: 700 }).catch(() => {});
  }
  await s.l.waitForSelector('.cla-final', { timeout: 20_000 });
  await gana(s, 'jaque', 'ajedrez');
});

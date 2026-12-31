// Lo que se dice cuando se apaga un solo juego de Clásicos, o cuando ya se tiene una partida a medias (docs/AJEDREZ.md §10): nadie lee que hay lo que no hay.
import test from 'node:test';
import assert from 'node:assert/strict';
import { abrir, OPTS } from '../navegador-kit.js';
import { SLOW, startTableServer } from '../mesas-kit.js';
import { TABLES_CLIENT } from '../../shared/clasicos/version.js';
import { openWs } from '../helpers.js';

async function setup(t, ruta) {
  const srv = await startTableServer({ classics: 'real', timings: SLOW }); t.after(() => srv.close());
  const [ana, leo] = [await srv.registerUser({ username: 'Navegante' }), await srv.registerUser({ username: 'Amigo' })];
  srv.db.prepare('UPDATE users SET flags = ?').run(JSON.stringify({ tutorialDone: true, onlineIntroSeen: true, classicsCardsSeen: true }));
  const ws = await openWs(srv.wsUrl, { client: leo.client, query: { mesas: String(TABLES_CLIENT) } }); await ws.waitFor('hello');
  const page = await abrir(t, srv, ana, ruta); if (!page) return {};
  await page.evaluate((id) => localStorage.setItem('tg:ajedrez:sabe', JSON.stringify({ [id]: 1 })), ana.id);
  const go = async (r) => { await page.goto('about:blank'); await page.goto(`${srv.url}/${r}`); }, says = (re) => page.waitForFunction((x) => new RegExp(x).test(document.querySelector('#view')?.innerText.replace(/\s+/g, ' ') ?? ''), re.source, { timeout: 15_000 });
  const until = async (fn, why) => { for (let n = 0; n < 300; n++) { if (await fn()) return; await new Promise((r) => setTimeout(r, 40)); } assert.fail(why); };
  const text = () => page.locator('#view').innerText().then((x) => x.replace(/\s+/g, ' '));
  return { srv, ana, leo, ws, page, go, says, until, text, modes: (modes) => srv.services.control.update(null, { modes: { classics: true, cards: true, chess: true, ...modes } }) };
}

test('esperando en una sala, al apagar solo su juego no se dice que estén apagados los clásicos', OPTS, async (t) => {
  const { page, go, says, text, modes } = await setup(t, '#/clasicos'); if (!page) return;
  for (const [slug, off, title] of [['ajedrez', { chess: false }, /El ajedrez está descansando/], ['cartas', { cards: false }, /La Última Carta está descansando/], ['ajedrez', { classics: false }, /(El ajedrez está|Los clásicos están) descansando/]]) {
    await go(`#/clasicos/${slug}/crear`); await page.locator('[data-act=crear]').click(); await page.locator('.cla-letras').waitFor();
    modes(off); await says(title); assert.match(await text(), /Así lo ha puesto tu profe por ahora/); assert.doesNotMatch(await text(), /ha apagado los clásicos/);
    modes({});
  }
  modes({ cards: false }); await go('#/clasicos/cartas/rapida'); await says(/La Última Carta está descansando Tu profe la ha apagado/); await page.getByText('Ver a qué jugar').click(); await page.locator('.me-juego.es-ajedrez').waitFor();
  assert.equal(new URL(page.url()).hash, '#/clasicos'); assert.deepEqual(page.fallos, []);
});

test('la Ayuda y el portal hablan solo de los juegos encendidos', OPTS, async (t) => {
  const { page, go, says, text, modes } = await setup(t, '#/clasicos'); if (!page) return;
  const CARDS = /La Última Carta|\+4|mazo/, CHESS = /[Aa]jedrez|jaque/, DRAW = /Dibuja y adivina/;
  for (const [off, help, yes, no] of [[{}, /Hay tres: Dibuja y adivina, La Última Carta y el Ajedrez/, [CARDS, CHESS, DRAW], []], [{ cards: false, chess: false }, /Ahora está Dibuja y adivina/, [DRAW], [CARDS, CHESS]],
    [{ draw: false }, /Hay dos: La Última Carta, de cartas, y el Ajedrez/, [CARDS, CHESS], [DRAW]], [{ draw: false, chess: false }, /Ahora está La Última Carta/, [CARDS], [CHESS, DRAW]], [{ draw: false, cards: false }, /Ahora está el Ajedrez/, [CHESS], [CARDS, DRAW]], [{ draw: false, cards: false, chess: false }, /Ahora mismo están descansando/, [], [CARDS, CHESS, DRAW]]]) {
    modes(off); await go('#/ayuda?seccion=clasicos'); await says(help); if (yes.includes(CHESS)) await says(/jaque/); else await page.waitForTimeout(500);
    const chapter = await page.locator('.ayuda-body').innerText(); for (const re of yes) assert.match(chapter, re); for (const re of no) assert.doesNotMatch(chapter, re);
    await page.locator('#ayuda-tab-familias').click(); const card = await page.locator('.ayuda-adult__card', { has: page.locator('h3', { hasText: /^Clásicos$/ }) }).innerText();
    for (const re of yes) assert.match(card, re); for (const re of no) assert.doesNotMatch(card, re); assert.equal(/Con cálculo/.test(card), yes.includes(CARDS)); assert.doesNotMatch(card, /null|undefined| ,|: \./);
    await go('#/juegos'); await page.locator('.cru-juego').first().waitFor(); const portal = await text();
    assert.match(portal, yes.includes(DRAW) ? (yes.length === 3 ? /Dibuja y adivina, cartas y ajedrez/ : /Dibuja y adivina, con tu clase/) : yes.length === 2 ? /La Última Carta y ajedrez, con tus amigos/ : yes[0] === CARDS ? /La Última Carta, con tus amigos/ : yes[0] === CHESS ? /Ajedrez, con tus amigos/ : /Juegos de mesa, con tus amigos/);
  }
  modes({ cards: false }); await go('#/logros?categoria=clasicos'); await page.locator('.logros-card').first().waitFor();
  assert.deepEqual((await page.locator('.logros-card[data-logro^=clasicos]').evaluateAll((all) => all.map((x) => x.dataset.logro))).sort(), ['clasicos-ganar', 'clasicos-partidas', 'clasicos-primera']);
  assert.deepEqual(page.fallos, []);
});

test('buscar rival con una partida a medias: se dice que ya tenía una y se le lleva; no parece que haya encontrado rival', OPTS, async (t) => {
  const { srv, ana, ws, page, go, until } = await setup(t, '#/clasicos'); if (!page) return;
  ws.send({ t: 'tb_create', rid: 'tapagado-1', game: 'cards', config: { calc: false } }); await until(() => srv.hub.rooms.size === 1, 'se abre');
  const [room] = [...srv.hub.rooms.values()];
  await go(`#/clasicos/mesa/${room.code}`); await until(() => srv.services.tableRooms.seats.get(`u${ana.id}`), 'sentada'); ws.send({ t: 'tb_start', rid: 'tapagado-2' }); await until(() => room.phase === 'playing', 'empieza');
  await page.context().addInitScript(() => { window.__dicho = ''; new MutationObserver(() => { window.__dicho += `\n${document.body?.innerText ?? ''}`; }).observe(document, { childList: true, subtree: true, characterData: true }); });
  for (const slug of ['ajedrez', 'cartas']) {
    await go('#/perfil'); await page.locator('.perfil-card').first().waitFor(); await go(`#/clasicos/${slug}/rapida`);
    await page.waitForFunction((code) => location.hash === `#/clasicos/mesa/${code}`, room.code, { timeout: 15_000 });
    await page.waitForFunction(() => /Ya tienes una partida en marcha\. ¡Te llevo a ella!/.test(window.__dicho)); assert.doesNotMatch(await page.evaluate(() => window.__dicho), /Tienes rival/, slug);
  }
  assert.deepEqual(page.fallos, []);
});

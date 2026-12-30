// «La Última Carta» con cuatro personas, cada una en su navegador, y el servidor, los premios y la base de verdad (docs/CLASICOS.md §16.4 y §17.5).
// Todo se hace tocando la pantalla. En cada prueba se repasa además TODO lo que ha llegado por el cable a cada una: nada que no sea suyo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../../shared/clasicos/cartas.js';
import { OPTS, sala } from '../clasicos-navegadores-kit.js';

const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
const txt = async (page, sel) => ((await page.locator(sel).first().textContent().catch(() => '')) ?? '').replace(/\s+/g, ' ').trim();
/** Espera a que se lea algo en una pantalla. */
async function lee(page, sel, what, ms = 15_000) {
  let seen = '';
  for (let k = 0; k < ms / 60; k++) { seen = (await page.locator(sel).allTextContents()).join(' · ').replace(/\s+/g, ' '); if (what.test(seen)) return seen; await wait(60); }
  return assert.fail(`${page.quien}: no sale ${what} en ${sel}. Sale: «${seen}»`);
}
/** Para que cuente como partida de verdad (dos minutos) aunque aquí se juegue deprisa. */
function alarga(s) { const { settle } = s.srv.services.classics; s.srv.services.classics.settle = (game) => { s.jugadas = new Map(game.people.map((p) => [p.userId, p.acts])); return settle({ ...game, durationMs: Math.max(130_000, game.durationMs) }); }; }
/** Los logros y premios que salen encima del final: se ven y se cierran, como haría cualquiera. */
async function cierraPremios(s, pages = s.pages) {
  await wait(2800);
  for (const page of pages) for (let k = 0; k < 40; k++) {
    const box = page.locator('.rewards button, .guia-nuevo [data-act=seguir]');
    if (!await box.count()) { await wait(350); if (!await box.count()) break; }
    await box.last().click({ timeout: 300 }).catch(() => {});
  }
}
const filas = (s, i) => s.srv.db.prepare('SELECT * FROM classic_games WHERE user_id = ? ORDER BY id').all(s.people[i].id);
const cierra = (s, t) => { t.diagnostic(`${s.cable()} mensajes del cable repasados`); s.bien(); };

test('la normal, entera: el final, los premios y «¡Otra!»', OPTS, async (t) => {
  const s = await sala(t); if (!s) return;
  alarga(s);
  await s.abre({ config: { hand: 5 }, photo: '01-espera' });
  await wait(3600); await s.foto('02-mesa-repartida');
  const turns = await s.hasta(() => false, { max: 260 }).catch((e) => { if (s.room().phase === 'playing') throw e; });
  assert.equal(s.room().phase, 'finished');
  await Promise.all(s.pages.map((page) => s.ver(page, '.cla-final')));
  const titles = await Promise.all(s.pages.map((page) => txt(page, '.cla-final h1')));
  assert.equal(titles.filter((x) => /has ganado/i.test(x)).length, 1, titles.join(' / '));
  await wait(1200); await s.foto('03-final-normal');
  for (let i = 0; i < 4; i++) { const [game, ...more] = filas(s, i); assert.equal(more.length, 0); const acts = s.jugadas.get(s.people[i].id); assert.ok(acts < 4 || (game.coins >= 10 && game.xp >= 20), `cobra (${acts} jugadas, ${game.coins} y ${game.xp})`); }
  await wait(1700); await s.foto('03b-premios'); await cierraPremios(s);
  // otra, con quien quiera: tres
  for (const page of s.pages.slice(0, 3)) await page.locator('.cla-final .cla-pie .btn', { hasText: '¡Otra!' }).click({ timeout: 15_000 });
  await Promise.all(s.pages.slice(0, 3).map((page) => s.ver(page, '.cla-mesa .cme:not(.is-empty)', { timeout: 25_000 })));
  await lee(s.pages[3], '.cme__mirando', /Estás mirando/);
  await wait(3200); await s.foto('04-mirando', s.pages[3]);
  assert.equal(s.state().r.n, 3);
  t.diagnostic(`${turns} turnos · ${titles.join(' / ')}`);
  cierra(s, t);
});

test('con cálculo, entera: fallar, el truco, «¿Y tú?», el final con sus cálculos, y lo que ve el profe', { ...OPTS, timeout: 240_000 }, async (t) => {
  const s = await sala(t); if (!s) return;
  alarga(s);
  await s.abre({ config: { calc: true, hand: 5 }, photo: '10-espera-calculo' });
  // el primer cálculo: quien calcula ve la suya, y los demás no
  await s.hasta((st) => st.r.phase === 'solve');
  const me = s.clock().seat, mine = s.pageOf(me), others = s.pages.filter((p) => p !== mine), { text } = s.state().ops[s.state().r.solving.card];
  await s.ver(mine, '.cmp-calc.is-calcula'); await wait(900); await s.foto('11-calcular');
  assert.ok((await txt(mine, '.cmp-calc.is-calcula .cmp-calc__op')).includes(text));
  for (const page of others) await lee(page, '.cme', /hace el cálculo|Después vas tú/);      // en cuanto su mesa acaba de mover lo anterior (un +4 son cuatro cartas volando)
  // «¿Y tú?»
  const side = others.find((p) => p !== s.pageOf((me + 1) % 4)), at = [...s.room().members.values()].find((m) => m.name === side.quien).seat;
  await s.pulsa(side, '[data-act=ytu]'); await s.ver(side, '.cmp-calc.is-lado');
  await s.teclea(side, s.state().sides[at].op.result); await lee(side, '.cmp-calc', /¡Bien pensado!/); await s.foto('12-y-tu', side);
  // falla: solución y truco para quien falla; a los demás, solo que roba 2
  await s.turno({ right: false });
  await lee(mine, '.cmp-calc.is-fail', /Has puesto \d+ ?Un truco: .+Robas 2 cartas/); await wait(500); await s.foto('13-fallo');
  for (const page of others) assert.doesNotMatch(await txt(page, '.cme'), /Has puesto|Un truco|Se ha acabado el tiempo/);
  await s.pulsa(mine, '.cmp-calc.is-fail [data-act=seguir], .cmp-calc.is-fail .btn');
  await s.hasta(() => false, { max: 260 }).catch((e) => { if (s.room().phase === 'playing') throw e; });
  assert.equal(s.room().phase, 'finished');
  await Promise.all(s.pages.map((page) => s.ver(page, '.cla-final')));
  await wait(1200); await s.foto('14-final-calculo'); await cierraPremios(s);
  await mine.locator('.cla-final button:visible', { hasText: 'Repasar' }).first().click({ timeout: 15_000 }); await wait(700); await s.foto('15-repasar', mine);
  const { stats, wrong } = s.srv.db.prepare('SELECT SUM(answers) AS stats, SUM(answers - correct) AS wrong FROM calc_stats').get();
  assert.ok(stats > 3); assert.equal(wrong, 1);
  assert.equal(s.srv.db.prepare('SELECT COUNT(*) FROM calc_resisted WHERE user_id = ?').pluck().get(s.people[s.pages.indexOf(mine)].id), 1);
  cierra(s, t);
});

test('el +4: creído, cazado y mal dudado', OPTS, async (t) => {
  const s = await sala(t); if (!s) return;
  await s.abre();
  const [nora, leo, vega] = s.pages, hand = (seat) => s.state().r.hands[seat].length;
  const throwIt = async () => { await s.carta(nora, 'w+4.1'); await s.ver(nora, '.cmp-color__b'); await wait(450); return s.foto('20-elegir-color', nora); };
  const deal = (mine) => s.pon({ hands: { 0: ['w+4.1', ...mine], 1: ['b1.1', 'b2.1', 'b3.1', 'y4.1'], 2: ['g1.1', 'g2.1', 'g3.1'], 3: ['g4.1', 'g5.1', 'g6.1'] }, top: 'r5.1' });

  deal(['b7.1', 'g8.1', 'y9.1']);                                                      // de verdad: sin ningún rojo
  await throwIt(); assert.equal(await nora.locator('.cmp-color__ojo').count(), 0);
  await s.pulsa(nora, '.cmp-color__b[data-color=blue]');
  await lee(leo, '.cmp-duda h2', /¿Te crees el \+4 de Nora\?/); await wait(700); await s.foto('21-te-crees-el-mas4');
  assert.match(await txt(vega, '.cme'), /Leo se lo piensa/);
  await s.pulsa(leo, '.cmp-duda__b[data-act=si]');
  await lee(leo, '.cme', /Le toca a Vega/); assert.deepEqual([hand(1), s.state().r.turn], [8, 2]);
  await wait(1500);

  deal(['r7.1', 'g8.1', 'y9.1']);                                                      // farol: tiene un rojo
  await throwIt(); await lee(nora, '.cmp-color__ojo', /si no se lo cree, robas tú 4/);
  await s.pulsa(nora, '.cmp-color__b[data-color=blue]');
  await s.pulsa(leo, '.cmp-duda__b[data-act=no]');
  await lee(leo, '.cme__cartel', /¡Era un farol! Nora roba 4/); await s.foto('22-farol-cazado');
  assert.deepEqual([hand(0), hand(1), s.state().r.turn], [7, 4, 1]);
  await wait(3000);

  deal(['b7.1', 'g8.1', 'y9.1']);                                                      // decía la verdad
  await s.carta(nora, 'w+4.1'); await s.pulsa(nora, '.cmp-color__b[data-color=yellow]');
  await s.pulsa(leo, '.cmp-duda__b[data-act=no]');
  await lee(leo, '.cme__cartel', /No era un farol: robas 6/); await s.foto('23-mal-dudado');
  assert.deepEqual([hand(0), hand(1), s.state().r.turn], [3, 10, 2]);
  cierra(s, t);
});

test('avisar y pillar: dos sin avisar a la vez, y un doble toque que solo echa una', OPTS, async (t) => {
  const s = await sala(t); if (!s) return;
  await s.abre();
  const [nora, leo, vega, hugo] = s.pages, late = '[data-act=pillar]';
  s.pon({ hands: { 0: ['r7.1', 'b7.1'], 1: ['r8.1', 'b8.1'], 2: ['r1.1', 'g2.1', 'g3.1', 'y3.1'], 3: ['g4.1', 'g5.1', 'g6.1'] }, top: 'r5.1' });
  await wait(300); await s.foto('30-me-quedan-dos', nora);
  assert.ok(await nora.locator('[data-act=ultima]').first().isVisible());
  await s.carta(nora, 'r7.1');
  await leo.waitForFunction(() => document.querySelector('.cme.is-mine')); await s.carta(leo, 'r8.1');
  // dos con una y sin avisar: pasada la cortesía de cada cual, los demás pueden con las dos
  await hugo.waitForFunction(() => document.querySelectorAll('[data-act=pillar]').length === 2, null, { timeout: 6000 }); await s.foto('31-dos-sin-avisar');
  await nora.locator(late).first().waitFor(); assert.equal(await nora.locator(late).count(), 1, 'a mí no me puedo pillar');
  await leo.keyboard.press('u');                                                        // Leo avisa a tiempo, con la tecla
  await hugo.waitForFunction(() => document.querySelectorAll('[data-act=pillar]').length === 1);
  await s.pulsa(hugo, late);
  await lee(nora, '.cme__cartel', /Te han pillado: robas\s2/); await s.foto('32-pillada');
  assert.deepEqual([s.state().r.hands[0].length, s.state().r.hands[1].length, s.state().r.called[1]], [3, 1, true]);

  // doble toque: dos cartas que valen, casi a la vez. Sale una
  s.pon({ hands: { 0: ['r2.1', 'r3.1', 'r4.1', 'r6.1'], 1: ['b1.1', 'b2.1', 'b3.1'], 2: ['g1.1', 'g2.1', 'g3.1'], 3: ['g4.1', 'g5.1', 'g6.1'] }, top: 'r5.1' });
  await nora.waitForFunction(() => document.querySelectorAll('.cme__cartas .is-ok').length === 4);
  await nora.evaluate(() => { for (const id of ['r2.1', 'r3.1', 'r2.1']) document.querySelector(`[data-card="${id}"]`).click(); });
  await leo.waitForFunction(() => document.querySelector('.cme.is-mine')); await wait(400);
  assert.deepEqual([s.state().r.hands[0].length, s.state().r.pile.at(-1)], [3, 'r2.1']);
  assert.ok(vega);
  cierra(s, t);
});

test('se cae internet y vuelve; alguien se va; y a solas: esperar o terminar', OPTS, async (t) => {
  const s = await sala(t, { timings: { awayShownMs: 700, aloneFinishMs: 2500 } }); if (!s) return;
  await s.abre(); alarga(s);
  const [nora, leo, vega, hugo] = s.pages, cut = async (page, i) => { await page.context().setOffline(true); s.srv.ctx.gateway.connectionsOfKey(`u${s.people[i].id}`).forEach((conn) => conn.ws?.terminate?.()); };
  await s.juega(3);
  const before = [...s.state().r.hands[2]];
  await cut(vega, 2);
  await lee(vega, '.sala-banner', /Volviendo a conectar/); await lee(nora, '.cme__sitios', /Volviendo/); await s.foto('40-sin-internet');
  await vega.context().setOffline(false);
  await lee(vega, '.sala-banner', /Conectado otra vez/, 20_000);
  assert.ok(before.every((id) => s.state().r.hands[2].includes(id)), 'con sus cartas');
  assert.equal(await vega.locator('.cme__carta').count(), s.state().r.hands[2].length);

  await s.pulsa(hugo, '.cme__cab .is-salir'); await wait(500); await s.foto('41-salir', hugo);
  await hugo.locator('.modal[role=alertdialog] .btn', { hasText: 'Salir' }).click(); await s.ver(hugo, '.cla-menu');
  await s.juega(4);
  assert.equal(await nora.locator('.cme__sitio').count(), 2, 'su sitio ya no está');

  await cut(leo, 1); await cut(vega, 2);
  await lee(nora, '.cmp', /¿Les esperas\?|¿Le esperas\?/); await wait(400); await s.foto('42-a-solas', nora);
  await nora.locator('.btn', { hasText: 'Esperar un poco más' }).click();
  await leo.context().setOffline(false); await lee(leo, '.sala-banner', /Conectado otra vez/, 20_000);
  await s.hasta((st, room) => room.engine.phase() === 'playing', { max: 1 });
  assert.equal(s.room().engine.phase(), 'playing', 'vuelve alguien y se sigue');
  await cut(leo, 1);
  await nora.locator('.btn', { hasText: 'Terminar aquí' }).click({ timeout: 20_000 });
  await lee(nora, '.cla-final h1', /a medias/); await s.foto('43-a-medias', nora);
  const [mine] = filas(s, 0); assert.deepEqual([mine.reason, mine.paid_win], ['alone', 0]);
  await wait(300);
  t.diagnostic(`${s.cable()} mensajes`);
  assert.deepEqual(s.pages.flatMap((p) => p.fallos), []);
});

test('el servidor se reinicia a mitad de un cálculo: misma operación, mismas cartas, y se sigue', OPTS, async (t) => {
  const s = await sala(t); if (!s) return;
  await s.abre({ config: { calc: true } });
  await s.hasta((st) => st.r.phase === 'solve');
  const { seat } = s.clock(), page = s.pageOf(seat), { text, result } = s.state().ops[s.state().r.solving.card], hands = structuredClone(s.state().r.hands);
  await s.ver(page, '.cmp-calc.is-calcula'); s.cable();
  await s.reinicia();
  await lee(page, '.sala-banner', /actualiza|otra vez|conectar/i); await s.foto('50-reinicio');
  for (let k = 0; k < 400 && s.room()?.engine.phase() !== 'playing'; k++) await wait(50);
  assert.equal(s.room().engine.phase(), 'playing', 'han vuelto todos y sigue');
  assert.deepEqual(s.state().r.hands, hands);
  await lee(page, '.cmp-calc.is-calcula .cmp-calc__op', new RegExp(text.replace(/[+()]/g, '\\$&'))); await wait(300);
  await s.teclea(page, result);
  await lee(page, '.cmp-calc', /¡Bien!/);
  await s.juega(4);
  cierra(s, t);
});

test('quien manda saca a alguien: no vuelve a entrar, ni a mirar', OPTS, async (t) => {
  const s = await sala(t, { n: 2 }); if (!s) return;
  const [nora, leo] = s.pages;
  await s.abre(); await s.toca(leo, '.cme__cab .is-salir'); await leo.locator('.modal[role=alertdialog] .btn', { hasText: 'Salir' }).click();
  await s.ver(nora, '.cla-final'); assert.match(await txt(nora, '.cla-final h1'), /a medias/);
  // otra sala
  await nora.evaluate(() => { location.hash = '#/clasicos'; }); await s.ver(nora, '.cla-menu');
  await s.toca(nora, '.cla-hero [data-act=crear], .cla-hero__b > .btn'); await s.toca(nora, '.cla-crear .cla-pie .btn'); await s.ver(nora, '.cla-espera');
  s.code = (await nora.locator('.cla-letras').first().innerText()).replace(/\s/g, '');
  await leo.evaluate((c) => { location.hash = `#/clasicos/mesa/${c}`; }, s.code); await s.ver(leo, '.cla-espera');
  await nora.locator('.cla-silla__x').click({ timeout: 15_000 }); await nora.locator('.modal[role=alertdialog] .btn', { hasText: 'Sacar' }).click({ timeout: 4000 }).catch(() => {});
  await lee(leo, '.cla-aviso h1', /Has salido de la sala/); await s.foto('60-fuera', leo);
  await leo.evaluate(() => { location.hash = '#/clasicos'; }); await s.ver(leo, '.cla-menu');
  await leo.evaluate((c) => { location.hash = `#/clasicos/mesa/${c}`; }, s.code); await lee(leo, '.cla-aviso h1', /No puedes entrar en esta sala/);
  await leo.evaluate(() => { location.hash = '#/clasicos'; }); await s.ver(leo, '.cla-menu');
  await leo.evaluate((c) => { location.hash = `#/clasicos/mesa/${c}?mirar=1`; }, s.code); await lee(leo, '.cla-aviso h1', /No puedes entrar en esta sala/);
  cierra(s, t);
});

test('sin ratón, con letra grande, letra fácil, contraste alto y menos movimiento: la partida entera, con cálculo', { ...OPTS, timeout: 300_000 }, async (t) => {
  const s = await sala(t, { n: 2, sizes: [{ width: 360, height: 640 }, { width: 844, height: 390 }], motion: 'reduce', settings: [{ largeText: true, dyslexiaFont: true, highContrast: true, reduceMotion: true }, { largeText: true, reduceMotion: true }] });
  if (!s) return;
  await s.abre({ config: { calc: true, hand: 5 }, photo: '70-espera-letra-grande' });
  const focused = (page) => page.evaluate(() => document.activeElement?.dataset?.card ?? null);
  const at = async (page, key) => { await page.keyboard.press(key); };
  /** Con Tabulador hasta llegar, como quien no usa ratón. */
  const tab = async (page, sel) => { for (let k = 0; k < 40; k++) { if (await page.evaluate((q) => document.activeElement?.matches(q), sel)) return; await at(page, 'Tab'); } assert.fail(`${page.quien}: el tabulador no llega a ${sel}`); };
  const photo = new Set();
  const una = async (name, page) => { if (photo.has(name)) return; photo.add(name); await wait(250); await s.foto(name, page); };
  let turns = 0;      // entre dos, una de cada diez pasa de 160 pasos y casi ninguna de 450
  for (; turns < 450 && s.room().phase === 'playing'; turns++) {
    const { seat } = s.clock(), room = s.room(), seq = room.turnSeq, { r, ops } = s.state();
    if (seat === null) { await s.sigue(seq); continue; }
    const page = s.pageOf(seat), can = R.playable(r, seat);
    await page.waitForFunction(async (want) => { const { tables } = await import('/js/online/tables-client.js'); return tables.room?.turnSeq === want; }, seq, { timeout: 9000 });
    // hasta que la mesa no acaba de moverse no se toca nada, como cualquiera
    if (r.phase === 'play') await page.waitForFunction(({ n, id }) => document.querySelectorAll('.cme__carta').length === n && document.querySelector('.cme.is-mine') && !document.querySelector('.cmp-calc, .cmp-color__b, .cmp-duda__b') && (id || document.querySelector('.cme__mazo.is-glow')) && (!id || /, vale$|elegida/.test(document.querySelector(`.cme__carta[data-card="${id}"]`)?.getAttribute('aria-label') ?? '')), { n: r.hands[seat].length, id: can[0] ?? null }, { timeout: 9000 });
    if (r.phase === 'solve') { await s.ver(page, '.cmp-calc.is-calcula'); await una(`72-calcular-${seat}`, page); await page.keyboard.type(String(ops[r.solving.card].result)); await at(page, 'Enter'); }
    else if (r.phase === 'color') { await s.ver(page, '.cmp-color__b'); await tab(page, '.cmp-color__b'); await at(page, 'Enter'); }
    else if (r.phase === 'doubt') { await s.ver(page, '.cmp-duda__b'); await una('73-duda', page); await tab(page, '.cmp-duda__b[data-act=si]'); await at(page, 'Enter'); }
    else if (r.phase === 'drawn') { await s.ver(page, '[data-act=quedarla]'); const what = can.length ? '[data-act=echarla]' : '[data-act=quedarla]'; await tab(page, what); await at(page, 'Enter'); if (can[0]?.startsWith('w')) { await s.ver(page, '.cmp-color__b'); await tab(page, '.cmp-color__b'); await at(page, 'Enter'); } }
    else if (!can.length) { await at(page, 'r'); }
    else {
      if (r.hands[seat].length === 2) await at(page, 'u');
      await una(`71-mano-${seat}`, page);
      await tab(page, '.cme__carta'); await at(page, 'Home');
      for (let k = 0; k < 40 && await focused(page) !== can[0]; k++) { const was = await focused(page); await at(page, 'ArrowRight'); if (await focused(page) === was) { await at(page, 'ArrowDown'); await at(page, 'Home'); } }
      assert.equal(await focused(page), can[0], 'las flechas llegan a la carta'); await at(page, 'Enter');
      if (can[0].startsWith('w') && r.hands[seat].length > 1) { await s.ver(page, '.cmp-color__b'); await tab(page, '.cmp-color__b'); await at(page, 'Enter'); }
    }
    const went = await s.sigue(seq);
    if (!went) { await s.foto('sin-raton-parado', page); assert.fail(`${page.quien}: sin ratón no se puede (${r.phase}; vale ${can.join(' ') || 'ninguna'}; foco en ${await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 160))})`); }
  }
  assert.equal(s.room().phase, 'finished', `${turns} turnos`);
  await Promise.all(s.pages.map((page) => s.ver(page, '.cla-final'))); await wait(700); await s.foto('74-final-letra-grande');
  for (const page of s.pages) assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  t.diagnostic(`${turns} turnos sin ratón`);
  cierra(s, t);
});

test('quien vuelve a su partida con una ventana abierta en la pantalla de la que viene no se queda sin los atajos de la mesa', OPTS, async (t) => {
  const s = await sala(t, { n: 2, sizes: [{ width: 1366, height: 657 }] }); if (!s) return;
  const leo = s.pages[1];
  await s.abre();
  const { seat } = s.member(1);
  await leo.goto(`${s.srv.url}/#/tienda`); await leo.reload(); await leo.waitForSelector('.view');
  await leo.evaluate(async (code) => { const { openModal } = await import('/js/ui/index.js'); openModal({ title: 'Una ventana', content: 'de la pantalla anterior' }); location.hash = `#/clasicos/mesa/${code}`; }, s.code);
  await s.ver(leo, '.cla-mesa .cme:not(.is-empty)'); await leo.locator('.modal').waitFor({ state: 'detached' });
  s.pon({ turn: seat }); const had = s.state().r.hands[seat].length;
  await leo.waitForFunction(async (want) => (await import('/js/online/tables-client.js')).tables.room?.turnSeq === want, s.room().turnSeq);
  await leo.keyboard.press('r');
  for (let k = 0; k < 100 && s.state().r.hands[seat].length === had; k++) await wait(50);
  assert.equal(s.state().r.hands[seat].length, had + 1, 'con R se roba');
  assert.deepEqual(leo.fallos, []);
});

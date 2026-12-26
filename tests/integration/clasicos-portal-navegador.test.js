// «La Última Carta» de punta a punta con el servidor de verdad y tres navegadores: crear, invitar, entrar con el código, jugar la partida entera,
// el final, «¡Otra!», mirar y salir (docs/CLASICOS.md §6, §7 y §17.4). Los premios y la base también son los de verdad.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../server/lib/rng.js';
import { OPTS, abrir } from '../navegador-kit.js';
import { C2S } from '../../shared/clasicos/online.js';
import { act, last, nextMove, ok, startTableServer, until } from '../mesas-kit.js';

const PHONE = { width: 390, height: 844 };
async function open(t, srv, who, route, size) {
  const page = await abrir(t, srv, who, '#/', { ...size, serviceWorkers: 'block' });
  if (!page) return null;
  await page.goto('about:blank'); await page.goto(`${srv.url}/${route}`);
  return page;
}
const press = (page, sel) => page.locator(sel).first().click({ timeout: 15_000 });
const seen = (page, sel, o = {}) => page.waitForSelector(sel, { timeout: 15_000, ...o });
const text = (page, sel) => page.locator(sel).first().textContent();

test('«Tengo un código»: cuántas personas hay dentro, y con la sala llena solo se puede mirar', OPTS, async (t) => {
  const srv = await startTableServer({ classics: 'real', timings: {} }); t.after(() => srv.close());
  const people = await srv.players(8), eva = await srv.registerUser({ username: 'eva_t' }), code = await srv.open(people[0], [], { game: 'cards', config: { calc: false } });
  srv.db.prepare("UPDATE users SET flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true')) WHERE id = ?").run(eva.user.id);
  const page = await open(t, srv, eva, '#/unirse', { width: 360, height: 640 }); if (!page) return;
  const look = async () => { await page.goto('about:blank'); await page.goto(`${srv.url}/#/unirse`); await page.locator('.code-input__cell').first().click(); await page.keyboard.type(code); await seen(page, '.unirse-room:visible'); await page.locator('.btn', { hasText: 'Mirar' }).first().waitFor(); return [await page.locator('.unirse-room').innerText(), await page.locator('.btn', { hasText: 'Sentarme' }).count(), await page.locator('main, #view').first().innerText()]; };
  const [one, sit] = await look(); assert.match(one, /1 jugador dentro/); assert.equal(sit, 1);
  for (const who of people.slice(1)) await ok(who, C2S.join, { code });
  const [full, none, all] = await look(); assert.match(full, /8 jugadores dentro/); assert.equal(none, 0); assert.match(all, /está llena/);
  await page.locator('.btn', { hasText: 'Mirar' }).first().click(); await seen(page, '.cla-sala'); assert.equal(srv.room(code).members.size, 9);
  assert.deepEqual(page.fallos, []); assert.deepEqual(srv.warnings, []);
});

test('el final de quien acaba de ganar: no le quitan la mesa quienes miraban, sabe quién quiere otra y sus monedas no salen de cero', OPTS, async (t) => {
  const srv = await startTableServer({ classics: 'real', timings: { animScale: 0 } }); t.after(() => srv.close());
  const nora = await srv.registerUser({ username: 'nora_f' }), [leo, vega, hugo] = [await srv.player({ username: 'leo_f' }), await srv.player({ username: 'vega_f' }), await srv.player({ username: 'hugo_f' })];
  srv.db.prepare("UPDATE users SET coins = 150, gems = 5, flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true'), '$.onlineIntroSeen', json('true'), '$.classicsCardsSeen', json('true')) WHERE id = ?").run(nora.user.id);
  const code = await srv.open(leo, [], { game: 'cards', config: { calc: false } }), page = await open(t, srv, nora, '#/unirse', { width: 844, height: 390 }); if (!page) return;
  await page.locator('.code-input__cell').first().click(); await page.keyboard.type(code); await press(page, '.btn:has-text("Sentarme")'); await seen(page, '.cla-espera');
  await ok(leo, C2S.start); await seen(page, ".cla-sala[data-ver='table']"); for (const who of [vega, hugo]) await ok(who, C2S.join, { code });
  // Nora sube de nivel al acabar: es cuando sale «¡Y además…!»
  const room = srv.room(code), rnd = createRng('final'), { settle } = srv.services.classics;
  srv.db.prepare('UPDATE users SET xp = 95 WHERE id = ?').run(nora.user.id);
  srv.services.classics.settle = (game) => settle({ ...game, durationMs: 130_000 });
  await page.evaluate(() => { window.monedas = []; const look = () => { const e = document.querySelector('.rewards__wallet'); if (e) window.monedas.push(e.innerText.replace(/\s+/g, ' ')); if (window.monedas.length < 5) requestAnimationFrame(look); }; look(); });
  for (let n = 0; n < 900 && room.phase === 'playing'; n++) {
    const { state, clock } = room.engine.t, seat = clock?.seat ?? null; if (seat === null) { await page.waitForTimeout(20); continue; }
    const move = nextMove(state, seat, rnd);
    if (seat === last(leo).you.seat) await act(leo, move, room.engine.t.count?.turnSeq ?? last(leo).turnSeq); else await page.evaluate(async (m) => { const { tables } = await import('/js/online/tables-client.js'); await tables.act(m).catch(() => {}); }, move);
  }
  assert.equal(room.phase, 'finished'); await seen(page, '.cla-final');
  await page.waitForFunction(() => window.monedas.length, null, { timeout: 15_000 });
  const [coins, gems] = (await page.evaluate(() => window.monedas[0])).split(' ').map((x) => Number(x.replace(/\D/g, '')));
  assert.ok(coins >= 160 && gems >= 5, `antes de lo de subir de nivel tenía ${coins} y ${gems}`);
  for (let n = 0; n < 40 && await page.locator('.rewards').count(); n++) { await page.locator('.rewards__foot .btn').click({ timeout: 300 }).catch(() => {}); await page.waitForTimeout(100); }
  // Vega y Hugo miraban y ya cuentan para otra: a Nora se le dice con sus nombres, pero la cuenta no corre
  await ok(vega, C2S.again, { yes: true });
  await page.waitForFunction(() => /Hugo_f|hugo_f/.test(document.querySelector('.cla-final').innerText) && /quieren otra/.test(document.querySelector('.cla-final').innerText));
  assert.equal(room.again, null); assert.doesNotMatch(await text(page, '.cla-final'), /Empieza en/);
  await ok(leo, C2S.again, { yes: true });
  await page.waitForFunction(() => /leo_f.*quieren otra\. Empieza en/s.test(document.querySelector('.cla-final').innerText));
  await until(leo, (m) => m.clock?.ms === 10_000);
  await page.locator('.cla-final .cla-pie .btn', { hasText: '¡Otra!' }).click(); await until(leo, (m) => m.clock?.ms === 3000 || m.phase === 'playing');
  await seen(page, ".cla-sala[data-ver='table']"); assert.equal((await until(leo, (m) => m.phase === 'playing')).people.length, 4);
  assert.deepEqual(page.fallos, []); assert.deepEqual(srv.warnings, []);
});

test('crear, invitar, entrar con el código, jugar hasta el final, otra, mirar y salir', OPTS, async (t) => {
  const srv = await startTableServer({ classics: 'real', timings: {} }); t.after(() => srv.close());
  const people = [];
  for (const name of ['nora_t', 'leo_t', 'vega_t']) { const who = await srv.registerUser({ username: name }); who.id = who.user.id; people.push(who); srv.db.prepare("UPDATE users SET flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true')) WHERE id = ?").run(who.id); }
  const [nora, leo, vega] = people; srv.befriend(nora, leo);
  const pn = await open(t, srv, nora, '#/clasicos'); if (!pn) return;
  const pl = await open(t, srv, leo, '#/clasicos', PHONE), pv = await open(t, srv, vega, '#/unirse', PHONE);

  const photos = async () => { if (process.env.FOTOS) for (const [n, p] of [['nora', pn], ['leo', pl], ['vega', pv]]) await p.screenshot({ path: `${process.env.FOTOS}/real-${n}.png` }).catch(() => {}); };

  // crear
  await press(pn, '.cla-hero [data-act=crear], .cla-hero__b > .btn'); await seen(pn, '.cla-crear');
  await press(pn, '.cla-crear .cla-pie .btn'); await seen(pn, '.cla-espera');
  await pn.locator('.modal .btn', { hasText: '¡A jugar!' }).click({ timeout: 15_000 });                                       // los dibujos de la primera vez
  const code = (await pn.locator('.cla-letras').first().innerText()).replace(/\s/g, ''); assert.match(code, /^[A-Z0-9]{5}$/);
  assert.equal(srv.room(code).members.size, 1);

  // invitar a un amigo, que está en el menú
  await press(pn, '.cla-espera button:has-text("Invitar")');
  await pn.locator('.cla-invitar li', { hasText: 'leo_t' }).locator('.btn').click({ timeout: 15_000 });
  await seen(pl, '.onglobal-invite'); await pl.locator('.onglobal-invite .btn', { hasText: 'Unirme' }).click();
  await seen(pl, '.cla-espera'); await pn.keyboard.press('Escape');

  // y otra persona, con el código
  await pv.locator('.code-input__cell').first().click(); await pv.keyboard.type(code);
  await pv.locator('.btn', { hasText: 'Sentarme' }).click({ timeout: 15_000 });
  await seen(pv, '.cla-espera');
  for (const p of [pn, pl, pv]) await p.waitForFunction(() => document.querySelectorAll('.cla-silla:not(.es-libre)').length === 3, null, { timeout: 15_000 });
  for (const p of [pl, pv]) { assert.match(await text(p, '.modal'), /Cómo se juega/, 'la primera vez, los dibujos'); await p.locator('.modal .btn', { hasText: '¡A jugar!' }).click(); }
  assert.equal(await pl.locator('.cla-silla__x').count(), 0, 'solo quien manda saca a alguien');

  // jugar: cada página juega lo suyo, con su propio cliente
  await press(pn, '.cla-espera .btn:has-text("Repartir")');
  for (const p of [pn, pl, pv]) await seen(p, ".cla-sala[data-ver='table']");
  const room = srv.room(code), pages = new Map([[nora.id, pn], [leo.id, pl], [vega.id, pv]]), rnd = createRng('portal');
  const at = (seat) => pages.get([...room.members.values()].find((m) => m.seat === seat).userId);
  let moves = 0;
  while (room.phase === 'playing' && moves < 700) {
    const { state, clock } = room.engine.t, seat = clock?.seat ?? null;
    if (seat === null) { await pn.waitForTimeout(40); continue; }
    moves++;
    const move = nextMove(state, seat, rnd);
    await at(seat).evaluate(async (m) => { const { tables } = await import('/js/online/tables-client.js'); await tables.act(m).catch(() => {}); }, move);
  }
  assert.equal(room.phase, 'finished', `sin acabar en ${moves} jugadas`);

  // el final
  for (const p of [pn, pl, pv]) await seen(p, '.cla-final');
  const titles = await Promise.all([pn, pl, pv].map((p) => text(p, '.cla-final h1')));
  assert.equal(titles.filter((x) => /has ganado/i.test(x)).length, 1, titles.join(' / '));
  assert.equal(titles.filter((x) => /^Ha ganado /.test(x)).length, 2, titles.join(' / '));

  // otra: en cuanto la quieren todos
  for (const p of [pn, pl, pv]) await p.locator('.cla-final .cla-pie .btn', { hasText: '¡Otra!' }).click({ timeout: 15_000 });
  for (const p of [pn, pl, pv]) await seen(p, ".cla-sala[data-ver='table']", { timeout: 20_000 });

  // salir a media partida pregunta antes; y luego se puede volver a mirar
  await press(pv, '.cme__cab .is-salir'); await pv.locator('.modal[role=alertdialog] .btn', { hasText: 'Salir' }).click({ timeout: 15_000 });
  await seen(pv, '.cla-menu');
  await pv.evaluate((c) => { location.hash = `#/unirse?codigo=${c}`; }, code);
  if (!(await pv.locator('.unirse-room:visible').count())) { await pv.locator('.code-input__cell').first().click({ timeout: 15_000 }).catch(() => {}); await pv.keyboard.type(code); }
  await pv.locator('.btn', { hasText: 'Mirar' }).click({ timeout: 15_000 });
  await seen(pv, '.cla-sala');
  await pv.waitForTimeout(1500);
  t.diagnostic(`${moves} jugadas · ${titles.join(' / ')} · mirando: ${await pv.evaluate(() => document.querySelector('.cla-sala').dataset.ver)} · ${(await pv.locator('.cla-aviso h1').allTextContents()).join()}`);
  await photos();
  for (const p of [pn, pl, pv]) assert.deepEqual(p.fallos, []);
  assert.deepEqual(srv.warnings, []);
});

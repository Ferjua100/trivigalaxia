// Planeta Brújula con los guías, en un navegador de verdad (docs/GUIAS.md §2.1 y docs/MAPAS.md §8): en tocar, unir, ordenar y escribir, con el
// contenido del juego, quien acompaña no tapa el mapa, la lupa, el altavoz ni el texto; y la corrección la explica el guía elegido.
// Sin Playwright se salta (PLAYWRIGHT_DIR).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { startTestServer } from '../helpers.js';
import { abrir, OPTS } from '../navegador-kit.js';
import { privateRoom, startOnlineServer, waitRoom } from '../rt-kit.js';

const TALLAS = [[360, 640], [390, 844], [844, 390], [820, 1180]];

/** Qué pisa el guía asomado a la tarjeta (su dibujo y su bocadillo), y quién habla en la explicación. */
const mira = (page) => page.evaluate(() => {
  const ve = (sel) => [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length && +getComputedStyle(e).opacity > .05);
  const letras = (e) => { const r = document.createRange(); r.selectNodeContents(e); return [...r.getClientRects()]; };
  const guia = [...ve('.gu-posado > svg, .gu-posado .tg-lumi > svg, .gu-posado .tg-lumi-say')].map((e) => e.getBoundingClientRect()), pisa = [];
  for (const [que, sel, texto] of [['mapa', '.tmap'], ['lupa', '.fmt__zoom'], ['ampliar', '.qcard__image button'], ['altavoz', '.qcard__speak'], ['texto', '.qcard__text', 1], ['explicación', '.qcard__explain', 1], ['tarjetas', '.fmt-card'], ['escribir', '.fmt input']]) {
    for (const e of ve(sel)) for (const r of texto ? letras(e) : [e.getBoundingClientRect()]) for (const g of guia) if (Math.min(r.right, g.right) - Math.max(r.left, g.left) > 2 && Math.min(r.bottom, g.bottom) - Math.max(r.top, g.top) > 2) pisa.push(que);
  }
  return { pisa: [...new Set(pisa)], posado: ve('.gu-posado').length, explica: ve('.qcard__explain-icon').length, tinta: ve('.gu-posado .tg-guia--tinta, .gu-posado.tg-guia--tinta, .qcard__explain-icon .tg-guia--tinta').length };
});

for (const guide of ['lumi', 'tinta']) test(`${guide}: no tapa nada en tocar, unir, ordenar y escribir, y es quien explica`, OPTS, async (t) => {
  const srv = await startTestServer({ config: { CONTENT_DIR: fileURLToPath(new URL('../../content', import.meta.url)) } });
  t.after(() => srv.close());
  const ana = await srv.registerUser({ grade: 5 });
  srv.db.prepare("INSERT INTO owned_packs (user_id, pack_id, source, acquired_at) VALUES (?, 'mapas', 'coins', 1)").run(ana.id);
  srv.db.prepare('UPDATE users SET equipped_guide = ? WHERE id = ?').run(guide, ana.id);
  const { questions } = srv.services, pick = questions.pickQuestions;
  let type; questions.pickQuestions = (o) => pick({ ...o, type, mix: false });      // para que salga justo el formato que se mira
  const page = await abrir(t, srv, ana, '#/', { width: 820, height: 1180, hasTouch: true }); if (!page) return;
  for (type of ['tap', 'match', 'order', 'write']) {
    await ana.client.post('/api/games/current/abandon', {});
    await page.goto('about:blank'); await page.goto(`${srv.url}/`); await page.waitForFunction(() => document.querySelector('#app')?.children.length);
    await page.evaluate(async () => { const { startGame } = await import('/js/core/launch.js'); await startGame({ path: '/jugar', navigate: (to) => { location.hash = `#${to}`; } }, { mode: 'classic', packIds: ['mapas'], difficulty: 2, count: 10 }); });
    await page.waitForFunction((k) => document.querySelector(`.partida-play .fmt--${k}`)?.getClientRects().length, type, { timeout: 20_000 });
    await page.waitForFunction(() => document.querySelector('.fmt__check, .fmt input')?.disabled === false && !document.querySelector('.qcard.is-explained'), null, { timeout: 20_000 });
    const todas = async (cuando) => { for (const [width, height] of TALLAS) {
      await page.setViewportSize({ width, height }); await page.waitForTimeout(350);
      const v = await mira(page), que = `${type} ${cuando}, ${width}×${height}: ${JSON.stringify(v)}`;
      assert.deepEqual(v.pisa, [], que);
      if (cuando === 'corregida') { assert.equal(v.posado + v.explica, 1, `sale una vez; ${que}`); assert.equal(v.tinta > 0, guide === 'tinta', que); }
    } };
    await todas('por contestar');
    if (type === 'tap') { await page.locator('.tmap').focus(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter'); } else if (type === 'write') await page.locator('.fmt input').fill('7');
    if (type === 'match') for (let i = 0; i < await page.locator('.fmt-card--l').count(); i++) { await page.locator('.fmt-card--l').nth(i).click(); await page.locator('.fmt-card--r').nth(i).click(); }
    if (type === 'order') for (let i = 0, n = await page.locator('.fmt-card--o').count(); i < n; i++) await page.locator('.fmt-card--o').nth(i).click();
    await page.locator('.fmt__check').click();
    await page.waitForSelector('.qcard.is-explained', { timeout: 10_000 }); await page.waitForTimeout(1100);
    await todas('corregida');
  }
  assert.deepEqual(page.fallos, []);
});

test('en la cabecera de su planeta, el aro de la brújula se ve entero y no pisa el texto', OPTS, async (t) => {
  const srv = await startTestServer({ config: { CONTENT_DIR: fileURLToPath(new URL('../../content', import.meta.url)) } });
  t.after(() => srv.close());
  const page = await abrir(t, srv, await srv.registerUser(), '#/planeta/mapas'); if (!page) return;
  await page.waitForSelector('.pl-hero__planet svg', { timeout: 20_000 });
  for (const [width, height] of [...TALLAS, [1366, 768], [1920, 1080]]) {
    await page.setViewportSize({ width, height }); await page.waitForTimeout(250);
    const v = await page.evaluate(() => {
      const p = document.querySelector('.pl-hero__planet').getBoundingClientRect(), caja = document.querySelector('.pl-hero').getBoundingClientRect(), r = document.createRange();
      const aro = { x: p.x + p.width / 2, y: p.y + p.height / 2, r: p.width * .41 };      // el dibujo mide 200 y el aro, unos 82 de radio
      r.selectNodeContents(document.querySelector('.pl-hero__desc'));
      return { cabe: aro.x + aro.r <= caja.right && aro.y - aro.r >= caja.top && aro.y + aro.r <= caja.bottom, pisa: [...r.getClientRects()].some((c) => aro.x - aro.r < c.right - 14 && aro.y - aro.r < c.bottom && aro.y + aro.r > c.top) };
    });
    assert.deepEqual(v, { cabe: true, pisa: false }, `${width}×${height}`);
  }
  assert.deepEqual(page.fallos, []);
});

test('en una sala, con un móvil: se ven las cuatro respuestas, el guía no pisa el enunciado y, en tocar, caben los botones de acercar', OPTS, async (t) => {
  const srv = await startOnlineServer({ config: { CONTENT_DIR: fileURLToPath(new URL('../../content', import.meta.url)) }, timings: { secondMs: 3000, revealMs: 400, scoreboardMs: 50, reconnectGraceMs: 60_000 } });
  t.after(() => srv.close());
  const todas = srv.services.packs.list().flatMap((p) => srv.services.packs.get(p.id).questions), { questions } = srv.services, pick = questions.pickQuestions;
  const quiero = ['naturaleza-2-064', 'dinosaurios-3-094', 'mapas-2-036', 'mapas-2-447', 'naturaleza-2-080'].map((id) => todas.find((q) => q.id === id));
  assert.ok(quiero.every(Boolean));
  questions.pickQuestions = (o) => (o.count === 5 ? quiero : pick(o));
  const leo = await srv.player({ formats: 2 }), ana = await srv.registerUser({ grade: 5 }), code = await privateRoom(leo, [], { questionCount: 5 });
  srv.db.prepare("UPDATE users SET equipped_guide = 'cometa' WHERE id = ?").run(ana.id);
  const page = await abrir(t, srv, ana, `#/sala/${code}`, { width: 360, height: 640, hasTouch: true }); if (!page) return;
  await waitRoom(leo.ws, (r) => r.players.length === 2, 20_000);
  srv.online.rooms.get(code).players.forEach((p) => { p.ready = true; });
  leo.ws.send({ t: 'room_start' });
  let antes = '';
  for (let i = 0; i < 5; i++) {
    antes = await (await page.waitForFunction((x) => { const e = [...document.querySelectorAll('.qcard__text')].find((el) => el.getClientRects().length); return e && e.textContent !== x && !document.querySelector('.qcard.is-explained') && e.textContent; }, antes, { timeout: 20_000 })).jsonValue();
    const q = quiero.find((one) => one.q === antes.replaceAll('\u00a0', ' '));   // «300 km» se pinta sin partirse (ui/juntas.js)
    for (const [width, height] of [[360, 640], [390, 844]]) {
      await page.setViewportSize({ width, height }); await page.waitForTimeout(450);
      const v = await page.evaluate(() => {
        const ve = (sel) => [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length), abajo = (sel) => Math.max(0, ...ve(sel).map((e) => e.getBoundingClientRect().bottom)), r = document.createRange();
        r.selectNodeContents(ve('.qcard__text')[0]);
        const guia = ve('.gu-posado > svg, .gu-posado .tg-lumi > svg').map((e) => e.getBoundingClientRect());
        return { respuestas: ve('.answers .answer').length, bajas: Math.min(...ve('.answers .answer').map((e) => e.getBoundingClientRect().height)), hasta: abajo('.answers .answer'), lupas: abajo('.tmap__tools'), comprobar: ve('.fmt__check')[0]?.getBoundingClientRect().top, sobra: document.documentElement.scrollHeight - innerHeight,
          pisa: [...r.getClientRects()].some((c) => guia.some((g) => Math.min(c.right, g.right) - Math.max(c.left, g.left) > 2 && Math.min(c.bottom, g.bottom) - Math.max(c.top, g.top) > 2)) };
      }), que = `${q.id}, ${width}×${height}: ${JSON.stringify(v)}`;
      assert.equal(v.pisa, false, que); assert.ok(v.sobra <= 8, que);
      if (q.t === 'tap') assert.ok(v.lupas <= v.comprobar, que); else assert.ok(v.respuestas === 4 && v.hasta <= height && v.bajas >= 43.5, que);
    }
    leo.ws.send({ t: 'answer', index: i, answer: q.t === 'tap' ? 1 : 0 });
    if (q.t === 'tap') { await page.locator('.tmap').focus(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter'); await page.locator('.fmt__check').click(); } else await page.locator('.answer:visible').first().click();
  }
  assert.deepEqual(page.fallos, []);
});

// La operación de una batalla, en el portátil del cole (docs/ROYALE.md §3): en la columna de la derecha, sin pisar el campo, las cartas, el elixir ni el marcador. Con rectángulos, en cada tamaño y en cada modo.
// CAPTURAS=/carpeta guarda una foto de cada caso.
import assert from 'node:assert/strict';
import test from 'node:test';
import { newClass } from '../deberes-kit.js';
import { startTestServer } from '../helpers.js';
import { OPTS } from '../navegador-kit.js';
import { hasta, servidorEnLinea } from '../royale-linea-kit.js';
import { entra } from '../royale-pagina-kit.js';

const LARGA = { ...OPTS, timeout: 240_000 }, TAMANOS = [[1366, 657], [1366, 600], [1280, 585], [1536, 730], [1093, 525]], NOMBRE = '¡Potencia: Hechicera de la Escarcha!';
/** Todas las clases de operación que puede poner un profe, con cuatro respuestas y con teclado. */
const CASOS = [['mul_1_10'], ['mul_1_10', 'keypad'], ['sub_100', 'keypad'], ['combined_basic'], ['combined_basic', 'keypad'], ['mental_calc'], ['fractions_basic'], ['decimals_basic'], ['decimals_basic', 'keypad'], ['word_problems'], ['word_problems', 'keypad']];
const foto = async (page, nombre) => { if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/${nombre}.jpg`, type: 'jpeg', quality: 80 }); };

/** Abre una operación como la abre la batalla, sin prisa. `falla`: la contesta mal y espera la explicación. */
async function pregunta(f, { opId, answerMode, falla = false, ...mas } = {}) {
  await f.evaluate((o) => { const m = window.__MR.math; if (!window.__q) { const g = m.generate; m.generate = (...x) => (window.__q = g(...x)); } window.__ctl = {}; window.__MR.ui.mathPrompt.ask({ compact: true, context: 'deploy', timeLimit: 600, record: false, wrongAutoMs: 600_000,  subtitle: 'Acierta y saldrá más fuerte (¡el tiempo sigue!)', controller: window.__ctl, ...o }); }, { opId, answerMode, title: NOMBRE, ...mas });
  await quieta(f);
  if (!falla) return;
  await f.evaluate(() => {
    const c = document.querySelector('.mp-overlay:not(.closing)'), buena = String(window.__q.answer).replace('.', ',');
    if (c.querySelector('.mp-keypad')) for (const k of ['9', '9', '9', '9', 'ok']) c.querySelector(`[data-key="${k}"]`).click();
    else [...c.querySelectorAll('.mp-choice')].find((b) => b.textContent !== buena).click();
  });
  await f.locator('.mp-overlay:not(.closing) .mp-wrong').waitFor(); await quieta(f);
}
const quieta = (f) => f.waitForFunction(() => { const c = document.querySelector('.mp-overlay.open:not(.closing) .mp-card'); return c && c.querySelector('.mp-question') && !document.getAnimations().some((a) => a.effect?.target && c.parentElement.contains(a.effect.target) && a.effect.getComputedTiming().iterations !== Infinity && a.playState === 'running' && !a.effect.target.matches('.mp-cont-bar')); });
const cierra = async (f) => { await f.evaluate(() => window.__ctl?.cancel?.()); await f.waitForFunction(() => !document.querySelector('.mp-overlay')); };

/** La que ha abierto la propia batalla: se contesta. */
const cierraDeVerdad = async (f) => { await f.evaluate(() => document.querySelector('.mp-overlay:not(.closing) .mp-choice:not(:disabled)').click()); await f.waitForFunction(() => !document.querySelector('.mp-overlay'), null, { timeout: 10_000 }); };

/** Lo que está mal con la operación abierta: lo que pisa, lo que se sale y lo que no cabe. Vacío, si todo está bien. */
const mira = (f) => f.evaluate(() => {
  const mal = [], card = document.querySelector('.mp-overlay:not(.closing) .mp-card'), B = window.__MR_BATTLE, c = card.getBoundingClientRect(), caja = (e) => e.getBoundingClientRect();
  const pisa = (r) => r.width > 0 && r.height > 0 && Math.min(r.right, c.right) - Math.max(r.left, c.left) > 0.5 && Math.min(r.bottom, c.bottom) - Math.max(r.top, c.top) > 0.5;
  const dentro = (r, d, m = 0.5) => r.left >= d.left - m && r.top >= d.top - m && r.right <= d.right + m && r.bottom <= d.bottom + m;
  const pantalla = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
  const { w = 18, h = 32 } = B.engine.state.field ?? {}, a = B.renderer.fieldToScreen(0, 0), z = B.renderer.fieldToScreen(w, h);
  const campo = new DOMRect(Math.min(a.x, z.x), Math.min(a.y, z.y), Math.abs(z.x - a.x), Math.abs(z.y - a.y));
  if (!(campo.width > 150 && campo.height > 300) || !dentro(campo, pantalla, 3)) mal.push(`campo ${JSON.stringify(campo)}`);
  if (pisa(campo)) mal.push('pisa el campo');
  const cosas = ['.bt-stage', '.bt-hand', '.bt-hand .bt-card', '.bt-energy', '.bt-next', '.bt-round-btn', '.bt-bottom', '.bt-top', '.bt-top > *', '.bt-timer', '.bt-crowns', '.bt-duo-mate', '.bt-shield-btn', '.bt-ability'];
  for (const q of cosas) for (const e of document.querySelectorAll(q)) { const r = caja(e); if (pisa(r)) mal.push(`pisa ${q}`); if (r.width && !dentro(r, pantalla, 3)) mal.push(`fuera de la pantalla ${q}`); }
  if (document.querySelectorAll('.bt-hand .bt-card').length !== 4) mal.push('no hay cuatro cartas');
  for (const e of document.querySelectorAll('.bt-hand .bt-card, .bt-energy-icon, .bt-timer, .bt-next-card')) { const r = caja(e); if (document.elementsFromPoint(r.x + r.width / 2, r.y + r.height / 2).some((x) => x.closest('.mp-card'))) mal.push(`tapado ${e.className}`); }
  if (!dentro(c, pantalla)) mal.push(`la tarjeta se sale ${JSON.stringify(c)}`);
  if (card.scrollHeight > card.clientHeight + 1 || card.scrollWidth > card.clientWidth + 1) mal.push(`no cabe en la tarjeta: ${card.scrollWidth}×${card.scrollHeight} en ${card.clientWidth}×${card.clientHeight}`);
  const piezas = [...card.querySelectorAll('.mp-title, .mp-subtitle, .mp-pdot, .mp-timer, .mp-q-text, .mp-problem, .mp-slot, .mp-choice, .mp-key, .mp-answer-big, .mp-ex-line, .mp-yours, .mp-continue, .mp-hint-btn, .mp-hint, .mp-dot, .mp-dots-label')].filter((e) => caja(e).width);
  for (const e of piezas) { if (!dentro(caja(e), c)) mal.push(`se sale ${e.className}`); if (e.matches('.mp-choice, .mp-key') && e.scrollWidth > e.clientWidth + 1) mal.push(`cortado ${e.textContent}`); }
  for (const [i, x] of piezas.entries()) for (const y of piezas.slice(i + 1)) { const p = caja(x), q = caja(y); if (!x.contains(y) && Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1 && !x.matches('.mp-title')) mal.push(`${x.className} sobre ${y.className}`); }
  return [...new Set(mal)];
});
/** La misma batalla en cada tamaño de portátil (el último, 1366×657 con el zoom al 125 %), con esas operaciones: al preguntar y al fallar. Todas en tres; en los otros, las tres últimas, que son las más altas. */
async function repasa(page, f, modo, casos, mas = {}) {
  const mal = [];
  for (const [width, height] of TAMANOS) {
    await page.setViewportSize({ width, height }); await page.waitForTimeout(200); await f.evaluate(() => { const { online, engine: { state } } = window.__MR_BATTLE; if (!online) state.timeLeft = Math.max(state.timeLeft, 150); });      // que no se acabe a medias
    for (const [opId, answerMode = 'choices'] of ([525, 585, 657].includes(height) ? casos : casos.slice(-3))) for (const falla of [false, true]) {
      await pregunta(f, { opId, answerMode, falla, ...mas }); const r = await mira(f), donde = `${modo}-${width}x${height}-${opId}-${answerMode}${falla ? '-fallo' : ''}`;
      await foto(page, donde); if (r.length) mal.push([donde, r]); await cierra(f);
    }
  }
  assert.deepEqual(mal, [], modo);
}
const batalla = async (f, pantalla, params) => { await f.evaluate(([p, x]) => window.__MR.router.go(p, x), [pantalla, params]); await f.waitForFunction(() => window.__MR_BATTLE?.engine.state.time > 0.3 && document.querySelectorAll('.bt-hand .bt-card').length === 4, null, { timeout: 30_000 }); };
/** Elige con el teclado una carta que lleve operación y la pone con un clic, como un niño. La operación, abierta por la batalla. Si en la mano no hay ninguna, pone antes otra para que entre. → la carta */
async function ponCarta(page, f) {
  const sitio = await f.evaluate(() => window.__MR_BATTLE.renderer.fieldToScreen(3.5, 21)), marco = await page.locator('.royale__marco').boundingBox();
  const tecla = () => f.evaluate(() => {
    const c = window.__MR.content, B = window.__MR_BATTLE, yo = B.engine.state.players[B.mySeat ?? B.mySide ?? 0]; if (!B.online) yo.elixir = 10;
    const mano = [...document.querySelectorAll('.bt-hand .bt-card')].map((e, i) => ({ n: i + 1, d: c.cardsById[e.dataset.id] })), con = mano.filter(({ d }) => d?.mathGate), va = (con.length ? con : mano).find(({ d }) => d && d.cost <= yo.elixir);
    return va && { n: va.n, id: va.d.id, pregunta: con.length > 0 };
  });
  for (let i = 0; i < 6; i++) {
    const { n, id, pregunta: con } = await hasta(tecla, 'una carta que poner', 40_000);
    await page.keyboard.press(String(n)); await page.waitForTimeout(150); await page.mouse.click(marco.x + sitio.x, marco.y + sitio.y);
    if (con) { await quieta(f); return id; }
    await page.waitForTimeout(1500);
  }
  throw new Error('no entra ninguna carta con operación');
}

test('contra la máquina: cada clase de operación, con respuestas y con teclado, al preguntar y al fallar', LARGA, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const r = await entra(t, srv, await srv.registerUser({ username: 'AnaCampo' })); if (!r) return; const [page, f] = r;
  await batalla(f, 'battle', { modeId: 'classic', arenaId: 'reino_aprendices', difficulty: 'easy' });
  await ponCarta(page, f); assert.deepEqual(await mira(f), [], 'la de verdad'); await foto(page, 'maquina-de-verdad'); await cierraDeVerdad(f);
  await repasa(page, f, 'maquina', CASOS);
  assert.deepEqual(page.fallos, []);
});

test('la pista con puntos, en fácil: cabe entera con respuestas y con teclado; y un doble clic no cierra la explicación', { ...LARGA, timeout: 420_000 }, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const r = await entra(t, srv, await srv.registerUser({ username: 'IzarPista' })); if (!r) return; const [page, f] = r, mal = [];
  await batalla(f, 'battle', { modeId: 'classic', arenaId: 'reino_aprendices', difficulty: 'easy' });
  // de cada clase de operación con pista, la de más filas de puntos, la de más puntos por fila, la de más puntos, y la de enunciado y pista más largos
  const altas = await f.evaluate(() => ['mul_1_10', 'fractions_basic', 'sub_100', 'combined_basic', 'mental_calc', 'word_problems'].flatMap((opId) => {
    const m = window.__MR.math, v = new Map(); for (let i = 0; i < 3000; i++) { const q = m.generate({ context: 'deploy', opId, difficulty: 'easy', timeLimit: 600, ...(opId === 'mul_1_10' && { table: 1 + i % 10 }) }); if (!v.has(q.text)) v.set(q.text, [q, m.hint(q)]); }
    const l = [...v.values()].filter(([, h]) => h), con = l.filter(([, h]) => h.dots), mas = (x, n) => x.length && x.reduce((a, b) => (n(...b) > n(...a) ? b : a))[0];
    return [...new Set([mas(con, (_, h) => h.dots.rows * 100 + h.dots.cols), mas(con, (_, h) => h.dots.cols * 100 + h.dots.rows), mas(con, (_, h) => h.dots.rows * h.dots.cols), mas(l, (q, h) => q.text.length * 10 + h.text.length)])].filter(Boolean).map((q) => [opId, q.text]);
  }));
  assert.ok(altas.length >= 8, String(altas));
  await f.evaluate(() => { const m = window.__MR.math, g = m.generate; m.generate = (o) => { const [op, texto] = window.__quiere ?? []; for (let i = 0; i < 200_000; i++) { const q = window.__q = g({ ...o, ...(op === 'mul_1_10' && { table: Number(texto.split(' ')[0]) }) }); if (!op || q.text === texto) return q; } throw new Error(`no sale ${texto}`); }; window.__q = {}; });
  const sigue = () => f.evaluate(() => { const { state: s } = window.__MR_BATTLE.engine; s.timeLeft = 150; for (const x of s.entities) if (x.side === 0) x.hp = x.maxHp; });      // que no se acabe a medias
  for (const [width, height] of TAMANOS) {
    await page.setViewportSize({ width, height }); await page.waitForTimeout(200);
    for (const answerMode of ['choices', 'keypad']) for (const [opId, texto] of altas) {
      await f.evaluate((x) => { window.__quiere = x; }, [opId, texto]);
      await sigue(); await pregunta(f, { opId, answerMode, difficulty: 'easy' }); await f.locator('.mp-hint-btn').click(); await f.locator('.mp-hint').waitFor(); await quieta(f);
      const donde = `pista-${width}x${height}-${answerMode}-${opId}-${altas.findIndex((a) => a[1] === texto)}`, x = await mira(f); await foto(page, donde); if (x.length) mal.push([donde, x]); await cierra(f);
    }
    await sigue(); await f.evaluate(() => { window.__quiere = null; }); await pregunta(f, { opId: 'mul_1_10', answerMode: 'choices' });
    const b = await f.evaluate(() => { const r = [...document.querySelectorAll('.mp-choice')].filter((c) => c.textContent !== String(window.__q.answer)).at(-1).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }), m = await page.locator('.royale__marco').boundingBox();
    await page.mouse.dblclick(m.x + b[0], m.y + b[1]); await page.waitForTimeout(400); if (!await f.locator('.mp-overlay:not(.closing) .mp-wrong').count()) mal.push([`${width}x${height}`, 'el doble clic cierra la explicación']);
    await page.waitForTimeout(300); await f.locator('.mp-continue').click({ timeout: 3000 }); await f.waitForFunction(() => !document.querySelector('.mp-overlay'));
  }
  assert.deepEqual(mal, []); assert.deepEqual(page.fallos, []);
});

test('jefe (con su escudo de verdad y dos operaciones seguidas), supervivencia, competitivo y Touchdown: igual', LARGA, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const r = await entra(t, srv, await srv.registerUser({ username: 'LeoJefe' })); if (!r) return; const [page, f] = r, pocas = [['mul_1_10', 'keypad'], ['word_problems']];
  await batalla(f, 'battle', { modeId: 'boss', arenaId: 'reino_aprendices', difficulty: 'easy' });
  await repasa(page, f, 'jefe', pocas, { title: '¡Rompe el escudo!', questions: 2, minCorrect: 2, playAll: true });
  await page.setViewportSize({ width: 1366, height: 657 });
  await f.evaluate(() => { const { engine: e } = window.__MR_BATTLE, { state: s } = e, { boss: b } = s; for (let i = 0; i < 6000 && !s.ended && !s.bossCtl?.shield?.active; i++) { b.hp = Math.max(b.maxHp * 0.3, b.hp - b.maxHp * 0.002); for (const x of s.entities) if (x.side === 0) x.hp = x.maxHp; e.step(1 / 30); } });
  await f.locator('.bt-shield-btn').waitFor(); await f.evaluate(() => document.querySelector('.bt-shield-btn').click()); await quieta(f); assert.deepEqual(await mira(f), [], 'el escudo'); await foto(page, 'jefe-escudo'); await cierraDeVerdad(f);
  for (const modeId of ['survival', 'competitive']) { await f.evaluate(() => window.__MR.router.go('home')); await batalla(f, 'battle', { modeId, arenaId: 'reino_aprendices', difficulty: 'easy' }); await repasa(page, f, modeId, [['mul_1_10']]); }
  await f.evaluate(() => window.__MR.router.go('home')); await batalla(f, 'touchdownBattle', {}); await repasa(page, f, 'touchdown', [['mul_1_10']]);
  assert.deepEqual(page.fallos, []);
});

test('en línea, dos de la misma clase: la operación que abre una carta, y las demás', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), { students } = await newClass(srv, { people: 2 }), dos = [await entra(t, srv, students[0]), await entra(t, srv, students[1])]; if (dos.includes(null)) return;
  await Promise.all(dos.map(([, f]) => f.locator('button', { hasText: 'Buscar rival' }).first().click()));
  await Promise.all(dos.map(([, f]) => f.waitForFunction(() => window.__MR_BATTLE?.engine.state.tick > 30, null, { timeout: 60_000 })));
  const [page, f] = dos[0], carta = await ponCarta(page, f); assert.match(await f.locator('.mp-subtitle').innerText(), /el tiempo sigue/); assert.deepEqual(await mira(f), [], 'la de verdad'); await foto(page, 'linea-de-verdad');
  // con la operación abierta no se puede gastar la energía en otra carta: al acertar, sale la que esperaba, y con su potencia
  const caja = await f.locator('.bt-hand > *').last().boundingBox(), elegidas = () => f.locator('.bt-hand .selected').count(), enLaMano = () => f.evaluate((id) => { const B = window.__MR_BATTLE; return B.engine.state.players[B.mySide].hand.includes(id); }, carta);
  await page.mouse.click(caja.x + caja.width / 2, caja.y + caja.height / 2); await page.waitForTimeout(200); assert.equal(await elegidas(), 0, 'las cartas esperan'); assert.equal(await enLaMano(), true);
  await f.evaluate(() => { const m = window.__MR.math, s = m.submit; m.submit = (q, v, ...x) => s.call(m, q, q.answer, ...x); document.querySelector('.mp-choice').click(); m.submit = s; });
  await hasta(async () => !await enLaMano(), 'que salga la carta', 10_000);
  await f.waitForFunction(() => !document.querySelector('.mp-overlay')); await f.locator('.bt-hand > *').last().click(); assert.equal(await elegidas(), 1, 'y después, como siempre');
  await repasa(page, f, 'linea', [['mul_1_10'], ['word_problems', 'keypad']]);
  assert.deepEqual(dos.map(([p]) => p.fallos), [[], []]);
});

test('2 contra 2: con el compañero y los dos rivales en el marcador', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), { students } = await newClass(srv, { people: 4 }), todos = await Promise.all(students.map((x) => entra(t, srv, x))); if (todos.includes(null)) return;
  await Promise.all(todos.map(async ([, f]) => { await f.locator('.ol-mode-duo').click(); await f.locator('.duo-find').click(); }));
  await Promise.all(todos.map(([, f]) => f.waitForFunction(() => window.__MR_BATTLE?.duo && window.__MR_BATTLE.engine.state.tick > 30, null, { timeout: 90_000 })));
  const [page, f] = todos[0]; assert.equal(await f.locator('.bt-duo-mate').count(), 1); await repasa(page, f, 'duo', [['mul_1_10'], ['mul_1_10', 'keypad']]);
  assert.deepEqual(todos.map(([p]) => p.fallos), [[], [], [], []]);
});

test('en un móvil y en una tableta no cambia nada: con y sin la regla del portátil, cada pieza en el mismo sitio', LARGA, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const r = await entra(t, srv, await srv.registerUser({ username: 'EvaMovil' }), { width: 1180, height: 820, hasTouch: true, isMobile: true, serviceWorkers: 'block' }); if (!r) return; const [page, f] = r;
  await batalla(f, 'battle', { modeId: 'classic', arenaId: 'reino_aprendices', difficulty: 'easy' });
  const sitios = () => f.evaluate(() => [...document.querySelectorAll('.mp-overlay, .mp-overlay :not(.mp-timer-fill), #toast-layer')].map((e) => { const { x, y, width, height } = e.getBoundingClientRect(); return [e.className, x, y, width, height].join(' '); }));
  for (const [width, height] of [[390, 844], [844, 390], [932, 430], [768, 1024], [1024, 768], [1180, 820], [1280, 800], [1366, 1024]]) {
    await page.setViewportSize({ width, height }); await page.waitForTimeout(200); await pregunta(f, { opId: 'mul_1_10', answerMode: 'keypad' }); await foto(page, `tactil-${width}x${height}`);
    const con = await sitios(), quitadas = await f.evaluate(() => { let n = 0; for (const hoja of document.styleSheets) [...hoja.cssRules].forEach((x, i) => { if (x.media && /--bt-lado/.test(x.cssText)) { window.__regla = [hoja, i, x.cssText]; n++; } }); window.__regla[0].deleteRule(window.__regla[1]); return n; });
    assert.equal(quitadas, 1); assert.deepEqual(await sitios(), con, `${width}x${height}`);
    await f.evaluate(() => { const [hoja, i, texto] = window.__regla; hoja.insertRule(texto, i); }); await cierra(f);
  }
  assert.deepEqual(page.fallos, []);
});

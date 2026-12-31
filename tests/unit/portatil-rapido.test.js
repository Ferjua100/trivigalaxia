// Que vaya ligero en el portátil lento de un colegio (docs/CLIENT.md §14): lo que hace falta para arrancar se pide de una vez y se baja una sola, lo
// que no ha cambiado no se vuelve a guardar, las pantallas que se dejan se sueltan de la memoria, el primer clic no se atasca preparando el sonido y
// una clase entera puede crear su cuenta a la vez. Lo del navegador pide Playwright; sin él se salta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startTestServer } from '../helpers.js';
import { OPTS, abrir } from '../navegador-kit.js';
import { DEFAULT_RATE_LIMIT_RULES, loadConfig } from '../../server/config.js';
import { startupModules, withPreloads } from '../../server/lib/preloads.js';
import { VIEWS_VERSION } from '../../shared/version.js';

const KIT = fileURLToPath(new URL('../enlaces-kit.js', import.meta.url));
const SIZES = [[1366, 657], [1366, 600], [1280, 585]];
const listed = (html) => [...html.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map((m) => m[1]);
const FIRST = ['/js/app.js', ...['portada', 'juegos', 'inicio'].map((view) => `/js/views/${view}.js?v=${VIEWS_VERSION}`)];

test('la página trae la lista de todo lo que se importa al arrancar, con las mismas direcciones y sin repetir', async (t) => {
  // lo que de verdad se importa lo dice el enlazador de módulos del motor (tests/enlaces-kit.js), no el buscador de `import` del servidor
  const run = spawnSync(process.execPath, ['--experimental-vm-modules', '--no-warnings', KIT], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const { needs, lazy } = JSON.parse(run.stdout), want = new Set(FIRST);
  for (const address of want) {
    const path = address.split('?')[0];
    for (const dep of [...Object.keys(needs[path]), ...(FIRST.includes(address) ? lazy[path] : [])]) want.add(dep);
  }
  const list = startupModules(loadConfig());
  assert.deepEqual([...list].sort(), [...want].sort());
  assert.deepEqual(list.slice(0, 4), FIRST, 'primero, por donde se entra');
  assert.ok(list.length > 100);

  const srv = await startTestServer(); t.after(() => srv.close());
  const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0';
  const get = (path, agent = CHROME) => srv.client().get(path, { headers: { 'user-agent': agent } });
  const page = await get('/');
  assert.deepEqual(listed(page.text), list);
  assert.equal(page.headers.get('cache-control'), 'no-cache');
  assert.match(page.headers.get('content-security-policy'), /script-src 'self';/, 'sin abrir la mano: no hay nada escrito dentro de la página');
  for (const path of ['/index.html?precarga=1', '/unirse/ABCDE']) assert.equal((await get(path)).text, page.text, path);
  assert.deepEqual(listed((await get('/index.html')).text), ['/js/app.js'], 'al service worker de antes de la lista, sin ella: con la red lenta mezclaría dos versiones');
  for (const agent of ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15', 'Mozilla/5.0 (iPad; CPU OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0.0.0 Mobile/15E148 Safari/604.1']) {
    assert.deepEqual(listed((await get('/', agent)).text), ['/js/app.js'], 'a Safari tampoco: al publicar abriría con archivos de antes');
  }
  const again = await fetch(srv.url, { headers: { 'if-none-match': page.headers.get('etag'), 'cache-control': 'max-age=0', 'user-agent': CHROME } });
  assert.equal(again.status, 304, 'otro día, si no ha cambiado, no se vuelve a bajar');
  assert.equal(withPreloads('<title>x</title>', list), '<title>x</title>', 'una página sin su marca se queda como está');
});

test('una clase entera puede crear su cuenta a la vez: se mira el apodo de todos', async (t) => {
  const srv = await startTestServer({ rateLimits: true, config: { RATE_LIMIT_RULES: DEFAULT_RATE_LIMIT_RULES } }); t.after(() => srv.close());
  const ask = (name) => fetch(`${srv.url}/api/auth/available?username=${name}`).then((res) => res.status);
  const answers = [];
  for (let letters = 3; letters <= 11; letters++) answers.push(...await Promise.all(Array.from({ length: 28 }, (_, kid) => ask(`cometa${kid}veloz`.slice(0, letters)))));
  assert.equal(answers.filter((status) => status !== 200).length, 0, `de ${answers.length} consultas en un minuto`);
});

/** Un botón que se ve entero en la ventana, sin nada encima. */
const inView = (page, selector) => page.waitForFunction((s) => [...document.querySelectorAll(s)].some((el) => { const r = el.getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight && el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }), selector, { timeout: 15_000 });
const settled = (page) => page.waitForFunction(() => window.TG?.router.current && !window.TG.router.coming, null, { timeout: 30_000 });
const go = async (page, path) => { await page.evaluate((to) => { window.TG.router.navigate(to); }, path); await page.waitForFunction((to) => window.TG.router.current?.path === to, path, { timeout: 20_000 }); };

test('al abrir el juego nada se baja dos veces; otro día no se guarda lo que sigue igual; y sin conexión se abre', OPTS, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const asked = [];
  srv.server.prependListener('request', (req) => asked.push(req.url));
  const who = await srv.registerUser();
  srv.db.prepare("UPDATE users SET flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true')) WHERE id = ?").run(who.id);
  const page = await abrir(t, srv, who, '#/inicio'); if (!page) return;
  await page.waitForSelector('.inicio-nd', { timeout: 30_000 });          // la ventana del día, que sale sola
  await page.keyboard.press('Escape'); await page.waitForSelector('.modal-backdrop', { state: 'detached' });
  for (const [width, height] of SIZES) { await page.setViewportSize({ width, height }); await inView(page, '[data-focus-key="inicio-jugar"]'); }
  const js = asked.filter((url) => /\.js(\?|$)/.test(url) && url !== '/sw.js');
  assert.deepEqual(js.filter((url, k) => js.indexOf(url) !== k), []);
  for (const url of startupModules(loadConfig())) assert.ok(js.includes(url), `${url} no se ha pedido`);

  // la fecha de cada copia guardada dice si se ha vuelto a escribir
  const copies = () => page.evaluate(async () => { const out = {}; for (const name of await caches.keys()) for (const req of await (await caches.open(name)).keys()) out[new URL(req.url).pathname] = (await caches.match(req)).headers.get('date'); return out; });
  await page.waitForFunction(async () => navigator.serviceWorker.controller && await caches.match('/js/app.js') && await caches.match('/shared/version.js'), null, { timeout: 20_000, polling: 200 });
  await page.waitForTimeout(1500);
  const before = await copies();
  await page.evaluate(async () => { const [name] = await caches.keys(); await (await caches.open(name)).put('/js/ui/toast.js', new Response('// de antes', { headers: { etag: 'W/"otra"', date: 'antes' } })); });
  asked.length = 0;
  await page.reload(); await settled(page); await page.waitForTimeout(1500);
  const after = await copies();
  assert.ok(asked.includes('/js/ui/hud.js'), 'se sigue preguntando si hay algo nuevo');
  assert.deepEqual(Object.keys(before).filter((path) => path !== '/js/ui/toast.js' && before[path] !== after[path]), []);
  assert.equal(after['/js/ui/toast.js'] === 'antes', false, 'lo que ha cambiado sí se guarda');
  assert.deepEqual(page.fallos, []);

  await srv.close();
  await page.reload();
  await page.waitForFunction(() => /conexión|nave nodriza/i.test(document.querySelector('main')?.innerText ?? ''), null, { timeout: 40_000 });
});

test('las pantallas que se dejan no se quedan en la memoria', OPTS, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const page = await abrir(t, srv, await srv.registerUser(), '#/ajustes', { height: 657, serviceWorkers: 'block', reducedMotion: 'no-preference' }); if (!page) return;
  await settled(page);
  await page.evaluate(() => { window.left = []; });
  for (const path of ['/perfil', '/tienda', '/aventura', '/jugar', '/ayuda', '/perfil', '/tienda', '/ajustes']) {
    await page.evaluate(() => { window.left.push(new WeakRef(document.querySelector('main').firstElementChild)); });
    await go(page, path);
    await page.waitForTimeout(500);
  }
  await page.waitForTimeout(1500);
  const cdp = await page.context().newCDPSession(page);
  for (let n = 0; n < 4; n++) { await cdp.send('HeapProfiler.collectGarbage'); await page.waitForTimeout(150); }
  const alive = await page.evaluate(() => window.left.map((ref) => ref.deref()).filter((el) => el && !el.isConnected).map((el) => el.className));
  assert.ok(alive.length <= 1, `de 8 pantallas dejadas siguen en la memoria ${alive.length}: ${alive.join(' | ')}`);
  assert.deepEqual(page.fallos, []);
});

test('el primer clic no prepara el eco: llega un momento después, y es el mismo para los efectos y la música', OPTS, async (t) => {
  const srv = await startTestServer(); t.after(() => srv.close());
  const page = await abrir(t, srv, await srv.registerUser(), '#/ajustes', { height: 657, serviceWorkers: 'block' }); if (!page) return;
  await settled(page);
  await page.evaluate(() => {
    window.echoes = [];
    const make = BaseAudioContext.prototype.createConvolver;
    BaseAudioContext.prototype.createConvolver = function () { const node = make.call(this); window.echoes.push(node); return node; };
    window.addEventListener('pointerdown', () => { window.atClick = window.echoes.map((node) => !!node.buffer); }, { once: true });      // después de lo que hace el sonido (en la fase de captura)
  });
  await page.mouse.click(683, 5);
  assert.deepEqual(await page.evaluate(() => window.atClick), [false, false]);
  await page.waitForFunction(() => window.echoes.every((node) => node.buffer), null, { timeout: 10_000 });
  // … y al mezclar sin sonar (las pruebas de los sonidos) está desde el principio
  const mix = await page.evaluate(async () => { const { peak } = await window.TG.audio.renderOffline(1, () => { const { ctx, sfxReverb } = window.TG.audio.graph, o = ctx.createOscillator(); o.connect(sfxReverb); o.start(0); o.stop(0.05); }); return { peak, ready: window.echoes.slice(2).map((node) => !!node.buffer) }; });
  assert.deepEqual(mix.ready, [true, true]);
  assert.ok(mix.peak > 0.001, 'se oye el eco');
  assert.deepEqual(page.fallos, []);
});

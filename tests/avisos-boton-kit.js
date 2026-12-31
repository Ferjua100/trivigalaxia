// Para las pruebas en navegador de «Avisar» (docs/AVISOS.md §7): un servidor con partidas que salen con las preguntas que se pidan, y las respuestas de
// los avisos puestas a mano, con la forma del contrato, para probar también lo que casi nunca pasa.
import { fileURLToPath } from 'node:url';
import { startTestServer } from './helpers.js';

export const REAL = { packs: [], crosswords: false, config: { CONTENT_DIR: fileURLToPath(new URL('../content', import.meta.url)) } };
export const SCREENS = Object.freeze([[1366, 657], [1366, 600], [1280, 585], [390, 844], [820, 1180]]);
const FLAGS = JSON.stringify({ tutorialDone: true, onlineIntroSeen: true });

export async function servidor(t, options = REAL) {
  const srv = await startTestServer(options);
  t.after(() => srv.close());
  return srv;
}
export async function persona(srv, { teacher = false, grade = 3 } = {}) {
  const who = await srv.registerUser({ grade, teacher });
  srv.db.prepare('UPDATE users SET flags = ? WHERE id = ?').run(FLAGS, who.id);
  return who;
}
/** Una de cada tipo con ese contenido (y otra con dibujo), con la explicación más larga: es la que peor cabe. */
export function unaDeCada(srv, d = 2) {
  const all = srv.services.packs.list({ includeOff: true }).flatMap(({ id }) => srv.services.packs.get(id).questions.map((q) => ({ ...q, packId: id }))).filter((q) => q.d === d && !q.snd);
  const long = (list) => [...list].sort((a, b) => b.x.length - a.x.length)[0];
  return [...['multiple', 'truefalse', 'match', 'order', 'write', 'tap', 'clock', 'pay'].map((type) => long(all.filter((q) => q.t === type && !q.img))), long(all.filter((q) => q.t === 'multiple' && q.img))].filter(Boolean);
}

/** Lo que contesta «el servidor» de los avisos en esa página. `avisos` apunta lo mandado; cambiar `responde` cambia lo que contesta. */
export async function avisosDeMentira(page) {
  const estado = {
    avisos: [], profe: [], responde: () => ({ status: 200, body: { ok: true, already: false } }),
    item: (id) => ({ status: 200, body: { item: { id, state: 'original', version: 'v1', custom: false, editPath: null } } }),
  };
  const send = (route, { status, body, abort }) => (abort ? route.abort() : route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) }));
  await page.route('**/api/question-reports', (route) => { const sent = route.request().postDataJSON(); estado.avisos.push(sent); return send(route, estado.responde(sent)); });
  await page.route('**/api/teacher/questions/**', (route) => {
    const req = route.request(), url = decodeURIComponent(new URL(req.url()).pathname), [, id, what] = url.match(/questions\/([^/]+)(?:\/(\w+))?/), sent = req.method() === 'GET' ? null : req.postDataJSON();
    estado.profe.push([req.method(), id, what ?? null, sent]);
    return send(route, estado.item(id, what ?? null, sent));
  });
  return estado;
}
/** Empieza una partida, esté donde esté la página, con esas preguntas por delante. */
export async function empieza(srv, page, ids, body = {}) {
  const { questions } = srv.services, pick = questions.pickQuestions;
  questions.pickQuestions = (o) => { const id = ids.find((one) => !o.excludeIds?.includes(one)); return id ? [questions.getQuestion(id)] : pick(o); };
  await page.waitForFunction(() => document.querySelector('#app')?.children.length);
  await page.evaluate(async (game) => { const { startGame } = await import('/js/core/launch.js'); await startGame({ path: '/jugar', navigate: (to) => { location.hash = `#${to}`; } }, game); }, { mode: 'classic', packIds: ['mates'], difficulty: 2, ...body });
}
/** Contesta lo que haya en pantalla, casi siempre mal, y espera a la explicación. */
export async function contesta(page, type) {
  await page.waitForSelector('.gplay .qcard:not(.is-explained)', { timeout: 15_000 });
  await page.locator(['multiple', 'truefalse'].includes(type) ? '.answer:not(.is-disabled):visible' : '.fmt__check:visible').first().waitFor();
  await page.waitForTimeout(500);
  if (type === 'multiple') await page.locator('.answers .answer:visible').nth(1).click();
  else if (type === 'truefalse') await page.locator('.answer--true').click();
  else {
    if (type === 'write') await page.locator('.gplay input:visible').first().fill('7');
    if (type === 'clock') await page.locator('.clk__sign').last().click();
    if (type === 'pay') await page.locator('.pay-pile').first().click();
    if (type === 'tap') { await page.locator('.tmap[tabindex]').focus(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter'); }
    if (type === 'match' || type === 'order') for (let i = 0; i < 6; i += 1) { await page.keyboard.press(String(i + 1)); await page.keyboard.press('abcdef'[i]); }
    await page.waitForTimeout(200); await page.locator('.fmt__check').click({ timeout: 1500 }).catch(() => {});
  }
  await page.waitForSelector('.qcard.is-explained', { timeout: 70_000 });
  await page.waitForTimeout(700);
}
export const siguiente = (page) => page.locator('.gplay__bottom > .btn:visible').last().click();
/** Fuera los premios y las ventanas del final, que salen de una en una: hasta que pasan tres segundos sin ninguna. */
export async function despeja(page) {
  for (let n = 0, quiet = 0; n < 120 && quiet < 15; n += 1) {
    const some = page.locator('.rewards button, .modal .btn');
    if (await some.count()) { quiet = 0; await some.last().click({ timeout: 300 }).catch(() => {}); } else quiet += 1;
    await page.waitForTimeout(200);
  }
}

// Torneo de ajedrez · CREAR, LA TARJETA Y MIS CLASES en un navegador de verdad (docs/TORNEO-AJEDREZ.md §4.3, §13 y §16). Es lo de fuera de la partida:
// views/torneo-ajedrez/{crear,tarjeta,calendario}.js, el menú del Ajedrez y las dos pantallas de Mis clases.
// El servidor es el de siempre, con una clase de verdad; el torneo es de mentira: un cliente que apunta lo que se le manda (`ct_create`, `ct_open`,
// `ct_join`) y un /api/chess-tournaments que contesta lo que diga la prueba. Así no depende de por dónde vaya un torneo ni de sus pantallas.
// El reloj está parado en el jueves 14 de enero de 2027, a las 10:05: las fechas de «Así será» son las de las muestras aprobadas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startTestServer } from '../helpers.js';
import { newGroup, newStudent, newTeacher } from '../clases-kit.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
let chromium = null;
for (const dir of [process.env.PLAYWRIGHT_DIR && path.join(process.env.PLAYWRIGHT_DIR, '/'), ROOT]) try { chromium ??= dir && createRequire(dir)('playwright').chromium; } catch { /* no está aquí */ }
const OPTS = { skip: !chromium && 'sin Playwright', timeout: 120_000 };
const AHORA = '2027-01-14T10:05:00', GENTE = 8;

const CLIENTE = `const log = (window.__ct ??= []);
export const chessTournament = { on: () => () => {}, tour: null, you: null, connect: async () => {},
  create: async (d) => { log.push(['create', d]); if (window.__falla) throw Object.assign(new Error('no'), { code: window.__falla }); return { id: 7 }; },
  open: async (id) => { log.push(['open', id]); if (window.__noabre) throw Object.assign(new Error('no'), { code: window.__noabre }); return { tour: { code: 'ABCD' } }; },
  join: async (w) => { log.push(['join', w]); return { tour: { code: 'ABCD' } }; } };
chessTournament.client = chessTournament; export default chessTournament;`;
const DESTINO = "export default () => { const el = document.createElement('section'); el.className = 'view'; el.textContent = 'destino'; return el; };";

/** Una clase de ocho, su docente y el navegador. `rest`: lo que contesta /api/chess-tournaments (se puede cambiar entre páginas). */
async function aula(t) {
  const srv = await startTestServer(); t.after(() => srv.close());
  srv.setNow(AHORA);      // la tarjeta del torneo dice «hoy» con el reloj del servidor, no con el del portátil
  const teacher = await newTeacher(srv), group = await newGroup(teacher, { name: '3.º B', grade: 3 }), kids = [];
  for (let i = 0; i < GENTE; i++) kids.push(await newStudent(srv, group));
  const browser = await chromium.launch().catch(() => null);
  if (!browser) { t.skip('Playwright no tiene navegador'); return null; }
  t.after(() => browser.close());
  const card = { id: 7, kind: 'class', mode: 'days', title: '', group: { id: group.id, name: '3.º B' }, hostId: teacher.id, mine: false, joined: true, state: 'playing', open: false, code: null, days: [2, 4], perDay: 2, lesson: 45, minutes: 7, help: true,
    round: 2, rounds: 3, semis: true, stage: 'rounds', people: GENTE, saved: 1, cup: null, you: { half: 2, wins: 1, games: 2, gone: false } };
  const rest = { mine: { tournaments: [card], people: [] }, group: { running: [{ ...card, mine: true, you: null }], finished: [], people: [] },
    detail: { tournament: card, people: kids.slice(0, 3).map((k, i) => ({ id: k.id, username: k.username, name: ['Marea', 'Brisa', 'Quasar'][i] })), table: kids.slice(0, 3).map((k, i) => ({ id: k.id, half: 4 - i })),
      rounds: [{ round: 1, stage: 'rounds', games: [{ n: 1, cup: '', white: kids[0].id, black: kids[1].id, state: 'done', won: 'w' }], rest: kids[2].id, off: [] }] } };
  const llamadas = [], fallos = [];
  async function abre(who, ruta, { width = 1366, height = 657 } = {}) {
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    await context.addCookies([...who.client.cookies].map(([name, value]) => ({ name, value, url: srv.url })));
    const page = await context.newPage();
    page.on('pageerror', (e) => fallos.push(e.message));
    await page.clock.setFixedTime(new Date(AHORA));
    await page.route('**/api/chess-tournaments/**', (route) => {
      const url = new URL(route.request().url()), method = route.request().method();
      llamadas.push([method, url.pathname, route.request().postDataJSON?.() ?? null]);
      const body = method !== 'GET' ? { tournament: card, removed: true } : url.pathname.endsWith('/mine') ? rest.mine : url.pathname.includes('/group/') ? rest.group : rest.detail;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    });
    await page.route('**/js/online/chess-tournament-client.js*', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: CLIENTE }));
    await page.route(/\/js\/views\/torneo-ajedrez(-mandos|-pizarra)?\.js/, (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: DESTINO }));
    await page.goto(`${srv.url}/${ruta}`);
    return page;
  }
  return { srv, teacher, group, kids, kid: kids[0], card, rest, llamadas, fallos, abre };
}
/** Lo que se lee en «Así será». «Contando 5 para encender» se quita en los portátiles más bajos, para que quepa: se mira aparte. */
const asi = async (page) => (await page.locator('.ta-asi').innerText()).replace(/\s*\n+\s*/g, ' | ').replace(' | Contando 5 para encender', '');
/** ¿Cabe sin bajar? Se mide con las letras ya cargadas y el alto quieto: con la máquina cargada, medir antes daba fallos que no eran. */
const cabe = (page) => page.evaluate(async () => {
  await document.fonts.ready;
  let alto = -1;
  for (let i = 0; i < 20 && alto !== document.documentElement.scrollHeight; i++) { alto = document.documentElement.scrollHeight; await new Promise((ok) => { setTimeout(ok, 120); }); }
  return document.documentElement.scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth + 1;
});
const aviso = async (page) => { await page.waitForFunction(() => document.getElementById('toast-root')?.innerText.trim()); return page.locator('#toast-root').innerText(); };
const mandado = (page) => page.evaluate(() => window.__ct ?? []);

test('crear, el docente: todo viene elegido, «Así será» dice los días con su fecha y avisa si no cabe; sin bajar en los tres portátiles', OPTS, async (t) => {
  const a = await aula(t); if (!a) return;
  for (const [width, height] of [[1366, 657], [1366, 600], [1280, 585]]) {
    const page = await a.abre(a.teacher, '#/ajedrez/torneo/nuevo', { width, height }), donde = `${width}×${height}`;
    await page.waitForSelector('.ta-asi ol');
    assert.equal(await asi(page), 'Así será | Rondas 1 y 2 | jueves 14 | Ronda 3 y semifinales | jueves 21 | La Gran Final | jueves 28 | 3 días de clase | Unos 35 minutos cada día | Tu clase dura | 45 min | Nadie queda eliminado | Quien falte un día, sigue al otro', donde);
    if (height === 657) assert.equal(await page.locator('.ta-asi__dura small').innerText(), 'Contando 5 para encender');
    assert.equal(await page.evaluate(() => document.activeElement?.dataset.act), 'crear-torneo', 'el foco nace en «¡Crear torneo!»: si vale lo elegido, basta Intro');
    assert.ok(await cabe(page), `por jornadas, sin bajar, en ${donde}`);
    // una ronda al día: cinco días, y el mes cuando cambia
    await page.locator('.ta-pordia button', { hasText: '1 ronda' }).click();
    assert.match(await asi(page), /Ronda 1 \| jueves 14 \| Ronda 2 \| jueves 21 \| Ronda 3 \| jueves 28 \| Semifinales \| 4 de febrero \| La Gran Final \| 11 de febrero \| 5 días de clase \| Unos 19 minutos cada día/, donde);
    assert.ok(await cabe(page), `cinco días, sin bajar, en ${donde}`);
    // dos rondas de diez no caben en 45: se dice con la cuenta hecha, y se puede crear igual (decide el docente)
    await page.locator('.ta-pordia button', { hasText: '2 rondas' }).click();
    await page.locator('[aria-label="Minutos por persona"] button', { hasText: '10' }).click();
    assert.match(await asi(page), /Unos 47 minutos cada día \| Tu clase dura \| 45 min \| Con encender, 52 min: no cabe\./, donde);
    assert.ok(await cabe(page), `con el aviso, sin bajar, en ${donde}`);
    // la clase, más corta: se propone lo primero que quepa (30 minutos: una ronda de diez)
    for (let i = 0; i < 3; i++) await page.locator('.ta-asi__dura button').first().click();
    assert.match(await asi(page), /5 días de clase \| Unos 25 minutos cada día \| Tu clase dura \| 30 min/, donde);
    assert.equal(await page.locator('.ta-pordia button[aria-checked=true]').innerText(), '1 ronda al día');
    // sin días no se puede crear
    for (const b of await page.locator('.ta-dias button[aria-pressed=true]').all()) await b.click();
    assert.match(await asi(page), /Elige al menos un día\./);
    assert.equal(await page.locator('[data-act=crear-torneo]').isDisabled(), true);
    // hoy: la hora que viene elegida es la primera en la que cabe entero
    await page.locator('.cr-modos button', { hasText: 'Hoy' }).click();
    assert.match(await asi(page), /3 rondas \| 12 minutos cada una \| Semifinales \| cuatro personas \| La Gran Final \| por la Copa \| Unos 66 min \| Acaba antes de las 11:15/, donde);
    assert.ok(await cabe(page), `hoy, sin bajar, en ${donde}`);
    // con ocho se puede quitar una ronda (nadie con todo ganado se queda fuera): a las 11:00 son dos rondas
    await page.locator('[aria-label="A qué hora acabáis"] button', { hasText: '11:00' }).click();
    assert.match(await asi(page), /2 rondas \| 12 minutos cada una .* Unos 54 min \| Acaba antes de las 11:00/, donde);
    // y si no cabe ni así, no se crea: se ofrece empezar hoy y seguir otro día
    await page.locator('[aria-label="A qué hora acabáis"] button', { hasText: '10:45' }).click();
    assert.match(await asi(page), /Entero no cabe\. Pero podéis empezar hoy\. \| Hoy \| rondas 1 y 2, unos 27 min \| El jueves 21 \| ronda 3 y semifinales \| La Gran Final \| el jueves 28 \| Empezar hoy y seguir/, donde);
    assert.equal(await page.locator('[data-act=crear-torneo]').isDisabled(), true);
    assert.ok(await cabe(page), `lo que sí cabe, sin bajar, en ${donde}`);
    await page.locator('[data-act=empezar-hoy]').click();
    assert.match(await asi(page), /Rondas 1 y 2 \| jueves 14 .* 3 días de clase \| Unos 27 minutos cada día \| Tu clase dura \| 35 min/, donde);
    assert.equal(await page.locator('[data-act=crear-torneo]').isDisabled(), false);
    await page.context().close();
  }
  assert.deepEqual(a.fallos, []);
});

test('crear: lo que sale por el cable y adónde se va después', OPTS, async (t) => {
  const a = await aula(t); if (!a) return;
  // por jornadas y hoy es uno de los días: se crea, se abre y se va a la sala de espera del docente. Con Intro, sin tocar nada
  let page = await a.abre(a.teacher, '#/ajedrez/torneo/nuevo');
  await page.waitForSelector('.ta-asi ol');
  await page.keyboard.press('Enter');
  await page.waitForURL(/#\/ajedrez\/torneo\/ABCD\/mandos$/);
  assert.deepEqual(await mandado(page), [['create', { kind: 'class', mode: 'days', minutes: 7, help: true, groupId: a.group.id, days: [4], perDay: 2, lesson: 45 }], ['open', 7]]);
  // otro día: no se abre. A la pestaña «Torneos» de la clase, donde está su tarjeta, diciendo cuándo empieza
  page = await a.abre(a.teacher, '#/ajedrez/torneo/nuevo');
  await page.waitForSelector('.ta-asi ol');
  await page.locator('.ta-dias button[data-dia="4"]').click(); await page.locator('.ta-dias button[data-dia="2"]').click();
  await page.locator('[data-act=crear-torneo]').click();
  await page.waitForURL(new RegExp(`#/mis-clases/${a.group.id}\\?ver=torneos$`));
  assert.match(await aviso(page), /¡Torneo creado! Empieza el martes 19\./);
  assert.deepEqual((await mandado(page)).map(([what, d]) => [what, d.days]), [['create', [2]]]);
  await page.waitForSelector('.ta-prof .ta-tarjeta');
  // hoy, en clase: con la hora de acabar, y sin días ni lo que dura la clase
  page = await a.abre(a.teacher, '#/ajedrez/torneo/nuevo?cuando=hoy');
  await page.waitForSelector('.ta-asi ol');
  await page.locator('[data-act=crear-torneo]').click();
  await page.waitForURL(/ABCD\/mandos$/);
  assert.deepEqual((await mandado(page))[0], ['create', { kind: 'class', mode: 'today', minutes: 5, help: true, groupId: a.group.id, until: new Date('2027-01-14T11:15:00').getTime() }]);
  // «Con código»: sin clase
  page = await a.abre(a.teacher, '#/ajedrez/torneo/nuevo');
  await page.waitForSelector('.ta-asi ol');
  await page.locator('[aria-label="Quién juega"] button', { hasText: 'Con código' }).click();
  await page.locator('[data-act=crear-torneo]').click();
  await page.waitForURL(/ABCD\/mandos$/);
  assert.equal(Object.hasOwn((await mandado(page))[0][1], 'groupId'), false);
  // lo que dice el servidor se dice tal cual, y no se va a ningún sitio
  page = await a.abre(a.teacher, '#/ajedrez/torneo/nuevo');
  await page.waitForSelector('.ta-asi ol');
  await page.evaluate(() => { window.__falla = 'ct_two'; });
  await page.locator('[data-act=crear-torneo]').click();
  assert.match(await aviso(page), /Esta clase ya tiene dos torneos sin acabar\./);
  assert.match(page.url(), /torneo\/nuevo$/);
  // creado, pero no se puede abrir ahora: no se queda en crear (se crearía dos veces); va adonde está su tarjeta
  page = await a.abre(a.teacher, '#/ajedrez/torneo/nuevo');
  await page.waitForSelector('.ta-asi ol');
  await page.evaluate(() => { window.__noabre = 'ct_has_open'; });
  await page.locator('[data-act=crear-torneo]').click();
  await page.waitForURL(/#\/mis-clases\//);
  assert.match(await aviso(page), /Esta clase ya tiene un torneo abierto\./);
  // con amigos: quien lo crea juega, y va a la sala de todos
  page = await a.abre(a.kid, '#/ajedrez/torneo/nuevo');
  await page.waitForSelector('.ta-asi ol');
  assert.match(await asi(page), /5 rondas \| Unos 12 minutos cada una \| La Gran Final \| Quienes más puntos tengan \| Unos 78 min \| Todo seguido \| Es más de una hora seguida\. \| Más corto: 3 rondas/);
  await page.locator('[data-act=mas-corto]').click();
  assert.match(await asi(page), /3 rondas .* Unos 54 min \| Todo seguido \| Nadie queda eliminado \| Una sola Copa, para quien gana \| Con 8 o más, también hay semifinales/);
  await page.locator('[data-act=crear-torneo]').click();
  await page.waitForURL(/#\/ajedrez\/torneo\/ABCD$/);
  assert.deepEqual(await mandado(page), [['create', { kind: 'friends', mode: 'today', minutes: 5, help: true, rounds: 3 }], ['open', 7]]);
  assert.deepEqual(a.fallos, []);
});

test('crear, solo con el teclado: de grupo en grupo con el tabulador, flechas dentro, y el foco no se pierde', OPTS, async (t) => {
  const a = await aula(t); if (!a) return;
  const page = await a.abre(a.teacher, '#/ajedrez/torneo/nuevo');
  await page.waitForSelector('.ta-asi ol');
  await page.locator('.cla-cab button').first().focus();
  const paradas = [];
  for (let i = 0; i < 20 && paradas.at(-1) !== 'crear-torneo'; i++) { await page.keyboard.press('Tab'); paradas.push(await page.evaluate(() => { const el = document.activeElement; return el.dataset.act ?? el.dataset.dia ?? el.closest('[role=radiogroup], [role=group]')?.getAttribute('aria-label') ?? el.tagName; })); }
  assert.deepEqual(paradas, ['Cuándo se juega', 'Quién juega', '1', '2', '3', '4', '5', 'Cuántas rondas al día', 'Minutos por persona', 'Cómo se juega', 'Minutos que dura tu clase, de timbre a timbre', 'Minutos que dura tu clase, de timbre a timbre', 'crear-torneo']);
  await page.locator('.cr-modos button[aria-checked=true]').focus();
  await page.keyboard.press('ArrowRight');
  assert.match(await page.locator('.cr-modos button[aria-checked=true]').innerText(), /^Hoy/);
  assert.match(await page.evaluate(() => document.activeElement.innerText), /^Hoy/, 'el foco va con lo elegido');
  await page.keyboard.press('ArrowLeft');
  await page.locator('.ta-dias button[data-dia="2"]').focus(); await page.keyboard.press('Space');
  assert.equal(await page.locator('.ta-dias button[data-dia="2"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.dia), '2');
  assert.match(await asi(page), /Rondas 1 y 2 \| jueves 14 \| Ronda 3 y semifinales \| martes 19 \| La Gran Final \| jueves 21/);
  await page.locator('.ta-asi__dura button').last().focus(); await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
  assert.match(await page.locator('.ta-asi__dura output').innerText(), /55 min/);
  assert.ok(await page.evaluate(() => document.activeElement.closest('.ta-asi__dura') !== null), 'el foco sigue en el contador');
  await page.keyboard.press('Escape');
  await page.waitForURL(/#\/ajedrez$/);
  assert.deepEqual(a.fallos, []);
});

test('la tarjeta del torneo: en el menú del Ajedrez y en Mis clases, qué toca y cuándo, y lo suyo; nunca un cero', OPTS, async (t) => {
  const a = await aula(t); if (!a) return;
  // el menú: «Crear torneo» junto a «Crear partida», y la tarjeta arriba. Martes y jueves, van dos rondas: hoy toca lo siguiente
  let page = await a.abre(a.kid, '#/ajedrez');
  await page.waitForSelector('.ta-tarjeta');
  assert.equal(await page.locator('.cla-hero [data-act=torneo]').innerText(), 'Crear torneo');
  assert.match(await page.locator('.ta-tarjeta').innerText(), /^Torneo de 3\.º B\s+Ronda 3 y semifinales: hoy · Llevas 1 punto\s+Ver el torneo/);
  assert.ok(await page.evaluate(() => [...document.querySelectorAll('.cla-hero__b .btn')].every((b) => b.getBoundingClientRect().bottom <= innerHeight)), 'en el portátil, con la tarjeta, los cuatro botones siguen a la vista');
  await page.locator('[data-act=ver-torneo]').click();
  assert.match((await page.locator('.modal').innerText()).replace(/\s*\n+\s*/g, ' | '), /Ronda 3 y semifinales: hoy \| Llevas 1 punto \| Día 1 \| Ya se ha jugado \| Ronda 3 y semifinales \| jueves 14 \| Gran Final \| martes 19 \| En cada ronda juegas con alguien que va parecido\. Nadie queda eliminado\./);
  // abierto: se entra
  a.rest.mine = { tournaments: [{ ...a.card, open: true }], people: [] };
  page = await a.abre(a.kid, '#/ajedrez');
  await page.waitForSelector('.ta-tarjeta');
  assert.match(await page.locator('.ta-tarjeta').innerText(), /¡El torneo está abierto! · Llevas 1 punto\s+Entrar/);
  await page.locator('[data-act=entrar-torneo]').click();
  await page.waitForURL(/#\/ajedrez\/torneo\/ABCD$/);
  assert.deepEqual(await mandado(page), [['join', { id: 7 }]]);
  // sin puntos no se dice nada; desde que hay cuadro, partidas ganadas y no puntos (§6.5)
  a.rest.mine = { tournaments: [{ ...a.card, you: { half: 0, wins: 0, games: 2 } }], people: [] };
  page = await a.abre(a.kid, '#/mis-clases');
  await page.waitForSelector('.ta-tarjeta');
  assert.match(await page.locator('.ta-tarjeta p').innerText(), /^Ronda 3 y semifinales: hoy$/);
  assert.match(await page.locator('.mis-clases-see').innerText(), /y tus partidas de los torneos de clase\.$/, 'se dice al alumnado lo que ve su profe');
  a.rest.mine = { tournaments: [{ ...a.card, round: 4, you: { wins: 3, games: 4 } }], people: [] };
  page = await a.abre(a.kid, '#/mis-clases');
  await page.waitForSelector('.ta-tarjeta');
  assert.match(await page.locator('.ta-tarjeta p').innerText(), /^Gran Final: hoy · 3 partidas ganadas$/);
  // sin torneos, ni tarjeta ni sus piezas
  a.rest.mine = { tournaments: [], people: [] };
  page = await a.abre(a.kid, '#/ajedrez');
  await page.waitForSelector('.cla-hero [data-act=torneo]');
  await page.waitForTimeout(400);
  assert.equal(await page.locator('.ta-tarjeta').count(), 0);
  assert.equal(await page.evaluate(() => performance.getEntriesByType('resource').some((r) => /torneo-ajedrez\/(tarjeta|piezas)\.js/.test(r.name))), false, 'sin torneo no se cargan las piezas del torneo');
  assert.deepEqual(a.fallos, []);
});

test('Mis clases del docente, «Torneos»: su tarjeta, abrirlo, cambiar los días y los resultados; sin torneos, cómo crear uno', OPTS, async (t) => {
  const a = await aula(t); if (!a) return;
  let page = await a.abre(a.teacher, `#/mis-clases/${a.group.id}`);
  await page.waitForSelector('.tabs__tab');
  assert.equal(a.llamadas.some(([, where]) => where.includes('/group/')), false, 'no se pide hasta abrir la pestaña');
  await page.locator('.tabs__tab', { hasText: 'Torneos' }).click();
  await page.waitForSelector('.ta-prof .ta-tarjeta');
  assert.match(page.url(), /\?ver=torneos$/);
  const todo = (await page.locator('.ta-prof').innerText()).replace(/\s*\n+\s*/g, ' | ');
  assert.match(todo, /^Torneo de 3\.º B \| Tocan la ronda 3 y las semifinales: hoy · 7 minutos por persona \| Abrir el torneo/);
  assert.match(todo, /Hay una partida a medias\. La siguen al empezar: 6 minutos como mucho\./);
  assert.match(todo, /Solo te preguntaremos si falta alguien de las semifinales o de la final\./);
  // cambiar los días: avisa si no cabe, y manda solo lo que se puede cambiar
  await page.locator('[data-act=cambiar-dias]').click();
  await page.locator('.ta-cambia [data-dia="5"]').click(); await page.locator('.ta-cambia [data-minutes="10"]').click();
  assert.equal(await page.locator('.ta-cambia__mal').innerText(), 'Con encender, 52 min: no cabe.');
  await page.locator('.ta-cambia [data-minutes="5"]').click();
  assert.equal(await page.locator('.ta-cambia__mal').isHidden(), true);
  await page.locator('.modal .btn', { hasText: 'Guardar' }).click();
  await page.waitForSelector('.ta-cambia', { state: 'detached' });
  assert.deepEqual(a.llamadas.find(([method]) => method === 'PATCH'), ['PATCH', '/api/chess-tournaments/7', { days: [2, 4, 5], perDay: 2, lesson: 45, minutes: 5 }]);
  // los resultados: puntos y rondas, con el nombre que el docente les ha puesto
  // … y también si antes se han abierto los mandos en esta pestaña: su hoja se queda cargada, y no puede descolocar la ventana
  await page.evaluate(() => new Promise((done) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.onload = done; l.href = '/css/views/torneo-ajedrez-mandos.css'; document.head.append(l); }));
  await page.locator('[data-act=resultados]').click();
  await page.waitForSelector('.ta-resumen section');
  const caja = await page.locator('.modal').boundingBox();
  assert.ok(caja.x >= 0 && Math.abs(caja.x * 2 + caja.width - 1366) < 4, `la ventana, centrada: ${JSON.stringify(caja)}`);
  assert.match((await page.locator('.ta-resumen').innerText()).replace(/\s*\n+\s*/g, ' | '), /^Puntos \| Marea \| 2 puntos \| Brisa \| 1½ puntos \| Quasar \| 1 punto \| Ronda 1 \| Marea y Brisa \| gana Marea \| Quasar \| descansa: 1 punto/);
  await page.keyboard.press('Escape'); await page.waitForSelector('.ta-resumen', { state: 'detached' });
  await page.locator('[data-act=abrir-torneo]').click();
  await page.waitForURL(/#\/ajedrez\/torneo\/ABCD\/mandos$/);
  assert.deepEqual(await mandado(page), [['open', 7]]);
  // sin torneos: qué es, y «Crear torneo» lleva a crear con esta clase ya elegida
  a.rest.group = { running: [], finished: [], people: [] };
  page = await a.abre(a.teacher, `#/mis-clases/${a.group.id}?ver=torneos`);
  await page.waitForSelector('.ta-prof__vacio');
  const boton = page.locator('[data-act=crear-torneo]'), icono = await boton.locator('svg').first().boundingBox(), sitio = await boton.boundingBox();
  assert.ok(icono.width < 60, `el dibujo del botón no crece como la copa: ${icono.width}`);
  assert.ok(sitio.y + sitio.height <= 657, 'y el botón se ve sin bajar');
  await page.locator('[data-act=crear-torneo]').click();
  await page.waitForURL(new RegExp(`#/ajedrez/torneo/nuevo\\?clase=${a.group.id}$`));
  await page.waitForSelector('.ta-asi ol');
  assert.equal(await page.locator('[aria-label="Quién juega"] button[aria-checked=true] b').innerText(), '3.º B');
  assert.deepEqual(a.fallos, []);
});

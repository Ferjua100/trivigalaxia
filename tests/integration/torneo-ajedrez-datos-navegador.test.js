// Torneo de ajedrez · «Mi vitrina» en un navegador de verdad (docs/TORNEO-AJEDREZ.md §12 y §13): la Copa de Ajedrez entre las demás copas, las medallas
// debajo, y lo que ve otra persona. En los portátiles del aula y en un móvil. CAPTURAS=/carpeta deja una foto de cada tamaño.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createPrizes } from '../../server/realtime/tournament-chess-lib/prizes.js';
import { startTestServer } from '../helpers.js';
import { newGroup, newStudent, newTeacher } from '../clases-kit.js';
import { abrir, OPTS } from '../navegador-kit.js';
import { classOf8, writer } from '../torneo-ajedrez-datos-kit.js';

const SIZES = [[1366, 657], [1366, 600], [1280, 585], [390, 760]];
const shot = async (page, name) => { if (process.env.CAPTURAS) await page.locator('#vitrina').screenshot({ path: path.join(process.env.CAPTURAS, `${name}.png`) }); };

async function setup(t) {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const teacher = await newTeacher(srv), group = await newGroup(teacher, { name: '3.º B' }), kids = [];
  for (let i = 0; i < 8; i++) kids.push(await newStudent(srv, group));
  const people = kids.map((kid) => ({ id: kid.user.id })), prizes = createPrizes({ ctx: srv.ctx }), w = () => writer(srv.ctx.db, srv.ctx.now() - 3_600_000), [a, , c, , e] = people;
  const play = (podium) => prizes.pay(classOf8(w(), people, { host: teacher.user.id, group: group.id, title: 'Torneo de invierno' }).id, podium);
  // Carla (c): una copa del torneo del Trivial, y luego plata, bronce y la Copa de Ajedrez
  const { tournamentRecords } = srv.services, now = srv.ctx.now();
  const { id } = tournamentRecords.open({ kind: 'class', title: '3.º B', hostId: teacher.user.id, packs: ['alfa'], difficulty: 2, pace: 'normal', lights: 90, shape: 'gato', stage: 2, colors: ['#17CFC0', '#FFD34D'], startedAt: now - 900_000, finishedAt: now }, 8);
  tournamentRecords.add(id, c.id, { cup: 'luna', mention: { id: 'racha', arg: null }, seal: false, star: -1, duels: 5, lights: 20, paid: 1 });
  srv.advanceDays(1); play({ champion: a.id, silver: c.id, bronze: [e.id] });
  srv.advanceDays(1); play({ champion: a.id, silver: e.id, bronze: [c.id] });
  srv.advanceDays(1); play();
  return { srv, kids };
}

test('mi vitrina: la Copa de Ajedrez en la balda, con mi clase y el mes, y las medallas debajo; cabe en los portátiles del aula y en el móvil', OPTS, async (t) => {
  const { srv, kids: [, , carla] } = await setup(t);
  for (const [width, height] of SIZES) {
    const page = await abrir(t, srv, carla, '#/perfil?ver=vitrina', { width, height }); if (!page) return;
    await page.waitForSelector('#vitrina .perfil-vit__medallas li', { timeout: 20_000 });
    await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(250);      // con la letra del juego ya puesta, que es más ancha que la de reserva
    const seen = await page.evaluate(() => {
      const box = document.querySelector('#vitrina'), texts = (sel) => [...box.querySelectorAll(sel)].map((el) => [...el.querySelectorAll('b, small')].map((x) => x.textContent));
      const cut = [...box.querySelectorAll('.perfil-vit__copa :is(b, small), .perfil-vit__medalla :is(b, small)')].filter((el) => { const text = document.createRange(); text.selectNodeContents(el); return text.getBoundingClientRect().width > el.getBoundingClientRect().width + 0.05; }).map((el) => el.textContent);
      const art = [...box.querySelectorAll('.perfil-vit__copa svg.tor-copa, .perfil-vit__metal > svg')].map((svg) => { const r = svg.getBoundingClientRect(); return [svg.getAttribute('class'), Math.round(r.width), Math.round(r.height)]; }).filter(([, w, h]) => w < 40 || h < 40);
      return { cups: texts('.perfil-vit__copa'), medals: texts('.perfil-vit__medalla'), h3: [...box.querySelectorAll('h3')].map((el) => el.textContent), cut, art, wide: document.documentElement.scrollWidth > innerWidth + 1 };
    });
    assert.deepEqual(seen.cups.map(([name, where]) => [name, where]), [['Copa de Ajedrez', '3.º B'], ['Copa Luna', '3.º B']], `${width}×${height}: lo último, primero`);
    assert.match(seen.cups[0][2], /^[a-z]+( de \d{4})?$/, 'de la de ajedrez, el mes');
    assert.deepEqual(seen.medals.map(([name, where]) => [name, where]), [['Medalla de bronce', '3.º B'], ['Medalla de plata', '3.º B']]);
    assert.deepEqual([seen.h3[0], seen.cut, seen.art, seen.wide], ['Mis medallas de ajedrez', [], [], false], `${width}×${height}: nada cortado, nada diminuto, sin barra de lado`);
    assert.doesNotMatch(JSON.stringify(seen), /ganador|segund|tercer|puesto|trofeo/i, 'una medalla no se llama ganar, ni dice un puesto');
    await shot(page, `vitrina-mia-${width}x${height}`);
    assert.deepEqual(page.fallos, []);
    await page.context().browser().close();
  }
});

test('la vitrina de otra persona: su Copa de Ajedrez y el mes, y ni la clase ni las medallas; con letra grande y alto contraste, también', OPTS, async (t) => {
  const { srv, kids: [, , carla, , eva, , gala] } = await setup(t);      // Gala solo tiene una medalla de bronce
  const page = await abrir(t, srv, eva, `#/perfil/${encodeURIComponent(carla.user.username)}`, { width: 1366, height: 657 }); if (!page) return;
  await page.waitForSelector('#vitrina .perfil-vit__copa', { timeout: 20_000 });
  const read = () => page.evaluate(() => ({ cups: [...document.querySelectorAll('#vitrina .perfil-vit__copa')].map((li) => [...li.querySelectorAll('b, small')].map((x) => x.textContent)), medals: document.querySelectorAll('#vitrina .perfil-vit__medalla').length, text: document.querySelector('#vitrina').textContent }));
  const seen = await read();
  assert.deepEqual([seen.cups.map(([name]) => name), seen.cups.map((lines) => lines.length), seen.medals], [['Copa de Ajedrez', 'Copa Luna'], [2, 2], 0]);
  assert.doesNotMatch(seen.text, /3\.º B|invierno|Medalla/);
  await shot(page, 'vitrina-de-otra');
  await page.evaluate(() => document.documentElement.classList.add('large-text', 'high-contrast'));
  await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('#vitrina .perfil-vit__copa :is(b, small)')].filter((el) => el.scrollWidth > el.clientWidth + 1).length), 0);
  await shot(page, 'vitrina-de-otra-letra-grande');
  // quien solo tiene medallas no enseña vitrina a los demás
  await page.evaluate((name) => { location.hash = `#/perfil/${encodeURIComponent(name)}`; }, gala.user.username);
  await page.waitForFunction((name) => document.querySelector('#view')?.textContent.includes(name) && !document.querySelector('#view').textContent.includes('Copa de Ajedrez'), gala.user.username, { timeout: 15_000 });
  await page.waitForTimeout(400);
  assert.equal(await page.locator('#vitrina').count(), 0);
  assert.deepEqual(page.fallos, []);
});

test('quien solo tiene medallas las ve sin balda; y quien no tiene nada de ajedrez no carga ni su dibujo ni su hoja', OPTS, async (t) => {
  const { srv, kids: [, , , , eva, , , hugo] } = await setup(t), chess = /copa-ajedrez|perfil-vitrina-ajedrez/;
  const open = async (who) => {
    const page = await abrir(t, srv, who, '#/ayuda', { width: 1366, height: 657 }); if (!page) return null;
    page.asked = []; page.on('request', (req) => page.asked.push(new URL(req.url()).pathname));
    await page.evaluate(() => { location.hash = '#/perfil?ver=vitrina'; });
    return page;
  };
  const none = await open(hugo); if (!none) return;
  await none.waitForSelector('#vitrina .perfil-vit__vacia', { timeout: 20_000 });
  assert.match(await none.locator('#vitrina .perfil-vit__vacia h3').innerText(), /copas, tus medallas y tus estampas/);
  assert.deepEqual([none.asked.filter((path) => chess.test(path)), none.fallos], [[], []]);
  const medals = await open(eva);
  await medals.waitForSelector('#vitrina .perfil-vit__medalla', { timeout: 20_000 });
  assert.deepEqual(await medals.evaluate(() => [document.querySelectorAll('#vitrina .perfil-vit__copa').length, [...document.querySelectorAll('#vitrina .perfil-vit__medalla b')].map((b) => b.textContent)]),
    [0, ['Medalla de bronce', 'Medalla de plata', 'Medalla de bronce']]);
  assert.equal(medals.asked.filter((path) => chess.test(path)).length, 2, 'el dibujo y la hoja, cuando hacen falta');
  assert.deepEqual(medals.fallos, []);
});

// Lo que salió al usar los deberes en pantalla junto a todo lo demás del juego, antes de publicarlos. Cada prueba lleva un fallo, para que no vuelva.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { TABLES_CLIENT } from '../../shared/clasicos/version.js';
import { answerText, rightAnswer } from '../../shared/formats.js';
import { openWs, startTestServer } from '../helpers.js';
import { dayIn, newClass, putAssignment, putWork } from '../deberes-kit.js';
import { play } from '../deberes-jugar.js';
import { OPTS, abrir } from '../navegador-kit.js';

const CONTENT_DIR = fileURLToPath(new URL('../../content', import.meta.url)), REAL = { packs: [], crosswords: false, config: { CONTENT_DIR } };
const FLAGS = JSON.stringify({ tutorialDone: true, onlineIntroSeen: true, classicsCardsSeen: true, chessIntroSeen: true }), MOVIL = { width: 360, height: 640, hasTouch: true, isMobile: true };
const SIZES = [[360, 640], [820, 1180], [1366, 768]];
const ok = (res, status = 200) => { assert.equal(res.status, status, JSON.stringify(res.body)); return res.body; };
const go = (page, hash) => page.evaluate((to) => { location.hash = to; }, hash);
const large = (page, on) => page.evaluate(async (value) => { (await import('/js/core/settings.js')).settings.set('largeText', value); }, on);
const rect = (page, selector) => page.locator(selector).first().evaluate((e) => { const { top, bottom, left, right } = e.getBoundingClientRect(); return { top, bottom, left, right }; });

async function setup(t, { people = 2, grade = 3, ...options } = {}) {
  const srv = await startTestServer({ crosswords: true, ...options });
  t.after(() => srv.close());
  const klass = await newClass(srv, { people, grade });
  srv.db.prepare('UPDATE users SET flags = ?').run(FLAGS);
  return { srv, klass, client: klass.teacher.client, g: klass.group.id, ana: klass.students[0], leo: klass.students[1] };
}
const wired = async (t, srv, who) => { const ws = await openWs(srv.wsUrl, { client: who.client, query: { board: '1', mesas: String(TABLES_CLIENT), torneo: '1', formats: '3', sounds: '1' } }); t.after(() => ws.close()); await ws.waitFor('hello'); return ws; };
const until = async (done) => { for (let n = 0; n < 80 && !done(); n++) await new Promise((r) => setTimeout(r, 50)); assert.ok(done()); };
/** `leo` abre una sala de ajedrez. */
async function newRoom(srv, ws, leo) {
  ws.send({ t: 'tb_create', rid: 'arreglo-01', game: 'chess', config: { time: 'none' } });
  await until(() => srv.services.tableRooms.seats.get(`u${leo.id}`));
  return srv.services.tableRooms.seats.get(`u${leo.id}`).room;
}

test('«Una a una» de Reloj y de Dinero: la buena que ve el docente es la de verdad, también en «Verla como la verán», y Escape la cierra', OPTS, async (t) => {
  const { srv, klass, g } = await setup(t, REAL), page = await abrir(t, srv, klass.teacher, `#/mis-clases/${g}/deberes/nuevo`);
  if (!page) return;
  for (const [packId, type] of [['relojes', 'clock'], ['dinero', 'pay']]) {
    const seen = await page.evaluate(async ([group, pack, kind]) => {
      const { playable, rightText } = await import('/js/views/paquetes/jugable.js'), out = [];
      for (let next = 0; next !== null;) {
        const { questions, next: more } = await (await fetch(`/api/assignments/questions?groupId=${group}&packIds=${pack}&after=${next}`)).json();
        next = more;
        for (const q of questions.filter((one) => one.t === kind)) { const view = playable(q); out.push([q.id, rightText(q), view.judge(kind === 'clock' ? view.correct[0] : view.correct).ok, view.judge(null).ok]); }
      }
      return out;
    }, [g, packId, type]);
    assert.ok(seen.length > 50 && new Set(seen.map(([, text]) => text)).size > 10, `${packId}: ${seen.length} preguntas`);
    for (const [id, text, good, none] of seen) {
      const real = srv.services.questions.getQuestion(id);
      assert.deepEqual([text, good, none], [answerText(real, rightAnswer(real)), true, false], id);
    }
  }
  await page.evaluate(async (group) => {
    let q = null;
    for (let next = 0; !q;) { const found = await (await fetch(`/api/assignments/questions?groupId=${group}&packIds=relojes&after=${next}`)).json(); next = found.next; q = found.questions.find(({ t: kind }) => kind === 'clock'); }
    const { openTry } = await import('/js/views/mis-clases/mandar/ver.js');
    const off = () => () => {};
    openTry({ sfx: { play() {} }, tts: { speak() {}, cancel() {} }, signal: new AbortController().signal, timeout: setTimeout, onCleanup: off, on: off, keys: off }, q);
  }, g);
  await page.locator('[role=dialog] .fmt__check').waitFor();
  await page.locator('[role=dialog] .fmt button:not(.fmt__check):not([disabled])').last().click();
  await page.locator('[role=dialog] .fmt__check:not([aria-disabled=true])').click();
  await page.waitForTimeout(400);
  assert.ok(await page.evaluate(() => Boolean(document.activeElement?.closest('[role=dialog]'))), 'el teclado sigue dentro de la ventana');
  await page.keyboard.press('Escape');
  await page.locator('[role=dialog]').waitFor({ state: 'detached' });
  assert.deepEqual(page.fallos, []);
});

test('«Otra vez» con cosas apagadas: cada parada dice qué le pasa, no se manda, y al quitarlas sí', OPTS, async (t) => {
  const { srv, klass, client, g } = await setup(t), stop = (packId, more = {}) => ({ kind: 'questions', packIds: [packId], count: 5, ...more });
  const recipe = { groupIds: [g], due: { day: dayIn(srv, 5) }, tasks: [stop('alfa'), stop('beta', { difficulty: [4] }), { kind: 'crossword', secret: 'SOL', map: 'barrio', clues: 'auto', seed: 1 }, stop('beta')] };
  const [sent] = ok(await client.post('/api/assignments', { recipe, requestId: 'arreglo-otra-vez' }), 201).assignments;
  ok(await client.patch('/api/teacher/control', { packs: { alfa: false }, modes: { crosswords: false }, difficulties: { 4: false } }));
  const page = await abrir(t, srv, klass.teacher, `#/mis-clases/${g}/deberes/nuevo?otra=${sent.id}`, MOVIL);
  if (!page) return;
  const troubles = page.locator('[data-aviso=apagado]'), button = page.locator('.mnd-manda .btn, .mnd-pie .btn--lg').first();
  await troubles.first().waitFor();
  assert.deepEqual((await troubles.allInnerTexts()).map((text) => text.split('\n')[0]), ['Asignatura alfa está apagado en el Panel.', '«Experto» está apagada en el Panel.', 'Los crucigramas están apagados en el Panel.']);
  assert.ok((await button.innerText()).includes('Hay algo que ahora no se puede mandar'));
  assert.equal(await button.isDisabled() || await button.getAttribute('aria-disabled') === 'true', true);
  for (let left = 3; left; left -= 1) { assert.equal(await troubles.count(), left); await page.locator('[data-act=quitar-apagado]').first().click(); await page.waitForTimeout(300); }
  assert.equal(await troubles.count(), 0);
  await page.waitForFunction(() => /Para /.test(document.querySelector('.mnd-manda .btn, .mnd-pie .btn--lg')?.innerText ?? ''));
  await button.click();
  await until(() => srv.db.prepare('SELECT COUNT(*) FROM assignments').pluck().get() === 2);
  assert.deepEqual(page.fallos, []);
});

test('si se apaga mientras el docente lo prepara, el motivo sale en pantalla', OPTS, async (t) => {
  const { srv, klass, client, g } = await setup(t), page = await abrir(t, srv, klass.teacher, `#/mis-clases/${g}/deberes/nuevo?tema=alfa`);
  if (!page) return;
  await page.locator('button', { hasText: 'Asignatura alfa' }).first().click();
  await page.waitForFunction(() => /Para /.test(document.querySelector('.mnd-manda .btn, .mnd-pie .btn--lg')?.innerText ?? ''));
  await page.waitForTimeout(900);
  ok(await client.patch('/api/teacher/control', { packs: { alfa: false } }));
  await page.locator('.mnd-manda .btn, .mnd-pie .btn--lg').first().click();
  await page.locator('[data-aviso=apagado]').waitFor();
  assert.match(await page.locator('body').innerText(), /apagado en el Panel/);
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM assignments').pluck().get(), 0);
  assert.deepEqual(page.fallos, []);
});

test('la lista de la clase, con deberes de antes: ni «undefined» ni nada que se salga', OPTS, async (t) => {
  const { srv, klass, g } = await setup(t);
  srv.services.homework.create(klass.teacher.id, { groupIds: [g], title: 'De antes', packIds: ['alfa'], difficulty: 2, questionIds: [1, 2, 3, 4, 5].map((n) => `alfa-2-00${n}`), dueDay: dayIn(srv, 2) });
  const page = await abrir(t, srv, klass.teacher, `#/mis-clases/${g}`);
  if (!page) return;
  await page.getByText('De antes').first().waitFor();
  const text = await page.locator('main, #view').first().innerText();
  assert.doesNotMatch(text, /undefined|NaN/);
  assert.match(text, /0 de 2/);
  assert.deepEqual(page.fallos, []);
});

test('con una partida a medias, «Seguir» se ve nada más llegar a la agenda en un móvil bajo, también con letra grande', OPTS, async (t) => {
  const { srv, klass, ana, leo } = await setup(t), homework = putAssignment(srv, klass, { title: 'Repaso de sumas y restas' });
  putWork(srv, homework, 'questions', ana, { answered: 2 });
  const [a, l] = [await wired(t, srv, ana), await wired(t, srv, leo)], room = await newRoom(srv, l, leo);
  a.send({ t: 'tb_join', rid: 'arreglo-02', code: room.code });
  await until(() => srv.services.tableRooms.seats.get(`u${ana.id}`));
  l.send({ t: 'tb_start', rid: 'arreglo-03' });
  await until(() => room.phase === 'playing');
  a.close();
  const page = await abrir(t, srv, ana, '#/deberes', MOVIL);
  if (!page) return;
  for (const big of [false, true]) {
    await large(page, big);
    await page.locator('.dbr-hoy .btn').waitFor();
    await page.locator('.onglobal-mesa').waitFor();
    await page.waitForTimeout(500);
    const [button, band] = [await rect(page, '.dbr-hoy .btn'), await rect(page, '.onglobal-mesa')];
    assert.ok(button.bottom <= band.top, `letra grande ${big}: ${JSON.stringify([button, band])}`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360);
  }
  // Y en el camino, los dos «volver» no se llaman igual
  await go(page, `#/deberes/${homework.id}`);
  await page.locator('.dbr-pie .btn').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Volver a la partida', exact: true }).count(), 1);
  assert.equal(await page.getByRole('button', { name: 'Volver a tus deberes', exact: true }).count(), 1);
  assert.deepEqual(page.fallos, []);
});

test('invitar dos veces a la misma mesa deja una sola invitación, la buena', OPTS, async (t) => {
  const { srv, ana, leo } = await setup(t);
  srv.db.prepare("INSERT INTO friends (user_a, user_b, requested_by, status, created_at, accepted_at) VALUES (?, ?, ?, 'accepted', 1, 1)").run(Math.min(ana.id, leo.id), Math.max(ana.id, leo.id), leo.id);
  const page = await abrir(t, srv, ana, '#/perfil');
  if (!page) return;
  await page.waitForTimeout(1500);
  const l = await wired(t, srv, leo), room = await newRoom(srv, l, leo), cards = page.locator('.onglobal-invite[role=alertdialog]');
  let n = 0;
  const invite = async () => { n += 1; l.send({ t: 'tb_invite', rid: `arreglo-1${n}`, userId: ana.id }); await page.waitForTimeout(700); };
  // Con la primera a la vista, la segunda la cambia: y con «Ahora no» no vuelve ninguna
  await invite();
  await cards.waitFor();
  await invite();
  await cards.locator('[data-act=ahora-no]').click();
  await page.waitForTimeout(2500);
  assert.equal(await cards.count(), 0, 'no sale otra de la misma mesa');
  // Mientras esperan turno (en una parada, o con otra invitación delante), igual: solo queda la última
  await page.evaluate(() => { const other = document.createElement('i'); other.className = 'onglobal-invite'; other.id = 'otra'; document.body.append(other); });
  await invite(); await invite();
  assert.equal(await cards.count(), 0);
  await page.evaluate(() => document.getElementById('otra').remove());
  await cards.locator('[data-act=unirme]').click({ timeout: 8000 });
  await page.waitForFunction((code) => location.hash.includes(code), room.code);
  assert.equal(await page.locator('.toast', { hasText: 'ya no vale' }).count(), 0);
  assert.deepEqual(page.fallos, []);
});

test('en la pizarra, las cuentas con palabras se leen enteras, también con la letra grande', OPTS, async (t) => {
  const { srv, klass } = await setup(t, { people: 6 }), page = await abrir(t, srv, klass.teacher, '#/inicio', { width: 360, height: 640 });
  if (!page) return;
  const homework = putAssignment(srv, klass, { tasks: [{ kind: 'calc', ops: ['resta'], tables: [], count: 5 }] }), task = homework.tasks.calc;
  const content = JSON.parse(srv.db.prepare('SELECT content FROM assignment_tasks WHERE id = ?').pluck().get(task.id));
  for (const [i, text] of ['La mitad de 62', 'El doble de 15', '2.345 + 1.387 + 218'].entries()) content.ops[i].text = text;
  srv.db.prepare('UPDATE assignment_tasks SET content = ? WHERE id = ?').run(JSON.stringify(content), task.id);
  for (const who of klass.students) putWork(srv, homework, 'calc', who, { right: 0 });
  await go(page, `#/pizarra/deberes/${homework.id}`);
  await page.locator('.dbz__papel').waitFor();
  const outside = () => page.evaluate(() => [...document.querySelectorAll('.es-cuenta p, .dbz__op')].map((line) => {
    const range = document.createRange(), paper = line.parentElement.getBoundingClientRect(); range.selectNodeContents(line);
    const { left, right } = range.getBoundingClientRect();
    return [line.innerText, left >= paper.left - 1 && right <= paper.right + 1 && left >= 0 && right <= innerWidth + 1, Math.round(left), Math.round(right), Math.round(paper.left), Math.round(paper.right)];
  }));
  const seen = new Set();
  for (const n of [1, 2, 3]) {
    await page.getByRole('button', { name: `Ir a la ${n}` }).click();
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      for (let zoom = 0; zoom < 2; zoom++) {
        await page.waitForTimeout(250);
        for (const line of await outside()) { seen.add(line[0]); assert.ok(line[1], `${width}×${height}, lupa ${zoom}: ${JSON.stringify(line)}`); }
        await page.locator('[data-act=lupa]').click();
      }
    }
  }
  assert.equal([...seen].filter((text) => /mitad|doble|218/.test(text)).length, 3, [...seen].join());
  assert.deepEqual(page.fallos, []);
});

test('el camino en un móvil: la fecha junto a su dibujo, el título entero, y un cofre sin abrir que lo dice', OPTS, async (t) => {
  const { srv, klass, ana } = await setup(t), title = 'Mates, sumas y un crucigrama', homework = putAssignment(srv, klass, { title, dueDay: dayIn(srv, 24), tasks: [{ kind: 'questions', packIds: ['alfa'], count: 5 }] });
  const page = await abrir(t, srv, ana, `#/deberes/${homework.id}`, MOVIL);
  if (!page) return;
  for (const big of [false, true]) {
    await large(page, big);
    await page.locator('.dbr-camino__dia').waitFor();
    await page.waitForTimeout(400);
    const [art, day] = [await rect(page, '.dbr-camino__dia svg'), await rect(page, '.dbr-camino__dia span')];
    assert.ok(art.right <= day.left + 1 && art.top < day.bottom && day.top < art.bottom, `letra grande ${big}: ${JSON.stringify([art, day])}`);
    assert.equal(await page.locator('.dbr-camino__cab h1').evaluate((e) => e.scrollHeight <= e.clientHeight + 2), true, 'el título no se corta');
  }
  await play(srv, ana, homework.tasks.questions);
  await page.reload();
  await page.getByText('Tu cofre te espera').waitFor({ state: 'attached' });
  await page.locator('.dbr-pie .btn', { hasText: 'Abrir el cofre' }).click();
  await page.locator('.dbr-cofre').waitFor();
  assert.deepEqual(page.fallos, []);
});

test('lo que dice el guía en una parada no tapa la pregunta', OPTS, async (t) => {
  const { srv, klass, ana, leo } = await setup(t, REAL), homework = putAssignment(srv, klass, { tasks: [{ kind: 'questions', packIds: ['mates'], count: 10 }] });
  for (const [who, width, height] of [[ana, 360, 640], [leo, 820, 1180]]) {
    const page = await abrir(t, srv, who, `#/deberes/${homework.id}`, { width, height });
    if (!page) return;
    await page.locator('.dbr-pie .btn').click();
    await page.locator('.qcard__text').waitFor();
    // Se le hace hablar con la frase más larga: lo que diga cada vez es al azar
    const seen = await page.evaluate(async () => {
      const say = document.querySelector('.qcard .gu-posado .tg-lumi-say');
      if (!say) return null;
      const text = document.querySelector('.qcard__text').getBoundingClientRect(), hud = document.querySelector('.ghud').getBoundingClientRect();
      say.textContent = 'No pasa nada, ¡seguimos!'; say.style.cssText += ';display:block;opacity:1;visibility:visible;transition:none;animation:none;transform:none'; say.hidden = false;
      const box = say.getBoundingClientRect();
      return { bubble: [box.top, box.bottom], text: [text.top, text.bottom], left: box.left, hud: hud.bottom };
    });
    if (seen) assert.ok(seen.bubble[1] <= seen.text[0] + 2 && seen.left >= 0 && seen.bubble[1] > seen.bubble[0], `${width}×${height}: ${JSON.stringify(seen)}`);
    assert.ok(seen || width === 360, 'en tableta, el guía está');
    assert.deepEqual(page.fallos, []);
  }
});

test('sin apenas hueco, el camino se dibuja sin tamaños negativos', OPTS, async (t) => {
  const { srv, ana } = await setup(t), page = await abrir(t, srv, ana, '#/inicio', MOVIL);
  if (!page) return;
  const bad = await page.evaluate(async () => {
    const { escenaEl } = await import('/js/art/deberes.js'), stop = { tipo: 'calculo', signo: '+' }, out = [];
    for (const [w, h] of [[360, 640], [360, 300], [640, 360], [360, 120]]) for (const n of [1, 3, 6]) {
      const { el, s } = escenaEl({ w, h, paradas: Array(n).fill(stop), ahora: 1, arriba: 260, abajo: 240 });
      if (!(s > 0) || [...el.querySelectorAll('circle, ellipse')].some((one) => ['r', 'rx', 'ry'].some((name) => Number(one.getAttribute(name)) < 0))) out.push([w, h, n, s]);
    }
    return out;
  });
  assert.deepEqual(bad, []);
  assert.deepEqual(page.fallos, []);
});

test('en un portátil con la barra del navegador, una resta fallada se explica entera: los pasos dentro de la tarjeta y a la vista', OPTS, async (t) => {
  const { srv, klass, ana } = await setup(t), homework = putAssignment(srv, klass, { tasks: [{ kind: 'calc', ops: ['resta'], tables: [], carry: true, count: 5 }] });
  const page = await abrir(t, srv, ana, `#/deberes/${homework.id}`, { width: 1366, height: 657 });
  if (!page) return;
  await page.locator('.dbr-pie .btn').click();
  await page.locator('.qcard__text').waitFor();
  const [, a, b] = /(\d+)\s*−\s*(\d+)/.exec(await page.locator('.qcard__text').innerText());
  await page.keyboard.type(String(a - b + 10)); await page.keyboard.press('Enter');
  await page.locator('.partida-truco li').last().waitFor();
  for (const [width, height] of [[1366, 657], [1280, 585], [1024, 657], [1366, 768], [1536, 730]]) {
    await page.setViewportSize({ width, height });
    const seen = await page.evaluate(() => {
      const box = (e) => { const { left, right, top, bottom } = e.getBoundingClientRect(); return { left, right, top, bottom }; };
      const next = [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Siguiente') && e.offsetWidth);
      return { card: box(document.querySelector('.qcard')), steps: [...document.querySelectorAll('.partida-truco li')].map(box), next: next && box(next) };
    });
    assert.ok(seen.steps.length >= 2 && seen.next, `${width}×${height}: ${JSON.stringify(seen)}`);
    for (const step of seen.steps) assert.ok(step.left >= seen.card.left && step.right <= seen.card.right && step.right - step.left > 260 && step.bottom <= seen.next.top, `${width}×${height}: ${JSON.stringify(seen)}`);
  }
  assert.deepEqual(page.fallos, []);
});

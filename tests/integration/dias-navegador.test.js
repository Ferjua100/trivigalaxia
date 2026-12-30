// Los días que ha venido y su premio, en un navegador de verdad y en los portátiles del cole, que van sin ratón: lo importante se ve entero
// sin bajar y se recoge con Intro. Las reglas, en dias-que-entras.test.js. Pide Playwright; sin él se salta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../helpers.js';
import { abrir, OPTS } from '../navegador-kit.js';

/** El hueco que deja de verdad el navegador en un portátil. */
const LAPTOPS = [[1366, 657], [1366, 600], [1280, 585]];

/** En cualquiera de ellos, todo eso cabe entero sin bajar. */
async function inSight(page, selectors) {
  for (const [width, height] of LAPTOPS) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(200);
    for (const selector of selectors) {
      const { top, bottom } = await page.locator(selector).last().evaluate((el) => { const box = el.getBoundingClientRect(); return { top: box.top, bottom: box.bottom }; });
      assert.ok(top >= 0 && bottom <= height, `${selector} a ${width} × ${height}: va de ${Math.round(top)} a ${Math.round(bottom)}`);
    }
  }
}

/** Con la letra grande, en el móvil más pequeño, el texto del botón cabe dentro. */
async function labelFits(page, button) {
  const before = page.viewportSize();
  await page.setViewportSize({ width: 360, height: 640 });
  await page.evaluate(() => document.documentElement.classList.add('large-text'));
  await page.waitForTimeout(200);
  const [box, text] = await page.locator(button).last().evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el.querySelector('.btn__label'));
    return [el, range].map((it) => { const { left, right } = it.getBoundingClientRect(); return [Math.round(left), Math.round(right)]; });
  });
  assert.ok(text[0] > box[0] && text[1] < box[1], `${button}: el texto va de ${text} y el botón, de ${box}`);
  await page.evaluate(() => document.documentElement.classList.remove('large-text'));
  await page.setViewportSize(before);
}

/** Intro en el botón que ya tiene el foco, y todo lo que salga de premio, hasta el último. */
async function collect(page, claimed) {
  await page.waitForFunction(() => /Recoger/.test(document.activeElement?.textContent ?? ''), null, { timeout: 10_000 });
  await page.keyboard.press('Enter');
  for (let n = 0, quiet = 0; quiet < 8; n++) {
    assert.ok(n < 300, 'se cierran los premios');
    quiet = claimed() && !await page.locator('.rewards').count() ? quiet + 1 : 0;
    await page.locator('.rewards button').last().click({ timeout: 100 }).catch(() => {});
    await page.waitForTimeout(100);
  }
}

const words = async (page, selector) => (await page.locator(selector).last().innerText()).replace(/\s+/g, ' ').trim();

test('en el portátil: los días que ha venido, el premio de hoy y el que viene, de un vistazo; y el jueves que viene, el siguiente', OPTS, async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  srv.setNow('2027-01-14T10:30:00Z');      // un jueves
  const ana = await srv.registerUser({ username: 'Navegante' });
  srv.db.prepare(`UPDATE users SET login_streak = 11, best_login_streak = 11, last_login_day = '2027-01-07', flags = '{"tutorialDone":true}' WHERE id = ?`).run(ana.id);
  srv.db.prepare("INSERT INTO daily_state (user_id, day, login_reward_day) VALUES (?, '2027-01-07', 4)").run(ana.id);
  const reward = () => srv.services.daily.state(srv.services.users.requireById(ana.id)).loginReward, claimed = () => reward().claimedToday;

  // la ventana del día nuevo
  const page = await abrir(t, srv, ana, '#/inicio'); if (!page) return;
  await page.waitForSelector('.inicio-nd', { timeout: 30_000 });
  await inSight(page, ['.inicio-nd__counter', '.inicio-nd__prize', '.inicio-nd__next', '.inicio-nd .btn']);
  await labelFits(page, '.inicio-nd .btn');
  assert.equal(await words(page, '.inicio-nd__counter'), 'Has venido 12 días');
  assert.match(await words(page, '.inicio-nd__prize'), /^Tu premio de hoy 150 monedas \+ 2 gemas$/i);
  assert.equal(await words(page, '.inicio-nd__next'), 'El próximo día que entres: 200 monedas + comodín Escudo');
  await collect(page, claimed);
  assert.equal(reward().cycleDay, 5);

  // el jueves siguiente, en su pantalla
  srv.advanceDays(7);
  await page.goto('about:blank');
  await page.goto(`${srv.url}/#/recompensa-diaria`);
  await page.waitForSelector('.rd-action__btn', { timeout: 30_000 });
  await inSight(page, ['.rd-days', '.rd-big', '.rd-day', '.rd-action__btn', '.rd-action__hint']);
  await page.evaluate(() => document.documentElement.classList.add('large-text'));
  await inSight(page, ['.rd-days', '.rd-big', '.rd-day', '.rd-action__btn', '.rd-action__hint']);
  await page.evaluate(() => document.documentElement.classList.remove('large-text'));
  await labelFits(page, '.rd-action__btn');
  assert.equal(await page.locator('.rd-days').getAttribute('aria-label'), 'Has venido 13 días');
  assert.equal(await words(page, '.rd-big'), 'El premio gordo Entra 1 día más y te llevas el cofre de oro.');
  await collect(page, claimed);
  assert.equal(await words(page, '.rd-next'), '¡Premio de hoy recogido! El próximo día que entres te espera: 300 monedas + 5 gemas + cofre de oro');
  assert.equal(reward().cycleDay, 6);
  assert.deepEqual(page.fallos, []);
});

test('el día de la publicación: un aviso que dejó guardado la versión 13 enseña los días de ahora, y el planeta también', OPTS, async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  srv.setNow('2027-01-14T10:30:00Z');
  const ana = await srv.registerUser({ username: 'Navegante' });
  srv.db.prepare(`UPDATE users SET login_streak = 12, best_login_streak = 12, flags = '{"tutorialDone":true}' WHERE id = ?`).run(ana.id);
  const page = await abrir(t, srv, ana, '#/planeta/racha'); if (!page) return;
  await page.getByText('Has venido 12 días.').first().waitFor({ timeout: 30_000 });      // y no los 2 que pide
  // la 13 contaba los seguidos: a quien viene los jueves le guardaba un 1
  await page.evaluate((uid) => localStorage.setItem('tg:inicio:dia-pendiente', JSON.stringify({ uid, day: '2027-01-14', nd: { streak: 1, previousStreak: 1, shieldUsed: false, streakLost: false, rewards: {} } })), ana.id);
  await page.goto('about:blank');
  await page.goto(`${srv.url}/#/inicio`);
  await page.waitForSelector('.inicio-nd', { timeout: 30_000 });
  assert.equal(await words(page, '.inicio-nd__counter'), 'Has venido 12 días');
  assert.doesNotMatch(await words(page, '.inicio-nd'), /primer día/);
  assert.deepEqual(page.fallos, []);
});

test('al entrar cada día, antes de elegir juego: los días que ha venido y el premio, que se recoge ahí mismo; y no vuelve a salir ese día', OPTS, async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  srv.setNow('2027-01-14T10:30:00Z');
  const ana = await srv.registerUser({ username: 'Navegante' });
  srv.db.prepare(`UPDATE users SET login_streak = 11, best_login_streak = 11, last_login_day = '2027-01-07', flags = '{"tutorialDone":true}' WHERE id = ?`).run(ana.id);
  srv.db.prepare("INSERT INTO daily_state (user_id, day, login_reward_day) VALUES (?, '2027-01-07', 4)").run(ana.id);
  const claimed = () => srv.services.daily.state(srv.services.users.requireById(ana.id)).loginReward.claimedToday;
  const coins = () => srv.services.users.requireById(ana.id).coins, before = coins();

  const page = await abrir(t, srv, ana, '#/juegos', { height: 657 }); if (!page) return;
  await page.waitForSelector('.inicio-nd', { timeout: 30_000 });
  assert.ok(await page.locator('.cru-juego').count() > 1, 'detrás, los juegos para elegir');
  await inSight(page, ['.inicio-nd__counter', '.inicio-nd__prize', '.inicio-nd__next', '.inicio-nd .btn']);
  assert.equal(await words(page, '.inicio-nd__counter'), 'Has venido 12 días');
  assert.match(await words(page, '.inicio-nd__prize'), /^Tu premio de hoy 150 monedas \+ 2 gemas$/i);
  await collect(page, claimed);
  assert.ok(coins() >= before + 150, 'el premio de hoy, cobrado (y lo que toque por los días que lleva)');
  assert.equal(await page.locator('.inicio-nd, .rewards').count(), 0);
  await page.waitForFunction(() => !/Tu premio de hoy/.test(document.querySelector('.juegos')?.textContent ?? 'Tu premio de hoy'));
  // ese día ya no sale más: ni aquí ni en el inicio del Trivial
  for (const ruta of ['juegos', 'inicio']) {
    await page.goto('about:blank');
    await page.goto(`${srv.url}/#/${ruta}`);
    await page.waitForSelector(ruta === 'juegos' ? '.cru-juego' : '.inicio-daily', { timeout: 30_000 });
    await page.waitForTimeout(1500);
    assert.equal(await page.locator('.inicio-nd').count(), 0, ruta);
  }
  assert.deepEqual(page.fallos, []);
});

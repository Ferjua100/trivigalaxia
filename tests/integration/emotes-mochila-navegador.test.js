// «Mis emotes», la rueda, la ventana de emote nuevo, la tienda y los cofres (docs/EMOTES.md §6), en un navegador de verdad.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRng } from '../../server/lib/rng.js';
import { EMOTES as EMOJIS } from '../../shared/constants.js';
import { DEFAULT_WHEEL, DRAWN_EMOTES, EMOTES } from '../../shared/emotes.js';
import { startCruciServer } from '../cruci-kit.js';
import { count, emotesOf, give, notice } from '../emotes-kit.js';
import { abrir, OPTS } from '../navegador-kit.js';

const PORTATIL = { width: 1366, height: 657 }, MOVIL = { width: 360, height: 740 };
const MOCHILA = '#/coleccion?tipo=emotes';
const arranca = async (t, o) => { const srv = await startCruciServer(o); t.after(() => srv.close()); return srv; };
/** Ya celebrados, para que no salga la ventana de emote nuevo. */
const vistos = (srv, who) => srv.db.prepare('UPDATE owned_emotes SET seen_at = 1 WHERE user_id = ?').run(who.id);
const mochila = async (page) => { await page.locator('.mis-emotes .em-card').first().waitFor({ timeout: 20_000 }); };
/** Botones de menos de 44 px, sin nombre o que se salen por un lado. La equis de las ventanas es la de todo el juego. */
const malos = (page, donde) => page.evaluate((sel) => [...document.querySelectorAll(`${sel} button:not(.modal__close)`)].filter((b) => b.checkVisibility()).map((b) => {
  const r = b.getBoundingClientRect(), nombre = b.getAttribute('aria-label') || b.textContent.trim() || b.querySelector('img')?.alt;
  return [nombre || b.className, Math.round(r.width), Math.round(r.height), !nombre || r.width < 43.5 || r.height < 43.5 || r.left < -1 || r.right > innerWidth + 1];
}).filter((x) => x[3]).concat(document.documentElement.scrollWidth > innerWidth + 1 ? [['la página se sale']] : []), donde);

for (const [nombre, medida] of [['portátil', PORTATIL], ['móvil', MOVIL]]) {
  test(`Mis emotes en ${nombre}: lo que tienes, lo que falta y cómo se gana, y se cambia la rueda`, OPTS, async (t) => {
    const srv = await arranca(t), ana = await srv.registerUser();
    give(srv, ana, 'risa'); count(srv, ana, { 'cl:cards:games': 7 }); vistos(srv, ana);
    const page = await abrir(t, srv, ana, MOCHILA, medida); if (!page) return;
    await mochila(page);
    const total = DRAWN_EMOTES.filter(({ clase }) => !clase).length;
    assert.match(await page.locator('.em-total').innerText(), new RegExp(`Tienes 10 de ${total}`));
    assert.match(await page.locator('.em-cerca').innerText(), /¡Me cayó el \+4![\s\S]*7 de 10/, 'el que tiene más cerca');
    const falta = page.locator('.em-card[data-emote=mascuatro]');
    assert.match(await falta.getAttribute('aria-label'), /Te falta\. Termina 10 partidas de La Última Carta\. Llevas: 7 de 10/);
    assert.match(await page.locator('.em-card[data-emote=risa]').getAttribute('aria-label'), /Lo tienes/);
    assert.deepEqual(await malos(page, '.mis-emotes'), []);

    // con el teclado: la ficha del que falta dice dónde se gana y Escape devuelve el foco
    await falta.focus(); await page.keyboard.press('Enter');
    const ficha = page.locator('.em-ficha');
    await ficha.waitFor();
    assert.match(await ficha.innerText(), /Se consigue en: La Última Carta/);
    assert.match(await ficha.innerText(), /Ir a jugar/);
    assert.deepEqual(await malos(page, '.em-ficha'), []);
    await page.keyboard.press('Escape');
    await ficha.waitFor({ state: 'detached' });
    assert.equal(await page.evaluate(() => document.activeElement.dataset.emote), 'mascuatro');

    // un toque en un hueco y otro en el emote: guardado en el servidor
    await page.locator('.mis-emotes [data-hueco="2"]').click();
    await page.locator('.em-elegir').waitFor();
    assert.deepEqual(await malos(page, '.em-elegir'), []);
    assert.equal(await page.locator('.em-elegir [data-emote]').count(), 10, 'solo los suyos');
    await page.locator('.em-elegir [data-emote=risa]').click();
    await page.locator('.em-elegir').waitFor({ state: 'detached' });
    const nueva = DEFAULT_WHEEL.with(2, 'risa');
    assert.deepEqual((await emotesOf(ana)).wheel, nueva);
    assert.match(await page.locator('.mis-emotes [data-hueco="2"]').getAttribute('aria-label'), /¡Me parto!/);
    // uno que ya estaba en otro hueco se cambia de sitio: siguen siendo ocho distintos
    await page.locator('.mis-emotes [data-hueco="0"]').click();
    await page.locator('.em-elegir [data-emote=risa]').click();
    await page.locator('.em-elegir').waitFor({ state: 'detached' });
    const { wheel } = await emotesOf(ana);
    assert.equal(wheel[0], 'risa'); assert.equal(new Set(wheel).size, 8); assert.equal(wheel[2], DEFAULT_WHEEL[0]);
    assert.deepEqual(page.fallos, []);
  });
}

for (const [width, height] of [[1366, 657], [1280, 585]]) {
  test(`Mi colección a ${width}×${height}: la pestaña «Mis emotes» se ve entera sin deslizar`, OPTS, async (t) => {
    const srv = await arranca(t), page = await abrir(t, srv, await srv.registerUser(), '#/coleccion', { width, height }); if (!page) return;
    const tab = page.getByRole('tab', { name: /Mis emotes/ }); await tab.waitFor({ timeout: 20_000 }); await page.waitForTimeout(900);
    assert.deepEqual(await page.locator('.coleccion-tabs .tabs__list').evaluate((el) => [el.scrollWidth <= el.clientWidth + 4, el.dataset.more ?? '']), [true, '']);
    await tab.click(); await mochila(page);
    assert.deepEqual(page.fallos, []);
  });
}

test('en el portátil del colegio, la rueda entera se ve sin bajar', OPTS, async (t) => {
  const srv = await arranca(t), ana = await srv.registerUser();
  const page = await abrir(t, srv, ana, MOCHILA, PORTATIL); if (!page) return;
  await mochila(page);
  for (const [width, height] of [[1366, 657], [1366, 600], [1280, 585]]) {
    await page.setViewportSize({ width, height });
    const abajo = await page.evaluate(() => Math.max(...[...document.querySelectorAll('.mis-emotes [data-hueco]')].map((b) => b.getBoundingClientRect().bottom)));
    assert.ok(abajo <= height, `${width}×${height}: acaba en ${abajo}`);
    assert.deepEqual(await malos(page, '.mis-emotes'), [], `${width}×${height}`);
  }
});

test('la cuenta del profe los abre todos y se dice que es por eso', OPTS, async (t) => {
  const srv = await arranca(t), profe = await srv.registerUser({ teacher: true });
  const page = await abrir(t, srv, profe, MOCHILA, PORTATIL); if (!page) return;
  await mochila(page);
  assert.match(await page.locator('.em-total').innerText(), /Con tu cuenta de profe puedes usarlos todos/);
  assert.equal(await page.locator('.em-card.falta').count(), 0);
  await page.locator('.mis-emotes [data-hueco="1"]').click();
  assert.equal(await page.locator('.em-elegir [data-emote]').count(), DRAWN_EMOTES.length);
  await page.locator('.em-elegir [data-emote=piedra]').click();
  await page.locator('.em-elegir').waitFor({ state: 'detached' });
  assert.equal((await emotesOf(profe)).wheel[1], 'piedra');
});

test('veinte a la vez: una sola ventana, se mira cada uno y Escape los da por vistos', OPTS, async (t) => {
  const srv = await arranca(t), ana = await srv.registerUser(), ids = DRAWN_EMOTES.filter(({ obtain }) => obtain[0] !== 'entrada').map(({ id }) => id);
  give(srv, ana, ...ids);
  const page = await abrir(t, srv, ana, '#/perfil', MOVIL); if (!page) return;
  const ventana = page.locator('.emote-nuevo');
  await ventana.waitFor({ timeout: 20_000 });
  assert.match(await ventana.innerText(), new RegExp(`¡Tienes ${ids.length} emotes nuevos!`));
  assert.equal(await ventana.locator('[data-emote]').count(), ids.length);
  await page.waitForTimeout(500);                                            // que acabe de abrirse
  assert.deepEqual(await malos(page, '.emote-nuevo'), []);
  await ventana.locator('.emote-nuevo__fila [data-emote=llanto]').click();
  assert.match(await ventana.innerText(), /Lloro a mares/);
  assert.ok(await page.evaluate(() => document.querySelectorAll('.emote-nuevo .em-burbuja > *').length) === 1, 'solo uno en grande');
  await page.keyboard.press('Escape');
  await ventana.waitFor({ state: 'detached' });
  await page.waitForTimeout(600);
  assert.equal(await notice(ana), null, 'no vuelven a salir');
  assert.deepEqual(page.fallos, []);
});

test('uno nuevo: Intro lo pone en la rueda', OPTS, async (t) => {
  const srv = await arranca(t), ana = await srv.registerUser();
  give(srv, ana, 'fiesta');
  const page = await abrir(t, srv, ana, '#/perfil', PORTATIL); if (!page) return;
  await page.locator('.emote-nuevo').waitFor({ timeout: 20_000 });
  assert.match(await page.locator('.emote-nuevo').innerText(), /¡Emote nuevo![\s\S]*vence a tu primer jefe/);
  await page.keyboard.press('Enter');
  await page.locator('.em-poner').waitFor();
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.hueco), '0');
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter');
  await page.locator('.em-poner').waitFor({ state: 'detached' });
  assert.equal((await emotesOf(ana)).wheel[1], 'fiesta');
});

test('comprar «Qué sueñito»: se ve, se confirma, se paga una vez y se celebra', OPTS, async (t) => {
  const srv = await arranca(t), ana = await srv.registerUser();
  srv.db.prepare('UPDATE users SET coins = 900 WHERE id = ?').run(ana.id);
  const page = await abrir(t, srv, ana, '#/tienda?seccion=emotes', PORTATIL); if (!page) return;
  await page.getByRole('button', { name: /Qué sueñito/ }).first().click({ timeout: 20_000 });
  await page.locator('.tienda-detail__buy').click();
  await page.locator('.tienda-confirm__ok').waitFor();
  await page.waitForTimeout(450);                                            // un doble clic rápido no compra
  await page.locator('.tienda-confirm__ok').click();
  const ventana = page.locator('.emote-nuevo');
  await ventana.waitFor({ timeout: 20_000 });
  assert.match(await ventana.innerText(), /Qué sueñito/);
  assert.deepEqual(srv.db.prepare("SELECT item_id AS id, price FROM purchases WHERE user_id = ? AND kind = 'emote'").all(ana.id).map((p) => ({ ...p })), [{ id: 'sueno', price: 350 }]);
  await page.keyboard.press('Escape');
  await ventana.waitFor({ state: 'detached' });
  await page.waitForTimeout(500);
  assert.equal((await emotesOf(ana)).emotes.find(({ id }) => id === 'sueno').owned, true);
  assert.equal(await notice(ana), null);
  assert.deepEqual(page.fallos, []);
});

test('un cofre con emote: sale en el reparto y se celebra al cerrarlo', OPTS, async (t) => {
  const srv = await arranca(t), { chests, inventory } = srv.services, abre = chests.open;
  let semilla = null;                                                        // una con la que a una cuenta nueva le toque
  for (let i = 0; i < 200 && semilla === null; i++) {
    const { id } = await srv.registerUser();
    if (abre(id, inventory.addChest(id, 'gold', 'test'), { rng: createRng(`s${i}`) }).contents.some(({ type }) => type === 'emote')) semilla = `s${i}`;
  }
  assert.ok(semilla);
  chests.open = (user, chest) => abre(user, chest, { rng: createRng(semilla) });
  const ana = await srv.registerUser();
  inventory.addChest(ana.id, 'gold', 'test');
  const page = await abrir(t, srv, ana, '#/cofres', PORTATIL); if (!page) return;
  await page.locator('.cof-type__open:enabled').first().click({ timeout: 20_000 });
  await page.locator('.cof-emote').first().waitFor({ timeout: 20_000 });
  assert.match(await page.locator('.modal').innerText(), /Qué sueñito[\s\S]*¡Emote nuevo!/i);
  await page.locator('.modal__actions .btn').last().click();
  const ventana = page.locator('.emote-nuevo');
  for (let i = 0; i < 12 && !(await ventana.isVisible()); i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(500); }      // los demás premios, por delante
  assert.match(await ventana.innerText(), /Qué sueñito/);
  assert.deepEqual(page.fallos, []);
});

test('sin los dibujos sale el emoji y se puede usar igual', OPTS, async (t) => {
  const srv = await arranca(t), ana = await srv.registerUser();
  const page = await abrir(t, srv, ana, '#/ajustes', { ...PORTATIL, serviceWorkers: 'block' }); if (!page) return;
  await page.route(/art\/emotes\/(?!index\.js)/, (route) => route.abort());
  await page.goto(`${srv.url}/${MOCHILA}`);
  await mochila(page);
  await page.waitForFunction(() => [...document.querySelectorAll('.mis-emotes .em-foto')].every((img) => img.src.startsWith('data:image/svg') && img.naturalWidth), null, { timeout: 20_000 });
  assert.match(decodeURIComponent(await page.locator('.em-card[data-emote=risa] .em-foto').getAttribute('src')), new RegExp(EMOJIS[EMOTES.find(({ id }) => id === 'risa').viejo]));
  await page.locator('.em-card[data-emote=risa]').click();
  await page.locator('.em-ficha__dibujo .em-foto[src^="data:image/svg"]').waitFor({ timeout: 8000 });      // el emoji sale en cuanto se sabe que el dibujo no llega
  assert.deepEqual(page.fallos, []);
});

test('cada emote de los 50 dice dónde se gana y lleva a una pantalla que existe', OPTS, async (t) => {
  const srv = await arranca(t), ana = await srv.registerUser();
  const page = await abrir(t, srv, ana, '#/ayuda', PORTATIL); if (!page) return;
  const todos = await page.evaluate(async () => {
    const { origenDe, porApartados } = await import('/js/views/coleccion/origen.js'), { EMOTES: lista } = await import('/shared/emotes.js');
    return { enApartados: porApartados(lista).flatMap(({ emotes }) => emotes.map(({ id }) => id)).sort(), origenes: lista.map((emote) => [emote.id, origenDe(emote)]) };
  });
  assert.deepEqual(todos.enApartados, EMOTES.map(({ id }) => id).sort(), 'ninguno se queda sin apartado, ni sale dos veces');
  const rutas = [...readFileSync(new URL('../../public/js/core/routes.js', import.meta.url), 'utf8').matchAll(/^\s*\['(\/[^']*)'/gm)].map(([, r]) => new RegExp(`^${r.replace(/:\w+/g, '[^/]+')}$`));
  for (const [id, { ir, icon }] of todos.origenes) { assert.ok(icon, id); if (ir) assert.ok(rutas.some((r) => r.test(ir.to)), `${id}: ${ir.to}`); }
});

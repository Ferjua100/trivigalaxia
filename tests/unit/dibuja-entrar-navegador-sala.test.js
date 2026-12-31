// «Dibuja y adivina», la espera y «Tu mesa» (docs/DIBUJA.md §6.2, §14.1 y §14.3), en un navegador y contra el servidor de verdad: los equipos en dos pantallas a la vez, la mesa que reparte
// el profe, la banda que lleva a ella sin interrumpir lo que se esté jugando, y salir. En el portátil de clase, 1366×657. Sin Playwright se salta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { C2S } from '../../shared/clasicos/online.js';
import { O, clase, desborda, pausa, tocable } from './dibuja-entrar-navegador-kit.js';

const text = (p, sel = '#view') => p.locator(sel).first().innerText(), BANDA = '.dib-tumesa', path = (p) => p.evaluate(() => location.hash);
const seatOf = (c, code, who) => { const m = [...c.srv.room(code).members.values()].find((x) => x.userId === who.id); return m && { team: m.team, draws: m.draws, how: m.how }; };
const foto = async (p, name) => { if (process.env.FOTOS) await p.screenshot({ path: `${process.env.FOTOS}/${name}.png` }); };
/** Espera a que sea verdad. */
async function until(fn, what) { for (let n = 0; n < 200; n += 1) { if (await fn()) return; await pausa(50); } assert.fail(what); }

test('la espera: de 2 a 12, cambiarse de equipo en dos pantallas, lo mío y las opciones', O, async (t) => {
  const c = await clase(t, { people: 13 }), [nora, leo, ...rest] = c.people; for (const p of rest) await c.srv.connect(p);
  const p = await c.abre(nora, '#/clasicos/dibuja/crear'); await p.click('[data-act=crear]'); await p.waitForSelector('.dib-espera');
  const code = (await path(p)).split('/').pop(), q = await c.abre(leo, `#/clasicos/mesa/${code}`); await q.waitForSelector('.dib-espera');
  const fits = async (n) => { await p.waitForFunction((k) => document.querySelectorAll('.dib-espera .dib-sitio .dib-cara, .dib-espera .dib-sitio.es-lleno').length >= k || document.querySelector('.dib-espera').textContent.includes(`${k} de`), n); assert.deepEqual((await tocable(p)).filter((b) => !b.ok || b.h < 44 || b.w < 44), [], `${n} personas`); };
  await fits(2); await foto(p, 'espera-2');
  // los dos a la vez al otro equipo
  const before = [seatOf(c, code, nora), seatOf(c, code, leo)].map((x) => x.team); await Promise.all([p.click('[data-act=equipo] >> nth=0'), q.click('[data-act=equipo] >> nth=0')]);
  await until(() => seatOf(c, code, nora).team !== before[0] && seatOf(c, code, leo).team !== before[1], 'los dos se han cambiado');
  await p.waitForFunction(() => document.querySelectorAll('.dib-bando__tu').length === 1);
  // lo mío: solo lo ve quien lo pone
  await q.click('[data-act=adivinar]'); await until(() => seatOf(c, code, leo).draws === false, 'prefiere adivinar'); assert.doesNotMatch(await text(p), /prefiere/i);
  assert.equal(await q.locator('[data-act=fichas]').isVisible(), false, 'en 3.º, solo con ayudas o si se las pone su profe'); await c.habla(c.teacher.ws ? c.teacher : await c.srv.connect(c.teacher).then(() => c.teacher), C2S.class, { group: c.group }); c.srv.services.draw.setHow(leo.id, 'tiles'); await q.click('[data-act=adivinar]'); await q.locator('[data-act=fichas]').waitFor(); assert.equal(await q.locator('[data-act=fichas]').getAttribute('aria-checked'), 'true', 'se ven puestas');
  await q.click('[data-act=fichas]'); await until(() => seatOf(c, code, leo).how === 'write', 'sin fichas'); await q.click('[data-act=fichas]'); await until(() => seatOf(c, code, leo).how === 'tiles', 'con fichas'); assert.equal(await q.locator('[data-act=fichas]').getAttribute('aria-checked'), 'true');
  let n = 2; for (const upTo of [3, 4, 5, 9, 12]) { while (n < upTo) { await c.habla(rest[n - 2], C2S.join, { code }); n += 1; } await fits(n); if (n >= 9) await foto(p, `espera-${n}`); }
  assert.deepEqual([p.fallos, q.fallos], [[], []]);
});

test('la espera: cambiar la partida, y empezar', O, async (t) => {
  const c = await clase(t, { people: 4 }), [nora, leo, alma, vega] = c.people; await c.srv.connect(alma); await c.srv.connect(vega);
  const p = await c.abre(nora, '#/clasicos/dibuja/crear'); await p.click('[data-act=crear]'); await p.waitForSelector('.dib-espera');
  const code = (await path(p)).split('/').pop(), q = await c.abre(leo, `#/clasicos/mesa/${code}`); await q.waitForSelector('.dib-espera'); for (const x of [alma, vega]) await c.habla(x, C2S.join, { code });
  await p.click('[data-act=cambiar]'); await p.click('.dib-ventana [data-words=class]'); await p.waitForSelector('.dib-ventana .dib-tema:visible');
  for (const [width, height] of [[1366, 657], [1920, 969], [390, 844]]) { await p.setViewportSize({ width, height }); assert.deepEqual(await desborda(p, '.dib-ventana .dib-tema'), [], `las materias, a ${width}`); }
  await p.setViewportSize({ width: 1366, height: 657 }); await p.locator('.dib-ventana').getByText('Larga', { exact: true }).click(); await until(() => c.srv.room(code).config.length === 'long', 'larga');
  await p.locator('.dib-ventana .btn').last().click(); await p.waitForSelector('.dib-ventana', { state: 'detached' });
  await p.waitForFunction(() => /Unos \d+ min/.test(document.querySelector('.dib-espera').textContent)); assert.equal(await q.locator('[data-act=cambiar]:visible').count(), 0, 'solo quien la ha abierto');
  await p.click('[data-act=empezar]'); await p.waitForSelector('.dib-espera', { state: 'detached', timeout: 25_000 }); assert.equal(c.srv.room(code).phase, 'playing');
  assert.deepEqual([p.fallos, q.fallos], [[], []]);
});

test('«Tu mesa»: sale en cualquier pantalla, lleva a ella, y allí ni se invita ni se empieza', O, async (t) => {
  const c = await clase(t, { people: 5 }), [nora, leo, alma, vega, hugo] = c.people;
  const p = await c.abre(nora, '#/inicio'); await p.waitForFunction(() => document.querySelector('#view')?.childElementCount); await pausa(1200);
  await c.reparte([[nora, leo, alma, vega, hugo]]); const room = [...c.srv.hub.rooms.values()][0], { code } = room;
  await p.waitForSelector(BANDA, { timeout: 25_000 }); assert.match(await text(p, BANDA), /Tu mesa: la de/); await foto(p, 'tu-mesa');
  assert.ok((await tocable(p, 'button')).length >= 0); const enter = await p.locator(`${BANDA} button`).boundingBox(); assert.ok(enter.height >= 44 && enter.y >= 0 && enter.y + enter.height < 657);
  // cambia de pantalla y sigue ahí; si el profe la cierra, se quita
  await p.ve('#/clasicos'); await p.waitForSelector('.cla-menu'); await p.waitForSelector(BANDA);
  await p.click(`${BANDA} button`); await p.waitForSelector('.dib-espera'); assert.equal(await path(p), `#/clasicos/mesa/${code}`); assert.equal(await p.locator(BANDA).count(), 0);
  await p.keyboard.press('Escape'); await pausa(300); assert.equal(await p.locator('.modal').count(), 0, 'Escape no saca de la mesa del profe');
  const words = await text(p); assert.match(words, /La ha preparado tu profe/); assert.match(words, /Empieza tu profe/); assert.doesNotMatch(words, /Copiar|Invitar|Código/);
  assert.equal(await p.locator('[data-act=empezar]:visible, [data-act=cambiar]:visible, [data-act=sacar]:visible').count(), 0); await foto(p, 'repartida');
  assert.deepEqual((await tocable(p)).filter((b) => !b.ok || b.h < 44 || b.w < 44), []);
  await c.srv.connect(leo); await c.habla(leo, C2S.join, { code }); await p.waitForFunction(() => /Leo/.test(document.querySelector('.dib-espera').textContent));
  // salir de la espera: el sitio le espera, y la banda se lo recuerda
  await p.locator('.cla-cab button').first().click(); const ask = p.locator('.modal'); await ask.waitFor(); assert.match(await ask.innerText(), /tu sitio te espera/i); await ask.getByRole('button', { name: /salir/i }).last().click();
  await p.waitForSelector('.dib-espera', { state: 'detached' }); await p.waitForSelector(BANDA, { timeout: 10_000 });
  await c.orden('close'); await p.ve('#/juegos'); await p.waitForSelector(BANDA, { state: 'detached', timeout: 10_000 });
  assert.deepEqual(p.fallos, []);
});

test('«Tu mesa» a mitad de otra partida: no interrumpe, y sale al acabar', O, async (t) => {
  const c = await clase(t, { people: 4, timings: { finishedMs: 60_000 } }), [nora, leo, alma, vega] = c.people; await c.srv.connect(leo); await c.srv.connect(alma);
  const { code } = await c.habla(leo, C2S.create, { game: 'cards', config: {} }), p = await c.abre(nora, `#/clasicos/mesa/${code}`); await p.waitForSelector('.cla-espera');
  await c.habla(leo, C2S.start); await p.waitForSelector('.cla-mesa, .cm', { timeout: 25_000 }); await pausa(800);
  await c.reparte([[nora, vega]], { mode: 'duo' }); await pausa(2500); assert.equal(await p.locator(BANDA).count(), 0, 'a mitad de una partida, no'); assert.equal(c.srv.room(code).phase, 'playing');
  await c.habla(leo, C2S.leave); await p.waitForSelector('.cla-final', { timeout: 25_000 }); await p.waitForSelector(BANDA, { timeout: 25_000 }); await foto(p, 'tu-mesa-despues');
  await p.click(`${BANDA} button`); await p.waitForSelector('.dib-espera', { timeout: 25_000 }); assert.deepEqual(p.fallos, []);
});

test('cuando el profe me cambia de mesa, y cuando la cierra', O, async (t) => {
  const c = await clase(t, { people: 5 }), [nora, leo, alma, vega, hugo] = c.people;
  await c.reparte([[nora, leo], [alma, vega, hugo]], { mode: 'all' }); const mine = () => c.srv.hub.placeOf(nora.id).code, first = mine();
  const p = await c.abre(nora, `#/clasicos/mesa/${first}`); await p.waitForSelector('.dib-espera');
  const other = [...c.srv.hub.rooms.values()].find((r) => r.code !== first).code; await c.orden('call', { code: other, user: nora.id });
  // le sale aunque esté en la espera de otra mesa: ahí no interrumpe nada
  await p.waitForSelector(BANDA, { timeout: 15_000 }); await c.orden('kick', { code: first, id: [...c.srv.room(first).members.values()].find((m) => m.userId === nora.id).id });
  await p.waitForFunction(() => /Has cambiado de mesa/.test(document.body.textContent)); await foto(p, 'cambio'); await p.click('[data-act=mi-mesa]'); await p.waitForFunction((r) => location.hash === r, `#/clasicos/mesa/${other}`); await p.waitForSelector('.dib-espera'); assert.equal(await p.locator(BANDA).count(), 0);
  await c.orden('close', { code: other }); await p.waitForFunction(() => /Tu profe ha cerrado la mesa/.test(document.body.textContent)); await foto(p, 'cerrada'); assert.deepEqual(p.fallos, []);
});

test('crear se ve igual si antes ha salido «Tu mesa»; y a dúo no se ofrece «Prefiero adivinar»', O, async (t) => {
  const c = await clase(t, { people: 2 }), [nora, leo] = c.people, wide = (p) => p.locator('.dib-version .cla-version__d').first().evaluate((x) => Math.round(x.getBoundingClientRect().width));
  const clean = await c.abre(leo, '#/clasicos/dibuja/crear'); await clean.waitForSelector('.dib-version'); await pausa(600);
  const p = await c.abre(nora, '#/inicio'); await p.waitForFunction(() => document.querySelector('#view')?.childElementCount); await c.reparte([[nora, leo]], { mode: 'duo' }); await p.waitForSelector(BANDA, { timeout: 25_000 });
  await p.ve('#/clasicos/dibuja/crear'); await p.waitForSelector('.dib-version'); await pausa(600); assert.equal(await wide(p), await wide(clean)); await foto(p, 'crear-tras-la-banda');
  await p.click(`${BANDA} button`); await p.waitForSelector('.dib-espera'); assert.equal(await p.locator('[data-act=adivinar]').isVisible(), false); assert.deepEqual([p.fallos, clean.fallos], [[], []]);
});

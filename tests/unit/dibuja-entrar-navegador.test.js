// «Dibuja y adivina», entrar en una partida (docs/DIBUJA.md §4.3, §7 y §14.3), en un navegador y contra el servidor de verdad: crear sala según la clase que se tenga, las mesas de tu
// clase sin decir quién hay, el código de otra clase y la ayuda. En el portátil de clase, 1366×657. Sin Playwright se salta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { C2S } from '../../shared/clasicos/online.js';
import { O, clase, desborda, tocable } from './dibuja-entrar-navegador-kit.js';

const CREAR = '#/clasicos/dibuja/crear', text = (p, sel = '#view') => p.locator(sel).first().innerText();
const see = (p, words, sel = '#view') => p.waitForFunction(([s, w]) => document.querySelector(s)?.textContent.includes(w), [sel, words], { timeout: 25_000 });

test('crear: con una clase, con tres, con la clase cerrada, sin ninguna y con el juego apagado', O, async (t) => {
  const c = await clase(t, { people: 6 }), [nora, leo, alma, vega, hugo, solo] = c.people;
  for (const p of [leo, alma]) await c.srv.connect(p);
  const p = await c.abre(nora, CREAR); await p.waitForSelector('[data-act=crear]');
  assert.equal(await p.locator('.dib-clases:visible').count(), 0, 'con una clase no se pregunta cuál');
  assert.match(await text(p, 'footer'), /de tu clase/);
  assert.deepEqual((await tocable(p)).filter((b) => !b.ok || b.h < 44 || b.w < 44), [], 'en 1366×657 todo se ve sin bajar');

  // una mesa de la clase: cuánta gente hay, y nunca quién
  const { code } = await c.habla(leo, C2S.create, { game: 'draw', config: {} }); await c.habla(alma, C2S.join, { code });
  await see(p, 'Mesas de tu clase'); await see(p, '2 de 12', '.dib-mesas');
  assert.doesNotMatch(await text(p), /Leo|Alma/); assert.match(await text(p, '.dib-mesas'), /Mesa de/);
  for (const width of [390, 820, 1366]) { await p.setViewportSize({ width, height: 657 }); assert.deepEqual(await desborda(p, '.dib-mesas li'), [], `las mesas, a ${width}`); }

  // lo elegido no se pierde al volver a mirar las mesas; y las de cada clase, con su clase
  await p.click('.dib-modo >> nth=2'); const two = c.otraClase('Teatro', [nora, vega], 'TEATRO'); c.otraClase('Coro', [nora], 'CORO22');
  await p.waitForSelector('[data-clase] >> nth=2');
  assert.match(await text(p, '.dib-modo.es-on'), /dúo/i, 'sigue la manera elegida');
  await p.click(`[data-clase="${two}"]`); assert.equal(await p.locator('.dib-mesas:visible').count(), 0); assert.match(await text(p, 'footer'), /de Teatro/);

  // cada clase, con lo que diga su profe
  c.juega(two, 'tables'); await see(p, 'Todavía no'); assert.equal(await p.locator('[data-act=crear]:visible').count(), 0);
  c.juega(two, 'never'); await see(p, 'está descansando');
  await p.click(`[data-clase="${c.group}"]`); await p.waitForSelector('[data-act=crear]:visible');
  await p.click('.dib-mesas [data-act=entrar]'); await p.waitForSelector('.dib-espera');
  assert.equal(c.srv.room(code).members.size, 3);
  assert.deepEqual(p.fallos, []); await p.context().close();

  // en tres clases, la sala se abre en la que se ha elegido
  const q = await c.abre(vega, CREAR); await q.waitForSelector(`[data-clase="${two}"]`); assert.equal(await q.locator(`[data-clase="${two}"]`).getAttribute('aria-pressed'), 'false', 'de salida, una en la que se pueda');
  await q.click('[data-act=crear]'); await q.waitForSelector('.dib-espera');
  assert.equal([...c.srv.hub.rooms.values()].find((r) => r.group === c.group && r.code !== code)?.members.size, 1);
  await q.context().close();

  c.srv.db.prepare('DELETE FROM class_group_members WHERE user_id IN (?, ?)').run(solo.id, hugo.id);
  const s = await c.abre(solo, CREAR); await s.waitForSelector('[data-act=clase]'); assert.match(await text(s), /código de clase/);
  await s.click('[data-act=clase]'); await s.waitForFunction(() => location.hash.includes('mis-clases/unirse'));
  c.permiso(solo, 'off'); await s.reload(); await s.ve(CREAR); await see(s, 'Ahora no puedes jugar en línea'); await s.context().close();
});

test('crear: el profe reparte desde ahí, y con el juego apagado se dice', O, async (t) => {
  const c = await clase(t, { people: 3 }), p = await c.abre(c.teacher, CREAR);
  await p.waitForSelector('[data-act=repartir]'); await p.click('[data-act=repartir]'); await p.waitForFunction((id) => location.hash === `#/mis-clases/${id}/dibuja`, c.group);
  await p.goBack(); await p.waitForSelector('[data-act=crear]');
  c.srv.services.control.update(null, { modes: { classics: true, cards: true, chess: true, draw: false } });
  await p.reload(); await see(p, 'está descansando'); assert.deepEqual(p.fallos, []);
});

test('unirse: el código de otra clase no dice de quién es, y el de la mía me lleva', O, async (t) => {
  const c = await clase(t, { people: 4 }), [nora, leo, alma] = c.people; await c.srv.connect(leo); await c.srv.connect(alma);
  const other = c.otraClase('Teatro', [leo]), mine = await c.habla(alma, C2S.create, { game: 'draw', config: {} }), theirs = await c.habla(leo, C2S.create, { game: 'draw', config: {}, group: other });
  const p = await c.abre(nora, `#/unirse/${theirs.code}`); await see(p, 'Esa mesa es de otra clase'); assert.doesNotMatch(await text(p), /Leo|persona|dentro/); assert.equal(await p.locator('.unirse-room:visible').count(), 0);
  await p.ve(`#/unirse/${mine.code}`); await see(p, 'Dibuja y adivina', '.unirse-room'); assert.match(await text(p, '.unirse-room'), /1 persona dentro/);
  await p.getByRole('button', { name: 'Sentarme' }).click(); await p.waitForSelector('.dib-espera');
  // por el enlace, igual: la sala lo explica, y el «atrás» no se queda dando vueltas
  await p.goBack(); await p.locator('.modal').getByRole('button').last().click({ timeout: 3000 }).catch(() => {});
  await p.ve(`#/clasicos/mesa/${theirs.code}`); await see(p, 'Esa mesa es de otra clase'); await see(p, 'Pide el código a alguien de la tuya.');
  await p.ve('#/clasicos/mesa/ZZZZ2'); await p.waitForFunction(() => /no existe|ya no|no hay ninguna/i.test(document.querySelector('#view')?.textContent ?? ''));
  assert.deepEqual(p.fallos, []);
});

test('la ayuda, el menú y la rápida', O, async (t) => {
  const c = await clase(t, { people: 2 }), p = await c.abre(c.people[0], '#/clasicos/dibuja/rapida');
  await p.waitForFunction((r) => location.hash === r, CREAR); await p.waitForSelector('[data-act=crear]');
  await p.ve('#/ayuda?seccion=clasicos'); await p.waitForSelector('.ayuda', { state: 'attached' }).catch(() => {});
  const chapter = p.locator('summary, button').filter({ hasText: /^\s*Clásicos/ }).first(); if (await chapter.count()) await chapter.click().catch(() => {});
  await see(p, 'dice la verdad quien dibuja'.replace('dice', 'Dice'));
  const help = await text(p); assert.match(help, /toca «Avisar»/); assert.match(help, /juego de mirar/); assert.match(help, /Hay tres/); assert.doesNotMatch(help, /tel[eé]fono de ayuda|llama al/i);
  assert.deepEqual(p.fallos, []);
});

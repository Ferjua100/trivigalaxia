// El chat de Mi clan con dos alumnos hablándose, cada uno en su navegador (docs/CLAN.md §8 a §12).
import test from 'node:test';
import assert from 'node:assert/strict';
import { chatSetup, ok, say, spainMs } from '../clan-chat-kit.js';
import { abrir, OPTS } from '../navegador-kit.js';

const PORTATIL = { width: 1366, height: 657 };
const says = (page, text) => page.locator('.clan-msj p', { hasText: text }).first().waitFor({ timeout: 5000 });
/** Pasa el rato que hay que esperar entre un mensaje y otro, en el servidor y en la pantalla. */
const wait = async (srv, page) => { srv.advanceTime(20_000); await page.reload(); await page.locator('.clan-pie, .clan-chat__puerta').first().waitFor(); };

test('dos alumnos se hablan: frase, respuesta con el teclado, emote y una frase con hueco', OPTS, async (t) => {
  const { srv, kids: [ana, leo], url } = await chatSetup(t, { n: 2 });
  const a = await abrir(t, srv, ana, '#/clan', PORTATIL);
  if (!a) return;
  const b = await abrir(t, srv, leo, '#/clan/chat', { width: 390, height: 844, hasTouch: true, isMobile: true });
  await b.locator('.clan-pie').waitFor();
  await a.locator('[data-tema="saludos"]').click({ delay: 10 });
  await a.locator('[data-frase="saludos.hola-clan"]').click({ delay: 10 });
  await a.locator('.clan-msj.es-mio p').waitFor();
  await says(b, '¡Hola, clan!');
  assert.equal(await b.locator('.clan-msj.es-mio').count(), 0);
  // contesta con un toque y Ana responde solo con el teclado
  await b.locator('[data-tema="responder"]').tap(); await b.locator('[data-frase="responder.yo-me-apunto"]').tap();
  await says(a, 'Yo me apunto');
  await wait(srv, a);
  await a.locator('.clan-temas [tabindex="0"]').focus(); await a.keyboard.press('ArrowRight');
  await a.locator('[data-frase]').first().waitFor();
  assert.equal(await a.evaluate(() => document.activeElement.closest('[data-tema]')?.dataset.tema), 'jugar');
  await a.keyboard.press('End'); await a.keyboard.press('ArrowLeft');
  // un emote, de los mismos que en las partidas
  await a.locator('[data-act="emotes"], .clan-pie__tipos > button:nth-child(2)').first().click({ delay: 10 });
  assert.equal(await a.locator('.clan-emotes .emote-b').count(), 8);
  await a.locator('.clan-emotes .emote-b').first().click({ delay: 10 });
  await b.locator('.clan-emote').waitFor();
  await wait(srv, a);
  // con hueco: se elige qué va dentro
  await a.locator('[data-tema="jugar"]').click({ delay: 10 });
  await a.locator('[data-frase="jugar.jugamos-cuando"]').click({ delay: 10 });
  await a.locator('[data-hueco="manana"]').click({ delay: 10 });
  await says(b, '¿Jugamos mañana?');
  const { messages } = await ok(leo.client.get(url));
  assert.deepEqual(messages.map((m) => m.kind), ['phrase', 'phrase', 'emote', 'phrase']);
  assert.deepEqual([...a.fallos, ...b.fallos], []);
});

test('«Sí, y aviso» abre la sala y a los demás les llega la tarjeta con «Unirme»', OPTS, async (t) => {
  const { srv, kids: [ana, leo] } = await chatSetup(t, { n: 2 });
  const a = await abrir(t, srv, ana, '#/clan', PORTATIL);
  if (!a) return;
  const b = await abrir(t, srv, leo, '#/clan', PORTATIL);
  await b.locator('.clan-pie').waitFor();
  await a.locator('[data-tema="jugar"]').click({ delay: 10 });
  await a.locator('[data-frase="jugar.alguien-para-una-partida-de-cartas"]').click({ delay: 10 });
  await a.locator('.clan-pie [data-act="crear-sala"]').click({ delay: 10 });
  await a.waitForFunction(() => !location.hash.startsWith('#/clan'));
  await b.locator('.clan-partida [data-act="unirme"]').click({ delay: 10 });
  await b.waitForFunction(() => !location.hash.startsWith('#/clan'));
  await b.locator('button', { hasText: 'Sentarme' }).click({ delay: 10 });      // la entrada de siempre a una sala
  await a.getByText(leo.user.username).first().waitFor({ state: 'attached' });
  assert.deepEqual([...a.fallos, ...b.fallos], []);
});

test('escribir: solo si el profe lo enciende; lo feo no sale y el texto no se pierde', OPTS, async (t) => {
  const { srv, profe, kids: [ana, leo], desk } = await chatSetup(t, { n: 2 });
  const a = await abrir(t, srv, ana, '#/clan', PORTATIL);
  if (!a) return;
  await a.locator('.clan-pie').waitFor();
  assert.equal(await a.locator('.clan-escribir').count(), 0);
  await ok(profe.client.patch(desk, { textMode: 'own' }));
  const box = a.locator('.clan-escribir input');
  await box.waitFor();
  const b = await abrir(t, srv, leo, '#/clan', PORTATIL);
  await b.locator('.clan-pie').waitFor();
  await box.fill('llámame al 600 123 456'); await a.keyboard.press('Enter');
  await a.locator('.clan-pie__nota:visible').waitFor();
  assert.equal(await box.inputValue(), 'llámame al 600 123 456');
  await box.fill('nos vemos en el recreo'); await a.keyboard.press('Enter');
  await says(b, 'nos vemos en el recreo');
  assert.equal(await box.inputValue(), '');
  assert.equal(await b.locator('.clan-msj p', { hasText: '600' }).count(), 0);
  assert.deepEqual([...a.fallos, ...b.fallos], []);
});

test('quejarse, pedir hablar con el profe, callado y cerrado: se entiende y se puede seguir leyendo', OPTS, async (t) => {
  const { srv, profe, kids: [ana, leo], desk } = await chatSetup(t, { n: 2 });
  const a = await abrir(t, srv, ana, '#/clan', PORTATIL);
  if (!a) return;
  const b = await abrir(t, srv, leo, '#/clan', PORTATIL);
  await b.locator('[data-frase="saludos.hola-clan"]').click({ delay: 10 });
  await says(a, '¡Hola, clan!');
  await a.locator('.clan-msj__mas').click({ delay: 10 });
  await a.locator('[data-act="no-me-gusta"]').click({ delay: 10 });
  await a.locator('.clan-msj').waitFor({ state: 'detached' });      // deja de verlo
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM clan_reports WHERE user_id = ?').pluck().get(ana.id), 1);
  await a.locator('.clan-pie [data-act="ayuda"]').click({ delay: 10 });
  await a.locator('.modal button', { hasText: 'Sí, avísale' }).click({ delay: 10 });
  await a.locator('.modal button', { hasText: 'Vale' }).click({ delay: 10 }); await a.locator('.modal').waitFor({ state: 'detached' });
  assert.equal(await a.locator('.clan-msj.es-mio').count(), 0, 'no sale en el chat');
  await ok(profe.client.patch(`${desk}/students/${leo.id}`, { mute: 'always' }));
  await b.locator('.clan-pie.es-aviso').waitFor();
  assert.equal(await b.locator('.clan-frase').count(), 0);
  await b.locator('.clan-msj').first().waitFor();
  await ok(profe.client.post(`${desk}/close`, {}));
  await a.locator('.clan-pie.es-aviso').waitFor();
  assert.match(await a.locator('.clan-pie').textContent(), /Cerrado/);
  srv.setNow(spainMs('2027-01-12 18:00')); await a.reload();
  await a.locator('.clan-pie .clan-frase').first().waitFor();
  assert.deepEqual([...a.fallos, ...b.fallos], []);
});

test('tras un corte se va lo que el profe ha quitado, sin perder lo que se escribía; y el escudo de un aviso es pequeño', OPTS, async (t) => {
  const { srv, profe, clase, kids: [ana, leo], ws: [, wl], desk } = await chatSetup(t, { n: 2, own: true });
  const a = await abrir(t, srv, ana, '#/clan', PORTATIL);
  if (!a) return;
  await a.locator('.clan-pie').waitFor();
  const { id } = await say(wl, clase, 'own', 'esto lo quita el profe');
  await says(a, 'esto lo quita el profe');
  for (const level of [2, 3]) srv.services.clanChat.system(clase.id, { id: 'level', level });
  const shield = a.locator('.clan-aviso .clan-escudo');
  await shield.last().waitFor();
  const box = await shield.last().boundingBox();
  assert.ok(box.width > 20 && box.width < 50 && box.height < 50, JSON.stringify(box));
  await a.waitForTimeout(200); assert.equal(await shield.count(), 1, 'de dos niveles seguidos, el último');
  await a.locator('.clan-escribir input').fill('a medias');
  await a.context().setOffline(true); await a.evaluate(() => import('/js/core/ws.js').then(({ ws }) => ws.close?.()));
  srv.services.gateway?.closeUser?.(ana.id);
  await ok(profe.client.post(`${desk}/review`, { id, action: 'remove' }));
  await a.context().setOffline(false); await a.evaluate(() => import('/js/core/ws.js').then(({ ws }) => ws.connect?.()));
  await a.locator('.clan-msj p', { hasText: 'esto lo quita' }).waitFor({ state: 'detached', timeout: 15_000 });
  assert.equal(await a.locator('.clan-escribir input').inputValue(), 'a medias');
  void leo;
  assert.deepEqual(a.fallos, []);
});

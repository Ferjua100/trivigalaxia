// Lo que apaga los emotes (docs/EMOTES.md §7): los ajustes de cada cual y el interruptor del Panel del profe. En un navegador de verdad.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startCruciServer } from '../cruci-kit.js';
import { give } from '../emotes-kit.js';
import { abrir, OPTS } from '../navegador-kit.js';

const lee = (f) => readFileSync(new URL(`../../public/js/${f}`, import.meta.url), 'utf8');
const pantallas = (f) => new Set([...lee(f).match(/NOT_HERE = new Set\(\[([\s\S]*?)\]\)/)[1].matchAll(/'([^']+)'/g)].map(([, name]) => name));
const espera = async (dice) => { for (let i = 0; i < 40 && !(await dice()); i++) await new Promise((r) => setTimeout(r, 100)); return dice(); };

test('la ventana de emote nuevo no sale donde no sale la de un guía, ni en el ajedrez ni en las pizarras', () => {
  const aqui = pantallas('online/emote-news.js');
  for (const name of pantallas('online/guide-news.js')) assert.ok(aqui.has(name), name);
  for (const name of ['ajedrez-leccion', 'ajedrez-retos', 'torneo-ajedrez', 'pizarra-deberes', 'pizarra-crucigrama']) assert.ok(aqui.has(name), name);
  for (const name of aqui) assert.match(lee('core/routes.js'), new RegExp(`'${name}'`), `${name} existe`);
});

test('Ajustes: Quietos, No verlos y sin sonido se guardan en la cuenta y siguen al volver', OPTS, async (t) => {
  const srv = await startCruciServer(); t.after(() => srv.close());
  const ana = await srv.registerUser(), settings = async () => (await ana.client.get('/api/me')).body.settings ?? (await ana.client.get('/api/me')).body.me?.settings ?? (await ana.client.get('/api/me')).body.user?.settings;
  const page = await abrir(t, srv, ana, '#/ajustes', { width: 1366, height: 657 }); if (!page) return;
  const grupo = page.getByRole('radiogroup', { name: 'Emotes de los demás' });
  await grupo.waitFor({ timeout: 20_000 });
  assert.equal((await settings()).emotes, 'move');
  for (const [texto, valor] of [['Quietos', 'still'], ['No verlos', 'off']]) {
    await grupo.getByText(texto, { exact: true }).click();
    assert.ok(await espera(async () => (await settings()).emotes === valor), valor);
  }
  await page.getByRole('switch', { name: 'Sonido de los emotes' }).click();
  assert.ok(await espera(async () => (await settings()).emoteSounds === false));
  await page.reload();
  await grupo.waitFor({ timeout: 20_000 });
  assert.equal(await grupo.getByRole('radio', { checked: true }).innerText(), 'No verlos');
  assert.equal(await page.getByRole('switch', { name: 'Sonido de los emotes' }).isChecked(), false);
  assert.deepEqual(page.fallos, []);
});

test('Panel del profe: se apagan los emotes y, en Mi colección, se dice sin recargar que siguen ahí', OPTS, async (t) => {
  const srv = await startCruciServer(); t.after(() => srv.close());
  const profe = await srv.registerUser({ teacher: true }), ana = await srv.registerUser();
  give(srv, ana, 'risa'); srv.db.prepare('UPDATE owned_emotes SET seen_at = 1').run();
  const panel = await abrir(t, srv, profe, '#/panel', { width: 1366, height: 657 }); if (!panel) return;
  const page = await abrir(t, srv, ana, '#/coleccion?tipo=emotes', { width: 1366, height: 657 });
  await page.locator('.em-card[data-emote=risa]').waitFor({ timeout: 20_000 });
  const aviso = page.locator('.em-aviso'), llave = panel.getByRole('switch', { name: /Emotes y frases/ });
  assert.equal(await aviso.isVisible(), false);
  await llave.click({ timeout: 20_000 });
  await aviso.waitFor({ timeout: 10_000 });
  assert.match(await aviso.innerText(), /lo ha decidido tu profe/);
  assert.equal(await page.locator('.em-card[data-emote=risa].es-suyo').count(), 1);
  await llave.click();
  await aviso.waitFor({ state: 'hidden', timeout: 10_000 });
  assert.deepEqual([...panel.fallos, ...page.fallos], []);
});

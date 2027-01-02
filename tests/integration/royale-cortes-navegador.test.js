// Lo que ven dos niños cuando algo falla en plena batalla (docs/ROYALE-EN-LINEA.md §4): el juego abierto en otra pestaña, el servidor que se para de golpe, y recargar después.
import assert from 'node:assert/strict';
import test from 'node:test';
import { newClass } from '../deberes-kit.js';
import { OPTS } from '../navegador-kit.js';
import { conecta, hasta, muere, servidorEnLinea } from '../royale-linea-kit.js';
import { entra } from '../royale-pagina-kit.js';

const marcoDe = (page) => page.frames().find((f) => f !== page.mainFrame() && !f.isDetached());
const van = (marco, mas = 0) => marco.waitForFunction((n) => window.__MR.router.current === 'onlineBattle' && window.__MR_BATTLE?.engine.state.tick > n, mas, { timeout: 45_000 });
const momento = (marco) => marco.evaluate(() => window.__MR_BATTLE.engine.state.tick);
const lee = (marco, texto, ms = 20_000) => marco.waitForFunction((t) => document.body.innerText.includes(t), texto, { timeout: ms });

test('«Jugar aquí» sigue la batalla; y si el servidor se para de golpe, se dice, no cuenta y se puede volver a jugar', { ...OPTS, timeout: 115_000 }, async (t) => {
  const srv = await servidorEnLinea(t), { group, students } = await newClass(srv, { people: 2 }), linea = srv.services.royaleLinea;
  const dos = [await entra(t, srv, students[0]), await entra(t, srv, students[1])]; if (dos.includes(null)) return;
  const marcos = dos.map(([, marco]) => marco);
  const busca = async () => { await Promise.all(marcos.map((m) => m.locator('button', { hasText: 'Buscar rival' }).first().click())); await Promise.all(marcos.map((m) => van(m, 90))); };
  await hasta(() => linea.aulas.get(group.id)?.gente.size === 2, 'los dos'); await busca();

  await conecta(srv, students[0], { entra: false });
  await marcos[0].locator('button', { hasText: 'Jugar aquí' }).first().click({ timeout: 15_000 });
  await van(marcos[0], await momento(marcos[1])); const iban = await momento(marcos[1]); await van(marcos[1], iban + 60);
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM royale_encargos').pluck().get(), 0, 'nadie ha perdido por cambiar de pestaña');

  muere(srv, group.id);
  await Promise.all(marcos.map((m) => lee(m, 'La partida se ha perdido por un fallo nuestro. No cuenta.')));
  for (const m of marcos) assert.equal(await m.evaluate(() => window.__MR.router.current + String(window.__MR.store.get().online.pending)), 'onlinenull');
  await Promise.all(marcos.map((m) => m.locator('button', { hasText: 'Buscar rival' }).first().waitFor({ timeout: 15_000 }))); await busca();

  muere(srv, group.id); await dos[1][0].reload();
  await dos[1][0].waitForFunction(() => document.querySelector('.royale__marco')?.contentWindow?.__MR?.router?.current, null, { timeout: 30_000 });
  await lee(marcoDe(dos[1][0]), 'Ha sido un fallo nuestro');
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM royale_encargos').pluck().get(), 0);
});

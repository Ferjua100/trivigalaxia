// Operation Royale en línea en dos navegadores de verdad, a la medida del portátil del cole (docs/ROYALE-EN-LINEA.md): entran sin teclear código ni apodo, se ven, se buscan y juegan la misma batalla.
import assert from 'node:assert/strict';
import test from 'node:test';
import { newClass } from '../deberes-kit.js';
import { OPTS } from '../navegador-kit.js';
import { hasta, servidorEnLinea } from '../royale-linea-kit.js';
import { entra } from '../royale-pagina-kit.js';

test('dos de la misma clase entran, se ven, se encuentran y juegan; el servidor lleva la misma batalla', { ...OPTS, timeout: 110_000 }, async (t) => {
  const srv = await servidorEnLinea(t), { group, students } = await newClass(srv, { people: 2 }), linea = srv.services.royaleLinea;
  const dos = [await entra(t, srv, students[0]), await entra(t, srv, students[1])]; if (dos.includes(null)) return;
  const marcos = dos.map(([, marco]) => marco), apodos = () => linea.aulas.get(group.id).apodos();
  await hasta(async () => (await marcos[0].locator('body').innerText()).includes(apodos().get(`u${students[1].id}`)), 'que la primera vea a la segunda');
  const mapa = dos[0][0].locator('.royale [data-act=mapa]'); assert.ok(await mapa.isVisible(), '«Volver al mapa», en la sala');
  await marcos[0].locator('button', { hasText: 'Buscar rival' }).first().click(); await marcos[0].locator('.ol-cancel').waitFor(); assert.ok(await mapa.isHidden(), 'y buscando no estorba');
  await dos[0][0].keyboard.press('Escape'); await marcos[0].locator('button', { hasText: 'Buscar rival' }).first().waitFor(); await hasta(() => mapa.isVisible(), 'que vuelva el botón');
  await Promise.all(marcos.map((marco) => marco.locator('button', { hasText: 'Buscar rival' }).first().click()));
  await Promise.all(marcos.map((marco) => marco.waitForFunction(() => window.__MR_BATTLE?.engine.state.tick > 190, null, { timeout: 60_000 })));
  assert.ok(await mapa.isHidden(), 'ni en la batalla');
  const { arbitro } = linea.aulas.get(group.id), [{ ruta }] = arbitro.fotos(), B = arbitro.batalla(ruta);
  assert.ok(B.motor.state.tick > 100, `el servidor va por ${B.motor.state.tick}`); assert.ok(B.huellas.size >= 1); assert.deepEqual(B.raras, {}, 'las dos pantallas van como el servidor');
  assert.deepEqual(dos.map(([page]) => page.fallos), [[], []]);
});

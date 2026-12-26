// Ajedrez · TRES PERSONAS, cada una en su navegador, contra el servidor de verdad (docs/AJEDREZ.md §17.4 y §18): Nora (blancas) y Leo juegan y Sara mira.
// Todo se hace desde la pantalla, tocando. FOTOS=<carpeta> deja capturas (ESCALA=2, al doble); PUERTO=n, en ese puerto.
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { OPTS, hasta, monta } from '../ajedrez-tres-kit.js';

test('hasta el mate, con alguien mirando; «Haz tú el mate»; ¡Otra! con los colores cambiados; rendirse; y la cuenta de la mesa', OPTS, async (t) => {
  const s = await monta(t); if (!s) return;
  const [nora, leo, sara] = s.pages;
  await s.abre();
  await s.sigue('e2e4 e7e5 f1c4 b8c6');
  assert.deepEqual(await s.tablero(nora), await s.tablero(leo)); assert.deepEqual(await s.tablero(nora), await s.tablero(sara));
  // quien mira no mueve ni propone; ve quién juega; y a quien juega se le dice que hay alguien
  assert.equal(await sara.locator('.aj-mesa [data-act=acabar]').isVisible(), false); await sara.locator('.aj-mesa [data-c="d2"]').click(); await sara.locator('.aj-mesa [data-c="d4"]').click(); await sara.waitForTimeout(300);
  assert.equal(s.game().moves, 'e2e4e7e5f1c4b8c6'); await nora.toca('[data-act=mirones]'); assert.match(await nora.locator('.aj-panel').innerText(), /Sara/); await nora.keyboard.press('Escape'); await s.foto('mirando');
  await s.sigue('d1h5 g8f6 h5f7'); await s.final();
  assert.deepEqual(await Promise.all(s.pages.map((p) => p.locator('h1').innerText())), ['¡Has ganado!', 'Ha ganado Nora', 'Ha ganado Nora']);
  for (const p of s.pages) await p.dice(/Jaque mate con la dama/); await s.foto('mate');
  await leo.toca('[data-act=mate]'); await leo.locator('.fi-mate [data-c="h5"]').click(); await leo.locator('.fi-mate [data-c="f7"]').click(); await leo.waitForFunction(() => /¡Jaque mate!/.test(document.querySelector('.fi-mate .aj-aviso')?.textContent)); await leo.keyboard.press('Escape'); await leo.waitForSelector('.fi-mate', { state: 'detached' });
  await nora.toca('[data-act=otra]'); await leo.dice(/Nora quiere otra/); await leo.toca('[data-act=otra]');
  await Promise.all(s.pages.map((p) => p.waitForSelector('.aj-mesa[data-jugadas="0"]')));
  const top = (p) => p.evaluate(() => document.querySelector('.aj-mesa [data-c]').dataset.c);
  assert.deepEqual([await top(nora), await top(leo)], ['h1', 'a8'], 'ahora Leo lleva blancas');
  for (const [p, move] of [[leo, 'd2d4'], [nora, 'd7d5'], [leo, 'c2c4'], [nora, 'e7e6']]) await s.juega(p, move);
  await s.acaba(nora, 'rendirme'); await nora.dice(/Perder una pieza no es perder la partida/); await nora.waitForTimeout(700); await nora.toca('[data-act=rendirme-si]'); await s.final();
  assert.equal(await leo.locator('h1').innerText(), '¡Has ganado!'); await nora.dice(/Ha ganado Leo/); await leo.dice(/Nora se ha rendido/); await nora.dice(/Vais 1 a 1/); await s.foto('rendirse');
  assert.deepEqual(s.guardadas(0).map((g) => [g.result, g.reason]), [['won', 'mate'], ['lost', 'resign']]); assert.deepEqual(s.guardadas(2), []); s.bien();
});

test('tablas: propuestas, rechazadas y aceptadas; y la repetición, con su aviso', OPTS, async (t) => {
  const s = await monta(t); if (!s) return;
  const [nora, leo, sara] = s.pages;
  await s.abre({ time: 'none' }); await s.sigue('e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7');
  await s.acaba(nora, 'tablas'); await nora.dice(/Se lo hemos dicho a Leo/); await leo.dice(/Nora ofrece tablas/); await s.foto('propone'); assert.equal(await sara.locator('.aj-aviso [data-act=si]').count(), 0);
  await leo.toca('.aj-aviso [data-act=no]'); await nora.dice(/Leo prefiere seguir/); await s.foto('rechaza');
  await nora.toca('.aj-mesa [data-act=acabar]'); assert.match(await nora.locator('.aj-opcion[data-act=tablas]').innerText(), /Dentro de unas jugadas/); await nora.waitForTimeout(700); await nora.toca('.aj-panel [data-act=seguir]');
  await s.acaba(leo, 'tablas'); await nora.dice(/Leo ofrece tablas/); await s.juega(nora, 'f1e1'); await leo.waitForFunction(() => !document.querySelector('.aj-aviso [data-act=si]')); assert.equal(s.game().end, null, 'mover es decir que no');
  // una propuesta aceptada
  await s.sigue('b7b5 a4b3 d7d6'); s.room().engine.t.state = { ...s.room().engine.t.state, last: { draw: [null, null], later: [null, null] } };      // como si ya hubieran pasado las 10 jugadas entre una propuesta y otra
  await s.juega(nora, 'c2c3'); await s.acaba(leo, 'tablas'); await nora.dice(/Leo ofrece tablas/); await nora.toca('.aj-aviso [data-act=si]'); await s.final();
  for (const p of s.pages) await p.dice(/Tablas[^]*(empat|decidido)/i); await s.foto('tablas');
  for (const p of [nora, leo]) await p.toca('[data-act=otra]'); await Promise.all(s.pages.map((p) => p.waitForSelector('.aj-mesa[data-jugadas="0"]')));
  const vuelta = [[leo, 'g1f3'], [nora, 'g8f6'], [leo, 'f3g1'], [nora, 'f6g8']];
  for (const [p, move] of vuelta) await s.juega(p, move);
  for (const p of [nora, leo]) await p.dice(/Si se repite otra vez, tablas/); await s.foto('repeticion');
  for (const [p, move] of vuelta) await s.juega(p, move);
  await s.final(); for (const p of s.pages) await p.dice(/La misma posición, tres veces/); s.bien();
});

test('se acaba el tiempo: gana la otra persona, y nadie lo dice antes que el servidor', OPTS, async (t) => {
  const s = await monta(t, { timings: { gameScale: 0.1 } }); if (!s) return;      // 5 minutos son 30 s; la primera jugada, 12 s
  const [nora, leo] = s.pages;
  await s.abre({ time: '5+0' }); await s.sigue('e2e4 e7e5 g1f3 b8c6');
  await nora.waitForFunction(() => /Hay tiempo/.test(document.querySelector('.aj-aviso').innerText)); await s.foto('poco-tiempo');
  await Promise.all(s.pages.map((p) => p.waitForSelector('.cla-final', { timeout: 60_000 })));
  await nora.dice(/Ha ganado Leo/); await leo.dice(/A Nora se le ha acabado el tiempo/); assert.equal(await leo.locator('h1').innerText(), '¡Has ganado!'); await s.foto('tiempo'); s.bien();
});

test('perder internet y volver, en mi turno y en el ajeno; el servidor se reinicia a mitad; y salir es rendirse', OPTS, async (t) => {
  const s = await monta(t); if (!s) return;
  const [nora, leo, sara] = s.pages;
  await s.abre(); await s.sigue('e2e4 e7e5');
  // en mi turno: el tablero sigue, se dice, y al volver se juega
  await s.corta(0); await nora.dice(/Volviendo a conectar/); await leo.dice(/Volviendo…/); await s.foto('sin-red');
  assert.deepEqual(await nora.evaluate(() => { const [banda, rival] = ['.sala-banner', '.aj-arriba'].map((c) => document.querySelector(c).getBoundingClientRect()); return [banda.height > 0, banda.bottom <= rival.top + 2 || banda.right <= rival.left || banda.left >= rival.right]; }), [true, true], 'la banda no tapa a la otra persona ni su reloj');
  const bank = s.room().engine.t.clock.bank?.[0];
  await s.vuelve(0); await hasta(() => [...s.room().members.values()].find((m) => m.userId === s.who[0].id).connected, 'Nora no vuelve', 40_000); await leo.waitForFunction(() => !/Volviendo…/.test(document.querySelector('.aj-arriba').innerText));
  await s.juega(nora, 'g1f3'); assert.ok(bank === undefined || s.room().engine.t.clock.bank[0] < bank, 'su reloj no se ha parado');
  // en el ajeno: Nora no está mientras Leo mueve; al volver, lo ve
  await s.corta(0); await leo.dice(/Volviendo…/); await s.juega(leo, 'b8c6', { all: [leo, sara] }); await s.vuelve(0); await nora.waitForSelector('.aj-mesa[data-jugadas="4"]', { timeout: 40_000 }); await hasta(() => [...s.room().members.values()].find((m) => m.userId === s.who[0].id).connected, 'Nora no vuelve');
  assert.deepEqual(await s.tablero(nora), await s.tablero(leo));
  await s.juega(nora, 'f1c4');
  // reinicio
  const before = s.game().moves; await s.reinicia(); await hasta(() => s.room()?.phase === 'playing', 'la mesa no vuelve', 60_000); assert.equal(s.game().moves, before);
  await Promise.all(s.pages.map((p) => p.waitForFunction(() => document.querySelector('.aj-mesa')?.dataset.fase === 'playing' && document.querySelector('.sala-banner')?.hidden !== false, null, { timeout: 60_000 }))); await s.foto('reinicio');
  await s.sigue('f8c5 c2c3 g8f6');
  // irse: gana quien se queda, y quien sale cobra lo suyo como si se rindiera
  await leo.toca('.es-salir'); await leo.waitForSelector('.modal'); assert.match(await leo.locator('.modal').innerText(), /Si sales ahora, gana Nora/); await s.foto('salir'); await leo.toca('.modal [data-act=salir]'); await leo.waitForSelector('.ma');
  await s.final([nora, sara]); assert.equal(await nora.locator('h1').innerText(), '¡Has ganado!'); await nora.dice(/Leo se ha (rendido|ido)/); assert.deepEqual(s.guardadas(1).map((g) => [g.result, g.reason]), [['lost', 'resign']]); s.bien();
});

test('45 segundos a solas, de reloj: antes no se puede terminar; después, quien se queda elige', OPTS, async (t) => {
  const s = await monta(t); if (!s) return;
  const [nora, leo, sara] = s.pages;
  await s.abre(); await s.sigue('e2e4 e7e5 g1f3'); const at = Date.now(); await leo.context().close();      // cierra la pestaña
  await nora.dice(/Volviendo…/); await nora.waitForTimeout(20_000); assert.equal(await nora.locator('.aj-aviso [data-act=terminar]').count(), 0); await nora.screenshot({ path: process.env.FOTOS ? path.join(process.env.FOTOS, 'solas-antes.png') : undefined });
  await nora.waitForSelector('.aj-aviso [data-act=terminar]', { timeout: 40_000 }); const took = Date.now() - at; assert.ok(took >= 44_000 && took < 58_000, `han sido ${took} ms`);
  if (process.env.FOTOS) await nora.screenshot({ path: path.join(process.env.FOTOS, 'solas-45.png') });
  await nora.toca('.aj-aviso [data-act=terminar]'); await s.final([nora, sara]); await nora.dice(/¡Has ganado!/); await nora.dice(/Leo se ha ido/); s.pages.splice(1, 1); s.bien();
});

test('dejarla para otro día, con el servidor apagado entre medias, y seguirla', OPTS, async (t) => {
  const s = await monta(t); if (!s) return;
  const [nora, leo, sara] = s.pages;
  await s.abre({ color: 'b' });      // Nora, negras
  for (const [p, move] of [[leo, 'e2e4'], [nora, 'c7c5'], [leo, 'g1f3'], [nora, 'd7d6'], [leo, 'd2d4']]) await s.juega(p, move);
  await s.acaba(leo, 'otro-dia'); await nora.dice(/Leo propone seguir otro día/); await nora.toca('.aj-aviso [data-act=si]'); await s.final(); for (const p of [nora, leo]) await p.dice(/Guardada[^]*Partidas/); await s.foto('guardada');
  for (const p of s.pages) { await p.toca('.cla-final [data-act=salir]'); await p.waitForSelector('.ma'); }
  await s.reinicia(); for (const p of s.pages) await p.reload();
  await nora.waitForSelector('.ma'); await nora.dice(/guardada|Seguir/i); await s.foto('menu-guardada');
  await nora.ir('/clasicos/mias', '.ma-partidas [data-act=seguir-ajedrez]'); await nora.toca('[data-act=seguir-ajedrez]'); await nora.waitForSelector('.cr-guardada'); await nora.toca('.cla-pie [data-act=crear]'); await nora.waitForSelector('.es-guardada .aj-tablero');
  await hasta(async () => /Invitar a Leo/.test(await nora.locator('.es-invitar .btn').first().innerText()), 'no sale su invitación'); await nora.toca('.es-invitar .btn'); await leo.waitForSelector('.onglobal-invite'); await leo.toca('.onglobal-invite [data-act=unirme]'); await leo.waitForSelector('.es-guardada .aj-tablero'); await s.foto('seguir-sala');
  s.code = (await nora.locator('.cla-letras').innerText()).replace(/\s/g, ''); await nora.toca('[data-act=empezar]'); await s.mesa([nora, leo]);
  assert.equal(s.game().moves, 'e2e4c7c5g1f3d7d6d2d4'); assert.equal(await nora.evaluate(() => document.querySelector('.aj-mesa [data-c]').dataset.c), 'h1', 'Nora sigue con negras');
  const all = [nora, leo]; for (const [p, move] of [[nora, 'c5d4'], [leo, 'f3d4'], [nora, 'g8f6'], [leo, 'b1c3']]) await s.juega(p, move, { all });
  await s.acaba(leo, 'rendirme'); await leo.waitForTimeout(700); await leo.toca('[data-act=rendirme-si]'); await s.final(all);
  for (const i of [0, 1]) assert.deepEqual(s.guardadas(i).map((g) => [g.reason, g.plies]), [['resign', 9]], 'la guardada ya no está'); void sara; s.bien();
});

test('cuatro buscan rival a la vez: dos tableros, sin esperar', OPTS, async (t) => {
  const s = await monta(t, { people: ['Nora', 'Leo', 'Sara', 'Hugo'] }); if (!s) return;
  for (const p of s.pages) await p.ir('/ajedrez', '.ma .cla-hero');
  const at = Date.now(); await Promise.all(s.pages.map((p) => p.toca('[data-act=rapida]'))); await s.mesa(); t.diagnostic(`en la mesa a los ${Date.now() - at} ms`);
  const codes = await Promise.all(s.pages.map((p) => p.evaluate(() => location.hash.split('/').pop()))); assert.equal(new Set(codes).size, 2); for (const code of new Set(codes)) assert.equal(codes.filter((x) => x === code).length, 2);
  await s.foto('rapida'); s.bien();
});

test('se apaga el ajedrez desde el panel con una partida empezada: esa termina, sin revancha, y ya no se crean más; las cartas siguen', OPTS, async (t) => {
  const s = await monta(t, { people: ['Nora', 'Leo', 'Marta'], teacher: 'Marta' }); if (!s) return;
  const [nora, leo, marta] = s.pages; s.pages.pop(); await s.abre(); await s.sigue('e2e4 e7e5');
  await marta.ir('/panel'); await marta.getByRole('switch', { name: /^Ajedrez/ }).click(); await hasta(() => !s.srv.services.control.isModeOn('chess'), 'el interruptor no se guarda');
  if (process.env.FOTOS) await marta.screenshot({ path: path.join(process.env.FOTOS, 'panel.png') });
  await s.sigue('f1c4 b8c6 d1h5 g8f6 h5f7'); await s.final(); await nora.dice(/¡Has ganado!/); await s.foto('apagado-final');
  await nora.locator('[data-act=otra]').click(); await nora.waitForFunction(() => /ha apagado este modo/.test(document.body.innerText)); await s.foto('apagado-otra'); await nora.waitForTimeout(3000); assert.equal(await nora.locator('.aj-mesa').count(), 0, 'no hay revancha');
  await leo.ir('/ajedrez'); await leo.dice(/descansando/); await leo.ir('/clasicos', '.cla-hero'); await s.foto('apagado'); assert.ok(!/El de siempre\. Y si no sabes/.test(await leo.locator('#view').innerText())); s.bien();
});

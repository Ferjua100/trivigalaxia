// La rueda y la burbuja comunes a todas las salas (public/js/ui/emotes.js, docs/EMOTES.md §3 y §4) y lo que mandan los cuatro clientes (docs/API.md §20.2.9).
// En un navegador de verdad, sin servidor: sin Playwright se salta. En las salas, tests/integration/emotes-navegador.test.js y las pruebas de cada una.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EMOTES as EMOJIS, QUICK_PHRASES } from '../../shared/constants.js';
import { DEFAULT_WHEEL, findEmote } from '../../shared/emotes.js';
import { OPTS } from '../navegador-kit.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
let web = null, browser = null, page = null;
before(async () => {
  if (OPTS.skip) return;
  const port = await new Promise((ok, no) => { const s = net.createServer(); s.on('error', no); s.listen(0, '127.0.0.1', () => { const { port: p } = s.address(); s.close(() => ok(p)); }); }), url = `http://localhost:${port}/dev/emotes.html`;
  web = spawn(process.execPath, ['tools/dev-static.mjs', String(port)], { cwd: ROOT, stdio: 'ignore' });
  for (let n = 0; n < 80 && !(await fetch(url).then((r) => r.ok, () => false)); n++) await new Promise((r) => setTimeout(r, 100));
  const { chromium } = createRequire(path.join(process.env.PLAYWRIGHT_DIR ?? ROOT, '/'))('playwright');
  browser = await chromium.launch().catch(() => null);
  if (!browser) return;
  page = await browser.newPage({ viewport: { width: 1366, height: 657 }, reducedMotion: 'reduce' });
  await page.goto(url);
  // `pon(opciones)`: una rueda nueva, con su hora. `ve()`: lo que se ve y lo que está apagado. `sale`: lo que se ha mandado
  await page.evaluate(async () => {
    const { EmoteWheel, emoteBubbles, tableSends } = await import('/js/ui/emotes.js');
    const { useCss } = await import('/js/core/dom.js'); await useCss('/css/base.css');   // su [hidden] manda sobre todo
    let rueda = null;
    window.P = {
      hora: 1000, sale: [], emoteBubbles, tableSends,
      pon(o) { rueda?.destroy(); P.sale.length = 0; document.body.replaceChildren(rueda = EmoteWheel({ variant: 'panel', wheel: null, now: () => P.hora, onEmote: (e) => P.sale.push(e.id ?? e.viejo), onPhrase: (i) => P.sale.push(`frase ${i}`), ...o })); return P.ve(); },
      ve() { const b = [...rueda.querySelectorAll('.emote-b')]; return { hay: b.length, apagados: b.flatMap((x, i) => (x.getAttribute('aria-disabled') === 'true' ? [i] : [])), sinTocar: b.filter((x) => x.disabled).length, frases: rueda.querySelectorAll('.sala-tray__phrase').length }; },
      cambia(o) { rueda.update(o); return P.ve(); },
      toca(i) { rueda.querySelectorAll('.emote-b, .sala-tray__phrase')[i].click(); return [...P.sale]; },
      get rueda() { return rueda; },
    };
  });
});
after(async () => { await browser?.close(); web?.kill(); });
const prueba = (name, fn) => test(name, OPTS, async (t) => (page ? fn(t) : t.skip('Playwright no tiene navegador')));
const en = (fn, arg) => page.evaluate(fn, arg);
const TODO = { hay: 8, apagados: [], sinTocar: 0, frases: 8 }, RISA = 1;

prueba('salen siempre los ocho y las frases, y se apaga lo que diga el momento', async () => {
  for (const moment of [undefined, null, {}]) assert.deepEqual(await en((m) => P.pon({ moment: m }), moment), TODO, 'un servidor anterior no lo manda: nada apagado');
  assert.deepEqual(await en(() => P.pon({ moment: { calma: true } })), { ...TODO, apagados: [RISA] }, 'de los emojis de siempre, en la calma solo se para la risa');
  assert.deepEqual(await en(() => P.cambia({ moment: {} })), TODO, 'y vuelve con la instantánea siguiente');
  assert.deepEqual(await en(() => P.pon({ moment: { delante: true }, wheel: ['choca', 'risa', 'llanto', 'jaque', 'hola', 'mascuatro', 'sueno', 'encanta'] })), { ...TODO, apagados: [1, 2, 3, 5, 6] }, 'con los emotes de la rueda, los que pican');
});

prueba('las frases, detrás del botón del centro y con su vuelta: el foco no se pierde', async () => {
  const ves = () => en(() => ['.emote-rueda', '.sala-tray__phrases'].map((x) => P.rueda.querySelector(x).getClientRects().length > 0));
  await en(() => P.pon({ wheel: undefined })); await page.waitForFunction(() => P.rueda.querySelector('.emote-b').dataset.em === 'choca');
  assert.deepEqual(await en(() => [...P.rueda.querySelectorAll('.emote-b')].map((b) => b.getAttribute('aria-label'))), DEFAULT_WHEEL.map((id) => findEmote(id).name), 'sin decir cuáles, los de quien juega; y cada botón dice su nombre');
  assert.deepEqual(await ves(), [true, false]);
  await page.click('.emote-rueda__c'); assert.deepEqual(await ves(), [false, true]); assert.equal(await en(() => document.activeElement.className), 'sala-tray__phrase');
  await page.click('.emote-volver'); assert.deepEqual(await ves(), [true, false]); assert.ok(await en(() => document.activeElement.matches('.emote-b')));
});

prueba('con el teclado: las flechas dan la vuelta, el señalado se mueve y dice su nombre, y al dejarlo se para', async () => {
  await en(() => { P.pon({ wheel: ['choca', 'risa', 'llanto', 'jaque', 'hola', 'mascuatro', 'sueno', 'encanta'] }); }); await page.mouse.move(1300, 640); await page.keyboard.press('Tab'); await en(() => P.rueda.querySelector('.emote-b').focus());
  const mira = () => en(() => [document.activeElement.dataset.em, document.querySelector('.emote-nombre.se-ve')?.textContent, document.querySelectorAll('.emote-b.es-vivo').length]);
  const vivo = () => page.waitForFunction(() => document.activeElement.matches('.es-vivo'));
  await vivo(); assert.deepEqual(await mira(), ['choca', findEmote('choca').name, 1]);
  await page.keyboard.press('ArrowRight'); await vivo(); assert.deepEqual(await mira(), ['risa', findEmote('risa').name, 1], 'uno solo cada vez');
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await vivo(); assert.deepEqual(await mira(), ['encanta', findEmote('encanta').name, 1]);
  await page.keyboard.press('Enter'); assert.deepEqual(await en(() => P.sale), ['encanta']);
});

prueba('la calma con hora se acaba sola, sin que llegue nada', async () => {
  assert.deepEqual(await en(() => P.pon({ moment: { calma: true, hasta: P.hora + 200 } })), { ...TODO, apagados: [RISA] });
  assert.deepEqual(await en(async () => { P.hora += 200; await new Promise((ok) => { setTimeout(ok, 350); }); return P.ve(); }), TODO);
});

prueba('uno apagado no se manda ni pierde el foco; los demás y las frases, sí', async () => {
  assert.deepEqual(await en(async () => {
    P.pon({ moment: { calma: true } });
    const risa = P.rueda.querySelectorAll('.emote-b')[1]; risa.focus();
    const out = [P.toca(1), document.activeElement === risa, P.toca(2)];
    await new Promise((ok) => { setTimeout(ok, 400); });
    return [...out, P.toca(8)];
  }), [[], true, [2], [2, 'frase 0']]);
});

prueba('en «Dibuja y adivina», solo los ánimos y ninguna frase', async () => {
  assert.deepEqual(await en(() => P.pon({ moment: { solo: 'animos' } })), { hay: 3, apagados: [], sinTocar: 0, frases: 0 });
  assert.equal(await en(() => P.rueda.querySelectorAll('button').length), 3, 'y no quedan escondidas');
  assert.deepEqual(await en(() => [...P.rueda.querySelectorAll('.emote-b')].map((b) => b.dataset.id)), ['👍', '💪', '❤️']);
  assert.deepEqual(await en(() => P.cambia({ moment: {} })), TODO, 'al tirar el dado vuelven todos');
  assert.equal((await en(() => P.pon({ moment: { solo: 'nada' } }))).hay, 0);
  await en(() => P.pon({ moment: { solo: 'animos' }, wheel: ['risa', 'llanto', 'jaque', 'hola', 'mascuatro', 'sueno', 'baile', 'aplauso'] }));
  assert.deepEqual(await en(() => [...P.rueda.querySelectorAll('.emote-b')].map((b) => b.dataset.em)), ['choca', 'animo', 'encanta'], 'aunque en su rueda no haya ninguno, salen los que tiene todo el mundo');
});

prueba('las burbujas: una por persona, la nueva quita la anterior, y se van solas', async () => {
  const r = await en(async () => {
    const box = document.createElement('div'); document.body.replaceChildren(box); box.textContent = 'cara'; const see = () => [...document.querySelectorAll('.sala-emote')].map((x) => x.textContent);
    const flota = P.emoteBubbles({ anchor: (id) => (id === 'p1' ? box : null), name: () => 'Leo', muted: (id) => id === 'p9' }), out = [];
    flota.show({ playerId: 'p1', kind: 'emote', i: 2 }); flota.show({ playerId: 'p1', kind: 'phrase', i: 1 }); flota.show({ playerId: 'p2', kind: 'emote', i: 0 }); out.push(see());
    out.push([flota.show({ playerId: 'p9', kind: 'emote', i: 0 }), flota.show({ playerId: 'p3', kind: 'emote', i: 99 }), flota.show({ playerId: 'p3', kind: 'texto', i: 0 })]);
    flota.clear('p1'); out.push(see()); flota.destroy(); out.push(see());
    const dentro = P.emoteBubbles({ look: 'cartas', anchor: () => box, ms: 120 }); dentro.show({ from: 'p1', kind: 'emote', id: '😮' }); dentro.show({ from: 'p1', kind: 'emote', id: '🎉', em: 'uno-que-no-existe' });
    out.push([...box.querySelectorAll('.cme__gesto.is-emoji')].map((x) => x.textContent)); await new Promise((ok) => { setTimeout(ok, 250); }); out.push(box.children.length);
    return out;
  });
  assert.deepEqual(r, [[QUICK_PHRASES[1], `Leo: ${EMOJIS[0]}`], [false, false, false], [`Leo: ${EMOJIS[0]}`], [], ['🎉'], 0]);
});

prueba('los cuatro clientes mandan el emoji de siempre y, si hay emote, también su id; y «no ver sus emotes»', async () => {
  const sent = await en(async () => {
    const [{ ws }, { roomClient: rc }, { cruciRooms: cr }, { boardRooms: br }, { tables }] = await Promise.all(['core/ws', 'online/room-client', 'online/cruci-client', 'online/board-client', 'online/tables-client'].map((f) => import(`/js/${f}.js`)));
    const out = []; ws.send = (t, data) => { const { rid, ...rest } = JSON.parse(JSON.stringify(data)); out.push([t, rest]); return true; };
    const go = (promise) => { promise?.catch?.(() => {}); };
    for (const c of [rc, cr]) { c.emote(0); c.emote(0, { em: 'choca', to: 'p2' }); c.phrase(3); go(c.mute('p2', true)); }
    br.emote('emote', 0); br.emote('emote', 0, { em: 'choca', to: 'p2' }); br.emote('phrase', 3); go(br.mute('p2', false));
    const { onEmote, onPhrase } = P.tableSends((...what) => go(tables.emote(...what)));
    onEmote({ viejo: 0 }); onEmote({ viejo: 0, id: 'choca' }); onPhrase(3); go(tables.mute('p2'));
    return out;
  });
  const three = (t) => [[t, { kind: 'emote', i: 0 }], [t, { kind: 'emote', i: 0, em: 'choca', to: 'p2' }], [t, { kind: 'phrase', i: 3 }]];
  assert.deepEqual(sent, [
    ...three('emote'), ['room_mute', { playerId: 'p2', on: true }], ...three('cw_emote'), ['cw_mute', { playerId: 'p2', on: true }], ...three('bd_emote'), ['bd_mute', { playerId: 'p2', on: false }],
    ['tb_emote', { kind: 'emote', id: '👍' }], ['tb_emote', { kind: 'emote', id: '👍', em: 'choca' }], ['tb_emote', { kind: 'phrase', id: QUICK_PHRASES[3] }], ['tb_mute', { id: 'p2', on: true }],
  ]);
});

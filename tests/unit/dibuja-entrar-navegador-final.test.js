// «Dibuja y adivina», el final y la galería (docs/DIBUJA.md §3.6, §6.1 y §14.3), en un navegador: quién ha ganado, dicho a cada cual, lo mejor de la partida, los dibujos de uno en uno y sin
// decir de quién son, avisar de uno y «¡Otra!». Las mesas son las de tests/fixtures/dibuja-ejemplos.js, cambiadas para cada final. Sin Playwright, solo la primera.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXAMPLES } from '../fixtures/dibuja-ejemplos.js';
import { O, clase, garabato, tocable } from './dibuja-entrar-navegador-kit.js';

const text = (p, sel = '.dib-final') => p.locator(sel).first().innerText(), copy = (name, change = () => {}) => { const m = structuredClone(EXAMPLES[name]); change(m); return m; };
const foto = async (p, name) => { if (process.env.FOTOS) await p.screenshot({ path: `${process.env.FOTOS}/${name}.png` }); };
const TEAMS = 'final · por equipos · goal', win = (m, seats, reason) => { m.final.winners = m.state.end.winners = seats; m.final.reason = m.state.end.reason = reason; m.state.end.team = seats.length === m.people.length ? null : m.state.teams.findIndex((t) => t.seats.includes(seats[0])); };
const mine = (m) => m.you.seat, rival = (m) => win(m, m.state.teams.find((t) => !t.seats.includes(m.you.seat)).seats, 'goal');

test('los finales: a cada cual, lo suyo; y nunca quién ha quedado detrás', O, async (t) => {
  const c = await clase(t, { people: 1 }), ends = [
    ['he ganado', copy(TEAMS, (m) => win(m, m.state.teams[0].seats, 'goal')), [/¡Las Ceras han\s+llegado al marco!/, /¡Bien jugado, equipo!/], false],
    ['ha ganado el otro equipo', copy(TEAMS, (m) => { rival(m); m.state.log = Array.from({ length: 5 }, (_, i) => ({ ...m.state.log[0], n: i + 1, all: i > 2, ok: true, team: i > 2 ? 4 - i : null, drawers: i > 2 ? [0, 1] : [mine(m)] })); }), [/¡Los Rotus|¡Las Ceras/, /Habéis acertado 4\. ¿La revancha\?/], true],
    ['y el profe va cerrando', copy(TEAMS, (m) => { rival(m); m.draw.enough = true; }), [/Hasta aquí por hoy/], true],
    ['empate', copy(TEAMS, (m) => win(m, [0, 1, 2, 3], 'tie')), [/¡Empate!/, /igual de lejos/], false],
    ['juntos', copy(TEAMS, (m) => win(m, [0, 1, 2, 3], 'together')), [/¡Al marco, y todos juntos!/], false],
    ['a dúo', copy('final · a dúo · duo', (m) => { m.state.hits = [4, 3]; }), [/habéis sacado 7/, /¡Qué bien os entendéis!/], false],
    ['todos contra todos', copy('final · todos contra todos · points', (m) => { m.state.you.points = 8; m.final.winners = m.state.end.winners = [m.people.find((x) => x.seat !== m.you.seat).seat]; }), [/más puntos!/, /Tú, 8 puntos\. ¡Bien jugado!/], true],
    ['se han ido', copy(TEAMS, (m) => win(m, [], 'alone')), [/dibujos siguen aquí/i], false],
    ['lo corta el profe', copy(TEAMS, (m) => win(m, [], 'teacher')), [/./], false],
    ['mirando', copy('final · por equipos · goal · mirando'), [/¿Te sientas en la siguiente\?/], true],
  ];
  for (const [name, room, words, blue] of ends) {
    const p = await c.abre(c.people[0], `#/clasicos/mesa/${room.code}`, { falsa: { room } }); await p.waitForSelector('.dib-final'); await p.waitForSelector('.dib-cuadro');
    const all = await text(p); for (const w of words) assert.match(all, w, name); assert.equal(await p.locator('.dib-gana.es-otro').count(), Number(blue), `${name}: en dorado solo lo mío`);
    assert.doesNotMatch(all, /último|perd|puesto|peor|\bnull\b|undefined/i, name);
    assert.deepEqual((await tocable(p, '.dib-final__cab button, .dib-final__pie button')).filter((b) => !b.ok || b.h < 44 || b.w < 44), [], name);
    if (room.you.seat !== null && room.final.best.length) assert.ok((await p.locator('.dib-mejor li').count()) <= 5);
    assert.deepEqual(p.fallos, [], name); await foto(p, `final-${name}`); await p.context().close();
  }
});

test('la galería: 40 dibujos, de uno en uno; sin el borrado ni el parado, y sin decir de quién es', O, async (t) => {
  const c = await clase(t, { people: 1 }), room = copy(TEAMS, (m) => { m.state.log = Array.from({ length: 40 }, (_, i) => ({ n: i + 1, w: `cosa ${i + 1}`, type: 'vivos', all: false, ok: i % 3 > 0, said: [], drawers: [i % 4], tries: i, secs: i % 5 ? 30 : 4, mine: i % 4 === 0 })); });
  let flying = 0, most = 0; const falsa = { room, ink: (sheet) => { flying += 1; most = Math.max(most, flying); queueMicrotask(() => { flying -= 1; }); return sheet.startsWith('2.') ? null : sheet.startsWith('3.') ? '' : garabato(Number.parseInt(sheet, 10)); } };
  const p = await c.abre(c.people[0], `#/clasicos/mesa/${room.code}`, { falsa }); await p.waitForFunction(() => document.querySelectorAll('.dib-cuadro').length === 38, null, { timeout: 40_000 }); assert.equal(most, 1);
  const all = await text(p, '.dib-galeria'); assert.doesNotMatch(all, /COSA 2\b|COSA 3\b/); assert.equal(await p.locator('.dib-cuadro__tuyo').count(), 10);
  for (const x of room.people) assert.doesNotMatch(all, new RegExp(x.name), 'no dice de quién es');
  assert.deepEqual(falsa.sent.filter((m) => m.t === 'tb_ink_get').map((m) => m.sheet), room.state.log.map((x) => `${x.n}.${x.drawers[0]}`)); await foto(p, 'galeria-40');
  // en grande, y se vuelve a hacer. El mío no se avisa; el de otra persona, sí, y se tapa
  await p.locator('.dib-cuadro button').first().click(); await p.waitForSelector('.dib-abierto'); assert.equal(await p.locator('.dib-abierto__p button').count(), 0); assert.match(await text(p, '.dib-abierto'), /El tuyo/); await p.keyboard.press('Escape'); await p.waitForSelector('.dib-abierto', { state: 'detached' });
  await p.locator('.dib-cuadro button').nth(1).click(); await p.waitForSelector('.dib-abierto .li-hoja, .dib-abierto canvas, .dib-abierto svg'); await p.waitForTimeout(400); await foto(p, 'galeria-abierto');
  const tell = p.locator('.dib-abierto').getByRole('button', { name: /Avisar/ }), box = await tell.boundingBox(); assert.ok(box.height >= 44 && box.y + box.height <= 657, 'se ve sin bajar');
  await tell.click(); await p.waitForSelector('.dib-abierto .dib-tapada'); await foto(p, 'galeria-avisado'); assert.deepEqual(falsa.sent.filter((m) => m.t === 'tb_tell').map((m) => m.sheet), ['4.3']); assert.equal(await p.locator('.dib-abierto__p button').count(), 0);
  await p.keyboard.press('Escape'); await p.waitForSelector('.dib-abierto', { state: 'detached' }); assert.equal(await p.locator('.es-tapado').count(), 1); assert.deepEqual(p.fallos, []);
});

test('«¡Otra!»: es de toda la mesa, y la sala que se cierra deja los resultados', O, async (t) => {
  const c = await clase(t, { people: 1 }), room = copy(TEAMS), falsa = { room }, p = await c.abre(c.people[0], `#/clasicos/mesa/${room.code}`, { falsa }); await p.waitForSelector('.dib-final');
  const with$ = (change) => { const m = structuredClone(room); change(m); return m; }, otra = p.locator('[data-act=otra]');
  p.manda(with$((m) => { m.people[1].again = true; m.seq += 1; })); await p.waitForFunction((n) => document.querySelector('.dib-final__estado').textContent === `${n} quiere otra`, room.people[1].name);
  p.manda(with$((m) => { m.people[1].again = m.people[2].again = true; m.seq += 2; m.now = Date.now(); m.clock = { kind: 'again', ms: 30_000, endsAt: Date.now() + 30_000 }; })); await p.waitForFunction(() => /^Vamos a por otra: \d\d$/.test(document.querySelector('.dib-final__estado').textContent)); await foto(p, 'otra');
  await otra.click(); await p.waitForTimeout(300); assert.equal(falsa.sent.filter((m) => m.t === 'tb_again').length, 1);
  p.manda(with$((m) => { m.people[0].again = m.people[1].again = m.people[2].again = true; m.seq += 3; m.now = Date.now(); m.clock = { kind: 'again', ms: 30_000, endsAt: Date.now() + 30_000 }; })); await p.waitForFunction(() => /^Empieza en \d\d$/.test(document.querySelector('.dib-final__estado').textContent)); assert.equal(await otra.getAttribute('aria-pressed'), 'true');
  // ánimos, solo los amables
  await p.click('.es-gesto'); assert.equal(await p.locator('.dib-animos button').count(), 3); await foto(p, 'animos'); await p.locator('.dib-animos button').first().click(); await p.waitForTimeout(200); assert.equal(falsa.sent.filter((m) => m.t === 'tb_emote').length, 1);
  p.manda({ t: 'tb_left', code: room.code, reason: 'closed' }); await p.waitForFunction(() => document.querySelector('.dib-final__estado').textContent === 'Esta sala ya se ha cerrado.'); assert.equal(await otra.isVisible(), false); assert.ok(await p.locator('.dib-cuadro').count() > 0);
  await p.click('[data-act=salir]'); await p.waitForFunction(() => location.hash === '#/clasicos'); assert.deepEqual(p.fallos, []);
});

test('en el final, Escape no saca de la mesa; si el profe va cerrando no hay «¡Otra!», y si la da, vuelve', O, async (t) => {
  const c = await clase(t, { people: 1 }), room = copy(TEAMS, (m) => { m.draw.enough = true; }), falsa = { room }, p = await c.abre(c.people[0], `#/clasicos/mesa/${room.code}`, { falsa }); await p.waitForSelector('.dib-cuadro');
  assert.equal(await p.locator('[data-act=otra]').isVisible(), false); assert.match(await text(p, '.dib-final__estado'), /Hasta aquí por hoy/); assert.doesNotMatch(await text(p), /revancha/); await foto(p, 'hasta-aqui');
  await p.locator('.dib-cuadro button').first().click(); await p.waitForSelector('.dib-abierto'); await p.keyboard.press('Escape'); await p.waitForSelector('.dib-abierto', { state: 'detached' });
  for (let k = 0; k < 3; k++) await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  assert.equal(await p.locator('.dib-final').count(), 1, 'sigue en la galería'); assert.equal(falsa.sent.filter((m) => m.t === 'tb_leave').length, 0);
  p.manda({ ...structuredClone(room), seq: room.seq + 1, draw: { ...room.draw, enough: false } }); await p.locator('[data-act=otra]').waitFor(); assert.deepEqual(p.fallos, []);
});

test('los premios: en el final, en una línea; la fiesta, al salir de la mesa', O, async (t) => {
  const last = copy('draw · por equipos · adivino'), room = copy(TEAMS, (m) => { m.code = last.code; m.seq = last.seq + 5; m.final.you.rewards = { ...m.final.you.rewards, coins: 14, achievements: [{ id: 'dibuja-primera', name: 'Primer trazo', icon: '✏️', category: 'dibuja', tier: 1, tierName: null }, { id: 'clasicos-primera', name: 'Barajando', icon: '🃏', category: 'clasicos', tier: 1, tierName: null }] }; });
  const c = await clase(t, { people: 1 }), falsa = { room: last }, p = await c.abre(c.people[0], `#/clasicos/mesa/${last.code}`, { falsa }); await p.waitForSelector('.dib'); await p.waitForTimeout(500);
  p.manda(room); await p.waitForSelector('.dib-final', { timeout: 15_000 }); await p.waitForTimeout(3500);
  assert.match(await text(p, '.dib-mejor'), /2 logros nuevos/); assert.equal(await p.locator('.rewards').count(), 0, 'nada tapa la galería ni «¡Otra!»'); await foto(p, 'final-premios');
  await p.click('[data-act=salir]'); await p.waitForFunction(() => location.hash === '#/clasicos'); await p.waitForSelector('.rewards', { timeout: 15_000 }); assert.deepEqual(p.fallos, []);
});

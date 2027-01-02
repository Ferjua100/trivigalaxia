// Operation Royale en línea · cobrar una batalla (docs/ROYALE-EN-LINEA.md §10), sin red: el ordenador y el servidor hacen lo mismo con el mismo encargo, sea como sea la batalla.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { crearMotor, huellaDe, ponSuyo, suyo } from '../../server/royale/motor.js';
import { COPAS_PARA_LA_LIGA } from '../../shared/royale/linea.js';
import { leagueConfig, leagueLockText, leagueUnlockProgress } from '../../royale/src/progression/onlineLeague.js';
import { leagueLockLines } from '../../royale/src/ui/onlineLeagueView.js';

const archivos = JSON.parse(readFileSync(new URL('../../public/royale/contenido.json', import.meta.url), 'utf8')), motor = crearMotor(archivos), batallas = createRequire(import.meta.url)('../../server/royale/batallas.cjs').crearBatallas(archivos);
const T = Date.UTC(2026, 10, 11, 9), cartas = batallas.contenido.cards.filter((c) => !c.token).map(({ id }) => id);
const ESTADO = () => ({ dia: null, hoy: 0, web: 1500, debe: 0, ultima: 0, bien: 0, pagos: {}, saldo: 100, profe: false });
const persona = (i, mas) => ({ nick: `P${i}`, ready: true, deck: cartas.slice(i * 8, i * 8 + 8), ...mas });
/** Una batalla de verdad, parada donde se diga, y lo que contaría de ella el árbitro. */
function jugada(meta = {}, duo = false, { w = 0, r = 'king', se = null } = {}) {
  const base = { mode: 'classic', seed: 7, level: 9, status: 'playing', protocol: 1, v: 'x', startAt: 0, arenaId: null, ...meta };
  const { motor: m } = batallas.abre(duo ? { meta: { ...base, p0: 'u1', p1: 'u2', p2: 'u3', p3: 'u4', k: 1 }, players: Object.fromEntries([0, 1, 2, 3].map((i) => [`u${i + 1}`, persona(i, { seat: i })])) } : { meta: { ...base, host: 'u1', guest: 'u2' }, players: { u1: persona(0, { side: 0 }), u2: persona(1, { side: 1 }) } }, duo);
  if (se !== null) m.state.seats[se].active = false;
  return batallas.resumenes(m, duo, w, r);
}
const encargo = ({ resultado, meFui, mateFue, resumen }, mas = {}) => ({ id: 1, tipo: 'batalla', sala: 'sala1', t: T, modo: 'classic', resultado, motivo: resumen.reason, meFui, segundos: 90, resumen, liga: 0, rival: { uid: 'u9', nick: 'Leo', trophies: 50 }, estadio: null, amistosa: false, eleccion: false, desafio: null, guerra: null, ...(mateFue !== undefined && { duo: { mate: 'Nora', mateFue, rivales: ['Leo', 'Sara'] } }), ...mas });
function cobra(que, { pantalla = { mathCorrect: 3, playedCardIds: [] }, cambia = () => {}, bien = 3, veces = 1, t = T + 1000 } = {}) {
  const de = () => { const save = motor.nueva(T - 86_400_000); cambia(save); return { save, estado: { ...ESTADO(), bien }, gana: 0 }; }, uno = de(), otro = de();
  for (const x of [uno, otro]) for (let i = 0; i < veces; i++) x.gana += motor.ordena(x.save, x.estado, { nombre: 'encargo', args: [structuredClone(que), pantalla], t: t + i, dado: 's:1' }).movimientos.reduce((s, m) => s + m.n, 0);
  assert.equal(huellaDe(uno.save), huellaDe(otro.save)); assert.deepEqual(uno.estado, otro.estado);
  assert.equal(huellaDe(ponSuyo(motor.nueva(T - 86_400_000), suyo(uno.save))), huellaDe(uno.save), 'todo lo que cambia es de lo que manda el servidor');
  return uno;
}
const copas = (n) => (save) => { save.online = { roads: { classic: { trophies: n, best: n }, touchdown: { trophies: n, best: n } } }; };

test('ganar, perder y empatar: las copas de su modalidad y una línea', () => {
  for (const modo of ['classic', 'touchdown']) {
    const sale = {};
    for (const w of [0, 1, -1]) {
      const [yo] = jugada({ mode: modo, ...(modo === 'touchdown' && { stadiumId: batallas.contenido.touchdown?.stadiums?.[0]?.id ?? 'x' }) }, false, { w, r: 'time' }), { save, gana } = cobra(encargo(yo, { modo }), { cambia: copas(1000) });
      sale[yo.resultado] = { copas: save.online.roads[modo].trophies - 1000, gana, otra: save.online.roads[modo === 'classic' ? 'touchdown' : 'classic'].trophies, stats: save.online.stats[modo], historia: save.online.history.length };
    }
    assert.ok(sale.win.copas > 0 && sale.lose.copas < 0 && sale.draw.copas === 0, JSON.stringify(sale)); assert.ok(sale.win.gana > 0);
    for (const k of ['win', 'lose', 'draw']) { assert.equal(sale[k].otra, 1000); assert.equal(sale[k].historia, 1); }
    assert.deepEqual([sale.win.stats.wins, sale.lose.stats.losses, sale.draw.stats.draws], [1, 1, 1]);
  }
});

test('quien se va a medias pierde copas y no cobra nada', () => {
  for (const r of ['surrender', 'rivalLeft']) for (const modo of ['classic', 'touchdown']) {
    const [gana, pierde] = jugada({ mode: modo, stadiumId: modo === 'touchdown' ? batallas.contenido.touchdown?.stadiums?.[0]?.id ?? null : null }, false, { w: 0, r });
    assert.equal(pierde.meFui, true); assert.equal(gana.meFui, false);
    const x = cobra(encargo(pierde, { modo }), { cambia: copas(1000) }); assert.equal(x.gana, 0); assert.ok(x.save.online.roads[modo].trophies < 1000); assert.equal(x.save.chests.length, motor.nueva(T).chests.length); assert.equal(x.save.pendingBattle ?? null, null);
    assert.ok(cobra(encargo(gana, { modo }), { cambia: copas(1000) }).gana > 0, 'y quien se queda, sí');
  }
});

test('2 contra 2: empate, compañero que se va, y el que se va', () => {
  const [a, b, c] = jugada({}, true, { w: 0, r: 'king', se: 1 }); assert.deepEqual([a.resultado, a.mateFue, b.resultado, b.meFui, c.resultado], ['win', true, 'lose', true, 'lose']);
  const lleva = (save) => { save.duo = { trophies: 600, best: 600 }; };
  const [ga, gb, gc] = [a, b, c].map((x) => cobra(encargo(x), { cambia: lleva })); assert.ok(ga.save.duo.trophies > 600 && ga.gana > 0); assert.ok(gb.save.duo.trophies < 600); assert.equal(gb.gana, 0); assert.ok(gc.save.duo.trophies <= 600);
  const [e] = jugada({}, true, { w: -1, r: 'time' }); assert.equal(cobra(encargo(e), { cambia: lleva }).save.duo.trophies, 600);
});

test('guerra, desafío, amistosa y Elección no tocan las copas; una amistosa no paga', () => {
  const [yo] = jugada({}, false, { w: 0 });
  for (const [mas, paga] of [[{ guerra: { puntos: 100 } }, true], [{ desafio: 'x:2026' }, true], [{ amistosa: true }, false], [{ eleccion: true }, false], [{ liga: 2 }, false]]) { const { save, gana } = cobra(encargo(yo, mas), { cambia: copas(1000) }); assert.equal(save.online.roads.classic.trophies, 1000); assert.equal(gana > 0, paga, JSON.stringify(mas)); }
  assert.equal(cobra(encargo(yo, { guerra: { puntos: 100 } })).save.clanWar.stats.points, 100);
});

test('la Liga: sin abrirla no da puntos; abierta, sí, y la misma sala una vez', () => {
  const [yo] = jugada({}, false, { w: 0 }), que = encargo(yo, { liga: 1 }), abierta = (save) => { copas(5200)(save); save.onlineLeague = { unlocked: true, unlockedAt: 1 }; };
  assert.equal(cobra(que, { cambia: copas(100) }).save.onlineLeague?.points ?? 0, 0);
  const una = cobra(que, { cambia: abierta }), dos = cobra(que, { cambia: abierta, veces: 2 }); assert.ok(una.save.onlineLeague.points > 0); assert.equal(dos.save.onlineLeague.points, una.save.onlineLeague.points); assert.equal(dos.gana, una.gana);
});

test('la Liga se abre al llegar a sus copas y no una antes, valen las de Clásico o las de Touchdown sin sumarse, y perderlas no la cierra', () => {
  const de = (save) => motor.ligaAbierta(save), con = (classic, touchdown = 0, mas = {}) => { const save = motor.nueva(T); Object.assign(save, { online: { roads: { classic: { trophies: classic, best: classic }, touchdown: { trophies: touchdown, best: touchdown } } } }, mas); return save; };
  const N = COPAS_PARA_LA_LIGA;
  assert.deepEqual([con(0), con(N - 1), con(N - 1, N - 1), con(N), con(0, N)].map(de), [false, false, false, true, true]);
  assert.equal(de(con(0, 0, { onlineLeague: { unlocked: true, unlockedAt: 1 } })), true, 'con un curso nuevo, o si un día pide más, quien la tenía la conserva');
  // Jugando: de victoria en victoria, con las copas de verdad. Las derrotas, hasta ahí, no quitan ninguna
  const save = motor.nueva(T), [gana] = jugada({}, false, { w: 0 }), [pierde] = jugada({}, false, { w: 1 }), estado = ESTADO(); let i = 0, victorias = 0;
  const juega = (yo) => motor.ordena(save, estado, { nombre: 'encargo', args: [encargo(yo, { sala: `s${++i}`, t: T + i * 300_000 }), null], t: T + i * 300_000, dado: `s:${i}` });
  while (!save.onlineLeague?.unlocked && i < 100) { assert.ok(save.online?.roads === undefined || save.online.roads.classic.trophies < N); juega(pierde); assert.ok(!save.onlineLeague?.unlocked); juega(gana); victorias++; }
  assert.equal(victorias, Math.ceil(N / motor.contenido.onlineRoad.trophies.win)); assert.ok(N <= motor.contenido.onlineRoad.trophies.protectionBelow, 'hasta ahí, perder no resta: con unas cuantas victorias llega cualquiera');
});

test('cuántas copas pide sale de un solo sitio, y de ahí lo que se lee', () => {
  assert.equal(archivos['competitive_online.json'].unlock.onlineTrophies, COPAS_PARA_LA_LIGA);
  const cfg = leagueConfig(motor.contenido), up = leagueUnlockProgress(cfg, { online: { roads: { classic: { trophies: 170, best: 170 } } } });
  assert.equal(cfg.unlock.onlineTrophies, COPAS_PARA_LA_LIGA); assert.equal(leagueLockText(up), `170 / ${COPAS_PARA_LA_LIGA} copas Online`); assert.equal(leagueLockLines(cfg, up).left, `Te faltan ${COPAS_PARA_LA_LIGA - 170} copas Online.`);
  assert.doesNotMatch(JSON.stringify(archivos['competitive_online.json'].texts), /\d copas Online/, 'ningún texto lleva la cifra escrita');
});

test('un desafío de verdad: se entra, se gana y sus premios salen una vez', () => {
  const id = batallas.contenido.events2?.events?.[0]?.id, ids = [...new Set(JSON.stringify([archivos['events_2_0.json'], archivos['events_festival_reinos.json']]).match(/"id":"[^"]+"/g).map((x) => x.slice(6, -1)))]; void id;
  let listo = null;
  for (let d = 0; d < 365 && !listo; d += 3) for (const e of ids) {
    const save = motor.nueva(T), t = T + d * 86_400_000, estado = { ...ESTADO(), saldo: 9999 }; save.flags.tutorialDone = true; for (const c of cartas) save.cards[c] ??= { level: 1, shards: 0 }; save.trophies = 9000; copas(9000)(save); save.online.nick = 'Ana'; save.online.classCode = 'ABCDEF'; save.arenas.bestTrophies = 9000;
    motor.ordena(save, estado, { nombre: 'eventChallenge.enter', args: [e], t, dado: 's' });
    if (Object.keys(save.events.challenges ?? {}).length) { listo = { save, estado, t, clave: Object.keys(save.events.challenges)[0] }; break; }
  }
  assert.ok(listo, 'hay algún desafío en el año');
  const [yo] = jugada({}, false, { w: 0 }), { save, estado, t, clave } = listo, foto = () => JSON.stringify(save.events.challenges[clave]);
  const juega = (sala, n) => motor.ordena(save, estado, { nombre: 'encargo', args: [encargo(yo, { desafio: clave, sala, t: t + n * 60_000, rival: { uid: `u${n}`, nick: 'Leo', trophies: null } }), null], t: t + n * 60_000, dado: `s:${n}` });
  const antes = foto(); juega('s1', 1); assert.notEqual(foto(), antes); const una = foto(); juega('s1', 2); assert.equal(foto(), una, 'la misma sala no cuenta dos veces');
  for (let i = 2; i < 40 && !save.events.challengesDone?.[clave]; i++) juega(`s${i}`, i); assert.ok(save.events.challengesDone[clave]);
});

test('las cuentas que dice su pantalla no pasan de las que ha contestado, y lo de siempre tiene su tope al día', () => {
  const [yo] = jugada({}, false, { w: 0 }), con = (mathCorrect, bien) => cobra(encargo(yo), { pantalla: { mathCorrect }, bien }).gana; assert.equal(con(200, 2), con(2, 2));
  const save = motor.nueva(T), estado = ESTADO(); let total = 0;
  for (let i = 0; i < 80; i++) total += motor.ordena(save, estado, { nombre: 'encargo', args: [encargo(yo, { sala: `s${i}`, t: T + i * 60_000 }), null], t: T + i * 60_000, dado: `s:${i}` }).movimientos.filter((m) => m.n > 0).reduce((s, m) => s + m.n, 0);
  assert.ok(estado.hoy <= 400, `${estado.hoy}`); assert.ok(total > 0);
});

test('un encargo que no se entiende no hace nada', () => { for (const que of [null, { tipo: 'nada' }, { tipo: 'constructor' }]) { const save = motor.nueva(T), antes = huellaDe(save); assert.deepEqual(motor.ordena(save, ESTADO(), { nombre: 'encargo', args: [que, null], t: T, dado: 's' }).movimientos, []); assert.equal(huellaDe(save), antes); } });

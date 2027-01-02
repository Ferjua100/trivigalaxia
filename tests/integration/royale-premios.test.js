// Operation Royale en línea · con qué se entra en una batalla y qué se gana (docs/ROYALE-EN-LINEA.md §10), con la web entera y las pantallas hablando con ella.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { en, fuera, partes } from '../../shared/royale/arbol.js';
import { COPAS_PARA_LA_LIGA, uidDe } from '../../shared/royale/linea.js';
import { dayIn, newClass } from '../deberes-kit.js';
import { arbol, conecta, contenido, hasta, servidorEnLinea } from '../royale-linea-kit.js';
import { MAZOS, SOBRA, batalla, cobra, conPartida, deCuatro, encargos, encargosDe, guardada } from '../royale-premios-kit.js';

const LARGA = { timeout: 120_000 };
const niega = (promesa, que) => assert.rejects(promesa, (error) => ['PERMISSION_DENIED', 'deck'].includes(error.code) || assert.fail(`${que}: ${error.message}`), que);
const pone = ({ fb }, ruta, valor) => fb.sdk.set(fb.ref(ruta), valor);
const monedas = (srv, { id }) => srv.services.wallet.balance(id).coins;
/** Una clase con sus partidas guardadas, ya dentro. */
async function clase(t, people, { cambia, hora, ...o } = {}) {
  const srv = await servidorEnLinea(t, o); if (hora) srv.setNow(hora);
  const klass = await newClass(srv, { people });
  klass.students.forEach((x, i) => conPartida(srv, x, (save) => cambia?.(save, i)));
  return { srv, ...klass, jugadores: await Promise.all(klass.students.map((x) => conecta(srv, x))) };
}

// Una batalla que paga dura al menos 20 segundos: van cuatro a la vez, cada una en su servidor
describe('lo que se gana', { concurrency: 4 }, () => {

test('gana uno y pierde otro: copas, monedas e historial, una sola vez, aunque se pida mil veces', LARGA, async (t) => {
  const { srv, students: [ana, leo], jugadores } = await clase(t, 2, { cambia: (save) => { save.online = { roads: { classic: { trophies: 800, best: 800 } } }; } });
  const b = await batalla(srv, jugadores); await b.hasta(620); b.rinde(1); await b.acaba();
  await hasta(() => encargosDe(srv, leo).length, 'que se apunte');
  const [de] = encargosDe(srv, ana), [el] = encargosDe(srv, leo);
  assert.equal(de.que.resultado, 'win'); assert.equal(el.que.resultado, 'lose'); assert.equal(el.que.meFui, true);
  const antes = monedas(srv, ana), { lista, r, yo } = await cobra(srv, ana, { mathCorrect: 2, playedCardIds: [MAZOS[0][0]] }, 2);
  assert.equal(r.status, 200); assert.equal(r.body.corrige, undefined, 'las dos cuentas salen igual'); assert.equal(lista.length, 1);
  const save = guardada(srv, ana); assert.ok(save.online.roads.classic.trophies > 800); assert.equal(save.online.stats.classic.wins, 1); assert.ok(monedas(srv, ana) > antes);
  const ya = [save.online.roads.classic.trophies, monedas(srv, ana)];
  for (let i = 0; i < 3; i++) { yo.hace('encargo', [lista[0], { mathCorrect: 50 }]); const otra = await yo.manda(); assert.equal(otra.status, 200); assert.ok(otra.body.corrige, 'lo repetido no vale'); }
  assert.deepEqual([guardada(srv, ana).online.roads.classic.trophies, monedas(srv, ana)], ya);
  assert.deepEqual((await encargos(ana)).encargos, []);
  const pierde = await cobra(srv, leo); assert.equal(pierde.r.body.corrige, undefined); assert.ok(guardada(srv, leo).online.roads.classic.trophies < 800);
});

test('un encargo inventado, cambiado o de otro no da nada', LARGA, async (t) => {
  const { srv, students: [ana, leo], jugadores } = await clase(t, 2);
  const b = await batalla(srv, jugadores); await b.hasta(620); b.rinde(1); await b.acaba(); await hasta(() => encargosDe(srv, leo).length, 'que se apunte');
  const { yo } = await cobra(srv, ana), [de] = encargosDe(srv, leo), [suyo] = (await encargos(leo)).encargos, foto = () => [monedas(srv, ana), guardada(srv, ana).online.roads.classic.trophies], antes = foto();
  yo.hace('encargo', [{ tipo: 'da', id: 999, clave: 'x', premio: { gold: 300 } }, null]); yo.hace('encargo', [{ ...suyo, resultado: 'win', meFui: false }, null]);
  const r = await yo.manda(); assert.equal(r.status, 200); assert.deepEqual(foto(), antes); assert.equal(encargosDe(srv, leo)[0].aplicado, null, 'el de Leo sigue esperándole');
  // Y el que pierde no puede decir que ha ganado: se cobra lo que hay apuntado
  const mal = (await import('../royale-kit.js')), el = await mal.jugador(srv, leo); el.hace('encargo', [{ ...suyo, resultado: 'win', meFui: false }, null]); await el.manda();
  assert.equal(guardada(srv, leo).online.stats.classic.wins, 0); assert.equal(guardada(srv, leo).online.roads.classic.trophies, 0); assert.ok(encargosDe(srv, leo).find(({ id }) => id === de.id).aplicado);
});

test('quien cierra el juego para no apuntarse la derrota la tiene igual; y «Última partida» cuenta', LARGA, async (t) => {
  const { srv, group, teacher, students: [ana, leo], jugadores } = await clase(t, 2, { cambia: (save) => { save.online = { roads: { classic: { trophies: 900, best: 900 } } }; } });
  const b = await batalla(srv, jugadores); await b.hasta(620); b.rinde(1); await b.acaba(); await hasta(() => encargosDe(srv, leo).length, 'que se apunte');
  const ficha = (await teacher.client.get(`/api/groups/${group.id}`)).body.members.find((m) => m.userId === leo.id); assert.equal(ficha.lastPlayedDay, dayIn(srv));
  const { jugador } = await import('../royale-kit.js'); srv.advanceTime(11 * 60_000);
  const el = await jugador(srv, leo), r = await el.manda(); assert.ok(r.body.corrige); assert.ok(guardada(srv, leo).online.roads.classic.trophies < 900); assert.ok(encargosDe(srv, leo)[0].aplicado); assert.equal((await el.manda()).body.corrige, undefined, 'y una sola vez');
  void ana;
});

test('dos amigos que se rinden por turnos en unos segundos no sacan monedas', LARGA, async (t) => {
  const { srv, students: [ana, leo], jugadores } = await clase(t, 2);
  const antes = monedas(srv, ana), b = await batalla(srv, jugadores); await b.hasta(60); b.rinde(1); await b.acaba(); await hasta(() => encargosDe(srv, leo).length, 'que se apunte');
  const { r } = await cobra(srv, ana, { mathCorrect: 30 }, 5); assert.equal(r.body.corrige, undefined);
  assert.equal(monedas(srv, ana), antes); assert.equal(guardada(srv, ana).online.stats.classic.wins, 1, 'la victoria sí es suya');
});

test('el mazo, los niveles y lo que enseña salen de su partida guardada', LARGA, async (t) => {
  const { srv, group, students: [ana, leo], jugadores } = await clase(t, 2), [a, l] = jugadores;
  const encuentros = await Promise.all(jugadores.map(({ sesion }) => sesion.findMatch('classic'))), salas = await Promise.all(jugadores.map(({ sesion }, i) => sesion.prepareRoom(encuentros[i], 'classic'))), base = { nick: a.saludo.apodo, ready: true };
  await niega(a.sesion.publishMe(salas[0], { ...base, deck: [SOBRA, ...MAZOS[0].slice(1)] }), 'una carta que no tiene');
  assert.deepEqual((await encargos(ana, salas[0].path())).mazo, { carta: SOBRA });
  await niega(a.sesion.publishMe(salas[0], { ...base, deck: [MAZOS[0][1], ...MAZOS[0].slice(1)] }), 'la misma dos veces');
  await niega(a.sesion.publishMe(salas[0], { ...base, deck: ['no_existe', ...MAZOS[0].slice(1)] }), 'una inventada');
  await a.sesion.publishMe(salas[0], { ...base, deck: MAZOS[0], trophies: 4321, avatar: 'no_lo_tiene', towerTroopId: Object.keys(contenidoTorres(srv)).at(-1), cosmetics: { towerSkin: 'tampoco' } });
  const mia = fuera(en(arbol(srv, group.id), partes(salas[0].path('players')))[a.uid]);
  assert.equal(mia.trophies, 0); assert.equal(mia.avatar, undefined); assert.equal(mia.cosmetics, undefined); assert.ok(guardada(srv, ana).towerTroops.levels[mia.towerTroopId] > 0);
  await pone(a, `presence/${a.saludo.codigo}/${a.uid}/tr`, 9000); assert.equal(arbol(srv, group.id).presence[a.saludo.codigo][a.uid].tr, 0);
  // la carta comprada vale en cuanto su partida llega
  conPartida(srv, leo, () => {}, [SOBRA]); await l.sesion.publishMe(salas[1], { nick: l.saludo.apodo, ready: true, deck: [SOBRA, ...MAZOS[1].slice(1)] });
});
const contenidoTorres = (srv) => srv.services.royale.motor().contenido.towerTroopsById ?? Object.fromEntries((srv.services.royale.motor().contenido.towerTroops?.troops ?? [{ id: 'x' }]).map((x) => [x.id, x]));

test('amistosa y Elección: solo su línea en el historial', LARGA, async (t) => {
  const { srv, students, jugadores: [a, l] } = await clase(t, 2);
  const ven = new Promise((bien) => { l.sesion.watchChallenges((lista) => { if (lista.length) bien(lista[0]); }); });
  const dice = new Promise((bien) => { a.sesion.challenge(l.uid, 'classic', bien, { friendly: true }); });
  await ven; const suyo = await l.sesion.answerChallenge(a.uid, true, 'classic', { friendly: true }), mio = await dice;
  const antes = monedas(srv, students[0]), b = await batalla(srv, [a, l], { busca: async (sesion, i) => ({ mode: 'classic', friendly: true, ...(i ? suyo : mio.match ?? mio) }) });
  await b.hasta(620); b.rinde(1); await b.acaba(); await hasta(() => encargosDe(srv, students[1]).length, 'que se apunte');
  const { r, lista } = await cobra(srv, students[0]); assert.equal(lista[0].amistosa, true); assert.equal(r.body.corrige, undefined);
  const save = guardada(srv, students[0]); assert.equal(monedas(srv, students[0]), antes); assert.equal(save.online.friendly.classic.wins, 1); assert.equal(save.online.stats.classic.wins, 0); assert.equal(save.online.roads.classic.trophies, 0);
});

test('la Liga: los puntos en su partida, y su fila la escribe el servidor', LARGA, async (t) => {
  const { srv, group, students: [ana, leo], jugadores } = await clase(t, 2, { cambia: (save) => { save.online = { roads: { classic: { trophies: 5200, best: 5200 } } }; save.onlineLeague = { unlocked: true, unlockedAt: 1 }; } });
  const b = await batalla(srv, jugadores, { busca: (sesion) => sesion.findLeagueMatch() }); await b.hasta(620); b.rinde(1); await b.acaba(); await hasta(() => encargosDe(srv, leo).length, 'que se apunte');
  for (const x of [ana, leo]) { const { r } = await cobra(srv, x); assert.equal(r.status, 200); assert.equal(r.body.corrige, undefined); }
  const mia = guardada(srv, ana).onlineLeague, tabla = arbol(srv, group.id).leagueRank[jugadores[0].saludo.codigo], [temporada] = Object.keys(tabla);
  assert.ok(mia.points > 0); assert.equal(tabla[temporada][uidDe(ana.id)].p, mia.points); assert.equal(tabla[temporada][uidDe(ana.id)].n, jugadores[0].saludo.apodo); assert.equal(guardada(srv, ana).online.roads.classic.trophies, 5200, 'las copas no se tocan');
  await niega(pone(jugadores[0], `leagueRank/${jugadores[0].saludo.codigo}/${temporada}/${uidDe(ana.id)}`, { ...fuera(tabla[temporada][uidDe(ana.id)]), p: 9999, at: { '.sv': 'timestamp' } }), 'puntos inventados');
});

test('la Liga se abre al ganar las copas que pide: antes no hay mensaje que valga, y después se juega', LARGA, async (t) => {
  const FALTA = COPAS_PARA_LA_LIGA - 30, { srv, group, students: [ana, leo], jugadores } = await clase(t, 2, { cambia: (save, i) => { const n = i ? COPAS_PARA_LA_LIGA : FALTA; save.online = { roads: { classic: { trophies: n, best: n } } }; } }), [a, l] = jugadores;
  const lg = () => arbol(srv, group.id).presence[a.saludo.codigo][a.uid].lg, abierta = (x) => guardada(srv, x).onlineLeague?.unlocked === true, { jugador } = await import('../royale-kit.js');
  // Con 30 copas de menos: lo dice su presencia, su partida o una orden, y nada
  await pone(a, `presence/${a.saludo.codigo}/${a.uid}/lg`, 1); assert.equal(lg(), 0);
  const trampa = await jugador(srv, ana, { writer: '9'.repeat(16) }); trampa.save.onlineLeague = { unlocked: true, unlockedAt: 1, celebrated: false, points: 900 }; trampa.save.online.roads.classic = { trophies: 9000, best: 9000, claimed: [] };
  for (const [nombre, args] of [['onlineLeague.ensure', [{ now: 1 }]], ['onlineLeague.markCelebrated', []], ['onlineLeague.claimFirst', ['bronce']]]) trampa.hace(nombre, args);
  const no = await trampa.manda(); assert.equal(no.status, 200); assert.ok(no.body.corrige, 'manda lo del servidor'); assert.equal(abierta(ana), false); assert.equal(guardada(srv, ana).online.roads.classic.best, FALTA); assert.ok(!guardada(srv, ana).onlineLeague?.points);
  // Se mete a mano en la cola y le toca Leo, que sí la tiene: en la sala no entra, y se sabe por qué
  const encuentros = await Promise.all(jugadores.map(({ sesion }) => sesion.findLeagueMatch())), salas = await Promise.all(jugadores.map(({ sesion }, i) => sesion.prepareRoom(encuentros[i], 'classic')));
  await niega(a.sesion.publishMe(salas[0], { nick: a.saludo.apodo, ready: true, deck: MAZOS[0] }), 'una sala de Liga sin tenerla'); assert.deepEqual((await encargos(ana, salas[0].path())).mazo, { liga: true });
  await l.sesion.publishMe(salas[1], { nick: l.saludo.apodo, ready: true, deck: MAZOS[1] });
  await Promise.all(jugadores.map(({ sesion }) => sesion.cancelSearch()));
  // La amistosa con las reglas de la Liga, que no cuenta, sí puede jugarla
  const ven = new Promise((bien) => { l.sesion.watchChallenges((lista) => { if (lista.length) bien(); }); }), dice = new Promise((bien) => { a.sesion.challenge(l.uid, 'classic', bien, { league: 2 }); });
  await ven; await l.sesion.answerChallenge(a.uid, true, 'classic', { league: 2 }); const { match } = await dice, amistosa = await a.sesion.prepareRoom({ mode: 'classic', league: 2, ...match }, 'classic');
  await a.sesion.publishMe(amistosa, { nick: a.saludo.apodo, ready: true, deck: MAZOS[0] });
  // Gana la que le faltaba
  const b = await batalla(srv, jugadores); await b.hasta(620); b.rinde(1); await b.acaba(); await hasta(() => encargosDe(srv, leo).length, 'que se apunte'); assert.equal(abierta(ana), false);
  const { r } = await cobra(srv, ana); assert.equal(r.body.corrige, undefined); assert.equal(guardada(srv, ana).online.roads.classic.best, COPAS_PARA_LA_LIGA); assert.equal(abierta(ana), true);
  await cobra(srv, leo); await pone(a, `presence/${a.saludo.codigo}/${a.uid}/lg`, 1); assert.equal(lg(), 1);
  // Y los dos juegan por liga
  const liga = await batalla(srv, jugadores, { busca: (sesion) => sesion.findLeagueMatch() }); await liga.hasta(620); liga.rinde(1); await liga.acaba(); await hasta(() => encargosDe(srv, leo).length === 2, 'que se apunte');
  for (const x of [ana, leo]) assert.equal((await cobra(srv, x)).r.body.corrige, undefined);
  assert.equal(guardada(srv, ana).onlineLeague.points, 30); assert.equal(guardada(srv, leo).onlineLeague.points, 0); assert.equal(guardada(srv, leo).onlineLeague.season.battles, 1); assert.equal(guardada(srv, ana).online.roads.classic.best, COPAS_PARA_LA_LIGA);
});

test('2 contra 2: los cuatro cobran lo suyo, y el que se va a medias pierde', LARGA, async (t) => {
  const { srv, students, jugadores } = await clase(t, 4);
  const b = await deCuatro(srv, jugadores), de = (asiento) => b.lados.findIndex((l) => l.asiento === asiento);
  await b.hasta(300); await jugadores[de(0)].sesion.leaveDuoMatch(b.lados[de(0)].sala, b.lados[de(0)].red); await b.hasta(620);
  await jugadores[de(1)].sesion.leaveDuoMatch(b.lados[de(1)].sala, b.lados[de(1)].red); await b.acaba();
  await hasta(() => students.every((x) => encargosDe(srv, x).length === 1), 'que se apunten los cuatro');
  for (const asiento of [0, 1, 2, 3]) {
    const x = students[de(asiento)], [{ que }] = encargosDe(srv, x), { r } = await cobra(srv, x); assert.equal(r.status, 200); assert.equal(r.body.corrige, undefined);
    assert.equal(que.resultado, asiento < 2 ? 'lose' : 'win'); assert.equal(que.meFui, asiento < 2); assert.equal(que.duo.mate, jugadores[de(asiento ^ 1)].saludo.apodo);
    const { duo, online } = guardada(srv, x); assert.equal(duo.trophies > 0, asiento >= 2); assert.equal(online.roads.classic.trophies, 0); assert.equal(online.history[0].duo, true);
  }
});

test('el servidor se reinicia en plena batalla: se cobra una vez, y la misma sala no vuelve a dar', LARGA, async (t) => {
  const raiz = mkdtempSync(join(tmpdir(), 'tg-premios-')), DATA_DIR = join(raiz, 'data'), { srv, group, students: [ana, leo], jugadores } = await clase(t, 2, { config: { DATA_DIR } });
  const b = await batalla(srv, jugadores); await b.hasta(300); await srv.stop();
  const srv2 = await servidorEnLinea(null, { config: { DATA_DIR } }); srv.antesDeCerrar.unshift(() => srv2.close(), async () => rmSync(raiz, { recursive: true, force: true }));
  for (const j of jugadores) j.muda(srv2);
  await b.hasta(620, 40_000); b.rinde(1); await b.acaba(); await hasta(() => encargosDe(srv2, leo).length, 'que se apunte');
  const [{ clave, que }] = encargosDe(srv2, ana); assert.equal(que.resultado, 'win'); assert.equal(clave, b.sala);
  assert.equal(srv2.services.royale.encargos.pon(ana.id, b.sala, que), false, 'otra vez, no'); assert.equal(encargosDe(srv2, ana).length, 1); void group;
});

test('a uno se le va el internet y no vuelve: gana el que se queda, y a él le cuenta como derrota', LARGA, async (t) => {
  const { srv, students: [ana, leo], jugadores } = await clase(t, 2, { cambia: (save) => { save.online = { roads: { classic: { trophies: 900, best: 900 } } }; } });
  const b = await batalla(srv, jugadores); await b.hasta(200); b.lados[1].red.stop(); await jugadores[1].sesion.close(); await b.acaba(60_000).catch(() => {});
  await hasta(() => encargosDe(srv, leo).length, 'que se apunte', 60_000); const [{ que }] = encargosDe(srv, ana), [{ que: suyo }] = encargosDe(srv, leo);
  assert.deepEqual([que.resultado, que.motivo, que.meFui, suyo.resultado, suyo.meFui], ['win', 'rivalLeft', false, 'lose', true]);
  for (const x of [ana, leo]) assert.equal((await cobra(srv, x)).r.body.corrige, undefined); assert.ok(guardada(srv, ana).online.roads.classic.trophies > 900); assert.ok(guardada(srv, leo).online.roads.classic.trophies < 900);
});

test('Touchdown: sus copas, su modalidad', LARGA, async (t) => {
  const { srv, students: [ana, leo], jugadores } = await clase(t, 2);
  const b = await batalla(srv, jugadores, { busca: (sesion) => sesion.findMatch('touchdown'), mode: 'touchdown', sala: { stadiumId: srv.services.royale.motor().contenido.touchdown.stadiums[0].id } }); await b.hasta(620); b.rinde(1); await b.acaba(); await hasta(() => encargosDe(srv, leo).length, 'que se apunte');
  for (const x of [ana, leo]) assert.equal((await cobra(srv, x)).r.body.corrige, undefined); const { online, touchdown } = guardada(srv, ana);
  assert.ok(online.roads.touchdown.trophies > 0); assert.equal(online.roads.classic.trophies, 0); assert.equal(online.stats.touchdown.wins, 1); assert.equal(touchdown.trophies, 0, 'los trofeos de contra la máquina no se tocan');
});

test('trampas en la sala: ni energía infinita, ni «he ganado», ni «se ha ido», ni copiar la batalla, ni volver a jugar la misma sala', LARGA, async (t) => {
  const { srv, group, students: [ana, leo], jugadores } = await clase(t, 2), [a] = jugadores, b = await batalla(srv, jugadores), lado = b.lados[0].sala.mySide, hacer = setInterval(() => { b.lados[0].motor.state.players[lado].elixir = 10; }, 50);
  await b.hasta(200); clearInterval(hacer);
  await niega(pone(a, `${b.sala}/result/${a.uid}`, { w: lado, r: 'king', t: 100, h: 'x' }), 'he ganado');
  await niega(pone(a, `${b.sala}/forfeit`, { by: a.uid, loser: jugadores[1].uid, at: { '.sv': 'timestamp' } }), 'el otro se ha ido');
  await niega(pone(a, `${b.sala}/snap`, { id: 9, t: 1, h: 'x', d: '{}' }), 'una copia falsa'); await niega(pone(a, `${b.sala}/meta/status`, 'ended'), 'acabarla');
  await niega(pone(a, `${b.sala}/meta/war`, true), 'hacerla de guerra'); await niega(pone(a, `${b.sala}/players/${a.uid}/deck`, MAZOS[2]), 'otro mazo a media batalla');
  await niega(pone(a, `eventDone/${a.saludo.codigo}/x/${a.uid}`, true), 'un desafío sin superar'); assert.equal(encargosDe(srv, ana).length, 0);
  b.rinde(0); await hasta(() => encargosDe(srv, leo).length, 'que se apunte', 30_000); assert.deepEqual([encargosDe(srv, ana)[0].que.resultado, encargosDe(srv, leo)[0].que.resultado], ['lose', 'win']);
  await pone(a, b.sala, null).catch(() => {}); await pone(a, `${b.sala}/meta/status`, 'playing').catch(() => {}); assert.equal(encargosDe(srv, ana).length, 1); void group;
});

test('se acaba el tiempo sin una corona: empate para los dos, con sus monedas y sin tocar las copas', LARGA, async (t) => {
  const { srv, students, jugadores } = await clase(t, 2, { cambia: (save) => { save.online = { roads: { classic: { trophies: 900, best: 900 } } }; } });
  // el mismo juego en las dos pantallas y en el servidor, pero de 21 segundos y 4 de prórroga
  for (const { modesById } of [srv.services.royaleLinea.taller.motor().contenido, contenido]) { const { rules } = modesById.ladder, de = { ...rules }; Object.assign(rules, { duration: 21, overtime: 4 }); t.after(() => Object.assign(rules, de)); }
  const b = await batalla(srv, jugadores); await b.acaba(50_000); await hasta(() => encargosDe(srv, students[1]).length, 'que se apunte', 20_000);
  for (const x of students) {
    const [{ que }] = encargosDe(srv, x), habia = monedas(srv, x); assert.deepEqual([que.resultado, que.meFui], ['draw', false]);
    assert.equal((await cobra(srv, x)).r.body.corrige, undefined); const { online } = guardada(srv, x); assert.equal(online.roads.classic.trophies, 900); assert.equal(online.stats.classic.draws, 1); assert.ok(monedas(srv, x) > habia);
  }
});

test('con el servidor lleno se juega sin árbitro: no da nada, y se dice', LARGA, async (t) => {
  const { srv, students: [ana, leo], jugadores } = await clase(t, 2); srv.services.royaleLinea.opciones.batallas = 0;
  const b = await batalla(srv, jugadores); await b.hasta(60); b.rinde(1); await b.acaba();
  for (const x of [ana, leo]) { const r = await encargos(x, b.sala); assert.deepEqual([r.encargos, r.nada], [[], 'llenas']); assert.equal(encargosDe(srv, x).length, 0); }
});

test('un profe juega y lo ve, pero ni gana ni gasta', LARGA, async (t) => {
  const { srv, group, teacher, students: [ana], jugadores: [a] } = await clase(t, 1), p = await conecta(srv, teacher), antes = monedas(srv, teacher);
  await pone(p, `profeJuega/${p.saludo.codigo}/${p.uid}`, true).catch(() => {});
  const b = await batalla(srv, [a, p], { datos: (i) => ({ deck: i ? [SOBRA, ...MAZOS[1].slice(1)] : MAZOS[0] }) }); await b.hasta(620); b.rinde(0); await b.acaba(); await hasta(() => encargosDe(srv, ana).length, 'que se apunte');
  const { encargos: lista } = await encargos(teacher, b.sala); assert.equal(lista[0].resultado, 'win'); assert.equal(encargosDe(srv, teacher).length, 0); assert.equal(monedas(srv, teacher), antes); void group;
});

test('curso nuevo, como lo pide su profe: las copas a cero, una sola vez', LARGA, async (t) => {
  const { srv, group, teacher, students: [ana] } = await clase(t, 1, { cambia: (save) => { save.online = { roads: { classic: { trophies: 1500, best: 1500, claimed: [] } } }; } }), linea = srv.services.royaleLinea;
  assert.equal((await ana.client.post(`/api/royale/linea/${group.id}/curso`, {})).status, 403);
  const pide = await teacher.client.post(`/api/royale/linea/${group.id}/curso`, {}); assert.equal(pide.status, 200, JSON.stringify(pide.body)); linea.conAula(group.id, (aula) => linea.premios.cursoNuevo(aula));
  assert.equal(encargosDe(srv, ana).length, 1); const { r } = await cobra(srv, ana); assert.equal(r.body.corrige, undefined); assert.equal(guardada(srv, ana).online.roads.classic.trophies, 0);
});

test('guerra de clanes: cuenta la batalla, apunta los puntos y prepara el cofre; su pantalla no puede', LARGA, async (t) => {
  // un miércoles, que es día de guerra
  const { srv, students, jugadores } = await clase(t, 2, { hora: '2026-11-11T10:00:00Z', cambia: (save, i) => { save.clanWar = { decks: MAZOS }; save.cards[MAZOS[i * 3][0]].level = 3; } }), { GUERRA } = await import('../../server/royale/motor.js'), linea = srv.services.royaleLinea;
  const { codigo } = jugadores[0].saludo, wk = GUERRA.weekOf(srv.ctx.now()), cids = [], registro = (i) => `clanWar/${codigo}/w${wk}/${cids[i]}/${jugadores[i].uid}`, lee = async (i, c) => (await jugadores[i].fb.sdk.get(jugadores[i].fb.ref(`${registro(i)}/${c}`))).val();
  for (const [i, { sesion, saludo }] of jugadores.entries()) {
    sesion.clans.setMe({ nick: saludo.apodo, av: 'avatar_hada', code: codigo, tr: 0 }); await sesion.clans.publishPlayer();
    cids.push(await sesion.clans.createClan({ name: ['Los Cometas', 'Las Lunas'][i], badge: 'b01', desc: '', type: 'open', minTr: 0 })); await sesion.clanWar.enrol({ code: codigo, cid: cids[i] });
  }
  await niega(pone(jugadores[0], `${registro(0)}/p`, 400), 'puntos de guerra inventados');
  const busca = (sesion, i) => sesion.findWarMatch({ code: codigo, cid: cids[i], wk });
  const b = await batalla(srv, jugadores, { busca, datos: (i) => ({ deck: MAZOS[i * 3], lv: Array(8).fill(12), tl: 12 }) });
  assert.equal(b.lados[1].sala.meta.war, true); assert.deepEqual((await jugadores[1].fb.sdk.get(jugadores[1].fb.ref(`${b.sala}/players/${jugadores[0].uid}/lv`))).val(), [3, 1, 1, 1, 1, 1, 1, 1], 'los niveles de verdad');
  assert.equal(await lee(0, 'pend'), true); assert.equal(await lee(0, 'db'), 1);
  await b.hasta(620); b.rinde(1); await b.acaba(); await hasta(() => encargosDe(srv, students[1]).length, 'que se apunte');
  const [puntos, los] = [await lee(0, 'p'), await lee(1, 'p')]; assert.ok(puntos > 0); assert.equal(los ?? 0, 0); assert.equal(await lee(0, 'pend') ?? false, false);
  assert.equal((await jugadores[0].fb.sdk.get(jugadores[0].fb.ref(`clanLeague/${cids[0]}/${jugadores[0].uid}/${codigo}/w${wk}`))).val(), puntos);
  const { r } = await cobra(srv, students[0]); assert.equal(r.body.corrige, undefined); assert.equal(guardada(srv, students[0]).online.roads.classic.trophies, 0); assert.equal(guardada(srv, students[0]).clanWar.stats.points, puntos);

  // con ocho cartas suyas que no son un mazo de guerra, no
  const otra = await Promise.all(jugadores.map(async ({ sesion }, i) => sesion.prepareRoom(await busca(sesion, i), 'classic')));
  await niega(jugadores[0].sesion.publishMe(otra[0], { nick: jugadores[0].saludo.apodo, ready: true, deck: [...MAZOS[0].slice(0, 4), ...MAZOS[1].slice(0, 4)], lv: Array(8).fill(1), tl: 1 }), 'un mazo que no es de guerra');
  assert.deepEqual((await encargos(students[0], otra[0].path())).mazo, { guerra: true });
  // y al acabar la semana, el cofre, aunque solo jugara una batalla
  srv.advanceTime(5 * 86_400_000); linea.limpia(); linea.limpia();
  const deCofre = (x) => encargosDe(srv, x).filter(({ que }) => que.tipo === 'cofre'); assert.equal(deCofre(students[0]).length, 1); assert.equal(deCofre(students[0])[0].que.puesto, 1); assert.equal(deCofre(students[1])[0].que.puesto, 2);
  const antes = monedas(srv, students[0]), cofre = await cobra(srv, students[0]); assert.equal(cofre.r.body.corrige, undefined); assert.ok(monedas(srv, students[0]) > antes); assert.ok(guardada(srv, students[0]).clanWar.claimed[wk]);
});

});

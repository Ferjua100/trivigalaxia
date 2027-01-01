// Los clanes de Operation Royale con la web entera (docs/ROYALE-EN-LINEA.md, Clanes): hacerlos, entrar, mandar, donar, retarse, la guerra, lo que hace su profe y lo que queda al irse alguien.
import assert from 'node:assert/strict';
import test from 'node:test';
import { DE_CLASE } from '../../shared/royale/clanes.js';
import { en } from '../../shared/royale/arbol.js';
import { uidDe } from '../../shared/royale/linea.js';
import { SERVIDOR } from '../../server/realtime/royale-lib/almacen.js';
import { createClanSaveBridge } from '../../royale/src/progression/clans.js';
import { createOnlineBattle } from '../../royale/src/battle/onlineSetup.js';
import { enrolUpdate } from '../../royale/src/net/clanWarLogic.js';
import { GUERRA } from '../../server/royale/motor.js';
import { newClass } from '../deberes-kit.js';
import { arbol, conecta, contenido, espera, hasta, servidorEnLinea } from '../royale-linea-kit.js';

const LARGA = { timeout: 120_000 }, LUNES = '2027-02-01T10:00:00Z', DIA = 86_400_000;
const COMUN = contenido.cards.find((c) => c.rarity === 'common' && !c.token).id;
const MAZO = contenido.cards.filter((c) => !c.token).slice(0, 8).map(({ id }) => id);
const ajustes = (name, mas = {}) => ({ name, badge: 'b01', type: 'open', minTr: 0, ...mas });
const niega = (promesa, que) => assert.rejects(promesa, (e) => e.code === 'PERMISSION_DENIED' || assert.fail(`${que}: ${e.code} ${e.message}`), que);

/** Su partida guardada, con las cartas del primer mazo. */
function ponPartida(srv, { id }, cambia = () => {}) {
  const save = srv.services.royale.motor().nueva(srv.ctx.now());
  for (const carta of [...MAZO, COMUN]) save.cards[carta] = { level: 1, shards: 5, obtainedAt: 1, skin: null, ...save.cards[carta] };
  save.cards[COMUN].shards = 5;
  save.clanWar = { ...save.clanWar, decks: [MAZO, [], [], []] };
  cambia(save);
  srv.db.prepare("INSERT OR REPLACE INTO royale_saves (user_id, rev, writer, seq, version, save, updated_at) VALUES (?, 1, 'aaaaaaaaaaaaaaaa', 1, ?, ?, 1)").run(id, save.schemaVersion, JSON.stringify(save));
}
const partida = (srv, { id }) => JSON.parse(srv.db.prepare('SELECT save FROM royale_saves WHERE user_id = ?').pluck().get(id));
const copias = (srv, quien) => partida(srv, quien).cards[COMUN].shards;
/** El juego de alguien, con su partida delante. */
function puenteDe(srv, quien) { const save = partida(srv, quien); return createClanSaveBridge({ store: { get: () => save, update: (f) => f(save), saveNow() {} }, content: contenido, wallet: { add() {} }, player: { addXp() {} } }); }

async function clase(t, people, { lunes = LUNES } = {}) {
  const srv = await servidorEnLinea(t); srv.setNow(lunes);
  const suya = await newClass(srv, { people });
  for (const x of suya.students) ponPartida(srv, x);
  return { srv, ...suya, id: suya.group.id, entra: async (x) => { const j = await conecta(srv, x); j.clanes = j.sesion.clans; j.clanes.setMe({ nick: j.saludo.apodo, code: j.saludo.codigo, tr: 0 }); await j.clanes.publishPlayer(); return j; } };
}

test('hacer un clan, entrar, mandar e irse: lo mismo que en el juego de origen, con 8 como mucho y sin nada escrito a mano', LARGA, async (t) => {
  const { srv, id, students, entra } = await clase(t, 10), gente = [];
  for (const x of students) gente.push(await entra(x));
  const [ana, leo, nora] = gente;
  assert.deepEqual(await ana.clanes.listClans(), [], 'con cero clanes, una lista vacía');
  for (const malo of ['puta', 'Mierda', 'tonto el que lea', 'ab', '612345678']) await assert.rejects(ana.clanes.createClan(ajustes(malo)), `«${malo}»`);
  const cid = await ana.clanes.createClan(ajustes('Los Cometas'));
  await assert.rejects(leo.clanes.createClan(ajustes('los cometas')), (e) => e.code === 'name-taken');
  for (const j of gente.slice(1, DE_CLASE.maxMembers)) await j.clanes.joinClan(cid);
  await assert.rejects(gente[8].clanes.joinClan(cid), 'el noveno no cabe');
  assert.equal(Object.keys(arbol(srv, id).clanMembers[cid]).length, 8);

  await ana.clanes.setRank(cid, leo.uid, 3); await espera(3100);
  await assert.rejects(nora.clanes.kick(cid, leo.uid), 'quien no manda no echa');
  await leo.clanes.kick(cid, gente[7].uid);
  await nora.clanes.sendMessage(cid, { q: 'q1' });
  await assert.rejects(nora.clanes.sendMessage(cid, { t: 'hola a todos' }));
  // Y saltándose el juego, tampoco
  const { fb } = ana, de = (ruta, valor) => fb.sdk.set(fb.ref(ruta), valor);
  await niega(de(`clanMeta/${cid}/desc`, 'mi calle es'), 'la descripción'); await niega(de(`clanMeta/${cid}/name`, 'Caca'), 'un nombre feo');
  await ana.clanes.leave(cid);
  assert.equal(arbol(srv, id).clanMeta[cid].leader, leo.uid, 'manda el colíder');
  const chat = Object.values(arbol(srv, id).clanChat[cid]); assert.ok(chat.every(({ k }) => k !== 'txt'));
  // El líder lo elimina con gente dentro: todos quedan libres, también para la guerra de esta semana
  const { codigo } = nora.saludo; await nora.sesion.clanWar.enrol({ code: codigo, cid }); await leo.clanes.disband(cid);
  assert.equal(arbol(srv, id).clanMeta, undefined); assert.equal(arbol(srv, id).playerClan, undefined);
  const otro = await nora.clanes.createClan(ajustes('Los Cometas')); assert.equal((await nora.sesion.clanWar.enrol({ code: codigo, cid: otro })).other, false);
});

test('donar: la carta sale de una partida y entra en la otra a la vez, una sola vez', LARGA, async (t) => {
  const { srv, students, entra } = await clase(t, 3), [ana, leo, nora] = students, [jAna, jLeo, jNora] = [await entra(ana), await entra(leo), await entra(nora)];
  const cid = await jAna.clanes.createClan(ajustes('Los Cometas')); await jLeo.clanes.joinClan(cid); await jNora.clanes.joinClan(cid);
  await assert.rejects(jAna.clanes.requestCard(cid, contenido.cards.find((c) => c.rarity === 'common' && !partida(srv, ana).cards[c.id])?.id ?? 'nada', puenteDe(srv, ana)), 'pedir una que no tiene');
  await jAna.clanes.requestCard(cid, COMUN, puenteDe(srv, ana));
  const [rid] = Object.keys(await jAna.clanes.getRequests(cid)), antes = srv.db.prepare('SELECT rev, writer, seq FROM royale_saves WHERE user_id = ?').get(ana.id);
  const r = await jLeo.clanes.donate(cid, rid, puenteDe(srv, leo));
  assert.equal(r.ok, true); assert.equal(copias(srv, leo), 4); assert.equal(copias(srv, ana), 6);
  assert.deepEqual(srv.db.prepare('SELECT rev, writer, seq FROM royale_saves WHERE user_id = ?').get(ana.id), antes, 'quien la recibe no pierde su sesión');
  const bAna = puenteDe(srv, ana), [llega] = await jAna.clanes.claimInbox(bAna); assert.equal(llega.status, 'dup'); assert.equal(bAna.save().cards[COMUN].shards, 6, 'al abrir el buzón no entra otra vez');
  assert.deepEqual(srv.services.royale.encargos.faltan(leo.id).map(({ tipo, premio }) => ({ tipo, premio })), [{ tipo: 'da', premio: { gold: 1, xp: 1 } }]);

  // En su pantalla le sobran, pero en la cuenta no
  ponPartida(srv, nora, (save) => { save.cards[COMUN].shards = 0; });
  const falsa = puenteDe(srv, nora); falsa.save().cards[COMUN].shards = 99;
  await assert.rejects(jNora.clanes.donate(cid, rid, falsa)); assert.equal(copias(srv, nora), 0); assert.equal(copias(srv, ana), 6);
  for (let i = 0; i < 3; i++) await jLeo.clanes.donate(cid, rid, puenteDe(srv, leo));
  await assert.rejects(jLeo.clanes.donate(cid, rid, puenteDe(srv, leo)), 'más de 4 al mismo pedido'); assert.equal(copias(srv, leo) + copias(srv, ana), 10);
  // Una semana después el pedido sigue abierto
  srv.setNow('2027-02-08T10:00:00Z'); const otra = await entra(leo), pedido = Object.values(await otra.clanes.getRequests(cid))[0]; assert.equal(pedido.st, 'open');
  ponPartida(srv, nora); const jNora2 = await entra(nora); await jNora2.clanes.donate(cid, rid, puenteDe(srv, nora)); assert.equal(copias(srv, nora), 4);
});

test('retarse entre los de un clan', LARGA, async (t) => {
  const { students, entra } = await clase(t, 2), [ana, leo] = [await entra(students[0]), await entra(students[1])];
  const cid = await ana.clanes.createClan(ajustes('Los Cometas')); await leo.clanes.joinClan(cid);
  let llega = [], dice = null; leo.sesion.watchChallenges((lista) => { llega = lista; });
  ana.sesion.challenge(leo.uid, 'classic', (respuesta) => { dice = respuesta; }, { friendly: true });
  await hasta(() => llega.length, 'que le llegue el reto'); assert.equal(llega[0].fromUid ?? llega[0].from, ana.uid);
  const suya = await leo.sesion.answerChallenge(ana.uid, true, 'classic', { friendly: true }); await hasta(() => dice, 'la respuesta');
  const salas = await Promise.all([ana.sesion.prepareRoom(dice.match, 'classic'), leo.sesion.prepareRoom(suya, 'classic')]);
  assert.equal(salas[0].room, salas[1].room); assert.equal(salas[0].meta.friendly, true);
});

/** Una batalla de guerra de verdad: se buscan, entran con su mazo y uno se rinde. */
async function guerra(jugadores, cids, wk) {
  const lados = await Promise.all(jugadores.map(async ({ sesion, saludo }, i) => {
    sesion.setIdentity?.({ nick: saludo.apodo });
    const sala = await sesion.prepareRoom(await sesion.findWarMatch({ code: saludo.codigo, cid: cids[i], wk }), 'classic');
    await sesion.publishMe(sala, { nick: saludo.apodo, deck: MAZO, ready: true, lv: MAZO.map(() => 1), tl: 1, towerTroopId: contenido.towerTroops?.[0]?.id });
    const { setup } = await sesion.startMatch(sala, { countdownMs: 300 }), motor = createOnlineBattle(contenido, setup);
    return { sala, motor, red: sesion.createMatchRuntime(sala, { engine: motor }) };
  }));
  return { lados, para: () => lados.forEach(({ red }) => red.stop()) };
}

test('la guerra: el servidor pone los puntos, cuatro batallas al día y nadie se los pone solo', LARGA, async (t) => {
  const { srv, id, students, entra } = await clase(t, 2), [ana, leo] = [await entra(students[0]), await entra(students[1])], { codigo } = ana.saludo, wk = GUERRA.weekOf(srv.ctx.now());
  const cids = [await ana.clanes.createClan(ajustes('Los Cometas')), await leo.clanes.createClan(ajustes('Los Rayos'))];
  for (const [i, j] of [ana, leo].entries()) assert.equal((await j.sesion.clanWar.enrol({ code: codigo, cid: cids[i] })).other, false);
  const suyo = (i) => en(arbol(srv, id), ['clanWar', codigo, `w${wk}`, cids[i], [ana, leo][i].uid]);
  await niega(ana.fb.sdk.update(ana.fb.ref(`clanWar/${codigo}/w${wk}/${cids[0]}/${ana.uid}`), { p: 4000 }), 'ponerse puntos');
  const { lados, para } = await guerra([ana, leo], cids, wk); t.after(para);
  await hasta(() => suyo(0).pend === true && suyo(1).db === 1, 'que el servidor apunte que han empezado');
  const { arbitro } = srv.services.royaleLinea.aulas.get(id); await hasta(() => arbitro.batalla(`rooms/${codigo}/${lados[0].sala.room}`), 'el árbitro');
  const reloj = setInterval(() => lados.forEach(({ red }) => red.driver.frame()), 15); t.after(() => clearInterval(reloj));
  await hasta(() => lados.every(({ motor }) => motor.state.tick > 60), 'que empiece'); lados[0].red.driver.issue('surrender', {});
  await hasta(() => suyo(0).pend !== true && suyo(1).pend !== true, 'los puntos', 20_000);
  assert.equal(suyo(1).p, 200, 'quien se queda, gana'); assert.equal(suyo(0).p, 0, 'quien se va, nada');
  assert.equal(en(arbol(srv, id), ['clanLeague', cids[1], leo.uid, codigo, `w${wk}`]), 200);

  // Con cuatro jugadas hoy no entra en otra sala de guerra
  const { almacen } = srv.services.royaleLinea.aulas.get(id); almacen.escribe(SERVIDOR, [[`clanWar/${codigo}/w${wk}/${cids[0]}/${ana.uid}/db`, 4]]);
  almacen.escribe(SERVIDOR, [[`rooms/${codigo}/otra/meta`, { war: true, host: ana.uid, guest: leo.uid, status: 'waiting' }]]);
  const entrar = [[['rooms', codigo, 'otra', 'players', ana.uid], { side: 0, deck: Object.fromEntries(MAZO.map((carta, i) => [i, carta])) }]], ahora = { ...almacen.datos, rooms: { [codigo]: { otra: { meta: { war: true }, players: { [ana.uid]: entrar[0][1] } } } } };
  const por = almacen.ganchos.map((g) => g.antes?.({ uid: ana.uid }, entrar, almacen.datos, ahora)).filter(Boolean);
  assert.deepEqual(por.filter((x) => x.startsWith('clanes')), ['clanes: ya ha jugado las de hoy']);
});

test('su profe los ve, les cambia el nombre, los borra y mueve a sus alumnos; no es de ninguno', LARGA, async (t) => {
  const { srv, id, students, teacher, entra } = await clase(t, 5), [ana, leo, nora, hugo] = students, ruta = `/api/royale/clanes/${id}`;
  const pide = async (metodo, mas = '', body) => { const r = await teacher.client[metodo](`${ruta}${mas}`, body); return { status: r.status, ...r.body }; };
  const vacia = await pide('get'); assert.deepEqual(vacia.clanes, []); assert.equal(vacia.sueltos.length, 5, 'el profe no sale');
  const jAna = await entra(ana), jLeo = await entra(leo), jNora = await entra(nora), A = await jAna.clanes.createClan(ajustes('Los Cometas')), B = await jNora.clanes.createClan(ajustes('Los Rayos'));
  await jLeo.clanes.joinClan(A);
  let suClan; jLeo.clanes.watchMyClan((cid) => { suClan = cid; });
  let dice = await pide('put', `/alumnos/${leo.id}`, { clan: B }); assert.equal(dice.clanes.find((c) => c.id === B).miembros.length, 2); await hasta(() => suClan === B, 'que a Leo le llegue');
  dice = await pide('put', `/alumnos/${hugo.id}`, { clan: B }); assert.equal(dice.clanes.find((c) => c.id === B).miembros.length, 3, 'uno que aún no ha entrado en el juego');
  dice = await pide('put', `/alumnos/${nora.id}`, { clan: null }); assert.deepEqual(dice.clanes.find((c) => c.id === B).miembros.map(({ rango }) => rango), [4, 1], 'se va la líder y manda otro');
  assert.equal((await pide('patch', `/${A}`, { nombre: 'los rayos' })).status, 409); assert.equal((await pide('patch', `/${A}`, { nombre: 'Mierda' })).status, 400);
  dice = await pide('patch', `/${A}`, { nombre: 'Los Ases' }); assert.ok(dice.clanes.some(({ nombre }) => nombre === 'Los Ases'));
  await jNora.clanes.createClan(ajustes('Los Cometas'));      // el nombre de antes queda libre
  dice = await pide('delete', `/${A}`); assert.equal(dice.clanes.length, 2); assert.equal(arbol(srv, id).playerClan[jAna.uid], undefined);
  await jAna.clanes.createClan(ajustes('Los Ases'));
  assert.equal((await ana.client.get(ruta)).status, 403); const otro = await srv.registerUser({ teacher: true }); assert.equal((await otro.client.get(ruta)).status, 404);
  assert.equal((await pide('put', `/alumnos/${teacher.id}`, { clan: B })).status, 404);
  const profe = await entra(teacher).catch(() => null); if (profe) await assert.rejects(profe.clanes.joinClan(B), 'un profe no entra');
  const B8 = arbol(srv, id).clanMembers[B]; assert.ok(!B8[uidDe(teacher.id)]);
});

test('al borrar una cuenta no queda nada suyo en los clanes', LARGA, async (t) => {
  const { srv, id, students, entra } = await clase(t, 3), [ana, leo, nora] = students, jAna = await entra(ana), jLeo = await entra(leo), jNora = await entra(nora);
  const cid = await jAna.clanes.createClan(ajustes('Los Cometas')); await jLeo.clanes.joinClan(cid); await jAna.clanes.invite(cid, jNora.uid);
  await jLeo.clanes.requestCard(cid, COMUN, puenteDe(srv, leo)); await jAna.clanes.donate(cid, Object.keys(await jLeo.clanes.getRequests(cid))[0], puenteDe(srv, ana));
  const nick = jAna.saludo.apodo; srv.services.royaleLinea.leftClass(id, ana.id);
  const queda = JSON.stringify(arbol(srv, id)); const donde = (nodo, ruta = '') => (nodo && typeof nodo === 'object' ? Object.entries(nodo).flatMap(([k, v]) => (k === jAna.uid || v === jAna.uid ? [`${ruta}/${k}`] : donde(v, `${ruta}/${k}`))) : []); assert.deepEqual(donde(arbol(srv, id)), [], 'su uid'); assert.ok(!queda.includes(`"${nick}"`), 'su apodo');
  assert.equal(arbol(srv, id).clanMeta[cid].leader, jLeo.uid); assert.equal(arbol(srv, id).clanStats[cid].n, 1);
  srv.services.royaleLinea.leftClass(id, leo.id); assert.equal(arbol(srv, id).clanMeta, undefined, 'sin nadie, no hay clan');
});

test('seis semanas de una clase de 19 que juega uno o dos días: todos los clanes ganan alguna guerra y nadie pierde su cofre por faltar', LARGA, async (t) => {
  const { srv, id, students, group } = await clase(t, 19), linea = srv.services.royaleLinea; assert.ok(group);
  let almacen, codigo, nicks;
  const enClase = (hace) => linea.conAula(id, (aula) => { ({ almacen, codigo } = aula); nicks = aula.apodos(); hace(aula); });
  {
    const uids = students.map((x) => uidDe(x.id)), escribe = (uid, pares) => { const r = almacen.escribe({ uid }, Object.entries(pares)); assert.ok(!r.error, r.por); };
    let semilla = 7; const azar = () => { semilla = (semilla * 48271) % 2147483647; return semilla / 2147483647; };
    // 8 + 6 + 5, de mentira solo el azar: el alta pasa por las reglas de verdad, y los puntos y los cofres por las cuentas del servidor
    const equipos = [uids.slice(0, 8), uids.slice(8, 14), uids.slice(14)], cids = equipos.map((_, i) => `clan${i}`), now = srv.ctx.now();
    enClase(() => { for (const [i, equipo] of equipos.entries()) almacen.escribe(SERVIDOR, [[`clanMeta/${cids[i]}`, { name: `Clan ${i}`, badge: 'b01', type: 'open', minTr: 0, leader: equipo[0], by: equipo[0], createdAt: now }], [`clanStats/${cids[i]}`, { n: equipo.length, chg: equipo[0] }],
      ...equipo.flatMap((uid, j) => [[`players/${uid}`, { nick: nicks.get(uid), code: codigo, tr: 0, at: now }], [`playerClan/${uid}`, cids[i]], [`clanMembers/${cids[i]}/${uid}`, { nick: nicks.get(uid), r: j ? 1 : 4, tr: 0, jt: now, at: now, dw: 0, wk: 0, dn: 0, dd: 0 }]])]); });
    const gana = [0, 0, 0], lunes = Date.parse(LUNES); let vinieron = 0, jugaron = 0, cuando = 0;
    for (let semana = 0; semana < 6; semana++) enClase((aula) => {
      const han = new Set(), wk = GUERRA.weekOf(lunes + semana * 7 * DIA);
      for (const dia of semana % 2 ? [1, 3] : [2]) {
        srv.setNow(lunes + (semana * 7 + dia) * DIA);
        const hoy = uids.filter(() => azar() < 0.9), de = (uid) => cids[equipos.findIndex((e) => e.includes(uid))], ruta = (uid) => ['clanWar', codigo, `w${wk}`, de(uid), uid];
        for (const uid of hoy) if (!en(almacen.datos, ruta(uid))) escribe(uid, enrolUpdate({ code: codigo, wk, cid: de(uid), uid, nick: nicks.get(uid), day: GUERRA.dayOf(srv.ctx.now()), ts: { '.sv': 'timestamp' } }));
        hoy.forEach((uid) => han.add(uid));
        for (let b = 0; b < 14; b++) {
          const libres = hoy.filter((uid) => { const r = en(almacen.datos, ruta(uid)); return r.d !== GUERRA.dayOf(srv.ctx.now()) || r.db < 4; }), a = libres[Math.floor(azar() * libres.length)], rivales = libres.filter((uid) => de(uid) !== de(a));
          if (!rivales.length) break;
          const z = rivales[Math.floor(azar() * rivales.length)], sale = azar() < 0.5;
          for (const [uid, win] of [[a, sale], [z, !sale]]) {
            const empieza = GUERRA.startRecord(JSON.parse(JSON.stringify(en(almacen.datos, ruta(uid)))), { room: `s${b}`, deck: 0, day: GUERRA.dayOf(srv.ctx.now()), ts: srv.ctx.now() }), fin = GUERRA.scoreRecord(empieza, win ? 200 : 100, srv.ctx.now());
            almacen.escribe(SERVIDOR, [[ruta(uid).join('/'), fin], [GUERRA.leagueMirrorPath(de(uid), uid, codigo, wk), fin.p]]);
          }
        }
      }
      const tabla = linea.clanes.clasificacion(aula); gana[cids.indexOf(tabla[0].cid)]++;
      vinieron += han.size; jugaron += tabla.reduce((n, c) => n + c.members.filter(({ battles }) => battles > 0).length, 0);
      cuando = lunes + (semana * 7 + 7) * DIA;
    });
    srv.setNow(cuando); enClase(() => {});      // el lunes siguiente, al entrar el primero
    t.diagnostic(`guerras ganadas por el clan de 8, el de 6 y el de 5: ${gana.join(', ')} · con alguna batalla: ${jugaron} de ${vinieron}`);
    assert.ok(gana.filter(Boolean).length >= 2, 'no gana siempre el mismo'); assert.ok(jugaron / vinieron > 0.85);
    const cofres = students.reduce((n, x) => n + srv.services.royale.encargos.faltan(x.id).filter(({ tipo }) => tipo === 'cofre').length, 0); assert.equal(cofres, jugaron, 'un cofre por cada uno que jugó, aunque fuera una vez');
  }
});

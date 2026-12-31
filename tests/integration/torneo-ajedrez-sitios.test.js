// Torneo de ajedrez · UNA PERSONA, UN SITIO (docs/TORNEO-AJEDREZ.md §5, §7.2 y §11), con los otros juegos con salas en el mismo servidor: el Trivial (sala),
// los crucigramas, El Gran Viaje, el torneo del Trivial y las mesas de Clásicos (cartas y ajedrez). Estar en un torneo ABIERTO cuenta como estar en una
// sala, también entre rondas; entre jornadas no ocupa nada. Y las pestañas antiguas, que no llevan ?ajedrez=1.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GAMES, codeTaken, sitsElsewhere } from '../../server/realtime/lib/shared-seats.js';
import { TABLES_CLIENT } from '../../shared/clasicos/version.js';
import { TEST_PACKS, configOf } from '../tablero-kit.js';
import { C2S, audit, createAndOpen, fails, ok, playRound, sleep, startTourServer, state, until, untilTour } from '../torneo-ajedrez-robot.js';

const PACKS = ['uno', 'dos', 'tres'];
/** Cómo se abre cada uno de los otros sitios, con qué contesta y qué dice `already_in_room` de él. */
const PLACES = {
  sala: { hub: 'online', open: ['room_create', { mode: 'private', config: { packIds: PACKS } }, 'room'] },
  crucigrama: { hub: 'crosswordRooms', open: ['cw_room_create', { mode: 'race', level: 2 }, 'cw_room'] },
  viaje: { hub: 'boardRooms', open: ['bd_room_create', { config: configOf() }, 'bd_room'] },
  torneo: { hub: 'tournaments', open: ['to_create', { kind: 'friends', config: { packIds: PACKS } }, 'to_state'] },
  cartas: { hub: 'tableRooms', open: ['tb_create', { game: 'cards', config: { calc: false } }, 'tb_room'] },
  ajedrez: { hub: 'tableRooms', open: ['tb_create', { game: 'chess', config: { time: '10+0' } }, 'tb_room'] },
};
let n = 0;
/** Manda y espera lo que conteste: un mensaje de ese tipo, o el error con su `rid`. */
async function send(who, [t, data, reply]) {
  const rid = `sitios-${++n}`, from = who.ws.messages.length;
  who.ws.send({ t, rid, ...data });
  for (let waited = 0; waited < 4000; waited += 3) { const msg = who.ws.messages.slice(from).find((m) => (m.t === 'error' && m.rid === rid) || m.t === reply); if (msg) return msg; await sleep(3); }
  throw new Error(`sin respuesta a ${t}`);
}

test('en un torneo abierto, también entre rondas, no se abre nada más: contesta el torneo. Y quien espera en otra sala la suelta al entrar', { timeout: 110_000 }, async () => {
  const kit = await startTourServer({ packs: TEST_PACKS, crosswords: true, timings: { betweenMs: 60_000 } });
  try {
    assert.ok(GAMES.indexOf('chessTournaments') < GAMES.indexOf('tableRooms'));
    const profe = await kit.teacher(), gente = await kit.people(5), [ana, leo] = gente, key = `u${ana.id}`;
    const { id, code } = await createAndOpen(profe, { kind: 'class', mode: 'today', minutes: 5, help: true });
    assert.equal(codeTaken(kit.ctx, code), true, 'su código es de todos los juegos');
    // quien espera en otra sala la suelta al entrar en el torneo
    for (const [name, place] of Object.entries(PLACES)) {
      const who = await kit.person(), opened = await send(who, place.open);
      assert.equal(opened.t, place.open[2], `${name}: ${JSON.stringify(opened).slice(0, 200)}`);
      assert.equal(kit.services[place.hub].seats.has(`u${who.id}`), true, name);
      await ok(who, C2S.join, { code });
      assert.equal(kit.services[place.hub].seats.has(`u${who.id}`), false, `${name}: la sala de antes se suelta`);
      assert.equal(sitsElsewhere(kit.ctx, `u${who.id}`, 'chessTournaments'), false);
      await ok(who, C2S.leave, { forGood: true });
      assert.equal(kit.tour.seats.has(`u${who.id}`), false, 'y al salir del torneo, queda libre');
    }
    for (const who of gente) await ok(who, C2S.join, { code });
    // en la sala de espera, y luego entre rondas: en ningún sitio más
    const intenta = async (cuando) => {
      for (const [name, place] of Object.entries(PLACES)) {
        const no = await send(ana, place.open);
        assert.deepEqual([no.t, no.code, no.details], ['error', 'already_in_room', { code, game: 'chessTournament' }], `${cuando}, ${name}: ${JSON.stringify(no).slice(0, 200)}`);
        assert.equal(kit.services[place.hub].seats.has(key), false);
      }
      assert.equal(kit.tour.seats.get(key).room.code, code, 'sigue en su torneo');
    };
    await intenta('esperando');
    await ok(profe, C2S.start);
    await untilTour(kit, id, (t) => t.phase === 'round'); await playRound(kit, id, { result: () => 'w' });
    await until(ana, (m) => m.tour.phase === 'between');
    await intenta('entre rondas');
    // el docente también tiene su sitio, y la pizarra es suya
    assert.equal((await send(profe, PLACES.sala.open)).code, 'already_in_room');
    // con una pestaña antigua abierta (no sabe qué es un torneo de ajedrez), no se le dice adónde ir
    const vieja = await kit.connect({ client: leo.client, user: leo.user, id: leo.id, role: 'player' }, { ajedrez: undefined });
    const sinSitio = await send(leo, PLACES.cartas.open);
    assert.deepEqual([sinSitio.code, sinSitio.details], ['already_in_room', undefined]); assert.match(sinSitio.message, /Recarga la página/);
    // … y esa pestaña no puede entrar ni recibe avisos del torneo
    assert.equal((await fails(vieja, C2S.resume, { code }, 'client_outdated')).code, 'client_outdated');
    assert.equal(vieja.ws.messages.filter((m) => m.t.startsWith('ct_')).length, 0);
    // por REST: «unirse» y «Tu partida sigue en marcha», solo con ?ajedrez=1
    const info = await ana.client.get(`/api/online/rooms/${code}?juegos=1&tablero=1&mesas=${TABLES_CLIENT}&torneo=1&ajedrez=1`);
    assert.deepEqual([info.status, info.body.room.game, info.body.room.code, info.body.room.kind, info.body.room.players], [200, 'chessTournament', code, 'class', 5]);
    const old = await ana.client.get(`/api/online/rooms/${code}?juegos=1&tablero=1&mesas=${TABLES_CLIENT}&torneo=1`);
    assert.deepEqual([old.status, old.body.error?.code ?? old.body.code], [409, 'client_outdated']);
    assert.deepEqual((await ana.client.get('/api/online?torneo=1&ajedrez=1')).body.room, { code, mode: 'chessTournament', game: 'chessTournament', kind: 'class', phase: 'between', role: 'player' });
    assert.equal((await ana.client.get('/api/online?torneo=1')).body.room, null, 'una pestaña de antes no lo tomaría por una sala del Trivial');
    assert.equal((await profe.client.get('/api/online?ajedrez=1')).body.room.role, 'host');
    // se cierra el día: entre jornadas no ocupa nada
    await ok(profe, C2S.do, { do: 'later' }); assert.equal((await ok(profe, C2S.do, { do: 'later' })).t, 'ct_left');
    await untilTour(kit, id, (t) => !t);
    assert.equal(kit.tour.seats.size, 0); assert.equal(codeTaken(kit.ctx, code), false);
    assert.equal((await send(ana, PLACES.cartas.open)).t, 'tb_room', 'y ya puede abrir una mesa de Cartas');
    assert.equal((await ana.client.get('/api/online?ajedrez=1')).body.room, null);
    audit(kit, [profe, ...gente]);
  } finally { await kit.close(); }
});

test('quien está JUGANDO en otro sitio no entra en el torneo: se lo dice ese juego. Y dos torneos de ajedrez a la vez, tampoco', { timeout: 60_000 }, async () => {
  const kit = await startTourServer();
  try {
    const profe = await kit.teacher(), otro = await kit.teacher(), [ana, leo] = await kit.people(2);
    const { code } = await createAndOpen(profe, { kind: 'class', mode: 'today', minutes: 5, help: true });
    const { code: code2 } = await createAndOpen(otro, { kind: 'class', mode: 'today', minutes: 5, help: true });
    const mesa = await kit.play(ana, [leo], { game: 'chess', config: { time: '10+0', white: 0 } });
    const no = await fails(ana, C2S.join, { code }, 'already_in_room');
    assert.equal(no.details.code, mesa); assert.equal(kit.tour.seats.has(`u${ana.id}`), false);
    const tia = await kit.person();
    await ok(tia, C2S.join, { code });
    assert.deepEqual((await fails(tia, C2S.join, { code: code2 }, 'already_in_room')).details, { code, game: 'chessTournament' });
    assert.equal((await ok(tia, C2S.join, { code })).tour.code, code, 'volver a entrar en el suyo, sí');
    assert.deepEqual((await fails(profe, C2S.board, { code: code2 }, 'not_host')).code, 'not_host');
    assert.equal(state(tia).you.id, tia.id);
  } finally { await kit.close(); }
});

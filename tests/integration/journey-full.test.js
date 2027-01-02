// El viaje completo de un jugador contra un servidor entero (todas las áreas a la vez), con el
// contenido de prueba: registro → partidas → tienda → cofres → diario → campaña → reto → repaso →
// amigos → clasificaciones → sala privada → batalla rápida → clase → paquete propio → adultos.
// El recorrido vive en tests/journey-kit.js para poder lanzarlo igual contra un servidor real.
// Después se comprueba, con los eventos que de verdad se emitieron, que el vocabulario del bus
// cuadra entre áreas: ningún evento huérfano y ninguna misión o logro imposible de mover.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { correctAnswerFor } from '../helpers.js';
import { startOnlineServer } from '../rt-kit.js';
import { runFullJourney, expectOk, JOURNEY_TIMINGS } from '../journey-kit.js';
import { GAME_EVENTS } from '../../server/services/events.js';
import { MISSIONS, MISSION_EVENTS } from '../../server/data/missions.js';
import { ACHIEVEMENTS } from '../../server/data/achievements.js';

/** Disparadores de logros que no pasan por el bus: los llama el servicio dueño con achievements.track(). */
const INTERNAL_TRIGGERS = ['wheel', 'daily_rewards', 'missions', 'mission_sets'];

let srv;
let result;
const emitted = [];

before(async () => {
  srv = await startOnlineServer({ timings: JOURNEY_TIMINGS });
  for (const type of GAME_EVENTS) {
    srv.services.events.on(type, (userId, data) => { emitted.push({ type, userId, data }); }, { name: `test:journey:${type}` });
  }
  result = await runFullJourney({
    newClient: () => srv.client(),
    openWs: (opts) => srv.connectWs(opts),
    oracle: correctAnswerFor,
  });
});

after(async () => { await srv?.close(); });

test('viaje: el recorrido completo termina y todos los módulos están cargados', () => {
  assert.ok(result, 'el viaje ha llegado al final');
  assert.deepEqual(srv.ctx.loader.errors, []);
  for (const name of ['register', 'me', 'packs', 'shop', 'missions', 'achievements', 'friends', 'leaderboards', 'adults:overview', 'class-report']) {
    assert.ok(result.trace[name], `el viaje ha pasado por «${name}»`);
  }
});

test('viaje: cada evento del vocabulario lo emite alguien durante el viaje', () => {
  // los de crucigramas salen en tests/integration/crucigramas-*.test.js, los de clásicos en tests/**/clasicos-*.test.js y los de Multiplica Birds en birds-cuenta.test.js, y los que solo mira el clan en clan-actividad.test.js: el viaje es por el Trivial
  const seen = new Set([...emitted.map((event) => event.type), 'crossword_done', 'crossword_online', 'crossword_sent', 'classic_end', 'calc_answer', 'birds_run', 'birds_progress', 'crossword_task', 'chess_learn', 'royale_end']);
  assert.deepEqual(GAME_EVENTS.filter((type) => !seen.has(type)), [], 'eventos que nadie ha emitido');
});

test('viaje: todo lo que escuchan misiones y logros existe en el vocabulario', () => {
  assert.deepEqual(MISSION_EVENTS.filter((type) => !GAME_EVENTS.includes(type)), []);
  const triggers = new Set(ACHIEVEMENTS.flatMap((achievement) => achievement.events));
  assert.deepEqual([...triggers].filter((type) => !GAME_EVENTS.includes(type) && !INTERNAL_TRIGGERS.includes(type)), []);
});

test('viaje: cada misión avanza con algún evento real del viaje', () => {
  const day = srv.services.activity?.today?.() ?? '2026-01-01';
  // Las de crucigramas, en crucigramas-premios.test.js; las de Multiplica Birds, en birds-logros.test.js.
  const stuck = MISSIONS.filter((mission) => !mission.requires?.crosswords && !mission.requires?.birds && !emitted.some((event) => {
    const handler = mission.events[event.type];
    if (!handler) return false;
    const value = handler(event.data, { day });
    return Array.isArray(value) ? value.length > 0 : Boolean(value);
  }));
  assert.deepEqual(stuck.map((mission) => mission.id), [], 'misiones que ningún evento real mueve');
});

test('viaje: los logros se mueven con lo que el jugador ha hecho', async () => {
  const { ana } = result;
  const body = expectOk(await ana.client.get('/api/achievements'));
  const byId = new Map(body.achievements.map((achievement) => [achievement.id, achievement]));
  assert.equal(byId.size, ACHIEVEMENTS.filter((achievement) => !achievement.secret).length);
  // Lo que el viaje hace seguro: estos logros tienen que estar conseguidos.
  const earned = ['primer-acierto', 'combo-5', 'combo-10', 'perfecta-1', 'primer-nivel', 'reto-diario-1', 'repaso-1', 'primera-batalla',
    'victorias-online-1', 'primer-planeta', 'cofres-1', 'primera-compra', 'ruleta-1', 'primer-amigo'];
  assert.deepEqual(earned.filter((id) => !(byId.get(id)?.tier >= 1)), [], 'logros que el viaje debería haber dado');
  // Y el progreso de casi todos los demás ya se ha movido. Los que faltan piden cosas que el viaje
  // no hace seguro (jefes, planeta perfecto, reto diario perfecto, las 3 misiones del día, subir de
  // liga) y los cubre journey-unlocks.test.js; los de El Gran Viaje, tablero-motor-salas.test.js; los de clásicos, clasicos-datos.test.js;
  // los del torneo, torneo-premios.test.js, los de ajedrez, ajedrez-datos.test.js, los de dibujar, dibuja-logros.test.js, y los de Multiplica Birds y de cálculo, birds-logros.test.js y clasicos-datos.test.js.
  const untouched = body.achievements.filter((achievement) => !(achievement.progress > 0)).map((achievement) => achievement.id).sort();
  const allowed = ['primer-jefe', 'aventura-5-jefes', 'aventura-completa', 'dificiles-25', 'niveles-perfectos-5', 'reto-perfecto', 'dia-completo-1',
    ...ACHIEVEMENTS.filter((achievement) => achievement.id.startsWith('liga-') || achievement.id.startsWith('torneo-') || ['crucigramas', 'clasicos', 'ajedrez', 'dibuja', 'birds', 'calculo'].includes(achievement.category) || ['gran-viaje', 'buscaemblemas', 'tres-mapas'].includes(achievement.id)).map((achievement) => achievement.id)];
  assert.deepEqual(untouched.filter((id) => !allowed.includes(id)), [], 'logros sin ningún progreso tras el viaje');
});

test('viaje: los avisos de /api/me cuadran con el estado real al terminar', async () => {
  const { ana, journey } = result;
  const me = await journey.me(ana);
  const missions = expectOk(await ana.client.get('/api/missions'));
  const claimable = [...missions.daily.missions, ...missions.weekly.missions].filter((mission) => mission.claimable).length;
  assert.equal(me.notices.missions, claimable);
  const achievements = expectOk(await ana.client.get('/api/achievements'));
  assert.equal(me.notices.achievements, achievements.achievements.filter((achievement) => achievement.isNew).length);
  const inventory = expectOk(await ana.client.get('/api/inventory'));
  assert.equal(me.notices.chests, inventory.chests.length);
  assert.deepEqual([me.notices.dailyReward, me.notices.wheel, me.notices.dailyChallenge], [false, false, false], 'lo de hoy ya está recogido y jugado');
  assert.equal(me.notices.friendRequests, 0);
  assert.equal(me.notices.soloGame, null);
});

test('viaje: el historial y las estadísticas recogen partidas individuales y online', async () => {
  const { ana } = result;
  const stats = expectOk(await ana.client.get('/api/stats'));
  const modes = new Set(stats.byMode.map((line) => line.mode));
  for (const mode of ['classic', 'timeattack', 'survival', 'adventure', 'daily', 'review']) assert.ok(modes.has(mode), `las estadísticas cuentan el modo ${mode}`);
  const online = emitted.filter((event) => event.type === 'game_end' && event.userId === ana.id && event.data.online);
  assert.deepEqual(online.map((event) => event.data.mode).sort(), ['private', 'private', 'quick'],
    'el profesor de una clase no juega: solo cuentan sus dos salas privadas y la batalla rápida');
});

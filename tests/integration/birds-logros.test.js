// Jugar a Multiplica Birds mueve los logros, las misiones, los títulos y el perfil de la web (docs/BIRDS.md §6), contra el servidor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../helpers.js';
import { newTeacher } from '../clases-kit.js';
import { gameDay } from '../../server/lib/dates.js';
import { MISSIONS_BY_ID, gameOf } from '../../server/data/missions.js';
import { CATALOG } from '../../shared/catalog.js';
import { campana, cuentas, juega, superados } from '../birds-kit.js';

const abre = async (t) => { const srv = await startTestServer(); t.after(() => srv.close()); return srv; };
const tiene = (srv, id, kind) => srv.db.prepare('SELECT item_id FROM owned_items WHERE user_id = ? AND kind = ? AND item_id LIKE ? ORDER BY item_id').pluck().all(id, kind, 'birds-%');
const logros = async (client) => (await client.get('/api/achievements')).body;
const misiones = async (client) => { const { daily, weekly } = (await client.get('/api/missions')).body; return [...daily.missions, ...weekly.missions]; };
/** Le pone esas misiones, sin empezar. */
function reparte(srv, userId, ids) {
  srv.services.missions.list(userId);
  const rows = srv.db.prepare('SELECT period, slot FROM missions_state WHERE user_id = ?').all(userId);
  for (const id of ids) {
    const def = MISSIONS_BY_ID.get(id), i = rows.findIndex((row) => row.period === def.period), [{ period, slot }] = rows.splice(i, 1);
    srv.db.prepare('UPDATE missions_state SET mission_id = ?, target = ?, progress = 0, data = NULL WHERE user_id = ? AND period = ? AND slot = ?').run(id, def.target, userId, period, slot);
  }
}
const lleva = (srv, userId) => Object.fromEntries(srv.db.prepare('SELECT mission_id, progress FROM missions_state WHERE user_id = ?').raw().all(userId));

test('el primer nivel da su logro y el avatar de Rojo, en el mismo premio y una sola vez', async (t) => {
  const srv = await abre(t), { client, id } = await srv.registerUser();
  const r = await juega(srv, client, '1-1');
  assert.deepEqual(r.pago.rewards.achievements.filter((a) => a.id.startsWith('birds-')).map((a) => [a.id, a.tier]), [['birds-niveles', 1]]);
  assert.deepEqual(r.pago.rewards.items, [{ kind: 'avatar', id: 'birds-red' }]);
  assert.ok(r.pago.rewards.coins >= r.pago.monedas + 20);
  const otra = await client.post(`/api/birds/partidas/${r.run}`, r.mandado), coins = srv.services.users.getWallet(id).coins;
  assert.deepEqual(otra.body.pago, r.pago); assert.equal(srv.services.users.getWallet(id).coins, coins);
  assert.deepEqual((await juega(srv, client, '1-2')).pago.rewards.items, [{ kind: 'avatar', id: 'birds-yellow' }]);
  assert.equal((await client.post('/api/inventory/equip', { kind: 'avatar', id: 'birds-yellow' })).status, 200);
  assert.deepEqual(tiene(srv, id, 'avatar'), ['birds-red', 'birds-yellow']);
});

test('jefes, marcos y títulos: al vencerlos; los de contar, con lo que suma el servidor', async (t) => {
  const srv = await abre(t), { client, id } = await srv.registerUser();
  superados(srv, id, campana(8)); superados(srv, id, ['9-1', '9-2', '9-3', '9-4', '9-5', '9-6', '9-7', '9-8', '9-9', '9-10', '9-11', '9-12', '9-13']);
  const r = await juega(srv, client, '9-14', { respuestas: cuentas('9-14', 5) }, { ms: 120_000 });
  assert.equal(r.pago.vale, true, JSON.stringify(r.pago));
  assert.deepEqual(tiene(srv, id, 'frame'), ['birds-titan']); assert.deepEqual(tiene(srv, id, 'title'), ['birds-vencedor-titanes']);
  assert.ok(r.pago.rewards.items.some((item) => item.kind === 'frame' && item.id === 'birds-titan'));
  const counters = srv.services.activity.getCounters(id);
  assert.equal(counters['birds:jefes'], 1); assert.equal(counters['birds:bien'], 5); assert.ok(Object.keys(counters).some((key) => key.startsWith('birds:tabla:')));
  // las alas llegan por otro camino
  const c = await client.post('/api/birds/contar', { alas: 3, torre: 10, oleada: 4 });
  assert.equal(c.status, 200, JSON.stringify(c.body));
  assert.deepEqual(c.body.rewards.items.map((item) => item.id).sort(), ['birds-ala-1', 'birds-ala-2', 'birds-ala-3', 'birds-escalador', 'birds-estrella-dorada']);
  // veinte victorias contra jefes y dos mil aciertos
  srv.services.activity.incrCounter(id, 'birds:jefes', 18); srv.services.activity.incrCounter(id, 'birds:bien', 1990);
  assert.deepEqual(srv.services.achievements.birdsAwards(id)(CATALOG.title.find((x) => x.id === 'birds-cazador').obtain), { current: 19, target: 20 });
  const otra = await juega(srv, client, '9-14', { respuestas: cuentas('9-14', 5) }, { ms: 120_000 });
  assert.deepEqual(otra.pago.rewards.items.map((item) => item.id).sort(), ['birds-cazador', 'birds-leyenda-mates']);
});

test('«Destructor de Fortalezas»: con los 2000 bloques que cuenta el juego, y no antes', async (t) => {
  const srv = await abre(t), { client, id } = await srv.registerUser(); await juega(srv, client, '1-1');
  const cuenta = async (bloques) => (await client.post('/api/birds/contar', { bloques })).body;
  assert.deepEqual((await cuenta(1999)).rewards.items, []);
  const r = await cuenta(1e9); assert.equal(r.cuenta.dichos.bloques, 2000); assert.deepEqual(r.rewards.items.map((x) => [x.kind, x.id]), [['title', 'birds-destructor']]);
  assert.deepEqual((await cuenta(2000)).rewards.items, [], 'una vez');
});

test('si se consiguió sin pasar por el aviso, se da al abrir Logros', async (t) => {
  const srv = await abre(t), { client, id } = await srv.registerUser();
  superados(srv, id, campana(2), 1);
  assert.deepEqual(tiene(srv, id, 'avatar'), []);
  const { achievements } = await logros(client);
  assert.deepEqual(tiene(srv, id, 'avatar'), ['birds-black', 'birds-blue', 'birds-ice', 'birds-red', 'birds-yellow']);
  assert.deepEqual(['birds-niveles', 'birds-mundos', 'birds-jefes'].map((one) => achievements.find((a) => a.id === one).tier), [1, 1, 1]);
  const nuevo = await srv.registerUser(); await logros(nuevo.client);
  assert.deepEqual(tiene(srv, nuevo.id, 'avatar'), [], 'quien no ha jugado, ninguno');
});

test('grupos: «Las ocho alas» no se enseña hasta abrir ENDGAME, y los de cálculo salen con las cartas o con Birds', async (t) => {
  const srv = await abre(t), { client, id } = await srv.registerUser(), profe = await newTeacher(srv, 'Profe Birds');
  const ids = async () => { const l = await logros(client); return { all: l.achievements.map((a) => a.id), groups: l.categories.map((c) => c.id) }; };
  let now = await ids();
  assert.equal(now.all.filter((one) => one.startsWith('birds-')).length, 9); assert.ok(!now.all.includes('birds-multiverso'));
  assert.ok(now.groups.includes('birds') && now.groups.includes('calculo'));
  const total = async () => (await logros(client)).summary.total;
  assert.equal(srv.services.achievements.summary(id).total, await total(), 'el perfil cuenta los mismos que la pantalla');
  superados(srv, id, campana(8)); now = await ids(); assert.ok(now.all.includes('birds-multiverso'));
  const pon = async (modes) => { const r = await profe.client.patch('/api/teacher/control', { modes }); assert.equal(r.status, 200, JSON.stringify(r.body)); return ids(); };
  const calculo = ({ all }) => all.filter((one) => ['clasicos-calculo', 'clasicos-seguidas', 'clasicos-tablas', 'clasicos-domar', 'clasicos-variado'].includes(one)).length;
  now = await pon({ classics: false }); assert.deepEqual([calculo(now), now.groups.includes('clasicos')], [4, false], '«De todo un poco» pide tipos que solo salen en las cartas');
  now = await pon({ classics: true, birds: false }); assert.deepEqual([calculo(now), now.groups.includes('birds')], [5, false]);
  now = await pon({ classics: false, birds: false }); assert.deepEqual([calculo(now), now.groups.includes('calculo')], [0, false]);
  now = await pon({ classics: true, birds: true }); assert.ok(now.groups.includes('birds'), 'al encender vuelven');
});

test('misiones: quien solo juega a Birds recibe las tres suyas; quien también juega al Trivial, una; quien no juega, ninguna', async (t) => {
  const srv = await abre(t), solo = await srv.registerUser(), otro = await srv.registerUser();
  await juega(srv, solo.client, '1-1');
  assert.deepEqual((await misiones(solo.client)).map((m) => gameOf(MISSIONS_BY_ID.get(m.id))), Array(6).fill('birds'));
  assert.ok((await misiones(otro.client)).every((m) => gameOf(MISSIONS_BY_ID.get(m.id)) === null));
  const now = Date.now();
  srv.db.prepare("INSERT INTO game_history (user_id, mode, pack_ids, difficulty, correct, total, score, day, finished_at) VALUES (?, 'classic', '[\"alfa\"]', 1, 5, 10, 100, ?, ?)").run(solo.id, gameDay(now), now);
  srv.advanceDays(7);
  assert.deepEqual((await misiones(solo.client)).filter((m) => gameOf(MISSIONS_BY_ID.get(m.id)) === 'birds').map((m) => m.period).sort(), ['daily', 'weekly'], 'una al día y una a la semana');
  srv.advanceDays(14);
  assert.ok((await misiones(solo.client)).every((m) => gameOf(MISSIONS_BY_ID.get(m.id)) === null), 'a las dos semanas sin jugar, las de siempre');
});

test('misiones: avanzan con las partidas, las seguidas pasan de un nivel a otro, y repetir un nivel también vale', async (t) => {
  const srv = await abre(t), { client, id } = await srv.registerUser();
  reparte(srv, id, ['d-birds-seguidas-8', 'd-birds-tabla-2', 'd-birds-pajaros-3', 'w-birds-niveles-8', 'w-birds-redondos-5', 'w-birds-objetos-3']);
  await juega(srv, client, '1-1', { respuestas: cuentas('1-1', 5), pajaros: ['red'], enemigos: 2, objetos: 0 });
  assert.deepEqual(lleva(srv, id), { 'd-birds-seguidas-8': 5, 'd-birds-tabla-2': 5, 'd-birds-pajaros-3': 1, 'w-birds-niveles-8': 1, 'w-birds-redondos-5': 1, 'w-birds-objetos-3': 0 });
  const r = await juega(srv, client, '1-1', { respuestas: cuentas('1-1', 5), pajaros: ['red', 'yellow'], estrellas: 2, objetos: 1 });
  for (const mision of ['d-birds-tabla-2', 'd-birds-seguidas-8']) assert.ok(r.pago.rewards.missions.some((m) => m.id === mision), `${mision} se dice al acabar el nivel`);
  assert.deepEqual(lleva(srv, id), { 'd-birds-seguidas-8': 8, 'd-birds-tabla-2': 10, 'd-birds-pajaros-3': 2, 'w-birds-niveles-8': 2, 'w-birds-redondos-5': 1, 'w-birds-objetos-3': 1 });
  const cobro = await client.post('/api/missions/d-birds-tabla-2/claim'); assert.equal(cobro.status, 200); assert.equal(cobro.body.rewards.coins, 50);
  // entrenar: solo las seguidas
  reparte(srv, id, ['d-birds-bien-20']);
  await juega(srv, client, undefined, { tipo: 'entrenar', nivel: undefined, respuestas: cuentas('1-1', 5) });
  assert.equal(lleva(srv, id)['d-birds-bien-20'] ?? 0, 0);
});

test('misiones: con Birds apagado se cambian por otras, menos la que se está jugando y las ya hechas', async (t) => {
  const srv = await abre(t), { client, id } = await srv.registerUser(), profe = await newTeacher(srv, 'Profe Apaga');
  await juega(srv, client, '1-1', { respuestas: cuentas('1-1', 5) });
  reparte(srv, id, ['d-birds-bien-20', 'd-birds-niveles-3', 'd-birds-tabla-2']);
  srv.db.prepare("UPDATE missions_state SET progress = target, completed_at = 1 WHERE user_id = ? AND mission_id = 'd-birds-tabla-2'").run(id);
  const { run } = (await client.post('/api/birds/partidas', { tipo: 'nivel', nivel: '1-2' })).body; assert.ok(run);
  await profe.client.patch('/api/teacher/control', { modes: { birds: false } });
  assert.equal((await misiones(client)).filter((m) => m.id.includes('-birds-')).length, 6, 'está jugando: se esperan');
  srv.advanceTime(3_700_000);
  assert.deepEqual((await misiones(client)).filter((m) => m.id.includes('-birds-')).map((m) => m.id), ['d-birds-tabla-2']);
});

test('el perfil enseña lo suyo de Birds a uno mismo y a sus amigos, y a nadie más', async (t) => {
  const srv = await abre(t), ana = await srv.registerUser(), leo = await srv.registerUser();
  const ve = async (client, who) => (await client.get(`/api/profile/${encodeURIComponent(who.user.username)}`)).body;
  const suyo = async (client, who) => { const body = await ve(client, who); return (body.profile ?? body).birds; };
  assert.equal(await suyo(ana.client, ana), null);
  superados(srv, ana.id, campana(1));
  assert.deepEqual(await suyo(ana.client, ana), { mundo: 2, estrellas: 30, niveles: 10, adornos: 0 });
  assert.equal(await suyo(leo.client, ana), null);
});

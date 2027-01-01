// Multiplica Birds en los logros, las misiones y el catálogo (docs/BIRDS.md §6): que nada sea imposible y que a quien no juega no le cambie nada.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG } from '../../shared/catalog.js';
import { BIRDS_NAME } from '../../shared/birds/contrato.js';
import { DESAFIOS, GUARIDAS, LEGENDARIOS, MUNDOS, NIVELES, PAJAROS, nivelPorId } from '../../shared/birds/niveles.js';
import { avancePremio } from '../../shared/birds/premios.js';
import { TOPES_DICHO, jefesVencidos, pajarosGanados, totalEstrellas } from '../../shared/birds/progreso.js';
import { ACHIEVEMENTS } from '../../server/data/achievements.js';
import { CON_TESORO, MISSIONS, MISSIONS_BY_ID, TABLAS_MISION, gameOf, isEligible, missionsOf, pickMissions, pickReplacement } from '../../server/data/missions.js';

const DE_BIRDS = Object.entries(CATALOG).flatMap(([kind, items]) => items.filter(({ obtain }) => obtain.type === 'birds').map((item) => ({ kind, ...item })));
/** Lo que da services/birds.js → hechos() con esos niveles superados con tres estrellas. */
function hechosDe(niveles, { guaridas = [], legendarios = [], dichos = { album: [] }, adornos = 0, retos = {} } = {}) {
  const porNivel = Object.fromEntries(niveles.map((id) => [id, 3]));
  return {
    niveles: niveles.length, estrellas: totalEstrellas(porNivel), mundos: MUNDOS.filter((m) => m.final in porNivel).map((m) => m.id), jefes: jefesVencidos(porNivel, guaridas), perfectos: niveles.length,
    medallas: Object.values(retos).reduce((n, x) => n + x, 0), retos, legendarios, guaridas, adornos, pajaros: pajarosGanados(porNivel, dichos), dichos, porNivel,
  };
}
const TODO = hechosDe(NIVELES.map((l) => l.id), {
  guaridas: GUARIDAS.map((g) => g.id), legendarios: LEGENDARIOS.map((l) => l.id), dichos: { ...TOPES_DICHO, album: [] }, adornos: 167, retos: Object.fromEntries(DESAFIOS.map((d) => [d.id, 3])),
});
const NINGUNA = { jefes: 0, bien: 0, tablas: {} }, MUCHAS = { jefes: 20, bien: 2000, tablas: Object.fromEntries(Array.from({ length: 11 }, (_, i) => [i + 2, 20])) };
const llega = ({ obtain }, hechos, cuentas) => { const { llevo, de } = avancePremio(obtain.camino, hechos, cuentas); assert.ok(Number.isInteger(llevo) && de >= 1 && llevo <= de, obtain.como); return llevo >= de; };

test('12 avatares, 12 marcos y 27 títulos: cada uno con su camino, dicho en una frase corta', () => {
  assert.deepEqual(['avatar', 'frame', 'title', 'theme'].map((kind) => DE_BIRDS.filter((item) => item.kind === kind).length), [12, 12, 27, 0]);
  assert.deepEqual(DE_BIRDS.filter((item) => item.kind === 'avatar').map((item) => [item.art, item.name]), PAJAROS.map((p) => [p.id, `Pájaro ${p.nombre}`]));
  for (const { id, obtain: { como } } of DE_BIRDS) assert.ok(id.startsWith('birds-') && como.length <= 60 && !/[.]/.test(como) && !como.includes(BIRDS_NAME), `${id}: ${como}`);
  for (const { obtain: { camino, como } } of DE_BIRDS) if (camino.tipo === 'legendario') assert.ok(como.includes(`«${LEGENDARIOS.find((l) => l.id === camino.reto).nombre}»`));
  for (const items of Object.values(CATALOG)) assert.equal(new Set(items.map((item) => item.name.toLowerCase())).size, items.length, 'dos cosas con el mismo nombre');
});

test('quien no ha jugado no tiene ninguno; con el juego acabado los tiene todos, menos el que espera a que el juego cuente los bloques', () => {
  assert.deepEqual(DE_BIRDS.filter((item) => llega(item, hechosDe([]), NINGUNA)), []);
  assert.deepEqual(DE_BIRDS.filter((item) => llega(item, hechosDe(['1-1']), NINGUNA)).map((item) => item.id), ['birds-red'], 'con un nivel, Rojo');
  const faltan = DE_BIRDS.filter((item) => !llega(item, TODO, MUCHAS)).map((item) => item.id);
  assert.deepEqual(faltan, 'bloques' in TOPES_DICHO ? [] : ['birds-destructor']);
  assert.ok(llega(DE_BIRDS.find((item) => item.id === 'birds-destructor'), { ...TODO, dichos: { ...TODO.dichos, bloques: 2000 } }, NINGUNA));
});

test('los 10 logros: 6.240 monedas y 56 gemas, y todos se pueden acabar', () => {
  const mine = ACHIEVEMENTS.filter((a) => a.category === 'birds');
  assert.equal(mine.length, 10);
  const sum = (key) => mine.flatMap((a) => a.tiers).reduce((n, t) => n + t.reward[key], 0);
  assert.deepEqual([sum('coins'), sum('gems')], [6240, 56]);
  for (const a of mine) assert.ok(a.metric({ birds: TODO }) >= a.tiers.at(-1).target, a.id);
  assert.deepEqual(ACHIEVEMENTS.filter((a) => a.category === 'calculo').map((a) => a.id), ['clasicos-calculo', 'clasicos-seguidas', 'clasicos-tablas', 'clasicos-domar', 'clasicos-variado']);
});

test('los niveles con algo escondido son los del juego', () => {
  const dir = join(import.meta.dirname, '..', '..', 'birds', 'src', 'data', 'levels'), found = [];
  for (const file of readdirSync(dir).filter((name) => /^world\d+\.js$/.test(name))) {
    for (const [, id] of readFileSync(join(dir, file), 'utf8').matchAll(/id:\s*'(\d+-\d+):[\w-]+',\s*type:\s*'(?:key|chest|relic|fragment)'/g)) found.push(id);
  }
  assert.ok(found.length > 30);
  assert.deepEqual([...CON_TESORO].sort(), found.sort());
  for (const id of CON_TESORO) assert.ok(nivelPorId(id), id);
});

const BASE = { online: true, packs: 8, wrong: 50 }, CAN = { tabla: 7, birds: 12, boss: true, hidden: 9 };
const games = (missions) => missions.map(gameOf);

test('misiones: a quien no juega a Birds no le cambia nada, y a quien juega le tocan las suyas', () => {
  for (const period of ['daily', 'weekly']) for (let i = 0; i < 60; i++) {
    const seed = `s${i}`, usual = pickMissions(period, seed, BASE), crosswords = pickMissions(period, seed, { ...BASE, crosswords: 1 });
    assert.ok(games(usual).every((game) => game === null));
    assert.deepEqual(pickMissions(period, seed, { ...BASE, birdsCan: CAN }), usual);
    const one = pickMissions(period, seed, { ...BASE, birds: 1, birdsCan: CAN });
    assert.deepEqual([games(one).filter(Boolean), one.filter((m) => usual.includes(m)).length], [['birds'], 2], 'una suya, y las otras dos las de siempre');
    const both = pickMissions(period, seed, { ...BASE, crosswords: 1, birds: 1, birdsCan: CAN });
    assert.deepEqual(games(both).filter(Boolean).sort(), ['birds', 'crosswords']);
    assert.deepEqual(both.filter((m) => gameOf(m) === 'crosswords'), crosswords.filter((m) => gameOf(m) === 'crosswords'), 'la de crucigramas, la misma');
    const only = pickMissions(period, seed, { ...BASE, birds: 3, birdsCan: CAN });
    assert.deepEqual([games(only), new Set(only.map((m) => m.group)).size], [['birds', 'birds', 'birds'], 3]);
    assert.ok(only.every((m) => m.requires.tabla === undefined || m.requires.tabla === 7));
    const takenIds = one.map((m) => m.id), swap = pickReplacement(period, seed, { ...BASE, birds: 1, birdsCan: CAN }, { takenIds, canUse: () => true });
    assert.equal(gameOf(swap), null, 'si ya tiene la suya, el recambio es de las de siempre');
  }
});

test('misiones: quien empieza y quien lo tiene todo reciben tres que se pueden hacer', () => {
  const NUEVO = { tabla: 2, birds: 1, boss: false, hidden: 0 }, ACABADO = { ...CAN, hidden: -1 };
  for (const can of [NUEVO, ACABADO]) for (const period of ['daily', 'weekly']) for (let i = 0; i < 60; i++) {
    const three = pickMissions(period, `x${i}`, { ...BASE, birds: 3, birdsCan: can });
    assert.deepEqual(games(three), ['birds', 'birds', 'birds']);
    assert.ok(three.every(({ id }) => id !== 'w-birds-objetos-3' && (can.boss || id !== 'w-birds-jefes-2') && (can.birds >= 3 || id !== 'd-birds-pajaros-3')));
  }
  for (const mission of MISSIONS.filter((m) => gameOf(m) === 'birds')) {
    assert.ok(mission.name.includes(BIRDS_NAME), mission.id);
    const [low, high] = mission.period === 'daily' ? [40, 60] : [200, 250];
    assert.ok(mission.reward.coins >= low && mission.reward.coins <= high, mission.id);
    assert.equal(isEligible(mission, { ...BASE, birds: 3, birdsCan: { ...CAN, tabla: mission.requires.tabla ?? 7 }, modesOff: ['birds'] }), false);
  }
  assert.equal(missionsOf('daily').filter((m) => gameOf(m) === 'birds').length - TABLAS_MISION.length + 1, 8);
  assert.equal(missionsOf('weekly').filter((m) => gameOf(m) === 'birds').length, 5);
});

test('misiones: qué cuenta de cada partida', () => {
  const run = { tipo: 'nivel', id: '1-5', gana: true, estrellas: 3, bien: 6, mal: 1, tablas: { 2: 4, 7: 2 }, jefe: 'v1', enemigos: 4, pajaros: ['red', 'yellow'], objetos: 1 };
  const value = (id, data) => MISSIONS_BY_ID.get(id).events.birds_run(data);
  const all = ['d-birds-bien-20', 'd-birds-tabla-7', 'd-birds-enemigos-10', 'd-birds-estrellas-6', 'd-birds-niveles-3', 'd-birds-redondo-1', 'w-birds-jefes-2', 'w-birds-objetos-3'];
  assert.deepEqual(all.map((id) => value(id, run)), [6, 2, 4, 3, true, true, true, 1]);
  assert.deepEqual(value('d-birds-pajaros-3', run), ['red', 'yellow']);
  for (const id of all) assert.ok(!value(id, { ...run, tipo: 'entrenar', jefe: null }), `${id}: entrenar no cuenta`);
  for (const id of ['d-birds-estrellas-6', 'd-birds-niveles-3', 'd-birds-redondo-1']) { assert.ok(!value(id, { ...run, gana: false })); assert.ok(!value(id, { ...run, tipo: 'reto' }), id); }
  const streak = MISSIONS_BY_ID.get('d-birds-seguidas-8').events.calc_answer;
  assert.deepEqual([{ ok: true, skill: 'tablas' }, { ok: false, skill: 'largas' }, { ok: true, skill: 'suma' }, { ok: true, side: true }].map((d) => streak(d)), [true, false, null, null]);
});

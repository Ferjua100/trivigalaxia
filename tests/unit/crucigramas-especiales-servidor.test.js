// Gigantes y experto: lo que declara el servidor sin arrancarlo (docs/CRUCIGRAMAS.md §13.6 y §13.7). Jugarlos, en tests/integration/crucigramas-especiales.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG } from '../../shared/catalog.js';
import { CROSSWORDS, CROSSWORD_MAPS } from '../../shared/crosswords.js';
import { ACHIEVEMENTS, ACHIEVEMENTS_BY_ID } from '../../server/data/achievements.js';
import { MISSIONS, isCrossword } from '../../server/data/missions.js';
import { howToGet } from '../../server/services/shop.js';

test('cada marco dice con su mapa cómo se consigue', () => {
  const frames = CATALOG.frame.filter((item) => item.obtain.type === 'giant');
  assert.deepEqual(frames.map((item) => howToGet(item.obtain)), CROSSWORD_MAPS.map(({ name }) => `Completa el gigante ${name.replace(/^El /, 'del ').replace(/^La /, 'de la ')}.`));
});

test('logros: los de gigantes y coronas caben en lo que hay, y ninguno de los de antes mira sus contadores', () => {
  const targets = (id) => ACHIEVEMENTS_BY_ID.get(id).tiers.map((tier) => tier.target);
  assert.deepEqual([targets('cruci-mapas'), targets('cruci-gigantes'), targets('cruci-coronas')], [[1, 4, 12], [1, 4, 12], [10, 60, 240]], 'con más mapas, las metas de siempre no se alejan (§14)');
  const all = CROSSWORD_MAPS.length;
  assert.deepEqual([targets('cruci-album'), targets('cruci-veinte-gigantes'), targets('cruci-todas-coronas')], [[all], [all], [all * CROSSWORDS.perMap]], 'y las de tenerlo todo van aparte');
  assert.deepEqual([1, 4].map(ACHIEVEMENTS_BY_ID.get('cruci-gigantes').desc), ['Termina 1 crucigrama gigante.', 'Termina 4 crucigramas gigantes.']);
  const read = [];
  const m = new Proxy({}, { get: (_, key) => (key === 'counter' ? (name) => { read.push(name); return 0; } : { xp: 0, best: 0 }) });
  for (const def of ACHIEVEMENTS.filter(({ id }) => !['cruci-gigantes', 'cruci-coronas', 'cruci-veinte-gigantes', 'cruci-todas-coronas'].includes(id) && !id.startsWith('birds-'))) def.metric(m);
  assert.deepEqual(read.filter((name) => /giants|crown/.test(name)), []);
});

test('misiones: una corona no mueve ninguna; un gigante, las de terminar, palabras, estrellas y secretas', () => {
  const done = { map: 'barrio', stars: 3, newStars: 3, helps: 0, told: 0, guessed: true, rows: 16, own: 16, first: true, onTime: false, streak: 0, zoneDone: false, mapDone: false };
  const moved = (data) => MISSIONS.filter(isCrossword).filter((mission) => mission.events.crossword_done(data, { day: '2026-01-12' })).map((mission) => mission.id);
  assert.deepEqual(moved({ ...done, kind: 'expert', stars: 1, newStars: 0, guessed: false, first: false }), []);
  assert.deepEqual(moved({ ...done, kind: 'giant' }), ['d-cruci-hechos-2', 'd-cruci-estrellas-5', 'd-cruci-filas-12', 'd-cruci-secreta-1', 'w-cruci-hechos-10', 'w-cruci-filas-60']);
});

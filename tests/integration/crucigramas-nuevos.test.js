// Los mapas nuevos en el servidor (docs/CRUCIGRAMAS.md §14): cuándo se abren, que se juegan como los de siempre y que nadie pierde nada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CROSSWORDS, CROSSWORD_MAP_IDS } from '../../shared/crosswords.js';
import { FIRST_MAPS, NEW_MAPS } from '../../tools/crosswords/bank.mjs';
import { range, startSolo } from '../cruci-solo-kit.js';

const mapsOf = async (solo, who) => (await solo.ok(who.client.get('/api/crosswords'))).maps;
const open = (maps) => maps.filter((m) => m.open).map((m) => m.id);
const achievement = async (solo, who, id) => (await solo.ok(who.client.get('/api/achievements'))).achievements.find((a) => a.id === id);

test('sin montar no existen: ni en la lista, ni para abrir, ni como fondo, ni su marco en la tienda', async (t) => {
  const solo = await startSolo(t), ana = await solo.registerUser();
  for (const id of FIRST_MAPS) solo.mark(ana, range(id, 1, 20));
  assert.deepEqual((await mapsOf(solo, ana)).map((m) => m.id), [...FIRST_MAPS]);
  await solo.fails(ana.client.get('/api/crosswords/maps/castillo'), 404, 'not_found');
  for (const play of ['castillo-01', 'x-castillo-01', 'g-castillo']) await solo.fails(ana.client.post('/api/crosswords/plays', { play }), 404, 'not_found');
  assert.equal((await solo.ok(ana.client.get('/api/shop'))).items.frame.some((frame) => frame.id === 'gigante-castillo'), false);
});

test('montados, se abren jugando, cada ocho: quien ya lleva muchos encuentra varios abiertos', async (t) => {
  const solo = await startSolo(t, { crosswords: 'todos', specials: ['castillo'] }), [nuevo, ana, leo] = [await solo.registerUser(), await solo.registerUser(), await solo.registerUser()];
  const maps = await mapsOf(solo, nuevo);
  assert.deepEqual(maps.map((m) => m.id), [...CROSSWORD_MAP_IDS]);
  assert.equal(open(maps).length, CROSSWORDS.mapsOpen);
  solo.mark(ana, [...range('barrio', 1, 20), ...range('campamento', 1, 20), ...range('atracciones', 1, 20), ...range('pirata', 1, 19)]);
  assert.deepEqual(open(await mapsOf(solo, ana)), [...FIRST_MAPS], '79 hechos: los doce, como siempre');
  assert.deepEqual((await solo.finish(ana, 'pirata-20')).finished.openedMaps, ['castillo'], 'el 80 abre el primero de los nuevos');
  for (const id of FIRST_MAPS) solo.mark(leo, range(id, 1, 20));
  assert.deepEqual(open(await mapsOf(solo, leo)), [...CROSSWORD_MAP_IDS], 'con los 240, todos');

  // se juega como cualquiera: crucigrama, y al completar el mapa, su gigante y su marco
  const { finished } = await solo.finish(leo, 'castillo-01');
  assert.equal(finished.stars, 3);
  solo.mark(leo, range('castillo', 2, 19));
  await solo.finish(leo, 'castillo-20'); await solo.finish(leo, 'x-castillo-01'); await solo.finish(leo, 'g-castillo');
  assert.equal((await solo.ok(leo.client.post('/api/inventory/equip', { kind: 'frame', id: 'gigante-castillo' }))).equipped.frame, 'gigante-castillo');
});

test('logros: las metas de doce y de 240 siguen donde estaban, y las de tenerlo todo van aparte', async (t) => {
  const solo = await startSolo(t, { crosswords: 'todos' }), ana = await solo.registerUser();
  const { activity } = solo.services;
  activity.incrCounter(ana.id, 'cw:maps', 11);
  for (const id of FIRST_MAPS.slice(0, 11)) solo.mark(ana, range(id, 1, 20));
  solo.mark(ana, range('robots', 1, 19));
  const { finished } = await solo.finish(ana, 'robots-20');
  assert.ok(finished.rewards.achievements.some((a) => a.id === 'cruci-mapas' && a.tier === 3), 'el que tenía once mapas consigue el oro con el doce');
  const [old, album] = [await achievement(solo, ana, 'cruci-mapas'), await achievement(solo, ana, 'cruci-album')];
  assert.deepEqual([old.tiers.at(-1).target, album.tiers.at(-1).target, album.progress], [12, CROSSWORD_MAP_IDS.length, 12]);
  assert.equal(NEW_MAPS.length + FIRST_MAPS.length, album.tiers[0].target);
});

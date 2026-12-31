// El catálogo de los emotes y sus reglas puras (docs/EMOTES.md §2, §4 y §8): shared/emotes.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACHIEVEMENTS_BY_ID } from '../../server/data/achievements.js';
import { CATALOG, RARITIES } from '../../shared/catalog.js';
import { CALM_EMOTES } from '../../shared/clasicos/online.js';
import { CONTROL, EMOTES as EMOJIS } from '../../shared/constants.js';
import { LEVEL_TRACK } from '../../shared/levels.js';
import { calmUntil, momentOf, rankEnded } from '../../server/realtime/lib/emotes.js';
import { CHEST_EMOTE_CHANCE, DEFAULT_WHEEL, DRAWN_EMOTES, EMOTES, EMOTE_TIMES, GRUPO, WHEEL_SIZE, comoSeConsigue, findEmote, fraseVale, levelEmote, valeAhora } from '../../shared/emotes.js';

const ids = (list) => list.map(({ id }) => id);
const count = (key) => Object.fromEntries([...Map.groupBy(EMOTES, key)].map(([k, list]) => [k, list.length]));

test('50 emotes, sin repetir id ni nombre, y con todo lo que hace falta', () => {
  assert.equal(EMOTES.length, 50);
  for (const key of ['id', 'name', 'hace']) assert.equal(new Set(EMOTES.map((emote) => emote[key])).size, 50, `${key} repetido`);
  for (const emote of EMOTES) {
    assert.match(emote.id, /^[a-z]{2,16}$/, emote.id);
    assert.ok(Object.hasOwn(RARITIES, emote.rarity), `${emote.id}: rareza ${emote.rarity}`);
    assert.ok(Number.isInteger(emote.viejo) && EMOJIS[emote.viejo], `${emote.id}: el emoji de siempre`);
    assert.ok(comoSeConsigue(emote).length > 8, `${emote.id}: cómo se consigue`);
    assert.doesNotMatch(comoSeConsigue(emote), /undefined|#/, emote.id);
    assert.ok(Object.isFrozen(emote) && Object.isFrozen(emote.obtain));
    assert.equal(findEmote(emote.id), emote);
  }
  assert.equal(findEmote('del-futuro'), null);
  const items = new Set(Object.values(CATALOG).flat().map(({ name }) => name));
  assert.ok(EMOTES.every(({ name }) => !items.has(name)), 'no van en CATALOG: ni cofres de siempre, ni oferta del día');
});

test('el recuento del contrato: rarezas y formas de conseguirlos', () => {
  assert.deepEqual(count(({ rarity }) => rarity), { comun: 13, raro: 18, epico: 15, legendario: 4 });
  assert.deepEqual(count(({ obtain }) => obtain[0]), { entrada: 9, logro: 25, cuenta: 2, deberes: 1, repaso: 1, globo: 1, ayudar: 1, clan: 1, planeta: 1, nivel: 3, tienda: 4, cofre: 1 });
  assert.deepEqual(ids(EMOTES.filter(({ clase }) => clase)), ['globo', 'libro', 'todos', 'mano', 'pina', 'bandera']);
  assert.equal(EMOTES.filter(({ clase }) => !clase).length, 44, '«Tienes 12 de 44»');
  for (const { id, obtain, clase } of EMOTES) if (!['logro', 'cuenta'].includes(obtain[0])) assert.ok(GRUPO[obtain[0]] && Boolean(clase) === /^Mi /.test(GRUPO[obtain[0]]), id);
});

test('se sale con 22: los 16 de la muestra y los seis de entrada', () => {
  assert.deepEqual(ids(DRAWN_EMOTES).toSorted(), ['aplauso', 'animo', 'baile', 'calma', 'choca', 'despegue', 'encanta', 'escalera', 'fiesta', 'globo', 'hola', 'hula', 'jaque', 'lapiz', 'llanto', 'mascuatro', 'ostras', 'pienso', 'piedra', 'risa', 'sueno', 'uf'].toSorted());
  assert.ok(EMOTES.filter(({ obtain }) => obtain[0] === 'entrada').every(({ dibujo }) => dibujo), 'los de entrada los tiene todo el mundo desde el primer día');
  assert.ok(EMOTES.filter(({ obtain }) => ['clan', 'planeta'].includes(obtain[0])).every(({ dibujo }) => !dibujo), 'los del clan esperan al clan');
});

test('los logros existen con ese nivel, y el motivo de «Te echo una mano» también', () => {
  for (const { id, obtain: [type, logro, tier] } of EMOTES) {
    if (type !== 'logro') continue;
    assert.ok(ACHIEVEMENTS_BY_ID.get(logro)?.tiers[tier - 1], `${id}: ${logro} nivel ${tier}`);
  }
  // La frase dice el número de verdad: si alguien cambia el del logro, esto avisa.
  for (const { id, obtain: [type, logro, tier] } of EMOTES) {
    const target = type === 'logro' && ACHIEVEMENTS_BY_ID.get(logro).tiers[tier - 1].target;
    if (target > 1) assert.ok(comoSeConsigue(findEmote(id)).includes(` ${target} `), `${id}: ${target} no sale en «${comoSeConsigue(findEmote(id))}»`);
  }
  assert.ok(CONTROL.giftReasons.some(({ id }) => id === 'ayuda'));
});

test('los de entrada cubren los ocho emojis de antes, cada uno en su hueco', () => {
  assert.equal(EMOJIS.length, WHEEL_SIZE);
  assert.deepEqual(DEFAULT_WHEEL.map((id) => findEmote(id).viejo), [0, 1, 2, 3, 4, 5, 6, 7], 'la rueda de entrada va en el orden de los emojis de antes');
  assert.deepEqual(ids(EMOTES.filter(({ obtain }) => obtain[0] === 'entrada')), [...DEFAULT_WHEEL, 'calma']);
});

test('pican seis: ni en la calma ni yendo por delante. Los otros 44, siempre', () => {
  const sting = EMOTES.filter(({ pica }) => pica), free = EMOTES.filter(({ pica }) => !pica), at = (moment, now) => sting.filter((emote) => valeAhora(emote, moment, now)).length;
  assert.deepEqual(ids(sting), ['risa', 'prisas', 'llanto', 'mascuatro', 'jaque', 'sueno']);
  for (const moment of [undefined, {}, { calma: true }, { calma: true, hasta: 10 }, { delante: true }]) assert.ok(free.every((emote) => valeAhora(emote, moment, 5)), JSON.stringify(moment));
  assert.deepEqual([at(), at({}), at({ calma: true }), at({ delante: true }), at({ calma: true, delante: true })], [6, 6, 0, 0, 0]);
  assert.deepEqual([at({ calma: true, hasta: 10 }, 9), at({ calma: true, hasta: 10 }, 10), at({ calma: true, hasta: 10, delante: true }, 10)], [0, 6, 0], 'con hora, la calma se acaba sola');
});

test('en «Dibuja y adivina»: solo ánimos, o nada', () => {
  const free = (moment) => ids(DRAWN_EMOTES.filter((emote) => valeAhora(emote, moment, 0)));
  assert.deepEqual(free({ solo: 'animos' }), ['choca', 'animo', 'encanta', 'calma', 'escalera']);
  assert.deepEqual(EMOJIS.filter((_, viejo) => valeAhora({ viejo }, { solo: 'animos' })), CALM_EMOTES.toSorted((a, b) => EMOJIS.indexOf(a) - EMOJIS.indexOf(b)), 'los mismos emojis que enseña su pantalla');
  assert.deepEqual([free({ solo: 'nada' }), fraseVale({ solo: 'nada' }), fraseVale({ solo: 'animos' }), fraseVale({ calma: true, delante: true }), fraseVale()], [[], false, false, true, true]);
});

test('el momento de cada cual: de dónde sale que vaya por delante y que haya calma', () => {
  const [ana, leo, eva] = ['u1', 'u2', 'u3'].map((key) => ({ key })), room = { ended: null }, all = (people = [ana, leo, eva]) => people.map((one) => momentOf(room, one, people, false));
  assert.deepEqual(all(), [{}, {}, {}], 'sin lo que sea falso: viaja en cada instantánea');
  assert.deepEqual([0, 7, true].map((calma) => momentOf(room, ana, [ana, leo], calma)), [{}, { calma: true, hasta: 7 }, { calma: true }]);
  rankEnded(room, [[ana, 1], [leo, 3], [eva, 2]]);
  assert.deepEqual(all(), [{ delante: true }, {}, { delante: true }], 'todos menos la última persona');
  assert.deepEqual([all([ana]), all([leo, eva])], [[{}], [{}, { delante: true }]], 'si quien iba por detrás se ha ido, no queda de quien reírse');
  assert.deepEqual(momentOf(room, { key: 'u9' }, [ana, leo], false), {}, 'quien entra después no ha quedado en ningún puesto');
  rankEnded(room, [[ana, 1], [leo, 2], [eva, 2]]);
  assert.deepEqual(all(), [{ delante: true }, {}, {}], 'quienes empatan no van por delante de nadie');
  assert.deepEqual(JSON.parse(JSON.stringify(room)), room, 'se guarda con la sala');
  assert.deepEqual([calmUntil({}, 'a', 5), calmUntil({ b: 9 }, 'a', 5), calmUntil({ b: 9 }, 'a', 9), calmUntil({ a: 9, b: 9 }, 'a', 5), calmUntil({ a: 9, b: 9 }, 'c', 5)], [0, 9, 0, 0, 9], 'para quien lo ha sufrido, no');
});

test('frenos, cofres y niveles', () => {
  assert.deepEqual(EMOTE_TIMES, { everyMs: 3000, sameMs: 6000, highFiveMs: 12_000, calmMs: 4000 });
  assert.deepEqual(CHEST_EMOTE_CHANCE, { wood: 0.04, silver: 0.1, gold: 0.25 });
  assert.deepEqual(EMOTES.filter(({ obtain }) => obtain[0] === 'tienda').map(({ id, obtain }) => [id, obtain[1]]), [['pompas', 150], ['sueno', 350], ['pinguino', 350], ['cactus', 700]]);
  assert.equal(levelEmote(20).id, 'baile');
  assert.deepEqual([levelEmote(10), levelEmote(50), levelEmote(21)], [null, null, null], 'los que aún no están dibujados no se anuncian en el Camino');
  assert.ok(LEVEL_TRACK.every((entry) => !JSON.stringify(entry).includes('emote')), 'la tabla de niveles no cambia');
  const source = readFileSync(new URL('../../shared/emotes.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /^import /m, 'sin dependencias: lo usan el servidor y el navegador');
});

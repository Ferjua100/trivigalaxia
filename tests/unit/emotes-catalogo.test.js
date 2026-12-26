// El catálogo de los emotes y sus reglas puras (docs/EMOTES.md §2, §4 y §8): shared/emotes.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACHIEVEMENTS_BY_ID } from '../../server/data/achievements.js';
import { CATALOG, RARITIES } from '../../shared/catalog.js';
import { CONTROL, EMOTES as EMOJIS } from '../../shared/constants.js';
import { LEVEL_TRACK } from '../../shared/levels.js';
import { CHEST_EMOTE_CHANCE, DEFAULT_WHEEL, DRAWN_EMOTES, EMOTES, EMOTE_TIMES, GRUPO, WHEEL_SIZE, comoSeConsigue, findEmote, levelEmote, valeAhora, valeEnChat } from '../../shared/emotes.js';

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

test('el recuento del contrato: rarezas, tonos y formas de conseguirlos', () => {
  assert.deepEqual(count(({ rarity }) => rarity), { comun: 13, raro: 18, epico: 15, legendario: 4 });
  assert.deepEqual(count(({ tono }) => tono), { todos: 22, mio: 18, animo: 4, fiesta: 4, pausa: 2 });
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
  assert.deepEqual(DEFAULT_WHEEL.map((id) => findEmote(id).viejo), [0, 1, 2, 3, 4, 5, 6, 7], 'una pestaña anterior manda solo el número: la nueva pinta DEFAULT_WHEEL[i]');
  assert.ok(DEFAULT_WHEEL.every((id) => findEmote(id).obtain[0] === 'entrada'));
  assert.deepEqual(ids(EMOTES.filter(({ fijo }) => fijo)), ['calma']);
  assert.ok(!DEFAULT_WHEEL.includes('calma'), '«Con calma» no ocupa hueco');
});

test('cuándo vale cada tono', () => {
  const tones = ['animo', 'todos', 'mio', 'fiesta', 'pausa'], at = (moment) => tones.filter((tono) => valeAhora({ tono }, moment));
  assert.deepEqual(at({ fase: 'espera' }), ['animo', 'todos', 'mio', 'fiesta', 'pausa'], 'en la sala de espera, todos');
  assert.deepEqual(at({ fase: 'partida' }), ['animo', 'todos', 'mio', 'fiesta'], 'jugando, los de pausa dirían «date prisa»');
  assert.deepEqual(at({ fase: 'partida', pregunta: true }), ['animo', 'todos', 'fiesta'], 'con una pregunta abierta, ninguno que hable de quien lo manda');
  for (const fase of ['espera', 'partida', 'final']) assert.deepEqual(at({ fase, calma: true }), ['animo'], `en calma, solo ánimos (${fase})`);
  assert.deepEqual(at({ fase: 'final' }), tones, 'quien no gana los tiene todos');
  assert.deepEqual(at({ fase: 'final', gana: true }), ['animo', 'todos', 'fiesta', 'pausa'], 'quien gana no puede reír ni llorar');
  assert.deepEqual(at({ fase: 'final', gana: true, fiesta: true }), ['animo', 'todos', 'pausa'], 'y una sola fiesta');
  assert.deepEqual(at({ fase: 'final', fiesta: true }), ['animo', 'todos', 'mio', 'pausa'], 'la fiesta, una por persona');
  assert.equal(valeAhora({ tono: 'del-futuro' }, { fase: 'espera' }), false);
  assert.ok(!valeAhora(findEmote('aplauso'), { fase: 'partida', calma: true }), 'aplaudir a quien acaba de fallar suena a guasa');
  assert.ok(valeAhora(findEmote('calma'), { fase: 'partida', calma: true }));
});

test('en el chat del clan, 27: ninguno que ría, llore, celebre o aplauda', () => {
  const chat = EMOTES.filter(valeEnChat);
  assert.equal(chat.length, 27);
  assert.ok(chat.every(({ tono }) => ['animo', 'todos', 'pausa'].includes(tono)));
  assert.ok(!chat.some(({ id }) => id === 'aplauso'));
});

test('frenos, cofres y niveles', () => {
  assert.deepEqual(EMOTE_TIMES, { everyMs: 4000, sameMs: 10_000, highFiveMs: 12_000 });
  assert.deepEqual(CHEST_EMOTE_CHANCE, { wood: 0.04, silver: 0.1, gold: 0.25 });
  assert.deepEqual(EMOTES.filter(({ obtain }) => obtain[0] === 'tienda').map(({ id, obtain }) => [id, obtain[1]]), [['pompas', 150], ['sueno', 350], ['pinguino', 350], ['cactus', 700]]);
  assert.equal(levelEmote(20).id, 'baile');
  assert.deepEqual([levelEmote(10), levelEmote(50), levelEmote(21)], [null, null, null], 'los que aún no están dibujados no se anuncian en el Camino');
  assert.ok(LEVEL_TRACK.every((entry) => !JSON.stringify(entry).includes('emote')), 'la tabla de niveles no cambia');
  const source = readFileSync(new URL('../../shared/emotes.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /^import /m, 'sin dependencias: lo usan el servidor y el navegador');
});

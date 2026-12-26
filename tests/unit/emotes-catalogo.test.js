// El catálogo de los emotes y sus reglas puras (docs/EMOTES.md §2, §4 y §8): shared/emotes.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACHIEVEMENTS_BY_ID } from '../../server/data/achievements.js';
import { CATALOG, RARITIES } from '../../shared/catalog.js';
import { CONTROL, EMOTES as EMOJIS } from '../../shared/constants.js';
import { LEVEL_TRACK } from '../../shared/levels.js';
import { calmUntil, momentOf, rankEnded } from '../../server/realtime/lib/emotes.js';
import { CHEST_EMOTE_CHANCE, DEFAULT_WHEEL, DRAWN_EMOTES, EMOTES, EMOTE_TIMES, GRUPO, WHEEL_SIZE, comoSeConsigue, esCelebrar, findEmote, hayCalma, levelEmote, valeAhora, valeEnChat } from '../../shared/emotes.js';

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
  assert.deepEqual(count(({ tono }) => tono), { todos: 23, mio: 18, animo: 3, fiesta: 4, pausa: 2 });
  assert.deepEqual(count(({ obtain }) => obtain[0]), { entrada: 9, logro: 25, cuenta: 2, deberes: 1, repaso: 1, globo: 1, ayudar: 1, clan: 1, planeta: 1, nivel: 3, tienda: 4, cofre: 1 });
  assert.deepEqual(ids(EMOTES.filter(({ clase }) => clase)), ['globo', 'libro', 'todos', 'mano', 'pina', 'bandera']);
  assert.deepEqual(ids(EMOTES.filter(({ tono }) => tono === 'animo')), ['animo', 'calma', 'mano'], 'los que valen en calma: «¡Me encanta!» no, que se leería como «me encanta lo que te ha pasado»');
  assert.deepEqual(ids(EMOTES.filter(({ festeja }) => festeja)), ['aplauso', 'despegue', 'hula', 'bandera', 'baile']);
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
  const KINDS = { animo: findEmote('animo'), todos: findEmote('hola'), aplauso: findEmote('aplauso'), mio: findEmote('risa'), fiesta: findEmote('fiesta'), pausa: findEmote('sueno') }, ALL = Object.keys(KINDS);
  const at = (moment, now) => ALL.filter((kind) => valeAhora(KINDS[kind], moment, now)).join(' ');
  assert.equal(at({ fase: 'espera' }), 'animo todos aplauso mio fiesta pausa', 'en la sala de espera, todos');
  assert.equal(at({ fase: 'partida' }), 'animo todos aplauso mio fiesta', 'jugando, los de pausa dirían «date prisa»');
  assert.equal(at({ fase: 'partida', pregunta: true }), 'animo todos aplauso fiesta', 'con una pregunta abierta, ninguno que hable de quien lo manda');
  for (const fase of ['espera', 'partida', 'final']) for (const more of [{}, { delante: true }, { culpa: true }]) assert.equal(at({ fase, calma: true, ...more }), 'animo', `en calma, solo ánimos (${fase})`);
  assert.deepEqual([at({ fase: 'partida', calma: true, hasta: 5000 }, 4999), at({ fase: 'partida', calma: true, hasta: 5000 }, 5000)], ['animo', 'animo todos aplauso mio fiesta'], 'con hora, se acaba sola');
  assert.equal(at({ fase: 'final', fiestas: 1 }), 'animo todos aplauso mio fiesta pausa', 'quien va detrás de todos los tiene todos');
  assert.equal(at({ fase: 'final', fiestas: 0 }), 'animo todos aplauso mio pausa', 'el confeti, una vez por persona');
  for (const fase of ['partida', 'final', 'espera']) {
    assert.equal(at({ fase, delante: true, fiestas: 1 }), 'animo todos aplauso fiesta', `quien va por delante ni ríe, ni llora, ni bosteza (${fase})`);
    assert.equal(at({ fase, delante: true, fiestas: 0 }), 'animo todos', `y lo celebra una vez, con confeti, un aplauso o un baile (${fase})`);
  }
  assert.equal(at({ fase: 'partida', culpa: true }), 'animo todos', 'quien le acaba de hacer algo a alguien ni ríe ni lo celebra');
  assert.equal(valeAhora({ tono: 'del-futuro' }, { fase: 'espera' }), false);
  assert.ok(valeAhora(findEmote('calma'), { fase: 'partida', calma: true }));
  assert.deepEqual([hayCalma({ fase: 'partida' }), hayCalma({ calma: true }), hayCalma({ calma: true, hasta: 10 }, 9), hayCalma({ calma: true, hasta: 10 }, 10)], [false, true, true, false]);
  assert.deepEqual([{ fase: 'partida' }, { fase: 'final', delante: true }, { fase: 'partida', culpa: true }].map((moment) => ALL.filter((kind) => esCelebrar(KINDS[kind], moment)).join(' ')), ['fiesta', 'aplauso fiesta', 'aplauso fiesta']);
});

test('el momento de cada cual: de dónde sale que vaya por delante, que ya lo haya celebrado y que haya calma', () => {
  const [ana, leo, eva] = ['u1', 'u2', 'u3'].map((key) => ({ key })), people = [ana, leo, eva], room = { phase: 'finished', ended: null }, all = (who = people) => who.map((one) => momentOf(room, one, who));
  assert.deepEqual(momentOf({ phase: 'lobby' }, ana, people, { pregunta: false, calma: false, hasta: 0, culpa: false }), { fase: 'espera' }, 'sin lo que sea falso: viaja en cada instantánea');
  assert.deepEqual(momentOf({ phase: 'playing' }, ana, people, { pregunta: true, calma: true, hasta: 7, culpa: true }), { fase: 'partida', pregunta: true, calma: true, hasta: 7, culpa: true });
  rankEnded(room, [[ana, 1], [leo, 2], [eva, 2]]);
  assert.deepEqual(all(), [{ fase: 'final', delante: true, fiestas: 1 }, { fase: 'final', fiestas: 1 }, { fase: 'final', fiestas: 1 }], 'quienes empatan los últimos no van por delante de nadie');
  assert.deepEqual(all([ana]), [{ fase: 'final', fiestas: 1 }], 'si los demás se han ido, no queda de quien reírse');
  room.ended.partied.push('u1');
  rankEnded(room, [[ana, 1], [leo, 3], [eva, 2]]);
  assert.deepEqual(all().map(({ delante = false, fiestas }) => [delante, fiestas]), [[true, 0], [false, 1], [true, 1]], 'apuntarlo otra vez no devuelve la fiesta');
  assert.deepEqual(momentOf({ ...room, phase: 'playing' }, leo, people), { fase: 'partida' }, 'quien sigue jugando, sin contar fiestas');
  assert.deepEqual(momentOf(room, { key: 'u9' }, people), { fase: 'final', fiestas: 1 }, 'y quien entra después no ha quedado en ningún puesto');
  assert.deepEqual(JSON.parse(JSON.stringify(room)), room, 'se guarda con la sala');
  assert.deepEqual([calmUntil({}, 'a', 5), calmUntil({ b: 9, c: 7 }, 'a', 5), calmUntil({ b: 9 }, 'a', 9), calmUntil({ a: 9, b: 12 }, 'a', 5), calmUntil({ a: 4, b: 12 }, 'a', 5)], [0, 9, 0, 0, 12], 'a quien le ha pasado algo, no');
});

test('en el chat del clan, 27: ninguno que ría, llore, celebre o aplauda', () => {
  const chat = EMOTES.filter(valeEnChat);
  assert.equal(chat.length, 27);
  assert.ok(chat.every(({ tono }) => ['animo', 'todos', 'pausa'].includes(tono)));
  assert.ok(!chat.some(({ id }) => id === 'aplauso'));
});

test('frenos, cofres y niveles', () => {
  assert.deepEqual(EMOTE_TIMES, { everyMs: 4000, sameMs: 10_000, highFiveMs: 12_000, calmMs: 4000 });
  assert.deepEqual(CHEST_EMOTE_CHANCE, { wood: 0.04, silver: 0.1, gold: 0.25 });
  assert.deepEqual(EMOTES.filter(({ obtain }) => obtain[0] === 'tienda').map(({ id, obtain }) => [id, obtain[1]]), [['pompas', 150], ['sueno', 350], ['pinguino', 350], ['cactus', 700]]);
  assert.equal(levelEmote(20).id, 'baile');
  assert.deepEqual([levelEmote(10), levelEmote(50), levelEmote(21)], [null, null, null], 'los que aún no están dibujados no se anuncian en el Camino');
  assert.ok(LEVEL_TRACK.every((entry) => !JSON.stringify(entry).includes('emote')), 'la tabla de niveles no cambia');
  const source = readFileSync(new URL('../../shared/emotes.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /^import /m, 'sin dependencias: lo usan el servidor y el navegador');
});

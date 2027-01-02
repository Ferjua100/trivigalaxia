// Las monedas de Operation Royale (docs/ROYALE.md §6): del oro y las gemas del original a las de la cuenta, cuánto se paga de cada cosa, y que no queda ni un oro ni una gema que sean dinero.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { aMonedas } from '../../tools/royale/monedas.mjs';
import { TOPE_DIA, TOPE_WEB, crearCaja, motivo } from '../../royale/casa/caja.js';
import { COPAS_PARA_LA_LIGA } from '../../shared/royale/linea.js';
import { ECONOMY } from '../../shared/constants.js';
import { NOMBRES, crearMotor } from '../../server/royale/motor.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), lee = (f) => readFileSync(join(ROOT, f), 'utf8');
const archivos = Object.fromEntries(readdirSync(join(ROOT, 'royale/content')).filter((f) => f.endsWith('.json')).map((f) => [f, JSON.parse(lee(`royale/content/${f}`))])), viaja = JSON.parse(lee('public/royale/contenido.json'));
const recorre = (x, hace, camino = []) => { if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) { hace(k, v, camino); recorre(v, hace, [...camino, k]); } };
const AHORA = Date.UTC(2027, 0, 11, 9);

test('el contenido que viaja es el original con sus precios y premios en monedas, sin una sola gema', () => {
  const sale = aMonedas(archivos); Object.assign(sale['online_config.json'].lockstep, { inputDelayTicks: 12, adaptive: 0 }); sale['online_config.json'].matchmaking.aiOfferAfterSec = 30; sale['competitive_online.json'].unlock.onlineTrophies = COPAS_PARA_LA_LIGA;      // docs/ROYALE-EN-LINEA.md §8 y §10
  assert.doesNotMatch(JSON.stringify(viaja), /Multiplication Royale/); for (const f of Object.keys(sale)) if (viaja[f]) assert.deepEqual(viaja[f], sale[f], f);
  for (const [f, x] of Object.entries(viaja)) if (f !== 'math_operations.json') assert.doesNotMatch(JSON.stringify(x), /multiplicaci(ón|ones)/i, `${f}: se dice «operaciones»`);
  recorre(viaja, (k, v, camino) => { assert.doesNotMatch(k, /^(gems|retryGems|gemsIfNoChest|gemsMult)$/, camino.join('.')); if (/^(gold|upgradeGold)$/.test(k) && camino.at(-1) !== 'chestPool') for (const n of [v].flat()) assert.ok(Number.isInteger(n) && n >= 0, `${camino.join('.')}: ${n}`); });
  const t = viaja['rewards.json'].tables; assert.deepEqual([t.battle_win.gold, t.battle_draw.gold, t.battle_lose.gold], [6, 4, 2]);
  const precio = (id) => viaja['shop.json'].fixedOffers.find((o) => o.id === id)?.price.gold; assert.deepEqual([precio('chest_gold_gems'), precio('chest_magic_gems'), precio('gems_gold_s')], [90, 180, undefined]);
});

test('en lo que se lee no queda oro ni gemas que sean dinero: solo nombres y adornos', () => {
  const NOMBRE = /Repartimos|precio solo en oro|cofre[s]? de oro|liga (de )?oro|lluvia de gemas|balón de oro|gemas de colores/i, DINERO = /\b(tus|más|menos|el|las|con|en|de|por|faltan?|ganas?|cuesta|\d+|usar|cambiar|cambias|dan?|y|\}) (gemas?|oro)\b/i, raros = [];
  recorre(viaja, (k, v, camino) => { if (typeof v === 'string' && /^(desc|description|text|body|hint|how|title|info|tip|summary)/.test(k) && /\d+ (de )?(oro|gemas?)\b|\b(tus|usar|cambiar|ganar|faltan) (oro|gemas)\b/i.test(v) && !NOMBRE.test(v)) raros.push(`${camino.join('.')}: ${v}`); });
  const dir = join(ROOT, 'royale/src'); for (const f of readdirSync(dir, { recursive: true }).filter((x) => /^(ui|economy|progression|math)\/.*\.js$/.test(x))) for (const linea of readFileSync(join(dir, f), 'utf8').split('\n')) {
    if (/^\s*(\/\/|\*|\/\*)/.test(linea)) continue;
    for (const [x] of linea.replace(/\/\/ .*$/, '').matchAll(/'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`/g)) if (/[a-záéíóú] /i.test(x) && DINERO.test(x) && !NOMBRE.test(x)) raros.push(`${f}: ${x.slice(0, 160)}`);
  }
  assert.deepEqual(raros, []);
});

/** Una caja con la hora parada en `t`. */
function caja(mas = {}) { const estado = { saldo: 100, profe: false, dia: null, hoy: 0, web: TOPE_WEB, debe: 0, ultima: 0, bien: 0, pagos: {}, ...mas }, avisos = []; return { c: crearCaja({ bus: { emit: (n) => avisos.push(n) } }, estado), estado, avisos }; }
test('los topes: 400 al día de lo que se repite, lo de una vez aparte, y lo que no cabe en el de la web se queda a deber', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: AHORA }); assert.equal(TOPE_WEB, ECONOMY.dailyGameCoinCap);
  const { c, estado, avisos } = caja(); assert.equal(c.paga(390, 'chest:gold'), 390); assert.equal(c.paga(30, 'battle:classic'), 10); assert.deepEqual(avisos, ['caja:tope']); assert.equal(c.paga(30, 'battle:classic'), 0);
  assert.equal(c.paga(250, 'trophyRoad:3'), 250); assert.equal(c.paga(250, 'trophyRoad:3'), 0, 'una vez en la vida'); assert.equal(estado.hoy, TOPE_DIA); assert.equal(estado.saldo, 750);
  estado.web = 20; assert.equal(c.paga(100, 'achievement:x'), 20); assert.equal(estado.debe, 80); assert.equal(avisos.at(-1), 'caja:manana'); assert.equal(c.debido(), 0);
  t.mock.timers.setTime(AHORA + 86_400_000); assert.equal(c.debido(), 80); assert.equal(estado.debe, 0); assert.equal(c.paga(30, 'battle:classic'), 30, 'día nuevo'); assert.equal(c.paga(250, 'trophyRoad:3'), 0);
});
test('lo del día, una vez al día; un jefe otra vez, como una victoria; lo de un evento vuelve al año', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: AHORA }); const { c } = caja(); c.abre();
  assert.deepEqual([c.paga(6, 'shop:gift_daily'), c.paga(6, 'shop:gift_daily'), c.paga(120, 'jefe:dragon'), c.paga(120, 'jefe:dragon'), c.paga(40, 'eventRoad:invierno:2'), c.paga(40, 'eventRoad:invierno:2')], [6, 0, 120, 6, 40, 0]);
  t.mock.timers.setTime(AHORA + 86_400_000); assert.equal(c.paga(6, 'shop:gift_daily'), 6); t.mock.timers.setTime(AHORA + 365 * 86_400_000); assert.equal(c.paga(40, 'eventRoad:invierno:2'), 40); assert.equal(motivo({}, 'battle:classic'), null);
});
test('pagar: el precio justo sí y una de menos no; una batalla pegada a otra no paga ni inventa aciertos', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: AHORA }); const { c, estado } = caja(); assert.equal(c.cobra(101, 'x'), false); assert.equal(c.cobra(100, 'x'), true); assert.equal(estado.saldo, 0);
  const b = caja({ bien: 3 }); b.c.abre(); assert.equal(b.c.batalla({ mathCorrect: 10 }).mathCorrect, 3); assert.equal(b.c.paga(6, 'battle:classic'), 6); b.c.abre(); assert.deepEqual(b.c.batalla({ mathCorrect: 10, result: 'win' }), { mathCorrect: 0, result: 'draw' }); assert.equal(b.c.paga(6, 'battle:classic'), 0);
});

test('el motor: con la misma partida, hora y dado sale lo mismo; con otro dado, otro cofre; y no toca la hora ni el azar de nadie', () => {
  const motor = crearMotor(viaja), hora = Date.now, dado = Math.random, estado = () => ({ saldo: 900, profe: false, dia: null, hoy: 0, web: 1500, debe: 0, ultima: 0, bien: 0, pagos: {} });
  const hace = (semilla) => { const save = motor.nueva(AHORA), e = estado(); for (const [i, [nombre, args]] of [['tutorial.finish', [{ gift: true }]], ['shop.buy', ['chest_gold_gems']]].entries()) motor.ordena(save, e, { nombre, args, t: AHORA + i, dado: `${semilla}:${i}` }); const { uid } = save.chests.find((c) => c.source.startsWith('shop:')); motor.ordena(save, e, { nombre: 'chests.open', args: [uid, {}], t: AHORA + 9, dado: `${semilla}:9` }); return JSON.stringify([save.cards, save.chests, e]); };
  assert.equal(hace('a'), hace('a')); assert.notEqual(hace('a'), hace('b')); assert.equal(Date.now, hora); assert.equal(Math.random, dado);
  assert.ok(NOMBRES.has('chests.open') && !NOMBRES.has('wallet.add') && !NOMBRES.has('rewards.grant'), 'nadie pide que le den monedas');
});

// Del oro y las gemas del juego original a las monedas de MultiGalaxia (docs/ROYALE.md §6). Se hace al juntar: royale/content/ se queda como vino y lo que viaja es lo de aquí.
//
//   `gold` pasa a querer decir «monedas de MultiGalaxia» y `gems` desaparece de los datos.
//   lo que se gana:  { gold: a, gems: b } → { gold: a/10 + b }        lo que se paga:  { gold: a } → a/10 · { gems: b } → 2·b
//   redondeado, y nunca menos de 1 si antes había algo. Las horquillas [mín, máx], cada extremo por su lado. Lo que al dividir se queda en nada va a mano (A_MANO).
//
// Puro: no toca lo que recibe.

import { ROYALE_NAME } from '../../shared/royale/contrato.js';

const n = (x) => Number(x) || 0, entero = (x) => (x > 0 ? Math.max(1, Math.round(x)) : 0);
/** Suma oro y gemas con sus cambios; si alguno es una lista, extremo a extremo (o nivel a nivel). */
function junta(oro, gemas, porOro, porGema) {
  const lista = Array.isArray(oro) ? oro : Array.isArray(gemas) ? gemas : null;
  if (!lista) return entero(n(oro) * porOro + n(gemas) * porGema);
  return lista.map((_, i) => entero(n(Array.isArray(oro) ? oro[i] : oro) * porOro + n(Array.isArray(gemas) ? gemas[i] : gemas) * porGema));
}
const PRECIO = /^(price|shopPrice|fullPrice|priceByRarity|createCost)$/;
/** Aquí `gold` no es dinero: el cofre de oro en la suerte de una arena. */
const NO_ES_DINERO = new Set(['chestPool']);

function convierte(x, camino = []) {
  if (Array.isArray(x)) return x.map((y) => convierte(y, camino));
  if (x === null || typeof x !== 'object') return x;
  if (NO_ES_DINERO.has(camino.at(-1))) return { ...x };
  const precio = camino.some((k) => PRECIO.test(k)), sale = {};
  for (const [k, v] of Object.entries(x)) {
    if (k === 'gems') { if (!('gold' in x)) sale.gold = junta(0, v, 0, precio ? 2 : 1); }
    else if (k === 'gold') sale.gold = junta(v, x.gems, 0.1, precio ? 2 : 1);
    else if (k === 'upgradeGold') sale[k] = junta(v, 0, 0.1, 0);
    else if (k === 'goldPerToken') sale[k] = n(v) / 10;
    else if (k === 'gemPrice') sale[k] = n(v) * 2;
    else if (k === 'retryGems') sale.retryGold = n(v) * 2;
    else if (k === 'gemsIfNoChest') sale.goldIfNoChest = n(v);
    else if (k.startsWith('_doc')) continue;      // notas para quien hizo el juego: no viajan
    else sale[k] = convierte(v, [...camino, k]);
  }
  return sale;
}

/** Batallas y demás premios que al dividir entre 10 darían 0 o 1 (docs/ROYALE.md §6). */
export const A_MANO = Object.freeze({
  battle_win: 6, battle_draw: 4, battle_lose: 2, friendly_win: 5, friendly_draw: 3, friendly_lose: 1, boss_win: 25, survival_wave: 1, challenge_complete: 4, training_session: 4,
  daily_complete: 5, race_stage: 5, race_complete: 25, math_correct: 1, td_win: 7, td_draw: 4, td_lose: 2, td_coach_board: 5, competitive_win: 8, competitive_draw: 4, competitive_lose: 2,
});
const pon = (tablas, nombre = (k) => k) => { for (const k of Object.keys(tablas ?? {})) if (nombre(k) in A_MANO) tablas[k].gold = A_MANO[nombre(k)]; };

/** Cambiar gemas por oro ya no es nada: fuera. */
const ERA_UN_CAMBIO = (o) => o.kind === 'gold' && o.price && !('tokens' in o.price) && Object.keys(o.price).length > 0;

/** Los textos que nombran ese dinero. Los que llevan oro o gemas de nombre o de adorno (Cofre de oro, liga Oro, Lluvia de Gemas…) se quedan. Cada uno tiene que salir: si no sale, el original ha cambiado. */
const TEXTOS = {
  'cosmetics_titles.json': [['Multiplication Royale', ROYALE_NAME]],      // el juego aquí se llama de otra manera
  'manifest.json': [['tienda por gemas', 'tienda']],
  'shop.json': [],
  'rewards.json': [['Un cofre brillante con más cartas y algo de oro.', 'Un cofre brillante con más cartas y algunas monedas.'], ['¡Mucho oro y una buena pila de cartas!', '¡Muchas monedas y una buena pila de cartas!']],
  'touchdown.json': [['a veces dos, y mucho oro!', 'a veces dos, y muchas monedas!'], ['(o ganas 15 gemas)', '(o ganas 15 monedas)'], ['Tienda: 90 gemas (máx. 1 al día)', 'Tienda: 180 monedas (máx. 1 al día)']],
  'missions.json': [['tu tropa de torre con oro (', 'tu tropa de torre con monedas (']],
  'events.json': [['un 25 % más de oro', 'un 25 % más de monedas'], ['los jefes dan más gemas', 'ganas más monedas'], ['Bolsa de oro', 'Bolsa de monedas'], ['Oro del día', 'Monedas del día'], ['Gemas del día', 'Monedas del día']],
  'events_2_0.json': [['un 15 % más de oro', 'un 15 % más de monedas'], ['con más oro, más experiencia', 'con más monedas, más experiencia'], ['Bolsa de oro', 'Bolsa de monedas'], ['Oro del día', 'Monedas del día'], ['Gemas del día', 'Monedas del día']],
  'events_festival_reinos.json': [['para ganar gemas y', 'para ganar monedas y']],
};

/** El dueño del juego prefiere «operaciones»: los contadores y retos valen con cualquiera (sumas, restas… si el profe las enciende). «Tablas de multiplicar» y los nombres de math_operations.json se quedan. */
const enOperaciones = (texto) => texto
  .replace(/multiplicaciones del (\d)/g, 'operaciones de la tabla del $1')
  .replace(/([Mm])ultiplicaci(ones|ón)/g, (_, m, fin) => `${m === 'M' ? 'O' : 'o'}peraci${fin}`);

/** @param {Record<string, object>} archivos los de royale/content/ → los mismos, en monedas */
export function aMonedas(archivos) {
  const sale = {};
  for (const [f, antes] of Object.entries(archivos)) {
    let texto = JSON.stringify(convierte(antes));
    for (const [de, a] of TEXTOS[f] ?? []) { if (!texto.includes(de)) throw new Error(`${f}: no está «${de}»`); texto = texto.replaceAll(de, a); }
    sale[f] = JSON.parse(f === 'math_operations.json' ? texto : enOperaciones(texto));
  }
  const { 'rewards.json': premios, 'touchdown.json': td, 'competitive.json': comp, 'competitive_online.json': liga, 'shop.json': tienda, 'progression.json': prog } = sale;
  for (const t of [premios.tables, td.rewardTables, comp.rewardTables]) pon(t);
  pon(comp.battle.rewardsTables, (k) => `competitive_${k}`);
  Object.assign(liga.matchRewards.win, { gold: 8 }); Object.assign(liga.matchRewards.draw, { gold: 2 });
  prog.newPlayer.gold = 0;      // la cuenta ya trae las suyas
  tienda.sections = tienda.sections.filter((s) => s.id !== 'gems');
  tienda.fixedOffers = tienda.fixedOffers.filter((o) => !ERA_UN_CAMBIO(o));
  tienda.pools.daily = tienda.pools.daily.filter((o) => !ERA_UN_CAMBIO(o));
  tienda.fixedOffers.find((o) => o.id === 'chest_gold_gems').price = { gold: 90 };      // el mismo cofre no puede costar dos cosas
  tienda.pools.cosmetics.limits.doubleConfirmAbove = 300;
  const modelo = tienda.pools.cosmetics.gemPriceModel;
  for (const r of Object.keys(modelo.baseByRarity)) modelo.baseByRarity[r] *= 2;
  delete tienda.pools.cosmetics.rotation.fallback;
  for (const f of Object.keys(sale)) for (const ev of sale[f].events ?? []) {
    if (ev.shopOffers) ev.shopOffers = ev.shopOffers.filter((o) => !ERA_UN_CAMBIO(o));
    if (ev.modifiers?.gemsMult) { delete ev.modifiers.gemsMult; ev.modifiers.goldMult ??= 1.15; }
    for (const o of [...(ev.tokenShop?.offers ?? []), ...(ev.tokenShop?.rotation?.pool ?? [])]) if (o.kind === 'gems') o.kind = 'gold';
  }
  return sale;
}

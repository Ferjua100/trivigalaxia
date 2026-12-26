// Clásicos · LA ÚLTIMA CARTA: las OPCIONES de la sala (contrato: docs/CLASICOS.md §3.8 y §4.4).
//
// Las usan los dos lados: el servidor antes de aceptar un cambio y las pantallas para pintarlas. Funciones puras; solo importa ./cartas.js.
// El cálculo no se importa nunca aquí: calculo.js no llega al navegador. Por eso los tipos de operación están escritos otra vez, y
// tests/unit/clasicos-opciones.test.js vigila que sean los mismos.
//
//   CARD_KINDS · CARD_TABLES · PACES · HAND_OPTIONS · MATCH_OPTIONS · HOUSE_RULES     lo que se puede elegir, con sus textos
//   defaultConfig · mergeConfig · rulesOf · variantOf       la configuración
//   describe                                                las líneas de la espera
//   levelsFor                                               «Mi nivel de cálculo»
//   advice · minutesOf                                      el consejo de las 5 cartas, y lo que dura
//   roundFromView                                           una ronda montada con lo que se ve, para whyNot() de cartas.js
import { HANDS, defaultRules, mergeRules, minutesOf as minutesOfRules } from './cartas.js';

const freezeAll = (o) => { for (const v of Object.values(o)) if (v && typeof v === 'object') freezeAll(v); return Object.freeze(o); };

/** Las operaciones, en el orden en que se enseñan. `from`: el primer curso en el que salen; por debajo, cada cual hace `below`. */
export const CARD_KINDS = freezeAll([
  { id: 'suma', name: 'Sumas', example: '7 + 6', from: 1, below: null },
  { id: 'resta', name: 'Restas', example: '15 − 7', from: 1, below: null },
  { id: 'tablas', name: 'Tablas', example: '7 × 8', from: 2, below: 'dobles' },
  { id: 'division', name: 'Divisiones', example: '56 : 7', from: 3, below: 'dobles' },
  { id: 'dobles', name: 'Mitades y dobles', example: 'doble de 7', from: 1, below: null },
  { id: 'retos', name: 'Retos', example: '7 + 4 × 3', from: 5, below: 'tablas' },
]);
/** Las tablas que se pueden elegir. Solo cuentan si hay tablas o divisiones (`usesTables`). */
export const CARD_TABLES = Object.freeze([2, 3, 4, 5, 6, 7, 8, 9]);
export const PACES = freezeAll([{ id: 'normal', name: 'Normal' }, { id: 'calm', name: 'Con calma' }]);
export const HAND_OPTIONS = HANDS;
/** `calc: false`: con cálculo no se ofrece. */
export const MATCH_OPTIONS = freezeAll([{ id: 'one', name: 'Una ronda', calc: true }, { id: 'three', name: 'Tres, a puntos', calc: true }, { id: 'long', name: 'Hasta 500, la larga', calc: false }]);
/** «Como en mi casa»: las cuatro salen apagadas. */
export const HOUSE_RULES = freezeAll([
  { id: 'stack', name: 'Acumular los +2', help: 'Contestas con otro +2 y roba el siguiente' },
  { id: 'drawUntil', name: 'Robar hasta que puedas', help: 'Cinco como mucho' },
  { id: 'sevenZero', name: 'El 7 y el 0 cambian manos', help: 'Con un 7, con quien quieras. Con un 0, giran todas' },
  { id: 'freeFour', name: 'El +4, cuando quieras', help: 'Vale siempre y no se duda' },
]);

/**
 * La configuración de una sala: la clásica.
 * @typedef {{ calc:boolean, hand:7|5, match:'one'|'three'|'long', stack:boolean, drawUntil:boolean, sevenZero:boolean, freeFour:boolean,
 *   kinds:string[], tables:number[], pace:'normal'|'calm', watch:boolean }} CardsConfig   kinds: [] = «Lo de mi curso» · tables: [] = todas
 */
export const defaultConfig = () => ({ ...defaultRules(), kinds: [], tables: [], pace: 'normal', watch: true });

/** Una lista de cosas distintas de `all`, puesta en su orden; null si hay algo que no vale. */
const pick = (list, all) => (Array.isArray(list) && list.length <= all.length && new Set(list).size === list.length && list.every((x) => all.includes(x)) ? all.filter((x) => list.includes(x)) : null);
/**
 * Aplica un parche y dice qué falla. Si falla algo, no cambia nada: `config` es la de antes. Las claves que no conoce no cuentan.
 * @returns {{ config: CardsConfig, problem: { field:string, message:string }|null }}
 */
export function mergeConfig(config, patch = {}) {
  const bad = (field, message) => ({ config, problem: { field, message } });
  if (patch === null || typeof patch !== 'object' || Array.isArray(patch)) return bad('config', 'La configuración no es válida.');
  const { rules, problem } = mergeRules(config, patch);
  if (problem) return { config, problem };
  const next = { ...rules };
  if (patch.kinds !== undefined) { next.kinds = pick(patch.kinds, CARD_KINDS.map((k) => k.id)); if (!next.kinds) return bad('kinds', 'Hay una operación repetida o que no existe.'); }
  if (patch.tables !== undefined) { next.tables = pick(patch.tables, CARD_TABLES); if (!next.tables) return bad('tables', 'Puedes elegir tablas del 2 al 9.'); }
  if (patch.pace !== undefined) { if (!PACES.some((p) => p.id === patch.pace)) return bad('pace', 'Elige el ritmo.'); next.pace = patch.pace; }
  if (patch.watch !== undefined) { if (typeof patch.watch !== 'boolean') return bad('watch', 'Elige sí o no.'); next.watch = patch.watch; }
  return { config: next, problem: null };
}
/** Solo las reglas: lo que pide newRound() de cartas.js. */
export const rulesOf = (config) => Object.fromEntries(Object.keys(defaultRules()).map((key) => [key, config[key]]));
/** 'classic' | 'calc': la cola de la partida rápida y las estadísticas. */
export const variantOf = (config) => (config.calc ? 'calc' : 'classic');
/** ¿Se ofrece elegir tablas? */
export const usesTables = (config) => config.calc && config.kinds.some((id) => id === 'tablas' || id === 'division');

const join = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} y ${list.at(-1)}` : String(list[0]));
const minutesText = (minutes) => `unos ${minutes} min`;
/**
 * Lo que se juega, en líneas cortas para la espera.
 * @param {number} [people]  la gente que hay: cambia los minutos
 * @returns {Array<{ id:'calc'|'kinds'|'tables'|'match'|'hand'|'pace'|'house'|'watch', text:string }>}
 */
export function describe(config, people = 4) {
  const kinds = CARD_KINDS.filter((k) => config.kinds.includes(k.id)), house = HOUSE_RULES.filter((rule) => config[rule.id]);
  return [
    { id: 'calc', text: config.calc ? 'Con cálculo' : 'Normal' },
    config.calc && { id: 'kinds', text: kinds.length ? join(kinds.map((k, i) => (i ? k.name.toLowerCase() : k.name))) : 'Lo de mi curso' },
    usesTables(config) && { id: 'tables', text: !config.tables.length ? 'Todas las tablas' : config.tables.length === 1 ? `La tabla del ${config.tables[0]}` : `Tablas del ${join(config.tables)}` },
    { id: 'match', text: `${MATCH_OPTIONS.find((m) => m.id === config.match).name}, ${minutesText(minutesOf(config, people))}` },
    { id: 'hand', text: `${config.hand} cartas` },
    config.pace === 'calm' && { id: 'pace', text: 'Con calma' },
    ...(house.length ? house.map((rule) => ({ id: 'house', text: rule.name })) : [{ id: 'house', text: 'Reglas de siempre' }]),
    !config.watch && { id: 'watch', text: 'Sin mirar' },
  ].filter(Boolean);
}

/** «Mi nivel de cálculo»: desde un curso menos que el suyo hasta 6.º. Fuera de eso, `validation`. Sin curso puesto (un profe), todos. */
export function levelsFor(grade) {
  const from = Number.isInteger(grade) ? Math.min(6, Math.max(1, grade - 1)) : 1;
  return [1, 2, 3, 4, 5, 6].filter((level) => level >= from);
}

/** Minutos de una partida con esa gente (medidos: cartas.js). «Con calma» no está medido y dura más: se dice aparte. */
export const minutesOf = (config, people = 4) => minutesOfRules(config, people);
/** Desde cuántas personas se aconseja empezar con 5 cartas. */
const ADVICE = Object.freeze({ calc: 4, normal: 7 });
/**
 * El consejo de la espera, para quien manda: null, o lo que se propone y cómo se dice.
 * @returns {null | { patch:{ hand:5 }, people:number, minutes:number, text:string, button:string }}
 */
export function advice(config, people) {
  if (config.hand !== 7 || people < (config.calc ? ADVICE.calc : ADVICE.normal)) return null;
  const patch = { hand: 5 }, minutes = minutesOf({ ...config, ...patch }, people);
  return { patch, people, minutes, text: `Sois ${people}: con 5 cartas, ${minutesText(minutes)}.`, button: 'Cambiar a 5' };
}

/**
 * La ronda tal como se ve desde un sitio, para preguntar a cartas.js: `whyNot(roundFromView(room), room.you.seat, id)`. Solo lleva la mano
 * propia; de las demás no se sabe nada, así que no vale para jugar.
 * @param {object} room  un `tb_room` con partida
 */
export function roundFromView({ config, state, you }) {
  const hands = state.counts.map(() => []);
  if (you.seat !== null && state.you) hands[you.seat] = state.you.hand.map((c) => c.id);
  return { rules: rulesOf(config), n: hands.length, hands, pile: [state.top], color: state.color, dir: state.dir, turn: state.turn, phase: state.phase, drawn: state.you?.drawn ?? null, debt: state.debt, called: state.called, late: [], gone: state.gone, away: state.resting, lap: state.lap };
}

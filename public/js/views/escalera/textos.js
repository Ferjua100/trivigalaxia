// TriviGalaxia — ESCALERA ESTELAR · textos (docs/ESCALERA.md §4.12).
//
// Frases cortas y amables para niños de 6 a 12 años, en español de España. Todas son del juego: nada de frases hechas
// de concursos de la tele. Lumi presenta cada momento y nunca se burla de un fallo.
// Las respuestas se nombran por su número y su forma («la 2», el rombo), igual que los botones; nunca con letras.

import { fmtNumber, pick } from '/js/core/dom.js';
import { DIFFICULTIES } from '/shared/constants.js';
import * as SHARED from '/shared/constants.js';

// Lo propio de este modo se pide a /shared/constants.js con `import * as`, no por su nombre: este archivo llega también (por
// modos/comun.js) a pestañas abiertas con la versión anterior, porque las piezas que una pantalla reparte con import() no pasan
// por el aviso de «versión nueva», y allí /shared/constants.js, ya en memoria, todavía no lo tiene. Pedido por su nombre, esa
// pantalla no se abriría (docs/CLIENT.md §4.10 quater). En esas pestañas no se puede jugar a la Escalera (sus pantallas sí
// llevan versión): lo de abajo solo evita que este archivo falle al cargarse.
const {
  LADDER = { steps: 15, safeSteps: [5, 10], tierSize: 5, lifelines: [] }, LADDER_LIFELINES = {},
  ladderCoins = () => 0, ladderSafeStep = () => 0,
} = SHARED;
import { ANSWER_SHAPE_NAMES } from '/js/ui/glyphs.js';
import { currentGuide } from '/js/art/guias/index.js';
import { line } from '/js/art/guias/frases/index.js';

/** «1 moneda», «44 monedas». */
export const coinsText = (n) => `${fmtNumber(n)} ${n === 1 ? 'moneda' : 'monedas'}`;
/** «1 peldaño», «7 peldaños». */
export const stepsText = (n) => `${fmtNumber(n)} ${n === 1 ? 'peldaño' : 'peldaños'}`;
/** «la 2» */
export const optionName = (i) => `la ${i + 1}`;
/** «La 2, rombo» (para quien no ve los colores ni las formas). */
export const optionLong = (i) => `La ${i + 1}, ${ANSWER_SHAPE_NAMES[i] ?? ''}`;

/** ¿Es una estación espacial ese peldaño? */
export const isStation = (step) => LADDER.safeSteps.includes(step);
export const isSummit = (step) => step === LADDER.steps;
/** «estación espacial», «la cima» o «peldaño». */
export const stepKind = (step) => (isSummit(step) ? 'summit' : isStation(step) ? 'station' : 'step');

/**
 * Monedas que de verdad caben hoy: el premio del peldaño, recortado por lo que queda en la hucha de las partidas.
 * `left` = game.ladder.coinsLeftToday (si el servidor no lo manda, no se recorta).
 */
export const payable = (coins, left) => (Number.isFinite(left) ? Math.max(0, Math.min(coins, left)) : coins);

/** «Te llevas 44 monedas» o, si la hucha de hoy no da para tanto, «Te llevas 20 monedas: hoy no caben más en tu hucha». */
export function takeHome(coins, left) {
  const pay = payable(coins, left);
  if (pay < coins) return pay > 0 ? `Te llevas ${coinsText(pay)}: hoy no caben más en tu hucha.` : 'Hoy tu hucha de monedas ya está llena: te llevas la experiencia.';
  return `Te llevas ${coinsText(coins)}.`;
}

/* ------------------------------------------------------------------ */
/* Lumi presenta                                                       */
/* ------------------------------------------------------------------ */

const LINES = {
  welcome: ['¡Empieza la Escalera estelar! Quince peldaños hasta la cima.', '¡A subir! Aquí no hay reloj: piensa con calma.', 'Quince peldaños nos esperan. ¡Yo subo contigo!'],
  tier0: ['Vamos con calma. Aquí no hay reloj.', 'Léela despacio. ¡Tú puedes!', 'Peldaño a peldaño, sin prisa.', 'Piensa, marca y confirma.'],
  tier1: ['Esto se pone interesante.', 'Ya vas alto. Piénsala bien.', 'Si dudas, tienes tus comodines.', 'Mira bien las cuatro respuestas.'],
  tier2: ['¡Qué altura! Respira y piensa.', 'Ya se ve la cima desde aquí.', '¡Cuánto has subido! Tómate tu tiempo.', 'Con calma: nadie te mete prisa.'],
  toStation: ['Si aciertas esta, llegas a una estación espacial.', '¡Ojo! Detrás de esta hay una estación espacial.'],
  toSummit: ['¡La última! Si la aciertas, llegas a la cima.', 'Un peldaño más y tocas la cima.'],
  resumed: ['¡Seguimos donde lo dejaste!', 'Aquí sigue tu pregunta, tal como la dejaste.'],
  marked: ['¿Esa? Si lo tienes claro, pulsa «¡Confirmo!».', 'Marcada. Puedes cambiarla, o pulsar «¡Confirmo!».', '¿Seguro? Tómate tu tiempo y pulsa «¡Confirmo!».', 'Cuando lo tengas claro, pulsa «¡Confirmo!».'],
  unmarked: ['Sin prisa. Elige cuando quieras.', 'Vale, piénsala otra vez.'],
  suspense: ['A ver, a ver…', 'Vamos a verlo…', 'Cruzo las antenas…', 'Mmm… ¿será esa?'],
  right: ['¡Sí! Un peldaño más.', '¡Correcto! Sigues subiendo.', '¡Eso es! Arriba.', '¡Muy bien pensada!'],
  station: ['¡Estación espacial! Este premio ya es tuyo, pase lo que pase.', '¡Has llegado a la estación! Aquí tu premio está a salvo.'],
  summit: ['¡LA CIMA! ¡Has subido toda la Escalera estelar!', '¡Lo has conseguido! ¡Estás en lo más alto!'],
  fall: ['¡Ay! Esta era difícil. ¡Menuda subida has hecho!', 'No pasa nada: has llegado muy alto.', 'Casi. Fallar también enseña.'],
  fallLow: ['Esta era difícil. ¡La próxima vez, más alto!', 'Casi. Fallar también enseña.', 'No pasa nada. Otra partida y a subir.'],
  fallFirst: ['Esta era difícil. ¡La próxima vez, más alto!', 'No pasa nada. Otra partida y a subir.'],
  walk: ['¡Bien pensado! Te llevas tu premio.', 'Saber parar también es de sabios.', '¡Buen viaje! Premio guardado.'],
  half: ['¡Fuera dos! Quedan dos en pie.', 'Dos menos. ¿Cuál de las dos será?'],
  halfOne: ['¡Fuera otra! Quedan dos en pie.'],
  crowd: ['Así han votado los habitantes de la galaxia. ¡A veces se equivocan!', 'Los habitantes de la galaxia han votado. Tú decides.'],
  calling: ['Llamando a Lumi… ¡Anda, si soy yo!', 'Suena la antena… ¡Aquí Lumi!'],
  lifelineGone: ['Ese comodín ya lo has gastado.'],
};

/** Solo ánimo: con otro guía salen de sus frases. Las demás explican algo, o van delante de lo que pasa con el premio, y son iguales para todos (docs/GUIAS.md §3). */
const SUYAS = { suspense: 'suspense', right: 'correct' };
/** Una frase para ese momento. */
export function say(kind) {
  if (kind === 'calling' && currentGuide() !== 'lumi') return LINES.calling[1];      // quien llama no es Lumi: «¡si soy yo!» no vale
  return SUYAS[kind] ? line(SUYAS[kind], LINES[kind]) : pick(LINES[kind] ?? LINES.tier0);
}

/** Con qué frase presenta Lumi la pregunta n.º `question` (1-15). */
export function presentLine(question, { resumed = false } = {}) {
  if (resumed) return say('resumed');
  if (question === 1) return say('welcome');
  if (isSummit(question)) return say('toSummit');
  if (isStation(question)) return say('toStation');
  return say(`tier${Math.max(0, Math.min(2, Math.floor((question - 1) / LADDER.tierSize)))}`);
}

/** «Estás en una estación espacial: este premio ya es tuyo.» (al volver a la partida sobre una estación). */
export const stationKeep = (L) => `Estás en una estación espacial: ${(L?.coins ?? 0) > 0 ? `${coinsText(L.coins)} ya son tuyas` : 'este premio ya es tuyo'}, pase lo que pase.`;

/** «Quedan en pie la 1 y la 4.» */
export const standingLine = (positions = []) => `Quedan en pie ${positions.map(optionName).join(' y ')}.`;

/**
 * Empieza con comodines ya gastados: los gastó hoy en una escalera que dejó sin subir ningún peldaño (docs/ESCALERA.md §4.9).
 * `ids` = game.ladder.carried.
 */
export function carriedLine(ids = []) {
  const names = ids.map((id) => `«${LADDER_LIFELINES[id]?.name ?? id}»`);
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names.at(-1)}` : names[0];
  return names.length > 1
    ? `Empiezas sin ${list}: los gastaste en la escalera que dejaste antes. Vuelven cuando termines una.`
    : `Empiezas sin ${list}: lo gastaste en la escalera que dejaste antes. Vuelve cuando termines una.`;
}

/** Lo que dice Lumi al acertar según a dónde se llega. */
export const rightLine = (step) => say(isSummit(step) ? 'summit' : isStation(step) ? 'station' : 'right');

/* ------------------------------------------------------------------ */
/* Comodines                                                           */
/* ------------------------------------------------------------------ */

/** Nombre, explicación y texto para lectores de pantalla de un comodín. */
export function lifelineInfo(id, available = true) {
  const L = LADDER_LIFELINES[id] ?? { name: id, desc: '' };
  return { name: L.name, desc: L.desc, label: `${L.name}: ${L.desc} ${available ? 'Sin gastar.' : 'Ya gastado.'}` };
}

// Cuatro maneras de decir lo mismo: el servidor elige cuál (`line`, 0-3) para que al recargar se lea la misma.
const CALL = {
  sure: [(n) => `¡Esta me la sé! Es la ${n}.`, (n) => `Estoy segura: es la ${n}.`, (n) => `¡La ${n}! Esa la aprendí en mi planeta.`, (n) => `Sin ninguna duda: la ${n}.`],
  discard: [(n) => `No estoy segura… pero la ${n} seguro que no es.`, (n) => `Mmm, dudo. Eso sí: la ${n} no es.`, (n) => `No lo sé del todo, pero la ${n} la puedes tachar.`, (n) => `Esta me cuesta. La ${n} no es, eso seguro.`],
  unsure: [() => 'Uf, entre esas dos yo también dudo. ¡Confía en ti!', () => 'Entre esas dos no sé cuál es. ¡Tú decides!', () => 'Aquí no te puedo ayudar: dudo como tú. ¡Ánimo!', () => 'No lo tengo claro y no quiero liarte. ¡Confía en ti!'],
};
/** Lo que contesta Lumi a la llamada. `effect` = { kind: 'sure'|'discard'|'unsure', option, line }. Nunca dice nada falso: lo decide el servidor. */
export function callText(effect) {
  const list = CALL[effect?.kind] ?? CALL.unsure;
  const i = Number.isInteger(effect?.line) ? Math.abs(effect.line) % list.length : 0;
  return list[i](Number.isInteger(effect?.option) ? effect.option + 1 : '');
}

/** El público leído: «La 1, triángulo: 8 de cada 100. La 2, rombo: 61 de cada 100…» (las tachadas no se nombran). */
export function crowdText(votes = [], eliminated = []) {
  return votes.map((v, i) => (eliminated.includes(i) ? null : `${optionLong(i)}: ${v} de cada 100`)).filter(Boolean).join('. ');
}

/* ------------------------------------------------------------------ */
/* La escalera                                                         */
/* ------------------------------------------------------------------ */

/**
 * Texto de la barra plegada. `L` = game.ladder tal como lo pinta la pantalla: `question` es la pregunta que hay a la vista sin
 * corregir (null mientras se lee la corrección o al terminar) y `finalCoins`, al terminar, lo que de verdad se lleva.
 *   con la pregunta a la vista   «Peldaño 6 · llevas 32 · ahora 40 · estación 25»
 *   leyendo la corrección        «Peldaño 6 · llevas 40 · siguiente 50 · estación 25»   (ya superado: aún no ha empezado el 7)
 *   al terminar                  «Peldaño 5 · te llevas 25»  (al caer, la estación; plantándose o en la cima, el último peldaño)
 */
export function barParts(L) {
  const step = L.step ?? 0;
  if (L.outcome) {
    const final = L.finalStep ?? (L.outcome === 'fell' ? ladderSafeStep(step) : step);
    const take = { key: 'have', label: 'te llevas', value: fmtNumber(L.finalCoins ?? ladderCoins(L.table, final)) };
    return final > 0 ? [{ key: 'step', label: 'Peldaño', value: String(final) }, take] : [{ key: 'step', label: 'Sin estación', value: '' }, take];
  }
  const have = { key: 'have', label: 'llevas', value: fmtNumber(L.coins ?? 0) };
  const safe = { key: 'safe', label: 'estación', value: fmtNumber(L.safeCoins ?? 0) };
  if (L.question == null) {
    const next = step < LADDER.steps ? [{ key: 'now', label: 'siguiente', value: fmtNumber(ladderCoins(L.table, step + 1)) }] : [];
    return [{ key: 'step', label: 'Peldaño', value: String(step) }, have, ...next, safe];
  }
  return [{ key: 'step', label: 'Peldaño', value: String(L.question) }, have, { key: 'now', label: 'ahora', value: fmtNumber(L.nextCoins ?? ladderCoins(L.table, L.question)) }, safe];
}
export const barLabel = (L) => {
  const step = L.step ?? 0;
  const tail = 'Toca para ver la escalera entera.';
  if (L.outcome) {
    const final = L.finalStep ?? (L.outcome === 'fell' ? ladderSafeStep(step) : step);
    const coins = L.finalCoins ?? ladderCoins(L.table, final);
    return `${final > 0 ? `Terminas en el peldaño ${final}.` : 'No habías llegado a ninguna estación.'} Te llevas ${coinsText(coins)}. ${tail}`;
  }
  const safe = `Si fallas, te llevas ${coinsText(L.safeCoins ?? 0)}.`;
  if (L.question == null) return `Has superado el peldaño ${step} de ${LADDER.steps}. Llevas ${coinsText(L.coins ?? 0)}. ${step < LADDER.steps ? `La siguiente vale ${coinsText(ladderCoins(L.table, step + 1))}. ` : ''}${safe} ${tail}`;
  return `Pregunta ${L.question} de ${LADDER.steps}. Llevas ${coinsText(L.coins ?? 0)}. Esta vale ${coinsText(L.nextCoins ?? ladderCoins(L.table, L.question))}. ${safe} ${tail}`;
};

/** Nombre de un peldaño para lectores de pantalla: «Peldaño 5, estación espacial: 25 monedas. Superado.» */
export function rungLabel(step, coins, state) {
  const what = isSummit(step) ? `Peldaño ${step}, la cima` : isStation(step) ? `Peldaño ${step}, estación espacial` : `Peldaño ${step}`;
  const st = state === 'done' ? ' Superado.' : state === 'now' ? ' Es la pregunta de ahora.' : state === 'lost' ? ' No superado.' : '';
  return `${what}: ${coinsText(coins)}.${st}`;
}

/** «Te llevas seguro 25 monedas» (lo que queda si falla) o, antes de la primera estación, lo que falta para tener algo a salvo. */
export function safeLine(L) {
  if ((L.safeStep ?? 0) > 0) return `Si fallas, caes a la estación del peldaño ${L.safeStep} y te llevas seguro ${coinsText(L.safeCoins ?? 0)}.`;
  return `Aún no tienes nada seguro. En el peldaño ${LADDER.safeSteps[0]} hay una estación espacial: lo que ganes allí ya no se pierde.`;
}
export const safeShort = (L) => ((L.safeStep ?? 0) > 0 ? `Te llevas seguro ${coinsText(L.safeCoins ?? 0)}` : `Estación en el peldaño ${LADDER.safeSteps[0]}`);

/* ------------------------------------------------------------------ */
/* Plantarse, salir y caer                                             */
/* ------------------------------------------------------------------ */

/** Aviso de «Me planto»: claro, con lo que se lleva y lo que arriesga si sigue. */
export function walkDialog(L) {
  const safe = payable(L.safeCoins ?? 0, L.coinsLeftToday);
  const mine = payable(L.coins ?? 0, L.coinsLeftToday);
  const lead = takeHome(L.coins ?? 0, L.coinsLeftToday);
  // sobre una estación (peldaños 5 y 10) seguir no arriesga nada: se dice, en vez de asustar con «si fallas te quedarías con…»
  const onStation = (L.safeStep ?? 0) > 0 && L.safeStep === L.step;
  const risk = onStation ? ' Estás en una estación espacial: si sigues y fallas, te llevas lo mismo. ¡Seguir no te cuesta nada!'
    : safe >= mine && mine > 0 ? ' Si sigues y fallas, te llevas lo mismo.'
      : ` Si sigues y fallas, ${safe > 0 ? `te quedarías con ${coinsText(safe)}` : 'te quedarías sin monedas'}.`;
  const ask = `¿Seguro?${risk}`;
  return { title: '¿Te plantas aquí?', lead, ask, message: `${lead} ${ask}`, confirmLabel: 'Sí, me planto', cancelLabel: 'Sigo jugando' };
}

/** Aviso al salir (menú, atrás, otra pantalla): salir es plantarse; con 0 peldaños se cierra sin premio. */
export function leaveDialog(L, { title = '¿Salir de la partida?' } = {}) {
  if ((L?.step ?? 0) > 0) {
    return { title, message: `Si sales ahora, te plantas en el peldaño ${L.step}. ${takeHome(L.coins ?? 0, L.coinsLeftToday)}`, confirmLabel: 'Salir y plantarme', cancelLabel: 'Sigo jugando', danger: false };
  }
  // sin peldaños no hay premio; y los comodines que haya gastado no vuelven por salir y empezar otra (§4.9)
  const spent = Object.values(L?.lifelines ?? {}).some((left) => left === false);
  return { title, message: `Si sales ahora, la partida se cierra sin premio.${spent ? ' Los comodines que has gastado seguirán gastados en tu próxima escalera de hoy.' : ''}`, confirmLabel: 'Salir', cancelLabel: 'Sigo jugando', danger: true };
}

/** Lo que se dice al caer: a dónde y con qué. */
export function fallText(L, step) {
  const safe = L?.safeStep ?? ladderSafeStep(step);
  if (safe > 0) return `Bajas a la estación del peldaño ${safe}. ${takeHome(L?.safeCoins ?? ladderCoins(L?.table, safe), L?.coinsLeftToday)}`;
  return 'Aún no habías llegado a ninguna estación: esta vez no hay monedas, pero la experiencia se queda contigo.';
}

/* ------------------------------------------------------------------ */
/* Antes de jugar y ayuda                                              */
/* ------------------------------------------------------------------ */

/** Cómo se juega, en tres líneas (pantalla de preparar y ayuda). */
export const RULES = [
  `${LADDER.steps} preguntas de cuatro respuestas, sin reloj. Cada acierto sube un peldaño y el premio crece.`,
  `Marca una respuesta y pulsa «¡Confirmo!». Si fallas, caes a la última estación espacial (peldaños ${LADDER.safeSteps.join(' y ')}) y te llevas su premio.`,
  'Puedes plantarte cuando quieras y llevarte lo ganado. Tienes tres comodines: Mitad, El público y Llamada a Lumi.',
];

/** «Empieza en Media y sube cada 5 preguntas: Media, Difícil y Experto.» a partir del plan de 15 dificultades. */
export function planText(plan) {
  const tiers = [plan[0], plan[LADDER.tierSize], plan[LADDER.tierSize * 2]].map((d) => DIFFICULTIES[d]?.name ?? '');
  const first = tiers[0];
  if (tiers.every((t) => t === first)) return `Las ${LADDER.steps} preguntas son de nivel ${first}.`;
  const n = LADDER.tierSize;
  // tres niveles: sube cada 5. Dos: se dice cuántas hay de cada uno (5 y 10, o 10 y 5), para no prometer una subida que no hay.
  if (tiers[0] !== tiers[1] && tiers[1] !== tiers[2]) return `Empieza en ${first} y sube cada ${n} preguntas: ${tiers[0]}, ${tiers[1]} y ${tiers[2]}.`;
  if (tiers[0] === tiers[1]) return `Las ${n * 2} primeras preguntas son de nivel ${first} y las ${n} últimas, de nivel ${tiers[2]}.`;
  return `Las ${n} primeras preguntas son de nivel ${first} y las ${n * 2} siguientes, de nivel ${tiers[1]}.`;
}

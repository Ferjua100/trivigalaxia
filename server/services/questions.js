// Preguntas: selección evitando repetidas, forma pública SIN la respuesta y corrección.
// Flujo típico de un motor de partida:
//   const picked = questions.pickQuestions({ userId, packIds, difficulty: 2, count: 10 });
//   const { question, key } = questions.toPublicQuestion(picked[0]);   // `question` → cliente; `key` → se guarda en el servidor
//   const result = questions.checkAnswer(picked[0], key, respuestaDelCliente); // { correct, share, near, correctAnswer, explanation… }
// Los formatos nuevos (unir, ordenar, escribir: docs/FORMATOS.md; tocar el mapa: docs/MAPAS.md; poner el reloj y pagar: docs/HACER.md) solo
// salen si los sabe enseñar quien juega (`formats`, su nivel: shared/formats.js), y las preguntas con sonido (docs/SONIDO.md), con `sounds: true`.
import { errors } from '../lib/errors.js';
import { markOf } from '../lib/questionFixes.js';
import { createRng } from '../lib/rng.js';
import { cardOrder } from '../../shared/card-order.js';
import { DIFFICULTY_IDS } from '../../shared/constants.js';
import { FORMATS_VERSION, FORMAT_LIMITS, isNewFormat, isWrittenNear, isWrittenRight, knowsFormat, rightAnswer } from '../../shared/formats.js';
import { cleanHands, handsCardCap, handsShare, isHands, isHandsAnswer, isHandsRight, solutionOf, wantsHands, wantsOwn } from '../../shared/hands.js';
import { tapShare, wantsTap } from '../../shared/maps.js';
import { soundCap, soundCardCap, soundShare } from '../../shared/sounds.js';
import { isTap } from './maps.js';

const SEEN_LIMIT = 600; // preguntas recordadas por usuario
const PROVIDER_SEPARATOR = ':';
const NEW_FORMAT_SHARE = 0.3; // como mucho 3 de cada 10 preguntas de una partida son de formato nuevo
const RECENT_SEEN = 100; // las últimas que ha visto alguien no se le repiten mientras quede otra cosa, aunque sea de otro planeta

const isNew = (q) => isNewFormat(q?.t);
const hasSound = (q) => Boolean(q?.snd);
/** Las que se reparten para que no vayan dos seguidas. */
export const isSpecial = (q) => isNew(q) || hasSound(q);
/** Lo mismo en una partida solo de planetas de mapas: ahí tocar es lo normal, y pueden ir seguidas (docs/MAPAS.md §7). */
export const isSpecialOnMaps = (q) => isSpecial(q) && !isTap(q);

/** Cuántas de formato nuevo caben en una partida de `count` preguntas (al menos una). */
export const formatCap = (count) => Math.max(1, Math.floor(count * NEW_FORMAT_SHARE));

/**
 * Los planetas, por turnos: una de cada uno, tengan las preguntas que tengan. Es lo que reparte por igual los planetas elegidos en todos los modos.
 * Dentro de cada planeta, en el orden de la lista. Da las preguntas de una en una a quien elige: si dice que no le vale (`next(false)`, lo hace
 * mixFormats con sus topes), el planeta no pierde el turno y sale su siguiente.
 * @param {object[]} list preguntas con `packId`  @param {ReturnType<typeof createRng>} rng para el orden de los planetas
 * @param {{ tier?: (q: object) => any, had?: object[], last?: object[] }} [o] tier: tandas que no se mezclan (primero todas las de la que antes sale en la
 *        lista); had: las que ya van en esta partida; last: las últimas de antes: solo deciden qué planeta empieza
 */
export function* takeTurns(list, rng, { tier = () => 0, had = [], last = [] } = {}) {
  const tally = (questions) => { const counts = new Map(); for (const q of questions) if (q) counts.set(q.packId, (counts.get(q.packId) ?? 0) + 1); return counts; };
  const given = tally(had), before = tally(last), tiers = new Map();
  for (const q of list) {
    const key = tier(q);
    if (!tiers.has(key)) tiers.set(key, new Map());
    const packs = tiers.get(key);
    if (packs.has(q.packId)) packs.get(q.packId).push(q); else packs.set(q.packId, [q]);
  }
  const place = new Map(rng.shuffle([...new Set([...tiers.values()].flatMap((packs) => [...packs.keys()]))])
    .sort((a, b) => (before.get(a) ?? 0) - (before.get(b) ?? 0)).map((id, i) => [id, i]));
  for (const packs of tiers.values()) {
    const waiting = [...packs].map(([id, questions]) => ({ id, questions, at: 0 })).sort((a, b) => place.get(a.id) - place.get(b.id));
    while (waiting.length) {
      let turn = 0;
      for (let i = 1; i < waiting.length; i += 1) if ((given.get(waiting[i].id) ?? 0) < (given.get(waiting[turn].id) ?? 0)) turn = i;
      const { id, questions } = waiting[turn];
      while (waiting[turn].at < questions.length) {
        if ((yield questions[waiting[turn].at++]) === false) continue;
        given.set(id, (given.get(id) ?? 0) + 1);
        break;
      }
      if (waiting[turn].at === questions.length) waiting.splice(turn, 1);
    }
  }
}

/**
 * Las primeras `count` de la lista sin pasar de `max` de formato nuevo ni de `maxSounds` con sonido (una que sea las dos cosas
 * cuenta en los dos); si con eso no llegan, se completa con las que sobraban.
 * @param {Iterable<object>} list una lista, o los turnos de takeTurns
 * @param {number|null} [taps] partida solo de planetas de mapas: cuántas tienen que ser de tocar (o, solo con Tictac y Hucha, de hacer). No gastan `max`
 * @param {(q: object) => boolean} [isOwn] cuáles son esas
 */
export function mixFormats(list, count, max, maxSounds = Infinity, taps = null, isOwn = isTap) {
  const picked = [];
  const extra = [];
  let used = 0, heard = 0, touched = 0;
  const source = list[Symbol.iterator]();
  for (let step = source.next(); !step.done; ) {
    if (picked.length === count) return picked;
    const q = step.value;
    const own = taps !== null && isOwn(q); // las que van por su cuenta
    const full = taps !== null && (own ? touched >= taps : picked.length - touched >= count - taps);
    if (full || (isNew(q) && !own && used >= max) || (hasSound(q) && heard >= maxSounds)) { extra.push(q); step = source.next(false); continue; }
    picked.push(q);
    if (own) touched += 1;
    else if (isNew(q)) used += 1;
    if (hasSound(q)) heard += 1;
    step = source.next(true);
  }
  // Faltan de las suyas, o de las demás: se completa con las otras, con su tope de siempre.
  if (taps !== null) return [...picked, ...mixFormats(extra, count - picked.length, Math.max(0, max - used), Math.max(0, maxSounds - heard))];
  return [...picked, ...extra.slice(0, count - picked.length)];
}

/**
 * Recoloca lo justo para que no haya dos de formato nuevo o con sonido seguidas, si se puede evitar.
 * @param {object[]} list preguntas (o cualquier cosa con `t` y `snd`)  @param {object|null} [previous] la que va justo antes de la lista
 * @param {(q: object) => boolean} [special] cuáles no pueden ir seguidas (en una partida solo de mapas, isSpecialOnMaps)
 */
export function spreadFormats(list, previous = null, special = isSpecial) {
  const out = [];
  const waiting = [];
  const before = (i) => (i > 0 ? out[i - 1] : previous);
  for (const q of list) {
    if (special(q) && special(before(out.length))) { waiting.push(q); continue; }
    out.push(q);
    if (!special(q) && waiting.length) out.push(waiting.shift());
  }
  // Las que quedan van a un hueco entre dos de las de siempre; si no hay, al final.
  for (const q of waiting) {
    let at = out.length;
    while (at > 0 && (special(out[at]) || special(before(at)))) at -= 1;
    if (special(out[at]) || special(before(at))) at = out.length;
    out.splice(at, 0, q);
  }
  return out;
}

/**
 * Reparte las de una partida solo de planetas de contestar haciendo: las de hacer, sueltas entre las demás y cerca de donde estaban (y antes que nada,
 * entre dos tarjetas o sonidos que hayan quedado pegados). Solo si son más de la mitad (unos deberes elegidos a mano) van dos seguidas; tres, únicamente cuando no hay con qué separarlas.
 * @param {object[]} list  @param {object|null} [previous] la que va justo antes de la lista
 */
export function spreadHands(list, previous = null) {
  const others = spreadFormats(list.filter((q) => !isHands(q)), previous);
  const gaps = Array.from({ length: others.length + 1 }, () => []);
  const crowd = (at) => gaps[at].length + (at === 0 && isHands(previous) ? 1 : 0);
  const stuck = (at) => (!gaps[at].length && at > 0 && isSpecial(others[at - 1]) && isSpecial(others[at]) ? 0 : 1);
  let place = 0; // cuántas de las demás iban delante
  for (const q of list) {
    if (!isHands(q)) { place += 1; continue; }
    const wanted = place;
    const [best] = [...gaps.keys()].sort((a, b) => crowd(a) - crowd(b) || stuck(a) - stuck(b) || Math.abs(a - wanted) - Math.abs(b - wanted));
    gaps[best].push(q);
  }
  return gaps.flatMap((own, at) => [...own, ...others.slice(at, at + 1)]);
}

/**
 * Cómo se mezclan los formatos en una partida (questions.mixOf dice cuál toca). `own`: las que van por su cuenta (null: ninguna), `share(n)`: cuántas
 * de `n` son de esas, `cap(n)`: cuántas pueden ser de los demás formatos nuevos, `spread(lista, anterior)`: el reparto `sounds(n)`:
 * cuántas pueden llevar sonido y `wants(las que han salido, total)`, si se sirven de una en una: ¿toca una de las suyas?
 */
const MIXES = Object.freeze({
  usual: Object.freeze({ own: null, share: () => null, cap: formatCap, sounds: soundCap, spread: (list, previous) => spreadFormats(list, previous), wants: () => false }),
  maps: Object.freeze({ own: isTap, share: tapShare, cap: formatCap, spread: (list, previous) => spreadFormats(list, previous, isSpecialOnMaps), sounds: soundCap, wants: (had) => wantsTap(had.slice(-9).map((q) => q.t)) }),
  hands: Object.freeze({ own: isHands, share: handsShare, cap: handsCardCap, sounds: soundCap, spread: spreadHands, wants: (had, total) => wantsHands(had.map((q) => q.t), total) }),
  listening: Object.freeze({ listening: true, own: hasSound, share: soundShare, cap: soundCardCap, sounds: soundShare, spread: (list, previous) => spreadFormats(list, previous), wants: (had, total) => wantsOwn(had.map(hasSound), total, Math.random(), isSpecial(had.at(-1))) }),
});

/** Por qué no se puede usar el 50/50 en ese tipo de pregunta, o null si se puede. */
export function fiftyRefusal(t) {
  if (t === 'multiple') return null;
  if (isHands({ t })) return `El 50/50 no se puede usar en preguntas de ${t === 'pay' ? 'pagar con monedas' : 'poner el reloj'}.`;
  return `El 50/50 no se puede usar en preguntas de ${isNewFormat(t) ? 'unir, ordenar, escribir o tocar' : 'verdadero o falso'}.`;
}

/**
 * @typedef {object} PublicQuestion  lo ÚNICO de una pregunta que puede ver el cliente antes de contestar
 * @property {string} id
 * @property {string} packId
 * @property {1|2|3|4} d
 * @property {'multiple'|'truefalse'|'match'|'order'|'write'|'tap'|'clock'|'pay'} t
 * @property {string} q
 * @property {string[]|null} options  4 opciones ya barajadas, o null en los demás tipos
 * @property {{ src: string|null, alt: string, w: number|null, h: number|null }|null} image  imagen de la pregunta
 * @property {Array<{ src: string|null, w: number|null, h: number|null }>|null} optionImages  las de las opciones, barajadas igual que `options`
 * @property {{ src: string|null, w: number|null, h: number|null, pin: { x: number, y: number, look: string|null }|null }|null} map  'tap': el mapa que se
 *           toca. No dice de qué es, ni cuántas zonas valen; los nombres, solo al corregir (`texts`)
 * @property {{ src: string|null, ms: number }|null} sound  sonido de la pregunta (docs/SONIDO.md); qué se oye (`say`), solo al corregir
 * @property {Array<{ text: string, image: object|null }>} [left]   'match': las dos columnas, barajadas por separado
 * @property {Array<{ text: string, image: object|null }>} [right]
 * @property {Array<{ text: string, image: object|null }>} [items]  'order': tarjetas barajadas; `ends`, los dos rótulos o null
 * @property {[string, string]|null} [ends]
 * @property {'number'|'text'} [kind]                                'write'; `unit` y `maxLength`, para pintar el campo
 * @property {string|null} [unit]
 * @property {number} [maxLength]
 * @property {{ face: string, step: number, from: number, say: string }|{ purse: Array<[number, number]>, total: boolean }} [hands]  'clock' y 'pay': lo
 *           que hace falta para contestar (docs/HACER.md §3)
 */

/**
 * @typedef {object} AnswerKey  mapa interno para corregir (JSON serializable; NUNCA se envía al cliente)
 * @property {string} id         id de la pregunta
 * @property {'multiple'|'truefalse'|'match'|'order'|'write'|'tap'|'clock'|'pay'} t
 * @property {number[]|{ left: number[], right: number[] }|null} order  order[i] = índice original de la opción o tarjeta servida en
 *           la posición i ('match': uno por columna; null si no hay nada que barajar)
 * @property {number|boolean|number[]|string} correct  la respuesta buena, con la misma forma que manda el cliente (docs/FORMATOS.md §3).
 *           En 'tap', los números de todas las zonas que valen, y en 'clock', todas las posiciones. En 'pay' es solo UN ejemplo: valen más (isHandsRight)
 */

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, services: any }} ctx
 */
export default function createQuestionsService(ctx) {
  const { db } = ctx;
  /** @type {Map<string, { getQuestions: Function, getQuestion?: Function }>} */
  const providers = new Map();
  const sql = {
    seen: db.prepare('SELECT question_id AS id, seen_at AS seenAt FROM seen_questions WHERE user_id = ?'),
    markSeen: db.prepare('INSERT INTO seen_questions (user_id, question_id, seen_at) VALUES (?, ?, ?) ON CONFLICT (user_id, question_id) DO UPDATE SET seen_at = excluded.seen_at'),
    countSeen: db.prepare('SELECT COUNT(*) AS n FROM seen_questions WHERE user_id = ?'),
    trimSeen: db.prepare(`DELETE FROM seen_questions WHERE user_id = ? AND question_id IN (
      SELECT question_id FROM seen_questions WHERE user_id = ? ORDER BY seen_at DESC, question_id LIMIT -1 OFFSET ?)`),
  };

  const providerOf = (id) => {
    const cut = typeof id === 'string' ? id.indexOf(PROVIDER_SEPARATOR) : -1;
    return cut > 0 ? providers.get(id.slice(0, cut)) ?? null : null;
  };

  /**
   * Registra un proveedor de preguntas para paquetes que no son planetas oficiales (paquetes propios).
   * Todo packId con la forma '<prefix>:<algo>' (p. ej. 'custom:12') se le pide a él.
   * @param {string} prefix  p. ej. 'custom'
   * @param {{ getQuestions: (packId: string, opts: { userId: number|null, running?: boolean }) => (object[]|null),
   *           getQuestion?: (questionId: string) => (object|null) }} provider
   *        getQuestions devuelve preguntas internas { id, packId, d, t, q, o?, a, x, img?, alt?, oi?, snd?, say? } (ids con el mismo prefijo,
   *        p. ej. 'custom:12:345') o null si el paquete no existe / no es accesible para ese usuario. Con `running`
   *        (una partida que ya había empezado) el permiso no se vuelve a mirar.
   */
  function registerProvider(prefix, provider) {
    if (typeof prefix !== 'string' || !/^[a-z]+$/.test(prefix) || typeof provider?.getQuestions !== 'function') throw new TypeError('registerProvider(prefix, { getQuestions })');
    if (providers.has(prefix)) throw new Error(`El proveedor de preguntas «${prefix}» ya está registrado`);
    providers.set(prefix, provider);
  }

  /** Preguntas internas de un paquete (oficial o de proveedor). Lanza 'not_found' si no existe. */
  function questionsOfPack(packId, userId, running) {
    const provider = providerOf(packId);
    const questions = provider ? provider.getQuestions(packId, running ? { userId, running } : { userId }) : ctx.services.packs.get(packId)?.questions;
    if (!questions) throw errors.notFound('Ese planeta no existe.');
    return questions;
  }

  /** Pregunta interna por id (oficial, con lo que haya cambiado el profe, o de proveedor) o null. Vale para corregir y enseñar: quien ELIGE por id tiene que preguntar además isOff(). */
  const getQuestion = (questionId) => ctx.services.packs.current(questionId) ?? providerOf(questionId)?.getQuestion?.(questionId) ?? null;

  /** ¿La ha apagado el profe (docs/AVISOS.md)? No se elige para nada nuevo; lo que ya la tenía la sigue enseñando y corrigiendo. */
  const isOff = (questionId) => ctx.services.packs.isQuestionOff(questionId);

  function normalizeDifficulties(difficulty) {
    if (difficulty === undefined || difficulty === null || difficulty === 'any') return DIFFICULTY_IDS;
    const wanted = Array.isArray(difficulty) ? difficulty : [difficulty];
    if (!wanted.length || wanted.some((d) => !DIFFICULTY_IDS.includes(d))) throw new TypeError(`dificultad no válida: ${difficulty}`);
    return wanted;
  }

  /**
   * Elige preguntas de los paquetes indicados.
   * De varios planetas, por igual: por turnos, sin mirar cuántas tiene cada uno (takeTurns).
   * Orden de preferencia en cada planeta: (1) no vistas por el usuario, al azar; (2) vistas, de la más
   * antigua a la más reciente, y las RECENT_SEEN últimas, solo cuando no queda otra cosa de ningún planeta; (3) solo si `fill` es true, preguntas de otras dificultades (primero las
   * más cercanas). Si aun así no hay suficientes devuelve MENOS de `count` (el motor decide qué hacer).
   * No marca las preguntas como vistas: eso lo hace activity.recordAnswer (o markSeen).
   *
   * @param {object} opts
   * @param {number|null} [opts.userId]     jugador (para evitar las vistas); null/omitido = sin historial
   * @param {string[]} opts.packIds         planetas oficiales y/o paquetes de proveedor ('custom:12')
   * @param {1|2|3|4|Array<1|2|3|4>|'any'} [opts.difficulty]  una dificultad, varias o cualquiera
   * @param {number} opts.count
   * @param {string|number} [opts.seed]     con semilla el resultado es determinista para los mismos datos
   *                                        (para el reto diario: semilla + sin userId = iguales para todos)
   * @param {string[]} [opts.excludeIds]    ids que no deben salir (las ya usadas en esta partida)
   * @param {boolean} [opts.avoidSeen=true] false para ignorar el historial de vistas
   * @param {boolean} [opts.fill=false]     completar con otras dificultades si faltan
   * @param {number} [opts.fillMax]         tope de dificultad al completar (p. ej. 3 para no colar Experto)
   * @param {number[]|null} [opts.fillOnly] dificultades encendidas (services/control.js): al completar no se usan otras.
   *                                        Si los paquetes elegidos son propios y no tienen ninguna pregunta de esas
   *                                        dificultades, no se aplica (mejor eso que una partida vacía)
   * @param {string} [opts.type]            solo preguntas de ese tipo
   * @param {number} [opts.formats=0]       qué formatos nuevos pueden salir: el nivel que saben enseñar todos los que juegan (formatsLevel)
   * @param {boolean} [opts.cards=true]     false = ni unir, ni ordenar, ni escribir, ni poner el reloj, ni pagar (tocar el mapa, sí)
   * @param {number|null} [opts.own]        planetas de mapas, de contestar haciendo o de escuchar: cuántas de las suyas (por defecto, las que dice mixOf);
   *                                        null = sin esa regla, como en una mezcla con otros planetas
   * @param {boolean} [opts.sounds=false]   pueden salir preguntas con sonido (docs/SONIDO.md §3)
   * @param {boolean} [opts.mix=true]       limitar y repartir los formatos nuevos y los sonidos. No se hace si solo hay paquetes de proveedor: manda lo que haya
   * @param {boolean} [opts.running=false]  es para una partida que ya había empezado: vale aunque el profe haya apagado el paquete
   * @param {Record<string, object[]>|null} [opts.pools]  copia propia de las preguntas de algún paquete ({ packId: preguntas })
   * @returns {import('./packs.js').Question[]} preguntas internas (¡con respuesta!)
   */
  function pickQuestions({ userId = null, packIds, difficulty, count, seed, excludeIds = [], avoidSeen = true, fill = false, fillMax = Infinity, fillOnly = null, type, formats = 0, cards = true, own, sounds = false, mix = true, running = false, pools = null }) {
    if (!Array.isArray(packIds) || !packIds.length) throw new TypeError('pickQuestions: packIds vacío');
    if (!Number.isInteger(count) || count < 0) throw new TypeError(`pickQuestions: count no válido (${count})`);
    const wanted = normalizeDifficulties(difficulty);
    const excluded = new Set(excludeIds);
    const rng = createRng(seed);
    const pool = [...new Set(packIds)].flatMap((packId) => pools?.[packId] ?? questionsOfPack(packId, userId, running));
    const mixed = (formats || sounds) && mix && !packIds.every((id) => providerOf(id));
    const rule = mixed && own !== null ? mixOf(packIds, formats, sounds) : MIXES.usual;
    const all = pool.filter((q) => !excluded.has(q.id) && knowsFormat(formats, q.t) && (cards || !isNew(q) || isTap(q) || rule.own?.(q)) && (sounds || !hasSound(q)) && (!type || q.t === type));
    const cap = mixed ? rule.cap(count) : Infinity;
    const maxSounds = mixed ? Math.max(rule.sounds(count), own ?? 0) : Infinity;
    const wantedOwn = rule.own && (own ?? rule.share(count));
    const seenAt = userId !== null && avoidSeen ? new Map(sql.seen.all(userId).map((r) => [r.id, r.seenAt])) : new Map();

    const recent = [...seenAt.values()].sort((a, b) => b - a).slice(0, RECENT_SEEN).at(-1) ?? Infinity;
    const isRecent = (q) => (seenAt.get(q.id) ?? 0) >= recent;
    // Si se piden de una en una, qué planetas han salido menos en las últimas: así también se reparten.
    const last = excludeIds.slice(-2 * new Set(packIds).size).map((id) => getQuestion(id));

    // Barajadas: primero las no vistas y luego las vistas, de la más antigua a la más reciente. Y los planetas, por turnos.
    const ranked = (questions, far = null, had = []) => {
      const list = rng.shuffle(questions), fresh = list.filter((q) => !seenAt.has(q.id)), seen = list.filter((q) => seenAt.has(q.id)).sort((a, b) => seenAt.get(a.id) - seenAt.get(b.id));
      const order = [...fresh, ...seen];
      return takeTurns(far ? order.sort((a, b) => far(a) - far(b)) : order, rng, { tier: (q) => (far ? far(q) * 2 : 0) + isRecent(q), had, last });
    };
    const picked = mixFormats(ranked(all.filter((q) => wanted.includes(q.d))), count, cap, maxSounds, wantedOwn, rule.own ?? undefined);
    if (fill && picked.length < count) {
      const distance = (q) => Math.min(...wanted.map((d) => Math.abs(d - q.d)));
      const limit = fillOnly && packIds.every((id) => providerOf(id)) && !pool.some((q) => fillOnly.includes(q.d)) ? null : fillOnly;
      const others = ranked(all.filter((q) => !wanted.includes(q.d) && q.d <= fillMax && (!limit || limit.includes(q.d))), distance, picked);
      const have = (test) => picked.filter(test).length;
      picked.push(...mixFormats(others, count - picked.length, Math.max(0, cap - have((q) => isNew(q) && !rule.own?.(q))), Math.max(0, maxSounds - have(hasSound)), rule.own && Math.max(0, wantedOwn - have(rule.own)), rule.own ?? undefined));
    }
    if (!mixed) return picked;
    return rule.spread(rule.own === isHands ? rng.shuffle(picked) : picked); // al elegir, las de hacer se quedan juntas: cada partida, en otro sitio
  }

  /** ¿Es una partida solo de planetas de mapas? Ahí la mitad son de tocar (docs/MAPAS.md §7). @param {string[]} packIds */
  const isMapGame = (packIds) => packIds.length > 0 && packIds.every((id) => ctx.services.packs.get(id)?.maps);

  /** ¿Es una partida solo de planetas de contestar haciendo, Tictac y Hucha? Ahí 4 de cada 10 son de hacer (docs/HACER.md §6). @param {string[]} packIds */
  const isHandsGame = (packIds) => packIds.length > 0 && packIds.every((id) => ctx.services.packs.get(id)?.hands);

  /** ¿Es una partida solo de planetas de escuchar, Planeta Compás? Ahí, con el sonido encendido, 4 de cada 10 son de escuchar (docs/SONIDO.md §3). @param {string[]} packIds */
  const isListeningGame = (packIds) => packIds.length > 0 && packIds.every((id) => ctx.services.packs.get(id)?.listening);

  /**
   * Con qué regla se mezclan los formatos en una partida de esos planetas, para quien sabe enseñar `formats` (ver MIXES).
   * @param {string[]} packIds @param {number} [formats] @param {boolean} [sounds] si pueden salir preguntas con sonido
   */
  function mixOf(packIds, formats = FORMATS_VERSION, sounds = false) {
    if (sounds && isListeningGame(packIds)) return MIXES.listening;
    if (knowsFormat(formats, 'tap') && isMapGame(packIds)) return MIXES.maps;
    return knowsFormat(formats, 'clock') && isHandsGame(packIds) ? MIXES.hands : MIXES.usual;
  }

  const positions = (list) => list.map((_, i) => i);

  /** Orden en que se sirve una pregunta y su respuesta buena en esas posiciones. @returns {{ order: any, correct: any }} */
  function serve(q, rng) {
    switch (q.t) {
      case 'match': {
        const order = cardOrder('match', q.l.length, rng.shuffle);
        return { order, correct: order.left.map((pair) => order.right.indexOf(pair)) };
      }
      case 'order': {
        const order = cardOrder('order', q.o.length, rng.shuffle);
        return { order, correct: positions(q.o).map((slot) => order.indexOf(slot)) };
      }
      case 'write': return { order: null, correct: q.a };
      case 'tap': return { order: null, correct: ctx.services.maps.correct(q) };
      case 'clock':
      case 'pay': return { order: null, correct: rightAnswer(q) };
      case 'truefalse': return { order: null, correct: q.a === true };
      default: {
        const order = rng.shuffle(positions(q.o));
        return { order, correct: order.indexOf(q.a) };
      }
    }
  }

  /**
   * Lo que se enseña de una pregunta en un orden ya decidido: { options, image, optionImages, map, sound } y, en los formatos nuevos, sus
   * tarjetas. Antes de corregir no van los nombres de dibujo que darían la respuesta ni lo que se oye (`say`).
   * @param {object} q pregunta interna  @param {AnswerKey['order']} order el de la clave  @param {{ solved?: boolean }} [o] si ya se ha corregido
   */
  function face(q, order, { solved = false } = {}) {
    const { images, sounds } = ctx.services;
    const hidden = !solved && Boolean(order) && images.tellsAnswer(q);
    return { options: order && !isNew(q) ? images.optionTexts(q, order, hidden) : null, ...images.fields(q, order), ...images.cards(q, order, hidden), ...sounds.fields(q, { solved }) };
  }

  /**
   * Convierte una pregunta interna en su forma pública (sin respuesta ni explicación) barajando las
   * opciones, y devuelve aparte la clave para corregir.
   * @param {import('./packs.js').Question} q
   * @param {ReturnType<typeof createRng>} [rng] RNG para el barajado (por defecto aleatorio)
   * @returns {{ question: PublicQuestion, key: AnswerKey }}
   */
  function toPublicQuestion(q, rng = createRng()) {
    const { order, correct } = serve(q, rng);
    return { question: publicQuestion(q, order), key: { id: q.id, t: q.t, order, correct } };
  }

  /** La pregunta sin respuesta ni explicación, en un orden ya decidido (el de su clave). */
  const publicQuestion = (q, order) => ({ id: q.id, packId: q.packId, d: q.d, t: q.t, q: q.q, ...face(q, order) });

  /**
   * ¿Una clave guardada sigue siendo la de esa pregunta? No, si una actualización ha puesto otra pregunta en el mismo id mientras había una
   * partida a medias: con la clave de antes, quien acertara la de ahora la vería mal. Al poner el reloj y al pagar se corrige siempre con la de ahora.
   */
  function fitsKey(q, { t, order, correct }) {
    if (q.t !== t) return false;
    if (isHands(q)) return true;
    if (t === 'match') return order.left.length === q.l.length && order.right.length === q.r.length;
    if (t === 'order') return order.length === q.o.length;
    if (t === 'multiple') return order[correct] === q.a;
    return JSON.stringify(serve(q).correct) === JSON.stringify(correct);
  }

  /** Lista de posiciones de `size` tarjetas, sin repetir y con null en los huecos. */
  const isPositionList = (answer, size) => Array.isArray(answer) && answer.length === size
    && answer.every((at) => at === null || (Number.isInteger(at) && at >= 0 && at < size))
    && new Set(answer.filter((at) => at !== null)).size === answer.filter((at) => at !== null).length;

  /**
   * ¿La respuesta tiene la forma correcta para esta pregunta? Índice 0-3, booleano o, en los formatos nuevos, lo que dice
   * docs/FORMATOS.md §3 (una lista entera de null también: es no haber contestado). Al tocar, el número de una zona de su mapa;
   * al poner el reloj, una marca de ese reloj, y al pagar, piezas que estén en ese monedero (docs/HACER.md §3).
   * @param {AnswerKey} key  @param {any} answer  @param {object|null} [q] la pregunta (en los deberes, su copia); sin ella, la del catálogo
   */
  function isValidAnswer(key, answer, q = getQuestion(key.id)) {
    switch (key.t) {
      case 'truefalse': return typeof answer === 'boolean';
      case 'match': return isPositionList(answer, key.correct.length);
      // Lo que falte por ordenar va al final: no puede haber huecos en medio.
      case 'order': return isPositionList(answer, key.correct.length) && answer.every((at, i) => at === null || i === 0 || answer[i - 1] !== null);
      case 'write': return typeof answer === 'string' && answer.length >= 1 && answer.length <= FORMAT_LIMITS.answer;
      case 'tap': return ctx.services.maps.isZone(q, answer);
      case 'clock':
      case 'pay': return isHands(q) && isHandsAnswer(q, answer);
      default: return Number.isInteger(answer) && answer >= 0 && answer < key.order.length;
    }
  }

  /** Respuesta ya limpia: null si en realidad no ha contestado (nada unido, nada ordenado, solo espacios, la bandeja vacía). */
  function cleanAnswer(key, answer) {
    if (answer === null || answer === undefined) return null;
    if (key.t === 'write') return answer.replace(/[\p{Cf}\p{Cs}]+/gu, '').replace(/[\p{Cc}\s]+/gu, ' ').trim() || null;
    if (isHands(key)) return cleanHands(answer);
    return Array.isArray(answer) && answer.every((at) => at === null) ? null : answer;
  }

  /**
   * La respuesta buena, para enseñarla. La de poner el reloj y pagar se saca de la pregunta, que es con lo que se corrige: si su contenido ha
   * cambiado con la partida a medias, la de la clave se ha quedado vieja.
   */
  const goodAnswer = (q, key) => (isHands(q) ? rightAnswer(q) : key.correct);

  /** Parte acertada de una respuesta, entre 0 y 1. */
  function shareOf(q, key, answer) {
    if (answer === null) return 0;
    if (key.t === 'write') return isWrittenRight(q, answer) ? 1 : 0;
    if (key.t === 'tap') return key.correct.includes(answer) ? 1 : 0;
    if (isHands(key)) return isHandsRight(q, answer) ? 1 : 0; // al pagar vale cualquier combinación que cumpla: la de la clave es un ejemplo
    if (Array.isArray(answer)) return answer.filter((at, i) => at === key.correct[i]).length / key.correct.length;
    return answer === key.correct ? 1 : 0;
  }

  /**
   * Corrige una respuesta. `answer`: posición (0-3) en las opciones SERVIDAS, booleano en verdadero/falso, lista de posiciones
   * al unir y ordenar, texto al escribir, número de zona al tocar, posición del reloj, lista de piezas al pagar, o null/undefined si se acabó el tiempo (cuenta como fallo). Lanza 'validation' si no cuadra.
   * @param {import('./packs.js').Question} q
   * @param {AnswerKey} key
   * @param {number|boolean|Array<number|null>|string|null|undefined} answer
   * @returns {{ correct: boolean, correctAnswer: any, explanation: string, answered: boolean, answer: any, share: number, near: boolean }}
   *          answer = la que cuenta, ya limpia; share = parte acertada; near = ha escrito la palabra con una letra mal
   */
  function checkAnswer(q, key, answer) {
    if (!q || !key || q.id !== key.id) throw new TypeError('checkAnswer: la clave no corresponde a la pregunta');
    if (answer !== null && answer !== undefined && !isValidAnswer(key, answer, q)) throw errors.validation('Esa respuesta no es válida.', { field: 'answer' });
    const given = cleanAnswer(key, answer);
    const share = shareOf(q, key, given);
    return {
      correct: share === 1, correctAnswer: goodAnswer(q, key), explanation: q.x ?? '', answered: given !== null,
      answer: given, share, near: key.t === 'write' && given !== null && isWrittenNear(q, given),
    };
  }

  /**
   * La misma respuesta en índices ORIGINALES (lo que se guarda en deberes e informes). 'match': para cada l, el r elegido;
   * 'order': la tarjeta original puesta en cada puesto; al escribir, al poner el reloj, al pagar y en verdadero/falso no cambia; al tocar,
   * la clave de la zona ('navarra').
   * @param {AnswerKey['order']} order  @param {any} answer ya limpia (checkAnswer().answer)  @param {object} [q] la pregunta: hace falta al tocar el mapa
   */
  function originalAnswer(order, answer, q) {
    if (isTap(q)) return answer === null || answer === undefined ? null : ctx.services.maps.keyOf(q, answer);
    if (order === null || order === undefined || answer === null || answer === undefined) return answer ?? null;
    if (!Array.isArray(answer)) return order[answer];
    if (Array.isArray(order)) return answer.map((at) => (at === null ? null : order[at]));
    const chosen = order.left.map(() => null);
    answer.forEach((at, i) => { if (at !== null) chosen[order.left[i]] = order.right[at]; });
    return chosen;
  }

  /**
   * Lo que solo se puede leer una vez corregida: los nombres de dibujo que no se decían (images.hiddenTexts) o, al tocar el mapa, cómo se
   * llaman las zonas que valían y las tocadas ({ 8: 'Aragón', 5: 'Navarra' }) o, al poner el reloj y al pagar, con qué se explica el fallo
   * (solutionOf). null si no hay nada.
   * @param {AnswerKey['order']} order  @param {Array<number|null>} [answers] zonas tocadas
   */
  function solvedTexts(q, order, answers = []) {
    if (isHands(q)) return solutionOf(q);
    return isTap(q) ? ctx.services.maps.texts(q, answers) : ctx.services.images.hiddenTexts(q, order);
  }

  /**
   * Lo que hace falta para avisar de una pregunta ya corregida (docs/AVISOS.md §4.1), solo si lleva algo: `reportId`, su id de verdad cuando en la partida tiene otro (el
   * repaso de los deberes), y `reportRev`, qué versión se ha enseñado cuando no es la publicada.
   */
  function reportFields(q, realId = q.id) {
    const original = realId && ctx.services.packs.original(realId), rev = original ? markOf(original, q) : '';
    return { ...(realId && realId !== q.id && { reportId: realId }), ...(rev && { reportRev: rev }) };
  }

  /**
   * Solución de una pregunta para la fase de revelación: { correctAnswer, explanation, texts?, say?, reportRev? } (texts: ver solvedTexts).
   * @param {{ answers?: any[] }} [o] lo que se ha contestado
   */
  function reveal(q, key, { answers = [] } = {}) {
    const texts = solvedTexts(q, key.order, answers);
    return { correctAnswer: goodAnswer(q, key), explanation: q.x ?? '', ...(texts && { texts }), ...(hasSound(q) && { say: q.say ?? '' }), ...reportFields(q) };
  }

  /**
   * Comodín 50/50: elige dos opciones INCORRECTAS para eliminar.
   * Lanza 'validation' en las que no son de cuatro opciones (ahí no existe el 50/50).
   * @returns {number[]} dos posiciones (en las opciones servidas), ordenadas
   */
  function fiftyFifty(q, key, rng = createRng()) {
    const refusal = fiftyRefusal(key.t);
    if (refusal) throw errors.validation(refusal);
    const wrong = key.order.map((_, position) => position).filter((position) => position !== key.correct);
    return rng.sample(wrong, 2).sort((a, b) => a - b);
  }

  /**
   * Marca preguntas como vistas por el usuario y recorta el historial a las SEEN_LIMIT más recientes.
   * @param {number} userId @param {string[]} questionIds
   */
  function markSeen(userId, questionIds) {
    if (userId === null || userId === undefined || !questionIds?.length) return;
    ctx.tx(() => {
      const t = ctx.now();
      for (const id of questionIds) sql.markSeen.run(userId, id, t);
      if (sql.countSeen.get(userId).n > SEEN_LIMIT + 50) sql.trimSeen.run(userId, userId, SEEN_LIMIT);
    });
  }

  /** Cuándo vio cada pregunta alguna de estas personas por última vez: para una que van a leer varias a la vez. @param {number[]} userIds @returns {Map<string, number>} */
  function lastSeen(userIds) {
    const latest = new Map();
    for (const userId of userIds) for (const { id, seenAt } of sql.seen.all(userId)) if (seenAt > (latest.get(id) ?? 0)) latest.set(id, seenAt);
    return latest;
  }

  return {
    lastSeen, pickQuestions, toPublicQuestion, publicQuestion, fitsKey, face, checkAnswer, isValidAnswer, originalAnswer, solvedTexts, reveal, reportFields, fiftyFifty, isMapGame, isHandsGame, mixOf, getQuestion, isOff, markSeen, registerProvider,
    /** ¿El id es de un paquete de proveedor (p. ej. 'custom:12')? */
    isProviderPack: (packId) => providerOf(packId) !== null,
    SEEN_LIMIT,
  };
}

// Emotes en las cuatro familias de salas: Trivial, crucigramas, El Gran Viaje y mesas de Clásicos (docs/EMOTES.md §4, §5, §8 y §9).
// Cada sala dice en qué momento está y reparte; aquí se decide lo demás: que el emote exista, que sea de quien lo manda, que ahora se pueda, que
// no vaya demasiado seguido y a quién no le llega. No se fía de la pestaña: el emoji de siempre lo pone el servidor a partir de `em`.
//
//   createEmotes(ctx, { bucket, rule, by, word })   uno por familia → take(conn, msg, member, now): lo que hay que repartir, { kind, i | id, em?, with? }, o lanza
//   rankEnded(room, places)                          ha acabado una partida, una ronda o la parte de alguien: cómo va quedando cada cual
//   calmUntil(hurt, me, now)                         hasta cuándo solo puede mandar ánimos, porque a otra persona le ha pasado algo
//   momentOf(room, me, people, what)                 en qué momento está la sala para esa persona: el de valeAhora(), y el que viaja en su `you.moment`
//   fellowIn(people)                                 busca a quien siga en la sala, por su id
//   reaches(ctx, member, from, partner)              ¿le llega a `member` lo que manda `from` (chocando con `partner`)?
//   mute(ctx, member, msg, fellow) · setMuted(ctx, member, other, on) · mutedView(member, people)      «No ver sus emotes»: { playerId, on }, y a quién no ve ya,
//                                                    para su `you`. Nadie más lo sabe
//
// Lo que se guarda cabe en un JSON (las salas sobreviven a una actualización). En la ficha de cada persona:
//   muted    [clave de la cuenta; de un invitado, también su id en la sala]     a quién no quiere ver
//   raised   { id, at, by }     el último emote que se contesta entre dos, cuándo lo mandó y quién ha chocado ya
// Y en la sala, hasta que empiece la partida siguiente:
//   ended    { places: { clave: puesto }, partied: [claves] }     cómo ha quedado cada cual en lo último que ha acabado, y quién lo ha celebrado ya
import { CALM_EMOTES } from '../../../shared/clasicos/online.js';
import { EMOTES as EMOJIS, QUICK_PHRASES } from '../../../shared/constants.js';
import { EMOTE_TIMES, esCelebrar, hayCalma, valeAhora } from '../../../shared/emotes.js';
import { errors } from '../../lib/errors.js';
import { v } from '../../lib/validate.js';
import { rtError } from './config.js';

const LISTS = Object.freeze({ emote: EMOJIS, phrase: QUICK_PHRASES });
/** Cortesía por la red: el segundo puede tardar menos en llegar que el primero, y en la pantalla ya habían pasado los 4 segundos. */
const LAG_MS = 500;
const EVERY = Object.freeze({ windowMs: EMOTE_TIMES.everyMs - LAG_MS, max: 1 }), SAME = Object.freeze({ windowMs: EMOTE_TIMES.sameMs - LAG_MS, max: 1 });

const off = () => rtError('emotes_off', 'Ahora los emotes y las frases están apagados.', 403);
const locked = () => rtError('emote_locked', 'Ese emote todavía no es tuyo.', 403);
const late = () => rtError('emote_late', 'Ya no se puede chocar.');
const wait = (calm) => rtError('emote_wait', calm ? 'Ahora, solo ánimos.' : 'Ese emote ahora no toca.');
const personId = (value, field) => v.string(value, 'jugador', { field, min: 2, max: 8 });

/**
 * @param {object} ctx
 * @param {{ bucket: string, rule: { windowMs: number, max: number }, by: 'i'|'id', word: 'emote'|'gesto' }} family  bucket y rule: su tope de siempre, que
 *   cuenta también las frases · by: si lleva el número del emoji o el emoji · word: cómo se les llama allí en los avisos
 */
export function createEmotes(ctx, { bucket, rule, by, word }) {
  const { limiter } = ctx, slow = `¡Cuántos ${word}s! Espera un momento.`;
  const cap = (key) => [bucket, key, rule];
  const emoji = (kind, n) => ({ kind, ...(by === 'i' ? { i: n } : { id: LISTS[kind][n] }) });

  /** Cuenta uno, o lanza. Se miran todos los frenos antes de contar ninguno: el que no sale no gasta. */
  function brake(rules) {
    for (const [name, key, limit] of rules) {
      const { allowed, retryAfterMs } = limiter.peek(name, key, limit);
      if (!allowed) throw errors.rateLimited(slow, { retryAfterSeconds: Math.ceil(retryAfterMs / 1000), retryAfterMs });
    }
    for (const [name, key, limit] of rules) limiter.hit(name, key, limit);
  }

  /** Una frase, o un emote de una pestaña que solo sabe mandar el emoji: vale lo de siempre, con los límites de siempre, y se queda en un emoji pequeño (su 👍 no levanta la mano). */
  function plain(conn, msg, kind, moment) {
    const list = LISTS[kind], n = by === 'i' ? v.int(msg.i, word, { field: 'i', min: 0, max: list.length - 1 }) : list.indexOf(v.oneOf(msg.id, word, list, { field: 'id' }));
    if (hayCalma(moment, ctx.now()) && !(kind === 'emote' && CALM_EMOTES.includes(list[n]))) throw wait(true);
    limiter.consume(...cap(conn.key), slow);
    return emoji(kind, n);
  }

  /** Contestar al que ha mandado otra persona: vale aunque no lo tenga, una vez cada cual, y no gasta su turno de mandar. */
  function clap(conn, emote, member, other) {
    const hand = other && other !== member ? other.raised : null;
    if (hand?.id !== emote.id || ctx.now() - hand.at >= EMOTE_TIMES.highFiveMs || hand.by.includes(member.id)) throw late();
    brake([cap(conn.key)]);
    hand.by.push(member.id);
    return { ...emoji('emote', emote.viejo), em: emote.combo, with: other.id };
  }

  function drawn(conn, msg, member, { room, moment, fellow }) {
    const { emotes } = ctx.services, now = ctx.now(), emote = emotes.find(v.string(msg.em, 'emote', { field: 'em', min: 1, max: 40 }));
    if (!emote) throw locked();                                          // no existe, o en esta versión aún no está dibujado
    const to = emote.combo && msg.to !== undefined ? personId(msg.to, 'to') : null;
    if (to === null && !emotes.has(member.userId, emote.id)) throw locked();
    if (!valeAhora(emote, moment, now)) throw wait(hayCalma(moment, now));
    if (to !== null) return clap(conn, emote, member, fellow(to));
    brake([cap(conn.key), ['emote', conn.key, EVERY], ['emote-same', `${conn.key}/${emote.id}`, SAME]]);
    if (emote.combo) member.raised = { id: emote.id, at: now, by: [] };  // de los que se contestan entre dos: empieza a contar el rato para chocar
    if (moment.fiestas && esCelebrar(emote, moment)) room.ended.partied.push(member.key);
    return { ...emoji('emote', emote.viejo), em: emote.id };
  }

  /**
   * @param {{ key: string }} conn @param {object} msg lo que ha llegado @param {object} member la ficha de quien lo manda
   * @param {{ room: object, moment: object, fellow: (id: string) => object|null }} now  moment: el de momentOf() para quien lo manda · fellow: la ficha de quien siga
   *   en la sala, por su id
   */
  return function take(conn, msg, member, now) {
    const kind = v.oneOf(msg.kind ?? 'emote', 'tipo', Object.keys(LISTS), { field: 'kind' });
    if (!ctx.services.control.isEmotesOn()) throw off();
    return kind === 'emote' && msg.em !== undefined ? drawn(conn, msg, member, now) : plain(conn, msg, kind, now.moment);
  };
}

/**
 * Ha acabado una partida, una ronda o la parte de alguien. Vale hasta que empieza la siguiente, que lo quita (`room.ended = null`): también en la sala de espera,
 * para que «Otra partida» no sea permiso para reírse de quien acaba de perder. Si hay que apuntarlo otra vez, a quien ya lo ha celebrado no se le devuelve.
 * @param {Iterable<[{ key: string }, number]>} places cada persona y su puesto: menos es mejor, y quienes empatan llevan el mismo
 */
export function rankEnded(room, places) {
  room.ended = { places: Object.fromEntries(Array.from(places, ([{ key }, place]) => [key, place])), partied: room.ended?.partied ?? [] };
}

/** @param {Record<string, number>} hurt  a quién le acaba de pasar algo (solo lo último) y hasta cuándo. Esa persona puede decir lo que quiera; las demás, 0 si no hay nada que esperar */
export const calmUntil = (hurt, me, now) => (hurt[me] > now ? 0 : Math.max(0, ...Object.values(hurt).filter((until) => until > now)));

const PHASES = Object.freeze({ lobby: 'espera', finished: 'final' });
/**
 * El Momento (shared/emotes.js) de esa persona, sin lo que sea falso. Que alguien vaya por delante o ya lo haya celebrado sale de `room.ended`; lo demás lo sabe cada sala.
 * @param {{ phase: string, ended?: object|null }} room @param {{ key: string }} me @param {{ key: string }[]} people quienes siguen en la sala
 * @param {{ fase?: string, pregunta?: boolean, calma?: boolean, hasta?: number, culpa?: boolean }} [what]
 */
export function momentOf({ phase, ended }, me, people, { fase = PHASES[phase] ?? 'partida', pregunta, calma, hasta, culpa } = {}) {
  const { places = {}, partied = [] } = ended ?? {}, mine = places[me.key], delante = mine !== undefined && people.some(({ key }) => places[key] > mine);
  return {
    fase, ...(pregunta && { pregunta }), ...(calma && { calma, ...(hasta && { hasta }) }), ...(delante && { delante }), ...(culpa && { culpa }),
    ...(ended && (delante || fase !== 'partida') && { fiestas: partied.includes(me.key) ? 0 : 1 }),
  };
}

/** @param {Map<string, object>} people */
export const fellowIn = (people) => (id) => { const person = people.get(id); return person && !person.left ? person : null; };

/** Al volver a entrar en la sala se estrena id: se la recuerda por su clave. La de un invitado puede cambiar al reconectar, y entonces lo que no cambia es su id. */
const tagsOf = ({ id, key, userId }) => (userId === null ? [id, key] : [key]).filter(Boolean);
const hides = (member, other) => tagsOf(other).some((tag) => member.muted?.includes(tag));

/** Quien lo manda no nota nada: ni si no lo quieren ver, ni si se han quejado de un mensaje suyo (docs/CRUCIGRAMAS.md §12.1). */
export function reaches(ctx, member, from, partner = null) {
  const deaf = (other) => other !== null && other !== member
    && (hides(member, other) || Boolean(other.userId && member.userId && ctx.services.crosswordMessages?.isQuiet(other.userId, member.userId)));
  return !deaf(from) && !deaf(partner);
}

export function mute(ctx, member, msg, fellow) {
  const other = fellow(personId(msg.playerId, 'playerId')), on = v.boolean(msg.on, 'no ver', { field: 'on' });
  if (!other) throw errors.notFound('Esa persona ya no está en la sala.');
  if (other === member) throw errors.validation('Los tuyos los ves siempre.', { field: 'playerId' });
  setMuted(ctx, member, other, on);
}
/** Vale en esta sala y, durante un día, al volver a entrar en ella o en cualquier otra: las fichas nuevas empiezan con emotes.hiddenFrom(clave). */
export function setMuted(ctx, member, other, on) {
  const tags = tagsOf(other);
  member.muted = [...(member.muted ?? []).filter((tag) => !tags.includes(tag)), ...(on ? tags : [])];
  ctx.services.emotes.hide(member.key, other.key, on);
}
/** Para el `you` de su dueño: { muted: [ids] }, o nada si los ve todos. */
export function mutedView(member, people) {
  const muted = people.filter((other) => other !== member && hides(member, other)).map((other) => other.id);
  return muted.length ? { muted } : {};
}

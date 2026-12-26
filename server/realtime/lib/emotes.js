// Emotes en las cuatro familias de salas: Trivial, crucigramas, El Gran Viaje y mesas de Clásicos (docs/EMOTES.md §4, §5, §8 y §9).
// Cada sala dice en qué momento está y reparte; aquí se decide lo demás: que el emote exista, que sea de quien lo manda, que ahora se pueda, que
// no vaya demasiado seguido y a quién no le llega. No se fía de la pestaña: el emoji de siempre lo pone el servidor a partir de `em`.
//
//   createEmotes(ctx, { bucket, rule, by, word })   uno por familia → take(conn, msg, member, room): lo que hay que repartir, { kind, i | id, em?, with? }, o lanza
//   momentOf(room, me, { all, winners, … })          en qué momento está la sala para quien manda: el de valeAhora()
//   fellowIn(people)                                 busca a quien siga en la sala, por su id
//   reaches(ctx, member, from, partner)              ¿le llega a `member` lo que manda `from` (chocando con `partner`)?
//   mute(member, msg, fellow) · mutedView(member, people)      «No ver sus emotes»: { playerId, on }, y a quién no ve ya, para su `you`. Nadie más lo sabe
//
// Lo que se guarda en la ficha de cada persona cabe en un JSON (las salas sobreviven a una actualización):
//   muted    [clave de la cuenta, o el id en la sala de un invitado]     a quién no quiere ver
//   raised   { id, at, by }     el último emote que se contesta entre dos, cuándo lo mandó y quién ha chocado ya
//   partied  de qué partida acabada ha mandado ya su fiesta
import { CALM_EMOTES } from '../../../shared/clasicos/online.js';
import { EMOTES as EMOJIS, QUICK_PHRASES } from '../../../shared/constants.js';
import { EMOTE_TIMES, EMOTES, valeAhora } from '../../../shared/emotes.js';
import { errors } from '../../lib/errors.js';
import { v } from '../../lib/validate.js';
import { rtError } from './config.js';

const LISTS = Object.freeze({ emote: EMOJIS, phrase: QUICK_PHRASES });
/** El que pinta una pestaña nueva cuando solo llega el emoji. */
const initialOf = (n) => EMOTES.find((emote) => emote.obtain[0] === 'entrada' && emote.viejo === n);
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
  /** Si es de los que se contestan entre dos, empieza a contar el rato para chocar. */
  const raise = (member, { id, combo }) => { if (combo) member.raised = { id, at: ctx.now(), by: [] }; };

  /** Una frase, o un emote de una pestaña que solo sabe mandar el emoji: vale lo de siempre, con los límites de siempre. */
  function plain(conn, msg, member, kind, { calma }) {
    const list = LISTS[kind], n = by === 'i' ? v.int(msg.i, word, { field: 'i', min: 0, max: list.length - 1 }) : list.indexOf(v.oneOf(msg.id, word, list, { field: 'id' }));
    limiter.consume(...cap(conn.key), slow);
    if (calma && !(kind === 'emote' && CALM_EMOTES.includes(list[n]))) throw wait(true);
    if (kind === 'emote') raise(member, initialOf(n));                   // la pestaña nueva enseña la mano levantada: que se pueda chocar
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

  function drawn(conn, msg, member, { moment, game, fellow }) {
    const { emotes } = ctx.services, emote = emotes.find(v.string(msg.em, 'emote', { field: 'em', min: 1, max: 40 }));
    if (!emote) throw locked();                                          // no existe, o en esta versión aún no está dibujado
    const to = emote.combo && msg.to !== undefined ? personId(msg.to, 'to') : null, final = moment.fase === 'final';
    if (to === null && !emotes.has(member.userId, emote.id)) throw locked();
    if (!valeAhora(emote, { ...moment, fiesta: final && member.partied === game })) throw wait(moment.calma);
    if (to !== null) return clap(conn, emote, member, fellow(to));
    brake([cap(conn.key), ['emote', conn.key, EVERY], ['emote-same', `${conn.key}/${emote.id}`, SAME]]);
    raise(member, emote);
    if (final && emote.tono === 'fiesta') member.partied = game;
    return { ...emoji('emote', emote.viejo), em: emote.id };
  }

  /**
   * @param {{ key: string }} conn @param {object} msg lo que ha llegado @param {object} member la ficha de quien lo manda
   * @param {{ moment: object, game: string|number|null, fellow: (id: string) => object|null }} room  game: qué partida es, para que cada cual mande una sola
   *   fiesta al acabarla · fellow: la ficha de quien siga en la sala, por su id
   */
  return function take(conn, msg, member, room) {
    const kind = v.oneOf(msg.kind ?? 'emote', 'tipo', Object.keys(LISTS), { field: 'kind' });
    if (!ctx.services.control.isEmotesOn()) throw off();
    return kind === 'emote' && msg.em !== undefined ? drawn(conn, msg, member, room) : plain(conn, msg, member, kind, room.moment);
  };
}

const PHASES = Object.freeze({ lobby: 'espera', finished: 'final' });
/**
 * `all` y `winners`: quién ha jugado y quién ha ganado, como se les llame en esa sala, igual que a `me`. Si han ganado todos (en un puente del torneo),
 * nadie ha perdido: pueden mandar lo que quieran.
 */
export const momentOf = ({ phase }, me, { all, winners, pregunta = false, calma = false }) =>
  ({ fase: PHASES[phase] ?? 'partida', pregunta, calma, gana: winners.includes(me) && all.some((one) => !winners.includes(one)) });

/** @param {Map<string, object>} people */
export const fellowIn = (people) => (id) => { const person = people.get(id); return person && !person.left ? person : null; };

/** Al volver a entrar en la sala se estrena id: a una cuenta se la recuerda por su clave. La de un invitado puede cambiar al reconectar; su id, no. */
const tagOf = (person) => (person.userId === null ? person.id : person.key);
const hides = (member, other) => Boolean(member.muted?.includes(tagOf(other)));

/** Quien lo manda no nota nada: ni si no lo quieren ver, ni si se han quejado de un mensaje suyo (docs/CRUCIGRAMAS.md §12.1). */
export function reaches(ctx, member, from, partner = null) {
  const deaf = (other) => other !== null && other !== member
    && (hides(member, other) || Boolean(other.userId && member.userId && ctx.services.crosswordMessages?.isQuiet(other.userId, member.userId)));
  return !deaf(from) && !deaf(partner);
}

export function mute(member, msg, fellow) {
  const other = fellow(personId(msg.playerId, 'playerId')), on = v.boolean(msg.on, 'no ver', { field: 'on' });
  if (!other) throw errors.notFound('Esa persona ya no está en la sala.');
  if (other === member) throw errors.validation('Los tuyos los ves siempre.', { field: 'playerId' });
  member.muted = [...(member.muted ?? []).filter((tag) => tag !== tagOf(other)), ...(on ? [tagOf(other)] : [])];
}
/** Para el `you` de su dueño: { muted: [ids] }, o nada si los ve todos. */
export function mutedView(member, people) {
  const muted = people.filter((other) => other !== member && hides(member, other)).map((other) => other.id);
  return muted.length ? { muted } : {};
}

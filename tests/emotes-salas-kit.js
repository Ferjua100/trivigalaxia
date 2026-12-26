// Las cuatro familias de salas con el mismo mando, para los tests de los emotes en ellas (docs/EMOTES.md §4, §5, §8 y §9).
//
//   familiesOf(root)     { trivial, crucigramas, viaje, mesas } con el código que haya en `root`: esta versión o la publicada (las utilidades de sus tests son las mismas)
//     emote, room        los tipos de sus mensajes: el del emote y el de la instantánea · from: el campo que dice quién lo manda
//     old(tipo, n)       lo que manda la pantalla de siempre, sin `t`: { kind, i } o { kind, id }
//     mute(id, on)       «No ver sus emotes»
//     join, leave, left  entrar con un código, salir y lo que contesta al salir
//     start(opts) · people(srv, n) · open(srv, gente) → código, en la espera · play(srv, gente) → código, jugando · live(srv, código) → la sala del servidor
//   back(family, srv, quien)    vuelve sola a su sala, como una pestaña cuando el juego se actualiza
//   say(family, quien, msg)     lo manda y devuelve lo que le llega a quien lo manda: su emote, su instantánea o el error
//   heard(family, quien)        los emotes que le han llegado desde la última vez que se miró
//   judge(family)               can, cannot, free, calm, ahead y moment: qué puede mandar ahora cada cual. EXTRA: los que hay que dar antes (give)
import assert from 'node:assert/strict';
import { TABLES_CLIENT } from '../shared/clasicos/version.js';
import { DRAWN_EMOTES } from '../shared/emotes.js';
import { openWs } from './helpers.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const HERE = new URL('../', import.meta.url);

export async function familiesOf(root = HERE) {
  const load = (file) => import(new URL(file, root).href);
  const [rt, cruci, tablero, mesas, { EMOTES, QUICK_PHRASES }] = await Promise.all(['tests/rt-kit.js', 'tests/cruci-kit.js', 'tests/tablero-kit.js', 'tests/mesas-kit.js', 'shared/constants.js'].map(load));
  const lists = { emote: EMOTES, phrase: QUICK_PHRASES }, byIndex = (kind, i) => ({ kind, i });
  const CARDS = { game: 'cards', config: { calc: false } };
  const everyone = async (srv, n) => { const list = []; for (let i = 0; i < n; i += 1) list.push(await srv.player()); return list; };
  return {
    trivial: {
      emote: 'emote', room: 'room', from: 'playerId', old: byIndex, mute: (playerId, on) => ({ t: 'room_mute', playerId, on }), join: 'room_join', leave: 'room_leave', left: 'room_left',
      start: ({ timings, ...opts } = {}) => rt.startOnlineServer({ ...opts, timings: { secondMs: 2000, ...timings } }),
      people: everyone,
      live: (srv, code) => srv.online.rooms.get(code),
      open: (srv, [host, ...others]) => rt.privateRoom(host, others),
      async play(srv, [host, ...others]) {
        const code = await rt.privateRoom(host, others);
        await rt.readyAndStart(host, others);
        await Promise.all([host, ...others].map((who) => rt.waitPhase(who.ws, 'question')));
        return code;
      },
    },
    crucigramas: {
      emote: 'cw_emote', room: 'cw_room', from: 'playerId', old: byIndex, mute: (playerId, on) => ({ t: 'cw_mute', playerId, on }), join: 'cw_room_join', leave: 'cw_room_leave', left: 'cw_room_left',
      start: (opts) => cruci.startCruciServer(opts),
      people: everyone,
      live: (srv, code) => srv.rooms.rooms.get(code),
      open: (srv, [host, ...others]) => cruci.openRoom(host, others),
      async play(srv, [host, ...others]) { const code = await cruci.openRoom(host, others); await cruci.startGame(host, others); return code; },
    },
    viaje: {
      emote: 'bd_emote', room: 'bd_room', from: 'playerId', old: byIndex, mute: (playerId, on) => ({ t: 'bd_mute', playerId, on }), join: 'bd_room_join', leave: 'bd_room_leave', left: 'bd_room_left',
      start: ({ timings, ...opts } = {}) => tablero.startBoardServer({ ...opts, timings: { ...tablero.SLOW, ...timings } }),
      people: everyone,
      live: (srv, code) => srv.room(code),
      open: (srv, [host, ...others]) => tablero.openRoom(host, others),
      play: (srv, [host, ...others]) => tablero.startMatch(host, others),
    },
    mesas: {
      emote: 'tb_emote', room: 'tb_room', from: 'from', old: (kind, n) => ({ kind, id: lists[kind][n] }), mute: (id, on) => ({ t: 'tb_mute', id, on }), join: 'tb_join', leave: 'tb_leave', left: 'tb_left',
      start: ({ timings, ...opts } = {}) => mesas.startTableServer({ ...opts, timings: { ...mesas.SLOW, ...timings } }),
      people: everyone,
      live: (srv, code) => srv.room(code),
      open: (srv, [host, ...others]) => srv.open(host, others, CARDS),
      async play(srv, [host, ...others]) {
        const code = await srv.play(host, others, CARDS);
        srv.room(code).hurt = {};                        // la primera carta puede saltarse a alguien: que no empiece en calma
        return code;
      },
    },
  };
}

/** Lo último que sabe de sí en la sala. */
export const you = (family, who) => who.ws.messages.findLast((msg) => msg.t === family.room).you;
export async function back(family, srv, who) {
  who.ws = await openWs(srv.wsUrl, { client: who.client, query: { mesas: String(TABLES_CLIENT), board: '1', formats: '1', sounds: '1' } });
  return wait(who, 0, (msg) => msg.t === family.room, 'volver');
}
async function wait(who, from, where, what) {
  for (let waited = 0; waited < 4000; waited += 2) {
    const reply = who.ws.messages.slice(from).find(where);
    if (reply) return reply;
    await sleep(2);
  }
  throw new Error(`sin respuesta a ${JSON.stringify(what)}: ${who.ws.messages.slice(from).map((msg) => `${msg.t}/${msg.code ?? ''}`).join(', ')}`);
}
export function say(family, who, msg) {
  const from = who.ws.messages.length, message = { t: family.emote, ...msg }, me = message.t === family.emote ? you(family, who).id : null;
  const answers = (m) => (me ? m.t === family.emote && m[family.from] === me : m.t === (message.t === family.leave ? family.left : message.t === 'tb_mute' ? 'tb_did' : family.room));
  who.ws.send(message);
  return wait(who, from, (m) => (m.t === 'error' ? m.re === message.t : answers(m)), message);
}
let pings = 0;
/** Antes hace un viaje de ida y vuelta por su conexión: así, lo que no esté es que no le ha llegado. */
export async function heard(family, who) {
  const c = ++pings, from = who.ws.messages.length;
  who.ws.send({ t: 'ping', c });
  await wait(who, from, (msg) => msg.t === 'pong' && msg.c === c, 'ping');
  const all = who.ws.messages.filter((msg) => msg.t === family.emote), news = who.heardOf?.ws === who.ws ? all.slice(who.heardOf.n) : all;
  who.heardOf = { ws: who.ws, n: all.length };
  return news;
}

// ───────── qué se puede mandar ahora ─────────

/** Los que pican, una muestra de los que valen siempre (celebrar, dos veces) y los que hay que tener para mandarlos. */
export const STING = Object.freeze(DRAWN_EMOTES.filter(({ pica }) => pica).map(({ id }) => id)), EXTRA = Object.freeze([...STING, 'fiesta', 'baile']);
const ALWAYS = ['hola', 'encanta', 'uf', 'aplauso', 'baile', 'fiesta', 'fiesta'];
/**
 * can(quien, …) y cannot(quien, …): salen, o ahora no tocan. Cada cosa, el id de un emote o un mensaje entero · moment(quien): su momento, el último que le ha llegado
 * free(…quienes): todo · calm(…quienes): a otra persona le acaba de ir mal, todo menos los que pican y el 😄 de antes · ahead(…quienes): van por delante, todo menos los que pican
 */
export function judge(family) {
  const send = (who, one) => say(family, who, typeof one === 'string' ? { em: one } : one), laugh = family.old('emote', 1), always = [...ALWAYS, family.old('emote', 5), family.old('phrase', 7)];
  const can = async (who, ...list) => { for (const one of list) { const reply = await send(who, one); assert.notEqual(reply.t, 'error', `${JSON.stringify(one)}: ${JSON.stringify(reply)}`); } };
  const cannot = async (who, ...list) => { for (const one of list) { const reply = await send(who, one); assert.deepEqual([reply.t, reply.code, reply.message], ['error', 'emote_wait', 'Ese emote ahora no toca.'], `${JSON.stringify(one)}: ${JSON.stringify(reply)}`); } };
  return {
    can, cannot, moment: (who) => who.ws.messages.findLast((msg) => msg.you?.moment || msg.moment)?.moment ?? you(family, who).moment,
    async free(...people) { for (const who of people) await can(who, ...STING, laugh, ...always); },
    async calm(...people) { for (const who of people) { await cannot(who, ...STING, laugh); await can(who, ...always); } },
    async ahead(...people) { for (const who of people) { await cannot(who, ...STING); await can(who, laugh, ...always); } },
  };
}

// ───────── la pestaña anterior y la nueva ─────────

/** De dónde salen los mensajes de la pestaña anterior: lo que manda el cliente publicado, tal cual. */
export const CLIENT_SENDS = Object.freeze([
  ['public/js/online/room-client.js', "ws.send('emote', { i, kind: 'emote' }"], ['public/js/online/room-client.js', "ws.send('emote', { i, kind: 'phrase' }"],
  ['public/js/online/cruci-client.js', "ws.send('cw_emote', { kind: 'emote', i }"], ['public/js/online/cruci-client.js', "ws.send('cw_emote', { kind: 'phrase', i }"],
  ['public/js/online/board-client.js', 'emote: (kind, i) => ws.send(C2S.emote, { kind, i }'], ['public/js/online/tables-client.js', 'emote: (kind, id) => request(C2S.emote, { kind, id })'],
]);
/** Ana manda, y lo que sale: [lo que ha mandado, lo que le llega a ella, los emotes que le llegan a Leo]. */
const LINES = {
  /** Los ocho emojis, las ocho frases y lo que no vale. En Clásicos va con `rid`: la pantalla espera a que le contesten. */
  anterior: (family) => [
    ...['emote', 'phrase'].flatMap((kind) => Array.from({ length: 8 }, (_, n) => family.old(kind, n))),
    { ...family.old('emote', 0), kind: 'texto' }, { ...family.old('emote', 0), i: 99, id: 'hola' }, { kind: 'emote' },
  ],
  /** Con `em`, el emoji va siempre también: es lo único que entiende un servidor anterior. */
  nueva: (family) => [
    ...['hola', 'risa', 'choca', 'calma'].map((em, i) => ({ ...family.old('emote', [1, 1, 0, 0][i]), em })), { ...family.old('emote', 0), em: 'choca', to: 'p2' }, family.mute('p2', true),
  ],
};
/** @param {'anterior'|'nueva'} tab @param {{ prepare?: (ana: object) => void }} [o]  prepare: antes de empezar */
export async function talk(family, srv, tab, { prepare = () => {} } = {}) {
  const [ana, leo] = await family.people(srv, 2), lines = [];
  await family.open(srv, [ana, leo]);
  prepare(ana);
  for (const [i, line] of LINES[tab](family).entries()) {
    const msg = { t: family.emote, ...line, ...(family.emote === 'tb_emote' && { rid: `tabcdef-${i}` }) };
    if (msg.to) { await say(family, leo, { ...family.old('emote', 0), em: 'choca' }); await heard(family, leo); await heard(family, ana); }      // Leo levanta la mano
    lines.push([msg, await say(family, ana, msg), await heard(family, leo)]);
  }
  return lines;
}

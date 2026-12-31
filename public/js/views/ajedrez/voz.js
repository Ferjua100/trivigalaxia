// Clásicos · AJEDREZ · LO QUE DICE LA MESA: la guía, el final y lo que oye quien usa un lector de pantalla o tiene la voz puesta (docs/AJEDREZ.md §12 y §15).
// Todo sale del `tb_room` y de las jugadas; aquí no se decide nada, y ninguna frase opina sobre una jugada: solo hechos.
//
//   follow(moves, before) → juego       la partida rehecha una vez por jugada: { moves, game, hist, pos, last, taken, seen, checkers }. `before`: el de antes, para no empezar de cero
//   advice(room, juego, extra) → { key, title, text, mood, kind }      lo que dice la guía ahora. kind: '' | 'es-jaque'
//   ifLeaves(room, juego, seat) → 'win' | 'draw' | 'saved' | 'none'      qué pasa si esa persona se va ahora: gana la otra, tablas, se guarda o nada (§6.3)
//   isSlow(room)                                                        sin reloj, quien mueve lleva tanto con la misma jugada que ya se puede guardar sin pedirlo (§5.3)
//   moved(room, hist, i) → «Leo: caballo a f3»                          una jugada, con quién la hace
//   askMove(pos, move) → «¿El caballo come en b5?»                      al confirmar
//   PIECES                                                              cómo va cada pieza, en una frase
//   ending(room, juego) → { title, sub, won, draw, saved, mate }          el final, con las frases de opciones.js · endText(razón, juego, …), solo el porqué
//   facts(room, juego, seat) → [{ piece, text }]                        dos o tres cosas ciertas de su partida
//   aloud(texto)                                                        «f3» → «efe tres», para la voz
//   createVoice(el) → { say(text), read(text, { force }), stop() }      UNA región `polite`: un aviso por jugada
import { h } from '/js/core/dom.js';
import { tts } from '/js/core/tts.js';
import { captured, movesOf, play, replay, timesSeen } from '/shared/clasicos/ajedrez/partida.js';
import { THE, history, san, say, upper, words } from '/shared/clasicos/ajedrez/notacion.js';
import { canMate, checkers, indexOf, legalMoves, other } from '/shared/clasicos/ajedrez/reglas.js';
import { ENDS } from '/shared/clasicos/ajedrez/opciones.js';
import { whyStuck } from '/shared/clasicos/ajedrez/porque.js';

export const colorAt = (room, seat) => (seat === room.state.white ? 'w' : 'b');
export const seatOf = (room, color) => (color === 'w' ? room.state.white : 1 - room.state.white);
export const nameAt = (room, seat) => room.people.find((p) => p.seat === seat)?.name ?? 'Tu rival';
const COLORS = { w: 'blancas', b: 'negras' };

/** La partida, de la lista de jugadas. Si solo hay una más, se añade; rehacerla entera es para lo demás. */
export function follow(moves, before = null) {
  if (before?.moves === moves) return before;
  let game = null, hist = null;
  if (before && moves.startsWith(before.moves)) {
    const more = movesOf(moves.slice(before.moves.length));
    if (more.length === 1) {
      const pos = before.game.pos, out = play(before.game, more[0]);
      if (!out.error) { game = out.game; hist = [...before.hist, { n: pos.full, color: pos.turn, move: out.move, san: san(pos, out.move), words: words(pos, out.move) }]; }
    }
  }
  if (!game) { game = replay(moves); hist = history(game); }
  const move = hist.at(-1)?.move ?? null;
  return { moves, game, hist, pos: game.pos, last: move && { from: move.from, to: move.to }, taken: captured(game), seen: timesSeen(game), checkers: checkers(game.pos) };
}

export const PIECES = Object.freeze({ k: 'El rey va de una en una, hacia donde quiera.', q: 'La dama va recta y en diagonal, hasta donde quiera.', r: 'La torre va recta, hasta donde quiera.', b: 'El alfil va siempre en diagonal.', n: 'El caballo salta en forma de L.', p: 'El peón avanza de frente y come en diagonal.' });
const lower = (t) => t[0].toLowerCase() + t.slice(1);
export function moved(room, hist, i) { const x = hist[i]; return `${nameAt(room, seatOf(room, x.color))}: ${lower(x.words)}`; }
export function askMove(pos, move) {
  if (move.castle) return `¿Enroque ${move.castle === 'K' ? 'corto' : 'largo'}?`;
  return `¿${upper(THE[move.piece.toLowerCase()])} ${move.take ? `come en ${move.to}` : `va a ${move.to}`}?`;
}

/** Quién da jaque y qué se puede hacer: hechos, no consejos. */
function checkText({ pos, checkers: from }) {
  const who = from.map((sq) => THE[pos.board[indexOf(sq)].toLowerCase()]), list = legalMoves(pos), king = list.some((m) => m.piece.toLowerCase() === 'k'), rest = list.filter((m) => m.piece.toLowerCase() !== 'k');
  const takes = rest.some((m) => m.take && (from.includes(m.to) || m.ep)), blocks = rest.some((m) => !m.take || !(from.includes(m.to) || m.ep));
  const ways = [king && 'mueve el rey', blocks && 'pon una pieza en medio', takes && `cómete ${who[0]}`].filter(Boolean);
  const text = ways.length > 1 ? `${ways.slice(0, -1).join(', ')} o ${ways.at(-1)}` : ways[0] ?? '';
  return `${who.length > 1 ? `Te atacan ${who.join(' y ')} a la vez` : `Te ataca ${who[0]}`}. ${text ? `${upper(text)}.` : ''}${rest.length ? ' Mira las piezas marcadas.' : ''}`;
}
/** Lo mismo que hará el servidor, para decirlo antes: con menos de dos medias jugadas hoy no gana nadie. */
export function ifLeaves(room, juego, seat) {
  const from = room.config.from ?? '', all = juego.hist.length, today = all - from.length / 4;
  if (today < 2) return from ? 'saved' : 'none';
  return canMate(juego.pos, colorAt(room, 1 - seat)) ? 'win' : 'draw';
}
export const isSlow = (room) => { const { can, left } = room.state; return room.phase === 'playing' && !!can?.later && left?.later === 0; };
/** Lo que pasa si termina quien se ha quedado, con el resultado de `ifLeaves` de la otra persona. */
export const IF_ENDS = { win: 'Si terminas aquí, ganas tú.', draw: 'Si terminas aquí, quedáis en tablas.', saved: 'Si terminas aquí, se guarda para otro día.', none: 'Si terminas aquí, no gana nadie.' };
/** Poco para que se cierre sin haber empezado: se avisa. */
const HURRY = 3 / 8;
const ASKED = { draw: ['ofrece tablas', 'Es acabar en empate. Si mueves, es que no.'], later: ['propone seguir otro día', 'La partida se guarda como está.'] };

/** extra: { now, picked, note: { key, title, text, mood }, low, alone, waited: ya ha dicho que espera a quien tarda } */
export function advice(room, juego, { picked = null, note = null, low = false, alone = false, waited = false, now = 0 } = {}) {
  const me = room.you.seat, { pos } = juego, turnSeat = seatOf(room, pos.turn), help = room.config.help, other = me === null ? null : 1 - me, foe = me === null ? '' : nameAt(room, other), s = room.state, foeHere = me === null || room.people.find((p) => p.seat === other)?.connected;
  if (room.phase === 'paused') return { key: 'pausa', title: room.batch ? 'La partida está en pausa' : 'La mesa está en pausa', text: foeHere ? 'Seguimos enseguida. Los relojes están parados.' : `${foe} está volviendo… Los relojes están parados.`, mood: 'think' };
  if (me !== null && s.ask && s.ask.seat !== me) { const [what, more] = ASKED[s.ask.kind]; return { key: `propone:${s.ask.n}`, title: `${foe} ${what}`, text: more, mood: 'happy' }; }
  if (me !== null && s.late === me) return { key: 'late', title: '¿Sigues ahí?', text: `${foe} puede terminar la partida si no contestas.`, mood: 'think' };
  if (me !== null && s.late === other) return { key: 'no-contesta', title: `${foe} no contesta`, text: IF_ENDS[ifLeaves(room, juego, other)], mood: 'think' };
  if (me === turnSeat && room.clock && !room.clock.bank && room.clock.endsAt) return { key: 'sigues', title: '¿Sigues ahí?', text: 'Llevas un buen rato pensando. No pasa nada.', mood: 'happy' };
  const first = room.clock?.kind === 'first', hurry = first && room.clock.endsAt && room.clock.endsAt - now < room.clock.ms * HURRY;
  if (hurry && me === turnSeat && !picked) return { key: 'empieza', title: '¿Sigues ahí?', text: 'Haz tu primera jugada para empezar.', mood: 'surprised' };
  if (note) return { mood: 'happy', ...note };
  if (alone) {
    const can = !!room.alone && now >= room.alone.canFinishAt;
    return { key: `sola:${can}`, title: `${foe} está volviendo…`, text: can ? IF_ENDS[ifLeaves(room, juego, other)] : turnSeat === me ? 'Puedes ir moviendo: su sitio está guardado.' : room.clock?.bank ? 'Su reloj sigue en marcha.' : 'Su sitio está guardado.', mood: 'think' };
  }
  if (me === null) return { key: `mira:${turnSeat}`, title: `Le toca a ${nameAt(room, turnSeat)}`, text: 'Estás mirando la partida.', mood: 'happy' };
  if (s.ask) return { key: `dicho:${s.ask.n}`, title: `Se lo hemos dicho a ${foe}`, text: turnSeat === me ? 'Mientras, puedes mover.' : '', mood: 'happy' };
  if (me !== turnSeat && !waited && isSlow(room)) return { key: 'tarda', title: `${foe} lleva mucho rato pensando`, text: 'Si la guardas para otro día, no gana nadie.', mood: 'think' };
  if (me !== turnSeat && hurry) return { key: 'suyo-empieza', title: `Falta que mueva ${foe}`, text: 'Si no llega a mover, la partida no empieza.', mood: 'think' };
  if (me !== turnSeat && first) return { key: 'suya-primera', title: `Le toca a ${foe}`, text: `Juegas con ${COLORS[colorAt(room, me)]}${juego.hist.length ? '' : ': empiezan las blancas'}.`, mood: 'idle' };
  if (me !== turnSeat) return { key: 'suyo', title: `Le toca a ${foe}`, text: juego.seen === 2 ? 'Si se repite otra vez, tablas.' : help ? 'Mientras, piensa tu siguiente jugada.' : '', mood: 'idle' };
  if (help && picked) {
    const piece = pos.board[indexOf(picked)].toLowerCase(), stuck = whyStuck(pos, picked);
    return { key: `coge:${picked}`, title: `Has cogido ${THE[piece]}`, text: stuck ? stuck.text : PIECES[piece], mood: 'happy' };
  }
  if (help && juego.checkers.length) return { key: 'jaque', title: '¡Jaque! Protege a tu rey', text: checkText(juego), mood: 'surprised', kind: 'es-jaque' };
  if (low) return { key: 'poco', title: 'Te queda menos de un minuto', text: 'Hay tiempo: mira si tu rey está bien y mueve.', mood: 'happy' };
  if (juego.seen === 2) return { key: 'repite', title: '¡Te toca!', text: 'Si se repite otra vez, tablas.', mood: 'happy' };
  if (first) return { key: 'primera', title: '¡Te toca!', text: help ? `Juegas con ${COLORS[pos.turn]}. Tu reloj aún no corre.` : 'Tu reloj aún no corre.', mood: 'happy' };
  return { key: 'mio', title: '¡Te toca!', text: help ? `Mueve una pieza ${pos.turn === 'w' ? 'blanca' : 'negra'}.` : '', mood: 'happy' };
}

/* ───── el final ───── */
/** Por qué ha acabado, con la frase de opciones.js. name(color): cómo se llama · winner: 'w' | 'b' | null · gone: quien se ha rendido o ido, si se sabe */
export function endText(reason, juego, { name, winner = null, gone = null }) {
  const { pos } = juego, w = canMate(pos, 'w'), b = canMate(pos, 'b');
  // en tablas, tras recargar no llega quién ha sido: quien no podía mover tiene el turno, y quien se ha rendido o ido, piezas para dar mate
  const who = winner ? other(winner) : reason === 'stalemate' ? pos.turn : gone ?? (w !== b ? (w ? 'w' : 'b') : pos.turn);
  const last = juego.hist.at(-1), from = juego.checkers;
  const piece = reason === 'mate' && last ? THE[pos.board[indexOf(from.length === 1 ? from[0] : last.move.to)].toLowerCase()] : '';
  return (ENDS[reason] ?? ENDS.broken).text.replace('{name}', name(who)).replace('{piece}', piece);
}
export function ending(room, juego) {
  const { final, you } = room, me = you.seat, end = ENDS[final.reason] ?? ENDS.broken, win = final.winners[0] ?? null, won = me !== null && win === me;
  const gone = room.events.find((e) => ['resign', 'left'].includes(e.t))?.seat, draw = win === null && !!end.counts, saved = !!end.again;
  const sub = endText(final.reason, juego, { name: (c) => nameAt(room, seatOf(room, c)), winner: win === null ? null : colorAt(room, win), gone: gone === undefined ? null : colorAt(room, gone) });
  const title = won ? '¡Has ganado!' : win !== null ? `Ha ganado ${nameAt(room, win)}` : draw ? `Tablas: ${me === null ? 'han' : 'habéis'} empatado` : saved ? 'Seguimos otro día' : final.reason === 'nostart' ? 'Esta vez no ha podido ser' : 'La mesa se ha cerrado';
  return { title, sub, won, draw, saved, mate: final.reason === 'mate' };
}
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/** Lo que ha hecho una persona, contado de sus jugadas. Nunca una nota. */
export function facts(room, juego, seat) {
  const color = colorAt(room, seat), own = juego.hist.filter((x) => x.color === color), took = own.filter((x) => x.move.take).length, out = [], won = room.final?.winners.includes(seat);
  const code = (k) => color + k.toUpperCase(), castle = own.find((x) => x.move.castle), promo = own.filter((x) => x.move.promo), checks = own.filter((x) => /[+#]$/.test(x.san)).length;
  if (won && room.final.reason === 'mate') out.push({ piece: code(own.at(-1).move.promo ?? own.at(-1).move.piece), text: `Jaque mate en ${count(own.length, 'jugada', 'jugadas')}` });
  if (promo.length) out.push({ piece: code('q'), text: promo.length === 1 ? 'Has coronado un peón' : `Has coronado ${promo.length} peones` });
  if (took) out.push({ piece: code('n'), text: `Has comido ${count(took, 'pieza', 'piezas')}` });
  if (castle) out.push({ piece: code('k'), text: `Has enrocado en la jugada ${castle.n}` });
  if (checks && out.length < 3 && !(won && checks === 1)) out.push({ piece: code('b'), text: `Has dado ${count(checks, 'jaque', 'jaques')}` });
  if (own.length && out.length < 3 && !(won && room.final.reason === 'mate')) out.push({ piece: code('p'), text: `Has hecho ${count(own.length, 'jugada', 'jugadas')}` });
  return out.slice(0, 3);
}

/* ───── la voz ───── */
export const aloud = (text) => text.replace(/\b([a-h][1-8])\b/g, (_, sq) => say(sq));
export function createVoice(host) {
  const box = h('p.sr-only', { aria: { live: 'polite', atomic: 'true' }, dataset: { voz: '' } });
  host.append(box);
  let timer = 0, due = '';      // dos cosas casi a la vez se dicen juntas: la segunda no se come a la primera
  return {
    say(text) { if (!text) return; clearTimeout(timer); due = due ? `${due} ${text}` : text; box.textContent = ''; timer = setTimeout(() => { box.textContent = due; due = ''; }, 60); },
    read(text, { force = false } = {}) { if (text) return tts.speak(aloud(text), force ? { force: true } : undefined); return false; },
    stop() { clearTimeout(timer); due = ''; if (tts.speaking) tts.cancel(); },
  };
}

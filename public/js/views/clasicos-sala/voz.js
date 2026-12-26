// Clásicos · LO QUE DICE LA MESA: la línea de estado, los carteles y lo que oye quien usa un lector de pantalla o tiene la voz puesta
// (contrato: docs/CLASICOS.md §11 y §12). Todo sale del `tb_room`; aquí no se decide nada de la partida.
//
//   turnOf(room)             → asiento o null              a quién le toca ahora. En pausa y entre rondas, a nadie
//   status(room, { chosen }) → { title, line, mood }       lo que pone junto a la cara de quien juega. `line`: trozos de texto, { color } (chapa del color), { sign } (chapa blanca) y { soon, then } (después voy yo)
//   poster(evento, room)     → null | { text, kind }       el cartel de un suceso
//   spoken(room, { chosen }) → { text, mine }              el aviso de cada cambio: uno solo. `mine`: va con prisa
//   sayCard · sayOp · sayWhy                               una carta, una operación («7 por 8») y por qué no vale
//   createVoice(el) → { say(text, mine), read(text), stop() }     los dos avisos del lector y la lectura en voz alta del ajuste
import { COLOR_NAMES, card, nextSeat, whyNot } from '/shared/clasicos/cartas.js';
import { roundFromView } from '/shared/clasicos/opciones.js';
import { tts } from '/js/core/tts.js';

const SIGNS = { skip: 'salta', turn: 'cambio de sentido', '+2': 'más dos', wild: 'cambia color', '+4': 'cambia color y más cuatro' };
const SAME = { skip: 'un salta', turn: 'un cambio de sentido', '+2': 'un +2' };
const capital = (t) => t.charAt(0).toUpperCase() + t.slice(1);
export const plural = (n, one = 'carta', many = 'cartas') => `${n} ${n === 1 ? one : many}`;
export const join = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} y ${list.at(-1)}` : String(list[0] ?? ''));
/** Una operación no se parte entre dos líneas: «7 × 8», «28 + 28». */
export const whole = (t) => t.replace(/ ([×:+−]) (?=\S)/g, '\u00a0$1\u00a0');
/** Cómo se llama quien está en ese asiento. */
export const nameOf = (room, seat) => room.people.find((p) => p.seat === seat)?.name ?? 'Alguien';

/* ───────── una carta y una operación, con palabras ───────── */
/** La clase de una operación escrita: las que van con palabras («La cuarta parte de 16») son largas y se pintan más pequeñas. */
export const opCls = (text) => ['cmp-calc__op', { 'is-words': /\p{L}/u.test(text) }];
/** «7 × 8» → «7 por 8»; «(6 + 4) × 3» → «6 más 4, entre paréntesis, por 3». Los dos puntos de una frase («Por 2 es el doble: …») no son una división: van pegados. */
export const sayOp = (text) => text
  .replace(/\(([^)]+)\)/g, '$1, entre paréntesis,').replace(/\s*×\s*/g, ' por ').replace(/\s+:\s+(?=\d)/g, ' entre ').replace(/\s*[−–-]\s*/g, ' menos ').replace(/\s*\+\s*/g, ' más ')
  .replace(/\s*%/g, ' por ciento').replace(/(\d)²/g, '$1 al cuadrado').replace(/¼ de/g, 'la cuarta parte de').replace(/^doble/, 'el doble').replace(/^mitad/, 'la mitad').replace(/\s+/g, ' ').trim();
export function sayCard(id, op = null) {
  const c = card(id);
  return `${capital(SIGNS[c.sign] ?? c.sign)}${c.color ? ` ${COLOR_NAMES[c.color]}` : ''}${op ? `, operación ${sayOp(op.text)}` : ''}`;
}
/** Por qué no se puede echar ahora: null si se puede. Solo vale en mi turno, o para la que se deja elegida. */
export function sayWhy(room, id) {
  const { state, you } = room;
  if (state.phase === 'drawn' && state.you.drawn && id !== state.you.drawn) return 'Ahora solo puedes echar la que has robado.';
  return whyNot(roundFromView(room), you.seat, id);
}

/* ───────── la línea de estado ───────── */
const mine = (room) => room.you.seat !== null && room.clock?.seat === room.you.seat;
export const turnOf = (room) => (room.phase === 'playing' && room.state.phase !== 'end' ? room.clock?.seat ?? room.state.turn : null);
/** ¿Voy justo después de quien juega? Con dos personas no hace falta decirlo, y en una duda o al elegir color aún puede cambiar. */
function soonMine(room) {
  const { state: s, you } = room, at = turnOf(room);
  if (you.seat === null || at === null || at === you.seat || !['play', 'drawn', 'solve'].includes(s.phase) || (s.lap && !s.lap.includes(you.seat))) return false;
  return s.counts.filter((_, i) => !s.gone[i] && !s.resting[i]).length > 2 && nextSeat(roundFromView(room), at) === you.seat;
}
const missing = (room) => room.people.filter((p) => p.id !== room.you.id && !room.state?.gone[p.seat] && (!p.connected || p.resting)).map((p) => p.name);
const DOING = { play: 'elige carta…', drawn: 'se lo piensa…', color: 'elige color…', solve: 'hace el cálculo…', doubt: 'se lo piensa…' };

export function status(room, { chosen = null } = {}) {
  const { state, you, clock } = room, s = state, me = you.seat, top = card(s.top), own = s.you;
  if (room.people.find((p) => p.id === you.id)?.resting) return { title: 'Descansando', line: ['Toca para volver a jugar'], mood: 'sleep' };
  if (room.phase === 'paused') return { title: 'Mesa en pausa', line: [room.alone ? 'El reloj está parado' : missing(room).length ? `Esperamos a ${join(missing(room))}` : 'Seguimos enseguida'], mood: 'think' };
  if (room.phase === 'finished') {
    const won = room.final.winners.includes(me), names = room.final.winners.map((x) => nameOf(room, x));
    if (!names.length) return { title: 'Os habéis quedado a medias', line: ['No pasa nada'], mood: 'happy' };
    return { title: won ? '¡Has ganado!' : `${names.length > 1 ? 'Habéis ganado' : 'Ha ganado'} ${join(names)}`, line: [me === null ? '¡Qué partida!' : s.counts[me] ? `Te quedaban ${plural(s.counts[me])}` : '¡Te has quedado sin cartas!'], mood: 'celebrate' };
  }
  if (s.phase === 'end') return { title: s.round.winners?.includes(me) ? '¡Ronda para ti!' : `Fin de la ronda${s.round.of === 1 ? '' : ` ${s.round.n}`}`, line: ['Repartimos en un momento'], mood: s.round.winners?.includes(me) ? 'celebrate' : 'happy' };
  if (!mine(room)) {
    const who = nameOf(room, clock?.seat ?? s.turn), late = own?.canCall && s.counts[me] === 1;
    return { title: `Le toca a ${who}`, line: late ? ['Te queda una: ¡dilo!'] : chosen ? ['Ya tienes la tuya elegida'] : s.next?.cards.length ? [{ soon: 'Después vas tú', then: 'elige ya la tuya' }] : soonMine(room) ? [{ soon: 'Después vas tú' }] : [`${who} ${DOING[s.phase] ?? 'está jugando…'}`], mood: late ? 'point' : s.phase === 'solve' ? 'think' : 'happy' };
  }
  if (s.phase === 'solve') return { title: '¡A calcular!', line: ['Escribe el resultado'], mood: 'think' };
  if (s.phase === 'doubt') return { title: '¡Un +4 para ti!', line: ['¿Te lo crees?'], mood: 'surprised' };
  if (s.phase === 'color') return { title: '¡Te toca!', line: ['Elige el color para empezar'], mood: 'cheer' };
  if (s.phase === 'drawn') return { title: '¡Esta vale!', line: ['¿La echas ahora?'], mood: 'cheer' };
  if (s.debt) return { title: '¡Te toca!', line: [own.can.length ? `Echa otro ${s.debt.sign} o roba ${s.debt.n}` : `Toca el mazo: robas ${s.debt.n}`], mood: 'surprised' };
  if (!own.can.length) return { title: '¡Te toca!', line: ['No tienes ninguna: toca el mazo'], mood: 'point' };
  if (own.canCall) return { title: '¡Te toca!', line: ['Te quedan 2: echa una y dilo'], mood: 'point' };
  return { title: '¡Te toca!', line: ['Echa ', { color: s.color }, ...(top.wild ? [] : [' o ', { sign: SAME[top.sign] ?? `un ${top.sign}` }])], mood: 'cheer' };
}
/** La misma línea, leída. */
export const lineText = (line) => line.map((x) => (typeof x === 'string' ? x : x.color ? COLOR_NAMES[x.color] : x.sign ?? `${x.soon}${x.then ? `: ${x.then}` : ''}`)).join('');

/* ───────── carteles ───────── */
/** `kind`: de qué color va y qué dibujo lleva · 'color', 'turn', 'plus', 'good', 'last', 'info'. null: ese suceso no lleva cartel (o se ve de otra forma). */
export function poster(e, room) {
  const me = room.you.seat, who = (seat) => nameOf(room, seat), say = (text, kind = 'info') => ({ text, kind });
  switch (e.t) {
    case 'deal': return say('Repartiendo…');
    case 'play': return card(e.card).wild ? say(`¡Ahora, ${COLOR_NAMES[e.color]}!`, 'color') : null;
    case 'color': return say(`¡Ahora, ${COLOR_NAMES[e.color]}!`, 'color');
    case 'direction': return say('¡Cambio de sentido!', 'turn');
    case 'skipped': return e.seat === me && (e.why === 'skip' || e.why === 'turn') ? say('Te han saltado') : null;
    case 'draw':
      if (e.why === 'turn' || e.why === 'doubt' || e.why === 'bluff' || e.why === 'late') return null;                    // lo dicen el propio robo, «doubted» y «caught»
      if (e.why === 'wrong') return e.seat === me ? null : say(`${who(e.seat)} roba ${e.n}`);
      return e.seat === me ? say(`Robas ${e.n} y pierdes el turno`, 'plus') : say(`+${e.n} para ${who(e.seat)}`, 'plus');
    case 'call': return e.seat === me ? say('¡Última!', 'last') : say(`${who(e.seat)}: ¡Última!`, 'last');
    case 'caught': return e.seat === me ? say('Te han pillado: robas\u00A02. ¡La próxima avisas!') : e.by === me ? say('¡Le has pillado!', 'good') : say(`${who(e.by)} pilla a ${who(e.seat)}: roba 2`);
    case 'doubted':
      if (e.seat === me) return e.ok ? say(`¡Era un farol! ${who(e.by)} roba 4. Te toca`, 'good') : say('No era un farol: robas 6');
      if (e.by === me) return e.ok ? say('Te han cazado el farol: robas 4') : say(`¡Decías la verdad! ${who(e.seat)} roba 6`, 'good');
      return e.ok ? say(`¡${who(e.seat)} ha cazado un farol!`, 'good') : say(`${who(e.by)} decía la verdad: ${who(e.seat)} roba 6`);
    case 'reshuffle': return say('Se acaba el mazo: a barajar');
    case 'swap': return say(e.seat === me ? `Cambias tus cartas con ${who(e.with)}` : e.with === me ? `${who(e.seat)} cambia sus cartas contigo` : `${who(e.seat)} y ${who(e.with)} cambian sus cartas`, 'turn');
    case 'rotate': return say('¡Las cartas dan la vuelta!', 'turn');
    case 'bell': return say('¡Última vuelta! Gana quien tenga menos cartas', 'last');
    case 'left': return e.seat === me ? null : say(`${who(e.seat)} se ha ido`);
    case 'rest': return e.seat === me ? null : say(`${who(e.seat)} descansa un rato`);
    case 'back': return e.seat === me ? null : say(`¡Ha vuelto ${who(e.seat)}!`, 'good');
    default: return null;
  }
}

/* ───────── un solo aviso por cambio ───────── */
function told(e, room) {
  const me = room.you.seat, who = nameOf(room, e.seat);
  switch (e.t) {
    case 'deal': return 'Se reparten las cartas.';
    case 'flip': return `En la mesa, ${sayCard(e.card)}.`;
    case 'play': { const c = card(e.card); return `${e.seat === me ? 'Has echado' : `${who} echa`} ${sayCard(e.card)}${c.wild ? `. Ahora, ${COLOR_NAMES[e.color]}` : ''}.`; }
    case 'solved': return e.seat !== me ? null : e.ok ? `¡Bien! ${sayOp(e.text)} son ${e.result}.` : `Era ${e.result}. ${sayOp(e.trick ?? '')}`;
    case 'draw': return e.seat === me ? `Robas ${plural(e.n)}.` : `${who} roba ${e.n}.`;
    case 'keep': return e.seat === me ? null : `${who} se la queda.`;
    case 'skipped': return e.seat === me ? 'Pierdes el turno.' : `${who} pierde el turno.`;
    case 'turn': case 'doubt': case 'end': return null;
    default: { const p = poster(e, room); return p && (/[.!?]$/.test(p.text) ? p.text : `${p.text}.`); }
  }
}
export function spoken(room, { chosen = null } = {}) {
  // «¡Era un farol! Leo roba 4. Te toca»: el robo ya está dicho, y que me toca lo dice el final
  const twice = room.events.some((e) => ['doubted', 'caught'].includes(e.t) && /robas? \d/.test(told(e, room)?.replace(/\u00a0/g, ' ') ?? ''));
  const { state: s, you } = room, events = room.events.filter((e) => !(twice && e.t === 'draw' && ['doubt', 'bluff', 'late'].includes(e.why))).map((e) => told(e, room)?.replace(/ Te toca\.$/, '')).filter(Boolean);
  const turn = mine(room), now = status(room, { chosen });
  let last = `${now.title}. ${lineText(now.line)}.`;
  if (room.phase === 'playing' && turn && s.phase === 'play' && s.you) last = `Te toca. En la mesa, ${sayCard(s.top)}${card(s.top).wild && s.color ? `, color ${COLOR_NAMES[s.color]}` : ''}. ${s.debt ? lineText(now.line) : s.you.can.length ? `Puedes echar ${s.you.can.length}` : 'No tienes ninguna: roba una'}${s.you.canCall ? '. Te quedan 2: echa una y dilo' : ''}.`;
  else if (turn && s.phase === 'drawn') last = `Has robado ${sayCard(s.you.drawn, s.you.hand.find((c) => c.id === s.you.drawn)?.op)}. Vale: puedes echarla o quedártela.`;
  else if (turn && s.phase === 'solve') last = `¿Cuánto es ${sayOp(s.ask.text)}?${s.you.canCall ? ' Te queda una: ¡dilo!' : ''}`;
  else if (turn && s.phase === 'doubt') last = `${nameOf(room, s.doubt.by)} te ha echado un más 4. Solo vale si no tenía ninguna carta de color ${COLOR_NAMES[s.doubt.color]}. ¿Te lo crees?`;
  const about = turn || room.events.some((e) => e.seat === you.seat && ['solved', 'draw', 'caught', 'skipped', 'doubted'].includes(e.t));
  return { text: [...events, last].join(' ').replace(/\.\./g, '.').replace(/…\./g, '…'), mine: about };
}
/** Lo que se lee en voz alta con el ajuste puesto: solo lo mío, y corto. null: nada. */
export function readAloud(room) {
  const { state: s } = room, own = room.events.find((e) => e.t === 'solved' && e.seat === room.you.seat && !e.ok);
  const wrong = own ? `Era ${own.result}. Un truco: ${sayOp(own.trick)} ` : '';
  if (room.phase !== 'playing' || !mine(room)) return wrong || null;
  if (s.phase === 'solve') return `¿Cuánto es ${sayOp(s.ask.text)}?`;
  if (s.phase === 'doubt') return `¿Te crees el más 4 de ${nameOf(room, s.doubt.by)}? Solo vale si no tenía ninguna carta de color ${COLOR_NAMES[s.doubt.color]}. Me lo creo: robas 4 y pierdes el turno. ¡No me lo creo!: si tenía, roba 4 ${nameOf(room, s.doubt.by)}; si no, robas 6.`;
  if (s.phase === 'drawn') return '¡Esta vale! ¿La echas, o te la quedas?';
  if (s.phase === 'color') return '¿Qué color pones?';
  if (s.phase !== 'play') return wrong || null;
  if (!s.debt && !s.you.can.length) return `${wrong}Te toca. No tienes ninguna: toca el mazo y roba una`;
  const { title, line } = status(room);
  return `${wrong}${title === '¡Te toca!' ? `Te toca: ${lineText(line).replace(/^Echa /, '')}` : `${title}. ${lineText(line)}`}`.replace(/\+(\d)/g, 'más $1');
}

/** Dos regiones: la tranquila y la urgente. Se vacían y se rellenan para que el mismo texto dos veces seguidas también se diga. */
export function createVoice(host) {
  const region = (live) => { const el = document.createElement('p'); el.className = 'cme__voz'; el.setAttribute('aria-live', live); el.setAttribute('role', live === 'assertive' ? 'alert' : 'status'); host.append(el); return el; };
  const polite = region('polite'), urgent = region('assertive');
  let timer = 0;
  return {
    say(text, mineFirst = false) {
      clearTimeout(timer);
      polite.textContent = ''; urgent.textContent = '';
      timer = setTimeout(() => { (mineFirst ? urgent : polite).textContent = text; }, 60);
    },
    read(text) { if (text) tts.speak(text); },
    stop() { clearTimeout(timer); if (tts.speaking) tts.cancel(); },
  };
}

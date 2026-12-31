// Clásicos · DIBUJA Y ADIVINA · LO QUE DICE LA MESA: a quién le toca, cuál era, los avisos de lo que pasa, lo que oye un lector de pantalla y sus ventanitas
// (docs/DIBUJA.md §4.5, §14.2, §14.4 y §15). Todo sale del `tb_room`; aquí no se decide nada.
//
//   leer(room) → vista                  el `tb_room` puesto a mano: { s, me, you, P, T, mine, drawer, … }. P: la gente por asiento, con su equipo · T: los equipos, con nombre
//   turnoDe(vista) → { que, title, line, luego, who, mio, art }      lo de arriba: qué me toca, o a quién. `who`: la persona cuya cara sale
//   cartelDe(vista) → { kind, title, word, line, who, also } | null      cuál era y quién la ha adivinado. `vista.right`: al acabar la partida, si ha sido con un acierto
//   sucesoDe(suceso, vista) → texto     lo que se dice de un suceso, o '' si ya se ve de otra manera
//   puntaDe(vista) → texto              «Si fallan, os toca»
//   createVoice(host) → { say(texto), stop() }      UNA región que se lee: dos cosas a la vez se dicen juntas, y nunca se repite la misma seguida
//   createAviso(host) → { show(texto, ms), hide() } el aviso corto, en un hueco que ya está: no mueve nada
//   abrirAvisar · abrirAyuda · gestosEl · globoEl      las ventanas de «Avisar» y de «?», los gestos, y el que llega
//   MATERIAS                            { id: [nombre, qué cabe] } de las palabras de clase, para tipoEl
import { h, listText } from '/js/core/dom.js';
import { Button, Switch, openModal } from '/js/ui/index.js';
import { EMOTES, QUICK_PHRASES } from '/shared/constants.js';
import { CALM_EMOTES } from '/shared/clasicos/online.js';
import { TEAMS } from '/shared/clasicos/dibuja/opciones.js';
import { sheetId } from '/shared/clasicos/dibuja/tinta.js';
import { asiEl } from './fuera.js';
import { caraEl } from './piezas.js';
import { avisarEl } from './profe.js';

/* ═════════ la mesa, leída ═════════ */

export function leer(room) {
  const s = room.state, me = room.you.seat, { you } = s, teamAt = (seat) => s.teams.findIndex((t) => t.seats.includes(seat)), P = [];
  for (const p of room.people) if (p.seat !== null) { const k = teamAt(p.seat); P[p.seat] = { ...p, k, team: k < 0 ? null : TEAMS[k].id, gone: s.gone[p.seat] }; }
  const T = s.teams.map((t, i) => ({ ...t, i, id: TEAMS[i].id, name: TEAMS[i].name })), teams = s.mode === 'teams', mine = you && teams ? you.team : null, drawing = Boolean(you?.drawing);
  // en «¡Todos a la vez!», mientras se dibuja, cada equipo ve la suya; al enseñar, todas
  const own = s.drawers.find((seat) => mine !== null && P[seat]?.k === mine), drawer = s.phase === 'draw' && s.all && you ? own ?? null : own ?? s.drawers[0] ?? null;
  const alive = T.filter((t) => !t.out), after = (k) => { for (let i = 1; i <= T.length; i += 1) { const n = (k + i) % T.length; if (!T[n].out) return n; } return k; };
  return {
    room, s, you, me, P, T, alive, mine, teams, duo: s.mode === 'duo', drawing, drawer, after, aloud: room.config.answer === 'voice', sheet: drawer === null ? null : sheetId(s.n, drawer), sheets: s.drawers.map((seat) => ({ id: sheetId(s.n, seat), seat })),
    paused: room.phase === 'paused', stopped: Boolean(room.draw?.stopped), resting: Boolean(you) && s.resting[me], name: (seat) => P[seat]?.name ?? 'Alguien', near: P.filter((p) => p && !p.gone),
    guess: s.phase === 'draw' ? you?.can.guess ?? null : null, mates: teams && mine !== null ? T[mine].seats.filter((seat) => seat !== me && !s.gone[seat]) : [],
  };
}

/** Quién adivina el dibujo de `seat`, con palabras: «LEO y ALMA», y si son muchos, su equipo. */
function quienes(v, seat, many) { const list = v.T[v.P[seat]?.k]?.seats.filter((i) => i !== seat && !v.s.gone[i]).map(v.name) ?? []; return list.length && list.length < 3 ? listText(list) : many; }

export function puntaDe(v) {
  const { s } = v;
  if (!v.teams || v.mine === null || s.all || s.bell || s.solo || s.turn === null || s.turn === v.mine) return '';
  const next = v.after(s.turn);
  return next === v.mine ? 'Si fallan, os toca' : `Si fallan, les toca a ${v.T[next].name}`;
}

/* ═════════ a quién le toca ═════════ */

/** Mirando: si tiene sitio para la siguiente, que lo sepa. */
const mirando = (v) => (v.room.watching?.some((w) => w.id === v.room.you.id && w.again) ? 'Estás mirando. En la siguiente juegas.' : 'Estás mirando');

const PAUSES = {
  teacher: { title: '¡Mirad al profe!', line: 'La partida os espera' },
  wait: { title: 'Un momento', line: 'Seguimos enseguida' },
};
/** A solas: a quién se espera. */
export const faltan = (v) => v.near.filter((p) => p.seat !== v.me && (p.resting || !p.connected));
export function turnoDe(v) {
  const { s, you, P, T, name } = v, first = s.drawers[0], d = v.drawer ?? first, who = P[d], blue = (title, line, more = {}) => ({ que: 'espera', mio: false, title, line, luego: '', who, ...more }), gold = (que, title, line) => ({ que, mio: true, title, line, luego: '', who: null });
  if (v.paused) {
    const list = faltan(v), one = v.stopped ? PAUSES.teacher : v.room.alone && list.length ? { title: `Esperamos a ${listText(list.map((p) => p.name))}`, line: 'El reloj está parado' } : PAUSES.wait;
    return blue(one.title, one.line, { who: null });
  }
  if (s.phase === 'look') {
    if (v.drawing) return gold('dibuja', '¡Te toca dibujar!', s.all ? 'Todos a la vez: gana quien acierte antes' : v.teams ? 'Tu equipo lo tiene que adivinar' : v.duo ? `Lo tiene que adivinar ${name(1 - v.me)}` : 'Los demás lo tienen que adivinar');
    if (s.all) return blue('¡Todos a la vez!', `Dibujan ${s.drawers.length > 2 ? 'de todos los equipos' : listText(s.drawers.map(name))}.${!you ? ` ${mirando(v)}` : s.drawers.some((seat) => P[seat].k === v.mine) ? ' ¡Prepárate para adivinar!' : ''}`, { que: 'todos', who: null });
    if (!you) return blue(`Ahora dibuja ${name(first)}`, mirando(v));
    if (!v.teams || s.turn === v.mine) return blue(`Ahora dibuja ${name(first)}`, you.pencil ? '¡Prepárate para adivinar!' : 'Tu profe te ha quitado el lápiz por ahora. Puedes adivinar.');
    return blue(`Le toca a ${name(first)}`, s.run?.team === s.turn ? `${T[s.turn].name} siguen: la han acertado` : `Juegan ${T[s.turn].name}`, { luego: puntaDe(v) });
  }
  if (s.phase === 'draw') {
    if (v.drawing) return gold('dibuja', '¡Dibuja!', v.duo ? `Adivina ${name(1 - v.me)}.${s.hits[0] + s.hits[1] ? ` ¡Lleváis ${s.hits[0] + s.hits[1]}!` : ''}` : v.teams ? `${v.mates.length > 1 ? 'Adivinan' : 'Adivina'} ${quienes(v, v.me, 'tu equipo')}` : 'Adivinan los demás');
    if (!you) return s.all ? blue('¡Todos a la vez!', mirando(v), { que: 'todos', who: null }) : blue(`Dibuja ${name(first)}`, mirando(v));
    if (you.got) return blue('¡La tienes!', 'Ahora, sin dar pistas a nadie');
    if (you.knows) return blue(`Ahora dibuja ${name(d)}`, 'Tú ya sabes la palabra: sin dar pistas');
    const mine = v.guess === 'play' || (v.aloud && (!v.teams || s.drawers.some((seat) => P[seat].k === v.mine)));
    if (mine && s.all) return gold('todos', '¡Todos a la vez!', `Adivina el de ${name(d)}, ¡antes que ${v.alive.length > 2 ? 'nadie' : T.find((t) => !t.out && t.i !== v.mine)?.name ?? 'nadie'}!`);
    if (mine) return gold('adivina', '¡Te toca adivinar!', v.aloud ? `Dibuja ${name(d)}. Dilo en voz alta` : v.teams ? `Dibuja ${name(d)}, de tu equipo` : `Dibuja ${name(d)}`);
    if (s.all) return blue('¡Todos a la vez!', 'Este lo juegan los demás equipos', { que: 'todos', who: null });
    const { k } = P[first];
    return blue(`Le toca a ${name(first)}`, `Lo ${T[k].seats.filter((i) => i !== first && !s.gone[i]).length > 1 ? 'adivinan' : 'adivina'} ${quienes(v, first, T[k].name)}${T[k].seats.length < 4 ? `, de ${T[k].name}` : ''}`, { luego: puntaDe(v) });
  }
  if (s.phase === 'roll') {
    const by = s.got[0], team = T[s.turn];
    if (s.turn === v.mine) return gold('dibuja', '¡Sigue tu equipo!', 'Tirad el dado para avanzar');
    return blue(s.all ? `Les toca a ${team.name}` : `Siguen ${team.name}`, by === undefined ? 'Han acertado' : s.all ? `${name(by)} lo ha dicho antes` : `${name(by)} la ha adivinado`, { luego: puntaDe({ ...v, s: { ...s, all: false } }), who: P[by] ?? P[team.seats[0]] });
  }
  if (s.phase === 'show') {
    if (!v.teams) return s.left ? blue('Vamos a por otra', v.duo ? 'Ahora os cambiáis el lápiz' : s.left === 1 ? 'Queda un dibujo' : `Quedan ${s.left} dibujos`, { who: null }) : blue('¡Hasta aquí!', 'Era el último dibujo', { who: null });
    if (s.bell || s.tie) return blue('Vamos a por otra', 'Es la última vuelta', { who: null });
    const next = v.after(s.turn);
    return next === v.mine ? gold('dibuja', 'Ahora, tu equipo', '¡Preparaos: os toca!') : blue(`Ahora, ${T[next].name}`, v.mine === null ? mirando(v) : 'Les toca dibujar', { who: P[T[next].seats[0]], luego: puntaDe({ ...v, s: { ...s, all: false, turn: next } }) });
  }
  return blue('¡Se acabó la partida!', 'Vamos a ver los dibujos', { who: null });
}

/* ═════════ cuál era ═════════ */

export function cartelDe(v) {
  const { s, name, P, T, me } = v;
  if (!s.word || !['roll', 'show', 'end'].includes(s.phase)) return null;
  const right = v.right ?? (s.phase === 'roll' || s.got.length > 0), by = s.got[0], also = s.word.es ? `En español: ${s.word.es.join(', ')}` : '';
  if (!right) return { kind: 'tiempo', title: '¡Tiempo! Era', word: s.word.w, line: '', who: null, also };
  if (by === undefined) return { kind: 'bien', title: '¡Sí! Era', word: s.word.w, line: s.turn === null ? '' : s.turn === v.mine ? '¡La habéis adivinado!' : `La han adivinado ${T[s.turn].name}`, who: null, also };
  const mine = s.got.includes(me), line = s.mode === 'all' ? (s.got.length === 1 ? `${mine ? '¡Solo la has adivinado tú!' : `La ha adivinado ${name(by)}`}` : s.got.length < 4 ? `La habéis adivinado ${s.got.length}` : `¡La habéis adivinado ${s.got.length}!`)
    : mine ? '¡La has adivinado tú!' : s.all ? `${name(by)}, de ${T[P[by].k].name}, lo ha dicho antes` : `La ha adivinado ${name(by)}`;
  return { kind: 'bien', title: '¡Sí! Era', word: s.word.w, line, who: s.got.length === 1 || v.teams ? P[mine ? me : by] : null, also };
}

/* ═════════ lo que pasa ═════════ */

/** Lo que ya se ve en su sitio (el turno, la lámina, el cartel) no se repite. */
export function sucesoDe(e, v) {
  const { name, T } = v, team = (k) => T[k]?.name ?? 'Un equipo';
  switch (e.t) {
    case 'pencil': return e.from === v.me && v.you?.pencil === false ? '' : e.to === null || e.to === undefined ? '' : e.to === v.me ? '¡Sigue tú el dibujo! Es la misma palabra.' : `Ahora dibuja ${name(e.to)}.`;
    case 'wait': return `Esperamos un turno a ${team(e.team)}.`;
    case 'move': return `${e.seat === v.me ? 'Pasas' : `${name(e.seat)} pasa`} a ${team(e.team)}: así ${v.mine === e.team ? 'sois' : 'son'} más.`;
    case 'join': return `${team(e.team)} y ${team(e.to)} se juntan.`;
    case 'merge': return 'Ahora sois un solo equipo: ¡todos juntos al marco!';
    case 'bell': return '¡Última vuelta!';
    case 'tie': return '¡Empate! La última, todos a la vez.';
    case 'left': return e.seat === v.me ? '' : `${name(e.seat)} se ha ido.`;
    case 'rest': return e.seat === v.me ? '' : `${name(e.seat)} descansa un rato.`;
    case 'back': return e.seat === v.me ? '' : `¡${name(e.seat)} ha vuelto!`;
    case 'undo': return e.seat === v.me ? 'Deshecho: no la tenían.' : '';
    case 'skip': return e.seat === v.me ? '' : `Pasamos a otra. Era ${e.word}.`;
    default: return '';
  }
}

/* ═════════ quien no ve la pantalla ═════════ */

/** Lo que pasa a la vez se dice junto, y cada frase una sola vez. */
export function createVoice(host) {
  const box = h('p.sr-only', { aria: { live: 'polite', atomic: 'true' }, dataset: { voz: '' } });
  host.append(box);
  let timer = 0, due = [], last = '';
  return {
    say(...texts) {
      const fresh = texts.flat().filter((text) => text && !due.includes(text));
      if (!fresh.length) return;
      due.push(...fresh);
      timer ||= setTimeout(() => { const text = [...new Set(due.join(' ').match(/[^.!?]+[.!?…]*/g).map((x) => x.trim()))].join(' '); timer = 0; due = []; if (text === last) box.textContent = ''; last = text; box.textContent = text; }, 80);
    },
    stop() { clearTimeout(timer); timer = 0; due = []; box.remove(); },
  };
}

/* ═════════ el aviso corto ═════════ */

const AVISO_MS = 3600;
export function createAviso() {
  const el = h('p.dib-aviso', { hidden: true }), list = [];
  let timer = 0;
  /** De uno en uno. Los que esperan van deprisa, y no más de tres. */
  function next() { const one = list.shift(); el.hidden = !one; if (!one) { timer = 0; return; } el.textContent = one.text; timer = setTimeout(next, list.length ? Math.min(one.ms, 1800) : one.ms); }
  return {
    el,
    show(text, ms = AVISO_MS) { if (!text || el.textContent === text && !el.hidden || list.some((x) => x.text === text)) return; list.push({ text, ms }); if (list.length > 3) list.shift(); if (!timer) next(); },
    hide() { clearTimeout(timer); timer = 0; list.length = 0; el.hidden = true; },
  };
}

/* ═════════ ventanas ═════════ */

/**
 * «Avisar». `sheets`: los dibujos que se ven ahora y no son míos, [{ id, name }]; con más de uno se pregunta cuál. `letters`: aún se está dibujando, y vale el «¡Sin letras!».
 * Al cerrarse, el foco vuelve al cuadro de escribir (Modal).
 */
export function abrirAvisar({ sheets, letters, onLetters, onTell, onClose }) {
  const close = (fn) => (...args) => { m.close(); fn(...args); };
  function ask(sheet) {
    const el = avisarEl({ onLetters: close(onLetters), onTell: close(() => onTell(sheet.id)) });
    if (!letters) { const [first] = el.querySelectorAll('.dib-avisar__o > *'); first.hidden = true; first.parentElement.classList.add('es-una'); }
    return el;
  }
  const which = () => h('div.dib-avisar', h('p', '¿Qué dibujo?'), h('div.dib-avisar__cual', sheets.map((x) => Button({ label: x.name, size: 'lg', variant: 'secondary', sound: null, onClick: () => { m.setContent(ask(x)); m.body.querySelector('button:not([hidden])')?.focus(); } }))));
  const m = openModal({ title: '¿Qué pasa?', size: 'md', sound: false, content: sheets.length > 1 ? which() : ask(sheets[0]), onClose });
  return m;
}

/** «?»: cómo se juega, en tres dibujos, y lo que se puede cambiar a mitad de partida. */
export function abrirAyuda({ v, sound, onSound, tiles, onTiles, draws, onDraws, onClose }) {
  const flip = (label, note, checked, change) => h('div.dib-ajuste', h('span', h('b', label), note ? h('small', note) : null), Switch({ checked, ariaLabel: label, sound: false, onChange: change }));
  const m = openModal({
    title: 'Cómo se juega', size: 'lg', class: 'es-ayuda-dibuja', sound: false, onClose, content: [
      asiEl({ mode: v.s.mode, voice: v.aloud }),
      flip('Sonidos', 'Solo en este ordenador', sound, onSound),
      onTiles ? flip('Contestar con fichas de letras', '', tiles, onTiles) : null, onDraws ? flip('Prefiero adivinar', 'No te tocará dibujar. Solo lo ves tú.', !draws, (on) => onDraws(!on)) : null,
    ].filter(Boolean), actions: [Button({ label: '¡A jugar!', size: 'lg', sound: null, attrs: { 'data-autofocus': '' }, onClick: () => m.close() })],
  });
  return m;
}

/** Los gestos: dibujando, solo ánimos. Debajo, de quién no se quieren ver. */
export function gestosEl({ calm, people, muted, onSend, onMute }) {
  const emotes = calm ? CALM_EMOTES : EMOTES;
  return h('div.dib-gestos', { role: 'dialog', aria: { label: calm ? 'Dar ánimos' : 'Gestos y frases' }, tabindex: '-1' },
    h('div.dib-gestos__e', emotes.map((id) => h('button', { type: 'button', aria: { label: id }, 'on:click': () => onSend('emote', id) }, h('span.emoji', id)))),
    calm ? null : h('div.dib-gestos__f', QUICK_PHRASES.map((text) => h('button', { type: 'button', 'on:click': () => onSend('phrase', text) }, text))),
    people.length ? h('div.dib-gestos__q', h('small', 'No ver los gestos de…'), h('span', people.map((p) => { const b = h('button', { type: 'button', aria: { pressed: String(muted.has(p.id)), label: `No ver los gestos de ${p.name}` }, 'on:click': () => { const on = !muted.has(p.id); onMute(p, on); b.setAttribute('aria-pressed', String(on)); } }, caraEl(p), h('b', p.name)); return b; }))) : null);
}
/** Lo que manda otra persona: su cara y el gesto, arriba, en el hueco de la cabecera. */
export const globoEl = (p, text, kind) => h('span.dib-globo', { class: kind === 'phrase' ? 'es-frase' : '', role: 'img', aria: { label: `${p.name}: ${text}` } }, caraEl(p), kind === 'phrase' ? h('b', text) : h('span.emoji', text));

/** Las materias de las palabras de clase, como en content/dibuja/clase.json: de ahí a la pantalla solo llega su `id`. */
export const MATERIAS = Object.freeze({
  naturales: ['Ciencias Naturales', 'Animales, plantas, la materia y las máquinas'],
  cuerpo: ['El cuerpo humano', 'Es del cuerpo o de la salud'],
  sociales: ['Ciencias Sociales', 'Sitios, historia y cómo vivimos'],
  geografia: ['Geografía', 'Se ve en un mapa o en un paisaje'],
  geometria: ['Geometría y medida', 'Formas, medidas y gráficos'],
  musica: ['Música', 'Suena o tiene que ver con la música'],
  oficios: ['Oficios', 'Es una persona que trabaja'],
  deporte: ['Educación Física', 'Tiene que ver con el deporte'],
  frases: ['Frases hechas', 'Se dice, pero no quiere decir eso'],
  lista: ['De tu profe', 'Es de la lista de tu clase'],
});

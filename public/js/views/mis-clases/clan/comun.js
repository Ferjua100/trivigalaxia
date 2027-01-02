// TriviGalaxia — MIS CLASES · PROFE · el clan: lo que comparten sus pantallas (docs/CLAN.md §14).
//
//   env    { ctx, id, S, url, call(método, ruta, cuerpo), reload(), go(vista), changed(chat) }      lo monta ../profe-clan.js
import { h } from '/js/core/dom.js';
import { icon } from '/js/art/index.js';
import { emoteStill } from '/js/art/emotes/index.js';
import { findEmote } from '/shared/emotes.js';
import { NAMES } from '/shared/clan.js';
import { StudentAvatar, dayLong, dayOf, dayText, nameOf } from '../profe-comun.js';

const HOUR = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', hour: 'numeric', minute: '2-digit' });
export const hourOf = (ms) => HOUR.format(new Date(ms));
export const when = (ms) => { const day = dayText(dayOf(ms)); return `${day[0].toUpperCase()}${day.slice(1)}, ${hourOf(ms)}`; };
/** «Hoy, miércoles 13 de enero» */
export function dayTitle(day) { const near = dayText(day); return ['hoy', 'ayer'].includes(near) ? `${near[0].toUpperCase()}${near.slice(1)}, ${dayLong(day)}` : dayLong(day); }

/** Quién es: el «nombre en clase» si lo tiene puesto. `by`: lo que trae el mensaje, para quien ya no está en la clase. */
export function person(S, userId, by = null) {
  const member = S.members.find((m) => m.userId === userId);
  return member ?? { userId, username: by?.username ?? 'Alguien', alias: null, avatar: by?.avatar ?? 'lumi', gone: true };
}
export const nameFor = (S, userId, by) => nameOf(person(S, userId, by));
export const face = (S, userId, by) => { const { avatar } = person(S, userId, by), el = StudentAvatar({ avatar }); el.setAttribute('aria-hidden', 'true'); return el; };
export const Hint = (...content) => h('p.clp-sub', content);
export const Warn = (...content) => h('p.clp-linea', { role: 'status' }, icon('info', { size: 20 }), h('span', content));

/** Por qué no se envió, en sencillo. */
const WHY = { help: 'puede que pida ayuda', rude: 'palabrota', hurtful: 'puede hacer daño', comfort: 'repite un insulto', threat: 'amenaza', unsafe: 'cita, foto, secreto u otra cosa peligrosa', personal: 'enlaces o datos personales', gossip: 'habla de alguien de la clase' };
export const whyStopped = (m) => `No se envió: ${WHY[m.reason] ?? 'lo paró el filtro'}`;

const MISSIONS = { triatlon: 'Triatlón de juegos', galaxia: 'La vuelta a la galaxia', repaso: 'Repaso en equipo', cabeza: 'Cabeza y cartas' };
function systemText(body) {
  if (body.id === 'mission') return `Misión conseguida: ${MISSIONS[body.mission] ?? 'una más'}`;
  if (body.id === 'named') return `El clan se llama ${NAMES.find((n) => n.id === body.name)?.name ?? body.name}`;
  return body.id === 'level' ? `El clan ha subido al nivel ${body.level}` : 'Aviso del juego';
}
/** Lo que dice un mensaje, como nodo o texto. */
export function said(m) {
  if (m.kind === 'emote') { const name = findEmote(m.body)?.name ?? 'Emote'; return h('span.clp-emote', emoteStill(m.body, { size: 52 }), h('span', name)); }
  if (m.kind === 'game') return `Busca gente para jugar: ${m.body?.name ?? 'una partida'}`;
  if (m.kind === 'system') return systemText(m.body);
  if (m.kind === 'help') return 'Ha pulsado «Quiero hablar con mi profe».';
  return m.text;
}

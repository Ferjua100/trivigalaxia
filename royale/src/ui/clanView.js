// Clanes (pantallas): piezas PURAS que usan src/ui/screens/clan.js y la pestaña Clanes del profe. Sin DOM ni Firebase:
// textos de las líneas de sistema, cómo se ve cada mensaje, qué deja escribir el chat (modo del profe / silencio),
// avisos del botón Clan del Inicio, progreso de una petición de cartas y textos de confirmación.
import { ROLE_LABEL, CLAN_TYPE_LABEL, clanConfig, requestState, formatWait } from '../net/clanLogic.js';

/** ¿Se pueden usar los clanes? → 'noconfig' (el profe no ha activado Online) | 'noclass' (no ha entrado en su clase) | 'ok'. */
export function clanAccess({ configured, save }) {
  if (!configured) return 'noconfig';
  const o = save?.online || {};
  if (!o.classCode || !o.nick) return 'noclass';
  return 'ok';
}

const q = (s) => String(s || '¿?');
/** Texto de una línea de sistema del chat (se pintan desde códigos, nunca desde texto libre). */
export function systemLineText(m) {
  const a = q(m?.a); const b = q(m?.b); const rol = ROLE_LABEL[m?.ro] || 'otro rango';
  switch (m?.sc) {
    case 'created': return `${a} ha creado el clan.`;
    case 'join': return `${a} se ha unido al clan.`;
    case 'accepted': return `${a} ha aceptado a ${b}.`;
    case 'invited_join': return `${b} ha entrado por invitación.`;
    case 'leave': return `${b || a} ha salido del clan.`;
    case 'kick': return `${a} ha expulsado a ${b}.`;
    case 'promote': return `${a} ha ascendido a ${b} a ${rol}.`;
    case 'demote': return `${a} ha cambiado a ${b} a ${rol}.`;
    // (la misma línea vale cuando el líder sale y cuando pasa el liderazgo: solo se dice quién manda ahora)
    case 'leader': return `${b} es el nuevo líder.`;
    case 'takeover': return `${a} es el nuevo líder (el líder llevaba 3 semanas sin jugar).`;
    case 'settings': return `${a} ha cambiado los ajustes del clan.`;
    case 'teacher_kick': return `Tu profe ha sacado a ${b} del clan.`;
    default: return 'Algo ha cambiado en el clan.';
  }
}

/** Texto visible de un mensaje de alumno (txt, frase rápida o emote). */
export function messageText(m, content) {
  if (!m) return '';
  if (m.k === 'txt') return String(m.t || '');
  if (m.k === 'q') return (content?.clans?.chat?.quickPhrases || []).find((x) => x.id === m.q)?.text || '¡Hola!';
  if (m.k === 'e') { const d = content?.cosmeticsById?.[m.e]; return d ? (d.text || d.name || d.emoji || 'Emote') : 'Emote'; }
  if (m.k === 'sys') return systemLineText(m);
  if (m.k === 'req') return `${q(m.n)} pide una carta.`;
  return '';
}

/**
 * Nombre que se ve en un mensaje: «Tú», o el apodo ACTUAL del miembro (ficha del clan); si ya no está, el del mensaje
 * (las reglas exigen que coincida con su ficha al escribir). Nunca el de otro compañero.
 */
export function senderName(m, members = {}, myUid = null) {
  if (myUid && m?.u === myUid) return 'Tú';
  return String(members?.[m?.u]?.nick || m?.n || '¿?');
}

/** Aviso cuando otro (un líder o el profe) me saca del clan (al salir yo no hay aviso). */
/** El clan ha desaparecido (lo eliminó su líder desde Info o lo borró el profe). */
export const goneText = (name) => `El clan «${name || ''}» se ha eliminado (lo ha hecho el líder o tu profe). Puedes unirte a otro o crear el tuyo.`;
export const removedText = (name) => `Te han sacado del clan «${name || ''}». Puedes unirte a otro o crear el tuyo.`;

/** ¿Se puede denunciar este mensaje? (de otro alumno y escrito por él: texto, frase o emote). */
// [web] Solo hay frases y dibujos ya hechos: no hay nada que denunciar, y nadie miraría las denuncias.
export const canReport = () => false;

export const MODE_TEXT = {
  free: 'Libre',
  quick: 'Solo frases rápidas',
  off: 'Desactivado',
};
export const MODE_HELP = {
  free: 'Los alumnos escriben (con filtro), usan frases rápidas y emotes.',
  quick: 'Solo frases rápidas y emotes: nadie puede escribir texto.',
  off: 'Sin mensajes. Pedir y donar cartas sigue funcionando.',
};

/**
 * Qué deja hacer la barra de escribir. → { text, quick, notice }
 *   text: caja de texto; quick: frases rápidas y emotes; notice: aviso amable (o null).
 */
export function composerState({ mode = 'free', muted = false } = {}) {
  if (muted) return { text: false, quick: false, notice: 'Tu profe ha desactivado tu chat por ahora. Puedes seguir pidiendo y donando cartas.' };
  if (mode === 'off') return { text: false, quick: false, notice: 'El chat está desactivado por tu profe. Puedes seguir pidiendo y donando cartas.' };
  if (mode === 'quick') return { text: false, quick: true, notice: null };
  return { text: true, quick: true, notice: null };
}

/** Mensajes sin leer (nunca negativo). */
export const unreadCount = (seq, lastRead) => Math.max(0, (Number(seq) || 0) - (Number(lastRead) || 0));

/**
 * Aviso del botón Clan del Inicio: número = solicitudes por aceptar + invitaciones + copias recibidas sin ver;
 * punto (sin número) si solo hay mensajes nuevos. → { count, dot }
 */
export function clanHomeBadge({ requests = 0, invitations = 0, received = 0, unread = 0, warChests = 0 } = {}) {
  const count = Math.max(0, requests | 0) + Math.max(0, invitations | 0) + Math.max(0, received | 0) + Math.max(0, warChests | 0);
  return { count, dot: !count && unread > 0 };
}

/**
 * Cómo pintar una petición de cartas. → { g, mx, pct, state, label, donors: 'Leo ×2, Ana' }
 * nickOf(uid) da el apodo de un miembro (o null si ya no está).
 */
export function requestProgress(req, now, content, nickOf = () => null) {
  const g = Math.max(0, Number(req?.g) || 0); const mx = Math.max(1, Number(req?.mx) || 1);
  const state = requestState(req, now, content);
  const label = state === 'complete' ? '¡Completada!' : state === 'ended' ? 'Terminada' : state === 'closed' ? 'Cerrada' : `${g}/${mx}`;
  const donors = Object.entries(req?.d || {}).filter(([, n]) => Number(n) > 0)
    .map(([u, n]) => ({ nick: nickOf(u) || 'Un compañero', n: Number(n) }))
    .sort((a, b) => b.n - a.n || a.nick.localeCompare(b.nick, 'es'))
    .map((x) => (x.n > 1 ? `${x.nick} ×${x.n}` : x.nick)).join(', ');
  return { g, mx, pct: Math.min(1, g / mx), state, label, donors };
}

/** Texto de la cuenta atrás para pedir carta (o null si ya se puede). */
export function cooldownText(ms) {
  return ms > 0 ? `Podrás pedir otra carta dentro de ${formatWait(ms)}.` : null;
}

/** Límite de copias por rareza para el selector: «Común: hasta 10 · Especial: hasta 3 · Épica: 1». */
export function requestLimitsText(content) {
  const by = clanConfig(content).requests.byRarity || {};
  const out = [];
  if (by.common) out.push(`Común: hasta ${by.common.max}`);
  if (by.special) out.push(`Especial: hasta ${by.special.max}`);
  if (by.epic) out.push(`Épica: ${by.epic.max}`);
  return out.join(' · ');
}

/** Confirmación al salir del clan (según si soy el líder o el último). members = { uid: { nick, r, jt } }. */
export function leaveConfirmText({ name, isLeader, others, successorNick }) {
  if (!others) return `Eres el último miembro: el clan «${name}» se borrará. No se puede deshacer.`;
  if (isLeader) return `Si sales, ${successorNick || 'otro miembro'} será el nuevo líder. ¿Seguro que quieres salir de «${name}»?`;
  return `¿Seguro que quieres salir de «${name}»?`;
}

/** Línea corta del tipo de clan. */
export const TYPE_HELP = {
  open: 'Cualquiera puede entrar',
  invite: 'Piden entrar y los líderes aceptan',
  closed: 'Solo entran invitados',
};
export const typeLabel = (t) => CLAN_TYPE_LABEL[t] || 'Abierto';

/** Una línea por rol (pestaña Info). */
export const ROLE_HELP = [
  { r: 4, text: 'Líder: lo puede hacer todo y pasar el liderazgo.' },
  { r: 3, text: 'Colíder: cambia los ajustes, asciende a Veterano y expulsa a Miembros y Veteranos.' },
  { r: 2, text: 'Veterano: acepta solicitudes e invita a compañeros.' },
  { r: 1, text: 'Miembro: manda frases, pide y dona cartas.' },
];

/** Hora corta de un mensaje («10:42», o «ayer», o «3 dic.»). */
export function chatTime(at, now = Date.now()) {
  const t = Number(at);
  if (!Number.isFinite(t) || t <= 0) return '';
  const d = new Date(t); const n = new Date(now);
  const sameDay = d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
  if (sameDay) return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const y = new Date(now - 86400000);
  if (d.getFullYear() === y.getFullYear() && d.getMonth() === y.getMonth() && d.getDate() === y.getDate()) return 'ayer';
  const M = ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sept.', 'oct.', 'nov.', 'dic.'];
  return `${d.getDate()} ${M[d.getMonth()]}`;
}

/** Texto del aviso tras recibir copias: «¡Tu clan te ha donado 3 copias de «X»!». items = [{ c, status }]. */
export function receivedToastText(items, content) {
  const ok = (items || []).filter((x) => x.status === 'applied' || x.status === 'dup');   // [web] 'dup': el servidor ya la metió en la partida mientras no estaba
  if (!ok.length) return null;
  const by = new Map();
  for (const x of ok) by.set(x.c, (by.get(x.c) || 0) + 1);
  const parts = [...by].map(([c, n]) => `${n} ${n === 1 ? 'copia' : 'copias'} de «${content?.cardsById?.[c]?.name || 'una carta'}»`);
  return `¡Tu clan te ha donado ${parts.join(' y ')}!`;
}

/** Texto del aviso del donante: «¡Gracias por donar! +5 oro · +1 XP». */
export function donationToastText(reward) {
  const bits = [];
  if (reward?.gold) bits.push(`+${reward.gold} ${reward.gold === 1 ? 'moneda' : 'monedas'}`);
  if (reward?.xp) bits.push(`+${reward.xp} XP`);
  return `¡Gracias por donar!${bits.length ? ` ${bits.join(' · ')}` : ''}`;
}

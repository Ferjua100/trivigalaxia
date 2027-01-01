// Lógica pura de los clanes (design/clans/ARCHITECTURE.md §4 y §6): rangos y permisos, sucesor del líder, semanas y
// días de las donaciones, cartas que se pueden pedir, comprobación de una donación y estado del botón Unirse.
// Sin Firebase ni DOM. Las reglas del servidor (tools/rules/clans.mjs) imponen lo mismo; esto es para la pantalla.
import { DE_CLASE } from '../../../shared/royale/clanes.js';   // [web]
import { WEEK_MS, WEEK_OFFSET_MS, DAY_MS } from './clanConstants.js';
import { cardMaxLevel } from '../cards/cardSystem.js';

export const ROLE = { MEMBER: 1, ELDER: 2, COLEADER: 3, LEADER: 4 };
export const ROLE_LABEL = { 1: 'Miembro', 2: 'Veterano', 3: 'Colíder', 4: 'Líder' };
export const CLAN_TYPES = ['open', 'invite', 'closed'];
export const CLAN_TYPE_LABEL = { open: 'Abierto', invite: 'Solo invitación', closed: 'Cerrado' };
export { DAY_MS };

export const CLAN_DEFAULTS = {
  maxMembers: 50, maxSentRequests: 3, leaderTakeoverDays: 7, heartbeatSec: 60, onlineWindowSec: 150,
  requests: { cooldownHours: 8, openHours: 24, byRarity: { common: { max: 10, perDonor: 4, gold: 5, xp: 1 }, special: { max: 3, perDonor: 1, gold: 40, xp: 4 }, epic: { max: 1, perDonor: 1, gold: 120, xp: 10 } } },
  donations: { perDay: 20, logKeepDays: 14 },
  minTrophyOptions: [0, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 7500, 8000, 8500, 9000, 9500, 10000],
};

export { DE_CLASE };   // [web]

/** Configuración de clanes con valores por defecto (content.clans). */
export function clanConfig(content) {
  const c = content?.clans || {};
  return {
    ...CLAN_DEFAULTS, ...c,
    maxMembers: DE_CLASE.maxMembers, leaderTakeoverDays: DE_CLASE.leaderTakeoverDays,   // [web]
    requests: { ...CLAN_DEFAULTS.requests, ...(c.requests || {}), openHours: DE_CLASE.openHours, byRarity: { ...(c.requests?.byRarity || CLAN_DEFAULTS.requests.byRarity) } },
    donations: { ...CLAN_DEFAULTS.donations, ...(c.donations || {}) },
  };
}

const isRank = (r) => r === 1 || r === 2 || r === 3 || r === 4;

/**
 * Matriz de permisos (§4). action:
 *  'chat' | 'requestCard' | 'donate' | 'leave' — cualquier miembro;
 *  'seeRequests' | 'acceptRequest' | 'invite' — Veterano o más;
 *  'editSettings' — Colíder o más;  'passLeadership' — Líder;
 *  'kick' — Colíder o más y objetivo de rango menor;  'takeLeadership' — Colíder con el líder 7 días sin jugar (opts.leaderInactive).
 */
export function can(action, actor, target = null, opts = {}) {
  if (!isRank(actor)) return false;
  switch (action) {
    case 'chat': case 'requestCard': case 'donate': case 'leave': return true;
    case 'seeRequests': case 'acceptRequest': case 'invite': return actor >= ROLE.ELDER;
    case 'editSettings': return actor >= ROLE.COLEADER;
    case 'passLeadership': return actor === ROLE.LEADER && isRank(target) && target !== ROLE.LEADER;
    case 'kick': return actor >= ROLE.COLEADER && isRank(target) && target < actor;
    case 'takeLeadership': return actor === ROLE.COLEADER && !!opts.leaderInactive;
    default: return false;
  }
}

/** ¿Puede actor cambiar el rango del objetivo de `from` a `to`? (ascender / bajar, sin tocar al líder). */
export function canSetRank(actor, from, to) {
  if (!isRank(actor) || !isRank(from) || !isRank(to) || from === to) return false;
  if (to === ROLE.LEADER) return false;   // el liderazgo se pasa con passLeadership
  return actor >= ROLE.COLEADER && from < actor && to < actor;
}

/** Acciones que la pantalla ofrece al tocar a un miembro (solo las permitidas, con su texto en español). */
export function memberActions(actor, target, { leaderInactive = false, self = false } = {}) {
  const out = [];
  if (self) return out;
  if (target < ROLE.ELDER && canSetRank(actor, target, ROLE.ELDER)) out.push({ action: 'setRank', rank: ROLE.ELDER, label: 'Ascender a Veterano' });
  if (target < ROLE.COLEADER && canSetRank(actor, target, ROLE.COLEADER)) out.push({ action: 'setRank', rank: ROLE.COLEADER, label: 'Hacer Colíder' });
  if (target === ROLE.COLEADER && canSetRank(actor, target, ROLE.ELDER)) out.push({ action: 'setRank', rank: ROLE.ELDER, label: 'Bajar a Veterano' });
  if (target > ROLE.MEMBER && canSetRank(actor, target, ROLE.MEMBER)) out.push({ action: 'setRank', rank: ROLE.MEMBER, label: 'Bajar a Miembro' });
  if (can('passLeadership', actor, target)) out.push({ action: 'passLeadership', label: 'Pasar el liderazgo' });
  if (can('kick', actor, target)) out.push({ action: 'kick', label: 'Expulsar' });
  if (target === ROLE.LEADER && can('takeLeadership', actor, target, { leaderInactive })) out.push({ action: 'takeLeadership', label: 'Ser líder (el líder lleva 3 semanas sin jugar)' });
  return out;
}

/** Sucesor del líder que se va: rango más alto, luego el que entró antes, luego el uid menor (determinista). */
export function pickSuccessor(members, leavingUid) {
  const list = Object.entries(members || {}).filter(([uid, m]) => uid !== leavingUid && m && isRank(m.r));
  if (!list.length) return null;
  list.sort(([ua, a], [ub, b]) => (b.r - a.r) || ((Number(a.jt) || 0) - (Number(b.jt) || 0)) || (ua < ub ? -1 : ua > ub ? 1 : 0));
  return list[0][0];
}

/** Semana de las donaciones (empieza el lunes 00:00 UTC). */
export const weekOf = (t) => Math.floor((Number(t) - WEEK_OFFSET_MS) / WEEK_MS);
/** Día UTC. */
export const dayOf = (t) => Math.floor(Number(t) / DAY_MS);

/** Donaciones de esta semana de un miembro (0 si su contador es de otra semana). */
export const weeklyDonations = (m, now) => (m && m.wk === weekOf(now) ? Number(m.dw) || 0 : 0);
/** Donaciones de hoy de un miembro. */
export const dailyDonations = (m, now) => (m && m.dd === dayOf(now) ? Number(m.dn) || 0 : 0);

/** { max, perDonor, gold, xp } de una rareza que se puede pedir, o null (legendaria/mítica no). */
export function requestSpec(rarity, content) {
  const s = clanConfig(content).requests.byRarity?.[rarity];
  return s ? { max: s.max, perDonor: s.perDonor, gold: s.gold || 0, xp: s.xp || 0 } : null;
}

const RARITY_ORDER = ['common', 'special', 'epic', 'legendary', 'mythic'];

/** Cartas propias que se pueden pedir: rareza pedible y sin estar al nivel máximo. Ordenadas por rareza y nombre. */
export function requestableCards(save, content) {
  const max = cardMaxLevel(content);
  return (content?.cards || []).filter((c) => !c.token && save?.cards?.[c.id] && requestSpec(c.rarity, content) && (save.cards[c.id].level || 1) < max)
    .map((c) => ({ id: c.id, name: c.name, rarity: c.rarity, level: save.cards[c.id].level || 1, shards: save.cards[c.id].shards || 0, ...requestSpec(c.rarity, content) }))
    .sort((a, b) => RARITY_ORDER.indexOf(a.rarity) - RARITY_ORDER.indexOf(b.rarity) || String(a.name).localeCompare(String(b.name), 'es'));
}

/** Milisegundos que faltan para poder pedir otra carta (el valor del servidor manda; el local es una copia). */
export function requestCooldownLeft({ lastLocal = 0, lastServer = 0, now, content }) {
  const last = Math.max(Number(lastLocal) || 0, Number(lastServer) || 0);
  if (!last) return 0;
  return Math.max(0, last + clanConfig(content).requests.cooldownHours * 3600 * 1000 - now);
}

/** «3 h 20 min» / «5 min» / «menos de 1 min». */
export function formatWait(ms) {
  const min = Math.ceil(Math.max(0, ms) / 60000);
  if (min <= 0) return 'menos de 1 min';
  const h = Math.floor(min / 60); const m = min % 60;
  return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
}

/** Estado de una petición: 'open' | 'complete' | 'ended' | 'closed'. */
export function requestState(req, now, content) {
  if (!req) return 'ended';
  if (req.st === 'closed') return 'closed';
  if ((Number(req.g) || 0) >= (Number(req.mx) || 0)) return 'complete';
  if (!(Number(req.at) > now - clanConfig(content).requests.openHours * 3600 * 1000)) return 'ended';
  return 'open';
}

export const DONATION_REASONS = {
  own: 'Es tu petición',
  ended: 'Petición terminada',
  complete: '¡Petición completada!',
  unknownCard: 'Carta desconocida (actualiza el juego)',
  noSpare: 'No tienes copias de sobra',
  perDonor: 'Ya has donado lo máximo a esta petición',
  perDay: 'Has llegado al límite de donaciones de hoy',
  pending: 'Espera, se está enviando tu donación',
};

/**
 * ¿Puedo donar a esta petición? → { ok, reason } (reason en español, para el botón desactivado).
 * me = { uid, member } (member = mi registro clanMembers, con dn/dd). now = hora del servidor.
 */
export function donationCheck(save, req, me, content, now) {
  if (!req) return { ok: false, reason: DONATION_REASONS.ended };
  if (req.uid === me?.uid) return { ok: false, reason: DONATION_REASONS.own };
  const st = requestState(req, now, content);
  if (st === 'complete') return { ok: false, reason: DONATION_REASONS.complete };
  if (st !== 'open') return { ok: false, reason: DONATION_REASONS.ended };
  const def = content?.cardsById?.[req.c];
  if (!def) return { ok: false, reason: DONATION_REASONS.unknownCard };
  const spec = requestSpec(def.rarity, content);
  if (!spec || def.rarity !== req.y) return { ok: false, reason: DONATION_REASONS.unknownCard };
  if (save?.clan?.pendingDonation) return { ok: false, reason: DONATION_REASONS.pending };
  const mine = save?.cards?.[req.c];
  if (!mine || !((Number(mine.shards) || 0) >= 1)) return { ok: false, reason: DONATION_REASONS.noSpare };
  if ((Number(req.d?.[me.uid]) || 0) >= spec.perDonor) return { ok: false, reason: DONATION_REASONS.perDonor };
  if (dailyDonations(me.member, now) >= clanConfig(content).donations.perDay) return { ok: false, reason: DONATION_REASONS.perDay };
  return { ok: true, reason: null };
}

/** ¿En línea? (último latido hace menos de onlineWindowSec). */
export const isOnline = (m, now, content) => Number(m?.at) > now - clanConfig(content).onlineWindowSec * 1000;

/** «En línea» / «Hace 5 min» / «Hace 2 h» / «Ayer» / «Hace 5 días». */
export function lastSeenLabel(at, now, content = null) {
  if (Number(at) > now - clanConfig(content).onlineWindowSec * 1000) return 'En línea';
  const d = Math.max(0, now - (Number(at) || 0));
  const min = Math.floor(d / 60000);
  if (min < 60) return `Hace ${Math.max(1, min)} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `Hace ${h} h`;
  const days = Math.floor(h / 24);
  return days === 1 ? 'Ayer' : `Hace ${days} días`;
}

/** Totales de un clan a partir de sus miembros. */
export function clanTotals(members) {
  const list = Object.values(members || {});
  return { members: list.length, trophies: list.reduce((s, m) => s + (Number(m?.tr) || 0), 0) };
}

/** Miembros ordenados por rango y trofeos (para la lista). */
export function sortMembers(members) {
  return Object.entries(members || {}).map(([uid, m]) => ({ uid, ...m }))
    .sort((a, b) => (b.r - a.r) || ((Number(b.tr) || 0) - (Number(a.tr) || 0)) || String(a.nick).localeCompare(String(b.nick), 'es'));
}

/**
 * Botón de un clan en la lista → { state, label, enabled }.
 * state: 'mine' | 'inClan' | 'full' | 'trophies' | 'join' | 'request' | 'sent' | 'closed'.
 * me = { clanId, trophies, sentRequests: [cid...] }.
 */
export function joinButtonState(cid, meta, stats, me, content) {
  const cfg = clanConfig(content);
  const n = Number(stats?.n) || 0;
  if (me?.clanId === cid) return { state: 'mine', label: 'Tu clan', enabled: false };
  if (me?.clanId) return { state: 'inClan', label: 'Ya estás en un clan', enabled: false };
  if (meta?.type === 'closed') return { state: 'closed', label: 'Solo con invitación', enabled: false };
  if (n >= cfg.maxMembers) return { state: 'full', label: 'Lleno', enabled: false };
  const missing = (Number(meta?.minTr) || 0) - (Number(me?.trophies) || 0);
  if (missing > 0) return { state: 'trophies', label: `Te faltan 🏆 ${missing}`, enabled: false };
  if (meta?.type === 'open') return { state: 'join', label: 'Unirse', enabled: true };
  if ((me?.sentRequests || []).includes(cid)) return { state: 'sent', label: 'Solicitud enviada', enabled: false };
  if ((me?.sentRequests || []).length >= cfg.maxSentRequests) return { state: 'request', label: `Máximo ${cfg.maxSentRequests} solicitudes`, enabled: false };
  return { state: 'request', label: 'Solicitar', enabled: true };
}

/** Aviso si los ajustes (excepto nombre/descripción, que filtra chatFilter) no valen, o null. */
export function clanSettingsProblem({ badge, type, minTr } = {}, content = null) {
  const badges = (content?.clans?.badges || []).map((b) => b.id);
  if (!/^b(0[1-9]|1[0-2])$/.test(String(badge)) || (badges.length && !badges.includes(badge))) return 'Elige un escudo.';
  if (!CLAN_TYPES.includes(type)) return 'Elige el tipo de clan.';
  if (!Number.isInteger(minTr) || minTr < 0 || minTr > 10000) return 'Trofeos mínimos no válidos.';
  return null;
}

/**
 * Límite de mensajes del chat en el cliente (§7.3): 1 cada minIntervalSec y como mucho perMinute por minuto.
 * sent = horas (ms) de los últimos envíos. → { ok, waitMs }.
 */
export function chatRateCheck(sent, now, content = null) {
  const ch = content?.clans?.chat || {};
  const gap = (ch.minIntervalSec ?? 3) * 1000; const perMin = ch.perMinute ?? 15;
  const recent = (sent || []).filter((t) => t > now - 60000).sort((a, b) => a - b);
  const last = recent[recent.length - 1];
  let wait = last != null ? Math.max(0, last + gap - now) : 0;
  if (recent.length >= perMin) wait = Math.max(wait, recent[recent.length - perMin] + 60000 - now);
  return { ok: wait <= 0, waitMs: wait };
}

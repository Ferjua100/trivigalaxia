// Títulos: texto + cinta CSS por rareza (data.ribbon) + insignia emoji. Sin imagen.
import { h } from '../dom.js';

const RIBBON_BY_RARITY = { common: 'ribbon-bronze', special: 'ribbon-silver', epic: 'ribbon-amethyst', legendary: 'ribbon-gold', mythic: 'ribbon-mythic' };
const BADGE_BY_RARITY = { common: '🎖️', special: '🏅', epic: '💜', legendary: '🏆', mythic: '🌟' };

export function titleText(def) { return def?.data?.text || def?.name || ''; }

/** Cinta del título. opts: { size: 's'|'m', className } — null si no hay título. */
export function renderTitleRibbon(def, { size = 'm', className = '' } = {}) {
  const text = titleText(def);
  if (!text) return null;
  const rarity = def.rarity || 'common';
  const rb = def.data?.ribbon || {};
  const style = rb.style || RIBBON_BY_RARITY[rarity] || 'ribbon-bronze';
  const cols = Array.isArray(rb.colors) && rb.colors.length >= 2 ? rb.colors : null;
  return h(`div.title-ribbon.tr-${size}.${style}.r-${rarity}`, {
    class: [rb.shine || rarity === 'mythic' ? 'shine' : '', className].filter(Boolean).join(' '),
    style: cols ? { '--tr-a': cols[0], '--tr-b': cols[1] } : null,
    title: def.name || text, dataset: { title: def.id || '' },
  }, h('span.tr-badge', { 'aria-hidden': 'true' }, def.data?.badge || BADGE_BY_RARITY[rarity] || '🎖️'), h('span.tr-text', {}, text));
}

function hash(str) { let x = 2166136261; for (const c of String(str)) { x ^= c.charCodeAt(0); x = Math.imul(x, 16777619); } return x >>> 0; }

/**
 * ¿Podría un jugador con estos trofeos llevar este cosmético? (para los rivales IA de la Subida de trofeos).
 * Fuera: eventos; todo lo del Competitivo (es otro modo, y un rival IA no debe parecer un veterano del Competitivo);
 * arenas por encima de sus trofeos; hitos del Camino no alcanzados; logros de trofeos / arenas / Competitivo que no podría tener.
 */
export function opponentMayWear(content, def, trophies = 0) {
  if (!def) return false;
  const u = def.unlock || {};
  const t = Math.max(0, Number(trophies) || 0);
  if (u.type === 'event' || u.type === 'eventChallenge' || u.type === 'competitive' || def.source === 'competitive') return false;
  // 3.2: lo de los Caminos Online solo se gana contra compañeros: un rival IA nunca lo lleva.
  if (u.type === 'onlineRoad' || u.type === 'onlineTdRoad' || u.type === 'duoRoad') return false;   // (y lo del Camino 2 vs 2)
  // Competitivo Online (Liga Online): solo contra compañeros de clase; un rival IA nunca lleva sus títulos.
  if (u.type === 'onlineLeague' || def.source === 'onlineLeague') return false;
  if (u.type === 'trophyRoad') return t >= (Number(u.value) || Infinity);
  if (u.type === 'arena') {
    const a = content?.arenasById?.[u.value] || (content?.arenas || []).find((x) => x.id === u.value);
    return !!a && t >= (a.trophiesRequired || 0);
  }
  if (u.type === 'achievement') {
    const ach = content?.achievementsById?.[u.value] || (content?.achievements || []).find((x) => x.id === u.value);
    if (!ach) return true;
    const stat = String(ach.stat || '');
    if (stat.startsWith('competitive')) return false;
    if (stat === 'trophies') return t >= (Number(ach.target) || 0);
    if (stat === 'arenas.unlocked') {
      const arenas = [...(content?.arenas || [])].sort((a, b) => (a.trophiesRequired || 0) - (b.trophiesRequired || 0));
      const need = arenas[Math.max(0, (Number(ach.target) || 1) - 1)];
      return !!need && t >= (need.trophiesRequired || 0);
    }
  }
  return true;
}

/**
 * Título para un rival de la IA (Subida de trofeos): uno que un jugador con esos trofeos podría tener
 * (nada de exclusivos por encima de sus trofeos). Determinista por nombre + trofeos.
 */
export function pickOpponentTitle(content, { name = '', trophies = 0 } = {}) {
  const titles = (content?.cosmeticsByType?.title || (content?.cosmetics || []).filter((c) => c.type === 'title'));
  if (!titles.length) return null;
  const rank = { common: 0, special: 1, epic: 2, legendary: 3, mythic: 4 };
  const maxRank = trophies >= 5000 ? 4 : trophies >= 2500 ? 3 : trophies >= 1000 ? 2 : trophies >= 300 ? 1 : 0;
  const pool = titles.filter((t) => {
    if ((rank[t.rarity] ?? 0) > maxRank) return false;
    return opponentMayWear(content, t, trophies);
  });
  if (!pool.length) return null;
  const hsh = hash(`${name}|${Math.floor(trophies / 100)}`);
  if (hsh % 5 === 0) return null;   // algunos rivales no llevan título
  return pool[hsh % pool.length];
}

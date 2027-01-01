// Cosméticos: ficha de vista previa (openCosmeticDetail), filtro puro, textos de candado y probabilidades por cofre.
// La pantalla en sí está en Cartas › Colección (cardsCollection.js); `customize` queda como alias de esa pestaña.
// Exporta también los visuales de cosméticos y la tarjeta de perfil (los usan perfil, tienda, cofres y Camino).
import { h } from '../dom.js';
import { RARITIES, RARITY_COLOR, fmt } from '../../core/util.js';
import { COSMETIC_TYPES, TYPE_LABEL, SOURCE_LABEL, STADIUM_SKIN_SLOT_LABEL, unlockText } from '../../progression/cosmetics.js';
import { cosmeticOdds } from '../../economy/rewards.js';
import { cosmeticPrice } from '../../economy/shop.js';
import { gemText } from '../gemIcon.js';
import {
  TYPE_ICON, sfx, isReduced, cosmeticVisual, renderProfileCard, playVictoryEffect, playCelebration, cosmeticPreview,
  arenaOf, rarityChip, titleRibbon, cosRarityLabel,
} from './cosmeticArt.js';

export { TYPE_ICON, sfx, cosmeticVisual, renderProfileCard, playVictoryEffect, playCelebration };

/** «✔ ¡Ya es tuyo!» + de dónde salió, en una frase natural. */
const OWNED_FROM = { level: 'Lo conseguiste al subir de nivel.', chest: 'Salió en un cofre.', shop: 'Lo compraste en la tienda.', trophyRoad: 'Lo ganaste en el Camino de trofeos.', achievement: 'Lo ganaste con un logro.', arena: 'Lo ganaste al llegar a una arena.', event: 'Lo ganaste en un evento.',
  tdTrophyRoad: 'Lo ganaste en el Camino de Touchdown.', tdChest: 'Salió en un cofre de Touchdown.', tdMission: 'Lo ganaste con una misión de Touchdown.', tdAchievement: 'Lo ganaste con un logro de Touchdown.',
  onlineRoad: 'Lo ganaste en el Camino Online Clásico.', onlineTdRoad: 'Lo ganaste en el Camino Online Touchdown.', onlineLeague: 'Lo ganaste en la Liga Online, contra tus compañeros.', duoRoad: 'Lo ganaste en el Camino 2 vs 2, jugando en equipo.' };

export const SOURCE_ICON = { default: '🌟', chest: '🎁', shop: '💰', trophyRoad: '🏆', achievement: '🏅', event: '🎉', arena: '🏟️', level: '⭐',
  tdTrophyRoad: '🏈', tdChest: '🎁', tdMission: '📋', tdAchievement: '🏅', onlineRoad: '🌐', onlineTdRoad: '🌐', eventChallenge: '🏆', onlineLeague: '🏆', duoRoad: '👫' };

/** Texto corto del candado en la miniatura. */
export function lockShort(def) {
  const u = def?.unlock || {};
  switch (u.type) {
    case 'trophyRoad': return `🏆 ${fmt(Number(u.value) || 0)}`;
    case 'chest': return '🎁 Cofres';
    case 'shop': return '💰 Tienda';
    case 'achievement': return '🏅 Logro';
    case 'event': return '🎉 Evento';
    case 'eventChallenge': return '🏆 Desafío';
    case 'level': return `⭐ Nivel ${u.value}`;
    case 'arena': return '🏟️ Arena';
    case 'tdTrophyRoad': return `🏈 ${fmt(Number(u.value) || 0)}`;
    case 'tdChest': return '🎁 Touchdown';
    case 'tdMission': return '📋 Misión';
    case 'tdAchievement': return '🏅 Logro';
    case 'onlineRoad': return `🌐 ${fmt(Number(u.value) || 0)}`;
    case 'onlineTdRoad': return `🌐🏈 ${fmt(Number(u.value) || 0)}`;
    case 'onlineLeague': return '🏆 Liga Online';
    case 'duoRoad': return `👫 ${fmt(Number(u.value) || 0)}`;
    default: return '🔒';
  }
}

/**
 * Probabilidad (%) de que cada cofre dé AL MENOS UN cosmético de esta rareza → [{ chest, pct }] de mayor a menor.
 * Mismo cálculo para todos los cofres: cada tirada sale con su probabilidad y elige rareza con los pesos del cofre,
 * así que P = 1 − Π(1 − tirada·peso). (Cofre mítico, legendario: 1 − 0,5·0,8 = 60 %; cofre legendario: ≈ 30 %.)
 */
export function chestChancesFor(content, rarity, source = 'chest') {
  const out = [];
  for (const ch of content?.rewards?.chests || []) {
    if (!ch.cosmetics) continue;
    // 3.0: los cofres Touchdown tienen su propia reserva (cosmetics.eligibleSources); los normales, la de rewards.cosmeticPool.
    const sources = ch.cosmetics.eligibleSources || content?.rewards?.cosmeticPool?.eligibleSources || ['chest'];
    if (!sources.includes(source)) continue;
    const o = cosmeticOdds(ch);
    const r = (o.rarities || []).find((x) => x.rarity === rarity);
    if (!r || !o.expected) continue;
    const share = r.pct / 100;
    const none = (o.rolls || []).reduce((p, chance) => p * (1 - Math.max(0, Math.min(1, chance)) * share), 1);
    out.push({ chest: ch, pct: Math.round((1 - none) * 1000) / 10 });
  }
  return out.sort((a, b) => b.pct - a.pct);
}

// ---------------------------------------------------------------- Ficha (modal de vista previa)

/** Bloque «Cómo se consigue» (o «Lo tienes»). */
function howToGet(ctx, def, owned) {
  const c = ctx.content;
  const u = def.unlock || {};
  const rows = [];
  const go = (screen, params, label) => h('button.btn.btn-small.btn-blue.col-how-btn', { onclick: () => { sfx(ctx, 'click'); ctx.ui.modal.closeAll(); ctx.router.go(screen, params); } }, label);
  if (owned) {
    rows.push(h('p.col-how-owned', {}, '✔ ¡Ya es tuyo!', u.type !== 'default' ? ` ${OWNED_FROM[u.type] || `Lo conseguiste en: ${SOURCE_LABEL[u.type] || 'un premio'}.`}` : ' Lo tienes desde el principio.'));
    return h('div.col-how.is-owned', {}, rows);
  }
  rows.push(h('div.col-how-title', {}, 'Cómo se consigue'));
  switch (u.type) {
    case 'chest': {
      const ch = chestChancesFor(c, def.rarity).slice(0, 3);
      rows.push(h('p', {}, `🎁 Sale en cofres como premio extra (nunca quita cartas ni monedas). Un objeto ${cosRarityLabel(def.rarity).toLowerCase()} es más fácil en:`));
      if (ch.length) rows.push(h('div.col-how-chests', {}, ch.map((x) => h('span.col-how-chest', {}, h('b', {}, x.chest.name), ` ${String(x.pct).replace('.', ',')} %`))));
      if (def.shopEligible) rows.push(h('p.dim', {}, gemText(`💰 A veces aparece también en la tienda por ${fmt(cosmeticPrice(def, c.shop?.pools?.cosmetics?.gemPriceModel).gold || 0)} monedas.`)));
      rows.push(go('chests', {}, '🎁 Mis cofres'));
      break;
    }
    case 'shop': {
      const price = cosmeticPrice(def, c.shop?.pools?.cosmetics?.gemPriceModel);
      const today = (ctx.shop?.getOffers?.() || []).some((o) => o.kind === 'cosmetic' && o.item?.cosmeticId === def.id && !o.soldOut);
      rows.push(h('p', {}, gemText(`💰 Tienda: ${fmt(price.gold || 0)} monedas cuando aparezca en la rotación diaria. Las monedas se ganan jugando: ¡nunca con dinero de verdad!`)));
      rows.push(h('p', { class: today ? 'col-how-today' : 'dim' }, today ? '✨ ¡Está hoy en la tienda!' : 'Hoy no está en la tienda: ¡vuelve otro día!'));
      rows.push(go('shop', { focus: 'cosmetics' }, '🏪 Ir a la tienda'));
      break;
    }
    case 'trophyRoad': {
      const t = Number(u.value) || 0;
      const best = ctx.arenas?.bestTrophies?.() ?? 0;
      rows.push(h('div.col-how-excl', {}, '⭐ EXCLUSIVO del Camino de trofeos'));
      rows.push(h('p', {}, `🏆 Premio del hito de ${fmt(t)} trofeos. Nunca sale en cofres ni en la tienda.`));
      rows.push(h('div.col-how-bar', {}, h('div.col-how-fill', { style: { width: `${Math.min(100, (best / Math.max(1, t)) * 100)}%` } }), h('span', {}, `${fmt(Math.min(best, t))} / ${fmt(t)} 🏆`)));
      rows.push(go('trophyRoad', { focus: t }, '🛤️ Ver en el Camino'));
      break;
    }
    case 'achievement': {
      const a = c.achievementsById?.[u.value];
      const e = a ? (ctx.achievements?.list?.() || []).find((x) => x.def.id === a.id) : null;
      rows.push(h('p', {}, `🏅 Logro «${a?.title || 'especial'}»${a?.description ? `: ${a.description}` : ''}`));
      if (e) rows.push(h('div.col-how-bar', {}, h('div.col-how-fill', { style: { width: `${Math.min(100, (e.progress / e.target) * 100)}%` } }), h('span', {}, `${fmt(e.progress)} / ${fmt(e.target)}`)));
      if (e?.unlocked && !e.claimed) rows.push(h('p.col-how-today', {}, '✨ ¡Logro conseguido! Reclámalo para llevártelo.'));
      rows.push(go('achievements', {}, '🏅 Ver logros'));
      break;
    }
    case 'arena':
      rows.push(h('p', {}, `${SOURCE_ICON.arena} ${unlockText(def, c)}.`));
      rows.push(go('arenas', {}, '🏟️ Ver arenas'));
      break;
    // 3.0: Touchdown Royale (su camino, cofres, misiones y logros). El botón solo sale si la pantalla del modo existe.
    case 'tdTrophyRoad': case 'tdChest': case 'tdMission': case 'tdAchievement': {
      const td = tdHowTo(ctx, def);
      rows.push(...td.rows);
      if (ctx.router?.has?.('touchdown')) rows.push(go('touchdown', { tab: td.tab }, '🏈 Ir a Touchdown'));
      break;
    }
    // Caminos Online (solo partidas online por copas contra compañeros): barra récord / copas del hito y botón al Camino.
    case 'onlineRoad': case 'onlineTdRoad': {
      const t = Number(u.value) || 0;
      const mode = u.type === 'onlineTdRoad' ? 'touchdown' : 'classic';
      const name = mode === 'touchdown' ? 'Camino Online Touchdown' : 'Camino Online Clásico';
      let best = 0;
      try { best = Math.max(0, Number(ctx.onlineRoad?.best?.(mode)) || 0); } catch { best = 0; }
      rows.push(h('div.col-how-excl', {}, `⭐ EXCLUSIVO del ${name}`));
      rows.push(h('p', {}, `🌐 Premio del hito de ${fmt(t)} copas Online ${mode === 'touchdown' ? 'Touchdown' : 'Clásico'}: se ganan en las partidas online «Con trofeos» contra compañeros de clase. Nunca sale en cofres ni en la tienda.`));
      rows.push(h('div.col-how-bar', {}, h('div.col-how-fill', { style: { width: `${Math.min(100, (best / Math.max(1, t)) * 100)}%` } }), h('span', {}, `${fmt(Math.min(best, t))} / ${fmt(t)} 🏆`)));
      if (ctx.router?.has?.('onlineRoad') ?? true) rows.push(go('onlineRoad', { mode, focus: t }, '🛣️ Ver Camino Online'));
      break;
    }
    // 2 vs 2 online: premio de un paso del Camino 2 vs 2 (copas 2 vs 2; solo con compañeros de clase).
    case 'duoRoad': {
      const t = Number(u.value) || 0;
      let best = 0;
      try { best = Math.max(0, Number(ctx.duo?.best?.()) || 0); } catch { best = 0; }
      rows.push(h('div.col-how-excl', {}, '⭐ EXCLUSIVO del Camino 2 vs 2'));
      rows.push(h('p', {}, `👫 Premio del paso de ${fmt(t)} copas 2 vs 2: se ganan jugando 2 vs 2 en la sala Online, en equipo con un compañero de clase. Nunca sale en cofres ni en la tienda.`));
      rows.push(h('div.col-how-bar', {}, h('div.col-how-fill', { style: { width: `${Math.min(100, (best / Math.max(1, t)) * 100)}%` } }), h('span', {}, `${fmt(Math.min(best, t))} / ${fmt(t)} 🏆`)));
      if (ctx.router?.has?.('duoRoad') ?? true) rows.push(go('duoRoad', { focus: t }, '🛣️ Ver Camino 2 vs 2'));
      break;
    }
    // Competitivo Online: título por llegar a una liga de la Liga Online (solo contra compañeros de clase).
    case 'onlineLeague': {
      const lg = (c.competitiveOnline?.leagues || []).find((x) => x?.id === u.value) || null;
      rows.push(h('div.col-how-excl', {}, '⭐ EXCLUSIVO de la Liga Online'));
      rows.push(h('p', {}, `🏆 Premio por llegar a la liga ${lg?.name || 'indicada'} en el Competitivo Online: se juega contra compañeros de clase, en la sala Online. Nunca sale en cofres ni en la tienda.`));
      if (ctx.router?.has?.('onlineLeague') ?? true) rows.push(go('onlineLeague', {}, '🎁 Ver premios de la Liga Online'));
      break;
    }
    // 3.5 Eventos 2.0: Camino / tienda del evento, o premio de campeón del Desafío online (solo online, nunca en cofres).
    case 'event': case 'eventChallenge': {
      const ev = (c.events?.events || []).find((e) => e.id === u.value) || null;
      const live = (() => { try { return !!ctx.events?.get?.(u.value); } catch { return false; } })();
      const ch = u.type === 'eventChallenge';
      rows.push(h('div.col-how-excl', {}, ch ? '⭐ EXCLUSIVO del Desafío online' : '⭐ EXCLUSIVO del evento'));
      rows.push(h('p', {}, ch ? `🏆 Premio de campeón de «${ev?.challenge?.name || 'Desafío online'}» (evento ${ev?.name || 'especial'}): gana las partidas del desafío contra compañeros de clase. Nunca sale en cofres ni en la tienda.`
        : `🎉 ${unlockText(def, c)}. Se consigue en el Camino, la tienda o las misiones del evento. Nunca sale en cofres.`));
      rows.push(h('p', { class: live ? 'col-how-today' : 'dim' }, live ? '✨ ¡El evento está abierto ahora!' : 'El evento vuelve cada año: ¡no te lo pierdas!'));
      if (ctx.router?.has?.('events') ?? true) rows.push(go('events', live ? { event: u.value, tab: ch ? 'challenge' : 'road' } : {}, '🎪 Ver el evento'));
      break;
    }
    default:
      rows.push(h('p', {}, gemText(`${SOURCE_ICON[u.type] || '🔒'} ${unlockText(def, c)}.`)));
  }
  return h('div.col-how', {}, rows);
}

/**
 * Ficha de un cosmético: vista previa animada, rareza, descripción, cómo se consigue, Equipar / Quitar, favorito (emotes).
 * opts: { onChange, emoteSlot, onEquipEmote(id) } — con onEquipEmote, «Equipar» un emote cierra la ficha y deja elegir el hueco.
 */
export function openCosmeticDetail(ctx, id, { onChange, emoteSlot = null, onEquipEmote = null } = {}) {
  const def = ctx.content.cosmeticsById?.[id];
  if (!def) return null;
  const cos = ctx.cosmetics;
  if (cos.isNew?.(id)) { cos.markSeen(id); onChange?.(); }
  const owned = cos.isOwned(id);
  const equipped = cos.isEquipped?.(id);
  const isDefault = def.unlock?.type === 'default';
  const exclusive = cos.isExclusive?.(def);
  const pv = cosmeticPreview(ctx, def);
  const canReplay = ['victoryEffect', 'celebration', 'emote', 'tdScoreEffect', 'tdStadiumSkin'].includes(def.type);
  const body = h('div.col-detail', { style: { '--rc': RARITY_COLOR[def.rarity] || RARITY_COLOR.common } },
    h('div.col-detail-stage', {}, pv.el, canReplay ? h('button.btn.btn-small.btn-blue.col-replay', { onclick: () => { sfx(ctx, 'click'); pv.play(); } }, '▶ Ver') : null,
      owned ? null : h('div.col-detail-lock', {}, '🔒')),
    h('div.col-detail-chips', {}, rarityChip(def), h('span.col-detail-type', {}, `${TYPE_ICON[def.type] || ''} ${TYPE_LABEL[def.type] || ''}`),
      exclusive ? h('span.col-excl-chip', {}, '⭐ EXCLUSIVO') : null, def.animated ? h('span.col-detail-anim', {}, '✨ Animado') : null,
      equipped ? h('span.col-detail-eq', {}, '✔ Equipado') : null),
    def.description ? h('p.col-detail-desc', {}, def.description) : null,
    def.type === 'emote' && def.text ? h('p.col-detail-desc', {}, `Dice: «${def.text}»`) : null,
    def.type === 'tdStadiumSkin' ? h('p.col-detail-desc.dim', {}, `Hueco: ${STADIUM_SKIN_SLOT_LABEL[def.data?.slot] || 'Estadio'} · ${def.data?.scope && def.data.scope !== 'global' ? `solo en el ${c0(ctx).touchdown?.stadiumsById?.[def.data.scope]?.name || 'su estadio'}` : 'en todos los estadios'}. Solo se ve: no cambia el juego.`) : null,
    def.type === 'tdScoreEffect' ? h('p.col-detail-desc.dim', {}, 'Sale en la zona de anotación cuando TU tropa marca un touchdown. Solo se ve: no cambia el juego.') : null,
    howToGet(ctx, def, owned));
  const done = () => { onChange?.(); };
  const actions = [];
  if (owned && def.type === 'emote') {
    actions.push({ label: cos.isFavorite(id) ? '★ Quitar de favoritos' : '☆ Favorito', onClick: () => { cos.toggleFavorite(id); sfx(ctx, 'tap'); done(); } });
    if (equipped) {
      if (cos.equipped('emote').length > 1) actions.push({ label: 'Quitar del set', onClick: () => { cos.unequip(id); sfx(ctx, 'tap'); done(); } });
    } else if (onEquipEmote && emoteSlot == null) {
      actions.push({ label: '💬 Equipar', primary: true, onClick: () => { onEquipEmote(id); } });
    } else {
      const slots = cos.emoteSlots();
      const slot = emoteSlot != null ? emoteSlot : slots.indexOf(null);
      actions.push({ label: slot >= 0 ? `Poner en el hueco ${slot + 1}` : 'Equipar', primary: true, onClick: () => { cos.equip(id, slot >= 0 ? { slot } : {}); sfx(ctx, 'unlock'); ctx.ui.toast.show(`${def.name} está en tus emotes de batalla`, { icon: '💬', type: 'success', tag: 'cards-tab', replace: true }); done(); } });
    }
  } else if (owned) {
    // Decoraciones de estadio: se quita ESA (su hueco vuelve al estadio tal cual). Tipos sin «clásico» (efecto de touchdown): no se desequipa.
    if (equipped && !isDefault && (def.type === 'tdStadiumSkin' || cos.defaultOf?.(def.type))) actions.push({ label: 'Desequipar', onClick: () => { cos.unequip(def.type === 'tdStadiumSkin' ? id : def.type); sfx(ctx, 'tap'); done(); } });
    if (!equipped) actions.push({ label: '🎨 Equipar', primary: true, onClick: () => { cos.equip(id); sfx(ctx, 'unlock'); ctx.ui.toast.show(`¡Listo! Ya usas: ${def.name}`, { icon: TYPE_ICON[def.type] || '🎨', type: 'success', tag: 'cards-tab', replace: true }); done(); } });
  }
  actions.unshift({ label: 'Cerrar' });
  return ctx.ui.modal.open({ title: def.name, content: body, actions, className: 'col-detail-modal' });
}

const c0 = (ctx) => ctx.content || {};

/** «Cómo se consigue» de los cosméticos de Touchdown → { rows, tab } (tab de la pantalla del modo). */
function tdHowTo(ctx, def) {
  const c = c0(ctx);
  const u = def.unlock || {};
  const rows = [];
  const tdState = (() => { try { return ctx.touchdown?.state?.() || ctx.store.get()?.touchdown || {}; } catch { return {}; } })();
  if (u.type === 'tdTrophyRoad') {
    const t = Number(u.value) || 0;
    const best = Number(tdState.bestTrophies) || 0;
    rows.push(h('div.col-how-excl', {}, '⭐ EXCLUSIVO del Camino de Touchdown'));
    rows.push(h('p', {}, t > 0 ? `🏈 Premio del Camino de Touchdown a los ${fmt(t)} trofeos Touchdown. Nunca sale en cofres ni en la tienda.` : '🏈 Regalo del primer paso del Camino de Touchdown: ¡juega a Touchdown para reclamarlo!'));
    if (t > 0) rows.push(h('div.col-how-bar', {}, h('div.col-how-fill', { style: { width: `${Math.min(100, (best / Math.max(1, t)) * 100)}%` } }), h('span', {}, `${fmt(Math.min(best, t))} / ${fmt(t)} 🏈`)));
    return { rows, tab: 'road' };
  }
  if (u.type === 'tdChest') {
    const ch = chestChancesFor(c, def.rarity, 'tdChest').slice(0, 3);
    rows.push(h('p', {}, `🎁 Sale en los cofres de Touchdown como premio extra. Un objeto ${cosRarityLabel(def.rarity).toLowerCase()} es más fácil en:`));
    if (ch.length) rows.push(h('div.col-how-chests', {}, ch.map((x) => h('span.col-how-chest', {}, h('b', {}, x.chest.name), ` ${String(x.pct).replace('.', ',')} %`))));
    if (def.shopEligible) rows.push(h('p.dim', {}, gemText(`💰 A veces aparece también en la tienda por ${fmt(cosmeticPrice(def, c.shop?.pools?.cosmetics?.gemPriceModel).gold || 0)} monedas.`)));
    return { rows, tab: 'chests' };
  }
  if (u.type === 'tdMission') {
    const m = c.touchdown?.missionsById?.[u.value];
    rows.push(h('div.col-how-excl', {}, '⭐ EXCLUSIVO de las misiones de Touchdown'));
    rows.push(h('p', {}, `📋 Misión «${m?.title || 'de Touchdown'}»${m?.description ? `: ${m.description}` : ''}`));
    return { rows, tab: 'missions' };
  }
  const a = c.achievementsById?.[u.value] || c.touchdown?.achievementsById?.[u.value];
  const e = a ? (ctx.achievements?.list?.() || []).find((x) => x.def.id === a.id) : null;
  rows.push(h('div.col-how-excl', {}, '⭐ EXCLUSIVO de los logros de Touchdown'));
  rows.push(h('p', {}, `🏅 Logro «${a?.title || 'de Touchdown'}»${a?.description ? `: ${a.description}` : ''}`));
  if (e) rows.push(h('div.col-how-bar', {}, h('div.col-how-fill', { style: { width: `${Math.min(100, (e.progress / e.target) * 100)}%` } }), h('span', {}, `${fmt(e.progress)} / ${fmt(e.target)}`)));
  if (e?.unlocked && !e.claimed) rows.push(h('p.col-how-today', {}, '✨ ¡Logro conseguido! Reclámalo para llevártelo.'));
  return { rows, tab: 'achievements' };
}

/** Filtro puro sobre entradas de ctx.cosmetics.list(). */
export function filterCosmetics(entries, { rarity = null, status = 'all', source = null, arena = null, emoteCat = null, favOnly = false } = {}) {
  const rank = (r) => RARITIES.indexOf(r);
  return entries.filter((e) => {
    if (rarity && e.rarity !== rarity) return false;
    if (status === 'owned' && !e.owned) return false;
    if (status === 'locked' && e.owned) return false;
    if (status === 'new' && !e.isNew) return false;
    if (source && e.source !== source) return false;
    if (arena && arenaOf(e.def) !== arena) return false;
    if (emoteCat && e.def.emoteCategory !== emoteCat) return false;
    if (favOnly && !e.favorite) return false;
    return true;
  }).sort((a, b) => (b.equipped - a.equipped) || (b.isNew - a.isNew) || (b.owned - a.owned) || rank(a.rarity) - rank(b.rarity) || String(a.name).localeCompare(String(b.name), 'es'));
}


// La antigua pantalla «Colección» (id `customize`) vive ahora en Cartas › Colección: este alias mantiene los enlaces
// (`customize`, `{ tab: tipo, open: id }`) → `cards` `{ tab: 'collection', cat: tipo, open: id }`.
export default {
  id: 'customize', title: 'Colección', showTopBar: true, showNav: true,
  redirect: (params = {}) => ({ id: 'cards', params: { tab: 'collection', ...(params.tab && COSMETIC_TYPES.includes(params.tab) ? { cat: params.tab } : {}), ...(params.open ? { open: params.open } : {}) } }),
  mount() { /* nunca se monta: el router sigue `redirect` */ },
};

export { isReduced, titleRibbon };

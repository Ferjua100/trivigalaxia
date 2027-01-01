// Cosméticos: avatares, marcos, fondos, torres, campos, marcos de carta, emotes, efectos, celebraciones y títulos.
// Desbloqueo por tipo: default | shop | achievement | chest | arena | level | event | trophyRoad (exclusivo del Camino).
// 1.1.0 (Festival de los Reinos): registro con estado (conseguido / nuevo / equipado), concesión con compensación de
// repetidos (grant), «visto» (markSeen), 6 huecos de emotes con favoritos, modo aleatorio por hueco y estadísticas de colección.
// Ver docs/ARCHITECTURE.md §6.11 y design/expansion_1_0/README.md §3, §5, §7.
import { RARITIES, fmt as fmtN } from '../core/util.js';

// 3.0 (Touchdown Royale): tdScoreEffect (efecto cuando TU tropa anota) y tdStadiumSkin (decoración del estadio, un hueco por data.slot).
export const COSMETIC_TYPES = ['avatar', 'profileFrame', 'profileBackground', 'towerSkin', 'battlefield', 'cardFrame', 'emote', 'victoryEffect', 'celebration', 'title', 'tdScoreEffect', 'tdStadiumSkin'];
export const TYPE_LABEL = {
  avatar: 'Avatar', profileFrame: 'Marco de perfil', profileBackground: 'Fondo de perfil', towerSkin: 'Torres', battlefield: 'Campo de batalla',
  cardFrame: 'Marco de carta', emote: 'Emote', victoryEffect: 'Efecto de victoria', celebration: 'Celebración', title: 'Título',
  tdScoreEffect: 'Efecto de touchdown', tdStadiumSkin: 'Decoración de estadio',
};
/** Huecos de las decoraciones de estadio de Touchdown (data.slot) y su nombre. */
export const STADIUM_SKIN_SLOTS = ['turf', 'goalposts', 'endZoneBanner', 'mascot', 'flags', 'scoreboard'];
export const STADIUM_SKIN_SLOT_LABEL = { turf: 'Césped', goalposts: 'Postes', endZoneBanner: 'Pancartas', mascot: 'Mascota', flags: 'Banderines', scoreboard: 'Marcador' };
/** Pestañas de la colección (orden del README §7). */
export const COLLECTION_TABS = [
  { type: 'avatar', label: 'Avatares' }, { type: 'profileFrame', label: 'Marcos de perfil' }, { type: 'profileBackground', label: 'Fondos' },
  { type: 'title', label: 'Títulos' }, { type: 'towerSkin', label: 'Torres' }, { type: 'cardFrame', label: 'Marcos de carta' },
  { type: 'emote', label: 'Emotes' }, { type: 'victoryEffect', label: 'Victoria' }, { type: 'celebration', label: 'Celebraciones' },
  { type: 'battlefield', label: 'Campos' }, { type: 'tdScoreEffect', label: 'Touchdown' }, { type: 'tdStadiumSkin', label: 'Estadios' },
];
/** Huecos de emotes en batalla (antes 4). */
export const MAX_EMOTES = 6;
/** Clave en save.cosmetics.equipped por tipo. */
export const EQUIP_SLOT = { emote: 'emotes', tdStadiumSkin: 'tdStadiumSkins' };
/** Todos los huecos de equipamiento (save.cosmetics.equipped.<clave>). */
export const EQUIP_SLOTS = COSMETIC_TYPES.map((t) => EQUIP_SLOT[t] || t);
/** Espejo en save.profile (el esquema guarda avatar/marco/fondo/título también allí). */
export const PROFILE_MIRROR = { avatar: 'avatar', profileFrame: 'frame', profileBackground: 'background', title: 'title' };
/** Origen → texto corto (filtros de la colección). */
export const SOURCE_LABEL = { default: 'Inicial', chest: 'Cofres', shop: 'Tienda', trophyRoad: 'Camino de trofeos', achievement: 'Logros', event: 'Eventos', arena: 'Arenas', level: 'Nivel', competitive: 'Competitivo',
  tdTrophyRoad: 'Camino Touchdown', tdChest: 'Cofres Touchdown', tdMission: 'Misiones Touchdown', tdAchievement: 'Logros Touchdown', touchdown: 'Touchdown',
  onlineRoad: 'Camino Online Clásico', onlineTdRoad: 'Camino Online Touchdown',
  eventChallenge: 'Desafío online',
  onlineLeague: 'Liga Online',
  duoRoad: 'Camino 2 vs 2' };   // 2 vs 2 online: exclusivos del Camino 2 vs 2 (design/two_v_two)   // Competitivo Online: títulos exclusivos por liga (design/competitive_online)   // 3.5 Eventos 2.0: premio exclusivo del desafío online de un evento
/** Orígenes que nunca salen en cofres ni en la tienda. */
export const EXCLUSIVE_SOURCES = ['trophyRoad', 'achievement', 'event', 'competitive',   // competitive (2.0): por liga del Competitivo
  'tdTrophyRoad', 'tdMission', 'tdAchievement', 'touchdown',                                  // 3.0: camino, misiones y logros de Touchdown
  'onlineRoad', 'onlineTdRoad', 'eventChallenge', 'onlineLeague', 'duoRoad'];                                                                // 3.2: Caminos Online (copas Online)
/** Origen «de cofre» (cofres normales o cofres Touchdown): puede venderse en la tienda si lleva shopEligible. */
const CHEST_SOURCES = ['chest', 'tdChest'];
/** Compensación por repetido si el contenido no define rewards.duplicateCompensation (valor antiguo: solo gemas). */
export const LEGACY_DUPLICATE_GEMS = { common: 5, special: 10, epic: 20, legendary: 40, mythic: 60 };
const slotOf = (type) => EQUIP_SLOT[type] || type;

/** Origen de un cosmético: unlock.type (o `source` del diseño). */
export function sourceOf(def) { return def?.unlock?.type || def?.source || 'default'; }
/** ¿Exclusivo del Camino de trofeos? (cinta «EXCLUSIVO»; nunca en cofres ni tienda). */
export function isExclusive(def) { return !!def && (def.exclusive === true || sourceOf(def) === 'trophyRoad'); }
/** ¿Puede salir en cofres? unlock.type 'chest' (+ los antiguos de cofre listados en rewards.cosmeticPool.alsoIncludeLegacy). */
export function isChestEligible(def, pool = {}) {
  if (!def || isExclusive(def) || def.type === 'title') return false;
  const src = sourceOf(def);
  if ((pool.neverInChests || EXCLUSIVE_SOURCES).includes(src)) return false;
  if ((pool.alsoIncludeLegacy || []).includes(def.id)) return true;
  if (src === 'shop') return pool.shopItemsInChests === true;
  return (pool.eligibleSources || ['chest']).includes(src);
}
/** ¿Puede venderse en la tienda por gemas? Solo-tienda o de cofre con shopEligible; nunca exclusivos. */
export function isShopEligible(def) {
  if (!def || isExclusive(def) || EXCLUSIVE_SOURCES.includes(sourceOf(def))) return false;
  return sourceOf(def) === 'shop' || (CHEST_SOURCES.includes(sourceOf(def)) && def.shopEligible === true);
}

/** Compensación por cosmético repetido → { gold, gems, shards: { rarity, amount } | null }. */
export function duplicateCompensationFor(rarity, content = {}) {
  const table = content?.rewards?.duplicateCompensation;
  const r = RARITIES.includes(rarity) ? rarity : 'common';
  if (table && table[r]) {
    const t = table[r];
    return { gold: Math.max(0, Math.round(Number(t.gold) || 0)), gems: Math.max(0, Math.round(Number(t.gems) || 0)), shards: t.shards?.rarity ? { rarity: t.shards.rarity, amount: Math.max(1, Math.round(Number(t.shards.amount) || 1)) } : null };
  }
  return { gold: 0, gems: LEGACY_DUPLICATE_GEMS[r] ?? 10, shards: null };
}

/** Texto "cómo se consigue" para un cosmético bloqueado. */
export function unlockText(def, content = {}) {
  const u = def?.unlock || {};
  switch (u.type) {
    case 'default': return 'Lo tienes desde el principio';
    case 'shop': return 'Búscalo en la tienda';
    case 'achievement': {
      const a = content.achievementsById?.[u.value];
      return a ? `Logro: ${a.title}` : 'Consigue un logro especial';
    }
    case 'chest': return 'Puede salir en cofres (mucho más en los cofres grandes)';
    case 'arena': {
      const a = content.arenasById?.[u.value];
      return a ? `Desbloquea la arena ${a.name}` : 'Desbloquea una nueva arena';
    }
    case 'level': return `Alcanza el nivel ${u.value}`;
    case 'event': {
      const ev = (content.events?.events || []).find((e) => e.id === u.value);
      return ev ? `Evento: ${ev.name}` : 'Evento especial';
    }
    case 'eventChallenge': {
      const ev = (content.events?.events || []).find((e) => e.id === u.value);
      return ev ? `Desafío online: ${ev.challenge?.name || ev.name}` : 'Desafío online de un evento';
    }
    case 'trophyRoad': return `Camino de trofeos: ${fmtN(u.value)} 🏆`;
    // 3.2: Caminos Online (solo partidas online por copas contra compañeros)
    case 'onlineRoad': return `Camino Online Clásico: ${fmtN(u.value)} copas Online`;
    case 'onlineTdRoad': return `Camino Online Touchdown: ${fmtN(u.value)} copas Online`;
    case 'duoRoad': return `Camino 2 vs 2: llega a ${fmtN(u.value)} copas 2 vs 2`;
    // 3.0: Touchdown Royale
    case 'tdTrophyRoad': {
      const st = (content.touchdown?.stadiums || []).find((x) => x.trophies > 0 && x.trophies === Number(u.value));
      return st ? `Touchdown: llega al ${st.name}` : Number(u.value) > 0 ? `Touchdown: camino ${fmtN(u.value)} 🏈` : 'Touchdown: regalo al empezar el camino';
    }
    case 'tdChest': return 'Puede salir en los cofres de Touchdown';
    case 'tdMission': {
      const m = content.touchdown?.missionsById?.[u.value];
      return m ? `Touchdown: misión «${m.title}»` : 'Touchdown: completa una misión';
    }
    case 'tdAchievement': {
      const a = content.touchdown?.achievementsById?.[u.value] || content.achievementsById?.[u.value];
      return a ? `Touchdown: logro ${a.title}` : 'Touchdown: consigue un logro';
    }
    case 'touchdown': {   // forma genérica de la spec §7.7: value = id de estadio | 'road:<n>' | 'ach:<id>'
      const v = String(u.value ?? '');
      const st = content.touchdown?.stadiumsById?.[v] || (content.touchdown?.stadiums || []).find((x) => x.id === v);
      if (st) return `Touchdown: llega al ${st.name}`;
      if (v.startsWith('road:')) return `Touchdown: camino ${fmtN(Number(v.slice(5)) || 0)} 🏈`;
      if (v.startsWith('ach:')) {
        const a = content.touchdown?.achievementsById?.[v.slice(4)] || content.achievementsById?.[v.slice(4)];
        return a ? `Touchdown: logro ${a.title}` : 'Touchdown: consigue un logro';
      }
      return 'Juega a Touchdown Royale';
    }
    // Competitivo Online (solo contra compañeros de clase): título por llegar a una liga de la Liga Online.
    case 'onlineLeague': {
      const l = (content.competitiveOnline?.leagues || []).find((x) => x?.id === u.value);
      return l ? `Liga Online: llega a ${l.name}` : 'Liga Online: sube de liga';
    }
    case 'competitive': {
      const r = content.competitive?.ranksById?.[u.value];
      return r ? `Competitivo: llega a la liga ${r.name}` : 'Competitivo: sube de liga';
    }
    default: return 'Secreto';
  }
}

/** Ids que deberían estar desbloqueados según estado (sincronización de partidas antiguas). */
export function autoUnlockIds(cosmetics = [], { arenas = [], level = 1 } = {}) {
  const set = new Set(arenas);
  return cosmetics.filter((c) => {
    const u = c.unlock || {};
    if (u.type === 'default') return true;
    if (u.type === 'arena') return set.has(u.value);
    if (u.type === 'level') return Number(u.value) <= level;
    return false;
  }).map((c) => c.id);
}

/**
 * Estadísticas de colección (pura). ownedIds: lista/Set de ids conseguidos (los «default» cuentan siempre).
 * → { owned, total, pct, byType: { [type]: { owned, total, pct } } }   pct = 0..100 entero
 */
export function collectionStats(cosmetics = [], ownedIds = []) {
  const owned = ownedIds instanceof Set ? ownedIds : new Set(ownedIds);
  const pct = (a, b) => (b ? Math.floor((a / b) * 100) : 0);
  const byType = {};
  let o = 0;
  for (const t of COSMETIC_TYPES) byType[t] = { owned: 0, total: 0, pct: 0 };
  for (const c of cosmetics) {
    const b = (byType[c.type] ||= { owned: 0, total: 0, pct: 0 });
    b.total++;
    if (c.unlock?.type === 'default' || owned.has(c.id)) { b.owned++; o++; }
  }
  for (const b of Object.values(byType)) b.pct = pct(b.owned, b.total);
  return { owned: o, total: cosmetics.length, pct: pct(o, cosmetics.length), byType };
}

/** Normaliza la lista de huecos de emotes: longitud MAX_EMOTES, ids o null. */
export function normalizeEmoteSlots(list) {
  const arr = Array.isArray(list) ? list.slice(0, MAX_EMOTES).map((x) => (typeof x === 'string' && x ? x : null)) : [];
  while (arr.length < MAX_EMOTES) arr.push(null);
  return arr;
}

export function createCosmetics(ctx) {
  const content = () => ctx.content || {};
  const save = () => ctx.store.get();
  const emit = (e, p) => ctx.bus?.emit?.(e, p);
  const cosState = () => save().cosmetics || {};
  const ensure = (s) => {
    s.cosmetics = s.cosmetics || { owned: [], equipped: {} };
    s.cosmetics.owned ||= []; s.cosmetics.equipped ||= {};
    return s.cosmetics;
  };

  function def(id) { return content().cosmeticsById?.[id] || null; }
  function all(type) {
    if (type) return content().cosmeticsByType?.[type] || (content().cosmetics || []).filter((c) => c.type === type);
    return content().cosmetics || [];
  }
  function isOwned(id) {
    const d = def(id);
    if (d?.unlock?.type === 'default') return true;
    return (cosState().owned || []).includes(id);
  }
  function defaultOf(type) { return all(type).find((c) => c.unlock?.type === 'default')?.id || null; }

  function unlock(id, { silent = false } = {}) {
    const d = def(id);
    if (!d || (cosState().owned || []).includes(id)) return false;
    ctx.store.update((s) => { const c = ensure(s); c.owned = [...c.owned, id]; });
    if (!silent || d.unlock?.type !== 'default') emit('cosmetic:unlocked', { cosmeticId: id, type: d.type });
    return true;
  }

  /**
   * Concede un cosmético. Si ya se tenía → compensación de repetido (rewards.duplicateCompensation por rareza).
   * opts.applyCompensation (true): paga la compensación (oro/gemas/fragmentos) con ctx.rewards.grant.
   *   rewards.grant la llama con false y suma la compensación a su propio resumen.
   * → { ok, id, def, type, rarity, duplicate, compensation: { gold, gems, shards } | null, reason?: 'unknown' }
   * Emite cosmetic:granted { id, cosmeticId, type, rarity, duplicate, compensation, source }.
   */
  function grant(id, source = 'unknown', { applyCompensation = true } = {}) {
    const d = def(id);
    if (!d) return { ok: false, id, reason: 'unknown', duplicate: false, compensation: null };
    const duplicate = isOwned(id);
    let compensation = null;
    if (duplicate) {
      compensation = duplicateCompensationFor(d.rarity, content());
      if (applyCompensation) {
        const rw = {};
        if (compensation.gold) rw.gold = compensation.gold;
        if (compensation.gems) rw.gems = compensation.gems;
        if (compensation.shards) rw.shards = compensation.shards;
        try { ctx.rewards?.grant?.(rw, `cosmeticDuplicate:${id}`, { modifiers: false }); } catch (e) { console.warn('[cosmetics] compensación', e); }
      }
    } else {
      unlock(id);
    }
    const out = { ok: true, id, def: d, type: d.type, rarity: d.rarity, duplicate, compensation };
    emit('cosmetic:granted', { id, cosmeticId: id, type: d.type, rarity: d.rarity, duplicate, compensation, source });
    return out;
  }

  // ---- «Nuevo» (punto rojo) hasta que se abre la ficha
  function seenSet() { return new Set(cosState().seen || []); }
  function isNew(id, seen = null) { const d = def(id); return !!d && d.unlock?.type !== 'default' && isOwned(id) && !(seen || seenSet()).has(id); }
  /** Marca como vistos (id o lista). → nº de ids que pasan a vistos. Emite cosmetic:seen { ids }. */
  function markSeen(ids) {
    const list = (Array.isArray(ids) ? ids : [ids]).filter((id) => typeof id === 'string');
    const seen = seenSet();
    const fresh = [...new Set(list.filter((id) => !seen.has(id)))];
    if (!fresh.length) return 0;
    ctx.store.update((s) => { const c = ensure(s); c.seen = [...(c.seen || []), ...fresh]; });
    emit('cosmetic:seen', { ids: fresh });
    return fresh.length;
  }
  function markAllSeen(type) { return markSeen(newIds(type)); }
  function newIds(type) { const seen = seenSet(); return all(type).filter((c) => isNew(c.id, seen)).map((c) => c.id); }
  function newCount(type) { return newIds(type).length; }

  const firstOwned = (type) => all(type).find((c) => isOwned(c.id))?.id || null;

  /** Huecos de emotes tal cual (MAX_EMOTES, ids válidos o null). */
  function emoteSlots() {
    const raw = normalizeEmoteSlots(cosState().equipped?.emotes);
    const slots = raw.map((id) => (id && def(id) && isOwned(id) ? id : null));
    if (slots.some(Boolean)) return slots;
    return normalizeEmoteSlots(all('emote').filter((c) => isOwned(c.id)).slice(0, 4).map((c) => c.id));
  }

  /** Decoraciones de estadio equipadas por hueco: { turf: id, mascot: id, … } (solo las conseguidas y válidas). */
  function stadiumSkins() {
    const raw = cosState().equipped?.[EQUIP_SLOT.tdStadiumSkin];
    const out = {};
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      for (const slot of STADIUM_SKIN_SLOTS) {
        const id = raw[slot];
        const d = typeof id === 'string' ? def(id) : null;
        if (d && d.type === 'tdStadiumSkin' && (d.data?.slot || 'turf') === slot && isOwned(id)) out[slot] = id;
      }
    }
    return out;
  }
  /** Decoraciones que se ven en un estadio concreto (data.scope 'global' o ese estadio). */
  function stadiumSkinsFor(stadiumId = null) {
    const out = {};
    for (const [slot, id] of Object.entries(stadiumSkins())) {
      const sc = def(id)?.data?.scope || 'global';
      if (sc === 'global' || !stadiumId || sc === stadiumId) out[slot] = id;
    }
    return out;
  }

  /** Id equipado para un tipo (para 'emote' devuelve la lista compacta de hasta MAX_EMOTES ids, sin huecos; para 'tdStadiumSkin', la lista de decoraciones). */
  function equipped(type) {
    const eq = cosState().equipped || {};
    if (type === 'emote') return emoteSlots().filter(Boolean);
    if (type === 'tdStadiumSkin') return Object.values(stadiumSkins());
    let id = eq[slotOf(type)];
    if (!id && PROFILE_MIRROR[type]) id = save().profile?.[PROFILE_MIRROR[type]];
    if (id && def(id) && isOwned(id)) return id;
    return firstOwned(type);
  }
  function equippedDef(type) {
    if (type === 'emote' || type === 'tdStadiumSkin') return equipped(type).map(def).filter(Boolean);
    return def(equipped(type));
  }
  function isEquipped(id) {
    const d = def(id); if (!d) return false;
    return d.type === 'emote' || d.type === 'tdStadiumSkin' ? equipped(d.type).includes(id) : equipped(d.type) === id;
  }

  /** Equipa. Para emotes: opts.slot (0..MAX_EMOTES-1) pone el emote en ese hueco (si ya estaba en otro, se mueve). */
  function equip(id, { slot } = {}) {
    const d = def(id);
    if (!d || !isOwned(id)) return false;
    let at = null;
    if (d.type === 'emote') {
      const cur = emoteSlots();
      const was = cur.indexOf(id);
      if (slot == null && was >= 0) return true;
      const next = [...cur];
      if (slot != null && slot >= 0 && slot < MAX_EMOTES) { if (was >= 0) next[was] = next[slot] && next[slot] !== id ? next[slot] : null; next[slot] = id; at = slot; }
      else {
        const hole = next.indexOf(null);
        at = hole >= 0 ? hole : MAX_EMOTES - 1;
        next[at] = id;
      }
      ctx.store.update((s) => { ensure(s).equipped.emotes = next; });
    } else if (d.type === 'tdStadiumSkin') {
      // Una decoración por hueco (césped, postes, pancartas, mascota, banderines, marcador).
      at = d.data?.slot || 'turf';
      const next = { ...stadiumSkins(), [at]: id };
      ctx.store.update((s) => { ensure(s).equipped[EQUIP_SLOT.tdStadiumSkin] = next; });
    } else {
      ctx.store.update((s) => {
        ensure(s).equipped[slotOf(d.type)] = id;
        if (PROFILE_MIRROR[d.type]) { s.profile = s.profile || {}; s.profile[PROFILE_MIRROR[d.type]] = id; }
      });
    }
    emit('cosmetic:equipped', { cosmeticId: id, type: d.type, slot: at });
    return true;
  }

  /**
   * Quita lo equipado. unequip(type) → vuelve al «clásico» (el default de ese tipo).
   * unequip('emote', { slot }) o unequip(emoteId) → vacía ese hueco (siempre queda al menos 1 emote).
   * → true si cambió algo.
   */
  function unequip(typeOrId, { slot } = {}) {
    const d = def(typeOrId);
    const type = d ? d.type : typeOrId;
    if (type === 'emote') {
      const cur = emoteSlots();
      const i = d ? cur.indexOf(d.id) : Number(slot);
      if (!(i >= 0 && i < MAX_EMOTES) || !cur[i] || cur.filter(Boolean).length <= 1) return false;
      const removed = cur[i];
      const next = [...cur]; next[i] = null;
      ctx.store.update((s) => { ensure(s).equipped.emotes = next; });
      emit('cosmetic:equipped', { cosmeticId: null, removed, type: 'emote', slot: i, unequipped: true });
      return true;
    }
    if (type === 'tdStadiumSkin') {
      // unequip(skinId) o unequip('tdStadiumSkin', { slot }) → ese hueco vuelve al estadio tal cual.
      const cur = stadiumSkins();
      const sl = d ? Object.keys(cur).find((k) => cur[k] === d.id) : slot;
      if (!sl || !cur[sl]) return false;
      const removed = cur[sl]; delete cur[sl];
      ctx.store.update((s) => { ensure(s).equipped[EQUIP_SLOT.tdStadiumSkin] = cur; });
      emit('cosmetic:equipped', { cosmeticId: null, removed, type, slot: sl, unequipped: true });
      return true;
    }
    if (!COSMETIC_TYPES.includes(type)) return false;
    if (d && equipped(type) !== d.id) return false;
    const fallback = defaultOf(type);
    if (!fallback || equipped(type) === fallback) return false;
    ctx.store.update((s) => {
      ensure(s).equipped[slotOf(type)] = fallback;
      if (PROFILE_MIRROR[type]) { s.profile = s.profile || {}; s.profile[PROFILE_MIRROR[type]] = fallback; }
    });
    emit('cosmetic:equipped', { cosmeticId: fallback, type, unequipped: true });
    return true;
  }

  /** Quita un emote del set (mínimo 1). Compatibilidad. */
  function unequipEmote(id) { return unequip(id); }

  // ---- Favoritos (emotes) y modo aleatorio por hueco
  function favorites() { return (cosState().favorites || []).filter((id) => def(id) && isOwned(id)); }
  function isFavorite(id) { return (cosState().favorites || []).includes(id); }
  function toggleFavorite(id) {
    if (!def(id) || !isOwned(id)) return false;
    const on = !isFavorite(id);
    ctx.store.update((s) => { const c = ensure(s); const f = new Set(c.favorites || []); if (on) f.add(id); else f.delete(id); c.favorites = [...f]; });
    emit('cosmetic:favorite', { cosmeticId: id, favorite: on });
    return on;
  }
  function isRandom(type) { return !!cosState().random?.[type]; }
  function setRandom(type, on = true) {
    if (!COSMETIC_TYPES.includes(type) || type === 'emote' || type === 'tdStadiumSkin') return false;
    ctx.store.update((s) => { const c = ensure(s); c.random = { ...(c.random || {}), [type]: !!on }; if (!on) delete c.random[type]; });
    emit('cosmetic:equipped', { cosmeticId: equipped(type), type, random: !!on });
    return true;
  }
  /** Lo que se usa en una batalla: si el hueco está en «Aleatorio», uno conseguido al azar (rng opcional con next()). */
  function resolveForBattle(type, rng = null) {
    if (type === 'emote') return equipped('emote');
    if (type === 'tdStadiumSkin') return stadiumSkins();
    if (!isRandom(type)) return equipped(type);
    const owned = all(type).filter((c) => isOwned(c.id));
    if (!owned.length) return equipped(type);
    const r = rng?.next ? rng.next() : Math.random();
    return owned[Math.floor(r * owned.length) % owned.length].id;
  }

  // ---- Registro con estado para la colección
  function entry(d, seen = null) {
    const owned = isOwned(d.id);
    const src = sourceOf(d);
    return {
      id: d.id, def: d, type: d.type, name: d.name, rarity: d.rarity || 'common', source: src, sourceLabel: SOURCE_LABEL[src] || src,
      exclusive: isExclusive(d), animated: !!d.animated, owned, locked: !owned, isNew: owned && isNew(d.id, seen), equipped: owned && isEquipped(d.id),
      favorite: d.type === 'emote' && isFavorite(d.id), unlockText: owned ? null : unlockText(d, content()),
      trophies: src === 'trophyRoad' || src === 'tdTrophyRoad' || src === 'onlineRoad' || src === 'onlineTdRoad' || src === 'duoRoad' ? Number(d.unlock?.value) || null : null, mode: d.mode || null, price: src === 'shop' ? (d.price || null) : null,
      since: d.since || null,
    };
  }
  /**
   * Lista de una categoría (o todas) con estado. filters: { rarity, owned: true|false, isNew: true, source, exclusive, emoteCategory, arena, text }
   * opts.sort: 'default' (orden del contenido) | 'rarity' | 'owned' (conseguidos primero, luego rareza).
   */
  function list(type = null, filters = {}, { sort = 'default' } = {}) {
    const seen = seenSet();
    let out = all(type).map((d) => entry(d, seen));
    const f = filters || {};
    if (f.rarity) { const rs = [].concat(f.rarity); out = out.filter((e) => rs.includes(e.rarity)); }
    if (f.owned === true) out = out.filter((e) => e.owned); else if (f.owned === false) out = out.filter((e) => !e.owned);
    if (f.isNew) out = out.filter((e) => e.isNew);
    if (f.source) { const ss = [].concat(f.source); out = out.filter((e) => ss.includes(e.source)); }
    if (f.exclusive != null) out = out.filter((e) => e.exclusive === !!f.exclusive);
    if (f.emoteCategory) out = out.filter((e) => e.def.emoteCategory === f.emoteCategory);
    if (f.arena) out = out.filter((e) => e.def.data?.arena === f.arena || (e.def.tags || []).includes(f.arena));
    if (f.text) { const q = String(f.text).toLowerCase(); out = out.filter((e) => String(e.name || '').toLowerCase().includes(q)); }
    const rank = (r) => RARITIES.indexOf(r);
    if (sort === 'rarity') out.sort((a, b) => rank(a.rarity) - rank(b.rarity));
    else if (sort === 'owned') out.sort((a, b) => (b.owned - a.owned) || (rank(a.rarity) - rank(b.rarity)));
    return out;
  }
  function get(id) { const d = def(id); return d ? entry(d) : null; }

  /** Estadísticas de colección: { owned, total, pct, newCount, byType: { [type]: { owned, total, pct, new } } }. */
  function stats() {
    const s = collectionStats(all(), cosState().owned || []);
    s.newCount = 0;
    const seen = seenSet();
    for (const t of Object.keys(s.byType)) s.byType[t].new = 0;
    for (const c of all()) if (isNew(c.id, seen)) { (s.byType[c.type] ||= { owned: 0, total: 0, pct: 0, new: 0 }).new++; s.newCount++; }
    return s;
  }
  /** Pestañas con contadores: [{ type, label, owned, total, pct, new }]. */
  function tabs() { const s = stats(); return COLLECTION_TABS.map((t) => ({ ...t, ...(s.byType[t.type] || { owned: 0, total: 0, pct: 0, new: 0 }) })); }
  /** Ids conseguidos que el contenido ya no tiene (se conservan ocultos; nunca se borran). */
  function hiddenOwned() { return (cosState().owned || []).filter((id) => !def(id)); }

  /** Desbloquea lo que corresponda por arenas/nivel (partidas antiguas o recompensas perdidas). */
  function sync() {
    const s = save();
    const ids = autoUnlockIds(all(), { arenas: s.arenas?.unlocked || [], level: s.profile?.level || 1 });
    for (const id of ids) if (def(id)?.unlock?.type !== 'default') unlock(id);
    fillEquipped();
  }

  /** Rellena los huecos equipados vacíos o no válidos (partidas antiguas) para que quien lea el guardado directamente vea lo mismo. */
  function fillEquipped() {
    const eq = cosState().equipped || {};
    const patch = {};
    for (const type of COSMETIC_TYPES) {
      if (type === 'emote') {
        const rawList = Array.isArray(eq.emotes) ? eq.emotes : [];
        const cleaned = normalizeEmoteSlots(rawList).map((id) => (id && def(id) && isOwned(id) ? id : null));
        const valid = cleaned.filter(Boolean);
        const changed = !valid.length || rawList.some((id, i) => (id || null) !== (cleaned[i] || null)) || rawList.length > MAX_EMOTES;
        if (changed) patch.emotes = valid.length ? cleaned : emoteSlots();
        continue;
      }
      if (type === 'tdStadiumSkin') {
        // Objeto por hueco: se quitan los huecos no válidos (nunca se rellena solo: el estadio tal cual es lo normal).
        const rawSk = eq[EQUIP_SLOT.tdStadiumSkin];
        const clean = stadiumSkins();
        const isMap = rawSk && typeof rawSk === 'object' && !Array.isArray(rawSk);
        if (rawSk != null && (!isMap || Object.keys(rawSk).length !== Object.keys(clean).length)) patch[EQUIP_SLOT.tdStadiumSkin] = clean;
        continue;
      }
      const slot = slotOf(type);
      const id = eq[slot];
      if (id && def(id) && isOwned(id)) continue;
      const next = equipped(type);
      if (next && next !== id) patch[slot] = next;
    }
    if (!Object.keys(patch).length) return false;
    ctx.store.update((s) => { const c = ensure(s); c.equipped = { ...(c.equipped || {}), ...patch }; });
    return true;
  }

  ctx.bus?.on?.('arena:unlocked', ({ arenaId } = {}) => {
    for (const c of all()) if (c.unlock?.type === 'arena' && c.unlock.value === arenaId) unlock(c.id);
  });
  ctx.bus?.on?.('player:levelUp', ({ level } = {}) => {
    // Los cosméticos que da progression.playerLevels.rewards los concede playerLevel; aquí solo los demás,
    // y en el siguiente tick (por si la recompensa de nivel ya lo concedió) un sync de seguridad.
    const fromRewards = new Set((content().progression?.playerLevels?.rewards || []).map((r) => r.cosmetic).filter(Boolean));
    for (const c of all()) if (c.unlock?.type === 'level' && Number(c.unlock.value) <= (level || 1) && !fromRewards.has(c.id)) unlock(c.id);
    setTimeout(sync, 0);
  });
  ctx.bus?.on?.('app:ready', () => { try { sync(); } catch (e) { console.warn('[cosmetics] sync', e); } });

  return {
    // Compatibilidad (1.0)
    all, def, isOwned, unlock, equip, unequipEmote, equipped, equippedDef, sync, fillEquipped,
    unlockText: (d) => unlockText(typeof d === 'string' ? def(d) : d, content()), types: COSMETIC_TYPES,
    // 1.1.0
    grant, get, list, stats, tabs, isNew, newIds, newCount, markSeen, markAllSeen, isEquipped, unequip, emoteSlots, defaultOf,
    // 3.0 Touchdown: decoraciones de estadio por hueco
    stadiumSkins, stadiumSkinsFor, stadiumSkinSlots: STADIUM_SKIN_SLOTS, stadiumSkinSlotLabel: STADIUM_SKIN_SLOT_LABEL,
    favorites, isFavorite, toggleFavorite, isRandom, setRandom, resolveForBattle, hiddenOwned,
    isExclusive: (d) => isExclusive(typeof d === 'string' ? def(d) : d), sourceOf: (d) => sourceOf(typeof d === 'string' ? def(d) : d),
    compensationFor: (rarity) => duplicateCompensationFor(rarity, content()),
    maxEmotes: MAX_EMOTES, tabsDef: COLLECTION_TABS, typeLabel: TYPE_LABEL, sourceLabel: SOURCE_LABEL,
  };
}

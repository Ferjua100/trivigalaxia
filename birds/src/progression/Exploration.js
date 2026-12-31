// EXPLORACIÓN (3.0): recompensas, colección de descubrimientos y pistas. Dueño: agente "pickups".
// Datos en data/exploration.js. Lee/escribe SOLO dentro de save.exploration (más monedas/gemas/cosméticos
// /pájaros por las vías normales). Se conecta solo al importarse (oyentes del EventBus), como Bird.js.
//
// Qué hace:
//  - DESCUBRIMIENTOS: cuenta objetos 3.0, objetos secretos 2.0, niveles secretos descubiertos, encuentros
//    vistos, caminos secretos y estructuras secundarias destruidas → INSIGNIAS de explorador (data BADGES).
//  - ARTEFACTO: hitos por fragmentos (ARTIFACT_MILESTONES) → estela exclusiva, cofre legendario y, con los 8,
//    el pájaro secreto FÉNIX. Los niveles con condición {type:'fragments'} los abre SecretLevels.
//  - COSMÉTICOS de exploración: los de data/cosmetics.js con exclusive.source === 'exploration' (req).
//  - COFRES LEGENDARIOS: se ganan con insignias/artefacto o se forjan con 3 llaves; se abren en el Álbum.
//  - FONDOS alternativos (título y entrenamiento) y PISTAS (se ganan acertando o con monedas; los mapas del
//    tesoro revelan una gratis).
//  - CATÁLOGO para el Álbum: catalog() → objetos, niveles secretos, encuentros, rutas y estructuras de TODOS
//    los niveles (lee level.pickups / entrances / structures), con `got` y la pista de cada uno.
//
// API principal:
//   Exploration.sync({quiet}) → [grants]        vuelve a evaluar todo y entrega lo que toque (idempotente)
//   Exploration.count(kind) / meets(req) / discoveries() → {total, parts}
//   Exploration.artifact() → {fragments, total, complete, milestones:[{..., done, claimed}]}
//   Exploration.badges() → [{...badge, got, progress}]
//   Exploration.catalog() → {objects, levels, encounters, routes, structures}   entries() → lista plana
//   Exploration.hints() → [{id, kind, title, text, revealed, got}] · tokens() · revealHint(id) · buyHint()
//     · revealRandomHint({worldId}) (mapas)
//   Exploration.legendaryChests() · forgeChest() · openLegendaryChest() → {coins, gems, cosmetic}
//   Exploration.backgrounds() → [{..., unlocked, selected}] · selectBackground(id) · backgroundKey()
//     · applyBackground(scene, image) (Menu / Training)
//   Exploration.companion() / setCompanion(bool)   el Fénix como pájaro extra
// EventBus: 'exploration:reward' {kind:'badge'|'artifact'|'cosmetic'|'bird'|'hint'|'chest', id, …},
//           'exploration:changed' (cualquier cambio de pistas, cofres, fondo o compañero).

import SaveManager from '../core/SaveManager.js';
import EventBus from '../core/EventBus.js';
import { LEVELS_BY_WORLD, SECRET_LEVELS, SECRET_TYPES } from '../data/levels/index.js';
import { ENCOUNTERS } from '../data/encounters.js';
import { SECRETS } from '../data/secrets.js';
import { PICKUP_TYPES, ARTIFACT_FRAGMENTS, pickupTexture, pickupName, pickupId } from '../data/pickups.js';
import { ARTIFACT, ARTIFACT_MILESTONES, BADGES, ALT_BACKGROUNDS, HINT_PRICE, HINT_EVERY_CORRECT, KEYS_PER_CHEST, reqText } from '../data/exploration.js';
import { NEW_COSMETICS, getCosmetic, isOwned, own, randomCosmetic } from '../data/cosmetics.js';
import { getBird } from '../data/birds.js';
import Progression from './Progression.js';
import SecretLevels from './SecretLevels.js';
import { Overlay } from '../scenes/OverlayScene.js';

const num = (v) => (Number.isFinite(v) ? v : 0);

function ex(save = SaveManager.get()) {
  // SaveManager v3 garantiza la sección; las claves propias se leen con valores por defecto
  return save.exploration;
}

let catalogCache = null;
let syncing = false;

/** Todos los niveles (campaña + secretos) como datos originales */
function allLevels() {
  const out = [];
  for (const w of Object.keys(LEVELS_BY_WORLD)) for (const l of LEVELS_BY_WORLD[w] || []) out.push({ level: l, worldId: Number(w), secret: false });
  for (const l of SECRET_LEVELS) out.push({ level: l, worldId: Number(l.world), secret: true });
  return out;
}

function levelLabel(level, secret) {
  return secret ? `el nivel secreto «${level.name}»` : `el nivel ${level.id}`;
}

function structName(level, tag) {
  const s = (level.structures || []).find((x) => x.tag === tag);
  return s && s.name ? s.name : null;
}

function objectHint(entry, level, secret) {
  if (entry.hint) return entry.hint;
  const t = PICKUP_TYPES[entry.type];
  let txt = `En ${levelLabel(level, secret)} se esconde ${entry.type === 'chest' ? (entry.legendary ? 'un cofre legendario' : entry.gold ? 'un cofre dorado' : 'un cofre') : t.article}`;
  if (entry.hiddenBehind) {
    const sn = structName(level, entry.hiddenBehind);
    txt += sn ? `, detrás de «${sn}»: ¡rómpelo!` : ', detrás de una estructura que hay que romper.';
  } else txt += '. Tócalo con un pájaro.';
  if (entry.mathLock) txt += ` Tiene un candado matemático: acierta ${Math.max(1, Number(entry.mathLock.sequence) || 1)} seguidas.`;
  if (entry.key) txt += ' Necesitas una llave para abrirlo.';
  return txt;
}

export const Exploration = {
  // ---------------------------------------------------------------------------
  // Contadores y requisitos
  // ---------------------------------------------------------------------------
  count(kind) {
    const save = SaveManager.get();
    const e = ex(save);
    switch (kind) {
      case 'fragments':
        return Math.min(ARTIFACT_FRAGMENTS, num(e.fragments));
      case 'chests':
        return num(e.chests);
      case 'relics':
        return num(e.relics);
      case 'goldStars':
        return num(e.goldStars);
      case 'maps':
        return num(e.maps);
      case 'keys':
        return Math.max(num(e.keysFound), num(e.keys));
      case 'keysLeft':
        return num(e.keys);
      case 'gems':
        return num(e.gemstones.red) + num(e.gemstones.blue) + num(e.gemstones.green);
      case 'gemSets':
        return Math.min(num(e.gemstones.red), num(e.gemstones.blue), num(e.gemstones.green));
      case 'objects':
        return Object.keys(e.objects || {}).length;
      case 'secrets2':
        return Object.keys((save.collection || {}).secrets || {}).length;
      case 'secretLevels':
        return Object.keys((save.secretLevels || {}).discovered || {}).length;
      case 'encounters':
        return Object.values(e.encounters || {}).filter((v) => v && (v.seen || v.defeated)).length;
      case 'encountersDefeated':
        return Object.values(e.encounters || {}).filter((v) => v && v.defeated).length;
      case 'routes':
        return Object.keys(e.routes || {}).length;
      case 'structures':
        return Object.keys(e.structures || {}).length;
      case 'discoveries':
        return this.discoveries().total;
      default:
        return 0;
    }
  },

  /** Descubrimientos totales (lo que cuenta para las insignias) y su desglose */
  discoveries() {
    const parts = {
      objects: this.count('objects'),
      secrets2: this.count('secrets2'),
      secretLevels: this.count('secretLevels'),
      encounters: this.count('encounters'),
      routes: this.count('routes'),
      structures: this.count('structures'),
    };
    return { total: Object.values(parts).reduce((a, b) => a + b, 0), parts };
  },

  meets(req) {
    if (!req) return true;
    if (req.kind === 'badge') return !!ex().badges[req.id];
    return this.count(req.kind === 'encounters' ? 'encountersDefeated' : req.kind) >= (req.n || 1);
  },

  /** {cur, target, done, text} de un requisito */
  reqProgress(req) {
    if (!req) return { cur: 1, target: 1, done: true, text: reqText(req) };
    if (req.kind === 'badge') {
      const done = this.meets(req);
      return { cur: done ? 1 : 0, target: 1, done, text: reqText(req) };
    }
    const target = req.n || 1;
    const cur = Math.min(target, this.count(req.kind === 'encounters' ? 'encountersDefeated' : req.kind));
    return { cur, target, done: cur >= target, text: reqText(req) };
  },

  // ---------------------------------------------------------------------------
  // Artefacto e insignias
  // ---------------------------------------------------------------------------
  artifact() {
    const e = ex();
    const fragments = this.count('fragments');
    const claimed = e.artifactClaimed || {};
    return {
      ...ARTIFACT,
      fragments,
      complete: fragments >= ARTIFACT.total,
      milestones: ARTIFACT_MILESTONES.map((m) => ({ ...m, done: fragments >= m.n, claimed: !!claimed[m.id] })),
    };
  },

  badges() {
    const e = ex();
    const total = this.discoveries().total;
    return BADGES.map((b) => ({ ...b, got: !!e.badges[b.id], when: e.badges[b.id] || null, progress: Math.min(b.need, total) }));
  },

  /** Insignia más alta conseguida (o null) */
  topBadge() {
    return this.badges().filter((b) => b.got).pop() || null;
  },

  /** Aplica un premio de exploración {coins, gems, hints, legendaryChests, cosmetic, bird}. Devuelve items para ventanas. */
  applyReward(rw = {}, source = 'exploration') {
    const items = [];
    if (rw.cosmetic && getCosmetic(rw.cosmetic) && own(rw.cosmetic)) items.push({ kind: 'cosmetic', id: rw.cosmetic });
    if (rw.bird && Progression.unlockBird(rw.bird, source)) items.push({ kind: 'bird', birdId: rw.bird });
    if (rw.gems) {
      Progression.addGems(rw.gems, source);
      items.push({ kind: 'gems', n: rw.gems });
    }
    if (rw.coins) {
      Progression.addCoins(rw.coins, source);
      items.push({ kind: 'coins', n: rw.coins });
    }
    if (rw.hints || rw.legendaryChests) {
      SaveManager.update((s) => {
        const e = ex(s);
        if (rw.hints) e.hintTokens = num(e.hintTokens) + rw.hints;
        if (rw.legendaryChests) e.legendaryChests = num(e.legendaryChests) + rw.legendaryChests;
      });
      if (rw.hints) items.push({ icon: 'icon_hint', text: rw.hints === 1 ? '+1 pista' : `+${rw.hints} pistas`, color: 0xffc93c });
      if (rw.legendaryChests) items.push({ icon: 'obj_chest_gold', text: rw.legendaryChests === 1 ? 'Cofre legendario' : `${rw.legendaryChests} cofres legendarios`, color: 0xb388ff });
    }
    return items;
  },

  /**
   * Vuelve a evaluar insignias, hitos del artefacto, Fénix y cosméticos de exploración y entrega lo que
   * falte. Idempotente. quiet = sin avisos en pantalla (arranque con guardados antiguos).
   */
  sync({ quiet = false } = {}) {
    if (syncing) return [];
    syncing = true;
    const grants = [];
    const say = (n) => {
      if (!quiet) {
        try {
          Overlay.notify(n);
        } catch (err) {
          /* sin capa de avisos (pruebas) */
        }
      }
    };
    const prevQuiet = Progression.quiet;
    try {
      // el aviso de "nuevo pájaro" lo damos nosotros con su propio texto
      Progression.quiet = true;
      // --- insignias ---
      const total = this.discoveries().total;
      for (const b of BADGES) {
        const e = ex();
        const had = !!e.badges[b.id];
        const paid = !!(e.badgeRewards || {})[b.id];
        if (!had && total < b.need) continue;
        if (had && paid) continue;
        SaveManager.update((s) => {
          const x = ex(s);
          if (!x.badges[b.id]) x.badges[b.id] = Date.now();
          x.badgeRewards = x.badgeRewards || {};
          x.badgeRewards[b.id] = Date.now();
        });
        const items = this.applyReward(b.reward, 'badge');
        grants.push({ kind: 'badge', id: b.id, name: b.name, items });
        say({ kind: 'toast', header: '¡Insignia de explorador!', title: b.name, text: b.text, icon: b.icon, color: b.color });
      }
      // --- hitos del artefacto ---
      const frags = this.count('fragments');
      for (const m of ARTIFACT_MILESTONES) {
        if (frags < m.n || (ex().artifactClaimed || {})[m.id]) continue;
        SaveManager.update((s) => {
          const x = ex(s);
          x.artifactClaimed = x.artifactClaimed || {};
          x.artifactClaimed[m.id] = Date.now();
        });
        const items = this.applyReward(m.reward, 'artifact');
        grants.push({ kind: 'artifact', id: m.id, n: m.n, label: m.label, items });
        if (m.reward.bird) {
          const b = getBird(m.reward.bird);
          say({ kind: 'bird', header: '¡El Sello del Fénix está completo!', title: `¡${b.name} se une a tu equipo!`, text: 'El pájaro secreto ya es tuyo', icon: b.texture });
        } else say({ kind: 'toast', header: `Artefacto: ${m.n} de ${ARTIFACT.total} fragmentos`, title: m.label, icon: ARTIFACT.fragmentTexture, color: 0x26a69a });
      }
      // por si el pájaro se perdió (guardado editado): el artefacto completo siempre da el Fénix
      if (frags >= ARTIFACT.total && Progression.unlockBird('phoenix', 'artifact')) grants.push({ kind: 'bird', id: 'phoenix', items: [{ kind: 'bird', birdId: 'phoenix' }] });
      // --- cosméticos de exploración ---
      for (const it of NEW_COSMETICS) {
        const exq = it.exclusive;
        if (!exq || exq.source !== 'exploration' || isOwned(it.id) || !this.meets(exq.req)) continue;
        if (!own(it.id)) continue;
        grants.push({ kind: 'cosmetic', id: it.id, items: [{ kind: 'cosmetic', id: it.id }] });
        say({ kind: 'toast', header: '¡Cosmético secreto!', title: it.name, text: reqText(exq.req), icon: 'icon_secret', color: 0x9c4dff });
      }
    } catch (err) {
      console.warn('[Exploration] sync', err);
    } finally {
      Progression.quiet = prevQuiet;
      syncing = false;
    }
    for (const g of grants) EventBus.emit('exploration:reward', g);
    if (grants.length) EventBus.emit('exploration:changed', {});
    return grants;
  },

  // ---------------------------------------------------------------------------
  // Catálogo de descubrimientos (Álbum)
  // ---------------------------------------------------------------------------
  catalog() {
    if (!catalogCache) {
      const objects = [];
      const routes = [];
      const structures = [];
      const seen = new Set();
      for (const { level, worldId, secret } of allLevels()) {
        (level.pickups || []).forEach((p, i) => {
          const t = PICKUP_TYPES[p.type];
          if (!t) return;
          const id = pickupId(p, level.id, i);
          if (seen.has(id)) return;
          seen.add(id);
          objects.push({ id, kind: 'object', type: p.type, variant: p.variant || null, name: pickupName(p), texture: pickupTexture(p), levelId: level.id, levelName: level.name, worldId, secret, entry: p, hint: objectHint(p, level, secret) });
        });
        (level.entrances || []).forEach((en) => {
          const sn = en.hiddenBehind ? structName(level, en.hiddenBehind) : null;
          routes.push({
            id: `${level.id}:${en.id}`,
            kind: 'route',
            name: en.name || 'Camino secreto',
            texture: 'icon_route',
            levelId: level.id,
            levelName: level.name,
            worldId,
            secret,
            hint: en.hint || `En ${levelLabel(level, secret)} hay una entrada secreta${en.hiddenBehind ? (sn ? ` detrás de «${sn}»` : ' detrás de una estructura') : ''}. Tócala con un pájaro.`,
          });
        });
        (level.structures || []).forEach((st) => {
          structures.push({ id: `${level.id}:${st.tag}`, kind: 'structure', name: st.name || 'Estructura misteriosa', texture: 'icon_lv_treasure', levelId: level.id, levelName: level.name, worldId, secret, hint: st.hint || `En ${levelLabel(level, secret)} hay una estructura que esconde algo. ¡Derríbala entera!` });
        });
      }
      const levels = SECRET_LEVELS.map((l) => ({ id: l.id, kind: 'level', name: l.name, texture: (SECRET_TYPES[l.secretType] || SECRET_TYPES.hidden).icon, typeName: (SECRET_TYPES[l.secretType] || SECRET_TYPES.hidden).name, worldId: Number(l.world), description: l.description || '', level: l }));
      const encounters = Object.values(ENCOUNTERS).map((d) => ({
        id: d.id,
        kind: 'encounter',
        name: d.name,
        texture: `enemy_${d.enemy}`,
        worldId: d.minWorld || 1,
        def: d,
        hint: d.hint || `${d.trigger === 'structure' ? 'Sale al derribar ciertas estructuras' : 'Aparece por sorpresa de vez en cuando'}${d.minWorld > 1 ? ` a partir del mundo ${d.minWorld}` : ''}.${d.onlyBird ? ' Solo lo vence un pájaro concreto.' : ''}`,
      }));
      catalogCache = { objects, levels, encounters, routes, structures };
    }
    const save = SaveManager.get();
    const e = ex(save);
    const sl = save.secretLevels || {};
    const mark = (list, fn) => list.map((x) => ({ ...x, ...fn(x) }));
    return {
      objects: mark(catalogCache.objects, (x) => ({ got: !!e.objects[x.id], when: e.objects[x.id] || null })),
      levels: mark(catalogCache.levels, (x) => ({ got: !!(sl.discovered || {})[x.id], when: (sl.discovered || {})[x.id] || null, completed: !!(sl.completed || {})[x.id], stars: num((sl.stars || {})[x.id]), hint: SecretLevels.hintFor(x.id) })),
      encounters: mark(catalogCache.encounters, (x) => {
        const v = (e.encounters || {})[x.id] || {};
        return { got: !!(v.seen || v.defeated), defeated: num(v.defeated), seen: num(v.seen), when: v.t || null };
      }),
      routes: mark(catalogCache.routes, (x) => ({ got: !!e.routes[x.id], when: e.routes[x.id] || null })),
      structures: mark(catalogCache.structures, (x) => ({ got: !!e.structures[x.id], when: e.structures[x.id] || null })),
    };
  },

  /** Lista plana (pestaña del Álbum y progreso) */
  entries() {
    const c = this.catalog();
    return [...c.objects, ...c.levels, ...c.encounters, ...c.routes, ...c.structures];
  },

  /** Borra la caché del catálogo (solo pruebas con niveles cambiados en caliente) */
  resetCatalog() {
    catalogCache = null;
  },

  // ---------------------------------------------------------------------------
  // Pistas
  // ---------------------------------------------------------------------------
  tokens() {
    return num(ex().hintTokens);
  },

  hintProgress() {
    return { cur: num(ex().hintCorrect) % HINT_EVERY_CORRECT, target: HINT_EVERY_CORRECT };
  },

  /** Pistas de todo lo que se puede descubrir. `revealed` = desbloqueada; `got` = ya encontrado. */
  hints() {
    const e = ex();
    const out = [];
    for (const x of this.entries()) {
      if (x.kind === 'structure') continue; // las estructuras se explican con su objeto / ruta / nivel
      const id = `${x.kind}:${x.id}`;
      const title = x.kind === 'level' ? `Nivel secreto del mundo ${x.worldId}` : x.kind === 'object' ? `${x.name} (mundo ${x.worldId})` : x.kind === 'route' ? `Camino secreto (mundo ${x.worldId})` : 'Enemigo especial';
      out.push({ id, kind: x.kind, target: x.id, worldId: x.worldId, title, name: x.name, texture: x.texture, text: x.hint || '', revealed: !!e.hints[id], got: !!x.got });
    }
    return out;
  },

  /** Gasta una pista disponible para revelar ESA pista. → {ok, reason?, hint?} */
  revealHint(id, { free = false } = {}) {
    const h = this.hints().find((x) => x.id === id);
    if (!h) return { ok: false, reason: 'unknown' };
    if (h.revealed) return { ok: true, hint: h, already: true };
    if (!free && this.tokens() <= 0) return { ok: false, reason: 'tokens' };
    SaveManager.update((s) => {
      const e = ex(s);
      e.hints[id] = true;
      if (!free) e.hintTokens = Math.max(0, num(e.hintTokens) - 1);
    });
    EventBus.emit('exploration:changed', {});
    return { ok: true, hint: { ...h, revealed: true } };
  },

  /** Revela gratis una pista al azar de algo aún no encontrado (mapas del tesoro). Prefiere ese mundo. */
  revealRandomHint({ worldId = null, rng = Math.random } = {}) {
    const pool = this.hints().filter((h) => !h.revealed && !h.got && h.text);
    if (!pool.length) return null;
    const near = worldId != null ? pool.filter((h) => Number(h.worldId) === Number(worldId)) : [];
    const list = near.length ? near : pool;
    const h = list[Math.floor(rng() * list.length) % list.length];
    return this.revealHint(h.id, { free: true }).hint || null;
  },

  /** Compra una pista con monedas. → {ok, reason?} */
  buyHint() {
    const s = SaveManager.get();
    if (s.player.coins < HINT_PRICE) return { ok: false, reason: 'coins', price: HINT_PRICE };
    Progression.addCoins(-HINT_PRICE, 'hint');
    SaveManager.update((sv) => {
      ex(sv).hintTokens = num(ex(sv).hintTokens) + 1;
    });
    EventBus.emit('exploration:changed', {});
    return { ok: true, tokens: this.tokens() };
  },

  /** Lo llama el oyente de 'answer': cada HINT_EVERY_CORRECT aciertos, una pista */
  noteCorrect() {
    let earned = false;
    SaveManager.update((s) => {
      const e = ex(s);
      e.hintCorrect = num(e.hintCorrect) + 1;
      if (e.hintCorrect % HINT_EVERY_CORRECT === 0) {
        e.hintTokens = num(e.hintTokens) + 1;
        earned = true;
      }
    });
    if (earned) {
      try {
        Overlay.notify({ kind: 'toast', header: `¡${HINT_EVERY_CORRECT} aciertos!`, title: 'Has ganado una pista', text: 'Úsala en el Álbum, en el Diario del explorador', icon: 'icon_hint', color: 0xffc93c });
      } catch (err) {
        /* sin capa de avisos */
      }
      EventBus.emit('exploration:reward', { kind: 'hint', id: 'correct' });
      EventBus.emit('exploration:changed', {});
    }
    return earned;
  },

  // ---------------------------------------------------------------------------
  // Llaves y cofres legendarios
  // ---------------------------------------------------------------------------
  keys() {
    return num(ex().keys);
  },

  /** Gasta una llave (cofres con cerradura). → true si había */
  useKey() {
    if (this.keys() <= 0) return false;
    SaveManager.update((s) => {
      ex(s).keys = Math.max(0, num(ex(s).keys) - 1);
    });
    EventBus.emit('exploration:changed', {});
    return true;
  },

  legendaryChests() {
    // 4.0: los cofres legendarios viven en el inventario de cofres (categoría 'legend'); lo que quede aquí se suma
    const inv = (SaveManager.get().chests || {}).inventory || {};
    return num(ex().legendaryChests) + num(inv.legend);
  },

  /** 3 llaves → 1 cofre legendario */
  forgeChest() {
    if (this.keys() < KEYS_PER_CHEST) return { ok: false, reason: 'keys', need: KEYS_PER_CHEST };
    SaveManager.update((s) => {
      const e = ex(s);
      e.keys = num(e.keys) - KEYS_PER_CHEST;
      e.legendaryChests = num(e.legendaryChests) + 1;
    });
    EventBus.emit('exploration:changed', {});
    return { ok: true };
  },

  /** Contenido de un cofre legendario (también lo usan los cofres legendarios de los niveles) */
  rollLegendary(rng = Math.random) {
    const coins = 150 + Math.floor(rng() * 6) * 20;
    const gems = 5 + Math.floor(rng() * 4);
    const cos = randomCosmetic({ maxRarity: 'legendary', rng, notOwned: true });
    return { coins: cos ? coins : coins + 150, gems, cosmetic: cos ? cos.id : null };
  },

  /** Abre un cofre legendario pendiente y aplica el premio. → {coins, gems, cosmetic, items} | null */
  openLegendaryChest(rng = Math.random) {
    if (this.legendaryChests() <= 0) return null;
    const roll = this.rollLegendary(rng);
    SaveManager.update((s) => {
      const e = ex(s);
      // 4.0: se gasta primero el contador antiguo y, si no hay, uno de la categoría 'legend' del inventario
      if (num(e.legendaryChests) > 0) e.legendaryChests = num(e.legendaryChests) - 1;
      else if (s.chests && s.chests.inventory && num(s.chests.inventory.legend) > 0) {
        s.chests.inventory.legend -= 1;
        if (s.chests.opened) s.chests.opened.legend = num(s.chests.opened.legend) + 1;
      }
      e.legendaryOpened = num(e.legendaryOpened) + 1;
    });
    const items = this.applyReward(roll, 'legendaryChest');
    EventBus.emit('exploration:reward', { kind: 'chest', id: 'legendary', items });
    EventBus.emit('exploration:changed', {});
    return { ...roll, items };
  },

  // ---------------------------------------------------------------------------
  // Fondos alternativos
  // ---------------------------------------------------------------------------
  backgrounds() {
    const sel = ex().altBg || '';
    return ALT_BACKGROUNDS.map((b) => ({ ...b, unlocked: this.meets(b.req), selected: b.id === sel, progress: this.reqProgress(b.req) }));
  },

  selectBackground(id) {
    const b = ALT_BACKGROUNDS.find((x) => x.id === (id || ''));
    if (!b || !this.meets(b.req)) return false;
    SaveManager.update((s) => {
      ex(s).altBg = b.id;
    });
    EventBus.emit('exploration:changed', {});
    return true;
  },

  /** Clave de textura del fondo elegido (null = el clásico o si ya no está desbloqueado) */
  backgroundKey() {
    const sel = ex().altBg || '';
    const b = sel ? ALT_BACKGROUNDS.find((x) => x.id === sel) : null;
    return b && b.key && this.meets(b.req) ? b.key : null;
  },

  /** Cambia la textura de la imagen de fondo de una escena si hay fondo alternativo elegido y cargado */
  applyBackground(scene, image) {
    try {
      const key = this.backgroundKey();
      if (!key || !image || !scene.textures.exists(key)) return false;
      image.setTexture(key);
      return true;
    } catch (err) {
      return false;
    }
  },

  // ---------------------------------------------------------------------------
  // Fénix compañero
  // ---------------------------------------------------------------------------
  hasPhoenix() {
    return (SaveManager.get().birds.unlocked || []).includes('phoenix');
  },

  companion() {
    return this.hasPhoenix() && ex().phoenixCompanion !== false;
  },

  setCompanion(on) {
    SaveManager.update((s) => {
      ex(s).phoenixCompanion = !!on;
    });
    EventBus.emit('exploration:changed', {});
    return this.companion();
  },

  /** Resumen para QA (__MB / pruebas) */
  state() {
    const e = ex();
    return {
      discoveries: this.discoveries(),
      badges: this.badges().filter((b) => b.got).map((b) => b.id),
      artifact: { fragments: this.count('fragments'), claimed: Object.keys(e.artifactClaimed || {}) },
      phoenix: this.hasPhoenix(),
      companion: this.companion(),
      tokens: this.tokens(),
      keys: this.keys(),
      legendaryChests: this.legendaryChests(),
      altBg: e.altBg || '',
      hintsRevealed: Object.keys(e.hints || {}).length,
    };
  },
};

// ---------------------------------------------------------------------------
// Conexión (una sola vez, al importarse)
// ---------------------------------------------------------------------------
let wired = false;
if (!wired) {
  wired = true;
  const resync = () => Exploration.sync();
  for (const ev of ['pickup:collected', 'secretLevel:discovered', 'secretLevel:completed', 'encounter:seen', 'encounter:defeated', 'entrance:found', 'structure:destroyed', 'secret:found']) EventBus.on(ev, resync);
  EventBus.on('pickup:collected', (p = {}) => {
    if (p.type !== 'key') return;
    SaveManager.update((s) => {
      ex(s).keysFound = num(ex(s).keysFound) + 1;
    });
  });
  EventBus.on('answer', (a = {}) => {
    if (a.correct && a.mode !== 'training' && a.mode !== 'free') Exploration.noteCorrect();
  });
  // guardados que ya cumplían algo (migrados o editados): al arrancar, sin avisos
  if (typeof setTimeout === 'function') setTimeout(() => Exploration.sync({ quiet: true }), 0);
  if (typeof window !== 'undefined') window.__MBExploration = Exploration; // QA
}

export default Exploration;

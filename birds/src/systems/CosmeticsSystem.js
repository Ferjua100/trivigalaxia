// Sistema de COSMÉTICOS en partida (dueño: agente cosmetics). Prioridad 10 en el bus.
// - Pájaros en espera y en el tirachinas: los viste ui/SkinRenderer.attachSkin (Bird lo llama al crearse)
//   → sombrero, accesorio, aspecto y aura. Este sistema solo cambia el aura a "modo vuelo".
// - onLaunch: estela de partículas equipada (trail_*) que sigue al pájaro durante el vuelo.
// - onBirdImpact: efecto de impacto equipado (impact_*) en el PRIMER choque fuerte de cada pájaro.
// - Exclusivos: concede los cosméticos de jefe / mundo / colección / logro al cumplirse (onBossDefeated,
//   onWin → result.rewards.push({type:'cosmetic', id, name, rarity, texture})).
// - destroy: limpia emisores (también al cerrar la escena).
// Rendimiento: como mucho MAX_TRAILS estelas vivas a la vez (los clones de Trío comparten el límite).
//
// API estática (la usan __MB.equip/giveAll, Tienda y Colección):
//   CosmeticsSystem.equip(birdId, slot, itemId|null) → true/false   (mantiene birds.selectedSkin para v1)
//   CosmeticsSystem.equipped(birdId) → {hat, accessory, skin, trail, impact}
//   CosmeticsSystem.giveAll()  ·  CosmeticsSystem.own(id)  ·  CosmeticsSystem.isOwned(id)
//   CosmeticsSystem.checkExclusives(ctx?) → ids concedidos

import { COSMETIC_SLOTS } from '../core/SaveManager.js';
import SaveManager from '../core/SaveManager.js';
import AudioManager from '../core/AudioManager.js';
import EventBus from '../core/EventBus.js';
import { COSMETICS, NEW_COSMETICS, getCosmetic, equip as equipItem, equipSet, equippedFor, own, isOwned } from '../data/cosmetics.js';
import { createTrail, playImpact, playLaunchBurst, fxQuality, setFxQuality, TRAIL_FX, IMPACT_FX } from '../ui/cosmetics/effects.js';
import { visibleEquipped } from '../ui/cosmetics/compat.js';
import { WORLDS, ENDGAME_WORLD_IDS } from '../data/worlds.js';
import { ascendedIndices } from '../data/levels/index.js';
import { RANKS } from '../data/profile.js';
import { worldStars, isWorldComplete, levelProgress } from '../ui/MapProgress.js';
import { getFinalLevelIndex } from '../data/levels/index.js';
import { distinctBossKinds } from '../progression/bossKinds.js';

const MAX_TRAILS = 4; // en tablet (fxQuality() < 1) son 3
const IMPACT_MIN_VREL = 3.2;
const BIRD_DEPTH = 14; // DEPTHS.bird

export default class CosmeticsSystem {
  static systemName = 'CosmeticsSystem';

  constructor(scene) {
    this.scene = scene;
    this.trails = new Map(); // bird → trail handle
    this.impacted = new Set();
    this.defeated = [];
  }

  create() {
    // conceder en silencio exclusivos ya merecidos (partidas guardadas antiguas)
    if (!this.scene.isTraining) CosmeticsSystem.checkExclusives();
  }

  // ---------------------------------------------------------------------------
  // Vuelo: aura en modo vuelo + estela
  // ---------------------------------------------------------------------------
  onLaunch(bird) {
    if (!bird) return;
    const h = bird.skin && typeof bird.skin.setFlying === 'function' ? bird.skin : null;
    if (h) h.setFlying(true);
    const eq = h ? h.equipped : equippedFor(bird.id);
    const item = eq && eq.trail ? getCosmetic(eq.trail) : null;
    if (!item || item.slot !== 'trail') return;
    if (this.trails.size >= (fxQuality() < 1 ? MAX_TRAILS - 1 : MAX_TRAILS)) {
      // recicla la estela más antigua
      const [oldBird, old] = this.trails.entries().next().value;
      old.stop();
      this.trails.delete(oldBird);
    }
    const t = createTrail(this.scene, bird.sprite, item.fx, { r: bird.radius, legendary: item.rarity === 'legendary', depth: BIRD_DEPTH - 0.5 });
    if (!t) return;
    t.bird = bird;
    t.started = this.scene.gameTime ?? this.scene.time.now;
    this.trails.set(bird, t);
    if (item.rarity === 'legendary' && !bird.isClone) AudioManager.play('cos_whoosh', { intensity: 0.7 });
    // 3.0: efecto de lanzamiento exclusivo de las estelas secretas de exploración (item.launch)
    if (item.launch && !bird.isClone) {
      try {
        playLaunchBurst(this.scene, bird.x, bird.y, item.fx, { r: bird.radius });
      } catch (e) {
        /* efecto opcional */
      }
    }
  }

  onBirdUpdate(bird, time) {
    const t = this.trails.get(bird);
    if (!t) return;
    t.update(bird.x, bird.y);
    // la estela se apaga poco después del primer impacto (o si el pájaro está congelado/detenido)
    if (bird.impacted && bird.impactTime != null && time - bird.impactTime > 280) this.stopTrail(bird);
  }

  onBirdImpact(bird, other, vRel, point) {
    if (!bird || this.impacted.has(bird) || !(vRel >= IMPACT_MIN_VREL)) return;
    if (other && other.kind === 'bird') return; // choques entre clones de Trío no cuentan
    const h = bird.skin && bird.skin.equipped ? bird.skin : null;
    const eq = h ? h.equipped : equippedFor(bird.id);
    const item = eq && eq.impact ? getCosmetic(eq.impact) : null;
    if (!item || item.slot !== 'impact') return;
    this.impacted.add(bird);
    this.impactCount = (this.impactCount || 0) + 1; // QA (__MB.cosmeticsState)
    this.lastImpact = item.id;
    const p = point && Number.isFinite(point.x) ? point : { x: bird.x, y: bird.y };
    try {
      playImpact(this.scene, p.x, p.y, item.fx, { r: Math.max(bird.radius, 22), legendary: item.rarity === 'legendary' && !bird.isClone });
    } catch (e) {
      console.warn('[CosmeticsSystem] impacto', e);
    }
  }

  onBirdFinished(bird) {
    this.stopTrail(bird);
    this.impacted.delete(bird);
  }

  stopTrail(bird) {
    const t = this.trails.get(bird);
    if (!t) return;
    t.stop();
    this.trails.delete(bird);
  }

  destroy() {
    for (const t of this.trails.values()) t.destroy();
    this.trails.clear();
    this.impacted.clear();
  }

  // ---------------------------------------------------------------------------
  // Exclusivos
  // ---------------------------------------------------------------------------
  onBossDefeated(boss) {
    if (boss && boss.bossType) this.defeated.push(boss.bossType);
  }

  onWin(result) {
    if (this.scene.isTraining || !result) return;
    const granted = CosmeticsSystem.checkExclusives({ result, defeated: this.defeated });
    if (!Array.isArray(result.rewards)) result.rewards = [];
    for (const id of granted) {
      const it = getCosmetic(id);
      result.rewards.push({ type: 'cosmetic', id, name: it.name, rarity: it.rarity, slot: it.slot, texture: it.texture || `cos_${id}` });
    }
  }

  /**
   * Revisa los cosméticos exclusivos y concede los que ya se cumplen.
   * ctx = {result (de onWin, aún sin guardar), defeated: [bossType] de esta partida}
   * @returns {string[]} ids concedidos ahora
   */
  static checkExclusives(ctx = {}) {
    const res = ctx.result || null;
    const defeatedNow = new Set(ctx.defeated || []);
    const s = SaveManager.get();
    const bd = (s.collection && s.collection.bossesDefeated) || {};
    const campaign = res && (!res.mode || res.mode === 'campaign');
    // estrellas totales (+ mejora del nivel recién ganado, que aún no está guardada)
    let stars = 0;
    for (const w of WORLDS) stars += worldStars(w.id);
    if (campaign && res.worldId != null) {
      const prev = (levelProgress(res.worldId, res.levelIndex) || {}).stars || 0;
      stars += Math.max(0, Math.min(3, res.stars || 0) - prev);
    }
    // jefes distintos como en el Álbum: las claves 'level:*' del jefe v1 cuentan UNA sola vez
    const bossKinds = distinctBossKinds(bd, defeatedNow);
    const worldDone = (wid) => isWorldComplete(wid) || (campaign && Number(res.worldId) === Number(wid) && res.levelIndex === getFinalLevelIndex(wid));
    const out = [];
    for (const it of NEW_COSMETICS) {
      const ex = it.exclusive;
      if (!ex || isOwned(it.id)) continue;
      let ok = false;
      if (ex.req && ex.req.kind && ex.source !== 'exploration') ok = CosmeticsSystem.meetsReq(ex.req, { defeatedNow, worldDone });
      else if (ex.source === 'boss') ok = defeatedNow.has(ex.bossType) || (bd[ex.bossType] || 0) > 0;
      else if (ex.source === 'world') ok = worldDone(ex.world);
      else if (ex.source === 'collection') ok = bossKinds.size >= (ex.bosses || 5);
      else if (ex.source === 'achievement') ok = stars >= (ex.stars || 100);
      if (ok && own(it.id)) out.push(it.id);
    }
    return out;
  }

  /**
   * 4.0: ¿se cumple el requisito de un exclusivo del endgame? (data/cosmetics/v4.js → exclusive.req). Lee solo el
   * guardado, así vale lo consiga quien lo consiga (jefes, mundos, ascendidos, Torre, Supervivencia, rangos).
   */
  static meetsReq(req, { defeatedNow = new Set(), worldDone = isWorldComplete } = {}) {
    const s = SaveManager.get();
    const eg = s.endgame || {};
    const ascDone = (w) => {
      const total = ascendedIndices(w).length;
      const lv = ((eg.ascended || {})[w] || {}).levels || {};
      return total > 0 && Object.values(lv).filter((l) => l && l.done).length >= total;
    };
    switch (req.kind) {
      case 'boss': {
        const a = ((s.album || {}).bossWins || {})[req.id];
        const l = (eg.bossLairs || {})[req.id];
        const c = ((s.collection || {}).bossesDefeated || {})[req.id];
        return defeatedNow.has(req.id) || !!(a && a.wins > 0) || !!(l && l.wins > 0) || c > 0;
      }
      case 'world':
        return !!worldDone(req.id);
      case 'worlds2':
        return ENDGAME_WORLD_IDS.filter((w) => worldDone(w)).length >= (req.n || ENDGAME_WORLD_IDS.length);
      case 'ascended':
        return req.id != null ? ascDone(req.id) : ENDGAME_WORLD_IDS.filter(ascDone).length >= (req.n || ENDGAME_WORLD_IDS.length);
      case 'tower':
        return ((eg.tower || {}).bestFloor || 0) >= (req.floor || 1);
      case 'survival':
        return ((eg.survival || {}).bestWave || 0) >= (req.wave || 1);
      case 'rank': {
        const have = RANKS.findIndex((r) => r.id === ((eg.rank || {}).id || ''));
        const need = RANKS.findIndex((r) => r.id === req.id);
        return need >= 0 && have >= need;
      }
      default:
        return false;
    }
  }

  // --- API estática ---
  static equipped(birdId) {
    const e = equippedFor(birdId);
    const out = {};
    for (const s of COSMETIC_SLOTS) out[s] = e[s] || null;
    out.accessory = e.accessory || null; // alias 3.0 (primera sub-ranura ocupada)
    return out;
  }

  static equip(birdId, slot, itemId) {
    return equipItem(birdId, slot, itemId);
  }

  /** 4.0: equipa varias ranuras a la vez {ranura: id | null} (solo lo que se posee) → nº de ranuras cambiadas */
  static equipSet(birdId, slots) {
    return equipSet(birdId, slots);
  }

  /** 4.0: lo que SE VE de lo equipado tras las reglas de compatibilidad → {visible, hidden} */
  static visible(birdId) {
    return visibleEquipped(equippedFor(birdId));
  }

  static own(id) {
    return own(id);
  }

  static isOwned(id) {
    return isOwned(id);
  }

  static giveAll() {
    SaveManager.update((s) => {
      for (const c of COSMETICS) if (!s.cosmetics.owned.includes(c.id)) s.cosmetics.owned.push(c.id);
      // también los aspectos v1 (Tienda/Colección v1 leen skins.owned)
      for (const c of COSMETICS) if (c.legacy && !s.skins.owned.includes(c.id)) s.skins.owned.push(c.id);
    });
    return true;
  }
}

// ---------------------------------------------------------------------------
// 4.0 — exclusivos del endgame fuera de onWin: cuando otro núcleo anuncia un hito (jefe, mundo, ascendido, guarida,
// Torre, Supervivencia, rango) se revisan los requisitos un momento DESPUÉS, para que quien entrega la recompensa
// con own(id) vaya primero. Lo concedido aquí se anuncia con 'cosmetics:granted' {ids}.
// ---------------------------------------------------------------------------
let pendingCheck = null;
function scheduleExclusives() {
  if (pendingCheck || typeof setTimeout === 'undefined') return;
  pendingCheck = setTimeout(() => {
    pendingCheck = null;
    try {
      const ids = CosmeticsSystem.checkExclusives();
      if (ids.length) EventBus.emit('cosmetics:granted', { ids });
    } catch (e) {
      console.warn('[CosmeticsSystem] exclusivos', e);
    }
  }, 1500);
}
for (const ev of ['boss:defeated', 'endgame:worldComplete', 'endgame:ascendedComplete', 'endgame:lairWin', 'tower:floor', 'tower:end', 'survival:wave', 'survival:end', 'profile:rank']) EventBus.on(ev, scheduleExclusives);

// Ganchos de QA (window.__MB) de los cosméticos 4.0
EventBus.on('qa:ready', (MB) => {
  if (!MB) return;
  Object.assign(MB, {
    /** equipSet('red', {hat: 'hat4_crystal', glasses: 'acc4_laser', …}) → ranuras cambiadas */
    equipSet: (birdId, slots) => CosmeticsSystem.equipSet(birdId, slots),
    /** lo que se ve y lo que queda tapado: {visible, hidden} */
    cosmeticsVisible: (birdId) => CosmeticsSystem.visible(birdId),
    /** catálogo 4.0 resumido: [{id, slot, rarity, price, exclusive, owned}] */
    cosmetics4: () => COSMETICS.filter((c) => /^(hat4|acc4|skin4|trail4|impact4|aura4|ex4)_/.test(c.id)).map((c) => ({ id: c.id, slot: c.slot, name: c.name, rarity: c.rarity, price: c.price ? c.price.coins : null, exclusive: c.exclusive ? c.exclusive.label : null, owned: isOwned(c.id) })),
    ownCosmetic: (id) => own(id),
    checkExclusives: () => CosmeticsSystem.checkExclusives(),
    fxQuality: (q) => (q === undefined ? fxQuality() : setFxQuality(q)),
    /** estelas / impactos registrados (ids de fx) */
    fxIds: () => ({ trails: Object.keys(TRAIL_FX), impacts: Object.keys(IMPACT_FX) }),
    /** estado de cosméticos de la partida en curso: piezas dibujadas por pájaro, estelas vivas y partículas vivas */
    cosmeticsState() {
      const g = MB.game && MB.game.scene.getScene('Game');
      const sys = g && g.systems && (g.systems.get ? g.systems.get('CosmeticsSystem') : null);
      const birds = (g ? [...new Set([g.slingshot && g.slingshot.bird, g.currentBird, ...(g.waitingBirds || []), ...(g.flyingBirds || [])].filter(Boolean))] : []).map((b) => ({ id: b.id, state: b.state, texture: b.sprite && b.sprite.texture.key, parts: b.skin && b.skin.items ? b.skin.items.map((i) => i.id) : [], hidden: b.skin && b.skin.hidden ? Object.keys(b.skin.hidden) : [], full: !!(b.skin && b.skin.fullSkin), aura: !!(b.skin && b.skin.auraItem) }));
      let particles = 0;
      const trails = sys ? sys.trails.size : 0;
      if (sys) for (const t of sys.trails.values()) for (const e of t.emitters) particles += e.getAliveParticleCount ? e.getAliveParticleCount() : 0;
      return { birds, trails, particles, impacts: sys ? sys.impactCount || 0 : 0, lastImpact: sys ? sys.lastImpact || null : null };
    },
  });
});

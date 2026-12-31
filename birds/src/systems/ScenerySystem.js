// ESCENARIO por nivel (3.0). Dueño: agente "scenery". Prioridad 5 (el primero del bus).
// Contrato: docs/V3_SPEC.md §7. Catálogo de escenarios: data/scenery.js.
//
// Qué hace:
//   prepareLevel → resuelve el escenario del nivel (level.scenery | el del fondo | el clásico del mundo) y, si
//                  el nivel no los fija, pone level.bg y level.ground ANTES de que GameScene cree fondo y suelo.
//   create       → monta encima: velo de fondo (legibilidad), bruma de horizonte (funde fondo y suelo), capas
//                  de profundidad con PARALLAX REAL, ambientes, tinte de luz, viñeta y resplandores.
//   update       → anima balanceos, flotaciones, resplandores y fundidos (sin tweens: nada que limpiar).
//   setScenery(id) → cambia de escenario EN CALIENTE con fundido (visor de QA y niveles por fases:
//                  `phases: [{…, scenery: 'volcano'}]` cambia el escenario al empezar esa fase).
//
// PARALLAX: cada capa usa scrollFactor = parallax; al moverse la cámara, las lejanas (< 1) se mueven menos
// y las de primer plano (> 1) más. `x` es la posición en PANTALLA con la cámara en 0.
// depth: 'far' (tras las nubes) | 'mid' (delante de las nubes) | 'near' (justo detrás del suelo) |
//        'ground' (sobre el suelo, detrás de los bloques) | 'front' (por delante del juego, debajo del HUD) | número.
//
// API (scene.systems.get('ScenerySystem')):
//   .id / .cfg                    escenario actual
//   .layers [{def, img}] · .ambients · .light · .glows
//   .addLayer(def) · .addAmbient(spec) · .setLight({color, alpha, blend}|null) · .setVignette(alpha|{alpha, color}|null)
//   .setBackdrop({color, alpha}|null) · .addGlow(def)
//   .setScenery(idOrCfg, {ms}) → true          .flash(color, ms)   destello de pantalla (descubrimientos)
//   .stats() → {id, bg, ground, layers, ambients:[tipos], glows, objects, particles}
//   ScenerySystem.force(id|null)   QA: todos los niveles siguientes usan ese escenario (__MB.setScenery)
//   ScenerySystem.setQuality('auto'|'high'|'low')   calidad automática: ver setQuality (__MB.sceneryQuality)

import AssetLoader from '../core/AssetLoader.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import { DEPTHS, GAME_W, GAME_H, GROUND_Y } from '../config/constants.js';
import { resolveScenery, getScenario } from '../data/scenery.js';
import { AMBIENTS } from './scenery/index.js';
import { hashString } from './util.js';

export const LAYER_DEPTHS = {
  far: DEPTHS.bg + 2, //      -88
  mid: DEPTHS.clouds + 5, //  -75
  near: DEPTHS.ground - 2, // -12
  ground: DEPTHS.slingBack - 2, // 3
  front: DEPTHS.fx + 8, //     38
};
const D_BACKDROP = DEPTHS.bg + 1; //      -89: sobre el fondo, detrás de todo lo demás
const D_HORIZON = DEPTHS.clouds + 6; //   -74: delante de las capas 'far' y 'mid', detrás de las 'near'
const D_LIGHT = DEPTHS.fx + 9; //          39
const BG_PARALLAX = 0.3;

let forced = null;
/** calidad: 'auto' (baja sola si el dispositivo no puede), 'high' (siempre todo) o 'low' (sin ambientes ni resplandores) */
let quality = 'auto';
/** en 'auto': true cuando ya se ha detectado que el dispositivo va justo (dura toda la sesión) */
let lowPower = false;
const LOW_FPS = 30; //      por debajo de esto...
const LOW_SECONDS = 6; //   ...durante estos segundos seguidos de juego, se quitan ambientes y resplandores
/** claves de los fondos horneados que siguen en memoria (máx. 2-3) */
const BAKED = [];

/** claves de las texturas de lejanía creadas (se conservan las últimas) */
const HAZED = [];

/**
 * Textura «de lejanía» de un decorado: el dibujo a media resolución, algo desenfocado y fundido con el color
 * de la bruma (`detail` = cuánto se conserva del dibujo: 0 = silueta plana, 1 = intacto). Así un árbol lejano
 * sigue siendo un árbol, no una mancha. Se crea una vez por (clave, color, detalle) y se reutiliza.
 */
function hazedKey(scene, key, color, detail, inUse) {
  const k = `schaze_${key}_${(color >>> 0).toString(16)}_${Math.round(detail * 100)}`;
  if (scene.textures.exists(k)) return k;
  try {
    const src = scene.textures.get(key).getSourceImage();
    const w = Math.max(2, Math.round(src.width / 2));
    const h = Math.max(2, Math.round(src.height / 2));
    const tex = scene.textures.createCanvas(k, w, h);
    const ctx = tex.getContext();
    if ('filter' in ctx) ctx.filter = 'blur(1px)';
    ctx.drawImage(src, 0, 0, w, h);
    if ('filter' in ctx) ctx.filter = 'none';
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = `rgba(${(color >> 16) & 255},${(color >> 8) & 255},${color & 255},${1 - detail})`;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
    tex.refresh();
    HAZED.push(k);
    // caché acotada: fuera las más antiguas que ya no use nadie
    for (let i = 0; HAZED.length > 10 && i < HAZED.length; ) {
      const old = HAZED[i];
      if (old === k || (inUse && inUse.has(old))) i++;
      else {
        if (scene.textures.exists(old)) scene.textures.remove(old);
        HAZED.splice(i, 1);
      }
    }
    return k;
  } catch (e) {
    return null;
  }
}

export default class ScenerySystem {
  static systemName = 'ScenerySystem';

  /** QA: fuerza un escenario en las próximas partidas (null = el de cada nivel) */
  static force(id) {
    forced = id && getScenario(id) ? id : null;
    return forced;
  }

  static get forced() {
    return forced;
  }

  /**
   * Calidad del decorado: 'auto' (por defecto), 'high' o 'low'. En 'auto', si la partida va por debajo de
   * 30 fps durante 6 s seguidos, se quitan los ambientes y resplandores (las capas y el fondo horneado no
   * cuestan) y así se queda el resto de la sesión. Devuelve {quality, lowPower}.
   */
  static setQuality(q) {
    if (q === 'auto' || q === 'high' || q === 'low') {
      quality = q;
      if (q !== 'auto') lowPower = false;
    }
    return { quality, lowPower };
  }

  static get isLow() {
    return quality === 'low' || (quality === 'auto' && lowPower);
  }

  constructor(scene) {
    this.scene = scene;
    this.layers = [];
    this.ambients = [];
    this.glows = [];
    this.fades = [];
    this.light = null;
    this.vignette = null;
    this.backdrop = null;
    this.horizon = null;
    this.cfg = null;
    this.id = null;
    this.phaseSeen = 0;
    this.t = 0;
  }

  // ---------------------------------------------------------------------------
  // Ganchos
  // ---------------------------------------------------------------------------
  prepareLevel(level, scene) {
    const worldBg = scene.world && scene.world.bg;
    let cfg = resolveScenery(level, worldBg);
    if (forced) {
      cfg = getScenario(forced);
      level.bg = cfg.bg;
      level.ground = cfg.ground || level.ground;
    }
    this.cfg = cfg;
    this.id = (cfg && cfg.id) || null;
    if (!cfg) return;
    if (!level.bg && cfg.bg) level.bg = cfg.bg;
    if (!level.ground && cfg.ground) level.ground = cfg.ground;
  }

  create(scene) {
    this.baseCloudAlpha = (scene.clouds || []).map((c) => c.alpha);
    if (this.cfg) this.build(this.cfg, false);
  }

  update(time, dt) {
    this.t += dt;
    const t = this.t / 1000;
    for (const a of this.ambients) if (a.update) a.update(this.t, dt);
    for (const l of this.layers) {
      const d = l.def;
      if (d.sway) l.img.rotation = Math.sin(t * (d.sway.speed ?? 0.6) + l.ph) * ((d.sway.amp ?? 1.2) * Math.PI) / 180;
      if (d.bob) l.img.y = l.y0 + Math.sin(t * (d.bob.speed ?? 0.5) * Math.PI + l.ph) * (d.bob.amp ?? 8);
    }
    for (const g of this.glows) g.img.alpha = g.fade * g.def.alpha * (1 - g.pulse + g.pulse * (0.5 + 0.5 * Math.sin(t * g.speed + g.ph)));
    if (this.fades.length) this.stepFades(dt);
    this.watchPhases();
    if (quality === 'auto' && !lowPower) this.watchFps(dt);
  }

  /** Calidad automática: si el dispositivo no llega, fuera ambientes y resplandores (ver setQuality) */
  watchFps(dt) {
    this.fpsClock = (this.fpsClock || 0) + dt;
    if (this.fpsClock < 1000) return;
    this.fpsClock = 0;
    const fps = this.scene.game.loop.actualFps;
    this.slowSeconds = fps < LOW_FPS ? (this.slowSeconds || 0) + 1 : 0;
    if (this.slowSeconds >= LOW_SECONDS && (this.ambients.length || this.glows.length)) {
      lowPower = true;
      this.dropEffects();
    }
  }

  /** Quita ambientes y resplandores (los emisores dejan morir sus partículas) */
  dropEffects() {
    for (const a of this.ambients) {
      try {
        if (a.emitter && a.emitter.stop) {
          a.emitter.stop();
          this.fades.push({ obj: a.emitter, hold: true, from: 1, to: 1, t: 0, ms: 13500, kill: true }); // se destruye cuando ya no queda ninguna
        } else if (a.destroy) a.destroy();
      } catch (e) {
        /* escena cerrándose */
      }
    }
    this.ambients = [];
    for (const g of this.glows) this.fadeOut(g.img, 600);
    this.glows = [];
  }

  destroy() {
    this.clear(true);
    this.fades = [];
    this.cfg = null;
    this.pendingScenery = null; // una carga de fondo en curso ya no debe aplicarse (la escena se reutiliza)
  }

  // ---------------------------------------------------------------------------
  // Montaje
  // ---------------------------------------------------------------------------
  build(cfg, fade) {
    const sc = this.scene;
    this.cfg = cfg;
    this.id = cfg.id || null;
    // nubes
    (sc.clouds || []).forEach((c, i) => {
      c.setVisible(cfg.clouds !== false);
      if (cfg.cloudTint != null) c.setTint(cfg.cloudTint);
      else c.clearTint();
      const base = (this.baseCloudAlpha && this.baseCloudAlpha[i]) ?? c.alpha;
      c.setAlpha(base * (cfg.cloudAlpha ?? 1));
    });
    // velo, bruma y viñeta: se HORNEAN en la textura del fondo (coste por frame: cero). Si no se puede
    // (sin canvas), se montan como capas.
    this.baked = cfg.bake === false ? false : this.bakeBackground(cfg);
    if (!this.baked) {
      this.setBackdrop(cfg.backdrop || null);
      this.setHorizon(cfg.horizon || null);
    }
    for (const l of cfg.layers || []) this.addLayer(l, fade);
    if (!ScenerySystem.isLow) {
      for (const a of cfg.ambient || []) this.addAmbient(a);
      for (const g of cfg.glows || []) this.addGlow(g, fade);
    }
    this.setLight(cfg.light || null);
    this.setVignette(this.baked ? null : cfg.vignette ?? null);
  }

  /**
   * Hornea en una copia del fondo: velo (backdrop), bruma de horizonte y viñeta. Así el escenario no añade
   * NINGUNA capa a pantalla completa (lo más caro en una tablet modesta) y la viñeta oscurece solo el
   * fondo, no las estructuras. Devuelve true si el fondo quedó horneado (o no hacía falta nada).
   */
  bakeBackground(cfg) {
    const sc = this.scene;
    const img = sc.bgImage;
    const b = cfg.backdrop && cfg.backdrop.alpha > 0 ? cfg.backdrop : null;
    const h = cfg.horizon && cfg.horizon.alpha > 0 ? cfg.horizon : null;
    const va = typeof cfg.vignette === 'number' ? cfg.vignette : cfg.vignette && cfg.vignette.alpha;
    const v = va > 0 ? { alpha: va, color: (cfg.vignette && cfg.vignette.color) ?? 0x0a0a1e } : null;
    if (!img || !img.scene || !sc.bgKey || !sc.textures.exists(sc.bgKey)) return false;
    if (!b && !h && !v) {
      if (img.texture.key !== sc.bgKey) img.setTexture(sc.bgKey);
      return true;
    }
    const key = `scbake_${sc.bgKey}_${hashString(JSON.stringify([b, h, v]))}`;
    try {
      if (!sc.textures.exists(key)) {
        const src = sc.textures.get(sc.bgKey).getSourceImage();
        const W = src.width;
        const H = src.height;
        const tex = sc.textures.createCanvas(key, W, H);
        const ctx = tex.getContext();
        const css = (c, a) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;
        ctx.drawImage(src, 0, 0);
        if (b) {
          // 'multiply' tiñe sin perder contraste (noche, atardecer, tormenta); normal = velo que lo suaviza
          if (b.blend === 'multiply') ctx.globalCompositeOperation = 'multiply';
          ctx.fillStyle = css(b.color ?? 0xffffff, b.alpha);
          ctx.fillRect(0, 0, W, H);
          ctx.globalCompositeOperation = 'source-over';
        }
        if (v) {
          // elipse: centro limpio, bordes y esquinas oscurecidos
          ctx.save();
          ctx.translate(W / 2, H * 0.52);
          ctx.scale(1, H / W);
          const g = ctx.createRadialGradient(0, 0, W * 0.3, 0, 0, W * 0.74);
          g.addColorStop(0, css(v.color, 0));
          g.addColorStop(0.6, css(v.color, v.alpha * 0.35));
          g.addColorStop(1, css(v.color, v.alpha));
          ctx.fillStyle = g;
          ctx.fillRect(-W, -W * 2, W * 2, W * 4);
          ctx.restore();
        }
        if (h) {
          // la bruma termina justo en el borde del suelo (el fondo no se mueve en vertical)
          const k = img.scaleY || 1;
          const y1 = (GROUND_Y + 4 - img.y) / k;
          const y0 = y1 - ((h.h ?? 120) + 14) / k;
          const g = ctx.createLinearGradient(0, y0, 0, y1);
          const c = h.color ?? 0xffffff;
          g.addColorStop(0, css(c, 0));
          g.addColorStop(0.55, css(c, h.alpha * 0.45));
          g.addColorStop(1, css(c, h.alpha));
          ctx.fillStyle = g;
          ctx.fillRect(0, y0, W, H - y0);
        }
        tex.refresh();
        BAKED.push(key);
      }
      img.setTexture(key);
      // solo se guardan los 2 últimos fondos horneados (el actual y el que se está fundiendo)
      const keep = new Set([key, ...this.fades.filter((f) => f.kill && f.obj && f.obj.texture).map((f) => f.obj.texture.key)]);
      for (let i = BAKED.length - 1, kept = 0; i >= 0; i--) {
        const k = BAKED[i];
        if (keep.has(k) || kept < 2) {
          kept++;
          continue;
        }
        if (sc.textures.exists(k)) sc.textures.remove(k);
        BAKED.splice(i, 1);
      }
      return true;
    } catch (e) {
      console.warn('[Scenery] no se pudo hornear el fondo', e);
      return false;
    }
  }

  /** Quita todo lo que montó build(). hard = destruir sin fundidos (cierre de escena) */
  clear(hard) {
    const kill = (o) => {
      try {
        if (o && o.destroy) o.destroy();
      } catch (e) {
        /* escena cerrándose */
      }
    };
    for (const a of this.ambients) kill(a);
    this.ambients = [];
    for (const l of this.layers) {
      if (hard) kill(l.img);
      else this.fadeOut(l.img, 450);
    }
    this.layers = [];
    for (const g of this.glows) kill(g.img);
    this.glows = [];
    for (const k of ['light', 'vignette', 'backdrop', 'horizon']) {
      kill(this[k]);
      this[k] = null;
    }
    if (hard) for (const f of this.fades) if (f.kill) kill(f.obj);
  }

  addLayer(def, fade = false) {
    const sc = this.scene;
    if (!def || !def.key) return null;
    PlaceholderFactory.ensure(sc, def.key);
    const depth = typeof def.depth === 'number' ? def.depth : LAYER_DEPTHS[def.depth || 'mid'] ?? LAYER_DEPTHS.mid;
    const o = def.origin || [0.5, 1];
    const alpha = def.alpha ?? 1;
    // capas lejanas: textura propia a media resolución, desenfocada y fundida con el color de la bruma
    const sil = def.silhouette != null ? hazedKey(sc, def.key, def.silhouette, def.detail ?? 0.42, this.texturesInUse()) : null;
    const img = sc.add
      .image(def.x || 0, def.y || 0, sil || def.key)
      .setOrigin(o[0], o[1])
      .setScale((def.scale ?? 1) * (sil ? 2 : 1))
      .setScrollFactor(def.parallax ?? 1, 1)
      .setDepth(depth)
      .setAlpha(fade ? 0 : alpha)
      .setFlipX(!!def.flipX);
    if (def.silhouette != null) {
      if (!sil) img.setTintFill(def.silhouette);
    } else if (def.tint != null) img.setTint(def.tint);
    const entry = { def, img, y0: img.y, ph: (this.layers.length * 1.7) % 6.28 };
    this.layers.push(entry);
    if (fade) this.fades.push({ obj: img, from: 0, to: alpha, t: 0, ms: 600 });
    return entry;
  }

  /** Texturas que usan las capas vivas o las que se están fundiendo (no se pueden liberar) */
  texturesInUse() {
    const set = new Set();
    for (const l of this.layers) if (l.img && l.img.texture) set.add(l.img.texture.key);
    for (const f of this.fades) if (f.obj && f.obj.texture) set.add(f.obj.texture.key);
    return set;
  }

  addAmbient(spec) {
    const cfg = typeof spec === 'string' ? { type: spec } : spec || {};
    const def = AMBIENTS[cfg.type];
    if (!def || typeof def.create !== 'function') {
      console.warn('[Scenery] ambiente desconocido:', cfg.type);
      return null;
    }
    try {
      const inst = def.create(this.scene, cfg) || {};
      inst.type = cfg.type;
      this.ambients.push(inst);
      return inst;
    } catch (e) {
      console.error('[Scenery] error al crear el ambiente', cfg.type, e);
      return null;
    }
  }

  /** Resplandor aditivo que late: {x, y, scale, color, alpha, parallax, pulse, speed, depth} */
  addGlow(def, fade = false) {
    const sc = this.scene;
    PlaceholderFactory.ensure(sc, 'sc_glow');
    const depth = typeof def.depth === 'number' ? def.depth : LAYER_DEPTHS[def.depth || 'far'] ?? LAYER_DEPTHS.far;
    const img = sc.add
      .image(def.x || 0, def.y || 0, 'sc_glow')
      .setScale(def.scale ?? 3)
      .setScrollFactor(def.parallax ?? BG_PARALLAX, 1)
      .setDepth(depth + 0.5)
      .setBlendMode('ADD')
      .setTint(def.color ?? 0xffffff)
      .setAlpha(0);
    const g = { def: { alpha: 0.25, ...def }, img, pulse: def.pulse ?? 0.25, speed: def.speed ?? 1, ph: this.glows.length * 2.3, fade: fade ? 0 : 1 };
    this.glows.push(g);
    if (fade) this.fades.push({ glow: g, from: 0, to: 1, t: 0, ms: 600 });
    return g;
  }

  rect(color, alpha, depth) {
    return this.scene.add.rectangle(0, 0, GAME_W, GAME_H, color ?? 0x000000, alpha).setOrigin(0).setScrollFactor(0).setDepth(depth);
  }

  /** Velo sobre el fondo (detrás del juego): baja contraste y saturación para que la estructura se lea */
  setBackdrop(b) {
    if (this.backdrop) this.backdrop.destroy();
    this.backdrop = null;
    if (!b || !(b.alpha > 0)) return null;
    this.backdrop = this.rect(b.color ?? 0xffffff, b.alpha, D_BACKDROP);
    return this.backdrop;
  }

  /** Bruma que funde el fondo con el borde del suelo */
  setHorizon(h) {
    if (this.horizon) this.horizon.destroy();
    this.horizon = null;
    if (!h || !(h.alpha > 0)) return null;
    PlaceholderFactory.ensure(this.scene, 'sc_haze');
    const hh = h.h ?? 120;
    this.horizon = this.scene.add
      .image(0, GROUND_Y - 10 - hh, 'sc_haze')
      .setOrigin(0)
      .setDisplaySize(GAME_W, hh + 14)
      .setScrollFactor(0)
      .setDepth(D_HORIZON)
      .setTint(h.color ?? 0xffffff)
      .setAlpha(h.alpha);
    return this.horizon;
  }

  /** Tinte de color a pantalla completa (null lo quita) */
  setLight(light) {
    if (this.light) this.light.destroy();
    this.light = null;
    if (!light || !(light.alpha > 0)) return null;
    const r = this.rect(light.color, light.alpha, D_LIGHT);
    if (light.blend && Phaser.BlendModes[light.blend] != null) r.setBlendMode(Phaser.BlendModes[light.blend]);
    this.light = r;
    return r;
  }

  /** Viñeta: bordes oscurecidos. v = alfa (0..1) o {alpha, color} */
  setVignette(v) {
    if (this.vignette) this.vignette.destroy();
    this.vignette = null;
    const alpha = typeof v === 'number' ? v : v && v.alpha;
    if (!(alpha > 0)) return null;
    PlaceholderFactory.ensure(this.scene, 'sc_vignette');
    this.vignette = this.scene.add
      .image(0, 0, 'sc_vignette')
      .setOrigin(0)
      .setDisplaySize(GAME_W, GAME_H)
      .setScrollFactor(0)
      .setDepth(D_LIGHT + 0.5)
      .setTint((v && v.color) ?? 0x0a0a1e)
      .setAlpha(alpha);
    return this.vignette;
  }

  // ---------------------------------------------------------------------------
  // Cambio de escenario en caliente
  // ---------------------------------------------------------------------------
  /**
   * Cambia a otro escenario (id del catálogo, clave de fondo u objeto escenario) con un fundido.
   * @returns {boolean} false si no existe
   */
  setScenery(idOrCfg, { ms = 700 } = {}) {
    const sc = this.scene;
    const cfg = typeof idOrCfg === 'string' ? getScenario(idOrCfg) : idOrCfg;
    if (!cfg) return false;
    // INTEGRACIÓN 3.0 (carga perezosa): si el fondo aún no está en memoria se carga y se repite el cambio
    if (cfg.bg && !AssetLoader.isReady(cfg.bg) && !AssetLoader.failed.includes(cfg.bg)) {
      const token = (this.pendingScenery = {});
      AssetLoader.ensure(sc, [cfg.bg]).then(() => {
        if (this.pendingScenery === token && sc.sys && sc.sys.isActive() && sc.systems && sc.systems.get('ScenerySystem') === this && sc.bgImage && sc.bgImage.scene) this.setScenery(idOrCfg, { ms });
      });
      return true;
    }
    this.pendingScenery = null;
    // fondo: se deja una copia del anterior encima y se funde
    if (cfg.bg && sc.bgImage && sc.bgImage.scene) {
      PlaceholderFactory.ensure(sc, cfg.bg);
      if (sc.textures.exists(cfg.bg) && cfg.bg !== sc.bgImage.texture.key) {
        const old = sc.bgImage;
        const ghost = sc.add.image(old.x, old.y, old.texture.key).setOrigin(0).setScale(old.scaleX, old.scaleY).setScrollFactor(BG_PARALLAX).setDepth(DEPTHS.bg + 0.5);
        this.fades.push({ obj: ghost, from: 1, to: 0, t: 0, ms, kill: true });
        const src = sc.textures.get(cfg.bg).getSourceImage();
        const needW = GAME_W + (sc.maxScrollX ?? 800) * BG_PARALLAX + 20;
        const scale = Math.max(GAME_H / src.height, needW / src.width);
        old.setTexture(cfg.bg).setScale(scale).setPosition(0, -(src.height * scale - GAME_H) * 0.6);
        sc.bgKey = cfg.bg;
      }
    }
    // suelo
    if (cfg.ground && sc.groundSprite && sc.groundSprite.scene) {
      PlaceholderFactory.ensure(sc, cfg.ground);
      if (sc.textures.exists(cfg.ground)) {
        sc.groundSprite.setTexture(cfg.ground);
        this.groundKey = cfg.ground;
      }
    }
    this.clear(false);
    this.build(cfg, true);
    return true;
  }

  /** Destello de pantalla que se apaga solo (descubrimientos, cambio de fase) */
  flash(color = 0xffffff, ms = 500, alpha = 0.6) {
    const r = this.rect(color, alpha, D_LIGHT + 1).setBlendMode(Phaser.BlendModes.ADD);
    this.fades.push({ obj: r, from: alpha, to: 0, t: 0, ms, kill: true });
    return r;
  }

  fadeOut(obj, ms) {
    if (!obj || !obj.scene) return;
    this.fades.push({ obj, from: obj.alpha, to: 0, t: 0, ms, kill: true });
  }

  stepFades(dt) {
    for (const f of this.fades) {
      f.t += dt;
      const k = Math.min(1, f.t / f.ms);
      const v = f.from + (f.to - f.from) * k;
      if (f.glow) f.glow.fade = v;
      else if (!f.hold && f.obj && f.obj.scene) f.obj.setAlpha(v);
      if (k >= 1) {
        f.done = true;
        if (f.kill && f.obj && f.obj.scene) f.obj.destroy();
      }
    }
    this.fades = this.fades.filter((f) => !f.done);
  }

  /** Niveles por fases: si la fase que empieza declara `scenery`, se cambia el escenario */
  watchPhases() {
    const lv = this.scene.level;
    if (!lv || !Array.isArray(lv.phases) || !lv.phases.length) return;
    if (this.phaseMech === undefined) {
      const ms = this.scene.systems.get('MechanicsSystem');
      const list = ms && ms.get ? ms.get('phases') : null;
      this.phaseMech = (list && list[0]) || null;
    }
    const cur = this.phaseMech ? this.phaseMech.current : 0;
    if (typeof cur !== 'number' || cur === this.phaseSeen) return;
    this.phaseSeen = cur;
    const ph = this.phaseMech.list ? this.phaseMech.list[cur] : null;
    if (ph && ph.scenery) this.setScenery(ph.scenery);
  }

  // ---------------------------------------------------------------------------
  // QA
  // ---------------------------------------------------------------------------
  stats() {
    const sc = this.scene;
    let objects = this.layers.length + this.glows.length + this.fades.filter((f) => f.kill).length;
    let particles = 0;
    for (const k of ['light', 'vignette', 'backdrop', 'horizon']) if (this[k]) objects++;
    for (const a of this.ambients) {
      objects += a.objects ? a.objects() : 1;
      if (a.emitter && a.emitter.getAliveParticleCount) particles += a.emitter.getAliveParticleCount();
    }
    return {
      id: this.id,
      bg: sc.bgKey || null,
      ground: this.groundKey || (sc.level && sc.level.ground) || (sc.world && sc.world.ground) || null,
      layers: this.layers.length,
      ambients: this.ambients.map((a) => a.type),
      glows: this.glows.length,
      objects,
      particles,
      sceneObjects: sc.children.list.length,
      quality,
      lowPower,
      fps: Math.round(sc.game.loop.actualFps),
    };
  }
}

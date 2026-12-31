// AMBIENTES de escenario (dueño: agente "scenery"): id → fábrica. Registro para level.scenery.ambient.
//   miAmbiente: { create(scene, cfg) → { update?(time, dt), destroy() } }
// cfg = {} o lo que venga en la entrada ({type:'snow', density:1.5}). Reglas: barato (tablet modesta:
// un emisor con tope de partículas o ≤ 30 imágenes), sin cuerpos físicos, sin tweens (todo se anima en
// update o con el propio emisor) y destroy() lo limpia TODO.
//
// Catálogo (todos aceptan `density` y `tint`/`tints`; los que usan emisor aceptan `depth`):
//   fireflies  luciérnagas que vagan y parpadean          snow      nieve
//   embers     ascuas que suben desde el suelo            leaves    hojas que caen (tints)
//   petals     pétalos                                    dust      polvo dorado en suspensión
//   spores     esporas luminosas que flotan hacia arriba  motes     motas mágicas (tints)
//   glints     destellos de tesoro que aparecen y se van  rain      lluvia inclinada
//   sand       rachas de arena horizontales               steam     vapor que sube y se deshace
//   bubbles    burbujas (pantano, cala)                   stars     estrellas que titilan (+ fugaces)
//   rays       rayos de luz desde arriba                  fog       bancos de niebla a la deriva
//   aurora     aurora boreal ondulante
//
// Profundidades: el "tiempo" (nieve, lluvia, hojas) va por delante del juego pero es pequeño y translúcido;
// polvo, esporas, ascuas y vapor van DETRÁS de los bloques para no tapar nunca la estructura.

import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import { DEPTHS, GAME_W, GAME_H, GROUND_Y } from '../../config/constants.js';

const D_BEHIND = DEPTHS.blocks - 2; //   8: delante del suelo, detrás de bloques y enemigos
const D_SKY = DEPTHS.clouds + 2; //    -78: en el cielo, detrás del decorado medio
const D_NEAR = DEPTHS.ground - 1.5; // -11.5: justo detrás del suelo
const D_WEATHER = DEPTHS.fx - 1; //     29: por delante del juego (debajo de textos y HUD)

const tex = (scene, key) => PlaceholderFactory.ensure(scene, key);
const dens = (cfg) => Math.max(0.2, Math.min(3, cfg.density ?? 1));
const tintsOf = (cfg, def) => (cfg.tints ? cfg.tints : cfg.tint != null ? [cfg.tint] : def);
/** alfa de campana: 0 → 1 → 0 a lo largo de la vida de la partícula */
const bell = (max) => ({ onEmit: () => 0, onUpdate: (p, k, t) => Math.sin(t * Math.PI) * max });

/** Emisor pegado a la pantalla con tope de partículas; devuelve la instancia del ambiente */
function emitter(scene, key, conf, { depth = D_WEATHER, scroll = 0, advance = 4000 } = {}) {
  const em = scene.add.particles(0, 0, tex(scene, key), conf);
  em.setScrollFactor(scroll).setDepth(depth);
  if (advance) {
    try {
      em.fastForward(advance, 50); // que no empiece con la pantalla vacía
    } catch (e) {
      /* versión de Phaser sin fastForward */
    }
  }
  return {
    emitter: em,
    objects: () => 1,
    destroy() {
      em.destroy();
    },
  };
}

/** Partículas que flotan por toda la pantalla (polvo, esporas, motas, destellos) */
function floating(scene, cfg, o) {
  const k = dens(cfg);
  return emitter(
    scene,
    o.key,
    {
      x: { min: -40, max: GAME_W + 40 },
      y: { min: o.top ?? 120, max: o.bottom ?? GROUND_Y - 10 },
      lifespan: { min: o.life * 0.7, max: o.life * 1.3 },
      speedX: { min: o.vx[0], max: o.vx[1] },
      speedY: { min: o.vy[0], max: o.vy[1] },
      scale: { min: o.size[0], max: o.size[1] },
      alpha: bell(cfg.alpha ?? o.alpha),
      tint: tintsOf(cfg, o.tints),
      blendMode: o.blend || 'ADD',
      rotate: o.rotate ? { min: 0, max: 360 } : 0,
      frequency: o.freq / k,
      maxAliveParticles: Math.round(o.max * Math.min(1.5, k)),
    },
    { depth: cfg.depth ?? o.depth ?? D_BEHIND },
  );
}

export default {
  /** Luciérnagas: puntos de luz cálida que vagan y parpadean (parallax suave) */
  fireflies: {
    create(scene, cfg = {}) {
      PlaceholderFactory.ensure(scene, 'particle_spark');
      const n = Math.round(14 * dens(cfg));
      const flies = [];
      for (let i = 0; i < n; i++) {
        const f = scene.add
          .image(Math.random() * GAME_W * 1.4, 220 + Math.random() * (GROUND_Y - 300), 'particle_spark')
          .setDepth(D_BEHIND)
          .setScrollFactor(0.75)
          .setBlendMode('ADD')
          .setTint(cfg.tint ?? 0xfff59d)
          .setScale(0.5 + Math.random() * 0.5);
        f.ph = Math.random() * Math.PI * 2;
        f.sp = 0.4 + Math.random() * 0.6;
        f.bx = f.x;
        f.by = f.y;
        flies.push(f);
      }
      return {
        objects: () => flies.length,
        update(time) {
          const t = time / 1000;
          for (const f of flies) {
            f.x = f.bx + Math.sin(t * f.sp + f.ph) * 46;
            f.y = f.by + Math.cos(t * f.sp * 1.3 + f.ph) * 28;
            f.alpha = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.7 * f.sp + f.ph));
          }
        },
        destroy() {
          flies.forEach((f) => f.destroy());
          flies.length = 0;
        },
      };
    },
  },

  /** Nieve */
  snow: {
    create(scene, cfg = {}) {
      const key = scene.textures.exists('fx_snowflake') ? 'fx_snowflake' : 'sc_soft';
      const src = scene.textures.get(tex(scene, key)).getSourceImage();
      const k = 26 / Math.max(src.width, src.height);
      return emitter(scene, key, {
        x: { min: -100, max: GAME_W + 100 },
        y: -30,
        lifespan: 9000,
        speedY: { min: 60, max: 120 },
        speedX: { min: -30, max: 10 },
        scale: { min: k * 0.45, max: k },
        alpha: { min: 0.5, max: 0.95 },
        rotate: { min: 0, max: 360 },
        frequency: 260 / dens(cfg),
        maxAliveParticles: 40,
      }, { depth: cfg.depth ?? D_WEATHER, advance: 8000 });
    },
  },

  /** Ascuas que suben desde el suelo (volcán, forja) */
  embers: {
    create(scene, cfg = {}) {
      return emitter(scene, 'sc_soft', {
        x: { min: -40, max: GAME_W + 40 },
        y: { min: GROUND_Y - 20, max: GROUND_Y + 40 },
        lifespan: { min: 3800, max: 6500 },
        speedY: { min: -120, max: -45 },
        speedX: { min: -25, max: 35 },
        scale: { start: 0.55, end: 0.05 },
        alpha: { start: 0.95, end: 0 },
        tint: tintsOf(cfg, [0xff6a00, 0xffc93c, 0xff3d00, 0xffe08a]),
        blendMode: 'ADD',
        frequency: 170 / dens(cfg),
        maxAliveParticles: 34,
      }, { depth: cfg.depth ?? D_BEHIND });
    },
  },

  /** Hojas que caen en diagonal girando */
  leaves: {
    create(scene, cfg = {}) {
      return emitter(scene, cfg.key || 'sc_leaf', {
        x: { min: 0, max: GAME_W + 500 },
        y: -24,
        lifespan: 12000,
        speedY: { min: 55, max: 105 },
        speedX: { min: -85, max: -25 },
        scale: { min: 0.6, max: 1.15 },
        alpha: { min: 0.7, max: 0.95 },
        rotate: { start: 0, end: 540 },
        tint: tintsOf(cfg, [0x7cc65a, 0x4f9a3a, 0xc6d84a, 0xe0a83a]),
        frequency: 520 / dens(cfg),
        maxAliveParticles: 22,
      }, { depth: cfg.depth ?? D_WEATHER, advance: 9000 });
    },
  },

  /** Pétalos (jardín mágico) */
  petals: {
    create(scene, cfg = {}) {
      return emitter(scene, 'sc_petal', {
        x: { min: 0, max: GAME_W + 400 },
        y: -24,
        lifespan: 13000,
        speedY: { min: 40, max: 85 },
        speedX: { min: -70, max: -15 },
        scale: { min: 0.6, max: 1.1 },
        alpha: { min: 0.7, max: 0.95 },
        rotate: { start: 0, end: 420 },
        tint: tintsOf(cfg, [0xff9ec7, 0xffd1e6, 0xfff0a8, 0xc9a8ff]),
        frequency: 480 / dens(cfg),
        maxAliveParticles: 24,
      }, { depth: cfg.depth ?? D_WEATHER, advance: 9000 });
    },
  },

  /** Polvo dorado en suspensión (ruinas, templos, tesoros) */
  dust: {
    create: (scene, cfg = {}) => floating(scene, cfg, { key: 'sc_soft', life: 6500, vx: [-14, 14], vy: [-12, 6], size: [0.14, 0.4], alpha: 0.8, tints: [0xffe08a, 0xffc93c, 0xfff3c4], freq: 210, max: 30 }),
  },

  /** Esporas luminosas que flotan hacia arriba (pantano, cueva, planeta alienígena) */
  spores: {
    create: (scene, cfg = {}) => floating(scene, cfg, { key: 'sc_soft', life: 8000, vx: [-10, 10], vy: [-34, -10], size: [0.25, 0.7], alpha: 0.75, tints: [0x9dffb0, 0x6fe7ff, 0xd0a8ff], freq: 260, max: 28, top: 260 }),
  },

  /** Motas mágicas (biblioteca encantada, torre, observatorio) */
  motes: {
    create: (scene, cfg = {}) => floating(scene, cfg, { key: 'sc_star4', life: 5200, vx: [-18, 18], vy: [-22, 4], size: [0.18, 0.5], alpha: 0.9, tints: [0xc79cff, 0x7dd8ff, 0xffffff], freq: 240, max: 24, rotate: true }),
  },

  /** Destellos de tesoro: brillan un instante y desaparecen */
  glints: {
    create: (scene, cfg = {}) => floating(scene, cfg, { key: 'sc_star4', life: 1500, vx: [0, 0], vy: [0, 0], size: [0.3, 0.75], alpha: 1, tints: [0xfff3b0, 0xffd54f, 0xffffff], freq: 300, max: 9, top: cfg.top ?? 430, bottom: cfg.bottom ?? GROUND_Y - 30, rotate: true }),
  },

  /** Lluvia inclinada */
  rain: {
    create(scene, cfg = {}) {
      return emitter(scene, 'sc_drop', {
        x: { min: 0, max: GAME_W + 360 },
        y: -40,
        lifespan: 1050,
        speedY: { min: 850, max: 1050 },
        speedX: { min: -260, max: -200 },
        scaleX: 1,
        scaleY: { min: 0.8, max: 1.4 },
        rotate: 14,
        alpha: { min: 0.25, max: 0.55 },
        tint: tintsOf(cfg, [0xcfe8ff]),
        frequency: 26 / dens(cfg),
        maxAliveParticles: 46,
      }, { depth: cfg.depth ?? D_WEATHER, advance: 1200 });
    },
  },

  /** Rachas de arena / viento */
  sand: {
    create(scene, cfg = {}) {
      return emitter(scene, 'sc_streak', {
        x: -120,
        y: { min: 260, max: GROUND_Y - 10 },
        lifespan: { min: 3600, max: 5200 },
        speedX: { min: 360, max: 560 },
        speedY: { min: -14, max: 14 },
        scaleX: { min: 0.8, max: 1.8 },
        scaleY: { min: 0.5, max: 1 },
        alpha: bell(cfg.alpha ?? 0.4),
        tint: tintsOf(cfg, [0xffe8b8, 0xf2c46d]),
        frequency: 420 / dens(cfg),
        maxAliveParticles: 12,
      }, { depth: cfg.depth ?? D_BEHIND, advance: 3000 });
    },
  },

  /** Vapor que sube y se deshace (ciudad mecánica, forja, fumarolas) */
  steam: {
    create(scene, cfg = {}) {
      return emitter(scene, 'sc_puff', {
        x: { min: 0, max: GAME_W },
        y: { min: GROUND_Y - 30, max: GROUND_Y + 10 },
        lifespan: { min: 4200, max: 6000 },
        speedY: { min: -70, max: -36 },
        speedX: { min: -8, max: 22 },
        scale: { start: 0.45, end: 1.9 },
        alpha: { start: cfg.alpha ?? 0.38, end: 0 },
        tint: tintsOf(cfg, [0xffffff]),
        frequency: 560 / dens(cfg),
        maxAliveParticles: 12,
      }, { depth: cfg.depth ?? D_NEAR });
    },
  },

  /** Burbujas que suben desde el suelo */
  bubbles: {
    create(scene, cfg = {}) {
      return emitter(scene, 'sc_bubble', {
        x: { min: 0, max: GAME_W },
        y: { min: GROUND_Y - 10, max: GROUND_Y + 30 },
        lifespan: { min: 3500, max: 6000 },
        speedY: { min: -60, max: -28 },
        speedX: { min: -10, max: 10 },
        scale: { min: 0.35, max: 0.95 },
        alpha: bell(cfg.alpha ?? 0.8),
        tint: tintsOf(cfg, [0xb8ffcf, 0xd8fff0]),
        frequency: 520 / dens(cfg),
        maxAliveParticles: 12,
      }, { depth: cfg.depth ?? D_BEHIND });
    },
  },

  /** Estrellas que titilan en el cielo y, de vez en cuando, una fugaz */
  stars: {
    create(scene, cfg = {}) {
      tex(scene, 'sc_star4');
      tex(scene, 'sc_streak');
      const n = Math.round(20 * dens(cfg));
      const tints = tintsOf(cfg, [0xffffff, 0xcfe8ff, 0xfff3b0, 0xe0c8ff]);
      const list = [];
      for (let i = 0; i < n; i++) {
        const s = scene.add
          .image(Math.random() * (GAME_W + 200), 30 + Math.random() * (cfg.bottom ?? 420), 'sc_star4')
          .setScrollFactor(0.15)
          .setDepth(D_SKY)
          .setBlendMode('ADD')
          .setTint(tints[i % tints.length])
          .setScale(0.12 + Math.random() * 0.26);
        s.ph = Math.random() * 6.28;
        s.sp = 0.7 + Math.random() * 1.6;
        list.push(s);
      }
      let shoot = null;
      let next = 3000 + Math.random() * 5000;
      if (cfg.shooting !== false) {
        shoot = scene.add.image(0, 0, 'sc_streak').setScrollFactor(0).setDepth(D_SKY).setBlendMode('ADD').setVisible(false).setScale(2.2, 0.8).setRotation(0.5);
      }
      return {
        objects: () => list.length + (shoot ? 1 : 0),
        update(time, dt) {
          const t = time / 1000;
          for (const s of list) s.alpha = 0.35 + 0.65 * Math.abs(Math.sin(t * s.sp + s.ph));
          if (!shoot) return;
          if (shoot.visible) {
            shoot.life += dt;
            const k = shoot.life / 900;
            shoot.x += (dt / 1000) * 900;
            shoot.y += (dt / 1000) * 480;
            shoot.alpha = Math.sin(Math.min(1, k) * Math.PI);
            if (k >= 1) shoot.setVisible(false);
          } else {
            next -= dt;
            if (next <= 0) {
              next = 5000 + Math.random() * 7000;
              shoot.setPosition(100 + Math.random() * (GAME_W - 700), 40 + Math.random() * 160).setVisible(true).setAlpha(0);
              shoot.life = 0;
            }
          }
        },
        destroy() {
          list.forEach((s) => s.destroy());
          list.length = 0;
          if (shoot) shoot.destroy();
          shoot = null;
        },
      };
    },
  },

  /** Rayos de luz que bajan desde arriba y se mecen */
  rays: {
    create(scene, cfg = {}) {
      tex(scene, 'sc_ray');
      const n = Math.max(2, Math.min(3, Math.round((cfg.count ?? 3) * dens(cfg)))); // máx. 3: son grandes
      const from = cfg.from ?? 0.25; // posición horizontal (0..1) de donde nace la luz
      const list = [];
      for (let i = 0; i < n; i++) {
        const r = scene.add
          .image(GAME_W * from + (i - (n - 1) / 2) * 190 + 200, -40, 'sc_ray')
          .setOrigin(0.5, 0)
          .setScrollFactor(0.35)
          .setDepth(cfg.depth ?? D_NEAR)
          .setBlendMode('ADD')
          .setTint(cfg.tint ?? 0xfff3c4)
          .setScale(0.9 + (i % 2) * 0.4, (GAME_H * 0.86) / 512);
        r.base = (cfg.angle ?? 16) * (Math.PI / 180) + (i - (n - 1) / 2) * 0.09;
        r.ph = i * 1.7;
        r.max = (cfg.alpha ?? 0.22) * (0.7 + (i % 3) * 0.2);
        list.push(r);
      }
      return {
        objects: () => list.length,
        update(time) {
          const t = time / 1000;
          for (const r of list) {
            r.rotation = r.base + Math.sin(t * 0.22 + r.ph) * 0.035;
            r.alpha = r.max * (0.65 + 0.35 * Math.sin(t * 0.5 + r.ph));
          }
        },
        destroy() {
          list.forEach((r) => r.destroy());
          list.length = 0;
        },
      };
    },
  },

  /** Bancos de niebla a la deriva sobre el suelo */
  fog: {
    create(scene, cfg = {}) {
      tex(scene, 'sc_fog');
      const n = 2;
      const span = GAME_W + 900;
      const list = [];
      for (let i = 0; i < n; i++) {
        const f = scene.add
          .image((i / n) * span, (cfg.y ?? GROUND_Y - 70) + (i % 2) * 30, 'sc_fog')
          .setScrollFactor(0.6)
          .setDepth(cfg.depth ?? D_NEAR)
          .setTint(cfg.tint ?? 0xffffff)
          .setScale(2.6 + (i % 2) * 0.5, 1.4)
          .setAlpha((cfg.alpha ?? 0.5) * (0.75 + (i % 2) * 0.25));
        f.sp = (cfg.speed ?? 14) * (0.7 + (i % 3) * 0.3);
        list.push(f);
      }
      return {
        objects: () => list.length,
        update(time, dt) {
          for (const f of list) {
            f.x += (f.sp * dt) / 1000;
            if (f.x > span - 300) f.x -= span + 300;
          }
        },
        destroy() {
          list.forEach((f) => f.destroy());
          list.length = 0;
        },
      };
    },
  },

  /** Aurora boreal: bandas de luz que ondulan en lo alto */
  aurora: {
    create(scene, cfg = {}) {
      tex(scene, 'sc_fog');
      const tints = tintsOf(cfg, [0x5cffb0, 0x7dd8ff, 0xc79cff]);
      const list = tints.map((c, i) => {
        const a = scene.add
          .image(GAME_W * (0.3 + i * 0.25), 120 + i * 46, 'sc_fog')
          .setScrollFactor(0.12)
          .setDepth(D_SKY)
          .setBlendMode('ADD')
          .setTint(c)
          .setScale(3.4, 1.5)
          .setRotation(-0.1 + i * 0.08);
        a.ph = i * 2.1;
        a.bx = a.x;
        return a;
      });
      const max = cfg.alpha ?? 0.5;
      return {
        objects: () => list.length,
        update(time) {
          const t = time / 1000;
          for (const a of list) {
            a.alpha = max * (0.55 + 0.45 * Math.sin(t * 0.4 + a.ph));
            a.x = a.bx + Math.sin(t * 0.13 + a.ph) * 120;
            a.scaleY = 1.5 + Math.sin(t * 0.3 + a.ph) * 0.3;
          }
        },
        destroy() {
          list.forEach((a) => a.destroy());
          list.length = 0;
        },
      };
    },
  },
};

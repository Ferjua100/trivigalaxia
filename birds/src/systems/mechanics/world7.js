// Mecánicas del MUNDO 7 — El Reino de las Sombras (dueño: agente world7).
// Formato: type → { create(scene, cfg, level), update(time, dt), destroy(), ...ganchos del bus }.
// `this` es la instancia (this.scene, this.cfg, this.level, this.api). Se usan en level.mechanics:
//
//   darkness            Oscuridad mágica. Con linterna (por defecto): todo queda a oscuras salvo un círculo
//                       de luz alrededor del pájaro en vuelo (o del tirachinas); un ACIERTO enciende una
//                       "luz mágica" que lo ilumina todo unos segundos. Ojitos brillantes dan pistas.
//                       cfg {alpha=0.86, radius=230, revealMs=4200, revealAlpha=0.18, revealOnCorrect=true,
//                       lantern=true}. Con lantern:false (o alpha<0.4) es solo un velo oscuro (compatibilidad).
//   invisibleEnemy      Enemigos casi invisibles: se ven cerca del pájaro (radio de linterna) y unos segundos
//                       tras un acierto. Destellos de pista. Reciben daño igual (nada injusto).
//                       cfg {alpha=0.12, radius=240, revealMs=3600, types?:[...]}
//   vanishingPlatform   Plataformas de cristal de sombra (bloques con tag) que desaparecen y vuelven a
//                       aparecer en ciclo (parpadean antes de irse). Nunca reaparecen encima de algo.
//                       cfg {tag='w7_vanish', on=3400, off=2200, warn=900, stagger=0}
//                       Bloques: {m:'stone', static:true, invulnerable:true, tag:'w7_vanish', texture:'fx_w7_platform', phase?}
//   enchantedBlock      Bloques encantados (tag o estado 'enchanted'): brillan, aguantan más y se rompen con
//                       chispas mágicas. Los que levitan (bloque con move) caen PESADOS al romper su hechizo
//                       con un buen golpe. cfg {tag='w7_enchanted', heavy=2.5, structHeavy=1.3, awakenAt=7}
//   teleportBlock       Parejas de portales: el pájaro que entra en uno sale por el otro con la misma velocidad.
//                       cfg {pairs:[{a:{x,y}, b:{x,y}, color?}], radius=46, oneWay=false}
//   invertedGravityZone Zona donde todo flota hacia arriba (remolinos que suben). El pájaro se curva hacia
//                       arriba; bloques/enemigos que entran levitan cerca del techo de la zona.
//                       cfg {x, y, w, h, birdLift=1.7, hover=0.22, kinds}
//   shadowAmbience      Ambiente del mundo: nubes convertidas en niebla lila, decorado (farolas, lápidas
//                       simpáticas, setas, cristales, árboles) y luciérnagas. cfg {theme, props=true, motes=14}

import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import AudioManager from '../../core/AudioManager.js';
import { DEPTHS, GROUND_Y, WORLD_W, WORLD_H, SLING_X, SLING_Y } from '../../config/constants.js';

const M = () => Phaser.Physics.Matter.Matter;
const GRACE = 1700;
const STEP_G = 0.2778; // velocidad (px/paso) que suma la gravedad 1 en cada paso de 1/60 s (Matter, escala 0.001)
const sfx = (name, opts) => AudioManager.play(name, opts);
const ensure = (scene, ...keys) => keys.forEach((k) => PlaceholderFactory.ensure(scene, k));

// ---------------------------------------------------------------------------
// Sonidos de las mecánicas y del ambiente
// ---------------------------------------------------------------------------
AudioManager.registerSfx('w7_magic_light', function (k) {
  [784, 988, 1175, 1568].forEach((f, i) => this.tone({ freq: f, dur: 0.35, type: 'sine', vol: 0.09 * k, delay: i * 0.06 }));
  this.tone({ freq: 392, to: 784, dur: 0.6, type: 'triangle', vol: 0.05 * k });
});
AudioManager.registerSfx('w7_vanish', function (k) {
  this.tone({ freq: 1200, to: 400, dur: 0.35, type: 'sine', vol: 0.08 * k });
  this.noise({ dur: 0.25, vol: 0.06 * k, filter: 'highpass', freq: 5000 });
});
AudioManager.registerSfx('w7_appear', function (k) {
  this.tone({ freq: 400, to: 1200, dur: 0.3, type: 'sine', vol: 0.08 * k });
});
AudioManager.registerSfx('w7_portal', function (k) {
  this.tone({ freq: 220, to: 1760, dur: 0.28, type: 'sine', vol: 0.12 * k });
  this.tone({ freq: 1760, to: 440, dur: 0.3, type: 'triangle', vol: 0.06 * k, delay: 0.2 });
  this.noise({ dur: 0.3, vol: 0.08 * k, filter: 'bandpass', freq: 2500, q: 4 });
});
AudioManager.registerSfx('w7_magic_break', function (k) {
  for (let i = 0; i < 7; i++) this.tone({ freq: 1600 + i * 240, dur: 0.12, type: 'sine', vol: 0.06 * k, delay: i * 0.03 });
});
AudioManager.registerSfx('w7_spell_broken', function (k) {
  this.tone({ freq: 880, to: 220, dur: 0.5, type: 'triangle', vol: 0.12 * k });
  this.noise({ dur: 0.3, vol: 0.12 * k, filter: 'bandpass', freq: 1500, q: 2 });
});
AudioManager.registerSfx('w7_whoosh_up', function (k) {
  this.noise({ dur: 0.45, vol: 0.1 * k, filter: 'bandpass', freq: 500, to: 2500, q: 2 });
});

/** Profundidad de la oscuridad: por encima de bloques y enemigos, por debajo de la trayectoria y el pájaro */
const DARK_DEPTH = DEPTHS.enemies + 0.6;

/** Pájaro que lleva la "linterna": el principal en vuelo, otro en vuelo o null */
function leadBird(api) {
  return api.currentBird() || api.birds()[0] || null;
}

export default {
  // ===================================================================== OSCURIDAD
  darkness: {
    create(scene, cfg) {
      this.alpha = cfg.alpha ?? 0.86;
      this.lantern = cfg.lantern !== false && this.alpha >= 0.4;
      this.revealUntil = 0;
      this.objs = [];
      if (!this.lantern) {
        // velo oscuro simple (compatibilidad con la versión de la fundación)
        this.layer = scene.add.rectangle(0, 0, scene.scale.width, scene.scale.height, 0x0b0620, this.alpha).setOrigin(0).setScrollFactor(0).setDepth(90);
        return;
      }
      ensure(scene, 'fx_w7_dark', 'fx_w7_lightrim', 'fx_w7_eyes');
      this.radius = cfg.radius ?? 230;
      this.cur = this.alpha;
      // la máscara (512 px) tiene el centro transparente hasta ~0.55 y es opaca en el borde: D = diámetro mostrado
      this.D = (this.radius * 2) / 0.78;
      const c = scene.add.container(0, 0).setDepth(DARK_DEPTH);
      this.hole = scene.add.image(0, 0, 'fx_w7_dark').setDisplaySize(this.D, this.D);
      const col = 0x0b0620;
      // cuatro rectángulos alrededor del agujero (cubren todo el mundo visible)
      this.rects = [0, 1, 2, 3].map(() => scene.add.rectangle(0, 0, 10, 10, col, 1).setOrigin(0));
      c.add([this.hole, ...this.rects]);
      this.container = c;
      this.rim = scene.add.image(0, 0, 'fx_w7_lightrim').setDepth(DARK_DEPTH + 0.05).setBlendMode('ADD').setDisplaySize(this.D * 0.82, this.D * 0.82);
      this.light = { x: SLING_X + 40, y: SLING_Y - 40 };
      this.eyes = new Map();
      this.place();
    },
    place() {
      const { x, y } = this.light;
      const h = this.D / 2;
      const X0 = -800,
        X1 = WORLD_W + 800,
        Y0 = -1200,
        Y1 = WORLD_H + 600;
      this.hole.setPosition(x, y);
      const [t, b, l, r] = this.rects;
      t.setPosition(X0, Y0).setSize(X1 - X0, y - h - Y0 + 1);
      b.setPosition(X0, y + h - 1).setSize(X1 - X0, Y1 - (y + h) + 1);
      l.setPosition(X0, y - h).setSize(x - h - X0 + 1, this.D);
      r.setPosition(x + h - 1, y - h).setSize(X1 - (x + h) + 1, this.D);
      this.rim.setPosition(x, y);
    },
    onAnswer({ correct }) {
      if (!correct || this.cfg.revealOnCorrect === false) return;
      this.revealUntil = this.api.time + (this.cfg.revealMs ?? 4200);
      sfx('w7_magic_light');
      if (this.lantern) {
        this.api.burst('star', SLING_X, SLING_Y - 120, 14, 0xfff59d);
        this.api.floatText(SLING_X + 60, SLING_Y - 180, '¡Luz mágica!', { color: '#FFF59D', size: 34 });
      }
    },
    update(t, dt) {
      if (!this.lantern) return;
      // la linterna sigue al pájaro; sin pájaro vuelve al tirachinas
      const b = leadBird(this.api);
      const tx = b ? b.x : SLING_X + 40,
        ty = b ? b.y : SLING_Y - 40;
      const k = b ? 0.5 : Math.min(1, dt / 300);
      this.light.x += (tx - this.light.x) * k;
      this.light.y += (ty - this.light.y) * k;
      const target = t < this.revealUntil ? this.cfg.revealAlpha ?? 0.18 : this.alpha;
      this.cur += (target - this.cur) * Math.min(1, dt / 350);
      this.container.setAlpha(this.cur);
      this.rim.setAlpha(Math.min(1, this.cur * 0.9));
      this.place();
      this.updateEyes(t);
    },
    /** Ojitos brillantes sobre la oscuridad: pista de dónde hay enemigos escondidos */
    updateEyes(t) {
      const show = Phaser.Math.Clamp((this.cur - 0.4) / 0.4, 0, 1);
      const alive = new Set();
      for (const e of this.api.enemies()) {
        if (e.kind === 'boss' || !e.sprite) continue;
        alive.add(e);
        let im = this.eyes.get(e);
        if (!im) {
          im = this.scene.add.image(e.x, e.y, 'fx_w7_eyes').setDepth(DARK_DEPTH + 0.1).setBlendMode('ADD');
          im.blinkAt = t + 1000 + Math.random() * 3000;
          im.ph = Math.random() * 6;
          this.eyes.set(e, im);
        }
        const d = Math.hypot(e.x - this.light.x, e.y - this.light.y);
        const lit = Phaser.Math.Clamp((d - this.radius * 0.7) / (this.radius * 0.5), 0, 1); // 0 = bajo la luz
        let sy = 1;
        if (t > im.blinkAt) {
          sy = 0.15;
          if (t > im.blinkAt + 140) im.blinkAt = t + 2000 + Math.random() * 3500;
        }
        const r = e.radius || 28;
        im.setPosition(e.sprite.x - r * 0.1, e.sprite.y - r * 0.2).setScale((r / 30) * 0.9, (r / 30) * 0.9 * sy);
        im.setAlpha(show * lit * (0.7 + 0.3 * Math.sin(t * 0.004 + im.ph)));
      }
      for (const [e, im] of this.eyes) {
        if (alive.has(e)) continue;
        im.destroy();
        this.eyes.delete(e);
      }
    },
    debug() {
      return { cur: this.cur, light: this.light && { x: Math.round(this.light.x), y: Math.round(this.light.y) }, lantern: this.lantern };
    },
    destroy() {
      if (this.layer && this.layer.scene) this.layer.destroy();
      if (this.container && this.container.scene) this.container.destroy();
      if (this.rim && this.rim.scene) this.rim.destroy();
      if (this.eyes) for (const im of this.eyes.values()) im.scene && im.destroy();
    },
  },

  // ===================================================================== ENEMIGOS INVISIBLES
  invisibleEnemy: {
    create(scene, cfg) {
      this.revealUntil = 0;
      this.alphas = new Map();
      this.nextHint = 0;
    },
    affects(e) {
      if (e.dead || e.kind === 'boss' || e.w7Ghost) return false;
      if (this.cfg.types && !this.cfg.types.includes(e.type)) return false;
      // los que ya gestionan su propia invisibilidad no se tocan
      return !(e.behaviors || []).some((b) => b.id === 'invisible' || b.id === 'hider' || b.id === 'ghost');
    },
    onAnswer({ correct }) {
      if (!correct) return;
      this.revealUntil = this.api.time + (this.cfg.revealMs ?? 3600);
      sfx('w7_magic_light', { intensity: 0.6 });
    },
    update(t, dt) {
      const R = this.cfg.radius ?? 240;
      const low = this.cfg.alpha ?? 0.12;
      const birds = this.api.birds();
      const hint = t > this.nextHint;
      if (hint) this.nextHint = t + 260;
      for (const e of this.api.enemies()) {
        if (!this.affects(e)) continue;
        let target = low;
        if (t < this.revealUntil) target = 1;
        else {
          for (const b of birds) {
            const d = Math.hypot(b.x - e.x, b.y - e.y);
            target = Math.max(target, 1 - Phaser.Math.Clamp((d - R * 0.6) / (R * 0.4), 0, 1) * (1 - low));
          }
        }
        let a = this.alphas.has(e) ? this.alphas.get(e) : 1;
        a += (target - a) * Math.min(1, dt / 220);
        this.alphas.set(e, a);
        if (e.fx2) e.visualAlpha = a;
        else e.sprite.setAlpha(a);
        // destellos de pista mientras está escondido
        if (hint && a < 0.5 && Math.random() < 0.35) {
          const ang = Math.random() * Math.PI * 2;
          this.api.burst('spark', e.x + Math.cos(ang) * e.radius * 0.7, e.y + Math.sin(ang) * e.radius * 0.7, 1, 0xe1d5ff);
        }
      }
    },
    debug() {
      return [...this.alphas.entries()].filter(([e]) => !e.dead).map(([e, a]) => [e.type, +a.toFixed(2)]);
    },
    destroy() {
      for (const [e] of this.alphas) {
        if (e.dead || !e.sprite || !e.sprite.scene) continue;
        if (e.fx2) e.visualAlpha = 1;
        else e.sprite.setAlpha(1);
      }
    },
  },

  // ===================================================================== PLATAFORMAS QUE DESAPARECEN
  vanishingPlatform: {
    create(scene, cfg) {
      ensure(scene, 'fx_w7_platform');
      const tag = cfg.tag || 'w7_vanish';
      this.list = this.api
        .blocks()
        .filter((b) => b.tag === tag)
        .map((b, i) => ({ b, phase: b.def.phase ?? i * (cfg.stagger ?? 0), on: true, mask: b.body.collisionFilter.mask }));
      this.t0 = null;
    },
    update(t) {
      if ((this.scene.physTime || 0) < GRACE) return;
      if (this.t0 == null) this.t0 = t;
      const on = this.cfg.on ?? 3400,
        off = this.cfg.off ?? 2200,
        warn = this.cfg.warn ?? 900;
      for (const p of this.list) {
        const b = p.b;
        if (b.dead) continue;
        const k = (t - this.t0 + p.phase) % (on + off);
        if (k < on) {
          if (!p.on) this.appear(p);
          if (p.on) {
            // aviso: parpadea antes de desaparecer
            const blink = k > on - warn ? 0.55 + 0.45 * Math.cos((k - (on - warn)) * 0.03) : 1;
            if (!p.tween) b.sprite.setAlpha(blink);
          }
        } else if (p.on) this.vanish(p);
      }
    },
    vanish(p) {
      const b = p.b;
      p.on = false;
      b.body.collisionFilter.mask = 0;
      this.api.burst('star', b.x, b.y, 8, 0xd1b3ff);
      this.api.burst('spark', b.x, b.y, 6, 0x7df9ff);
      sfx('w7_vanish', { minGap: 0.2 });
      this.tweenAlpha(p, 0.16);
      // lo que estuviera apoyado encima (restos) debe caer: despertarlo
      const Q = M().Query;
      const bb = b.body.bounds;
      const hits = Q.region(this.scene.matter.world.localWorld.bodies, { min: { x: bb.min.x - 10, y: bb.min.y - 260 }, max: { x: bb.max.x + 10, y: bb.max.y + 10 } });
      for (const h of hits) if (h.isSleeping) M().Sleeping.set(h, false);
    },
    appear(p) {
      const b = p.b;
      // nunca reaparece encima de algo (evita empujones bruscos): espera a que el hueco esté libre
      const bb = b.body.bounds;
      const bodies = this.scene.matter.world.localWorld.bodies.filter((x) => x !== b.body && !x.isSensor && x.collisionFilter.mask !== 0);
      const hits = M().Query.region(bodies, { min: { x: bb.min.x + 1, y: bb.min.y + 1 }, max: { x: bb.max.x - 1, y: bb.max.y - 1 } });
      if (hits.some((h) => !(h.mbEntity && h.mbEntity.dead) && h.label !== 'zone')) return;
      p.on = true;
      b.body.collisionFilter.mask = p.mask;
      this.tweenAlpha(p, 1);
      this.api.burst('star', b.x, b.y, 6, 0xd1b3ff);
      sfx('w7_appear', { minGap: 0.2 });
    },
    tweenAlpha(p, a) {
      if (p.tween) p.tween.stop();
      p.tween = this.scene.tweens.add({ targets: p.b.sprite, alpha: a, duration: 260, onComplete: () => (p.tween = null) });
    },
    debug() {
      return this.list.map((p) => ({ on: p.on, mask: p.b.body.collisionFilter.mask }));
    },
  },

  // ===================================================================== BLOQUES ENCANTADOS
  enchantedBlock: {
    create(scene, cfg) {
      ensure(scene, 'fx_w7_rune');
      const tag = cfg.tag || 'w7_enchanted';
      this.list = this.api.blocks().filter((b) => b.tag === tag || b.hasState('enchanted'));
      this.awakened = 0;
      this.nextSpark = 0;
      const Body = M().Body;
      for (const b of this.list) {
        if (!b.hasState('enchanted')) b.setState('enchanted', true);
        b.w7Enchanted = true;
        // los de las torres pesan algo más (más daño al caer), los que levitan caen MUY pesados
        if (!b.body.isStatic && (cfg.structHeavy ?? 1.3) !== 1) Body.setDensity(b.body, b.mat.density * (cfg.structHeavy ?? 1.3));
        const prev = b.onDamage;
        b.onDamage = (amount, source) => {
          if (prev) {
            const r = prev(amount, source);
            if (typeof r === 'number') amount = r;
          }
          if (b.mover && !b.w7Awake && source && (source.type === 'bird' || source.type === 'explosion') && amount >= (cfg.awakenAt ?? 7)) this.awaken(b);
          return amount;
        };
      }
    },
    /** El hechizo de levitación se rompe: el bloque cae pesado */
    awaken(b) {
      b.w7Awake = true;
      this.api.defer(() => {
        if (b.dead) return;
        const Body = M().Body;
        b.mover = null;
        this.scene.movers = (this.scene.movers || []).filter((m) => m !== b);
        Body.setStatic(b.body, false);
        // un cuerpo creado estático no guarda masa/inercia "originales": se calculan aquí
        Body.setDensity(b.body, b.mat.density * (this.cfg.heavy ?? 2.5));
        Body.setInertia(b.body, (4 * b.body.mass * (b.w * b.w + b.h * b.h)) / 12); // misma escala de inercia (×4) que Matter
        Body.setAngularVelocity(b.body, 0);
        Body.setVelocity(b.body, { x: 0, y: 1 });
        this.awakened++;
        sfx('w7_spell_broken', { minGap: 0.2 });
        this.api.floatText(b.x, b.y - 40, '¡Hechizo roto!', { color: '#E1BEE7', size: 30 });
        this.api.burst('star', b.x, b.y, 12, 0xd1a8ff);
        if (this.scene.destruction) this.scene.destruction.wakeAll();
      });
    },
    update(t) {
      if (t < this.nextSpark || !this.list.length) return;
      this.nextSpark = t + 380;
      const alive = this.list.filter((b) => !b.dead);
      if (!alive.length) return;
      const b = alive[Math.floor(Math.random() * alive.length)];
      this.api.burst('spark', b.x + (Math.random() - 0.5) * b.w, b.y + (Math.random() - 0.5) * b.h, 1, 0xe1bee7);
    },
    onBlockBroken(block) {
      if (!block || !block.w7Enchanted) return;
      // se rompe con chispas mágicas
      this.api.burst('star', block.x, block.y, 14, 0xd1a8ff);
      this.api.burst('spark', block.x, block.y, 12, 0xb388ff);
      sfx('w7_magic_break', { minGap: 0.08 });
      const s = this.scene;
      for (let i = 0; i < 5; i++) {
        const r = s.add.image(block.x, block.y, 'fx_w7_rune').setDepth(DEPTHS.fx).setBlendMode('ADD').setScale(0.6);
        const a = (i / 5) * Math.PI * 2 + Math.random();
        s.tweens.add({ targets: r, x: block.x + Math.cos(a) * 70, y: block.y + Math.sin(a) * 70 - 20, alpha: 0, scale: 0.2, angle: 180, duration: 650, ease: 'Cubic.easeOut', onComplete: () => r.destroy() });
      }
    },
    debug() {
      return { count: this.list.filter((b) => !b.dead).length, awakened: this.awakened };
    },
  },

  // ===================================================================== PORTALES
  teleportBlock: {
    create(scene, cfg) {
      ensure(scene, 'fx_w7_portal');
      this.count = 0;
      this.portals = [];
      const R = cfg.radius ?? 46;
      const colors = [0xb388ff, 0x7df9ff, 0xff8ad8];
      (cfg.pairs || []).forEach((pair, i) => {
        const color = pair.color ?? colors[i % colors.length];
        const A = this.makePortal(pair.a, R, color);
        const B = this.makePortal(pair.b, R, color);
        A.other = B;
        B.other = cfg.oneWay || pair.oneWay ? null : A;
      });
    },
    makePortal(pos, R, color) {
      const s = this.scene;
      const p = { x: pos.x, y: pos.y, r: R };
      p.glow = s.add.image(pos.x, pos.y, 'fx_flash').setDepth(DEPTHS.blocks - 1).setBlendMode('ADD').setTint(color).setScale((R * 3.2) / 128).setAlpha(0.55);
      // cada pareja tiene su color (los niños ven qué portal lleva a cuál)
      const light = Phaser.Display.Color.IntegerToColor(color).lighten(25).color;
      p.img = s.add.image(pos.x, pos.y, 'fx_w7_portal').setDepth(DEPTHS.blocks - 0.6).setTint(light).setScale((R * 2.3) / 160);
      p.ring = s.add.image(pos.x, pos.y, 'fx_w7_portal').setDepth(DEPTHS.blocks - 0.7).setTint(color).setBlendMode('ADD').setScale((R * 2.6) / 160).setAlpha(0.6);
      s.tweens.add({ targets: p.img, angle: 360, duration: 2600, repeat: -1 });
      s.tweens.add({ targets: p.ring, angle: -360, duration: 4200, repeat: -1 });
      s.tweens.add({ targets: p.glow, alpha: 0.85, duration: 900, yoyo: true, repeat: -1 });
      p.zone = this.api.createZone({ x: pos.x, y: pos.y, radius: R * 0.8, kinds: ['bird'], onEnter: (e) => this.enter(e, p) });
      this.portals.push(p);
      return p;
    },
    enter(bird, from) {
      const to = from.other;
      const t = this.api.time;
      if (!to || bird.state !== 'flying' || !bird.body || (bird.w7TpLock && t < bird.w7TpLock)) return;
      bird.w7TpLock = t + 500;
      this.api.defer(() => {
        if (bird.state !== 'flying' || !bird.body) return;
        const Body = M().Body;
        const v = { x: bird.body.velocity.x, y: bird.body.velocity.y };
        this.api.burst('star', from.x, from.y, 10, 0xd1b3ff);
        Body.setPosition(bird.body, { x: to.x, y: to.y });
        Body.setVelocity(bird.body, v); // misma velocidad al salir
        this.api.burst('star', to.x, to.y, 12, 0xd1b3ff);
        this.api.burst('spark', to.x, to.y, 10, 0x7df9ff);
        for (const p of [from, to]) this.scene.tweens.add({ targets: p.img, scale: p.img.scale * 1.25, duration: 120, yoyo: true });
        sfx('w7_portal', { minGap: 0.1 });
        this.count++;
      });
    },
    debug() {
      return { count: this.count, portals: this.portals.length };
    },
    destroy() {
      for (const p of this.portals) {
        [p.img, p.ring, p.glow].forEach((o) => o && o.scene && o.destroy());
        if (p.zone) p.zone.destroy();
      }
      this.portals = [];
    },
  },

  // ===================================================================== ZONA DE GRAVEDAD INVERTIDA
  invertedGravityZone: {
    create(scene, cfg) {
      ensure(scene, 'fx_w7_column', 'fx_w7_swirl', 'fx_w7_arrow');
      const x = cfg.x ?? 1500,
        y = cfg.y ?? 500,
        w = cfg.w ?? 220,
        h = cfg.h ?? 420;
      Object.assign(this, { zx: x, zy: y, zw: w, zh: h, top: y - h / 2, bottom: y + h / 2 });
      this.floating = new Set();
      this.zone = this.api.createZone({ x, y, w, h, kinds: cfg.kinds || ['bird', 'enemy', 'block'], onEnter: (e) => this.enter(e), onStay: (e, z, dt) => this.stay(e, dt) });
      if (scene.destruction) scene.destruction.wakeAll();
      // visual: columna de luz + remolinos y flechas que suben
      this.col = scene.add.image(x, y, 'fx_w7_column').setDisplaySize(w, h).setDepth(DEPTHS.blocks - 2).setBlendMode('ADD');
      this.edge = scene.add.graphics().setDepth(DEPTHS.blocks - 1.5);
      this.edge.lineStyle(3, 0xb3e5fc, 0.55).strokeRoundedRect(x - w / 2, y - h / 2, w, h, 18);
      this.swirls = [];
      const n = Math.max(6, Math.round((w * h) / 16000));
      for (let i = 0; i < n; i++) {
        const s = scene.add.image(x, y, 'fx_w7_swirl').setDepth(DEPTHS.blocks - 1).setBlendMode('ADD').setTint(i % 2 ? 0xb388ff : 0x80d8ff);
        s.u = Math.random();
        s.v = Math.random();
        s.spin = (Math.random() - 0.5) * 0.01;
        this.swirls.push(s);
      }
      this.arrows = [-0.3, 0, 0.3].map((f, i) => scene.add.image(x + f * w, y, 'fx_w7_arrow').setDepth(DEPTHS.blocks - 1).setAlpha(0.5).setScale(0.8).setData('i', i));
    },
    enter(e) {
      if (e.kind === 'bird') sfx('w7_whoosh_up', { minGap: 0.4 });
    },
    stay(e, dt) {
      const body = e.body;
      if (!body || body.isStatic || body.ignoreGravity || (e.isMoving && e.isMoving === true)) return;
      const Body = M().Body;
      if (body.isSleeping) M().Sleeping.set(body, false);
      const g = (this.api.getGravity() || { y: 1 }).y;
      const step = Math.min(6, dt / 16.67);
      const v = body.velocity;
      if (e.kind === 'bird') {
        // gravedad invertida para el pájaro: su vuelo se curva hacia arriba
        Body.setVelocity(body, { x: v.x, y: v.y - STEP_G * g * (1 + (this.cfg.birdLift ?? 1.7)) * step });
        return;
      }
      // bloques y enemigos: levitan hacia una "línea de flotación" cerca del techo de la zona
      this.floating.add(e);
      const r = e.radius || 20;
      const yH = this.top + this.zh * (this.cfg.hover ?? 0.22) + r;
      const desired = Phaser.Math.Clamp((yH - body.position.y) * 0.03, -2.4, 2.4);
      const k = Math.min(1, 0.12 * step);
      Body.setVelocity(body, { x: v.x * 0.98, y: v.y - STEP_G * g * step + (desired - v.y) * k });
      Body.setAngularVelocity(body, body.angularVelocity * 0.94);
    },
    update(t, dt) {
      const { zx, zw, zh, top } = this;
      for (const s of this.swirls) {
        s.v -= dt / 2600;
        if (s.v < 0) {
          s.v = 1;
          s.u = Math.random();
        }
        s.setPosition(zx - zw / 2 + 20 + s.u * (zw - 40) + Math.sin(t * 0.002 + s.u * 9) * 10, top + s.v * zh);
        s.rotation += s.spin * dt;
        s.setAlpha(Math.sin(s.v * Math.PI) * 0.8);
      }
      for (const a of this.arrows) {
        const ph = ((t / 1400 + a.getData('i') / 3) % 1 + 1) % 1;
        a.y = top + zh * (0.85 - ph * 0.7);
        a.setAlpha(Math.sin(ph * Math.PI) * 0.6);
      }
      this.floating.forEach((e) => {
        if (e.dead || !this.zone.inside.has(e)) this.floating.delete(e);
      });
    },
    debug() {
      return { inside: this.zone ? this.zone.inside.size : 0, floating: this.floating.size };
    },
    destroy() {
      if (this.zone) this.zone.destroy();
      [this.col, this.edge, ...(this.swirls || []), ...(this.arrows || [])].forEach((o) => o && o.scene && o.destroy());
    },
  },

  // ===================================================================== AMBIENTE DEL MUNDO
  shadowAmbience: {
    create(scene, cfg) {
      const theme = cfg.theme || 'forest';
      // las nubes blancas de día se convierten en niebla lila nocturna
      for (const c of scene.clouds || []) c.setTint(0x9f8ad8).setAlpha(c.alpha * 0.4);
      this.objs = [];
      if (cfg.props !== false) {
        const SETS = {
          forest: [
            ['fx_w7_prop_lamp', 110, 0.8],
            ['fx_w7_prop_mushroom', 470, 0.9],
            ['fx_w7_prop_tree', 700, 0.85],
            ['fx_w7_prop_mushroom', 1000, 0.7],
            ['fx_w7_prop_tree', 2330, 0.9],
          ],
          castle: [
            ['fx_w7_prop_lamp', 110, 0.8],
            ['fx_w7_prop_fence', 520, 0.9],
            ['fx_w7_prop_lamp', 820, 0.85],
            ['fx_w7_prop_crystal', 1020, 0.7],
            ['fx_w7_prop_lamp', 2340, 0.85],
          ],
          graveyard: [
            ['fx_w7_prop_lamp', 110, 0.8],
            ['fx_w7_prop_tomb', 470, 0.8],
            ['fx_w7_prop_fence', 660, 0.9],
            ['fx_w7_prop_tomb', 900, 0.7],
            ['fx_w7_prop_mushroom', 1040, 0.7],
            ['fx_w7_prop_tomb', 2330, 0.8],
          ],
          tower: [
            ['fx_w7_prop_mushroom', 120, 0.6],
            ['fx_w7_prop_crystal', 480, 0.85],
            ['fx_w7_prop_lamp', 740, 0.85],
            ['fx_w7_prop_crystal', 980, 0.7],
            ['fx_w7_prop_crystal', 2330, 0.9],
          ],
          palace: [
            ['fx_w7_prop_lamp', 110, 0.8],
            ['fx_w7_prop_crystal', 450, 0.9],
            ['fx_w7_prop_fence', 640, 0.9],
            ['fx_w7_prop_crystal', 1000, 0.75],
            ['fx_w7_prop_crystal', 2340, 0.95],
          ],
        };
        for (const [key, x, s] of SETS[theme] || SETS.forest) {
          ensure(scene, key);
          this.objs.push(scene.add.image(x, GROUND_Y + 6, key).setOrigin(0.5, 1).setScale(s).setDepth(DEPTHS.ground + 1));
        }
      }
      // luciérnagas mágicas
      ensure(scene, 'fx_w7_mote');
      this.motes = [];
      const tints = [0xfff59d, 0x9fffe0, 0xffb3ff, 0xb388ff];
      for (let i = 0; i < (cfg.motes ?? 14); i++) {
        const m = scene.add.image(0, 0, 'fx_w7_mote').setDepth(DEPTHS.blocks - 2).setBlendMode('ADD').setTint(tints[i % tints.length]);
        m.hx = 80 + Math.random() * (WORLD_W - 160);
        m.hy = 260 + Math.random() * 480;
        m.ph = Math.random() * 10;
        m.sp = 0.4 + Math.random() * 0.6;
        this.motes.push(m);
      }
    },
    update(t) {
      // sonidos de ambiente muy suaves de vez en cuando (campanitas, búho, brisa)
      if (this.cfg.ambientSfx !== false) {
        if (this.nextSfx == null) this.nextSfx = t + 9000 + Math.random() * 6000;
        else if (t > this.nextSfx) {
          this.nextSfx = t + 14000 + Math.random() * 9000;
          sfx(['w7_chime', 'w7_owl', 'w7_wind'][Math.floor(Math.random() * 3)], { intensity: 0.6, minGap: 5 });
        }
      }
      for (const m of this.motes) {
        const k = t * 0.0006 * m.sp + m.ph;
        m.setPosition(m.hx + Math.sin(k) * 60 + Math.sin(k * 2.3) * 20, m.hy + Math.cos(k * 1.3) * 30);
        m.setAlpha(0.45 + 0.45 * Math.sin(t * 0.003 * m.sp + m.ph));
        m.setScale(0.7 + 0.3 * Math.sin(t * 0.002 + m.ph));
      }
    },
    destroy() {
      [...(this.objs || []), ...(this.motes || [])].forEach((o) => o && o.scene && o.destroy());
    },
  },
};

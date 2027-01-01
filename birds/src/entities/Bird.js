// Pájaro: sprite en espera/cargado y cuerpo físico circular al ser lanzado.
// Habilidades (tap durante el vuelo, una sola vez):
//   speed (Rayo)     → acelera y atraviesa madera/cristal/hielo durante un instante
//   split (Trío)     → se divide en 3 pájaros
//   explode (Bum)    → explosión radial (tap, o automática 2 s tras el primer impacto)
//   boomerang (Giro) → media vuelta invirtiendo vx
//   legendary (Áureo)→ daño x2 siempre + onda de choque dorada al tocar
// EXPANSIÓN 2.0: las habilidades viven en entities/abilities (registro); aquí solo se despachan.
// Ganchos del bus: onBirdSpawn, onLaunch, onBirdUpdate, onBirdImpact, onAbility, onBirdFinished.
// Estados: freeze(ms) (queda suspendido en el aire), slow(factor, ms).
// Campos útiles: pierceMaterials (materiales que atraviesa si piercing), gravityScale (ver abilities).
//
// EXPANSIÓN 2.0 — pájaros nuevos (def.anim en data/birds.js: Escarcha, Chispa, Sombra, Órbita, Cometa):
//  - Animación en espera (en la cola y en el tirachinas): respiración, PARPADEO (párpados dibujados
//    sobre los ojos de la textura, ver BIRD_EYES en core/procedural/birds2.js) y un gesto propio cada
//    pocos segundos (copitos, chispas, desvanecerse, lunas en órbita, brasas).
//  - Lanzamiento: estiramiento en la dirección del disparo + efecto/sonido propio (abilities onLaunch).
//  - def.gravityScale: escala de gravedad real del cuerpo (se aplica en cada paso de física y la
//    trayectoria prevista la usa vía bird.gravityScale).
//  - Ganchos de habilidad extra: onStep(bird, scene) en cada paso de física, onPierce(bird, block),
//    onFinish(bird). Limpiezas: bird.addCleanup(fn).
//  Los pájaros v1 NO tienen def.anim ni gravityScale → su comportamiento es idéntico al de la v1.
// Desbloqueo {type:'worldComplete'} (data/birds.js): syncBirdUnlocks() — al terminar un nivel y al arrancar.
// 3.0: gancho de habilidad onBeforeFinish(bird, scene) → true = el pájaro NO termina todavía (Fénix: renace).
//      El pájaro secreto (unlock {type:'artifact'}) lo concede progression/Exploration.js al completar el artefacto.

import { BIRDS, getBird } from '../data/birds.js';
import { DEPTHS, WORLD_W, WORLD_H, GROUND_Y } from '../config/constants.js';
import AudioManager from '../core/AudioManager.js';
import EventBus from '../core/EventBus.js';
import SaveManager from '../core/SaveManager.js';
import Progression from '../progression/Progression.js';
import { isWorldComplete } from '../ui/MapProgress.js';
import { BIRD_EYES } from '../core/procedural/birds2.js';
import { attachSkin } from '../ui/SkinRenderer.js';
import { getAbility } from './abilities/index.js';

const M = () => Phaser.Physics.Matter.Matter;

export const BIRD_FRICTION_AIR = 0.0006; // usado también por la predicción de trayectoria

export default class Bird {
  /**
   * @param {Phaser.Scene} scene
   * @param {string} id id del pájaro (data/birds.js)
   * @param {number} x
   * @param {number} y
   * @param {object} [opts] {clone:true para los hijos de Trío}
   */
  constructor(scene, id, x, y, opts = {}) {
    this.scene = scene;
    this.kind = 'bird';
    this.def = getBird(id);
    this.id = this.def.id;
    this.radius = opts.radius || this.def.radius;
    this.ability = opts.clone ? 'none' : this.def.ability;
    this.abilityDef = getAbility(this.ability);
    this.abilityActive = null;
    this.isClone = !!opts.clone;
    this.state = 'waiting'; // waiting | loaded | flying | done
    this.body = null;
    this.dead = false;
    this.abilityUsed = false;
    this.impacted = false;
    this.piercing = false;
    this.powered = false;
    this.baseDamageMult = this.abilityDef.baseDamageMult || 1;
    this.damageMult = this.baseDamageMult;
    this.pierceMaterials = this.abilityDef.pierceMaterials || null; // null → los de la v1
    this.slowSince = 0;
    this.lastTrail = null;
    this.cleanups = [];
    // escala de gravedad (Cometa): la usa Slingshot.predict y onPhysicsStep
    if (this.def.gravityScale) this.gravityScale = { x: 1, y: 1, ...this.def.gravityScale };

    const tex = opts.texture || this.def.texture;
    this.sprite = scene.add.image(x, y, tex).setDepth(DEPTHS.birdsWaiting);
    this.fitSprite();
    // aspecto equipado en la Colección/Tienda (color + accesorio que sigue al sprite)
    this.skin = null;
    if (!opts.texture) {
      try {
        this.skin = attachSkin(scene, this.sprite, this.id, this.radius);
      } catch (e) {
        this.skin = null;
      }
    }
    this.trailColor = (this.skin && this.skin.trail) ?? this.def.trailColor;
    this.squashT = 0;
    if (this.def.anim) this.setupIdle();
    if (scene.systems) scene.systems.call('onBirdSpawn', this);
  }

  /** Registra una función de limpieza (se llama al terminar o destruir el pájaro) */
  addCleanup(fn) {
    if (typeof fn === 'function') this.cleanups.push(fn);
  }

  runCleanups() {
    const list = this.cleanups;
    this.cleanups = [];
    for (const fn of list) {
      try {
        fn();
      } catch (e) {
        /* limpieza segura */
      }
    }
  }

  // ---------------------------------------------------------------------------
  // EXPANSIÓN 2.0: animación en espera de los pájaros nuevos (respirar, parpadear, gesto propio)
  // ---------------------------------------------------------------------------
  setupIdle() {
    const s = this.scene;
    const now = s.time.now;
    this.idle = {
      phase: Math.random() * Math.PI * 2,
      nextBlink: now + 900 + Math.random() * 2200,
      blinkStart: -1,
      nextMove: now + 1800 + Math.random() * 2600,
      moveStart: -1,
      nextEmber: now,
      eyes: this.eyeData(),
    };
    this.lidG = s.add.graphics().setDepth(this.sprite.depth + 0.002);
    this.idleG = s.add.graphics().setDepth(this.sprite.depth + 0.003);
    this.moons = [];
    if (this.def.anim === 'gravity') {
      for (let i = 0; i < 2; i++) this.moons.push(s.add.image(this.sprite.x, this.sprite.y, 'fx_bird_moon').setBlendMode('ADD').setScale(0.55 - i * 0.12));
    }
    this.idleTick = () => this.updateIdle();
    s.events.on('postupdate', this.idleTick);
    s.events.once('shutdown', () => this.stopIdle());
  }

  /** Datos de los ojos según la textura cargada (procedural 160×160 o arte del manifest del mismo tamaño) */
  eyeData() {
    // INTEGRACIÓN 2.0: con un aspecto cosmético la clave es 'bird_x__cos_<look>' (canvas del mismo tamaño
    // que la textura base): se usan los ojos de la textura base y se mira si ESA es arte o dibujo
    const full = this.sprite.texture.key;
    const key = full.split('__')[0];
    const d = BIRD_EYES[key];
    if (!d) return null;
    const src = this.sprite.texture.getSourceImage();
    const baseSrc = key !== full && this.scene.textures.exists(key) ? this.scene.textures.get(key).getSourceImage() : src;
    const isCanvas = typeof HTMLCanvasElement !== 'undefined' && baseSrc instanceof HTMLCanvasElement;
    const cand = isCanvas ? d.proc : d.art;
    if (!cand || src.width !== cand.w || src.height !== cand.h) return null;
    return cand;
  }

  stopIdle() {
    if (!this.idle) return;
    this.scene.events.off('postupdate', this.idleTick);
    this.idle = null;
    if (this.lidG) this.lidG.destroy();
    if (this.idleG) this.idleG.destroy();
    this.lidG = this.idleG = null;
    for (const m of this.moons || []) m.destroy();
    this.moons = [];
    if (this.sprite && this.sprite.scene) this.sprite.setScale(this.baseScale).setAlpha(1);
  }

  /** Punto local (relativo al centro del pájaro, sin rotar) → mundo, siguiendo la rotación del sprite */
  localToWorld(lx, ly) {
    const sp = this.sprite;
    const c = Math.cos(sp.rotation),
      sn = Math.sin(sp.rotation);
    return { x: sp.x + lx * c - ly * sn, y: sp.y + lx * sn + ly * c };
  }

  updateIdle() {
    const sp = this.sprite;
    const id = this.idle;
    if (!id || !sp || !sp.scene) return this.stopIdle();
    if (this.state !== 'waiting' && this.state !== 'loaded') return;
    const s = this.scene;
    const now = s.time.now;
    const r = this.radius;
    const anim = this.def.anim;
    // respiración
    const br = Math.sin(now * 0.0045 + id.phase) * 0.035;
    let sx = 1 + br,
      sy = 1 - br;
    let alpha = 1;
    // gesto propio cada pocos segundos
    if (now > id.nextMove && id.moveStart < 0) {
      id.moveStart = now;
      this.idleMoveStart(anim);
    }
    const mt = id.moveStart >= 0 ? (now - id.moveStart) / 700 : -1;
    if (mt >= 1) {
      id.moveStart = -1;
      id.nextMove = now + 2600 + Math.random() * 3200;
    }
    const g = this.idleG;
    g.clear();
    if (mt >= 0 && mt < 1) {
      const k = Math.sin(mt * Math.PI);
      if (anim === 'ice') {
        // tiritona de frío
        sx += Math.sin(now * 0.09) * 0.05 * k;
      } else if (anim === 'electric') {
        // chispazos en la cresta
        sx += (Math.random() - 0.5) * 0.06 * k;
        g.lineStyle(3, 0xfff59d, 0.95 * k);
        for (let j = 0; j < 2; j++) {
          const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6;
          const p0 = this.localToWorld(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8);
          let x = p0.x,
            y = p0.y;
          const pts = [{ x, y }];
          for (let q = 0; q < 3; q++) {
            x += Math.cos(a) * r * 0.25 + (Math.random() - 0.5) * r * 0.35;
            y += Math.sin(a) * r * 0.25 + (Math.random() - 0.5) * r * 0.35;
            pts.push({ x, y });
          }
          g.strokePoints(pts);
        }
      } else if (anim === 'ninja') {
        // se desvanece como una sombra y vuelve
        alpha = 1 - 0.7 * k;
        sy += 0.06 * k;
        sx -= 0.04 * k;
      } else if (anim === 'gravity') {
        // flota un poquito (se estira hacia arriba)
        sy += 0.08 * k;
        sx -= 0.04 * k;
      } else if (anim === 'meteor') {
        // se infla de calor
        sx += 0.07 * k;
        sy += 0.07 * k;
      } else if (anim === 'phoenix') {
        // aletea: se estira hacia arriba y se enciende
        sy += 0.09 * k;
        sx -= 0.05 * k;
      }
    }
    // lunas de Órbita, siempre girando
    if (this.moons.length) {
      const sp2 = mt >= 0 && mt < 1 ? 3 : 1;
      id.orbit = (id.orbit || 0) + 0.035 * sp2;
      this.moons.forEach((m, i) => {
        const a = id.orbit + i * Math.PI;
        const p = this.localToWorld(Math.cos(a) * r * 1.35, -r * 0.2 + Math.sin(a) * r * 0.4);
        m.setPosition(p.x, p.y).setDepth(Math.sin(a) > 0 ? sp.depth + 0.004 : sp.depth - 0.004);
      });
    }
    // brasas de Cometa, siempre subiendo
    // 3.0: chispas arcoíris del Fénix
    if (anim === 'phoenix' && now > id.nextEmber && s.textures.exists('fx_bird_ember')) {
      id.nextEmber = now + 320 + Math.random() * 300;
      const p = this.localToWorld(-r * 0.9 + (Math.random() - 0.5) * r * 0.5, -r * 0.5);
      const cols = [0xff5252, 0xffab40, 0xffee58, 0x69f0ae, 0x40c4ff, 0xb388ff];
      const im = s.add.image(p.x, p.y, 'fx_bird_ember').setDepth(this.sprite.depth + 0.005).setScale(0.5).setBlendMode('ADD').setTint(cols[Math.floor(Math.random() * cols.length)]);
      s.tweens.add({ targets: im, x: p.x - 14, y: p.y - 34, alpha: 0, scale: 0.2, duration: 700, ease: 'Sine.easeOut', onComplete: () => im.destroy() });
    }
    if (anim === 'meteor' && now > id.nextEmber && s.destruction) {
      id.nextEmber = now + 260 + Math.random() * 260;
      const p = this.localToWorld((Math.random() - 0.5) * r * 0.6, -r * 1.05);
      this.idleParticle('fx_bird_ember', p.x, p.y, { dy: -40 - Math.random() * 30, dx: (Math.random() - 0.5) * 20, scale: 0.5 + Math.random() * 0.3, ms: 650, add: true });
    }
    // parpadeo
    if (now > id.nextBlink && id.blinkStart < 0) id.blinkStart = now;
    let lid = 0;
    if (id.blinkStart >= 0) {
      const bt = (now - id.blinkStart) / 170;
      if (bt >= 1) {
        id.blinkStart = -1;
        // a veces parpadea dos veces seguidas
        id.nextBlink = now + (Math.random() < 0.25 ? 120 : 1800 + Math.random() * 3000);
      } else lid = Math.sin(bt * Math.PI);
    }
    if (lid > 0 && !id.eyes) sy *= 1 - 0.06 * lid; // sin datos de ojos: guiño de escala
    sp.setScale(this.baseScale * sx, this.baseScale * sy).setAlpha(alpha);
    this.drawLids(lid);
  }

  /** Dibuja los párpados (k = 0 abierto … 1 cerrado) sobre los ojos de la textura */
  drawLids(k) {
    const lg = this.lidG;
    const id = this.idle;
    if (!lg) return;
    lg.clear();
    const e = id && id.eyes;
    if (!e || k <= 0.02) return;
    const sp = this.sprite;
    lg.setPosition(sp.x, sp.y).setRotation(sp.rotation).setDepth(sp.depth + 0.002).setAlpha(sp.alpha);
    const ox = sp.originX * e.w,
      oy = sp.originY * e.h;
    for (const ey of e.eyes) {
      const cx = (ey.x - ox) * sp.scaleX,
        cy = (ey.y - oy) * sp.scaleY;
      const rx = ey.rx * sp.scaleX * 1.06,
        ry = ey.ry * sp.scaleY * 1.04;
      const h = ry * k; // semi-altura del párpado
      const top = cy - ry;
      lg.fillStyle(e.lid, 1);
      lg.fillEllipse(cx, top + h, rx * 2, h * 2 + 0.5);
      // línea de pestañas en el borde inferior del párpado
      const pts = [];
      for (let i = 0; i <= 10; i++) {
        const a = (i / 10) * Math.PI;
        pts.push({ x: cx + Math.cos(a) * rx, y: top + h + Math.sin(a) * h });
      }
      lg.lineStyle(Math.max(1.5, rx * 0.16), 0x1e1b2e, 0.9);
      lg.strokePoints(pts);
    }
  }

  /** Partícula sencilla para las animaciones de espera (se mueve y se desvanece) */
  idleParticle(tex, x, y, { dx = 0, dy = -30, scale = 0.6, ms = 600, add = false, rot = 0 } = {}) {
    const s = this.scene;
    const im = s.add.image(x, y, tex).setDepth(this.sprite.depth + 0.005).setScale(scale);
    if (add) im.setBlendMode('ADD');
    s.tweens.add({ targets: im, x: x + dx, y: y + dy, alpha: 0, scale: scale * 0.4, angle: rot, duration: ms, ease: 'Sine.easeOut', onComplete: () => im.destroy() });
  }

  idleMoveStart(anim) {
    const s = this.scene;
    const r = this.radius;
    if (anim === 'ice') {
      for (let i = 0; i < 4; i++) {
        const p = this.localToWorld((Math.random() - 0.5) * r * 2, -r * (0.6 + Math.random() * 0.8));
        this.idleParticle('fx_bird_snow', p.x, p.y, { dy: 30 + Math.random() * 20, dx: (Math.random() - 0.5) * 30, scale: 0.35 + Math.random() * 0.25, ms: 900, rot: 120 });
      }
    } else if (anim === 'electric') {
      if (s.destruction) s.destruction.burst('spark', this.sprite.x, this.sprite.y - r * 0.9, 4, 0xfff176);
    } else if (anim === 'ninja') {
      if (s.destruction) s.destruction.burst('dust', this.sprite.x, this.sprite.y, 4, 0x6a5a8a);
    } else if (anim === 'meteor') {
      if (s.destruction) s.destruction.burst('fire', this.sprite.x, this.sprite.y - r * 0.9, 5, 0xff9100);
    } else if (anim === 'phoenix') {
      if (s.destruction) s.destruction.burst('fire', this.sprite.x - r * 0.8, this.sprite.y - r * 0.4, 4, 0xffab40);
    }
  }

  fitSprite() {
    const src = this.sprite.texture.getSourceImage();
    const w = src.width || 100;
    const h = src.height || 100;
    this.baseScale = (this.radius * 2 * 1.18) / w;
    this.sprite.setScale(this.baseScale);
    // 3.0: arte con sombra de suelo dibujada debajo (Fénix): se recorta para que no vuele con ella.
    // Solo con la imagen del manifest (el dibujo por código no trae sombra).
    const cb = this.def.cropBottom;
    if (cb && typeof HTMLCanvasElement !== 'undefined' && !(src instanceof HTMLCanvasElement)) this.sprite.setCrop(0, 0, w, Math.round(h * (1 - cb)));
    const dispH = h * this.baseScale;
    this.sprite.setOrigin(0.5, Phaser.Math.Clamp(1 - (this.radius * 1.1) / dispH, 0.3, 0.7));
  }

  get x() {
    return this.body ? this.body.position.x : this.sprite.x;
  }
  get y() {
    return this.body ? this.body.position.y : this.sprite.y;
  }

  /** Disparo potenciado por racha: +20 % daño y aura */
  setPowered(on) {
    this.powered = on;
    this.damageMult = this.baseDamageMult * (on ? 1.2 : 1);
    if (on && !this.aura) {
      this.aura = this.scene.add.image(this.sprite.x, this.sprite.y, 'fx_flash').setDepth(DEPTHS.bird - 1).setBlendMode('ADD').setScale((this.radius * 3.2) / 128).setAlpha(0.7).setTint(0xffd54f);
      this.scene.tweens.add({ targets: this.aura, alpha: 0.35, duration: 400, yoyo: true, repeat: -1 });
    }
  }

  // ---------------------------------------------------------------------------
  // Lanzamiento
  // ---------------------------------------------------------------------------
  launch(vx, vy, x = this.sprite.x, y = this.sprite.y) {
    const s = this.scene;
    this.body = s.matter.add.circle(x, y, this.radius, {
      density: this.def.density,
      restitution: this.def.restitution,
      friction: 0.7,
      frictionStatic: 0.8,
      frictionAir: BIRD_FRICTION_AIR,
      label: 'bird',
    });
    this.body.mbEntity = this;
    M().Body.setVelocity(this.body, { x: vx, y: vy });
    M().Body.setAngularVelocity(this.body, 0.05);
    this.state = 'flying';
    this.launchTime = s.gameTime ?? s.time.now; // mismo reloj que update(time)
    if (this.def.anim) {
      // EXPANSIÓN 2.0: mira hacia donde vuela y se estira (los pájaros v1 no pasan por aquí)
      this.stopIdle();
      M().Body.setAngle(this.body, Math.atan2(vy, vx));
      M().Body.setAngularVelocity(this.body, 0.02);
      this.stretchUntil = this.launchTime + 260;
      AudioManager.play(`launch_${this.id}`, { intensity: 0.8 });
    }
    // gravedad propia y ganchos por paso de física (solo si el pájaro/habilidad lo necesita)
    if (this.gravityScale || this.abilityDef.onStep) {
      this.stepHandler = () => this.onPhysicsStep();
      s.matter.world.on('beforeupdate', this.stepHandler);
      const off = () => {
        try {
          s.matter.world.off('beforeupdate', this.stepHandler);
        } catch (e) {
          /* escena cerrada */
        }
      };
      this.addCleanup(off);
      s.events.once('shutdown', off);
    }
    this.sprite.setDepth(DEPTHS.bird);
    this.lastTrail = { x, y };
    s.flyingBirds.push(this);
    if (this.abilityDef.onLaunch) this.abilityDef.onLaunch(this, s);
    if (s.systems) s.systems.call('onLaunch', this);
  }

  /** Cada paso de física (EXPANSIÓN 2.0): gravedad extra (gravityScale) y onStep de la habilidad */
  onPhysicsStep() {
    const b = this.body;
    if (this.state !== 'flying' || !b) return;
    const gs = this.gravityScale;
    if (gs && !b.ignoreGravity && !b.isSleeping && !this.frozenUntil) {
      // Matter aplica gravedad×1; añadimos el resto para que el total sea gravedad×gravityScale
      const grav = this.scene.matter.world.engine.gravity;
      const k = grav.scale ?? 0.001;
      b.force.x += b.mass * grav.x * k * ((gs.x ?? 1) - 1);
      b.force.y += b.mass * grav.y * k * ((gs.y ?? 1) - 1);
    }
    if (this.abilityDef.onStep) this.abilityDef.onStep(this, this.scene);
  }

  // ---------------------------------------------------------------------------
  // Habilidades (registro entities/abilities: core.js = las 6 de la v1)
  // ---------------------------------------------------------------------------
  activateAbility() {
    if (this.state !== 'flying' || this.abilityUsed || this.frozen) return false;
    const s = this.scene;
    this.abilityUsed = true;
    let ok = false;
    try {
      ok = this.abilityDef.activate(this, s) !== false;
    } catch (e) {
      console.error('[Bird] error en la habilidad', this.ability, e);
    }
    if (ok) {
      this.abilityActive = this.ability;
      if (s.systems) s.systems.call('onAbility', this, this.ability);
    }
    return true;
  }

  detonate() {
    if (this.state !== 'flying') return;
    this.scene.destruction.explode(this.x, this.y, { radius: 230, force: 38, damage: 180, source: 'bird' });
    this.finish(true);
  }

  flashRing(tint, scale = 1.4) {
    const ring = this.scene.add.image(this.x, this.y, 'fx_ring').setDepth(DEPTHS.fx).setScale(0.3).setTint(tint);
    this.scene.tweens.add({ targets: ring, scale, alpha: 0, duration: 380, onComplete: () => ring.destroy() });
  }

  // ---------------------------------------------------------------------------
  // Choques (llamado por Destruction)
  // ---------------------------------------------------------------------------
  onImpact(vRel, other, point = null) {
    if (this.state !== 'flying') return;
    if (vRel > 2.2) {
      // aplastamiento elástico
      this.squashT = Math.min(1, vRel / 14);
      AudioManager.play('hit', { intensity: Math.min(1, vRel / 15), minGap: 0.08 });
      if (vRel > 7) this.scene.destruction.burst('feather', this.x, this.y, 4, this.def.color);
    }
    if (!this.impacted && other) {
      this.impacted = true;
      this.impactTime = this.scene.gameTime ?? this.scene.time.now;
      // Bum explota solo 2 s después del primer impacto si no se ha usado (abilities/core.js)
      if (!this.abilityUsed && this.abilityDef.onFirstImpact) this.abilityDef.onFirstImpact(this, this.scene);
    }
    if (this.abilityDef.onImpact) this.abilityDef.onImpact(this, vRel, other, point);
    const sys = this.scene.systems;
    if (sys) sys.call('onBirdImpact', this, other, vRel, point || { x: this.x, y: this.y });
  }

  onPierce(block = null) {
    // habilidad con perforación propia (Sombra): decide ella la velocidad y los efectos
    if (this.abilityDef.onPierce && this.abilityDef.onPierce(this, block) === true) return;
    const b = this.body;
    M().Body.setVelocity(b, { x: b.velocity.x * 0.92, y: b.velocity.y * 0.92 });
    this.scene.destruction.burst('spark', this.x, this.y, 5, 0xfff176);
  }

  // ---------------------------------------------------------------------------
  // Actualización por frame
  // ---------------------------------------------------------------------------
  update(time, dt = 16.67) {
    if (this.state === 'done') return;
    if (this.aura) this.aura.setPosition(this.sprite.x, this.sprite.y);
    if (this.state !== 'flying') return;
    const b = this.body;
    if (this.frozenUntil) this.updateFrozen(time);
    this.sprite.setPosition(b.position.x, b.position.y);
    this.sprite.rotation = b.angle;
    // squash & stretch
    if (this.squashT > 0) {
      this.squashT = Math.max(0, this.squashT - 0.06);
      const k = Math.sin(this.squashT * Math.PI) * 0.35;
      this.sprite.setScale(this.baseScale * (1 + k), this.baseScale * (1 - k));
    } else if (this.stretchUntil && time < this.stretchUntil) {
      // estiramiento del lanzamiento (pájaros 2.0)
      const k = (this.stretchUntil - time) / 260;
      this.sprite.setScale(this.baseScale * (1 + 0.3 * k), this.baseScale * (1 - 0.22 * k));
    } else this.sprite.setScale(this.baseScale);

    // estela de puntos (estilo clásico) + plumas ocasionales
    if (!this.impacted && this.lastTrail) {
      const d = Phaser.Math.Distance.Between(this.lastTrail.x, this.lastTrail.y, b.position.x, b.position.y);
      if (d > 26) {
        this.lastTrail = { x: b.position.x, y: b.position.y };
        if (this.scene.addTrailDot) this.scene.addTrailDot(b.position.x, b.position.y, this.piercing ? 0xfff176 : this.trailColor);
        if (Math.random() < 0.25) this.scene.destruction.burst('feather', b.position.x, b.position.y, 1, this.def.color);
      }
    }

    // fin del vuelo: parado tras impacto, demasiado tiempo o fuera del mundo
    const speed = Math.hypot(b.velocity.x, b.velocity.y);
    if (speed < 0.45) {
      if (!this.slowSince) this.slowSince = time;
    } else this.slowSince = 0;
    const out = b.position.x > WORLD_W + 100 || b.position.x < -150 || b.position.y > WORLD_H + 100;
    const stopped = this.slowSince && time - this.slowSince > 900;
    const tooLong = time - this.launchTime > 7500;
    const rolling = this.impacted && time - this.impactTime > 4500;
    if (this.abilityDef.onUpdate) this.abilityDef.onUpdate(this, time, dt);
    const sys = this.scene.systems;
    if (sys) sys.call('onBirdUpdate', this, time, dt);
    if (this.frozenUntil) return; // congelado: no termina por estar quieto
    if (out || stopped || tooLong || rolling) {
      // 3.0 (Fénix): la habilidad puede pedir "todavía no" (renace y sigue volando). Nunca fuera del mundo.
      if (!out && this.abilityDef.onBeforeFinish && this.abilityDef.onBeforeFinish(this, this.scene) === true) return;
      this.finish(!out);
    }
  }

  // ---------------------------------------------------------------------------
  // Estados (EXPANSIÓN 2.0): congelado / ralentizado
  // ---------------------------------------------------------------------------
  get frozen() {
    return !!this.frozenUntil;
  }

  /**
   * Suspende el pájaro en el aire durante ms (luego sigue con parte de su velocidad).
   * opts.visual=false: sin tinte ni anillo de hielo (p.ej. Órbita flotando); opts.resume: fracción de
   * la velocidad con la que sigue después (0.6 por defecto).
   */
  freeze(ms = 1200, opts = {}) {
    if (this.state !== 'flying' || !this.body) return false;
    const s = this.scene;
    const now = s.gameTime ?? s.time.now;
    if (!this.frozenUntil) {
      this.frozenVel = { x: this.body.velocity.x, y: this.body.velocity.y };
      this.frozenPos = { x: this.body.position.x, y: this.body.position.y };
      this.frozenResume = opts.resume ?? 0.6;
      this.body.ignoreGravity = true;
      if (opts.visual !== false) {
        this.sprite.setTint(0x9fe3ff);
        this.iceFx = s.add.image(this.x, this.y, 'fx_ring').setDepth(DEPTHS.bird + 1).setTint(0x9fe3ff).setScale((this.radius * 2.6) / 128).setAlpha(0.8);
      }
    }
    this.frozenUntil = now + ms;
    // los relojes de fin de vuelo no cuentan el tiempo congelado
    this.launchTime += ms;
    if (this.impactTime) this.impactTime += ms;
    if (s.flightStart != null) s.flightStart += ms;
    return true;
  }

  /** Termina ya la congelación (los relojes de fin de vuelo descuentan el tiempo que sobraba) */
  unfreeze() {
    if (!this.frozenUntil) return;
    const s = this.scene;
    const t = s.gameTime ?? s.time.now;
    const rem = this.frozenUntil - t;
    if (rem > 0) {
      this.launchTime -= rem;
      if (this.impactTime) this.impactTime -= rem;
      if (s.flightStart != null) s.flightStart -= rem;
    }
    this.frozenUntil = Math.min(this.frozenUntil, t); // el próximo update lo suelta
  }

  updateFrozen(time) {
    const b = this.body;
    if (time < this.frozenUntil) {
      if (b.isSleeping) M().Sleeping.set(b, false); // quieto mucho rato → Matter lo dormiría
      M().Body.setVelocity(b, { x: 0, y: 0 });
      M().Body.setPosition(b, this.frozenPos);
      M().Body.setAngularVelocity(b, 0);
      if (this.iceFx) this.iceFx.setPosition(b.position.x, b.position.y);
      return;
    }
    this.frozenUntil = 0;
    b.ignoreGravity = false;
    M().Sleeping.set(b, false);
    const v = this.frozenVel || { x: 0, y: 0 };
    const kr = this.frozenResume ?? 0.6;
    M().Body.setVelocity(b, { x: v.x * kr, y: v.y * kr });
    this.sprite.clearTint();
    if (this.iceFx) this.iceFx.destroy();
    this.iceFx = null;
    this.slowSince = 0;
  }

  /** Frena el pájaro (factor 0..1 de su velocidad) y le da más rozamiento durante ms */
  slow(factor = 0.5, ms = 1500) {
    if (this.state !== 'flying' || !this.body) return false;
    const b = this.body;
    M().Body.setVelocity(b, { x: b.velocity.x * factor, y: b.velocity.y * factor });
    b.frictionAir = 0.02;
    this.scene.time.delayedCall(ms, () => {
      if (this.body) this.body.frictionAir = BIRD_FRICTION_AIR;
    });
    return true;
  }

  /** Termina el pájaro: nube de plumas y desaparece */
  finish(withPoof = true) {
    if (this.state === 'done') return;
    const s = this.scene;
    const wasFlying = this.state === 'flying';
    this.state = 'done';
    this.dead = true;
    if (withPoof && wasFlying) {
      s.destruction.burst('feather', this.x, Math.min(this.y, GROUND_Y - 10), 12, this.def.color);
      s.destruction.burst('dust', this.x, Math.min(this.y, GROUND_Y - 10), 6, 0xffffff);
    }
    if (this.body) {
      try {
        s.matter.world.remove(this.body);
      } catch (e) {
        /* ya eliminado */
      }
    }
    if (this.aura) this.aura.destroy();
    if (this.iceFx) this.iceFx.destroy();
    this.stopIdle();
    if (this.abilityDef.onFinish) {
      try {
        this.abilityDef.onFinish(this, s);
      } catch (e) {
        console.error('[Bird] error en onFinish', this.ability, e);
      }
    }
    this.runCleanups();
    s.tweens.add({ targets: this.sprite, scale: 0, alpha: 0, duration: 200, onComplete: () => this.sprite.destroy() });
    if (wasFlying && s.onBirdFinished) s.onBirdFinished(this);
    if (wasFlying && s.systems) s.systems.call('onBirdFinished', this);
  }

  /** Destruye sin efectos (al salir de la escena) */
  destroy() {
    if (this.aura) this.aura.destroy();
    this.stopIdle();
    this.runCleanups();
    if (this.sprite && this.sprite.scene) this.sprite.destroy();
  }
}

// ---------------------------------------------------------------------------
// EXPANSIÓN 2.0: desbloqueo {type:'worldComplete', value:N} (data/birds.js)
// ---------------------------------------------------------------------------
/**
 * Desbloquea los pájaros cuyo mundo requerido ya está completado. quiet=true: sin aviso en pantalla
 * (al arrancar, guardados antiguos). Devuelve los ids desbloqueados ahora.
 */
export function syncBirdUnlocks({ quiet = false } = {}) {
  const got = [];
  try {
    const save = SaveManager.get();
    const owned = (save.birds && save.birds.unlocked) || [];
    for (const b of BIRDS) {
      if (!b.unlock || b.unlock.type !== 'worldComplete' || owned.includes(b.id)) continue;
      if (!isWorldComplete(Number(b.unlock.value))) continue;
      const prevQuiet = Progression.quiet;
      if (quiet) Progression.quiet = true;
      try {
        if (Progression.unlockBird(b.id, 'worldComplete')) got.push(b.id);
      } finally {
        Progression.quiet = prevQuiet;
      }
    }
  } catch (e) {
    console.warn('[Bird] syncBirdUnlocks', e);
  }
  return got;
}

let unlockListener = false;
if (!unlockListener) {
  unlockListener = true;
  EventBus.on('level:complete', () => syncBirdUnlocks());
  // guardados antiguos que ya completaron esos mundos: al arrancar, sin avisos
  setTimeout(() => syncBirdUnlocks({ quiet: true }), 0);
}

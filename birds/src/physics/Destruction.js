// Sistema de destrucción: daño por impacto, roturas, explosiones y efectos visuales.
//
// Modelo de daño (desde 'collisionstart' de Matter, ANTES de resolver el choque):
//   vRel  = velocidad relativa proyectada sobre la normal de contacto (px/paso)
//   mRed  = masa reducida  mA·mB/(mA+mB)   (si uno es estático → masa del otro)
//   daño  = max(0, vRel − umbral) · mRed · escala · multiplicadores
// Los primeros PHYS.settleGraceMs no hacen daño (asentamiento inicial de las torres).
//
// EXPANSIÓN 2.0: cada daño lleva una ETIQUETA DE ORIGEN (source) que reciben Block/Enemy.takeDamage
// y los ganchos del bus (onBlockDamaged/onEnemyDamaged/onBlockBroken):
//   {type:'bird', birdId, ability, entity}      choque de un pájaro (ability = id si la habilidad está activa)
//   {type:'impact', entity}                      choque entre bloques/enemigos/suelo
//   {type:'explosion', by:'bird'|'tnt'|'legendary'|..., birdId?, ability?}
//   {type:'mechanic', id}  {type:'boss', id}  {type:'math'}   (los crean mecánicas, jefes y scene.api)
// Los sensores (zonas de physics/Zones.js) no producen daño: se reenvían a scene.zones.

import { PHYS, DEPTHS, SCORE, FONTS, GROUND_Y } from '../config/constants.js';
import AudioManager from '../core/AudioManager.js';
import EventBus from '../core/EventBus.js';

const M = () => Phaser.Physics.Matter.Matter;

/** Materiales que atraviesa un pájaro perforante (Rayo con turbo) si no define bird.pierceMaterials */
export const PIERCE_DEFAULT = ['wood', 'glass', 'ice'];

/** Etiqueta de origen de un pájaro */
export function birdSource(bird) {
  return { type: 'bird', birdId: bird.id, ability: bird.abilityActive || null, entity: bird };
}

/** Etiqueta de origen de un choque según la entidad que golpea */
function sourceFrom(e) {
  if (!e) return { type: 'impact', entity: null };
  if (e.kind === 'bird') return birdSource(e);
  return { type: 'impact', entity: e };
}

export default class Destruction {
  /**
   * @param {Phaser.Scene} scene escena de juego. Debe exponer:
   *   scene.blocks[], scene.enemies[], scene.flyingBirds[], scene.addScore(points,x,y),
   *   scene.levelStartTime (ms) y opcionalmente scene.onEnemyKilled(enemy)
   */
  constructor(scene) {
    this.scene = scene;
    this.removeQueue = [];
    this.pendingExplosions = [];
    this.createEmitters();
    this.onCollision = this.onCollision.bind(this);
    scene.matter.world.on('collisionstart', this.onCollision);
    scene.events.once('shutdown', () => this.destroy());
    this.sys = () => scene.systems || null; // bus de ganchos (solo en GameScene)
  }

  destroy() {
    try {
      this.scene.matter.world.off('collisionstart', this.onCollision);
    } catch (e) {
      /* escena cerrada */
    }
  }

  // ---------------------------------------------------------------------------
  // Emisores de partículas reutilizables
  // ---------------------------------------------------------------------------
  createEmitters() {
    const s = this.scene;
    // Los fragmentos rebotan contra el suelo en vez de atravesarlo
    const groundBounds = { x: -2000, y: -3000, width: 7000, height: 3000 + GROUND_Y + 6 };
    const mk = (tex, cfg) => {
      const solid = cfg.gravityY > 300;
      const e = s.add.particles(0, 0, tex, {
        emitting: false,
        ...(solid ? { bounds: groundBounds, collideTop: false, collideLeft: false, collideRight: false, collideBottom: true, bounce: 0.35 } : {}),
        ...cfg,
      });
      e.setDepth(DEPTHS.fx);
      return e;
    };
    this.fx = {
      shard_wood: mk('shard_wood', {
        speed: { min: 180, max: 520 },
        angle: { min: 200, max: 340 },
        gravityY: 1100,
        lifespan: { min: 700, max: 1200 },
        scale: { min: 0.6, max: 1.3 },
        rotate: { start: 0, end: 540 },
        alpha: { start: 1, end: 0, ease: 'Quad.easeIn' },
      }),
      shard_stone: mk('shard_stone', {
        speed: { min: 150, max: 420 },
        angle: { min: 200, max: 340 },
        gravityY: 1300,
        lifespan: { min: 700, max: 1100 },
        scale: { min: 0.6, max: 1.4 },
        rotate: { start: 0, end: 360 },
        alpha: { start: 1, end: 0, ease: 'Quad.easeIn' },
      }),
      shard_glass: mk('shard_glass', {
        speed: { min: 200, max: 600 },
        angle: { min: 0, max: 360 },
        gravityY: 1000,
        lifespan: { min: 500, max: 1000 },
        scale: { min: 0.4, max: 1.1 },
        rotate: { start: 0, end: 720 },
        alpha: { start: 1, end: 0 },
      }),
      dust: mk('particle_dust', {
        speed: { min: 30, max: 140 },
        angle: { min: 0, max: 360 },
        gravityY: -30,
        lifespan: { min: 600, max: 1100 },
        scale: { start: 0.6, end: 1.8 },
        alpha: { start: 0.75, end: 0 },
      }),
      spark: mk('particle_spark', {
        speed: { min: 200, max: 500 },
        angle: { min: 0, max: 360 },
        gravityY: 600,
        lifespan: { min: 250, max: 550 },
        scale: { start: 1, end: 0.2 },
        alpha: { start: 1, end: 0 },
        blendMode: 'ADD',
      }),
      star: mk('particle_star', {
        speed: { min: 120, max: 320 },
        angle: { min: 200, max: 340 },
        gravityY: 500,
        lifespan: { min: 600, max: 1000 },
        scale: { start: 0.8, end: 0.2 },
        rotate: { start: 0, end: 360 },
        alpha: { start: 1, end: 0 },
      }),
      feather: mk('particle_feather', {
        speed: { min: 60, max: 220 },
        angle: { min: 0, max: 360 },
        gravityY: 120,
        lifespan: { min: 800, max: 1500 },
        scale: { min: 0.6, max: 1.1 },
        rotate: { min: 0, max: 360 },
        alpha: { start: 1, end: 0 },
      }),
      fire: mk('fx_flash', {
        speed: { min: 60, max: 260 },
        angle: { min: 0, max: 360 },
        lifespan: { min: 300, max: 600 },
        scale: { start: 0.7, end: 0.1 },
        alpha: { start: 1, end: 0 },
        blendMode: 'ADD',
      }),
    };
  }

  /** Lanza n partículas de un emisor con tinte opcional */
  burst(name, x, y, count, tint = null) {
    const e = this.fx[name];
    if (!e) return;
    if (tint != null) e.setParticleTint(tint);
    else e.setParticleTint(0xffffff);
    e.explode(count, x, y);
  }

  // ---------------------------------------------------------------------------
  // Colisiones → daño
  // ---------------------------------------------------------------------------
  inGrace() {
    // tiempo de SIMULACIÓN (no el reloj de la escena, que no se reinicia entre partidas)
    if (typeof this.scene.physTime === 'number') return this.scene.physTime < PHYS.settleGraceMs;
    return this.scene.time.now - (this.scene.levelStartTime || 0) < PHYS.settleGraceMs;
  }

  onCollision(event) {
    const pairs = event.pairs;
    const grace = this.inGrace();
    for (let i = 0; i < pairs.length; i++) {
      const pair = pairs[i];
      const A = pair.bodyA.parent;
      const B = pair.bodyB.parent;
      const ea = A.mbEntity;
      const eb = B.mbEntity;
      if (!ea && !eb) continue;
      if ((ea && ea.dead) || (eb && eb.dead)) continue;
      // zonas / sensores (EXPANSIÓN 2.0): sin daño ni respuesta física
      if (pair.isSensor) {
        if (this.scene.zones) this.scene.zones.onSensorStart(ea, eb, A, B);
        continue;
      }

      // Pájaro perforante (Rayo con turbo): atraviesa madera/cristal/hielo
      const bird = ea && ea.kind === 'bird' ? ea : eb && eb.kind === 'bird' ? eb : null;
      const other = bird === ea ? eb : ea;
      if (bird && bird.piercing && other && other.kind === 'block' && (bird.pierceMaterials || PIERCE_DEFAULT).includes(other.material) && !other.invulnerable) {
        pair.isActive = false; // anula la respuesta física de este choque
        this.breakBlock(other, { by: bird, source: birdSource(bird) });
        bird.onPierce(other); // INTEGRACIÓN 2.0: la habilidad recibe el bloque atravesado
        continue;
      }

      const n = pair.collision.normal;
      const vRel = Math.abs((A.velocity.x - B.velocity.x) * n.x + (A.velocity.y - B.velocity.y) * n.y);
      const point = pair.collision.supports && pair.collision.supports[0] ? pair.collision.supports[0] : { x: (A.position.x + B.position.x) / 2, y: (A.position.y + B.position.y) / 2 };

      if (bird) bird.onImpact(vRel, other, point);
      // enemigos con comportamiento: reacción al choque (antes del daño)
      if (ea && ea.onHit && (ea.kind === 'enemy' || ea.kind === 'boss')) ea.onHit(eb || { kind: 'ground' }, vRel, point);
      if (eb && eb.onHit && (eb.kind === 'enemy' || eb.kind === 'boss')) eb.onHit(ea || { kind: 'ground' }, vRel, point);
      if (grace) continue;
      if (vRel < PHYS.minImpact) continue;

      const mA = A.isStatic ? Infinity : A.mass;
      const mB = B.isStatic ? Infinity : B.mass;
      const mRed = isFinite(mA) && isFinite(mB) ? (mA * mB) / (mA + mB) : isFinite(mA) ? mA : mB;
      const base = (vRel - PHYS.minImpact) * mRed * PHYS.damageScale;
      if (base <= 0.5) continue;

      // multiplicador del causante (pájaro potenciado, legendario...)
      const multFrom = (e) => (e && e.kind === 'bird' ? e.damageMult || 1 : 1);
      if (ea && ea.kind !== 'bird') this.applyDamage(ea, base * multFrom(eb), point, sourceFrom(eb));
      if (eb && eb.kind !== 'bird') this.applyDamage(eb, base * multFrom(ea), point, sourceFrom(ea));

      // Si algo se ha roto en este choque, el otro cuerpo lo atraviesa (no rebota contra
      // un bloque que ya no existe) y pierde algo de velocidad según la resistencia.
      const brokeA = ea && ea.dead;
      const brokeB = eb && eb.dead;
      if (brokeA || brokeB) {
        pair.isActive = false;
        const survivor = brokeA ? B : A;
        const brokenEnt = brokeA ? ea : eb;
        if (!survivor.isStatic) {
          const keep = brokenEnt.kind === 'block' ? Phaser.Math.Clamp(1 - brokenEnt.maxHp / 400, 0.45, 0.85) : 0.8;
          M().Body.setVelocity(survivor, { x: survivor.velocity.x * keep, y: survivor.velocity.y * keep });
        }
      }

      if (base > PHYS.bigImpactShake) {
        this.scene.cameras.main.shake(140, Math.min(0.012, 0.002 + base / 12000));
      }
    }
  }

  applyDamage(entity, dmg, point, source = null) {
    if (!entity || entity.dead) return;
    const sys = this.sys();
    if (entity.kind === 'block') {
      if (dmg > 6) AudioManager.play(entity.mat.sound, { intensity: Math.min(0.6, dmg / 80), minGap: 0.06 });
      const broke = entity.takeDamage(dmg, source);
      if (sys) sys.call('onBlockDamaged', entity, dmg, source);
      if (broke) this.breakBlock(entity, { source });
      else if (dmg > 10) this.burst('dust', point.x, point.y, 2, entity.mat.dustTint);
    } else if (entity.kind === 'enemy' || entity.kind === 'boss') {
      const amount = dmg * (entity.vulnerability || 1);
      const killed = entity.takeDamage(amount, source, point);
      if (sys) sys.call('onEnemyDamaged', entity, amount, source);
      if (killed) this.killEnemy(entity);
    } else if (entity.takeDamage) {
      // otras entidades con vida (barreras de scene.api, partes de jefes…)
      if (entity.takeDamage(dmg, source, point) && entity.onBroken) entity.onBroken(source);
    }
  }

  // ---------------------------------------------------------------------------
  // Roturas
  // ---------------------------------------------------------------------------
  breakBlock(block, opts = {}) {
    if (block.dead) return;
    const x = block.x,
      y = block.y;
    const mat = block.mat;
    const size = Math.max(block.w, block.h);
    const count = Phaser.Math.Clamp(Math.round(size / 10), 6, 18);
    // fragmentos + polvo (+ chispas en piedra)
    this.burst(mat.shard, x, y, count, mat.shardTint);
    this.burst('dust', x, y, Math.round(count * 0.7), mat.dustTint);
    if (block.material === 'stone') this.burst('spark', x, y, 6);
    if (block.material === 'glass' || block.material === 'ice') this.burst('spark', x, y, 4, 0xe0f7ff);
    AudioManager.play(mat.sound, { intensity: 0.9 });

    const pts = SCORE.block[block.material] || mat.points || 500;
    this.scene.addScore(pts, x, y - 10, { color: '#FFFFFF', size: 30 });
    EventBus.emit('block:destroyed', { material: block.material });
    const sys = this.sys();
    if (sys) sys.call('onBlockBroken', block, opts.source || (opts.by ? birdSource(opts.by) : null));

    // la eliminación del cuerpo se hace FUERA del paso de física
    block.dead = true;
    block.sprite.setVisible(false);
    if (block.glow) block.glow.setVisible(false);
    if (block.body) block.body.isSensor = true;
    this.removeQueue.push(block);

    if (mat.explodes) {
      const ex = mat.explosion;
      // pequeño retardo: reacción en cadena más vistosa y sin recursión dentro del paso
      this.scene.time.delayedCall(60, () => this.explode(x, y, { ...ex, source: 'tnt' }));
    }
  }

  killEnemy(enemy) {
    if (enemy.dead) return;
    const x = enemy.x,
      y = enemy.y;
    // "poof": nube morada + estrellas
    this.burst('dust', x, y, 16, 0xc9b3f5);
    this.burst('dust', x, y, 8, 0xffffff);
    this.burst('star', x, y, 6);
    AudioManager.play('pop', { minGap: 0.02 });
    const ring = this.scene.add.image(x, y, 'fx_ring').setDepth(DEPTHS.fx).setScale(0.2).setTint(0xd1b3ff);
    this.scene.tweens.add({ targets: ring, scale: 1.3, alpha: 0, duration: 420, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
    this.scene.addScore(enemy.points, x, y - enemy.radius - 10, { color: '#E1BEE7', size: 46 });
    enemy.kill();
    this.removeQueue.push(enemy);
    EventBus.emit('enemy:killed', { type: enemy.type, variant: enemy.variant || 'normal', bossType: enemy.bossType || null, mode: this.scene.mode, levelId: this.scene.level && this.scene.level.id }); // 4.0: + variante, jefe, modo y nivel
    if (this.scene.onEnemyKilled) this.scene.onEnemyKilled(enemy);
  }

  /** Llamar desde scene.update() (tras el paso de física) */
  processQueue() {
    if (!this.removeQueue.length) return;
    const q = this.removeQueue;
    this.removeQueue = [];
    for (const e of q) {
      try {
        if (e.kind === 'block') e.destroy();
        else if (e.removeBody) e.removeBody();
      } catch (err) {
        console.warn('[Destruction] error al eliminar', err);
      }
    }
    // al quitar soportes, despertar todo para que lo de arriba caiga
    this.wakeAll();
  }

  wakeAll() {
    const bodies = this.scene.matter.world.localWorld.bodies;
    const Sleeping = M().Sleeping;
    for (const b of bodies) if (b.isSleeping) Sleeping.set(b, false);
  }

  // ---------------------------------------------------------------------------
  // Explosiones: impulso radial + daño con caída lineal por distancia
  // ---------------------------------------------------------------------------
  explode(x, y, { radius = 200, force = 30, damage = 150, source = 'bomb', tint = null, tag = null } = {}) {
    // etiqueta de origen: {type:'explosion', by:<source>} (+ datos extra de `tag`)
    const src = { type: 'explosion', by: typeof source === 'string' ? source : 'bomb', ...(tag || {}) };
    const s = this.scene;
    this.wakeAll();
    const Body = M().Body;
    const targets = [...s.blocks, ...s.enemies];
    for (const e of targets) {
      if (e.dead || !e.body) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const d = Math.max(1, Math.hypot(dx, dy) - (e.radius || 0) * 0.5);
      if (d > radius) continue;
      const fall = 1 - d / radius;
      const nx = dx / (d || 1);
      const ny = dy / (d || 1) - 0.35; // sesgo hacia arriba: más espectacular
      const imp = (force * fall) / Math.max(0.8, e.body.mass);
      Body.setVelocity(e.body, { x: e.body.velocity.x + nx * imp, y: e.body.velocity.y + ny * imp });
      Body.setAngularVelocity(e.body, e.body.angularVelocity + (Math.random() - 0.5) * 0.25 * fall);
      if (!this.inGrace()) this.applyDamage(e, damage * fall, { x: e.x, y: e.y }, src);
    }
    // efectos
    const flash = s.add.image(x, y, 'fx_flash').setDepth(DEPTHS.fx + 1).setScale(0.3).setBlendMode('ADD');
    if (tint) flash.setTint(tint);
    s.tweens.add({ targets: flash, scale: (radius / 64) * 1.4, alpha: 0, duration: 380, ease: 'Cubic.easeOut', onComplete: () => flash.destroy() });
    const ring = s.add.image(x, y, 'fx_ring').setDepth(DEPTHS.fx + 1).setScale(0.2);
    if (tint) ring.setTint(tint);
    s.tweens.add({ targets: ring, scale: (radius / 56) * 1.1, alpha: 0, duration: 450, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
    this.burst('fire', x, y, 18, tint);
    this.burst('spark', x, y, 22, tint);
    this.burst('dust', x, y, 16, 0x777777);
    s.cameras.main.shake(320, 0.014);
    AudioManager.play('explosion', { minGap: 0.05 });
  }

  // ---------------------------------------------------------------------------
  // Texto flotante de puntuación
  // ---------------------------------------------------------------------------
  floatText(x, y, text, { color = '#FFFFFF', size = 32, stroke = '#2B2D42' } = {}) {
    const s = this.scene;
    const t = s.add
      .text(x, y, text, {
        fontFamily: FONTS.title,
        fontSize: `${size}px`,
        fontStyle: 'bold',
        color,
        stroke,
        strokeThickness: Math.max(4, size / 6),
      })
      .setOrigin(0.5)
      .setDepth(DEPTHS.floatText)
      .setScale(0.3);
    s.tweens.add({ targets: t, scale: 1, duration: 200, ease: 'Back.easeOut' });
    s.tweens.add({ targets: t, y: y - 70, alpha: 0, delay: 500, duration: 700, ease: 'Cubic.easeIn', onComplete: () => t.destroy() });
    return t;
  }
}

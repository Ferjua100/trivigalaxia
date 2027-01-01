// Enemigo (gremlin): cuerpo físico redondeado + sprite con animación de reposo.
// Muere por daño acumulado (impactos, explosiones) o por caer fuera del mundo.
//
// EXPANSIÓN 2.0 (los enemigos v1 sin `behavior` funcionan exactamente igual):
//  - Comportamientos (entities/behaviors): def.behavior del nivel o data.behavior del tipo.
//    Ganchos: spawn(), update(time, dt), onDamage(amount, source, point)→amount, onHit(other, vRel, point),
//    onDeath(), destroy() + cualquier gancho del bus (se registran en scene.systems).
//  - def.data: sobrescribe campos del tipo (lo usan los jefes de BossBase: textura, radio, vida…).
//  - Textura: si no existe, PlaceholderFactory.ensure() la dibuja por código (misma clave).
//  - Estados: freeze(ms) (no se mueve), stun(ms) (estrellitas), invulnerable (sin daño).
//  - animOffsetX/Y: desplazamiento visual del sprite (animaciones de EnemyAnims) sin tocar la física.
//
// API extra para comportamientos (todas opcionales, compatibles hacia atrás):
//  - Campos de tipo: noRotate (no rueda: armaduras, corredores), spriteScale (escala extra del dibujo),
//    defeatAnim ('poof' | 'spin' | 'pop'), hurtFx (false = sin tirita de "herido" si no hay hurtTexture).
//  - Escudo de burbuja: giveShield({hits, by, tint}), breakShield(), hasShield. Absorbe golpes ≥ 2.
//  - Adornos que siguen al sprite: attach(gameObject, {dx, dy, rotate, inheritAlpha}) / detach(obj).
//  - Movimiento cinemático (sin daño propio ni empujones): slideTo(x, {ms, onDone}), hopTo(x, y, {ms,
//    height, onDone}), stopMotion(), isMoving. hopTo vuela sin chocar (máscara 0) y aterriza suave.
//  - Consultas: findSupport() → {body, entity, minX, maxX, top} | null, isSpotFree(x, y, r),
//    isGrounded(), bark(texto, color) (texto flotante con límite de frecuencia).
//  - alpha visual (camuflaje): this.visualAlpha (0..1) se aplica al sprite y a sus adornos.
//  - escala visual extra: this.scaleMul = {x, y} (agacharse); lastHit = {amount, source, time}.
//  - 3.0: damageFilters = [fn(amount, source, point, enemy) → número] (protección dada por OTRO enemigo).

import { getEnemy, V1_ENEMY_TYPES } from '../data/enemies.js';
import { DEPTHS, WORLD_W, WORLD_H } from '../config/constants.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import { BEHAVIORS, normalizeBehaviors } from './behaviors/index.js';
import { HOOKS } from '../systems/SystemManager.js';
import * as EnemyAnims from './EnemyAnims.js';
import { variantOf, variantBehaviors, decorateVariant } from './variants.js'; // 4.0: Normal / Élite / Legendaria / Ascendida

const M = () => Phaser.Physics.Matter.Matter;

// ganchos del bus que NO se reenvían desde el bus a los comportamientos (los llama el propio Enemy)
const OWN_HOOKS = new Set(['update', 'create', 'destroy', 'prepareLevel']);

/**
 * Gestos de reposo de los enemigos 3.0 que no tenían uno propio (el murciélago, la araña, el fantasma, el
 * saltador y el guardián ya se mueven con su comportamiento). dx/dy/rot: [amplitud, velocidad];
 * pulse: [periodo ms, píxeles, eje]; puff: ms entre bocanadas de humo.
 */
const IDLE_GESTURES = {
  mole: { rot: [0.07, 0.0021], dy: [3, 0.0042] }, //            ladea el casco y asoma
  turtle: { rot: [0.035, 0.0013], dx: [2.5, 0.0013] }, //       se mece despacio
  chameleon: { dx: [4, 0.0026], rot: [0.05, 0.0026] }, //       balanceo de camaleón
  crystalgolem: { rot: [0.025, 0.0011], pulse: [2600, 5, 'y'] }, // pisotón pesado
  iceshaman: { dy: [4, 0.003], rot: [0.05, 0.0015] }, //        agita el bastón
  ironknight: { rot: [0.02, 0.002], pulse: [3000, 7, 'x'] }, // adelanta el escudo
  dimmage: { dy: [6, 0.0024], rot: [0.03, 0.0012] }, //         levita
  drillbot: { dx: [1.3, 0.05], rot: [0.012, 0.037] }, //        vibra el taladro
  babydragon: { dy: [3, 0.005], rot: [0.06, 0.0025], puff: 3400 }, // resopla humo
};

export default class Enemy {
  constructor(scene, def) {
    this.scene = scene;
    this.type = def.type || 'basic';
    this.kind = 'enemy';
    this.def = def;
    this.data = def.data ? { ...getEnemy(this.type), ...def.data } : getEnemy(this.type);
    // 4.0: variante (def.variant del nivel o data.variant del tipo). 'normal' no cambia nada.
    this.variantDef = variantOf(def, this.data);
    this.variant = this.variantDef.id;
    // los JEFES solo heredan vida, puntos, aura e insignia: sus ataques y fases extra por variante son cosa de
    // cada jefe (lee this.variant). Así una variante nunca descoloca sus piezas ni duplica sus escudos.
    if (this.type === 'boss' && this.variant !== 'normal') this.variantDef = { ...this.variantDef, scale: 1, behavior: null, mods: [], tint: null };
    const vr = this.variantDef;
    this.radius = Math.round(this.data.radius * (vr.scale || 1));
    // vida por nivel (p.ej. jefes finales más resistentes): def.hp tiene prioridad
    this.maxHp = Math.round((Number(def.hp) > 0 ? Number(def.hp) : this.data.hp) * (vr.hpMul || 1));
    this.hp = this.maxHp;
    this.points = Math.round(this.data.points * (vr.pointsMul || 1));
    this.vulnerability = this.data.vulnerability ?? 1;
    this.dead = false;
    this.hurt = false;
    this.invulnerable = false;
    this.animOffsetX = 0;
    this.animOffsetY = 0;
    // efectos visuales 2.0 (tirita, tambaleo al recibir golpes…) solo para tipos nuevos: los v1 se ven igual
    this.fx2 = !V1_ENEMY_TYPES.includes(this.type);
    this.visualAlpha = 1;
    this.attachments = [];
    this.shield = null;
    this.motion = null;
    this.hitWobble = 0;
    this.scaleMul = { x: 1, y: 1 }; // escala visual extra (agacharse, estirarse…)

    // Polígono de 14 lados: casi un círculo, pero rueda menos que un círculo perfecto
    this.body = scene.matter.add.polygon(def.x, def.y, 14, this.radius, {
      density: this.data.density,
      friction: 0.9,
      frictionStatic: 1.2,
      restitution: 0.15,
      frictionAir: 0.012,
      slop: 0.03,
      label: `enemy_${this.type}`,
    });
    this.body.mbEntity = this;
    if (this.data.ignoreGravity || def.ignoreGravity) this.body.ignoreGravity = true;
    // no rueda (se mantiene de pie: la placa del blindado sigue mirando al frente)
    if (this.data.noRotate || def.noRotate) M().Body.setInertia(this.body, Infinity);

    PlaceholderFactory.ensure(scene, this.data.texture);
    if (this.data.hurtTexture) PlaceholderFactory.ensure(scene, this.data.hurtTexture);
    this.sprite = scene.add.image(def.x, def.y, this.data.texture).setDepth(DEPTHS.enemies);
    this.fitSprite();

    // animación de reposo: respiración + parpadeo/aplastamiento ocasional
    this.breathPhase = Math.random() * Math.PI * 2;
    this.nextBlink = (scene.gameTime ?? scene.time.now) + 1500 + Math.random() * 2500;
    this.squash = 0;

    this.anims = EnemyAnims;
    this.behaviors = [];
    this.busAdapter = null;
    // 4.0: la variante y los modificadores (`mods`) son comportamientos EXTRA que se suman a los del tipo
    const baseBeh = def.behavior ?? this.data.behavior;
    const extra = this.variant !== 'normal' || def.mods || this.data.mods ? variantBehaviors(def, this.data) : [];
    this.initBehaviors(extra.length ? [...(Array.isArray(baseBeh) ? baseBeh : baseBeh ? [baseBeh] : []), ...extra] : baseBeh);
    if (this.variant !== 'normal') decorateVariant(this);
    if (this.variantTint != null) this.sprite.setTint(this.variantTint);
    if (this.data.spawnAnim && !this.behaviors.some((b) => b.handlesSpawn)) EnemyAnims.appear(this, { from: this.data.spawnAnim });
  }

  // ---------------------------------------------------------------------------
  // Comportamientos (EXPANSIÓN 2.0)
  // ---------------------------------------------------------------------------
  initBehaviors(spec) {
    for (const { id, cfg } of normalizeBehaviors(spec)) {
      const bdef = BEHAVIORS[id];
      if (!bdef) {
        console.warn('[Enemy] comportamiento desconocido:', id);
        continue;
      }
      const inst = Object.create(bdef);
      Object.assign(inst, { enemy: this, scene: this.scene, api: this.scene.api, cfg, id, anims: EnemyAnims });
      this.behaviors.push(inst);
    }
    if (!this.behaviors.length) return;
    // los ganchos del bus que defina algún comportamiento se reenvían mientras el enemigo vive
    const sys = this.scene.systems;
    if (sys) {
      const adapter = {};
      for (const h of HOOKS) {
        if (OWN_HOOKS.has(h)) continue;
        if (!this.behaviors.some((b) => typeof b[h] === 'function')) continue;
        adapter[h] = (...args) => {
          let last;
          for (const b of this.behaviors) {
            if (typeof b[h] !== 'function') continue;
            const r = this.safeCall(b, h, ...args);
            if (r !== undefined) last = r;
          }
          return last;
        };
      }
      if (Object.keys(adapter).length) {
        this.busAdapter = adapter;
        sys.add(adapter, { priority: 60, name: `enemy:${this.type}` });
      }
    }
    for (const b of this.behaviors) if (typeof b.spawn === 'function') this.safeCall(b, 'spawn');
  }

  safeCall(b, hook, ...args) {
    try {
      return b[hook](...args);
    } catch (e) {
      if (!this.loggedErr) console.error(`[Enemy] error en comportamiento ${b.id}.${hook}`, e);
      this.loggedErr = true;
      return undefined;
    }
  }

  callBehaviors(hook, ...args) {
    for (const b of this.behaviors) if (typeof b[hook] === 'function') this.safeCall(b, hook, ...args);
  }

  /** Primer comportamiento con ese id (o null) */
  getBehavior(id) {
    return this.behaviors.find((b) => b.id === id) || null;
  }

  /** Reacción a un choque físico (lo llama Destruction antes de aplicar daño) */
  onHit(other, vRel, point) {
    if (this.behaviors.length) this.callBehaviors('onHit', other, vRel, point);
  }

  /** Congela al enemigo (no se mueve ni actúa) durante ms */
  freeze(ms = 2000) {
    this.frozenUntil = (this.scene.gameTime || 0) + ms;
    this.sprite.setTint(0x9fe3ff);
  }

  get frozen() {
    return this.frozenUntil && (this.scene.gameTime || 0) < this.frozenUntil;
  }

  stun(ms = 1500) {
    this.stunnedUntil = (this.scene.gameTime || 0) + ms;
    EnemyAnims.stunStars(this, ms);
  }

  get stunned() {
    return this.stunnedUntil && (this.scene.gameTime || 0) < this.stunnedUntil;
  }

  /** Ajusta escala y origen del sprite para que coincida con el cuerpo físico */
  fitSprite() {
    const tex = this.sprite.texture.getSourceImage();
    const w = tex.width || 100;
    const h = tex.height || 100;
    const scale = ((this.radius * 2 * 1.15) / w) * (this.data.spriteScale || 1);
    this.baseScale = scale;
    this.sprite.setScale(scale);
    const dispH = h * scale;
    // la parte inferior del dibujo coincide con la parte inferior del cuerpo
    this.sprite.setOrigin(0.5, Phaser.Math.Clamp(1 - (this.radius * 1.08) / dispH, 0.3, 0.7));
  }

  get x() {
    return this.body.position.x;
  }
  get y() {
    return this.body.position.y;
  }

  update(time, dt = 16.67) {
    if (this.dead) return;
    const b = this.body;
    if (this.motion) this.stepMotion(time, dt);
    this.sprite.setPosition(b.position.x + this.animOffsetX, b.position.y + this.animOffsetY);
    this.sprite.rotation = b.angle;
    // 3.0: gesto de REPOSO propio de cada tipo (solo visual; solo cuando está quieto y despierto)
    const idle = IDLE_GESTURES[this.type];
    if (idle && !this.frozen && !this.stunned && b.speed < 0.5) this.idleGesture(idle, time);
    // respiración
    const breathe = Math.sin(time * 0.004 + this.breathPhase) * 0.03;
    if (time > this.nextBlink) {
      this.nextBlink = time + 2000 + Math.random() * 3000;
      this.squash = 1;
    }
    this.squash = Math.max(0, this.squash - 0.08);
    const sq = Math.sin(this.squash * Math.PI) * 0.1;
    this.sprite.setScale(this.baseScale * (1 + breathe + sq) * this.scaleMul.x, this.baseScale * (1 - breathe - sq) * this.scaleMul.y);
    if (this.fx2) {
      // tambaleo tras un golpe ("¡ay!") y alpha visual (camuflaje)
      if (this.hitWobble > 0) {
        this.hitWobble = Math.max(0, this.hitWobble - dt / 450);
        this.sprite.rotation += Math.sin(time * 0.045) * 0.22 * this.hitWobble;
      }
      this.sprite.setAlpha(this.visualAlpha);
    }

    if (this.frozenUntil && !this.frozen) {
      this.frozenUntil = 0;
      this.sprite.clearTint();
      if (this.variantTint != null) this.sprite.setTint(this.variantTint);
    }
    if (this.behaviors.length && !this.frozen && !this.stunned) {
      for (const bh of this.behaviors) if (typeof bh.update === 'function') this.safeCall(bh, 'update', time, dt);
    }
    if (this.attachments.length || this.shield) this.updateAttachments(time);

    // fuera del mundo → eliminado
    if (b.position.y > WORLD_H + 120 || b.position.x < -150 || b.position.x > WORLD_W + 150) {
      this.scene.destruction.killEnemy(this);
    }
  }

  /** Gesto de reposo: balanceos y empujoncitos calculados con el reloj (sin tweens ni objetos nuevos) */
  idleGesture(g, time) {
    const t = time + this.breathPhase * 400;
    const sp = this.sprite;
    let dx = 0;
    let dy = 0;
    if (g.dx) dx += Math.sin(t * g.dx[1]) * g.dx[0];
    if (g.dy) dy += Math.sin(t * g.dy[1]) * g.dy[0];
    if (g.pulse) {
      // cada `periodo` ms, un empujón corto de ida y vuelta (el escudo que avanza, el gólem que pisa…)
      const k = (t % g.pulse[0]) / 420;
      if (k < 1) {
        const d = -Math.sin(k * Math.PI) * g.pulse[1];
        if (g.pulse[2] === 'x') dx += d;
        else dy += d;
      }
    }
    sp.x += dx;
    sp.y += dy;
    if (g.rot) sp.rotation += Math.sin(t * g.rot[1]) * g.rot[0];
    if (g.puff && time > (this.nextPuff || 0)) {
      // humo por la boca (el dragoncito); solo si ya hubo un primer plazo, para no soltarlo al nacer
      if (this.nextPuff && this.visualAlpha !== 0 && this.scene.destruction) this.scene.destruction.burst('dust', this.x - this.radius * 0.9, this.y - this.radius * 0.25, 2, 0xcfd8dc);
      this.nextPuff = time + g.puff + Math.random() * 1200;
    }
  }

  /** Devuelve true si muere. source = etiqueta de origen del daño (EXPANSION_SPEC) */
  takeDamage(amount, source = null, point = null) {
    if (this.dead || this.invulnerable) return false;
    // escudo de burbuja (escudero): absorbe un golpe entero
    if (this.shield && amount >= 2) {
      this.shield.hits -= 1;
      if (this.shield.hits <= 0) this.breakShield(true);
      else EnemyAnims.hurtFlash(this, 0x9fe3ff);
      return false;
    }
    if (this.softLandUntil && source && source.type === 'impact' && amount < 6 && (this.scene.gameTime || 0) < this.softLandUntil) return false;
    if (this.behaviors.length) {
      for (const bh of this.behaviors) {
        if (typeof bh.onDamage !== 'function') continue;
        const r = this.safeCall(bh, 'onDamage', amount, source, point);
        if (typeof r === 'number') amount = r;
      }
    }
    // 3.0: filtros de daño EXTERNOS (p. ej. la cúpula del guardián de escudo protege a sus vecinos):
    // enemy.damageFilters = [fn(amount, source, point, enemy) → número]. Quien lo añade lo retira.
    if (this.damageFilters && this.damageFilters.length) {
      for (const f of this.damageFilters.slice()) {
        try {
          const r = f(amount, source, point, this);
          if (typeof r === 'number') amount = r;
        } catch (e) {
          /* un filtro roto no debe parar la partida */
        }
      }
    }
    // 3.0: los peligros del escenario (meteoritos, derrumbes) no ganan el nivel solos (GameApi.hazard)
    if (amount >= this.hp && this.scene.hazardUntil && this.scene.api) amount = this.scene.api.guardHazardKill(this, amount);
    if (amount < 0.8) return false;
    this.hp -= amount;
    this.lastHit = { amount, source, time: this.scene.gameTime || 0 };
    // destello rojo
    this.sprite.setTintFill(0xffffff);
    this.scene.time.delayedCall(70, () => {
      if (!this.dead) {
        this.sprite.clearTint();
        if (this.frozen) this.sprite.setTint(0x9fe3ff);
        else if (this.variantTint != null) this.sprite.setTint(this.variantTint);
      }
    });
    if (this.fx2 && amount >= 3) this.hitWobble = 1;
    if (!this.hurt && this.hp > 0 && this.hp / this.maxHp < 0.6) {
      if (this.data.hurtTexture) {
        this.hurt = true;
        this.sprite.setTexture(this.data.hurtTexture);
        this.fitSprite();
        // al perder el sombrero, pequeño salto de susto
        if (this.scene.destruction) this.scene.destruction.burst('star', this.x, this.y - this.radius, 3);
      } else if (this.fx2 && this.data.hurtFx !== false) {
        // tipos 2.0 sin textura de herido: tirita + estrellitas (funciona igual con el arte de Higgsfield)
        this.hurt = true;
        this.showHurtFx();
      }
    }
    return this.hp <= 0;
  }

  /** Cura vida (comportamientos/jefes); nunca por encima del máximo */
  heal(amount) {
    if (this.dead) return 0;
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    if (this.hurt && this.hurtFxObj && this.hp / this.maxHp >= 0.6) {
      // curado del todo: fuera la tirita
      this.detach(this.hurtFxObj, true);
      this.hurtFxObj = null;
      this.hurt = false;
    }
    return this.hp - before;
  }

  showHurtFx() {
    const s = this.scene;
    PlaceholderFactory.ensure(s, 'fx_en_bandage');
    const r = this.radius;
    const img = s.add.image(this.x, this.y, 'fx_en_bandage').setDepth(DEPTHS.enemies + 1);
    img.setScale((r * 0.9) / 64);
    this.hurtFxObj = img;
    this.attach(img, { dx: r * 0.35, dy: -r * 0.55, rotate: true, inheritAlpha: true });
    EnemyAnims.stunStars(this, 900);
  }

  // ---------------------------------------------------------------------------
  // Adornos (siguen al sprite) y escudo de burbuja
  // ---------------------------------------------------------------------------
  attach(obj, { dx = 0, dy = 0, rotate = false, inheritAlpha = false, follow = 'sprite' } = {}) {
    if (!obj) return obj;
    this.attachments.push({ obj, dx, dy, rotate, inheritAlpha, follow, baseAlpha: obj.alpha ?? 1 });
    this.updateAttachments(this.scene.gameTime || 0);
    return obj;
  }

  detach(obj, destroy = true) {
    this.attachments = this.attachments.filter((a) => a.obj !== obj);
    if (destroy && obj && obj.scene) obj.destroy();
  }

  updateAttachments(time) {
    const sp = this.sprite;
    const rot = this.body.angle;
    const cos = Math.cos(rot),
      sin = Math.sin(rot);
    for (const a of this.attachments) {
      const o = a.obj;
      if (!o || !o.scene) continue;
      const ox = a.follow === 'body' ? this.x : sp.x;
      const oy = a.follow === 'body' ? this.y : sp.y;
      const dx = a.rotate ? a.dx * cos - a.dy * sin : a.dx;
      const dy = a.rotate ? a.dx * sin + a.dy * cos : a.dy;
      o.setPosition(ox + dx, oy + dy);
      if (a.rotate && o.setRotation) o.setRotation(rot);
      if (a.inheritAlpha && o.setAlpha) o.setAlpha(a.baseAlpha * this.visualAlpha);
    }
    if (this.shield && this.shield.img && this.shield.img.scene) {
      const im = this.shield.img;
      im.setPosition(this.x, this.y);
      const k = this.shield.scale * (1 + Math.sin(time * 0.006) * 0.04);
      im.setScale(k);
      im.setAlpha(0.8 * Math.max(0.35, this.visualAlpha));
    }
  }

  get hasShield() {
    return !!this.shield;
  }

  /** Burbuja que absorbe `hits` golpes (≥ 2 de daño). by = quien la da (se rompe si él muere) */
  giveShield({ hits = 1, by = null, tint = null } = {}) {
    if (this.dead) return false;
    const s = this.scene;
    PlaceholderFactory.ensure(s, 'fx_en_shield');
    if (this.shield) {
      this.shield.hits = Math.max(this.shield.hits, hits);
      this.shield.by = by;
      return true;
    }
    const img = s.add.image(this.x, this.y, 'fx_en_shield').setDepth(DEPTHS.enemies + 2);
    if (tint != null) img.setTint(tint);
    const scale = (this.radius * 2.7) / 128;
    img.setScale(0.01);
    this.shield = { hits, by, img, scale };
    s.tweens.add({ targets: img, scale, duration: 320, ease: 'Back.easeOut' });
    return true;
  }

  /** Rompe la burbuja (popped=true: con efectos de "¡plop!") */
  breakShield(popped = true) {
    const sh = this.shield;
    if (!sh) return;
    this.shield = null;
    const s = this.scene;
    const img = sh.img;
    if (popped && s.destruction) {
      s.destruction.burst('spark', this.x, this.y, 12, 0x9fe3ff);
      s.destruction.floatText(this.x, this.y - this.radius - 24, '¡Plop!', { color: '#B3E5FC', size: 30 });
      try {
        s.api && s.api.sfx('enemy_shield_pop');
      } catch (e) {
        /* sin audio */
      }
    }
    if (img && img.scene) s.tweens.add({ targets: img, scale: img.scale * 1.35, alpha: 0, duration: 220, onComplete: () => img.destroy() });
  }

  // ---------------------------------------------------------------------------
  // Movimiento cinemático (comportamientos): sin velocidad propia → sin daño por moverse
  // ---------------------------------------------------------------------------
  get isMoving() {
    return !!this.motion;
  }

  /** Desliza en horizontal hasta x (sigue apoyado; la gravedad sigue actuando) */
  slideTo(x, { ms = 400, onDone = null } = {}) {
    if (this.dead) return false;
    this.stopMotion();
    this.motion = { kind: 'slide', x0: this.x, x1: x, t: 0, ms, onDone };
    return true;
  }

  /** Salto en arco hasta (x, y) sin chocar con nada; aterriza parado */
  hopTo(x, y, { ms = 650, height = 110, onDone = null } = {}) {
    if (this.dead) return false;
    this.stopMotion();
    const b = this.body;
    this.motion = { kind: 'hop', x0: this.x, y0: this.y, x1: x, y1: y, t: 0, ms, height, onDone, mask: b.collisionFilter.mask, grav: b.ignoreGravity };
    b.collisionFilter.mask = 0; // atraviesa todo mientras salta
    b.ignoreGravity = true;
    M().Sleeping.set(b, false);
    M().Body.setVelocity(b, { x: 0, y: 0 });
    return true;
  }

  stopMotion() {
    const m = this.motion;
    if (!m) return;
    this.motion = null;
    if (m.kind === 'hop' && this.body) {
      this.body.collisionFilter.mask = m.mask;
      this.body.ignoreGravity = m.grav;
    }
  }

  stepMotion(time, dt) {
    const m = this.motion;
    const b = this.body;
    if (this.frozen) return; // congelado: el movimiento espera
    const Body = M().Body;
    m.t = Math.min(1, m.t + dt / m.ms);
    const k = 0.5 - 0.5 * Math.cos(Math.PI * m.t); // suave al empezar y al terminar
    if (m.kind === 'slide') {
      // si algo lo ha golpeado o ya no está apoyado, se cancela el paseo
      if (b.speed > 3) return this.stopMotion();
      const nx = m.x0 + (m.x1 - m.x0) * k;
      Body.setPosition(b, { x: nx, y: b.position.y });
      if (b.isSleeping) M().Sleeping.set(b, false);
    } else {
      const nx = m.x0 + (m.x1 - m.x0) * m.t;
      const ny = m.y0 + (m.y1 - m.y0) * m.t - Math.sin(Math.PI * m.t) * m.height;
      Body.setPosition(b, { x: nx, y: ny });
      Body.setVelocity(b, { x: 0, y: 0 });
    }
    if (m.t >= 1) {
      this.stopMotion();
      if (m.kind === 'hop') {
        Body.setVelocity(b, { x: 0, y: 0 });
        this.squash = 1;
        // aterrizaje suave: el pequeño asentamiento contra el suelo no le hace daño
        this.softLandUntil = (this.scene.gameTime || 0) + 450;
      }
      if (m.onDone) m.onDone();
    }
  }

  // ---------------------------------------------------------------------------
  // Consultas del entorno (comportamientos)
  // ---------------------------------------------------------------------------
  /** Cuerpos sólidos del mundo (sin sensores, sin él mismo) */
  solidBodies() {
    return this.scene.matter.world.localWorld.bodies.filter((bd) => bd !== this.body && !bd.isSensor && bd.collisionFilter.mask !== 0);
  }

  /** ¿Cabe un círculo de radio r en (x, y) sin tocar bloques/enemigos/suelo? (los pájaros no cuentan) */
  isSpotFree(x, y, r = this.radius) {
    const Q = M().Query;
    const bounds = { min: { x: x - r, y: y - r }, max: { x: x + r, y: y + r } };
    const hits = Q.region(this.solidBodies(), bounds);
    return !hits.some((bd) => !(bd.mbEntity && bd.mbEntity.kind === 'bird') && !(bd.mbEntity && bd.mbEntity.dead));
  }

  /** Lo que tiene debajo: {body, entity, minX, maxX, top} o null si está en el aire */
  findSupport() {
    const Q = M().Query;
    const r = this.radius;
    const pts = [
      { x: this.x, y: this.y + r + 5 },
      { x: this.x - r * 0.5, y: this.y + r * 0.9 + 5 },
      { x: this.x + r * 0.5, y: this.y + r * 0.9 + 5 },
    ];
    const bodies = this.solidBodies();
    for (const p of pts) {
      const hit = Q.point(bodies, p).find((bd) => !(bd.mbEntity && (bd.mbEntity.kind === 'bird' || bd.mbEntity.dead)));
      if (hit) {
        const e = hit.mbEntity || null;
        return { body: hit, entity: e, minX: hit.bounds.min.x, maxX: hit.bounds.max.x, top: hit.bounds.min.y, ground: !e || e.kind === 'ground' };
      }
    }
    return null;
  }

  isGrounded() {
    return !!this.findSupport() && this.body.speed < 1.5;
  }

  /** Texto flotante sobre el enemigo (como mucho uno cada `gap` ms) */
  bark(text, color = '#FFFFFF', gap = 700, size = 28) {
    const t = this.scene.gameTime || 0;
    if (this.lastBark && t - this.lastBark < gap) return;
    this.lastBark = t;
    if (this.scene.destruction) this.scene.destruction.floatText(this.x, this.y - this.radius - 26, text, { color, size });
  }

  /** Animación de muerte (el cuerpo se quita en Destruction.processQueue) */
  kill() {
    if (this.dead) return;
    this.dead = true;
    this.stopMotion();
    this.body.isSensor = true;
    if (this.behaviors.length) {
      this.callBehaviors('onDeath');
      this.detachBehaviors();
    }
    if (this.shield) this.breakShield(false);
    // los adornos se desvanecen con él
    for (const a of this.attachments) {
      const o = a.obj;
      if (o && o.scene) this.scene.tweens.add({ targets: o, alpha: 0, duration: 200, onComplete: () => o.destroy() });
    }
    this.attachments = [];
    const s = this.sprite;
    const anim = this.fx2 ? this.data.defeatAnim : null;
    if (anim === 'spin') {
      this.scene.tweens.add({ targets: s, angle: s.angle + 540, scaleX: s.scaleX * 0.2, scaleY: s.scaleY * 0.2, alpha: 0, y: s.y - 40, duration: 420, ease: 'Cubic.easeIn', onComplete: () => s.destroy() });
      return;
    }
    if (anim === 'pop') {
      this.scene.tweens.add({ targets: s, scaleX: s.scaleX * 1.6, scaleY: s.scaleY * 1.6, alpha: 0, duration: 180, ease: 'Quad.easeOut', onComplete: () => s.destroy() });
      return;
    }
    this.scene.tweens.add({
      targets: s,
      scaleX: s.scaleX * 1.4,
      scaleY: s.scaleY * 0.4,
      alpha: 0,
      duration: 220,
      ease: 'Back.easeIn',
      onComplete: () => s.destroy(),
    });
  }

  detachBehaviors() {
    if (this.busAdapter && this.scene.systems) this.scene.systems.remove(this.busAdapter);
    this.busAdapter = null;
    this.callBehaviors('destroy');
    this.behaviors = [];
  }

  removeBody() {
    try {
      this.scene.matter.world.remove(this.body);
    } catch (e) {
      /* ya eliminado */
    }
  }
}

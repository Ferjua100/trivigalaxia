// Bloque físico: cuerpo Matter (rectángulo) + sprite desacoplado que lo sigue.
// Desacoplar sprite y cuerpo permite escalar/deformar el dibujo sin tocar la física.
//
// EXPANSIÓN 2.0 — campos opcionales de la definición (los niveles v1 no los usan → mismo comportamiento):
//   dmgMult: number          multiplicador del daño recibido (frágil > 1)
//   states / state           ['frozen'|'enchanted'|'magnetic'|'metal'|...] (physics/Materials.BLOCK_STATES)
//   static: true             cuerpo inmóvil (plataformas); invulnerable: true → no recibe daño
//   move: {type:'linear', dx, dy, period, phase?} | {type:'rotate', speed} | {type:'path', points:[{x,y}], speed}
//         cuerpo cinemático (estático movido por código en cada paso de física, determinista)
//   sensor: true             no choca (zonas visibles); id / tag: para que las mecánicas lo encuentren
//   texture: 'clave'         textura propia en lugar de block_<material>
// 3.0 (mecánicas):
//   hang: true               bloque que cuelga de cuerdas (mecánica 'suspended'): dinámico, checkLevel no pide apoyo
//   hold: true               bloque estático que una trampa/mecanismo soltará (cae): checkLevel no pide apoyo
//   mover {type:'once', …}    movimiento único de un bloque estático (lo crea v3util.moveStatic)
//   block.damageFilters = [fn(amount, source, null, block) → número]   protección externa (escudos): quien lo añade lo retira

import { getMaterial, getBlockState, MATERIALS, REF_AREA } from '../physics/Materials.js';
import { DEPTHS } from '../config/constants.js';

const M = () => Phaser.Physics.Matter.Matter;

export default class Block {
  /**
   * @param {Phaser.Scene} scene
   * @param {{m:string,x:number,y:number,w:number,h:number,angle?:number}} def
   */
  constructor(scene, def) {
    this.scene = scene;
    this.kind = 'block';
    this.def = def;
    this.material = def.m in MATERIALS ? def.m : 'wood';
    this.mat = getMaterial(this.material);
    this.w = def.w;
    this.h = def.h;
    this.dead = false;
    this.id = def.id || null;
    this.tag = def.tag || null;
    this.dmgMult = Number(def.dmgMult) > 0 ? Number(def.dmgMult) : 1;
    this.invulnerable = !!def.invulnerable;
    this.states = new Set();

    // Vida escalada por tamaño (un bloque grande aguanta más)
    const area = def.w * def.h;
    const sizeK = Phaser.Math.Clamp(Math.sqrt(area / REF_AREA), 0.6, 2.2);
    this.maxHp = (Number(def.hp) > 0 ? Number(def.hp) : this.mat.hp * sizeK);
    this.hp = this.maxHp;
    this.stage = 0;

    const angleRad = Phaser.Math.DegToRad(def.angle || 0);
    const opts = {
      angle: angleRad,
      density: this.mat.density,
      friction: this.mat.friction,
      frictionStatic: this.mat.frictionStatic,
      restitution: this.mat.restitution,
      frictionAir: 0.004,
      slop: 0.03,
      label: `block_${this.material}`,
    };
    if (def.static || def.move) opts.isStatic = true;
    if (def.sensor) opts.isSensor = true;
    this.body = scene.matter.add.rectangle(def.x, def.y, def.w, def.h, opts);
    this.body.mbEntity = this;

    // Elegir textura: alargada o cuadrada; si es vertical se gira el sprite 90°.
    const long = Math.max(def.w, def.h);
    const short = Math.min(def.w, def.h);
    const aspect = long / short;
    if (def.texture) this.texBase = def.texture;
    else if (this.material === 'tnt') this.texBase = aspect >= 2 ? 'block_tnt_long' : 'block_tnt';
    else this.texBase = aspect >= 2 ? `block_${this.material}` : `block_${this.material}_sq`;
    this.vertical = aspect >= 2 && def.h > def.w;
    this.hasCracks = scene.textures.exists(`${this.texBase}_cracked1`);

    this.sprite = scene.add.image(def.x, def.y, this.texBase).setDepth(DEPTHS.blocks);
    if (this.vertical) this.sprite.setDisplaySize(def.h, def.w);
    else this.sprite.setDisplaySize(def.w, def.h);
    this.baseScaleX = this.sprite.scaleX;
    this.baseScaleY = this.sprite.scaleY;

    // movimiento cinemático
    this.mover = def.move ? { ...def.move, x0: def.x, y0: def.y, a0: angleRad } : null;
    const st = def.states || (def.state ? [def.state] : []);
    st.forEach((s) => this.setState(s, true));
    this.sync();
  }

  get x() {
    return this.body.position.x;
  }
  get y() {
    return this.body.position.y;
  }
  get radius() {
    return Math.max(this.w, this.h) / 2;
  }

  sync() {
    if (this.dead) return;
    this.sprite.setPosition(this.body.position.x, this.body.position.y);
    this.sprite.rotation = this.body.angle + (this.vertical ? Math.PI / 2 : 0);
    if (this.glow) this.glow.setPosition(this.sprite.x, this.sprite.y).setRotation(this.sprite.rotation);
  }

  // ---------------------------------------------------------------------------
  // EXPANSIÓN 2.0: estados, multiplicador de daño y movimiento cinemático
  // ---------------------------------------------------------------------------
  hasState(id) {
    return this.states.has(id);
  }

  /** Activa/desactiva un estado (frozen, enchanted, magnetic, metal…) con su aspecto */
  setState(id, on = true) {
    const def = getBlockState(id);
    if (on) this.states.add(id);
    else this.states.delete(id);
    if (!def && on) return this;
    this.refreshStateLook();
    if (def && def.friction != null) this.body.friction = on ? def.friction : this.mat.friction;
    return this;
  }

  refreshStateLook() {
    if (this.dead) return;
    let tint = null;
    let glow = null;
    for (const id of this.states) {
      const d = getBlockState(id);
      if (!d) continue;
      if (d.tint != null) tint = d.tint;
      if (d.glow != null) glow = d.glow;
    }
    if (tint != null) this.sprite.setTint(tint);
    else this.sprite.clearTint();
    if (glow != null && !this.glow) {
      this.glow = this.scene.add.image(this.sprite.x, this.sprite.y, this.texBase).setDepth(DEPTHS.blocks - 0.5).setBlendMode('ADD');
      this.glow.setDisplaySize(this.sprite.displayWidth * 1.12, this.sprite.displayHeight * 1.25);
      this.glowTween = this.scene.tweens.add({ targets: this.glow, alpha: { from: 0.25, to: 0.6 }, duration: 700, yoyo: true, repeat: -1 });
    }
    if (this.glow) {
      if (glow != null) this.glow.setTintFill(glow).setVisible(true);
      else this.glow.setVisible(false);
    }
  }

  /** Multiplicador total de daño (def.dmgMult × estados) */
  damageMultiplier() {
    let k = this.dmgMult;
    for (const id of this.states) {
      const d = getBlockState(id);
      if (d && d.dmgMult) k *= d.dmgMult;
    }
    return k;
  }

  /** Paso cinemático (lo llama GameScene dentro del bucle de física, con physTime en ms) */
  stepMover(t) {
    const m = this.mover;
    if (!m || this.dead) return;
    const Body = M().Body;
    if (m.type === 'once') {
      // 3.0: movimiento ÚNICO (compuertas, puentes levadizos, ascensores; systems/mechanics/v3util.moveStatic):
      // de (x0, y0, a0) a +dx/+dy y giro `rad` alrededor de (px, py) en `ms` de tiempo de SIMULACIÓN
      const k = Phaser.Math.Clamp((t - m.t0) / (m.ms || 1), 0, 1);
      const e = m.ease ? m.ease(k) : k;
      const a = (m.rad || 0) * e;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const rx = m.x0 - m.px;
      const ry = m.y0 - m.py;
      const nx = m.px + rx * cos - ry * sin + (m.dx || 0) * e;
      const ny = m.py + rx * sin + ry * cos + (m.dy || 0) * e;
      const p0 = this.body.position;
      Body.setVelocity(this.body, { x: nx - p0.x, y: ny - p0.y });
      Body.setPosition(this.body, { x: nx, y: ny });
      if (m.rad) Body.setAngle(this.body, m.a0 + a);
      if (k >= 1) {
        Body.setVelocity(this.body, { x: 0, y: 0 });
        this.mover = null;
        if (m.onDone) m.onDone(this);
      }
      return;
    }
    if (m.type === 'rotate') {
      Body.setAngle(this.body, m.a0 + ((m.speed || 1) * t) / 1000);
      Body.setAngularVelocity(this.body, ((m.speed || 1) * 16.67) / 1000);
      return;
    }
    let x = m.x0,
      y = m.y0;
    if (m.type === 'path' && Array.isArray(m.points) && m.points.length > 1) {
      const pts = [{ x: m.x0, y: m.y0 }, ...m.points];
      const segs = [];
      let total = 0;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i],
          b = pts[(i + 1) % pts.length];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        segs.push({ a, b, len });
        total += len;
      }
      let d = (((m.speed || 80) * t) / 1000) % (total || 1);
      for (const s of segs) {
        if (d <= s.len) {
          const k = s.len ? d / s.len : 0;
          x = s.a.x + (s.b.x - s.a.x) * k;
          y = s.a.y + (s.b.y - s.a.y) * k;
          break;
        }
        d -= s.len;
      }
    } else {
      // lineal ida y vuelta (seno): dx, dy = amplitud total; period en ms
      const k = (1 - Math.cos(((t + (m.phase || 0)) / (m.period || 3000)) * Math.PI * 2)) / 2;
      x = m.x0 + (m.dx || 0) * k;
      y = m.y0 + (m.dy || 0) * k;
    }
    const p = this.body.position;
    Body.setVelocity(this.body, { x: x - p.x, y: y - p.y });
    Body.setPosition(this.body, { x, y });
  }

  /** Aplica daño. Devuelve true si el bloque se ha roto. source = etiqueta de origen (EXPANSION_SPEC) */
  takeDamage(amount, source = null) {
    if (this.dead || amount <= 0 || this.invulnerable) return false;
    amount *= this.damageMultiplier();
    if (this.onDamage) {
      // gancho opcional por bloque (mecánicas): puede devolver un daño modificado
      const r = this.onDamage(amount, source);
      if (typeof r === 'number') amount = r;
      if (amount <= 0) return false;
    }
    // 3.0: filtros de daño EXTERNOS (cúpula de un generador de escudo…), como Enemy.damageFilters
    if (this.damageFilters && this.damageFilters.length) {
      for (const f of this.damageFilters.slice()) {
        try {
          const r = f(amount, source, null, this);
          if (typeof r === 'number') amount = r;
        } catch (e) {
          /* un filtro roto no debe parar la partida */
        }
      }
      if (amount <= 0) return false;
    }
    this.hp -= amount;
    const ratio = this.hp / this.maxHp;
    const newStage = ratio < 0.34 ? 2 : ratio < 0.67 ? 1 : 0;
    if (newStage !== this.stage && this.hp > 0) {
      this.stage = newStage;
      if (this.hasCracks) this.sprite.setTexture(`${this.texBase}_cracked${this.stage}`);
    }
    if (this.hp > 0 && amount > 4) {
      // pequeño "temblor" visual al recibir un golpe
      this.scene.tweens.add({
        targets: this.sprite,
        scaleX: this.baseScaleX * 0.94,
        scaleY: this.baseScaleY * 1.06,
        duration: 60,
        yoyo: true,
        onComplete: () => {
          if (!this.dead) this.sprite.setScale(this.baseScaleX, this.baseScaleY);
        },
      });
    }
    return this.hp <= 0;
  }

  /** Repara vida (jefes que reconstruyen, mecánicas). Vuelve a la textura sin grietas si procede. */
  repair(amount = Infinity) {
    if (this.dead) return;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    const ratio = this.hp / this.maxHp;
    const st = ratio < 0.34 ? 2 : ratio < 0.67 ? 1 : 0;
    if (st !== this.stage) {
      this.stage = st;
      this.sprite.setTexture(st && this.hasCracks ? `${this.texBase}_cracked${st}` : this.texBase);
    }
  }

  /** Elimina cuerpo y sprite (los efectos los gestiona Destruction) */
  // Nota v1: Destruction.breakBlock marca dead=true ANTES de encolarlo, así que para los bloques rotos
  // esta llamada no quita el cuerpo (queda como sensor invisible). Se conserva tal cual para no
  // alterar la simulación de los niveles v1.
  destroy() {
    if (this.glow) {
      this.glow.destroy();
      this.glow = null;
    }
    if (this.dead) return;
    this.dead = true;
    try {
      this.scene.matter.world.remove(this.body);
    } catch (e) {
      /* ya eliminado */
    }
    this.sprite.destroy();
  }
}

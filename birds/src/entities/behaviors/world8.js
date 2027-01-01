// Comportamientos de enemigo — MUNDO 8 "Galaxia Multiplicadora" (dueño: agente world8).
// Formato y ganchos: entities/behaviors/index.js y docs/EXPANSION_SPEC.md §5.
// `this` = instancia: this.enemy, this.scene, this.api (scene.api), this.cfg (parámetros), this.anims.
//
// Ids (todos configurables con {id, ...cfg} en el tipo o en la entrada del nivel):
//   robot      Robot explorador: foco que barre la zona; entre disparos rueda a otro sitio  cfg {range, firstDelay}
//   alienHop   Alienígena: entre disparos da un salto enorme (gravedad baja) a otra torre   cfg {every, minDist, maxDist, copy}
//   magnetic   Robot blindado: blindaje que solo rompen la electricidad o una explosión     cfg {plates, armorMult, elecMult, boomMult}
//   hover      Dron volador: patrulla en el aire; si lo toca un pájaro, cae y se estrella   cfg {range, amp, speed, phase}
//   ufo        alias de hover (mismo comportamiento)
//   alienSplit Alienígena gigante: aura antigravedad + débil a bloques + se divide en 2      cfg {auraR, lift, blockMult, birdMult, copies}
//
// Reglas (8-9 años): los movimientos se avisan (agacharse, "¡Bip!", "¡Boing!"), solo se mueven ENTRE
// disparos (nunca mientras el pájaro vuela hacia ellos, salvo el dron, que patrulla a la vista) y
// ninguno provoca perder la partida.

import AudioManager from '../../core/AudioManager.js';
import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import { DEPTHS, GROUND_Y, WORLD_W } from '../../config/constants.js';
import { helpers } from './general.js';

const M = () => Phaser.Physics.Matter.Matter;
const { settled, betweenShots } = helpers;
const sfx = (name, opts) => AudioManager.play(name, opts);

/** ¿Es un golpe eléctrico (Chispa, directo o con su habilidad)? */
const isElectric = (src) => !!src && (src.birdId === 'electric' || src.ability === 'electric');

/** Imagen de efecto (con respaldo procedural) */
function fxImage(scene, key, x, y, depth = DEPTHS.enemies - 0.5) {
  PlaceholderFactory.ensure(scene, key);
  return scene.add.image(x, y, key).setDepth(depth);
}

/**
 * Sitios donde un enemigo puede ponerse de pie: encima de bloques rectos (no cinemáticos ni
 * barreras) o en el suelo, a una distancia [minD, maxD] y con hueco libre.
 */
function standSpots(beh, { minD = 110, maxD = 460, ground = true } = {}) {
  const e = beh.enemy;
  const r = e.radius;
  const sup = e.findSupport();
  const spots = [];
  for (const b of beh.api.blocks()) {
    if (!b.body || b.body.isSensor || b.mover || b.body.isStatic || b.tag) continue;
    if (Math.abs(Math.sin(2 * b.body.angle)) > 0.15) continue;
    const bw = b.body.bounds.max.x - b.body.bounds.min.x;
    if (bw < r * 1.6) continue;
    if (sup && sup.entity === b) continue;
    spots.push({ x: b.x, y: b.body.bounds.min.y - r - 2 });
  }
  if (ground) for (const dx of [-260, -150, 150, 260]) spots.push({ x: e.x + dx, y: GROUND_Y - r - 2, ground: true });
  return spots.filter((s) => {
    const d = Math.abs(s.x - e.x);
    return d >= minD && d <= maxD && s.x >= 1000 && s.x <= WORLD_W - 90 && s.y > 140 && e.isSpotFree(s.x, s.y, r * 0.95);
  });
}

/**
 * ¿Hay vía libre hacia arriba desde (x, yTop)? (ningún bloque sólido justo encima en `h` px).
 * Lo usan los saltos cinemáticos: sin esto el enemigo atravesaría el tejado de su refugio.
 */
function clearAbove(api, x, yTop, r, self = null, h = 420) {
  for (const b of api.blocks()) {
    if (!b.body || b.dead || b.body.isSensor || b === self) continue;
    const bb = b.body.bounds;
    if (bb.max.x < x - r * 0.8 || bb.min.x > x + r * 0.8) continue;
    if (bb.max.y <= yTop + 2 && bb.max.y > yTop - h) return false;
  }
  return true;
}

const BEHAVIORS_W8 = {
  // ===================================================================== ROBOT EXPLORADOR
  robot: {
    spawn() {
      const e = this.enemy;
      this.home = { x: e.x };
      this.canMove = true;
      this.next = this.cfg.firstDelay ?? 2600;
      // foco del escáner (cono amarillo que barre la zona)
      this.beam = fxImage(this.scene, 'fx_w8_scan', e.x, e.y).setOrigin(0, 0.5).setBlendMode('ADD').setAlpha(0.55);
      this.beam.setScale((e.radius * 3.4) / 180, (e.radius * 1.6) / 90);
      this.seen = 0;
    },
    onLaunch() {
      this.canMove = true;
    },
    update(t) {
      const e = this.enemy;
      const r = e.radius;
      // el ojo-cámara está en la parte alta del cuerpo; el foco barre hacia el tirachinas
      const ex = e.sprite.x - r * 0.15,
        ey = e.sprite.y - r * 0.55;
      const sweep = Math.sin(t * 0.0022) * 0.45;
      this.beam.setPosition(ex, ey).setRotation(Math.PI + sweep).setAlpha(0.35 + 0.25 * (0.5 + 0.5 * Math.sin(t * 0.01)));
      // ¡pájaro detectado! (solo aviso visual)
      const bird = this.api.currentBird();
      if (bird && t > this.seen) {
        const a = Math.atan2(bird.y - ey, bird.x - ex);
        const diff = Math.abs(Phaser.Math.Angle.Wrap(a - (Math.PI + sweep)));
        if (diff < 0.35 && Math.hypot(bird.x - ex, bird.y - ey) < r * 7) {
          this.seen = t + 2500;
          e.bark('¡Detectado!', '#FFE45C', 0, 24);
          sfx('w8_scan', { minGap: 0.5 });
        }
      }
      // entre disparos: rueda hasta otro sitio de su plataforma
      if (!this.canMove || e.isMoving || t < this.next || !settled(this.scene)) return;
      if (!betweenShots(this.scene, this.api) || !e.isGrounded()) return;
      this.next = t + 2500;
      const sup = e.findSupport();
      const range = this.cfg.range ?? 120;
      let lo = this.home.x - range,
        hi = this.home.x + range;
      if (sup && !sup.ground) {
        lo = Math.max(lo, sup.minX + r * 0.9);
        hi = Math.min(hi, sup.maxX - r * 0.9);
      }
      const opts = [];
      for (const dx of [-90, -60, 60, 90]) {
        const x = Phaser.Math.Clamp(e.x + dx, lo, hi);
        if (Math.abs(x - e.x) < 25) continue;
        let free = true;
        const steps = Math.ceil(Math.abs(x - e.x) / (r * 0.6));
        for (let i = 1; i <= steps && free; i++) free = e.isSpotFree(e.x + ((x - e.x) * i) / steps, e.y - 3, r * 0.9);
        if (free) opts.push(x);
      }
      if (!opts.length) return;
      this.canMove = false;
      const x = opts[Math.floor(Math.random() * opts.length)];
      e.bark('¡Bip, bip!', '#9FE8FF', 0, 22);
      sfx('w8_robot_move');
      e.sprite.setFlipX(x > e.x);
      this.api.burst('spark', e.x, e.y + r * 0.8, 4, 0x9fe8ff);
      e.slideTo(x, { ms: 900, onDone: () => e.sprite.setFlipX(false) });
    },
    onDeath() {
      const e = this.enemy;
      this.api.burst('spark', e.x, e.y, 12, 0x9fe8ff);
      sfx('w8_robot_break');
    },
    destroy() {
      if (this.beam && this.beam.scene) this.beam.destroy();
      this.beam = null;
    },
  },

  // ===================================================================== ALIENÍGENA SALTARÍN
  alienHop: {
    spawn() {
      // el primer salto llega DESPUÉS del primer disparo (así la colocación del nivel se ve al empezar);
      // las copias del alienígena gigante (que nacen en mitad de la partida) sí pueden saltar ya
      this.canHop = !!this.cfg.copy;
      this.born = this.api.time;
      this.next = (this.cfg.copy ? 2500 : this.cfg.firstDelay ?? 3000) + Math.random() * 800;
    },
    onLaunch() {
      this.canHop = true;
    },
    update(t) {
      const e = this.enemy;
      // antenitas: pequeño balanceo alegre
      e.animOffsetY = e.isMoving ? 0 : Math.sin(t * 0.006 + e.breathPhase) * 1.5;
      if (!this.canHop || e.isMoving || t < this.next || !settled(this.scene)) return;
      if (!betweenShots(this.scene, this.api) || !e.isGrounded()) return;
      this.next = t + (this.cfg.every ?? 4200);
      // con un techo encima (refugio con tejado) no salta: atravesaría la viga (salto cinemático)
      if (!clearAbove(this.api, e.x, e.y - e.radius, e.radius, e)) return;
      const spots = standSpots(this, { minD: this.cfg.minDist ?? 120, maxD: this.cfg.maxDist ?? 420 }).filter((s) => clearAbove(this.api, s.x, s.y - e.radius, e.radius, e));
      if (!spots.length) return;
      const towers = spots.filter((s) => !s.ground);
      const list = towers.length ? towers : spots;
      const spot = list[Math.floor(Math.random() * list.length)];
      this.canHop = false;
      this.anims.crouch(e, 340);
      e.bark('¡Boing!', '#B9FF8A', 0, 26);
      this.api.after(340, () => {
        if (e.dead || e.frozen) return;
        sfx('w8_alien_hop');
        e.sprite.setFlipX(spot.x > e.x);
        // con poca gravedad el salto es MUY alto y lento
        const height = Math.max(160, e.y - spot.y + 170);
        e.hopTo(spot.x, spot.y, {
          ms: 1250,
          height,
          onDone: () => {
            e.sprite.setFlipX(false);
            sfx('enemy_land');
            this.api.burst('dust', e.x, e.y + e.radius, 8, 0xd1c4e9);
            this.anims.moveSquash(e, 0.3);
          },
        });
      });
    },
    onDamage(amount, source) {
      // las copias del gigante recién nacidas no se hacen daño al caer
      if (this.cfg.copy && this.api.time - (this.born || 0) < 900 && source && source.type === 'impact') return 0;
      return amount;
    },
  },

  // ===================================================================== ROBOT BLINDADO
  magnetic: {
    spawn() {
      const e = this.enemy;
      this.plates = this.cfg.plates ?? 3; // golpes fuertes que aguanta el blindaje
      this.armored = true;
      // aura metálica pulsante (el blindaje): no duplica partes del dibujo, solo un brillo encima
      this.aura = fxImage(this.scene, 'fx_w8_aura', e.x, e.y, DEPTHS.enemies + 0.5).setBlendMode('ADD').setTint(0x7fd6ff);
      this.aura.setScale((e.radius * 2.9) / 256);
      e.attach(this.aura, { follow: 'body' });
    },
    update(t) {
      if (this.aura && this.aura.scene) this.aura.setAlpha(0.45 + 0.25 * Math.sin(t * 0.006)).setRotation(t * 0.0008);
    },
    onDamage(amount, source, point) {
      const e = this.enemy;
      if (!this.armored || !source) return amount;
      if (isElectric(source)) {
        this.breakArmor('¡Zas! ¡Cortocircuito!');
        return amount * (this.cfg.elecMult ?? 2.5);
      }
      if (source.type === 'explosion') {
        if (amount >= 2) this.breakArmor('¡Buum! ¡Sin blindaje!');
        return amount * (this.cfg.boomMult ?? 1.8);
      }
      if (source.type === 'bird' || source.type === 'impact') {
        if (amount >= 3) {
          sfx('enemy_clang', { minGap: 0.15 });
          this.api.burst('spark', point ? point.x : e.x, point ? point.y : e.y, 8, 0xfff59d);
          if (amount >= 8) {
            // un golpe muy fuerte abolla una placa
            this.plates--;
            if (this.plates <= 0) this.breakArmor('¡Se le han caído las placas!');
            else e.bark(`¡Clonc! (${this.plates})`, '#ECEFF1', 400, 24);
          } else e.bark('¡Clonc!', '#ECEFF1', 600, 24);
        }
        return amount * (this.cfg.armorMult ?? 0.2);
      }
      return amount; // matemáticas, mecánicas, jefes
    },
    breakArmor(text) {
      if (!this.armored) return;
      this.armored = false;
      const e = this.enemy;
      const s = this.scene;
      sfx('w8_armor_break');
      e.bark(text, '#FFD54F', 0, 26);
      if (this.aura) {
        e.detach(this.aura, false);
        const a = this.aura;
        this.aura = null;
        s.tweens.add({ targets: a, scale: a.scale * 1.6, alpha: 0, duration: 300, onComplete: () => a.destroy() });
      }
      // las placas salen volando (solo efecto)
      PlaceholderFactory.ensure(s, 'fx_w8_armor');
      for (let i = 0; i < 4; i++) {
        const p = s.add.image(e.x, e.y, 'fx_w8_armor').setDepth(DEPTHS.fx).setScale((e.radius * 0.8) / 64);
        const dx = (i % 2 ? 1 : -1) * (60 + Math.random() * 80);
        s.tweens.add({ targets: p, x: p.x + dx, y: p.y - 80 - Math.random() * 60, angle: (Math.random() - 0.5) * 540, duration: 420, ease: 'Quad.easeOut' });
        s.tweens.add({ targets: p, y: GROUND_Y - 10, alpha: 0, delay: 420, duration: 600, ease: 'Quad.easeIn', onComplete: () => p.destroy() });
      }
      this.api.burst('spark', e.x, e.y, 16, 0x9fe8ff);
      e.sprite.setTint(0xffe0b2);
      s.time.delayedCall(250, () => !e.dead && e.sprite.clearTint());
    },
    destroy() {
      if (this.aura && this.aura.scene) this.aura.destroy();
      this.aura = null;
    },
  },

  // ===================================================================== DRON VOLADOR
  hover: {
    spawn() {
      const e = this.enemy;
      e.body.ignoreGravity = true;
      this.home = { x: e.x, y: e.y };
      this.ph = this.cfg.phase ?? 0;
      this.dir = 1;
      this.mode = 'fly';
      // luz de vigilancia hacia abajo
      this.beam = fxImage(this.scene, 'fx_w8_scan', e.x, e.y, DEPTHS.enemies - 0.6).setOrigin(0, 0.5).setBlendMode('ADD').setAlpha(0.4);
      this.beam.setScale((e.radius * 3) / 180, (e.radius * 1.4) / 90);
    },
    pathPos(ph) {
      const R = this.cfg.range ?? 120,
        A = this.cfg.amp ?? 40;
      return { x: this.home.x + Math.sin(ph) * R, y: this.home.y + Math.sin(ph * 2) * A * 0.5 };
    },
    update(t, dt) {
      const e = this.enemy;
      const b = e.body;
      const Body = M().Body;
      // zumbido de las hélices: vibración pequeña
      e.animOffsetY = this.mode === 'fly' ? Math.sin(t * 0.02) * 2 : 0;
      if (this.beam) {
        this.beam.setPosition(e.sprite.x, e.sprite.y + e.radius * 0.5).setRotation(Math.PI / 2 + Math.sin(t * 0.003) * 0.6);
        this.beam.setVisible(this.mode === 'fly');
      }
      if (this.mode !== 'fly') {
        // cayendo: gira como una peonza
        e.sprite.rotation += dt * 0.012;
        return;
      }
      const speed = this.cfg.speed ?? 0.0011;
      const nph = this.ph + this.dir * speed * dt;
      const p = this.pathPos(nph);
      if (!e.isSpotFree(p.x, p.y, e.radius * 0.95)) {
        this.dir *= -1; // algo le tapa el camino: media vuelta
        Body.setVelocity(b, { x: 0, y: 0 });
        return;
      }
      const dx = p.x - b.position.x;
      this.ph = nph;
      if (b.isSleeping) M().Sleeping.set(b, false); // dormido no chocaría bien al moverlo
      Body.setPosition(b, p);
      Body.setVelocity(b, { x: 0, y: 0 });
      // se inclina hacia donde avanza
      Body.setAngle(b, Phaser.Math.Clamp(dx * 0.12, -0.25, 0.25));
    },
    onHit(other, vRel) {
      const e = this.enemy;
      if (e.dead) return;
      if (this.mode === 'fly' && other && other.kind === 'bird' && vRel > 1.2) {
        // ¡tocado! se paran las hélices y cae
        this.mode = 'fall';
        e.body.ignoreGravity = false;
        M().Sleeping.set(e.body, false);
        e.bark('¡Hélices KO!', '#FFFFFF', 0, 24);
        sfx('w8_drone_down');
        e.stun(1500);
        return;
      }
      if (this.mode === 'fall' && other && (other.kind === 'ground' || other.kind === 'block')) {
        // se estrella
        this.mode = 'crashed';
        this.api.defer(() => {
          if (e.dead) return;
          this.api.burst('spark', e.x, e.y, 14, 0xffe082);
          this.api.damage(e, e.maxHp * 2, { type: 'impact', entity: other });
        });
      }
    },
    onDeath() {
      this.api.burst('spark', this.enemy.x, this.enemy.y, 10, 0xffe082);
    },
    destroy() {
      if (this.beam && this.beam.scene) this.beam.destroy();
      this.beam = null;
    },
  },

  // ===================================================================== ALIENÍGENA GIGANTE
  alienSplit: {
    spawn() {
      const e = this.enemy;
      this.R = this.cfg.auraR ?? 190;
      this.aura = fxImage(this.scene, 'fx_w8_aura', e.x, e.y, DEPTHS.enemies - 1).setBlendMode('ADD').setTint(0xc77dff);
      this.aura.setScale((this.R * 2) / 256);
      e.attach(this.aura, { follow: 'body' });
      this.inside = new Set();
      // antigravedad por paso de física (determinista): el pájaro dentro del aura flota
      this.step = () => this.antiGravity();
      this.scene.matter.world.on('beforeupdate', this.step);
    },
    antiGravity() {
      const e = this.enemy;
      if (e.dead || !settled(this.scene)) return;
      const grav = this.scene.matter.world.engine.gravity;
      const k = grav.scale ?? 0.001;
      const lift = this.cfg.lift ?? 0.85; // 85 % menos de gravedad dentro del aura
      for (const bird of this.api.birds()) {
        const b = bird.body;
        if (!b || b.ignoreGravity) continue;
        const d = Math.hypot(bird.x - e.x, bird.y - e.y);
        const was = this.inside.has(bird);
        if (d < this.R) {
          b.force.y -= b.mass * grav.y * k * lift;
          if (!was) {
            this.inside.add(bird);
            e.bark('¡Flota, flota!', '#E1BEE7', 1200, 24);
            sfx('w8_float', { minGap: 0.6 });
          }
        } else if (was) this.inside.delete(bird);
      }
    },
    update(t) {
      if (this.aura && this.aura.scene) {
        const k = (this.R * 2) / 256;
        this.aura.setScale(k * (1 + Math.sin(t * 0.004) * 0.04)).setAlpha(this.inside.size ? 0.85 : 0.4 + 0.15 * Math.sin(t * 0.005));
        this.aura.setRotation(-t * 0.0006);
      }
    },
    onDamage(amount, source) {
      const e = this.enemy;
      if (!source) return amount;
      if (source.type === 'impact') {
        const o = source.entity;
        const blockFell = o && o.kind === 'block' && o.body && o.y < e.y - e.radius * 0.2;
        if (blockFell) {
          if (amount >= 3) e.bark('¡Ay, mi cabeza!', '#FFD54F', 800, 24);
          return amount * (this.cfg.blockMult ?? 2);
        }
        if (!o || o.kind === 'ground' || o.kind === 'block') return amount * 0.3; // su propia caída
        return amount;
      }
      if (source.type === 'bird') return amount * (this.cfg.birdMult ?? 0.7);
      return amount;
    },
    onDeath() {
      const e = this.enemy;
      const x = e.x,
        y = e.y;
      if (this.cfg.copies === 0) return;
      sfx('enemy_split');
      this.anims.pulse(this.scene, x, y, e.radius * 3, 0xc77dff, 500);
      this.api.floatText(x, y - e.radius - 30, '¡×2!', { color: '#E1BEE7', size: 54 });
      for (const s of [-1, 1]) {
        this.api.spawnEnemy(
          { type: 'alien', x: x + s * 34, y: y - 10, behavior: { id: 'alienHop', copy: true }, data: { hp: 8, points: 3000 } },
          { anim: 'pop', onCreated: (c) => M().Body.setVelocity(c.body, { x: s * 1.3, y: -1.6 }) },
        );
      }
    },
    destroy() {
      try {
        if (this.step && this.scene.matter && this.scene.matter.world) this.scene.matter.world.off('beforeupdate', this.step);
      } catch (e) {
        /* escena cerrada */
      }
      this.step = null;
      if (this.aura && this.aura.scene) this.aura.destroy();
      this.aura = null;
    },
  },
};

// 'ufo' = alias de 'hover' (id previsto en EXPANSION_SPEC §5)
BEHAVIORS_W8.ufo = BEHAVIORS_W8.hover;

export default BEHAVIORS_W8;

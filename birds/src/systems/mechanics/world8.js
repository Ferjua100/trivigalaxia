// Mecánicas del MUNDO 8 — Galaxia Multiplicadora (dueño: agente world8).
// Formato: type → { create(scene, cfg, level), update(time, dt), destroy(), ...ganchos del bus }.
// `this` = instancia propia (scene, cfg, level, api). Ver systems/MechanicsSystem.js.
//
//   lowGravity       gravedad baja. level.gravity ya la fija (y la trayectoria prevista la respeta);
//                    esta mecánica añade el polvo flotante y el aviso. cfg {y?} la cambia en caliente.
//   spaceSky         ambiente espacial: oculta las nubes, estrellas que titilan y estrellas fugaces.
//   floatingPlatform plataformas cinemáticas (bloques con tag 'float' y `move`) con propulsores.
//                    Llevan estructuras encima de forma estable: se mueven despacio y SE PARAN
//                    cuando el disparo termina (así el turno se resuelve en cuanto todo está quieto).
//   movingObstacle   barreras que giran o se deslizan (bloques con tag 'obstacle' y `move`). Se mueven
//                    mientras el jugador apunta y mientras el pájaro vuela; luego se paran.
//   meteorShower     al final de cada turno caen meteoritos AVISADOS (anillo rojo 1,2 s antes) que
//                    rompen bloques y dañan enemigos (¡ayudan!). cfg {everyTurns, count, radius, damage}.
//   magneticBlock    imanes (bloques con tag 'magnet'; def.polarity = 1 atrae, -1 repele) que desvían al
//                    pájaro en vuelo y atraen el metal suelto y a los robots blindados. Romper el imán
//                    apaga su campo. cfg {radius, strength}.
//   energyField      muros de energía (tag 'field', estáticos e invulnerables) que bloquean a los
//                    pájaros hasta romper TODOS los generadores (tag 'generator') o conseguir una racha
//                    de cfg.streak (3) aciertos. cfg {streak}.
//
// Reglas (8-9 años): todo se ve venir (avisos, colores, propulsores), nada castiga y nada provoca
// perder la partida. Las fuerzas se aplican en 'beforeupdate' (por paso de física, deterministas).

import AudioManager from '../../core/AudioManager.js';
import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import { DEPTHS, GROUND_Y, GAME_W, PHYS } from '../../config/constants.js';

const M = () => Phaser.Physics.Matter.Matter;
const sfx = (name, opts) => AudioManager.play(name, opts);
const GRACE = 1800; // ms de simulación sin movimiento (las torres se asientan)

// ---------------------------------------------------------------------------
// Reloj de movimiento compartido (plataformas y obstáculos)
// ---------------------------------------------------------------------------
// GameScene mueve los bloques con `move` llamando a block.stepMover(physTime) en cada paso de física.
// Aquí sustituimos ese paso por uno con un reloj PROPIO que avanza solo mientras el jugador apunta o el
// pájaro vuela, con rampa suave de arranque/parada (las estructuras de encima no se sueltan).
// Cuando el disparo termina, todo se para → GameScene detecta "mundo quieto" y resuelve el turno.

/** ¿Deben moverse ahora las plataformas/obstáculos? */
function motionActive(scene) {
  if ((scene.physTime || 0) < GRACE) return false;
  const st = scene.state;
  if (st === 'RESOLVE' || st === 'WIN' || st === 'LOSE') return false;
  if (st === 'FLIGHT' && scene.api.birds().length === 0) return false;
  return true;
}

function getClock(scene) {
  let c = scene.__w8clock;
  if (!c || c.systems !== scene.systems) {
    c = scene.__w8clock = { systems: scene.systems, t: 0, rate: 0, lastPhys: -1 };
  }
  return c;
}

/** Avanza el reloj una vez por paso de física (lo llama el primer bloque que se mueve en ese paso) */
function clockTime(scene, physTime) {
  const c = getClock(scene);
  if (c.lastPhys !== physTime) {
    c.lastPhys = physTime;
    const target = motionActive(scene) ? 1 : 0;
    const k = PHYS.fixedDelta / 450; // ~0,45 s de rampa
    c.rate = target > c.rate ? Math.min(1, c.rate + k) : Math.max(0, c.rate - k);
    c.t += PHYS.fixedDelta * c.rate;
  }
  return c;
}

/** Despierta los cuerpos que tocan (o están encima de) un bloque cinemático */
function wakeAround(scene, block) {
  const MM = M();
  const bd = block.body;
  if (bd.isSleeping) MM.Sleeping.set(bd, false);
  const bb = bd.bounds;
  const region = { min: { x: bb.min.x - 6, y: bb.min.y - 260 }, max: { x: bb.max.x + 6, y: bb.max.y + 6 } };
  const list = scene.matter.world.localWorld.bodies;
  for (const o of list) {
    if (!o.isSleeping || o.isStatic) continue;
    const ob = o.bounds;
    if (ob.max.x < region.min.x || ob.min.x > region.max.x || ob.max.y < region.min.y || ob.min.y > region.max.y) continue;
    MM.Sleeping.set(o, false);
  }
}

/**
 * Los enemigos (cuerpo casi redondo) resbalan un poco sobre una plataforma que se desliza: los que
 * están de pie justo encima viajan con ella (como los bloques, que ya los arrastra el rozamiento).
 */
function carryEnemies(scene, block, dx, dy) {
  const bb = block.body.bounds;
  const top = bb.min.y;
  for (const e of scene.enemies) {
    if (e.dead || e.isMoving || e.kind === 'boss' || e.body.ignoreGravity) continue;
    const foot = e.body.position.y + e.radius;
    if (Math.abs(foot - (top - dy)) > 5 || e.x < bb.min.x || e.x > bb.max.x) continue;
    // misma velocidad horizontal que la plataforma: sin deslizamiento relativo
    M().Body.setVelocity(e.body, { x: dx, y: e.body.velocity.y });
  }
}

/** Sustituye el paso cinemático del bloque por el del reloj del mundo 8 */
function installMover(block, scene) {
  if (!block || !block.mover || block.__w8mover) return;
  block.__w8mover = true;
  const mv = block.mover;
  if (mv.type !== 'rotate' && mv.type !== 'path' && mv.phase) {
    // con fase, el paso original empezaría desplazado (salto brusco): se corrige el origen para que en
    // t = 0 la plataforma esté EXACTAMENTE donde la puso el nivel (las estructuras de encima no se rompen)
    const k0 = (1 - Math.cos((mv.phase / (mv.period || 3000)) * Math.PI * 2)) / 2;
    mv.x0 -= (mv.dx || 0) * k0;
    mv.y0 -= (mv.dy || 0) * k0;
  }
  const proto = Object.getPrototypeOf(block).stepMover;
  block.stepMover = function (physTime) {
    if (this.dead) return;
    const c = clockTime(scene, physTime);
    const m = this.mover;
    // Matter no mueve lo que está DORMIDO: mientras se mueve, despierta lo que lleva encima/al lado
    if (c.rate > 0) wakeAround(scene, this);
    if (m.type === 'rotate') {
      const Body = M().Body;
      const sp = m.speed || 1;
      Body.setAngle(this.body, m.a0 + (sp * c.t) / 1000);
      Body.setAngularVelocity(this.body, (sp * c.rate * PHYS.fixedDelta) / 1000);
      return;
    }
    // lineal / ruta: el paso original calcula posición y velocidad (= desplazamiento del paso)
    const px = this.body.position.x,
      py = this.body.position.y;
    proto.call(this, c.t);
    const dx = this.body.position.x - px,
      dy = this.body.position.y - py;
    if (dx || dy) carryEnemies(scene, this, dx, dy);
  };
}

/** ¿El texto del objetivo del nivel ya habla de esto? (para no repetir pistas) */
function objectiveMentions(level, word) {
  const t = (level && level.objective && level.objective.text) || '';
  return t.toLowerCase().includes(word);
}

/** Imagen con respaldo procedural */
function img(scene, key, x, y, depth) {
  PlaceholderFactory.ensure(scene, key);
  return scene.add.image(x, y, key).setDepth(depth);
}

/** Quita un manejador de 'beforeupdate' (el mundo de Matter puede no existir ya al cerrar la escena) */
function offStep(scene, fn) {
  try {
    if (fn && scene.matter && scene.matter.world) scene.matter.world.off('beforeupdate', fn);
  } catch (e) {
    /* escena cerrada */
  }
}

const isTagged = (b, tag) => b && !b.dead && (b.tag === tag || b.id === tag);

// ---------------------------------------------------------------------------
// Mecánicas
// ---------------------------------------------------------------------------
export default {
  // ===================================================================== GRAVEDAD BAJA
  lowGravity: {
    create(scene, cfg, level) {
      // level.gravity ya está aplicada por GameScene; cfg.y solo si se quiere cambiar en caliente
      if (cfg.y != null || !level.gravity) scene.api.setGravity({ x: cfg.x || 0, y: cfg.y ?? 0.55 });
      this.motes = [];
      // polvo espacial flotando (sube despacio): se nota que "todo pesa menos"
      PlaceholderFactory.ensure(scene, 'particle_dust');
      for (let i = 0; i < (cfg.motes ?? 16); i++) {
        const m = scene.add
          .image(900 + Math.random() * 1500, 150 + Math.random() * 640, 'particle_dust')
          .setDepth(DEPTHS.clouds + 1)
          .setScrollFactor(0.85)
          .setTint(i % 3 ? 0xb3e5fc : 0xe1bee7)
          .setBlendMode('ADD')
          .setAlpha(0.35 + Math.random() * 0.35)
          .setScale(0.15 + Math.random() * 0.25);
        m.vy = -(6 + Math.random() * 10);
        m.ph = Math.random() * 6;
        this.motes.push(m);
      }
      this.told = false;
    },
    update(time, dt) {
      for (const m of this.motes) {
        m.y += (m.vy * dt) / 1000;
        m.x += Math.sin(time * 0.0008 + m.ph) * 0.15;
        if (m.y < 80) m.y = GROUND_Y - 10;
      }
    },
    onQuestion() {
      if (this.told) return;
      this.told = true;
      const g = this.api.getGravity();
      // si el objetivo del nivel ya explica la gravedad, no se repite; la pista va EN COLA (api.hint):
      // aparece cuando se cierra la pregunta, sin tapar el objetivo ni solaparse con otras pistas
      if (g.y < 0.9 && !objectiveMentions(this.level, 'gravedad')) {
        this.api.hint('¡Poca gravedad! Los pájaros vuelan más lejos: mira la trayectoria', { color: 0x5c6bc0, icon: 'icon_bolt', duration: 2600 });
      }
    },
    destroy() {
      (this.motes || []).forEach((m) => m.scene && m.destroy());
      this.motes = [];
    },
  },

  // ===================================================================== CIELO ESPACIAL
  spaceSky: {
    create(scene, cfg) {
      // las nubes del v1 no pegan en el espacio
      (scene.clouds || []).forEach((c) => c.setVisible(false));
      this.stars = [];
      PlaceholderFactory.ensure(scene, 'fx_w8_star');
      PlaceholderFactory.ensure(scene, 'fx_w8_streak');
      for (let i = 0; i < (cfg.stars ?? 14); i++) {
        const s = scene.add
          .image(Math.random() * (GAME_W + 300), 40 + Math.random() * 380, 'fx_w8_star')
          .setScrollFactor(0.3)
          .setDepth(DEPTHS.clouds)
          .setBlendMode('ADD')
          .setScale(0.3 + Math.random() * 0.5);
        s.ph = Math.random() * 6;
        s.sp = 0.002 + Math.random() * 0.004;
        this.stars.push(s);
      }
      this.nextStreak = 2500;
      this.streaks = [];
    },
    update(time) {
      for (const s of this.stars) s.setAlpha(0.25 + 0.75 * Math.abs(Math.sin(time * s.sp + s.ph)));
      if (this.cfg.shooting === false || time < this.nextStreak) return;
      this.nextStreak = time + 3500 + Math.random() * 4000;
      // estrella fugaz (solo decorado)
      const sc = this.scene;
      const x = 200 + Math.random() * (GAME_W + 200);
      const y = 40 + Math.random() * 200;
      const st = sc.add.image(x, y, 'fx_w8_streak').setScrollFactor(0.3).setDepth(DEPTHS.clouds).setBlendMode('ADD').setRotation(0.45).setAlpha(0);
      sc.tweens.add({ targets: st, alpha: { from: 0, to: 0.9 }, duration: 150, yoyo: true, hold: 500 });
      sc.tweens.add({ targets: st, x: x + 380, y: y + 180, duration: 800, onComplete: () => st.destroy() });
    },
    destroy() {
      (this.stars || []).forEach((s) => s.scene && s.destroy());
      this.stars = [];
    },
  },

  // ===================================================================== PLATAFORMAS FLOTANTES
  floatingPlatform: {
    create(scene, cfg) {
      this.tag = cfg.tag || 'float';
      this.items = [];
      PlaceholderFactory.ensure(scene, 'fx_w8_thruster');
      for (const b of scene.blocks.filter((x) => isTagged(x, this.tag))) {
        installMover(b, scene);
        // dos propulsores bajo la plataforma (y un brillo)
        const flames = [-0.32, 0.32].map((k) =>
          img(scene, 'fx_w8_thruster', b.x + k * b.w, b.y + b.h / 2, DEPTHS.blocks - 1)
            .setOrigin(0.5, 0)
            .setBlendMode('ADD'),
        );
        const glow = img(scene, 'fx_flash', b.x, b.y + b.h, DEPTHS.blocks - 1.2).setBlendMode('ADD').setTint(0x4be3f0).setAlpha(0.35);
        glow.setDisplaySize(b.w * 1.3, 60);
        this.items.push({ b, flames, glow });
      }
    },
    update(time) {
      const c = getClock(this.scene);
      for (const it of this.items) {
        const b = it.b;
        const vis = !b.dead;
        it.flames.forEach((f, i) => {
          f.setVisible(vis);
          if (!vis) return;
          const k = [-0.32, 0.32][i];
          const cos = Math.cos(b.body.angle),
            sin = Math.sin(b.body.angle);
          f.setPosition(b.x + k * b.w * cos - (b.h / 2) * sin, b.y + k * b.w * sin + (b.h / 2) * cos);
          // la llama late más fuerte cuando la plataforma se mueve
          const fl = 0.85 + 0.15 * Math.sin(time * 0.05 + i * 2);
          f.setScale((b.h / 40) * 1.4 * fl, (0.55 + 0.25 * c.rate) * fl);
          f.setAlpha(0.75 + 0.25 * c.rate);
        });
        it.glow.setVisible(vis);
        if (vis) it.glow.setPosition(b.x, b.y + b.h * 0.9).setAlpha(0.25 + 0.1 * Math.sin(time * 0.006));
      }
    },
    destroy() {
      for (const it of this.items || []) {
        it.flames.forEach((f) => f.scene && f.destroy());
        if (it.glow.scene) it.glow.destroy();
      }
      this.items = [];
    },
  },

  // ===================================================================== OBSTÁCULOS MÓVILES
  movingObstacle: {
    create(scene, cfg) {
      this.tag = cfg.tag || 'obstacle';
      this.hubs = [];
      for (const b of scene.blocks.filter((x) => isTagged(x, this.tag))) {
        installMover(b, scene);
        if (b.mover && b.mover.type === 'rotate') {
          // eje central (decorado) para que se entienda que gira
          const h = img(scene, 'fx_w8_hub', b.x, b.y, DEPTHS.blocks + 0.5);
          h.setDisplaySize(Math.max(28, b.h * 1.6), Math.max(28, b.h * 1.6));
          this.hubs.push({ b, h });
        }
      }
      this.lastBonk = 0;
    },
    update(time) {
      for (const { b, h } of this.hubs) {
        h.setVisible(!b.dead);
        if (!b.dead) h.setPosition(b.x, b.y).setRotation(-time * 0.002);
      }
    },
    onBirdImpact(bird, other, vRel, point) {
      if (!isTagged(other, this.tag) || vRel < 1.5) return;
      const t = this.api.time;
      if (t - this.lastBonk < 300) return;
      this.lastBonk = t;
      sfx('w8_bonk');
      this.api.burst('spark', point.x, point.y, 8, 0xffe082);
    },
    destroy() {
      for (const { h } of this.hubs || []) if (h.scene) h.destroy();
      this.hubs = [];
    },
  },

  // ===================================================================== LLUVIA DE METEORITOS
  meteorShower: {
    create(scene, cfg) {
      this.turns = 0;
      this.announced = false;
      this.nextBg = 1500;
      PlaceholderFactory.ensure(scene, 'fx_w8_meteor');
    },
    update(time) {
      // meteoritos lejanos de decorado (sin física) para que el cielo "llueva" siempre
      if (time < this.nextBg) return;
      this.nextBg = time + 1800 + Math.random() * 2200;
      const sc = this.scene;
      const x = Math.random() * GAME_W;
      const m = sc.add.image(x, -40, 'fx_w8_meteor').setScrollFactor(0.35).setDepth(DEPTHS.clouds).setRotation(0.9).setScale(0.25 + Math.random() * 0.2).setAlpha(0.8);
      sc.tweens.add({ targets: m, x: x + 260, y: 380 + Math.random() * 120, alpha: 0, duration: 1600, ease: 'Quad.easeIn', onComplete: () => m.destroy() });
    },
    onTurnResolved() {
      this.turns++;
      const every = this.cfg.everyTurns ?? 1;
      if (this.turns % every !== 0) return null;
      if (!this.api.enemies().length) return null;
      const targets = this.pickTargets(this.cfg.count ?? 2);
      if (!targets.length) return null;
      if (!this.announced) {
        this.announced = true;
        this.api.banner('¡Lluvia de meteoritos!', { color: '#FFE0B2', stroke: '#BF360C', size: 58 });
      }
      // ayudan a romper la fortaleza, pero no ganan el nivel solos (api.hazard)
      this.api.hazard(1150 + 520 + (targets.length - 1) * 450 + 5000);
      targets.forEach((p, i) => this.api.after(i * 450, () => this.drop(p.x, p.y)));
      const xs = targets.map((p) => p.x);
      return { waitMs: 2300 + (targets.length - 1) * 450, focusX: (Math.min(...xs) + Math.max(...xs)) / 2 - GAME_W / 2 };
    },
    /** Puntos de impacto: bloques al azar (prefiere los que NO tienen gremlins pegados) */
    pickTargets(n) {
      const blocks = this.api.blocks().filter((b) => !b.body.isStatic && !b.tag && b.x > 1000);
      const enemies = this.api.enemies().filter((e) => e.kind !== 'boss');
      const pool = [];
      for (const b of blocks) {
        // mejor sobre los bloques SIN gremlins al lado: rompen el escenario, no resuelven el nivel
        const near = enemies.some((e) => Math.hypot(e.x - b.x, e.y - b.y) < 170);
        pool.push({ x: b.x, y: b.y, w: near ? 1 : 3 });
      }
      // sin bloques que romper, caen junto a un enemigo (lo hieren; api.hazard limita las bajas)
      if (!pool.length) for (const e of enemies) pool.push({ x: e.x, y: e.y, w: 1 });
      const out = [];
      while (out.length < n && pool.length) {
        const total = pool.reduce((s, p) => s + p.w, 0);
        let r = Math.random() * total;
        let k = 0;
        while (k < pool.length - 1 && (r -= pool[k].w) > 0) k++;
        const p = pool.splice(k, 1)[0];
        if (out.every((o) => Math.abs(o.x - p.x) > 120)) out.push({ x: p.x + (Math.random() - 0.5) * 30, y: p.y });
      }
      return out;
    },
    drop(x, y) {
      const sc = this.scene;
      if (!sc.sys.isActive()) return;
      const radius = this.cfg.radius ?? 95;
      sfx('w8_meteor_warn');
      this.api.warnRing(x, y, radius, {
        ms: 1150,
        color: 0xff7043,
        onDone: () => {
          const sx = x - 360,
            sy = -120;
          const m = sc.add.image(sx, sy, 'fx_w8_meteor').setDepth(DEPTHS.fx).setRotation(Math.atan2(y - sy, x - sx)).setScale(0.75);
          sfx('w8_meteor_fall');
          sc.tweens.add({
            targets: m,
            x,
            y,
            duration: 520,
            ease: 'Quad.easeIn',
            onComplete: () => {
              m.destroy();
              if (!sc.sys.isActive()) return;
              this.api.explode(x, y, { radius, force: this.cfg.force ?? 12, damage: this.cfg.damage ?? 45, source: 'meteor', tint: 0xff9100, tag: { id: 'meteorShower' } });
              this.api.burst('dust', x, y, 10, 0xffab91);
              this.api.shake(220, 0.008);
            },
          });
        },
      });
    },
  },

  // ===================================================================== BLOQUES MAGNÉTICOS
  magneticBlock: {
    create(scene, cfg) {
      this.tag = cfg.tag || 'magnet';
      this.R = cfg.radius ?? 280;
      this.k = cfg.strength ?? 1;
      this.magnets = scene.blocks
        .filter((b) => isTagged(b, this.tag))
        .map((b) => {
          b.setState('magnetic', true);
          const pol = b.def.polarity === -1 ? -1 : 1;
          if (pol < 0) {
            // el imán que repele es AZUL (el estado 'magnetic' lo tiñe de rojo por defecto)
            b.sprite.setTint(0x9ec5ff);
            if (b.glow) b.glow.setTintFill(0x448aff);
          }
          const ring = img(scene, 'fx_w8_aura', b.x, b.y, DEPTHS.blocks - 2)
            .setBlendMode('ADD')
            .setTint(pol > 0 ? 0xff5252 : 0x448aff)
            .setAlpha(0.35);
          ring.setScale((this.R * 2) / 256);
          const g = scene.add.graphics().setDepth(DEPTHS.blocks - 1.5);
          return { b, pol, ring, g, told: false };
        });
      this.step = () => this.physicsStep();
      scene.matter.world.on('beforeupdate', this.step);
    },
    /** Fuerzas magnéticas (por paso de física): pájaro en vuelo, metal suelto y robots blindados */
    physicsStep() {
      const sc = this.scene;
      if ((sc.physTime || 0) < GRACE) return;
      const birds = this.api.birds();
      if (!birds.length) return; // sin pájaro volando no se mueve nada (las torres siguen quietas)
      const grav = sc.matter.world.engine.gravity;
      const gk = grav.scale ?? 0.001;
      for (const mg of this.magnets) {
        const b = mg.b;
        if (b.dead) continue;
        const pull = (body, mult) => {
          const dx = b.x - body.position.x,
            dy = b.y - body.position.y;
          const d = Math.hypot(dx, dy);
          if (d > this.R || d < 8) return false;
          const fall = 1 - d / this.R;
          // hasta ~0,9 veces la gravedad normal en el centro del campo
          const f = body.mass * gk * 0.9 * this.k * mult * mg.pol * (0.25 + 0.75 * fall);
          body.force.x += (dx / d) * f;
          body.force.y += (dy / d) * f;
          return true;
        };
        for (const bird of birds) {
          if (bird.body && pull(bird.body, 1) && !mg.told) {
            mg.told = true;
            bird.scene.destruction.floatText(bird.x, bird.y - 40, mg.pol > 0 ? '¡Imán!' : '¡Repele!', { color: mg.pol > 0 ? '#FF8A80' : '#82B1FF', size: 30 });
            sfx('w8_magnet');
          }
        }
        // el metal suelto y los robots blindados también sienten el imán (mientras vuela el pájaro)
        for (const o of this.api.blocks()) if (o !== b && o.material === 'metal' && !o.body.isStatic && !o.tag) pull(o.body, 0.25);
        for (const e of this.api.enemies()) if (e.type === 'armoredrobot' && !e.isMoving) pull(e.body, 0.3);
      }
    },
    update(time) {
      for (const mg of this.magnets) {
        const b = mg.b;
        mg.g.clear();
        if (b.dead) {
          if (mg.ring.visible) {
            mg.ring.setVisible(false);
            this.api.floatText(b.x, b.y - 40, 'Imán apagado', { color: '#FFFFFF', size: 28 });
          }
          continue;
        }
        mg.ring.setPosition(b.x, b.y).setAlpha(0.25 + 0.12 * Math.sin(time * 0.005));
        // ondas: hacia dentro (atrae) o hacia fuera (repele)
        for (let i = 0; i < 3; i++) {
          let ph = ((time / 1400 + i / 3) % 1 + 1) % 1;
          if (mg.pol > 0) ph = 1 - ph;
          const r = 30 + ph * (this.R - 30);
          mg.g.lineStyle(3, mg.pol > 0 ? 0xff8a80 : 0x82b1ff, 0.5 * Math.sin(ph * Math.PI));
          mg.g.strokeCircle(b.x, b.y, r);
        }
      }
    },
    onLaunch() {
      for (const mg of this.magnets) mg.told = false;
    },
    destroy() {
      offStep(this.scene, this.step);
      this.step = null;
      for (const mg of this.magnets || []) {
        if (mg.ring.scene) mg.ring.destroy();
        if (mg.g.scene) mg.g.destroy();
      }
      this.magnets = [];
    },
  },

  // ===================================================================== CAMPO DE ENERGÍA
  energyField: {
    create(scene, cfg) {
      this.tag = cfg.tag || 'field';
      this.genTag = cfg.generatorTag || 'generator';
      this.walls = scene.blocks.filter((b) => isTagged(b, this.tag));
      this.gens = scene.blocks.filter((b) => isTagged(b, this.genTag));
      this.active = this.walls.length > 0;
      this.glows = this.walls.map((w) => {
        w.invulnerable = true;
        w.sprite.setBlendMode('ADD');
        // halo cian alrededor del muro (se ve bien sobre fondos claros y oscuros)
        const gl = img(scene, 'fx_flash', w.x, w.y, DEPTHS.blocks - 0.6).setBlendMode('ADD').setTint(0x26c6da);
        gl.setDisplaySize(w.w + 46, w.h + 46);
        return gl;
      });
      this.g = scene.add.graphics().setDepth(DEPTHS.blocks + 1).setBlendMode('ADD');
      this.nextArc = 0;
      this.told = false;
      this.lastZap = 0;
    },
    update(time) {
      if (!this.active) return;
      this.walls.forEach((w, i) => {
        if (w.dead) return;
        w.sprite.setAlpha(0.75 + 0.25 * Math.sin(time * 0.012 + w.x));
        this.glows[i].setAlpha(0.45 + 0.2 * Math.sin(time * 0.008 + i));
      });
      if (time < this.nextArc) return;
      this.nextArc = time + 90;
      // arcos eléctricos de cada generador vivo a su muro más cercano
      const g = this.g;
      g.clear();
      for (const gen of this.gens) {
        if (gen.dead) continue;
        let best = null,
          bd = Infinity;
        for (const w of this.walls) {
          if (w.dead) continue;
          const d = Math.hypot(w.x - gen.x, w.y - gen.y);
          if (d < bd) (bd = d), (best = w);
        }
        if (!best) continue;
        const tx = best.x,
          ty = best.y + (gen.y < best.y ? -best.h * 0.35 : best.h * 0.35);
        for (const [lw, col, a] of [
          [7, 0x4be3f0, 0.35],
          [2.5, 0xffffff, 0.9],
        ]) {
          g.lineStyle(lw, col, a);
          g.beginPath();
          g.moveTo(gen.x, gen.y - gen.h * 0.1);
          const n = 7;
          for (let i = 1; i < n; i++) {
            const k = i / n;
            g.lineTo(gen.x + (tx - gen.x) * k + (Math.random() - 0.5) * 22, gen.y + (ty - gen.y) * k + (Math.random() - 0.5) * 22);
          }
          g.lineTo(tx, ty);
          g.strokePath();
        }
      }
    },
    onQuestion() {
      if (this.told || !this.active) return;
      this.told = true;
      if (objectiveMentions(this.level, 'generador')) return; // el objetivo ya lo explica
      this.api.hint(`Rompe los generadores o consigue una racha de ${this.cfg.streak ?? 3} aciertos para apagar el campo de energía`, {
        color: 0x00acc1,
        icon: 'icon_bolt',
        duration: 3200,
      });
    },
    onAnswer({ correct, streak }) {
      if (this.active && correct && streak >= (this.cfg.streak ?? 3)) this.disable(`¡Racha de ${streak}! Campo de energía desactivado`);
    },
    onBlockBroken(block) {
      if (!this.active || !isTagged(block, this.genTag)) return;
      const left = this.gens.filter((g) => !g.dead && g !== block).length;
      sfx('w8_zap');
      if (left === 0) this.api.after(250, () => this.disable('¡Generadores rotos! El campo se apaga'));
      else this.api.floatText(block.x, block.y - 50, `¡Quedan ${left}!`, { color: '#80DEEA', size: 32 });
    },
    onBirdImpact(bird, other, vRel, point) {
      if (!this.active || !isTagged(other, this.tag)) return;
      const t = this.api.time;
      if (t - this.lastZap < 400) return;
      this.lastZap = t;
      sfx('w8_zap');
      this.api.burst('spark', point.x, point.y, 12, 0x80deea);
      this.api.floatText(point.x, point.y - 30, '¡Bzzz!', { color: '#80DEEA', size: 30 });
    },
    disable(text) {
      if (!this.active) return;
      this.active = false;
      this.g.clear();
      for (const gl of this.glows) this.scene.tweens.add({ targets: gl, alpha: 0, scaleX: gl.scaleX * 1.5, duration: 450, onComplete: () => gl.destroy() });
      this.glows = [];
      sfx('w8_field_down');
      this.api.banner(text, { color: '#E0F7FA', stroke: '#006064', size: 50 });
      for (const w of this.walls) {
        if (w.dead) continue;
        w.invulnerable = false;
        this.scene.destruction.breakBlock(w, { source: { type: 'mechanic', id: 'energyField' } });
        this.api.burst('spark', w.x, w.y, 14, 0x80deea);
      }
      this.scene.destruction.wakeAll();
    },
    destroy() {
      if (this.g && this.g.scene) this.g.destroy();
      this.g = null;
      for (const gl of this.glows || []) if (gl.scene) gl.destroy();
      this.glows = [];
    },
  },
};

export { motionActive, installMover, getClock };
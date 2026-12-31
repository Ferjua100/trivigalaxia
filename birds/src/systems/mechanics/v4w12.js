// Mecánicas de nivel del MUNDO 12 «El Universo Legendario» (4.0). Dueño: agente `world12`.
// Formato: systems/MechanicsSystem.js (type → { create(scene, cfg, level), update(time, dt), destroy(), ...ganchos del bus }).
// Uso en un nivel: mechanics: [{ type: 'w12Planets', ...cfg }]. Ayudas de nivel: data/levels/world12.js (PLANETS, HOLES,
// METEORS, SHIELDS, ORBIT, MAGNETS, orbitPlat, magnet, shieldGen…). Cada mecánica da su pista (api.hint) la primera vez
// y avisa SIEMPRE antes de cambiar algo. Las fuerzas del espacio SOLO mueven a los pájaros en vuelo (nunca derriban un
// nivel ellas solas) y LA LÍNEA DE PUNTERÍA LAS ENSEÑA: se curva igual que se curvará el vuelo.
//
//   w12Planets     GRAVEDAD PLANETARIA (obj_planet): cada planeta atrae al pájaro que pasa por su campo y le curva la
//                  trayectoria (se puede rodear un muro «dando la vuelta» al planeta). El planeta es sólido: rebota.
//                  cfg {planets:[{x, y, r=270 (campo), pull=1.5 (en gravedades), size=52, solid=true}], hint}
//   w12BlackHoles  AGUJEROS NEGROS (obj_blackhole): tiran mucho más fuerte. El pájaro que cae al centro NO se pierde:
//                  el agujero lo ESCUPE con la velocidad `spit` (una catapulta cósmica; la línea de puntos lo enseña).
//                  Los escombros que vuelan cerca y los enemigos que caen dentro son tragados.
//                  cfg {holes:[{x, y, r=300, pull=2.2, core=36, spit:{x, y}}], hint}
//   w12Meteors     METEORITOS (bp_meteor): cada `every` turnos cae uno donde marca el anillo (el anillo aparece ANTES de
//                  la pregunta y el meteorito cae después de tu disparo). Un ACIERTO A LA PRIMERA lo desvía hacia el
//                  enemigo más fuerte.
//                  cfg {every=2, first=every, count=1, spots:[x…] | range:[x0, x1], radius=105, damage=70, hint}
//   w12Shields     ESCUDOS ENERGÉTICOS (obj_shieldgen4): muros de energía que solo paran a los pájaros. Se apagan al
//                  romper su generador, con `hits` rebotes (sobrecarga) o, durante un disparo, con una racha de 2.
//                  cfg {walls:[{x, y1, y2, gen: 'tag del bloque generador', hits=3}], hint}
//   w12Orbit       PLATAFORMAS ORBITALES (obj_orbitplat): giran alrededor de un centro con lo que llevan encima.
//                  mode 'turn' (por defecto): avanzan un paso de órbita al acabar cada turno (quietas mientras apuntas;
//                  una silueta enseña dónde estarán). mode 'spin': giran sin parar, despacio.
//                  Bloques: {static, invulnerable, texture:'obj_orbitplat', tag:'w12_orbit', orbit:{cx, cy, rx, ry, phase}}.
//                  cfg {tag='w12_orbit', mode='turn', steps=6 (pasos por vuelta), period=20000 (ms por vuelta en 'spin'), hint}
//   w12Magnets     CAMPOS MAGNÉTICOS (obj_magnet): el imán rojo ATRAE y el azul REPELE a los pájaros (la línea de
//                  puntos se curva). Si un pájaro TOCA el imán, suelta un PULSO que arranca de su sitio todo el METAL
//                  cercano (vigas de metal, soldados y robots con armadura). Con `flip`, la polaridad cambia cada n turnos.
//                  Bloques: {m:'metal', static, invulnerable, texture:'obj_magnet', tag:'w12_magnet', pol: 1 | -1}.
//                  cfg {tag='w12_magnet', radius=300, pull=1.1, pulse=9, flip=0, hint}
//
// Utilidades exportadas (enemigos y Astrion): planetMech/holeMech/meteorMech(scene, make), pullAccel, G_STEP.

import { DEPTHS, GROUND_Y, GAME_W, PHYS } from '../../config/constants.js';
import { BIRD_FRICTION_AIR } from '../../entities/Bird.js';
import AudioManager from '../../core/AudioManager.js';
import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import EventBus from '../../core/EventBus.js';
import * as Telegraph from '../../ui/Telegraph.js';
import { MechHud, markBird, BIRD_BIT, DOME_CAT } from './v3util.js';
import { addTrajMod, teleportBird, bindAll } from './v4w11.js';

const M = () => Phaser.Physics.Matter.Matter;
const sfx = (name, opts) => AudioManager.play(name, opts);
const alive = (o) => o && o.scene;
const kill = (o) => {
  if (alive(o)) o.destroy();
};
const closing = (scene) => !scene.sys || !scene.sys.isActive() || (scene.systems && scene.systems.destroyed);
const img = (scene, key, x, y, depth) => {
  PlaceholderFactory.ensure(scene, key);
  return scene.add.image(x, y, key).setDepth(depth);
};
const DT2 = PHYS.fixedDelta * PHYS.fixedDelta;
/** Gravedad normal en px por paso² (las fuerzas del espacio se miden en «gravedades») */
export const G_STEP = 0.001 * PHYS.gravityY * DT2;
const FA = 1 - BIRD_FRICTION_AIR;
const focus = (scene, x) => Phaser.Math.Clamp(x - GAME_W / 2, 0, scene.maxScrollX ?? 800);

/**
 * Aceleración (px/paso²) que un campo c = {x, y, R, k, sign} da a un punto: cae con la distancia y es `k` gravedades
 * junto al centro. Devuelve {ax, ay, d} o null si está fuera del campo.
 */
export function pullAccel(c, x, y) {
  const dx = c.x - x;
  const dy = c.y - y;
  const d = Math.hypot(dx, dy);
  if (d > c.R || d < 4) return null;
  const f = G_STEP * c.k * (c.sign ?? 1) * (0.3 + 0.7 * (1 - d / c.R));
  return { ax: (dx / d) * f, ay: (dy / d) * f, d };
}
/** Empuja un cuerpo con una aceleración por paso (dentro de 'beforeupdate') */
const push = (body, ax, ay) => {
  body.force.x += (body.mass * ax) / DT2;
  body.force.y += (body.mass * ay) / DT2;
};
const flying = (scene) => (scene.flyingBirds || []).filter((b) => b.state === 'flying' && b.body && !b.body.isStatic && !b.frozen);
const refreshDots = (scene) => {
  try {
    if (scene.slingshot && scene.slingshot.aiming && scene.slingshot.updateDots) scene.slingshot.updateDots();
  } catch (e) {
    /* sin pájaro cargado */
  }
};

function mech(scene, type, make = false) {
  const ms = scene.systems && scene.systems.get('MechanicsSystem');
  if (!ms) return null;
  return ms.get(type)[0] || (make ? ms.spawn({ type, hint: false }) : null);
}
export const planetMech = (scene, make = false) => mech(scene, 'w12Planets', make);
export const holeMech = (scene, make = false) => mech(scene, 'w12BlackHoles', make);
export const meteorMech = (scene, make = false) => mech(scene, 'w12Meteors', make);

/** Anillos que se encogen hacia el centro (campo que atrae) o crecen (campo que repele) */
function drawField(g, t, c, color, dir = 1, n = 3) {
  for (let i = 0; i < n; i++) {
    let k = ((t * 0.00035 + i / n) % 1 + 1) % 1;
    if (dir > 0) k = 1 - k;
    const r = c.inner + (c.R - c.inner) * k;
    g.lineStyle(3, color, 0.34 * Math.sin((dir > 0 ? 1 - k : k) * Math.PI));
    g.strokeCircle(c.x, c.y, r);
  }
  g.lineStyle(2, color, 0.16).strokeCircle(c.x, c.y, c.R);
}

export default {
  // ===================================================================== GRAVEDAD PLANETARIA
  w12Planets: {
    create(scene, cfg) {
      bindAll(this);
      this.planets = [];
      this.said = new WeakSet();
      this.entered = 0;
      this.g = scene.add.graphics().setDepth(DEPTHS.blocks - 0.9);
      for (const p of cfg.planets || []) this.addPlanet(p);
      this.stepHandler = () => this.step();
      scene.matter.world.on('beforeupdate', this.stepHandler);
      this.offTraj = addTrajMod(scene, (st) => {
        for (const o of this.planets) {
          const a = pullAccel(o, st.x, st.y);
          if (!a) continue;
          st.vx += a.ax / FA;
          st.vy += a.ay / FA;
        }
      });
      if (this.planets.length && cfg.hint !== false) this.api.hint(cfg.hint || '¡Gravedad planetaria! El planeta atrae a tu pájaro y le curva el vuelo. Mira la línea de puntos: ¡se dobla alrededor del planeta!');
    },
    /** Añade un planeta (también lo usa Astrion). Devuelve el planeta. */
    addPlanet(p) {
      const { scene } = this;
      const size = p.size ?? 52;
      const o = { x: p.x, y: p.y, R: p.r ?? 270, k: p.pull ?? 1.5, size, inner: size, t0: Math.random() * 4000, color: p.color ?? 0x8fd8ff, body: null };
      o.glow = img(scene, 'fx_flash', o.x, o.y, DEPTHS.blocks - 0.8).setBlendMode('ADD').setTint(o.color).setAlpha(0.22).setScale((size * 4.4) / 128);
      o.im = img(scene, p.key || 'obj_planet', o.x, o.y, DEPTHS.blocks - 0.5);
      o.baseK = (size * 3) / o.im.width; // el dibujo incluye los anillos: el planeta ocupa 2/3 del ancho
      o.im.setScale(0.01);
      scene.tweens.add({ targets: o.im, scale: o.baseK, duration: 420, ease: 'Back.easeOut' });
      if (p.solid !== false) {
        o.body = scene.matter.add.circle(o.x, o.y, size * 0.92, { isStatic: true, label: 'w12_planet', restitution: 0.5, friction: 0.2 }, 24);
        o.body.mbEntity = { kind: 'ground', dead: false, w12: 'planet' };
      }
      this.planets.push(o);
      refreshDots(scene);
      return o;
    },
    removePlanet(o) {
      if (!o) return;
      const { scene } = this;
      this.planets = this.planets.filter((x) => x !== o);
      if (o.body) {
        const body = o.body;
        o.body = null;
        this.api.defer(() => {
          try {
            scene.matter.world.remove(body);
          } catch (e) {
            /* ya eliminado */
          }
        });
      }
      scene.tweens.killTweensOf(o.im);
      kill(o.glow);
      if (alive(o.im)) scene.tweens.add({ targets: o.im, scale: 0, alpha: 0, duration: 260, onComplete: () => o.im.destroy() });
      refreshDots(scene);
    },
    step() {
      const s = this.scene;
      if (!this.planets.length) return;
      for (const b of flying(s)) {
        for (const o of this.planets) {
          const a = pullAccel(o, b.body.position.x, b.body.position.y);
          if (!a) continue;
          if (b.body.isSleeping) M().Sleeping.set(b.body, false);
          push(b.body, a.ax, a.ay);
          if (!this.said.has(b)) {
            this.said.add(b);
            this.entered++;
            sfx('w12_gravity', { minGap: 0.25 });
            if (this.entered <= 2) this.api.floatText(b.body.position.x, b.body.position.y - 44, '¡Gravedad!', { color: '#B3E5FC', size: 30 });
          }
        }
      }
    },
    update(t) {
      const g = this.g;
      if (!alive(g)) return;
      g.clear();
      for (const o of this.planets) {
        drawField(g, t + o.t0, o, o.color, 1);
        if (alive(o.im) && o.im.scale >= o.baseK * 0.98) {
          o.im.rotation = Math.sin((t + o.t0) * 0.0007) * 0.12;
          o.im.setScale(o.baseK * (1 + 0.025 * Math.sin((t + o.t0) * 0.003)));
        }
        if (alive(o.glow)) o.glow.setAlpha(0.18 + 0.08 * Math.sin((t + o.t0) * 0.004));
      }
    },
    qa() {
      return { entered: this.entered, planets: this.planets.map((o) => ({ x: o.x, y: o.y, R: o.R, k: o.k, size: o.size })) };
    },
    destroy() {
      try {
        this.scene.matter.world.off('beforeupdate', this.stepHandler);
      } catch (e) {
        /* escena cerrada */
      }
      if (this.offTraj) this.offTraj();
      for (const o of this.planets || []) {
        if (this.scene.tweens) this.scene.tweens.killTweensOf(o.im);
        kill(o.im);
        kill(o.glow);
      }
      this.planets = [];
      kill(this.g);
      this.g = null;
    },
  },

  // ===================================================================== AGUJEROS NEGROS
  w12BlackHoles: {
    create(scene, cfg) {
      bindAll(this);
      this.holes = [];
      this.used = new WeakMap(); // pájaro → Set de agujeros que ya lo han escupido
      this.swallowed = 0;
      this.eaten = 0;
      this.nextEat = 0;
      this.g = scene.add.graphics().setDepth(DEPTHS.blocks - 0.9);
      for (const h of cfg.holes || []) this.addHole(h);
      this.stepHandler = () => this.step();
      scene.matter.world.on('beforeupdate', this.stepHandler);
      const seen = new Set();
      this.offTraj = addTrajMod(scene, (st, g, i) => {
        if (i === 1) seen.clear();
        for (const o of this.holes) {
          if (seen.has(o)) continue;
          const a = pullAccel(o, st.x, st.y);
          if (!a) continue;
          if (a.d < o.core) {
            seen.add(o);
            st.x = o.x;
            st.y = o.y;
            st.vx = o.spit.x;
            st.vy = o.spit.y;
            continue;
          }
          st.vx += a.ax / FA;
          st.vy += a.ay / FA;
        }
      });
      if (this.holes.length && cfg.hint !== false) this.api.hint(cfg.hint || '¡Un agujero negro! Tira muy fuerte de tu pájaro. Si cae dentro no se pierde: el agujero lo ESCUPE por donde marca la línea de puntos');
    },
    addHole(h) {
      const { scene } = this;
      const core = h.core ?? 36;
      const o = { x: h.x, y: h.y, R: h.r ?? 300, k: h.pull ?? 2.2, core, inner: core, spit: { x: (h.spit && h.spit.x) ?? 5, y: (h.spit && h.spit.y) ?? -15 }, t0: Math.random() * 4000, flash: 0 };
      o.glow = img(scene, 'fx_flash', o.x, o.y, DEPTHS.blocks - 0.8).setBlendMode('ADD').setTint(0xb388ff).setAlpha(0.2).setScale((core * 5) / 128);
      o.im = img(scene, 'obj_blackhole', o.x, o.y, DEPTHS.blocks - 0.5);
      o.baseK = (core * 4.6) / o.im.width;
      o.im.setScale(0.01);
      scene.tweens.add({ targets: o.im, scale: o.baseK, duration: 480, ease: 'Back.easeOut' });
      // flecha: por dónde escupe
      o.arrow = img(scene, 'fx_arrow_up', o.x, o.y, DEPTHS.blocks - 0.4).setTint(0xffe082).setAlpha(0.8);
      o.arrow.setScale(34 / o.arrow.height);
      this.holes.push(o);
      refreshDots(scene);
      return o;
    },
    /** Cambia hacia dónde escupe un agujero (Astrion: un acierto lo pone a tu favor) */
    setSpit(o, x, y) {
      if (!o) return;
      o.spit = { x, y };
      refreshDots(this.scene);
    },
    removeHole(o) {
      if (!o) return;
      const { scene } = this;
      this.holes = this.holes.filter((x) => x !== o);
      scene.tweens.killTweensOf(o.im);
      kill(o.glow);
      kill(o.arrow);
      if (alive(o.im)) scene.tweens.add({ targets: o.im, scale: 0, alpha: 0, angle: 200, duration: 300, onComplete: () => o.im.destroy() });
      refreshDots(scene);
    },
    swallow(b, o) {
      const s = this.scene;
      let set = this.used.get(b);
      if (!set) this.used.set(b, (set = new Set()));
      set.add(o);
      this.swallowed++;
      o.flash = this.api.time + 420;
      this.api.burst('spark', b.body.position.x, b.body.position.y, 10, 0xb388ff);
      teleportBird(s, b, o.x, o.y, { x: o.spit.x, y: o.spit.y });
      this.api.burst('spark', o.x, o.y, 14, 0xffe082);
      sfx('w12_hole_spit', { minGap: 0.08 });
      this.api.floatText(o.x, o.y - o.core - 40, this.swallowed === 1 ? '¡Glup!… ¡y lo escupe!' : '¡Glup!', { color: '#E1BEE7', size: 30 });
    },
    step() {
      const s = this.scene;
      if (!this.holes.length) return;
      const birds = flying(s);
      for (const b of birds) {
        const set = this.used.get(b);
        for (const o of this.holes) {
          if (set && set.has(o)) continue;
          const a = pullAccel(o, b.body.position.x, b.body.position.y);
          if (!a) continue;
          if (a.d < o.core) {
            this.swallow(b, o);
            continue;
          }
          if (b.body.isSleeping) M().Sleeping.set(b.body, false);
          push(b.body, a.ax, a.ay);
          if (!o.told) {
            o.told = true;
            sfx('w12_hole_pull', { minGap: 0.3 });
          }
        }
      }
      // los escombros que ya vuelan (nunca lo que está quieto) también son arrastrados
      if (!birds.length || (s.physTime || 0) < PHYS.settleGraceMs) return;
      for (const o of this.holes) {
        for (const e of [...s.blocks, ...s.enemies]) {
          const body = e.body;
          if (e.dead || !body || body.isStatic || body.isSleeping || body.speed < 1.4 || e.kind === 'boss' || body.ignoreGravity) continue;
          const a = pullAccel({ x: o.x, y: o.y, R: o.R * 0.75, k: o.k * 0.7 }, body.position.x, body.position.y);
          if (a) push(body, a.ax, a.ay);
        }
      }
    },
    /** Lo que cae al centro es tragado (enemigos: vencidos; bloques sueltos: destruidos) */
    eat() {
      const s = this.scene;
      const d = s.destruction;
      if (!d || d.inGrace()) return;
      for (const o of this.holes) {
        for (const e of s.enemies) {
          if (e.dead || e.kind === 'boss' || e.body.isStatic) continue;
          if (Math.hypot(e.x - o.x, e.y - o.y) > o.core + e.radius * 0.35) continue;
          this.eaten++;
          o.flash = this.api.time + 420;
          this.api.floatText(o.x, o.y - o.core - 40, '¡Tragado!', { color: '#E1BEE7', size: 32 });
          sfx('w12_hole_eat', { minGap: 0.1 });
          d.killEnemy(e);
        }
        for (const b of s.blocks) {
          if (b.dead || b.body.isStatic || b.invulnerable) continue;
          if (Math.hypot(b.x - o.x, b.y - o.y) > o.core) continue;
          this.eaten++;
          o.flash = this.api.time + 300;
          sfx('w12_hole_eat', { minGap: 0.1 });
          this.api.damage(b, 99999, { type: 'mechanic', id: 'w12BlackHoles' });
        }
      }
    },
    update(t) {
      const g = this.g;
      if (!alive(g)) return;
      g.clear();
      if (t > this.nextEat) {
        this.nextEat = t + 90;
        this.eat();
      }
      for (const o of this.holes) {
        drawField(g, (t + o.t0) * 1.6, o, 0xb388ff, 1, 4);
        const hot = t < o.flash;
        if (alive(o.im) && o.im.scale >= o.baseK * 0.98) {
          o.im.setScale(o.baseK * (1 + 0.04 * Math.sin((t + o.t0) * 0.004) + (hot ? 0.2 : 0)));
          o.im.rotation = Math.sin((t + o.t0) * 0.0009) * 0.1;
        }
        if (alive(o.glow)) o.glow.setAlpha(0.18 + 0.1 * Math.sin((t + o.t0) * 0.005) + (hot ? 0.3 : 0));
        if (alive(o.arrow)) {
          const ang = Math.atan2(o.spit.y, o.spit.x);
          const d = o.core + 26 + 6 * Math.sin(t * 0.008);
          o.arrow.setPosition(o.x + Math.cos(ang) * d, o.y + Math.sin(ang) * d);
          o.arrow.rotation = ang + Math.PI / 2;
          o.arrow.setAlpha(0.55 + 0.35 * Math.sin(t * 0.008));
        }
      }
    },
    qa() {
      return { swallowed: this.swallowed, eaten: this.eaten, holes: this.holes.map((o) => ({ x: o.x, y: o.y, R: o.R, core: o.core, spit: o.spit })) };
    },
    destroy() {
      try {
        this.scene.matter.world.off('beforeupdate', this.stepHandler);
      } catch (e) {
        /* escena cerrada */
      }
      if (this.offTraj) this.offTraj();
      for (const o of this.holes || []) {
        if (this.scene.tweens) this.scene.tweens.killTweensOf(o.im);
        kill(o.im);
        kill(o.glow);
        kill(o.arrow);
      }
      this.holes = [];
      kill(this.g);
      this.g = null;
    },
  },

  // ===================================================================== METEORITOS
  w12Meteors: {
    create(scene, cfg) {
      bindAll(this);
      this.every = Math.max(1, cfg.every ?? 2);
      this.first = cfg.first ?? this.every;
      this.count = cfg.count ?? 1;
      this.spots = Array.isArray(cfg.spots) && cfg.spots.length ? cfg.spots : null;
      this.range = cfg.range || [1250, 2150];
      this.radius = cfg.radius ?? 105;
      this.damage = cfg.damage ?? 70;
      this.auto = cfg.auto !== false; // false = solo caen cuando alguien llama a schedule() (Astrion)
      this.idx = 0;
      this.turn = 1;
      this.marks = [];
      this.fallen = 0;
      this.retargets = 0;
      this.missed = false;
      this.flying = [];
      this.g = scene.add.graphics().setDepth(DEPTHS.fx - 2);
      PlaceholderFactory.ensure(scene, 'bp_meteor');
      if (this.due(1)) this.place(true);
      if (this.auto) this.hud();
      if (cfg.hint !== false) this.api.hint(cfg.hint || '¡Lluvia de meteoritos! El anillo marca dónde caerá el próximo, DESPUÉS de tu disparo. Si aciertas a la primera… ¡lo desvías contra los enemigos!');
    },
    due(turn) {
      return this.auto && turn >= this.first && (turn - this.first) % this.every === 0;
    },
    /** Turnos que faltan para el próximo meteorito (0 = tras este disparo) */
    left() {
      if (this.marks.length) return 0;
      if (this.turn <= this.first) return this.first - this.turn;
      const k = (this.turn - this.first) % this.every;
      return k === 0 ? 0 : this.every - k;
    },
    hud(pulse = false) {
      const h = MechHud.get(this.scene);
      if (!this.auto) return void h.remove('w12meteor');
      const n = this.left();
      h.set('w12meteor', { icon: 'bp_meteor', text: n <= 0 ? '¡Meteorito tras este disparo!' : n === 1 ? 'Meteorito en 1 turno' : `Meteorito en ${n} turnos`, color: n <= 0 ? '#C2410C' : '#2B2D42', pulse });
    },
    /** Altura de lo primero que encontraría un meteorito que cae en x */
    surface(x) {
      let y = GROUND_Y;
      for (const b of this.api.blocks()) if (!b.def.sensor && b.body.collisionFilter.mask !== 0 && Math.abs(b.x - x) < b.w / 2 + 6) y = Math.min(y, b.y - b.h / 2);
      return y;
    },
    /** Marca un meteorito para el final de este turno (también lo usan Astrion y las pruebas) */
    schedule(x) {
      const m = { x, y: this.surface(x), aimed: false };
      this.marks.push(m);
      return m;
    },
    /** Marca los meteoritos del turno que empieza (antes de su pregunta: así un acierto a la primera puede desviarlos) */
    place(silent = false) {
      if (this.marks.length || closing(this.scene)) return;
      for (let i = 0; i < this.count; i++) {
        const x = this.spots ? this.spots[this.idx++ % this.spots.length] : Math.round(this.range[0] + Math.random() * (this.range[1] - this.range[0]));
        this.schedule(x);
      }
      if (this.auto) this.hud(true);
      if (silent) return;
      sfx('w12_meteor_warn', { minGap: 0.3 });
      Telegraph.banner(this.scene, '¡Un meteorito caerá donde marca el anillo!', { size: 36, y: 200, ms: 1500, color: '#FFCC80' });
    },
    onAimStart(bird, turn) {
      this.turn = turn;
      if (this.auto) this.hud(this.marks.length > 0);
    },
    onAnswer({ correct }) {
      if (!correct) {
        this.missed = true;
        return;
      }
      if (this.missed || !this.marks.length || this.marks.every((m) => m.aimed)) return;
      // acierto a la primera: cada meteorito se desvía hacia un enemigo (el más fuerte primero)
      const foes = this.api
        .enemies()
        .filter((e) => e.x > 1100 && e.x < 2300)
        .sort((a, b) => (b.kind === 'boss') - (a.kind === 'boss') || b.hp - a.hp);
      if (!foes.length) return;
      this.marks.forEach((m, i) => {
        if (m.aimed) return;
        const e = foes[i % foes.length];
        m.aimed = true;
        m.x = Math.round(e.x);
        m.y = e.y + (e.radius || 30) * 0.5; // desviado: atraviesa lo que haya y estalla junto al enemigo
      });
      this.retargets++;
      sfx('w12_meteor_aim', { minGap: 0.3 });
      Telegraph.banner(this.scene, '¡Tu acierto desvía el meteorito\ncontra los enemigos!', { size: 38, y: 210, ms: 1500, color: '#B9FFB0', stroke: '#1E9E54' });
    },
    onTurnResolved() {
      this.missed = false;
      const marks = this.marks;
      this.marks = [];
      marks.forEach((m, i) => this.api.after(i * 320, () => this.drop(m)));
      const wait = marks.length ? 1500 + marks.length * 320 : 0;
      // el turno que viene: ¿le toca meteorito? Se marca ya (cuando termine de caer el de este turno)
      this.turn++;
      const next = this.due(this.turn);
      if (next) this.api.after(Math.max(60, wait - 200), () => this.place());
      else if (this.auto) this.hud();
      if (!marks.length) return next ? { waitMs: 700 } : null;
      const xs = marks.map((m) => m.x);
      return { waitMs: wait, focusX: focus(this.scene, (Math.min(...xs) + Math.max(...xs)) / 2) };
    },
    drop(m) {
      const s = this.scene;
      if (closing(s)) return;
      const im = s.add.image(m.x + 430, m.y - 760, 'bp_meteor').setDepth(DEPTHS.fx + 1);
      im.setScale(150 / im.width);
      im.rotation = -0.5;
      this.flying.push(im);
      sfx('w12_meteor_fall', { minGap: 0.1 });
      s.tweens.add({
        targets: im,
        x: m.x,
        y: m.y - 30,
        duration: 620,
        ease: 'Quad.easeIn',
        onComplete: () => {
          this.flying = this.flying.filter((x) => x !== im);
          im.destroy();
          if (closing(s)) return;
          this.fallen++;
          this.api.hazard(4000);
          this.api.explode(m.x, m.y - 20, { radius: this.radius, force: 14, damage: this.damage, source: 'meteor', tint: 0xff9a3d, tag: { id: 'w12Meteors' } });
          this.api.shake(220, 0.009);
          sfx('w12_meteor_hit', { minGap: 0.05 });
        },
      });
    },
    update(t) {
      const g = this.g;
      if (!alive(g)) return;
      g.clear();
      for (const m of this.marks) {
        const p = 0.5 + 0.5 * Math.sin(t * 0.009);
        const col = m.aimed ? 0x8bff8b : 0xff9a3d;
        g.lineStyle(5, col, 0.5 + 0.4 * p).strokeCircle(m.x, m.y - 8, this.radius * (0.55 + 0.08 * p));
        g.lineStyle(2, 0xffffff, 0.5).strokeCircle(m.x, m.y - 8, this.radius * 0.3);
        g.lineStyle(3, col, 0.4);
        // estela punteada por donde llegará
        for (let k = 0.06; k < 1; k += 0.11) {
          const x0 = m.x + 430 * k;
          const y0 = m.y - 30 - 730 * k;
          g.lineBetween(x0, y0, x0 + 24, y0 - 40);
        }
      }
    },
    qa() {
      return { turn: this.turn, left: this.left(), marks: this.marks.map((m) => ({ x: m.x, y: Math.round(m.y), aimed: m.aimed })), fallen: this.fallen, retargets: this.retargets };
    },
    destroy() {
      const s = this.scene;
      for (const im of this.flying || []) {
        if (s && s.tweens) s.tweens.killTweensOf(im);
        kill(im);
      }
      this.flying = [];
      this.marks = [];
      kill(this.g);
      this.g = null;
      const h = s && s.mechHud;
      if (h && !h.dead) h.remove('w12meteor');
    },
  },

  // ===================================================================== ESCUDOS ENERGÉTICOS
  w12Shields: {
    create(scene, cfg) {
      bindAll(this);
      this.walls = [];
      this.bounces = 0;
      this.g = scene.add.graphics().setDepth(DEPTHS.blocks + 0.6);
      for (const w of cfg.walls || []) this.addWall(w);
      scene.api.birds().forEach(markBird);
      if (this.walls.length && cfg.hint !== false) this.api.hint(cfg.hint || '¡Un escudo de energía! Tus pájaros rebotan en él. Rompe su generador (el aro rojo y azul)… o encadena 2 aciertos y se apagará para ese disparo');
    },
    addWall(w) {
      const { scene } = this;
      const y1 = Math.min(w.y1, w.y2);
      const y2 = Math.max(w.y1, w.y2);
      const o = { x: w.x, y1, y2, gen: w.gen || null, hits: w.hits ?? 3, max: w.hits ?? 3, on: true, dead: false, paused: false, flash: 0, t0: Math.random() * 3000 };
      o.body = scene.matter.add.rectangle(o.x, (y1 + y2) / 2, 20, y2 - y1, { isStatic: true, label: 'w12_shield', restitution: 0.7, friction: 0, collisionFilter: { category: DOME_CAT, mask: BIRD_BIT, group: 0 } });
      o.body.mbEntity = {
        kind: 'w12shield',
        dead: false,
        x: o.x,
        y: (y1 + y2) / 2,
        radius: 20,
        takeDamage: () => false,
      };
      o.caps = [y1, y2].map((y) => img(scene, 'fx_flash', o.x, y, DEPTHS.blocks + 0.7).setBlendMode('ADD').setTint(0x7dd8ff).setScale(0.42));
      this.walls.push(o);
      return o;
    },
    solid(o) {
      return o.on && !o.dead && !o.paused;
    },
    apply(o) {
      o.body.collisionFilter.mask = this.solid(o) ? BIRD_BIT : 0;
    },
    /** Apaga un muro para siempre */
    shutdown(o, why = 'gen') {
      if (o.dead) return;
      o.dead = true;
      this.apply(o);
      sfx('w12_shield_down');
      this.api.burst('spark', o.x, (o.y1 + o.y2) / 2, 18, 0x7dd8ff);
      this.api.floatText(o.x, o.y1 - 30, why === 'hits' ? '¡Escudo sobrecargado!' : '¡Escudo apagado!', { color: '#B3E5FC', size: 32 });
      o.caps.forEach((c) => alive(c) && this.scene.tweens.add({ targets: c, alpha: 0, duration: 300 }));
    },
    onBirdSpawn(bird) {
      if (bird && bird.body) markBird(bird);
    },
    onLaunch(bird) {
      if (bird && bird.body) markBird(bird);
    },
    onBirdImpact(bird, other) {
      if (!other || other.kind !== 'w12shield') return;
      const o = this.walls.find((w) => w.body.mbEntity === other);
      if (!o || !this.solid(o)) return;
      const now = this.api.time;
      if (now < (o.lastHit || 0) + 250) return;
      o.lastHit = now;
      o.hits--;
      o.flash = now + 260;
      this.bounces++;
      sfx('w12_shield_hit', { minGap: 0.08 });
      this.api.burst('spark', o.x, bird.y, 10, 0x7dd8ff);
      if (o.hits <= 0) this.shutdown(o, 'hits');
      else this.api.floatText(o.x, bird.y - 46, o.hits === 1 ? '¡Un rebote más y se apaga!' : '¡Boing!', { color: '#B3E5FC', size: 28 });
    },
    onBlockBroken(block) {
      if (!block || !block.tag) return;
      for (const o of this.walls) if (o.gen && o.gen === block.tag && !this.api.blocksByTag(o.gen).some((b) => b !== block)) this.shutdown(o, 'gen');
    },
    onAnswer({ correct, streak }) {
      if (!correct || streak < 2) return;
      let any = false;
      for (const o of this.walls) {
        if (o.dead || o.paused) continue;
        o.paused = true;
        this.apply(o);
        any = true;
      }
      if (!any) return;
      this.paused = (this.paused || 0) + 1;
      sfx('w12_shield_pause', { minGap: 0.3 });
      Telegraph.banner(this.scene, '¡Racha! El escudo se apaga para este disparo', { size: 36, y: 200, ms: 1400, color: '#B3E5FC' });
    },
    onTurnResolved() {
      for (const o of this.walls) {
        if (!o.paused) continue;
        o.paused = false;
        this.apply(o);
      }
      return null;
    },
    update(t) {
      const g = this.g;
      if (!alive(g)) return;
      g.clear();
      for (const o of this.walls) {
        const solid = this.solid(o);
        const hot = t < o.flash;
        if (o.dead) continue;
        const a = solid ? 0.55 + 0.2 * Math.sin((t + o.t0) * 0.012) : 0.12;
        // haz en zigzag entre los dos emisores
        g.fillStyle(0x7dd8ff, solid ? 0.14 + (hot ? 0.25 : 0) : 0.03).fillRect(o.x - 11, o.y1, 22, o.y2 - o.y1);
        g.lineStyle(hot ? 6 : 4, hot ? 0xffffff : 0x7dd8ff, a);
        g.beginPath();
        g.moveTo(o.x, o.y1);
        const n = Math.max(4, Math.round((o.y2 - o.y1) / 26));
        for (let i = 1; i <= n; i++) g.lineTo(o.x + (i % 2 ? 1 : -1) * (i === n ? 0 : 7) * Math.sin((t + o.t0) * 0.02 + i), o.y1 + ((o.y2 - o.y1) * i) / n);
        g.strokePath();
        // vida del escudo: un punto por rebote que le queda
        for (let i = 0; i < o.max; i++) g.fillStyle(i < o.hits ? 0xffffff : 0x3a4a6a, solid ? 0.9 : 0.3).fillCircle(o.x - (o.max - 1) * 7 + i * 14, o.y1 - 16, 4.5);
        o.caps.forEach((c) => alive(c) && c.setAlpha(solid ? 0.6 + 0.25 * Math.sin((t + o.t0) * 0.01) : 0.15));
      }
    },
    qa() {
      return { bounces: this.bounces, paused: this.paused || 0, walls: this.walls.map((o) => ({ x: o.x, y1: o.y1, y2: o.y2, hits: o.hits, on: this.solid(o), dead: o.dead, paused: o.paused })) };
    },
    destroy() {
      const s = this.scene;
      for (const o of this.walls || []) {
        try {
          s.matter.world.remove(o.body);
        } catch (e) {
          /* escena cerrada */
        }
        o.caps.forEach((c) => {
          if (s && s.tweens) s.tweens.killTweensOf(c);
          kill(c);
        });
      }
      this.walls = [];
      kill(this.g);
      this.g = null;
    },
  },

  // ===================================================================== PLATAFORMAS ORBITALES
  w12Orbit: {
    create(scene, cfg) {
      bindAll(this);
      this.tag = cfg.tag || 'w12_orbit';
      this.mode = cfg.mode === 'spin' ? 'spin' : 'turn';
      this.steps = Math.max(2, cfg.steps ?? 6);
      this.period = cfg.period ?? 20000;
      this.moveMs = cfg.moveMs ?? 1100;
      this.items = [];
      this.turns = 0;
      this.g = scene.add.graphics().setDepth(DEPTHS.blocks - 1);
      this.pathG = scene.add.graphics().setDepth(DEPTHS.blocks - 1.2);
      for (const b of this.api.blocksByTag(this.tag)) this.add(b);
      this.drawPaths();
      this.stepHandler = () => this.step();
      scene.matter.world.on('beforeupdate', this.stepHandler);
      if (this.items.length && cfg.hint !== false)
        this.api.hint(cfg.hint || (this.mode === 'spin' ? '¡Plataformas orbitales! Giran sin parar alrededor de su centro. Apunta un poco por delante de ellas' : '¡Plataformas orbitales! Tras cada disparo avanzan por su órbita con todo lo que llevan. La silueta te enseña dónde estarán'));
    },
    pos(o, a) {
      const r = a * Math.PI * 2;
      return { x: o.cx + o.rx * Math.cos(r), y: o.cy + o.ry * Math.sin(r) };
    },
    /** Registra un bloque como plataforma orbital y pega a ella a los enemigos que tiene encima */
    add(block) {
      const d = block.def.orbit;
      if (!d) return null;
      const o = { cx: d.cx, cy: d.cy, rx: d.rx ?? 180, ry: d.ry ?? (d.rx ?? 180) * 0.5, dir: d.dir === -1 ? -1 : 1, phase: d.phase ?? 0 };
      const it = { block, o, a: o.phase, from: o.phase, to: o.phase, t0: -1, riders: [] };
      // el disco se dibuja algo más grueso que su cuerpo (se ve en perspectiva: lo de encima «pisa» dentro de él)
      if (alive(block.sprite)) block.sprite.setDisplaySize(block.w * 1.08, Math.max(block.h, 48));
      const top = block.y - block.h / 2;
      for (const e of this.scene.enemies) {
        if (e.dead || e.kind === 'boss' || e.data.ignoreGravity || e.def.ignoreGravity) continue;
        if (Math.abs(e.x - block.x) > block.w / 2 || Math.abs(e.y + e.radius - top) > 8) continue;
        it.riders.push({ e, dx: e.x - block.x, dy: e.y - block.y });
        e.body.ignoreGravity = true;
        e.orbitRider = true;
        M().Body.setInertia(e.body, Infinity);
      }
      this.items.push(it);
      return it;
    },
    drawPaths() {
      const g = this.pathG;
      if (!alive(g)) return;
      g.clear();
      const done = new Set();
      for (const it of this.items) {
        const o = it.o;
        const key = `${o.cx},${o.cy},${o.rx},${o.ry}`;
        if (done.has(key)) continue;
        done.add(key);
        g.fillStyle(0x9fd8ff, 0.4);
        const n = Math.round((o.rx + o.ry) / 9);
        for (let i = 0; i < n; i++) {
          const p = this.pos(o, i / n);
          g.fillCircle(p.x, p.y, 2.5);
        }
        g.fillStyle(0xffe082, 0.7).fillCircle(o.cx, o.cy, 7);
        g.lineStyle(2, 0xffe082, 0.4).strokeCircle(o.cx, o.cy, 13);
      }
    },
    step() {
      const s = this.scene;
      const t = s.physTime || 0;
      const Body = M().Body;
      for (const it of this.items) {
        const b = it.block;
        if (b.dead) {
          this.release(it);
          continue;
        }
        if (this.mode === 'spin') it.a = it.o.phase + (it.o.dir * t) / this.period;
        else if (it.t0 >= 0) {
          const k = Phaser.Math.Clamp((t - it.t0) / this.moveMs, 0, 1);
          it.a = it.from + (it.to - it.from) * (0.5 - 0.5 * Math.cos(k * Math.PI));
          if (k >= 1) it.t0 = -1;
        } else {
          // quieta: lo que lleva encima sigue atornillado a ella
          for (const r of it.riders) {
            if (r.e.dead) continue;
            Body.setPosition(r.e.body, { x: b.body.position.x + r.dx, y: b.body.position.y + r.dy });
            Body.setVelocity(r.e.body, { x: 0, y: 0 });
          }
          continue;
        }
        const p = this.pos(it.o, it.a);
        const v = { x: p.x - b.body.position.x, y: p.y - b.body.position.y };
        Body.setVelocity(b.body, v);
        Body.setPosition(b.body, p);
        for (const r of it.riders) {
          if (r.e.dead) continue;
          Body.setPosition(r.e.body, { x: p.x + r.dx, y: p.y + r.dy });
          Body.setVelocity(r.e.body, v);
        }
        if (this.mode !== 'spin' && it.t0 < 0) {
          Body.setVelocity(b.body, { x: 0, y: 0 });
          for (const r of it.riders) if (!r.e.dead) Body.setVelocity(r.e.body, { x: 0, y: 0 });
        }
      }
    },
    /** La plataforma ya no existe: lo que llevaba cae */
    release(it) {
      for (const r of it.riders) {
        if (r.e.dead) continue;
        r.e.body.ignoreGravity = false;
        r.e.orbitRider = false;
        M().Sleeping.set(r.e.body, false);
      }
      it.riders = [];
      this.items = this.items.filter((x) => x !== it);
    },
    /** Avanza un paso de órbita AHORA (fin de turno y pruebas) */
    advance() {
      const t = this.scene.physTime || 0;
      let fx = null;
      for (const it of this.items) {
        if (it.block.dead) continue;
        it.from = it.a;
        it.to = it.to + it.o.dir / this.steps;
        it.t0 = t;
        fx = it.o.cx;
      }
      this.turns++;
      if (fx != null) sfx('w12_orbit', { minGap: 0.2 });
      return fx;
    },
    onTurnResolved() {
      if (this.mode !== 'turn' || !this.items.some((it) => !it.block.dead)) return null;
      const fx = this.advance();
      return fx == null ? null : { waitMs: this.moveMs + 300, focusX: focus(this.scene, fx) };
    },
    update(t) {
      const g = this.g;
      if (!alive(g)) return;
      g.clear();
      for (const it of this.items) {
        const b = it.block;
        if (b.dead) continue;
        b.sync();
        // luz de los motores bajo la plataforma
        g.fillStyle(0x7dd8ff, 0.22 + 0.1 * Math.sin(t * 0.01 + it.o.phase * 9)).fillEllipse(b.x, b.y + b.h / 2 + 6, b.w * 0.7, 12);
        if (this.mode === 'turn' && it.t0 < 0) {
          // silueta: dónde estará tras este disparo
          const p = this.pos(it.o, it.to + it.o.dir / this.steps);
          g.lineStyle(3, 0xffe082, 0.35 + 0.25 * Math.sin(t * 0.008));
          g.strokeRoundedRect(p.x - b.w / 2, p.y - b.h / 2, b.w, b.h, 8);
        }
      }
    },
    qa() {
      return { mode: this.mode, turns: this.turns, items: this.items.map((it) => ({ x: Math.round(it.block.x), y: Math.round(it.block.y), a: +it.a.toFixed(3), moving: it.t0 >= 0, riders: it.riders.filter((r) => !r.e.dead).map((r) => ({ type: r.e.type, x: Math.round(r.e.x), y: Math.round(r.e.y) })) })) };
    },
    destroy() {
      try {
        this.scene.matter.world.off('beforeupdate', this.stepHandler);
      } catch (e) {
        /* escena cerrada */
      }
      this.items = [];
      kill(this.g);
      kill(this.pathG);
      this.g = this.pathG = null;
    },
  },

  // ===================================================================== CAMPOS MAGNÉTICOS
  w12Magnets: {
    create(scene, cfg) {
      bindAll(this);
      this.tag = cfg.tag || 'w12_magnet';
      this.flip = cfg.flip ?? 0;
      this.power = cfg.pulse ?? 9;
      this.turn = 1;
      this.pulses = 0;
      this.said = new WeakSet();
      this.g = scene.add.graphics().setDepth(DEPTHS.blocks - 0.9);
      this.magnets = this.api.blocksByTag(this.tag).map((b) => {
        const m = { b, x: b.x, y: b.y, R: b.def.r ?? cfg.radius ?? 300, k: b.def.pull ?? cfg.pull ?? 1.1, sign: b.def.pol === -1 ? -1 : 1, inner: 40, pulsedTurn: -1, t0: Math.random() * 3000 };
        m.glow = img(scene, 'fx_flash', b.x, b.y, DEPTHS.blocks - 0.8).setBlendMode('ADD').setAlpha(0.25).setScale(1.5);
        return m;
      });
      this.paint();
      this.stepHandler = () => this.step();
      scene.matter.world.on('beforeupdate', this.stepHandler);
      this.offTraj = addTrajMod(scene, (st) => {
        for (const m of this.magnets) {
          if (m.b.dead) continue;
          const a = pullAccel(m, st.x, st.y);
          if (!a) continue;
          st.vx += a.ax / FA;
          st.vy += a.ay / FA;
        }
      });
      if (this.magnets.length && cfg.hint !== false) this.api.hint(cfg.hint || '¡Campos magnéticos! El imán ROJO atrae a tu pájaro y el AZUL lo empuja. Y si tu pájaro TOCA un imán… ¡un pulso arranca todo el metal de su sitio!');
    },
    color(m) {
      return m.sign > 0 ? 0xff6b6b : 0x6ba8ff;
    },
    paint() {
      for (const m of this.magnets) {
        if (m.b.dead) continue;
        if (alive(m.glow)) m.glow.setTint(this.color(m));
        if (alive(m.b.sprite)) {
          if (m.sign < 0) m.b.sprite.setTint(0x9ec5ff);
          else m.b.sprite.clearTint();
        }
      }
    },
    willFlip(turn) {
      return this.flip > 0 && turn > 1 && (turn - 1) % this.flip === 0;
    },
    onAimStart(bird, turn) {
      this.turn = turn;
      if (!this.willFlip(turn)) return;
      for (const m of this.magnets) m.sign = -m.sign;
      this.flips = (this.flips || 0) + 1;
      this.paint();
      sfx('w12_magnet_flip', { minGap: 0.2 });
      const m = this.magnets.find((x) => !x.b.dead);
      if (m) this.api.floatText(m.x, m.y - 80, m.sign > 0 ? '¡Ahora atrae!' : '¡Ahora repele!', { color: m.sign > 0 ? '#FF8A80' : '#82B1FF', size: 30 });
      refreshDots(this.scene);
    },
    step() {
      const s = this.scene;
      for (const b of flying(s)) {
        for (const m of this.magnets) {
          if (m.b.dead) continue;
          const a = pullAccel(m, b.body.position.x, b.body.position.y);
          if (!a) continue;
          if (b.body.isSleeping) M().Sleeping.set(b.body, false);
          push(b.body, a.ax, a.ay);
          if (!this.said.has(b)) {
            this.said.add(b);
            sfx('w12_magnet', { minGap: 0.25 });
            this.api.floatText(b.body.position.x, b.body.position.y - 44, m.sign > 0 ? '¡Imán!' : '¡Repele!', { color: m.sign > 0 ? '#FF8A80' : '#82B1FF', size: 28 });
          }
        }
      }
    },
    onBirdImpact(bird, other) {
      if (!other || other.kind !== 'block') return;
      const m = this.magnets.find((x) => x.b === other);
      if (m && m.pulsedTurn !== this.turn) this.pulse(m);
    },
    /** PULSO: todo el metal del campo sale disparado hacia el imán (rojo) o lejos de él (azul) */
    pulse(m) {
      const s = this.scene;
      const { api } = this;
      if (m.b.dead || closing(s)) return 0;
      m.pulsedTurn = this.turn;
      this.pulses++;
      const R = m.R * 1.15;
      const Body = M().Body;
      let n = 0;
      if (s.destruction) s.destruction.wakeAll();
      const yank = (body, x, y, speed) => {
        const d = Math.max(30, Math.hypot(m.x - x, m.y - y));
        Body.setVelocity(body, { x: ((m.x - x) / d) * speed * m.sign, y: ((m.y - y) / d) * speed * m.sign - 2.5 });
      };
      for (const b of api.blocksInRadius(m.x, m.y, R)) {
        if (b === m.b || b.material !== 'metal' || b.body.isStatic || b.invulnerable) continue;
        yank(b.body, b.x, b.y, this.power);
        api.damage(b, 10, { type: 'mechanic', id: 'w12Magnets' });
        api.burst('spark', b.x, b.y, 4, this.color(m));
        n++;
      }
      for (const e of api.enemiesInRadius(m.x, m.y, R)) {
        if (e.kind === 'boss' || !e.data.metal || e.orbitRider) continue;
        yank(e.body, e.x, e.y, this.power * 0.7);
        if (e.stun) e.stun(1600);
        api.damage(e, 14, { type: 'mechanic', id: 'w12Magnets' });
        api.burst('spark', e.x, e.y, 6, this.color(m));
        n++;
      }
      this.yanked = (this.yanked || 0) + n;
      m.flash = api.time + 500;
      sfx('w12_magnet_pulse');
      api.shake(160, 0.006);
      api.floatText(m.x, m.y - 90, n ? '¡Pulso magnético!' : '¡Pulso! (no hay metal cerca)', { color: m.sign > 0 ? '#FF8A80' : '#82B1FF', size: 32 });
      return n;
    },
    onAnswer({ correct, streak }) {
      if (!correct || !streak || streak % 3) return;
      const m = this.magnets.find((x) => !x.b.dead && x.pulsedTurn !== this.turn);
      if (!m) return;
      Telegraph.banner(this.scene, '¡Racha de 3! Pulso magnético de regalo', { size: 36, y: 200, ms: 1300, color: '#FFE082' });
      this.api.after(500, () => {
        m.pulsedTurn = -1;
        this.pulse(m);
        m.pulsedTurn = -1; // el de regalo no gasta el del turno
      });
    },
    update(t) {
      const g = this.g;
      if (!alive(g)) return;
      g.clear();
      for (const m of this.magnets) {
        if (m.b.dead) {
          kill(m.glow);
          continue;
        }
        const col = this.color(m);
        drawField(g, t + m.t0, m, col, m.sign);
        const hot = t < (m.flash || 0);
        if (hot) g.lineStyle(8, 0xffffff, 0.6).strokeCircle(m.x, m.y, m.R * 1.15 * (1 - (m.flash - t) / 500));
        if (alive(m.glow)) m.glow.setAlpha(0.2 + 0.1 * Math.sin((t + m.t0) * 0.006) + (hot ? 0.4 : 0));
        // aviso: en el turno siguiente cambiará de polo
        if (this.willFlip(this.turn + 1)) g.lineStyle(4, m.sign > 0 ? 0x6ba8ff : 0xff6b6b, 0.3 + 0.3 * Math.sin(t * 0.012)).strokeCircle(m.x, m.y, 58);
      }
    },
    qa() {
      return { turn: this.turn, pulses: this.pulses, yanked: this.yanked || 0, flips: this.flips || 0, magnets: this.magnets.map((m) => ({ x: m.x, y: m.y, R: m.R, sign: m.sign, dead: m.b.dead })) };
    },
    destroy() {
      try {
        this.scene.matter.world.off('beforeupdate', this.stepHandler);
      } catch (e) {
        /* escena cerrada */
      }
      if (this.offTraj) this.offTraj();
      for (const m of this.magnets || []) kill(m.glow);
      this.magnets = [];
      kill(this.g);
      this.g = null;
    },
  },
};

// =========================================================================== Ganchos de QA (window.__MB.w12)
// __MB.w12.mech(type) → qa() de cada instancia · inst(type, i) → la instancia · enemies() → [{type, x, y, hp, qa}]
// · astrion() → estado del jefe · astrionPhase(n) → lo deja a las puertas de la fase n (1 = segunda fase…)
EventBus.on('qa:ready', (MB) => {
  const gs = () => {
    const s = MB.game.scene.getScene('Game');
    return s && s.sys.isActive() ? s : null;
  };
  MB.w12 = {
    mech(type) {
      const s = gs();
      const ms = s && s.systems.get('MechanicsSystem');
      return ms ? ms.get(type).map((m) => (typeof m.qa === 'function' ? m.qa() : {})) : [];
    },
    inst(type, i = 0) {
      const s = gs();
      const ms = s && s.systems.get('MechanicsSystem');
      return ms ? ms.get(type)[i] || null : null;
    },
    enemies() {
      const s = gs();
      if (!s) return [];
      return s.enemies
        .filter((e) => !e.dead)
        .map((e) => ({ type: e.type, variant: e.variant, x: Math.round(e.x), y: Math.round(e.y), hp: Math.round(e.hp), maxHp: e.maxHp, qa: Object.assign({}, ...e.behaviors.map((b) => (typeof b.qa === 'function' ? b.qa() : {}))) }));
    },
    astrion() {
      const s = gs();
      const b = s && s.boss;
      return b && b.debugState ? { dead: b.dead, ...b.debugState() } : null;
    },
    astrionPhase(n) {
      const s = gs();
      const b = s && s.boss;
      if (!b || b.dead) return false;
      const ph = b.phases[n - 1];
      if (!ph || typeof ph.until !== 'number') return false;
      b.hp = Math.max(1, b.maxHp * ph.until + 2);
      return true;
    },
  };
});

// Mecánicas de nivel del MUNDO 11 «La Dimensión del Caos» (4.0). Dueño: agente `world11`.
// Formato: systems/MechanicsSystem.js (type → { create(scene, cfg, level), update(time, dt), destroy(), ...ganchos del bus }).
// Uso en un nivel: mechanics: [{ type: 'w11Gravity', ...cfg }]. Ayudas de nivel: data/levels/world11.js (gzone, portals,
// ghost, mirrorAt, SHIFT…). Cada mecánica da su pista (api.hint) la primera vez y avisa SIEMPRE antes de cambiar algo.
//
//   w11Gravity   GRAVEDAD INVERTIDA: columnas de color donde los pájaros «caen hacia arriba». Al salir por arriba vuelven a
//                caer, así que el pájaro «surfea» el techo de la columna. LA LÍNEA DE PUNTERÍA LO ENSEÑA (trayectoria real).
//                Solo afecta a los pájaros (nunca derriba el nivel sola). Con `pattern` la columna se enciende por turnos
//                (la que se encenderá en el turno siguiente parpadea).
//                Dentro, la velocidad vertical del pájaro tiende a −speed px/paso (sube a ritmo constante: no sale
//                disparado al espacio). Conviene que sea ANCHA (≥ 300 px): un pájaro rápido cruza una estrecha sin enterarse.
//                cfg {zones:[{x, w=420, top=230, bottom=suelo, speed=9, grip=0.15, drag=0.03, pattern, phase}], hint}
//   w11Portals   PORTALES emparejados (obj_portal_green ↔ obj_portal_magenta): el pájaro que entra por uno sale por el otro
//                con la misma velocidad y dirección. Cada pareja sirve UNA vez por pájaro (no hay bucles). La línea de
//                puntería salta de un portal al otro. cfg {pairs:[{a:{x,y}, b:{x,y}, r=46}], hint}
//   w11Phase     BLOQUES FANTASMA (obj_phaseblock): aparecen y desaparecen por turnos (grupo 0: sólidos en los turnos
//                impares; grupo 1: en los pares). El que va a aparecer en el turno siguiente late; el que va a
//                desaparecer parpadea. Lo que tienen encima se cae cuando se van.
//                Los bloques los pone el nivel: {static, invulnerable, texture:'obj_phaseblock', tag:'w11_phase', group}.
//                cfg {tag='w11_phase', pattern=[1,0], hint}
//   w11Mirror    ESPEJOS (obj_mirror) que DUPLICAN estructuras: cada espejo (bloque con tag 'w11_mirror' y campo `src`)
//                crea un reflejo sólido, al otro lado del espejo, de todos los bloques con el tag `src`. Si rompes el
//                espejo, el reflejo entero se hace añicos. Con `every` > 0 el espejo vuelve a copiar lo que falte cada
//                `every` turnos (avisa con el contorno de lo que va a reaparecer).
//                cfg {tag='w11_mirror', every=0, hpMul=0.6, hint}
//   w11Shift     ESCENARIOS QUE CAMBIAN: en los turnos indicados la dimensión cambia: otro fondo (escenario) y otra
//                distribución (las plataformas con los tags de `moves` se desplazan con lo que llevan). Un contador
//                («Cambio en 2 turnos») y un aviso un turno antes lo anuncian.
//                cfg {at:[3, 5…] | every:n, scenes:['w11_maze', …], moves:[{tag, dx, dy, ms}], hint}
//
// Utilidades exportadas (enemigos y Zerath): addTrajMod, teleportBird, bindAll, phaseMech/gravityMech/portalMech.

import { DEPTHS, GROUND_Y, GAME_W, PHYS } from '../../config/constants.js';
import { BIRD_FRICTION_AIR } from '../../entities/Bird.js';
import AudioManager from '../../core/AudioManager.js';
import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import EventBus from '../../core/EventBus.js';
import * as Telegraph from '../../ui/Telegraph.js';
import { MechHud, moveStatic } from './v3util.js';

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
const pat = (pattern, turn, phase = 0) => !pattern || !!pattern[(((turn - 1 + phase) % pattern.length) + pattern.length) % pattern.length];

/**
 * MechanicsSystem registra en el bus un PROXY (Object.create(instancia)): un gancho que hiciera `this.x = …` escribiría
 * en el proxy y no en la instancia que devuelve ms.get(). Para que haya UN solo estado, cada mecánica ata sus métodos.
 */
export function bindAll(inst) {
  const proto = Object.getPrototypeOf(inst);
  for (const k of Object.keys(proto)) if (k !== 'create' && typeof proto[k] === 'function') inst[k] = proto[k].bind(inst);
}

/**
 * Corrector de la TRAYECTORIA PREVISTA (entities/Slingshot.predict): fn(st, g, i) con st = {x, y, vx, vy} antes del
 * paso i (1…) y g = gravedad por paso. Devuelve la función que lo retira. Se limpia solo al cerrar la escena.
 */
export function addTrajMod(scene, fn) {
  if (!scene.trajectoryMods) {
    scene.trajectoryMods = [];
    scene.events.once('shutdown', () => {
      scene.trajectoryMods = null;
    });
  }
  scene.trajectoryMods.push(fn);
  return () => {
    if (scene.trajectoryMods) scene.trajectoryMods = scene.trajectoryMods.filter((f) => f !== fn);
  };
}

/** Mueve un pájaro en vuelo a (x, y) conservando su velocidad (o con la que se indique) y sin dejar una raya de estela */
export function teleportBird(scene, bird, x, y, vel = null) {
  if (!bird || !bird.body) return false;
  const Body = M().Body;
  const v = vel || { x: bird.body.velocity.x, y: bird.body.velocity.y };
  Body.setPosition(bird.body, { x, y });
  Body.setVelocity(bird.body, v);
  if (bird.lastTrail) bird.lastTrail = { x, y };
  if (alive(bird.sprite)) bird.sprite.setPosition(x, y);
  return true;
}

/** Instancia viva de una mecánica del mundo 11; si no existe y `make` es true, se crea vacía (Zerath, enemigos) */
function mech(scene, type, make = false, cfg = {}) {
  const ms = scene.systems && scene.systems.get('MechanicsSystem');
  if (!ms) return null;
  return ms.get(type)[0] || (make ? ms.spawn({ type, hint: false, ...cfg }) : null);
}
export const gravityMech = (scene, make = false) => mech(scene, 'w11Gravity', make);
export const portalMech = (scene, make = false) => mech(scene, 'w11Portals', make);
export const phaseMech = (scene, make = false) => mech(scene, 'w11Phase', make);

const dashRect = (g, x0, y0, x1, y1, dash = 16) => {
  for (let x = x0; x < x1; x += dash * 2) {
    g.lineBetween(x, y0, Math.min(x + dash, x1), y0);
    g.lineBetween(x, y1, Math.min(x + dash, x1), y1);
  }
  for (let y = y0; y < y1; y += dash * 2) {
    g.lineBetween(x0, y, x0, Math.min(y + dash, y1));
    g.lineBetween(x1, y, x1, Math.min(y + dash, y1));
  }
};

export default {
  // ===================================================================== GRAVEDAD INVERTIDA
  w11Gravity: {
    create(scene, cfg) {
      bindAll(this);
      this.zones = [];
      this.turn = 1;
      this.said = new WeakSet();
      PlaceholderFactory.ensure(scene, 'fx_arrow_up');
      this.g = scene.add.graphics().setDepth(DEPTHS.blocks - 0.9);
      for (const z of cfg.zones || []) this.addZone(z);
      this.stepHandler = () => this.step();
      scene.matter.world.on('beforeupdate', this.stepHandler);
      // misma cuenta que step(), en velocidades por paso (la línea de puntería coincide con el vuelo real)
      const fa = 1 - BIRD_FRICTION_AIR;
      this.offTraj = addTrajMod(scene, (st, g) => {
        const o = this.zoneAt(st.x, st.y);
        if (!o) return;
        st.vy += ((-o.speed - st.vy) * o.grip - g) / fa;
        st.vx -= (st.vx * o.drag) / fa;
      });
      if (this.zones.length && cfg.hint !== false) this.api.hint(cfg.hint || '¡Gravedad del revés! Dentro de la columna de color tu pájaro cae HACIA ARRIBA. Mira la línea de puntos: te enseña el camino');
    },
    /** Añade una columna (también la usa Zerath). Devuelve la zona. */
    addZone(z) {
      const { scene } = this;
      const o = { x: z.x, w: z.w ?? 420, speed: z.speed ?? 9, grip: z.grip ?? 0.15, drag: z.drag ?? 0.03, top: z.top ?? 230, bottom: z.bottom ?? GROUND_Y, pattern: z.pattern || null, phase: z.phase ?? 0, on: true, arrows: [], t0: Math.random() * 2000, color: z.color ?? 0xff4dd2, born: this.api.time };
      for (let i = 0; i < 6; i++) o.arrows.push(img(scene, 'fx_arrow_up', o.x, o.bottom, DEPTHS.blocks - 0.8).setAlpha(0).setTint(0xffb3f0));
      o.on = pat(o.pattern, this.turn, o.phase);
      this.zones.push(o);
      if (scene.slingshot && scene.slingshot.aiming && scene.slingshot.updateDots) scene.slingshot.updateDots();
      return o;
    },
    removeZone(o) {
      if (!o) return;
      this.zones = this.zones.filter((x) => x !== o);
      o.arrows.forEach(kill);
    },
    inside(o, x, y) {
      return o.on && Math.abs(x - o.x) <= o.w / 2 && y <= o.bottom && y >= o.top;
    },
    insideAny(x, y) {
      return !!this.zoneAt(x, y);
    },
    /** Columna encendida que contiene (x, y), o null */
    zoneAt(x, y) {
      for (const o of this.zones) if (this.inside(o, x, y)) return o;
      return null;
    },
    onAimStart(bird, turn) {
      this.turn = turn;
      for (const o of this.zones) {
        const was = o.on;
        o.on = pat(o.pattern, turn, o.phase);
        if (o.pattern && o.on !== was) sfx(o.on ? 'w11_grav_on' : 'w11_grav_off', { minGap: 0.1 });
      }
    },
    /**
     * Cada paso de física: dentro de una columna el pájaro «cae hacia arriba»: su velocidad vertical tiende a −speed
     * (px por paso) y pierde un poco de velocidad lateral. Al salir por el techo vuelve la gravedad normal, así que
     * se queda «surfeando» el techo hasta que sale por un lado.
     */
    step() {
      const s = this.scene;
      if (!this.zones.length || !s.flyingBirds || !s.flyingBirds.length) return;
      const grav = s.matter.world.engine.gravity;
      const dt2 = PHYS.fixedDelta * PHYS.fixedDelta;
      const g = (grav.scale ?? 0.001) * grav.y * dt2; // gravedad en px por paso²
      for (const b of s.flyingBirds) {
        const body = b.body;
        if (b.state !== 'flying' || !body || body.isStatic || b.frozen || body.ignoreGravity) continue;
        const o = this.zoneAt(body.position.x, body.position.y);
        if (!o) continue;
        if (body.isSleeping) M().Sleeping.set(body, false);
        const gs = (b.gravityScale && b.gravityScale.y) ?? 1;
        const v = body.velocity;
        body.force.y += (body.mass * ((-o.speed - v.y) * o.grip - g * gs)) / dt2;
        body.force.x -= (body.mass * v.x * o.drag) / dt2;
        if (!this.said.has(b)) {
          this.said.add(b);
          this.entered = (this.entered || 0) + 1;
          sfx('w11_grav_in', { minGap: 0.2 });
          this.api.floatText(body.position.x, body.position.y - 44, '¡Del revés!', { color: '#FF9CF0', size: 30 });
        }
      }
    },
    update(t) {
      const g = this.g;
      if (!alive(g)) return;
      g.clear();
      for (const o of this.zones) {
        const h = o.bottom - o.top;
        const next = o.pattern ? pat(o.pattern, this.turn + 1, o.phase) : o.on;
        const a = o.on ? 0.17 + 0.04 * Math.sin((t + o.t0) * 0.004) : 0.02;
        g.fillStyle(o.color, a).fillRect(o.x - o.w / 2, o.top, o.w, h);
        // techo de la columna: ahí el pájaro vuelve a caer
        g.lineStyle(5, 0xffffff, o.on ? 0.7 : 0.12).lineBetween(o.x - o.w / 2, o.top, o.x + o.w / 2, o.top);
        g.lineStyle(4, o.color, o.on ? 0.8 : 0.16);
        g.lineBetween(o.x - o.w / 2, o.top, o.x - o.w / 2, o.bottom);
        g.lineBetween(o.x + o.w / 2, o.top, o.x + o.w / 2, o.bottom);
        if (!o.on && next) {
          // aviso: se encenderá en el turno siguiente
          g.lineStyle(4, o.color, 0.3 + 0.3 * Math.sin(t * 0.01));
          dashRect(g, o.x - o.w / 2, o.top, o.x + o.w / 2, o.bottom);
        }
        o.arrows.forEach((ar, i) => {
          if (!alive(ar)) return;
          if (!o.on) return void ar.setAlpha(0);
          const k = ((((t + o.t0) / 1900 + i / o.arrows.length) % 1) + 1) % 1;
          const blink = o.pattern && !next ? 0.5 + 0.5 * Math.sin(t * 0.012) : 1;
          ar.setScale(Math.min(64, o.w * 0.2) / ar.width)
            .setPosition(o.x + (((i * 37) % 100) / 100 - 0.5) * o.w * 0.7, o.bottom - 40 - k * (h - 70))
            .setAlpha(Math.sin(k * Math.PI) * 0.9 * blink);
        });
      }
    },
    qa() {
      return { entered: this.entered || 0, zones: this.zones.map((o) => ({ x: o.x, w: o.w, top: o.top, bottom: o.bottom, on: o.on })) };
    },
    destroy() {
      try {
        this.scene.matter.world.off('beforeupdate', this.stepHandler);
      } catch (e) {
        /* escena cerrada */
      }
      if (this.offTraj) this.offTraj();
      kill(this.g);
      for (const o of this.zones || []) o.arrows.forEach(kill);
      this.zones = [];
      this.g = null;
    },
  },

  // ===================================================================== PORTALES
  w11Portals: {
    create(scene, cfg) {
      bindAll(this);
      this.pairs = [];
      this.used = new WeakMap(); // pájaro → Set de parejas ya usadas
      this.count = 0;
      for (const p of cfg.pairs || []) this.addPair(p);
      this.stepHandler = () => this.step();
      scene.matter.world.on('beforeupdate', this.stepHandler);
      const seen = new Set();
      this.offTraj = addTrajMod(scene, (st, g, i) => {
        if (i === 1) seen.clear();
        for (const p of this.pairs) {
          if (seen.has(p) || !p.on) continue;
          const hit = Math.hypot(st.x - p.a.x, st.y - p.a.y) < p.r ? 'a' : Math.hypot(st.x - p.b.x, st.y - p.b.y) < p.r ? 'b' : null;
          if (!hit) continue;
          seen.add(p);
          const from = p[hit];
          const to = hit === 'a' ? p.b : p.a;
          st.x += to.x - from.x;
          st.y += to.y - from.y;
        }
      });
      if (this.pairs.length && cfg.hint !== false) this.api.hint(cfg.hint || '¡Portales! El pájaro que entra por el portal verde sale por el morado (y al revés), igual de rápido. La línea de puntos salta con él');
    },
    addPair(p) {
      const { scene } = this;
      const r = p.r ?? 46;
      const o = { a: { ...p.a }, b: { ...p.b }, r, on: true, t0: Math.random() * 3000, id: p.id || null };
      const mk = (key, pt) => {
        const glow = img(scene, 'fx_flash', pt.x, pt.y, DEPTHS.blocks - 0.6).setBlendMode('ADD').setAlpha(0.35).setScale((r * 3.2) / 128);
        const im = img(scene, key, pt.x, pt.y, DEPTHS.blocks - 0.5);
        im.baseK = (r * 2.5) / Math.max(im.width, im.height);
        im.setScale(im.baseK);
        return { im, glow };
      };
      o.va = mk(p.keyA || 'obj_portal_green', o.a);
      o.vb = mk(p.keyB || 'obj_portal_magenta', o.b);
      o.va.glow.setTint(0x6bff6b);
      o.vb.glow.setTint(0xff5ae0);
      this.pairs.push(o);
      return o;
    },
    removePair(o) {
      if (!o) return;
      this.pairs = this.pairs.filter((x) => x !== o);
      for (const v of [o.va, o.vb]) {
        kill(v.im);
        kill(v.glow);
      }
    },
    step() {
      const s = this.scene;
      if (!this.pairs.length || !s.flyingBirds || !s.flyingBirds.length) return;
      for (const b of s.flyingBirds) {
        const body = b.body;
        if (b.state !== 'flying' || !body || body.isStatic) continue;
        let set = this.used.get(b);
        for (const p of this.pairs) {
          if (!p.on || (set && set.has(p))) continue;
          const x = body.position.x;
          const y = body.position.y;
          const hit = Math.hypot(x - p.a.x, y - p.a.y) < p.r ? 'a' : Math.hypot(x - p.b.x, y - p.b.y) < p.r ? 'b' : null;
          if (!hit) continue;
          if (!set) this.used.set(b, (set = new Set()));
          set.add(p);
          const from = p[hit];
          const to = hit === 'a' ? p.b : p.a;
          this.api.burst('spark', x, y, 10, hit === 'a' ? 0x6bff6b : 0xff5ae0);
          teleportBird(s, b, x + to.x - from.x, y + to.y - from.y);
          this.api.burst('spark', to.x, to.y, 12, hit === 'a' ? 0xff5ae0 : 0x6bff6b);
          this.count++;
          p.flash = this.api.time + 350;
          sfx('w11_portal', { minGap: 0.08 });
          if (this.count === 1) this.api.floatText(to.x, to.y - p.r - 24, '¡Zas! ¡Por el portal!', { color: '#B9FFB0', size: 30 });
        }
      }
    },
    update(t) {
      for (const p of this.pairs) {
        const hot = t < (p.flash || 0);
        [p.va, p.vb].forEach((v, i) => {
          if (!alive(v.im)) return;
          const k = 1 + 0.06 * Math.sin((t + p.t0) * 0.005 + i * 2) + (hot ? 0.18 : 0);
          v.im.setScale(v.im.baseK * k).setAlpha(p.on ? 1 : 0.3);
          v.im.rotation = Math.sin((t + p.t0) * 0.0016 + i) * 0.12;
          if (alive(v.glow)) v.glow.setAlpha(p.on ? 0.28 + 0.14 * Math.sin((t + p.t0) * 0.006 + i) + (hot ? 0.3 : 0) : 0.05);
        });
      }
    },
    qa() {
      return { count: this.count, pairs: this.pairs.map((p) => ({ a: p.a, b: p.b, r: p.r, on: p.on })) };
    },
    destroy() {
      try {
        this.scene.matter.world.off('beforeupdate', this.stepHandler);
      } catch (e) {
        /* escena cerrada */
      }
      if (this.offTraj) this.offTraj();
      for (const p of this.pairs || []) this.removePair(p);
      this.pairs = [];
    },
  },

  // ===================================================================== BLOQUES FANTASMA
  w11Phase: {
    create(scene, cfg) {
      bindAll(this);
      this.tag = cfg.tag || 'w11_phase';
      this.pattern = Array.isArray(cfg.pattern) && cfg.pattern.length ? cfg.pattern : [1, 0];
      this.turn = 1;
      this.items = [];
      this.nextRetry = 0;
      this.g = scene.add.graphics().setDepth(DEPTHS.blocks + 0.4);
      for (const b of this.api.blocksByTag(this.tag)) this.add(b, b.def.group ?? 0, true);
      if (this.items.length && cfg.hint !== false) this.api.hint(cfg.hint || '¡Bloques fantasma! Aparecen y desaparecen: un turno sí y otro no. El que late va a aparecer; el que parpadea se va');
    },
    /** Registra un bloque estático como bloque fantasma (también los que crea Zerath) */
    add(block, group = 0, silent = false) {
      if (!block || block.dead) return null;
      const it = { block, group, solid: true, mask: block.body.collisionFilter.mask, blocked: false };
      block.invulnerable = true;
      this.items.push(it);
      this.set(it, this.wants(it, this.turn), silent, true);
      return it;
    },
    wants(it, turn) {
      return pat(this.pattern, turn, it.group);
    },
    /** ¿Hay algo (dinámico) ocupando el hueco del bloque? */
    occupied(it) {
      const b = it.block;
      const bodies = this.scene.matter.world.localWorld.bodies.filter((bd) => bd !== b.body && !bd.isStatic && !bd.isSensor && bd.collisionFilter.mask !== 0);
      return M().Query.region(bodies, { min: { x: b.x - b.w / 2 + 3, y: b.y - b.h / 2 + 3 }, max: { x: b.x + b.w / 2 - 3, y: b.y + b.h / 2 - 3 } }).length > 0;
    },
    set(it, solid, silent = false, force = false) {
      const b = it.block;
      if (!b || b.dead) return;
      if (solid && !force && this.occupied(it)) {
        it.blocked = true; // algo ocupa su sitio: espera a que quede libre
        return;
      }
      it.blocked = false;
      if (it.solid === solid && !force) return;
      it.solid = solid;
      b.body.collisionFilter.mask = solid ? it.mask : 0;
      if (alive(b.sprite)) b.sprite.setAlpha(solid ? 1 : 0.2);
      if (silent) return;
      this.api.burst('spark', b.x, b.y, 6, 0xb9a8ff);
      if (!solid) {
        this.api.hazard(3000);
        if (this.scene.destruction) this.scene.destruction.wakeAll();
      }
    },
    apply(silent = false) {
      let changed = false;
      for (const it of this.items) {
        const want = this.wants(it, this.turn);
        if (want !== it.solid) changed = true;
        this.set(it, want, silent);
      }
      if (changed && !silent) sfx('w11_phase', { minGap: 0.15 });
    },
    onAimStart(bird, turn) {
      this.turn = turn;
      this.items = this.items.filter((it) => it.block && !it.block.dead);
      this.apply();
    },
    update(t) {
      const g = this.g;
      if (!alive(g)) return;
      g.clear();
      // reintento de los que no pudieron aparecer porque había algo dentro
      if (t > this.nextRetry) {
        this.nextRetry = t + 400;
        if (!this.api.birds().length) for (const it of this.items) if (it.blocked && this.wants(it, this.turn)) this.set(it, true);
      }
      for (const it of this.items) {
        const b = it.block;
        if (!b || b.dead || !alive(b.sprite)) continue;
        const next = this.wants(it, this.turn + 1);
        const x0 = b.x - b.w / 2;
        const y0 = b.y - b.h / 2;
        if (!it.solid) {
          // fantasma: contorno punteado; si va a aparecer en el turno siguiente, late
          const a = next ? 0.45 + 0.35 * Math.sin(t * 0.008) : 0.22;
          g.lineStyle(3, next ? 0xffffff : 0xb9a8ff, a);
          dashRect(g, x0, y0, x0 + b.w, y0 + b.h, 10);
          b.sprite.setAlpha(next ? 0.2 + 0.12 * (0.5 + 0.5 * Math.sin(t * 0.008)) : 0.16);
        } else b.sprite.setAlpha(next ? 1 : 0.78 + 0.22 * Math.sin(t * 0.012)); // parpadea: se irá en el turno siguiente
      }
    },
    qa() {
      return { turn: this.turn, items: this.items.map((it) => ({ x: Math.round(it.block.x), y: Math.round(it.block.y), group: it.group, solid: it.solid, blocked: it.blocked })) };
    },
    destroy() {
      kill(this.g);
      this.g = null;
      this.items = [];
    },
  },

  // ===================================================================== ESPEJOS QUE DUPLICAN
  w11Mirror: {
    create(scene, cfg) {
      bindAll(this);
      this.tag = cfg.tag || 'w11_mirror';
      this.every = cfg.every ?? 0;
      this.hpMul = cfg.hpMul ?? 0.6;
      this.turns = 0;
      this.mirrors = [];
      this.g = scene.add.graphics().setDepth(DEPTHS.blocks + 0.5);
      for (const b of this.api.blocksByTag(this.tag)) this.arm(b);
      if (this.mirrors.length && cfg.hint !== false) this.api.hint(cfg.hint || '¡Un espejo mágico! Ha copiado la estructura al otro lado. Si rompes el espejo, el reflejo entero se hace añicos');
    },
    arm(mb) {
      const axis = mb.def.axis ?? mb.x;
      const m = { block: mb, axis, src: mb.def.src || 'w11_src', slots: [], broken: false };
      for (const b of this.api.blocksByTag(m.src)) {
        const def = { ...b.def, x: 2 * axis - b.x, y: b.y, tag: 'w11_copy', id: undefined, hp: Math.max(6, b.maxHp * this.hpMul) };
        if (def.angle) def.angle = -def.angle;
        const slot = { def, block: null };
        m.slots.push(slot);
        this.spawnCopy(slot, false);
      }
      this.mirrors.push(m);
      return m;
    },
    spawnCopy(slot, anim = true) {
      this.api.spawnBlock(
        { ...slot.def },
        {
          anim,
          onCreated: (b) => {
            slot.block = b;
            b.isMirrorCopy = true;
            if (alive(b.sprite)) b.sprite.setTint(0x9fd8ff).setAlpha(0.88);
          },
        },
      );
    },
    mirrorOf(block) {
      return this.mirrors.find((m) => m.block === block) || null;
    },
    onBlockBroken(block) {
      const m = this.mirrorOf(block);
      if (m) this.shatter(m);
    },
    /** El espejo se ha roto: todo su reflejo se hace añicos (también lo usan las pruebas) */
    shatter(m) {
      if (m.broken) return;
      m.broken = true;
      const { scene, api } = this;
      sfx('w11_mirror_break');
      api.floatText(m.block.x, m.block.y - 70, '¡El reflejo se rompe!', { color: '#B3E5FC', size: 32 });
      api.shake(180, 0.006);
      const list = m.slots.map((s) => s.block).filter((b) => b && !b.dead);
      list.sort((a, b) => a.y - b.y);
      list.forEach((b, i) =>
        scene.time.delayedCall(60 + i * 45, () => {
          if (closing(scene) || b.dead) return;
          api.burst('shard_glass', b.x, b.y, 6, 0x9fd8ff);
          b.invulnerable = false;
          api.damage(b, 99999, { type: 'mechanic', id: 'w11Mirror' });
        }),
      );
      this.shattered = (this.shattered || 0) + list.length;
    },
    missing(m) {
      return m.slots.filter((s) => !s.block || s.block.dead);
    },
    free(def) {
      const bodies = this.scene.matter.world.localWorld.bodies.filter((bd) => !bd.isSensor && bd.collisionFilter.mask !== 0 && !(bd.mbEntity && bd.mbEntity.kind === 'bird'));
      return !M().Query.region(bodies, { min: { x: def.x - def.w / 2 + 2, y: def.y - def.h / 2 + 2 }, max: { x: def.x + def.w / 2 - 2, y: def.y + def.h / 2 - 2 } }).some((bd) => !(bd.mbEntity && bd.mbEntity.dead));
    },
    onTurnResolved() {
      if (!this.every) return null;
      this.turns++;
      if (this.turns % this.every) return null;
      let n = 0;
      let fx = 0;
      for (const m of this.mirrors) {
        if (m.broken || m.block.dead) continue;
        // de abajo arriba, para que cada copia tenga apoyo
        for (const slot of this.missing(m).sort((a, b) => b.def.y - a.def.y)) {
          if (!this.free(slot.def)) continue;
          this.spawnCopy(slot, true);
          n++;
          fx = m.block.x;
        }
      }
      if (!n) return null;
      sfx('w11_mirror_copy');
      Telegraph.banner(this.scene, '¡El espejo vuelve a copiar!', { size: 40, y: 200, ms: 1100, color: '#B3E5FC' });
      this.restored = (this.restored || 0) + n;
      return { waitMs: 1100, focusX: fx - GAME_W / 2 };
    },
    update(t) {
      const g = this.g;
      if (!alive(g)) return;
      g.clear();
      for (const m of this.mirrors) {
        const mb = m.block;
        if (m.broken || mb.dead) continue;
        // destello del espejo y eje de reflexión
        const p = 0.5 + 0.5 * Math.sin(t * 0.004);
        g.lineStyle(2, 0xb3e5fc, 0.12 + 0.1 * p);
        for (let y = 180; y < GROUND_Y; y += 26) g.lineBetween(m.axis, y, m.axis, y + 12);
        g.fillStyle(0xffffff, 0.1 + 0.12 * p).fillEllipse(mb.x, mb.y, mb.w * 0.5, mb.h * 0.62);
        // aviso: en el turno siguiente volverá a copiar lo que falte
        if (this.every && (this.turns + 1) % this.every === 0) {
          g.lineStyle(3, 0xb3e5fc, 0.3 + 0.3 * Math.sin(t * 0.01));
          for (const s of this.missing(m)) dashRect(g, s.def.x - s.def.w / 2, s.def.y - s.def.h / 2, s.def.x + s.def.w / 2, s.def.y + s.def.h / 2, 8);
        }
      }
    },
    qa() {
      return { shattered: this.shattered || 0, restored: this.restored || 0, mirrors: this.mirrors.map((m) => ({ x: Math.round(m.block.x), broken: m.broken || m.block.dead, copies: m.slots.filter((s) => s.block && !s.block.dead).length, total: m.slots.length })) };
    },
    destroy() {
      kill(this.g);
      this.g = null;
      this.mirrors = [];
    },
  },

  // ===================================================================== ESCENARIOS QUE CAMBIAN
  w11Shift: {
    create(scene, cfg) {
      bindAll(this);
      this.at = Array.isArray(cfg.at) ? cfg.at.slice().sort((a, b) => a - b) : null;
      this.every = cfg.every ?? 0;
      this.scenes = cfg.scenes || [];
      this.moves = cfg.moves || [];
      this.idx = 0;
      this.turn = 1;
      this.done = 0;
      this.hud();
      if (cfg.hint !== false) this.api.hint(cfg.hint || '¡Esta dimensión no se está quieta! Mira el contador: cuando llegue a cero, el escenario cambiará de sitio');
    },
    /** Turno en el que ocurre el próximo cambio (el mundo cambia justo ANTES de ese turno) o null */
    nextAt() {
      if (this.at) return this.at.find((t) => t > this.turn) ?? null;
      if (this.every > 0) return (Math.floor((this.turn - 1) / this.every) + 1) * this.every + 1;
      return null;
    },
    hud(pulse = false) {
      const n = this.nextAt();
      const h = MechHud.get(this.scene);
      if (n == null) return void h.remove('w11shift');
      const left = n - this.turn;
      h.set('w11shift', { icon: 'obj_portal_magenta', text: left <= 1 ? '¡Cambio tras este disparo!' : `Cambio en ${left} turnos`, color: left <= 1 ? '#C2185B' : '#2B2D42', pulse });
    },
    onAimStart(bird, turn) {
      this.turn = turn;
      const n = this.nextAt();
      this.hud(n != null && n - turn <= 1);
      if (n != null && n - turn === 1) {
        sfx('w11_shift_warn', { minGap: 0.3 });
        Telegraph.banner(this.scene, '¡La dimensión cambiará tras este disparo!', { size: 38, y: 200, ms: 1500, color: '#FFB3F0' });
      }
    },
    onTurnResolved() {
      const n = this.nextAt();
      if (n == null || n - this.turn !== 1) return null;
      return this.shift();
    },
    /** Cambia de dimensión AHORA: otro escenario y otra distribución (también lo usan las pruebas y Zerath) */
    shift() {
      const { scene, api } = this;
      if (closing(scene)) return null;
      this.done++;
      const sc = scene.systems.get('ScenerySystem');
      const id = this.scenes.length ? this.scenes[this.idx % this.scenes.length] : null;
      const back = this.idx % 2 === 1; // las plataformas van y vuelven
      this.idx++;
      sfx('w11_shift');
      api.shake(260, 0.007);
      if (sc) {
        sc.flash(0xc86bff, 600, 0.55);
        if (id) sc.setScenery(id, { ms: 800 });
      }
      Telegraph.banner(scene, '¡Cambio de dimensión!', { size: 52, y: 240, ms: 1200, color: '#FFB3F0' });
      let fx = null;
      for (const mv of this.moves) {
        const blocks = api.blocksByTag(mv.tag);
        if (!blocks.length) continue;
        const k = back ? -1 : 1;
        moveStatic(scene, blocks, { dx: (mv.dx || 0) * k, dy: (mv.dy || 0) * k, ms: mv.ms ?? 1000 });
        fx = blocks[0].x;
      }
      this.turn++; // el contador ya cuenta para el siguiente cambio
      this.hud(true);
      this.turn--;
      return { waitMs: 1500, focusX: fx != null ? Phaser.Math.Clamp(fx - GAME_W / 2, 0, scene.maxScrollX ?? 800) : undefined };
    },
    qa() {
      return { done: this.done, turn: this.turn, next: this.nextAt(), scenery: (this.scene.systems.get('ScenerySystem') || {}).id };
    },
    destroy() {
      const h = this.scene && this.scene.mechHud;
      if (h && !h.dead) h.remove('w11shift');
    },
  },
};

// =========================================================================== Ganchos de QA (window.__MB.w11)
// __MB.w11.mech('w11Phase') → qa() de cada instancia · inst(type, i) → la instancia · enemies() → [{type, x, y, hp, qa}]
// · zerath() → estado del jefe · zerathPhase(n) → lo deja a las puertas de la fase n (1 = segunda fase…)
EventBus.on('qa:ready', (MB) => {
  const gs = () => {
    const s = MB.game.scene.getScene('Game');
    return s && s.sys.isActive() ? s : null;
  };
  MB.w11 = {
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
    zerath() {
      const s = gs();
      const b = s && s.boss;
      return b && b.debugState ? { dead: b.dead, ...b.debugState() } : null;
    },
    zerathPhase(n) {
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

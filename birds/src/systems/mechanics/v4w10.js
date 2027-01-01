// Mecánicas de nivel del MUNDO 10 «El Reino de los Dragones» (4.0). Dueño: agente `world10`.
// Formato: systems/MechanicsSystem.js (type → { create(scene, cfg, level), update(time, dt), destroy(), ...ganchos del bus }).
// Uso en un nivel: mechanics: [{ type: 'w10FireVents', ...cfg }]. Ayudas de nivel: data/levels/world10.js (vent, draft,
// wing, wax, egg, treasure…). Cada mecánica da su pista (api.hint) la primera vez y avisa SIEMPRE antes de actuar.
//
//   w10FireVents   RÁFAGAS DE FUEGO: bocas de dragón (obj_firevent) que lanzan un chorro de llamas. Por TURNOS
//                  (mode 'turn', por defecto): un turno echan fuego y otro descansan; la boca que va a encenderse en
//                  el turno siguiente humea y brilla. Con mode 'time' van a intervalos de reloj (se calientan 0,9 s antes).
//                  El chorro CHAMUSCA al pájaro que lo cruza (lo frena, nunca lo elimina), quema un poco la madera y
//                  da CALOR (derrite cera, quita armaduras, enciende salamandras). El pájaro de hielo apaga la boca.
//                  cfg {vents:[{x, y, dir:'left'|'right'|'up'|'down', len=260, phase=0}], mode, pattern=[1,0],
//                       period=4400, on=1500, burn=26, hint}
//   w10Updrafts    CORRIENTES DE AIRE (fx_updraft): remolinos de aire caliente que ELEVAN al pájaro que entra. La columna
//                  es BAJA a propósito (hasta y = top): los tiros normales pasan por encima sin notarla; el que apunta
//                  al remolino sale disparado hacia arriba.
//                  cfg {drafts:[{x, w=150, top=430, bottom=suelo, lift=3.2, kick=7, pattern}], hint}
//   w10WingPlats   PLATAFORMAS VOLADORAS (obj_wingplat): losas con alas que suben y bajan con lo que llevan (usa dy:
//                  con dx lo que va encima resbala y acaba cayéndose solo)
//                  encima. Cada golpe les arranca plumas; con `hits` golpes (2) se cansan y CAEN con todo.
//                  Los bloques los pone el nivel: {static, move:{type:'linear', dx, dy, period}, tag}. cfg {tag='w10_wing', hits=2, hint}
//   w10VolcRocks   ROCAS VOLCÁNICAS: cada `every` turnos el volcán lanza rocas ardiendo (obj_volcrock). Mientras apuntas,
//                  unas dianas en el suelo marcan dónde caerán al terminar el disparo; estallan, dan calor y dejan una roca.
//                  cfg {every=2, startTurn=2, count=2, xs:[x…], max=3, radius=100, damage=70, leaveRock=true, hint}
//   w10Wax         ESTRUCTURAS QUE SE DERRITEN (obj_waxblock): bloques de cera que encogen con el calor. Cada `every`
//                  turnos pierden un tercio (y lo que sostienen baja con ellos); el fuego los derrite al instante.
//                  cfg {tag='w10_wax', every=1 (0 = solo con calor), startTurn=1, stages=3, hint}
//   w10Eggs        HUEVOS DE DRAGÓN (obj_dragonegg): eclosionan a los `hatch` turnos (los puntos de encima los cuentan)
//                  y nace un dragón joven. Si un pájaro toca el huevo antes, se lo lleva una burbuja: ¡rescatado!
//                  cfg {tag='w10_egg', hatch=3, hatches='dragonling', hint}
//   w10Treasure    TESOROS DEL DRAGÓN (obj_treasurepile): montones de oro que dan monedas del nivel al romperlos.
//                  cfg {tag='w10_treasure', coins=6, bonus=5000, hint}
//
// CALOR: heatAt(scene, x, y, radio, potencia) avisa a quien escuche con onHeat(scene, fn) (cera, armaduras, salamandras,
// guardianes de lava, Ignar). scorchBird() es el «chamuscado» común (ráfagas, hogueras de Ignar).

import { DEPTHS, GROUND_Y, GAME_W } from '../../config/constants.js';
import AudioManager from '../../core/AudioManager.js';
import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import EventBus from '../../core/EventBus.js';
import { MechHud } from './v3util.js';
import { addTrajMod } from './v4w11.js';
import { BIRD_FRICTION_AIR } from '../../entities/Bird.js';
import { PHYS } from '../../config/constants.js';

const M = () => Phaser.Physics.Matter.Matter;
const sfx = (name, opts) => AudioManager.play(name, opts);
const alive = (o) => o && o.scene;
const kill = (o) => {
  if (alive(o)) o.destroy();
};
const closing = (scene) => !scene.sys || !scene.sys.isActive() || (scene.systems && scene.systems.destroyed);
const tex = (scene, key) => PlaceholderFactory.ensure(scene, key) || key;
const img = (scene, key, x, y, depth) => {
  PlaceholderFactory.ensure(scene, key);
  return scene.add.image(x, y, key).setDepth(depth);
};

// =========================================================================== CALOR (bus propio del mundo 10)
function bus(scene) {
  // un objeto por partida: se limpia solo al cerrar la escena
  if (!scene.__w10 || scene.__w10.dead) {
    const b = { heat: new Set(), dead: false, scorched: new WeakMap(), stats: { scorched: 0, heats: 0, bySrc: {} } };
    scene.__w10 = b;
    scene.events.once('shutdown', () => {
      b.dead = true;
      b.heat.clear();
      if (scene.__w10 === b) scene.__w10 = null;
    });
  }
  return scene.__w10;
}

/** Escucha el calor de la partida: fn({x, y, radius, power, src}). Devuelve la función para dejar de escuchar. */
export function onHeat(scene, fn) {
  const b = bus(scene);
  b.heat.add(fn);
  return () => b.heat.delete(fn);
}

/** Foco de calor en (x, y): derrite cera, quita armaduras, enciende salamandras… (lo que esté escuchando) */
export function heatAt(scene, x, y, radius = 120, power = 1, src = 'fire') {
  if (closing(scene)) return;
  const b = bus(scene);
  const ev = { x, y, radius, power, src };
  b.stats.heats++;
  const tag = typeof src === 'string' ? src : 'enemy';
  b.stats.bySrc[tag] = (b.stats.bySrc[tag] || 0) + 1;
  for (const fn of [...b.heat]) {
    try {
      fn(ev);
    } catch (e) {
      console.error('[w10] error en un oyente de calor', e);
    }
  }
}

/**
 * CHAMUSCA a un pájaro en vuelo: lo frena y lo empuja un poco (nunca lo elimina). Una vez por pájaro y `key`.
 * opts {factor=0.5, push:{x, y}, text, key}. Devuelve true si le ha afectado.
 */
export function scorchBird(scene, bird, { factor = 0.5, push = null, text = '¡Chamuscado!', key = 'fire', color = '#FFAB40' } = {}) {
  if (!bird || bird.state !== 'flying' || !bird.body || closing(scene)) return false;
  const b = bus(scene);
  let seen = b.scorched.get(bird);
  if (!seen) b.scorched.set(bird, (seen = new Set()));
  if (seen.has(key)) return false;
  seen.add(key);
  b.stats.scorched++;
  const body = bird.body;
  const v = body.velocity;
  M().Body.setVelocity(body, { x: v.x * factor + (push ? push.x : 0), y: v.y * factor + (push ? push.y : 0) });
  if (alive(bird.sprite)) {
    bird.sprite.setTint(0x6d4c41);
    scene.time.delayedCall(900, () => alive(bird.sprite) && bird.state === 'flying' && !bird.frozen && bird.sprite.clearTint());
  }
  scene.api.burst('dust', bird.x, bird.y, 8, 0x4e342e);
  scene.api.burst('spark', bird.x, bird.y, 6, 0xff9800);
  if (text) scene.api.floatText(bird.x, bird.y - 46, text, { color, size: 30 });
  sfx('w10_scorch', { minGap: 0.1 });
  return true;
}

/** y de la superficie (bloque más alto bajo x, o el suelo) */
export function surfaceAt(scene, x, pad = 4) {
  let y = scene.terrain ? scene.terrain.surfaceY(x) : GROUND_Y;
  for (const b of scene.blocks) {
    if (b.dead || b.def.sensor) continue;
    if (Math.abs(b.x - x) <= b.w / 2 + pad) y = Math.min(y, b.y - b.h / 2);
  }
  return y;
}

/**
 * ROCA VOLCÁNICA que cae del cielo sobre x: vuela en arco, estalla (daño de área + calor) y deja una roca caliente.
 * La usan la mecánica w10VolcRocks e Ignar. opts {radius=100, damage=70, leaveRock=true, tag='w10_rock', hp=70, onLand(x, y), onRock(block)}
 */
export function dropVolcRock(scene, x, opts = {}) {
  if (closing(scene)) return;
  const api = scene.api;
  const ty = surfaceAt(scene, x) - 18;
  const rock = img(scene, 'obj_volcrock', x + 420, -120, DEPTHS.fx + 1);
  rock.setScale(64 / rock.width);
  const o = { t: 0 };
  const x0 = x + 420;
  const y0 = -120;
  sfx('w10_rock_fall', { minGap: 0.1 });
  scene.tweens.add({
    targets: o,
    t: 1,
    duration: 820,
    ease: 'Quad.easeIn',
    onUpdate: () => {
      if (!alive(rock)) return;
      rock.setPosition(x0 + (x - x0) * o.t, y0 + (ty - y0) * o.t - Math.sin(o.t * Math.PI) * 120);
      rock.rotation += 0.14;
      if (Math.random() < 0.5) api.burst('fire', rock.x, rock.y, 1);
    },
    onComplete: () => {
      kill(rock);
      if (closing(scene)) return;
      const y = ty;
      api.hazard(4500);
      const radius = opts.radius ?? 100;
      api.explode(x, y, { radius, force: 14, damage: opts.damage ?? 70, source: opts.source || 'volcano', tint: 0xff7043, tag: { id: 'w10VolcRocks' } });
      heatAt(scene, x, y, radius * 1.1, 2, 'rock');
      sfx('w10_rock_hit', { minGap: 0.05 });
      api.shake(200, 0.008);
      if (GROUND_Y - y < 60) {
        const sc = img(scene, 'fx_scorch', x, GROUND_Y - 8, DEPTHS.blocks - 1).setAlpha(0.9);
        scene.tweens.add({ targets: sc, alpha: 0, delay: 6000, duration: 1500, onComplete: () => sc.destroy() });
      }
      if (opts.onLand) opts.onLand(x, y);
      if (opts.leaveRock === false) return;
      // deja una roca caliente (bloque) si cabe
      api.after(140, () => {
        if (closing(scene)) return;
        const s = opts.size ?? 46;
        const sy = surfaceAt(scene, x) - s / 2 - 1;
        if (api.enemiesInRadius(x, sy, s * 0.9).length || api.blocksInRadius(x, sy, s * 0.55).length) return;
        api.spawnBlock({ m: 'stone', x, y: sy, w: s, h: s, hp: opts.hp ?? 70, texture: 'obj_volcrock', tag: opts.tag || 'w10_rock' }, { onCreated: opts.onRock || null });
      });
    },
  });
}

/**
 * MechanicsSystem registra en el bus un PROXY (Object.create(instancia)): un gancho que hiciera `this.x = …` escribiría
 * en el proxy y no en la instancia que devuelve ms.get()/ms.spawn() (la que usan Ignar, el calor y las pruebas).
 * Para que haya UN solo estado, cada mecánica del mundo 10 ata sus métodos a la instancia al crearse.
 */
function bindAll(inst) {
  const proto = Object.getPrototypeOf(inst);
  for (const k of Object.keys(proto)) if (k !== 'create' && typeof proto[k] === 'function') inst[k] = proto[k].bind(inst);
}

const DIRS = { left: { x: -1, y: 0, rot: 0, flip: true }, right: { x: 1, y: 0, rot: 0, flip: false }, up: { x: 0, y: -1, rot: -Math.PI / 2, flip: false }, down: { x: 0, y: 1, rot: Math.PI / 2, flip: false } };

export default {
  // ===================================================================== RÁFAGAS DE FUEGO
  w10FireVents: {
    create(scene, cfg) {
      bindAll(this);
      this.mode = cfg.mode === 'time' ? 'time' : 'turn';
      this.pattern = Array.isArray(cfg.pattern) && cfg.pattern.length ? cfg.pattern : [1, 0];
      this.period = cfg.period ?? 4400;
      this.onMs = cfg.on ?? 1500;
      this.turn = 1;
      this.vents = [];
      this.g = scene.add.graphics().setDepth(DEPTHS.blocks - 0.5);
      tex(scene, 'obj_firevent');
      tex(scene, 'fx_flame');
      tex(scene, 'fx_flash');
      for (const v of cfg.vents || []) this.addVent(v);
      this.apply(true);
      if (this.vents.length)
        this.api.hint(
          cfg.hint ||
            (this.mode === 'turn'
              ? '¡Bocas de dragón! Un turno echan fuego y al siguiente descansan. La que humea será la próxima'
              : '¡Bocas de dragón! Echan fuego cada pocos segundos: lanza cuando la llama se apague'),
        );
    },
    addVent(v) {
      const { scene } = this;
      const d = DIRS[v.dir] || DIRS.left;
      const size = v.size ?? 88;
      const vent = { x: v.x, y: v.y, d, len: v.len ?? 260, width: v.width ?? 64, phase: v.phase ?? 0, on: false, warm: false, doused: 0, block: null, flames: [], lit: 0, burnedTurn: -1, size };
      // cuerpo: bloque estático indestructible con el arte de la boca (la boca mira al chorro)
      this.api.spawnBlock(
        { m: 'metal', x: v.x, y: v.y, w: size, h: size * 0.94, static: true, invulnerable: true, texture: 'obj_firevent', tag: 'w10_vent' },
        {
          anim: false,
          onCreated: (b) => {
            vent.block = b;
            if (alive(b.sprite)) {
              b.sprite.setFlipX(d.flip).setDepth(DEPTHS.blocks + 0.3);
              if (d.y) b.sprite.setRotation(d.rot);
              b.sync = () => {}; // estático: no hay que recolocar el dibujo (así conserva el giro)
            }
          },
        },
      );
      const n = Math.max(3, Math.round(vent.len / 62));
      for (let i = 0; i < n; i++) {
        const f = img(scene, 'fx_flame', v.x, v.y, DEPTHS.fx - 0.5).setOrigin(0.5, 0.82).setVisible(false);
        f.rotation = Math.atan2(d.y, d.x) + Math.PI / 2; // la llama «sube» en la dirección del chorro
        vent.flames.push(f);
      }
      vent.glow = img(scene, 'fx_flash', v.x + d.x * size * 0.5, v.y + d.y * size * 0.5, DEPTHS.fx - 0.6).setBlendMode('ADD').setTint(0xff7a1a).setAlpha(0).setScale(0.5);
      this.vents.push(vent);
      return vent;
    },
    /** ¿Encendida en el turno t? (modo turno) */
    onAt(vent, turn) {
      const p = this.pattern;
      return !!p[(((turn - 1 + vent.phase) % p.length) + p.length) % p.length];
    },
    /** Aplica el estado del turno actual (modo turno) */
    apply(silent = false) {
      if (this.mode !== 'turn') return;
      for (const v of this.vents) {
        const on = this.onAt(v, this.turn) && v.doused < this.turn;
        v.on = on;
        v.warm = !on && this.onAt(v, this.turn + 1);
        if (on && v.burnedTurn !== this.turn) this.ignite(v, silent);
      }
    },
    onAimStart(bird, turn) {
      this.turn = turn;
      this.apply();
    },
    /** Rectángulo del chorro {x0, y0, x1, y1} */
    rect(v) {
      const s = v.size * 0.45;
      const ax = v.x + v.d.x * s;
      const ay = v.y + v.d.y * s;
      const bx = ax + v.d.x * v.len;
      const by = ay + v.d.y * v.len;
      const hw = v.width / 2;
      return { x0: Math.min(ax, bx) - (v.d.y ? hw : 0), x1: Math.max(ax, bx) + (v.d.y ? hw : 0), y0: Math.min(ay, by) - (v.d.x ? hw : 0), y1: Math.max(ay, by) + (v.d.x ? hw : 0) };
    },
    /** Se enciende: llamarada, calor y un poco de daño a lo que arde (una vez por turno) */
    ignite(v, silent = false) {
      const { scene, api, cfg } = this;
      v.lit = api.time;
      if (!silent) sfx('w10_vent', { minGap: 0.08 });
      if (v.burnedTurn === this.turn || silent) return;
      v.burnedTurn = this.turn;
      const r = this.rect(v);
      api.hazard(3500);
      for (let k = 0.2; k <= 1; k += 0.4) heatAt(scene, v.x + v.d.x * (v.size * 0.45 + v.len * k), v.y + v.d.y * (v.size * 0.45 + v.len * k), v.width * 0.9, 1, 'vent');
      const burn = cfg.burn ?? 26;
      api.defer(() => {
        for (const b of api.blocks()) {
          if (b.invulnerable || b.body.isStatic || b.tag === 'w10_wax' || !['wood', 'ice'].includes(b.material)) continue;
          if (b.x + b.w / 2 < r.x0 || b.x - b.w / 2 > r.x1 || b.y + b.h / 2 < r.y0 || b.y - b.h / 2 > r.y1) continue;
          api.damage(b, burn, { type: 'mechanic', id: 'w10FireVents' });
          api.burst('spark', b.x, b.y, 4, 0xff9800);
        }
      });
    },
    /** El pájaro de hielo apaga la boca hasta el turno siguiente */
    douse(v, bird) {
      v.doused = this.turn;
      v.on = false;
      v.offUntil = this.api.time + 2600;
      sfx('w10_hiss', { minGap: 0.1 });
      this.api.burst('dust', v.x + v.d.x * 60, v.y + v.d.y * 60, 14, 0xe0f7fa);
      this.api.floatText(bird.x, bird.y - 46, '¡El hielo apaga la llama!', { color: '#B3E5FC', size: 28 });
    },
    onBirdUpdate(bird) {
      if (!bird || bird.state !== 'flying' || !bird.body) return;
      for (const v of this.vents) {
        if (!v.on) continue;
        const r = this.rect(v);
        const br = bird.radius || 20;
        if (bird.x + br < r.x0 || bird.x - br > r.x1 || bird.y + br < r.y0 || bird.y - br > r.y1) continue;
        if (bird.id === 'ice') {
          this.douse(v, bird);
          continue;
        }
        scorchBird(this.scene, bird, { factor: 0.45, push: { x: v.d.x * 3.5, y: v.d.y * 3.5 - 1 }, key: v });
      }
    },
    update(t) {
      const g = this.g;
      if (!alive(g)) return;
      g.clear();
      if (this.mode === 'time') {
        for (const v of this.vents) {
          const k = (((t + v.phase * this.period) % this.period) + this.period) % this.period;
          const off = this.period - this.onMs;
          const on = k >= off && t > (v.offUntil || 0);
          v.warm = !on && k >= off - 900;
          if (on && !v.on) {
            v.on = true;
            this.ignite(v);
          } else if (!on) v.on = false;
        }
      }
      for (const v of this.vents) {
        const d = v.d;
        const s = v.size * 0.45;
        const since = t - v.lit;
        const grow = v.on ? Math.min(1, since / 260) : 0;
        v.flames.forEach((f, i) => {
          if (!alive(f)) return;
          if (!v.on) return void f.setVisible(false);
          const n = v.flames.length;
          const k = (i + 0.35) / n;
          if (k > grow) return void f.setVisible(false);
          const fl = 0.86 + 0.2 * Math.sin(t * 0.021 + i * 1.7) + 0.08 * Math.sin(t * 0.05 + i);
          const base = (v.width * 1.5) / f.width;
          f.setVisible(true)
            .setPosition(v.x + d.x * (s + v.len * k), v.y + d.y * (s + v.len * k))
            .setScale(base * (1.05 - k * 0.3) * fl, base * (1.25 - k * 0.2) * fl)
            .setAlpha(0.92 - k * 0.25);
        });
        if (alive(v.glow)) {
          const a = v.on ? 0.55 + 0.2 * Math.sin(t * 0.02) : v.warm ? 0.25 + 0.25 * Math.sin(t * 0.012) : 0;
          v.glow.setAlpha(a).setScale(v.on ? 0.9 : 0.5);
        }
        if (v.warm) {
          // aviso: humea y se dibuja (punteado) hasta dónde llegará la llama
          if (t > (v.nextPuff || 0)) {
            v.nextPuff = t + 380;
            this.api.burst('dust', v.x + d.x * (s + 8), v.y + d.y * (s + 8) - 6, 2, 0x8d8d8d);
          }
          const r = this.rect(v);
          const a = 0.22 + 0.16 * Math.sin(t * 0.008);
          g.lineStyle(3, 0xffb74d, a + 0.15);
          const dash = 18;
          if (d.x) {
            for (let x = r.x0; x < r.x1; x += dash * 2) {
              g.lineBetween(x, r.y0, Math.min(x + dash, r.x1), r.y0);
              g.lineBetween(x, r.y1, Math.min(x + dash, r.x1), r.y1);
            }
          } else {
            for (let y = r.y0; y < r.y1; y += dash * 2) {
              g.lineBetween(r.x0, y, r.x0, Math.min(y + dash, r.y1));
              g.lineBetween(r.x1, y, r.x1, Math.min(y + dash, r.y1));
            }
          }
        }
        if (v.on && t > (v.nextSpark || 0)) {
          v.nextSpark = t + 240;
          const k = Math.random();
          this.api.burst('spark', v.x + d.x * (s + v.len * k), v.y + d.y * (s + v.len * k), 1, 0xffc107);
        }
      }
    },
    /** Estado para las pruebas */
    qa() {
      return this.vents.map((v) => ({ x: v.x, y: v.y, on: v.on, warm: v.warm, rect: this.rect(v) }));
    },
    destroy() {
      kill(this.g);
      for (const v of this.vents || []) {
        v.flames.forEach(kill);
        kill(v.glow);
      }
      this.vents = [];
      this.g = null;
    },
  },

  // ===================================================================== CORRIENTES DE AIRE
  w10Updrafts: {
    create(scene, cfg) {
      bindAll(this);
      this.drafts = [];
      this.turn = 1;
      tex(scene, 'fx_updraft');
      tex(scene, 'fx_arrow_up');
      this.g = scene.add.graphics().setDepth(DEPTHS.blocks - 0.9);
      for (const d of cfg.drafts || []) this.addDraft(d);
      this.stepHandler = () => this.step();
      scene.matter.world.on('beforeupdate', this.stepHandler);
      // Línea de puntería: la MISMA cuenta que step() (frenado, empuje hacia arriba y empujón al salir por arriba), en
      // velocidades por paso, para que la línea de puntos suba dentro del remolino igual que el pájaro real.
      const fa = 1 - BIRD_FRICTION_AIR;
      const was = new Set();
      this.offTraj = addTrajMod(scene, (st, g, i) => {
        if (i === 1) was.clear();
        if (!this.drafts.length) return;
        const grav = scene.matter.world.engine.gravity;
        const gk = (grav.scale ?? 0.001) * grav.y * PHYS.fixedDelta * PHYS.fixedDelta;
        for (const o of this.drafts) {
          if (!this.inside(o, st.x, st.y)) {
            if (was.has(o)) {
              was.delete(o);
              if (st.y < o.top && st.vy < -3 && st.vx < o.kick) st.vx = o.kick;
            }
            continue;
          }
          was.add(o);
          if (Math.abs(st.vx) > 1.5 || st.vy > 0) {
            if (Math.abs(st.vx) > 1.5) st.vx *= 0.8;
            if (st.vy > 0) st.vy *= 0.78;
          }
          if (st.vy > -15) st.vy -= (gk * o.lift) / fa;
        }
      });
      if (this.drafts.length && cfg.hint !== false) this.api.hint(cfg.hint || '¡Remolinos de aire caliente! Apunta bajo, al remolino: el pájaro que entra sube disparado hacia arriba. La línea de puntos te enseña la subida');
    },
    /** Añade una corriente (también la usa Ignar en su fase de vuelo) */
    addDraft(d) {
      const { scene } = this;
      const bottom = d.bottom ?? GROUND_Y;
      const o = { x: d.x, w: d.w ?? 150, top: d.top ?? 430, bottom, lift: d.lift ?? 3.2, kick: d.kick ?? 7, pattern: d.pattern || null, phase: d.phase ?? 0, on: true, inside: new Set(), arrows: [], t0: Math.random() * 2000 };
      o.swirl = img(scene, 'fx_updraft', o.x, bottom, DEPTHS.blocks - 0.7).setOrigin(0.5, 1);
      o.swirl.setScale((o.w * 0.95) / o.swirl.width);
      o.swirl.setAlpha(0.85);
      for (let i = 0; i < 4; i++) o.arrows.push(img(scene, 'fx_arrow_up', o.x, bottom, DEPTHS.blocks - 0.8).setScale(0.2).setAlpha(0));
      this.drafts.push(o);
      this.applyPattern();
      if (scene.slingshot && scene.slingshot.aiming && scene.slingshot.updateDots) scene.slingshot.updateDots();
      return o;
    },
    removeDraft(o) {
      this.drafts = this.drafts.filter((x) => x !== o);
      kill(o.swirl);
      o.arrows.forEach(kill);
    },
    applyPattern() {
      for (const o of this.drafts) if (o.pattern) o.on = !!o.pattern[(((this.turn - 1 + o.phase) % o.pattern.length) + o.pattern.length) % o.pattern.length];
    },
    onAimStart(bird, turn) {
      this.turn = turn;
      this.applyPattern();
    },
    inside(o, x, y) {
      return o.on && Math.abs(x - o.x) <= o.w / 2 && y <= o.bottom && y >= o.top;
    },
    /**
     * Cada paso de física: el remolino ATRAPA al pájaro (le quita casi toda la velocidad lateral), lo acelera hacia
     * arriba (como una gravedad invertida, hasta 15 px/paso) y, al soltarlo por arriba, le da un empujón hacia delante.
     */
    step() {
      const s = this.scene;
      if (!this.drafts.length || !s.flyingBirds || !s.flyingBirds.length) return;
      const grav = s.matter.world.engine.gravity;
      const k = (grav.scale ?? 0.001) * grav.y;
      const Body = M().Body;
      for (const b of s.flyingBirds) {
        const body = b.body;
        if (b.state !== 'flying' || !body || body.isStatic || b.frozen) continue;
        for (const o of this.drafts) {
          const inside = this.inside(o, body.position.x, body.position.y);
          if (!inside) {
            if (o.inside.has(b)) {
              // sale del remolino POR ARRIBA: empujón hacia delante
              o.inside.delete(b);
              const v = body.velocity;
              if (body.position.y < o.top && v.y < -3 && v.x < o.kick) Body.setVelocity(body, { x: o.kick, y: v.y });
            }
            continue;
          }
          if (body.isSleeping) M().Sleeping.set(body, false);
          const v = body.velocity;
          // frena lo lateral y, si venía cayendo, también la caída (para que no se estrelle antes de subir)
          if (Math.abs(v.x) > 1.5 || v.y > 0) Body.setVelocity(body, { x: Math.abs(v.x) > 1.5 ? v.x * 0.8 : v.x, y: v.y > 0 ? v.y * 0.78 : v.y });
          if (body.velocity.y > -15) body.force.y -= body.mass * k * o.lift;
          if (!o.inside.has(b)) {
            o.inside.add(b);
            sfx('w10_updraft', { minGap: 0.15 });
            this.api.floatText(body.position.x, body.position.y - 40, '¡Arriba!', { color: '#E0F7FA', size: 30 });
          }
        }
      }
    },
    update(t) {
      const g = this.g;
      if (!alive(g)) return;
      g.clear();
      for (const o of this.drafts) {
        const h = o.bottom - o.top;
        if (alive(o.swirl)) {
          const k = (o.w * 0.95) / o.swirl.width;
          o.swirl.setVisible(true).setAlpha(o.on ? 0.85 : 0.25);
          o.swirl.setScale(k * (1 + 0.07 * Math.sin((t + o.t0) * 0.012)), k * (1 + 0.05 * Math.sin((t + o.t0) * 0.009 + 1)));
          o.swirl.x = o.x + Math.sin((t + o.t0) * 0.006) * 5;
        }
        // columna translúcida
        const a = o.on ? 0.07 + 0.03 * Math.sin(t * 0.004) : 0.02;
        g.fillStyle(0xe0f7fa, a).fillRect(o.x - o.w / 2, o.top, o.w, h);
        g.lineStyle(2, 0xffffff, o.on ? 0.22 : 0.08);
        g.lineBetween(o.x - o.w / 2, o.top, o.x - o.w / 2, o.bottom);
        g.lineBetween(o.x + o.w / 2, o.top, o.x + o.w / 2, o.bottom);
        o.arrows.forEach((ar, i) => {
          if (!alive(ar)) return;
          if (!o.on) return void ar.setAlpha(0);
          const k = (((t + o.t0) / 1700 + i / o.arrows.length) % 1 + 1) % 1;
          ar.setPosition(o.x + ((i % 2) - 0.5) * o.w * 0.42, o.bottom - 60 - k * (h - 90)).setAlpha(Math.sin(k * Math.PI) * 0.55);
        });
      }
    },
    qa() {
      return this.drafts.map((o) => ({ x: o.x, w: o.w, top: o.top, bottom: o.bottom, on: o.on }));
    },
    destroy() {
      try {
        this.scene.matter.world.off('beforeupdate', this.stepHandler);
      } catch (e) {
        /* escena cerrada */
      }
      if (this.offTraj) this.offTraj();
      kill(this.g);
      for (const o of this.drafts || []) {
        kill(o.swirl);
        o.arrows.forEach(kill);
      }
      this.drafts = [];
      this.g = null;
    },
  },

  // ===================================================================== PLATAFORMAS VOLADORAS
  w10WingPlats: {
    create(scene, cfg) {
      bindAll(this);
      this.tag = cfg.tag || 'w10_wing';
      this.maxHits = Math.max(1, cfg.hits ?? 2);
      this.items = [];
      tex(scene, 'obj_wingplat');
      this.g = scene.add.graphics().setDepth(DEPTHS.blocks - 0.6);
      for (const b of this.api.blocksByTag(this.tag)) this.arm(b);
      if (this.items.length) this.api.hint(cfg.hint || `¡Plataformas voladoras! Con ${this.maxHits === 2 ? 'dos' : this.maxHits} golpes pierden las plumas y caen con todo lo que llevan`);
    },
    arm(b) {
      const { scene } = this;
      const art = img(scene, 'obj_wingplat', b.x, b.y, DEPTHS.blocks - 0.2).setOrigin(0.5, 0.78); // detrás de lo que lleva encima
      const k = (b.w * 1.75) / art.width;
      art.setScale(k);
      if (alive(b.sprite)) b.sprite.setAlpha(0.001); // el cuerpo es la losa; se ve el arte con alas
      const it = { block: b, art, k, hits: this.maxHits, hitters: new WeakSet(), fallen: false, flapUntil: 0, lastHit: -1e9, m: b.mover ? { ...b.mover } : null, phase: Math.random() * 6 };
      b.invulnerable = false;
      b.onDamage = (amount, source) => {
        if (it.fallen) return amount;
        if (amount < 5 || (scene.destruction && scene.destruction.inGrace())) return 0;
        if (source && source.type === 'mechanic') return 0;
        // cada pájaro (o cada trozo que le cae encima) cuenta UNA vez: uno que rueda por la losa no la tira él solo
        const ent = source && source.entity;
        if (ent) {
          if (it.hitters.has(ent)) return 0;
          it.hitters.add(ent);
        }
        const now = this.api.time;
        if (now - it.lastHit < 400) return 0;
        it.lastHit = now;
        this.hit(it);
        return 0;
      };
      this.items.push(it);
    },
    hit(it) {
      const { api } = this;
      const b = it.block;
      it.hits--;
      it.flapUntil = api.time + 900;
      sfx('w10_wing_hit', { minGap: 0.08 });
      api.burst('feather', b.x - b.w * 0.6, b.y - 30, 6, 0xe0e0e0);
      api.burst('feather', b.x + b.w * 0.6, b.y - 30, 6, 0xe0e0e0);
      if (it.hits > 0) {
        api.floatText(b.x, b.y - 60, it.hits === 1 ? '¡Pierde plumas! Un golpe más' : '¡Pierde plumas!', { color: '#FFE0B2', size: 28 });
        return;
      }
      this.fall(it);
    },
    /** Sin plumas: deja de volar y cae con todo lo que lleva (también la usan las pruebas) */
    fall(it) {
      if (it.fallen) return false;
      const { scene, api } = this;
      const b = it.block;
      if (!b || b.dead) return false;
      it.fallen = true;
      api.floatText(b.x, b.y - 60, '¡Se cae!', { color: '#FFC93C', size: 34 });
      sfx('w10_wing_fall');
      api.hazard(4000);
      b.mover = null;
      b.onDamage = null;
      const hp = 140;
      const def = { ...b.def, x: b.x, y: b.y, static: false, invulnerable: false, hp };
      delete def.move;
      b.destroy();
      api.spawnBlock(def, {
        anim: false,
        onCreated: (nb) => {
          it.block = nb;
          if (alive(nb.sprite)) nb.sprite.setAlpha(0.001);
          M().Body.setVelocity(nb.body, { x: 0, y: 2 });
          if (scene.destruction) scene.destruction.wakeAll();
        },
      });
      if (alive(it.art)) it.art.setTint(0xb0a8a0);
      return true;
    },
    update(t) {
      const g = this.g;
      if (alive(g)) g.clear();
      const aim = this.scene.state === 'AIM';
      for (const it of this.items) {
        const b = it.block;
        if (!alive(it.art)) continue;
        if (!b || b.dead) {
          it.art.setVisible(false);
          continue;
        }
        const fast = t < it.flapUntil;
        const w = Math.sin(t * (fast ? 0.05 : 0.011) + it.phase);
        it.art.setPosition(b.x, b.y + (it.fallen ? 0 : w * 2));
        it.art.rotation = b.body.angle;
        if (it.fallen) it.art.setScale(it.k, it.k * 0.8);
        else it.art.setScale(it.k * (1 + w * (fast ? 0.07 : 0.025)), it.k * (1 - w * (fast ? 0.12 : 0.05)));
        // rastro del recorrido (punteado) mientras apuntas
        const m = it.m;
        if (alive(g) && aim && !it.fallen && m && (m.dx || m.dy)) {
          const a = 0.3 + 0.15 * Math.sin(t * 0.005);
          g.fillStyle(0xffffff, a);
          const n = Math.max(4, Math.round(Math.hypot(m.dx || 0, m.dy || 0) / 34));
          for (let i = 0; i <= n; i++) g.fillCircle(m.x0 + ((m.dx || 0) * i) / n, m.y0 + ((m.dy || 0) * i) / n + b.h / 2 + 10, 3);
        }
        // plumas que le quedan (puntitos)
        if (alive(g) && !it.fallen) {
          for (let i = 0; i < this.maxHits; i++) {
            g.fillStyle(0x2b2d42, 0.8).fillCircle(b.x + (i - (this.maxHits - 1) / 2) * 16, b.y + b.h / 2 + 24, 6);
            g.fillStyle(i < it.hits ? 0xfff3e0 : 0x616161, 1).fillCircle(b.x + (i - (this.maxHits - 1) / 2) * 16, b.y + b.h / 2 + 24, 4);
          }
        }
      }
    },
    qa() {
      return this.items.map((it) => ({ x: Math.round(it.block.x), y: Math.round(it.block.y), hits: it.hits, fallen: it.fallen }));
    },
    destroy() {
      kill(this.g);
      for (const it of this.items || []) {
        kill(it.art);
        if (it.block) it.block.onDamage = null;
      }
      this.items = [];
      this.g = null;
    },
  },

  // ===================================================================== ROCAS VOLCÁNICAS
  w10VolcRocks: {
    create(scene, cfg) {
      bindAll(this);
      this.every = Math.max(1, cfg.every ?? 2);
      this.startTurn = cfg.startTurn ?? 2;
      this.count = cfg.count ?? 2;
      this.max = cfg.max ?? 3;
      this.xs = Array.isArray(cfg.xs) && cfg.xs.length ? cfg.xs.slice() : [1420, 1700, 1960, 1560, 1840, 2100];
      this.k = 0; // erupciones hechas
      this.cursor = 0;
      this.pending = null;
      tex(scene, 'obj_volcrock');
      tex(scene, 'fx_scorch');
      this.g = scene.add.graphics().setDepth(DEPTHS.blocks - 0.4);
      this.api.hint(cfg.hint || '¡El volcán lanza rocas ardiendo! Las dianas del suelo marcan dónde caerán al terminar tu disparo');
    },
    due(turn) {
      return this.k < this.max && turn >= this.startTurn && (turn - this.startTurn) % this.every === 0;
    },
    onAimStart(bird, turn) {
      this.pending = null;
      if (!this.due(turn)) return;
      const list = [];
      for (let i = 0; i < this.count; i++) list.push(this.xs[(this.cursor + i) % this.xs.length]);
      this.pending = list;
      sfx('w10_rumble', { intensity: 0.4 });
    },
    update(t) {
      const g = this.g;
      if (!alive(g)) return;
      g.clear();
      const p = this.pending;
      if (!p) return;
      const k = 0.5 + 0.5 * Math.sin(t * 0.007);
      for (const x of p) {
        const y = surfaceAt(this.scene, x) - 4;
        g.fillStyle(0xff5722, 0.14 + 0.1 * k).fillEllipse(x, y, 120, 30);
        g.lineStyle(4, 0xff7043, 0.5 + 0.4 * k).strokeEllipse(x, y, 120 - 20 * k, 30 - 5 * k);
        g.lineStyle(2, 0xffe082, 0.7).strokeEllipse(x, y, 44, 11);
      }
      if (t > (this.nextDrip || 0)) {
        this.nextDrip = t + 500;
        const x = p[Math.floor(Math.random() * p.length)];
        this.api.burst('spark', x + Phaser.Math.Between(-30, 30), 120, 1, 0xff7043);
      }
    },
    onTurnResolved() {
      const p = this.pending;
      if (!p) return null;
      this.pending = null;
      this.k++;
      this.cursor += p.length;
      const { api } = this;
      api.banner('¡Erupción!', { size: 46, y: 200, ms: 1000, stroke: '#BF360C' });
      sfx('w10_rumble');
      api.shake(500, 0.006);
      p.forEach((x, i) => api.after(250 + i * 320, () => this.throwRock(x)));
      return { waitMs: 250 + p.length * 320 + 1500, focusX: (Math.min(...p) + Math.max(...p)) / 2 - GAME_W / 2 };
    },
    /** Lanza una roca que cae en x (también la usan las pruebas). opts {damage, radius, leaveRock, onLand} */
    throwRock(x, opts = {}) {
      const { cfg } = this;
      dropVolcRock(this.scene, x, { radius: cfg.radius, damage: cfg.damage, leaveRock: cfg.leaveRock, ...opts });
    },
    qa() {
      return { done: this.k, pending: this.pending ? this.pending.slice() : null, rocks: this.api.blocksByTag('w10_rock').length };
    },
    destroy() {
      kill(this.g);
      this.g = null;
      this.pending = null;
    },
  },

  // ===================================================================== ESTRUCTURAS QUE SE DERRITEN
  w10Wax: {
    create(scene, cfg) {
      bindAll(this);
      this.tag = cfg.tag || 'w10_wax';
      this.every = cfg.every ?? 1;
      this.startTurn = cfg.startTurn ?? 1;
      this.stages = Math.max(2, cfg.stages ?? 3);
      this.items = [];
      this.turns = 0;
      this.melted = 0;
      tex(scene, 'fx_w10_puddle');
      for (const b of this.api.blocksByTag(this.tag)) this.arm(b, 0, b.h);
      this.offHeat = onHeat(scene, (ev) => this.heat(ev));
      if (this.items.length)
        this.api.hint(cfg.hint || (this.every > 0 ? '¡Bloques de cera! Con el calor se derriten un poco cada turno… y lo que sostienen baja con ellos' : '¡Bloques de cera! El fuego los derrite: lo que sostienen se viene abajo'));
    },
    arm(b, stage, h0) {
      const it = { block: b, stage, h0, lastHeat: -1e9, phase: Math.random() * 6 };
      this.items.push(it);
      return it;
    },
    live() {
      this.items = this.items.filter((i) => i.block && !i.block.dead);
      return this.items;
    },
    heat(ev) {
      const now = this.api.time;
      for (const it of this.live().slice()) {
        const b = it.block;
        if (Math.hypot(b.x - ev.x, b.y - ev.y) > ev.radius + Math.max(b.w, b.h) * 0.5) continue;
        if (now - it.lastHeat < 500) continue;
        it.lastHeat = now;
        this.api.defer(() => this.melt(it, Math.max(1, Math.round(ev.power || 1))));
      }
    },
    /** Derrite `n` etapas un bloque (true si aún queda algo). También lo usan Ignar y las pruebas */
    melt(it, n = 1) {
      const { scene, api } = this;
      const b = it.block;
      if (!b || b.dead || closing(scene)) return false;
      const stage = it.stage + n;
      const x = b.x;
      const bottom = b.y + b.h / 2;
      api.burst('dust', x, b.y, 5, 0xffe9a8);
      sfx('w10_melt', { minGap: 0.06 });
      this.items = this.items.filter((i) => i !== it);
      if (stage >= this.stages) {
        this.melted++;
        const pud = img(scene, 'fx_w10_puddle', x, Math.min(bottom, GROUND_Y) - 3, DEPTHS.blocks - 0.9).setAlpha(0.9);
        pud.setScale((b.w * 1.5) / pud.width);
        scene.tweens.add({ targets: pud, alpha: 0, delay: 5000, duration: 1500, onComplete: () => pud.destroy() });
        api.floatText(x, b.y - 30, '¡Derretido!', { color: '#FFE082', size: 28 });
        api.addScore(300, x, b.y - 60, { color: '#FFFFFF', size: 26 });
        b.destroy();
        if (scene.destruction) scene.destruction.wakeAll();
        if (scene.systems) scene.systems.call('onBlockBroken', b, { type: 'mechanic', id: 'w10Wax' });
        return false;
      }
      const h = Math.max(10, Math.round((it.h0 * (this.stages - stage)) / this.stages));
      const flat = Math.abs(Math.sin(b.body.angle)) < 0.3;
      const def = { ...b.def, x, y: flat ? bottom - h / 2 : b.y, h, w: b.w, angle: Phaser.Math.RadToDeg(b.body.angle), hp: Math.max(8, (b.hp * (this.stages - stage)) / (this.stages - it.stage)) };
      const wasStatic = b.body.isStatic;
      def.static = wasStatic;
      b.destroy();
      api.spawnBlock(def, {
        anim: false,
        onCreated: (nb) => {
          this.arm(nb, stage, it.h0);
          if (alive(nb.sprite)) nb.sprite.setTint(stage === 1 ? 0xffe0a0 : 0xffc880);
          if (scene.destruction) scene.destruction.wakeAll();
        },
      });
      return true;
    },
    update(t) {
      // gotas de cera (reposo): se ve que está blanda
      if (t < (this.nextDrip || 0)) return;
      this.nextDrip = t + 700 + Math.random() * 600;
      const live = this.live();
      if (!live.length) return;
      const b = live[Math.floor(Math.random() * live.length)].block;
      this.api.burst('dust', b.x + Phaser.Math.Between(-b.w / 3, b.w / 3), b.y + b.h / 2 - 4, 1, 0xffe9a8);
    },
    onTurnResolved() {
      this.turns++;
      if (!(this.every > 0) || this.turns < this.startTurn || (this.turns - this.startTurn) % this.every) return null;
      const live = this.live().slice();
      if (!live.length) return null;
      const { api } = this;
      api.hazard(4000);
      const xs = live.map((i) => i.block.x);
      api.after(420, () => {
        if (closing(this.scene)) return;
        api.banner('¡La cera se derrite!', { size: 40, y: 200, ms: 1000, stroke: '#E65100' });
        for (const it of live) this.melt(it, 1);
      });
      return { waitMs: 1700, focusX: (Math.min(...xs) + Math.max(...xs)) / 2 - GAME_W / 2 };
    },
    qa() {
      return this.live().map((i) => ({ x: Math.round(i.block.x), y: Math.round(i.block.y), h: Math.round(i.block.h), stage: i.stage }));
    },
    destroy() {
      if (this.offHeat) this.offHeat();
      this.items = [];
    },
  },

  // ===================================================================== HUEVOS DE DRAGÓN
  w10Eggs: {
    create(scene, cfg) {
      bindAll(this);
      this.tag = cfg.tag || 'w10_egg';
      this.hatchTurns = Math.max(1, cfg.hatch ?? 3);
      this.hatchType = cfg.hatches || 'dragonling';
      this.items = [];
      this.saved = 0;
      this.hatched = 0;
      this.g = scene.add.graphics().setDepth(DEPTHS.blocks + 0.4);
      for (const b of this.api.blocksByTag(this.tag)) this.items.push({ block: b, left: this.hatchTurns + (b.def.hatchExtra || 0), phase: Math.random() * 6, done: false });
      this.total = this.items.length;
      this.chip();
      if (this.total) this.api.hint(cfg.hint || '¡Huevos de dragón! Sus puntitos son los turnos que faltan para que nazca un dragón. ¡Tócalos antes y los salvas!');
    },
    chip() {
      const hud = MechHud.get(this.scene);
      const left = this.items.filter((i) => !i.done).length;
      if (left > 0) hud.set('w10eggs', { icon: 'obj_dragonegg', text: `Huevos: ${left}`, color: '#6A1B9A', pulse: true });
      else hud.remove('w10eggs');
    },
    onBlockBroken(block) {
      const it = this.items.find((i) => i.block === block);
      if (!it || it.done) return;
      it.done = true;
      this.saved++;
      const { scene, api } = this;
      const x = block.x;
      const y = block.y;
      // se lo lleva una burbuja: ¡a salvo!
      const egg = img(scene, 'obj_dragonegg', x, y, DEPTHS.fx + 1);
      egg.setScale(46 / egg.width);
      const bub = img(scene, 'fx_ring', x, y, DEPTHS.fx + 1.1).setTint(0xb3e5fc).setScale(0.62).setAlpha(0.9);
      scene.tweens.add({ targets: [egg, bub], y: y - 420, x: x + Phaser.Math.Between(-60, 60), alpha: 0, duration: 1900, ease: 'Sine.easeIn', onComplete: () => (kill(egg), kill(bub)) });
      sfx('w10_egg_save');
      api.floatText(x, y - 50, '¡Huevo a salvo!', { color: '#E1BEE7', size: 30 });
      api.addScore(3000, x, y - 90, { color: '#FFE082', size: 30 });
      api.addLevelCoins(3, x, y - 20);
      this.chip();
    },
    onTurnResolved() {
      const live = this.items.filter((i) => !i.done && i.block && !i.block.dead);
      if (!live.length) return null;
      const { scene, api } = this;
      const hatching = [];
      for (const it of live) {
        it.left--;
        if (alive(it.block.sprite)) scene.tweens.add({ targets: it.block.sprite, angle: { from: -7, to: 7 }, duration: 70, yoyo: true, repeat: 3 });
        if (it.left <= 0) hatching.push(it);
      }
      sfx('w10_egg_crack', { minGap: 0.1 });
      if (!hatching.length) return null;
      api.after(520, () => {
        for (const it of hatching) this.hatch(it);
        this.chip();
      });
      const xs = hatching.map((i) => i.block.x);
      return { waitMs: 1500, focusX: (Math.min(...xs) + Math.max(...xs)) / 2 - GAME_W / 2 };
    },
    hatch(it) {
      const { scene, api } = this;
      const b = it.block;
      if (it.done || !b || b.dead || closing(scene)) return;
      it.done = true;
      this.hatched++;
      const x = b.x;
      const bottom = b.y + b.h / 2;
      api.burst('shard_stone', x, b.y, 10, 0x9575cd);
      api.burst('star', x, b.y, 5, 0xe1bee7);
      sfx('w10_hatch');
      api.floatText(x, b.y - 54, '¡Ha nacido un dragón!', { color: '#C5E1A5', size: 28 });
      b.destroy();
      api.spawnEnemy({ type: this.hatchType, x, y: bottom - 33 }, { anim: 'pop' });
    },
    update(t) {
      const g = this.g;
      if (!alive(g)) return;
      g.clear();
      for (const it of this.items) {
        const b = it.block;
        if (it.done || !b || b.dead) continue;
        // se mece (reposo) y enseña los turnos que le quedan
        if (alive(b.sprite) && b.body.speed < 0.3) b.sprite.rotation = b.body.angle + Math.sin(t * 0.004 + it.phase) * (it.left <= 1 ? 0.12 : 0.04);
        const n = Math.max(0, it.left);
        for (let i = 0; i < n; i++) {
          const px = b.x + (i - (n - 1) / 2) * 15;
          const py = b.y - b.h / 2 - 16;
          g.fillStyle(0x2b2d42, 0.85).fillCircle(px, py, 7);
          g.fillStyle(n === 1 ? 0xff7043 : 0xe1bee7, 1).fillCircle(px, py, 4.5);
        }
      }
    },
    qa() {
      return { total: this.total, saved: this.saved, hatched: this.hatched, eggs: this.items.filter((i) => !i.done).map((i) => ({ x: Math.round(i.block.x), left: i.left })) };
    },
    destroy() {
      kill(this.g);
      this.g = null;
      this.items = [];
    },
  },

  // ===================================================================== TESOROS DEL DRAGÓN
  w10Treasure: {
    create(scene, cfg) {
      bindAll(this);
      this.tag = cfg.tag || 'w10_treasure';
      this.blocksList = this.api.blocksByTag(this.tag);
      this.total = this.blocksList.length;
      this.got = 0;
      this.glints = 0;
      this.chip();
      if (this.total) this.api.hint(cfg.hint || '¡El tesoro del dragón! Rompe los montones de oro para llevarte sus monedas');
    },
    chip(pulse = false) {
      const hud = MechHud.get(this.scene);
      if (this.total) hud.set('w10treasure', { icon: 'obj_treasurepile', text: `Tesoros: ${this.got}/${this.total}`, color: '#8D6E00', pulse });
    },
    update(t) {
      if (t < this.glints) return;
      this.glints = t + 600;
      const live = this.blocksList.filter((b) => !b.dead);
      if (!live.length) return;
      const b = live[Math.floor(Math.random() * live.length)];
      this.api.burst('star', b.x + Phaser.Math.Between(-b.w / 3, b.w / 3), b.y - Phaser.Math.Between(0, b.h / 2), 1, 0xffe082);
    },
    onBlockBroken(block) {
      if (!block || block.tag !== this.tag || !this.blocksList.includes(block) || block.__w10got) return;
      block.__w10got = true;
      this.got++;
      const { api, cfg } = this;
      api.burst('star', block.x, block.y, 10, 0xffd54f);
      sfx('w10_treasure', { minGap: 0.05 });
      api.addLevelCoins(cfg.coins ?? 6, block.x, block.y - 30);
      this.chip(true);
      if (this.got === this.total) {
        api.floatText(block.x, block.y - 80, '¡Todo el tesoro!', { color: '#FFE082', size: 36 });
        api.addScore(cfg.bonus ?? 5000, block.x, block.y - 120, { color: '#FFE082', size: 32 });
      }
    },
    qa() {
      return { total: this.total, got: this.got };
    },
    destroy() {
      this.blocksList = [];
    },
  },
};

// =========================================================================== Ganchos de QA (window.__MB.w10)
// __MB.w10.mech('w10Wax') → qa() de cada instancia · enemies() → [{type, x, y, hp, qa}] · heat(x, y, r, potencia)
// · ignar() → estado del jefe · ignarPhase(n) → lo deja a las puertas de la fase n (1…) · rock(x) → roca volcánica
EventBus.on('qa:ready', (MB) => {
  const gs = () => {
    const s = MB.game.scene.getScene('Game');
    return s && s.sys.isActive() ? s : null;
  };
  MB.w10 = {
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
    stats() {
      const s = gs();
      return s && s.__w10 ? JSON.parse(JSON.stringify(s.__w10.stats)) : { scorched: 0, heats: 0, bySrc: {} };
    },
    heat(x, y, r = 120, power = 1) {
      const s = gs();
      if (s) heatAt(s, x, y, r, power, 'qa');
      return !!s;
    },
    rock(x) {
      const s = gs();
      if (s) dropVolcRock(s, x, {});
      return !!s;
    },
    ignar() {
      const s = gs();
      const b = s && s.boss;
      return b && b.debugState ? { hp: Math.round(b.hp), maxHp: b.maxHp, phase: b.phase, dead: b.dead, ...b.debugState() } : null;
    },
    /** Deja a Ignar justo antes de la fase n (1 = segunda fase…): el siguiente acierto la cruza */
    ignarPhase(n) {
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

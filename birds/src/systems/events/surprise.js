// EVENTOS sorpresa (dueño: agente "events"). Formato en systems/events/weather.js.
//   reinforcements   refuerzos enemigos del cielo + pájaro extra de compensación          (mundo 4+)
//   giant            irrumpe un gigante (ogro dormilón del registro de encuentros; si no
//                    existe, el gigante 2.0) + pájaros extra                               (mundo 6+)
//   movingStructure  una estructura entera echa a rodar de un lado a otro hasta que le das (mundo 3+)
//   surpriseChest    aparece un cofre: tócalo con un pájaro y suelta monedas              (mundo 1+)
//   portal           portal azul → portal naranja encima de los gremlins                   (mundo 5+)
//   trap             trampa oculta: guante con muelle que lanza al pájaro contra el enemigo (mundo 3+)
// Reglas: todo se avisa, nada hace perder y lo que añade dificultad regala pájaros.

import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import AudioManager from '../../core/AudioManager.js';
import { DEPTHS, GROUND_Y, PHYS, FONTS } from '../../config/constants.js';
import { ENEMIES } from '../../data/enemies.js';
import { ENCOUNTERS } from '../../data/encounters.js';
import { segDist, BirdTouch } from '../util.js';

const M = () => Phaser.Physics.Matter.Matter;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Rótulo pequeño de mundo (ENTRADA / SALIDA…) */
function tag(scene, x, y, text, color = '#FFFFFF', stroke = '#1A237E') {
  return scene.add.text(x, y, text, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '26px', color, stroke, strokeThickness: 6 }).setOrigin(0.5).setDepth(DEPTHS.fx + 3);
}

/** y de lo más alto que hay alrededor de x (bloques y enemigos) */
function topAt(api, x, half = 130) {
  let top = GROUND_Y;
  for (const b of api.blocks()) if (Math.abs(b.x - x) < half + b.w / 2 && b.body) top = Math.min(top, b.body.bounds.min.y);
  for (const e of api.enemies()) if (Math.abs(e.x - x) < half) top = Math.min(top, e.y - (e.radius || 30));
  return top;
}

/**
 * Busca una estructura que pueda rodar: grupo de bloques sueltos (ni fijos, ni móviles, ni colgados)
 * apoyado en el suelo, con sitio libre a un lado. Devuelve {blocks, x0, x1, dir, range} o null.
 */
function findMovable(inst) {
  const sc = inst.scene;
  const api = inst.api;
  const blocks = api.blocks().filter((b) => b.body && !b.body.isSensor);
  const tied = new Set();
  for (const c of sc.matter.world.localWorld.constraints || []) {
    if (c.bodyA) tied.add(c.bodyA);
    if (c.bodyB) tied.add(c.bodyB);
  }
  const fixed = (b) => b.body.isStatic || !!b.mover || tied.has(b.body);
  const items = blocks.map((b) => ({ b, x0: b.body.bounds.min.x, x1: b.body.bounds.max.x, bottom: b.body.bounds.max.y })).sort((p, q) => p.x0 - q.x0);
  let clusters = [];
  if (inst.cfg.tag) {
    const mine = items.filter((it) => it.b.tag === inst.cfg.tag || it.b.id === inst.cfg.tag);
    if (mine.length) clusters = [{ items: mine, x0: Math.min(...mine.map((i) => i.x0)), x1: Math.max(...mine.map((i) => i.x1)), tagged: true }];
  } else {
    let cur = null;
    for (const it of items) {
      if (cur && it.x0 <= cur.x1 + 26) {
        cur.items.push(it);
        cur.x1 = Math.max(cur.x1, it.x1);
      } else {
        cur = { items: [it], x0: it.x0, x1: it.x1 };
        clusters.push(cur);
      }
    }
  }
  const enemies = api.enemies();
  let best = null;
  for (const c of clusters) {
    if (c.items.some((i) => fixed(i.b))) continue;
    if (c.items.length < 2 || c.x1 - c.x0 > 660 || c.x0 < 860) continue;
    if (Math.max(...c.items.map((i) => i.bottom)) < GROUND_Y - 16) continue; // no está apoyada en el suelo
    const set = new Set(c.items.map((i) => i.b));
    let left = c.x0 - 840;
    let right = 2350 - c.x1;
    for (const it of items) {
      if (set.has(it.b)) continue;
      if (it.x1 <= c.x0 + 4) left = Math.min(left, c.x0 - it.x1);
      else if (it.x0 >= c.x1 - 4) right = Math.min(right, it.x0 - c.x1);
      else left = right = 0; // algo ajeno metido en medio
    }
    const inside = [];
    for (const e of enemies) {
      const r = e.radius || 30;
      if (e.x > c.x0 - 12 && e.x < c.x1 + 12) inside.push(e);
      else if (e.x <= c.x0) left = Math.min(left, c.x0 - (e.x + r));
      else right = Math.min(right, e.x - r - c.x1);
    }
    if (inside.some((e) => e.kind === 'boss')) continue;
    const room = Math.max(left, right) - 26;
    if (room < 70) continue;
    const score = inside.length * 2 + c.items.length * 0.1 + inst.rng() * 0.5;
    if (!best || score > best.score) best = { blocks: c.items.map((i) => i.b), x0: c.x0, x1: c.x1, dir: right >= left ? 1 : -1, range: Math.min(room, inst.cfg.range ?? 170), score, enemies: inside };
  }
  return best;
}

export default {
  /**
   * REFUERZOS: llegan `count` gremlins caídos del cielo a huecos libres del suelo. Para compensar
   * (nada castiga), el jugador recibe un pájaro extra. cfg: {count: 2, enemy: 'basic', bird: 'red'}  (cfg.type es el tipo de EVENTO)
   */
  reinforcements: {
    label: 'Refuerzos',
    minWorld: 4,
    lockMs: 1200,
    canRun() {
      return this.spots().length > 0;
    },
    fallback: 'supplyDrop',
    telegraph(cfg) {
      return {
        text: '¡Llegan refuerzos!\nToma un pájaro extra',
        ms: 1600,
        color: '#FFCDD2',
        stroke: '#B71C1C',
        accent: 0xff5a5f,
        warn: (inst) => inst.spots().forEach((s) => inst.api.warnRing(s.x, s.y, 46, { ms: 1600 })),
      };
    },
    focusX() {
      const s = this.spots();
      return s.length ? s.reduce((a, p) => a + p.x, 0) / s.length : null;
    },
    spots() {
      if (!this._spots) {
        this._spots = [];
        const n = Math.max(1, Math.min(3, this.cfg.count ?? 2));
        for (let i = 0; i < n; i++) {
          const s = this.api.findGroundSpot(34, { minX: 1150, maxX: 2200, rng: this.rng, avoid: this._spots });
          if (s) this._spots.push({ x: s.x, y: GROUND_Y - 31 });
        }
      }
      return this._spots;
    },
    start(scene, cfg) {
      for (const s of this.spots()) this.api.spawnEnemy({ type: cfg.enemy && ENEMIES[cfg.enemy] ? cfg.enemy : 'basic', x: s.x, y: s.y }, { anim: 'sky' });
      if (this.spots().length) this.api.addBirds([cfg.bird || 'red'], { toast: '¡Pájaro extra para los refuerzos!' });
      this.finish();
    },
  },

  /**
   * GIGANTE SORPRESA (mundo 6+): un gigante cae del cielo en mitad de la partida. Si el registro de
   * encuentros tiene el 'ogre' (ogro dormilón), se lanza COMO ENCUENTRO (opcional: si es el último
   * que queda se va y se gana igual, y da recompensa). Si no, aparece el enemigo 'ogre' o, en su
   * defecto, el 'giant' de la 2.0 como enemigo normal. Siempre regala pájaros extra.
   * cfg: {x, encounter: true, enemy (tipo de enemigo concreto), birds: ['red']}
   */
  giant: {
    label: 'Gigante sorpresa',
    minWorld: 6,
    lockMs: 1700,
    enemyType() {
      if (this.cfg.enemy && ENEMIES[this.cfg.enemy]) return this.cfg.enemy;
      return ENEMIES.ogre ? 'ogre' : 'giant';
    },
    spot() {
      if (!this._spot) {
        const r = (ENEMIES[this.enemyType()] || {}).radius || 58;
        const s = this.cfg.x != null ? { x: this.cfg.x } : this.api.findGroundSpot(r + 6, { minX: 1000, maxX: 2150, rng: this.rng }) || this.api.findGroundSpot(r, { minX: 820, maxX: 2300, rng: this.rng, margin: 0 });
        this._spot = s ? { x: s.x, y: GROUND_Y - r - 1, r } : null;
      }
      return this._spot;
    },
    canRun() {
      return !!this.spot();
    },
    fallback: 'reinforcements',
    telegraph(cfg) {
      return {
        text: '¡Un gigante!\nCae del cielo… ¡toma pájaros extra!',
        ms: 1900,
        color: '#FFE0B2',
        stroke: '#4E342E',
        accent: 0xff8a00,
        warn: (inst) => {
          const s = inst.spot();
          inst.api.warnRing(s.x, s.y, s.r + 30, { ms: 1900, color: 0xff8a00 });
          inst.api.warnArrow(s.x, s.y - 460, s.x, s.y - s.r - 24, { ms: 1900, color: 0xff8a00 });
          inst.scene.cameras.main.shake(1900, 0.002);
          AudioManager.play('v3_rumble', { intensity: 0.5 });
        },
      };
    },
    focusX() {
      const s = this.spot();
      return s ? s.x : null;
    },
    start(scene, cfg) {
      const s = this.spot();
      const enc = scene.systems.get('EncountersSystem');
      let entry = null;
      // coordinación con los encuentros: el ogro del registro entra con SUS reglas (opcional, recompensa)
      if (cfg.encounter !== false && !cfg.enemy && enc && typeof enc.force === 'function' && ENCOUNTERS && ENCOUNTERS.ogre && ENEMIES.ogre) {
        try {
          entry = enc.force('ogre', { telegraph: false, pos: { x: s.x } });
        } catch (e) {
          console.error('[Events] el encuentro del ogro falló; se usa el gigante normal', e);
          entry = null;
        }
      }
      this.viaEncounter = !!entry;
      if (!entry) this.api.spawnEnemy({ type: this.enemyType(), x: s.x, y: s.y }, { anim: 'sky', onCreated: (e) => (this.enemy = e) });
      this.api.after(430, () => {
        this.api.shake(380, 0.012);
        AudioManager.play('v3_thud');
        for (let i = -2; i <= 2; i++) this.api.burst('dust', s.x + i * 34, GROUND_Y - 6, 3);
      });
      // compensación: opcional → 1 pájaro; enemigo obligatorio → 2
      const birds = Array.isArray(cfg.birds) ? cfg.birds : entry ? ['red'] : ['red', 'red'];
      if (birds.length) this.api.addBirds(birds, { toast: birds.length > 1 ? '¡Pájaros extra para el gigante!' : '¡Pájaro extra para el gigante!' });
      this.finish();
    },
  },

  /**
   * ESTRUCTURA EN MARCHA (mundo 3+): una fortaleza entera (bloques y los gremlins que hay dentro)
   * echa a rodar despacio de un lado a otro sobre un carro. Sigue siendo igual de frágil: en cuanto
   * la golpeas se para (y da puntos). Tras `turns` turnos se detiene sola.
   * cfg: {tag (estructura concreta), range: 170, period: 5200, turns: 3}
   */
  movingStructure: {
    label: 'Fortaleza rodante',
    minWorld: 3,
    turns: 3,
    lockMs: 1500,
    target() {
      if (this._target === undefined) this._target = findMovable(this);
      return this._target;
    },
    canRun() {
      return !!this.target();
    },
    fallback: 'surpriseChest',
    telegraph(cfg) {
      return {
        text: '¡La fortaleza se mueve!\nApunta con calma: va y viene despacio',
        ms: 1900,
        color: '#FFF9C4',
        stroke: '#5D4037',
        accent: 0xffc93c,
        warn: (inst) => {
          const t = inst.target();
          const cx = (t.x0 + t.x1) / 2;
          const y = GROUND_Y - 40;
          inst.api.warnArrow(cx, y, cx + t.dir * (t.range + (t.x1 - t.x0) / 2), y, { ms: 1900, color: 0xffc93c });
          inst.api.warnRing(cx, GROUND_Y - 120, Math.min(150, (t.x1 - t.x0) / 2 + 40), { ms: 1900, color: 0xffc93c });
        },
      };
    },
    focusX() {
      const t = this.target();
      return t ? (t.x0 + t.x1) / 2 + (t.dir * t.range) / 2 : null;
    },
    start(scene, cfg) {
      const t = this.target();
      this.members = t.blocks.map((b) => ({ b, x: b.x, y: b.y }));
      this.riders = t.enemies.slice();
      this.dir = t.dir;
      this.range = t.range;
      this.period = cfg.period ?? 5200;
      this.t = 0;
      this.off = 0;
      this.steps = 0;
      this.moving = true;
      this.cx = (t.x0 + t.x1) / 2;
      // carro con ruedas bajo la estructura (solo dibujo)
      const key = PlaceholderFactory.ensure(scene, 'fx_rollcart');
      const cart = scene.add.image(this.cx, GROUND_Y - 9, key).setDepth(DEPTHS.blocks + 0.6);
      cart.setDisplaySize(t.x1 - t.x0 + 44, 36);
      cart.setAlpha(0);
      scene.tweens.add({ targets: cart, alpha: 1, duration: 300 });
      this.cart = cart;
      this.handler = () => this.step();
      scene.matter.world.on('beforeupdate', this.handler);
      AudioManager.play('v3_cart');
      this.api.hint('¡La fortaleza rueda de un lado a otro! Dale y se parará.', { color: 0xc98a00 });
    },
    /** Un paso de física: toda la estructura se desplaza lo mismo (sigue siendo física normal) */
    step() {
      if (!this.moving) return;
      const Body = M().Body;
      this.t += PHYS.fixedDelta;
      const off = (this.dir * this.range * (1 - Math.cos((this.t / this.period) * Math.PI * 2))) / 2;
      const d = off - this.off;
      this.off = off;
      const v = { x: d, y: 0 };
      for (const m of this.members) if (!m.b.dead && m.b.body) Body.translate(m.b.body, v);
      for (const e of this.riders) if (!e.dead && e.body && !e.motion) Body.translate(e.body, v);
      // ¿la han golpeado? (un bloque roto o fuera de su sitio) → se para
      if (++this.steps % 6 === 0) {
        for (const m of this.members) {
          if (m.b.dead || Math.abs(m.b.x - (m.x + off)) > 34 || Math.abs(m.b.y - m.y) > 34) {
            this.halt(true);
            break;
          }
        }
      }
    },
    update(time) {
      if (this.cart && this.cart.scene) this.cart.x = this.cx + this.off;
      if (this.moving && time > (this.nextDust || 0)) {
        this.nextDust = time + 420;
        this.api.burst('dust', this.cx + this.off - this.dir * (this.cart ? this.cart.displayWidth / 2 : 100), GROUND_Y - 6, 2);
      }
    },
    halt(byPlayer) {
      if (!this.moving) return;
      this.moving = false;
      if (byPlayer && !this.closing) {
        this.api.addScore(500, this.cx + this.off, GROUND_Y - 260, { color: '#FFF59D', size: 40 });
        this.api.toast('¡Has parado la fortaleza!', { color: 0xc98a00, duration: 1300 });
        AudioManager.play('v3_cart_stop');
      }
      this.api.after(200, () => this.finish());
    },
    end() {
      const scene = this.scene;
      this.moving = false;
      if (this.handler && scene.matter && scene.matter.world) scene.matter.world.off('beforeupdate', this.handler);
      this.handler = null;
      const cart = this.cart;
      this.cart = null;
      if (cart && cart.scene) {
        if (!this.closing && scene.sys.isActive()) scene.tweens.add({ targets: cart, alpha: 0, duration: 500, onComplete: () => cart.destroy() });
        else cart.destroy();
      }
      this.members = [];
      this.riders = [];
    },
  },

  /**
   * COFRE SORPRESA (mundo 1+): aparece un cofre en un hueco del escenario. Si un pájaro lo toca se
   * abre y suelta monedas (dorado: más monedas). No es un cuerpo físico y no es obligatorio.
   * cfg: {x, gold: bool, coins}
   */
  surpriseChest: {
    label: 'Cofre sorpresa',
    minWorld: 1,
    lockMs: 900,
    spotX() {
      if (this._x == null) {
        const s = this.cfg.x != null ? { x: this.cfg.x } : this.api.findGroundSpot(52, { minX: 880, maxX: 2150, rng: this.rng });
        this._x = s ? s.x : 900;
      }
      return this._x;
    },
    isGold() {
      if (this._gold == null) this._gold = this.cfg.gold != null ? !!this.cfg.gold : (this.scene.worldId || 1) >= 3 && this.rng() < 0.3;
      return this._gold;
    },
    telegraph(cfg) {
      return {
        text: '¡Cofre sorpresa!\nTócalo con un pájaro y será tuyo',
        ms: 1500,
        color: '#FFF59D',
        stroke: '#6D4C41',
        accent: 0xffc93c,
        warn: (inst) => inst.api.warnRing(inst.spotX(), GROUND_Y - 50, 72, { ms: 1500, color: 0xffc93c }),
      };
    },
    focusX() {
      return this.spotX();
    },
    start(scene, cfg) {
      const x = this.spotX();
      const key = PlaceholderFactory.ensure(scene, this.isGold() ? 'obj_chest_gold' : 'obj_chest_wood');
      PlaceholderFactory.ensure(scene, 'obj_chest_open');
      const img = scene.add.image(x, GROUND_Y + 4, key).setOrigin(0.5, 1).setDepth(DEPTHS.enemies + 1.2);
      const k = 104 / img.height;
      img.setScale(0.01);
      this.k = k;
      this.img = img;
      this.x = x;
      this.y = GROUND_Y - 48;
      this.touch = new BirdTouch();
      this.taken = false;
      scene.tweens.add({ targets: img, scale: k, duration: 420, ease: 'Back.easeOut' });
      this.shine = scene.tweens.add({ targets: img, scaleY: k * 1.06, duration: 620, yoyo: true, repeat: -1, delay: 500, ease: 'Sine.easeInOut' });
      this.api.burst('star', x, this.y, 12);
      AudioManager.play('v3_sparkle');
      this.nextSpark = 0;
      this.api.hint('¡Un cofre sorpresa! Tócalo con un pájaro para abrirlo.', { color: 0xc98a00 });
    },
    update(time) {
      if (!this.taken && this.img && time > this.nextSpark) {
        this.nextSpark = time + 900;
        this.api.burst('star', this.x + (Math.random() - 0.5) * 70, this.y - 30 - Math.random() * 40, 1);
      }
    },
    onBirdUpdate(bird) {
      if (this.taken || !this.img) return;
      this.touch.step(bird, (x0, y0, x1, y1) => {
        if (!this.taken && segDist(this.x, this.y, x0, y0, x1, y1) <= 54 + (bird.radius || 26)) this.open();
      });
    },
    onBirdFinished(bird) {
      if (this.touch) this.touch.forget(bird);
    },
    open() {
      if (this.taken) return;
      this.taken = true;
      const scene = this.scene;
      const img = this.img;
      const coins = this.cfg.coins ?? (this.isGold() ? 60 : 30);
      if (this.shine) this.shine.stop();
      scene.tweens.killTweensOf(img);
      img.setTexture('obj_chest_open');
      const k = 118 / img.height;
      img.setScale(k * 0.8, k * 1.25);
      this.pop = scene.tweens.add({ targets: img, scaleX: k, scaleY: k, duration: 380, ease: 'Back.easeOut' });
      AudioManager.play('v3_chest_open');
      this.api.burst('star', this.x, this.y - 30, 16);
      this.api.addLevelCoins(coins, this.x, this.y - 110);
      this.api.addScore(this.isGold() ? 1500 : 800, this.x, this.y - 170, { color: '#FFF59D', size: 36 });
      // monedas que saltan del cofre
      this.coinFx = [];
      if (scene.textures.exists('icon_coin')) {
        for (let i = 0; i < 7; i++) {
          const c = scene.add.image(this.x, this.y - 30, 'icon_coin').setDepth(DEPTHS.fx + 2);
          c.setScale(34 / Math.max(c.width, c.height));
          this.coinFx.push(c);
          scene.tweens.add({ targets: c, x: this.x + (i - 3) * 30, y: { value: this.y - 150 - Math.random() * 70, ease: 'Quad.easeOut' }, alpha: { value: 0, delay: 420, duration: 300 }, duration: 620, delay: i * 35, onComplete: () => c.destroy() });
        }
      }
      // el cofre abierto se queda un momento y se desvanece
      this.fade = scene.time.delayedCall(1600, () => {
        if (img.scene) scene.tweens.add({ targets: img, alpha: 0, duration: 400, onComplete: () => this.finish() });
        else this.finish();
      });
    },
    end() {
      if (this.shine) this.shine.stop();
      if (this.pop) this.pop.stop();
      if (this.fade) this.fade.remove(false);
      for (const c of this.coinFx || []) if (c.scene) c.destroy();
      this.coinFx = [];
      if (this.img && this.img.scene) {
        this.scene.tweens.killTweensOf(this.img);
        this.img.destroy();
      }
      this.img = null;
    },
  },

  /**
   * PORTAL (mundo 5+): se abren dos portales. El pájaro que entra por el AZUL (cerca del tirachinas)
   * sale por el NARANJA, encima de los gremlins, lanzado hacia ellos. Es un atajo: nunca estorba.
   * cfg: {in: {x, y}, out: {x, y}, turns: 2}
   */
  portal: {
    label: 'Portal mágico',
    minWorld: 5,
    turns: 2,
    lockMs: 1300,
    canRun() {
      return this.api.enemies().length > 0;
    },
    fallback: 'supplyDrop',
    points() {
      if (this._pts) return this._pts;
      const api = this.api;
      const enemies = api.enemies();
      const normal = enemies.filter((e) => e.kind !== 'boss');
      const list = normal.length ? normal : enemies;
      // objetivo: el gremlin más alejado (el más difícil de alcanzar)
      const target = list.reduce((a, e) => (!a || e.x > a.x ? e : a), null);
      let minX = 2400;
      for (const b of api.blocks()) if (b.body) minX = Math.min(minX, b.body.bounds.min.x);
      for (const e of enemies) minX = Math.min(minX, e.x - (e.radius || 30));
      const pin = this.cfg.in || { x: clamp(minX - 230, 640, 960), y: 400 + this.rng() * 90 };
      let pout = this.cfg.out;
      if (!pout) {
        const tx = target ? target.x : 1700;
        pout = { x: clamp(tx - 30, 900, 2300), y: clamp(topAt(api, tx) - 200, 130, 520) };
      }
      this._pts = { in: pin, out: pout, target };
      return this._pts;
    },
    telegraph(cfg) {
      return {
        text: '¡Portal mágico!\nEntra por el azul y sal por el naranja',
        ms: 1900,
        color: '#E1F5FE',
        stroke: '#4A148C',
        accent: 0x7c4dff,
        warn: (inst) => {
          const p = inst.points();
          inst.api.warnRing(p.in.x, p.in.y, 84, { ms: 1900, color: 0x42a5f5 });
          inst.api.warnRing(p.out.x, p.out.y, 84, { ms: 1900, color: 0xffa726 });
        },
      };
    },
    focusX() {
      const p = this.points();
      return (p.in.x + p.out.x) / 2;
    },
    start(scene, cfg) {
      const p = this.points();
      this.used = new Set();
      this.touch = new BirdTouch();
      this.views = [];
      this.tweens = [];
      const mk = (key, pt, label, color, stroke) => {
        const img = scene.add.image(pt.x, pt.y, PlaceholderFactory.ensure(scene, key)).setDepth(DEPTHS.enemies + 1.4);
        const k = 210 / img.height;
        img.setScale(0.01);
        scene.tweens.add({ targets: img, scaleX: k, scaleY: k, duration: 450, ease: 'Back.easeOut' });
        this.tweens.push(scene.tweens.add({ targets: img, scaleX: k * 0.9, duration: 700, yoyo: true, repeat: -1, delay: 480, ease: 'Sine.easeInOut' }));
        const t = tag(scene, pt.x, pt.y + 128, label, color, stroke);
        this.views.push(img, t);
        return img;
      };
      this.pin = mk('fx_portal_blue', p.in, 'ENTRADA', '#E3F2FD', '#0D47A1');
      this.pout = mk('fx_portal_orange', p.out, 'SALIDA', '#FFF3E0', '#E65100');
      this.api.burst('star', p.in.x, p.in.y, 10, 0x90caf9);
      this.api.burst('star', p.out.x, p.out.y, 10, 0xffcc80);
      AudioManager.play('v3_portal');
      this.nextSpark = 0;
      this.api.hint('Apunta al portal AZUL: ¡saldrás por el NARANJA, encima de los gremlins!', { color: 0x7c4dff });
    },
    update(time) {
      if (time > this.nextSpark && this._pts) {
        this.nextSpark = time + 700;
        const p = this._pts;
        this.api.burst('star', p.in.x + (Math.random() - 0.5) * 60, p.in.y + (Math.random() - 0.5) * 140, 1, 0x90caf9);
        this.api.burst('star', p.out.x + (Math.random() - 0.5) * 60, p.out.y + (Math.random() - 0.5) * 140, 1, 0xffcc80);
      }
    },
    onBirdUpdate(bird) {
      if (!this.used || this.used.has(bird) || !bird.body) return;
      const p = this._pts;
      this.touch.step(bird, (x0, y0, x1, y1) => {
        if (!this.used.has(bird) && segDist(p.in.x, p.in.y, x0, y0, x1, y1) <= 66 + (bird.radius || 26)) this.teleport(bird);
      });
    },
    onBirdFinished(bird) {
      if (this.touch) this.touch.forget(bird);
    },
    teleport(bird) {
      const p = this._pts;
      const Body = M().Body;
      this.used.add(bird);
      const v = bird.body.velocity;
      const speed = clamp(Math.hypot(v.x, v.y), 13, 22);
      // sale apuntando al gremlin objetivo (o hacia abajo si ya no está)
      const live = this.api.enemies();
      const tg = p.target && !p.target.dead ? p.target : live.reduce((a, e) => (!a || Math.hypot(e.x - p.out.x, e.y - p.out.y) < Math.hypot(a.x - p.out.x, a.y - p.out.y) ? e : a), null);
      let dx = 0.25;
      let dy = 1;
      if (tg) {
        dx = tg.x - p.out.x;
        dy = Math.max(40, tg.y - p.out.y);
      }
      const L = Math.hypot(dx, dy) || 1;
      this.api.burst('star', p.in.x, p.in.y, 14, 0x90caf9);
      Body.setPosition(bird.body, { x: p.out.x, y: p.out.y });
      Body.setVelocity(bird.body, { x: (dx / L) * speed, y: (dy / L) * speed });
      this.touch.forget(bird);
      this.api.burst('star', p.out.x, p.out.y, 14, 0xffcc80);
      this.api.floatText(p.out.x, p.out.y - 120, '¡Zas!', { color: '#FFE0B2', size: 40 });
      AudioManager.play('v3_portal', { intensity: 1 });
      for (const img of [this.pin, this.pout]) if (img && img.scene) this.scene.tweens.add({ targets: img, angle: { from: -8, to: 8 }, duration: 90, yoyo: true, repeat: 2, onComplete: () => img.scene && img.setAngle(0) });
    },
    end() {
      const scene = this.scene;
      for (const t of this.tweens || []) t.stop();
      this.tweens = [];
      for (const v of this.views || []) {
        if (!v.scene) continue;
        scene.tweens.killTweensOf(v);
        if (!this.closing && scene.sys.isActive()) scene.tweens.add({ targets: v, scaleX: 0.01, scaleY: 0.01, alpha: 0, duration: 350, onComplete: () => v.destroy() });
        else v.destroy();
      }
      this.views = [];
      this.pin = this.pout = null;
      this.used = null;
    },
  },

  /**
   * TRAMPA OCULTA (mundo 3+): del suelo sale la trampa que escondían los gremlins, un guante con
   * muelle… ¡pero les sale el tiro por la culata! El pájaro que lo toca sale DISPARADO hacia el
   * gremlin más cercano. Se usa una vez; si nadie la toca en `turns` turnos, se esconde.
   * cfg: {x, turns: 3}
   */
  trap: {
    label: 'Trampa oculta',
    minWorld: 3,
    turns: 3,
    lockMs: 1000,
    spotX() {
      if (this._x != null) return this._x;
      const api = this.api;
      let x = this.cfg.x;
      if (x == null) {
        let minX = 2400;
        for (const b of api.blocks()) if (b.body) minX = Math.min(minX, b.body.bounds.min.x);
        for (const e of api.enemies()) minX = Math.min(minX, e.x - (e.radius || 30));
        x = clamp(minX - 170, 720, 1500);
        const s = api.findGroundSpot(60, { minX: Math.max(700, x - 120), maxX: x, step: 30, rng: this.rng });
        if (s) x = s.x;
      }
      this._x = x;
      return x;
    },
    telegraph(cfg) {
      return {
        text: '¡Trampa oculta!\nUn guante con muelle: ¡tócalo y sales disparado!',
        ms: 1800,
        color: '#FFCDD2',
        stroke: '#B71C1C',
        accent: 0xff5a5f,
        warn: (inst) => {
          const x = inst.spotX();
          inst.api.warnRing(x, GROUND_Y - 80, 84, { ms: 1800 });
          for (let i = 0; i < 4; i++) inst.api.after(i * 400, () => inst.api.burst('dust', x + (Math.random() - 0.5) * 60, GROUND_Y - 6, 3));
        },
      };
    },
    focusX() {
      return this.spotX() + 200;
    },
    start(scene, cfg) {
      const x = this.spotX();
      const img = scene.add.image(x, GROUND_Y + 6, PlaceholderFactory.ensure(scene, 'trap_glove')).setOrigin(0.5, 1).setDepth(DEPTHS.enemies + 1.2);
      const k = 170 / img.height;
      this.k = k;
      img.setScale(k, 0.01);
      this.img = img;
      this.x = x;
      this.y = GROUND_Y - 105;
      this.armed = true;
      this.touch = new BirdTouch();
      scene.tweens.add({ targets: img, scaleY: k, duration: 380, ease: 'Back.easeOut' });
      this.bob = scene.tweens.add({ targets: img, scaleY: k * 1.07, duration: 420, yoyo: true, repeat: -1, delay: 420, ease: 'Sine.easeInOut' });
      this.api.burst('dust', x, GROUND_Y - 8, 10);
      AudioManager.play('v3_boing', { intensity: 0.6 });
      this.api.hint('¡Una trampa de guante! Si la tocas, te lanza contra los gremlins.', { color: 0xe53935 });
    },
    onBirdUpdate(bird) {
      if (!this.armed || !bird.body) return;
      this.touch.step(bird, (x0, y0, x1, y1) => {
        if (this.armed && segDist(this.x, this.y, x0, y0, x1, y1) <= 74 + (bird.radius || 26)) this.punch(bird);
      });
    },
    onBirdFinished(bird) {
      if (this.touch) this.touch.forget(bird);
    },
    punch(bird) {
      this.armed = false;
      const scene = this.scene;
      const Body = M().Body;
      // objetivo: el gremlin más cercano por delante (o el bloque más cercano)
      const cand = this.api.enemies().filter((e) => e.x > this.x + 60);
      const pool = cand.length ? cand : this.api.blocks().filter((b) => b.x > this.x + 60);
      const tg = pool.reduce((a, e) => (!a || Math.abs(e.x - this.x) < Math.abs(a.x - this.x) ? e : a), null);
      const from = { x: bird.x, y: Math.min(bird.y, GROUND_Y - 110) };
      const grav = this.api.getGravity();
      const g = (grav.y ?? PHYS.gravityY) * 0.001 * PHYS.fixedDelta * PHYS.fixedDelta * ((bird.gravityScale && bird.gravityScale.y) || 1);
      const dx = tg ? tg.x - from.x : 500;
      const dy = tg ? tg.y - from.y : 0;
      const T = clamp(Math.abs(dx) / 14, 36, 85); // pasos de vuelo
      let vx = (dx / T) * 1.03;
      let vy = (dy - 0.5 * g * T * T) / T;
      const sp = Math.hypot(vx, vy);
      if (sp > 25) {
        vx *= 25 / sp;
        vy *= 25 / sp;
      }
      Body.setPosition(bird.body, from);
      Body.setVelocity(bird.body, { x: vx, y: vy });
      this.touch.forget(bird);
      AudioManager.play('v3_boing');
      this.api.shake(140, 0.006);
      this.api.burst('star', this.x, this.y - 30, 12);
      this.api.floatText(this.x, this.y - 150, '¡BOING!', { color: '#FFCDD2', size: 46 });
      this.api.addScore(300, this.x, this.y - 210, { color: '#FFF59D', size: 32 });
      const img = this.img;
      if (this.bob) this.bob.stop();
      scene.tweens.killTweensOf(img);
      scene.tweens.add({ targets: img, scaleY: this.k * 1.45, duration: 90, yoyo: true, ease: 'Quad.easeOut', onComplete: () => img.scene && img.setScale(this.k) });
      this.done = scene.time.delayedCall(1300, () => this.finish());
    },
    end() {
      const scene = this.scene;
      if (this.bob) this.bob.stop();
      if (this.done) this.done.remove(false);
      const img = this.img;
      this.img = null;
      this.armed = false;
      if (img && img.scene) {
        scene.tweens.killTweensOf(img);
        if (!this.closing && scene.sys.isActive()) scene.tweens.add({ targets: img, scaleY: 0.01, alpha: 0.4, duration: 300, ease: 'Back.easeIn', onComplete: () => img.destroy() });
        else img.destroy();
      }
    },
  },
};

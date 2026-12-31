// Mecánicas de nivel del MUNDO 9 «El Abismo de los Titanes» (4.0). Dueño: agente `world9`.
// Formato: systems/MechanicsSystem.js (type → { create(scene, cfg, level), update(time, dt), destroy(), ...ganchos del bus }).
// Uso en un nivel: mechanics: [{ type: 'w9Boulders', ...cfg }]. Ayudas de nivel: data/levels/world9.js (boulders, slab,
// boom, lift, stal…). Cada mecánica da su pista (api.hint) la primera vez y avisa SIEMPRE antes de actuar.
//
//   w9Boulders      ROCAS GIGANTES QUE CAEN del techo: mientras apuntas, una SOMBRA marca dónde caerá la siguiente;
//                   cae al terminar el disparo (bp_boulder) y se queda como obstáculo.
//                   cfg {xs:[x…], every=2, startTurn=1, size=78, hp=150, max=4, hint}
//   w9Slabs         SUELOS QUE SE DESPLOMAN: losas agrietadas (obj_crackslab) sobre un foso sin fondo. Aguantan un
//                   golpe (se agrietan más); al segundo —o con uno fuerte— tiemblan y caen con todo lo de encima.
//                   cfg {tag='w9_slab', hp=46, warnMs=520, hint}
//   w9BoomCrystals  CRISTALES EXPLOSIVOS (obj_boomcrystal): al romperse estallan y ENCIENDEN a los cristales cercanos
//                   (reacción en cadena escalonada, con bonificación). cfg {tag='w9_boom', radius=150, damage=95,
//                   force=26, chainRadius=240, chainMs=320, hint}
//   w9Lifts         PLATAFORMAS DE MINA con cadenas (obj_mineplat): tras cada disparo van a su parada siguiente
//                   llevándose lo que tengan encima; una silueta enseña adónde irán.
//                   cfg {lifts:[{tag, stops:[{dx, dy}…]}], every=1, ms=1200, hint}
//   w9Stalactites   ESTALACTITAS (obj_stalactite) colgadas del techo de la caverna: un pájaro, una roca o una explosión
//                   las hace temblar y caer de punta sobre lo que haya debajo (galerías subterráneas incluidas).
//                   cfg {tag='w9_stal', warnMs=340, hint}
//
// Las galerías BAJO el nivel del suelo y los abismos usan el motor de terreno 3.0 (mecánica `pit`, con abyss: true
// para los abismos): así el validador de niveles conoce sus apoyos.

import { DEPTHS, GROUND_Y, GAME_W } from '../../config/constants.js';
import AudioManager from '../../core/AudioManager.js';
import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import { releaseBlocks, moveStatic } from './v3util.js';
import EventBus from '../../core/EventBus.js';

const M = () => Phaser.Physics.Matter.Matter;
const sfx = (name, opts) => AudioManager.play(name, opts);
const alive = (o) => o && o.scene;
const kill = (o) => {
  if (alive(o)) o.destroy();
};
const closing = (scene) => !scene.sys || !scene.sys.isActive() || (scene.systems && scene.systems.destroyed);
/**
 * Las rocas gigantes aguantan su propia caída: no se dañan mientras caen y ruedan (1,8 s de simulación) ni, después,
 * por rozar el suelo o algo fijo. Los pájaros, las explosiones y lo que les caiga encima sí las rompen.
 */
export function rockGuard(scene) {
  const until = (scene.physTime || 0) + 1800;
  return (amount, source) => {
    if ((scene.physTime || 0) < until) return 0;
    const e = source && source.type === 'impact' ? source.entity : undefined;
    if (source && source.type === 'impact' && (!e || e.kind === 'ground' || (e.body && e.body.isStatic))) return 0;
    return amount;
  };
}
const surfaceY = (scene, x) => (scene.terrain ? scene.terrain.surfaceY(x) : GROUND_Y);

export default {
  // ===================================================================== ROCAS GIGANTES QUE CAEN
  w9Boulders: {
    create(scene, cfg) {
      this.xs = Array.isArray(cfg.xs) && cfg.xs.length ? cfg.xs.slice() : [1500, 1800, 2050];
      this.every = Math.max(1, cfg.every ?? 2);
      this.startTurn = cfg.startTurn ?? 1;
      this.size = cfg.size ?? 78;
      this.max = cfg.max ?? 4;
      this.k = 0; // rocas ya caídas
      this.pending = null;
      PlaceholderFactory.ensure(scene, 'fx_w9_shadow');
      PlaceholderFactory.ensure(scene, 'bp_boulder');
      this.shadow = scene.add.image(0, 0, 'fx_w9_shadow').setDepth(DEPTHS.blocks - 0.7).setVisible(false);
      this.ghost = scene.add.image(0, 0, 'bp_boulder').setDepth(DEPTHS.fx - 1).setVisible(false).setAlpha(0.85);
      this.nextDrip = 0;
      this.api.hint(cfg.hint || '¡Cuidado con las rocas gigantes! La sombra del suelo marca dónde caerá la siguiente cuando termine tu disparo');
    },
    onAimStart(bird, turn) {
      this.pending = null;
      if (this.k >= this.max || turn < this.startTurn || (turn - this.startTurn) % this.every) return this.hide();
      const x = this.xs[this.k % this.xs.length];
      this.pending = { x, y: surfaceY(this.scene, x) };
      if (alive(this.shadow)) this.shadow.setPosition(x, Math.min(this.pending.y, GROUND_Y + 40) - 4).setVisible(true).setAlpha(0);
      if (alive(this.ghost)) this.ghost.setPosition(x, 70).setDisplaySize(this.size * 0.9, this.size * 0.9).setVisible(true);
      sfx('w9_rumble', { intensity: 0.35 });
    },
    hide() {
      if (alive(this.shadow)) this.shadow.setVisible(false);
      if (alive(this.ghost)) this.ghost.setVisible(false);
    },
    update(t) {
      const p = this.pending;
      if (!p || !alive(this.shadow)) return;
      // la sombra late y del techo cae polvo: «aquí va a caer»
      const k = 0.5 + 0.5 * Math.sin(t * 0.006);
      const w = this.size * (1.25 + 0.2 * k);
      this.shadow.setDisplaySize(w, w * 0.3).setAlpha(0.45 + 0.25 * k);
      if (alive(this.ghost)) {
        this.ghost.x = p.x + Math.sin(t * 0.03) * 2.5; // la roca tiembla en el techo
        this.ghost.rotation = Math.sin(t * 0.004) * 0.12;
      }
      if (t > this.nextDrip) {
        this.nextDrip = t + 420;
        this.api.burst('dust', p.x + Phaser.Math.Between(-24, 24), 110, 2, 0x8d6e63);
      }
    },
    onTurnResolved() {
      const p = this.pending;
      if (!p) return null;
      this.pending = null;
      const { scene, api } = this;
      const warn = 650;
      api.warnRing(p.x, Math.min(p.y, GROUND_Y) - 12, this.size * 0.8, { ms: warn, color: 0xffa726 });
      sfx('w9_rumble');
      api.shake(warn * 0.8, 0.004);
      api.after(warn, () => this.drop(p.x));
      return { waitMs: warn + 1350, focusX: p.x - GAME_W / 2 };
    },
    /** Suelta la roca (también la usan Kronos y los ganchos de prueba) */
    drop(x) {
      const { scene, api, cfg } = this;
      if (closing(scene)) return;
      this.k++;
      this.hide();
      api.hazard(4500); // las rocas ayudan, pero no ganan el nivel solas
      const s = this.size;
      api.spawnBlock(
        { m: 'stone', x, y: -s, w: s, h: s, hp: cfg.hp ?? 150, texture: 'bp_boulder', tag: 'w9_boulder', angle: Phaser.Math.Between(-20, 20) },
        {
          anim: false,
          onCreated: (b) => {
            M().Body.setVelocity(b.body, { x: 0, y: 9 });
            M().Body.setAngularVelocity(b.body, Phaser.Math.FloatBetween(-0.04, 0.04));
            b.onDamage = rockGuard(scene);
          },
        },
      );
      sfx('w9_boulder');
      api.after(520, () => {
        if (closing(scene)) return;
        api.shake(260, 0.012);
        api.burst('dust', x, surfaceY(scene, x) - 10, 16, 0x8d6e63);
      });
    },
    destroy() {
      kill(this.shadow);
      kill(this.ghost);
      this.shadow = this.ghost = null;
      this.pending = null;
    },
  },

  // ===================================================================== SUELOS QUE SE DESPLOMAN
  w9Slabs: {
    create(scene, cfg) {
      this.tag = cfg.tag || 'w9_slab';
      this.maxHp = cfg.hp ?? 46;
      this.slabs = [];
      for (const b of this.api.blocksByTag(this.tag)) this.arm(b);
      this.fallen = 0;
      if (this.slabs.length) this.api.hint(cfg.hint || '¡Losas agrietadas sobre el abismo! Golpéalas (o tírales algo encima) y se desplomarán con todo lo que sostienen');
    },
    arm(b) {
      const st = { block: b, hp: this.maxHp, cracked: false, falling: false };
      this.slabs.push(st);
      b.invulnerable = false;
      // la losa no se rompe como un bloque normal: acumula golpes y, al ceder, CAE entera
      b.onDamage = (amount, source) => {
        if (st.falling || amount < 3) return 0;
        if (this.scene.destruction && this.scene.destruction.inGrace()) return 0;
        st.hp -= amount;
        if (st.hp <= 0) this.collapse(st);
        else if (!st.cracked && st.hp <= this.maxHp * 0.6) this.crack(st);
        else this.api.burst('dust', b.x, b.y - b.h / 2, 3, 0x9e9e9e);
        return 0;
      };
    },
    crack(st) {
      const b = st.block;
      st.cracked = true;
      sfx('w9_crack');
      if (alive(b.sprite)) {
        b.sprite.setTint(0xc9b8a8);
        this.scene.tweens.add({ targets: b.sprite, y: b.sprite.y + 3, duration: 50, yoyo: true, repeat: 3 });
      }
      this.api.burst('dust', b.x, b.y - b.h / 2, 8, 0x9e9e9e);
      this.api.floatText(b.x, b.y - 46, '¡Se agrieta!', { color: '#FFE0B2', size: 28 });
    },
    /** Aviso (tiembla) y caída. También la usan Kronos y los ganchos de prueba */
    collapse(st) {
      if (!st || st.falling) return false;
      const b = st.block;
      if (!b || b.dead) return false;
      st.falling = true;
      const { scene, api } = this;
      const warn = this.cfg.warnMs ?? 520;
      sfx('w9_crack');
      api.shake(warn * 0.7, 0.005);
      if (alive(b.sprite)) {
        b.sprite.setTint(0xa89888);
        scene.tweens.add({ targets: b.sprite, angle: { from: -1.5, to: 1.5 }, duration: 60, yoyo: true, repeat: Math.floor(warn / 120) });
      }
      for (let i = 0; i < 4; i++) api.burst('dust', b.x - b.w / 2 + ((i + 0.5) * b.w) / 4, b.y + b.h / 2, 4, 0x9e9e9e);
      api.after(warn, () => {
        if (closing(scene) || b.dead) return;
        this.fallen++;
        sfx('w9_collapse');
        api.shake(240, 0.01);
        api.floatText(b.x, b.y - 50, '¡Se desploma!', { color: '#FFC93C', size: 34 });
        const x = b.x;
        const y = b.y;
        const w = b.w;
        releaseBlocks(scene, [b], { vy: 3 });
        for (let i = 0; i < 5; i++) api.burst('dust', x - w / 2 + ((i + 0.5) * w) / 5, y, 5, 0x8d6e63);
        if (scene.systems) scene.systems.call('onMechanism', { id: 'w9Slabs', action: 'collapse', x, y }, { fallen: this.fallen });
      });
      return true;
    },
    /** Losa más cercana a x que siga en pie (Kronos, pruebas) */
    nearest(x) {
      return this.slabs.filter((s) => !s.falling && !s.block.dead).sort((a, b) => Math.abs(a.block.x - x) - Math.abs(b.block.x - x))[0] || null;
    },
    destroy() {
      for (const st of this.slabs || []) if (st.block) st.block.onDamage = null;
      this.slabs = [];
    },
  },

  // ===================================================================== CRISTALES EXPLOSIVOS
  w9BoomCrystals: {
    create(scene, cfg) {
      this.tag = cfg.tag || 'w9_boom';
      this.items = [];
      this.chain = 0;
      this.chainUntil = 0;
      PlaceholderFactory.ensure(scene, 'fx_flash');
      for (const b of this.api.blocksByTag(this.tag)) this.arm(b);
      if (this.items.length) this.api.hint(cfg.hint || '¡Cristales explosivos! Rompe uno y encenderá a los que tenga cerca: ¡reacción en cadena!');
    },
    arm(b) {
      const glow = this.scene.add.image(b.x, b.y, 'fx_flash').setDepth(DEPTHS.blocks - 0.3).setBlendMode('ADD').setTint(0xff9a3c).setScale(0.6).setAlpha(0.4);
      const it = { block: b, glow, lit: false, phase: Math.random() * 6 };
      this.items.push(it);
      // la explosión de otro cristal no lo rompe al instante: lo ENCIENDE (la cadena se ve paso a paso)
      b.onDamage = (amount, source) => {
        if (source && source.type === 'explosion' && source.by === 'crystal') {
          this.light(it);
          return 0;
        }
        return amount;
      };
    },
    update(t) {
      for (const it of this.items) {
        const b = it.block;
        if (!alive(it.glow)) continue;
        if (b.dead) {
          it.glow.setVisible(false);
          continue;
        }
        const p = it.lit ? 0.5 + 0.5 * Math.sin(t * 0.05) : 0.5 + 0.5 * Math.sin(t * 0.004 + it.phase);
        it.glow.setPosition(b.x, b.y).setAlpha(it.lit ? 0.6 + 0.4 * p : 0.25 + 0.2 * p).setScale(it.lit ? 0.9 + 0.3 * p : 0.55 + 0.1 * p);
        if (it.lit && alive(b.sprite)) b.sprite.setTint(p > 0.5 ? 0xffffff : 0xffd180);
      }
    },
    /** Enciende un cristal: parpadea y estalla al cabo de chainMs */
    light(it) {
      if (it.lit || it.block.dead) return;
      it.lit = true;
      sfx('w9_fuse', { minGap: 0.04 });
      this.api.after(this.cfg.chainMs ?? 320, () => {
        const b = it.block;
        if (b.dead || closing(this.scene)) return;
        this.scene.destruction.breakBlock(b, { source: { type: 'explosion', by: 'crystal' } });
      });
    },
    onBlockBroken(block) {
      if (!block || block.tag !== this.tag) return;
      const it = this.items.find((i) => i.block === block);
      if (!it || it.boomed) return;
      it.boomed = true;
      const { api, cfg, scene } = this;
      const x = block.x;
      const y = block.y;
      // contador de cadena (los estallidos seguidos cuentan como una sola reacción)
      const now = api.time;
      this.chain = now < this.chainUntil ? this.chain + 1 : 1;
      this.chainUntil = now + (cfg.chainMs ?? 320) + 1400;
      const n = this.chain;
      api.after(50, () => {
        if (closing(scene)) return;
        sfx('w9_boom', { minGap: 0.05 });
        api.explode(x, y, { radius: cfg.radius ?? 150, force: cfg.force ?? 26, damage: cfg.damage ?? 95, source: 'crystal', tint: 0xffa040 });
        api.burst('shard_glass', x, y, 12, 0xffb74d);
        if (n >= 2) {
          api.floatText(x, y - 70, `¡Reacción en cadena ×${n}!`, { color: '#FFB74D', size: 34 });
          api.addScore(1000 * (n - 1), x, y - 110, { color: '#FFE082', size: 30 });
        }
        const R = cfg.chainRadius ?? 240;
        for (const o of this.items) if (!o.block.dead && !o.lit && Math.hypot(o.block.x - x, o.block.y - y) <= R) this.light(o);
      });
    },
    destroy() {
      for (const it of this.items || []) {
        kill(it.glow);
        if (it.block) it.block.onDamage = null;
      }
      this.items = [];
    },
  },

  // ===================================================================== PLATAFORMAS DE MINA
  w9Lifts: {
    create(scene, cfg) {
      this.every = Math.max(1, cfg.every ?? 1);
      this.turns = 0;
      this.lifts = [];
      PlaceholderFactory.ensure(scene, 'obj_mineplat');
      for (const l of cfg.lifts || []) {
        const blocks = this.api.blocksByTag(l.tag).filter((b) => b.body.isStatic);
        if (!blocks.length) continue;
        const b = blocks[0];
        const stops = [{ dx: 0, dy: 0 }, ...(l.stops || [{ dx: 0, dy: -120 }])];
        // dibujo: arte obj_mineplat sobre el cuerpo; las cadenas siguen hasta el techo
        // (el arte está visto desde arriba: se aplasta para que su canto delantero coincida con el cuerpo)
        const art = scene.add.image(b.x, b.y, 'obj_mineplat').setDepth(DEPTHS.blocks + 0.2).setOrigin(0.5, 0.88);
        const k = (b.w * 1.1) / art.width;
        art.setScale(k, k * 0.45);
        if (alive(b.sprite)) b.sprite.setAlpha(0.001); // el cuerpo es el tablón; se ve el arte
        this.lifts.push({ tag: l.tag, block: b, x0: b.x, y0: b.y, stops, at: 0, dir: 1, art, moving: false });
      }
      this.g = scene.add.graphics().setDepth(DEPTHS.blocks - 0.2);
      this.ghost = scene.add.graphics().setDepth(DEPTHS.blocks - 0.4);
      if (this.lifts.length) this.api.hint(cfg.hint || '¡Plataformas de mina! Después de cada disparo suben o bajan con todo lo que llevan: la silueta te dice adónde irán');
    },
    nextIndex(l) {
      if (l.stops.length < 2) return l.at;
      let i = l.at + l.dir;
      if (i < 0 || i >= l.stops.length) i = l.at - l.dir;
      return i;
    },
    willMove() {
      return (this.turns + 1) % this.every === 0;
    },
    update(t) {
      const g = this.g;
      const gh = this.ghost;
      if (!alive(g) || !alive(gh)) return;
      g.clear();
      gh.clear();
      const aim = this.scene.state === 'AIM' || this.scene.state === 'FLIGHT';
      for (const l of this.lifts) {
        const b = l.block;
        if (!b || b.dead) {
          if (alive(l.art)) l.art.setVisible(false);
          continue;
        }
        if (alive(l.art)) l.art.setPosition(b.x, b.y);
        // cadenas hasta el techo (eslabones alternos)
        for (const sx of [-1, 1]) {
          const cx = b.x + sx * (alive(l.art) ? l.art.displayWidth * 0.405 : b.w / 2 - 14);
          const top = b.y - (alive(l.art) ? l.art.displayHeight * 0.8 : 40);
          for (let y = top; y > -20; y -= 18) {
            g.lineStyle(5, 0x3a3f4a, 1).lineBetween(cx, y, cx, y - 11);
            g.lineStyle(2, 0x9aa3b0, 1).lineBetween(cx - 1, y - 1, cx - 1, y - 10);
          }
        }
        // silueta de la próxima parada + flecha
        if (aim && !l.moving && this.willMove()) {
          const ni = this.nextIndex(l);
          if (ni !== l.at) {
            const nx = l.x0 + l.stops[ni].dx;
            const ny = l.y0 + l.stops[ni].dy;
            const a = 0.35 + 0.25 * Math.sin(t * 0.007);
            gh.lineStyle(3, 0xffc93c, a + 0.2).strokeRoundedRect(nx - b.w / 2, ny - b.h / 2, b.w, b.h, 6);
            gh.fillStyle(0xffc93c, a * 0.35).fillRoundedRect(nx - b.w / 2, ny - b.h / 2, b.w, b.h, 6);
            const d = Math.hypot(nx - b.x, ny - b.y) || 1;
            const ux = (nx - b.x) / d;
            const uy = (ny - b.y) / d;
            const ax = b.x + ux * Math.min(d - 16, 60);
            const ay = b.y + uy * Math.min(d - 16, 60) + (uy ? 0 : -30);
            gh.fillStyle(0xffc93c, a + 0.3).fillTriangle(ax + ux * 16, ay + uy * 16, ax - uy * 11 - ux * 6, ay + ux * 11 - uy * 6, ax + uy * 11 - ux * 6, ay - ux * 11 - uy * 6);
          }
        }
      }
    },
    onTurnResolved() {
      this.turns++;
      if (this.turns % this.every) return null;
      let moved = null;
      for (const l of this.lifts) if (this.move(l)) moved = moved || l;
      if (!moved) return null;
      const ms = this.cfg.ms ?? 1200;
      return { waitMs: ms + 450, focusX: moved.block.x - GAME_W / 2 };
    },
    /** Lleva una plataforma a su parada siguiente (true si se ha puesto en marcha) */
    move(l) {
      const b = l.block;
      if (!b || b.dead || l.moving) return false;
      const ni = this.nextIndex(l);
      if (ni === l.at) return false;
      const nx = l.x0 + l.stops[ni].dx;
      const ny = l.y0 + l.stops[ni].dy;
      if (ni - l.at !== l.dir) l.dir = -l.dir;
      const ok = moveStatic(this.scene, [b], {
        dx: nx - b.x,
        dy: ny - b.y,
        ms: this.cfg.ms ?? 1200,
        onDone: () => {
          l.moving = false;
          sfx('w9_lift_stop', { minGap: 0.05 });
        },
      });
      if (!ok) return false;
      l.moving = true;
      l.at = ni;
      sfx('w9_lift', { minGap: 0.05 });
      return true;
    },
    destroy() {
      kill(this.g);
      kill(this.ghost);
      for (const l of this.lifts || []) kill(l.art);
      this.lifts = [];
      this.g = this.ghost = null;
    },
  },

  // ===================================================================== ESTALACTITAS
  w9Stalactites: {
    create(scene, cfg) {
      this.tag = cfg.tag || 'w9_stal';
      this.items = [];
      for (const b of this.api.blocksByTag(this.tag)) if (b.body.isStatic) this.arm(b);
      this.fallen = 0;
      if (this.items.length) this.api.hint(cfg.hint || '¡Estalactitas! Dales con un pájaro o con una explosión y caerán de punta sobre lo que tengan debajo');
    },
    arm(b) {
      const it = { block: b, falling: false, phase: Math.random() * 6 };
      this.items.push(it);
      b.invulnerable = false;
      b.onDamage = (amount) => {
        if (amount >= 2 && !(this.scene.destruction && this.scene.destruction.inGrace())) this.release(it);
        return 0;
      };
    },
    update(t) {
      // gotea de vez en cuando (reposo): se ve que cuelga y que es «algo»
      if (t < (this.nextDrip || 0)) return;
      this.nextDrip = t + 900 + Math.random() * 900;
      const live = this.items.filter((i) => !i.falling && !i.block.dead);
      if (!live.length) return;
      const b = live[Math.floor(Math.random() * live.length)].block;
      this.api.burst('spark', b.x, b.y + b.h / 2, 1, 0x9fe3ff);
    },
    /** Tiembla (aviso) y cae. También la usan Kronos y los ganchos de prueba */
    release(it) {
      if (!it || it.falling || it.block.dead) return false;
      it.falling = true;
      const { scene, api } = this;
      const b = it.block;
      const warn = this.cfg.warnMs ?? 340;
      sfx('w9_stal_crack', { minGap: 0.05 });
      if (alive(b.sprite)) scene.tweens.add({ targets: b.sprite, angle: { from: -4, to: 4 }, duration: 55, yoyo: true, repeat: Math.floor(warn / 110) });
      api.burst('dust', b.x, b.y - b.h / 2, 8, 0x8d6e63);
      api.after(warn, () => {
        if (closing(scene) || b.dead) return;
        this.fallen++;
        sfx('w9_stal_fall', { minGap: 0.05 });
        api.floatText(b.x, b.y + b.h / 2 + 10, '¡Cae!', { color: '#B3E5FC', size: 30 });
        releaseBlocks(scene, [b], { vy: 5 });
      });
      return true;
    },
    /** Suelta la estalactita más cercana a x (dentro de `within` px) */
    releaseNear(x, within = 9999) {
      const it = this.items.filter((i) => !i.falling && !i.block.dead && Math.abs(i.block.x - x) <= within).sort((a, b) => Math.abs(a.block.x - x) - Math.abs(b.block.x - x))[0];
      return it ? this.release(it) : false;
    },
    destroy() {
      for (const it of this.items || []) if (it.block) it.block.onDamage = null;
      this.items = [];
    },
  },
};

// ---------------------------------------------------------------------------
// Ganchos de QA del mundo 9 (window.__MB.w9), añadidos sin tocar main.js (evento 'qa:ready').
// ---------------------------------------------------------------------------
EventBus.on('qa:ready', (MB) => {
  const scene = () => {
    const s = MB.game.scene.getScene('Game');
    return s && s.sys.isActive() ? s : null;
  };
  // OJO: los ganchos del bus se ejecutan sobre un «proxy» de cada mecánica (MechanicsSystem): lo que un gancho
  // escribe en `this` vive en el proxy. Aquí se lee siempre a través de él.
  const first = (type) => {
    const s = scene();
    const ms = s && s.systems.get('MechanicsSystem');
    const hit = ms && ms.instances.find((x) => x.inst.mechanicType === type);
    return hit ? hit.proxy : null;
  };
  MB.w9 = {
    /** Estado de las mecánicas del mundo 9 de la partida en curso */
    mechs() {
      const s = scene();
      if (!s) return null;
      const b = first('w9Boulders');
      const sl = first('w9Slabs');
      const c = first('w9BoomCrystals');
      const l = first('w9Lifts');
      const st = first('w9Stalactites');
      return {
        boulders: b ? { fallen: b.k, pending: b.pending ? b.pending.x : null, shadow: !!(b.shadow && b.shadow.visible) } : null,
        slabs: sl ? { total: sl.slabs.length, fallen: sl.fallen, state: sl.slabs.map((x) => ({ x: Math.round(x.block.x), hp: Math.round(x.hp), cracked: x.cracked, falling: x.falling })) } : null,
        crystals: c ? { total: c.items.length, alive: c.items.filter((i) => !i.block.dead).length, lit: c.items.filter((i) => i.lit).length, chain: c.chain } : null,
        lifts: l ? l.lifts.map((x) => ({ tag: x.tag, at: x.at, x: Math.round(x.block.x), y: Math.round(x.block.y), moving: x.moving })) : null,
        stalactites: st ? { total: st.items.length, fallen: st.fallen } : null,
      };
    },
    /** Suelta YA una roca gigante en x (crea la mecánica si el nivel no la tiene) */
    boulder(x = 1700) {
      const s = scene();
      if (!s) return false;
      let m = first('w9Boulders');
      if (!m) {
        s.systems.get('MechanicsSystem').spawn({ type: 'w9Boulders', xs: [x], max: 99, startTurn: 9999, hint: ' ' });
        m = first('w9Boulders');
      }
      m.drop(x);
      return true;
    },
    /** Desploma la losa más cercana a x */
    slab(x = 1700) {
      const m = first('w9Slabs');
      return !!(m && m.collapse(m.nearest(x)));
    },
    /** Suelta la estalactita más cercana a x */
    stal(x = 1700) {
      const m = first('w9Stalactites');
      return !!(m && m.releaseNear(x));
    },
    /** Mueve todas las plataformas de mina a su parada siguiente */
    lift() {
      const m = first('w9Lifts');
      return m ? m.lifts.map((l) => m.move(l)) : null;
    },
    /** Enciende el cristal explosivo más cercano a x */
    crystal(x = 1700) {
      const m = first('w9BoomCrystals');
      if (!m) return false;
      const it = m.items.filter((i) => !i.block.dead).sort((a, b) => Math.abs(a.block.x - x) - Math.abs(b.block.x - x))[0];
      if (!it) return false;
      m.light(it);
      return true;
    },
    /** Estado de Kronos (partes, puños, fase…) */
    kronos() {
      const s = scene();
      const b = s && s.boss;
      return b && b.debugState ? b.debugState() : null;
    },
    /** Lanza un ataque de Kronos por id → duración (ms) */
    kronosAttack(id) {
      const s = scene();
      const b = s && s.boss;
      if (!b || !b.attack) return 0;
      b.cache = { turn: -1 };
      return b.attack(id, { warnMs: 500 });
    },
    /** Estado de los enemigos del mundo 9 (comportamiento incluido) */
    enemies() {
      const s = scene();
      if (!s) return [];
      return s.enemies
        .filter((e) => !e.dead)
        .map((e) => {
          const out = { type: e.type, variant: e.variant, x: Math.round(e.x), y: Math.round(e.y), hp: Math.round(e.hp), maxHp: e.maxHp };
          const g = e.getBehavior && e.getBehavior('w9Golem');
          if (g) out.layers = g.layersLeft();
          const w = e.getBehavior && e.getBehavior('w9Worm');
          if (w) Object.assign(out, { hole: w.at, next: w.next, hidden: w.hidden, holes: w.holes.map((h) => h.x) });
          const sc = e.getBehavior && e.getBehavior('w9Scorp');
          if (sc) out.plan = sc.plan ? Math.round(sc.plan.x) : null;
          const bt = e.getBehavior && e.getBehavior('w9Bat');
          if (bt) Object.assign(out, { ready: bt.ready, tired: !!bt.tired, drop: Math.round(bt.drop) });
          const gd = e.getBehavior && e.getBehavior('w9Guard');
          if (gd) out.runes = gd.runes;
          const mn = e.getBehavior && e.getBehavior('w9Miner');
          if (mn) out.repairs = mn.repairs;
          return out;
        });
    },
  };
});

// EVENTOS que caen del cielo (dueño: agente "events"). Formato en systems/events/weather.js.
//   supplyDrop   caja de suministros en paracaídas: pájaro extra, potenciador o monedas (mundo 1+)
//   meteors      lluvia de meteoritos AVISADA que rompe partes del escenario (mundo 4+)

import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import AudioManager from '../../core/AudioManager.js';
import Progression from '../../progression/Progression.js';
import { DEPTHS, GROUND_Y } from '../../config/constants.js';
import { segDist, BirdTouch } from '../util.js';

const POWERUP_NAMES = { hint: 'Pista', shield: 'Escudo' };

export default {
  /**
   * CAJA DE SUMINISTROS: baja en paracaídas y se queda en el suelo. Si un pájaro la toca (también en
   * el aire) se abre: un pájaro extra, un potenciador (Pista o Escudo, al inventario) o monedas.
   * cfg: {x, prize:'bird'|'powerup'|'coins', coins: 25, bird:'red', powerup:'hint'|'shield'}
   * No es un cuerpo físico: no estorba al disparo. Termina al recogerla o al acabar el nivel.
   */
  supplyDrop: {
    label: 'Caja de suministros',
    minWorld: 1,
    lockMs: 900,
    telegraph(cfg) {
      return {
        text: '¡Algo cae del cielo!\nTócalo con un pájaro',
        ms: 1500,
        color: '#FFF59D',
        stroke: '#E65100',
        warn: (inst) => {
          inst.api.warnRing(inst.dropX(), GROUND_Y - 60, 70, { ms: 1500, color: 0xffc93c });
          inst.api.warnArrow(inst.dropX(), GROUND_Y - 470, inst.dropX(), GROUND_Y - 150, { ms: 1500, color: 0xffc93c });
        },
      };
    },
    focusX() {
      return this.dropX();
    },
    /** x de aterrizaje: cfg.x o un hueco libre del suelo elegido con la semilla */
    dropX() {
      if (this._x == null) {
        const spot = this.cfg.x != null ? { x: this.cfg.x } : this.api.findGroundSpot(46, { minX: 900, maxX: 2100, rng: this.rng });
        this._x = spot ? spot.x : 1000;
      }
      return this._x;
    },
    start(scene, cfg) {
      const x = this.dropX();
      const key = PlaceholderFactory.ensure(scene, 'obj_supplycrate');
      const img = scene.add.image(x, -160, key).setDepth(DEPTHS.enemies + 1.3);
      img.setScale(150 / Math.max(img.width, img.height));
      this.img = img;
      this.x = x;
      this.y = -160;
      this.landY = GROUND_Y - img.displayHeight * 0.36;
      this.touch = new BirdTouch();
      this.taken = false;
      this.fall = scene.tweens.add({ targets: this, y: this.landY, duration: 3200, ease: 'Sine.easeOut', onComplete: () => AudioManager.play('wood', { intensity: 0.4 }) });
      this.sway = scene.tweens.add({ targets: img, angle: { from: -7, to: 7 }, duration: 900, yoyo: true, repeat: 2, ease: 'Sine.easeInOut', onComplete: () => img.setAngle(0) });
      this.api.hint('¡Una caja de suministros! Tócala con un pájaro para abrirla.', { color: 0xff8a00 });
    },
    update() {
      if (this.img && this.img.scene) this.img.setPosition(this.x, this.y);
    },
    onBirdUpdate(bird) {
      if (this.taken || !this.img) return;
      this.touch.step(bird, (x0, y0, x1, y1) => {
        if (!this.taken && segDist(this.x, this.y, x0, y0, x1, y1) <= 58 + (bird.radius || 26)) this.open();
      });
    },
    onBirdFinished(bird) {
      if (this.touch) this.touch.forget(bird);
    },
    /** Premio: cfg.prize o sorteo con semilla (pájaro 45 %, monedas 35 %, potenciador 20 %) */
    pickPrize() {
      const scene = this.scene;
      const canPower = !scene.isTraining && (scene.mode === 'campaign' || scene.mode === 'secret');
      let prize = this.cfg.prize;
      if (!prize) {
        const r = this.rng();
        prize = r < 0.45 ? 'bird' : r < 0.8 ? 'coins' : 'powerup';
      }
      if (prize === 'powerup' && !canPower) prize = 'coins';
      return prize;
    },
    open() {
      if (this.taken) return;
      this.taken = true;
      const scene = this.scene;
      const prize = this.pickPrize();
      this.prize = prize;
      AudioManager.play('star', { intensity: 0.8 });
      this.api.burst('star', this.x, this.y, 14);
      if (prize === 'bird') this.api.addBirds([this.cfg.bird || 'red'], { toast: '¡Pájaro extra!' });
      else if (prize === 'powerup') {
        const id = POWERUP_NAMES[this.cfg.powerup] ? this.cfg.powerup : this.rng() < 0.5 ? 'hint' : 'shield';
        Progression.addItem(id, 1);
        this.api.floatText(this.x, this.y - 70, `+1 ${POWERUP_NAMES[id]}`, { color: '#B2FF59', size: 34 });
        this.api.toast(`¡Potenciador: ${POWERUP_NAMES[id]}!`, { color: 0x4caf50, icon: id === 'hint' ? 'icon_hint' : 'icon_heart' });
      } else this.api.addLevelCoins(this.cfg.coins ?? 25, this.x, this.y - 60);
      const img = this.img;
      scene.tweens.add({ targets: img, scale: img.scale * 1.4, alpha: 0, duration: 350, onComplete: () => img.destroy() });
      this.img = null;
      this.finish();
    },
    end() {
      if (this.fall) this.fall.stop();
      if (this.sway) this.sway.stop();
      if (this.img && this.img.scene) this.img.destroy();
      this.img = null;
    },
  },

  /**
   * LLUVIA DE METEORITOS (mundo 4+): caen `count` meteoritos sobre puntos AVISADOS (anillo + flecha)
   * del escenario enemigo; cada uno explota y rompe bloques (¡ayuda!). Nunca apuntan cerca del
   * tirachinas. cfg: {count: 2 (3 desde el mundo 7), radius: 100, damage: 120, targets: [{x, y}]}
   */
  meteors: {
    label: 'Lluvia de meteoritos',
    minWorld: 4,
    canRun() {
      return this.targets().length > 0;
    },
    fallback: 'supplyDrop',
    telegraph(cfg) {
      const n = this.targets().length;
      this.lockMs = 900 + n * 420;
      return {
        text: '¡Lluvia de meteoritos!\nVan a caer sobre las estructuras',
        ms: 1900,
        color: '#FFE0B2',
        stroke: '#BF360C',
        accent: 0xff7043,
        warn: (inst) => {
          AudioManager.play('v3_meteor_warn');
          inst.targets().forEach((t) => {
            inst.api.warnRing(t.x, t.y, 80, { ms: 1900 + t.i * 420, color: 0xff7043 });
            inst.api.warnArrow(t.x + 190, t.y - 320, t.x + 40, t.y - 70, { ms: 1900, color: 0xff7043 });
          });
        },
      };
    },
    focusX() {
      const ts = this.targets();
      return ts.length ? (Math.min(...ts.map((t) => t.x)) + Math.max(...ts.map((t) => t.x))) / 2 : null;
    },
    /** Puntos de impacto (con semilla): bloques, mejor los que no tienen gremlins pegados; separados entre sí */
    targets() {
      if (this._targets) return this._targets;
      const out = [];
      if (Array.isArray(this.cfg.targets) && this.cfg.targets.length) {
        this.cfg.targets.slice(0, 5).forEach((t, i) => out.push({ x: t.x, y: t.y ?? GROUND_Y - 120, i }));
      } else {
        const n = Math.max(1, Math.min(5, this.cfg.count ?? ((this.scene.worldId || 1) >= 7 ? 3 : 2)));
        const enemies = this.api.enemies().filter((e) => e.kind !== 'boss');
        const pool = [];
        const spare = [];
        const tnt = this.api.blocks().filter((b) => b.mat && b.mat.explodes);
        for (const b of this.api.blocks()) {
          if (b.x < 820 || b.invulnerable || (b.body && b.body.isSensor)) continue;
          // nunca sobre TNT ni pegado a él: una reacción en cadena ganaría el nivel sin jugar
          const risky = tnt.some((t) => Math.hypot(t.x - b.x, t.y - b.y) < 170);
          // mejor sobre bloques SIN gremlins encima o dentro: rompen el escenario, no resuelven el nivel
          const near = enemies.some((e) => Math.hypot(e.x - b.x, e.y - b.y) < 170);
          (risky ? spare : pool).push({ x: b.x, y: b.y, weight: near ? 1 : 3, d: risky ? Math.min(...tnt.map((t) => Math.hypot(t.x - b.x, t.y - b.y))) : 999 });
        }
        // si TODO el escenario está junto a TNT: un solo meteorito, sobre el bloque más alejado del TNT
        let max = n;
        if (!pool.length && spare.length) {
          pool.push(spare.sort((p1, p2) => p2.d - p1.d)[0]);
          max = 1;
        }
        while (out.length < max && pool.length) {
          const p = this.rng.weighted(pool);
          pool.splice(pool.indexOf(p), 1);
          if (out.every((o) => Math.abs(o.x - p.x) > 130)) out.push({ x: p.x, y: p.y, i: out.length });
        }
      }
      this._targets = out;
      return out;
    },
    start(scene, cfg) {
      this.pending = 0;
      this.fx = [];
      this.timers = [];
      PlaceholderFactory.ensure(scene, 'fx_meteor');
      // rompen partes del escenario, pero como mucho derriban a 1 de cada 3 enemigos (api.hazard)
      this.api.hazard(this.targets().length * 420 + 620 + 6500);
      for (const t of this.targets()) {
        this.pending++;
        this.timers.push(scene.time.delayedCall(t.i * 420, () => this.drop(t)));
      }
      if (!this.pending) this.finish();
    },
    drop(t) {
      const scene = this.scene;
      if (this.ended || !scene.sys.isActive()) return;
      // el dibujo mira abajo-izquierda: entra desde arriba a la derecha
      const m = scene.add.image(t.x + 430, t.y - 760, 'fx_meteor').setDepth(DEPTHS.fx + 4).setRotation(-0.2);
      m.setScale(150 / Math.max(m.width, m.height));
      this.fx.push(m);
      AudioManager.play('v3_meteor_fall', { minGap: 0.1 });
      const tw = scene.tweens.add({
        targets: m,
        x: t.x,
        y: t.y,
        duration: 620,
        ease: 'Quad.easeIn',
        onComplete: () => {
          if (m.scene) m.destroy();
          this.fx = this.fx.filter((v) => v !== m);
          if (this.ended) return;
          this.api.explode(t.x, t.y, { radius: this.cfg.radius ?? 100, force: 22, damage: this.cfg.damage ?? 120, source: 'meteor', tint: 0xff7043, tag: { event: 'meteors' } });
          this.api.shake(220, 0.008);
          this.api.burst('spark', t.x, t.y, 12, 0xffb74d);
          this.api.burst('dust', t.x, t.y, 8, 0x8d6e63);
          this.pending--;
          if (this.pending <= 0) {
            this.api.hint('¡Los meteoritos han roto parte del escenario!', { color: 0xff7043 });
            this.finish();
          }
        },
      });
      this.fx.push(tw);
    },
    end() {
      for (const t of this.timers || []) t.remove(false);
      for (const v of this.fx || []) {
        if (v.stop) v.stop();
        else if (v.scene) v.destroy();
      }
      this.fx = [];
      this.timers = [];
    },
  },
};

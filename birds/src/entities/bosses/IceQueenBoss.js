// REINA DE HIELO — jefe 'iceQueen' (nivel 3-10). Dueño: agente bosses-a.
//
// Cómo se le gana (estrategia, nunca castiga):
//  - ESCUDO DE CRISTAL: absorbe un golpe matemático (y se rompe) o una explosión. Se regenera tras un fallo.
//  - CONGELA SU CASTILLO (aviso con anillo azul): los bloques de la zona pasan a estado 'frozen'
//    (hielo resbaladizo que se rompe ×1,6: ¡es una oportunidad!).
//  - MUROS DE HIELO (fase 2+): levanta muros delante. Mientras haya un muro en pie, RECARGA su escudo al
//    final de cada turno. Los muros se DERRITEN con explosiones (×4), con Bum o golpes fuertes (×2) y con
//    el fuego del Meteoro (×4); los golpes flojos casi no les hacen nada.
//  - Fase 3 "Tormenta final": solo pregunta la TABLA DEL 7.
//  Racha de 3 aciertos (3, 6, 9…) → escudo roto. Al vencerla, todo su hielo se derrite.
import BossBase, { bossTheme } from './BossBase.js';
import AudioManager from '../../core/AudioManager.js';
import * as Telegraph from '../../ui/Telegraph.js';
import { DEPTHS, GROUND_Y } from '../../config/constants.js';

AudioManager.registerMusic(
  'bossIce',
  bossTheme({
    root: 62,
    scale: [0, 2, 3, 5, 7, 8, 11],
    bpm: 128,
    drums: 'rock',
    bassType: 'triangle',
    leadType: 'sine',
    prog: [0, 5, 3, 4],
    bass: [0, null, 0, 4, null, 0, 4, null, 0, null, 0, 4, null, 2, 1, null],
    lead: [7, 9, 11, 14, null, 11, 9, null, 7, null, 6, 7, null, null, 4, null, 7, 9, 11, 14, null, 16, 14, null, 11, null, 9, 11, null, null, 7, null],
  }),
);
AudioManager.registerSfx('boss_freeze', function (k) {
  this.tone({ freq: 1800, to: 600, dur: 0.5, type: 'sine', vol: 0.15 * k });
  this.noise({ dur: 0.5, vol: 0.12 * k, filter: 'highpass', freq: 5000 });
});
AudioManager.registerSfx('boss_melt', function (k) {
  this.noise({ dur: 0.5, vol: 0.2 * k, filter: 'bandpass', freq: 1200, to: 300, q: 2 });
});

export default class IceQueenBoss extends BossBase {
  static bossId = 'iceQueen';
  static config = {
    name: 'REINA DE HIELO',
    title: '¡Derrite sus muros y rompe su escudo!',
    texture: 'boss_icequeen',
    hurtTexture: 'boss_icequeen_hurt',
    color: 0x4fc3f7,
    radius: 72,
    spriteScale: 1.1,
    hp: 560,
    density: 0.005,
    questionsToDefeat: 6,
    noRotate: true,
    music: 'bossIce',
    streakMode: 'every',
    mercyOnRefill: true,
    guardsFleeOnDefeat: true,
    maxHitRatio: 0.1,
    maxTurnRatio: 0.18,
    impactScale: 0.35,
    rebuildMaterial: 'ice',
    shield: { hp: 1, breakBy: ['explosion', 'math', 'streak', 'bird:meteor'], regen: true },
    attackEvery: 2,
    maxWalls: 2,
    introMs: 2000,
    phases: [
      { name: 'Ventisca', until: 0.65, attacks: ['freezeCastle'] },
      { name: 'Muros de hielo', until: 0.3, attacks: ['iceWall', 'freezeCastle'], banner: '¡Muros de hielo!' },
      { name: 'Tormenta final', tables: [7], attacks: ['iceWall', 'freezeCastle'], shield: true, banner: '¡Tormenta final! Solo la tabla del 7' },
    ],
    reward: { type: 'cosmetic', id: 'impact_crystals' },
  };

  static attacks = {
    // Congela una zona del castillo: los bloques pasan a hielo (se rompen más fácilmente)
    freezeCastle: {
      target(boss) {
        const s = boss.scene;
        const cand = s.api.blocks().filter((b) => !b.dead && !b.hasState('frozen') && b.material !== 'tnt' && b.tag !== 'iceWall' && !b.def.static);
        if (!cand.length) return null;
        // el bloque con más vecinos sin congelar (zona más poblada)
        let best = null,
          bestN = -1;
        for (const b of cand) {
          const n = cand.filter((o) => Math.hypot(o.x - b.x, o.y - b.y) < 150).length;
          if (n > bestN) {
            bestN = n;
            best = b;
          }
        }
        return { x: best.x, y: best.y, radius: 150, color: 0x4fc3f7 };
      },
      run(boss, t) {
        boss.freezeArea(t.x, t.y, t.radius);
      },
    },
    // Levanta un muro de hielo delante de ella
    iceWall: {
      target(boss) {
        if (boss.walls().length >= boss.cfg.maxWalls) return null;
        const s = boss.scene;
        const xs = [boss.x - boss.radius - 70, boss.x - boss.radius - 190];
        for (const x of xs) {
          if (x < 1180) continue;
          const y = boss.groundTopAt(x) - 85;
          const busy = s.api.blocksInRadius(x, y, 70).length || s.api.enemiesInRadius(x, y, 80).length;
          if (!busy) return { x, y, radius: 90, color: 0x81d4fa };
        }
        return null;
      },
      run(boss, t) {
        boss.raiseWall(t.x, t.y);
      },
    },
  };

  init() {
    // cristales que orbitan alrededor de la reina (decoración ligada al escudo)
    this.crystals = [0, 120, 240].map((a) => this.addLayer('boss_icequeen_crystal', { orbit: 1.35, angle: a, scale: 0.16, depth: 1, anim: 'pulse' }));
    this.orbitA = 0;
    this.frozenBlocks = new Set();
    this.hover = 0;
    // plataforma sobre la que está (para apoyar bien los muros)
    const bottom = this.y + this.radius;
    this.platform = this.scene.blocks.find((b) => Math.abs(b.y - b.h / 2 - bottom) < 6 && Math.abs(b.x - this.x) < b.w / 2) || null;
  }

  /** y de la superficie en x: la plataforma de la reina (si llega hasta ahí) o el suelo */
  groundTopAt(x) {
    const p = this.platform;
    if (p && !p.dead && Math.abs(x - p.x) <= p.w / 2 - 10) return p.y - p.h / 2;
    return GROUND_Y;
  }

  walls() {
    return this.scene.api.blocks().filter((b) => !b.dead && b.tag === 'iceWall');
  }

  statusText() {
    const n = this.walls().length;
    if (n) return { text: `Muros de hielo: ${n} ¡Derrítelos!`, color: '#81D4FA' };
    if (this.shieldUp()) return { text: 'Escudo de cristal', color: '#90CAF9' };
    return { text: '¡Sin escudo!', color: '#FFE082' };
  }

  questionSubtitle() {
    if (this.shieldUp()) return '¡Acierta para romper su escudo de cristal!';
    return '¡Acierta para lanzar un golpe matemático!';
  }

  update(time, dt) {
    super.update(time, dt);
    if (this.dead) return;
    // flota suavemente (solo el dibujo) y los cristales giran; se ven más si hay escudo
    this.animOffsetY = Math.sin(time * 0.002) * 4 - 4;
    this.orbitA += dt * 0.05;
    const on = this.shieldUp();
    this.crystals.forEach((c, i) => {
      c.angle = this.orbitA + i * 120;
      c.alpha = on ? 1 : 0.35;
    });
  }

  /** Muro en pie → recarga el escudo al final del turno (hay que derretirlo) */
  onTurnResolved() {
    const r = super.onTurnResolved();
    if (this.dead || this.defeating) return r;
    if (!this.shieldUp() && this.walls().length && !this.inMercy()) {
      const w = this.walls()[0];
      this.scene.time.delayedCall(r ? r.waitMs - 300 : 200, () => {
        if (this.dead || this.shieldUp() || !this.walls().length || this.inMercy()) return;
        this.beam(w.x, w.y);
        this.raiseShield(true);
        Telegraph.banner(this.scene, '¡El muro recarga su escudo!', { size: 40, y: 200, ms: 1200, stroke: '#0D47A1' });
      });
      return { waitMs: Math.max(r ? r.waitMs : 0, 1300), focusX: this.x - 960 };
    }
    return r;
  }

  /** rayo de energía helada del muro a la reina */
  beam(x, y) {
    const s = this.scene;
    const g = s.add.graphics().setDepth(DEPTHS.fx + 1);
    const o = { t: 0 };
    AudioManager.play('boss_freeze', { intensity: 0.6 });
    s.tweens.add({
      targets: o,
      t: 1,
      duration: 600,
      onUpdate: () => {
        g.clear();
        g.lineStyle(10, 0x81d4fa, 0.5 * (1 - o.t)).lineBetween(x, y, this.x, this.y);
        g.lineStyle(4, 0xffffff, 0.9 * (1 - o.t)).lineBetween(x, y, this.x, this.y);
      },
      onComplete: () => g.destroy(),
    });
  }

  freezeArea(x, y, r) {
    const s = this.scene;
    AudioManager.play('boss_freeze', { intensity: 1 });
    s.api.burst('spark', x, y, 24, 0xb3e5fc);
    this.staffBolt(x, y);
    let n = 0;
    for (const b of s.api.blocksInRadius(x, y, r)) {
      if (b.dead || b.material === 'tnt' || b.tag === 'iceWall') continue;
      b.setState('frozen', true);
      this.frozenBlocks.add(b);
      n++;
      s.api.burst('spark', b.x, b.y, 3, 0xe1f5fe);
    }
    for (const e of s.api.enemiesInRadius(x, y, r)) if (e !== this && e.freeze) e.freeze(2500);
    Telegraph.banner(s, '¡Congela su castillo!', { size: 42, y: 200, ms: 1100, stroke: '#0D47A1' });
    if (n) s.api.floatText(x, y - r * 0.6, '¡El hielo se rompe más fácil!', { color: '#B3E5FC', size: 28 });
  }

  /** destello helado desde el báculo */
  staffBolt(x, y) {
    const s = this.scene;
    const sx = this.x + (this.bodyIsProcedural() ? 0.3 : 0.38) * this.radius * 2.2,
      sy = this.y - this.radius * 0.9;
    const ball = s.add.image(sx, sy, 'fx_snowball').setDepth(DEPTHS.fx + 1).setScale(0.8);
    s.tweens.add({ targets: ball, x, y, scale: 1.4, duration: 380, ease: 'Quad.easeIn', onComplete: () => ball.destroy() });
  }

  raiseWall(x, y) {
    const s = this.scene;
    AudioManager.play('boss_freeze', { intensity: 1 });
    s.api.shake(220, 0.006);
    this.staffBolt(x, y);
    s.api.createBarrier(
      { m: 'ice', x, y, w: 44, h: 170, hp: 150, texture: 'fx_icewall', tag: 'iceWall' },
      {
        onCreated: (b) => {
          // reglas de deshielo: el fuego y lo pesado derriten, lo flojo apenas araña
          b.onDamage = (amount, src) => {
            let k = 0.5;
            if (src && src.type === 'explosion') k = 4;
            else if (src && src.birdId === 'meteor') k = 4;
            else if (src && (src.birdId === 'black' || src.ability)) k = 2;
            else if (amount > 30) k = 1.4; // golpe fuerte
            const d = amount * k;
            if (k >= 1.4 && d > 8) {
              AudioManager.play('boss_melt', { intensity: 0.7, minGap: 0.1 });
              s.api.floatText(b.x, b.y - 100, k >= 4 ? '¡Se derrite!' : '¡Crac!', { color: '#B3E5FC', size: 28 });
              s.api.burst('spark', b.x, b.y, 8, 0xe1f5fe);
            }
            return d;
          };
        },
      },
    );
    Telegraph.banner(s, '¡Levanta un muro de hielo!', { size: 42, y: 200, ms: 1100, stroke: '#0D47A1' });
  }

  /** tregua: sus muros se derriten */
  onMercy() {
    for (const w of this.walls()) this.scene.destruction.breakBlock(w, { source: { type: 'boss', id: 'iceQueen' } });
  }

  onIntro() {
    const s = this.scene;
    // nevada de presentación
    const em = s.add.particles(this.x, this.y - 420, 'particle_star', {
      x: { min: -500, max: 500 },
      speedY: { min: 80, max: 180 },
      speedX: { min: -40, max: 40 },
      lifespan: 2600,
      scale: { start: 0.35, end: 0.1 },
      tint: [0xffffff, 0xb3e5fc, 0x81d4fa],
      quantity: 2,
      frequency: 60,
    });
    em.setDepth(DEPTHS.fx);
    s.time.delayedCall(1800, () => em.stop());
    s.time.delayedCall(4500, () => em.destroy());
    AudioManager.play('boss_freeze', { intensity: 1 });
    this.crystals.forEach((c, i) => {
      c.pop = 0.01;
      s.tweens.add({ targets: c, pop: 1, delay: 200 + i * 200, duration: 400, ease: 'Back.easeOut' });
    });
  }

  onPhase(i) {
    if (i === 1) this.scene.time.delayedCall(900, () => !this.dead && this.attack('iceWall'));
    if (i === 2) this.sprite.setTint(0xb3e5fc), this.scene.time.delayedCall(500, () => !this.dead && this.sprite.clearTint());
  }

  // derrota: estalla en cristales y todo su hielo se derrite
  onDefeated() {
    const s = this.scene;
    const x = this.x,
      y = this.y;
    for (let i = 0; i < 4; i++)
      s.time.delayedCall(i * 250, () => {
        s.api.burst('shard_ice', x + Phaser.Math.Between(-50, 50), y + Phaser.Math.Between(-60, 30), 10);
        s.api.burst('spark', x, y, 10, 0xe1f5fe);
      });
    s.time.delayedCall(900, () => {
      for (const b of this.frozenBlocks) if (!b.dead) b.setState('frozen', false);
      for (const w of this.walls()) s.destruction.breakBlock(w, { source: { type: 'boss', id: 'iceQueen' } });
      s.api.floatText(x, y - 160, '¡Todo el hielo se derrite!', { color: '#B3E5FC', size: 30 });
    });
  }
}

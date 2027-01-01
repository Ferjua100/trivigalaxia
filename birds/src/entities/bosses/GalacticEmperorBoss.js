// EMPERADOR GALÁCTICO — jefe 'emperor' (jefe final del mundo 8). Dueño: agente bosses-b.
// Un gremlin emperador pilota un MECH gigante en una arena de GRAVEDAD BAJA.
//
// Cómo se le gana (estrategia para 8-9 años, nunca castiga):
//  1. "Escudo de energía": dos GENERADORES flotantes alimentan una cúpula que le hace invulnerable.
//     Cada ACIERTO lanza un rayo que destruye un generador; el pájaro también puede romperlos.
//     Sin generadores, el escudo cae.
//  2. "Rayos láser": barre la fortaleza con dos rayos (aviso con flechas). Solo rompe decorado.
//  3. "Lluvia de meteoritos": solo pregunta la TABLA DEL 11. Llama meteoritos (aviso con anillos).
//  4. "Núcleo expuesto": el núcleo del pecho queda al aire: punto débil ×2,5 y los aciertos hacen
//     golpe doble (×1,5).
//  Si el nivel no trae gravedad propia, el Emperador activa la gravedad baja de su arena.
//  Un fallo solo provoca un meteorito contra el decorado. Racha de 3: defensas abajo.
//  Al vencerle, el mech explota y el piloto huye en su cápsula de escape.
import BossBase, { bossTheme } from './BossBase.js';
import AudioManager from '../../core/AudioManager.js';
import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import * as Telegraph from '../../ui/Telegraph.js';
import { DEPTHS, GROUND_Y } from '../../config/constants.js';
import { keepUpright, texPoint, artUV, laserSweep, sceneryTargets, dropFromSky } from './RobotBoss.js';

AudioManager.registerMusic(
  'bossEmperor',
  bossTheme({
    root: 50,
    scale: [0, 2, 4, 5, 7, 9, 10],
    bpm: 132,
    drums: 'march',
    bassType: 'sawtooth',
    leadType: 'square',
    prog: [0, 3, 5, 4],
    bass: [0, null, 0, 4, 0, null, 0, 4, 0, null, 0, 4, 5, null, 4, null],
    lead: [7, null, 7, 9, 11, null, 9, 7, 11, null, 12, null, 14, null, null, null, 14, null, 12, 11, 12, null, 11, 9, 7, null, 9, null, 7, null, null, null],
  }),
);
AudioManager.registerMusic(
  'bossEmperor2',
  bossTheme({
    root: 52,
    scale: [0, 2, 3, 5, 7, 8, 10],
    bpm: 158,
    drums: 'rock',
    bassType: 'sawtooth',
    leadType: 'sawtooth',
    prog: [0, 5, 6, 4],
    bass: [0, 0, 7, 0, 0, 7, 0, 7, 0, 0, 7, 0, 5, 6, 7, 6],
    lead: [14, null, 14, 12, 14, null, 16, null, 14, 12, 11, null, 9, null, 11, null, 12, null, 11, 9, 7, null, 9, null, 11, 12, 14, null, 16, null, null, null],
  }),
);
AudioManager.registerSfx('boss_energy', function (k) {
  this.tone({ freq: 200, to: 800, dur: 0.5, type: 'sawtooth', vol: 0.05 * k });
  this.tone({ freq: 400, to: 1600, dur: 0.5, type: 'sine', vol: 0.08 * k });
});
AudioManager.registerSfx('boss_meteor', function (k) {
  this.noise({ dur: 0.7, vol: 0.22 * k, filter: 'lowpass', freq: 1800, to: 200 });
});

export default class GalacticEmperorBoss extends BossBase {
  static bossId = 'emperor';
  static config = {
    name: 'EMPERADOR GALÁCTICO',
    title: '¡Rompe sus generadores de energía!',
    texture: 'boss_emperor',
    hurtTexture: 'boss_emperor_hurt',
    color: 0x64ffda,
    radius: 98,
    spriteScale: 1.3,
    hp: 1000,
    density: 0.005,
    questionsToDefeat: 6,
    noRotate: true,
    music: 'bossEmperor',
    guardsFleeOnDefeat: true, // INTEGRACIÓN 2.0: al caer el jefe huye su guardia (vencer al jefe gana el nivel)
    streakMode: 'every',
    maxHitRatio: 0.1,
    maxTurnRatio: 0.15,
    impactScale: 0.35,
    attackEvery: 2,
    counterOnWrong: 'meteor',
    introMs: 2600,
    lowGravity: 0.6, // gravedad de la arena si el nivel no trae una propia (null = no tocar)
    generators: 2,
    // núcleo del pecho (punto débil de la fase final): sobre el arte de Higgsfield / dibujo de respaldo
    core: { u: 0.5, v: 0.55, proc: { u: 0.5, v: 0.57 }, r: 0.42, mult: 2.5 },
    // orígenes de los rayos: cañón del brazo izquierdo (del dibujo) y núcleo del pecho
    cannons: { art: [{ u: 0.08, v: 0.8 }, { u: 0.5, v: 0.55 }], proc: [{ u: 0.12, v: 0.84 }, { u: 0.5, v: 0.57 }] },
    phases: [
      { name: 'Escudo', until: 'event', attacks: ['meteor'] },
      { name: 'Rayos láser', until: 0.6, attacks: ['beams'], banner: '¡Escudo roto! ¡Rayos láser!' },
      { name: 'Meteoritos', until: 0.3, tables: [11], attacks: ['meteors', 'beams'], banner: '¡Lluvia de meteoritos! Solo la tabla del 11' },
      { name: 'Núcleo', attacks: ['beams', 'meteors'], music: 'bossEmperor2', banner: '¡Núcleo expuesto! ¡Dale en el pecho!' },
    ],
    reward: { type: 'cosmetic', id: 'skin_galaxy' },
  };

  static attacks = {
    // dos rayos láser que barren la fortaleza (flecha de aviso)
    beams: {
      extraMs: 1200,
      target(boss) {
        const picks = sceneryTargets(boss, 2, { minDx: 220, spread: 160 });
        if (!picks.length) return null;
        boss.beamTargets = picks;
        return { x: picks[0].x, y: picks[0].y, radius: 90, arrow: true, color: 0x64ffda };
      },
      run(boss) {
        const s = boss.scene;
        const cans = artUV(boss, { list: boss.cfg.cannons.art }, { list: boss.cfg.cannons.proc }).list;
        (boss.beamTargets || []).forEach((t, i) => {
          const from = texPoint(boss, cans[i % cans.length].u, cans[i % cans.length].v);
          const go = () => !boss.dead && laserSweep(boss, from, { x: t.x + 90, y: Math.max(240, t.y - 150) }, { x: t.x - 90, y: Math.min(GROUND_Y - 4, t.y + 130) }, { ms: 700, damage: 95, tex: 'fx_emperor_laser', tint: 0x64ffda });
          if (i === 0) go();
          else Telegraph.arrow(s, boss.x, boss.y - boss.radius, t.x, t.y, { ms: 500, color: 0x64ffda, onDone: go });
        });
        Telegraph.banner(s, '¡Rayos láser!', { size: 42, y: 200, ms: 1000, stroke: '#004D40' });
      },
    },
    // un meteorito (contraataque de los fallos y fase 1)
    meteor: {
      extraMs: 700,
      target(boss) {
        const [t] = sceneryTargets(boss, 1, { minDx: 220 });
        return t ? { x: t.x, y: t.y, radius: 85, color: 0xff9100 } : null;
      },
      run(boss, t) {
        boss.dropMeteor(t.x, t.y);
      },
    },
    // lluvia de tres meteoritos (anillos de aviso)
    meteors: {
      extraMs: 1500,
      target(boss) {
        const picks = sceneryTargets(boss, 3, { minDx: 220, spread: 140 });
        if (!picks.length) return null;
        boss.meteorTargets = picks;
        return { x: picks[0].x, y: picks[0].y, radius: 85, color: 0xff9100 };
      },
      run(boss) {
        const s = boss.scene;
        (boss.meteorTargets || []).forEach((t, i) => {
          if (i === 0) boss.dropMeteor(t.x, t.y);
          else Telegraph.ring(s, t.x, t.y, 85, { ms: 450 + i * 220, color: 0xff9100, onDone: () => !boss.dead && boss.dropMeteor(t.x, t.y) });
        });
        Telegraph.banner(s, '¡Lluvia de meteoritos!', { size: 42, y: 200, ms: 1100, stroke: '#BF360C' });
      },
    },
  };

  init() {
    const s = this.scene;
    this.generators = [];
    this.lowGravSet = false;
    ['fx_emperor_generator', 'fx_emperor_generator_cracked1', 'fx_emperor_generator_cracked2', 'fx_emperor_laser', 'fx_boss_meteor', 'fx_emperor_pod'].forEach((k) => PlaceholderFactory.ensure(s, k));
    // arena de gravedad baja (solo si el nivel no trae gravedad propia)
    const g = s.gravity || { y: 1 };
    if (this.cfg.lowGravity && !(s.level && s.level.gravity) && g.y > this.cfg.lowGravity + 0.05) {
      s.api.setGravity({ x: g.x || 0, y: this.cfg.lowGravity });
      this.lowGravSet = true;
    }
    this.spawnGenerators();
  }

  debugState() {
    return {
      gens: this.generators.filter((b) => !b.dead).length,
      energy: this.energyUp(),
      gravity: this.scene.gravity ? this.scene.gravity.y : null,
      weak: this.weakPoints.length,
      mult: this.mathDamageMult,
    };
  }

  // ------------------------------------------------------------------ generadores
  spawnGenerators() {
    const s = this.scene;
    const R = this.radius;
    const spots = [
      { x: this.x - R * 2.55, y: this.y - R * 1.0 },
      { x: this.x + R * 2.05, y: this.y - R * 1.7 },
      { x: this.x - R * 1.3, y: this.y - R * 3.0 },
    ].slice(0, this.cfg.generators);
    for (const p0 of spots) {
      const p = { x: Phaser.Math.Clamp(p0.x, 1150, 2260), y: p0.y };
      // sube hasta encontrar hueco libre (sin bloques ni enemigos)
      for (let k = 0; k < 8 && !this.isSpotFree(p.x, p.y, 56); k++) p.y -= 55;
      p.y = Math.max(200, p.y);
      s.api.spawnBlock({ m: 'metal', x: p.x, y: p.y, w: 72, h: 94, hp: 110, static: true, texture: 'fx_emperor_generator', tag: 'boss_generator' }, { onCreated: (b) => this.generators.push(b) });
    }
  }

  energyUp() {
    return this.generators.some((b) => !b.dead);
  }

  /** Un generador se rompe (pájaro, explosión o rayo matemático) */
  onBlockBroken(block) {
    if (!this.generators.includes(block) || this.dead) return;
    const s = this.scene;
    s.api.burst('spark', block.x, block.y, 22, 0x64ffda);
    AudioManager.play('boss_energy', { intensity: 1 });
    // OJO: el bus avisa ANTES de marcar el bloque como roto (block.dead aún es false)
    const left = this.generators.filter((b) => !b.dead && b !== block).length;
    if (left) {
      s.api.floatText(block.x, block.y - 60, left > 1 ? `¡Generador destruido! Quedan ${left}` : '¡Generador destruido! Queda otro', { color: '#A7FFEB', size: 30 });
      return;
    }
    s.api.floatText(this.x, this.y - this.radius * 2.4, '¡Escudo de energía destruido!', { color: '#FFE082', size: 38 });
    s.cameras.main.shake(300, 0.01);
    if (this.phase === 0) s.time.delayedCall(300, () => !this.dead && this.advancePhase());
  }

  /** Con energía, los rayos matemáticos van a un generador (lo destruyen) */
  absorbMath() {
    const g = this.generators.find((b) => !b.dead);
    if (!g) return false;
    this.boltAt(g.x, g.y);
    this.scene.api.damage(g, g.hp + 50, { type: 'math' });
    return true;
  }

  takeDamage(amount, source = null, point = null) {
    if (this.dead || this.defeating) return false;
    if (this.energyUp()) {
      const now = this.scene.gameTime || 0;
      if (amount > 6 && now - (this.hintAt || 0) > 1200) {
        this.hintAt = now;
        this.scene.api.burst('spark', point ? point.x : this.x, point ? point.y : this.y, 6, 0x64ffda);
        this.scene.api.floatText(this.x, this.y - this.radius * 2, '¡Escudo! Rompe los generadores', { color: '#A7FFEB', size: 30 });
      }
      return false;
    }
    return super.takeDamage(amount, source, point);
  }

  statusText() {
    const n = this.generators.filter((b) => !b.dead).length;
    if (n) return { text: `Generadores: ${n} · ¡Rómpelos!`, color: '#A7FFEB' };
    if (this.phase >= 3) return { text: '¡Núcleo expuesto! Dale en el pecho', color: '#FFE082' };
    if (this.phase === 2) return { text: 'Lluvia de meteoritos · Tabla del 11', color: '#FFCC80' };
    return { text: 'Rayos láser · ¡Ataca al mech!', color: '#E0F7FA' };
  }

  questionSubtitle() {
    if (this.energyUp()) return '¡Acierta y tu rayo romperá un generador!';
    if (this.phase >= 3) return '¡Núcleo al aire! Cada acierto es un golpe doble';
    return '¡Acierta para lanzar un golpe matemático!';
  }

  // ------------------------------------------------------------------ fases
  onPhase(i) {
    const s = this.scene;
    s.api.burst('spark', this.x, this.y - this.radius, 20, 0x64ffda);
    if (i >= 3) {
      // núcleo expuesto: punto débil en el pecho y golpes matemáticos dobles
      const c = this.cfg.core;
      const uv = artUV(this, c, c.proc);
      const p = texPoint(this, uv.u, uv.v);
      this.weakPoints = [{ dx: (p.x - this.x) / this.radius, dy: (p.y - this.y) / this.radius, r: c.r, mult: c.mult }];
      this.mathDamageMult = 1.5;
      s.api.burst('star', p.x, p.y, 14, 0xffe082);
    }
  }

  /** Racha de 3 (3, 6…): también revienta los generadores que queden */
  onAnswer(info) {
    super.onAnswer(info);
    if (this.dead || !info.correct || !this.energyUp()) return;
    const k = this.cfg.streakToBreak;
    if (info.streak > 0 && info.streak % k === 0) {
      this.scene.api.floatText(this.x, this.y - this.radius * 2.6, '¡Racha! Generadores fuera', { color: '#FFE082', size: 34 });
      for (const g of this.generators) if (!g.dead) this.scene.api.damage(g, g.hp + 50, { type: 'math' });
    }
  }

  dropMeteor(x, y) {
    AudioManager.play('boss_meteor', { intensity: 1 });
    dropFromSky(this, 'fx_boss_meteor', x, y, {
      fromDx: 320,
      fromDy: -820,
      ms: 720,
      scale: 0.9,
      faceDir: false,
      onHit: (tx, ty) => this.scene.api.explode(tx, ty, { radius: 80, force: 10, damage: 80, source: 'boss', tint: 0xff9100, tag: { id: 'emperor' } }),
    });
  }

  onAttackStart() {
    this.scene.tweens.add({ targets: this, animOffsetY: 8, duration: 200, yoyo: true });
  }

  onIntro() {
    const s = this.scene;
    AudioManager.play('boss_energy', { intensity: 1 });
    for (const g of this.generators) s.api.burst('spark', g.x, g.y, 12, 0x64ffda);
    if (this.lowGravSet) s.time.delayedCall(600, () => Telegraph.banner(s, '¡Arena de gravedad baja!', { size: 40, y: 380, ms: 1300, color: '#A7FFEB', stroke: '#004D40' }));
  }

  update(time, dt) {
    keepUpright(this);
    super.update(time, dt);
    // los generadores flotan con un leve vaivén (solo el dibujo)
    for (const g of this.generators) if (!g.dead && g.sprite && g.sprite.scene) g.sprite.y = g.y + Math.sin(time * 0.003 + g.x) * 4;
  }

  /** Cúpula de energía y cables de los generadores */
  drawFx(time) {
    super.drawFx(time);
    if (this.dead) return;
    const g = this.fxG;
    if (this.energyUp()) {
      const p = 0.5 + 0.5 * Math.sin(time * 0.006);
      const cx = this.x,
        cy = this.y - this.radius * 0.45,
        r = this.radius * 1.75;
      g.fillStyle(0x64ffda, 0.1 + 0.06 * p).fillCircle(cx, cy, r);
      g.lineStyle(5, 0xa7ffeb, 0.6 + 0.3 * p).strokeCircle(cx, cy, r);
      // celdas hexagonales de la cúpula
      g.lineStyle(2, 0xa7ffeb, 0.35);
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2 + time * 0.0004;
        g.lineBetween(cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55, cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      g.strokeCircle(cx, cy, r * 0.55);
      // cables de energía (zigzag) desde cada generador
      for (const gen of this.generators) {
        if (gen.dead) continue;
        const x0 = gen.x,
          y0 = gen.sprite ? gen.sprite.y - 26 : gen.y;
        g.lineStyle(4, 0x64ffda, 0.7 + 0.3 * Math.random());
        g.beginPath();
        g.moveTo(x0, y0);
        for (let i = 1; i <= 6; i++) {
          const t = i / 6;
          g.lineTo(x0 + (cx - x0) * t + (i < 6 ? (Math.random() - 0.5) * 18 : 0), y0 + (cy - y0) * t + (i < 6 ? (Math.random() - 0.5) * 18 : 0));
        }
        g.strokePath();
      }
    }
    if (this.phase >= 3) {
      // núcleo brillante
      const c = this.cfg.core;
      const uv = artUV(this, c, c.proc);
      const p = texPoint(this, uv.u, uv.v);
      const k = 0.5 + 0.5 * Math.sin(time * 0.012);
      g.fillStyle(0xffe082, 0.25 + 0.25 * k).fillCircle(p.x, p.y, this.radius * 0.38 * (0.9 + 0.2 * k));
    }
  }

  onDefeated() {
    const s = this.scene;
    for (const gen of this.generators) if (!gen.dead && s.destruction) s.destruction.breakBlock(gen, { source: { type: 'boss', id: 'emperor' } });
    // explosiones del mech y el piloto huye en su cápsula
    for (let i = 0; i < 5; i++) s.time.delayedCall(250 + i * 230, () => s.api.burst('fire', this.x + Phaser.Math.Between(-70, 70), this.y + Phaser.Math.Between(-90, 30), 10, 0xff9100));
    s.time.delayedCall(1250, () => {
      if (!s.sys.isActive()) return;
      const pod = s.add.image(this.x, this.y - this.radius * 1.4, 'fx_emperor_pod').setDepth(DEPTHS.fx + 3).setScale(0.8);
      s.tweens.add({
        targets: pod,
        x: this.x + 520,
        y: -160,
        angle: 25,
        duration: 1500,
        ease: 'Quad.easeIn',
        onUpdate: () => Math.random() < 0.7 && s.api.burst('fire', pod.x - 10, pod.y + 40, 1, 0xffab40),
        onComplete: () => pod.destroy(),
      });
      s.api.floatText(this.x, this.y - this.radius * 2.4, '¡Huye en su cápsula!', { color: '#FFE082', size: 40 });
    });
  }
}

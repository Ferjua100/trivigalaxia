// REY DE LOS ENEMIGOS — jefe 'king' (nivel 4-10). Dueño: agente bosses-a.
// Gremlin rey gigante con armadura dorada (textura boss_armoredking; respaldo procedural en bossesA.js).
//
// Cómo se le gana (estrategia, nunca castiga):
//  - 3 ESCUDOS GIRATORIOS (boss_king_shield) orbitan a su alrededor y paran los golpes que llegan por
//    su lado: hay que esperar el HUECO entre escudos (puntería y ritmo) o romperlos a golpes.
//  - Mientras quede un escudo, cada RAYO MATEMÁTICO lo para un escudo (y lo agrieta a la mitad).
//  - RACHA de 3 aciertos (3, 6, 9…) → ¡todos los escudos caen! Un fallo le deja recuperar uno (sin daño).
//  - Fase 2 "La guardia real": recupera los escudos (giran más rápido) e INVOCA gremlins con casco.
//  - Fase 3 "Furia real": solo pregunta la TABLA DEL 8 y hace temblar el suelo (sin daño).
//  Al vencerle, sus guardias huyen (desaparecen) y la corona sale volando.
import BossBase, { bossTheme } from './BossBase.js';
import AudioManager from '../../core/AudioManager.js';
import * as Telegraph from '../../ui/Telegraph.js';
import { DEPTHS, GROUND_Y } from '../../config/constants.js';

AudioManager.registerMusic(
  'bossKing',
  bossTheme({
    root: 55,
    scale: [0, 2, 4, 5, 7, 8, 11],
    bpm: 132,
    drums: 'march',
    bassType: 'sawtooth',
    leadType: 'square',
    prog: [0, 3, 4, 0],
    bass: [0, null, 0, null, 4, null, 4, null, 0, null, 0, 2, 4, null, 5, null],
    lead: [7, null, 7, 9, 11, null, 9, null, 7, null, 4, null, 7, null, null, null, 11, null, 11, 12, 14, null, 12, null, 11, null, 9, null, 7, null, null, null],
  }),
);
AudioManager.registerSfx('boss_shield', function (k) {
  this.tone({ freq: 520, to: 980, dur: 0.18, type: 'square', vol: 0.08 * k });
  this.tone({ freq: 780, to: 1300, dur: 0.22, type: 'triangle', vol: 0.1 * k, delay: 0.05 });
});
AudioManager.registerSfx('boss_roar', function (k) {
  this.tone({ freq: 160, to: 70, dur: 0.6, type: 'sawtooth', vol: 0.12 * k });
  this.noise({ dur: 0.6, vol: 0.15 * k, filter: 'lowpass', freq: 800, to: 200 });
});

const SHIELDS = ['escudo1', 'escudo2', 'escudo3'];

export default class KingBoss extends BossBase {
  static bossId = 'king';
  static config = {
    name: 'REY DE LOS ENEMIGOS',
    title: '¡Espera el hueco entre sus escudos!',
    // INTEGRACIÓN 2.0: arte propio del Rey acorazado (boss_armoredking, sin los escudos pintados: los
    // escudos son las piezas GIRATORIAS de abajo). El v1 boss_king queda intacto para 1-5 y 1-10.
    texture: 'boss_armoredking',
    hurtTexture: 'boss_armoredking_hurt',
    color: 0x7e57c2,
    radius: 84,
    hp: 600,
    density: 0.006,
    questionsToDefeat: 6,
    noRotate: true,
    music: 'bossKing',
    streakMode: 'every',
    mercyOnRefill: true,
    guardsFleeOnDefeat: true,
    explosionHitsParts: true,
    maxHitRatio: 0.1,
    maxTurnRatio: 0.18,
    impactScale: 0.35,
    attackEvery: 2,
    counterOnWrong: 'shieldRegen',
    maxSummons: 3,
    summonType: 'helmet',
    introMs: 2000,
    armor: [
      { id: 'escudo1', label: 'Escudo real', angle: 180, arc: 54, hp: 50, spin: 70, explosionMult: 0.5, drawArc: false },
      { id: 'escudo2', label: 'Escudo real', angle: 60, arc: 54, hp: 50, spin: 70, explosionMult: 0.5, drawArc: false },
      { id: 'escudo3', label: 'Escudo real', angle: -60, arc: 54, hp: 50, spin: 70, explosionMult: 0.5, drawArc: false },
    ],
    layers: [
      { key: 'boss_king_shield', part: 'escudo1', orbit: 1.4, scale: 0.42, depth: 2 },
      { key: 'boss_king_shield', part: 'escudo2', orbit: 1.4, scale: 0.42, depth: 2 },
      { key: 'boss_king_shield', part: 'escudo3', orbit: 1.4, scale: 0.42, depth: 2 },
    ],
    phases: [
      { name: 'Escudos reales', until: 0.5, attacks: ['rebuild'] },
      { name: 'La guardia real', until: 0.2, attacks: ['summon', 'rebuild'], banner: '¡La guardia real!' },
      { name: 'Furia real', tables: [8], attacks: ['summon', 'quake'], banner: '¡Furia real! Solo la tabla del 8' },
    ],
    reward: { type: 'cosmetic', id: 'trail_royal' },
  };

  static attacks = {
    // recupera un escudo roto (contraataque no punitivo tras un fallo)
    shieldRegen: {
      target(boss) {
        const p = boss.parts.find((x) => x.broken);
        return p ? { x: boss.x, y: boss.y, radius: boss.radius * 1.5, color: 0xb388ff } : null;
      },
      run(boss) {
        const p = boss.parts.find((x) => x.broken);
        if (!p) return;
        boss.restorePart(p.id, 1);
        AudioManager.play('boss_shield');
        Telegraph.banner(boss.scene, '¡Recupera un escudo!', { size: 40, y: 200, ms: 1000, stroke: '#4A148C' });
      },
    },
    // invoca un guardia con casco (máx. maxSummons); al caer el rey, los guardias desaparecen
    summon: {
      target(boss) {
        if (boss.summoned >= boss.cfg.maxSummons) return null;
        const s = boss.scene;
        for (const dx of [2.4, 3.4, 4.4]) {
          const x = boss.x - boss.radius * dx;
          if (x < 1150) break;
          if (!s.api.enemiesInRadius(x, GROUND_Y - 40, 70).length && !s.api.blocksInRadius(x, GROUND_Y - 40, 50).length) return { x, y: GROUND_Y - 40, radius: 70, color: 0xb388ff };
        }
        return null;
      },
      run(boss, t) {
        boss.summoned++;
        boss.scene.api.spawnEnemy({ type: boss.cfg.summonType, x: t.x, y: GROUND_Y - 33 }, { anim: 'portal', onCreated: (e) => boss.minions.push(e) });
        AudioManager.play('boss_roar', { intensity: 0.7 });
        Telegraph.banner(boss.scene, '¡Llama a su guardia real!', { size: 40, y: 200, ms: 1100, stroke: '#4A148C' });
      },
    },
  };

  init() {
    this.minions = [];
  }

  /** tras un fallo: recupera un escudo solo uno de cada dos fallos (el otro, un muro de piedra) */
  chooseCounter() {
    this.counterToggle = !this.counterToggle;
    return this.counterToggle && this.parts.some((p) => p.broken) ? 'shieldRegen' : 'rebuild';
  }

  shieldsLeft() {
    return this.parts.filter((p) => !p.broken).length;
  }

  statusText() {
    const n = this.shieldsLeft();
    if (n) return { text: `Escudos: ${n}`, color: '#D1C4E9' };
    return { text: '¡Sin escudos! ¡Ahora!', color: '#FFE082' };
  }

  questionSubtitle() {
    if (this.shieldsLeft()) return '¡Acierta 3 seguidas para tirar todos sus escudos!';
    return '¡Acierta para lanzar un golpe matemático!';
  }

  /** Con escudos, el rayo lo para el escudo más alto (y lo agrieta a la mitad) */
  absorbMath() {
    const live = this.parts.filter((p) => !p.broken);
    if (!live.length) return false;
    // el más cercano a "arriba" (-90°)
    live.sort((a, b) => Math.abs(Phaser.Math.Angle.ShortestBetween(a.angle, -90)) - Math.abs(Phaser.Math.Angle.ShortestBetween(b.angle, -90)));
    const p = live[0];
    const l = this.layerFor(p.id);
    const x = l ? l.sprite.x : this.x,
      y = l ? l.sprite.y : this.y - this.radius;
    this.boltAt(x, y);
    AudioManager.play('boss_shield');
    const broke = this.damagePart(p, p.maxHp * 0.5 + 0.01, { type: 'math' });
    this.scene.api.floatText(x, y - 50, broke ? '¡Escudo roto!' : '¡Un escudo para el rayo!', { color: '#D1C4E9', size: 30 });
    return true;
  }

  /** escudo agrietado: cambia el dibujo */
  damagePart(part, amount, source, point) {
    const broke = super.damagePart(part, amount, source, point);
    const l = this.layers.find((x) => x.part === part.id);
    if (l && !broke && part.hp < part.maxHp * 0.6) l.sprite.setTexture('boss_king_shield_cracked');
    return broke;
  }

  restorePart(id, ratio) {
    const ok = super.restorePart(id, ratio);
    const l = this.layers.find((x) => x.part === id);
    if (l && ok) {
      l.sprite.setTexture('boss_king_shield');
      // vuelve a su hueco: reparto uniforme respecto a los demás escudos vivos
      const p = this.partById(id);
      const others = this.parts.filter((x) => x !== p && !x.broken);
      if (others.length) p.angle = others[0].angle + 120 * (SHIELDS.indexOf(id) - SHIELDS.indexOf(others[0].id));
    }
    return ok;
  }

  onPartBroken() {
    AudioManager.play('glass', { intensity: 1 });
  }

  onStreakBreak() {
    Telegraph.banner(this.scene, '¡Racha! ¡Escudos al suelo!', { size: 46, y: 200, ms: 1200, color: '#FFE082' });
  }

  onIntro() {
    const s = this.scene;
    AudioManager.play('boss_roar', { intensity: 1 });
    // los escudos aparecen girando desde el rey
    this.layers.forEach((l, i) => {
      if (!l.part) return;
      l.pop = 0.01;
      s.tweens.add({ targets: l, pop: 1, delay: 150 + i * 220, duration: 420, ease: 'Back.easeOut', onStart: () => AudioManager.play('boss_shield') });
    });
  }

  onPhase(i) {
    const s = this.scene;
    if (i === 1) {
      // vuelven todos los escudos y giran más rápido
      s.time.delayedCall(500, () => {
        if (this.dead) return;
        SHIELDS.forEach((id) => this.restorePart(id, 1));
        this.parts.forEach((p, k) => {
          p.spin = 100;
          p.angle = 180 + k * 120;
        });
        AudioManager.play('boss_shield');
        Telegraph.banner(s, '¡Sus escudos vuelven y giran más rápido!', { size: 38, y: 300, ms: 1300, stroke: '#4A148C' });
      });
    }
    if (i === 2) {
      this.sprite.setTint(0xffab91);
      s.time.delayedCall(500, () => !this.dead && this.sprite.clearTint());
      AudioManager.play('boss_roar', { intensity: 1 });
    }
  }

  // derrota: la corona sale volando y los guardias invocados desaparecen
  onDefeated() {
    const s = this.scene;
    const top = this.y - this.radius * 1.9;
    const cr = s.add.image(this.x - 6, top, 'boss_king_crown').setDepth(DEPTHS.fx + 2).setScale(0.8);
    s.tweens.add({ targets: cr, y: top - 260, angle: 540, duration: 900, ease: 'Quad.easeOut' });
    s.tweens.add({ targets: cr, y: GROUND_Y - 30, x: this.x + 160, delay: 900, duration: 700, ease: 'Bounce.easeOut' });
    s.time.delayedCall(2600, () => cr.scene && s.tweens.add({ targets: cr, alpha: 0, duration: 400, onComplete: () => cr.destroy() }));
    s.time.delayedCall(700, () => {
      for (const e of this.minions) if (!e.dead && s.destruction) s.destruction.killEnemy(e);
      if (this.minions.some((e) => e.dead)) s.api.floatText(this.x - 200, this.y - 120, '¡La guardia huye!', { color: '#D1C4E9', size: 30 });
    });
  }
}

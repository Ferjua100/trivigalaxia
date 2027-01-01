// REY DE LAS SOMBRAS — jefe 'shadowKing' (jefe final del mundo 7). Dueño: agente bosses-b.
//
// Cómo se le gana (estrategia para 8-9 años, nunca castiga):
//  - Es GIGANTE. Fase 1 "La sombra gigante": llama a AYUDANTES de sombra (fantasma / murciélago del mundo 7)
//    y levanta MUROS de sombra delante de él (solo decorado que se puede romper).
//  - Fase 2 "Rey invisible": se vuelve INVISIBLE (apenas se ve). Tras cada ACIERTO su SILUETA brilla hasta
//    el final del disparo: ¡es el momento de apuntar! A veces se mueve a escondidas (anillo de aviso).
//  - ESCUDOS MÁGICOS de anillos (fases 2 y 3): cada acierto rompe UN anillo; una RACHA de 3 aciertos los
//    rompe TODOS a la vez; las explosiones (TNT) también quitan anillos.
//  - Fase 3 "Furia de las sombras": solo pregunta la TABLA DEL 9.
//  - Un fallo solo levanta un muro de sombra (no castiga ni regenera escudos).
//  Al vencerle, sus ayudantes y muros se desvanecen y su corona sale volando.
import BossBase, { bossTheme } from './BossBase.js';
import AudioManager from '../../core/AudioManager.js';
import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import * as Telegraph from '../../ui/Telegraph.js';
import { ENEMIES } from '../../data/enemies.js';
import { DEPTHS, GROUND_Y } from '../../config/constants.js';
import { keepUpright } from './RobotBoss.js';
import { summonMinions, firstType } from './ShadowLordBoss.js';

AudioManager.registerMusic(
  'bossShadowKing',
  bossTheme({
    root: 48,
    scale: [0, 1, 3, 5, 7, 8, 10],
    bpm: 118,
    drums: 'march',
    bassType: 'sawtooth',
    leadType: 'sawtooth',
    prog: [0, 0, 5, 1],
    bass: [0, null, 0, 0, null, 0, 1, null, 0, null, 0, 0, null, 3, 2, 1],
    lead: [7, null, null, 8, 7, null, 5, null, 4, null, 5, null, 7, null, null, null, 7, null, null, 8, 10, null, 11, null, 12, null, 11, 10, 8, null, 7, null],
  }),
);
AudioManager.registerMusic(
  'bossShadowKing2',
  bossTheme({
    root: 48,
    scale: [0, 1, 3, 5, 7, 8, 10],
    bpm: 146,
    drums: 'rock',
    bassType: 'sawtooth',
    leadType: 'square',
    prog: [0, 5, 1, 4],
    bass: [0, 0, 7, 0, 0, 7, 1, 0, 0, 0, 7, 0, 3, 2, 1, 0],
    lead: [14, null, 12, 11, 12, null, 10, null, 8, null, 7, null, 8, 10, 11, null, 12, null, 14, null, 15, 14, 12, null, 11, null, 10, null, 7, null, null, null],
  }),
);
AudioManager.registerSfx('boss_king_roar', function (k) {
  this.tone({ freq: 140, to: 60, dur: 0.9, type: 'sawtooth', vol: 0.14 * k });
  this.noise({ dur: 0.9, vol: 0.14 * k, filter: 'lowpass', freq: 700, to: 200 });
});
AudioManager.registerSfx('boss_ring_break', function (k) {
  this.tone({ freq: 1500, to: 600, dur: 0.35, type: 'triangle', vol: 0.12 * k });
  this.noise({ dur: 0.3, vol: 0.12 * k, filter: 'highpass', freq: 2500 });
});

const MINION_TYPES = [
  ['ghost', 'flyer'],
  ['bat', 'sneaky'],
];

export default class ShadowKingBoss extends BossBase {
  static bossId = 'shadowKing';
  static config = {
    name: 'REY DE LAS SOMBRAS',
    title: '¡Una racha de 3 aciertos rompe su magia!',
    texture: 'boss_shadowking',
    hurtTexture: 'boss_shadowking_hurt',
    color: 0x7c4dff,
    radius: 104,
    spriteScale: 1.4,
    hp: 900,
    density: 0.005,
    questionsToDefeat: 6,
    noRotate: true,
    music: 'bossShadowKing',
    guardsFleeOnDefeat: true, // INTEGRACIÓN 2.0: al caer el jefe huye su guardia (vencer al jefe gana el nivel)
    streakMode: 'every',
    maxHitRatio: 0.1,
    maxTurnRatio: 0.15,
    impactScale: 0.35,
    attackEvery: 2,
    counterOnWrong: 'shadowWall',
    introMs: 2600,
    maxWalls: 2,
    maxMinions: 2,
    // escudo mágico de ANILLOS: un acierto quita uno; la racha o una explosión, también (la racha, todos)
    shield: { hp: 2, breakBy: ['explosion', 'streak'], regen: false },
    phases: [
      { name: 'La sombra gigante', until: 0.66, attacks: ['minions', 'shadowWall'] },
      { name: 'Rey invisible', until: 0.33, attacks: ['vanish', 'minions'], shield: true, invisible: true, banner: '¡Se vuelve invisible! Acierta y verás su silueta' },
      { name: 'Furia de las sombras', tables: [9], attacks: ['minions', 'vanish', 'shadowWall'], shield: true, invisible: true, music: 'bossShadowKing2', banner: '¡Furia de las sombras! Solo la tabla del 9' },
    ],
    reward: { type: 'cosmetic', id: 'acc_wings' },
  };

  static attacks = {
    // ayudantes de sombra (hasta 2 vivos)
    minions: {
      extraMs: 400,
      target(boss) {
        boss.minions = (boss.minions || []).filter((e) => !e.dead);
        if (boss.minions.length >= boss.cfg.maxMinions) return null;
        const d = ENEMIES[firstType(MINION_TYPES[0])];
        const spot = boss.findMinionSpot(!!d.ignoreGravity, d.radius || 30);
        return spot ? { x: spot.x, y: spot.y, radius: 80, color: 0xb388ff } : null;
      },
      run(boss) {
        const n = summonMinions(boss, MINION_TYPES, { max: boss.cfg.maxMinions, count: 2 });
        if (n) Telegraph.banner(boss.scene, n > 1 ? '¡Llama a sus sombras ayudantes!' : '¡Llama a una sombra ayudante!', { size: 40, y: 200, ms: 1100, stroke: '#311B92' });
      },
    },
    // muro de sombra delante del rey (barrera rompible)
    shadowWall: {
      target(boss) {
        boss.walls = (boss.walls || []).filter((w) => !w.dead);
        if (boss.walls.length >= boss.cfg.maxWalls) return null;
        for (let k = 0; k < 14; k++) {
          const x = boss.x - boss.radius * 1.6 - k * 40;
          if (x < 1150) break;
          const y = GROUND_Y - 76;
          if (boss.isSpotFree(x, y, 28) && !boss.scene.api.enemiesInRadius(x, y, 60).length && !boss.scene.api.blocksInRadius(x, y, 50).length) return { x, y, radius: 80, color: 0x7c4dff };
        }
        return null;
      },
      run(boss, t) {
        PlaceholderFactory.ensure(boss.scene, 'fx_shadow_barrier');
        boss.scene.api.createBarrier(
          { x: t.x, y: t.y, w: 44, h: 150, hp: 90, m: 'stone', texture: 'fx_shadow_barrier', static: true, tag: 'boss_shadowwall' },
          { onCreated: (b) => boss.walls.push(b) },
        );
        boss.scene.api.burst('dust', t.x, GROUND_Y - 10, 14, 0x311b92);
        Telegraph.banner(boss.scene, '¡Muro de sombra!', { size: 40, y: 200, ms: 1000, stroke: '#311B92' });
      },
    },
    // invisible, se mueve a escondidas a otro sitio del suelo (anillo de aviso donde aparecerá)
    vanish: {
      extraMs: 900,
      target(boss) {
        const R = boss.radius;
        const xs = [];
        for (let x = boss.home.x - 260; x <= Math.min(2220, boss.home.x + 160); x += 40) if (Math.abs(x - boss.x) > 120) xs.push(x);
        xs.sort(() => Math.random() - 0.5);
        for (const x of xs) {
          const y = GROUND_Y - R - 1;
          if (boss.isSpotFree(x, y - 4, R - 4)) return { x, y, radius: R * 1.1, color: 0x7c4dff };
        }
        // sin sitio libre: se esconde donde está (sigue siendo invisible hasta el próximo acierto)
        return { x: boss.x, y: boss.y, radius: R * 1.1, color: 0x7c4dff, stay: true };
      },
      run(boss, t) {
        boss.revealUntil = 0;
        AudioManager.play('boss_teleport', { intensity: 0.8 });
        boss.scene.api.burst('dust', boss.x, boss.y, 24, 0x311b92);
        if (t.stay) {
          Telegraph.banner(boss.scene, '¡Se esconde entre las sombras!', { size: 40, y: 200, ms: 1100, stroke: '#311B92' });
          return;
        }
        boss.hopTo(t.x, t.y, { ms: 800, height: 140 });
        Telegraph.banner(boss.scene, '¡Se mueve entre las sombras!', { size: 40, y: 200, ms: 1100, stroke: '#311B92' });
      },
    },
  };

  init() {
    this.shield = null; // los anillos llegan en la fase 2
    this.home = { x: this.x, y: this.y };
    this.minions = [];
    this.walls = [];
    this.invisible = false;
    this.revealUntil = 0;
    this.alphaNow = 1;
    PlaceholderFactory.ensure(this.scene, 'fx_shadow_barrier');
    PlaceholderFactory.ensure(this.scene, 'fx_shadow_rune');
    // silueta (pista visible tras un acierto): copia del dibujo teñida de violeta, detrás del jefe
    this.outline = this.scene.add.image(this.x, this.y, this.sprite.texture.key).setDepth(DEPTHS.enemies - 0.2).setAlpha(0).setTintFill(0xd1b3ff).setBlendMode('ADD');
  }

  debugState() {
    return {
      invisible: this.invisible,
      revealed: this.revealed(),
      rings: this.shieldUp() ? this.shield.hp : 0,
      minions: (this.minions || []).filter((e) => !e.dead).length,
      walls: (this.walls || []).filter((w) => !w.dead).length,
      alpha: Math.round(this.alphaNow * 100) / 100,
    };
  }

  revealed() {
    return (this.scene.gameTime || 0) < this.revealUntil;
  }

  statusText() {
    if (this.shieldUp()) return { text: `Anillos mágicos: ${this.shield.hp} · ¡Racha de 3 los rompe!`, color: '#E1BEE7' };
    if (this.invisible && !this.revealed()) return { text: 'Invisible · Acierta para ver su silueta', color: '#B39DDB' };
    if (this.invisible) return { text: '¡Se ve su silueta! ¡Dispara!', color: '#FFE082' };
    return { text: 'Cuidado con sus sombras ayudantes', color: '#D1C4E9' };
  }

  questionSubtitle() {
    if (this.shieldUp()) return this.shield.hp > 1 ? '¡Cada acierto rompe un anillo mágico!' : '¡Acierta para romper el último anillo!';
    if (this.invisible) return '¡Acierta y su silueta brillará!';
    return '¡Acierta para lanzar un golpe matemático!';
  }

  // ------------------------------------------------------------------ escudo de anillos
  raiseShield(silent = false) {
    super.raiseShield(true);
    if (!silent && this.shield) Telegraph.banner(this.scene, '¡Anillos mágicos!', { size: 40, y: 200, ms: 1000, stroke: '#311B92' });
  }

  /** Un acierto quita UN anillo (el último lo rompe del todo, como en BossBase) */
  mathStrike() {
    if (this.dead || this.defeating) return false;
    if (this.shieldUp() && this.shield.hp > 1) {
      this.shield.hp -= 1;
      this.boltAt(this.x, this.y);
      AudioManager.play('boss_ring_break', { intensity: 1 });
      this.scene.api.burst('spark', this.x, this.y, 18, 0xea80fc);
      this.scene.api.floatText(this.x, this.y - this.radius * 1.9, `¡Un anillo menos! Quedan ${this.shield.hp}`, { color: '#EA80FC', size: 32 });
      return false;
    }
    return super.mathStrike();
  }

  breakShield(why = '') {
    if (!this.shieldUp()) return;
    AudioManager.play('boss_ring_break', { intensity: 1 });
    super.breakShield(why);
  }

  // ------------------------------------------------------------------ huecos para ayudantes
  findMinionSpot(flying, r, taken = []) {
    for (let k = 0; k < 16; k++) {
      const x = Phaser.Math.Clamp(this.x - this.radius * 1.8 - k * 45, 1150, 2250);
      const y = flying ? Phaser.Math.Clamp(this.y - this.radius * 1.2 - (k % 3) * 45, 260, GROUND_Y - 140) : GROUND_Y - r - 2;
      if (taken.some((t) => Math.hypot(t.x - x, t.y - y) < r * 2 + 30)) continue;
      if (this.isSpotFree(x, y, r + 8) && !this.scene.api.enemiesInRadius(x, y, r + 50).length) return { x, y };
    }
    return null;
  }

  // ------------------------------------------------------------------ ganchos del bus
  onAnswer(info) {
    super.onAnswer(info);
    if (this.dead || !info.correct || !this.invisible) return;
    // la luz del acierto descubre su silueta hasta el final del disparo
    this.revealUntil = (this.scene.gameTime || 0) + 60000;
    this.scene.time.delayedCall(700, () => !this.dead && this.scene.api.floatText(this.x, this.y - this.radius * 2.1, '¡Ahí está!', { color: '#FFE082', size: 34 }));
  }

  onTurnResolved() {
    if (!this.dead) this.revealUntil = Math.min(this.revealUntil, (this.scene.gameTime || 0) + 300);
    return super.onTurnResolved();
  }

  onPhase(i, ph) {
    const s = this.scene;
    AudioManager.play('boss_king_roar', { intensity: 1 });
    if (ph.invisible && !this.invisible) {
      this.invisible = true;
      s.api.burst('dust', this.x, this.y, 30, 0x311b92);
    }
  }

  onStreakBreak() {
    this.scene.api.floatText(this.x, this.y - this.radius * 2.3, '¡Magia rota! ¡Racha!', { color: '#FFE082', size: 36 });
  }

  onIntro() {
    const s = this.scene;
    AudioManager.play('boss_king_roar', { intensity: 1 });
    // surge de las sombras: crece desde el suelo
    const sp = this.sprite;
    this.introGrow = { k: 0.2 };
    s.tweens.add({ targets: this.introGrow, k: 1, duration: 900, ease: 'Back.easeOut' });
    for (let i = 0; i < 5; i++) s.time.delayedCall(i * 140, () => s.api.burst('dust', this.x + Phaser.Math.Between(-80, 80), GROUND_Y - 20, 10, 0x311b92));
    void sp;
  }

  skipIntro() {
    super.skipIntro();
    this.introGrow = null;
  }

  // ------------------------------------------------------------------ por frame
  update(time, dt) {
    keepUpright(this);
    super.update(time, dt);
    if (this.dead) return;
    const sp = this.sprite;
    if (this.introGrow && this.introGrow.k < 1) sp.setScale(sp.scaleX * this.introGrow.k, sp.scaleY * this.introGrow.k);
    // invisibilidad: casi transparente; tras un acierto, silueta brillante
    const rev = this.revealed();
    const target = !this.invisible ? 1 : rev ? 0.55 : 0.07;
    this.alphaNow += (target - this.alphaNow) * Math.min(1, dt / 160);
    sp.setAlpha(this.alphaNow);
    const o = this.outline;
    if (o && o.scene) {
      if (o.texture.key !== sp.texture.key) o.setTexture(sp.texture.key);
      o.setOrigin(sp.originX, sp.originY).setPosition(sp.x, sp.y).setRotation(sp.rotation).setScale(sp.scaleX * 1.05, sp.scaleY * 1.04);
      const pulse = 0.5 + 0.5 * Math.sin(time * 0.006);
      o.setAlpha(!this.invisible ? 0 : rev ? 0.45 + 0.25 * pulse : 0.05 + 0.04 * pulse);
    }
  }

  /** Anillos mágicos (en vez de la burbuja azul de BossBase) */
  drawFx(time) {
    const g = this.fxG;
    g.clear();
    if (this.dead) return;
    const vis = this.invisible && !this.revealed() ? 0.35 : 1;
    if (this.shieldUp()) {
      const n = this.shield.hp;
      for (let i = 0; i < n; i++) {
        const r = this.radius * (1.3 + i * 0.18);
        const rot = time * 0.0012 * (i % 2 ? -1 : 1);
        g.fillStyle(0x7c4dff, 0.06 * vis).fillCircle(this.x, this.y - this.radius * 0.15, r);
        g.lineStyle(6, 0xb388ff, 0.75 * vis).strokeCircle(this.x, this.y - this.radius * 0.15, r);
        // runas que giran
        for (let k = 0; k < 6; k++) {
          const a = rot + (k * Math.PI) / 3;
          const rx = this.x + Math.cos(a) * r,
            ry = this.y - this.radius * 0.15 + Math.sin(a) * r;
          g.fillStyle(0xea80fc, 0.9 * vis).fillCircle(rx, ry, 7);
          g.lineStyle(2, 0xffffff, 0.8 * vis).strokeCircle(rx, ry, 7);
        }
      }
    }
    if (this.isInvulnerable) g.lineStyle(6, 0xffffff, 0.5 + 0.3 * Math.sin(time * 0.02)).strokeCircle(this.x, this.y, this.radius * 1.3);
  }

  onDefeated() {
    const s = this.scene;
    this.invisible = false;
    if (this.outline && this.outline.scene) s.tweens.add({ targets: this.outline, alpha: 0, duration: 300 });
    this.sprite.setAlpha(1);
    s.time.delayedCall(400, () => s.api.floatText(this.x, this.y - this.radius * 2.3, '¡Las sombras se desvanecen!', { color: '#FFF59D', size: 40 }));
    // corona que sale volando (destellos)
    for (let i = 0; i < 6; i++) s.time.delayedCall(200 + i * 120, () => s.api.burst('star', this.x + i * 20, this.y - this.radius * 1.6 - i * 30, 4, 0xb388ff));
    // ayudantes y muros se desvanecen
    s.time.delayedCall(700, () => {
      for (const e of this.minions || []) if (!e.dead && s.destruction) s.destruction.killEnemy(e);
      for (const w of this.walls || []) if (!w.dead && s.destruction) s.destruction.breakBlock(w, { source: { type: 'boss', id: 'shadowKing' } });
    });
  }

  destroy() {
    if (this.outline && this.outline.scene) this.outline.destroy();
    super.destroy();
  }
}

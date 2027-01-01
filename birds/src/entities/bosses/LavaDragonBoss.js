// DRAGÓN DE LAVA — jefe 'lavaDragon' (nivel 5-10). Dueño: agente bosses-a.
//
// Cómo se le gana (estrategia, nunca castiga):
//  - VUELA sobre su fortaleza: en el aire sus escamas le protegen (golpes físicos ×0,35 y rayos
//    matemáticos a medias).
//  - ATERRIZA A DESCANSAR (cada pocos turnos, con aviso grande): ¡VENTANA VULNERABLE! Su panza de lava
//    brilla (punto débil ×2) y los rayos hacen ×1,5. Ronca "Zzz".
//  - BOLAS DE FUEGO (aviso con flecha): rompen partes del escenario (bloques), nunca al jugador.
//    Un FALLO hace que lance una bola de fuego (no punitivo: solo destroza decorado).
//  - Fase 2 "Lluvia de fuego": tres bolas que caen del cielo (avisadas con anillos). Descansa más a menudo.
//  - Fase 3 "Furia volcánica": solo pregunta la TABLA DEL 8.
//  Al vencerle cae en picado y se apaga su lava.
import BossBase, { bossTheme } from './BossBase.js';
import AudioManager from '../../core/AudioManager.js';
import * as Telegraph from '../../ui/Telegraph.js';
import { DEPTHS, GROUND_Y, GAME_W } from '../../config/constants.js';

const M = () => Phaser.Physics.Matter.Matter;

AudioManager.registerMusic(
  'bossDragon',
  bossTheme({
    root: 52,
    scale: [0, 1, 4, 5, 7, 8, 10],
    bpm: 150,
    drums: 'rock',
    bassType: 'sawtooth',
    leadType: 'sawtooth',
    prog: [0, 0, 5, 1],
    bass: [0, 0, null, 0, 0, null, 1, null, 0, 0, null, 0, 3, null, 2, 1],
    lead: [7, null, 8, 7, null, 4, null, null, 7, null, 8, 10, null, 11, 10, 8, 7, null, 8, 7, null, 4, null, 2, 1, null, null, null, 0, null, null, null],
  }),
);
AudioManager.registerSfx('boss_fireball', function (k) {
  this.noise({ dur: 0.6, vol: 0.25 * k, filter: 'lowpass', freq: 2500, to: 300 });
  this.tone({ freq: 300, to: 90, dur: 0.5, type: 'sawtooth', vol: 0.06 * k });
});
AudioManager.registerSfx('boss_wings', function (k) {
  this.noise({ dur: 0.25, vol: 0.12 * k, filter: 'lowpass', freq: 500, to: 150 });
});

export default class LavaDragonBoss extends BossBase {
  static bossId = 'lavaDragon';
  static config = {
    name: 'DRAGÓN DE LAVA',
    title: '¡Ataca cuando aterrice a descansar!',
    texture: 'boss_lavadragon',
    hurtTexture: 'boss_lavadragon_hurt',
    color: 0xff7043,
    radius: 74,
    spriteScale: 1.15,
    hp: 600,
    density: 0.005,
    questionsToDefeat: 6,
    noRotate: true,
    music: 'bossDragon',
    streakMode: 'every',
    mercyOnRefill: true,
    guardsFleeOnDefeat: true,
    maxHitRatio: 0.1,
    maxTurnRatio: 0.18,
    impactScale: 0.35,
    attackEvery: 2,
    counterOnWrong: 'fireball',
    flyHeight: 330, // altura (px sobre el suelo) del vuelo
    introMs: 2300,
    phases: [
      { name: 'Vuelo de fuego', until: 0.6, attacks: ['fireball'], fly: 2, rest: 1 },
      { name: 'Lluvia de fuego', until: 0.3, attacks: ['fireRain', 'fireball'], fly: 1, rest: 1, banner: '¡Lluvia de fuego!' },
      { name: 'Furia volcánica', tables: [8], attacks: ['fireRain', 'fireball'], fly: 1, rest: 1, banner: '¡Furia volcánica! Solo la tabla del 8' },
    ],
    reward: { type: 'cosmetic', id: 'skin_lava' },
  };

  static attacks = {
    // bola de fuego desde la boca hacia un bloque lejos de él (rompe decorado, no al jugador)
    fireball: {
      extraMs: 700,
      target(boss) {
        const t = boss.pickFireTarget([]);
        return t ? { ...t, arrow: true, color: 0xff7043 } : null;
      },
      run(boss, t) {
        boss.shootFireball(t.x, t.y);
      },
    },
    // tres bolas que caen del cielo sobre el escenario (anillos de aviso)
    fireRain: {
      extraMs: 900,
      target(boss) {
        const picks = [];
        for (let i = 0; i < 3; i++) {
          const t = boss.pickFireTarget(picks);
          if (t) picks.push(t);
        }
        if (!picks.length) return null;
        // el anillo principal es el primero; los demás se avisan en run() con sus propios anillos
        boss.rainTargets = picks;
        return { x: picks[0].x, y: picks[0].y, radius: 80, color: 0xff5722 };
      },
      run(boss) {
        const s = boss.scene;
        (boss.rainTargets || []).forEach((t, i) => {
          if (i === 0) boss.dropFireball(t.x, t.y);
          else Telegraph.ring(s, t.x, t.y, 80, { ms: 500 + i * 150, color: 0xff5722, onDone: () => !boss.dead && boss.dropFireball(t.x, t.y) });
        });
        Telegraph.banner(s, '¡Lluvia de fuego!', { size: 42, y: 200, ms: 1100, stroke: '#BF360C' });
      },
    },
  };

  init() {
    // el arte de Higgsfield mira a la derecha: lo volteamos para que mire al tirachinas
    this.artFlip = !this.bodyIsProcedural();
    this.sprite.setFlipX(this.artFlip);
    this.mode = 'rest';
    this.modeTurns = 0;
    this.home = { x: this.x, y: this.y };
    this.zzzAt = 0;
    // brillo de la panza (punto débil visible solo al descansar)
    this.bellyGlow = this.addLayer('boss_lavadragon_glow', { u: 0.62, v: 0.64, scale: 0.55, depth: 1, anim: 'pulse', alpha: 0, proc: { u: 0.47, v: 0.68, scale: 0.5 } });
    this.bellyGlow.sprite.setBlendMode('ADD');
    this.restWeak = { dx: -0.1, dy: 0.15, r: 0.5, mult: 2 };
    this.applyMode();
  }

  debugState() {
    return { mode: this.mode, modeTurns: this.modeTurns, mult: this.mathDamageMult };
  }

  get flying() {
    return this.mode !== 'rest';
  }

  statusText() {
    if (this.mode === 'rest') return { text: '¡Descansa! ¡Es vulnerable!', color: '#FFE082' };
    if (this.mode === 'fly') return { text: 'Volando: escamas protegidas', color: '#FFAB91' };
    return { text: this.mode === 'land' ? 'Aterrizando…' : 'Despegando…', color: '#FFFFFF' };
  }

  questionSubtitle() {
    if (this.mode === 'rest') return '¡Está descansando! Acierta: ¡golpe doble!';
    return '¡En el aire solo le haces medio golpe!';
  }

  /** Ajusta multiplicadores y punto débil según vuele o descanse */
  applyMode() {
    const rest = this.mode === 'rest';
    this.mathDamageMult = rest ? 1.5 : 0.5;
    this.weakPoints = rest ? [this.restWeak] : [];
    if (this.bellyGlow) this.scene.tweens.add({ targets: this.bellyGlow, alpha: rest ? 0.85 : 0, duration: 400 });
  }

  /** Cambia de modo: 'fly' (despega), 'rest' (aterriza) */
  setMode(m) {
    const b = this.body;
    M().Sleeping.set(b, false);
    if (m === 'fly') {
      this.mode = 'takeoff';
      b.ignoreGravity = true;
      this.savedMask = this.savedMask ?? b.collisionFilter.mask;
      b.collisionFilter.mask = 0; // atraviesa la fortaleza al despegar
      AudioManager.play('boss_wings', { intensity: 1 });
      Telegraph.banner(this.scene, '¡Echa a volar!', { size: 42, y: 200, ms: 1000, stroke: '#BF360C' });
    } else {
      this.mode = 'land';
      b.collisionFilter.mask = 0;
      AudioManager.play('boss_wings', { intensity: 0.8 });
      Telegraph.banner(this.scene, '¡Aterriza a descansar! ¡Es tu oportunidad!', { size: 40, y: 200, ms: 1500, color: '#FFE082', stroke: '#BF360C' });
    }
    this.modeTurns = 0;
    this.applyMode();
  }

  flyTarget() {
    return { x: this.home.x - 70, y: GROUND_Y - this.cfg.flyHeight };
  }

  /** Movimiento de vuelo: muelle amortiguado hacia el objetivo; parado del todo al llegar (turno "quieto") */
  update(time, dt) {
    super.update(time, dt);
    if (this.dead) return;
    const b = this.body;
    if (this.mode !== 'rest') {
      const t = this.mode === 'land' ? this.home : this.flyTarget();
      const dx = t.x - b.position.x,
        dy = t.y - b.position.y;
      const d = Math.hypot(dx, dy);
      if (d < 3) {
        M().Body.setVelocity(b, { x: 0, y: 0 });
        M().Body.setPosition(b, { x: t.x, y: t.y });
        if (this.mode === 'takeoff') {
          this.mode = 'fly';
          b.collisionFilter.mask = this.savedMask;
        } else if (this.mode === 'land') {
          this.mode = 'rest';
          b.ignoreGravity = false;
          b.collisionFilter.mask = this.savedMask;
          this.scene.api.burst('dust', b.position.x, b.position.y + this.radius, 14, 0xbcaaa4);
          this.scene.api.shake(180, 0.006);
          this.applyMode();
        }
      } else if (this.mode !== 'fly' || d > 3) {
        const sp = Math.min(this.mode === 'fly' ? 4 : 7, d * 0.08 + 0.6);
        M().Body.setVelocity(b, { x: (dx / d) * sp, y: (dy / d) * sp });
      }
      // aleteo (solo dibujo): rebote vertical
      this.animOffsetY = Math.sin(time * 0.009) * 9;
      if (Math.sin(time * 0.009) > 0.98 && time - (this.lastFlap || 0) > 500) {
        this.lastFlap = time;
        if (this.mode !== 'fly') AudioManager.play('boss_wings', { intensity: 0.4, minGap: 0.3 });
      }
    } else {
      this.animOffsetY = 0;
      // ronquidos
      if (time > this.zzzAt) {
        this.zzzAt = time + 1400;
        const z = this.scene.add
          .text(this.x - 30, this.y - this.radius * 1.4, 'Zzz', { fontFamily: 'Arial', fontStyle: 'bold', fontSize: '30px', color: '#FFFFFF', stroke: '#2B2D42', strokeThickness: 6 })
          .setDepth(DEPTHS.floatText);
        this.scene.tweens.add({ targets: z, y: z.y - 70, x: z.x - 30, alpha: 0, scale: 1.4, duration: 1300, onComplete: () => z.destroy() });
      }
    }
  }

  /** Daño físico: en vuelo sus escamas le protegen */
  takeDamage(amount, source = null, point = null) {
    if (this.mode !== 'rest' && !this.dead) {
      // primero el tope normal por golpe y luego la protección: en vuelo un gran golpe sigue siendo pequeño
      if (this.cfg.maxHitRatio > 0) amount = Math.min(amount, this.maxHp * this.cfg.maxHitRatio);
      amount *= 0.35;
      if (amount > 10 && (this.scene.gameTime || 0) - (this.scaleTxtAt || 0) > 1500) {
        this.scaleTxtAt = this.scene.gameTime || 0;
        this.scene.api.floatText(this.x, this.y - this.radius * 1.5, '¡Sus escamas le protegen!', { color: '#FFAB91', size: 28 });
      }
    }
    return super.takeDamage(amount, source, point);
  }

  /** Ciclo vuelo/descanso por turnos; los ataques solo en vuelo (el contraataque por fallo, siempre) */
  onTurnResolved() {
    if (this.dead || this.defeating) return null;
    const ph = this.phases[this.phase] || {};
    this.modeTurns++;
    const focusX = this.x - GAME_W * 0.6;
    if (this.mode === 'fly' && this.modeTurns >= (ph.fly || 2) && !this.pendingCounter) {
      this.turns++;
      this.setMode('rest');
      return { waitMs: 2000, focusX };
    }
    if (this.mode === 'rest' && this.modeTurns >= (ph.rest || 1) && !this.pendingCounter) {
      this.turns++;
      this.setMode('fly');
      return { waitMs: 1700, focusX };
    }
    return super.onTurnResolved();
  }

  /** boca del dragón (para las bolas de fuego) */
  mouth() {
    const dir = -1; // mira al tirachinas
    return { x: this.x + dir * this.radius * 0.75 + this.animOffsetX, y: this.y - this.radius * 1.05 + this.animOffsetY };
  }

  /** bloque al azar lejos del dragón (y de los ya elegidos); si no hay, un punto del suelo delante */
  pickFireTarget(avoid) {
    const s = this.scene;
    const cand = s.api.blocks().filter((b) => !b.dead && !b.def.static && b.x < this.home.x - 200 && Math.hypot(b.x - this.x, b.y - this.y) > 260 && avoid.every((a) => Math.hypot(a.x - b.x, a.y - b.y) > 120));
    if (cand.length) {
      const b = cand[Math.floor(Math.random() * cand.length)];
      return { x: b.x, y: b.y, radius: 70 };
    }
    const x = Phaser.Math.Between(1200, Math.max(1210, this.home.x - 300));
    if (avoid.some((a) => Math.abs(a.x - x) < 100)) return null;
    return { x, y: GROUND_Y - 20, radius: 70 };
  }

  onAttackStart(id) {
    if (id === 'fireball' || id === 'fireRain') {
      // toma aire: se hincha
      this.scene.tweens.add({ targets: this, animOffsetX: 14, duration: 300, yoyo: true });
    }
  }

  shootFireball(tx, ty) {
    const s = this.scene;
    const m = this.mouth();
    const fb = s.add.image(m.x, m.y, 'fx_fireball').setDepth(DEPTHS.fx + 1).setScale(0.9);
    fb.rotation = Math.atan2(ty - m.y, tx - m.x);
    AudioManager.play('boss_fireball', { intensity: 1 });
    s.api.burst('fire', m.x, m.y, 10);
    s.tweens.add({ targets: fb, x: tx, y: ty, duration: 520, ease: 'Quad.easeIn', onComplete: () => (fb.destroy(), this.fireImpact(tx, ty)) });
  }

  dropFireball(tx, ty) {
    const s = this.scene;
    const fb = s.add.image(tx + 220, ty - 700, 'fx_fireball').setDepth(DEPTHS.fx + 1).setScale(0.8);
    fb.rotation = Math.atan2(700, -220);
    AudioManager.play('boss_fireball', { intensity: 0.7 });
    s.tweens.add({ targets: fb, x: tx, y: ty, duration: 600, ease: 'Quad.easeIn', onComplete: () => (fb.destroy(), this.fireImpact(tx, ty)) });
  }

  /** impacto de fuego: explosión pequeña que solo afecta al escenario cercano + marca quemada */
  fireImpact(x, y) {
    const s = this.scene;
    if (!s.sys.isActive()) return;
    s.api.explode(x, y, { radius: 90, force: 12, damage: 80, source: 'boss', tint: 0xff7043, tag: { id: 'lavaDragon' } });
    const gy = GROUND_Y - 8;
    if (gy - y < 140) {
      const sc = s.add.image(x, gy, 'fx_scorch').setDepth(DEPTHS.blocks - 1).setAlpha(0.9);
      s.tweens.add({ targets: sc, alpha: 0, delay: 5000, duration: 1500, onComplete: () => sc.destroy() });
    }
  }

  /** tregua: baja a descansar (vulnerable) un turno más de lo normal */
  onMercy() {
    if (this.mode !== 'rest' && this.mode !== 'land') this.setMode('rest');
    this.modeTurns = -1;
  }

  onIntro() {
    const s = this.scene;
    AudioManager.play('boss_fireball', { intensity: 1 });
    // llamarada al cielo y despegue
    const m = this.mouth();
    for (let i = 0; i < 4; i++) s.time.delayedCall(i * 120, () => s.api.burst('fire', m.x, m.y - i * 20, 10));
    s.time.delayedCall(500, () => !this.dead && this.setMode('fly'));
  }

  /** Si se salta la intro, despega igualmente */
  skipIntro() {
    super.skipIntro();
    if (this.mode === 'rest' && this.turns === 0 && !this.dead) this.setMode('fly');
  }

  onPhase(i) {
    if (i >= 1) {
      this.sprite.setTint(0xffab91);
      this.scene.time.delayedCall(500, () => !this.dead && this.sprite.clearTint());
    }
  }

  // derrota: cae en picado (si volaba), choca y su lava se apaga
  onDefeated() {
    const s = this.scene;
    const sp = this.sprite;
    const groundY = this.home.y;
    if (this.mode !== 'rest') s.tweens.add({ targets: sp, y: groundY, duration: 700, ease: 'Quad.easeIn', onComplete: () => (s.api.burst('dust', sp.x, groundY + this.radius, 24, 0xbcaaa4), s.api.shake(300, 0.012)) });
    if (this.bellyGlow) s.tweens.add({ targets: this.bellyGlow, alpha: 0, duration: 600 });
    for (let i = 0; i < 6; i++) s.time.delayedCall(300 + i * 200, () => s.api.burst('dust', this.x + Phaser.Math.Between(-60, 60), groundY - 40, 6, 0x555555));
  }
}

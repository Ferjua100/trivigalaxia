// GÓLEM DE PIEDRA — jefe 'golem' (nivel 2-10). Dueño: agente bosses-a.
//
// Cómo se le gana (estrategia para 8-9 años, nunca castiga):
//  1. ARMADURA POR PIEZAS: pecho, casco y dos brazos son capas separadas que se rompen por separado.
//     - El PECHO tapa el núcleo (gremlin morado): mientras esté entero, los golpes físicos y los rayos
//       matemáticos se los lleva él (cada acierto lo agrieta un 50 %: con 2 aciertos cae aunque no se apunte).
//     - Las EXPLOSIONES (TNT, Bum) dañan TODAS las piezas a la vez y ×2,5: ¡muy eficaces!
//     - CASCO roto → aparece un PUNTO DÉBIL en la cabeza (×2) y el gólem queda aturdido (salta un ataque).
//     - Mientras le quede un BRAZO puede lanzar rocas (crea muros) y RECOMPONER su pecho (máx. 2 veces).
//  2. NÚCLEO al descubierto (fase 2): los aciertos ya le quitan vida (1/5 por acierto).
//  3. Fase 3 "Furia de piedra": terremotos (sin daño) y más rocas.
//  Racha de 3 aciertos (3, 6, 9…) → toda la armadura cae de golpe.
import BossBase, { bossTheme } from './BossBase.js';
import AudioManager from '../../core/AudioManager.js';
import * as Telegraph from '../../ui/Telegraph.js';
import { DEPTHS, GROUND_Y } from '../../config/constants.js';

// música propia: marcha pesada y grave (registrada al cargar el módulo)
AudioManager.registerMusic(
  'bossGolem',
  bossTheme({
    root: 50,
    scale: [0, 2, 3, 5, 7, 8, 10],
    bpm: 112,
    drums: 'march',
    bassType: 'square',
    leadType: 'triangle',
    prog: [0, 0, 5, 4],
    bass: [0, null, 0, null, 0, 0, null, 2, 0, null, 0, null, 4, null, 3, null],
    lead: [7, null, 9, null, 10, null, 9, 7, null, null, 5, null, 7, null, null, null, 7, null, 9, null, 11, null, 12, 11, 10, null, 9, null, 7, null, null, null],
  }),
);
AudioManager.registerSfx('boss_rock', function (k) {
  this.noise({ dur: 0.45, vol: 0.4 * k, filter: 'lowpass', freq: 600, to: 120 });
  this.tone({ freq: 90, to: 40, dur: 0.4, type: 'sine', vol: 0.4 * k });
});

const CHEST = 'pecho';
const ARMS = ['brazo_izq', 'brazo_der'];

export default class GolemBoss extends BossBase {
  static bossId = 'golem';
  static config = {
    name: 'GÓLEM DE PIEDRA',
    title: '¡Rompe su armadura pieza a pieza!',
    texture: 'boss_golem',
    hurtTexture: 'boss_golem_hurt',
    color: 0x8d6e63,
    radius: 82,
    spriteScale: 1.12,
    hp: 600,
    density: 0.005,
    questionsToDefeat: 5,
    noRotate: true,
    music: 'bossGolem',
    streakMode: 'every',
    mercyOnRefill: true,
    guardsFleeOnDefeat: true,
    explosionHitsParts: true,
    maxHitRatio: 0.1,
    maxTurnRatio: 0.18,
    impactScale: 0.35,
    rebuildMaterial: 'stone',
    attackEvery: 2,
    counterOnWrong: 'rockThrow',
    maxRocks: 4,
    maxRegrow: 2,
    introMs: 2100,
    armor: [
      { id: CHEST, label: 'Pecho de roca', cover: true, mathBlock: true, mathDamage: 0.5, hp: 160, explosionMult: 1.5 },
      { id: 'brazo_izq', label: 'Brazo de roca', angle: 194, arc: 64, hp: 70, explosionMult: 2.5, drawArc: false },
      { id: 'brazo_der', label: 'Brazo de roca', angle: -8, arc: 64, hp: 70, explosionMult: 2.5, drawArc: false },
      { id: 'casco', label: 'Casco', angle: -84, arc: 70, hp: 60, explosionMult: 2.5, drawArc: false },
    ],
    // capas animables: coordenadas sobre el arte de Higgsfield (proc = sobre el dibujo de respaldo)
    layers: [
      { key: 'boss_golem_arm', part: 'brazo_der', u: 0.9, v: 0.46, scale: 0.27, depth: 1, anim: 'sway', proc: { u: 0.875, v: 0.47, scale: 0.22 } },
      { key: 'boss_golem_chest', part: CHEST, u: 0.555, v: 0.53, scale: 0.42, depth: 1.2, proc: { u: 0.5, v: 0.52, scale: 0.36 } },
      { key: 'boss_golem_helmet', part: 'casco', u: 0.555, v: 0.12, scale: 0.4, depth: 1.2, proc: { u: 0.5, v: 0.13, scale: 0.36 } },
      { key: 'boss_golem_arm', part: 'brazo_izq', u: 0.13, v: 0.44, scale: 0.28, depth: 1.3, anim: 'sway', flipX: true, proc: { u: 0.125, v: 0.47, scale: 0.22 } },
    ],
    phases: [
      { name: 'Armadura', until: 'event', attacks: ['rockThrow'] },
      { name: 'Núcleo', until: 0.45, attacks: ['regrow', 'rockThrow'], banner: '¡Su núcleo está al descubierto!' },
      { name: 'Furia', attacks: ['quake', 'regrow', 'rockThrow'], banner: '¡Furia de piedra!' },
    ],
    reward: { type: 'cosmetic', id: 'skin_stone' },
  };

  static attacks = {
    // Lanza una roca con un brazo: aterriza delante de su fortaleza y se queda como bloque (no hace daño)
    rockThrow: {
      extraMs: 700,
      target(boss) {
        if (boss.rocks >= boss.cfg.maxRocks || !boss.armsLeft()) return null;
        const s = boss.scene;
        for (let k = 0; k < 8; k++) {
          const x = boss.x - boss.radius * 2.2 - 60 * k - Phaser.Math.Between(0, 30);
          if (x < 1150) break;
          const busy = s.api.blocksInRadius(x, GROUND_Y - 26, 56).length || s.api.enemiesInRadius(x, GROUND_Y - 30, 60).length;
          if (!busy) return { x, y: GROUND_Y - 24, radius: 52, color: 0xffa726 };
        }
        return null;
      },
      run(boss, t) {
        boss.throwRock(t.x, t.y);
      },
    },
    // Recompone el pecho (solo si le queda algún brazo): el núcleo vuelve a quedar tapado (a medias)
    regrow: {
      target(boss) {
        const chest = boss.partById(CHEST);
        if (!chest || !chest.broken || boss.regrows >= boss.cfg.maxRegrow || !boss.armsLeft() || boss.inMercy()) return null;
        return { x: boss.x, y: boss.y, radius: boss.radius * 1.3, color: 0xbcaaa4 };
      },
      run(boss) {
        boss.regrows++;
        boss.restorePart(CHEST, 0.5);
        AudioManager.play('boss_rock', { intensity: 0.8 });
        boss.scene.api.shake(250, 0.008);
        Telegraph.banner(boss.scene, '¡Recompone su pecho de roca!', { size: 40, y: 200, ms: 1200 });
        boss.scene.api.floatText(boss.x, boss.y - boss.radius * 1.8, '¡Rompe sus brazos para que no pueda!', { color: '#FFE082', size: 28 });
      },
    },
  };

  init() {
    this.rocks = 0;
    this.regrows = 0;
    this.stunTurns = 0;
    // brillo de los ojos (se apaga al perder el casco… y vuelve con rabia)
    this.eyeGlow = this.addLayer('boss_lavadragon_glow', { u: 0.555, v: 0.12, scale: 0.34, depth: 1.1, anim: 'pulse', alpha: 0.55, proc: { u: 0.5, v: 0.15 } });
    this.eyeGlow.sprite.setBlendMode('ADD').setTint(0xffc107);
  }

  armsLeft() {
    return ARMS.filter((id) => !this.partById(id).broken).length;
  }

  statusText() {
    const chest = this.partById(CHEST);
    if (!chest.broken) return { text: 'Rompe su pecho de roca', color: '#FFE082' };
    const n = this.armsLeft();
    if (n) return { text: `¡Núcleo expuesto! Brazos: ${n}`, color: '#CE93D8' };
    return { text: '¡Núcleo expuesto!', color: '#CE93D8' };
  }

  questionSubtitle() {
    if (!this.partById(CHEST).broken) return '¡Acierta para agrietar su pecho de roca!';
    return '¡Acierta para golpear su núcleo!';
  }

  /** Piezas rotas: reacciones */
  onPartBroken(part) {
    const s = this.scene;
    AudioManager.play('boss_rock', { intensity: 1 });
    s.api.shake(260, 0.01);
    for (let i = 0; i < 6; i++) this.chunk(this.x + Phaser.Math.Between(-40, 40), this.y + Phaser.Math.Between(-60, 20));
    if (part.id === CHEST) {
      Telegraph.banner(s, '¡Pecho roto! ¡Golpea su núcleo!', { size: 46, y: 200, ms: 1300, color: '#E1BEE7' });
      if (this.phase === 0) this.advancePhase();
    } else if (part.id === 'casco') {
      // punto débil en la cabeza y aturdido: se salta su próximo ataque
      this.weakPoints.push({ dx: 0.08, dy: -0.95, r: 0.32, mult: 2 });
      this.stunTurns = 1;
      this.stun(1800);
      if (this.eyeGlow) this.eyeGlow.sprite.setTint(0xff5a5f);
      s.api.floatText(this.x, this.y - this.radius * 2.2, '¡Punto débil en la cabeza!', { color: '#FFE082', size: 30 });
    } else if (!this.armsLeft()) {
      s.api.floatText(this.x, this.y - this.radius * 2.2, '¡Sin brazos ya no lanza rocas!', { color: '#FFFFFF', size: 30 });
    }
  }

  onTurnResolved() {
    if (this.stunTurns > 0 && !this.dead) {
      this.stunTurns--;
      this.turns++;
      this.pendingCounter = false;
      return null;
    }
    return super.onTurnResolved();
  }

  chooseCounter() {
    return this.armsLeft() ? 'rockThrow' : 'quake';
  }

  onAttackStart(id) {
    // el brazo que lanza se levanta
    if (id === 'rockThrow') {
      const l = this.layerFor('brazo_izq') || this.layerFor('brazo_der');
      if (l) this.scene.tweens.add({ targets: l, angle: l.sprite.flipX ? 40 : -40, duration: 300, yoyo: true, hold: 500 });
    }
  }

  throwRock(tx, ty) {
    const s = this.scene;
    this.rocks++;
    const arm = this.layerFor('brazo_izq') || this.layerFor('brazo_der');
    const x0 = arm ? arm.sprite.x : this.x,
      y0 = arm ? arm.sprite.y - 30 : this.y - this.radius;
    const rock = s.add.image(x0, y0, 'boss_golem_rock').setDepth(DEPTHS.fx).setScale(0.6);
    AudioManager.play('whoosh');
    const o = { t: 0 };
    s.tweens.add({
      targets: o,
      t: 1,
      duration: 650,
      onUpdate: () => {
        rock.x = Phaser.Math.Linear(x0, tx, o.t);
        rock.y = Phaser.Math.Linear(y0, ty, o.t) - Math.sin(o.t * Math.PI) * 260;
        rock.rotation -= 0.15;
      },
      onComplete: () => {
        rock.destroy();
        if (!s.sys.isActive()) return;
        s.api.spawnBlock({ m: 'stone', x: tx, y: GROUND_Y - 24, w: 48, h: 48, tag: 'golemRock' });
        AudioManager.play('boss_rock', { intensity: 0.9 });
        s.api.shake(200, 0.008);
        s.api.burst('dust', tx, GROUND_Y - 10, 14, 0xbcaaa4);
        Telegraph.banner(s, '¡Lanza una roca!', { size: 40, y: 200, ms: 900 });
      },
    });
  }

  chunk(x, y) {
    const s = this.scene;
    const c = s.add.image(x, y, 'boss_golem_chunk').setDepth(DEPTHS.fx).setScale(Phaser.Math.FloatBetween(0.5, 1.1));
    const vx = Phaser.Math.Between(-260, 260),
      vy = -Phaser.Math.Between(250, 520);
    const o = { t: 0 };
    s.tweens.add({
      targets: o,
      t: 1,
      duration: 900,
      onUpdate: () => {
        c.x = x + vx * o.t;
        c.y = y + vy * o.t + 1100 * o.t * o.t;
        c.rotation += 0.2;
        c.setAlpha(1 - Math.max(0, o.t - 0.75) * 4);
      },
      onComplete: () => c.destroy(),
    });
  }

  // intro: las piezas de armadura "vuelan" a su sitio y se le encienden los ojos
  onIntro() {
    const s = this.scene;
    this.layers.forEach((l, i) => {
      if (l === this.eyeGlow) return;
      l.pop = 0.01;
      s.tweens.add({ targets: l, pop: 1, duration: 420, delay: 120 + i * 180, ease: 'Back.easeOut', onStart: () => AudioManager.play('boss_rock', { intensity: 0.5 }) });
    });
    if (this.eyeGlow) {
      this.eyeGlow.alpha = 0;
      s.tweens.add({ targets: this.eyeGlow, alpha: 0.9, duration: 500, delay: 900 });
    }
  }

  onPhase(i) {
    if (i === 2) {
      if (this.eyeGlow) this.eyeGlow.sprite.setTint(0xff3d00);
      this.sprite.setTint(0xffccbc);
      this.scene.time.delayedCall(400, () => !this.dead && this.sprite.clearTint());
    }
  }

  // derrota: se desmorona en rocas y el núcleo sale corriendo
  onDefeated() {
    const s = this.scene;
    const x = this.x,
      y = this.y;
    for (let i = 0; i < 18; i++) s.time.delayedCall(i * 60, () => this.chunk(x + Phaser.Math.Between(-70, 70), y + Phaser.Math.Between(-90, 40)));
    s.time.delayedCall(1350, () => {
      if (!s.sys.isActive()) return;
      s.api.burst('dust', x, y + 40, 26, 0xbcaaa4);
      const core = s.add.image(x, y, 'enemy_basic').setDepth(DEPTHS.fx + 1).setScale(0.35);
      s.tweens.add({ targets: core, y: y - 120, duration: 300, yoyo: true, ease: 'Quad.easeOut' });
      s.tweens.add({ targets: core, x: x + 600, delay: 600, duration: 1100, ease: 'Quad.easeIn', onComplete: () => core.destroy() });
      s.api.floatText(x, y - 150, '¡Huye el núcleo!', { color: '#E1BEE7', size: 30 });
    });
  }
}

// EL KRAKEN DE CRISTAL — jefe 'kraken' (jefe adicional 4.0, guarida «La Laguna de Cristal»). Dueño: agente `bosses`.
//
// CÓMO SE LE GANA (8-9 años; un fallo nunca castiga): el Kraken SE ESCONDE y ataca con TENTÁCULOS DE CRISTAL
// (bp_tentacle) que salen por distintas partes del escenario (suelo y, más adelante, techo). Hay que ROMPERLOS:
//  · Un pájaro les quita un golpe (los puntitos dicen cuántos faltan), una explosión dos y un ACIERTO rompe uno entero
//    (y si aciertas A LA PRIMERA, la chispa salta al siguiente y le quita un golpe).
//    Una racha de 3 los hace añicos todos.
//  · Sin tentáculos, el Kraken SALE A LA SUPERFICIE aturdido dos turnos: ahí los aciertos son golpes matemáticos al
//    cuerpo y los pájaros le hacen ×1,5. Después se esconde otra vez y saca tentáculos NUEVOS en otros sitios.
//  · Mientras está escondido casi no se le puede dañar (30 %).
//  ATAQUES (avisados): «TENTÁCULO AL ACECHO» (uno se muda a la altura por la que pasó tu último pájaro), «LATIGAZO»
//  (aplasta una estructura), «MURO DE CRISTAL» (fase 3: levanta un bloque de cristal delante de él).
//  FASES: «Dos tentáculos» → «Marea de cristal» (67 %: más duros) → «Abrazo del Kraken» (34 %: tres, uno del techo).
//  LEGENDARIO: 8 aciertos, fase 4 «Maremoto» (cuatro tentáculos y hace crecer uno nuevo) y factor oculto.
import { LAIR_BOSS_INFO } from '../../../data/endgameBosses.js';
import LairBoss, { sfx, Telegraph, GROUND_Y, M } from './lairKit.js';

const AQUA = 0x80deea;

export const KRAKEN_INFO = LAIR_BOSS_INFO.kraken;

export default class KrakenBoss extends LairBoss {
  static bossId = 'kraken';
  static info = KRAKEN_INFO;
  static config = {
    name: 'EL KRAKEN DE CRISTAL',
    title: '¡Rompe sus tentáculos para que salga!',
    texture: 'boss_kraken',
    hurtTexture: 'boss_kraken_hurt',
    color: 0x26c6da,
    radius: 96,
    hp: 720,
    questionsToDefeat: 7, // auditoría 4.0: +1 (el combate dura lo bastante para ver sus mecánicas)
    music: 'lair_kraken',
    maxWalls: 2,
    surfaceTurns: 2,
    phases: [
      { name: 'Dos tentáculos', until: 0.67 },
      { name: 'Marea de cristal', until: 0.34, banner: '¡Marea de cristal!' },
      { name: 'Abrazo del Kraken', banner: '¡El abrazo del Kraken!' },
    ],
    reward: { type: 'cosmetic', id: 'ex4_crystalscarf' },
  };

  static legendPhases = [
    { name: 'Dos tentáculos', until: 0.76 },
    { name: 'Marea de cristal', until: 0.51, banner: '¡Marea de cristal!' },
    { name: 'Abrazo del Kraken', until: 0.26, banner: '¡El abrazo del Kraken!' },
    { name: 'Maremoto', banner: '¡Maremoto de cristal!' },
  ];

  static attacks = {
    // TENTÁCULO AL ACECHO: uno se hunde y sale donde pasó el último pájaro
    lurk: {
      extraMs: 500,
      target(boss) {
        return boss.targetFor('lurk', () => {
          const t = boss.tentacles().filter((p) => !p.data.busy && !p.data.ceiling)[0];
          if (!t || boss.state !== 'hidden') return null;
          const x = boss.tentacleX([t]);
          if (x == null) return null;
          const py = boss.pathYAt(x);
          // del suelo salen hasta media altura: si el tiro pasó alto, sale estirado
          const tall = py != null && py < GROUND_Y - 240;
          return { x, y: GROUND_Y - (tall ? 200 : 100), radius: 80, color: AQUA, t, tall };
        });
      },
      run(boss, t) {
        boss.moveTentacle(t.t, t.x, t.tall);
        Telegraph.banner(boss.scene, '¡Tentáculo al acecho! Sale por otro sitio', { size: 38, y: 200, ms: 1300 });
      },
    },
    // LATIGAZO: un tentáculo aplasta una estructura
    whip: {
      extraMs: 700,
      target(boss) {
        return boss.targetFor('whip', () => {
          if (boss.state !== 'hidden' || !boss.tentacles().length) return null;
          const spot = boss.structureSpot();
          return spot ? { ...spot, radius: 105, color: 0x4dd0e1 } : null;
        });
      },
      run(boss, t) {
        sfx('lair_whip');
        boss.shoot({ key: 'bp_tentacle', x0: t.x, y0: GROUND_Y + 60, x1: t.x, y1: t.y, ms: 260, size: 200, arc: 0, spin: 0, onHit: (x, y) => {
          boss.scene.api.shake(260, 0.012);
          boss.blast(x, y, 105, 150, { tint: AQUA });
          Telegraph.banner(boss.scene, '¡Latigazo de cristal!', { size: 40, y: 200, ms: 900 });
        } });
      },
    },
    // MURO DE CRISTAL (fase 3)
    crystalWall: {
      target(boss) {
        return boss.targetFor('crystalWall', () => {
          if (boss.phase < 2 || boss.wallsAlive() >= boss.cfg.maxWalls) return null;
          const x = boss.homeX - 175 - boss.wallsAlive() * 60;
          if (boss.scene.api.blocksInRadius(x, GROUND_Y - 70, 40).length) return null;
          return { x, y: GROUND_Y - 70, radius: 70, color: AQUA };
        });
      },
      run(boss, t) {
        sfx('lair_crystal');
        boss.scene.api.spawnBlock({ m: 'glass', x: t.x, y: GROUND_Y - 71, w: 44, h: 140, hp: 70, tag: 'krakenWall' }, { onCreated: (b) => {
          b.lairOwn = true;
          boss.walls.push(b);
        } });
        Telegraph.banner(boss.scene, '¡Muro de cristal!', { size: 40, y: 200, ms: 1000 });
      },
    },
    // TENTÁCULO NUEVO (legendario, última fase): hace crecer otro
    regrow: {
      target(boss) {
        return boss.targetFor('regrow', () => {
          if (!boss.legend || !boss.lastPhase || boss.state !== 'hidden' || boss.regrown >= 2 || boss.tentacles().length >= 4 || !boss.tentacles().length) return null;
          const x = boss.tentacleX();
          return x == null ? null : { x, y: GROUND_Y - 100, radius: 80, color: 0x64ffda };
        });
      },
      run(boss, t) {
        boss.regrown++;
        boss.raiseTentacle(t.x, false);
        Telegraph.banner(boss.scene, '¡Le crece un tentáculo nuevo!', { size: 38, y: 200, ms: 1200 });
      },
    },
  };

  setup() {
    this.state = 'hidden';
    this.walls = [];
    this.regrown = 0;
    this.waveN = 0;
    this.wantDive = false;
    this.hideK = 0; // 0 = fuera, 1 = escondido (dibujo)
    if (this.legend) this.questionsToDefeat = 8;
    this.setHidden(true, true);
  }

  // ------------------------------------------------------------------ tentáculos
  tentacles() {
    return this.piecesOf('tentacle');
  }

  wallsAlive() {
    this.walls = this.walls.filter((b) => b && !b.dead);
    return this.walls.length;
  }

  /** x libre para un tentáculo (lejos de los demás); ignore = los que se van a mover */
  tentacleX(ignore = []) {
    const others = this.tentacles().filter((p) => !ignore.includes(p) && !p.data.ceiling);
    const lo = 780;
    const hi = this.homeX - 250;
    let best = null;
    for (let k = 0; k < 16; k++) {
      const x = Phaser.Math.Between(lo, hi);
      if (others.some((p) => Math.abs(p.x - x) < 150) || ignore.some((p) => Math.abs(p.x - x) < 180)) continue;
      if (this.scene.api.blocksInRadius(x, GROUND_Y - 60, 70).length) continue;
      best = x;
      break;
    }
    return best;
  }

  waveSize() {
    if (this.legend && this.lastPhase) return 4;
    return this.phase >= 2 ? 3 : 2;
  }

  raiseTentacle(x, ceiling = false, tall = false) {
    const hits = this.phase >= 1 ? 2 : 1;
    sfx('lair_tentacle', { minGap: 0.08 });
    this.scene.api.burst('spark', x, ceiling ? 30 : GROUND_Y - 20, 12, AQUA);
    const p = this.addPiece({
      key: 'bp_tentacle',
      kind: 'tentacle',
      id: `tentaculo${this.tentacleSeq = (this.tentacleSeq || 0) + 1}`,
      x,
      y: ceiling ? 150 : GROUND_Y - (tall ? 200 : 100),
      size: tall && !ceiling ? 300 : 220,
      r: 62,
      hits,
      flipY: ceiling,
      flipX: Math.random() < 0.5,
      bob: 4,
      color: AQUA,
      label: '¡Tentáculo roto!',
      data: { defense: true, ceiling, busy: false },
    });
    // el cuerpo de un tentáculo estirado es más alto: dos círculos no hacen falta, basta subir el centro
    return p;
  }

  spawnWave() {
    if (this.dead) return;
    const n = this.waveSize();
    this.waveN++;
    this.regrown = 0;
    const xs = [];
    const fake = [];
    for (let i = 0; i < n; i++) {
      const ceiling = this.phase >= 2 && i === n - 1;
      const x = ceiling ? Phaser.Math.Between(900, this.homeX - 330) : this.tentacleX(fake);
      if (x == null) continue;
      if (!ceiling) fake.push({ x });
      xs.push({ x, ceiling });
    }
    xs.forEach((sp, i) => {
      this.scene.api.warnRing(sp.x, sp.ceiling ? 150 : GROUND_Y - 100, 80, { ms: 500 + i * 220, color: AQUA, onDone: () => !this.dead && this.state === 'hidden' && this.raiseTentacle(sp.x, sp.ceiling) });
    });
  }

  moveTentacle(t, x, tall) {
    if (!t || t.dead) return;
    const hits = t.hits;
    t.data.busy = true;
    this.removePiece(t, { fade: 300 });
    sfx('lair_splash');
    this.after(380, () => {
      if (this.state !== 'hidden') return;
      const p = this.raiseTentacle(x, false, tall);
      p.hits = hits;
    });
  }

  onPieceBroken(p, why) {
    if (p.kind !== 'tentacle' || this.dead) return;
    for (let i = 0; i < 4; i++) this.chunk('bp_tentacle', p.x + Phaser.Math.Between(-20, 20), p.y + Phaser.Math.Between(-60, 60), { scale: 0.09 });
    this.seen.tentaclesBroken = (this.seen.tentaclesBroken || 0) + 1;
    if (this.state === 'hidden' && !this.tentacles().length) this.after(why === 'math' ? 500 : 250, () => this.state === 'hidden' && !this.tentacles().length && this.surface());
  }

  // ------------------------------------------------------------------ esconderse y salir
  setHidden(hidden, instant = false) {
    const s = this.scene;
    this.state = hidden ? 'hidden' : 'surfaced';
    s.tweens.add({ targets: this, hideK: hidden ? 1 : 0, duration: instant ? 1 : 600, ease: 'Sine.easeInOut' });
  }

  surface() {
    if (this.dead || this.state === 'surfaced') return;
    const s = this.scene;
    this.seen.surfaced = (this.seen.surfaced || 0) + 1;
    this.setHidden(false);
    this.wantDive = false;
    sfx('lair_kraken_roar');
    s.api.shake(320, 0.01);
    s.api.burst('spark', this.x, this.y, 24, AQUA);
    Telegraph.banner(s, '¡El Kraken sale a la superficie!', { size: 44, y: 240, ms: 1500, color: '#B2EBF2' });
    this.after(1300, () => s.api.floatText(this.x, this.y - this.radius * 2.2, '¡Mareado! Ahora los aciertos le dan de lleno', { color: '#FFE082', size: 28 }));
    this.stunFor(this.cfg.surfaceTurns, 3000);
    this.surfacedAt = this.turns;
  }

  dive() {
    if (this.dead || this.state === 'hidden') return;
    this.seen.dives = (this.seen.dives || 0) + 1;
    this.setHidden(true);
    this.wantDive = false;
    this.stunTurns = 0;
    sfx('lair_splash');
    Telegraph.banner(this.scene, '¡Se esconde y saca tentáculos nuevos!', { size: 40, y: 240, ms: 1400, color: '#B2EBF2' });
    this.after(500, () => this.spawnWave());
  }

  onStunEnd() {
    if (this.state === 'surfaced') this.dive();
  }

  dmgMult(source) {
    if (this.state === 'hidden') {
      if (source && source.type === 'bird' && this.scene.api.time > (this.hiddenSaid || 0)) {
        this.hiddenSaid = this.scene.api.time + 2500;
        this.scene.api.floatText(this.x, this.y - this.radius * 1.9, '¡Está escondido! Rompe sus tentáculos', { color: '#B2EBF2', size: 28 });
      }
      return 0.3;
    }
    return 1.5;
  }

  absorbMath() {
    if (this.state !== 'hidden') return false;
    const list = this.tentacles();
    if (!list.length) return false;
    // el rayo rompe el tentáculo que más estorba (el más cercano al tirachinas)
    const sorted = list.sort((a, b) => a.x - b.x);
    const t = sorted[0];
    this.boltAt(t.x, t.y);
    // …y la chispa SALTA al siguiente: le quita un golpe
    const next = this.firstTry ? sorted[1] : null;
    if (next) {
      const s = this.scene;
      const g = s.add.graphics().setDepth(this.sprite.depth + 3);
      g.lineStyle(5, 0xfff59d, 0.9).lineBetween(t.x, t.y, next.x, next.y);
      s.tweens.add({ targets: g, alpha: 0, duration: 380, onComplete: () => g.destroy() });
      this.after(200, () => !next.dead && this.hitPiece(next, 1, 'math'));
    }
    this.breakPiece(t, 'math');
    return true;
  }

  // ------------------------------------------------------------------ fases y turnos
  onPhase() {
    sfx('lair_kraken_roar');
    // nueva fase: en cuanto acabe el turno se esconde con la oleada siguiente
    if (this.state === 'surfaced') this.wantDive = true;
  }

  turnStep() {
    if (this.wantDive && this.state === 'surfaced') {
      this.dive();
      return 900;
    }
    return 0;
  }

  wheel() {
    if (this.state !== 'hidden') return [];
    if (this.legend && this.lastPhase) return ['regrow', 'lurk', 'crystalWall', 'whip'];
    if (this.phase >= 2) return ['crystalWall', 'lurk', 'whip'];
    return ['lurk', 'whip'];
  }

  onStreakBreak() {
    Telegraph.banner(this.scene, '¡Racha de 3! ¡Tentáculos hechos añicos!', { size: 42, y: 200, ms: 1400, color: '#FFE082' });
  }

  onAnswer(info) {
    if (this.dead) return;
    super.onAnswer(info);
    if (info.correct && info.streak > 0 && info.streak % this.cfg.streakToBreak === 0 && this.tentacles().length) {
      for (const p of this.tentacles()) this.breakPiece(p, 'streak');
      this.onStreakBreak();
    }
  }

  update(time, dt) {
    // escondido: encogido, translúcido y azulado dentro de su gruta
    if (!this.dead && this.sprite && this.sprite.scene) {
      const k = this.hideK;
      this.visualAlpha = 1 - 0.5 * k;
      this.scaleMul.x = this.scaleMul.y = 1 - 0.16 * k;
      this.animOffsetY = 26 * k;
    }
    super.update(time, dt);
  }

  drawExtra(g, time) {
    // burbuja de cristal mientras está escondido
    if (this.hideK > 0.05 && !this.dead) {
      const p = 0.5 + 0.5 * Math.sin(time * 0.004);
      g.fillStyle(0x4dd0e1, (0.1 + 0.05 * p) * this.hideK).fillCircle(this.x, this.y + 10, this.radius * 1.25);
      g.lineStyle(4, 0xb2ebf2, (0.5 + 0.3 * p) * this.hideK).strokeCircle(this.x, this.y + 10, this.radius * 1.25);
    }
  }

  statusText() {
    if (this.state === 'surfaced') return { text: '¡EN LA SUPERFICIE! Dale ahora', color: '#FFE082' };
    const n = this.tentacles().length;
    return { text: n ? `Escondido · Tentáculos: ${n}` : 'Escondido…', color: '#B2EBF2' };
  }

  questionSubtitle() {
    if (this.state === 'hidden' && this.tentacles().length) return '¡Acierta para romper un tentáculo!';
    return '¡Acierta para lanzar un golpe matemático!';
  }

  extraState() {
    return { state: this.state, tentacles: this.tentacles().length, walls: this.wallsAlive(), waves: this.waveN };
  }

  // ------------------------------------------------------------------ intro y derrota
  onIntro() {
    sfx('lair_kraken_roar');
    // se asoma, saluda… y se esconde sacando los dos primeros tentáculos
    this.hideK = 0;
    this.scene.tweens.add({ targets: this, hideK: 1, duration: 700, delay: 900 });
    this.after(1000, () => this.spawnWave());
    this.introWave = true;
  }

  skipIntro() {
    super.skipIntro();
    this.scene.tweens.killTweensOf(this);
    this.hideK = this.state === 'hidden' ? 1 : 0;
    if (!this.waveN) this.spawnWave();
  }

  playIntro(done) {
    super.playIntro(() => {
      if (!this.waveN && !this.dead) this.spawnWave(); // sin intro (cfg.intro false) también hay oleada
      done();
    });
  }

  onDefeated() {
    const s = this.scene;
    const x = this.x;
    const y = this.y;
    sfx('lair_kraken_roar');
    this.visualAlpha = 1;
    for (let i = 0; i < 20; i++) s.time.delayedCall(i * 60, () => s.sys.isActive() && this.chunk(i % 2 ? 'bp_tentacle' : 'fx4_crystal', x + Phaser.Math.Between(-100, 100), y + Phaser.Math.Between(-130, 60), { scale: i % 2 ? 0.1 : 0.3 }));
    s.time.delayedCall(1300, () => s.sys.isActive() && s.api.floatText(x, y - 200, '¡El Kraken se rompe en mil cristales!', { color: '#B2EBF2', size: 30 }));
  }
}

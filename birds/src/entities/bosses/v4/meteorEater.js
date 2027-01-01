// EL DEVORADOR DE METEORITOS — jefe 'meteorEater' (jefe adicional 4.0, guarida «El Cinturón de Asteroides»).
// Dueño: agente `bosses`.
//
// CÓMO SE LE GANA (8-9 años; un fallo nunca castiga): llama METEORITOS (bp_meteor) que se acercan a su boca PASO A PASO,
// un paso por turno y llegan en dos (las bolitas naranjas dicen cuántos turnos faltan y la línea de puntos por dónde irán).
//  · Si un meteorito LLEGA, se lo come: recupera energía (7 %) y guarda una CARGA. Con dos cargas suelta su ataque
//    devastador, «ALIENTO DE METEORITOS»: arrasa tus estructuras y se cubre con una CORAZA DE MAGMA (escudo).
//  · Hay que INTERCEPTARLOS: un pájaro que choca con un meteorito lo revienta y los trozos le caen encima (pierde un
//    4 %). ACERTAR A LA PRIMERA, además del golpe matemático, FRENA el meteorito más cercano a su boca (ese turno no
//    avanza; cada meteorito solo se frena una vez). Una racha de 3 los pulveriza todos.
//  · «ASPIRAR» (fase 2): abre la boca y los meteoritos avanzan dos pasos… pero si un pájaro le da mientras aspira,
//    SE ATRAGANTA: aturdido un turno, golpes dobles y los meteoritos retroceden.
//  · «ESCUPE ROCAS» (fase 3): deja rocas delante de él para taparse.
//  FASES: «Hambre de meteoritos» → «Lluvia de meteoritos» (67 %: de dos en dos) → «Hambre voraz» (34 %: aspira más a
//  menudo y escupe rocas).
//  LEGENDARIO: 9 aciertos, fase 4 «Agujero negro» (tres meteoritos a la vez, come y se cura más) y factor oculto.
import { LAIR_BOSS_INFO } from '../../../data/endgameBosses.js';
import LairBoss, { sfx, Telegraph, GROUND_Y } from './lairKit.js';

const FIRE = 0xff8a3d;

export const METEOREATER_INFO = LAIR_BOSS_INFO.meteorEater;

export default class MeteorEaterBoss extends LairBoss {
  static bossId = 'meteorEater';
  static info = METEOREATER_INFO;
  static config = {
    name: 'EL DEVORADOR DE METEORITOS',
    title: '¡Que no se coma los meteoritos!',
    texture: 'boss_meteoreater',
    hurtTexture: 'boss_meteoreater_hurt',
    color: 0xff8a3d,
    radius: 94,
    hp: 760,
    questionsToDefeat: 8, // auditoría 4.0: +1 (el combate dura lo bastante para ver sus mecánicas)
    music: 'lair_meteor',
    maxRocks: 2,
    phases: [
      { name: 'Hambre de meteoritos', until: 0.67 },
      { name: 'Lluvia de meteoritos', until: 0.34, banner: '¡Lluvia de meteoritos!' },
      { name: 'Hambre voraz', banner: '¡Hambre voraz!' },
    ],
    reward: { type: 'cosmetic', id: 'ex4_meteorpack' },
  };

  static legendPhases = [
    { name: 'Hambre de meteoritos', until: 0.76 },
    { name: 'Lluvia de meteoritos', until: 0.51, banner: '¡Lluvia de meteoritos!' },
    { name: 'Hambre voraz', until: 0.26, banner: '¡Hambre voraz!' },
    { name: 'Agujero negro', banner: '¡Se convierte en un agujero negro!' },
  ];

  static attacks = {
    // ALIENTO DE METEORITOS (devastador): con dos cargas
    devastate: {
      extraMs: 1200,
      target(boss) {
        return boss.targetFor('devastate', () => (boss.charges >= 2 && !boss.choked ? { x: boss.homeX - 720, y: GROUND_Y - 60, arrow: true } : null));
      },
      run(boss) {
        boss.breath();
      },
    },
    // LLAMA METEORITOS
    callMeteor: {
      target(boss) {
        return boss.targetFor('callMeteor', () => {
          const room = boss.maxMeteors() - boss.meteors().length;
          if (room <= 0) return null;
          const n = Math.min(room, boss.phase >= 1 ? 2 : 1);
          const starts = [];
          for (let i = 0; i < n; i++) starts.push(boss.meteorStart(starts));
          return { x: starts[0].x, y: starts[0].y, radius: 60, color: FIRE, starts };
        });
      },
      run(boss, t) {
        sfx('lair_meteor_call');
        t.starts.forEach((s, i) => boss.after(i * 250, () => boss.spawnMeteor(s)));
        Telegraph.banner(boss.scene, t.starts.length > 1 ? '¡Llama dos meteoritos! ¡Que no lleguen a su boca!' : '¡Llama un meteorito! ¡Que no llegue a su boca!', { size: 36, y: 200, ms: 1500 });
      },
    },
    // ASPIRAR (fase 2): los meteoritos avanzarán dos pasos; si le dan mientras aspira, se atraganta
    inhale: {
      target(boss) {
        return boss.targetFor('inhale', () => (boss.phase >= 1 && boss.meteors().length && !boss.inhaling && boss.turns - boss.lastInhaleTurn >= (boss.phase >= 2 ? 2 : 3) ? { x: boss.x - boss.radius, y: boss.y, radius: boss.radius * 1.2, color: 0xffe082 } : null));
      },
      run(boss) {
        boss.inhaling = true;
        boss.lastInhaleTurn = boss.turns;
        sfx('lair_inhale');
        Telegraph.banner(boss.scene, '¡Aspira con la boca abierta! ¡Dale ahora para que se atragante!', { size: 34, y: 200, ms: 1900, color: '#FFE082' });
      },
    },
    // ESCUPE ROCAS (fase 3)
    rockSpit: {
      extraMs: 500,
      target(boss) {
        return boss.targetFor('rockSpit', () => {
          if (boss.phase < 2 || boss.rocksAlive() >= boss.cfg.maxRocks) return null;
          const x = boss.homeX - 180 - boss.rocksAlive() * 70;
          if (boss.scene.api.blocksInRadius(x, GROUND_Y - 35, 40).length) return null;
          return { x, y: GROUND_Y - 35, radius: 60, color: 0xbcaaa4 };
        });
      },
      run(boss, t) {
        sfx('lair_spit');
        boss.shoot({ key: 'bp_boulder', x0: boss.x - boss.radius, y0: boss.y, x1: t.x, y1: t.y, ms: 360, size: 60, arc: 90, onHit: () =>
          boss.scene.api.spawnBlock({ m: 'stone', x: t.x, y: GROUND_Y - 34, w: 68, h: 68, hp: 110, texture: 'bp_boulder', tag: 'eaterRock' }, { onCreated: (b) => {
            b.lairOwn = true;
            boss.rocks.push(b);
          } }),
        });
        Telegraph.banner(boss.scene, '¡Escupe una roca para taparse!', { size: 38, y: 200, ms: 1100 });
      },
    },
  };

  setup() {
    this.charges = 0;
    this.eaten = 0;
    this.intercepted = 0;
    this.inhaling = false;
    this.choked = false;
    this.lastInhaleTurn = -9;
    this.rocks = [];
    this.meteorSeq = 0;
    if (this.legend) this.questionsToDefeat = 9;
  }

  // ------------------------------------------------------------------ meteoritos
  meteors() {
    return this.piecesOf('meteor');
  }

  maxMeteors() {
    if (this.legend && this.lastPhase) return 3;
    return this.phase >= 1 ? 2 : 1;
  }

  /** Pasos (turnos) que tarda un meteorito en llegar a su boca */
  stepsNeeded() {
    return 2;
  }

  rocksAlive() {
    this.rocks = this.rocks.filter((b) => b && !b.dead);
    return this.rocks.length;
  }

  mouth() {
    return { x: this.x - this.radius * 0.75, y: this.y - 6 };
  }

  meteorStart(taken = []) {
    for (let k = 0; k < 12; k++) {
      const s = { x: Phaser.Math.Between(820, this.homeX - 620), y: Phaser.Math.Between(110, 330) };
      if ([...taken, ...this.meteors().map((m) => ({ x: m.data.sx, y: m.data.sy }))].every((o) => Math.hypot(o.x - s.x, o.y - s.y) > 170)) return s;
    }
    return { x: 900 + taken.length * 180, y: 140 + taken.length * 120 };
  }

  /** Punto del recorrido de un meteorito en el paso k (0 = salida, steps = la boca) */
  meteorPos(d, k) {
    const m = this.mouth();
    const t = Math.min(1, k / d.steps);
    return { x: d.sx + (m.x - d.sx) * t, y: d.sy + (m.y - d.sy) * t - 70 * 4 * t * (1 - t) * 0.5 };
  }

  spawnMeteor(s) {
    const d = { defense: false, step: 0, steps: this.stepsNeeded(), sx: s.x, sy: s.y };
    const m = this.mouth();
    const p = this.addPiece({
      key: 'bp_meteor',
      kind: 'meteor',
      id: `meteorito${++this.meteorSeq}`,
      x: s.x,
      y: s.y,
      size: 104,
      r: 44,
      hits: 1,
      bob: 5,
      depth: 1.3,
      // el arte vuela hacia abajo-izquierda: se gira para que la roca mire a la boca
      rot: Math.atan2(m.y - s.y, m.x - s.x) - Math.PI * 0.75,
      color: FIRE,
      label: null,
      data: d,
    });
    sfx('lair_meteor_whoosh', { minGap: 0.05 });
    return p;
  }

  onPieceBroken(p, why) {
    if (p.kind !== 'meteor' || this.dead) return;
    for (let i = 0; i < 5; i++) this.chunk('bp_boulder', p.x + Phaser.Math.Between(-20, 20), p.y + Phaser.Math.Between(-20, 20), { scale: 0.06, tint: 0xffb38a });
    this.intercepted++;
    const s = this.scene;
    if (why === 'bird' || why === 'impact' || why === 'explosion') {
      // interceptado por un pájaro: los trozos le caen encima
      s.api.floatText(p.x, p.y - 70, '¡Meteorito interceptado!', { color: '#FFE082', size: 30 });
      const m = this.mouth();
      this.shoot({ key: 'bp_boulder', x0: p.x, y0: p.y, x1: m.x + 30, y1: m.y - 40, ms: 380, size: 34, arc: 40, tint: 0xffb38a, onHit: () => {
        if (this.dead) return;
        sfx('lair_thud', { intensity: 0.6 });
        this.hp -= this.maxHp * 0.04;
        this.checkPhase();
        s.api.burst('spark', this.x - 20, this.y - 30, 12, FIRE);
        s.api.floatText(this.x, this.y - this.radius * 2.1, '¡Los trozos le caen encima!', { color: '#FFFFFF', size: 28 });
      } });
    }
  }

  eat(p) {
    const s = this.scene;
    this.removePiece(p, { fade: 180 });
    this.eaten++;
    this.charges = Math.min(2, this.charges + 1);
    this.seen.eaten = this.eaten;
    sfx('lair_chomp');
    s.tweens.add({ targets: this.scaleMul, x: 1.18, y: 0.86, duration: 130, yoyo: true, repeat: 1 });
    const prev = this.phases[this.phase - 1];
    const cap = prev && typeof prev.until === 'number' ? this.maxHp * prev.until - 1 : this.maxHp;
    const amount = Math.max(0, Math.min(this.maxHp * (this.legend && this.lastPhase ? 0.09 : 0.07), cap - this.hp));
    if (amount > 1) this.heal(amount);
    s.api.burst('star', this.x, this.y - this.radius, 10, 0x8bff8b);
    s.api.floatText(this.x, this.y - this.radius * 2.2, this.charges >= 2 ? '¡Ñam! ¡Dos cargas: prepara su aliento!' : '¡Ñam! Recupera energía', { color: '#B9F6CA', size: 30 });
  }

  /** Empuja los meteoritos un paso atrás (se atraganta) */
  pushBack() {
    for (const p of this.meteors()) {
      p.data.step = Math.max(0, p.data.step - 1);
      const q = this.meteorPos(p.data, p.data.step);
      this.scene.tweens.add({ targets: p, x: q.x, y: q.y, duration: 400, ease: 'Back.easeOut' });
    }
  }

  // ------------------------------------------------------------------ ataques
  breath() {
    const s = this.scene;
    this.charges = 0;
    this.seen.breath = (this.seen.breath || 0) + 1;
    sfx('lair_breath');
    s.api.shake(600, 0.016);
    Telegraph.banner(s, '¡ALIENTO DE METEORITOS!', { size: 48, y: 200, ms: 1300, color: '#FFAB91' });
    const m = this.mouth();
    // una ráfaga de bolas de fuego que barre el suelo de derecha a izquierda
    for (let i = 0; i < 6; i++) {
      const tx = this.homeX - 220 - i * 95;
      this.after(i * 120, () => this.shoot({ key: 'bp_fireball', x0: m.x, y0: m.y, x1: tx, y1: GROUND_Y - 50, ms: 420, size: 80, arc: 50, spin: 0, onHit: (x, y) => {
        sfx('lair_thud', { intensity: 0.5, minGap: 0.05 });
        this.blast(x, y, 90, 140, { tint: FIRE, lift: -6 });
      } }));
    }
    // y se cubre con una coraza de magma (escudo: lo rompe un acierto o una explosión)
    this.after(900, () => {
      this.cfg.shield = { hp: 1, breakBy: ['explosion', 'math', 'streak'], regen: false };
      this.raiseShield(true);
      sfx('lair_shield');
      Telegraph.banner(s, '¡Coraza de magma! Un acierto la rompe', { size: 36, y: 310, ms: 1500, stroke: '#BF360C' });
    });
  }

  choke() {
    if (!this.inhaling || this.dead) return;
    this.inhaling = false;
    this.choked = true;
    this.seen.choked = (this.seen.choked || 0) + 1;
    sfx('lair_choke');
    Telegraph.banner(this.scene, '¡Se atraganta! Golpes dobles', { size: 42, y: 240, ms: 1500, color: '#FFE082' });
    this.pushBack();
    this.stunFor(1, 2600);
  }

  onStunEnd() {
    this.choked = false;
  }

  dmgMult(source) {
    if (this.inhaling && source && source.type === 'bird') {
      this.after(10, () => this.choke());
      return 2;
    }
    return this.choked ? 2 : 1;
  }

  mathStrike() {
    const r = super.mathStrike();
    if (this.dead) return r;
    // además, el rayo FRENA el meteorito que esté más cerca de su boca: retrocede un paso (este turno no avanza)
    const list = this.meteors().filter((p) => !p.data.heldOnce).sort((a, b) => b.data.step / b.data.steps - a.data.step / a.data.steps);
    const m = this.firstTry ? list[0] : null;
    if (m)
      this.after(260, () => {
        if (m.dead) return;
        this.boltAt(m.x, m.y);
        m.flash = 1;
        m.data.held = this.turns; // turnStep no lo mueve en este turno
        m.data.heldOnce = true; // cada meteorito solo se puede frenar una vez: hay que interceptarlo
        this.seen.held = (this.seen.held || 0) + 1;
        this.scene.api.floatText(m.x, m.y - 80, '¡El rayo frena el meteorito!', { color: '#FFF59D', size: 28 });
      });
    return r;
  }

  // ------------------------------------------------------------------ fases y turnos
  turnStep() {
    const list = this.meteors();
    if (!list.length) {
      this.inhaling = false;
      return 0;
    }
    const jump = this.inhaling ? 2 : 1;
    if (this.inhaling) {
      this.inhaling = false;
      this.scene.api.floatText(this.x - this.radius, this.y - this.radius * 1.6, '¡Aspira! Los meteoritos se acercan más', { color: '#FFE082', size: 28 });
    }
    let ate = false;
    for (const p of list) {
      if (p.data.held === this.turns) continue; // frenado por un acierto
      p.data.step = Math.min(p.data.steps, p.data.step + jump);
      const q = this.meteorPos(p.data, p.data.step);
      const arrive = p.data.step >= p.data.steps;
      if (arrive) ate = true;
      this.scene.tweens.add({ targets: p, x: q.x, y: q.y, duration: 520, ease: 'Sine.easeInOut', onComplete: () => arrive && !p.dead && !this.dead && this.eat(p) });
    }
    sfx('lair_meteor_whoosh', { minGap: 0.05 });
    return ate ? 1300 : 650;
  }

  onPhase(i) {
    sfx('lair_eater_roar');
    if (i === 3 && this.legend) {
      // AGUJERO NEGRO: un remolino oscuro gira detrás de él
      this.voidLayer = this.addLayer('bp_void', { u: 0.5, v: 0.5, scale: 1.5, depth: -1, anim: 'spin', alpha: 0.85 });
    }
  }

  wheel() {
    if (this.charges >= 2) return ['devastate'];
    if (this.legend && this.lastPhase) return ['callMeteor', 'inhale', 'rockSpit', 'callMeteor'];
    if (this.phase >= 2) return ['inhale', 'callMeteor', 'rockSpit'];
    if (this.phase === 1) return ['callMeteor', 'inhale'];
    return ['callMeteor'];
  }

  onStreakBreak() {
    Telegraph.banner(this.scene, '¡Racha de 3! ¡Meteoritos pulverizados!', { size: 42, y: 200, ms: 1400, color: '#FFE082' });
  }

  onAnswer(info) {
    if (this.dead) return;
    super.onAnswer(info);
    if (info.correct && info.streak > 0 && info.streak % this.cfg.streakToBreak === 0 && this.meteors().length) {
      for (const p of this.meteors()) this.breakPiece(p, 'streak');
      this.onStreakBreak();
    }
  }

  onMercy() {
    super.onMercy();
    for (const p of this.meteors()) this.breakPiece(p, 'mercy');
    this.charges = 0;
    this.inhaling = false;
    for (const b of this.rocks) if (!b.dead) this.scene.api.damage(b, 9999, { type: 'streak' });
  }

  drawExtra(g, time) {
    // recorrido de cada meteorito (puntos) y turnos que le faltan (bolitas)
    for (const p of this.meteors()) {
      const d = p.data;
      for (let k = d.step; k <= d.steps; k += 0.2) {
        const q = this.meteorPos(d, k);
        g.fillStyle(0xffd180, 0.85).fillCircle(q.x, q.y, Math.abs(k - Math.round(k)) < 0.05 ? 8 : 4);
      }
      const left = d.steps - d.step;
      for (let i = 0; i < left; i++) {
        const x = p.x - ((left - 1) * 16) / 2 + i * 16;
        g.fillStyle(0x2b2d42, 1).fillCircle(x, p.y - 64, 7);
        g.fillStyle(left === 1 ? 0xff5252 : 0xffab40, 1).fillCircle(x, p.y - 64, 5);
      }
    }
    if (this.inhaling) {
      const m = this.mouth();
      const k = (time * 0.004) % 1;
      g.lineStyle(4, 0xffe082, 0.8 * (1 - k)).strokeCircle(m.x - 30, m.y, 130 * (1 - k) + 20);
    }
    // cargas
    for (let i = 0; i < 2; i++) {
      const x = this.x - 14 + i * 28;
      const y = this.y - this.radius * 1.55;
      g.fillStyle(0x2b2d42, 1).fillCircle(x, y, 11);
      g.fillStyle(i < this.charges ? 0xff5252 : 0x5d5d6b, 1).fillCircle(x, y, 8);
    }
  }

  statusText() {
    if (this.choked) return { text: '¡ATRAGANTADO! Los golpes valen el doble', color: '#FFE082' };
    if (this.inhaling) return { text: '¡Aspira! Dale para que se atragante', color: '#FFE082' };
    if (this.shieldUp()) return { text: 'Coraza de magma: ¡acierta para romperla!', color: '#FFAB91' };
    if (this.charges >= 2) return { text: '¡Dos cargas! Prepara su aliento', color: '#FF8A80' };
    return { text: `Meteoritos: ${this.meteors().length} · Cargas: ${this.charges}/2`, color: '#FFCC80' };
  }

  questionSubtitle() {
    if (this.shieldUp()) return '¡Acierta para romper su coraza de magma!';
    if (this.meteors().some((p) => !p.data.heldOnce)) return '¡Acierta a la primera y frenas un meteorito!';
    return '¡Acierta para lanzar un golpe matemático!';
  }

  extraState() {
    return { meteors: this.meteors().map((p) => ({ step: p.data.step, steps: p.data.steps, x: Math.round(p.x), y: Math.round(p.y) })), charges: this.charges, eaten: this.eaten, intercepted: this.intercepted, inhaling: this.inhaling, choked: this.choked, rocks: this.rocksAlive() };
  }

  // ------------------------------------------------------------------ intro y derrota
  onIntro() {
    const s = this.scene;
    sfx('lair_eater_roar');
    // llega rodando por el cielo y se zampa un meteorito de aperitivo
    const m = this.mouth();
    this.shoot({ key: 'bp_meteor', x0: this.x - 700, y0: 80, x1: m.x, y1: m.y, ms: 1100, size: 90, arc: 60, spin: 0, onHit: () => {
      sfx('lair_chomp');
      s.tweens.add({ targets: this.scaleMul, x: 1.18, y: 0.86, duration: 130, yoyo: true, repeat: 1 });
      s.api.floatText(this.x, this.y - this.radius * 2.1, '¡Ñam!', { color: '#FFFFFF', size: 40 });
    } });
  }

  onDefeated() {
    const s = this.scene;
    const x = this.x;
    const y = this.y;
    sfx('lair_eater_roar');
    // empacho: escupe todos los meteoritos que se había comido
    for (let i = 0; i < 18; i++) s.time.delayedCall(i * 65, () => s.sys.isActive() && this.chunk(i % 3 ? 'bp_boulder' : 'bp_meteor', x + Phaser.Math.Between(-60, 60), y + Phaser.Math.Between(-80, 30), { scale: 0.1 }));
    s.time.delayedCall(1300, () => s.sys.isActive() && s.api.floatText(x, y - 200, '¡Menudo empacho de meteoritos!', { color: '#FFCC80', size: 30 }));
  }
}

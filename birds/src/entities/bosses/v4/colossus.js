// EL COLOSO MECÁNICO — jefe 'colossus' (jefe adicional 4.0, guarida «La Fortaleza de Engranajes»). Dueño: agente `bosses`.
//
// CÓMO SE LE GANA (8-9 años; un fallo nunca castiga): es una máquina con PARTES DESTRUIBLES (golpes de pájaro o
// explosiones; los puntitos dicen cuántos golpes faltan). Cada parte rota le provoca un CORTOCIRCUITO (pierde un 4 %).
//  · BRAZO GIGANTE (bp_arm, 2 golpes): flota delante de él. «BRAZO GUARDIÁN»: lo coloca a la altura por la que pasó tu
//    último pájaro para taparte el tiro. «PUÑETAZO»: aplasta una de tus estructuras.
//  · CAÑONES (bp_cannon, 2 golpes cada uno): cada disparo deja un BLOQUE DE CHATARRA delante de él (se va haciendo una
//    muralla). Sin cañones, no hay muralla.
//  · ESCUDO DE ENERGÍA (fase 2): lo rompe un acierto o una explosión.
//  · RAYO LÁSER (fase 3): barre el suelo y hace saltar los bloques… y después SE RECALIENTA: un turno aturdido en el
//    que los golpes valen el doble. En la fase 3 el NÚCLEO del pecho es un punto débil (×2).
//  Cada acierto es un golpe matemático al cuerpo; una racha de 3 desmonta brazo y cañones de golpe.
//  FASES: «Blindaje completo» → «Cañones al rojo» (67 %: repone los cañones) → «Núcleo al descubierto» (34 %).
//  LEGENDARIO: 9 aciertos, fase 4 «Sobrecarga» (dos brazos, disparos dobles, repara una vez más) y factor oculto.
import { LAIR_BOSS_INFO } from '../../../data/endgameBosses.js';
import LairBoss, { sfx, Telegraph, GROUND_Y, M } from './lairKit.js';

const BRASS = 0xffca6a;

export const COLOSSUS_INFO = LAIR_BOSS_INFO.colossus;

export default class ColossusBoss extends LairBoss {
  static bossId = 'colossus';
  static info = COLOSSUS_INFO;
  static config = {
    name: 'EL COLOSO MECÁNICO',
    title: '¡Desmonta sus brazos y sus cañones!',
    texture: 'boss_colossus',
    hurtTexture: 'boss_colossus_hurt',
    color: 0xb8860b,
    radius: 98,
    hp: 800,
    questionsToDefeat: 8, // auditoría 4.0: +1 (el combate dura lo bastante para ver sus mecánicas)
    music: 'lair_colossus',
    maxScrap: 4,
    phases: [
      { name: 'Blindaje completo', until: 0.67 },
      { name: 'Cañones al rojo', until: 0.34, banner: '¡Cañones al rojo!' },
      { name: 'Núcleo al descubierto', banner: '¡Su núcleo queda al descubierto!' },
    ],
    reward: { type: 'cosmetic', id: 'ex4_gearhat' },
  };

  static legendPhases = [
    { name: 'Blindaje completo', until: 0.76 },
    { name: 'Cañones al rojo', until: 0.51, banner: '¡Cañones al rojo!' },
    { name: 'Núcleo al descubierto', until: 0.26, banner: '¡Su núcleo queda al descubierto!' },
    { name: 'Sobrecarga', banner: '¡Sobrecarga! ¡Todo a máxima potencia!' },
  ];

  static attacks = {
    // BRAZO GUARDIÁN: el brazo se coloca donde pasó el último pájaro
    armGuard: {
      target(boss) {
        return boss.targetFor('armGuard', () => {
          const arm = boss.arms()[0];
          if (!arm || arm.data.busy) return null;
          const x = boss.homeX - 215;
          const py = boss.pathYAt(x);
          const y = Phaser.Math.Clamp(py == null ? Phaser.Math.Between(GROUND_Y - 330, GROUND_Y - 120) : py, GROUND_Y - 400, GROUND_Y - 90);
          if (Math.abs(y - arm.y) < 50) return null;
          return { x, y, arrow: true, arm };
        });
      },
      run(boss, t) {
        if (t.arm.dead) return;
        sfx('lair_servo');
        boss.scene.tweens.add({ targets: t.arm, x: t.x, y: t.y, duration: 500, ease: 'Sine.easeInOut' });
        Telegraph.banner(boss.scene, '¡Brazo guardián! Tapa tu último tiro', { size: 38, y: 200, ms: 1300 });
      },
    },
    // PUÑETAZO: el brazo vuela a una estructura, la aplasta y vuelve
    armSmash: {
      extraMs: 900,
      target(boss) {
        return boss.targetFor('armSmash', () => {
          const arm = boss.arms().find((a) => !a.data.busy);
          const spot = arm && boss.structureSpot();
          return spot ? { ...spot, radius: 110, color: 0xff7043, arm } : null;
        });
      },
      run(boss, t) {
        boss.smash(t.arm, t);
      },
    },
    // CAÑONAZOS: cada cañón deja un bloque de chatarra delante del coloso
    cannonVolley: {
      extraMs: 900,
      target(boss) {
        return boss.targetFor('cannonVolley', () => {
          const cannons = boss.piecesOf('cannon');
          if (!cannons.length || boss.scrapAlive() >= boss.cfg.maxScrap) return null;
          const spots = [];
          const shots = Math.min(boss.cfg.maxScrap - boss.scrapAlive(), cannons.length * (boss.legend && boss.lastPhase ? 2 : 1));
          for (let i = 0; i < shots; i++) {
            const s = boss.scrapSpot(spots);
            if (s) spots.push(s);
          }
          return spots.length ? { x: spots[0].x, y: spots[0].y, radius: 50, color: 0xffa726, spots, cannons } : null;
        });
      },
      run(boss, t) {
        Telegraph.banner(boss.scene, '¡Cañonazos! Levanta una muralla de chatarra', { size: 38, y: 200, ms: 1300 });
        t.spots.forEach((sp, i) => {
          const c = t.cannons[i % t.cannons.length];
          boss.after(i * 260, () => !c.dead && boss.fire(c, sp));
        });
      },
    },
    // ESCUDO DE ENERGÍA
    energyShield: {
      target(boss) {
        return boss.targetFor('energyShield', () => (boss.phase >= 1 && !boss.shieldUp() && !boss.overheated && boss.turns - boss.lastShieldTurn >= 3 ? { x: boss.x, y: boss.y, radius: boss.radius * 1.5, color: 0x64b5f6 } : null));
      },
      run(boss) {
        boss.lastShieldTurn = boss.turns;
        boss.cfg.shield = { hp: 1, breakBy: ['explosion', 'math', 'streak'], regen: false };
        boss.raiseShield(true);
        sfx('lair_shield');
        Telegraph.banner(boss.scene, '¡Escudo de energía! Un acierto lo rompe', { size: 38, y: 200, ms: 1400, stroke: '#0D47A1' });
      },
    },
    // RAYO LÁSER: barre el suelo; después se recalienta
    laser: {
      extraMs: 1100,
      target(boss) {
        return boss.targetFor('laser', () => (boss.phase >= 2 && boss.turns - boss.lastLaserTurn >= 3 ? { x: boss.homeX - 700, y: GROUND_Y - 30, arrow: true } : null));
      },
      run(boss) {
        boss.laserSweep();
      },
    },
    // REPARACIÓN: vuelve a montar el brazo o un cañón (pocas veces)
    repair: {
      target(boss) {
        return boss.targetFor('repair', () => {
          if (boss.repairs >= boss.maxRepairs() || boss.inMercy() || boss.phase < 2) return null;
          if (!boss.arms().length) return { x: boss.homeX - 215, y: GROUND_Y - 200, radius: 80, color: 0x64ffda, what: 'arm' };
          if (!boss.piecesOf('cannon').length) return { x: boss.homeX - 330, y: GROUND_Y - 50, radius: 70, color: 0x64ffda, what: 'cannon' };
          return null;
        });
      },
      run(boss, t) {
        boss.repairs++;
        sfx('lair_repair');
        if (t.what === 'arm') boss.mountArm(0);
        else boss.mountCannon(0);
        Telegraph.banner(boss.scene, t.what === 'arm' ? '¡Se atornilla un brazo nuevo!' : '¡Monta un cañón nuevo!', { size: 38, y: 200, ms: 1300 });
      },
    },
  };

  setup() {
    this.scrap = [];
    this.repairs = 0;
    this.lastShieldTurn = -9;
    this.lastLaserTurn = -9;
    this.overheated = false;
    if (this.legend) this.questionsToDefeat = 9;
    this.mountArm(0, true);
    this.mountCannon(0, true);
    this.mountCannon(1, true);
  }

  // ------------------------------------------------------------------ partes
  arms() {
    return this.piecesOf('arm');
  }

  maxRepairs() {
    return this.legend ? 2 : 1;
  }

  mountArm(i = 0, silent = false) {
    const p = this.addPiece({
      key: 'bp_arm',
      kind: 'arm',
      id: `brazo${i}`,
      x: this.homeX - 215,
      y: GROUND_Y - (i ? 330 : 170),
      size: 150,
      r: 58,
      hits: 2,
      rot: -0.5,
      bob: 7,
      color: BRASS,
      label: '¡Brazo desmontado!',
      data: { defense: true, busy: false },
    });
    if (!silent) this.scene.api.burst('spark', p.x, p.y, 14, 0x64ffda);
    return p;
  }

  mountCannon(i = 0, silent = false) {
    const p = this.addPiece({
      key: 'bp_cannon',
      kind: 'cannon',
      id: `canon${i}`,
      x: this.homeX - 330 - i * 150,
      y: GROUND_Y - 50,
      size: 104,
      r: 44,
      hits: 2,
      bob: 0,
      color: BRASS,
      label: '¡Cañón fuera de combate!',
      data: { defense: true },
    });
    if (!silent) this.scene.api.burst('spark', p.x, p.y, 14, 0x64ffda);
    return p;
  }

  onPieceBroken(p, why) {
    if (p.kind !== 'arm' && p.kind !== 'cannon') return;
    const s = this.scene;
    for (let i = 0; i < 5; i++) this.chunk(p.key, p.x + Phaser.Math.Between(-30, 30), p.y + Phaser.Math.Between(-30, 30), { scale: 0.07 });
    if (why === 'mercy' || this.dead) return;
    // CORTOCIRCUITO
    this.seen.shortCircuit = (this.seen.shortCircuit || 0) + 1;
    sfx('lair_zap');
    this.hp -= this.maxHp * 0.04;
    this.checkPhase();
    s.api.burst('spark', this.x, this.y - this.radius * 0.4, 18, 0x80d8ff);
    s.api.floatText(this.x, this.y - this.radius * 2.1, '¡Cortocircuito!', { color: '#80D8FF', size: 32 });
    this.sprite.setTintFill(0x80d8ff);
    this.after(140, () => this.sprite.scene && this.sprite.clearTint());
    if (!this.arms().length && !this.piecesOf('cannon').length) s.api.floatText(this.x, this.y - this.radius * 2.6, '¡Sin brazo ni cañones!', { color: '#FFFFFF', size: 28 });
  }

  scrapAlive() {
    this.scrap = this.scrap.filter((b) => b && !b.dead);
    return this.scrap.length;
  }

  /** Hueco para el siguiente bloque de chatarra: en columna delante del coloso */
  scrapSpot(taken = []) {
    const cols = [this.homeX - 150, this.homeX - 205];
    const all = [...this.scrap.filter((b) => !b.dead).map((b) => ({ x: b.x, y: b.y })), ...taken];
    for (const x of cols) {
      const n = all.filter((b) => Math.abs(b.x - x) < 30).length;
      if (n < 2) return { x, y: GROUND_Y - 27 - n * 54 };
    }
    return null;
  }

  fire(cannon, spot) {
    const s = this.scene;
    sfx('lair_cannon', { minGap: 0.05 });
    cannon.flash = 0.4;
    s.api.burst('dust', cannon.x - 30, cannon.y - 30, 6, 0xcfd8dc);
    this.shoot({
      key: 'bp_boulder',
      x0: cannon.x - 20,
      y0: cannon.y - 40,
      x1: spot.x,
      y1: spot.y,
      ms: 520,
      size: 46,
      arc: 170,
      tint: 0x9aa7b0,
      onHit: () => {
        // el bloque aparece ya apoyado (uno que cae se rompería contra el suelo)
        sfx('lair_thud', { intensity: 0.4, minGap: 0.05 });
        s.api.spawnBlock(
          { m: 'metal', x: spot.x, y: spot.y, w: 52, h: 52, hp: 110, tag: 'colossusScrap' },
          {
            onCreated: (b) => {
              b.lairOwn = true;
              this.scrap.push(b);
            },
          },
        );
      },
    });
  }

  smash(arm, t) {
    const s = this.scene;
    if (!arm || arm.dead) return;
    arm.data.busy = true;
    const home = { x: arm.x, y: arm.y };
    sfx('lair_servo');
    s.tweens.add({
      targets: arm,
      x: t.x,
      y: t.y,
      rot: -2.2,
      duration: 380,
      ease: 'Quad.easeIn',
      onComplete: () => {
        if (!s.sys.isActive() || this.dead || arm.dead) return;
        sfx('lair_thud');
        s.api.shake(300, 0.014);
        this.blast(t.x, t.y, t.radius || 110, 170, { tint: 0xcfd8dc });
        Telegraph.banner(s, '¡Puñetazo de acero!', { size: 40, y: 200, ms: 900 });
        s.tweens.add({ targets: arm, x: home.x, y: home.y, rot: -0.5, duration: 600, delay: 350, ease: 'Sine.easeInOut', onComplete: () => (arm.data.busy = false) });
      },
    });
  }

  laserSweep() {
    const s = this.scene;
    this.lastLaserTurn = this.turns;
    sfx('lair_laser');
    Telegraph.banner(s, '¡Rayo láser!', { size: 42, y: 200, ms: 900 });
    const x0 = this.x - this.radius;
    const y0 = this.y - this.radius * 0.2;
    const reach = 700;
    const beam = s.add.graphics().setDepth(this.sprite.depth + 2);
    const done = new Set();
    const o = { t: 0 };
    const src = { type: 'boss', id: 'colossus' };
    s.tweens.add({
      targets: o,
      t: 1,
      duration: 700,
      onUpdate: () => {
        if (!s.sys.isActive()) return;
        const wx = x0 - reach * o.t;
        beam.clear();
        beam.lineStyle(12, 0xff5252, 0.35).lineBetween(x0, y0, wx, GROUND_Y - 14);
        beam.lineStyle(4, 0xffffff, 0.9).lineBetween(x0, y0, wx, GROUND_Y - 14);
        s.api.burst('spark', wx, GROUND_Y - 12, 2, 0xff8a80);
        for (const b of s.api.blocks()) {
          if (done.has(b) || b.dead || b.body.isStatic || b.invulnerable || b.lairOwn || b.material === 'tnt' || b.x > x0 || b.x < wx || b.y < GROUND_Y - 260) continue;
          done.add(b);
          M().Sleeping.set(b.body, false);
          M().Body.setVelocity(b.body, { x: -1.5 - Math.random() * 1.5, y: -6 - Math.random() * 3 });
          s.api.damage(b, 30, src);
        }
      },
      onComplete: () => {
        beam.destroy();
        if (this.dead || !s.sys.isActive()) return;
        // SE RECALIENTA: un turno aturdido, golpes dobles, sin escudo
        this.overheated = true;
        this.seen.overheat = (this.seen.overheat || 0) + 1;
        this.breakShield();
        sfx('lair_steam');
        this.sprite.setTint(0xff8a65);
        s.api.burst('dust', this.x, this.y - this.radius, 16, 0xffffff);
        Telegraph.banner(s, '¡Se ha recalentado! Golpes dobles', { size: 40, y: 300, ms: 1500, color: '#FFE082' });
        this.stunFor(1, 2600);
      },
    });
    this.beam = beam;
  }

  onStunEnd() {
    this.overheated = false;
    if (this.sprite && this.sprite.scene) this.sprite.clearTint();
  }

  dmgMult() {
    return this.overheated ? 2 : 1;
  }

  // ------------------------------------------------------------------ fases y turnos
  onPhase(i) {
    sfx('lair_colossus_roar');
    if (i === 1) {
      // cañones al rojo: repone los que falten
      [0, 1].forEach((k) => {
        if (!this.pieces.some((p) => !p.dead && p.id === `canon${k}`)) this.after(500 + k * 300, () => this.mountCannon(k));
      });
    }
    if (i === 2) this.weakPoints.push({ dx: -0.12, dy: -0.05, r: 0.36, mult: 2 });
    if (i === 3) {
      // SOBRECARGA (legendario): segundo brazo y cañones repuestos
      this.setInvulnerable(1200);
      if (!this.pieces.some((p) => !p.dead && p.id === 'brazo0')) this.after(400, () => this.mountArm(0));
      this.after(700, () => this.mountArm(1));
      [0, 1].forEach((k) => {
        if (!this.pieces.some((p) => !p.dead && p.id === `canon${k}`)) this.after(900 + k * 300, () => this.mountCannon(k));
      });
    }
  }

  wheel() {
    if (this.legend && this.lastPhase) return ['cannonVolley', 'laser', 'armGuard', 'energyShield', 'armSmash', 'repair'];
    if (this.phase >= 2) return ['laser', 'energyShield', 'repair', 'cannonVolley', 'armGuard', 'armSmash'];
    if (this.phase === 1) return ['cannonVolley', 'energyShield', 'armGuard', 'armSmash'];
    return ['armGuard', 'cannonVolley', 'armSmash'];
  }

  onStreakBreak() {
    for (const p of this.pieces.slice()) if (p.data.defense) this.breakPiece(p, 'streak');
    Telegraph.banner(this.scene, '¡Racha de 3! ¡Se le caen los tornillos!', { size: 42, y: 200, ms: 1400, color: '#FFE082' });
  }

  onAnswer(info) {
    if (this.dead) return;
    const had = this.pieces.some((p) => !p.dead && p.data.defense);
    super.onAnswer(info);
    // BossBase solo avisa de la racha si hay escudo o placas: aquí también cuenta con piezas
    if (info.correct && had && !this.dead && info.streak > 0 && info.streak % this.cfg.streakToBreak === 0 && this.pieces.some((p) => !p.dead && p.data.defense)) this.onStreakBreak(info.streak);
  }

  onAttackStart(id) {
    if (id === 'laser') {
      sfx('lair_charge');
      this.scene.tweens.add({ targets: this.sprite, alpha: 0.6, duration: 120, yoyo: true, repeat: 3 });
    } else if (id === 'cannonVolley') for (const c of this.piecesOf('cannon')) c.flash = 0.45;
  }

  statusText() {
    if (this.overheated) return { text: '¡RECALENTADO! Los golpes valen el doble', color: '#FFE082' };
    if (this.shieldUp()) return { text: 'Escudo de energía: ¡acierta para romperlo!', color: '#90CAF9' };
    return { text: `Brazos: ${this.arms().length} · Cañones: ${this.piecesOf('cannon').length} · Chatarra: ${this.scrapAlive()}`, color: '#FFE082' };
  }

  questionSubtitle() {
    if (this.shieldUp()) return '¡Acierta para romper su escudo de energía!';
    if (this.overheated) return '¡Está recalentado! ¡Acierta y dale fuerte!';
    return '¡Acierta para lanzar un golpe matemático!';
  }

  extraState() {
    return { arms: this.arms().length, cannons: this.piecesOf('cannon').length, scrap: this.scrapAlive(), repairs: this.repairs, overheated: this.overheated, weak: this.weakPoints.length };
  }

  // ------------------------------------------------------------------ intro y derrota
  onIntro() {
    const s = this.scene;
    sfx('lair_colossus_roar');
    // las piezas caen del techo y se atornillan
    this.pieces.forEach((p, i) => {
      const y = p.y;
      p.y = y - 620;
      s.tweens.add({ targets: p, y, duration: 520, delay: 200 + i * 300, ease: 'Bounce.easeOut', onComplete: () => s.sys.isActive() && sfx('lair_thud', { intensity: 0.5, minGap: 0.05 }) });
    });
  }

  skipIntro() {
    super.skipIntro();
    for (const p of this.pieces) {
      const tw = this.scene.tweens.getTweensOf(p);
      for (const t of tw) t.complete();
    }
  }

  onDefeated() {
    const s = this.scene;
    const x = this.x;
    const y = this.y;
    sfx('lair_colossus_roar');
    if (this.beam && this.beam.scene) this.beam.destroy();
    // se desmonta tornillo a tornillo entre chispazos
    for (let i = 0; i < 18; i++)
      s.time.delayedCall(i * 65, () => {
        if (!s.sys.isActive()) return;
        this.chunk(i % 3 ? 'bp_arm' : 'bp_cannon', x + Phaser.Math.Between(-90, 90), y + Phaser.Math.Between(-140, 50), { scale: 0.08 });
        if (i % 4 === 0) s.api.burst('spark', x + Phaser.Math.Between(-80, 80), y - Phaser.Math.Between(0, 120), 10, 0x80d8ff);
      });
    s.time.delayedCall(1300, () => s.sys.isActive() && s.api.floatText(x, y - 200, '¡Se le han fundido los plomos!', { color: '#80D8FF', size: 30 }));
  }

  destroy() {
    if (this.beam && this.beam.scene) this.beam.destroy();
    super.destroy();
  }
}

// EL REY ESQUELETO — jefe 'skeletonKing' (jefe adicional 4.0, guarida «La Cripta del Rey»). Dueño: agente `bosses`.
//
// CÓMO SE LE GANA (8-9 años; un fallo nunca castiga):
//  · ESQUELETOS (enemy_skeleton): los levanta del suelo. Con DOS o más en pie «le prestan sus huesos»: los pájaros le
//    hacen la mitad de daño. Túmbalos (caen de un golpe) y vuelve a ser blando.
//  · BARRERAS DE HUESOS (bp_bonewall): bloques de verdad que apila delante de él para tapar los tiros rasos.
//  · ORBES MÁGICOS (bp_orb, fase 2): conjura orbes que giran a su alrededor. Un orbe se traga el rayo de tu siguiente
//    acierto (y se rompe); un pájaro lo revienta de un golpe. Si no los rompes, en su siguiente turno los LANZA:
//    cada orbe se convierte en un esqueleto nuevo o repara una barrera.
//  · En la fase 3 se le tambalea la CORONA: la cabeza es un punto débil (×2).
//  Cada acierto es un golpe matemático; una racha de 3 hace polvo orbes y barreras.
//  FASES: «Guardia de huesos» → «Magia oscura» (67 %) → «Rey sin trono» (34 %: se desmonta, se recompone y llama a dos).
//  LEGENDARIO: 9 aciertos, tres orbes, fase 4 «Ejército de huesos» (tormenta de huesos, más esqueletos) y factor oculto.
import { LAIR_BOSS_INFO } from '../../../data/endgameBosses.js';
import LairBoss, { sfx, Telegraph, GROUND_Y } from './lairKit.js';
import { eliteMinion } from '../../../data/enemies/v4elites.js';

const BONE = 0xf5f0dc;
const MAGIC = 0xce93d8;

export const SKELETONKING_INFO = LAIR_BOSS_INFO.skeletonKing;

export default class SkeletonKingBoss extends LairBoss {
  static bossId = 'skeletonKing';
  static minionType = 'skeleton';
  static info = SKELETONKING_INFO;
  static config = {
    name: 'EL REY ESQUELETO',
    title: '¡Tumba a sus esqueletos y rompe sus orbes!',
    texture: 'boss_skeletonking',
    hurtTexture: 'boss_skeletonking_hurt',
    color: 0x9575cd,
    radius: 90,
    hp: 700,
    questionsToDefeat: 8, // auditoría 4.0: +1 (el combate dura lo bastante para ver sus mecánicas)
    music: 'lair_skeleton',
    maxSkeletons: 3,
    maxWalls: 3,
    phases: [
      { name: 'Guardia de huesos', until: 0.67 },
      { name: 'Magia oscura', until: 0.34, banner: '¡Magia oscura!' },
      { name: 'Rey sin trono', banner: '¡Se desmonta… y se recompone!' },
    ],
    reward: { type: 'cosmetic', id: 'ex4_skullcrown' },
  };

  static legendPhases = [
    { name: 'Guardia de huesos', until: 0.76 },
    { name: 'Magia oscura', until: 0.51, banner: '¡Magia oscura!' },
    { name: 'Rey sin trono', until: 0.26, banner: '¡Se desmonta… y se recompone!' },
    { name: 'Ejército de huesos', banner: '¡Ejército de huesos!' },
  ];

  static attacks = {
    // LEVANTA ESQUELETOS
    raiseDead: {
      target(boss) {
        return boss.targetFor('raiseDead', () => {
          const room = boss.maxSkeletons() - boss.minionsAlive();
          if (room <= 0) return null;
          const x = boss.freeX(boss.homeX - 620, boss.homeX - 330, 44);
          if (x == null) return null;
          const x2 = room >= 2 && boss.phase >= 1 ? boss.freeX(boss.homeX - 620, boss.homeX - 330, 44) : null;
          return { x, y: GROUND_Y - 30, radius: 58, color: BONE, x2: x2 != null && Math.abs(x2 - x) > 70 ? x2 : null };
        });
      },
      run(boss, t) {
        sfx('lair_bones');
        for (const x of [t.x, t.x2]) if (x != null) boss.raiseSkeleton(x);
        Telegraph.banner(boss.scene, '¡Levanta a sus esqueletos!', { size: 38, y: 200, ms: 1100 });
      },
    },
    // BARRERA DE HUESOS
    boneWall: {
      target(boss) {
        return boss.targetFor('boneWall', () => {
          if (boss.wallsAlive() >= boss.maxWalls()) return null;
          const sp = boss.wallSpot();
          return sp ? { ...sp, radius: 66, color: BONE } : null;
        });
      },
      run(boss, t) {
        boss.buildWall(t);
        Telegraph.banner(boss.scene, '¡Barrera de huesos!', { size: 40, y: 200, ms: 1000 });
      },
    },
    // CONJURA ORBES
    conjure: {
      target(boss) {
        return boss.targetFor('conjure', () => (boss.phase >= 1 && !boss.orbs().length && boss.turns - boss.lastConjureTurn >= 3 ? { x: boss.x, y: boss.y - 20, radius: 175, color: MAGIC } : null));
      },
      run(boss) {
        boss.conjure();
      },
    },
    // LANZA LOS ORBES: cada uno se vuelve un esqueleto o repara/levanta una barrera
    orbVolley: {
      extraMs: 900,
      target(boss) {
        return boss.targetFor('orbVolley', () => {
          const orbs = boss.orbs();
          if (!orbs.length || boss.turns <= boss.lastConjureTurn) return null;
          const plan = [];
          let room = boss.maxSkeletons() - boss.minionsAlive();
          for (const o of orbs) {
            if (room > 0) {
              const x = boss.freeX(boss.homeX - 620, boss.homeX - 330, 44);
              if (x != null && plan.every((p) => Math.abs(p.x - x) > 70)) {
                plan.push({ o, what: 'skeleton', x, y: GROUND_Y - 30 });
                room--;
                continue;
              }
            }
            const hurt = boss.walls.find((b) => !b.dead && b.hp < b.maxHp * 0.95 && plan.every((p) => p.wall !== b));
            if (hurt) plan.push({ o, what: 'repair', x: hurt.x, y: hurt.y, wall: hurt });
            else plan.push({ o, what: 'fizz', x: boss.homeX - 300 - plan.length * 90, y: GROUND_Y - 40 });
          }
          return { x: plan[0].x, y: plan[0].y, radius: 58, color: MAGIC, plan };
        });
      },
      run(boss, t) {
        Telegraph.banner(boss.scene, '¡Lanza sus orbes mágicos!', { size: 38, y: 200, ms: 1200 });
        t.plan.forEach((p, i) => boss.after(i * 240, () => boss.castOrb(p)));
      },
    },
    // TORMENTA DE HUESOS (legendario, última fase): huesos sobre las estructuras y barreras como nuevas
    boneStorm: {
      extraMs: 1000,
      target(boss) {
        return boss.targetFor('boneStorm', () => {
          if (!boss.legend || !boss.lastPhase || boss.turns - boss.lastStormTurn < 3) return null;
          const a = boss.structureSpot() || { x: boss.homeX - 420, y: GROUND_Y - 50 };
          return { ...a, radius: 100, color: BONE };
        });
      },
      run(boss, t) {
        boss.lastStormTurn = boss.turns;
        Telegraph.banner(boss.scene, '¡Tormenta de huesos!', { size: 40, y: 200, ms: 1000 });
        [0, 1, 2, 3].forEach((i) =>
          boss.after(i * 180, () =>
            boss.shoot({ key: 'bp_bonewall', x0: t.x + (i - 1.5) * 70, y0: -60, x1: t.x + (i - 1.5) * 50, y1: t.y, ms: 480, size: 60, arc: 0, spin: 0.3, onHit: (x, y) => {
              sfx('lair_bones', { minGap: 0.05 });
              boss.blast(x, y, 80, 70, { tint: BONE });
            } }),
          ),
        );
        for (const b of boss.walls) if (!b.dead) boss.scene.api.repairBlocks({ x: b.x, y: b.y, radius: 30 });
      },
    },
  };

  setup() {
    this.walls = [];
    this.lastConjureTurn = -9;
    this.lastStormTurn = -9;
    this.orbAngle = 0;
    this.guardSaid = 0;
    if (this.legend) this.questionsToDefeat = 9;
  }

  // ------------------------------------------------------------------ esqueletos y barreras
  maxSkeletons() {
    return this.cfg.maxSkeletons + (this.legend && this.lastPhase ? 1 : 0);
  }

  maxWalls() {
    return this.cfg.maxWalls + (this.legend ? 1 : 0);
  }

  raiseSkeleton(x) {
    const def = eliteMinion('skeleton', x, GROUND_Y);
    this.scene.api.burst('dust', x, GROUND_Y - 10, 10, BONE);
    this.summon(def, 'pop');
  }

  guarded() {
    return this.minionsAlive() >= 2 && !this.inMercy();
  }

  wallsAlive() {
    this.walls = this.walls.filter((b) => b && !b.dead);
    return this.walls.length;
  }

  wallSpot() {
    const cols = [this.homeX - 170, this.homeX - 270];
    for (const x of cols) {
      const mine = this.walls.filter((b) => !b.dead && Math.abs(b.x - x) < 40);
      if (mine.length >= 2) continue;
      const y = GROUND_Y - 38 - mine.length * 76;
      // si ya hay una debajo, tiene que seguir en su sitio (no torcida ni caída)
      if (mine.length && Math.abs(mine[0].y - (GROUND_Y - 38)) > 14) continue;
      const busy = this.scene.api.blocksInRadius(x, y, 34).filter((b) => !mine.includes(b)).length || this.scene.api.enemiesInRadius(x, y, 60).length;
      if (!busy) return { x, y };
    }
    return null;
  }

  buildWall(sp) {
    sfx('lair_bones');
    this.scene.api.spawnBlock(
      { m: 'stone', x: sp.x, y: sp.y, w: 96, h: 76, hp: 120, texture: 'bp_bonewall', tag: 'boneWall' },
      {
        onCreated: (b) => {
          b.lairOwn = true;
          this.walls.push(b);
        },
      },
    );
  }

  // ------------------------------------------------------------------ orbes
  orbs() {
    return this.piecesOf('orb');
  }

  conjure() {
    const n = this.legend ? 3 : 2;
    this.lastConjureTurn = this.turns;
    sfx('lair_orb');
    for (let i = 0; i < n; i++)
      this.addPiece({
        key: 'bp_orb',
        kind: 'orb',
        id: `orbe${i}`,
        x: this.x,
        y: this.y,
        size: 82,
        r: 34,
        hits: 1,
        bob: 0,
        depth: 1.2,
        color: MAGIC,
        label: '¡Orbe reventado!',
        data: { defense: true, slot: i / n },
      });
    Telegraph.banner(this.scene, '¡Conjura orbes mágicos! Rómpelos antes de que los lance', { size: 34, y: 200, ms: 1700 });
  }

  castOrb(p) {
    const o = p.o;
    if (!o || o.dead || this.dead) return;
    const from = { x: o.x, y: o.y };
    this.removePiece(o, { fade: 0 });
    sfx('lair_orb_cast', { minGap: 0.05 });
    this.shoot({
      key: 'bp_orb',
      x0: from.x,
      y0: from.y,
      x1: p.x,
      y1: p.y,
      ms: 560,
      size: 64,
      arc: 110,
      spin: 0.2,
      trail: MAGIC,
      onHit: (x, y) => {
        this.scene.api.burst('spark', x, y, 14, MAGIC);
        if (p.what === 'skeleton' && this.minionsAlive() < this.maxSkeletons()) this.raiseSkeleton(x);
        else if (p.what === 'repair' && p.wall && !p.wall.dead) {
          this.scene.api.repairBlocks({ x: p.wall.x, y: p.wall.y, radius: 30 });
          this.scene.api.floatText(x, y - 60, '¡Barrera reparada!', { color: '#E1BEE7', size: 26 });
        }
      },
    });
  }

  absorbMath() {
    const orbs = this.orbs();
    if (!orbs.length) return false;
    const o = orbs[0];
    this.boltAt(o.x, o.y);
    o.label = '¡El orbe se traga el rayo… y revienta!';
    this.seen.orbAbsorb = (this.seen.orbAbsorb || 0) + 1;
    this.breakPiece(o, 'math');
    return true;
  }

  dmgMult(source) {
    if (!this.guarded()) return 1;
    if (source && source.type === 'bird' && this.scene.api.time > this.guardSaid) {
      this.guardSaid = this.scene.api.time + 2500;
      this.seen.guarded = (this.seen.guarded || 0) + 1;
      this.scene.api.floatText(this.x, this.y - this.radius * 2, '¡Sus esqueletos le prestan huesos! Túmbalos', { color: '#FFFFFF', size: 26 });
    }
    return 0.5;
  }

  // ------------------------------------------------------------------ fases y turnos
  onPhase(i) {
    const s = this.scene;
    sfx('lair_skeleton_laugh');
    if (i === 2) {
      // SE DESMONTA Y SE RECOMPONE: montón de huesos, invulnerable un momento, y llama a dos
      this.setInvulnerable(1800);
      s.tweens.add({ targets: this.scaleMul, y: 0.3, x: 1.25, duration: 320, yoyo: true, hold: 600, ease: 'Quad.easeIn' });
      for (let k = 0; k < 8; k++) this.after(k * 60, () => this.chunk('bp_bonewall', this.x + Phaser.Math.Between(-70, 70), this.y + Phaser.Math.Between(-90, 30), { scale: 0.06 }));
      this.after(900, () => sfx('lair_bones'));
      this.weakPoints.push({ dx: -0.08, dy: -0.78, r: 0.32, mult: 2 });
      this.after(1300, () => {
        s.api.floatText(this.x, this.y - this.radius * 2.4, '¡Se le tambalea la corona!', { color: '#FFE082', size: 28 });
        for (let k = 0; k < 2 && this.minionsAlive() + k < this.maxSkeletons(); k++) {
          const x = this.freeX(this.homeX - 620, this.homeX - 330, 44);
          if (x != null) this.raiseSkeleton(x);
        }
      });
    }
    if (i === 3) this.conjure();
  }

  wheel() {
    if (this.orbs().length && this.turns > this.lastConjureTurn) return ['orbVolley'];
    if (this.legend && this.lastPhase) return ['boneStorm', 'conjure', 'raiseDead', 'boneWall'];
    if (this.phase >= 1) return ['conjure', 'boneWall', 'raiseDead'];
    return ['raiseDead', 'boneWall'];
  }

  onStreakBreak() {
    Telegraph.banner(this.scene, '¡Racha de 3! ¡Orbes y barreras hechos polvo!', { size: 40, y: 200, ms: 1400, color: '#FFE082' });
  }

  onAnswer(info) {
    if (this.dead) return;
    super.onAnswer(info);
    if (info.correct && info.streak > 0 && info.streak % this.cfg.streakToBreak === 0 && (this.orbs().length || this.wallsAlive())) {
      for (const p of this.orbs()) {
        p.label = null;
        this.breakPiece(p, 'streak');
      }
      for (const b of this.walls) if (!b.dead) this.scene.api.damage(b, 9999, { type: 'streak' });
      this.onStreakBreak();
    }
  }

  onMercy() {
    super.onMercy();
    for (const b of this.walls) if (!b.dead) this.scene.api.damage(b, 9999, { type: 'streak' });
  }

  update(time, dt) {
    super.update(time, dt);
    if (this.dead) return;
    const list = this.orbs();
    if (list.length) {
      this.orbAngle += (dt / 1000) * 1.3;
      for (const p of list) {
        const a = this.orbAngle + p.data.slot * Math.PI * 2;
        p.x = this.x - 20 + Math.cos(a) * 170;
        p.y = this.y - 20 + Math.sin(a) * 135;
        p.rot = 0;
      }
    }
  }

  statusText() {
    const o = this.orbs().length;
    if (o) return { text: `Orbes mágicos: ${o} · ¡rómpelos!`, color: '#E1BEE7' };
    const m = this.minionsAlive();
    if (this.guarded()) return { text: `Esqueletos: ${m} · ¡le protegen!`, color: '#FFFFFF' };
    return { text: `Esqueletos: ${m} · Barreras: ${this.wallsAlive()}`, color: '#FFE082' };
  }

  questionSubtitle() {
    if (this.orbs().length) return '¡Acierta para reventar un orbe mágico!';
    return '¡Acierta para lanzar un golpe matemático!';
  }

  extraState() {
    return { orbs: this.orbs().length, walls: this.wallsAlive(), guarded: this.guarded(), weak: this.weakPoints.length };
  }

  // ------------------------------------------------------------------ intro y derrota
  onIntro() {
    const s = this.scene;
    sfx('lair_skeleton_laugh');
    // sale del suelo hueso a hueso y sus dos primeros guardias con él
    this.scaleMul.y = 0.1;
    s.tweens.add({ targets: this.scaleMul, y: 1, duration: 900, ease: 'Back.easeOut' });
    s.api.burst('dust', this.x, GROUND_Y - 10, 20, BONE);
    this.after(1100, () => {
      for (const dx of [-360, -500]) if (this.minionsAlive() < 2) this.raiseSkeleton(this.homeX + dx);
    });
    this.introGuards = true;
  }

  skipIntro() {
    super.skipIntro();
    this.scene.tweens.killTweensOf(this.scaleMul);
    this.scaleMul.x = this.scaleMul.y = 1;
  }

  onDefeated() {
    const s = this.scene;
    const x = this.x;
    const y = this.y;
    sfx('lair_skeleton_laugh');
    // se desmonta del todo y la corona sale rodando
    for (let i = 0; i < 20; i++) s.time.delayedCall(i * 60, () => s.sys.isActive() && this.chunk('bp_bonewall', x + Phaser.Math.Between(-80, 80), y + Phaser.Math.Between(-140, 50), { scale: 0.07 }));
    s.time.delayedCall(1300, () => {
      if (!s.sys.isActive()) return;
      sfx('lair_bones');
      s.api.floatText(x, y - 200, '¡Esta vez no se recompone!', { color: '#FFE082', size: 30 });
    });
  }
}

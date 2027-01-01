// LA REINA ARAÑA — jefe 'spiderQueen' (jefe adicional 4.0, guarida «El Telar de Seda»). Dueño: agente `bosses`.
//
// CÓMO SE LE GANA (8-9 años; un fallo nunca castiga):
//  · TELARAÑAS (bp_web): las teje en el aire JUSTO POR DONDE PASÓ TU ÚLTIMO PÁJARO (avisa con un anillo). Un pájaro que
//    toca una telaraña queda ATRAPADO un momento y sale con la mitad de fuerza: hay que cambiar de puntería… o
//    quemarlas: ACERTAR A LA PRIMERA quema una, una explosión las rompe y una racha de 3 las quema todas.
//  · ARAÑITAS (enemy_spiderling): las llama a su nido. Si hay dos o más, la cuidan y recupera un poco de vida cada turno.
//  · SE CUELGA DE SU HILO (fase 2): sube al techo. Un acierto (el rayo) o un pájaro directo CORTA EL HILO: se cae, se da
//    un batacazo y queda aturdida un turno (los golpes le duelen el doble).
//  · CAPULLO DE SEDA (fase 3): escudo que rompe un acierto o una explosión.
//  FASES: «El telar» → «El nido» (67 %) → «Furia de la reina» (34 %).
//  LEGENDARIA: 8 aciertos, fase 4 «Tormenta de seda» (teje de dos en dos, lluvia de seda sobre las estructuras) y
//  preguntas de factor oculto al final.
import { LAIR_BOSS_INFO } from '../../../data/endgameBosses.js';
import LairBoss, { sfx, Telegraph, GROUND_Y, M } from './lairKit.js';

const PURPLE = 0xb388ff;

export const SPIDERQUEEN_INFO = LAIR_BOSS_INFO.spiderQueen;

export default class SpiderQueenBoss extends LairBoss {
  static bossId = 'spiderQueen';
  static minionType = 'spiderling';
  static info = SPIDERQUEEN_INFO;
  static config = {
    name: 'LA REINA ARAÑA',
    title: '¡Cuidado con sus telarañas!',
    texture: 'boss_spiderqueen',
    hurtTexture: 'boss_spiderqueen_hurt',
    color: 0x8e4dd1,
    radius: 90,
    hp: 640,
    questionsToDefeat: 7, // auditoría 4.0: +1 (el combate dura lo bastante para ver sus mecánicas)
    music: 'lair_spider',
    maxWebs: 3,
    phases: [
      { name: 'El telar', until: 0.67 },
      { name: 'El nido', until: 0.34, banner: '¡El nido despierta!' },
      { name: 'Furia de la reina', banner: '¡Furia de la reina!' },
    ],
    reward: { type: 'cosmetic', id: 'ex4_spidertiara' },
  };

  static legendPhases = [
    { name: 'El telar', until: 0.76 },
    { name: 'El nido', until: 0.51, banner: '¡El nido despierta!' },
    { name: 'Furia de la reina', until: 0.26, banner: '¡Furia de la reina!' },
    { name: 'Tormenta de seda', banner: '¡Tormenta de seda!' },
  ];

  static attacks = {
    // TEJER: una telaraña donde pasó el último pájaro (dos en la fase legendaria final)
    weave: {
      target(boss) {
        return boss.targetFor('weave', () => {
          const max = boss.cfg.maxWebs + (boss.legend ? 1 : 0);
          if (boss.piecesOf('web').length >= max) return null;
          const a = boss.webSpot();
          if (!a) return null;
          const second = boss.legend && boss.lastPhase && boss.piecesOf('web').length + 1 < max ? boss.webSpot(a) : null;
          return { ...a, radius: 88, color: PURPLE, second };
        });
      },
      run(boss, t) {
        boss.weaveAt(t.x, t.y);
        if (t.second) boss.scene.api.warnRing(t.second.x, t.second.y, 88, { ms: 500, color: PURPLE, onDone: () => !boss.dead && boss.weaveAt(t.second.x, t.second.y) });
        Telegraph.banner(boss.scene, boss.lastShotPath.length ? '¡Teje por donde pasó tu pájaro!' : '¡Teje una telaraña!', { size: 38, y: 200, ms: 1200 });
      },
    },
    // NIDO: llama arañitas (una; desde la fase 2, dos)
    brood: {
      target(boss) {
        return boss.targetFor('brood', () => {
          const max = boss.phase >= 1 ? 3 : 2;
          if (boss.minionsAlive() >= max) return null;
          const x = boss.freeX(boss.homeX - 560, boss.homeX - 170, 46);
          if (x == null) return null;
          const n = boss.phase >= 1 && boss.minionsAlive() + 2 <= max ? 2 : 1;
          const x2 = n === 2 ? boss.freeX(boss.homeX - 560, boss.homeX - 170, 46) : null;
          return { x, y: GROUND_Y - 30, radius: 60, color: PURPLE, x2: x2 != null && Math.abs(x2 - x) > 60 ? x2 : null };
        });
      },
      run(boss, t) {
        sfx('lair_spider_call');
        for (const x of [t.x, t.x2]) if (x != null) boss.summon({ type: 'spiderling', x, y: GROUND_Y - 22 });
        Telegraph.banner(boss.scene, '¡Llama a sus arañitas!', { size: 38, y: 200, ms: 1100 });
      },
    },
    // SUBIR POR EL HILO
    ascend: {
      target(boss) {
        return boss.targetFor('ascend', () => (boss.phase >= 1 && !boss.hanging && boss.turns - boss.lastHangTurn >= 3 ? { x: boss.homeX, y: GROUND_Y - 420, arrow: true } : null));
      },
      run(boss) {
        boss.climb();
      },
    },
    // CAPULLO DE SEDA (escudo)
    cocoon: {
      target(boss) {
        return boss.targetFor('cocoon', () => (boss.phase >= 2 && !boss.shieldUp() && !boss.hanging && boss.turns - boss.lastCocoonTurn >= 3 ? { x: boss.x, y: boss.y, radius: boss.radius * 1.5, color: 0xffffff } : null));
      },
      run(boss) {
        boss.lastCocoonTurn = boss.turns;
        boss.cfg.shield = { hp: 1, breakBy: ['explosion', 'math', 'streak'], regen: false };
        boss.raiseShield(true);
        sfx('lair_web');
        Telegraph.banner(boss.scene, '¡Capullo de seda! Un acierto lo rompe', { size: 38, y: 200, ms: 1400, stroke: '#4A148C' });
      },
    },
    // LLUVIA DE SEDA (legendaria, fase 4): tres bolas de seda sobre las estructuras
    silkRain: {
      extraMs: 900,
      target(boss) {
        return boss.targetFor('silkRain', () => {
          if (!boss.legend || !boss.lastPhase) return null;
          const a = boss.structureSpot() || { x: boss.homeX - 380, y: GROUND_Y - 50 };
          return { ...a, radius: 95, color: 0xffffff };
        });
      },
      run(boss, t) {
        Telegraph.banner(boss.scene, '¡Lluvia de seda!', { size: 40, y: 200, ms: 1000 });
        [0, 1, 2].forEach((i) =>
          boss.after(i * 220, () =>
            boss.shoot({ key: 'bp_web', x0: boss.x - 40, y0: boss.y - boss.radius, x1: t.x + (i - 1) * 60, y1: t.y, ms: 620, size: 54, arc: 150, spin: 0.25, onHit: (x, y) => {
              sfx('lair_web', { minGap: 0.05 });
              boss.blast(x, y, 80, 70, { tint: 0xffffff });
            } }),
          ),
        );
      },
    },
  };

  setup() {
    this.hanging = false;
    this.lastHangTurn = -9;
    this.lastCocoonTurn = -9;
    this.exposed = false;
    this.groundY = this.body.position.y;
    if (this.legend) this.questionsToDefeat = 8;
  }

  // ------------------------------------------------------------------ telarañas
  /** Punto del último vuelo (zona media de la pantalla) lejos de otras telarañas; si no hay, uno al azar */
  webSpot(avoid = null) {
    const webs = this.piecesOf('web');
    const far = (p) => webs.every((w) => Math.hypot(w.x - p.x, w.y - p.y) > 170) && (!avoid || Math.hypot(avoid.x - p.x, avoid.y - p.y) > 170);
    const ok = (p) => p.x > 620 && p.x < this.homeX - 260 && p.y > 150 && p.y < GROUND_Y - 150;
    const cands = this.lastShotPath.filter((p) => ok(p) && far(p));
    if (cands.length) return { ...cands[Math.floor(cands.length * (0.35 + Math.random() * 0.3))] };
    for (let k = 0; k < 10; k++) {
      const p = { x: Phaser.Math.Between(760, this.homeX - 320), y: Phaser.Math.Between(260, GROUND_Y - 240) };
      if (far(p)) return p;
    }
    return null;
  }

  weaveAt(x, y) {
    sfx('lair_web');
    return this.addPiece({
      key: 'bp_web',
      kind: 'web',
      x,
      y,
      size: 170,
      solid: false,
      touchR: 66,
      alpha: 0.92,
      bob: 3,
      depth: -0.4,
      color: 0xffffff,
      label: '¡Telaraña rota!',
      onTouch: (bird, p) => this.trap(bird, p),
    });
  }

  trap(bird, web) {
    if (!bird.freeze || !bird.freeze(850, { visual: false, resume: 0.5 })) return;
    sfx('lair_web_catch');
    this.seen.trapped = (this.seen.trapped || 0) + 1;
    this.scene.api.floatText(web.x, web.y - 90, '¡Atrapado en la telaraña!', { color: '#FFFFFF', size: 30 });
    web.label = null;
    this.scene.tweens.add({ targets: web, size: web.size * 0.6, alpha: 0.4, duration: 800 });
    this.after(860, () => this.removePiece(web));
  }

  burnWeb(all = false) {
    const webs = this.piecesOf('web');
    if (!webs.length) return 0;
    const list = all ? webs : [webs[0]];
    for (const w of list) {
      w.label = all ? null : '¡Telaraña quemada!';
      this.scene.api.burst('spark', w.x, w.y, 14, 0xffb74d);
      this.breakPiece(w, 'math');
    }
    return list.length;
  }

  // ------------------------------------------------------------------ hilo
  climb() {
    if (this.hanging || this.dead) return;
    this.hanging = true;
    this.lastHangTurn = this.turns;
    this.hoverY = this.body.position.y;
    sfx('lair_spider_climb');
    this.scene.tweens.add({ targets: this, hoverY: GROUND_Y - 430, duration: 900, ease: 'Sine.easeInOut' });
    Telegraph.banner(this.scene, '¡Se cuelga de su hilo! Córtalo con un acierto', { size: 36, y: 200, ms: 1600 });
  }

  /** Corta el hilo: cae, batacazo (5 % de vida) y aturdida un turno */
  cutThread(why = 'math') {
    if (!this.hanging || this.dead) return false;
    this.hanging = false;
    this.seen.threadCut = (this.seen.threadCut || 0) + 1;
    const s = this.scene;
    s.tweens.killTweensOf(this);
    sfx('lair_thread');
    s.api.floatText(this.x, this.y - this.radius * 1.6, why === 'bird' ? '¡Hilo cortado de un picotazo!' : '¡El rayo corta su hilo!', { color: '#FFE082', size: 30 });
    s.tweens.add({
      targets: this,
      hoverY: this.groundY,
      duration: 420,
      ease: 'Quad.easeIn',
      onComplete: () => {
        this.hoverY = null;
        if (this.dead || !s.sys.isActive()) return;
        this.body.ignoreGravity = false;
        M().Body.setVelocity(this.body, { x: 0, y: 0 });
        s.api.shake(280, 0.012);
        s.api.burst('dust', this.x, GROUND_Y - 10, 18, 0xd1c4e9);
        sfx('lair_thud');
        this.hp -= this.maxHp * 0.05;
        this.checkPhase();
        s.api.floatText(this.x, this.y - this.radius * 2, '¡Menudo batacazo!', { color: '#FFFFFF', size: 32 });
        this.exposed = true;
        this.stunFor(1, 2600);
      },
    });
    return true;
  }

  onStunEnd() {
    this.exposed = false;
  }

  absorbMath() {
    if (this.hanging) {
      this.boltAt(this.x, this.y - this.radius);
      this.cutThread('math');
      return true;
    }
    return false;
  }

  dmgMult(source) {
    if (this.hanging && source && source.type === 'bird') this.after(10, () => this.cutThread('bird'));
    return this.exposed ? 2 : 1;
  }

  onAnswer(info) {
    super.onAnswer(info);
    if (this.dead || !info.correct) return;
    // cada acierto quema una telaraña; racha de 3: todas
    if (info.streak > 0 && info.streak % this.cfg.streakToBreak === 0) {
      if (this.burnWeb(true)) Telegraph.banner(this.scene, '¡Racha de 3! ¡Arden todas las telarañas!', { size: 40, y: 200, ms: 1300, color: '#FFE082' });
    } else if (this.firstTry) this.burnWeb(false);
  }

  // ------------------------------------------------------------------ turnos
  turnStep() {
    // las arañitas la cuidan: con dos o más recupera un poco (nunca por encima de la fase)
    if (this.minionsAlive() >= 2 && !this.inMercy() && this.hp < this.maxHp * 0.97) {
      const prev = this.phases[this.phase - 1];
      const cap = prev && typeof prev.until === 'number' ? this.maxHp * prev.until - 1 : this.maxHp;
      const amount = Math.max(0, Math.min(this.maxHp * 0.03, cap - this.hp));
      if (amount > 1) {
        this.heal(amount);
        this.seen.nursed = (this.seen.nursed || 0) + 1;
        sfx('lair_heal');
        this.scene.api.burst('star', this.x, this.y - this.radius, 8, 0x8bff8b);
        this.scene.api.floatText(this.x, this.y - this.radius * 2.1, '¡Sus arañitas la cuidan!', { color: '#B9F6CA', size: 28 });
      }
    }
    return 0;
  }

  wheel() {
    if (this.hanging) return ['weave', 'brood'];
    if (this.legend && this.lastPhase) return ['silkRain', 'weave', 'ascend', 'cocoon', 'brood'];
    if (this.phase >= 2) return ['cocoon', 'weave', 'ascend', 'brood'];
    if (this.phase === 1) return ['ascend', 'brood', 'weave'];
    return ['weave', 'brood'];
  }

  onPhase() {
    sfx('lair_spider_roar');
  }

  onMercy() {
    super.onMercy();
    this.burnWeb(true);
    if (this.hanging) this.cutThread('math');
  }

  onAttackStart(id) {
    if (id === 'weave' || id === 'cocoon' || id === 'silkRain') sfx('lair_spider_hiss');
  }

  drawExtra(g) {
    // el hilo del que cuelga
    if (this.hanging || (this.hoverY != null && !this.dead)) {
      g.lineStyle(4, 0xffffff, 0.85).lineBetween(this.x, -20, this.x, this.y - this.radius * 0.9);
      g.lineStyle(1.5, 0xd1c4e9, 0.9).lineBetween(this.x + 2, -20, this.x + 2, this.y - this.radius * 0.9);
    }
  }

  statusText() {
    if (this.exposed) return { text: '¡ATURDIDA! Los golpes valen el doble', color: '#FFE082' };
    if (this.hanging) return { text: 'Colgada de su hilo: ¡córtalo!', color: '#FFFFFF' };
    if (this.shieldUp()) return { text: 'Capullo de seda: ¡acierta para romperlo!', color: '#90CAF9' };
    const w = this.piecesOf('web').length;
    const m = this.minionsAlive();
    return w || m ? { text: `Telarañas: ${w} · Arañitas: ${m}`, color: '#E1BEE7' } : null;
  }

  questionSubtitle() {
    if (this.hanging) return '¡Acierta para cortar su hilo!';
    if (this.shieldUp()) return '¡Acierta para romper el capullo de seda!';
    if (this.piecesOf('web').length) return '¡Acierta a la primera y quemas una telaraña!';
    return '¡Acierta para lanzar un golpe matemático!';
  }

  extraState() {
    return { webs: this.piecesOf('web').length, hanging: this.hanging, exposed: this.exposed, path: this.lastShotPath.length };
  }

  // ------------------------------------------------------------------ intro y derrota
  onIntro() {
    const s = this.scene;
    sfx('lair_spider_roar');
    // baja por su hilo desde el techo y dos telarañas decoran la entrada un momento
    this.hoverY = this.groundY - 520;
    s.tweens.add({ targets: this, hoverY: this.groundY, duration: 1100, ease: 'Bounce.easeOut', onComplete: () => this.endIntroDrop() });
    this.after(900, () => this.weaveAt(this.homeX - 520, 330));
  }

  endIntroDrop() {
    if (this.hanging) return;
    this.hoverY = null;
    if (this.body) this.body.ignoreGravity = false;
  }

  skipIntro() {
    super.skipIntro();
    if (!this.hanging) {
      this.scene.tweens.killTweensOf(this);
      this.endIntroDrop();
    }
  }

  onDefeated() {
    const s = this.scene;
    const x = this.x;
    const y = this.y;
    sfx('lair_spider_roar');
    // se enreda en su propia seda: telarañas que se deshacen y la corona sale rodando
    for (let i = 0; i < 10; i++) s.time.delayedCall(i * 110, () => s.sys.isActive() && this.chunk('bp_web', x + Phaser.Math.Between(-90, 90), y + Phaser.Math.Between(-110, 40), { scale: 0.16 }));
    s.time.delayedCall(1300, () => s.sys.isActive() && s.api.floatText(x, y - 190, '¡La reina se enreda en su propia seda!', { color: '#E1BEE7', size: 30 }));
    // sus arañitas huyen (guardsFleeOnDefeat)
  }
}

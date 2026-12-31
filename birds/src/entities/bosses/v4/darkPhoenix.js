// EL FÉNIX OSCURO — jefe 'darkPhoenix' (jefe adicional 4.0, guarida «El Nido de Ceniza»). Dueño: agente `bosses`.
//
// CÓMO SE LE GANA (8-9 años; un fallo nunca castiga): VUELA y cambia de altura; y cuando lo vences… ¡RENACE UNA VEZ
// de sus cenizas (boss_darkphoenix2) con ataques distintos!
//  PRIMERA VIDA (sombra):
//   · PLANEO: cambia de altura (alto / medio / posado). POSADO en su nido los golpes valen ×1,5.
//   · BRASAS DE SOMBRA (fx4_purpleflame): dos brasas giran a su alrededor y paran a los pájaros. Un pájaro apaga una;
//     ACERTAR A LA PRIMERA las apaga todas.
//   · NUBES DE CENIZA (fx4_smoke): flotan dos turnos en mitad del camino y FRENAN al pájaro que las cruza.
//  SEGUNDA VIDA (luz):
//   · LLAMA SANADORA: avisa de que va a curarse; si le das (pájaro o acierto) antes de que acabe el turno, SE INTERRUMPE.
//   · ESCUDO DE LUZ: lo rompe un acierto o una explosión.
//   · BRASAS DE LUZ: tres, más rápidas. Y planea más a menudo.
//  FASES: «Alas de sombra» → «Lluvia de ceniza» (50 %) → renace → «Fénix renacido» → «Llama eterna».
//  LEGENDARIO: renace con más vida, una brasa más y fase final «Supernova» (escudo y brasas a la vez); factor oculto.
import { LAIR_BOSS_INFO } from '../../../data/endgameBosses.js';
import LairBoss, { sfx, Telegraph, GROUND_Y } from './lairKit.js';

const VIOLET = 0xb388ff;
const GOLD = 0xfff59d;
const HEIGHTS = { alto: 430, medio: 290 };

export const DARKPHOENIX_INFO = LAIR_BOSS_INFO.darkPhoenix;

export default class DarkPhoenixBoss extends LairBoss {
  static bossId = 'darkPhoenix';
  static info = DARKPHOENIX_INFO;
  static config = {
    name: 'EL FÉNIX OSCURO',
    title: '¡Cuidado: renace de sus cenizas!',
    texture: 'boss_darkphoenix',
    hurtTexture: 'boss_darkphoenix_hurt',
    color: 0x6a3fd1,
    radius: 88,
    hp: 620,
    questionsToDefeat: 7, // auditoría 4.0: +1 (el combate dura lo bastante para ver sus mecánicas)
    refills: 5, // dos vidas: más refuerzos
    music: 'lair_phoenix',
    spriteScale: 1.35,
    rebornHp: 0.5,
    phases: [
      { name: 'Alas de sombra', until: 0.5 },
      { name: 'Lluvia de ceniza', until: 'event', banner: '¡Lluvia de ceniza!' },
      { name: 'Fénix renacido', until: 0.26, banner: '¡EL FÉNIX RENACE!', music: 'lair_phoenix2' },
      { name: 'Llama eterna', banner: '¡Llama eterna!' },
    ],
    reward: { type: 'cosmetic', id: 'ex4_phoenixcape' },
  };

  static legendPhases = [
    { name: 'Alas de sombra', until: 0.5 },
    { name: 'Lluvia de ceniza', until: 'event', banner: '¡Lluvia de ceniza!' },
    { name: 'Fénix renacido', until: 0.42, banner: '¡EL FÉNIX RENACE!', music: 'lair_phoenix2' },
    { name: 'Llama eterna', until: 0.2, banner: '¡Llama eterna!' },
    { name: 'Supernova', banner: '¡Supernova!' },
  ];

  static attacks = {
    // PLANEO: cambia de altura (flecha hacia su nuevo sitio)
    glide: {
      target(boss) {
        return boss.targetFor('glide', () => {
          if (boss.rebirthing) return null;
          const opts = ['alto', 'medio', 'posado'].filter((h) => h !== boss.perch);
          const to = boss.glides % 3 === 1 ? 'posado' : opts[Math.floor(Math.random() * opts.length)];
          const perch = to === boss.perch ? opts[0] : to;
          return { x: boss.homeX, y: boss.perchY(perch), arrow: true, perch };
        });
      },
      run(boss, t) {
        boss.glideTo(t.perch);
      },
    },
    // BRASAS que giran a su alrededor
    embers: {
      target(boss) {
        return boss.targetFor('embers', () => (!boss.rebirthing && !boss.piecesOf('ember').length && boss.turns - boss.lastEmberTurn >= 2 ? { x: boss.x, y: boss.y, radius: 170, color: boss.reborn ? GOLD : VIOLET } : null));
      },
      run(boss) {
        boss.lightEmbers();
      },
    },
    // NUBES DE CENIZA (primera vida, fase 2)
    ashClouds: {
      target(boss) {
        return boss.targetFor('ashClouds', () => {
          if (boss.reborn || boss.phase < 1 || boss.piecesOf('ash').length) return null;
          const y1 = boss.pathYAt(1050);
          const a = { x: Phaser.Math.Between(980, 1120), y: Phaser.Math.Clamp(y1 == null ? 380 : y1, 220, GROUND_Y - 200) };
          const b = { x: Phaser.Math.Between(1250, 1400), y: Phaser.Math.Between(260, GROUND_Y - 260) };
          return { ...a, radius: 95, color: 0x9e9e9e, second: b };
        });
      },
      run(boss, t) {
        sfx('lair_ash');
        boss.ashAt(t.x, t.y);
        boss.scene.api.warnRing(t.second.x, t.second.y, 95, { ms: 450, color: 0x9e9e9e, onDone: () => !boss.dead && boss.ashAt(t.second.x, t.second.y) });
        Telegraph.banner(boss.scene, '¡Nubes de ceniza! Frenan a tu pájaro', { size: 38, y: 200, ms: 1300 });
      },
    },
    // LLAMA SANADORA (segunda vida): se cura al final del turno siguiente si nadie lo golpea
    healingFlame: {
      target(boss) {
        return boss.targetFor('healingFlame', () => (boss.reborn && !boss.rebirthing && !boss.healPending && boss.hp < boss.maxHp * 0.6 && boss.turns - boss.lastHealTurn >= 3 ? { x: boss.x, y: boss.y, radius: boss.radius * 1.4, color: 0x69f0ae } : null));
      },
      run(boss) {
        boss.healPending = true;
        boss.lastHealTurn = boss.turns;
        sfx('lair_charge');
        Telegraph.banner(boss.scene, '¡Prepara su llama sanadora! ¡Golpéalo para impedirlo!', { size: 34, y: 200, ms: 1900, color: '#B9F6CA' });
      },
    },
    // ESCUDO DE LUZ (segunda vida)
    lightShield: {
      target(boss) {
        return boss.targetFor('lightShield', () => (boss.reborn && !boss.rebirthing && boss.lastPhaseish() && !boss.shieldUp() && boss.turns - boss.lastShieldTurn >= 3 ? { x: boss.x, y: boss.y, radius: boss.radius * 1.5, color: GOLD } : null));
      },
      run(boss) {
        boss.lastShieldTurn = boss.turns;
        boss.cfg.shield = { hp: 1, breakBy: ['explosion', 'math', 'streak'], regen: false };
        boss.raiseShield(true);
        sfx('lair_shield');
        Telegraph.banner(boss.scene, '¡Escudo de luz! Un acierto lo rompe', { size: 38, y: 200, ms: 1400, stroke: '#0D47A1' });
        // SUPERNOVA (legendario): escudo y brasas a la vez
        if (boss.legend && boss.lastPhase && !boss.piecesOf('ember').length) boss.after(500, () => boss.lightEmbers());
      },
    },
  };

  setup() {
    this.reborn = false;
    this.rebirthing = false;
    this.perch = 'posado';
    this.glides = 0;
    this.lastEmberTurn = -9;
    this.lastHealTurn = -9;
    this.lastShieldTurn = -9;
    this.healPending = false;
    this.emberAngle = 0;
    this.nestY = this.body.position.y;
    this.hoverY = this.nestY;
  }

  lastPhaseish() {
    return this.phase >= 3;
  }

  // ------------------------------------------------------------------ vida y renacimiento
  hpFloor() {
    if (this.dead || this.defeating || !this.phases) return -Infinity;
    if (!this.reborn) return this.phase === 0 ? this.maxHp * 0.25 : 1;
    return super.hpFloor();
  }

  filterHp(v) {
    if (!this.reborn && !this.rebirthing && this.phase >= 1 && v <= 1.5) {
      this.rebirthing = true;
      this.scene.time.delayedCall(60, () => this.rebirth());
      return 1;
    }
    if (this.rebirthing) return Math.max(v, 1);
    return v;
  }

  checkPhase() {
    // primera vida: de «Alas de sombra» a «Lluvia de ceniza» por vida; el resto, tras renacer
    if (!this.reborn && this.phase >= 1) return;
    super.checkPhase();
  }

  /** RENACE: se hace cenizas, un huevo de luz y vuelve blanco y dorado con la mitad de la vida */
  rebirth() {
    const s = this.scene;
    if (this.dead || this.reborn || !s.sys.isActive()) return;
    this.seen.rebirth = true;
    this.setInvulnerable(3600);
    this.breakShield();
    for (const p of this.pieces.slice()) this.removePiece(p);
    this.healPending = false;
    sfx('lair_phoenix_fall');
    Telegraph.banner(s, '¡El Fénix Oscuro cae…!', { size: 50, y: 240, ms: 1300, color: '#E1BEE7' });
    s.api.burst('dust', this.x, this.y, 30, 0x555555);
    s.tweens.killTweensOf(this);
    this.perch = 'posado';
    s.tweens.add({ targets: this, hoverY: this.nestY, duration: 700, ease: 'Quad.easeIn' });
    this.sprite.setTint(0x444444);
    s.tweens.add({ targets: this.scaleMul, x: 0.35, y: 0.35, duration: 800, ease: 'Quad.easeIn' });
    this.after(1500, () => {
      // huevo de luz que late
      sfx('lair_phoenix_rise');
      s.api.shake(500, 0.01);
      for (let i = 0; i < 4; i++) this.after(i * 160, () => s.api.burst('spark', this.x, this.y, 16, i % 2 ? GOLD : 0x80d8ff));
      const fl = s.add.image(this.x, this.y, 'fx_flash').setDepth(this.sprite.depth + 2).setBlendMode('ADD').setScale(0.2).setTint(GOLD);
      s.tweens.add({ targets: fl, scale: 3.2, alpha: 0, duration: 900, onComplete: () => fl.destroy() });
    });
    this.after(2100, () => {
      this.reborn = true;
      this.rebirthing = false;
      this.data.texture = 'boss_darkphoenix2';
      this.data.hurtTexture = 'boss_darkphoenix2_hurt';
      this.hurt = false;
      this.sprite.clearTint();
      this.sprite.setTexture('boss_darkphoenix2');
      this.fitSprite();
      this.cfg.color = 0xffd54f;
      s.tweens.add({ targets: this.scaleMul, x: 1, y: 1, duration: 600, ease: 'Back.easeOut' });
      this.hp = this.maxHp * ((this.legend ? 0.67 : this.cfg.rebornHp) + 0.001);
      this.enterPhase(2);
      this.glideTo('medio', true);
      this.stunFor(1, 2400); // recién renacido: un turno aturdido
      this.after(1500, () => Telegraph.banner(s, 'Ahora sus ataques son de luz', { size: 36, y: 320, ms: 1500, color: '#FFF59D' }));
    });
  }

  absorbMath() {
    if (this.rebirthing) {
      this.boltAt(this.x, this.y);
      return true;
    }
    return false;
  }

  mathStrike() {
    const before = this.hp;
    const r = super.mathStrike();
    if (this.hp < before - 1) this.interruptHeal();
    if (!this.dead && this.hp < before - 1 && this.firstTry) this.snuffEmbers();
    // en la primera vida nunca muere: renace
    return this.reborn && !this.rebirthing ? r : false;
  }

  takeDamage(amount, source = null, point = null) {
    const before = this.hp;
    const r = super.takeDamage(amount, source, point);
    if (this.hp < before - 2) this.interruptHeal();
    return this.reborn && !this.rebirthing ? r : false;
  }

  dmgMult() {
    if (this.rebirthing) return 0;
    return this.perch === 'posado' ? 1.5 : 1;
  }

  // ------------------------------------------------------------------ vuelo
  perchY(perch) {
    return perch === 'posado' ? this.nestY : GROUND_Y - HEIGHTS[perch];
  }

  glideTo(perch, silent = false) {
    if (this.dead) return;
    this.perch = perch;
    this.glides++;
    sfx('lair_wing');
    this.scene.tweens.add({ targets: this, hoverY: this.perchY(perch), duration: 800, ease: 'Sine.easeInOut' });
    if (!silent) Telegraph.banner(this.scene, perch === 'posado' ? '¡Se posa en su nido! Ahora es más débil' : perch === 'alto' ? '¡Sube a lo más alto!' : '¡Planea a media altura!', { size: 38, y: 200, ms: 1200 });
  }

  // ------------------------------------------------------------------ brasas y ceniza
  lightEmbers() {
    const n = (this.reborn ? 3 : 2) + (this.legend ? 1 : 0);
    this.lastEmberTurn = this.turns;
    sfx('lair_ember');
    for (let i = 0; i < n; i++)
      this.addPiece({
        key: this.reborn ? 'fx4_blueflame' : 'fx4_purpleflame',
        kind: 'ember',
        id: `brasa${i}`,
        x: this.x,
        y: this.y,
        size: 84,
        r: 34,
        hits: 1,
        bob: 0,
        depth: 1.2,
        color: this.reborn ? 0x80d8ff : VIOLET,
        label: '¡Brasa apagada!',
        data: { defense: true, slot: i / n },
      });
    Telegraph.banner(this.scene, this.reborn ? '¡Brasas de luz!' : '¡Brasas de sombra! Acierta a la primera y se apagan', { size: 38, y: 200, ms: 1300 });
  }

  snuffEmbers() {
    const list = this.piecesOf('ember');
    if (!list.length) return;
    for (const p of list) {
      p.label = null;
      this.breakPiece(p, 'math');
    }
    this.scene.api.floatText(this.x, this.y - this.radius * 2.3, '¡El rayo apaga sus brasas!', { color: '#FFE082', size: 28 });
  }

  ashAt(x, y) {
    return this.addPiece({
      key: 'fx4_smoke',
      kind: 'ash',
      x,
      y,
      size: 190,
      solid: false,
      touchR: 78,
      alpha: 0.8,
      bob: 8,
      depth: -0.4,
      color: 0x9e9e9e,
      tint: 0x8d8d99,
      label: '¡Ceniza despejada!',
      data: { until: this.turns + 2 },
      onTouch: (bird, p) => {
        if (!this.scene.api.slowBird(0.55, 1200, bird)) return;
        sfx('lair_ash', { minGap: 0.1 });
        this.seen.slowed = (this.seen.slowed || 0) + 1;
        this.scene.api.floatText(p.x, p.y - 80, '¡La ceniza frena a tu pájaro!', { color: '#EEEEEE', size: 28 });
        this.scene.api.burst('dust', p.x, p.y, 12, 0x9e9e9e);
      },
    });
  }

  interruptHeal() {
    if (!this.healPending || this.dead) return;
    this.healPending = false;
    this.seen.healStopped = (this.seen.healStopped || 0) + 1;
    sfx('lair_piece_break');
    this.scene.api.floatText(this.x, this.y - this.radius * 2.5, '¡Llama sanadora interrumpida!', { color: '#B9F6CA', size: 30 });
  }

  // ------------------------------------------------------------------ turnos
  turnStep() {
    for (const p of this.piecesOf('ash')) if (this.turns >= p.data.until) this.removePiece(p, { fade: 500 });
    if (this.healPending && this.turns > this.lastHealTurn) {
      this.healPending = false;
      const prev = this.phases[this.phase - 1];
      const cap = prev && typeof prev.until === 'number' ? this.maxHp * prev.until - 1 : this.maxHp * 0.66;
      const amount = Math.max(0, Math.min(this.maxHp * 0.08, cap - this.hp));
      if (amount > 1) {
        this.heal(amount);
        this.seen.healed = (this.seen.healed || 0) + 1;
        sfx('lair_heal');
        this.scene.api.burst('star', this.x, this.y - this.radius, 12, 0x8bff8b);
        this.scene.api.floatText(this.x, this.y - this.radius * 2.2, '¡Se cura con su llama!', { color: '#B9F6CA', size: 30 });
        return 700;
      }
    }
    return 0;
  }

  wheel() {
    if (this.rebirthing) return [];
    if (this.reborn) {
      if (this.legend && this.lastPhase) return ['lightShield', 'glide', 'healingFlame', 'embers', 'glide'];
      if (this.phase >= 3) return ['lightShield', 'glide', 'embers', 'healingFlame', 'glide'];
      return ['healingFlame', 'embers', 'glide'];
    }
    if (this.phase >= 1) return ['ashClouds', 'glide', 'embers', 'glide'];
    return ['glide', 'embers', 'glide'];
  }

  onPhase(i) {
    if (i !== 2) sfx('lair_phoenix_cry');
  }

  onStreakBreak() {
    this.snuffEmbers();
  }

  onAnswer(info) {
    if (this.dead) return;
    const had = this.piecesOf('ember').length;
    super.onAnswer(info);
    if (info.correct && had && info.streak > 0 && info.streak % this.cfg.streakToBreak === 0) this.snuffEmbers();
  }

  onMercy() {
    super.onMercy();
    this.healPending = false;
    for (const p of this.piecesOf('ash')) this.removePiece(p);
    if (!this.rebirthing && this.perch !== 'posado') this.glideTo('posado', true);
  }

  update(time, dt) {
    super.update(time, dt);
    if (this.dead) return;
    // las brasas giran a su alrededor
    const list = this.piecesOf('ember');
    if (list.length) {
      this.emberAngle += (dt / 1000) * (this.reborn ? 1.7 : 1.1);
      for (const p of list) {
        const a = this.emberAngle + p.data.slot * Math.PI * 2;
        p.x = this.x + Math.cos(a) * 165;
        p.y = this.y + Math.sin(a) * 150;
        p.rot = 0;
      }
    }
  }

  drawExtra(g, time) {
    if (this.healPending) {
      const k = 0.5 + 0.5 * Math.sin(time * 0.01);
      g.lineStyle(6, 0x69f0ae, 0.5 + 0.4 * k).strokeCircle(this.x, this.y, this.radius * (1.25 + 0.1 * k));
    }
  }

  statusText() {
    if (this.rebirthing) return { text: '¡Está renaciendo de sus cenizas!', color: '#FFF59D' };
    if (this.healPending) return { text: '¡Va a curarse! ¡Golpéalo para impedirlo!', color: '#B9F6CA' };
    if (this.shieldUp()) return { text: 'Escudo de luz: ¡acierta para romperlo!', color: '#90CAF9' };
    const e = this.piecesOf('ember').length;
    const where = this.perch === 'posado' ? 'Posado: golpes ×1,5' : this.perch === 'alto' ? 'Vuela alto' : 'Vuela a media altura';
    return { text: e ? `${where} · Brasas: ${e}` : where, color: this.reborn ? '#FFF59D' : '#E1BEE7' };
  }

  questionSubtitle() {
    if (this.healPending) return '¡Acierta para interrumpir su llama sanadora!';
    if (this.shieldUp()) return '¡Acierta para romper su escudo de luz!';
    if (this.piecesOf('ember').length) return '¡Acierta a la primera y apagas sus brasas!';
    return '¡Acierta para lanzar un golpe matemático!';
  }

  extraState() {
    return { reborn: this.reborn, rebirthing: this.rebirthing, perch: this.perch, embers: this.piecesOf('ember').length, ash: this.piecesOf('ash').length, healPending: this.healPending, texture: this.sprite && this.sprite.texture ? this.sprite.texture.key : null };
  }

  // ------------------------------------------------------------------ intro y derrota
  onIntro() {
    sfx('lair_phoenix_cry');
    this.scene.api.burst('spark', this.x, this.y, 24, VIOLET);
    this.glideTo('medio', true);
  }

  skipIntro() {
    super.skipIntro();
    if (this.perch === 'posado' && !this.glides) this.glideTo('medio', true);
  }

  onDefeated() {
    const s = this.scene;
    const x = this.x;
    const y = this.y;
    sfx('lair_phoenix_fall');
    // esta vez se apaga del todo: plumas de luz que suben y una última chispa
    for (let i = 0; i < 16; i++) s.time.delayedCall(i * 70, () => s.sys.isActive() && this.chunk('bp_star', x + Phaser.Math.Between(-90, 90), y + Phaser.Math.Between(-90, 60), { scale: 0.09, tint: i % 2 ? GOLD : 0x80d8ff }));
    s.time.delayedCall(1300, () => s.sys.isActive() && s.api.floatText(x, y - 190, '¡Esta vez no vuelve a renacer!', { color: '#FFF59D', size: 30 }));
  }
}

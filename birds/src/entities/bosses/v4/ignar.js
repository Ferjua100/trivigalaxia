// IGNAR, EL DRAGÓN ETERNO — jefe final del MUNDO 10 «El Reino de los Dragones» ('ignar', 4.0).
// Escrito por el agente `world10` (su tarea incluye el jefe final del mundo); el bossId no cambia.
//
// CUATRO FASES realmente distintas (la vida marca el paso; cada acierto le quita una décima parte):
//  1. ALIENTO DE FUEGO (100-75 %). En tierra. Su llamarada enciende HOGUERAS entre el tirachinas y él: chamuscan (frenan)
//     al pájaro que las cruza, nunca lo eliminan. Cada ACIERTO apaga una. Debilidad: después de cada llamarada se queda
//     SIN ALIENTO un turno (su corazón de fuego brilla: golpe físico ×2 ahí y rayo ×1,5).
//  2. VUELO DEL DRAGÓN (75-50 %). Echa a volar y cambia de percha; lanza lluvias de bolas de fuego (avisadas con anillos).
//     Sus aleteos levantan dos CORRIENTES DE AIRE: úsalas para subir hasta él. Debilidad: dos golpes de pájaro en el aire
//     lo DERRIBAN (un turno entero aturdido en el suelo: ×1,5 y corazón al descubierto).
//  3. ERUPCIÓN DE LAVA (50-25 %). Aterriza y pisotea: GÉISERES de lava avisados que rompen el escenario y dejan ROCAS DE
//     LAVA. Debilidad: rompe una roca de lava cerca de él y su propia lava le quema (5 % de su vida).
//  4. EL REINO EN LLAMAS (25-0 %). El escenario arde (suelo en llamas, cielo rojo, música nueva) y tres ORBES DE FUEGO
//     giran a su alrededor parando los golpes: cada ACIERTO rompe uno (racha de 3: todos). Su corazón queda al descubierto.
//
// ASCENDIDO (this.variant === 'ascended'): un ataque más —el COMETA AZUL, que deja llamas azules que frenan más— y una
// QUINTA FASE, «Llama eterna»: al quedarse sin fuerzas renace en llamas azules con cuatro orbes y ataca cada turno.
//
// Un FALLO nunca castiga: Ignar solo reaviva una hoguera. Con los refuerzos (cfg.mercyOnRefill) cae al suelo y se apagan
// sus fuegos. Los aciertos le alcanzan siempre.
import BossBase, { bossTheme } from '../BossBase.js';
import AudioManager from '../../../core/AudioManager.js';
import PlaceholderFactory from '../../../core/PlaceholderFactory.js';
import * as Telegraph from '../../../ui/Telegraph.js';
import { DEPTHS, GROUND_Y, GAME_W, GAME_H } from '../../../config/constants.js';
import { keepUpright, sceneryTargets, texPoint, directHit, dropFromSky } from '../RobotBoss.js';
import { heatAt, scorchBird, dropVolcRock } from '../../../systems/mechanics/v4w10.js';

const M = () => Phaser.Physics.Matter.Matter;
const sfx = (name, opts) => AudioManager.play(name, opts);
const alive = (o) => o && o.scene;
const kill = (o) => {
  if (alive(o)) o.destroy();
};

AudioManager.registerMusic(
  'w10boss',
  bossTheme({
    root: 50, // Re
    scale: [0, 1, 4, 5, 7, 8, 10], // frigio dominante: suena a dragón y a castillo
    bpm: 138,
    drums: 'march',
    bassType: 'sawtooth',
    leadType: 'square',
    prog: [0, 0, 1, 0, 5, 4, 1, 0],
    bass: [0, null, 0, 0, null, 0, 4, null, 0, null, 0, 0, 2, null, 1, null],
    lead: [7, null, 8, 7, 5, null, 4, null, 7, null, 8, 10, 11, null, 10, 8, 7, null, 5, 4, 5, null, 7, null, 8, 7, 5, 4, 2, null, 0, null],
  }),
);
AudioManager.registerMusic(
  'w10boss2',
  bossTheme({
    root: 52,
    scale: [0, 1, 4, 5, 7, 8, 10],
    bpm: 158,
    drums: 'rock',
    bassType: 'sawtooth',
    leadType: 'sawtooth',
    prog: [0, 1, 0, 5, 0, 1, 4, 0],
    bass: [0, 0, null, 0, 0, null, 1, 0, 0, 0, null, 0, 4, null, 2, 1],
    lead: [7, 8, 7, null, 11, 10, 8, null, 7, 8, 10, 11, 12, null, 11, 10, 8, 7, 8, null, 5, 4, 5, 7, 8, null, 7, 5, 4, null, 7, null],
  }),
);

const ORB = { arc: 56, hp: 36, spin: 42, label: 'Orbe de fuego', drawArc: false, color: 0xff8a30 };

export default class IgnarBoss extends BossBase {
  static bossId = 'ignar';
  static config = {
    name: 'IGNAR, EL DRAGÓN ETERNO',
    title: '¡Cuatro fases de fuego!',
    texture: 'boss_ignar',
    hurtTexture: 'boss_ignar_hurt',
    color: 0xff6a1a,
    radius: 98,
    spriteScale: 1.55,
    hp: 900,
    density: 0.006,
    points: 60000,
    questionsToDefeat: 11,
    noRotate: true,
    music: 'w10boss',
    streakMode: 'every',
    streakToBreak: 3,
    mercyOnRefill: true,
    charge: { keep: 0.4, lastPhases: 1, ascendedLastPhases: 2 }, // auditoría 4.0: en la fase final hay que golpearle con el pájaro (ver BossBase)
    guardsFleeOnDefeat: true,
    maxHitRatio: 0.04, // (al descubierto: el doble; ver applyState)
    maxTurnRatio: 0.05,
    refills: 4,
    impactScale: 0.35,
    attackEvery: 1,
    counterOnWrong: 'rekindle',
    introMs: 2700,
    refillBirds: ['red', 'yellow', 'red'],
    mercyTurns: 3, // auditoría 4.0: la tregua cubre los tres pájaros de refuerzo (rayos completos: siempre se puede ganar con aciertos)
    maxFires: 3,
    flyHeights: [420, 520, 400],
    phases: [
      { name: 'Aliento de fuego', until: 0.75 },
      { name: 'Vuelo del dragón', until: 0.5, banner: '¡Ignar echa a volar!' },
      { name: 'Erupción de lava', until: 0.25, banner: '¡Erupción de lava!' },
      { name: 'El reino en llamas', banner: '¡El reino en llamas!', music: 'w10boss2' },
    ],
    // fases de la versión ASCENDIDA (una más)
    ascendedPhases: [
      { name: 'Aliento de fuego', until: 0.8 },
      { name: 'Vuelo del dragón', until: 0.6, banner: '¡Ignar echa a volar!' },
      { name: 'Erupción de lava', until: 0.4, banner: '¡Erupción de lava!' },
      { name: 'El reino en llamas', until: 0.14, banner: '¡El reino en llamas!', music: 'w10boss2' },
      { name: 'Llama eterna', banner: '¡Ignar renace en llamas azules!' },
    ],
    reward: { type: 'cosmetic', id: 'ex4_dragoncrown' },
  };

  /** Ficha para el álbum (la lee quien pinte la ficha del jefe: IgnarBoss.album) */
  static album = {
    story: 'Ignar duerme sobre el tesoro del Palacio del Dragón Dorado desde antes de que existieran las tablas de multiplicar. Dicen que su fuego no se apaga nunca… pero cada acierto le quita un poco de llama.',
    difficulty: 4,
    abilities: ['Aliento de fuego que enciende hogueras', 'Vuelo y lluvia de bolas de fuego', 'Géiseres y rocas de lava', 'Orbes de fuego que paran los golpes'],
    phases: [
      { name: 'Aliento de fuego', text: 'En tierra. Enciende hogueras que chamuscan a los pájaros; después de soplar se queda sin aliento.' },
      { name: 'Vuelo del dragón', text: 'Vuela de percha en percha y lanza lluvia de fuego. Sus aleteos levantan remolinos para subir hasta él.' },
      { name: 'Erupción de lava', text: 'Géiseres avisados que dejan rocas de lava: rómpelas junto a él y se quema con su propia lava.' },
      { name: 'El reino en llamas', text: 'El salón arde y tres orbes de fuego lo protegen. Cada acierto rompe uno.' },
    ],
    ascended: { phase: { name: 'Llama eterna', text: 'Cuando parece vencido, renace en llamas azules con cuatro orbes.' }, attack: 'Cometa azul' },
    weaknesses: ['Su corazón de fuego cuando se queda sin aliento', 'Dos golpes en el aire lo derriban', 'Las rocas de lava que deja él mismo', 'Los aciertos apagan hogueras y rompen orbes'],
    rewards: ['ex4_dragoncrown', 'frame_dragon'],
  };

  /**
   * INTEGRACIÓN 4.0: misma ficha con la forma común `static info` que leen bossFile(id) y el álbum
   * (fases como lista de nombres; `ascendedPhases` = las mismas más la fase extra del ascendido).
   */
  static get info() {
    const a = IgnarBoss.album;
    const names = a.phases.map((p) => p.name);
    return { id: 'ignar', story: a.story, abilities: a.abilities, phases: names, ascendedPhases: [...names, a.ascended.phase.name], weaknesses: a.weaknesses, difficulty: a.difficulty, rewards: a.rewards };
  }

  static attacks = {
    // llamarada: enciende hogueras en el suelo (anillo de aviso en cada una)
    flameBreath: {
      extraMs: 900,
      target(boss) {
        const n = 2;
        const spots = [];
        for (let i = 0; i < n; i++) {
          const s = boss.pickFireSpot(spots);
          if (s) spots.push(s);
        }
        if (!spots.length) return null;
        boss.breathTargets = spots;
        return { x: spots[0].x, y: GROUND_Y - 70, radius: 74, color: 0xff7043 };
      },
      run(boss) {
        boss.breathe(boss.breathTargets || []);
      },
    },
    // un fallo: reaviva (o enciende) una hoguera. No castiga.
    rekindle: {
      extraMs: 500,
      target(boss) {
        if (boss.mode !== 'ground') return null;
        const s = boss.pickFireSpot([]);
        if (!s) return null;
        boss.breathTargets = [s];
        return { x: s.x, y: GROUND_Y - 70, radius: 74, color: 0xff7043 };
      },
      run(boss) {
        boss.breathe(boss.breathTargets || [], { quiet: true });
      },
    },
    // (vuelo) cambia de percha: el anillo marca dónde se va a quedar
    swoop: {
      extraMs: 900,
      target(boss) {
        if (boss.mode !== 'air') return null;
        const p = boss.nextPerch();
        return { x: p.x, y: p.y, radius: boss.radius * 1.2, color: 0xffb74d };
      },
      run(boss, t) {
        boss.flyTo(t.x, t.y);
      },
    },
    // (vuelo) lluvia de bolas de fuego sobre el escenario
    fireRain: {
      extraMs: 1100,
      target(boss) {
        const picks = sceneryTargets(boss, 3, { minDx: 120, spread: 140, avoid: boss.fires }).filter((p) => !boss.nearSling(p.x));
        if (!picks.length) return null;
        boss.rainTargets = picks;
        return { x: picks[0].x, y: picks[0].y, radius: 80, color: 0xff5722 };
      },
      run(boss) {
        const s = boss.scene;
        (boss.rainTargets || []).forEach((t, i) => {
          if (i === 0) boss.dropFireball(t.x, t.y);
          else Telegraph.ring(s, t.x, t.y, 80, { ms: 450 + i * 160, color: 0xff5722, onDone: () => !boss.dead && boss.dropFireball(t.x, t.y) });
        });
        Telegraph.banner(s, '¡Lluvia de fuego!', { size: 42, y: 200, ms: 1100, stroke: '#BF360C' });
      },
    },
    // (erupción) tres géiseres de lava delante de él; cada uno deja una roca de lava
    eruption: {
      extraMs: 1500,
      target(boss) {
        const xs = boss.geyserSpots();
        if (!xs.length) return null;
        boss.geyserXs = xs;
        return { x: xs[0], y: GROUND_Y - 30, radius: 84, color: 0xff3d00 };
      },
      run(boss) {
        const s = boss.scene;
        (boss.geyserXs || []).forEach((x, i) => {
          if (i === 0) boss.geyser(x);
          else Telegraph.ring(s, x, GROUND_Y - 30, 84, { ms: 380 + i * 260, color: 0xff3d00, onDone: () => !boss.dead && boss.geyser(x) });
        });
        Telegraph.banner(s, '¡Géiseres de lava!', { size: 42, y: 200, ms: 1100, stroke: '#BF360C' });
        boss.stomp();
      },
    },
    // (erupción) rocas volcánicas del cielo
    rockRain: {
      extraMs: 1500,
      target(boss) {
        const picks = sceneryTargets(boss, 2, { minDx: 200, spread: 200 }).filter((p) => !boss.nearSling(p.x));
        if (!picks.length) return null;
        boss.rockTargets = picks;
        return { x: picks[0].x, y: GROUND_Y - 30, radius: 90, color: 0xff7043 };
      },
      run(boss) {
        const s = boss.scene;
        (boss.rockTargets || []).forEach((t, i) => {
          const go = () => !boss.dead && dropVolcRock(s, t.x, { damage: 70, radius: 100, source: 'boss', tag: 'w10_lavarock', hp: 26, size: 50, onRock: (b) => boss.armLavaRock(b) });
          if (i === 0) go();
          else Telegraph.ring(s, t.x, GROUND_Y - 30, 90, { ms: 420, color: 0xff7043, onDone: go });
        });
        Telegraph.banner(s, '¡Rocas del volcán!', { size: 42, y: 200, ms: 1100, stroke: '#BF360C' });
      },
    },
    // (ASCENDIDO) cometa azul: estalla y deja una llama azul
    comet: {
      extraMs: 1200,
      target(boss) {
        const s = boss.pickFireSpot([]);
        if (!s) return null;
        boss.cometTarget = s;
        return { x: s.x, y: GROUND_Y - 60, radius: 100, color: 0x64b5f6 };
      },
      run(boss) {
        boss.dropComet(boss.cometTarget);
      },
    },
  };

  // ------------------------------------------------------------------ montaje
  init() {
    const s = this.scene;
    this.ascendedForm = this.variant === 'ascended';
    if (this.ascendedForm) {
      this.phases = this.cfg.ascendedPhases;
      this.questionsToDefeat = Math.max(this.questionsToDefeat, 13);
      if (this.hud && this.hud.phaseText) this.hud.phaseText.x = this.hud.w / 2 - 20 - 30 * this.phases.length;
    }
    // en la barra cabe el nombre corto (el rótulo de la intro lleva el completo)
    if (this.hud && this.hud.name) this.hud.name.setText('IGNAR');
    this.home = { x: this.x, y: this.y };
    this.mode = 'ground'; // ground | takeoff | air | land | down
    this.flyTarget = null;
    this.perchIdx = 0;
    this.fires = [];
    this.lavaRocks = [];
    this.pools = [];
    this.drafts = [];
    this.airHits = 0;
    this.airBirds = new WeakSet();
    this.caps = { hit: this.cfg.maxHitRatio, turn: this.cfg.maxTurnRatio };
    this.winded = false;
    this.downTurns = 0;
    this.seq = 0;
    this.phaseTurns = 0;
    this.blue = false;
    this.inferno = null;
    for (const k of ['fx_flame', 'fx4_blueflame', 'bp_fireball', 'bp_meteor', 'obj_volcrock', 'fx_w10_lava', 'fx_w10_heart', 'fx_scorch', 'fx_flash']) PlaceholderFactory.ensure(s, k);
    // corazón de fuego (punto débil): solo se ve cuando está al descubierto
    this.heart = this.addLayer('fx_w10_heart', { u: 0.5, v: 0.56, scale: 0.34, depth: 1, anim: 'pulse', alpha: 0 });
    this.heart.sprite.setBlendMode('ADD');
    this.heartWeak = { dx: 0, dy: 0.12, r: 0.42, mult: 2 };
    this.applyState();
  }

  debugState() {
    return {
      mode: this.mode,
      fires: this.fires.map((f) => Math.round(f.x)),
      winded: this.winded,
      airHits: this.airHits,
      downTurns: this.downTurns,
      orbs: this.intactParts().length,
      lavaRocks: this.lavaRocks.filter((b) => !b.dead).length,
      drafts: this.drafts.length,
      inferno: !!this.inferno,
      blue: this.blue,
      mult: this.mathDamageMult,
      weak: this.weakPoints.length,
      phases: this.phases.length,
      x: Math.round(this.x),
      y: Math.round(this.y),
    };
  }

  get exposed() {
    return this.winded || this.mode === 'down' || this.phase >= 3;
  }

  /** Multiplicadores, punto débil y brillo del corazón según el estado */
  applyState() {
    const ex = this.exposed && !this.dead;
    this.weakPoints = ex ? [this.heartWeak] : [];
    this.mathDamageMult = this.winded || this.mode === 'down' ? 1.5 : 1;
    // al descubierto, los golpes físicos pueden quitarle el doble por disparo
    this.cfg.maxHitRatio = this.caps.hit * (ex ? 2 : 1);
    this.cfg.maxTurnRatio = this.caps.turn * (ex ? 2 : 1);
    if (this.heart && !this.heart.hidden) this.scene.tweens.add({ targets: this.heart, alpha: ex ? 0.95 : 0, duration: 350 });
  }

  statusText() {
    if (this.mode === 'down') return { text: '¡Derribado! ¡Dale ahora!', color: '#FFE082' };
    if (this.winded) return { text: '¡Sin aliento! Su corazón brilla', color: '#FFE082' };
    if (this.mode === 'air' || this.mode === 'takeoff') return { text: `Volando: dale en el aire (${Math.min(this.airHits, 2)}/2)`, color: '#FFCC80' };
    const orbs = this.intactParts().length;
    if (orbs) return { text: `Orbes de fuego: ${orbs} (un acierto rompe uno)`, color: this.blue ? '#90CAF9' : '#FFAB91' };
    if (this.phase >= 3) return { text: '¡Su corazón está al descubierto!', color: '#FFE082' };
    if (this.phase === 2) return { text: 'Rompe una roca de lava junto a él', color: '#FFAB91' };
    if (this.fires.length) return { text: `Hogueras: ${this.fires.length} (un acierto apaga una)`, color: '#FFAB91' };
    return { text: 'Toma aire…', color: '#FFFFFF' };
  }

  questionSubtitle() {
    if (this.mode === 'down' || this.winded) return '¡Está indefenso! Acierta: ¡golpe más fuerte!';
    if (this.intactParts().length) return '¡Acierta y romperás un orbe de fuego!';
    if (this.fires.length) return '¡Acierta: golpe matemático y una hoguera menos!';
    return '¡Acierta para lanzar un golpe matemático!';
  }

  /** En la fase de erupción (y en la llama eterna), una de cada dos preguntas es de factor oculto: 7 × ? = 56 */
  getQuestionConstraints() {
    const out = super.getQuestionConstraints() || {};
    if (!this.dead && (this.phase === 2 || this.phase === 4) && this.turns % 2 === 1) out.hidden = true;
    return Object.keys(out).length ? out : null;
  }

  // ------------------------------------------------------------------ puntos del dibujo
  mouth() {
    return texPoint(this, 0.56, 0.2);
  }

  nearSling(x) {
    return x < 1160;
  }

  // ------------------------------------------------------------------ hogueras
  maxFires() {
    return (this.cfg.maxFires || 2) + (this.phase >= 3 ? 1 : 0);
  }

  /** Sitio libre en el suelo para una hoguera, entre el tirachinas y el jefe */
  pickFireSpot(taken = []) {
    if (this.fires.length + taken.length >= this.maxFires()) return null;
    const avoid = [...this.fires, ...taken];
    const lo = 1190;
    const hi = Math.max(lo + 80, this.home.x - this.radius - 150);
    const cands = [];
    for (let x = lo; x <= hi; x += 45) {
      if (avoid.some((a) => Math.abs(a.x - x) < 150)) continue;
      if (this.scene.blocks.some((b) => !b.dead && Math.abs(b.x - x) < b.w / 2 + 26 && b.y + b.h / 2 > GROUND_Y - 150)) continue;
      if (this.scene.enemies.some((e) => !e.dead && e !== this && Math.abs(e.x - x) < (e.radius || 30) + 30 && e.y > GROUND_Y - 170)) continue;
      cands.push(x);
    }
    if (!cands.length) return null;
    return { x: cands[Math.floor(Math.random() * cands.length)] };
  }

  addFire(x, { blue = this.blue, turns = 3 } = {}) {
    const s = this.scene;
    if (this.dead || !s.sys.isActive()) return null;
    const key = blue ? 'fx4_blueflame' : 'fx_flame';
    const h = 200;
    const imgs = [0, 1, 2].map((i) => {
      const im = s.add.image(x + (i - 1) * 22, GROUND_Y + 4, key).setOrigin(0.5, 1).setDepth(DEPTHS.fx - 0.3).setAlpha(0);
      im.baseK = ((i === 1 ? h : h * 0.68) / im.height);
      im.setScale(im.baseK * 0.2);
      s.tweens.add({ targets: im, alpha: i === 1 ? 0.95 : 0.8, duration: 300 });
      return im;
    });
    const glow = s.add.image(x, GROUND_Y - 40, 'fx_flash').setBlendMode('ADD').setTint(blue ? 0x4fa8ff : 0xff7a1a).setDepth(DEPTHS.fx - 0.4).setScale(1.5).setAlpha(0.4);
    const f = { x, h, imgs, glow, blue, turnsLeft: turns, born: s.gameTime || 0 };
    this.fires.push(f);
    sfx('w10_vent', { minGap: 0.1 });
    s.api.burst('fire', x, GROUND_Y - 30, 10);
    heatAt(s, x, GROUND_Y - 50, 90, 1, 'ignar');
    return f;
  }

  removeFire(f, text = null) {
    const s = this.scene;
    this.fires = this.fires.filter((x) => x !== f);
    if (text && s.sys.isActive()) {
      sfx('w10_extinguish', { minGap: 0.1 });
      s.api.burst('dust', f.x, GROUND_Y - 60, 14, 0xeceff1);
      s.api.floatText(f.x, GROUND_Y - f.h - 20, text, { color: '#B3E5FC', size: 30 });
    }
    for (const o of [...f.imgs, f.glow]) {
      if (!alive(o)) continue;
      if (s.sys.isActive()) s.tweens.add({ targets: o, alpha: 0, scaleY: o.scaleY * 0.3, duration: 320, onComplete: () => o.destroy() });
      else o.destroy();
    }
  }

  clearFires(text = null) {
    for (const f of this.fires.slice()) this.removeFire(f, text);
  }

  /** Llamarada desde la boca hasta cada hoguera */
  breathe(spots, { quiet = false } = {}) {
    const s = this.scene;
    if (this.dead) return;
    const m = this.mouth();
    sfx(quiet ? 'w10_vent' : 'w10_breath');
    if (!quiet) Telegraph.banner(s, '¡Aliento de fuego!', { size: 42, y: 200, ms: 1100, stroke: '#BF360C' });
    spots.forEach((t, i) => {
      const key = this.blue ? 'fx4_blueflame' : 'bp_fireball';
      const fb = s.add.image(m.x, m.y, key).setDepth(DEPTHS.fx + 1);
      fb.setScale(70 / fb.width);
      s.tweens.add({
        targets: fb,
        x: t.x,
        y: GROUND_Y - 40,
        duration: 520,
        delay: i * 200,
        ease: 'Quad.easeIn',
        onUpdate: () => Math.random() < 0.6 && s.api.burst('fire', fb.x, fb.y, 1),
        onComplete: () => {
          fb.destroy();
          if (!this.dead) this.addFire(t.x);
        },
      });
    });
    for (let i = 0; i < 4; i++) s.time.delayedCall(i * 90, () => s.sys.isActive() && s.api.burst('fire', m.x - i * 14, m.y + i * 8, 6));
    if (this.phase === 0 && !quiet) {
      // se queda sin aliento el turno siguiente
      s.time.delayedCall(900, () => {
        if (this.dead || this.phase !== 0) return;
        this.winded = true;
        this.applyState();
        s.api.floatText(this.x, this.y - this.radius * 1.9, '¡Se queda sin aliento!', { color: '#FFE082', size: 30 });
      });
    }
  }

  // ------------------------------------------------------------------ vuelo
  perches() {
    const h = this.cfg.flyHeights;
    return [
      { x: this.home.x - 120, y: GROUND_Y - h[0] },
      { x: this.home.x - 350, y: GROUND_Y - h[1] },
      { x: this.home.x - 200, y: GROUND_Y - h[2] },
    ];
  }

  nextPerch() {
    const list = this.perches();
    this.perchIdx = (this.perchIdx + 1) % list.length;
    return list[this.perchIdx];
  }

  flyTo(x, y) {
    this.flyTarget = { x, y };
    sfx('w10_wings', { minGap: 0.2 });
  }

  takeoff() {
    if (this.dead || this.mode === 'air' || this.mode === 'takeoff') return;
    const b = this.body;
    M().Sleeping.set(b, false);
    b.ignoreGravity = true;
    this.savedMask = this.savedMask ?? b.collisionFilter.mask;
    b.collisionFilter.mask = 0; // atraviesa lo que haya al despegar
    this.mode = 'takeoff';
    this.airHits = 0;
    this.perchIdx = 0;
    this.flyTarget = this.perches()[0];
    sfx('w10_wings');
    this.scene.api.burst('dust', this.x, this.home.y + this.radius, 16, 0xbcaaa4);
    this.applyState();
  }

  /** Baja a tierra: suave (land) o derribado (crash) */
  land({ crash = false } = {}) {
    if (this.dead || this.mode === 'ground' || this.mode === 'down') return;
    const b = this.body;
    M().Sleeping.set(b, false);
    this.savedMask = this.savedMask ?? b.collisionFilter.mask;
    b.collisionFilter.mask = 0;
    this.mode = 'land';
    this.crashing = crash;
    this.flyTarget = { x: this.home.x, y: this.home.y };
    if (crash) sfx('w10_wing_fall');
    else sfx('w10_wings');
  }

  touchdown() {
    const s = this.scene;
    const b = this.body;
    b.ignoreGravity = false;
    b.collisionFilter.mask = this.savedMask;
    this.flyTarget = null;
    this.animOffsetY = 0;
    s.api.burst('dust', this.x, this.home.y + this.radius, 20, 0xbcaaa4);
    if (this.crashing) {
      this.crashing = false;
      this.mode = 'down';
      this.downTurns = 1;
      sfx('w10_crash');
      s.api.shake(420, 0.014);
      this.stars(2600);
      Telegraph.banner(s, '¡Derribado! ¡Es tu oportunidad!', { size: 44, y: 200, ms: 1500, color: '#FFE082', stroke: '#BF360C' });
    } else {
      this.mode = 'ground';
      s.api.shake(220, 0.008);
    }
    this.applyState();
  }

  stars(ms) {
    const s = this.scene;
    for (let i = 0; i < 5; i++) s.time.delayedCall(i * (ms / 5), () => !this.dead && this.mode === 'down' && s.api.burst('star', this.x + Phaser.Math.Between(-50, 50), this.y - this.radius * 1.3, 3, 0xfff59d));
  }

  /** Corrientes de aire de la fase de vuelo (mecánica w10Updrafts del mundo) */
  spawnDrafts() {
    const s = this.scene;
    const ms = s.systems && s.systems.get('MechanicsSystem');
    if (!ms || this.drafts.length) return;
    let inst = ms.get('w10Updrafts')[0];
    if (!inst) inst = ms.spawn({ type: 'w10Updrafts', drafts: [], hint: false });
    if (!inst) return;
    this.draftMech = inst;
    for (const x of [this.home.x - 520, this.home.x - 270]) this.drafts.push(inst.addDraft({ x, w: 150, top: 400 }));
    s.api.hint('¡Sus aleteos levantan remolinos! Apunta bajo, al remolino, y el pájaro subirá hasta Ignar: dos golpes en el aire lo derriban');
  }

  removeDrafts() {
    if (this.draftMech) for (const d of this.drafts) this.draftMech.removeDraft(d);
    this.drafts = [];
  }

  // ------------------------------------------------------------------ fuego del cielo, géiseres y rocas
  dropFireball(tx, ty) {
    sfx('w10_fireball', { intensity: 0.8, minGap: 0.05 });
    dropFromSky(this, 'bp_fireball', tx, ty, { scale: 0.22, faceDir: false, onHit: () => this.fireImpact(tx, ty) });
  }

  fireImpact(x, y, { radius = 90, damage = 80, tint = 0xff7043 } = {}) {
    const s = this.scene;
    if (!s.sys.isActive()) return;
    s.api.explode(x, y, { radius, force: 12, damage, source: 'boss', tint, tag: { id: 'ignar' } });
    heatAt(s, x, y, radius, 1, 'ignar');
    if (GROUND_Y - 8 - y < 140) {
      const sc = s.add.image(x, GROUND_Y - 8, 'fx_scorch').setDepth(DEPTHS.blocks - 1).setAlpha(0.9);
      s.tweens.add({ targets: sc, alpha: 0, delay: 5000, duration: 1500, onComplete: () => sc.destroy() });
    }
  }

  /** (ASCENDIDO) cometa azul */
  dropComet(t) {
    const s = this.scene;
    if (!t || this.dead) return;
    Telegraph.banner(s, '¡Cometa azul!', { size: 42, y: 200, ms: 1100, stroke: '#0D47A1' });
    sfx('w10_fireball');
    const sp = s.add.image(t.x + 300, -160, 'bp_meteor').setDepth(DEPTHS.fx + 1).setTint(0x7fc4ff);
    sp.setScale(96 / sp.width);
    s.tweens.add({
      targets: sp,
      x: t.x,
      y: GROUND_Y - 40,
      duration: 700,
      ease: 'Quad.easeIn',
      onUpdate: () => Math.random() < 0.6 && s.api.burst('spark', sp.x, sp.y, 1, 0x7fc4ff),
      onComplete: () => {
        sp.destroy();
        if (this.dead) return;
        this.fireImpact(t.x, GROUND_Y - 40, { radius: 110, damage: 90, tint: 0x64b5f6 });
        this.addFire(t.x, { blue: true, turns: 3 });
      },
    });
  }

  geyserSpots() {
    const out = [];
    const base = this.home.x - this.radius;
    for (const d of [150, 370, 600]) {
      const x = base - d + Phaser.Math.Between(-30, 30);
      if (x < 1200) continue;
      out.push(x);
    }
    return out;
  }

  stomp() {
    const s = this.scene;
    sfx('w10_rumble');
    s.api.shake(500, 0.01);
    s.tweens.add({ targets: this, animOffsetY: -26, duration: 160, yoyo: true, ease: 'Quad.easeOut' });
  }

  /** Géiser de lava en x: columna de fuego, explosión que rompe decorado, charco y una ROCA DE LAVA */
  geyser(x) {
    const s = this.scene;
    if (this.dead || !s.sys.isActive()) return;
    sfx('w10_geyser', { minGap: 0.08 });
    const key = this.blue ? 'fx4_blueflame' : 'fx_flame';
    const col = s.add.image(x, GROUND_Y + 6, key).setOrigin(0.5, 1).setDepth(DEPTHS.fx);
    const k = 300 / col.height;
    col.setScale(k * 0.5, k * 0.1);
    s.tweens.add({ targets: col, scaleY: k, duration: 220, ease: 'Back.easeOut', yoyo: true, hold: 260, onComplete: () => col.destroy() });
    for (let i = 0; i < 5; i++) s.time.delayedCall(i * 70, () => s.sys.isActive() && s.api.burst('fire', x + Phaser.Math.Between(-20, 20), GROUND_Y - 40 - i * 40, 5));
    this.fireImpact(x, GROUND_Y - 40, { radius: 88, damage: 60 });
    // charco de lava (decorado)
    const pool = s.add.image(x, GROUND_Y - 4, 'fx_w10_lava').setDepth(DEPTHS.blocks - 0.9).setScale(0.2).setAlpha(0.95);
    s.tweens.add({ targets: pool, scale: 0.8, duration: 300, ease: 'Back.easeOut' });
    s.tweens.add({ targets: pool, alpha: 0, delay: 7000, duration: 1500, onComplete: () => ((this.pools = this.pools.filter((p) => p !== pool)), pool.destroy()) });
    this.pools.push(pool);
    // roca de lava: salta del géiser y se queda (máx. 4)
    s.time.delayedCall(380, () => {
      if (this.dead || !s.sys.isActive()) return;
      this.lavaRocks = this.lavaRocks.filter((b) => !b.dead);
      if (this.lavaRocks.length >= 4) return;
      const size = 50;
      const y = GROUND_Y - size / 2 - 1;
      if (s.api.enemiesInRadius(x, y, size).length || s.api.blocksInRadius(x, y, size * 0.6).length) return;
      s.api.spawnBlock({ m: 'stone', x, y, w: size, h: size, hp: 26, texture: 'obj_volcrock', tag: 'w10_lavarock' }, { onCreated: (b) => this.armLavaRock(b) });
    });
  }

  /** Las rocas de lava no se rompen con los ataques del propio Ignar: las rompe el jugador */
  armLavaRock(b) {
    if (!b) return;
    this.lavaRocks.push(b);
    b.onDamage = (amount, source) => (source && source.type === 'explosion' && (source.by === 'boss' || source.by === 'lavarock') ? 0 : amount);
  }

  onBlockBroken(block) {
    if (!block || block.tag !== 'w10_lavarock' || !this.lavaRocks.includes(block)) return;
    this.lavaRocks = this.lavaRocks.filter((b) => b !== block);
    const s = this.scene;
    const x = block.x;
    const y = block.y;
    s.time.delayedCall(60, () => {
      if (!s.sys.isActive()) return;
      sfx('w10_boom', { minGap: 0.05 });
      s.api.explode(x, y, { radius: 150, force: 16, damage: 50, source: 'lavarock', tint: 0xff8a30 });
      for (let i = 0; i < 3; i++) s.api.burst('fire', x, y - i * 20, 6);
      if (this.dead || this.defeating) return;
      if (Math.hypot(this.x - x, this.y - y) <= this.radius + 260) {
        // no salta de fase por debajo de 1 punto de vida: el remate es siempre un golpe del jugador o un acierto
        const amount = Math.min(this.maxHp * 0.05, Math.max(0, this.hp - 1));
        if (amount > 0) directHit(this, amount, { text: '¡Su propia lava le quema!', color: '#FFAB40' });
      } else s.api.floatText(x, y - 70, '¡Más cerca de Ignar!', { color: '#FFE0B2', size: 26 });
    });
  }

  // ------------------------------------------------------------------ fase 4: el reino en llamas
  addOrbs(n) {
    for (let i = 0; i < n; i++) {
      const id = `orb${this.parts.length}`;
      this.parts.push({ id, angle: ((360 / n) * i + 180) % 360 - 180, arc: ORB.arc, hp: ORB.hp, maxHp: ORB.hp, breakBy: [], color: ORB.color, broken: false, spin: ORB.spin, cover: false, mathBlock: false, mathDamage: 0.5, explosionMult: 1, label: ORB.label, drawArc: false });
      const l = this.addLayer(this.blue ? 'fx4_blueflame' : 'bp_fireball', { part: id, orbit: 1.75, scale: this.blue ? 0.16 : 0.24, depth: 1, anim: 'pulse' });
      l.sprite.setBlendMode('NORMAL');
    }
    sfx('w10_orb');
  }

  /** Suelo en llamas, cielo rojo y ascuas (decorado que NO estorba: las llamas del suelo son bajas) */
  ignite() {
    if (this.inferno || this.dead) return;
    const s = this.scene;
    const flames = [];
    const key = this.blue ? 'fx4_blueflame' : 'fx_flame';
    for (let x = 1100; x <= 2400; x += 50) {
      const im = s.add.image(x + Phaser.Math.Between(-10, 10), GROUND_Y + 8, key).setOrigin(0.5, 1).setDepth(DEPTHS.blocks - 0.95).setAlpha(0);
      im.baseK = Phaser.Math.Between(64, 112) / im.height;
      im.ph = Math.random() * 6;
      im.setScale(im.baseK);
      s.tweens.add({ targets: im, alpha: 0.85, duration: 600, delay: Math.abs(x - this.home.x) * 0.8 });
      flames.push(im);
    }
    // cielo rojo: un velo detrás del suelo y de la partida (no tapa nada de lo que se juega)
    const sky = s.add.rectangle(0, 0, GAME_W, GAME_H, 0xa81c00, 0).setOrigin(0).setScrollFactor(0).setDepth(DEPTHS.ground - 1);
    s.tweens.add({ targets: sky, fillAlpha: 0.42, duration: 900 });
    this.inferno = { flames, sky, nextEmber: 0 };
    sfx('w10_roar');
    s.api.shake(600, 0.012);
  }

  /** (ASCENDIDO) fase 5: renace en llamas azules */
  rebirth() {
    const s = this.scene;
    this.blue = true;
    this.setInvulnerable(2600);
    // «eterno»: renace con un tercio de su vida
    const back = this.maxHp * 0.34;
    if (this.hp < back) {
      const dh = back - this.hp;
      this.hp = back;
      s.api.floatText(this.x, this.y - this.radius * 2.2, '¡Renace!', { color: '#90CAF9', size: 40 });
      s.api.burst('star', this.x, this.y - this.radius, 12, 0x90caf9);
      if (this.hud) this.hud.shown = this.hp - dh * 0.5;
    }
    sfx('w10_rebirth');
    s.api.shake(700, 0.014);
    this.clearFires();
    for (const p of this.parts) if (!p.broken) this.breakPart(p);
    if (alive(this.sprite)) this.sprite.setTint(0xcfe6ff);
    this.variantTint = 0xcfe6ff;
    for (let i = 0; i < 8; i++) s.time.delayedCall(i * 140, () => s.sys.isActive() && s.api.burst('spark', this.x + Phaser.Math.Between(-80, 80), this.y - i * 22, 10, 0x64b5f6));
    if (this.inferno) {
      for (const im of this.inferno.flames) if (alive(im)) im.setTexture('fx4_blueflame'), (im.baseK = Phaser.Math.Between(64, 112) / im.height);
      if (alive(this.inferno.sky)) this.inferno.sky.setFillStyle(0x0d2a8a, this.inferno.sky.fillAlpha);
    }
    s.time.delayedCall(900, () => {
      if (this.dead) return;
      this.parts = this.parts.filter((p) => !p.broken);
      this.addOrbs(4);
    });
  }

  // ------------------------------------------------------------------ fases
  /**
   * Cada fase dura al menos DOS turnos: hasta entonces la vida no baja del umbral de la fase (así todas las fases se
   * ven y se juegan, aunque el jugador acierte todo y no falle un tiro). La última fase no tiene tope.
   */
  checkPhase() {
    if (!this.dead && this.phase < this.phases.length - 1 && this.phaseTurns < 2) {
      const ph = this.phases[this.phase];
      if (typeof ph.until === 'number') this.hp = Math.max(this.hp, this.maxHp * ph.until + 1);
    }
    super.checkPhase();
  }

  onPhase(i) {
    const s = this.scene;
    this.winded = false;
    this.seq = 0;
    this.phaseTurns = 0;
    sfx('w10_roar', { minGap: 0.3 });
    if (i === 1) {
      this.takeoff();
      this.spawnDrafts();
    } else {
      this.removeDrafts();
      if (this.mode === 'air' || this.mode === 'takeoff') this.land();
      if (this.mode === 'down') {
        this.mode = 'ground';
        this.downTurns = 0;
      }
    }
    if (i === 2) s.api.hint('¡Los géiseres dejan rocas de lava! Rompe una que esté cerca de Ignar y su propia lava le quemará');
    if (i === 3) {
      this.ignite();
      s.time.delayedCall(700, () => !this.dead && this.phase === 3 && this.addOrbs(3));
      s.api.hint('¡Tres orbes de fuego protegen a Ignar! Cada acierto rompe uno. Después, ¡apunta a su corazón!');
    }
    if (i === 4) {
      this.ignite();
      this.rebirth();
      s.api.hint('¡Ignar renace en llamas azules! Sigue acertando para romper sus orbes y termina el combate');
    }
    this.applyState();
  }

  // ------------------------------------------------------------------ ganchos del bus
  onAnswer(info) {
    super.onAnswer(info);
    if (this.dead || !info.correct) return;
    // un acierto apaga la hoguera más cercana al tirachinas…
    if (this.fires.length) {
      const f = this.fires.slice().sort((a, b) => a.x - b.x)[0];
      this.removeFire(f, '¡Tu acierto apaga la hoguera!');
    }
    // …y rompe un orbe de fuego
    const orb = this.intactParts()[0];
    if (orb) this.breakPart(orb);
  }

  breakPart(part) {
    const was = part.broken;
    super.breakPart(part);
    if (!was && !this.dead) sfx('w10_orb', { minGap: 0.05 });
  }

  onBirdUpdate(bird) {
    if (this.dead || !bird || bird.state !== 'flying' || !bird.body) return;
    const r = bird.radius || 20;
    for (const f of this.fires) {
      if (Math.abs(bird.x - f.x) > 30 + r || bird.y < GROUND_Y - f.h + 20) continue;
      scorchBird(this.scene, bird, { factor: f.blue ? 0.4 : 0.5, key: f, text: f.blue ? '¡Llama azul!' : '¡Chamuscado!', color: f.blue ? '#90CAF9' : '#FFAB40' });
    }
  }

  onHit(other, vRel, point) {
    super.onHit(other, vRel, point);
    if (this.dead || this.mode !== 'air' || !other || other.kind !== 'bird' || vRel < 2.5) return;
    if (this.airBirds.has(other)) return; // cada pájaro cuenta una vez
    this.airBirds.add(other);
    this.airHits++;
    const s = this.scene;
    s.api.burst('feather', this.x, this.y, 10, 0xff8a65);
    if (this.airHits >= 2) s.api.defer(() => this.land({ crash: true }));
    else s.api.floatText(this.x, this.y - this.radius * 1.6, '¡Le has dado en un ala! Uno más', { color: '#FFE082', size: 30 });
  }

  takeDamage(amount, source = null, point = null) {
    if (!this.dead && source && source.type !== 'math') {
      if (this.mode === 'air' || this.mode === 'takeoff') amount *= 0.7;
      else if (this.mode === 'down') amount *= 1.5;
    }
    const floor = this.finalFloor();
    const killed = super.takeDamage(amount, source, point);
    if (floor > 0 && this.hp < floor) {
      this.hp = floor;
      return false;
    }
    return killed;
  }

  /** La última fase también dura al menos dos turnos: hasta entonces le queda siempre un hilo de vida */
  finalFloor() {
    return !this.dead && this.phase === this.phases.length - 1 && this.phaseTurns < 2 ? this.maxHp * 0.03 : 0;
  }

  mathStrike() {
    const floor = this.finalFloor();
    const killed = super.mathStrike();
    if (floor > 0 && this.hp < floor) {
      this.hp = floor;
      return false;
    }
    return killed;
  }

  chooseCounter() {
    return this.mode === 'air' ? 'swoop' : this.mode === 'ground' ? 'rekindle' : null;
  }

  /** Ataque del turno según la fase (el jefe actúa después de CADA disparo, salvo cuando está sin aliento o derribado) */
  nextAttack() {
    const k = this.seq++;
    const asc = this.ascendedForm;
    switch (this.phase) {
      case 0:
        if (this.winded) return null;
        return asc && k % 3 === 2 ? 'comet' : 'flameBreath';
      case 1:
        if (this.mode !== 'air') return null;
        return k % 2 === 0 ? 'fireRain' : 'swoop';
      case 2:
        if (this.mode !== 'ground') return null;
        return asc && k % 3 === 2 ? 'comet' : k % 2 === 0 ? 'eruption' : 'rockRain';
      case 3:
        return ['flameBreath', 'eruption', 'fireRain'][k % 3];
      default:
        return ['comet', 'eruption', 'flameBreath', 'fireRain'][k % 4];
    }
  }

  onTurnResolved() {
    if (this.dead || this.defeating) return null;
    this.turns++;
    this.phaseTurns++;
    const s = this.scene;
    const focusX = Phaser.Math.Clamp(this.home.x - GAME_W * 0.62, 0, s.maxScrollX ?? 800);
    // las hogueras se consumen solas con el tiempo
    for (const f of this.fires.slice()) if (--f.turnsLeft <= 0) this.removeFire(f);
    if (this.inMercy()) {
      this.pendingCounter = false;
      return null;
    }
    if (this.mode === 'down') {
      this.pendingCounter = false;
      if (--this.downTurns >= 0) return null; // un turno entero en el suelo
      if (this.phase === 1) {
        this.takeoff();
        Telegraph.banner(s, '¡Vuelve a volar!', { size: 40, y: 200, ms: 1000, stroke: '#BF360C' });
        return { waitMs: 1700, focusX };
      }
      this.mode = 'ground';
      this.applyState();
      return null;
    }
    if (this.mode === 'takeoff' || this.mode === 'land') return { waitMs: 900, focusX };
    let id = null;
    if (this.pendingCounter) {
      this.pendingCounter = false;
      id = this.chooseCounter();
    } else if (this.phase === 0 && this.winded) {
      // recupera el aliento (no ataca)
      this.winded = false;
      this.seq++;
      this.applyState();
      s.api.floatText(this.x, this.y - this.radius * 1.9, 'Toma aire…', { color: '#FFFFFF', size: 28 });
      return null;
    } else id = this.nextAttack();
    if (!id) return null;
    const ms = this.attack(id);
    return ms ? { waitMs: ms + 200, focusX } : null;
  }

  onAttackStart(id) {
    if (id === 'flameBreath' || id === 'rekindle') this.scene.tweens.add({ targets: this, animOffsetX: 16, duration: 320, yoyo: true });
  }

  /** Tregua (refuerzos): cae al suelo, se apagan sus fuegos y queda indefenso */
  onMercy() {
    this.clearFires('¡Las hogueras se apagan!');
    if (this.mode === 'air' || this.mode === 'takeoff') this.land({ crash: true });
    this.winded = this.phase === 0;
    this.applyState();
  }

  // ------------------------------------------------------------------ intro y derrota
  onIntro() {
    const s = this.scene;
    sfx('w10_roar');
    const m = this.mouth();
    // despliega las alas y lanza una llamarada al cielo
    s.tweens.add({ targets: this, animOffsetY: -18, duration: 260, yoyo: true, repeat: 1 });
    for (let i = 0; i < 6; i++) {
      s.time.delayedCall(250 + i * 110, () => {
        if (this.dead || !s.sys.isActive()) return;
        s.api.burst('fire', m.x - i * 16, m.y - i * 34, 10);
        s.api.burst('spark', m.x - i * 16, m.y - i * 34, 4, 0xffc107);
      });
    }
    s.time.delayedCall(1200, () => !this.dead && s.sys.isActive() && s.api.floatText(this.x, this.y - this.radius * 2.1, '¡Nadie apaga mi fuego!', { color: '#FFAB40', size: 30 }));
  }

  onDefeated() {
    const s = this.scene;
    this.clearFires();
    this.removeDrafts();
    this.weakPoints = [];
    if (this.inferno) {
      const inf = this.inferno;
      this.inferno = null;
      s.tweens.add({ targets: inf.sky, fillAlpha: 0, duration: 900, onComplete: () => inf.sky.destroy() });
      inf.flames.forEach((im, i) => s.tweens.add({ targets: im, alpha: 0, scaleY: 0, duration: 500, delay: i * 25, onComplete: () => im.destroy() }));
    }
    // cae (si volaba) y sus llamas se apagan
    const sp = this.sprite;
    if (this.mode !== 'ground' && this.mode !== 'down' && alive(sp)) s.tweens.add({ targets: sp, y: this.home.y, duration: 700, ease: 'Quad.easeIn', onComplete: () => (s.api.burst('dust', sp.x, this.home.y + this.radius, 24, 0xbcaaa4), s.api.shake(300, 0.012)) });
    for (let i = 0; i < 7; i++) s.time.delayedCall(200 + i * 170, () => s.sys.isActive() && s.api.burst('dust', this.x + Phaser.Math.Between(-70, 70), this.home.y - 30 - i * 14, 8, i % 2 ? 0x616161 : 0xb0bec5));
    s.time.delayedCall(700, () => s.sys.isActive() && s.api.floatText(this.x, this.home.y - this.radius * 2, '¡Su fuego se apaga!', { color: '#B3E5FC', size: 40 }));
    for (const b of this.lavaRocks) if (!b.dead) b.onDamage = null;
  }

  // ------------------------------------------------------------------ por frame
  update(time, dt) {
    keepUpright(this);
    const b = this.body;
    if (!this.dead && this.flyTarget && this.mode !== 'ground' && this.mode !== 'down') {
      const t = this.flyTarget;
      const dx = t.x - b.position.x;
      const dy = t.y - b.position.y;
      const d = Math.hypot(dx, dy);
      if (b.isSleeping) M().Sleeping.set(b, false);
      if (d < 4) {
        M().Body.setVelocity(b, { x: 0, y: 0 });
        M().Body.setPosition(b, { x: t.x, y: t.y });
        if (this.mode === 'takeoff') {
          this.mode = 'air';
          b.collisionFilter.mask = this.savedMask;
          this.applyState();
        } else if (this.mode === 'land') this.touchdown();
      } else {
        const fast = this.mode === 'land' && this.crashing ? 13 : this.mode === 'air' ? 6 : 8;
        const sp = Math.min(fast, d * 0.09 + 0.7);
        M().Body.setVelocity(b, { x: (dx / d) * sp, y: (dy / d) * sp });
      }
      // aleteo
      this.animOffsetY = Math.sin(time * 0.008) * 10;
      if (Math.sin(time * 0.008) > 0.985 && time - (this.lastFlap || 0) > 600) {
        this.lastFlap = time;
        sfx('w10_wings', { intensity: 0.3, minGap: 0.4 });
      }
    }
    super.update(time, dt);
    if (this.dead) return;
    // hogueras: parpadeo
    for (const f of this.fires) {
      f.imgs.forEach((im, i) => {
        if (!alive(im)) return;
        const fl = 0.9 + 0.14 * Math.sin(time * 0.017 + i * 2 + f.x) + 0.06 * Math.sin(time * 0.043 + i);
        const grow = Math.min(1, (time - f.born) / 350);
        im.setScale(im.baseK * (0.92 + 0.1 * Math.sin(time * 0.011 + i)), im.baseK * fl * grow);
      });
      if (alive(f.glow)) f.glow.setAlpha(0.3 + 0.12 * Math.sin(time * 0.013 + f.x));
      if (time > (f.nextSpark || 0)) {
        f.nextSpark = time + 300;
        this.scene.api.burst('spark', f.x + Phaser.Math.Between(-20, 20), GROUND_Y - Phaser.Math.Between(40, f.h), 1, f.blue ? 0x90caf9 : 0xffc107);
      }
    }
    const inf = this.inferno;
    if (inf) {
      for (const im of inf.flames) if (alive(im)) im.setScale(im.baseK * (0.9 + 0.12 * Math.sin(time * 0.009 + im.ph)), im.baseK * (0.85 + 0.25 * Math.sin(time * 0.014 + im.ph * 2)));
      if (alive(inf.sky) && inf.sky.fillAlpha > 0.3) inf.sky.fillAlpha = 0.4 + 0.05 * Math.sin(time * 0.003);
      if (time > inf.nextEmber) {
        inf.nextEmber = time + 260;
        const cam = this.scene.cameras.main;
        this.scene.api.burst('spark', cam.scrollX + Math.random() * GAME_W, GROUND_Y - 20 - Math.random() * 400, 1, this.blue ? 0x90caf9 : 0xff9800);
      }
    }
  }

  destroy() {
    for (const f of this.fires || []) {
      f.imgs.forEach(kill);
      kill(f.glow);
    }
    this.fires = [];
    (this.pools || []).forEach(kill);
    this.pools = [];
    if (this.inferno) {
      this.inferno.flames.forEach(kill);
      kill(this.inferno.sky);
      this.inferno = null;
    }
    for (const b of this.lavaRocks || []) if (b && !b.dead) b.onDamage = null;
    this.lavaRocks = [];
    this.drafts = [];
    super.destroy();
  }
}

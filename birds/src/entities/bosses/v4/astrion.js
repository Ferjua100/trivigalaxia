// ASTRION, EL DIOS DE LAS ESTRELLAS — jefe 'astrion' (jefe final del mundo 12 y del juego, 4.0). Escrito por el agente
// `world12` (su tarea incluye el jefe final del mundo; el bossId y el registro de entities/bosses/v4/index.js no cambian).
//
// CÓMO SE LE GANA (8-9 años; un fallo nunca castiga):
//  Cuatro fases, cada una con una idea distinta y en un lugar distinto del universo:
//   1 «GUARDIÁN DE LAS CONSTELACIONES» (el Trono): tres ESCUDOS ESTELARES giran a su alrededor y paran el pájaro que les
//     da (cada estrella aguanta un golpe). Una explosión las rompe todas a la vez; una racha de 3 aciertos, también.
//     Ataques: «Estrellas fugaces» (tres estrellas caen donde marcan los anillos y rompen SU propia fortaleza),
//     «Constelación» (vuelve a dibujar las estrellas rotas) y llama a su guardia.
//   2 «LLUVIA DE METEORITOS» (la Fortaleza Cósmica): llama meteoritos que caerán DESPUÉS de tu próximo disparo, donde
//     marcan los anillos. ACERTAR A LA PRIMERA los desvía… ¡contra el propio Astrion! Además coloca un PLANETA en tu
//     camino durante dos turnos (la línea de puntos enseña cómo se curva el tiro).
//   3 «EL AGUJERO NEGRO» (el Núcleo Galáctico): abre un agujero negro que se traga tus pájaros y los escupe hacia atrás.
//     ACERTAR A LA PRIMERA le da la vuelta: el agujero escupe el pájaro directo contra Astrion.
//   4 «LUZ DE LAS ESTRELLAS» (forma final, boss_astrion2): se convierte en un ser de luz con seis alas, echa a volar y
//     CAMBIA DE SITIO tras cada disparo (una estrella marca adónde irá). Lo protege un ESCUDO DE LUZ que se regenera:
//     los pájaros no lo atraviesan, pero cada acierto lo rompe (y el rayo llega a medias). «Nova» barre el escenario.
//     Es la fase más difícil del juego: hay que acertar Y apuntar a un blanco que se mueve.
//  Cada acierto es un golpe matemático (1/14 de su vida; los pájaros, hasta un 5 % por disparo). Con los refuerzos hay
//  tregua (sin escudos, planetas ni agujeros durante dos turnos).
//  ASCENDIDO (this.variant === 'ascended'): ataque nuevo «Eclipse» (el cielo se oscurece y solo se ve el principio de
//  la línea de puntería durante un turno; un acierto a la primera lo ilumina) y una FASE 5 «El nacimiento de una
//  estrella»: el escudo de luz vuelve en CADA turno y Astrion ataca con todo.
import BossBase, { bossTheme } from '../BossBase.js';
import AudioManager from '../../../core/AudioManager.js';
import PlaceholderFactory from '../../../core/PlaceholderFactory.js';
import * as Telegraph from '../../../ui/Telegraph.js';
import { DEPTHS, GROUND_Y, GAME_W, GAME_H } from '../../../config/constants.js';
import { planetMech, holeMech, G_STEP } from '../../../systems/mechanics/v4w12.js';

const M = () => Phaser.Physics.Matter.Matter;
const sfx = (name, opts) => AudioManager.play(name, opts);
const alive = (o) => o && o.scene;
const kill = (o) => {
  if (alive(o)) o.destroy();
};

AudioManager.registerMusic(
  'w12boss',
  bossTheme({
    root: 50, // Re
    scale: [0, 2, 3, 5, 7, 9, 10], // dórico: épico, con la sexta luminosa
    bpm: 142,
    drums: 'march',
    bassType: 'sawtooth',
    leadType: 'square',
    prog: [0, 0, 5, 3, 0, 6, 3, 4],
    bass: [0, null, 0, 0, null, 0, 4, null, 0, null, 0, 0, null, 4, 2, null],
    lead: [4, null, 7, null, 9, 7, null, 4, 5, null, 7, null, 4, null, 2, null, 4, null, 7, null, 11, 9, null, 7, 9, null, 7, 5, 4, null, null, null],
  }),
);
AudioManager.registerMusic(
  'w12boss2',
  bossTheme({
    root: 50,
    scale: [0, 2, 3, 5, 7, 8, 10], // menor natural: más oscuro (el agujero negro)
    bpm: 156,
    drums: 'rock',
    bassType: 'sawtooth',
    leadType: 'sawtooth',
    prog: [0, 5, 3, 4, 0, 5, 6, 4],
    bass: [0, 0, null, 0, 4, null, 0, null, 0, 0, null, 0, 2, null, 4, 4],
    lead: [7, null, 9, 7, 4, null, 5, null, 7, 9, 11, null, 9, null, 7, null, 7, null, 9, 7, 4, null, 2, null, 4, 5, 7, null, 9, 11, 14, null],
  }),
);
AudioManager.registerMusic(
  'w12boss3',
  bossTheme({
    root: 52, // Mi: un tono más arriba, en lidio (la forma de luz)
    scale: [0, 2, 4, 6, 7, 9, 11],
    bpm: 168,
    drums: 'rock',
    bassType: 'sawtooth',
    leadType: 'square',
    prog: [0, 4, 1, 5, 0, 4, 3, 4],
    bass: [0, 0, 4, 0, 0, 4, 0, null, 0, 0, 4, 0, 2, 4, 7, 4],
    lead: [7, 9, 11, null, 14, null, 11, 9, 7, null, 9, 11, 9, null, 7, null, 7, 9, 11, null, 14, 16, 14, 11, 9, 11, 14, null, 16, null, 18, null],
  }),
);

/** Los tres sitios del cielo por los que se mueve la forma final */
export const ASTRION_SPOTS = [
  { x: 1940, y: 500 },
  { x: 1720, y: 330 },
  { x: 2120, y: 310 },
];
const PLANET_SPOTS = [
  { x: 1060, y: 300 },
  { x: 1060, y: 540 },
];
const HOLE_SPOTS = [
  { x: 1240, y: 340 },
  { x: 1120, y: 500 },
];
const METEOR_XS = [1250, 1480, 1650, 1350, 1560];

/** Ficha para el álbum (data/endgameBosses.js puede copiarla tal cual; no depende de Phaser) */
export const ASTRION_INFO = {
  id: 'astrion',
  story: 'Antes de que existiera la primera multiplicación, Astrion ya encendía las estrellas una a una. Guarda el Trono del Universo y solo se lo cederá a quien sepa contar todas sus estrellas… y vencerlo en combate.',
  abilities: ['Escudos estelares que giran a su alrededor', 'Estrellas fugaces y lluvia de meteoritos', 'Coloca planetas y abre agujeros negros', 'Llama a su guardia estelar', 'Forma final: vuela, cambia de sitio y se cubre con un escudo de luz', 'Nova: una onda de luz que barre el escenario'],
  phases: ['Guardián de las constelaciones', 'Lluvia de meteoritos', 'El agujero negro', 'Luz de las estrellas'],
  ascendedPhases: ['Guardián de las constelaciones', 'Lluvia de meteoritos', 'El agujero negro', 'Luz de las estrellas', 'El nacimiento de una estrella'],
  weaknesses: ['Una explosión o una racha de 3 rompen todos sus escudos estelares', 'Acertar a la primera desvía los meteoritos contra él', 'Acertar a la primera hace que el agujero negro escupa hacia él', 'Cada acierto rompe su escudo de luz'],
  difficulty: 5,
  rewards: ['ex4_starcrown', 'frame_cosmic', 'title:multiverse_legend'],
};

const STAR_ARMOR = [0, 1, 2].map((i) => ({ id: `star${i}`, angle: 180 + i * 120, arc: 62, hp: 50, spin: 38, color: 0xffd54f, label: 'Escudo estelar', drawArc: false, explosionMult: 2 }));

export default class AstrionBoss extends BossBase {
  static bossId = 'astrion';
  static info = ASTRION_INFO;
  static config = {
    name: 'ASTRION, EL DIOS DE LAS ESTRELLAS',
    title: '¡El combate definitivo!',
    texture: 'boss_astrion',
    hurtTexture: 'boss_astrion_hurt',
    color: 0x7dd8ff,
    radius: 100,
    spriteScale: 1.25,
    hp: 960,
    density: 0.006,
    points: 70000,
    questionsToDefeat: 14,
    noRotate: true,
    music: 'w12boss',
    streakMode: 'every',
    streakToBreak: 3,
    mercyOnRefill: true,
    charge: { keep: 0.4, lastPhases: 1, ascendedLastPhases: 2 }, // auditoría 4.0: en la fase final hay que golpearle con el pájaro (ver BossBase)
    guardsFleeOnDefeat: true,
    explosionHitsParts: true,
    maxHitRatio: 0.04,
    maxTurnRatio: 0.05,
    refills: 5,
    impactScale: 0.35,
    attackEvery: 1,
    counterOnWrong: 'constellation',
    introMs: 3000,
    maxSummons: 4,
    refillBirds: ['red', 'yellow', 'red'],
    mercyTurns: 3, // auditoría 4.0: la tregua cubre los tres pájaros de refuerzo (rayos completos: siempre se puede ganar con aciertos)
    armor: STAR_ARMOR,
    phases: [
      { name: 'Guardián de las constelaciones', until: 0.76, attacks: ['starfall', 'constellation', 'summon'] },
      { name: 'Lluvia de meteoritos', until: 0.5, banner: '¡Astrion hace llover meteoritos!', scenery: 'w12_fortress', attacks: ['meteors', 'gravity', 'summon', 'meteors', 'constellation'] },
      { name: 'El agujero negro', until: 0.24, banner: '¡Astrion abre un agujero negro!', scenery: 'w12_core', music: 'w12boss2', hole: true, attacks: ['starfall', 'blackhole', 'summon', 'blackhole'] },
      { name: 'Luz de las estrellas', banner: '¡ASTRION SE CONVIERTE EN LUZ!', scenery: 'w12_final', music: 'w12boss3', final: true, attacks: ['nova', 'lightShield', 'meteors', 'lightShield', 'summon', 'lightShield', 'starfall', 'lightShield'] },
    ],
    // fases de la versión ASCENDIDA (una más y el «Eclipse» desde la primera)
    ascendedPhases: [
      { name: 'Guardián de las constelaciones', until: 0.8, attacks: ['starfall', 'eclipse', 'constellation', 'summon'] },
      { name: 'Lluvia de meteoritos', until: 0.6, banner: '¡Astrion hace llover meteoritos!', scenery: 'w12_fortress', attacks: ['meteors', 'gravity', 'eclipse', 'meteors', 'summon'] },
      { name: 'El agujero negro', until: 0.4, banner: '¡Astrion abre un agujero negro!', scenery: 'w12_core', music: 'w12boss2', hole: true, attacks: ['starfall', 'blackhole', 'eclipse', 'summon', 'blackhole'] },
      { name: 'Luz de las estrellas', until: 0.18, banner: '¡ASTRION SE CONVIERTE EN LUZ!', scenery: 'w12_final', music: 'w12boss3', final: true, attacks: ['nova', 'meteors', 'lightShield', 'eclipse', 'starfall', 'lightShield'] },
      { name: 'El nacimiento de una estrella', banner: '¡NACE UNA ESTRELLA!\n¡Todo a la vez!', final: true, birth: true, attacks: ['nova', 'meteors', 'eclipse', 'starfall', 'summon', 'meteors'] },
    ],
    reward: { type: 'cosmetic', id: 'ex4_starcrown' },
  };

  static attacks = {
    // ESTRELLAS FUGACES: tres estrellas caen donde marcan los anillos (rompen lo que haya debajo: su propia fortaleza)
    starfall: {
      extraMs: 1500,
      target(boss) {
        const xs = boss.starSpots();
        return { x: xs[0], y: GROUND_Y - 30, radius: 64, color: 0xffe082, xs };
      },
      run(boss, t) {
        Telegraph.banner(boss.scene, '¡Estrellas fugaces!', { size: 40, y: 200, ms: 1100, color: '#FFE082' });
        t.xs.forEach((x, i) => {
          const fall = () => !boss.dead && boss.dropStar(x);
          if (i === 0) fall();
          else boss.scene.api.warnRing(x, GROUND_Y - 30, 64, { ms: 350 + i * 300, color: 0xffe082, onDone: fall });
        });
      },
    },
    // CONSTELACIÓN: vuelve a dibujar los escudos estelares rotos
    constellation: {
      extraMs: 500,
      target(boss) {
        return boss.canRedraw() ? { x: boss.x, y: boss.y, radius: boss.radius * 1.5, color: 0xffd54f } : null;
      },
      run(boss) {
        boss.redrawStars();
      },
    },
    // GUARDIA ESTELAR: llama a un soldado (o a un guardián) por un portal
    summon: {
      extraMs: 500,
      target(boss) {
        if (boss.summoned >= boss.cfg.maxSummons || boss.inMercy()) return null;
        const s = boss.scene;
        if (s.enemies.filter((e) => !e.dead && e !== boss).length >= 3) return null;
        const p = s.api.findGroundSpot(38, { minX: 1560, maxX: 1800, step: 40 });
        return p ? { x: p.x, y: p.y, radius: 70, color: 0xffe082 } : null;
      },
      run(boss, t) {
        boss.summonGuard(t);
      },
    },
    // METEORITOS: caerán tras el PRÓXIMO disparo donde marcan los anillos (un acierto a la primera los desvía contra él)
    meteors: {
      extraMs: 400,
      target(boss) {
        return boss.phase >= 1 && !boss.inMercy() ? { x: boss.x - boss.radius * 0.6, y: boss.y - boss.radius * 1.7, radius: 80, color: 0xff9a3d } : null;
      },
      run(boss) {
        boss.callMeteors();
      },
    },
    // PLANETA: lo coloca entre el tirachinas y él durante dos turnos
    gravity: {
      extraMs: 500,
      target(boss) {
        if (boss.flying || boss.planet || boss.hole || boss.inMercy()) return null;
        const p = PLANET_SPOTS[boss.planetIdx % PLANET_SPOTS.length];
        return { x: p.x, y: p.y, radius: 110, color: 0x8fd8ff };
      },
      run(boss, t) {
        boss.placePlanet(t);
      },
    },
    // AGUJERO NEGRO: lo abre (o lo cambia de sitio)
    blackhole: {
      extraMs: 600,
      target(boss) {
        if (boss.flying || boss.inMercy() || boss.planet) return null;
        const p = HOLE_SPOTS[boss.holeIdx % HOLE_SPOTS.length];
        return { x: p.x, y: p.y, radius: 110, color: 0xb388ff };
      },
      run(boss, t) {
        boss.openHole(t);
      },
    },
    // NOVA (forma final): una onda de luz que barre el escenario (bloques y guardia; a ti no te hace nada)
    nova: {
      extraMs: 900,
      target(boss) {
        return boss.flying ? { x: boss.x, y: boss.y, radius: 380, color: 0xffffff } : null;
      },
      run(boss) {
        boss.nova();
      },
    },
    // ESCUDO DE LUZ (forma final): lo vuelve a levantar
    lightShield: {
      extraMs: 300,
      target(boss) {
        return boss.flying && !boss.shieldUp() && !boss.inMercy() ? { x: boss.x, y: boss.y, radius: boss.radius * 1.5, color: 0xfff59d } : null;
      },
      run(boss) {
        boss.raiseLight();
      },
    },
    // ECLIPSE (solo ascendido): durante el próximo disparo solo se ve el principio de la línea de puntería
    eclipse: {
      extraMs: 700,
      target(boss) {
        return boss.variant === 'ascended' && !boss.eclipse && !boss.inMercy() ? { x: boss.x, y: boss.y - boss.radius * 1.9, radius: 90, color: 0x5a4ab8 } : null;
      },
      run(boss) {
        boss.startEclipse();
      },
    },
  };

  // ------------------------------------------------------------------ montaje
  init() {
    const s = this.scene;
    if (this.variant === 'ascended') {
      this.phases = this.cfg.ascendedPhases;
      if (this.hud && this.hud.phaseText) this.hud.phaseText.x -= 30; // una chapa de fase más
    }
    if (this.hud && this.hud.name) this.hud.name.setText('ASTRION'); // el nombre completo no cabe junto al de la fase
    this.flying = false;
    this.birth = false;
    this.spot = 0;
    this.hover = null;
    this.planet = null;
    this.hole = null;
    this.eclipse = null;
    this.planetIdx = 0;
    this.holeIdx = 0;
    this.meteorIdx = 0;
    this.missed = false;
    this.noStars = false;
    this.hideT = 1;
    this.celebrating = false;
    this.fxList = [];
    this.stats = { starfalls: 0, redraws: 0, summons: 0, meteors: 0, planets: 0, holes: 0, goodHoles: 0, novas: 0, warps: 0, shields: 0, eclipses: 0, scenes: [], transformed: false };
    for (const k of ['bp_star', 'bp_meteor', 'bp_orb', 'fx_star2', 'fx_flash', 'fx4_star', 'boss_astrion2', 'boss_astrion2_hurt']) PlaceholderFactory.ensure(s, k);
    // los tres escudos estelares: una estrella por pieza, en órbita
    this.starLayers = this.parts.map((p) => this.addLayer('bp_star', { part: p.id, orbit: 1.5, scale: 0.34, depth: 1.2 }));
    this.halo = s.add.image(this.x, this.y, 'fx_flash').setDepth(DEPTHS.enemies - 0.4).setBlendMode('ADD').setTint(0x7dd8ff).setAlpha(0.3);
    this.mark = s.add.image(0, 0, 'fx_star2').setDepth(DEPTHS.enemies - 0.3).setVisible(false);
    this.markG = s.add.graphics().setDepth(DEPTHS.enemies - 0.35);
    // un dios no rueda ni se deja arrastrar: sin giro (una explosión lo pondría a rodar como una rueda, porque su
    // inercia es infinita) y con los pies clavados en su sitio mientras está en tierra
    this.homeX = this.x;
    this.stepHandler = () => this.anchor();
    s.matter.world.on('beforeupdate', this.stepHandler);
  }

  anchor() {
    const b = this.body;
    if (this.dead || !b || this.flying) return;
    const Body = M().Body;
    if (b.angularVelocity || b.angle) {
      Body.setAngularVelocity(b, 0);
      Body.setAngle(b, 0);
    }
    const dx = this.homeX - b.position.x;
    if (Math.abs(b.velocity.x) > 0.02 || Math.abs(dx) > 0.5) Body.setVelocity(b, { x: b.velocity.x * 0.6 + Phaser.Math.Clamp(dx * 0.05, -1.5, 1.5), y: b.velocity.y });
  }

  // ------------------------------------------------------------------ consultas
  canRedraw() {
    return !this.noStars && !this.flying && !this.inMercy() && this.parts.some((p) => p.broken);
  }

  /** Tres puntos de caída: sobre lo que quede en pie de su fortaleza (o repartidos por la izquierda) */
  starSpots() {
    const api = this.scene.api;
    const xs = api
      .blocks()
      .filter((b) => !b.body.isStatic && !b.invulnerable && b.x > 1130 && b.x < 1800)
      .map((b) => b.x);
    const out = [];
    for (let i = 0; i < 3; i++) {
      const base = xs.length ? xs[Math.floor(Math.random() * xs.length)] : 1200 + i * 190;
      let x = Math.round(base + (Math.random() - 0.5) * 60);
      if (out.some((o) => Math.abs(o - x) < 110)) x = 1180 + ((i * 197 + this.turns * 83) % 560);
      out.push(Phaser.Math.Clamp(x, 1140, 1780));
    }
    return out;
  }

  nextScheduledAttack() {
    const list = (this.phases[this.phase] && this.phases[this.phase].attacks) || ['starfall'];
    for (let k = 0; k < list.length; k++) {
      const id = list[this.attackIdx++ % list.length];
      const def = this.attackDefs[id];
      if (def && (!def.target || def.target(this))) return id;
    }
    return 'starfall';
  }

  chooseCounter() {
    // tras un fallo solo se recompone (nunca castiga): estrellas en tierra, escudo de luz en el aire
    if (this.flying) return this.shieldUp() ? null : 'lightShield';
    return this.canRedraw() ? 'constellation' : null;
  }

  // ------------------------------------------------------------------ fase 1: constelaciones
  dropStar(x) {
    const s = this.scene;
    const api = s.api;
    this.stats.starfalls++;
    let y = GROUND_Y;
    for (const b of api.blocks()) if (!b.def.sensor && b.body.collisionFilter.mask !== 0 && Math.abs(b.x - x) < b.w / 2 + 6) y = Math.min(y, b.y - b.h / 2);
    const st = s.add.image(x + 330, y - 620, 'bp_star').setDepth(DEPTHS.fx + 1);
    st.setScale(110 / st.width);
    st.rotation = 2.2; // la estela, hacia atrás
    this.fxList.push(st);
    sfx('w12_a_star', { minGap: 0.1 });
    s.tweens.add({
      targets: st,
      x,
      y: y - 20,
      duration: 560,
      ease: 'Quad.easeIn',
      onComplete: () => {
        this.fxList = this.fxList.filter((o) => o !== st);
        st.destroy();
        if (!s.sys.isActive() || this.dead) return;
        api.hazard(4000);
        api.explode(x, y - 20, { radius: 88, force: 9, damage: 48, source: 'astrion', tint: 0xffe082, tag: { id: 'astrionStar' } });
        api.burst('star', x, y - 20, 6);
        api.shake(140, 0.006);
      },
    });
  }

  redrawStars() {
    const s = this.scene;
    if (this.dead || !this.canRedraw()) return;
    this.stats.redraws++;
    sfx('w12_a_shield');
    Telegraph.banner(s, '¡Astrion dibuja una constelación!', { size: 40, y: 200, ms: 1200, color: '#FFE082' });
    for (const p of this.parts) if (p.broken) this.restorePart(p.id, 1);
    s.api.burst('star', this.x, this.y - this.radius, 10);
  }

  summonGuard(t) {
    const s = this.scene;
    this.summoned++;
    this.stats.summons++;
    const type = this.phase >= 2 && this.summoned % 2 === 0 ? 'cosmicguard' : 'starsoldier';
    sfx('w12_a_summon');
    Telegraph.banner(s, '¡Astrion llama a su guardia!', { size: 40, y: 200, ms: 1100, color: '#FFE082' });
    s.api.spawnEnemy({ type, x: t.x, y: GROUND_Y - 38 }, { anim: 'portal' });
  }

  // ------------------------------------------------------------------ fase 2: meteoritos y planeta
  meteorMech() {
    const ms = this.scene.systems.get('MechanicsSystem');
    if (!ms) return null;
    return ms.get('w12Meteors')[0] || ms.spawn({ type: 'w12Meteors', auto: false, hint: false, radius: 100, damage: 64 });
  }

  callMeteors() {
    const s = this.scene;
    const mm = this.meteorMech();
    if (!mm || this.dead) return;
    this.stats.meteors++;
    const n = this.flying ? 2 : this.phase >= 2 ? 2 : 1;
    for (let i = 0; i < n; i++) mm.schedule(METEOR_XS[this.meteorIdx++ % METEOR_XS.length]);
    sfx('w12_meteor_warn');
    Telegraph.banner(s, n > 1 ? '¡Astrion llama a dos meteoritos!\nCaerán tras tu próximo disparo' : '¡Astrion llama a un meteorito!\nCaerá tras tu próximo disparo', { size: 38, y: 210, ms: 1700, color: '#FFCC80' });
    if (!this.toldMeteor) {
      this.toldMeteor = true;
      s.api.hint('Los anillos marcan dónde caerán los meteoritos. Si aciertas la próxima pregunta A LA PRIMERA… ¡los desviarás contra el propio Astrion!');
    }
  }

  placePlanet(t) {
    const s = this.scene;
    const pm = planetMech(s, true);
    if (!pm || this.dead) return;
    this.removePlanet();
    this.planetIdx++;
    this.stats.planets++;
    this.planet = { o: pm.addPlanet({ x: t.x, y: t.y, r: 250, pull: 1.5, size: 46 }), until: this.turns + 2 };
    sfx('w12_gravity');
    Telegraph.banner(s, '¡Astrion coloca un planeta en tu camino!\nMira cómo se curva la línea de puntos', { size: 38, y: 210, ms: 1700, color: '#B3E5FC' });
  }

  removePlanet() {
    if (!this.planet) return;
    const pm = planetMech(this.scene);
    if (pm) pm.removePlanet(this.planet.o);
    this.planet = null;
  }

  // ------------------------------------------------------------------ fase 3: agujero negro
  /** Velocidad con la que el agujero tiene que escupir un pájaro para que le dé a Astrion */
  spitAtBoss(h) {
    const dx = this.x - h.x;
    const dy = this.y - h.y;
    const n = Phaser.Math.Clamp(Math.abs(dx) / 16, 28, 60);
    return { x: dx / n, y: (dy - 0.5 * G_STEP * n * n) / n };
  }

  openHole(t) {
    const s = this.scene;
    const hm = holeMech(s, true);
    if (!hm || this.dead) return;
    this.closeHole();
    this.holeIdx++;
    this.stats.holes++;
    this.hole = { o: hm.addHole({ x: t.x, y: t.y, r: 260, pull: 2, core: 38, spit: { x: -5, y: -9 } }), good: false, until: this.turns + 3 };
    sfx('w12_a_hole');
    Telegraph.banner(s, '¡Un agujero negro!\nSe traga tu pájaro y lo escupe hacia atrás', { size: 38, y: 210, ms: 1700, color: '#E1BEE7' });
  }

  closeHole() {
    if (!this.hole) return;
    const hm = holeMech(this.scene);
    if (hm) hm.removeHole(this.hole.o);
    this.hole = null;
  }

  /** Acierto a la primera: el agujero negro escupe hacia Astrion durante este disparo */
  bendHole() {
    const h = this.hole;
    if (!h || h.good || this.dead) return false;
    const hm = holeMech(this.scene);
    if (!hm) return false;
    const v = this.spitAtBoss(h.o);
    hm.setSpit(h.o, v.x, v.y);
    h.good = true;
    this.stats.goodHoles++;
    sfx('w12_a_good');
    Telegraph.banner(this.scene, '¡Tu acierto da la vuelta al agujero negro!\nAhora escupe hacia Astrion', { size: 38, y: 200, ms: 1600, color: '#B9FFB0', stroke: '#1E9E54' });
    return true;
  }

  unbendHole() {
    const h = this.hole;
    if (!h || !h.good) return;
    const hm = holeMech(this.scene);
    if (hm) hm.setSpit(h.o, -5, -9);
    h.good = false;
  }

  // ------------------------------------------------------------------ fase final: luz de las estrellas
  transform() {
    const s = this.scene;
    if (this.flying) return;
    this.flying = true;
    this.noStars = true;
    this.stats.transformed = true;
    this.removePlanet();
    this.closeHole();
    for (const p of this.parts) if (!p.broken) this.breakPart(p);
    this.setInvulnerable(1800);
    sfx('w12_a_transform');
    const sc = s.systems.get('ScenerySystem');
    if (sc) sc.flash(0xffffff, 1100, 0.85);
    s.api.shake(500, 0.01);
    // la armadura se deshace y queda el ser de luz
    this.data = { ...this.data, texture: 'boss_astrion2', hurtTexture: 'boss_astrion2_hurt', spriteScale: 1.9 };
    this.hurt = true; // la textura la lleva este jefe a mano (no el cambio automático de «herido»)
    this.sprite.setTexture('boss_astrion2');
    this.fitSprite();
    s.api.burst('star', this.x, this.y, 24);
    s.api.burst('spark', this.x, this.y, 30, 0xfff59d);
    if (alive(this.halo)) this.halo.setTint(0xfff59d);
    // echa a volar
    this.body.ignoreGravity = true;
    this.hover = { x: this.x, y: this.y };
    this.spot = 0;
    s.tweens.add({ targets: this.hover, x: ASTRION_SPOTS[0].x, y: ASTRION_SPOTS[0].y, duration: 1200, ease: 'Sine.easeInOut' });
    // escudo de luz: los pájaros no lo atraviesan; un acierto, una explosión o una racha lo rompen
    this.cfg.shield = { hp: 1, breakBy: ['math', 'streak', 'explosion'], regen: true };
    this.raiseShield(true);
    this.stats.shields++;
    s.api.hint('¡La forma final! Astrion vuela y cambia de sitio tras cada disparo: la estrella marca adónde irá. Tus aciertos rompen su escudo de luz… ¡y entonces, dale!');
  }

  raiseLight(silent = false) {
    if (this.dead || !this.flying || this.shieldUp()) return;
    this.raiseShield(true);
    this.stats.shields++;
    sfx('w12_a_shield', { minGap: 0.2 });
    this.scene.api.burst('spark', this.x, this.y, 14, 0xfff59d);
    if (!silent) Telegraph.banner(this.scene, '¡Astrion se cubre con su escudo de luz!', { size: 38, y: 200, ms: 1100, color: '#FFF59D' });
  }

  nova() {
    const s = this.scene;
    const api = s.api;
    if (this.dead) return;
    this.stats.novas++;
    sfx('w12_a_nova');
    Telegraph.banner(s, '¡NOVA!', { size: 60, y: 230, ms: 1100, color: '#FFF59D', stroke: '#B8860B' });
    const x = this.x;
    const y = this.y;
    const ring = s.add.image(x, y, 'fx_flash').setDepth(DEPTHS.fx + 1).setBlendMode('ADD').setScale(0.3).setTint(0xfff59d);
    this.fxList.push(ring);
    s.tweens.add({
      targets: ring,
      scale: 9,
      alpha: 0,
      duration: 700,
      ease: 'Quad.easeOut',
      onComplete: () => {
        this.fxList = this.fxList.filter((o) => o !== ring);
        ring.destroy();
      },
    });
    const sc = s.systems.get('ScenerySystem');
    if (sc) sc.flash(0xfff59d, 500, 0.45);
    api.shake(300, 0.01);
    api.hazard(4000);
    if (s.destruction) s.destruction.wakeAll();
    const Body = M().Body;
    for (const b of api.blocksInRadius(x, y, 900)) {
      if (b.body.isStatic || b.invulnerable) continue;
      const d = Math.max(60, Math.hypot(b.x - x, b.y - y));
      Body.setVelocity(b.body, { x: ((b.x - x) / d) * 6, y: ((b.y - y) / d) * 3 - 3 });
      api.damage(b, 36, { type: 'explosion', by: 'astrion' });
    }
    for (const e of api.enemiesInRadius(x, y, 900)) {
      if (e === this || e.kind === 'boss' || e.body.isStatic || e.body.ignoreGravity) continue;
      const d = Math.max(60, Math.hypot(e.x - x, e.y - y));
      Body.setVelocity(e.body, { x: ((e.x - x) / d) * 4, y: -3 });
    }
  }

  /** Cambia de sitio (se deshace en luz y reaparece donde marcaba la estrella) */
  warp() {
    const s = this.scene;
    if (this.dead || !this.flying) return;
    this.stats.warps++;
    this.spot = (this.spot + 1) % ASTRION_SPOTS.length;
    const to = ASTRION_SPOTS[this.spot];
    this.setInvulnerable(800);
    sfx('w12_a_teleport');
    s.api.burst('spark', this.x, this.y, 16, 0xfff59d);
    s.tweens.killTweensOf(this.hover);
    s.tweens.add({
      targets: this,
      hideT: 0,
      duration: 240,
      onComplete: () => {
        if (!s.sys.isActive() || this.dead) return;
        this.hover.x = to.x;
        this.hover.y = to.y;
        M().Body.setPosition(this.body, { x: to.x, y: to.y });
        s.api.burst('star', to.x, to.y, 12);
        s.tweens.add({ targets: this, hideT: 1, duration: 320, ease: 'Back.easeOut' });
      },
    });
  }

  // ------------------------------------------------------------------ ascendido: eclipse
  startEclipse() {
    const s = this.scene;
    if (this.dead || this.eclipse) return;
    this.stats.eclipses++;
    const dark = s.add.rectangle(0, 0, GAME_W, GAME_H, 0x05061a, 1).setOrigin(0).setScrollFactor(0).setDepth(DEPTHS.fx - 4).setAlpha(0);
    s.tweens.add({ targets: dark, alpha: 0.42, duration: 500 });
    this.eclipse = { dark, until: this.turns + 1, prev: s.aimDotLimit ?? 1 };
    s.aimDotLimit = 0.4;
    sfx('w12_a_hole', { intensity: 0.6 });
    Telegraph.banner(s, '¡ECLIPSE!\nSolo ves el principio de la línea de puntos', { size: 40, y: 210, ms: 1800, color: '#D1C4E9' });
    if (!this.toldEclipse) {
      this.toldEclipse = true;
      s.api.hint('¡Eclipse! El cielo se oscurece y la línea de puntería se acorta durante un disparo. Acierta a la primera y tu respuesta iluminará el cielo');
    }
  }

  endEclipse(byAnswer = false) {
    const ec = this.eclipse;
    if (!ec) return;
    const s = this.scene;
    this.eclipse = null;
    s.aimDotLimit = ec.prev;
    if (alive(ec.dark)) {
      s.tweens.killTweensOf(ec.dark);
      s.tweens.add({ targets: ec.dark, alpha: 0, duration: 400, onComplete: () => ec.dark.destroy() });
    }
    if (byAnswer && !this.dead) {
      sfx('w12_a_good');
      Telegraph.banner(s, '¡Tu acierto ilumina el cielo!', { size: 40, y: 200, ms: 1300, color: '#B9FFB0', stroke: '#1E9E54' });
      try {
        if (s.slingshot && s.slingshot.aiming && s.slingshot.updateDots) s.slingshot.updateDots();
      } catch (e) {
        /* sin pájaro cargado */
      }
    }
  }

  // ------------------------------------------------------------------ daño y matemáticas
  mathStrike() {
    if (this.dead || this.defeating) return false;
    if (this.flying && this.shieldUp()) {
      // el rayo rompe el escudo de luz… y llega a medias
      this.breakShield('math');
      this.mathDamageMult = 0.5;
      try {
        return super.mathStrike();
      } finally {
        this.mathDamageMult = 1;
      }
    }
    return super.mathStrike();
  }

  onAnswer({ correct, streak }) {
    if (this.dead) return;
    if (!correct) {
      this.missed = true;
      if (this.cfg.counterOnWrong) this.pendingCounter = true; // solo se recompone (no castiga)
      return;
    }
    this.correctAnswers++;
    if (!this.missed) {
      this.bendHole();
      if (this.eclipse) this.endEclipse(true);
    }
    const k = this.cfg.streakToBreak;
    if (streak > 0 && streak % k === 0) {
      const had = this.shieldUp() || this.parts.some((p) => !p.broken) || this.planet || this.eclipse;
      if (this.shieldUp()) this.breakShield('streak');
      this.parts.forEach((p) => !p.broken && this.breakPart(p));
      this.removePlanet();
      if (this.eclipse) this.endEclipse(false);
      if (had) Telegraph.banner(this.scene, '¡Racha de 3! ¡Sus defensas se apagan!', { size: 44, y: 200, ms: 1400, color: '#FFE082' });
    }
    this.checkPhase();
  }

  onTurnResolved() {
    this.missed = false;
    this.unbendHole();
    const r = super.onTurnResolved();
    if (this.dead || this.defeating) return r;
    if (this.planet && this.turns >= this.planet.until) this.removePlanet();
    if (this.hole && this.turns >= this.hole.until) {
      this.closeHole();
      this.scene.api.floatText(this.x, this.y - this.radius * 2.1, 'El agujero negro se cierra', { color: '#E1BEE7', size: 28 });
    }
    if (this.eclipse && this.turns > this.eclipse.until) this.endEclipse(false);
    if (!this.flying) return r;
    // forma final: cambia de sitio tras cada disparo (y, al nacer la estrella, el escudo vuelve en cada turno)
    this.warp();
    if (this.birth && !this.inMercy() && !this.shieldUp()) this.scene.time.delayedCall(700, () => this.scene.sys.isActive() && !this.dead && this.raiseLight(true));
    const wait = Math.max(r ? r.waitMs : 0, 1100);
    return { waitMs: wait, focusX: r && r.focusX != null ? r.focusX : Phaser.Math.Clamp(ASTRION_SPOTS[this.spot].x - GAME_W * 0.6, 0, this.scene.maxScrollX ?? 800) };
  }

  // ------------------------------------------------------------------ fases
  onPhase(i, ph) {
    const s = this.scene;
    this.attackIdx = 0;
    sfx('w12_a_roar');
    const sc = s.systems.get('ScenerySystem');
    if (sc && ph.scenery) {
      sc.flash(0x9fd8ff, 600, 0.5);
      sc.setScenery(ph.scenery, { ms: 900 });
      this.stats.scenes.push(ph.scenery);
    }
    if (!ph.hole) this.closeHole();
    if (ph.final) this.transform();
    if (ph.birth) {
      this.birth = true;
      this.raiseLight(true);
      s.api.hint('¡Nace una estrella! El escudo de luz vuelve en cada turno: cada acierto lo rompe y deja pasar medio rayo. ¡Las rachas de 3 lo apagan del todo!');
    } else if (ph.hole) {
      this.removePlanet();
      const p = HOLE_SPOTS[this.holeIdx % HOLE_SPOTS.length];
      this.openHole(p);
      s.api.hint('¡Cuidado con el agujero negro! Mira la línea de puntos: te enseña por dónde escupe. Si aciertas A LA PRIMERA, escupirá tu pájaro contra Astrion');
    } else if (i === 1) s.api.hint('¡Fase de meteoritos! Astrion los llama y caen después de tu disparo, donde marcan los anillos. ¡Tus aciertos los desvían!');
  }

  onMercy() {
    this.removePlanet();
    this.closeHole();
    this.endEclipse(false);
  }

  // ------------------------------------------------------------------ dibujo
  update(time, dt) {
    if (!this.dead && this.flying && this.hover) {
      // flota: su sitio manda (un ser de luz no se deja empujar)
      const Body = M().Body;
      Body.setPosition(this.body, { x: this.hover.x, y: this.hover.y + Math.sin(time * 0.0022) * 9 });
      Body.setVelocity(this.body, { x: 0, y: 0 });
    }
    super.update(time, dt);
    if (this.dead) return;
    const k = Math.max(0.02, this.hideT);
    if (k !== 1) this.sprite.setScale(this.sprite.scaleX * k, this.sprite.scaleY * k);
    // en la forma final cambia a la textura de «herido» cuando le queda muy poca vida
    if (this.flying) {
      const want = this.hp / this.maxHp < 0.09 ? 'boss_astrion2_hurt' : 'boss_astrion2';
      if (this.sprite.texture.key !== want) {
        this.sprite.setTexture(want);
        this.fitSprite();
      }
    }
    if (alive(this.halo)) {
      const p = 0.5 + 0.5 * Math.sin(time * 0.004);
      const base = this.flying ? (this.birth ? 6.4 : 4.8) : 3.4;
      this.halo.setPosition(this.sprite.x, this.sprite.y - this.radius * (this.flying ? 0.5 : 0.7));
      this.halo.setScale(((this.radius * base) / 128) * (1 + 0.08 * p) * k).setAlpha((this.flying ? 0.5 : 0.26) + 0.12 * p);
    }
    // la estrella que marca adónde irá después
    const g = this.markG;
    if (alive(g)) g.clear();
    const show = this.flying && this.hideT >= 1;
    if (alive(this.mark)) this.mark.setVisible(show);
    if (show && alive(this.mark)) {
      const n = ASTRION_SPOTS[(this.spot + 1) % ASTRION_SPOTS.length];
      this.mark.setPosition(n.x, n.y + Math.sin(time * 0.006) * 5);
      this.mark.setScale((64 / Math.max(this.mark.width, this.mark.height)) * (1 + 0.14 * Math.sin(time * 0.01))).setAlpha(0.75);
      this.mark.rotation = Math.sin(time * 0.003) * 0.3;
      if (alive(g)) g.lineStyle(3, 0xffe082, 0.35 + 0.25 * Math.sin(time * 0.008)).strokeCircle(n.x, n.y, this.radius * 0.9);
    }
  }

  statusText() {
    if (this.eclipse) return { text: '¡Eclipse! Acierta a la primera para iluminar el cielo', color: '#D1C4E9' };
    if (this.hole) return this.hole.good ? { text: 'Agujero negro: ¡escupe hacia Astrion!', color: '#B9FFB0' } : { text: 'Agujero negro: acierta a la primera y apuntará a Astrion', color: '#E1BEE7' };
    if (this.planet) return { text: 'Planeta en tu camino: mira la línea de puntos', color: '#B3E5FC' };
    if (this.flying) return this.shieldUp() ? { text: 'Escudo de luz: tu acierto lo rompe', color: '#FFF59D' } : { text: '¡Sin escudo! ¡Dale ahora!', color: '#B9FFB0' };
    const n = this.parts.filter((p) => !p.broken).length;
    if (n) return { text: `Escudos estelares: ${n}`, color: '#FFE082' };
    return null;
  }

  questionSubtitle() {
    if (this.eclipse) return '¡Acierta a la primera para iluminar el cielo!';
    if (this.hole && !this.hole.good) return '¡Acierta a la primera y el agujero negro apuntará a Astrion!';
    if (this.flying && this.shieldUp()) return '¡Acierta para romper su escudo de luz!';
    return '¡Acierta para lanzar un golpe matemático!';
  }

  /** Estado para pruebas (__MB.w12.astrion()) */
  debugState() {
    return {
      phase: this.phase,
      phases: this.phases.length,
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      variant: this.variant,
      x: Math.round(this.x),
      y: Math.round(this.y),
      flying: this.flying,
      birth: this.birth,
      spot: this.spot,
      texture: this.sprite && this.sprite.texture ? this.sprite.texture.key : null,
      stars: this.parts.filter((p) => !p.broken).length,
      shield: this.shieldUp(),
      planet: this.planet ? { x: this.planet.o.x, y: this.planet.o.y } : null,
      hole: this.hole ? { x: this.hole.o.x, y: this.hole.o.y, good: this.hole.good, spit: this.hole.o.spit } : null,
      eclipse: !!this.eclipse,
      aimDotLimit: this.scene.aimDotLimit ?? 1,
      mercy: this.inMercy(),
      turns: this.turns,
      summoned: this.summoned,
      refillsLeft: this.refillsLeft,
      scenery: (this.scene.systems.get('ScenerySystem') || {}).id,
      stats: this.stats,
    };
  }

  // ------------------------------------------------------------------ intro y derrota
  onIntro() {
    const s = this.scene;
    sfx('w12_a_roar');
    const sc = s.systems.get('ScenerySystem');
    if (sc) sc.flash(0x9fd8ff, 900, 0.5);
    // baja del cielo entre estrellas que acuden a él
    this.animOffsetY = -520;
    this.starLayers.forEach((l) => (l.pop = 0.01));
    s.tweens.add({ targets: this, animOffsetY: 0, duration: 1300, ease: 'Cubic.easeOut' });
    this.starLayers.forEach((l, i) => s.tweens.add({ targets: l, pop: 1, duration: 420, delay: 1300 + i * 220, ease: 'Back.easeOut', onStart: () => sfx('w12_a_shield', { minGap: 0.15, intensity: 0.6 }) }));
    this.introStars = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const st = s.add.image(this.x + Math.cos(a) * 700, this.y - 200 + Math.sin(a) * 420, 'fx4_star').setDepth(DEPTHS.fx);
      st.setScale(50 / Math.max(st.width, st.height));
      this.introStars.push(st);
      s.tweens.add({ targets: st, x: this.x, y: this.y - this.radius * 0.5, alpha: 0.2, angle: 360, duration: 1100, delay: 200 + i * 90, ease: 'Quad.easeIn', onComplete: () => st.destroy() });
    }
    s.time.delayedCall(1350, () => s.sys.isActive() && !this.dead && s.api.shake(260, 0.008));
  }

  skipIntro() {
    super.skipIntro();
    const s = this.scene;
    s.tweens.killTweensOf(this);
    this.animOffsetY = 0;
    this.hideT = 1;
    for (const l of this.starLayers || []) {
      s.tweens.killTweensOf(l);
      l.pop = 1;
    }
    for (const st of this.introStars || []) {
      s.tweens.killTweensOf(st);
      kill(st);
    }
    this.introStars = [];
  }

  canWin() {
    return !this.defeating && !this.celebrating;
  }

  // derrota: Astrion se deshace en estrellas, el cielo se ilumina y empieza la celebración final del juego
  onDefeated() {
    const s = this.scene;
    const x = this.x;
    const y = this.y;
    this.celebrating = true;
    this.removePlanet();
    this.closeHole();
    this.endEclipse(false);
    kill(this.mark);
    kill(this.markG);
    if (alive(this.halo)) s.tweens.add({ targets: this.halo, scale: this.halo.scale * 3, alpha: 0, duration: 1300, onComplete: () => kill(this.halo) });
    sfx('w12_a_fall');
    const later = (ms, fn) => s.time.delayedCall(ms, () => s.sys.isActive() && fn());
    later(1400, () => {
      const sc = s.systems.get('ScenerySystem');
      if (sc) {
        sc.flash(0xffffff, 900, 0.8);
        sc.setScenery('w12_throne', { ms: 1000 }); // el Trono del Universo, en paz
      }
      s.api.burst('star', x, y, 30);
      s.api.burst('spark', x, y, 30, 0xfff59d);
    });
    // fuegos artificiales de estrellas por todo el cielo
    const cam = s.cameras.main;
    const firework = (i) => {
      const fx = cam.scrollX + 220 + ((i * 367) % 1160);
      const fy = 150 + ((i * 211) % 300);
      sfx('w12_a_star', { minGap: 0.05, intensity: 0.5 });
      s.api.burst('star', fx, fy, 10);
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2 + i;
        const st = s.add.image(fx, fy, 'fx4_star').setDepth(DEPTHS.fx + 2);
        st.setScale(40 / Math.max(st.width, st.height));
        this.fxList.push(st);
        s.tweens.add({
          targets: st,
          x: fx + Math.cos(a) * 150,
          y: fy + Math.sin(a) * 150 + 40,
          alpha: 0,
          angle: 240,
          duration: 900,
          ease: 'Quad.easeOut',
          onComplete: () => {
            this.fxList = this.fxList.filter((o) => o !== st);
            st.destroy();
          },
        });
      }
    };
    for (let i = 0; i < 7; i++) later(1900 + i * 480, () => firework(i));
    later(2900, () => {
      sfx('w12_a_fanfare');
      Telegraph.banner(s, '¡EL UNIVERSO ESTÁ A SALVO!', { size: 62, y: 230, ms: 1500, color: '#FFE082', stroke: '#1E3A8A' });
    });
    later(4500, () => {
      sfx('v4_title');
      Telegraph.banner(s, 'Nuevo título', { size: 34, y: 190, ms: 1700, color: '#FFFFFF', stroke: '#1E3A8A' });
      Telegraph.banner(s, 'LEYENDA DEL MULTIVERSO', { size: 66, y: 260, ms: 1700, color: '#FFF59D', stroke: '#6A1B9A' });
    });
    later(6300, () => {
      this.celebrating = false;
    });
  }

  destroy() {
    const s = this.scene;
    try {
      s.matter.world.off('beforeupdate', this.stepHandler);
    } catch (e) {
      /* escena cerrada */
    }
    try {
      if (this.eclipse) {
        s.aimDotLimit = this.eclipse.prev;
        if (s.tweens) s.tweens.killTweensOf(this.eclipse.dark);
        kill(this.eclipse.dark);
        this.eclipse = null;
      }
    } catch (e) {
      /* escena cerrada */
    }
    this.celebrating = false;
    for (const o of this.fxList || []) {
      if (s && s.tweens) s.tweens.killTweensOf(o);
      kill(o);
    }
    this.fxList = [];
    for (const st of this.introStars || []) {
      if (s && s.tweens) s.tweens.killTweensOf(st);
      kill(st);
    }
    if (s && s.tweens) {
      s.tweens.killTweensOf(this);
      if (this.hover) s.tweens.killTweensOf(this.hover);
      if (this.halo) s.tweens.killTweensOf(this.halo);
      for (const l of this.starLayers || []) s.tweens.killTweensOf(l);
    }
    kill(this.halo);
    kill(this.mark);
    kill(this.markG);
    this.planet = null;
    this.hole = null;
    super.destroy();
  }
}

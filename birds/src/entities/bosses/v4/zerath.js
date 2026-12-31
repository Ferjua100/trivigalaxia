// ZERATH, EL DEVORADOR DE MUNDOS — jefe 'zerath' (jefe final del mundo 11, 4.0). Escrito por el agente `world11`
// (su tarea incluye el jefe final del mundo; el bossId y el registro de entities/bosses/v4/index.js no cambian).
//
// CÓMO SE LE GANA (8-9 años; un fallo nunca castiga):
//  Zerath no tiene armadura: su defensa es EL CAOS. Tres fases, cada una con una idea distinta:
//   1 «EL DEVORADOR DE MUNDOS»: MODIFICA EL ESCENARIO. «Cambio de mundo» cambia el fondo entero, sube o baja las islas
//     flotantes y levanta delante de él un MURO DE BLOQUES FANTASMA (un turno sólido, otro no). «Devorar» aspira y se
//     come un trozo de la estructura que tenga delante (avisa con un anillo).
//   2 «COPIAS DEL CAOS»: crea DOS COPIAS de sí mismo y los tres se barajan (siempre en los mismos tres sitios). Solo uno
//     es real. PISTAS: al verdadero le GIRA la galaxia de la boca y no parpadea; las copias parpadean. Y sobre todo:
//     cada ACIERTO lanza el rayo matemático contra el verdadero y le deja una ESTRELLA encima durante ese disparo.
//     Una copia tocada por un pájaro estalla. Sin copias, Zerath queda CONFUNDIDO (los golpes le duelen más).
//   3 «LAS LEYES ROTAS»: ALTERA LAS LEYES FÍSICAS del siguiente disparo (siempre anunciado y con la línea de puntería
//     al día): poca gravedad, viento en contra, pájaros diminutos o una columna de gravedad invertida. ACERTAR A LA
//     PRIMERA doblega la ley a tu favor: la gravedad vuelve, el viento sopla a favor, tu pájaro se hace GIGANTE.
//  Cada acierto es un golpe matemático (1/14 de su vida; los pájaros, hasta un 5 % por disparo, un 8 % si está confundido). Una racha de 3 revienta todas las copias y anula la ley rota.
//  Con los refuerzos hay tregua (sin copias ni leyes durante dos turnos).
//  ASCENDIDO (this.variant === 'ascended'): ataque nuevo «Lluvia de vacío» (tres orbes avisados que dañan la estructura
//  y dejan bloques fantasma) y una FASE 4 «Colapso del multiverso»: copias, leyes y cambios de mundo a la vez.
import BossBase, { bossTheme } from '../BossBase.js';
import AudioManager from '../../../core/AudioManager.js';
import PlaceholderFactory from '../../../core/PlaceholderFactory.js';
import * as Telegraph from '../../../ui/Telegraph.js';
import { DEPTHS, GROUND_Y, GAME_W } from '../../../config/constants.js';
import { markBird, BIRD_BIT, DOME_CAT, moveStatic } from '../../../systems/mechanics/v3util.js';
import { gravityMech, phaseMech } from '../../../systems/mechanics/v4w11.js';

const M = () => Phaser.Physics.Matter.Matter;
const sfx = (name, opts) => AudioManager.play(name, opts);
const alive = (o) => o && o.scene;
const kill = (o) => {
  if (alive(o)) o.destroy();
};
const SRC = { type: 'boss', id: 'zerath' };

AudioManager.registerMusic(
  'w11boss',
  bossTheme({
    root: 49, // Do#
    scale: [0, 2, 4, 6, 8, 10], // tonos enteros: la misma «dimensión» que el tema del mundo, pero con batería
    bpm: 144,
    drums: 'rock',
    bassType: 'sawtooth',
    leadType: 'square',
    prog: [0, 0, 2, 1, 0, 3, 4, 1],
    bass: [0, null, 0, 3, null, 0, null, 3, 0, null, 0, 3, null, 5, 4, null],
    lead: [6, null, 8, 6, null, 5, 4, null, 6, null, 9, 8, 6, null, 5, null, 6, 8, 9, null, 11, null, 9, 8, 6, null, 5, 4, 3, null, 2, null],
  }),
);
AudioManager.registerMusic(
  'w11boss2',
  bossTheme({
    root: 51,
    scale: [0, 2, 4, 6, 8, 10],
    bpm: 164,
    drums: 'rock',
    bassType: 'sawtooth',
    leadType: 'sawtooth',
    prog: [0, 2, 0, 4, 0, 1, 3, 5],
    bass: [0, 0, null, 3, 0, null, 3, 0, 0, 0, null, 3, 5, null, 4, 3],
    lead: [6, 8, 6, null, 9, 8, 6, null, 11, 9, 8, 6, 9, null, 8, 6, 5, 6, 8, null, 5, 4, 5, 6, 8, null, 9, 11, 12, null, 11, null],
  }),
);

/** Los tres sitios (en el suelo) donde pueden estar Zerath y sus copias */
export const ZERATH_SPOTS = [1760, 1975, 2185];
const SCENES = ['w11_fortress', 'w11_mirrors', 'w11_maze', 'w11_city', 'w11_core'];

/** Leyes rotas: lo que hace cada una y en qué se convierte cuando el jugador acierta a la primera */
const LAWS = {
  lowGravity: { bad: 'Ley rota: poca gravedad', banner: '¡Zerath apaga la gravedad!\nLos pájaros vuelan más lejos', good: 'Ley arreglada: gravedad normal', color: '#B39DDB' },
  wind: { bad: 'Ley rota: viento en contra', banner: '¡Zerath invoca un vendaval!\nSopla en contra', good: 'Ley a tu favor: viento de cola', color: '#80DEEA' },
  tiny: { bad: 'Ley rota: pájaros diminutos', banner: '¡Zerath encoge a tus pájaros!', good: 'Ley a tu favor: ¡pájaro GIGANTE!', color: '#FFAB91' },
  invert: { bad: 'Ley rota: gravedad del revés', banner: '¡Zerath da la vuelta a la gravedad!\nMira la columna rosa', good: 'Ley arreglada: gravedad normal', color: '#FF9CF0' },
};
const LAW_ORDER = ['lowGravity', 'tiny', 'wind', 'invert'];

/** Ficha para el álbum (data/endgameBosses.js puede copiarla tal cual; no depende de Phaser) */
export const ZERATH_INFO = {
  id: 'zerath',
  story: 'Zerath nació en el Núcleo del Caos, donde las dimensiones se deshacen. Tiene tanta hambre que se come mundos enteros: por eso lleva una galaxia en la boca. Y cuando un mundo no le gusta… lo cambia por otro.',
  abilities: ['Cambio de mundo: otro escenario, islas que se mueven y un muro de bloques fantasma', 'Devorar: se come un trozo de estructura', 'Copias del caos: dos copias idénticas que se barajan', 'Leyes rotas: poca gravedad, viento, pájaros diminutos o gravedad del revés'],
  phases: ['El devorador de mundos', 'Copias del caos', 'Las leyes rotas'],
  ascendedPhases: ['El devorador de mundos', 'Copias del caos', 'Las leyes rotas', 'Colapso del multiverso'],
  weaknesses: ['Al verdadero le gira la galaxia de la boca; las copias parpadean', 'Cada acierto señala al verdadero con una estrella', 'Sin copias queda confundido y los golpes le duelen más', 'Acertar a la primera pone la ley rota a tu favor', 'Una racha de 3 revienta las copias y anula la ley'],
  difficulty: 5,
  rewards: ['ex4_chaoscrown', 'frame_chaos'],
};

export default class ZerathBoss extends BossBase {
  static bossId = 'zerath';
  static info = ZERATH_INFO;
  static config = {
    name: 'ZERATH, EL DEVORADOR DE MUNDOS',
    title: '¡Nada es lo que parece!',
    texture: 'boss_zerath',
    hurtTexture: 'boss_zerath_hurt',
    color: 0xb04dff,
    radius: 96,
    spriteScale: 1.25,
    hp: 880,
    density: 0.006,
    points: 55000,
    questionsToDefeat: 14,
    noRotate: true,
    music: 'w11boss',
    streakMode: 'every',
    streakToBreak: 3,
    mercyOnRefill: true,
    charge: { keep: 0.4, lastPhases: 1, ascendedLastPhases: 2 }, // auditoría 4.0: en la fase final hay que golpearle con el pájaro (ver BossBase)
    guardsFleeOnDefeat: true,
    maxHitRatio: 0.04,
    maxTurnRatio: 0.05,
    refills: 4,
    impactScale: 0.35,
    attackEvery: 1,
    counterOnWrong: 'worldShift',
    introMs: 2600,
    refillBirds: ['red', 'yellow', 'red'],
    mercyTurns: 3, // auditoría 4.0: la tregua cubre los tres pájaros de refuerzo (rayos completos: siempre se puede ganar con aciertos)
    phases: [
      { name: 'El devorador de mundos', until: 0.68, attacks: ['worldShift', 'devour'] },
      { name: 'Copias del caos', until: 0.36, banner: '¡Zerath se multiplica!\nSolo uno es real', attacks: ['shuffle', 'devour', 'shuffle', 'worldShift'] },
      { name: 'Las leyes rotas', banner: '¡Zerath rompe las leyes de la física!', music: 'w11boss2', attacks: ['law', 'shuffle', 'law', 'devour'] },
    ],
    // fases de la versión ASCENDIDA (una más y la «Lluvia de vacío» desde la segunda)
    ascendedPhases: [
      { name: 'El devorador de mundos', until: 0.74, attacks: ['worldShift', 'devour'] },
      { name: 'Copias del caos', until: 0.5, banner: '¡Zerath se multiplica!\nSolo uno es real', attacks: ['shuffle', 'voidRain', 'shuffle', 'devour'] },
      { name: 'Las leyes rotas', until: 0.22, banner: '¡Zerath rompe las leyes de la física!', music: 'w11boss2', attacks: ['law', 'shuffle', 'law', 'voidRain'] },
      { name: 'Colapso del multiverso', banner: '¡Colapso del multiverso!\n¡Todo a la vez!', attacks: ['law', 'shuffle', 'worldShift', 'law', 'voidRain', 'shuffle'] },
    ],
    reward: { type: 'cosmetic', id: 'ex4_chaoscrown' },
  };

  static attacks = {
    // CAMBIO DE MUNDO: otro escenario, las islas flotantes se mueven y un muro de bloques fantasma le cubre
    worldShift: {
      extraMs: 900,
      target(boss) {
        return { x: boss.x - 200, y: GROUND_Y - 90, radius: 100, color: 0xc86bff };
      },
      run(boss) {
        boss.worldShift();
      },
    },
    // DEVORAR: aspira y se come los bloques del anillo
    devour: {
      extraMs: 1000,
      target(boss) {
        const t = boss.devourTarget();
        return t ? { ...t, radius: 120, color: 0x7c4dff } : null;
      },
      run(boss, t) {
        boss.devour(t);
      },
    },
    // BARAJAR: recupera sus copias y los tres cambian de sitio
    shuffle: {
      extraMs: 1100,
      target(boss) {
        return boss.maxCopies() > 0 ? { x: ZERATH_SPOTS[1], y: GROUND_Y - 110, radius: 150, color: 0xb04dff } : null;
      },
      run(boss) {
        boss.shuffle();
      },
    },
    // LEY ROTA: cambia una ley física para el próximo disparo
    law: {
      extraMs: 700,
      target(boss) {
        return boss.lawsOn() ? { x: boss.x, y: boss.y - boss.radius * 1.5, radius: 90, color: 0xff4dd2 } : null;
      },
      run(boss) {
        boss.breakLaw();
      },
    },
    // LLUVIA DE VACÍO (solo ascendido): tres orbes caen donde marcan los anillos
    voidRain: {
      extraMs: 1500,
      target(boss) {
        if (boss.variant !== 'ascended') return null;
        const xs = boss.rainSpots();
        return xs.length ? { x: xs[0], y: GROUND_Y - 30, radius: 60, color: 0x7c4dff, xs } : null;
      },
      run(boss, t) {
        t.xs.forEach((x, i) => {
          const fall = () => !boss.dead && boss.dropVoid(x);
          if (i === 0) fall();
          else boss.scene.api.warnRing(x, GROUND_Y - 30, 60, { ms: 350 + i * 300, color: 0x7c4dff, onDone: fall });
        });
      },
    },
  };

  // ------------------------------------------------------------------ montaje
  init() {
    const s = this.scene;
    if (this.variant === 'ascended') {
      this.phases = this.cfg.ascendedPhases;
      this.questionsToDefeat = this.cfg.ascendedQuestions || 17; // más aciertos: el combate ascendido dura una fase más
      if (this.hud && this.hud.phaseText) this.hud.phaseText.x -= 30; // una chapa de fase más
    }
    if (this.hud && this.hud.name) this.hud.name.setText(this.variant === 'ascended' ? 'ZERATH ASCENDIDO' : this.variant === 'legendary' ? 'ZERATH LEGENDARIO' : 'ZERATH'); // el nombre completo no cabe junto al de la fase
    // el aura y la insignia de variante delatarían al verdadero entre sus copias: van en el nombre de la barra
    for (const o of [this.variantAura, this.variantBadge]) if (o && o.scene) o.setVisible(false);
    this.copies = [];
    this.law = null;
    this.lawIdx = 0;
    this.sceneIdx = 0;
    this.wall = [];
    this.voidBlocks = [];
    this.islesUp = false;
    this.missed = false;
    this.markUntil = -1;
    this.confusedSaid = 0;
    this.baseGravity = s.api.getGravity().y;
    this.baseCaps = { hit: this.cfg.maxHitRatio, turn: this.cfg.maxTurnRatio };
    this.stats = { shifts: 0, devours: 0, eaten: 0, shuffles: 0, laws: [], goodLaws: 0, popped: 0, rains: 0, marks: 0, scaled: 0 };
    // el sitio más cercano a donde lo ha puesto el nivel
    this.spot = ZERATH_SPOTS.reduce((best, x, i) => (Math.abs(x - this.x) < Math.abs(ZERATH_SPOTS[best] - this.x) ? i : best), 0);
    for (const k of ['bp_void', 'bp_orb', 'obj_phaseblock', 'fx_star2', 'fx_windgust', 'fx_flash']) PlaceholderFactory.ensure(s, k);
    // la galaxia de su boca GIRA (la de las copias no): la pista para reconocer al verdadero
    this.galaxy = this.addLayer('bp_void', { u: 0.565, v: 0.535, scale: 0.3, depth: 1.1, anim: 'spin', alpha: 0.9 });
    this.star = s.add.image(this.x, this.y, 'fx_star2').setDepth(DEPTHS.enemies + 2).setVisible(false);
    this.star.setScale(70 / Math.max(this.star.width, this.star.height));
    this.gusts = [];
    s.api.birds().forEach(markBird);
  }

  // ------------------------------------------------------------------ consultas
  maxCopies() {
    if (this.inMercy()) return 0;
    const asc = this.variant === 'ascended';
    if (this.phase === 1) return 2;
    if (this.phase === 2) return 1;
    if (this.phase >= 3) return asc ? 2 : 1;
    return 0;
  }

  liveCopies() {
    return this.copies.filter((c) => c.alive);
  }

  lawsOn() {
    return this.phase >= 2 && !this.inMercy();
  }

  confused() {
    return this.phase >= 1 && !this.inMercy() && this.everCopied && this.liveCopies().length === 0;
  }

  marked() {
    return this.turns <= this.markUntil;
  }

  /** Montón de bloques sueltos que tenga delante (o null) */
  devourTarget() {
    if (this.cacheTurn === this.turns && this.cacheDevour !== undefined) return this.cacheDevour;
    const api = this.scene.api;
    const list = api.blocks().filter((b) => !b.body.isStatic && !b.invulnerable && b.x > 1150 && b.x < ZERATH_SPOTS[0] - 130);
    let t = null;
    if (list.length) {
      const top = list.slice().sort((a, b) => b.x - a.x)[0]; // el más cercano a él
      const group = list.filter((b) => Math.hypot(b.x - top.x, b.y - top.y) < 130);
      t = { x: group.reduce((s, b) => s + b.x, 0) / group.length, y: Math.min(GROUND_Y - 50, group.reduce((s, b) => s + b.y, 0) / group.length) };
    }
    this.cacheTurn = this.turns;
    this.cacheDevour = t;
    return t;
  }

  rainSpots() {
    const lo = 1220;
    const hi = ZERATH_SPOTS[0] - 170;
    const w = (hi - lo) / 3;
    return [0, 1, 2].map((i) => Math.round(lo + w * (i + 0.2 + Math.random() * 0.6)));
  }

  nextScheduledAttack() {
    const list = (this.phases[this.phase] && this.phases[this.phase].attacks) || ['worldShift'];
    for (let k = 0; k < list.length; k++) {
      const id = list[this.attackIdx++ % list.length];
      const def = this.attackDefs[id];
      if (def && (!def.target || def.target(this))) return id;
    }
    return 'worldShift';
  }

  chooseCounter() {
    return 'worldShift'; // tras un fallo solo cambia el decorado: no castiga
  }

  // ------------------------------------------------------------------ fase 1: modifica el escenario
  worldShift() {
    const s = this.scene;
    const api = s.api;
    this.stats.shifts++;
    sfx('w11_shift');
    api.shake(280, 0.008);
    const sc = s.systems.get('ScenerySystem');
    if (sc) {
      sc.flash(0xc86bff, 600, 0.5);
      sc.setScenery(SCENES[this.sceneIdx++ % SCENES.length], { ms: 800 });
    }
    Telegraph.banner(s, '¡Cambio de mundo!', { size: 52, y: 240, ms: 1200, color: '#FFB3F0' });
    // las islas flotantes del nivel suben o bajan con lo que llevan
    const isles = api.blocksByTag('zerath_isle');
    if (isles.length) {
      moveStatic(s, isles, { dy: this.islesUp ? 110 : -110, ms: 1000 });
      this.islesUp = !this.islesUp;
    }
    this.buildWall();
  }

  /** Muro de dos bloques fantasma delante de él (sólido en el turno que viene, fantasma en el siguiente…) */
  buildWall() {
    const s = this.scene;
    const api = s.api;
    this.clearWall();
    const pm = phaseMech(s, true);
    if (!pm) return;
    const x = 1590; // delante de los tres sitios (nunca tapa a una copia)
    const group = pm.turn % 2;
    [0, 1, 2].forEach((i) => {
      const def = { m: 'glass', x, y: GROUND_Y - 34 - i * 68, w: 68, h: 68, static: true, invulnerable: true, texture: 'obj_phaseblock', tag: 'zerath_wall' };
      if (api.enemiesInRadius(def.x, def.y, 60).length) return;
      api.spawnBlock(def, {
        onCreated: (b) => {
          this.wall.push(b);
          pm.add(b, group, true);
        },
      });
    });
  }

  clearWall() {
    for (const b of [...(this.wall || []), ...(this.voidBlocks || [])]) this.removeBlock(b);
    this.wall = [];
    this.voidBlocks = [];
  }

  removeBlock(b) {
    if (!b || b.dead) return;
    b.invulnerable = false;
    this.scene.api.burst('spark', b.x, b.y, 6, 0xb9a8ff);
    this.scene.api.damage(b, 99999, SRC);
  }

  devour(t) {
    const s = this.scene;
    const api = s.api;
    this.stats.devours++;
    sfx('w11_z_devour');
    Telegraph.banner(s, '¡Zerath devora la estructura!', { size: 40, y: 200, ms: 1100 });
    const mouth = { x: this.x - this.radius * 0.2, y: this.y };
    const swirl = s.add.image(mouth.x, mouth.y, 'bp_void').setDepth(DEPTHS.fx + 1).setScale(0.1).setAlpha(0.9);
    s.tweens.add({ targets: swirl, scale: 0.75, angle: 360, duration: 800, yoyo: true, onComplete: () => swirl.destroy() });
    const victims = api
      .blocksInRadius(t.x, t.y, 125)
      .filter((b) => !b.body.isStatic && !b.invulnerable)
      .slice(0, 4);
    api.hazard(4000);
    victims.forEach((b, i) => {
      // el bloque vuela (solo el dibujo) hasta la boca y desaparece
      const ghost = s.add.image(b.x, b.y, b.sprite.texture.key).setDepth(DEPTHS.fx).setDisplaySize(b.sprite.displayWidth, b.sprite.displayHeight).setRotation(b.sprite.rotation);
      s.tweens.add({ targets: ghost, x: mouth.x, y: mouth.y, scaleX: 0.02, scaleY: 0.02, angle: 300, duration: 620, delay: 120 + i * 90, ease: 'Quad.easeIn', onComplete: () => ghost.destroy() });
      b.sprite.setVisible(false);
      b.invulnerable = false;
      api.damage(b, 99999, SRC);
      this.stats.eaten++;
    });
    s.time.delayedCall(900, () => {
      if (!s.sys.isActive() || this.dead) return;
      api.shake(160, 0.006);
      api.floatText(this.x, this.y - this.radius * 2, victims.length ? '¡Ñam!' : '¡Nada que comer!', { color: '#E1BEE7', size: 34 });
    });
  }

  // ------------------------------------------------------------------ fase 2: copias
  makeCopy(spot) {
    const s = this.scene;
    const x = ZERATH_SPOTS[spot];
    const y = GROUND_Y - this.radius - 1;
    const tex = this.sprite.texture.key;
    const sp = s.add.image(x, y, tex).setDepth(DEPTHS.enemies - 0.2).setOrigin(this.sprite.originX, this.sprite.originY).setTint(0xd9c8ff);
    sp.setScale(0.01);
    const gal = s.add.image(x, y, 'bp_void').setDepth(DEPTHS.enemies - 0.1).setAlpha(0.75).setTint(0xb0b0d0);
    const body = s.matter.add.circle(x, y, this.radius * 0.86, { isStatic: true, label: 'zerath_copy', restitution: 0.3, friction: 0.4, collisionFilter: { category: DOME_CAT, mask: BIRD_BIT, group: 0 } }, 20);
    const c = { spot, sprite: sp, gal, body, alive: true, pop: 0, flickerAt: (s.gameTime || 0) + 1200 + Math.random() * 2000, x, y };
    body.mbEntity = {
      kind: 'bossPart',
      dead: false,
      get x() {
        return c.x;
      },
      get y() {
        return c.y;
      },
      radius: this.radius * 0.86,
      takeDamage: (amount) => {
        if (amount >= 2 && !(s.destruction && s.destruction.inGrace())) this.popCopy(c, true);
        return false;
      },
    };
    s.tweens.add({ targets: c, pop: 1, duration: 380, ease: 'Back.easeOut' });
    this.copies.push(c);
    this.everCopied = true;
    return c;
  }

  popCopy(c, byBird = false) {
    if (!c || !c.alive) return;
    const s = this.scene;
    c.alive = false;
    c.body.mbEntity.dead = true;
    c.body.collisionFilter.mask = 0;
    s.api.defer(() => {
      try {
        s.matter.world.remove(c.body);
      } catch (e) {
        /* ya eliminado */
      }
    });
    s.tweens.killTweensOf(c);
    this.stats.popped++;
    sfx('w11_z_pop', { minGap: 0.05 });
    s.api.burst('spark', c.x, c.y, 20, 0xd9c8ff);
    s.api.burst('dust', c.x, c.y, 12, 0xb39ddb);
    if (byBird) {
      s.api.floatText(c.x, c.y - this.radius - 40, '¡Era una copia!', { color: '#E1BEE7', size: 32 });
      s.api.addScore(1500, c.x, c.y - this.radius);
      if (!this.liveCopies().length && !this.dead) s.time.delayedCall(500, () => s.sys.isActive() && !this.dead && Telegraph.banner(s, '¡Sin copias! Zerath está confundido', { size: 40, y: 200, ms: 1400, color: '#FFE082' }));
    }
    for (const o of [c.sprite, c.gal]) {
      if (!alive(o)) continue;
      s.tweens.add({ targets: o, alpha: 0, scaleX: o.scaleX * 1.3, scaleY: o.scaleY * 1.3, duration: 260, onComplete: () => o.destroy() });
    }
    this.copies = this.copies.filter((x) => x !== c);
    this.applyCaps();
  }

  popAllCopies() {
    for (const c of this.copies.slice()) this.popCopy(c);
  }

  /** Sin copias (y habiéndolas tenido) Zerath está confundido: los golpes le quitan más */
  applyCaps() {
    const k = this.confused() ? 1.6 : 1;
    this.cfg.maxHitRatio = this.baseCaps.hit * k;
    this.cfg.maxTurnRatio = this.baseCaps.turn * k;
  }

  /** Completa las copias que falten en los sitios libres (sin mover a nadie) */
  fillCopies() {
    const want = this.maxCopies();
    while (this.liveCopies().length > want) this.popCopy(this.liveCopies()[0]);
    const used = new Set([this.spot, ...this.liveCopies().map((c) => c.spot)]);
    for (let i = 0; i < ZERATH_SPOTS.length && this.liveCopies().length < want; i++) {
      if (used.has(i)) continue;
      this.clearSpot(i);
      this.makeCopy(i);
      used.add(i);
    }
    this.applyCaps();
  }

  /** Aparta a los esbirros que estén en un sitio */
  clearSpot(i) {
    const x = ZERATH_SPOTS[i];
    for (const e of this.scene.api.enemies()) {
      if (e === this || e.kind === 'boss' || Math.abs(e.x - x) > this.radius + e.radius) continue;
      M().Body.setVelocity(e.body, { x: e.x < x ? -6 : 6, y: -5 });
    }
  }

  /** BARAJAR: los tres desaparecen, cambian de sitio y reaparecen */
  shuffle() {
    const s = this.scene;
    if (this.dead || this.maxCopies() <= 0) return;
    this.stats.shuffles++;
    sfx('w11_z_shuffle');
    Telegraph.banner(s, '¡Zerath y sus copias se barajan!', { size: 40, y: 200, ms: 1100 });
    this.setInvulnerable(900);
    this.markUntil = -1;
    this.hideT = 1;
    s.tweens.add({ targets: this, hideT: 0, duration: 260, onComplete: () => s.sys.isActive() && !this.dead && this.reshuffle() });
  }

  reshuffle() {
    const s = this.scene;
    // el verdadero va a otro sitio; las copias ocupan los demás
    const others = [0, 1, 2].filter((i) => i !== this.spot);
    const to = others[Math.floor(Math.random() * others.length)];
    for (const c of this.copies.slice()) this.popSilent(c);
    this.spot = to;
    this.clearSpot(to);
    M().Body.setPosition(this.body, { x: ZERATH_SPOTS[to], y: GROUND_Y - this.radius - 1 });
    M().Body.setVelocity(this.body, { x: 0, y: 0 });
    this.fillCopies();
    s.api.burst('spark', this.x, this.y, 16, 0xb04dff);
    s.tweens.add({ targets: this, hideT: 1, duration: 320, ease: 'Back.easeOut' });
    if (this.wall.length) this.buildWall();
  }

  popSilent(c) {
    c.alive = false;
    c.body.mbEntity.dead = true;
    try {
      this.scene.matter.world.remove(c.body);
    } catch (e) {
      /* ya eliminado */
    }
    this.scene.tweens.killTweensOf(c);
    kill(c.sprite);
    kill(c.gal);
    this.copies = this.copies.filter((x) => x !== c);
  }

  // ------------------------------------------------------------------ fase 3: leyes rotas
  breakLaw(id = null) {
    const s = this.scene;
    if (this.dead) return;
    this.clearLaw(true);
    const law = id || LAW_ORDER[this.lawIdx++ % LAW_ORDER.length];
    const def = LAWS[law];
    this.law = { id: law, good: false, undo: [] };
    this.stats.laws.push(law);
    sfx('w11_z_law');
    s.api.shake(200, 0.006);
    Telegraph.banner(s, def.banner, { size: 42, y: 220, ms: 1700, color: def.color });
    this.applyLaw(false);
  }

  applyLaw(good) {
    const s = this.scene;
    const api = s.api;
    const law = this.law;
    if (!law) return;
    law.undo.forEach((fn) => fn());
    law.undo = [];
    law.good = good;
    if (law.id === 'lowGravity') {
      api.setGravity({ y: good ? this.baseGravity : this.baseGravity * 0.5 });
      law.undo.push(() => api.setGravity({ y: this.baseGravity }));
    } else if (law.id === 'wind') {
      law.undo.push(api.addWind(good ? 0.22 : -0.3));
    } else if (law.id === 'invert' && !good) {
      const gm = gravityMech(s, true);
      if (gm) {
        const z = gm.addZone({ x: 1250, w: 500, top: 250 });
        law.undo.push(() => gm.removeZone(z));
      }
    }
    // 'tiny' / gigante se aplican al lanzar (onLaunch)
    if (s.slingshot && s.slingshot.pull && s.slingshot.updateDots && s.state === 'AIM') {
      try {
        s.slingshot.updateDots();
      } catch (e) {
        /* sin pájaro cargado */
      }
    }
  }

  clearLaw(silent = false) {
    const law = this.law;
    if (!law) return;
    law.undo.forEach((fn) => fn());
    this.law = null;
    if (!silent && !this.dead) this.scene.api.floatText(this.x, this.y - this.radius * 2.2, '¡Las leyes vuelven a su sitio!', { color: '#FFFFFF', size: 30 });
  }

  /** Acierto a la primera: la ley rota se pone a favor del jugador */
  bendLaw() {
    const law = this.law;
    if (!law || law.good || this.dead) return false;
    this.stats.goodLaws++;
    this.applyLaw(true);
    sfx('w11_z_good');
    Telegraph.banner(this.scene, `¡Tu acierto doblega la ley!\n${LAWS[law.id].good.replace(/^Ley [^:]+: /, '')}`, { size: 40, y: 200, ms: 1500, color: '#B9FFB0', stroke: '#1E9E54' });
    return true;
  }

  /** Tamaño de los pájaros según la ley (1 = normal) */
  birdScale() {
    if (!this.law || this.law.id !== 'tiny') return 1;
    return this.law.good ? 1.35 : 0.72;
  }

  // ------------------------------------------------------------------ ascendido: lluvia de vacío
  dropVoid(x) {
    const s = this.scene;
    const api = s.api;
    this.stats.rains++;
    const orb = s.add.image(x + 260, -100, 'bp_orb').setDepth(DEPTHS.fx + 1);
    orb.setScale(70 / Math.max(orb.width, orb.height));
    sfx('w11_z_void', { minGap: 0.1 });
    s.tweens.add({
      targets: orb,
      x,
      y: GROUND_Y - 40,
      duration: 620,
      ease: 'Quad.easeIn',
      onComplete: () => {
        orb.destroy();
        if (!s.sys.isActive() || this.dead) return;
        api.hazard(4000);
        api.explode(x, GROUND_Y - 40, { radius: 95, force: 10, damage: 55, source: 'zerath', tint: 0x7c4dff, tag: { id: 'zerathVoid' } });
        api.shake(160, 0.007);
        // deja un bloque fantasma (como mucho tres a la vez)
        const pm = phaseMech(s, true);
        this.voidBlocks = this.voidBlocks.filter((b) => b && !b.dead);
        if (!pm || this.voidBlocks.length >= 3) return;
        api.after(260, () => {
          if (this.dead || api.enemiesInRadius(x, GROUND_Y - 34, 70).length || api.blocksInRadius(x, GROUND_Y - 34, 50).length) return;
          api.spawnBlock(
            { m: 'glass', x, y: GROUND_Y - 34, w: 68, h: 68, static: true, invulnerable: true, texture: 'obj_phaseblock', tag: 'zerath_void' },
            {
              onCreated: (b) => {
                this.voidBlocks.push(b);
                pm.add(b, (pm.turn + 1) % 2, true);
              },
            },
          );
        });
      },
    });
  }

  // ------------------------------------------------------------------ daño y matemáticas
  takeDamage(amount, source = null, point = null) {
    if (this.dead || this.defeating) return false;
    if (this.confused() && amount > 6 && source && source.type !== 'impact') {
      const now = this.scene.api.time;
      if (now > this.confusedSaid) {
        this.confusedSaid = now + 2200;
        this.scene.api.floatText(this.x, this.y - this.radius * 1.9, '¡Confundido: le duele más!', { color: '#FFE082', size: 30 });
      }
    }
    return super.takeDamage(amount, source, point);
  }

  mathStrike() {
    const r = super.mathStrike();
    if (!this.dead && this.liveCopies().length) {
      // el rayo cae sobre el verdadero: queda señalado durante este disparo
      this.markUntil = this.turns;
      this.stats.marks++;
      sfx('w11_z_reveal', { minGap: 0.2 });
      this.scene.api.floatText(this.x, this.y - this.radius * 2.9, '¡El rayo señala al verdadero!', { color: '#FFF59D', size: 30 });
    }
    return r;
  }

  onAnswer({ correct, streak }) {
    if (this.dead) return;
    if (!correct) {
      this.missed = true;
      if (this.cfg.counterOnWrong) this.pendingCounter = true; // solo cambia el decorado (no castiga)
      return;
    }
    this.correctAnswers++;
    if (!this.missed) this.bendLaw();
    const k = this.cfg.streakToBreak;
    if (streak > 0 && streak % k === 0 && (this.liveCopies().length || (this.law && !this.law.good))) {
      this.popAllCopies();
      if (this.law && !this.law.good) this.clearLaw();
      Telegraph.banner(this.scene, '¡Racha de 3! ¡El caos se deshace!', { size: 44, y: 200, ms: 1400, color: '#FFE082' });
      this.applyCaps();
    }
    this.checkPhase();
  }

  onLaunch(bird) {
    super.onLaunch(bird);
    if (!bird || !bird.body) return;
    markBird(bird);
    const k = this.birdScale();
    if (k !== 1 && !bird.__w11scaled) {
      bird.__w11scaled = true;
      this.stats.scaled++;
      M().Body.scale(bird.body, k, k);
      bird.radius *= k;
      bird.baseScale *= k;
      if (k > 1) this.scene.api.floatText(bird.x, bird.y - 60, '¡GIGANTE!', { color: '#B9FFB0', size: 34 });
    }
  }

  onBirdSpawn(bird) {
    if (bird && bird.body) markBird(bird);
  }

  onTurnResolved() {
    this.missed = false;
    return super.onTurnResolved();
  }

  // ------------------------------------------------------------------ fases
  onPhase(i) {
    const s = this.scene;
    this.attackIdx = 0;
    sfx('w11_z_roar');
    if (i >= 1) {
      // las copias aparecen ya (sin moverle a él: el barajado llega al final del turno, avisando)
      sfx('w11_z_copy');
      this.fillCopies();
    }
    if (i === 2 || i === 3) s.api.hint(i === 2 ? '¡Zerath rompe una ley en cada turno! Lee el aviso y mira la línea de puntos. Si aciertas a la primera, la ley se pone de tu parte' : '¡El multiverso se colapsa! Copias, leyes rotas y cambios de mundo a la vez. ¡Tus aciertos lo arreglan todo!');
    if (i === 1) s.api.hint('¡Solo un Zerath es real! Al verdadero le GIRA la galaxia de la boca; las copias parpadean. Y tu acierto lo señala con una estrella');
  }

  onMercy() {
    this.popAllCopies();
    this.clearLaw();
    this.clearWall();
    this.applyCaps();
  }

  // ------------------------------------------------------------------ dibujo
  update(time, dt) {
    super.update(time, dt);
    if (this.dead) return;
    const s = this.scene;
    // aparecer / desaparecer al barajar
    const k = this.hideT == null ? 1 : Math.max(0.02, this.hideT);
    if (k !== 1) {
      this.sprite.setScale(this.sprite.scaleX * k, this.sprite.scaleY * k);
      if (alive(this.galaxy.sprite)) this.galaxy.sprite.setScale(this.galaxy.sprite.scaleX * k);
    }
    // copias: mismo dibujo, galaxia QUIETA y un parpadeo de vez en cuando
    const base = this.baseScale * (this.data.spriteScale || 1);
    for (const c of this.copies) {
      if (!alive(c.sprite)) continue;
      let a = 0.92;
      if (time > c.flickerAt) {
        a = 0.35;
        if (time > c.flickerAt + 160) c.flickerAt = time + 1900 + Math.random() * 1800;
      }
      const br = 1 + Math.sin(time * 0.003 + c.spot * 2) * 0.02;
      if (c.sprite.texture.key !== this.sprite.texture.key) c.sprite.setTexture(this.sprite.texture.key).setOrigin(this.sprite.originX, this.sprite.originY);
      c.sprite.setScale((Math.abs(this.sprite.scaleX / k) || base) * c.pop * (2 - br), (Math.abs(this.sprite.scaleY / k) || base) * c.pop * br).setAlpha(a);
      c.sprite.setPosition(c.x, this.sprite.y - this.y + c.y);
      if (alive(c.gal) && alive(this.galaxy.sprite)) {
        c.gal.setPosition(c.x + (this.galaxy.sprite.x - this.x), c.y + (this.galaxy.sprite.y - this.y));
        c.gal.setScale((this.galaxy.sprite.scaleX / k) * c.pop).setAlpha(a * 0.8);
      }
    }
    // estrella sobre el verdadero tras un acierto
    const show = this.marked() && this.liveCopies().length > 0;
    this.star.setVisible(show);
    if (show) {
      this.star.setPosition(this.x, this.y - this.radius * 1.75 + Math.sin(time * 0.008) * 6);
      this.star.rotation = Math.sin(time * 0.004) * 0.3;
    }
    // rachas de viento visibles mientras dura la ley del viento
    const wind = this.law && this.law.id === 'wind' ? (this.law.good ? 1 : -1) : 0;
    if (wind && this.gusts.length < 4) {
      const g = s.add.image(0, 0, 'fx_windgust').setDepth(DEPTHS.fx - 1).setAlpha(0.5);
      g.setScale(150 / g.width);
      g.t = Math.random();
      g.row = this.gusts.length;
      this.gusts.push(g);
    }
    for (const g of this.gusts) {
      if (!alive(g)) continue;
      g.setVisible(!!wind);
      if (!wind) continue;
      g.t = (g.t + (dt / 1000) * 0.45) % 1;
      const kx = wind > 0 ? g.t : 1 - g.t;
      g.setFlipX(wind < 0).setPosition(700 + kx * 1500, 240 + g.row * 120 + Math.sin(g.t * 9 + g.row) * 14).setAlpha(Math.sin(g.t * Math.PI) * 0.55);
    }
  }

  statusText() {
    if (this.law) return { text: this.law.good ? LAWS[this.law.id].good : LAWS[this.law.id].bad, color: this.law.good ? '#B9FFB0' : LAWS[this.law.id].color };
    const n = this.liveCopies().length;
    if (n) return { text: this.marked() ? '¡La estrella señala al verdadero!' : `Copias: ${n} · al verdadero le gira la galaxia`, color: '#E1BEE7' };
    if (this.confused()) return { text: '¡Sin copias: Zerath está confundido!', color: '#FFE082' };
    return null;
  }

  questionSubtitle() {
    if (this.law && !this.law.good) return '¡Acierta a la primera para doblegar la ley rota!';
    if (this.liveCopies().length) return '¡Acierta y el rayo señalará al verdadero!';
    return '¡Acierta para lanzar un golpe matemático!';
  }

  /** Estado para pruebas (__MB.w11.zerath()) */
  debugState() {
    return {
      phase: this.phase,
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      variant: this.variant,
      spot: this.spot,
      x: Math.round(this.x),
      copies: this.liveCopies().map((c) => ({ spot: c.spot, x: c.x, y: c.y })),
      law: this.law ? { id: this.law.id, good: this.law.good } : null,
      gravity: this.scene.api.getGravity().y,
      wind: this.scene.api.getWind(),
      birdScale: this.birdScale(),
      confused: this.confused(),
      marked: this.marked(),
      wall: this.wall.filter((b) => b && !b.dead).length,
      islesUp: this.islesUp,
      turns: this.turns,
      scenery: (this.scene.systems.get('ScenerySystem') || {}).id,
      stats: this.stats,
    };
  }

  // ------------------------------------------------------------------ intro y derrota
  onIntro() {
    const s = this.scene;
    sfx('w11_z_roar');
    // sale de un vórtice que se abre en mitad del escenario
    const v = s.add.image(this.x, this.y, 'bp_void').setDepth(DEPTHS.enemies - 1).setScale(0.05);
    this.introVoid = v;
    s.tweens.add({ targets: v, scale: (this.radius * 3.4) / Math.max(v.width, v.height), angle: 360, duration: 900, ease: 'Quad.easeOut' });
    s.tweens.add({ targets: v, scale: 0, alpha: 0, angle: 720, delay: 1500, duration: 600, onComplete: () => v.destroy() });
    this.hideT = 0.02;
    s.tweens.add({ targets: this, hideT: 1, duration: 700, delay: 500, ease: 'Back.easeOut' });
    const sc = s.systems.get('ScenerySystem');
    if (sc) sc.flash(0xc86bff, 900, 0.5);
  }

  skipIntro() {
    super.skipIntro();
    this.scene.tweens.killTweensOf(this);
    this.hideT = 1;
    if (this.introVoid) {
      this.scene.tweens.killTweensOf(this.introVoid);
      kill(this.introVoid);
      this.introVoid = null;
    }
  }

  // derrota: sus copias estallan, las leyes vuelven a su sitio y Zerath es devorado por su propia galaxia
  onDefeated() {
    const s = this.scene;
    const x = this.x;
    const y = this.y;
    this.popAllCopies();
    this.clearLaw(true);
    this.clearWall();
    kill(this.star);
    this.gusts.forEach(kill);
    this.gusts = [];
    sfx('w11_z_collapse');
    const v = s.add.image(x - this.radius * 0.1, y, 'bp_void').setDepth(DEPTHS.fx + 1).setScale(0.1);
    s.tweens.add({ targets: v, scale: (this.radius * 3.2) / Math.max(v.width, v.height), angle: 540, duration: 1300, ease: 'Quad.easeIn' });
    s.tweens.add({ targets: this.sprite, angle: 360, duration: 1250, ease: 'Quad.easeIn' });
    s.time.delayedCall(1350, () => {
      if (!s.sys.isActive()) return;
      s.tweens.add({ targets: v, scale: 0, alpha: 0, angle: 900, duration: 420, onComplete: () => v.destroy() });
      s.api.burst('star', x, y, 24);
      s.api.burst('spark', x, y, 30, 0xb04dff);
      s.api.floatText(x, y - 200, '¡Zerath se devora a sí mismo!', { color: '#E1BEE7', size: 34 });
      const sc = s.systems.get('ScenerySystem');
      if (sc) {
        sc.flash(0xffffff, 700, 0.6);
        sc.setScenery('w11_core', { ms: 900 }); // el Núcleo del Caos, por fin en calma
      }
    });
  }

  destroy() {
    const s = this.scene;
    try {
      if (this.law) this.law.undo.forEach((fn) => fn());
    } catch (e) {
      /* escena cerrada */
    }
    this.law = null;
    for (const c of this.copies || []) {
      try {
        s.matter.world.remove(c.body);
      } catch (e) {
        /* ya eliminado */
      }
      if (s && s.tweens) s.tweens.killTweensOf(c);
      kill(c.sprite);
      kill(c.gal);
    }
    this.copies = [];
    kill(this.star);
    (this.gusts || []).forEach(kill);
    this.gusts = [];
    if (s && s.tweens) s.tweens.killTweensOf(this);
    super.destroy();
  }
}

// KRONOS, EL TITÁN DE PIEDRA — jefe 'kronos' (jefe final del mundo 9, 4.0). Escrito por el agente `world9`
// (su tarea incluye el jefe final del mundo; el bossId y el registro de entities/bosses/v4/index.js no cambian).
//
// CÓMO SE LE GANA (8-9 años; un fallo nunca castiga):
//  Kronos tiene CUATRO PARTES que se debilitan por separado, y cada una cambia sus ataques:
//   · PUÑOS DE TITÁN (2 piezas independientes, bp_fist, con cuerpo propio: los pájaros rebotan en ellos).
//     El puño BAJO tapa los tiros rasos y el ALTO los globos a la cabeza. Mientras conserve los dos «se cubre»
//     (pecho y cuerpo reciben el 30 %). Cada ACIERTO agrieta un puño al 50 % (dos aciertos = puño roto) y un pájaro
//     directo le quita hasta el 60 % (ninguna parte cae de un solo pájaro: dos pájaros, o un pájaro y un acierto). Con los puños usa «PUÑETAZO»: avisa con un anillo y aplasta una estructura; el puño
//     se queda ATASCADO un turno (recibe el doble). Sin puños ya no puede aplastar nada.
//   · CRISTAL DE LA FRENTE (golpes por arriba, estalactitas o explosiones): con él INVOCA ROCAS y REGENERA un
//     puño. Roto → no invoca ni regenera, queda aturdido un turno y la frente pasa a ser un punto débil (×2).
//   · RUNAS DEL PECHO: con ellas da el «PISOTÓN RÚNICO» (onda que hace saltar los bloques) y en la Furia levanta un
//     ESCUDO DE RUNAS (lo rompe un acierto). Apagadas → ni pisotón ni escudo, y los golpes matemáticos pegan ×1,25.
//   · CUERPO: los aciertos (golpes matemáticos) le quitan 1/7 de vida cada uno en cuanto no quedan puños que agrietar.
//  FASES: 1 «Puños de titán» → 2 «Titán al descubierto» (al romper los dos puños) → 3 «Furia de las runas» (40 %).
//  ASCENDIDO (this.variant === 'ascended'): ataque nuevo «Doble puñetazo», regenera dos veces y una FASE 4
//  «Corazón de cristal» (20 %): recupera los dos puños en forma de cristal y hace llover esquirlas («Lluvia de cristal»).
//  Racha de 3 aciertos → caen el escudo de runas y los puños que le queden. Con los refuerzos, tregua (mercyOnRefill:
//  caen todas sus partes y no ataca durante dos turnos). Ataca, siempre avisando, al final de cada turno.
import BossBase from '../BossBase.js';
import AudioManager from '../../../core/AudioManager.js';
import PlaceholderFactory from '../../../core/PlaceholderFactory.js';
import * as Telegraph from '../../../ui/Telegraph.js';
import { DEPTHS, GROUND_Y, GAME_W } from '../../../config/constants.js';
import { markBird, BIRD_BIT, DOME_CAT, mechs } from '../../../systems/mechanics/v3util.js';
import { rockGuard } from '../../../systems/mechanics/v4w9.js';

const M = () => Phaser.Physics.Matter.Matter;
const sfx = (name, opts) => AudioManager.play(name, opts);

const LOW = 'puno_bajo';
const HIGH = 'puno_alto';
const FISTS = [LOW, HIGH];
const GEM = 'cristal';
const RUNES = 'runas';
const SRC = { type: 'boss', id: 'kronos' };

/** Ficha para el álbum (data/endgameBosses.js puede copiarla tal cual; no depende de Phaser) */
export const KRONOS_INFO = {
  id: 'kronos',
  story: 'Kronos durmió mil años en el fondo del Abismo, hecho de la misma piedra que la Ciudad de los Titanes. Los gremlins mineros lo despertaron al robar el cristal de su corona… y ahora guarda la ciudad a puñetazos.',
  abilities: ['Puñetazo de titán: aplasta estructuras y deja el puño atascado', 'Invoca rocas con el cristal de su frente', 'Regenera un puño', 'Pisotón rúnico: una onda que hace saltar los bloques', 'Escudo de runas en la Furia'],
  phases: ['Puños de titán', 'Al descubierto', 'Furia de las runas'],
  ascendedPhases: ['Puños de titán', 'Al descubierto', 'Furia de las runas', 'Corazón de cristal'],
  weaknesses: ['Sus puños atascados reciben el doble', 'Las estalactitas rompen el cristal de su frente', 'Los cristales explosivos agrietan sus puños', 'Cada acierto es un golpe matemático; una racha de 3 hace pedazos sus puños'],
  difficulty: 4,
  rewards: ['ex4_titancrown', 'frame_titan'],
};

export default class KronosBoss extends BossBase {
  static bossId = 'kronos';
  static info = KRONOS_INFO;
  static config = {
    name: 'KRONOS, EL TITÁN DE PIEDRA',
    title: '¡Debilita sus puños, su cristal y sus runas!',
    texture: 'boss_kronos',
    hurtTexture: 'boss_kronos_hurt',
    color: 0x9a8468,
    radius: 98,
    spriteScale: 1.25,
    hp: 760,
    density: 0.006,
    points: 40000,
    questionsToDefeat: 7,
    noRotate: true,
    music: 'w9boss',
    streakMode: 'every',
    mercyOnRefill: true,
    charge: { keep: 0.4, lastPhases: 1, ascendedLastPhases: 2 }, // auditoría 4.0: en la fase final hay que golpearle con el pájaro (ver BossBase)
    guardsFleeOnDefeat: true,
    maxHitRatio: 0.08, // auditoría 4.0: una sola bomba ya no decide el combate (antes 0,1 / 0,18)
    maxTurnRatio: 0.12,
    impactScale: 0.35,
    attackEvery: 1, // ataca (avisando) al final de cada turno; aturdido se salta uno
    counterOnWrong: 'boulderCall',
    introMs: 2500,
    maxRocks: 3,
    refills: 4,
    refillBirds: ['red', 'black'],
    armor: [
      { id: LOW, label: 'Puño de titán', hp: 85, mathBlock: true, mathDamage: 0.5, explosionMult: 1.5, drawArc: false },
      { id: HIGH, label: 'Puño de titán', hp: 85, mathBlock: true, mathDamage: 0.5, explosionMult: 1.5, drawArc: false },
      { id: GEM, label: 'Cristal de la frente', hp: 55, explosionMult: 0.55, drawArc: false },
      { id: RUNES, label: 'Runas del pecho', hp: 110, explosionMult: 0.7, drawArc: false }, // auditoría 4.0: una explosión ya no rompe cristal y runas a la vez,
    ],
    phases: [
      { name: 'Puños de titán', until: 'event' },
      { name: 'Al descubierto', until: 0.4, banner: '¡Sin puños! ¡El titán queda al descubierto!' },
      { name: 'Furia de las runas', banner: '¡Furia de las runas!' },
    ],
    reward: { type: 'cosmetic', id: 'ex4_titancrown' },
  };

  static attacks = {
    // PUÑETAZO: un puño vuela hasta una estructura y la aplasta. Después se queda atascado un turno.
    fistSlam: {
      extraMs: 900,
      target(boss) {
        return boss.targetFor('fistSlam', () => {
          const fist = boss.readyFist();
          if (!fist) return null;
          const p = boss.slamSpot();
          return { ...p, radius: 115, color: 0xff7043, fist };
        });
      },
      run(boss, t) {
        boss.slam(t.fist, t);
      },
    },
    // DOBLE PUÑETAZO (solo ascendido): los dos puños, uno detrás de otro, a dos sitios
    twinSlam: {
      extraMs: 1500,
      target(boss) {
        return boss.targetFor('twinSlam', () => {
          if (boss.variant !== 'ascended' || boss.readyFists().length < 2) return null;
          const a = boss.slamSpot();
          const b = boss.slamSpot(a.x);
          return { ...a, radius: 115, color: 0xff7043, second: b };
        });
      },
      run(boss, t) {
        const [f1, f2] = boss.readyFists();
        boss.slam(f1, t);
        boss.scene.api.warnRing(t.second.x, t.second.y, 115, { ms: 600, color: 0xff7043, onDone: () => !boss.dead && f2 && boss.slam(f2, t.second) });
      },
    },
    // INVOCA UNA ROCA: cae del techo delante de él (necesita el cristal de la frente)
    boulderCall: {
      extraMs: 900,
      target(boss) {
        return boss.targetFor('boulderCall', () => {
          if (!boss.has(GEM) || boss.rocksAlive() >= boss.cfg.maxRocks) return null;
          const x = boss.rockSpot();
          return x == null ? null : { x, y: GROUND_Y - 30, radius: 62, color: 0xffa726 };
        });
      },
      run(boss, t) {
        boss.callRock(t.x);
      },
    },
    // REGENERA UN PUÑO con la magia del cristal (máx. cfg.maxRegrow)
    regrow: {
      target(boss) {
        return boss.targetFor('regrow', () => {
          if (!boss.has(GEM) || boss.inMercy() || boss.regrows >= boss.maxRegrow()) return null;
          const id = FISTS.find((f) => !boss.has(f));
          return id ? { x: boss.x, y: boss.y - boss.radius * 1.6, radius: 70, color: 0x64ffda, id } : null;
        });
      },
      run(boss, t) {
        boss.regrowFist(t.id, 0.5);
        Telegraph.banner(boss.scene, '¡Su cristal le devuelve un puño!', { size: 40, y: 200, ms: 1300 });
        boss.scene.api.floatText(boss.x, boss.y - boss.radius * 2.5, '¡Rompe el cristal de su frente!', { color: '#64FFDA', size: 28 });
      },
    },
    // PISOTÓN RÚNICO: onda por el suelo que hace saltar los bloques (necesita las runas del pecho)
    runeStomp: {
      extraMs: 700,
      target(boss) {
        return boss.targetFor('runeStomp', () => (boss.has(RUNES) ? { x: boss.x - 640, y: GROUND_Y - 24, arrow: true } : null));
      },
      run(boss) {
        boss.stomp();
      },
    },
    // LLUVIA DE CRISTAL (fase 4 ascendida): tres esquirlas caen donde marcan los anillos
    crystalRain: {
      extraMs: 1300,
      target(boss) {
        return boss.targetFor('crystalRain', () => {
          if (boss.variant !== 'ascended' || boss.phase < 3) return null;
          const xs = boss.rainSpots();
          return xs.length ? { x: xs[0], y: GROUND_Y - 30, radius: 50, color: 0x64ffda, xs } : null;
        });
      },
      run(boss, t) {
        t.xs.forEach((x, i) => {
          const fall = () => !boss.dead && boss.dropShard(x);
          if (i === 0) fall();
          else boss.scene.api.warnRing(x, GROUND_Y - 30, 50, { ms: 350 + i * 300, color: 0x64ffda, onDone: fall });
        });
      },
    },
  };

  // ------------------------------------------------------------------ montaje
  init() {
    const s = this.scene;
    // la vida pasa por hpFloor() (las fases no se saltan); un valor propio de la instancia, se va con ella
    let hp = this.hp;
    Object.defineProperty(this, 'hp', {
      configurable: true,
      enumerable: true,
      get: () => hp,
      set: (v) => {
        hp = Math.max(v, this.hpFloor());
      },
    });
    this.phaseTurn = -1;
    this.homeX = this.body.position.x;
    this.rocks = [];
    this.regrows = 0;
    this.stunTurns = 0;
    this.cache = { turn: -1 };
    this.coverSaid = 0;
    if (this.variant === 'ascended') {
      this.phases = [
        this.phases[0],
        this.phases[1],
        { ...this.phases[2], until: 0.2 },
        { name: 'Corazón de cristal', banner: '¡Corazón de cristal! ¡Sus puños renacen!' },
      ];
      if (this.hud && this.hud.phaseText) this.hud.phaseText.x -= 30; // una chapa de fase más
    }
    // el nombre es largo: letra algo menor para que no pise el nombre de la fase («Furia de las runas»)
    if (this.hud && this.hud.name && this.hud.phaseText) {
      this.hud.name.setFontSize(21);
      this.hud.phaseText.setFontSize(19);
    }
    // puños: piezas independientes con cuerpo propio (solo chocan con los pájaros)
    this.fists = {};
    const mk = (id, rx, ry, size, flip) => {
      const l = this.addLayer('bp_fist', { part: id, depth: 1.4 });
      if (flip) l.sprite.setFlipX(true);
      const body = s.matter.add.circle(this.x + rx, this.y + ry, size * 0.42, { isStatic: true, label: 'kronos_fist', restitution: 0.25, friction: 0.4, collisionFilter: { category: DOME_CAT, mask: BIRD_BIT, group: 0 } }, 20);
      const st = { id, layer: l, rx, ry, ox: 0, oy: 0, rot: flip ? 0.18 : -0.12, size, mode: 'rest', x: this.x + rx, y: this.y + ry, body, stuckTurn: -1, crystal: false };
      // entidad «pieza»: Destruction le aplica el daño del choque y este llega a la parte del jefe
      body.mbEntity = {
        kind: 'bossPart',
        dead: false,
        get x() {
          return st.x;
        },
        get y() {
          return st.y;
        },
        radius: size * 0.42,
        takeDamage: (amount, source, point) => {
          this.hitFist(st, amount, source, point);
          return false;
        },
      };
      l.fist = st;
      this.fists[id] = st;
      return st;
    };
    mk(LOW, -178, 18, 104, false);
    mk(HIGH, -118, -196, 96, true);
    s.api.birds().forEach(markBird);
    // cristal de la frente y runas del pecho (brillos sobre el arte)
    this.gem = this.addLayer('fx_w9_gem', { part: GEM, u: 0.632, v: 0.075, scale: 0.15, depth: 1.2, anim: 'pulse' });
    this.runeGlows = [
      this.addLayer('fx_flash', { part: RUNES, u: 0.46, v: 0.42, scale: 0.3, depth: 1.1, anim: 'pulse', alpha: 0.55 }),
      this.addLayer('fx_flash', { u: 0.69, v: 0.43, scale: 0.26, depth: 1.1, anim: 'pulse', alpha: 0.5 }),
      this.addLayer('fx_flash', { u: 0.575, v: 0.685, scale: 0.16, depth: 1.1, anim: 'pulse', alpha: 0.5 }),
    ];
    for (const l of this.runeGlows) l.sprite.setBlendMode('ADD').setTint(0x40ffd9);
    PlaceholderFactory.ensure(s, 'bp_boulder');
    PlaceholderFactory.ensure(s, 'fx_w9_shadow');
  }

  // ------------------------------------------------------------------ consultas
  has(id) {
    const p = this.partById(id);
    return !!p && !p.broken;
  }

  fistsLeft() {
    return FISTS.filter((id) => this.has(id)).length;
  }

  readyFists() {
    return FISTS.filter((id) => this.has(id) && this.fists[id].mode === 'rest').map((id) => this.fists[id]);
  }

  readyFist() {
    return this.readyFists()[0] || null;
  }

  maxRegrow() {
    return this.cfg.maxRegrow ?? (this.variant === 'ascended' ? 2 : 1);
  }

  rocksAlive() {
    this.rocks = this.rocks.filter((b) => b && !b.dead);
    return this.rocks.length;
  }

  /** Objetivo de un ataque, calculado UNA vez por turno (nextScheduledAttack y attack() lo piden dos veces) */
  targetFor(id, fn) {
    if (this.cache.turn !== this.turns) this.cache = { turn: this.turns };
    if (!(id in this.cache)) this.cache[id] = fn();
    return this.cache[id];
  }

  /** Dónde cae el puñetazo: la estructura más alta que tenga delante (o el suelo si no queda ninguna) */
  slamSpot(avoidX = null) {
    const api = this.scene.api;
    const list = api
      .blocks()
      .filter((b) => !b.body.isStatic && !b.invulnerable && b.x > 1150 && b.x < this.x - this.radius - 70 && b.tag !== 'w9_boom' && (avoidX == null || Math.abs(b.x - avoidX) > 170))
      .sort((a, b) => a.y - b.y);
    if (list.length) {
      const top = list[0];
      // centro del montón al que pertenece (bloques a menos de 90 px en horizontal)
      const group = list.filter((b) => Math.abs(b.x - top.x) < 90);
      const cx = group.reduce((s, b) => s + b.x, 0) / group.length;
      const cy = group.reduce((s, b) => s + b.y, 0) / group.length;
      return { x: cx, y: Math.min(cy, GROUND_Y - 50) };
    }
    let x = this.x - 330;
    if (avoidX != null && Math.abs(x - avoidX) < 170) x = avoidX - 200;
    return { x: Math.max(1200, x), y: GROUND_Y - 46 };
  }

  rockSpot() {
    const s = this.scene;
    const lo = Math.max(1200, this.x - 620);
    const hi = this.x - this.radius - 110;
    for (let k = 0; k < 10; k++) {
      const x = Phaser.Math.Between(lo, hi);
      if (s.terrain && s.terrain.holeAt(x)) continue;
      if (this.rocks.some((b) => !b.dead && Math.abs(b.x - x) < 90)) continue;
      return x;
    }
    return null;
  }

  rainSpots() {
    const lo = Math.max(1200, this.x - 640);
    const hi = this.x - this.radius - 90;
    const w = (hi - lo) / 3;
    return [0, 1, 2].map((i) => Math.round(lo + w * (i + 0.2 + Math.random() * 0.6)));
  }

  // ------------------------------------------------------------------ daño por partes
  /** Golpe de un pájaro (o de algo) contra el cuerpo de un puño */
  hitFist(st, amount, source, point) {
    const part = this.partById(st.id);
    if (!part || part.broken || this.dead || this.defeating || amount < 2) return;
    if (this.scene.destruction && this.scene.destruction.inGrace()) return;
    const stuck = st.mode === 'stuck';
    if (stuck) this.scene.api.floatText(st.x, st.y - 70, '¡Puño atascado: daño doble!', { color: '#FFE082', size: 28 });
    if (source && source.type === 'bird') this.damagePart(part, amount, { ...source, stuck }, point);
    else this.damagePart(part, amount * (stuck ? 2 : 1), source, point);
  }

  takeDamage(amount, source = null, point = null) {
    if (this.dead || this.defeating) return false;
    if (this.isInvulnerable || this.shieldUp()) return super.takeDamage(amount, source, point);
    let amt = amount;
    if (source && source.type === 'impact') {
      if (!source.entity || (source.entity.kind === 'block' && source.entity.body && source.entity.body.isStatic)) return false;
      amt *= this.cfg.impactScale;
    }
    const api = this.scene.api;
    const covered = this.readyFists().length >= 2; // un puño lanzado o atascado ya no le cubre
    // EXPLOSIÓN: alcanza a todas las partes a la vez
    if (source && source.type === 'explosion') {
      for (const part of this.parts) {
        if (part.broken) continue;
        if (part.id === RUNES && covered) continue;
        this.damagePart(part, amt * part.explosionMult, source);
      }
      return this.bodyDamage(amount * (covered ? 0.3 : this.has(RUNES) ? 0.5 : 1), source, point);
    }
    // por ARRIBA (cabeza): el cristal de la frente
    const top = point && point.y < this.y - this.radius * 0.55;
    if (top && this.has(GEM)) {
      if (amt > 3) api.floatText(this.x + 30, this.y - this.radius * 2, '¡En el cristal!', { color: '#64FFDA', size: 28 });
      this.damagePart(this.partById(GEM), amt, source, point);
      return false;
    }
    if (covered && amt > 4) {
      const now = api.time;
      if (now > this.coverSaid) {
        this.coverSaid = now + 2200;
        api.floatText(this.x - 40, this.y - this.radius * 1.5, '¡Se cubre con los puños!', { color: '#CFD8DC', size: 28 });
      }
    }
    // PECHO: mientras sigan encendidas, las runas reciben el golpe
    if (this.has(RUNES) && !top) {
      this.damagePart(this.partById(RUNES), amt * (covered ? 0.3 : 1), source, point);
      return false;
    }
    let mult = covered ? 0.3 : 1;
    if (top && !this.has(GEM)) {
      mult *= 2;
      if (amt > 3) api.floatText(this.x + 30, this.y - this.radius * 2, '¡Punto débil!', { color: '#FFE082', size: 30 });
    }
    return this.bodyDamage(amount * mult, source, point);
  }

  /** Daño al cuerpo con las reglas de BossBase (topes por golpe y por turno) sin pasar por las placas */
  bodyDamage(amount, source, point) {
    const parts = this.parts;
    this.parts = [];
    try {
      return super.takeDamage(amount, source, null);
    } finally {
      this.parts = parts;
      if (!this.dead) this.checkEventPhase();
    }
  }

  damagePart(part, amount, source = null, point = null) {
    // un solo pájaro nunca rompe una parte entera de un golpe (60 %): dos pájaros, o un pájaro y un acierto.
    // Estalactitas, explosiones, aciertos y el puño atascado (×2) no tienen ese tope.
    if (source && source.type === 'bird' && !part.broken) amount = Math.min(amount, part.maxHp * 0.6) * (source.stuck ? 2 : 1);
    // Auditoría 4.0: en un mismo turno solo puede romperse UNA de sus dos debilidades (cristal o runas). Antes una
    // bomba se llevaba las dos de golpe y el titán perdía media vida al turno siguiente; ahora la segunda se queda
    // agrietada (1 de vida) y cae con el siguiente golpe.
    const weak = part.id === GEM || part.id === RUNES;
    if (weak && !part.broken && this.weakBrokenTurn === this.turns) amount = Math.min(amount, part.hp - 1);
    const broke = super.damagePart(part, amount, source, point);
    if (broke && weak) this.weakBrokenTurn = this.turns;
    if (!broke && amount > 3) sfx('stone', { intensity: 0.5, minGap: 0.1 });
    return broke;
  }

  onPartBroken(part) {
    const s = this.scene;
    sfx('w9_part');
    s.api.shake(260, 0.01);
    const st = this.fists[part.id];
    if (st) {
      st.body.collisionFilter.mask = 0;
      st.mode = 'gone';
      s.tweens.killTweensOf(st);
      for (let i = 0; i < 5; i++) this.chunk(st.x + Phaser.Math.Between(-30, 30), st.y + Phaser.Math.Between(-30, 30));
      if (!this.fistsLeft()) {
        s.api.floatText(this.x, this.y - this.radius * 2.4, '¡Sin puños ya no puede aplastar!', { color: '#FFFFFF', size: 30 });
        if (this.phase === 0) this.advancePhase();
      } else s.api.floatText(this.x, this.y - this.radius * 2.4, '¡Le queda un puño!', { color: '#FFFFFF', size: 30 });
    } else if (part.id === GEM) {
      Telegraph.banner(s, '¡Cristal roto! Ya no invoca rocas', { size: 42, y: 200, ms: 1400, color: '#64FFDA' });
      this.stunTurns = 1;
      this.stun(2000);
      // el cristal del dibujo queda apagado
      this.gemOff = this.addLayer('fx_w9_gem', { u: 0.632, v: 0.075, scale: 0.13, depth: 1.2 });
      this.gemOff.sprite.setTint(0x2b2f36);
    } else if (part.id === RUNES) {
      Telegraph.banner(s, '¡Runas apagadas! Los aciertos pegan más fuerte', { size: 40, y: 200, ms: 1500, color: '#64FFDA' });
      this.mathDamageMult = 1.25;
      for (const l of this.runeGlows) this.hideLayer(l);
      this.cfg.shield = null;
      this.breakShield();
      this.sprite.setTint(0xcfc8c0);
    }
  }

  /** Un cristal explosivo que estalla cerca de un puño lo agrieta (la explosión no llega al cuerpo del titán) */
  onBlockBroken(block) {
    if (!block || block.tag !== 'w9_boom' || this.dead || this.defeating) return;
    for (const id of FISTS) {
      const st = this.fists[id];
      const part = this.partById(id);
      if (!part || part.broken) continue;
      const d = Math.hypot(st.x - block.x, st.y - block.y);
      if (d > 230) continue;
      this.scene.api.floatText(st.x, st.y - 70, '¡La explosión agrieta el puño!', { color: '#FFB74D', size: 28 });
      this.damagePart(part, 62 * (1 - d / 300) * (st.mode === 'stuck' ? 2 : 1), { type: 'explosion', by: 'crystal' });
    }
  }

  /**
   * SUELO DE VIDA: las fases no se saltan. Con un turno muy bueno (pájaro + acierto) la vida podía cruzar dos umbrales
   * a la vez, o acabar con él sin llegar a la última fase. Mientras no esté en su última fase, la vida no baja del
   * umbral de la fase SIGUIENTE; y la fase que acaba de empezar aguanta ese turno y el siguiente.
   */
  hpFloor() {
    if (this.dead || this.defeating || !this.phases) return -Infinity;
    const last = this.phases.length - 1;
    const ph = this.phases[this.phase] || {};
    const age = this.phase > 0 ? this.turns - this.phaseTurn : 99; // turnos desde que empezó la fase
    if (this.phase >= last) return age === 0 ? 1 : -Infinity;
    // una fase intermedia dura, como poco, el turno en que empieza y el siguiente entero
    if (age <= 1 && typeof ph.until === 'number') return ph.until * this.maxHp + 1;
    const next = this.phases[this.phase + 1] || {};
    if (typeof next.until === 'number') return next.until * this.maxHp + 1;
    // la siguiente es la última: llega a ella con al menos la mitad de lo que marca el umbral
    return typeof ph.until === 'number' ? ph.until * this.maxHp * 0.5 : 1;
  }

  checkEventPhase() {
    // respaldo: si de algún modo baja mucha vida con los puños puestos, la fase 1 termina igual
    if (this.phase === 0 && this.hp / this.maxHp <= 0.62) this.advancePhase();
  }

  mathStrike() {
    const r = super.mathStrike();
    if (!this.dead) this.checkEventPhase();
    return r;
  }

  /**
   * Racha de 3 aciertos (3, 6, 9…): caen el escudo de runas y los PUÑOS que le queden. El cristal y las runas no son
   * defensas sino debilidades: hay que trabajarlas (o esperar a la tregua de los refuerzos).
   */
  onAnswer({ correct, streak }) {
    if (this.dead) return;
    if (!correct) {
      if (this.cfg.counterOnWrong) this.pendingCounter = true; // se hará al terminar el turno (no punitivo)
      return;
    }
    this.correctAnswers++;
    const k = this.cfg.streakToBreak;
    if (streak > 0 && streak % k === 0 && (this.shieldUp() || this.fistsLeft())) {
      this.breakShield('streak');
      for (const id of FISTS) {
        const p = this.partById(id);
        if (p && !p.broken) this.breakPart(p);
      }
      this.onStreakBreak(streak);
    }
    this.checkPhase();
  }

  onStreakBreak() {
    Telegraph.banner(this.scene, '¡Racha de 3! ¡Sus puños se hacen pedazos!', { size: 44, y: 200, ms: 1400, color: '#FFE082' });
  }

  // ------------------------------------------------------------------ fases
  onPhase(i) {
    const s = this.scene;
    this.phaseTurn = this.turns;
    sfx('w9_roar');
    if (i === 2) {
      // FURIA: las runas arden en rojo y levantan un escudo (si siguen encendidas)
      for (const l of this.runeGlows) if (!l.hidden) l.sprite.setTint(0xff5a3c);
      if (this.has(RUNES)) {
        this.cfg.shield = { hp: 1, breakBy: ['explosion', 'math', 'streak'], regen: true };
        this.raiseShield(true);
        s.time.delayedCall(1400, () => !this.dead && s.sys.isActive() && Telegraph.banner(s, '¡Escudo de runas! Un acierto lo rompe', { size: 38, y: 310, ms: 1500, color: '#90CAF9', stroke: '#0D47A1' }));
      }
    }
    if (i === 3) {
      // ASCENDIDO: corazón de cristal → renacen los dos puños (de cristal)
      this.setInvulnerable(1500);
      FISTS.forEach((id, k) => s.time.delayedCall(350 + k * 350, () => !this.dead && s.sys.isActive() && this.regrowFist(id, 0.7, true)));
    }
  }

  getQuestionConstraints() {
    const base = super.getQuestionConstraints();
    // ascendido, fase final: factor oculto (7 × ? = 56)
    if (!this.dead && this.variant === 'ascended' && this.phase >= 3) return { ...(base || {}), hidden: true };
    return base;
  }

  // ------------------------------------------------------------------ turnos y ataques
  nextScheduledAttack() {
    const list = [];
    const asc = this.variant === 'ascended';
    if (asc && this.phase >= 3) list.push('crystalRain');
    if (asc && this.phase >= 1) list.push('twinSlam');
    list.push('fistSlam');
    if (this.phase >= 1) list.push('regrow');
    list.push('boulderCall');
    if (this.phase >= 2) list.unshift('runeStomp');
    else if (this.phase === 1) list.push('runeStomp');
    // el primero de la rueda que hoy tenga objetivo
    for (let k = 0; k < list.length; k++) {
      const id = list[(this.attackIdx + k) % list.length];
      const def = this.attackDefs[id];
      if (def && def.target(this)) {
        this.attackIdx += k + 1;
        return id;
      }
    }
    this.attackIdx++;
    return 'quake'; // sin partes: solo le queda dar un pisotón de rabia (no hace nada)
  }

  chooseCounter() {
    if (this.cfg.shield && !this.shieldUp() && this.has(RUNES) && this.phase >= 2) return 'shield';
    return this.has(GEM) && this.rocksAlive() < this.cfg.maxRocks ? 'boulderCall' : 'quake';
  }

  onLaunch(bird) {
    super.onLaunch(bird);
    this.scene.api.birds().forEach(markBird);
    if (bird) markBird(bird);
  }

  onBirdSpawn() {
    // por si un clon nace ya en vuelo
    this.scene.api.birds().forEach(markBird);
  }

  onTurnResolved() {
    if (this.dead || this.defeating) return null;
    // los puños atascados vuelven a su sitio
    for (const id of FISTS) {
      const st = this.fists[id];
      if (st.mode === 'stuck' && st.stuckTurn < this.turns) this.recallFist(st);
    }
    if (this.stunTurns > 0) {
      this.stunTurns--;
      this.turns++;
      this.pendingCounter = false;
      return null;
    }
    return super.onTurnResolved();
  }

  onAttackStart(id) {
    if (id === 'fistSlam' || id === 'twinSlam') {
      const st = this.readyFist();
      if (st) this.scene.tweens.add({ targets: st, oy: st.oy - 70, rot: st.rot - 0.5, duration: 420, ease: 'Back.easeOut' });
      sfx('w9_fist');
    } else if (id === 'boulderCall' || id === 'regrow' || id === 'crystalRain') {
      if (this.gem && !this.gem.hidden) this.scene.tweens.add({ targets: this.gem, pop: 2.2, duration: 260, yoyo: true, repeat: 1 });
      sfx('w9_rune');
    } else if (id === 'runeStomp') {
      this.scene.tweens.add({ targets: this, animOffsetY: -46, duration: 420, yoyo: true, ease: 'Quad.easeOut' });
      for (const l of this.runeGlows) if (!l.hidden) this.scene.tweens.add({ targets: l, pop: 1.8, duration: 300, yoyo: true });
    }
  }

  /** PUÑETAZO: el puño vuela al objetivo, aplasta los bloques del radio y se queda atascado un turno */
  slam(st, t) {
    const s = this.scene;
    if (!st || st.mode !== 'rest' || !this.has(st.id) || this.dead) return;
    st.mode = 'fly';
    const restX = this.x + st.rx;
    const restY = this.y + st.ry;
    s.tweens.killTweensOf(st);
    sfx('w9_fist');
    s.tweens.add({
      targets: st,
      ox: t.x - restX,
      oy: t.y - restY,
      rot: Math.PI,
      duration: 360,
      ease: 'Quad.easeIn',
      onComplete: () => {
        if (!s.sys.isActive() || this.dead || !this.has(st.id)) return;
        st.mode = 'stuck';
        st.stuckTurn = this.turns;
        sfx('w9_slam');
        s.api.shake(320, 0.016);
        s.api.burst('dust', t.x, t.y + 30, 18, 0x9e8f80);
        s.api.burst('shard_stone', t.x, t.y, 10);
        const R = t.radius || 115;
        for (const b of s.api.blocksInRadius(t.x, t.y, R)) {
          // los cristales explosivos no los revienta él (se volaría su propio puño): quedan junto al puño atascado
          // para que el jugador los aproveche
          if (b.invulnerable || b.body.isStatic || b.tag === 'w9_boom') continue;
          const d = Math.hypot(b.x - t.x, b.y - t.y);
          s.api.damage(b, 170 * (1 - (d / R) * 0.5), SRC);
          if (!b.dead) M().Body.setVelocity(b.body, { x: (b.x - t.x) * 0.04, y: -4 });
        }
        // las mecánicas del mundo también lo notan: losas agrietadas y estalactitas cercanas
        for (const m of mechs(s, 'w9Slabs')) {
          const sl = m.nearest(t.x);
          if (sl && Math.abs(sl.block.x - t.x) < sl.block.w / 2 + 40) m.collapse(sl);
        }
        for (const m of mechs(s, 'w9Stalactites')) m.releaseNear(t.x, 150);
        Telegraph.banner(s, '¡Puñetazo de titán!', { size: 42, y: 200, ms: 900 });
        s.time.delayedCall(950, () => !this.dead && s.sys.isActive() && st.mode === 'stuck' && s.api.floatText(st.x, st.y - 80, '¡Se le ha atascado el puño!', { color: '#FFE082', size: 28 }));
      },
    });
  }

  recallFist(st) {
    if (!this.has(st.id)) return;
    st.mode = 'fly';
    this.scene.tweens.add({ targets: st, ox: 0, oy: 0, rot: st.id === HIGH ? 0.18 : -0.12, duration: 520, ease: 'Sine.easeInOut', onComplete: () => this.has(st.id) && (st.mode = 'rest') });
  }

  regrowFist(id, ratio = 0.5, crystal = false) {
    const st = this.fists[id];
    if (!st || this.has(id) || this.dead) return false;
    if (!crystal) this.regrows++;
    this.restorePart(id, ratio);
    st.mode = 'rest';
    st.ox = st.oy = 0;
    st.rot = id === HIGH ? 0.18 : -0.12;
    st.crystal = crystal;
    st.body.collisionFilter.mask = BIRD_BIT;
    if (st.layer.sprite.scene) {
      if (crystal) st.layer.sprite.setTint(0x8ffff0);
      else st.layer.sprite.clearTint();
    }
    sfx('w9_regrow');
    this.scene.api.burst('spark', st.x, st.y, 16, 0x64ffda);
    return true;
  }

  /** INVOCA UNA ROCA: sombra de aviso y roca que cae y se queda delante de él */
  callRock(x) {
    const s = this.scene;
    sfx('w9_boulder');
    Telegraph.banner(s, '¡Invoca una roca!', { size: 40, y: 200, ms: 900 });
    s.api.spawnBlock(
      { m: 'stone', x, y: -80, w: 76, h: 76, hp: 140, texture: 'bp_boulder', tag: 'kronosRock', angle: Phaser.Math.Between(-20, 20) },
      {
        anim: false,
        onCreated: (b) => {
          M().Body.setVelocity(b.body, { x: 0, y: 9 });
          this.rocks.push(b);
          b.onDamage = rockGuard(s); // aguanta su propia caída
        },
      },
    );
    s.time.delayedCall(520, () => {
      if (!s.sys.isActive()) return;
      s.api.shake(240, 0.012);
      s.api.burst('dust', x, GROUND_Y - 10, 14, 0x8d6e63);
    });
  }

  /** Esquirla de cristal que cae (fase 4 ascendida) */
  dropShard(x) {
    const s = this.scene;
    sfx('w9_stal_fall', { minGap: 0.05 });
    s.api.spawnBlock({ m: 'glass', x, y: -70, w: 50, h: 96, hp: 60, texture: 'obj_stalactite', tag: 'kronosShard' }, { anim: false, onCreated: (b) => M().Body.setVelocity(b.body, { x: 0, y: 10 }) });
  }

  /** PISOTÓN RÚNICO: onda que recorre el suelo hacia el tirachinas y hace saltar los bloques */
  stomp() {
    const s = this.scene;
    sfx('w9_stomp');
    s.api.shake(420, 0.016);
    Telegraph.banner(s, '¡Pisotón rúnico!', { size: 42, y: 200, ms: 900 });
    const x0 = this.x - this.radius;
    const reach = 640;
    const done = new Set();
    const o = { t: 0 };
    s.tweens.add({
      targets: o,
      t: 1,
      duration: 620,
      onUpdate: () => {
        if (!s.sys.isActive()) return;
        const wx = x0 - reach * o.t;
        s.api.burst('dust', wx, GROUND_Y - 8, 3, 0x40ffd9);
        for (const b of s.api.blocks()) {
          if (done.has(b) || b.body.isStatic || b.invulnerable || b.x > x0 || b.x < wx || b.y < GROUND_Y - 300) continue;
          done.add(b);
          M().Sleeping.set(b.body, false);
          M().Body.setVelocity(b.body, { x: -1.5 - Math.random() * 1.5, y: -6 - Math.random() * 3 });
          M().Body.setAngularVelocity(b.body, (Math.random() - 0.5) * 0.12);
          s.api.damage(b, 22, SRC);
        }
      },
    });
  }

  // ------------------------------------------------------------------ dibujo
  update(time, dt) {
    // Un titán de piedra no se deja empujar: ni las explosiones en cadena ni los pájaros lo mueven de su sitio.
    // (Sin esto, dos cristales seguidos lo arrastraban fuera del mundo y el nivel se «ganaba» solo.)
    const b = this.body;
    if (!this.dead && b && this.homeX != null && (Math.abs(b.position.x - this.homeX) > 0.5 || Math.abs(b.velocity.x) > 0.01)) {
      M().Body.setPosition(b, { x: this.homeX, y: b.position.y });
      M().Body.setVelocity(b, { x: 0, y: b.velocity.y });
    }
    super.update(time, dt);
  }

  placeLayer(l, time, dt) {
    const st = l.fist;
    if (!st) return super.placeLayer(l, time, dt);
    const sp = l.sprite;
    if (!sp || !sp.scene) return;
    const bob = st.mode === 'rest' ? Math.sin(time * 0.003 + l.phase) * 7 : 0;
    let x = this.x + st.rx + st.ox;
    const y = this.y + st.ry + st.oy + bob;
    if (l.shake > 0) {
      l.shake = Math.max(0, l.shake - dt / 300);
      x += Math.sin(time * 0.09) * 5 * l.shake;
    }
    st.x = x;
    st.y = y;
    sp.setPosition(x, y);
    sp.rotation = st.rot;
    sp.setScale((st.size / (sp.width || 128)) * l.pop);
    if (st.body && st.mode !== 'gone') M().Body.setPosition(st.body, { x, y });
  }

  statusText() {
    const n = this.fistsLeft();
    if (this.shieldUp()) return { text: 'Escudo de runas: ¡acierta para romperlo!', color: '#90CAF9' };
    if (n) return { text: `Puños: ${n} · ${this.has(GEM) ? 'Cristal entero' : 'Cristal roto'}`, color: '#FFE082' };
    const bits = [];
    bits.push(this.has(GEM) ? 'Cristal entero' : 'Cristal roto');
    bits.push(this.has(RUNES) ? 'Runas encendidas' : 'Runas apagadas');
    return { text: bits.join(' · '), color: '#64FFDA' };
  }

  questionSubtitle() {
    if (this.shieldUp()) return '¡Acierta para romper su escudo de runas!';
    if (this.fistsLeft()) return '¡Acierta para agrietar un puño de titán!';
    return '¡Acierta para golpear al titán!';
  }

  /** Estado para pruebas (__MB.kronos()) */
  debugState() {
    return {
      phase: this.phase,
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      variant: this.variant,
      parts: Object.fromEntries(this.parts.map((p) => [p.id, p.broken ? 0 : Math.round(p.hp)])),
      fists: Object.fromEntries(FISTS.map((id) => [id, { mode: this.fists[id].mode, x: Math.round(this.fists[id].x), y: Math.round(this.fists[id].y) }])),
      rocks: this.rocksAlive(),
      regrows: this.regrows,
      shield: this.shieldUp(),
      turns: this.turns,
      mathMult: this.mathDamageMult,
    };
  }

  // ------------------------------------------------------------------ intro y derrota
  onIntro() {
    const s = this.scene;
    sfx('w9_roar');
    // los puños caen del techo y golpean el suelo; el cristal y las runas se encienden
    FISTS.forEach((id, i) => {
      const st = this.fists[id];
      st.oy = -520;
      s.tweens.add({
        targets: st,
        oy: 0,
        duration: 520,
        delay: 150 + i * 380,
        ease: 'Bounce.easeOut',
        onStart: () => sfx('w9_fist'),
        onComplete: () => {
          sfx('w9_slam', { intensity: 0.6 });
          if (s.sys.isActive()) s.cameras.main.shake(180, 0.008);
        },
      });
    });
    for (const l of [this.gem, ...this.runeGlows]) {
      const a = l.alpha;
      l.alpha = 0;
      l.sprite.setAlpha(0);
      s.tweens.add({ targets: l, alpha: a, duration: 500, delay: 1100, onUpdate: () => l.sprite.scene && l.sprite.setAlpha(l.alpha) });
    }
  }

  skipIntro() {
    super.skipIntro();
    for (const id of FISTS) {
      const st = this.fists[id];
      this.scene.tweens.killTweensOf(st);
      if (st.mode === 'rest') st.ox = st.oy = 0;
    }
    for (const l of [this.gem, ...this.runeGlows]) {
      this.scene.tweens.killTweensOf(l);
      if (!l.hidden && l.sprite.scene) l.sprite.setAlpha(l.alpha || 0.55);
    }
  }

  chunk(x, y) {
    const s = this.scene;
    const c = s.add.image(x, y, 'bp_boulder').setDepth(DEPTHS.fx);
    c.setScale(Phaser.Math.FloatBetween(0.05, 0.11));
    const vx = Phaser.Math.Between(-260, 260);
    const vy = -Phaser.Math.Between(250, 520);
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

  // derrota: el titán se agrieta, se desmorona en rocas y su cristal sale volando
  onDefeated() {
    const s = this.scene;
    const x = this.x;
    const y = this.y;
    sfx('w9_roar');
    this.removeFistBodies();
    for (let i = 0; i < 22; i++) s.time.delayedCall(i * 55, () => s.sys.isActive() && this.chunk(x + Phaser.Math.Between(-90, 90), y + Phaser.Math.Between(-150, 60)));
    s.time.delayedCall(1350, () => {
      if (!s.sys.isActive()) return;
      sfx('w9_collapse');
      s.api.burst('dust', x, y + 60, 30, 0x9e8f80);
      s.api.burst('spark', x, y - 100, 20, 0x64ffda);
      const gem = s.add.image(x + 36, y - 150, 'fx_w9_gem').setDepth(DEPTHS.fx + 1).setScale(0.9);
      s.tweens.add({ targets: gem, y: y - 330, angle: 360, duration: 700, ease: 'Quad.easeOut' });
      s.tweens.add({ targets: gem, alpha: 0, scale: 1.8, delay: 700, duration: 500, onComplete: () => gem.destroy() });
      s.api.floatText(x, y - 200, '¡El titán se desmorona!', { color: '#64FFDA', size: 32 });
    });
  }

  removeFistBodies() {
    for (const id of FISTS) {
      const st = this.fists && this.fists[id];
      if (!st || !st.body) continue;
      st.body.mbEntity.dead = true;
      try {
        this.scene.matter.world.remove(st.body);
      } catch (e) {
        /* ya eliminado */
      }
      st.body = null;
      this.scene.tweens.killTweensOf(st);
    }
  }

  destroy() {
    this.removeFistBodies();
    if (this.scene && this.scene.tweens) this.scene.tweens.killTweensOf(this);
    super.destroy();
  }
}

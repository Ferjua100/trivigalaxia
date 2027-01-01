// ROBOT DESTRUCTOR — jefe 'robot' (nivel 6-10). Dueño: agente bosses-b.
//
// Cómo se le gana (estrategia para 8-9 años, nunca castiga):
//  - Cambia de ARMA en cada fase (y de estrategia):
//      Fase 1 "Modo láser":   un rayo láser (aviso con flecha) barre y CORTA bloques del escenario.
//      Fase 2 "Modo misiles": misiles que caen sobre el escenario (aviso con anillos) y ESCUDO de energía.
//      Fase 3 "Modo imán":    solo pregunta la TABLA DEL 8. Coloca un IMÁN en el cielo que desvía al pájaro
//                             (campo visible). ¡Si el pájaro choca contra el imán, lo rompe y el robot
//                             recibe una descarga!
//  - PUNTO DÉBIL: la ANTENA (bombilla brillante arriba). Si el pájaro pasa por ella: ¡cortocircuito!
//    (daño extra, rompe el escudo y el robot pierde su siguiente ataque).
//  - DEBILIDADES: electricidad (Chispa: daño ×2 y cortocircuito) y metal (las vigas de metal que le caen
//    encima hacen daño ×2). Los fallos solo provocan un barrido láser contra el decorado.
//  - Racha de 3 aciertos (3, 6…): escudo abajo.
//  Al vencerle: chispas, humo y "¡Sistema apagado!".
//
// Este archivo exporta también ayudas que reutilizan los otros jefes B (texPoint, artUV, directHit,
// laserSweep, sceneryTargets, dropFromSky).
import BossBase, { bossTheme } from './BossBase.js';
import AudioManager from '../../core/AudioManager.js';
import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import * as Telegraph from '../../ui/Telegraph.js';
import { DEPTHS, GROUND_Y, GAME_W } from '../../config/constants.js';

const M = () => Phaser.Physics.Matter.Matter;

// ---------------------------------------------------------------------------
// Música y efectos de sonido (registrados al cargar el módulo)
// ---------------------------------------------------------------------------
AudioManager.registerMusic(
  'bossRobot',
  bossTheme({
    root: 50,
    scale: [0, 2, 3, 5, 7, 8, 10],
    bpm: 144,
    drums: 'rock',
    bassType: 'square',
    leadType: 'square',
    prog: [0, 0, 5, 6],
    bass: [0, 0, 7, 0, 0, 7, 0, 5, 0, 0, 7, 0, 3, 5, 6, 7],
    lead: [7, 9, 10, 9, 7, null, 4, null, 7, 9, 10, 12, 11, null, 9, null, 7, 9, 10, 9, 7, null, 11, 12, 14, 12, 11, 9, 7, null, null, null],
  }),
);
AudioManager.registerMusic(
  'bossRobot2',
  bossTheme({
    root: 52,
    scale: [0, 2, 3, 5, 7, 8, 10],
    bpm: 164,
    drums: 'rock',
    bassType: 'sawtooth',
    leadType: 'square',
    prog: [0, 5, 3, 4],
    bass: [0, 7, 0, 7, 0, 7, 5, 7, 0, 7, 0, 7, 3, 5, 6, 7],
    lead: [14, 12, 11, 9, 7, 9, 11, 12, 14, null, 12, null, 11, null, 9, null, 7, 9, 11, 12, 14, 16, 14, 12, 11, 9, 7, 4, 7, null, null, null],
  }),
);
AudioManager.registerSfx('boss_laser', function (k) {
  this.tone({ freq: 1400, to: 300, dur: 0.6, type: 'sawtooth', vol: 0.07 * k });
  this.tone({ freq: 1800, to: 900, dur: 0.6, type: 'square', vol: 0.03 * k });
});
AudioManager.registerSfx('boss_missile', function (k) {
  this.noise({ dur: 0.5, vol: 0.18 * k, filter: 'bandpass', freq: 1200, to: 400, q: 0.8 });
  this.tone({ freq: 500, to: 1200, dur: 0.4, type: 'triangle', vol: 0.06 * k });
});
AudioManager.registerSfx('boss_magnet', function (k) {
  this.tone({ freq: 110, to: 160, dur: 0.7, type: 'sawtooth', vol: 0.08 * k });
  this.tone({ freq: 220, to: 330, dur: 0.7, type: 'sine', vol: 0.08 * k });
});
AudioManager.registerSfx('boss_zap', function (k) {
  this.noise({ dur: 0.25, vol: 0.25 * k, filter: 'highpass', freq: 3000 });
  this.tone({ freq: 1600, to: 200, dur: 0.25, type: 'square', vol: 0.06 * k });
});
AudioManager.registerSfx('boss_robot_boot', function (k) {
  [0, 0.12, 0.24].forEach((d, i) => this.tone({ freq: 400 + i * 200, dur: 0.1, type: 'square', vol: 0.06 * k, delay: d }));
  this.tone({ freq: 120, to: 60, dur: 0.6, type: 'sawtooth', vol: 0.08 * k, delay: 0.35 });
});

// ---------------------------------------------------------------------------
// Ayudas compartidas por los jefes B
// ---------------------------------------------------------------------------
/** Coordenadas de mundo de un punto (u, v ∈ 0..1) de la TEXTURA del jefe (sin rotación: jefes noRotate) */
export function texPoint(boss, u, v) {
  const sp = boss.sprite;
  const img = sp.texture.getSourceImage();
  const k = boss.baseScale || 1;
  let lx = (u - sp.originX) * (img.width || 256) * k;
  if (sp.flipX) lx = -lx;
  const ly = (v - sp.originY) * (img.height || 256) * k;
  return { x: boss.x + (boss.animOffsetX || 0) + lx, y: boss.y + (boss.animOffsetY || 0) + ly };
}

/** Elige las coordenadas pensadas para el arte de Higgsfield o para el dibujo de respaldo */
export function artUV(boss, art, proc) {
  return boss.bodyIsProcedural() ? proc || art : art;
}

/** Daño directo al jefe (puntos débiles propios): sin topes ni escudos. Devuelve true si muere. */
export function directHit(boss, amount, { text = null, color = '#FFE082', x = null, y = null } = {}) {
  if (boss.dead || boss.defeating) return false;
  const s = boss.scene;
  boss.hp -= amount;
  boss.sprite.setTintFill(0xffffff);
  s.time.delayedCall(90, () => boss.sprite && boss.sprite.scene && !boss.dead && boss.sprite.clearTint());
  if (text) s.api.floatText(x ?? boss.x, y ?? boss.y - boss.radius * 1.7, text, { color, size: 32 });
  if (!boss.hurt && boss.hp > 0 && boss.hp / boss.maxHp < 0.6 && boss.data.hurtTexture) {
    boss.hurt = true;
    boss.sprite.setTexture(boss.data.hurtTexture);
    boss.fitSprite();
  }
  if (boss.hp <= 0) {
    s.destruction.killEnemy(boss);
    return true;
  }
  boss.checkPhase();
  return false;
}

/**
 * Mantiene de pie a un jefe noRotate: las explosiones fijan la velocidad angular directamente (ignoran la
 * inercia infinita) y el jefe podría rodar como una pelota. Se llama ANTES de super.update().
 */
export function keepUpright(boss) {
  const b = boss.body;
  if (!b || boss.dead) return;
  if (Math.abs(b.angle) > 1e-4 || Math.abs(b.angularVelocity) > 1e-5) {
    M().Body.setAngularVelocity(b, 0);
    M().Body.setAngle(b, 0);
  }
}

/** Bloques del escenario lejos del jefe (objetivos de ataques que solo rompen decorado) */
export function sceneryTargets(boss, n = 1, { minDx = 180, minX = 1120, spread = 110, avoid = [] } = {}) {
  const s = boss.scene;
  const picks = [];
  // nunca junto a la TNT: el ataque solo rompe un poco de decorado, no derriba la fortaleza entera
  const tnt = s.api.blocks().filter((b) => !b.dead && b.material === 'tnt');
  const nearTnt = (x, y) => tnt.some((t) => Math.hypot(t.x - x, t.y - y) < 95);
  const cand = s.api
    .blocks()
    .filter((b) => !b.dead && !b.def.static && !b.invulnerable && b.material !== 'tnt' && b.x > minX && b.x < boss.x - minDx && !nearTnt(b.x, b.y))
    .sort(() => Math.random() - 0.5);
  for (const b of cand) {
    if (picks.length >= n) break;
    if ([...picks, ...avoid].some((p) => Math.hypot(p.x - b.x, p.y - b.y) < spread)) continue;
    picks.push({ x: b.x, y: b.y, block: b });
  }
  // sin bloques: puntos del suelo delante del jefe
  for (let i = 0; picks.length < n && i < 12; i++) {
    const x = Phaser.Math.Between(minX + 40, Math.max(minX + 60, boss.x - minDx - 40));
    if ([...picks, ...avoid].some((p) => Math.abs(p.x - x) < spread) || nearTnt(x, GROUND_Y - 20)) continue;
    picks.push({ x, y: GROUND_Y - 20, block: null });
  }
  return picks;
}

/**
 * Barrido láser: rayo desde `from` hasta un punto que va de p1 a p2 en `ms`. Cada bloque que cruza el rayo
 * recibe `damage` UNA vez (origen {type:'boss', id}). Los enemigos y el jugador nunca reciben daño.
 */
export function laserSweep(boss, from, p1, p2, { ms = 650, damage = 90, tex = 'fx_robot_laser', tint = 0xff1744, id = boss.bossType, width = 34, onDone = null } = {}) {
  const s = boss.scene;
  PlaceholderFactory.ensure(s, tex);
  const beam = s.add.image(from.x, from.y, tex).setOrigin(0, 0.5).setDepth(DEPTHS.fx + 1).setBlendMode('ADD');
  const flare = s.add.image(from.x, from.y, 'fx_flash').setDepth(DEPTHS.fx + 2).setBlendMode('ADD').setTint(tint).setScale(0.5);
  const hit = new Set();
  const o = { t: 0 };
  AudioManager.play('boss_laser', { intensity: 1 });
  s.cameras.main.shake(ms, 0.003);
  s.tweens.add({
    targets: o,
    t: 1,
    duration: ms,
    onUpdate: () => {
      if (!s.sys.isActive()) return;
      const ex = p1.x + (p2.x - p1.x) * o.t;
      const ey = p1.y + (p2.y - p1.y) * o.t;
      const dx = ex - from.x,
        dy = ey - from.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      beam.setRotation(Math.atan2(dy, dx));
      beam.setDisplaySize(len, width * (0.85 + 0.3 * Math.random()));
      flare.setScale(0.4 + Math.random() * 0.25);
      if (Math.random() < 0.6) s.api.burst('spark', ex, ey, 2, tint);
      // bloques que cruza el rayo (distancia del centro del bloque al segmento)
      for (const b of s.api.blocks()) {
        if (b.dead || hit.has(b) || b.material === 'tnt' || (b.tag && String(b.tag).startsWith('boss_'))) continue; // ni TNT ni piezas de jefes
        const t = Phaser.Math.Clamp(((b.x - from.x) * dx + (b.y - from.y) * dy) / (len * len), 0, 1);
        const px = from.x + dx * t,
          py = from.y + dy * t;
        if (Math.hypot(b.x - px, b.y - py) < Math.min(b.w, b.h) / 2 + 10) {
          hit.add(b);
          s.api.damage(b, damage, { type: 'boss', id });
          s.api.burst('fire', b.x, b.y, 4, tint);
        }
      }
    },
    onComplete: () => {
      s.tweens.add({ targets: [beam, flare], alpha: 0, duration: 160, onComplete: () => (beam.destroy(), flare.destroy()) });
      if (onDone) onDone();
    },
  });
}

/** Proyectil que cae del cielo (meteoro, misil) sobre (tx, ty); al llegar llama a onHit(tx, ty) */
export function dropFromSky(boss, tex, tx, ty, { fromDx = 260, fromDy = -760, ms = 650, scale = 0.8, faceDir = true, onHit = null } = {}) {
  const s = boss.scene;
  PlaceholderFactory.ensure(s, tex);
  const sp = s.add.image(tx + fromDx, ty + fromDy, tex).setDepth(DEPTHS.fx + 1).setScale(scale);
  if (faceDir) sp.rotation = Math.atan2(-fromDy, -fromDx);
  s.tweens.add({
    targets: sp,
    x: tx,
    y: ty,
    duration: ms,
    ease: 'Quad.easeIn',
    onUpdate: () => Math.random() < 0.5 && s.api.burst('fire', sp.x, sp.y, 1),
    onComplete: () => {
      sp.destroy();
      if (s.sys.isActive() && onHit) onHit(tx, ty);
    },
  });
  return sp;
}

// ---------------------------------------------------------------------------
// ROBOT DESTRUCTOR
// ---------------------------------------------------------------------------
export default class RobotBoss extends BossBase {
  static bossId = 'robot';
  static config = {
    name: 'ROBOT DESTRUCTOR',
    title: '¡Dale en la antena y rompe su imán!',
    texture: 'boss_robot',
    hurtTexture: 'boss_robot_hurt',
    color: 0xe53935,
    radius: 78,
    spriteScale: 1.22,
    hp: 700,
    density: 0.004,
    questionsToDefeat: 6,
    noRotate: true,
    music: 'bossRobot',
    guardsFleeOnDefeat: true, // INTEGRACIÓN 2.0: al caer el jefe huye su guardia (vencer al jefe gana el nivel)
    streakMode: 'every',
    maxHitRatio: 0.1,
    maxTurnRatio: 0.12,
    impactScale: 0.35,
    rebuildMaterial: 'metal',
    attackEvery: 2,
    counterOnWrong: 'laser',
    introMs: 2300,
    // escudo de energía (solo en la fase 2): lo rompen un acierto, una explosión, la racha o la electricidad
    shield: { hp: 1, breakBy: ['explosion', 'math', 'streak', 'bird:electric', 'ability:electric'], regen: false },
    // antena (punto débil): coordenadas sobre el arte de Higgsfield (proc = dibujo de respaldo)
    antenna: { u: 0.468, v: 0.045, proc: { u: 0.5, v: 0.045 }, r: 34, damage: 0.1 },
    laserGun: { u: 0.06, v: 0.84, proc: { u: 0.18, v: 0.9 } },
    pods: { art: [{ u: 0.16, v: 0.2 }, { u: 0.78, v: 0.2 }], proc: [{ u: 0.18, v: 0.3 }, { u: 0.82, v: 0.3 }] },
    magnetField: 230,
    phases: [
      { name: 'Modo láser', until: 0.66, attacks: ['laser'], banner: '¡Modo láser!' },
      { name: 'Modo misiles', until: 0.33, attacks: ['missiles', 'laser'], shield: true, banner: '¡Modo misiles! Escudo activado' },
      { name: 'Modo imán', tables: [8], attacks: ['magnet', 'missiles'], music: 'bossRobot2', banner: '¡Modo imán! Solo la tabla del 8' },
    ],
    // premio exclusivo (lo concede RewardsSystem/WorldRewards según data/collections.js BOSS_REWARDS)
    reward: { type: 'cosmetic', id: 'acc_futureglasses' },
  };

  static attacks = {
    // barrido láser que corta bloques (aviso: flecha hacia la zona)
    laser: {
      extraMs: 900,
      target(boss) {
        const [t] = sceneryTargets(boss, 1, { minDx: 200 });
        return t ? { x: t.x, y: t.y, radius: 90, arrow: true, color: 0xff1744 } : null;
      },
      run(boss, t) {
        const g = boss.gunPos();
        const p1 = { x: t.x + 80, y: Math.max(260, t.y - 140) };
        const p2 = { x: t.x - 90, y: Math.min(GROUND_Y - 4, t.y + 140) };
        laserSweep(boss, g, p1, p2, { ms: 700, damage: 95 });
        Telegraph.banner(boss.scene, '¡Rayo láser!', { size: 42, y: 200, ms: 1000, stroke: '#B71C1C' });
      },
    },
    // misiles: salen de los hombros y caen sobre el escenario (anillos de aviso)
    missiles: {
      extraMs: 1500,
      target(boss) {
        const picks = sceneryTargets(boss, 3, { minDx: 220, spread: 130 });
        if (!picks.length) return null;
        boss.missileTargets = picks;
        return { x: picks[0].x, y: picks[0].y, radius: 80, color: 0xff6d00 };
      },
      run(boss) {
        const s = boss.scene;
        boss.launchMissiles();
        (boss.missileTargets || []).forEach((t, i) => {
          const fall = () => !boss.dead && dropFromSky(boss, 'fx_robot_missile', t.x, t.y, { fromDx: 120, fromDy: -700, ms: 520, scale: 0.9, onHit: (x, y) => boss.boom(x, y) });
          if (i === 0) s.time.delayedCall(350, fall);
          else Telegraph.ring(s, t.x, t.y, 80, { ms: 450 + i * 200, color: 0xff6d00, onDone: fall });
        });
        Telegraph.banner(s, '¡Lluvia de misiles!', { size: 42, y: 200, ms: 1100, stroke: '#E65100' });
      },
    },
    // imán en el cielo: durante el siguiente disparo desvía al pájaro (se puede romper chocando con él)
    magnet: {
      extraMs: 300,
      target(boss) {
        if (boss.magnet) return null;
        const x = Phaser.Math.Clamp(boss.x - 560, 900, 1500);
        return { x, y: GROUND_Y - 430, radius: 120, color: 0xff5252 };
      },
      run(boss, t) {
        boss.placeMagnet(t.x, t.y);
      },
    },
  };

  init() {
    // el escudo solo aparece en la fase 2
    this.shield = null;
    this.magnet = null;
    this.skipNextAttack = false;
    this.antennaHitAt = -1e9;
    this.lastHintAt = 0;
    PlaceholderFactory.ensure(this.scene, 'fx_robot_missile');
    PlaceholderFactory.ensure(this.scene, 'fx_robot_magnet');
    PlaceholderFactory.ensure(this.scene, 'fx_robot_laser');
  }

  debugState() {
    const a = this.antennaPos();
    return { magnet: !!this.magnet, skip: this.skipNextAttack, antenna: [Math.round(a.x), Math.round(a.y)] };
  }

  update(time, dt) {
    keepUpright(this);
    super.update(time, dt);
  }

  antennaPos() {
    const a = this.cfg.antenna;
    const uv = artUV(this, a, a.proc);
    return texPoint(this, uv.u, uv.v);
  }

  gunPos() {
    const g = this.cfg.laserGun;
    const uv = artUV(this, g, g.proc);
    return texPoint(this, uv.u, uv.v);
  }

  statusText() {
    if (this.shieldUp()) return { text: 'Escudo: un acierto o una explosión lo rompen', color: '#90CAF9' };
    const ph = this.phase;
    if (ph === 2) return { text: this.magnet ? '¡Imán! Rómpelo con el pájaro' : 'Arma: IMÁN · Apunta a la antena', color: '#FF8A80' };
    if (ph === 1) return { text: 'Arma: MISILES · Apunta a la antena', color: '#FFCC80' };
    return { text: 'Arma: LÁSER · Apunta a la antena', color: '#FFE082' };
  }

  questionSubtitle() {
    if (this.shieldUp()) return '¡Acierta para romper su escudo de energía!';
    if (this.magnet) return '¡Cuidado con el imán! Atraviésalo para romperlo';
    return '¡Acierta y dispara a su ANTENA brillante!';
  }

  // ------------------------------------------------------------------ debilidades
  takeDamage(amount, source = null, point = null) {
    if (this.dead || this.defeating) return false;
    const now = this.scene.gameTime || 0;
    if (source && (source.birdId === 'electric' || source.ability === 'electric')) {
      amount *= 2;
      if (now - this.lastHintAt > 900) {
        this.lastHintAt = now;
        this.scene.api.floatText(this.x, this.y - this.radius * 1.9, '¡Chispazo! Daño doble', { color: '#FFF176', size: 32 });
        AudioManager.play('boss_zap', { intensity: 1 });
      }
      this.skipNextAttack = true;
    } else if (source && source.type === 'impact' && source.entity && source.entity.material === 'metal' && amount > 4) {
      amount *= 2;
      if (now - this.lastHintAt > 900) {
        this.lastHintAt = now;
        this.scene.api.floatText(this.x, this.y - this.radius * 1.9, '¡Metal contra metal!', { color: '#B0BEC5', size: 30 });
      }
    }
    return super.takeDamage(amount, source, point);
  }

  /** Cortocircuito: daño directo, escudo abajo y pierde su siguiente ataque */
  shortCircuit(text, ratio) {
    const s = this.scene;
    const a = this.antennaPos();
    AudioManager.play('boss_zap', { intensity: 1 });
    s.api.burst('spark', a.x, a.y, 26, 0xfff176);
    s.api.burst('spark', this.x, this.y, 16, 0x80deea);
    s.cameras.main.shake(220, 0.01);
    const bolt = s.add.image(a.x, a.y - 120, 'fx_bolt').setDepth(DEPTHS.fx + 2).setScale(0.8, 1.2).setAlpha(0.95);
    s.tweens.add({ targets: bolt, alpha: 0, duration: 380, onComplete: () => bolt.destroy() });
    if (this.shieldUp()) this.breakShield('antenna');
    this.skipNextAttack = true;
    directHit(this, this.maxHp * ratio, { text, color: '#FFF176', x: a.x, y: a.y - 40 });
  }

  // ------------------------------------------------------------------ ganchos del bus
  onLaunch() {
    super.onLaunch();
    this.antennaHitThisShot = false;
  }

  /** Antena e imán: interacción con el pájaro en vuelo */
  onBirdUpdate(bird, time, dt) {
    if (this.dead || this.defeating || !bird || bird.dead || !bird.body) return;
    const bx = bird.body.position.x,
      by = bird.body.position.y;
    // ANTENA (punto débil fuera del cuerpo físico: se detecta por cercanía)
    if (!this.antennaHitThisShot) {
      const a = this.antennaPos();
      if (Math.hypot(bx - a.x, by - a.y) < this.cfg.antenna.r + bird.radius) {
        this.antennaHitThisShot = true;
        this.shortCircuit('¡Antena! ¡Cortocircuito!', this.cfg.antenna.damage);
      }
    }
    // IMÁN: atrae al pájaro hacia él; si lo toca, se rompe y descarga al robot
    const m = this.magnet;
    if (m && !m.broken) {
      const dx = m.x - bx,
        dy = m.y - by;
      const d = Math.hypot(dx, dy);
      if (d < 46 + bird.radius) this.breakMagnet(true);
      else if (d < this.cfg.magnetField) {
        const k = (0.2 * (1 - d / this.cfg.magnetField) + 0.06) * (dt / 16.67);
        const v = bird.body.velocity;
        M().Body.setVelocity(bird.body, { x: v.x + (dx / d) * k * 2, y: v.y + (dy / d) * k * 2 });
        if (Math.random() < 0.3) this.scene.api.burst('spark', bx, by, 1, 0xff5252);
      }
    }
  }

  placeMagnet(x, y) {
    const s = this.scene;
    const img = s.add.image(x, y, 'fx_robot_magnet').setDepth(DEPTHS.fx).setScale(0.1);
    s.tweens.add({ targets: img, scale: 0.85, duration: 380, ease: 'Back.easeOut' });
    this.magnet = { x, y, img, broken: false, born: s.gameTime || 0 };
    AudioManager.play('boss_magnet', { intensity: 1 });
    Telegraph.banner(s, '¡Imán gigante! Desvía a tu pájaro', { size: 40, y: 200, ms: 1400, stroke: '#B71C1C' });
    s.api.floatText(x, y - 90, '¡Choca con él para romperlo!', { color: '#FFFFFF', size: 28 });
    // rayo de "conexión" desde la mano del imán
    s.api.burst('spark', x, y, 14, 0xff5252);
  }

  breakMagnet(byBird) {
    const m = this.magnet;
    if (!m || m.broken) return;
    m.broken = true;
    this.magnet = null;
    const s = this.scene;
    if (m.img.scene) s.tweens.add({ targets: m.img, scale: 1.4, alpha: 0, angle: 90, duration: 300, onComplete: () => m.img.destroy() });
    if (byBird) {
      s.api.burst('spark', m.x, m.y, 24, 0xff5252);
      s.api.floatText(m.x, m.y - 50, '¡Imán roto!', { color: '#FFE082', size: 34 });
      // la descarga vuelve al robot por el cable invisible
      this.shortCircuit('¡Descarga del imán!', 0.08);
    }
  }

  launchMissiles() {
    const s = this.scene;
    const pods = artUV(this, { list: this.cfg.pods.art }, { list: this.cfg.pods.proc }).list;
    AudioManager.play('boss_missile', { intensity: 1 });
    pods.forEach((p, i) => {
      const o = texPoint(this, p.u, p.v);
      for (let k = 0; k < 2; k++) {
        const m = s.add.image(o.x, o.y, 'fx_robot_missile').setDepth(DEPTHS.fx).setScale(0.7).setRotation(-Math.PI / 2);
        s.tweens.add({
          targets: m,
          y: o.y - 700,
          x: o.x + (k - 0.5) * 60 + (i - 0.5) * 40,
          duration: 520,
          delay: k * 120 + i * 60,
          ease: 'Quad.easeIn',
          onUpdate: () => Math.random() < 0.6 && s.api.burst('fire', m.x, m.y + 20, 1),
          onComplete: () => m.destroy(),
        });
      }
    });
  }

  /** explosión pequeña de un misil: solo afecta al escenario cercano */
  boom(x, y) {
    const s = this.scene;
    if (!s.sys.isActive()) return;
    s.api.explode(x, y, { radius: 75, force: 10, damage: 70, source: 'boss', tint: 0xff6d00, tag: { id: 'robot' } });
  }

  /** Tras cada disparo: quita el imán, y si está en cortocircuito no ataca */
  onTurnResolved() {
    if (this.dead || this.defeating) return null;
    if (this.magnet) this.breakMagnet(false);
    if (this.skipNextAttack && !this.pendingCounter) {
      this.skipNextAttack = false;
      this.turns++;
      const s = this.scene;
      Telegraph.banner(s, '¡Cortocircuito! Esta vez no puede atacar', { size: 38, y: 200, ms: 1300, color: '#FFF176', stroke: '#0D47A1' });
      s.api.burst('spark', this.x, this.y - this.radius, 14, 0xfff176);
      return { waitMs: 1400, focusX: this.x - GAME_W * 0.6 };
    }
    this.skipNextAttack = false;
    return super.onTurnResolved();
  }

  onAttackStart(id) {
    // pose: se agacha y los ojos destellan
    this.scene.tweens.add({ targets: this, animOffsetX: id === 'laser' ? -10 : 0, animOffsetY: 6, duration: 220, yoyo: true });
    if (id === 'laser') AudioManager.play('boss_robot_boot', { intensity: 0.5 });
  }

  onPhase(i) {
    const s = this.scene;
    s.api.burst('spark', this.x, this.y - this.radius, 20, 0x80deea);
    s.api.floatText(this.x, this.y - this.radius * 2.1, '¡Cambio de arma!', { color: '#FFFFFF', size: 34 });
    if (i === 2) this.sprite.setTint(0xffcdd2);
    s.time.delayedCall(400, () => !this.dead && this.sprite.clearTint());
  }

  onStreakBreak() {
    this.skipNextAttack = true;
  }

  onIntro() {
    const s = this.scene;
    AudioManager.play('boss_robot_boot', { intensity: 1 });
    const a = this.antennaPos();
    for (let i = 0; i < 4; i++) s.time.delayedCall(i * 160, () => !this.dead && s.api.burst('spark', a.x, a.y, 8, 0xfff176));
    s.time.delayedCall(700, () => !this.dead && s.api.floatText(a.x, a.y - 40, '¡Su punto débil: la antena!', { color: '#FFF176', size: 30 }));
  }

  /** Antena brillante (pista del punto débil) y campo del imán */
  drawFx(time) {
    super.drawFx(time);
    if (this.dead) return;
    const g = this.fxG;
    const a = this.antennaPos();
    const p = 0.5 + 0.5 * Math.sin(time * 0.008);
    g.fillStyle(0xfff176, 0.18 + 0.2 * p).fillCircle(a.x, a.y, this.cfg.antenna.r * (0.9 + 0.3 * p));
    g.lineStyle(4, 0xffe082, 0.6 + 0.4 * p).strokeCircle(a.x, a.y, this.cfg.antenna.r * (1 + 0.25 * p));
    const m = this.magnet;
    if (m && !m.broken) {
      const R = this.cfg.magnetField;
      g.fillStyle(0xff5252, 0.06).fillCircle(m.x, m.y, R);
      g.lineStyle(3, 0xff8a80, 0.5).strokeCircle(m.x, m.y, R);
      // ondas que se cierran hacia el imán (se "ve" la atracción)
      for (let k = 0; k < 3; k++) {
        const f = 1 - (((time * 0.0006 + k / 3) % 1) + 1) % 1;
        g.lineStyle(3, k % 2 ? 0x82b1ff : 0xff5252, 0.5 * (1 - f) + 0.15).strokeCircle(m.x, m.y, 50 + (R - 50) * f);
      }
      if (m.img.scene) m.img.y = m.y + Math.sin(time * 0.004) * 6;
    }
  }

  onDefeated() {
    const s = this.scene;
    if (this.magnet) this.breakMagnet(false);
    s.api.floatText(this.x, this.y - this.radius * 2.2, '¡Sistema apagado!', { color: '#80DEEA', size: 40 });
    for (let i = 0; i < 8; i++) {
      s.time.delayedCall(150 + i * 170, () => {
        const x = this.x + Phaser.Math.Between(-60, 60),
          y = this.y + Phaser.Math.Between(-90, 20);
        s.api.burst('spark', x, y, 10, i % 2 ? 0x80deea : 0xfff176);
        s.api.burst('dust', x, y - 30, 6, 0x555560);
        if (i % 3 === 0) AudioManager.play('boss_zap', { intensity: 0.6, minGap: 0.1 });
      });
    }
    // la antena sale disparada
    const a = this.antennaPos();
    const tip = s.add.image(a.x, a.y, 'fx_flash').setDepth(DEPTHS.fx + 2).setBlendMode('ADD').setTint(0xfff176).setScale(0.5);
    s.tweens.add({ targets: tip, y: a.y - 260, x: a.x + 120, alpha: 0, angle: 360, duration: 1200, ease: 'Quad.easeOut', onComplete: () => tip.destroy() });
  }

  destroy() {
    if (this.magnet && this.magnet.img && this.magnet.img.scene) this.magnet.img.destroy();
    this.magnet = null;
    super.destroy();
  }
}

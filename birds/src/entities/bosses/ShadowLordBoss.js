// SEÑOR DE LAS SOMBRAS — jefe 'shadowLord' (jefe intermedio del mundo 7, p.ej. 7-5). Dueño: agente bosses-b.
//
// Cómo se le gana (estrategia para 8-9 años, nunca castiga):
//  - FLOTA y se TELETRANSPORTA entre "perchas" en el aire (aviso: anillo violeta donde va a aparecer).
//  - Crea COPIAS oscuras en las otras perchas. Las copias no reciben daño: si el pájaro atraviesa una,
//    se deshace en humo ("¡Era una copia!"). PISTA: el de verdad suelta un BRILLO DORADO de vez en cuando,
//    y tras cada acierto queda marcado con un anillo dorado (¡a por él!).
//  - Cubre partes del escenario con OSCURIDAD (nubes de sombra). Cada acierto aparta una nube y el
//    pájaro las disipa al atravesarlas. Solo es decorado: nunca tapa al jefe de verdad.
//  - Fase 3 "Noche eterna": solo pregunta la TABLA DEL 7 y llama a ayudantes de sombra.
//  - Un fallo solo le hace teletransportarse (no castiga). Los aciertos le alcanzan siempre (rayo).
//  Al vencerle se deshace en humo, sus copias y ayudantes desaparecen y vuelve la luz.
//
// Exporta summonMinions() (lo reutiliza el Rey de las Sombras).
import BossBase, { bossTheme } from './BossBase.js';
import AudioManager from '../../core/AudioManager.js';
import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import * as Telegraph from '../../ui/Telegraph.js';
import { ENEMIES } from '../../data/enemies.js';
import { DEPTHS, GROUND_Y } from '../../config/constants.js';
import { keepUpright, sceneryTargets } from './RobotBoss.js';

const M = () => Phaser.Physics.Matter.Matter;

AudioManager.registerMusic(
  'bossShadowLord',
  bossTheme({
    root: 53,
    scale: [0, 2, 3, 5, 7, 8, 11],
    bpm: 126,
    drums: 'march',
    bassType: 'square',
    leadType: 'triangle',
    prog: [0, 5, 3, 4],
    bass: [0, null, 4, null, 7, null, 4, null, 0, null, 4, null, 6, null, 5, null],
    lead: [7, null, 8, 7, 6, null, 7, null, 4, null, null, 2, 3, null, 4, null, 7, null, 8, 10, 11, null, 10, 8, 7, null, 6, null, 7, null, null, null],
  }),
);
AudioManager.registerSfx('boss_teleport', function (k) {
  this.noise({ dur: 0.35, vol: 0.18 * k, filter: 'bandpass', freq: 600, to: 2400, q: 1.2 });
  this.tone({ freq: 300, to: 1200, dur: 0.3, type: 'sine', vol: 0.08 * k });
});
AudioManager.registerSfx('boss_laugh', function (k) {
  [0, 0.14, 0.28, 0.42].forEach((d, i) => this.tone({ freq: 360 - i * 40, to: 300 - i * 40, dur: 0.12, type: 'triangle', vol: 0.12 * k, delay: d }));
});
AudioManager.registerSfx('boss_darkness', function (k) {
  this.tone({ freq: 220, to: 110, dur: 0.8, type: 'sine', vol: 0.12 * k });
  this.noise({ dur: 0.8, vol: 0.08 * k, filter: 'lowpass', freq: 500, to: 150 });
});
AudioManager.registerSfx('boss_poof', function (k) {
  this.noise({ dur: 0.25, vol: 0.2 * k, filter: 'lowpass', freq: 1800, to: 300 });
});

/** Primer tipo de enemigo que exista (los del mundo 7 pueden no estar aún): fallback 'basic' */
export function firstType(list) {
  return list.find((t) => ENEMIES[t]) || 'basic';
}

/**
 * Invoca ayudantes de sombra delante del jefe (portal). types = lista de tipos en orden de preferencia
 * por "hueco" (p.ej. [['ghost','flyer'], ['bat','sneaky']]). Solo hasta `max` vivos a la vez.
 * Los ayudantes quedan marcados (e.shadowMinion) para desaparecer cuando el jefe cae.
 */
export function summonMinions(boss, typeLists, { max = 2, count = 1 } = {}) {
  const s = boss.scene;
  boss.minions = (boss.minions || []).filter((e) => !e.dead);
  let made = 0;
  const taken = [];
  for (let i = 0; i < count && boss.minions.length + made < max; i++) {
    // se va alternando de lista; si un tipo no cabe en ningún sitio, se prueba con el siguiente
    boss.minionIdx = (boss.minionIdx || 0) + 1;
    let ok = false;
    for (let j = 0; j < typeLists.length && !ok; j++) {
      const type = firstType(typeLists[(boss.minionIdx + j) % typeLists.length]);
      const d = ENEMIES[type] || ENEMIES.basic;
      const spot = boss.findMinionSpot(!!d.ignoreGravity, d.radius || 30, taken);
      if (!spot) continue;
      ok = true;
      made++;
      taken.push(spot);
      s.api.spawnEnemy({ type, x: spot.x, y: spot.y }, { anim: 'portal', onCreated: (e) => ((e.shadowMinion = true), boss.minions.push(e)) });
    }
    if (!ok) break;
  }
  return made;
}

export default class ShadowLordBoss extends BossBase {
  static bossId = 'shadowLord';
  static config = {
    name: 'SEÑOR DE LAS SOMBRAS',
    title: '¡El de verdad tiene un brillo dorado!',
    texture: 'boss_shadowlord',
    hurtTexture: 'boss_shadowlord_hurt',
    color: 0x9575cd,
    radius: 62,
    spriteScale: 1.3,
    hp: 520,
    density: 0.003,
    questionsToDefeat: 5,
    noRotate: true,
    music: 'bossShadowLord',
    guardsFleeOnDefeat: true, // INTEGRACIÓN 2.0: al caer el jefe huye su guardia (vencer al jefe gana el nivel)
    streakMode: 'every',
    maxHitRatio: 0.12,
    maxTurnRatio: 0.2,
    impactScale: 0.35,
    attackEvery: 1,
    counterOnWrong: 'teleport',
    introMs: 2400,
    maxFog: 3,
    phases: [
      { name: 'Sombras danzantes', until: 0.6, attacks: ['teleport'], decoys: 1 },
      { name: 'Copias oscuras', until: 0.3, attacks: ['teleport', 'darkness'], decoys: 2, banner: '¡Copias oscuras!' },
      { name: 'Noche eterna', tables: [7], attacks: ['darkness', 'teleport', 'minions'], decoys: 2, banner: '¡Noche eterna! Solo la tabla del 7' },
    ],
    reward: { type: 'cosmetic', id: 'skin_ghost' },
  };

  static attacks = {
    // se esfuma y aparece en otra percha (anillo violeta donde va a aparecer) y crea copias
    teleport: {
      extraMs: 700,
      target(boss) {
        const p = boss.pickPerch([{ x: boss.x, y: boss.y }], 230);
        return p ? { x: p.x, y: p.y, radius: boss.radius * 1.25, color: 0xb388ff } : null;
      },
      run(boss, t) {
        boss.teleportTo(t.x, t.y);
      },
    },
    // nube de oscuridad sobre una parte del escenario (lejos del jefe de verdad)
    darkness: {
      extraMs: 400,
      target(boss) {
        if (boss.fog.length >= boss.cfg.maxFog) return null;
        const [t] = sceneryTargets(boss, 1, { minDx: 0, spread: 160, avoid: boss.fog });
        if (!t || Math.hypot(t.x - boss.x, t.y - boss.y) < 220) return null;
        return { x: t.x, y: t.y, radius: 120, color: 0x7c4dff };
      },
      run(boss, t) {
        boss.addFog(t.x, t.y);
      },
    },
    // ayudantes de sombra (fantasma / murciélago del mundo 7, o voladores si aún no existen)
    minions: {
      extraMs: 300,
      target(boss) {
        boss.minions = (boss.minions || []).filter((e) => !e.dead);
        if (boss.minions.length >= 1) return null;
        const d = ENEMIES[firstType(['ghost', 'flyer'])];
        const spot = boss.findMinionSpot(!!d.ignoreGravity, d.radius || 30);
        return spot ? { x: spot.x, y: spot.y, radius: 70, color: 0xb388ff } : null;
      },
      run(boss) {
        if (summonMinions(boss, [['ghost', 'flyer'], ['bat', 'flyer']], { max: 1, count: 1 }))
          Telegraph.banner(boss.scene, '¡Llama a una sombra ayudante!', { size: 40, y: 200, ms: 1100, stroke: '#311B92' });
      },
    },
  };

  init() {
    const b = this.body;
    b.ignoreGravity = true; // flota
    this.perch = { x: this.x, y: this.y };
    this.home = { x: this.x, y: this.y };
    this.decoys = [];
    this.fog = [];
    this.minions = [];
    this.alphaNow = 1;
    this.alphaTarget = 1;
    this.revealUntil = 0;
    this.nextGlint = 0;
    this.teleporting = false;
    PlaceholderFactory.ensure(this.scene, 'fx_shadow_fog');
    // aura de sombra bajo el jefe (dibujo)
    this.aura = this.scene.add.image(this.x, this.y, 'fx_shadow_fog').setDepth(DEPTHS.enemies - 0.4).setAlpha(0.55).setScale((this.radius * 3.2) / 256);
  }

  debugState() {
    return {
      perch: [Math.round(this.perch.x), Math.round(this.perch.y)],
      decoys: this.decoys.filter((d) => d.alive).map((d) => [Math.round(d.x), Math.round(d.y)]),
      fog: this.fog.length,
      minions: (this.minions || []).filter((e) => !e.dead).length,
      revealed: this.revealed(),
    };
  }

  revealed() {
    return (this.scene.gameTime || 0) < this.revealUntil;
  }

  statusText() {
    if (this.revealed()) return { text: '¡Ese es el de verdad! ¡Dale!', color: '#FFE082' };
    if (this.decoys.some((d) => d.alive)) return { text: 'Pista: el de verdad brilla en dorado', color: '#E1BEE7' };
    return { text: 'Flota entre las sombras', color: '#D1C4E9' };
  }

  questionSubtitle() {
    if (this.decoys.some((d) => d.alive)) return '¡Acierta y descubre cuál es el de verdad!';
    return '¡Acierta para lanzar un golpe de luz!';
  }

  // ------------------------------------------------------------------ perchas
  /** ¿Cabe el jefe en (x, y)? (sin bloques, enemigos ni suelo; los pájaros no cuentan) */
  spotFree(x, y, r) {
    return this.isSpotFree(x, y, r);
  }

  /** Elige una percha libre lejos de `avoid` (puntos) — rejilla sobre la fortaleza */
  pickPerch(avoid = [], minDist = 200) {
    const R = this.radius;
    const out = [];
    const cx = this.home.x;
    for (let x = Math.max(1280, cx - 560); x <= Math.min(2220, cx + 300); x += 70) {
      for (let y = GROUND_Y - R - 12; y >= 300; y -= 55) {
        if (avoid.some((a) => Math.hypot(a.x - x, a.y - y) < minDist)) continue;
        if (!this.spotFree(x, y, R + 16)) continue;
        out.push({ x, y });
      }
    }
    if (!out.length) return null;
    // preferimos alturas medias y no demasiado lejos de casa
    out.sort((a, b) => Math.abs(a.y - 520) + Math.abs(a.x - cx) * 0.4 + Math.random() * 260 - (Math.abs(b.y - 520) + Math.abs(b.x - cx) * 0.4 + Math.random() * 260));
    return out[0];
  }

  /** Hueco para un ayudante: delante del jefe, en el suelo o en el aire si vuela */
  findMinionSpot(flying, r, taken = []) {
    for (let k = 0; k < 14; k++) {
      const x = Phaser.Math.Clamp(this.x - this.radius * 2.2 - k * 45, 1150, 2250);
      const y = flying ? Phaser.Math.Clamp(this.y - 40 - (k % 3) * 50, 280, GROUND_Y - 120) : GROUND_Y - r - 2;
      if (taken.some((t) => Math.hypot(t.x - x, t.y - y) < r * 2 + 30)) continue;
      if (this.isSpotFree(x, y, r + 8) && !this.scene.api.enemiesInRadius(x, y, r + 50).length) return { x, y };
    }
    return null;
  }

  // ------------------------------------------------------------------ teletransporte y copias
  teleportTo(x, y) {
    const s = this.scene;
    const b = this.body;
    this.teleporting = true;
    AudioManager.play('boss_teleport', { intensity: 1 });
    s.api.burst('dust', this.x, this.y, 18, 0x5e35b1);
    this.clearDecoys();
    this.alphaTarget = 0;
    const mask = b.collisionFilter.mask;
    b.collisionFilter.mask = 0;
    s.time.delayedCall(260, () => {
      if (this.dead) return;
      M().Body.setPosition(b, { x, y });
      M().Body.setVelocity(b, { x: 0, y: 0 });
      this.perch = { x, y };
      s.api.burst('dust', x, y, 18, 0x7e57c2);
      s.api.burst('star', x, y - this.radius, 6, 0xe1bee7);
      this.alphaTarget = 1;
      s.time.delayedCall(220, () => {
        if (this.dead) return;
        b.collisionFilter.mask = mask;
        this.teleporting = false;
        this.makeDecoys();
      });
    });
  }

  makeDecoys() {
    const n = (this.phases[this.phase] && this.phases[this.phase].decoys) || 0;
    const used = [{ x: this.x, y: this.y }];
    for (let i = 0; i < n; i++) {
      const p = this.pickPerch(used, 190);
      if (!p) break;
      used.push(p);
      this.addDecoy(p.x, p.y);
    }
    if (n) AudioManager.play('boss_laugh', { intensity: 0.8 });
  }

  addDecoy(x, y) {
    const s = this.scene;
    const sp = this.sprite;
    const img = s.add.image(x, y, sp.texture.key).setDepth(DEPTHS.enemies - 0.1).setOrigin(sp.originX, sp.originY).setScale(this.baseScale * 0.2).setFlipX(sp.flipX).setAlpha(0);
    s.tweens.add({ targets: img, scale: this.baseScale, alpha: 0.92, duration: 340, ease: 'Back.easeOut' });
    const aura = s.add.image(x, y, 'fx_shadow_fog').setDepth(DEPTHS.enemies - 0.4).setAlpha(0.5).setScale((this.radius * 3.2) / 256);
    s.api.burst('dust', x, y, 12, 0x5e35b1);
    this.decoys.push({ x, y, img, aura, alive: true, phase: Math.random() * 6 });
  }

  popDecoy(d, byBird = true) {
    if (!d.alive) return;
    d.alive = false;
    const s = this.scene;
    s.api.burst('dust', d.x, d.y, 22, 0x7e57c2);
    if (byBird) {
      AudioManager.play('boss_poof', { intensity: 1 });
      s.api.floatText(d.x, d.y - this.radius * 1.6, '¡Era una copia!', { color: '#E1BEE7', size: 32 });
    }
    s.tweens.add({ targets: [d.img, d.aura], alpha: 0, scale: '*=1.3', duration: 260, onComplete: () => (d.img.destroy(), d.aura.destroy()) });
  }

  clearDecoys() {
    for (const d of this.decoys) this.popDecoy(d, false);
    this.decoys = [];
  }

  // ------------------------------------------------------------------ oscuridad
  addFog(x, y) {
    const s = this.scene;
    const img = s.add.image(x, y, 'fx_shadow_fog').setDepth(DEPTHS.enemies + 0.6).setAlpha(0).setScale(0.6);
    s.tweens.add({ targets: img, alpha: 0.95, scale: 1.45, duration: 600, ease: 'Sine.easeOut' });
    this.fog.push({ x, y, img });
    AudioManager.play('boss_darkness', { intensity: 1 });
    Telegraph.banner(s, '¡La oscuridad cubre el escenario!', { size: 40, y: 200, ms: 1200, stroke: '#311B92' });
  }

  clearFog(f, text = null) {
    const s = this.scene;
    this.fog = this.fog.filter((x) => x !== f);
    s.api.burst('star', f.x, f.y, 10, 0xfff59d);
    s.api.burst('spark', f.x, f.y, 14, 0xfff59d);
    if (text) s.api.floatText(f.x, f.y - 60, text, { color: '#FFF59D', size: 30 });
    if (f.img.scene) s.tweens.add({ targets: f.img, alpha: 0, scale: 2, duration: 450, onComplete: () => f.img.destroy() });
  }

  // ------------------------------------------------------------------ ganchos del bus
  onAnswer(info) {
    super.onAnswer(info);
    if (this.dead || !info.correct) return;
    // pista: el de verdad queda marcado y la luz del acierto aparta una nube de sombra
    this.revealUntil = (this.scene.gameTime || 0) + 9000;
    if (this.fog.length) this.clearFog(this.fog[0], '¡La luz aparta la sombra!');
  }

  onBirdUpdate(bird, time, dt) {
    if (this.dead || !bird || bird.dead || !bird.body) return;
    const bx = bird.body.position.x,
      by = bird.body.position.y;
    for (const d of this.decoys) if (d.alive && Math.hypot(bx - d.x, by - d.y) < this.radius * 0.9 + bird.radius) this.popDecoy(d, true);
    for (const f of this.fog.slice()) if (Math.hypot(bx - f.x, by - f.y) < 110) this.clearFog(f, '¡Luz!');
  }

  /** Tras cada disparo: la marca dorada se apaga (hay que volver a acertar) */
  onTurnResolved() {
    if (!this.dead) this.revealUntil = Math.min(this.revealUntil, (this.scene.gameTime || 0) + 400);
    return super.onTurnResolved();
  }

  onAttackStart(id) {
    if (id === 'teleport') this.scene.tweens.add({ targets: this, animOffsetY: -12, duration: 200, yoyo: true });
  }

  onPhase(i) {
    const s = this.scene;
    s.api.burst('dust', this.x, this.y, 24, 0x311b92);
    AudioManager.play('boss_laugh', { intensity: 1 });
    // la siguiente acción será desaparecer y crear más copias
    if (i >= 1) this.attackIdx = 0;
  }

  onIntro() {
    const s = this.scene;
    // aparece desde el humo y enseña el truco de las copias
    this.alphaNow = 0;
    this.alphaTarget = 1;
    s.api.burst('dust', this.x, this.y, 30, 0x5e35b1);
    AudioManager.play('boss_laugh', { intensity: 1 });
    s.time.delayedCall(700, () => {
      if (this.dead) return;
      this.makeDecoys();
      s.api.floatText(this.x, this.y - this.radius * 2, '¡Solo el de verdad brilla en dorado!', { color: '#FFE082', size: 28 });
    });
  }

  skipIntro() {
    super.skipIntro();
    this.alphaTarget = 1;
    if (!this.decoys.length && this.turns === 0 && !this.dead) this.makeDecoys();
  }

  // ------------------------------------------------------------------ por frame
  update(time, dt) {
    keepUpright(this);
    const b = this.body;
    if (!this.dead && !this.teleporting && this.perch) {
      // flota en su percha (muelle amortiguado + vaivén suave)
      const tx = this.perch.x,
        ty = this.perch.y + Math.sin(time * 0.002) * 6;
      const dx = tx - b.position.x,
        dy = ty - b.position.y;
      M().Body.setVelocity(b, { x: dx * 0.1, y: dy * 0.1 });
      if (b.isSleeping) M().Sleeping.set(b, false);
    }
    super.update(time, dt);
    if (this.dead) return;
    // transparencia (aparecer / desaparecer)
    this.alphaNow += (this.alphaTarget - this.alphaNow) * Math.min(1, dt / 90);
    this.sprite.setAlpha(this.alphaNow);
    if (this.aura) this.aura.setPosition(this.x, this.y + this.radius * 0.7).setAlpha(0.5 * this.alphaNow);
    // pista: brillo dorado del de verdad (las copias parpadean en violeta)
    if (time > this.nextGlint && this.alphaNow > 0.8) {
      this.nextGlint = time + (this.phase >= 2 ? 1300 : 900);
      this.scene.api.burst('star', this.x + Phaser.Math.Between(-20, 20), this.y - this.radius * 1.2, 2, 0xffd54f);
    }
    for (const d of this.decoys) {
      if (!d.alive || !d.img.scene) continue;
      d.img.y = d.y + Math.sin(time * 0.002 + d.phase) * 6;
      d.img.setScale(this.sprite.scaleX, this.sprite.scaleY);
      d.img.setAlpha(0.8 + 0.12 * Math.sin(time * 0.006 + d.phase));
      d.aura.setPosition(d.x, d.y + this.radius * 0.7);
    }
  }

  drawFx(time) {
    super.drawFx(time);
    if (this.dead || !this.revealed()) return;
    const g = this.fxG;
    const p = 0.5 + 0.5 * Math.sin(time * 0.01);
    g.lineStyle(7, 0xffd54f, 0.6 + 0.4 * p).strokeCircle(this.x, this.y - this.radius * 0.2, this.radius * (1.35 + 0.1 * p));
    g.lineStyle(3, 0xffffff, 0.6).strokeCircle(this.x, this.y - this.radius * 0.2, this.radius * 1.28);
    // flechita dorada encima
    const ty = this.y - this.radius * 2.3 + Math.sin(time * 0.008) * 8;
    g.fillStyle(0x2b2d42, 1).fillTriangle(this.x - 22, ty - 4, this.x + 22, ty - 4, this.x, ty + 26);
    g.fillStyle(0xffd54f, 1).fillTriangle(this.x - 15, ty, this.x + 15, ty, this.x, ty + 18);
  }

  onDefeated() {
    const s = this.scene;
    this.clearDecoys();
    for (const f of this.fog.slice()) this.clearFog(f);
    if (this.aura && this.aura.scene) s.tweens.add({ targets: this.aura, alpha: 0, duration: 500, onComplete: () => this.aura.destroy() });
    // se deshace en humo violeta
    for (let i = 0; i < 7; i++) s.time.delayedCall(i * 160, () => s.api.burst('dust', this.x + Phaser.Math.Between(-40, 40), this.y - i * 18, 10, i % 2 ? 0x5e35b1 : 0x9575cd));
    s.time.delayedCall(500, () => s.api.floatText(this.x, this.y - this.radius * 2.2, '¡Vuelve la luz!', { color: '#FFF59D', size: 40 }));
    // sus ayudantes de sombra desaparecen con él
    s.time.delayedCall(700, () => {
      for (const e of this.minions || []) if (!e.dead && s.destruction) s.destruction.killEnemy(e);
    });
  }

  destroy() {
    for (const d of this.decoys || []) {
      if (d.img && d.img.scene) d.img.destroy();
      if (d.aura && d.aura.scene) d.aura.destroy();
    }
    for (const f of this.fog || []) if (f.img && f.img.scene) f.img.destroy();
    if (this.aura && this.aura.scene) this.aura.destroy();
    super.destroy();
  }
}

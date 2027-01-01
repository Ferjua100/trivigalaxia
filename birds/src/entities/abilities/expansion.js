// Habilidades de los 5 pájaros nuevos de la EXPANSIÓN 2.0 (dueño: agente birds).
// Se activan al TOCAR la pantalla durante el vuelo (Bird.activateAbility → activate(bird, scene)).
//
//   freeze   (Escarcha, bird_ice)      Nova helada (radio 240): los bloques quedan CONGELADOS 6 s
//                                      (estado 'frozen' + escarcha encima, daño recibido ×2,5 en total)
//                                      y los enemigos quietos/frenados 2,8 s. Su golpe directo es débil (×0,6).
//   electric (Chispa, bird_electric)   Rayo en cadena: salta hasta 4 objetivos (enemigos y bloques de
//                                      METAL/conductores) a 450 px el primero y 320 px entre saltos.
//                                      Enemigos: 40 de daño + aturdidos. Metal: 130 (≈ el triple). Empuja poco.
//   ninja    (Sombra, bird_ninja)      Acelerón recto (~0,32 s, sin gravedad) en la dirección del vuelo que
//                                      CORTA madera, cristal y hielo (Destruction.piercing). Piedra, metal,
//                                      enemigos y suelo lo frenan en seco. Cuerpo pequeño.
//   gravity  (Órbita, bird_gravity)    Agujero de gravedad 2 s (radio 320): el pájaro flota y atrae bloques y
//                                      enemigos (más los ligeros: madera/cristal/hielo; piedra y metal
//                                      apenas se mueven). Al final se derrumba: daño en el centro.
//   meteor   (Cometa, bird_meteor)     Picado vertical a gran velocidad; al chocar (o a los 1,6 s) gran
//                                      explosión (radio 210) + onda expansiva a ras de suelo (radio 380).
//
// Formato (ver abilities/index.js): { activate(bird, scene) → bool, onLaunch?, onUpdate?(bird, t, dt),
//   onImpact?(bird, vRel, other, point), onStep?(bird, scene) (cada paso de física),
//   onPierce?(bird, block) → true si gestiona el atravesar, onFinish?(bird, scene),
//   baseDamageMult?, pierceMaterials? }
// Todo el daño lleva etiqueta de origen {type:'bird', birdId, ability, entity} (EXPANSION_SPEC §4), así los
// jefes pueden usar breakBy 'ability:electric', 'bird:ice', etc.

import AudioManager from '../../core/AudioManager.js';
import { DEPTHS, GROUND_Y } from '../../config/constants.js';
import { BLOCK_STATES } from '../../physics/Materials.js';

const M = () => Phaser.Physics.Matter.Matter;

// ---------------------------------------------------------------------------
// Ajustes de equilibrio (aquí, juntos, para retocarlos fácilmente)
// ---------------------------------------------------------------------------
export const TUNING = {
  freeze: { radius: 240, blockMs: 6000, enemyMs: 2800, totalDmgMult: 2.5, enemyDamage: 6 },
  electric: { firstRange: 450, hopRange: 320, maxTargets: 4, enemyDamage: 40, metalDamage: 130, stunMs: 1300, push: 1.6, hopDelay: 90 },
  ninja: { speed: 30, steps: 19, damageBoost: 1.3, exitSpeed: 15 },
  gravity: { radius: 320, steps: 120, pull: 0.62, maxSpeed: 10, collapseRadius: 160, collapseDamage: 45 },
  meteor: { diveSpeed: 26, fuseMs: 1600, radius: 210, force: 40, damage: 160, shockRadius: 380, shockDamage: 35, shockPush: 6 },
};

// ---------------------------------------------------------------------------
// Utilidades comunes
// ---------------------------------------------------------------------------
const now = (s) => s.gameTime ?? s.time.now;

function src(bird, ability) {
  return { type: 'bird', birdId: bird.id, ability, entity: bird };
}

/** Daño con etiqueta usando el mismo camino que las colisiones (ganchos del bus incluidos) */
function hurt(s, entity, amount, source) {
  if (!entity || entity.dead || !s.destruction) return;
  s.destruction.applyDamage(entity, amount, { x: entity.x, y: entity.y }, source);
}

function burst(s, name, x, y, n, tint) {
  if (s.destruction) s.destruction.burst(name, x, y, n, tint);
}

function liveEnemies(s) {
  return (s.enemies || []).filter((e) => !e.dead && e.body);
}

function liveBlocks(s) {
  return (s.blocks || []).filter((b) => !b.dead && b.body);
}

/** Anillo que se expande (efecto genérico) */
function ring(s, x, y, tint, toScale, ms = 450, depth = DEPTHS.fx + 1, from = 0.2) {
  const r = s.add.image(x, y, 'fx_ring').setDepth(depth).setScale(from).setTint(tint);
  s.tweens.add({ targets: r, scale: toScale, alpha: 0, duration: ms, ease: 'Cubic.easeOut', onComplete: () => r.destroy() });
  return r;
}

function flash(s, x, y, tint, toScale, ms = 350) {
  const f = s.add.image(x, y, 'fx_flash').setDepth(DEPTHS.fx + 1).setScale(0.2).setBlendMode('ADD').setTint(tint);
  s.tweens.add({ targets: f, scale: toScale, alpha: 0, duration: ms, ease: 'Cubic.easeOut', onComplete: () => f.destroy() });
}

/** Partícula-imagen que sale disparada y se desvanece */
function spray(s, tex, x, y, { n = 8, dist = 120, ms = 600, scale = 0.6, tint = null, add = false, spin = 180 } = {}) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
    const d = dist * (0.6 + Math.random() * 0.6);
    const im = s.add.image(x, y, tex).setDepth(DEPTHS.fx).setScale(scale * (0.7 + Math.random() * 0.6));
    if (tint != null) im.setTint(tint);
    if (add) im.setBlendMode('ADD');
    s.tweens.add({ targets: im, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, alpha: 0, angle: spin, scale: im.scale * 0.5, duration: ms, ease: 'Cubic.easeOut', onComplete: () => im.destroy() });
  }
}

function label(s, x, y, text, color) {
  if (s.destruction && s.destruction.floatText) s.destruction.floatText(x, y, text, { color, size: 30 });
}

/** Estela propia en vuelo: llama a fn cada `every` ms (reloj de juego) mientras no haya chocado */
function trail(bird, every, fn) {
  const s = bird.scene;
  const t = now(s);
  if (bird.impacted || (bird.nextTrailFx && t < bird.nextTrailFx)) return;
  bird.nextTrailFx = t + every;
  fn(s, bird.x, bird.y);
}

// ---------------------------------------------------------------------------
// ESCARCHA — gestor de bloques congelados (uno por escena)
// ---------------------------------------------------------------------------
function frostManager(s) {
  if (s.__frostMgr && s.__frostMgr.scene === s && !s.__frostMgr.dead) return s.__frostMgr;
  const mgr = {
    scene: s,
    list: new Map(), // block → {until, overlay, hadFrozen, factor}
    dead: false,
    tick() {
      const t = now(s);
      for (const [block, f] of mgr.list) {
        if (block.dead || !block.body) {
          f.overlay.destroy();
          mgr.list.delete(block);
          continue;
        }
        f.overlay.setPosition(block.body.position.x, block.body.position.y).setRotation(block.body.angle);
        if (t >= f.until) mgr.thaw(block, f);
      }
    },
    thaw(block, f) {
      mgr.list.delete(block);
      block.dmgMult /= f.factor;
      block.__frostBird = null;
      if (!f.hadFrozen) block.setState('frozen', false);
      s.tweens.add({ targets: f.overlay, alpha: 0, duration: 400, onComplete: () => f.overlay.destroy() });
      burst(s, 'spark', block.x, block.y, 2, 0xe1f5fe);
    },
    destroy() {
      mgr.dead = true;
      s.events.off('postupdate', mgr.tick);
      for (const [, f] of mgr.list) if (f.overlay.scene) f.overlay.destroy();
      mgr.list.clear();
    },
  };
  s.events.on('postupdate', mgr.tick);
  s.events.once('shutdown', () => mgr.destroy());
  s.__frostMgr = mgr;
  return mgr;
}

/** Congela un bloque durante ms: estado 'frozen' + daño recibido ×totalDmgMult + escarcha encima */
export function freezeBlock(s, block, ms = TUNING.freeze.blockMs) {
  if (!block || block.dead || !block.body) return false;
  const mgr = frostManager(s);
  const t = now(s);
  const cur = mgr.list.get(block);
  if (cur) {
    cur.until = Math.max(cur.until, t + ms);
    return true;
  }
  const hadFrozen = block.hasState('frozen');
  const base = (BLOCK_STATES.frozen && BLOCK_STATES.frozen.dmgMult) || 1;
  const factor = TUNING.freeze.totalDmgMult / base; // frozen (×1,6) × factor = ×2,5
  block.setState('frozen', true);
  block.dmgMult *= factor;
  block.__frostBird = true;
  const overlay = s.add
    .image(block.x, block.y, 'fx_bird_frost')
    .setDepth(DEPTHS.blocks + 0.2)
    .setDisplaySize(block.w + 6, block.h + 6)
    .setRotation(block.body.angle)
    .setAlpha(0);
  s.tweens.add({ targets: overlay, alpha: 0.85, duration: 220 });
  mgr.list.set(block, { until: t + ms, overlay, hadFrozen, factor });
  return true;
}

/** ¿Está congelado por Escarcha? (para pruebas y otras mecánicas) */
export function isFrostBlock(block) {
  return !!(block && block.__frostBird);
}

// ---------------------------------------------------------------------------
// CHISPA — dibujo de un rayo quebrado con brillo
// ---------------------------------------------------------------------------
function drawBolt(s, x1, y1, x2, y2, color = 0xfff176, ms = 260) {
  const g = s.add.graphics().setDepth(DEPTHS.fx + 2).setBlendMode('ADD');
  const segs = Math.max(4, Math.round(Math.hypot(x2 - x1, y2 - y1) / 28));
  const pts = [{ x: x1, y: y1 }];
  const nx = -(y2 - y1),
    ny = x2 - x1;
  const nl = Math.hypot(nx, ny) || 1;
  for (let i = 1; i < segs; i++) {
    const k = i / segs;
    const off = (Math.random() - 0.5) * 34;
    pts.push({ x: x1 + (x2 - x1) * k + (nx / nl) * off, y: y1 + (y2 - y1) * k + (ny / nl) * off });
  }
  pts.push({ x: x2, y: y2 });
  g.lineStyle(14, color, 0.35).strokePoints(pts);
  g.lineStyle(7, color, 0.85).strokePoints(pts);
  g.lineStyle(3, 0xffffff, 1).strokePoints(pts);
  s.tweens.add({ targets: g, alpha: 0, duration: ms, delay: 60, onComplete: () => g.destroy() });
  return g;
}

function isConductor(block) {
  return block.material === 'metal' || (block.mat && block.mat.conductive) || block.hasState('metal');
}

// ---------------------------------------------------------------------------
// ÓRBITA — factor de atracción por material (lo ligero vuela, lo pesado apenas se mueve)
// ---------------------------------------------------------------------------
const PULL_BY_MATERIAL = { wood: 1, glass: 1.1, ice: 1.05, tnt: 1, stone: 0.07, metal: 0.04 };

function endWell(bird, s, collapse = true) {
  const w = bird._well;
  if (!w || w.done) return;
  w.done = true;
  if (w.spin) w.spin.remove();
  if (w.vortex) {
    const v = w.vortex;
    s.tweens.add({ targets: v, scale: 0.05, alpha: 0, angle: v.angle + 540, duration: 260, ease: 'Back.easeIn', onComplete: () => v.destroy() });
  }
  if (w.halo) w.halo.destroy();
  if (bird.unfreeze) bird.unfreeze();
  if (!collapse) return;
  const T = TUNING.gravity;
  AudioManager.play('gravity_collapse');
  flash(s, w.x, w.y, 0xb388ff, 3.2, 320);
  ring(s, w.x, w.y, 0xd1c4e9, 2.4, 380);
  s.cameras.main.shake(220, 0.008);
  burst(s, 'star', w.x, w.y, 8, 0xd1c4e9);
  const source = src(bird, 'gravity');
  // implosión: daño a lo que quedó amontonado en el centro y un empujoncito para que se derrumbe
  for (const e of [...liveBlocks(s), ...liveEnemies(s)]) {
    const d = Math.hypot(e.x - w.x, e.y - w.y);
    if (d > T.collapseRadius) continue;
    const fall = 1 - d / T.collapseRadius;
    if (!e.body.isStatic && e.kind !== 'boss') {
      const nx = (e.x - w.x) / (d || 1),
        ny = (e.y - w.y) / (d || 1);
      M().Body.setVelocity(e.body, { x: e.body.velocity.x + nx * 2.5 * fall, y: e.body.velocity.y + ny * 2.5 * fall - 1 });
    }
    hurt(s, e, T.collapseDamage * (0.35 + 0.65 * fall), source);
  }
  if (s.destruction) s.destruction.wakeAll();
}

// ---------------------------------------------------------------------------
// COMETA — explosión + onda expansiva a ras de suelo
// ---------------------------------------------------------------------------
function meteorBoom(bird, s) {
  const m = bird._meteor;
  if (!m || m.exploded || bird.state !== 'flying') return;
  m.exploded = true;
  m.armed = false;
  const T = TUNING.meteor;
  const x = bird.x,
    y = bird.y;
  s.destruction.explode(x, y, { radius: T.radius, force: T.force, damage: T.damage, source: 'bird', tint: 0xff9100, tag: { birdId: bird.id, ability: 'meteor' } });
  AudioManager.play('meteor_boom');
  const gy = Math.min(GROUND_Y - 6, y + bird.radius);
  // onda a ras de suelo
  for (let i = 0; i < 2; i++) {
    const sw = s.add.image(x, gy, 'fx_bird_shock').setDepth(DEPTHS.fx + 1).setScale(0.15).setAlpha(1);
    s.tweens.add({ targets: sw, scaleX: (T.shockRadius * 2) / 256, scaleY: (T.shockRadius * 0.6) / 80, alpha: 0, duration: 620 + i * 200, delay: i * 110, ease: 'Cubic.easeOut', onComplete: () => sw.destroy() });
  }
  ring(s, x, y, 0xffcc80, (T.shockRadius / 56) * 1.1, 600);
  spray(s, 'fx_bird_ember', x, y, { n: 14, dist: 220, ms: 700, scale: 0.9, add: true });
  for (let k = -3; k <= 3; k++) burst(s, 'dust', x + k * 50, GROUND_Y - 8, 3, 0x9e7b5a);
  s.cameras.main.shake(480, 0.02);
  // empuje lateral + algo de daño a lo que está más lejos que la explosión (la onda)
  const source = { type: 'explosion', by: 'bird', birdId: bird.id, ability: 'meteor' };
  for (const e of [...liveBlocks(s), ...liveEnemies(s)]) {
    const dx = e.x - x,
      dy = e.y - gy;
    const d = Math.hypot(dx, dy * 1.6);
    if (d > T.shockRadius || d < T.radius * 0.6) continue;
    const fall = 1 - d / T.shockRadius;
    if (!e.body.isStatic && e.kind !== 'boss') {
      const dir = Math.sign(dx) || 1;
      const imp = (T.shockPush * fall) / Math.max(0.8, e.body.mass);
      M().Body.setVelocity(e.body, { x: e.body.velocity.x + dir * Math.max(imp, 1.2 * fall), y: e.body.velocity.y - 2.2 * fall });
    }
    hurt(s, e, T.shockDamage * fall, source);
  }
  bird.finish(true);
}

// ---------------------------------------------------------------------------
// Las habilidades
// ---------------------------------------------------------------------------
export default {
  // ===================================================================== ESCARCHA
  freeze: {
    baseDamageMult: 0.6, // golpe directo débil
    onLaunch(bird, s) {
      spray(s, 'fx_bird_snow', bird.x, bird.y, { n: 7, dist: 70, ms: 500, scale: 0.5 });
      burst(s, 'spark', bird.x, bird.y, 6, 0x9fe3ff);
    },
    onUpdate(bird) {
      trail(bird, 110, (s, x, y) => {
        const im = s.add.image(x, y, 'fx_bird_snow').setDepth(DEPTHS.fx - 1).setScale(0.45).setAlpha(0.9);
        s.tweens.add({ targets: im, y: y + 25, alpha: 0, angle: 160, scale: 0.2, duration: 700, onComplete: () => im.destroy() });
      });
    },
    activate(bird, s) {
      const T = TUNING.freeze;
      const x = bird.x,
        y = bird.y;
      AudioManager.play('ability_freeze');
      flash(s, x, y, 0x9fe3ff, (T.radius / 64) * 1.2, 420);
      ring(s, x, y, 0xb3e5fc, (T.radius / 56) * 1.1, 500);
      ring(s, x, y, 0xffffff, (T.radius / 56) * 0.8, 380);
      spray(s, 'fx_bird_snow', x, y, { n: 16, dist: T.radius, ms: 700, scale: 0.8 });
      burst(s, 'spark', x, y, 14, 0xe1f5fe);
      s.cameras.main.shake(140, 0.004);
      if (s.destruction) s.destruction.wakeAll();
      let nb = 0;
      for (const b of liveBlocks(s)) {
        if (Math.hypot(b.x - x, b.y - y) - b.radius * 0.5 > T.radius) continue;
        if (freezeBlock(s, b, T.blockMs)) nb++;
      }
      const source = src(bird, 'freeze');
      let ne = 0;
      for (const e of liveEnemies(s)) {
        if (Math.hypot(e.x - x, e.y - y) - (e.radius || 0) * 0.5 > T.radius) continue;
        ne++;
        if (typeof e.freeze === 'function') e.freeze(T.enemyMs);
        if (e.kind !== 'boss' && !e.body.isStatic) M().Body.setVelocity(e.body, { x: e.body.velocity.x * 0.3, y: e.body.velocity.y * 0.3 });
        spray(s, 'fx_bird_snow', e.x, e.y, { n: 5, dist: 50, ms: 500, scale: 0.4 });
        hurt(s, e, T.enemyDamage, source);
      }
      if (nb + ne > 0) label(s, x, y - 60, '¡Congelado!', '#B3E5FC');
      bird.lastFreeze = { x, y, blocks: nb, enemies: ne };
      // el propio pájaro pierde algo de impulso (su golpe es flojo)
      const v = bird.body.velocity;
      M().Body.setVelocity(bird.body, { x: v.x * 0.85, y: v.y * 0.85 });
      bird.flashRing(0x9fe3ff, 1.2);
      return true;
    },
  },

  // ===================================================================== CHISPA
  electric: {
    baseDamageMult: 0.8, // empuja poco
    onLaunch(bird, s) {
      burst(s, 'spark', bird.x, bird.y, 12, 0xfff176);
      bird.flashRing(0xfff176, 0.9);
    },
    onUpdate(bird) {
      trail(bird, 140, (s, x, y) => burst(s, 'spark', x, y, 2, 0xfff176));
    },
    activate(bird, s) {
      const T = TUNING.electric;
      AudioManager.play('ability_electric');
      flash(s, bird.x, bird.y, 0xfff59d, 2.2, 260);
      bird.flashRing(0xfff176, 1.6);
      // elegir la cadena: siempre el objetivo más cercano todavía no alcanzado
      const pool = [...liveEnemies(s).map((e) => ({ e, metal: false })), ...liveBlocks(s).filter(isConductor).map((e) => ({ e, metal: true }))];
      const chain = [];
      let px = bird.x,
        py = bird.y,
        range = T.firstRange;
      while (chain.length < T.maxTargets) {
        let best = null,
          bd = Infinity;
        for (const c of pool) {
          if (chain.includes(c)) continue;
          const d = Math.hypot(c.e.x - px, c.e.y - py) - (c.e.radius || 0) * 0.4;
          if (d < range && d < bd) {
            bd = d;
            best = c;
          }
        }
        if (!best) break;
        chain.push(best);
        px = best.e.x;
        py = best.e.y;
        range = T.hopRange;
      }
      bird.lastChain = chain.map((c) => c.e);
      if (!chain.length) {
        // nada que electrocutar: chispazos alrededor (sigue contando como usada)
        for (let i = 0; i < 4; i++) {
          const a = Math.random() * Math.PI * 2;
          drawBolt(s, bird.x, bird.y, bird.x + Math.cos(a) * 90, bird.y + Math.sin(a) * 90, 0xfff176, 200);
        }
        label(s, bird.x, bird.y - 50, '¡Nada cerca!', '#FFF59D');
        return true;
      }
      const source = src(bird, 'electric');
      let fromX = bird.x,
        fromY = bird.y;
      chain.forEach((c, i) => {
        const sx = fromX,
          sy = fromY;
        fromX = c.e.x;
        fromY = c.e.y;
        s.time.delayedCall(i * T.hopDelay, () => {
          const e = c.e;
          if (!s.sys.isActive()) return;
          const tx = e.dead ? fromX : e.x,
            ty = e.dead ? fromY : e.y;
          drawBolt(s, sx, sy, tx, ty, 0xfff176);
          AudioManager.play('electric_zap', { minGap: 0.02 });
          flash(s, tx, ty, 0xfff59d, 1.2, 240);
          burst(s, 'spark', tx, ty, 10, 0xfff176);
          if (e.dead || !e.body) return;
          if (c.metal) {
            hurt(s, e, T.metalDamage, source);
          } else {
            if (typeof e.stun === 'function' && e.kind !== 'boss') e.stun(T.stunMs);
            if (!e.body.isStatic && e.kind !== 'boss') {
              const d = Math.hypot(e.x - sx, e.y - sy) || 1;
              M().Body.setVelocity(e.body, { x: e.body.velocity.x + ((e.x - sx) / d) * T.push, y: e.body.velocity.y - T.push * 0.6 });
            }
            hurt(s, e, T.enemyDamage, source);
          }
        });
      });
      if (chain.length >= 3) s.time.delayedCall(chain.length * T.hopDelay, () => label(s, bird.x, bird.y - 60, `¡Cadena x${chain.length}!`, '#FFF176'));
      return true;
    },
  },

  // ===================================================================== SOMBRA
  ninja: {
    pierceMaterials: ['wood', 'glass', 'ice'],
    onLaunch(bird, s) {
      burst(s, 'dust', bird.x, bird.y, 8, 0x5c4f7a);
      bird.flashRing(0xb388ff, 0.7);
    },
    onUpdate(bird, time) {
      const s = bird.scene;
      const d = bird._dash;
      if (d && !d.done) {
        // imágenes residuales (afterimages) durante el acelerón
        const im = s.add.image(bird.sprite.x, bird.sprite.y, bird.sprite.texture.key).setOrigin(bird.sprite.originX, bird.sprite.originY).setScale(bird.sprite.scaleX, bird.sprite.scaleY).setRotation(bird.sprite.rotation).setDepth(DEPTHS.bird - 0.5).setTintFill(0x7e57c2).setAlpha(0.55);
        s.tweens.add({ targets: im, alpha: 0, duration: 260, onComplete: () => im.destroy() });
        return;
      }
      trail(bird, 160, (s2, x, y) => burst(s2, 'dust', x, y, 1, 0x6a5a8a));
    },
    activate(bird, s) {
      const T = TUNING.ninja;
      const v = bird.body.velocity;
      const sp = Math.hypot(v.x, v.y);
      const dir = sp > 1 ? { x: v.x / sp, y: v.y / sp } : { x: 1, y: 0 };
      bird._dash = { dir, steps: T.steps, done: false, cut: 0 };
      bird.piercing = true;
      bird.damageMult *= T.damageBoost;
      bird.body.ignoreGravity = true;
      M().Body.setVelocity(bird.body, { x: dir.x * T.speed, y: dir.y * T.speed });
      M().Body.setAngle(bird.body, Math.atan2(dir.y, dir.x));
      M().Body.setAngularVelocity(bird.body, 0);
      AudioManager.play('ability_ninja');
      burst(s, 'dust', bird.x, bird.y, 10, 0x4a3f66);
      const sl = s.add.image(bird.x + dir.x * 40, bird.y + dir.y * 40, 'fx_bird_slash').setDepth(DEPTHS.fx).setRotation(Math.atan2(dir.y, dir.x)).setScale(1.1, 0.8).setBlendMode('ADD');
      s.tweens.add({ targets: sl, alpha: 0, scaleX: 1.8, duration: 260, onComplete: () => sl.destroy() });
      return true;
    },
    onStep(bird) {
      const d = bird._dash;
      if (!d || d.done) return;
      d.steps--;
      if (d.steps <= 0 || d.stopped) return endDash(bird, !d.stopped);
      const T = TUNING.ninja;
      if (bird.body.isSleeping) M().Sleeping.set(bird.body, false);
      M().Body.setVelocity(bird.body, { x: d.dir.x * T.speed, y: d.dir.y * T.speed });
    },
    onImpact(bird, vRel, other) {
      const d = bird._dash;
      if (!d || d.done || !other) return;
      const pierceable = other.kind === 'block' && bird.piercing && (bird.pierceMaterials || []).includes(other.material) && !other.invulnerable;
      if (!pierceable) {
        // piedra, metal, enemigos o suelo: el acelerón termina (rebota con normalidad)
        d.stopped = true;
        burst(bird.scene, 'spark', bird.x, bird.y, 6, 0xd1c4e9);
      }
    },
    onPierce(bird, block) {
      const s = bird.scene;
      const d = bird._dash;
      if (d) d.cut++;
      AudioManager.play('ninja_slash', { minGap: 0.03 });
      const a = (d ? Math.atan2(d.dir.y, d.dir.x) : 0) + Math.PI / 2 + (Math.random() - 0.5) * 0.6;
      // INTEGRACIÓN 2.0: el corte se dibuja sobre el bloque atravesado (entre él y el pájaro)
      const sx = block && Number.isFinite(block.x) ? (block.x + bird.x) / 2 : bird.x;
      const sy = block && Number.isFinite(block.y) ? (block.y + bird.y) / 2 : bird.y;
      const sl = s.add.image(sx, sy, 'fx_bird_slash').setDepth(DEPTHS.fx + 1).setRotation(a).setScale(0.9, 0.7).setBlendMode('ADD');
      s.tweens.add({ targets: sl, alpha: 0, scaleX: 1.4, duration: 240, onComplete: () => sl.destroy() });
      burst(s, 'spark', bird.x, bird.y, 4, 0xe1d5ff);
      // durante el acelerón no pierde velocidad (onStep la mantiene); después, como Rayo
      if (!d || d.done) {
        const b = bird.body;
        M().Body.setVelocity(b, { x: b.velocity.x * 0.92, y: b.velocity.y * 0.92 });
      }
      return true;
    },
    onFinish(bird) {
      if (bird._dash && !bird._dash.done) bird._dash.done = true;
    },
  },

  // ===================================================================== ÓRBITA
  gravity: {
    onLaunch(bird, s) {
      ring(s, bird.x, bird.y, 0xb388ff, 1.3, 420);
      ring(s, bird.x, bird.y, 0xd1c4e9, 0.9, 320);
    },
    onUpdate(bird) {
      const w = bird._well;
      if (w && !w.done) {
        if (w.vortex) w.vortex.setPosition(w.x, w.y);
        return;
      }
      trail(bird, 150, (s, x, y) => {
        const im = s.add.image(x, y, 'fx_bird_moon').setDepth(DEPTHS.fx - 1).setScale(0.5).setBlendMode('ADD');
        s.tweens.add({ targets: im, alpha: 0, scale: 0.1, duration: 600, onComplete: () => im.destroy() });
      });
    },
    activate(bird, s) {
      const T = TUNING.gravity;
      const x = bird.x,
        y = bird.y;
      // el pájaro flota en el centro del agujero (sin hielo) hasta que el agujero se cierra (por pasos
      // de física, no por reloj: así coincide siempre con la atracción) y luego cae suavemente
      bird.freeze(60000, { visual: false, resume: 0.15 });
      bird._well = { x, y, steps: T.steps, done: false, moved: 0 };
      const w = bird._well;
      w.halo = s.add.image(x, y, 'fx_ring').setDepth(DEPTHS.fx - 2).setTint(0x7e57c2).setAlpha(0.35).setScale((T.radius * 2) / 128);
      w.vortex = s.add.image(x, y, 'fx_bird_vortex').setDepth(DEPTHS.bird - 1).setBlendMode('ADD').setScale(0.1).setAlpha(0.95);
      s.tweens.add({ targets: w.vortex, scale: (T.radius * 1.1) / 192, duration: 300, ease: 'Back.easeOut' });
      w.spin = s.time.addEvent({
        delay: 16,
        loop: true,
        callback: () => {
          if (w.vortex && w.vortex.scene) w.vortex.angle -= 9;
        },
      });
      // ondas que se cierran hacia el centro (se ve que "atrae")
      for (let i = 0; i < 4; i++) {
        s.time.delayedCall(i * 450, () => {
          if (w.done) return;
          const r = s.add.image(x, y, 'fx_ring').setDepth(DEPTHS.fx).setTint(0xb388ff).setAlpha(0).setScale((T.radius * 2) / 128);
          s.tweens.add({ targets: r, scale: 0.2, alpha: { from: 0.7, to: 0 }, duration: 520, ease: 'Quad.easeIn', onComplete: () => r.destroy() });
        });
      }
      AudioManager.play('ability_gravity');
      if (s.destruction) s.destruction.wakeAll();
      return true;
    },
    onStep(bird, s) {
      const w = bird._well;
      if (!w || w.done) return;
      w.steps--;
      if (w.steps <= 0) {
        // fuera del paso de física: daños y efectos del derrumbe
        if (s.api && s.api.defer) s.api.defer(() => endWell(bird, s, true));
        else s.time.delayedCall(0, () => endWell(bird, s, true));
        w.steps = Infinity;
        return;
      }
      const T = TUNING.gravity;
      const Body = M().Body;
      const Sleeping = M().Sleeping;
      const list = [...liveBlocks(s), ...liveEnemies(s).filter((e) => e.kind !== 'boss')];
      for (const e of list) {
        const b = e.body;
        if (b.isStatic || b.isSensor) continue;
        const dx = w.x - b.position.x,
          dy = w.y - b.position.y;
        const d = Math.hypot(dx, dy);
        if (d > T.radius || d < 6) continue;
        const f = e.kind === 'block' ? (PULL_BY_MATERIAL[e.material] ?? 0.6) : 0.75;
        const a = T.pull * f * (0.4 + 0.6 * (1 - d / T.radius));
        if (b.isSleeping) Sleeping.set(b, false);
        let vx = (b.velocity.x + (dx / d) * a) * 0.975;
        let vy = (b.velocity.y + (dy / d) * a) * 0.975;
        const sp = Math.hypot(vx, vy);
        if (sp > T.maxSpeed) {
          vx *= T.maxSpeed / sp;
          vy *= T.maxSpeed / sp;
        }
        Body.setVelocity(b, { x: vx, y: vy });
        Body.setAngularVelocity(b, b.angularVelocity * 0.98 + 0.002);
        w.moved++;
      }
    },
    onFinish(bird, s) {
      if (bird._well && !bird._well.done) endWell(bird, s, false);
    },
  },

  // ===================================================================== COMETA
  meteor: {
    baseDamageMult: 1.15,
    onLaunch(bird, s) {
      burst(s, 'fire', bird.x, bird.y, 10, 0xff9100);
      burst(s, 'dust', bird.x, bird.y, 6, 0x8d6e63);
    },
    onUpdate(bird, time) {
      const s = bird.scene;
      const m = bird._meteor;
      if (m && m.armed) {
        burst(s, 'fire', bird.x, bird.y - bird.radius * 0.6, 3, 0xff9100);
        if (Math.random() < 0.5) {
          const im = s.add.image(bird.x + (Math.random() - 0.5) * 20, bird.y - 20, 'fx_bird_ember').setDepth(DEPTHS.bird - 1).setBlendMode('ADD').setScale(1.4);
          s.tweens.add({ targets: im, y: im.y - 60, alpha: 0, scale: 0.4, duration: 380, onComplete: () => im.destroy() });
        }
        // por si no choca con nada: explota igualmente (nunca se "pierde" la habilidad)
        if (now(s) - m.t > TUNING.meteor.fuseMs || bird.y > GROUND_Y - bird.radius - 3) meteorBoom(bird, s);
        return;
      }
      trail(bird, 90, (s2, x, y) => {
        const im = s2.add.image(x, y, 'fx_bird_ember').setDepth(DEPTHS.fx - 1).setBlendMode('ADD').setScale(0.7);
        s2.tweens.add({ targets: im, y: y - 18, alpha: 0, scale: 0.2, duration: 500, onComplete: () => im.destroy() });
      });
    },
    activate(bird, s) {
      const T = TUNING.meteor;
      const v = bird.body.velocity;
      bird._meteor = { armed: true, t: now(s), exploded: false };
      bird.damageMult *= 1.2;
      M().Body.setVelocity(bird.body, { x: v.x * 0.15, y: Math.max(T.diveSpeed, v.y) });
      M().Body.setAngle(bird.body, Math.PI / 2 - 0.2);
      M().Body.setAngularVelocity(bird.body, 0);
      AudioManager.play('ability_meteor');
      flash(s, bird.x, bird.y, 0xffab40, 1.6, 260);
      bird.flashRing(0xff9100, 1.4);
      burst(s, 'fire', bird.x, bird.y, 16, 0xff6d00);
      return true;
    },
    onImpact(bird, vRel, other) {
      const m = bird._meteor;
      if (!m || !m.armed || !other) return;
      m.armed = false;
      const s = bird.scene;
      // estamos dentro del paso de física: la explosión, justo después
      if (s.api && s.api.defer) s.api.defer(() => meteorBoom(bird, s));
      else s.time.delayedCall(0, () => meteorBoom(bird, s));
    },
  },
};

function endDash(bird, keepSpeed) {
  const d = bird._dash;
  if (!d || d.done) return;
  d.done = true;
  const T = TUNING.ninja;
  if (bird.body) {
    bird.body.ignoreGravity = !!bird.frozenUntil;
    if (keepSpeed) M().Body.setVelocity(bird.body, { x: d.dir.x * T.exitSpeed, y: d.dir.y * T.exitSpeed });
  }
  bird.damageMult /= T.damageBoost;
  const s = bird.scene;
  s.time.delayedCall(100, () => (bird.piercing = false));
  if (d.cut >= 2) label(s, bird.x, bird.y - 50, `¡${d.cut} cortes!`, '#D1C4E9');
}


// Animaciones genéricas de enemigos (EXPANSIÓN 2.0). Funcionan con cualquier Enemy/Boss porque
// solo tocan su sprite (escala relativa a enemy.baseScale). Dueño: agente enemies.
//   appear(enemy, {from:'pop'|'ground'|'sky'|'portal', duration})  aparición
//   moveSquash(enemy)          aplastamiento al dar un salto/paso
//   lunge(enemy, dirX, dist)   embestida de ataque (ida y vuelta)
//   hurtFlash(enemy, color)    destello al recibir daño
//   stunStars(enemy, ms)       estrellitas girando sobre la cabeza
//   defeat(enemy)              animación de derrota (la misma que v1: aplastar y desvanecer)
//   --- añadidas por el agente enemies (todas solo visuales) ---
//   crouch(enemy, ms)          agacharse antes de saltar (aviso de movimiento)
//   cast(enemy, color, ms)     brillo/aura de "lanzar hechizo" (aviso de ataque)
//   pulse(scene, x, y, radius, color, ms)   onda expansiva (curación, magia, temblor)
//   beam(scene, x1, y1, x2, y2, color, ms)  rayo que une dos puntos (escudero, mago)
//   shake(enemy, ms, amp)      tiritar en el sitio (mecha encendida, enfado)
//   fadeTo(enemy, alpha, ms)   cambia enemy.visualAlpha suavemente (camuflaje)
//   jumpUp(enemy, height, ms)  saltito visual (sin mover el cuerpo): asomarse, celebrar
// Todas devuelven el tween principal (o null). Ninguna toca el cuerpo físico.

import { DEPTHS } from '../config/constants.js';

const sc = (e) => e.baseScale || e.sprite.scaleX || 1;

export function appear(enemy, { from = 'pop', duration = 420 } = {}) {
  const s = enemy.scene;
  const sp = enemy.sprite;
  if (!sp || !sp.scene) return null;
  const k = sc(enemy);
  if (from === 'portal' || from === 'pop') {
    if (s.destruction) s.destruction.burst('dust', enemy.x, enemy.y, 10, 0xc9b3f5);
    const ring = s.add.image(enemy.x, enemy.y, 'fx_ring').setDepth(DEPTHS.fx).setScale(0.2).setTint(from === 'portal' ? 0x7c4dff : 0xffffff);
    s.tweens.add({ targets: ring, scale: (enemy.radius / 50) * 1.4, alpha: 0, duration: 500, onComplete: () => ring.destroy() });
    sp.setScale(0.01);
    return s.tweens.add({ targets: sp, scaleX: k, scaleY: k, duration, ease: 'Back.easeOut' });
  }
  const dy = from === 'sky' ? -260 : 60;
  sp.setAlpha(0);
  enemy.animOffsetY = dy;
  return s.tweens.add({ targets: enemy, animOffsetY: 0, duration, ease: from === 'sky' ? 'Bounce.easeOut' : 'Back.easeOut', onStart: () => sp.setAlpha(1) });
}

export function moveSquash(enemy, amount = 0.18) {
  const s = enemy.scene;
  enemy.squash = Math.max(enemy.squash || 0, 0.6);
  const k = sc(enemy);
  return s.tweens.add({ targets: enemy.sprite, scaleX: k * (1 + amount), scaleY: k * (1 - amount), duration: 90, yoyo: true });
}

export function lunge(enemy, dirX = -1, dist = 40, duration = 160) {
  const s = enemy.scene;
  const o = { v: 0 };
  return s.tweens.add({
    targets: o,
    v: 1,
    duration,
    yoyo: true,
    ease: 'Quad.easeOut',
    onUpdate: () => (enemy.animOffsetX = dirX * dist * o.v),
    onComplete: () => (enemy.animOffsetX = 0),
  });
}

export function hurtFlash(enemy, color = 0xffffff, ms = 80) {
  const sp = enemy.sprite;
  if (!sp || !sp.scene) return null;
  sp.setTintFill(color);
  enemy.scene.time.delayedCall(ms, () => {
    if (!enemy.dead && sp.scene) sp.clearTint();
  });
  return null;
}

export function stunStars(enemy, ms = 1500) {
  const s = enemy.scene;
  const stars = [];
  for (let i = 0; i < 3; i++) stars.push(s.add.image(enemy.x, enemy.y, 'particle_star').setDepth(DEPTHS.fx).setScale(0.55));
  const t0 = s.gameTime || 0;
  const follow = () => {
    if (enemy.dead || !enemy.sprite.scene) return end();
    const t = ((s.gameTime || 0) - t0) / 1000;
    stars.forEach((st, i) => {
      const a = t * 5 + (i * Math.PI * 2) / 3;
      st.setPosition(enemy.x + Math.cos(a) * enemy.radius * 0.8, enemy.y - enemy.radius * 1.25 + Math.sin(a) * enemy.radius * 0.25);
    });
  };
  const end = () => {
    s.events.off('postupdate', follow);
    stars.forEach((st) => st.scene && st.destroy());
  };
  s.events.on('postupdate', follow);
  s.time.delayedCall(ms, end);
  enemy.scene.events.once('shutdown', end);
  return null;
}

export function defeat(enemy) {
  const s = enemy.sprite;
  return enemy.scene.tweens.add({
    targets: s,
    scaleX: s.scaleX * 1.4,
    scaleY: s.scaleY * 0.4,
    alpha: 0,
    duration: 220,
    ease: 'Back.easeIn',
    onComplete: () => s.destroy(),
  });
}

export function crouch(enemy, ms = 260) {
  const s = enemy.scene;
  const sp = enemy.sprite;
  if (!sp || !sp.scene) return null;
  const k = sc(enemy);
  return s.tweens.add({ targets: sp, scaleX: k * 1.2, scaleY: k * 0.78, duration: ms / 2, yoyo: true, ease: 'Quad.easeOut' });
}

export function cast(enemy, color = 0xb388ff, ms = 600) {
  const s = enemy.scene;
  const r = enemy.radius || 30;
  const glow = s.add.image(enemy.x, enemy.y, 'fx_flash').setDepth(DEPTHS.enemies - 1).setBlendMode('ADD').setTint(color).setAlpha(0);
  glow.setScale((r * 3) / 128);
  const follow = () => glow.scene && !enemy.dead && glow.setPosition(enemy.x, enemy.y);
  s.events.on('postupdate', follow);
  return s.tweens.add({
    targets: glow,
    alpha: { from: 0, to: 0.9 },
    scale: (r * 4) / 128,
    duration: ms / 2,
    yoyo: true,
    onComplete: () => {
      s.events.off('postupdate', follow);
      glow.destroy();
    },
  });
}

export function pulse(scene, x, y, radius = 200, color = 0x8bff8b, ms = 650) {
  const ring = scene.add.image(x, y, 'fx_ring').setDepth(DEPTHS.fx).setTint(color).setScale(0.1).setAlpha(0.95);
  scene.tweens.add({ targets: ring, scale: (radius * 2) / 128, alpha: 0, duration: ms, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
  const fill = scene.add.circle(x, y, radius, color, 0.18).setDepth(DEPTHS.fx - 1).setScale(0.1);
  return scene.tweens.add({ targets: fill, scale: 1, alpha: 0, duration: ms * 1.1, ease: 'Cubic.easeOut', onComplete: () => fill.destroy() });
}

export function beam(scene, x1, y1, x2, y2, color = 0x80d8ff, ms = 450) {
  const g = scene.add.graphics().setDepth(DEPTHS.fx);
  const o = { t: 0 };
  return scene.tweens.add({
    targets: o,
    t: 1,
    duration: ms,
    onUpdate: () => {
      g.clear();
      const a = 1 - o.t;
      const grow = Math.min(1, o.t * 3);
      const ex = x1 + (x2 - x1) * grow,
        ey = y1 + (y2 - y1) * grow;
      g.lineStyle(14, color, 0.35 * a).lineBetween(x1, y1, ex, ey);
      g.lineStyle(5, 0xffffff, 0.9 * a).lineBetween(x1, y1, ex, ey);
    },
    onComplete: () => g.destroy(),
  });
}

export function shake(enemy, ms = 600, amp = 4) {
  const s = enemy.scene;
  const o = { t: 0 };
  return s.tweens.add({
    targets: o,
    t: 1,
    duration: ms,
    onUpdate: () => (enemy.animOffsetX = Math.sin(o.t * ms * 0.09) * amp),
    onComplete: () => (enemy.animOffsetX = 0),
  });
}

export function fadeTo(enemy, alpha = 1, ms = 400) {
  if (enemy._fadeTween) enemy._fadeTween.stop();
  enemy._fadeTween = enemy.scene.tweens.add({ targets: enemy, visualAlpha: alpha, duration: ms, ease: 'Sine.easeInOut', onComplete: () => (enemy._fadeTween = null) });
  return enemy._fadeTween;
}

export function jumpUp(enemy, height = 24, ms = 320) {
  const s = enemy.scene;
  const o = { v: 0 };
  return s.tweens.add({
    targets: o,
    v: 1,
    duration: ms,
    onUpdate: () => (enemy.animOffsetY = -Math.sin(o.v * Math.PI) * height),
    onComplete: () => (enemy.animOffsetY = 0),
  });
}

export default { appear, moveSquash, lunge, hurtFlash, stunStars, defeat, crouch, cast, pulse, beam, shake, fadeTo, jumpUp };

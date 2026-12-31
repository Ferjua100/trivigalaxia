// HABILIDADES de pájaro 3.0 (dueño: agente "pickups"): el pájaro secreto FÉNIX (textura bird_phoenix).
// Formato en entities/abilities/core.js / expansion.js.
//
//   phoenix (Fénix)  RENACER — una vez por lanzamiento:
//     · AUTOMÁTICO: cuando el Fénix se queda quieto tras chocar (iba a desaparecer), arde, deja un fogonazo
//       que daña lo que tiene cerca y RENACE de sus cenizas: sale disparado otra vez, él solo, hacia el
//       enemigo más cercano (o hacia delante si no queda ninguno a tiro). El segundo vuelo pega un 25 % más.
//     · AL TOCAR la pantalla en pleno vuelo: renace en ese mismo instante, desde el aire (sirve para
//       corregir un tiro que se iba largo o corto).
//     No renace si sale del mundo. Gancho nuevo de Bird.js: onBeforeFinish(bird, scene) → true = "aún no".
//   Equilibrio: golpe normal (como Rojo); su fuerza está en tener DOS vuelos. No atraviesa nada.

import AudioManager from '../../core/AudioManager.js';
import { PHYS, GROUND_Y, WORLD_W, DEPTHS } from '../../config/constants.js';

const M = () => Phaser.Physics.Matter.Matter;

export const PHOENIX = {
  burstRadius: 150,
  burstForce: 13,
  burstDamage: 50,
  rebornMult: 1.25,
  maxSpeed: 24,
  minSteps: 34,
  maxSteps: 84,
  colors: [0xff5252, 0xffab40, 0xffee58, 0x69f0ae, 0x40c4ff, 0xb388ff],
};

/** Velocidad balística (px/paso) para llegar de (x0,y0) a (x1,y1) con la gravedad del nivel */
export function ballistic(scene, x0, y0, x1, y1) {
  const grav = scene.gravity || { x: 0, y: PHYS.gravityY };
  const g = (grav.y ?? PHYS.gravityY) * 0.001 * PHYS.fixedDelta * PHYS.fixedDelta;
  const dx = x1 - x0;
  const dy = y1 - y0;
  let n = Phaser.Math.Clamp(Math.hypot(dx, dy) / 13, PHOENIX.minSteps, PHOENIX.maxSteps);
  let vx = 0;
  let vy = 0;
  for (let i = 0; i < 6; i++) {
    vx = dx / n;
    vy = dy / n - 0.5 * g * n;
    if (Math.hypot(vx, vy) <= PHOENIX.maxSpeed) break;
    n *= 1.18; // más despacio y más bombeado hasta que la velocidad sea razonable
  }
  const sp = Math.hypot(vx, vy);
  if (sp > PHOENIX.maxSpeed) {
    vx *= PHOENIX.maxSpeed / sp;
    vy *= PHOENIX.maxSpeed / sp;
  }
  return { x: vx, y: vy, steps: n };
}

function nearestEnemy(scene, x, y) {
  let best = null;
  let bd = Infinity;
  for (const e of scene.enemies || []) {
    if (!e || e.dead || !e.body) continue;
    const d = Math.hypot(e.x - x, e.y - y);
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  return best;
}

function flames(scene, x, y, r) {
  const d = scene.destruction;
  if (!d) return;
  d.burst('fire', x, y, 14, 0xff9100);
  d.burst('spark', x, y, 12, 0xffee58);
  PHOENIX.colors.forEach((c, i) => {
    const ring = scene.add.image(x, y, 'fx_ring').setDepth(DEPTHS.fx + 1).setScale(0.2).setTint(c).setBlendMode('ADD');
    scene.tweens.add({ targets: ring, scale: (r / 64) * (0.7 + i * 0.16), alpha: 0, duration: 420 + i * 60, delay: i * 35, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
  });
}

/** Renacer: fogonazo + segundo lanzamiento automático. Devuelve true si renació. */
export function rebirth(bird, scene, { auto = false } = {}) {
  if (bird.reborn || bird.state !== 'flying' || !bird.body) return false;
  const b = bird.body;
  const Body = M().Body;
  bird.reborn = true;
  bird.abilityUsed = true;
  let x = b.position.x;
  let y = Math.min(b.position.y, GROUND_Y - bird.radius - 2);
  // fogonazo: daña y empuja lo cercano (cenizas ardiendo)
  scene.destruction.explode(x, y, { radius: PHOENIX.burstRadius, force: PHOENIX.burstForce, damage: PHOENIX.burstDamage, source: 'phoenix', tint: 0xff9100, tag: { birdId: bird.id, ability: 'phoenix', entity: bird } });
  flames(scene, x, y, PHOENIX.burstRadius);
  if (auto) {
    scene.destruction.burst('dust', x, y, 10, 0x9e9e9e);
    y -= 14; // se alza de las cenizas
    Body.setPosition(b, { x, y });
  }
  // objetivo: el enemigo más cercano; si no hay, hacia delante
  const e = nearestEnemy(scene, x, y);
  let tx = e ? e.x : Math.min(WORLD_W - 80, x + 520);
  let ty = e ? e.y - (e.radius || 26) * 0.3 : GROUND_Y - 120;
  if (e && Math.hypot(tx - x, ty - y) < 90) {
    // lo tiene encima: salto corto y alto para caerle desde arriba
    ty = y - 10;
    tx = e.x;
  }
  const v = ballistic(scene, x, y, tx, ty);
  M().Sleeping.set(b, false);
  Body.setVelocity(b, { x: v.x, y: v.y });
  Body.setAngle(b, Math.atan2(v.y, v.x));
  Body.setAngularVelocity(b, 0.02);
  // relojes de fin de vuelo: empieza un vuelo nuevo
  const now = scene.gameTime ?? scene.time.now;
  bird.launchTime = now;
  bird.impacted = false;
  bird.impactTime = undefined;
  bird.slowSince = 0;
  bird.stretchUntil = now + 260;
  bird.lastTrail = { x, y };
  bird.trailColor = 0xffab40;
  bird.damageMult = (bird.baseDamageMult || 1) * (bird.powered ? 1.2 : 1) * PHOENIX.rebornMult;
  if (scene.currentBird === bird && scene.flightStart != null) scene.flightStart = now;
  scene.quietSince = 0;
  // aura de fuego arcoíris durante el segundo vuelo
  bird.sprite.setTint(0xffe0b2);
  scene.time.delayedCall(240, () => bird.sprite && bird.sprite.active && bird.sprite.clearTint());
  bird.flashRing(0xffd54f, 2.2);
  AudioManager.play('pk_rebirth');
  if (scene.api && scene.api.floatText) scene.api.floatText(x, y - 60, '¡Renace!', { color: '#FFD54F', size: 40 });
  if (auto && scene.systems) scene.systems.call('onAbility', bird, 'phoenix');
  return true;
}

export default {
  phoenix: {
    activate(bird, scene) {
      return rebirth(bird, scene, { auto: false });
    },
    onLaunch(bird, scene) {
      scene.destruction.burst('fire', bird.x, bird.y, 6, 0xffab40);
    },
    /** Bird.update: iba a terminar (parado o rodando) → renace y sigue volando */
    onBeforeFinish(bird, scene) {
      if (bird.reborn || bird.abilityUsed) return false;
      return rebirth(bird, scene, { auto: true });
    },
    onUpdate(bird, time) {
      // brasas de colores mientras vuela (más tras renacer)
      if (time < (bird.nextEmberAt || 0) || bird.impacted) return;
      bird.nextEmberAt = time + (bird.reborn ? 55 : 110);
      const s = bird.scene;
      if (!s.textures.exists('fx_bird_ember')) return;
      const c = PHOENIX.colors[(bird.emberN = (bird.emberN || 0) + 1) % PHOENIX.colors.length];
      const im = s.add.image(bird.x + (Math.random() - 0.5) * 14, bird.y + (Math.random() - 0.5) * 14, 'fx_bird_ember').setDepth(DEPTHS.bird - 0.4).setBlendMode('ADD').setTint(bird.reborn ? c : 0xffab40).setScale(0.75);
      s.tweens.add({ targets: im, alpha: 0, scale: 0.15, y: im.y - 18, duration: 420, onComplete: () => im.destroy() });
    },
  },
};

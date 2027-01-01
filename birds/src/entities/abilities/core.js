// Las 6 habilidades de la v1 (comportamiento IDÉNTICO al Bird.js original), en formato de registro.
// Formato de una habilidad (EXPANSIÓN 2.0, ver entities/abilities/index.js):
//   { activate(bird, scene) → bool,  onImpact?(bird, vRel, other, point), onUpdate?(bird, time, dt),
//     onLaunch?(bird), baseDamageMult?: number, pierceMaterials?: string[] }

import AudioManager from '../../core/AudioManager.js';

const M = () => Phaser.Physics.Matter.Matter;

export default {
  // Rojo: un "grito" de plumas (sin efecto en el juego). También es el respaldo de ids desconocidos.
  none: {
    activate(bird, s) {
      s.destruction.burst('feather', bird.x, bird.y, 6, bird.def.color);
      bird.flashRing(0xffffff, 0.8);
      AudioManager.play('whoosh', { intensity: 0.4 });
      return true;
    },
  },

  // Rayo: acelera y atraviesa madera/cristal/hielo durante un instante
  speed: {
    activate(bird, s) {
      const b = bird.body;
      const v = b.velocity;
      const sp = Math.hypot(v.x, v.y) || 1;
      const target = Math.min(34, Math.max(sp * 1.9, 26));
      M().Body.setVelocity(b, { x: (v.x / sp) * target, y: (v.y / sp) * target });
      bird.piercing = true;
      bird.damageMult *= 1.3;
      s.time.delayedCall(1300, () => (bird.piercing = false));
      bird.flashRing(0xfff176);
      s.destruction.burst('spark', bird.x, bird.y, 14, 0xfff176);
      AudioManager.play('ability');
      return true;
    },
  },

  // Trío: se divide en 3 pájaros
  split: {
    activate(bird, s) {
      const v = bird.body.velocity;
      const ang = Math.atan2(v.y, v.x);
      const sp = Math.hypot(v.x, v.y);
      const BirdClass = bird.constructor;
      for (const d of [-0.2, 0.2]) {
        const child = new BirdClass(s, bird.id, bird.x, bird.y, { clone: true, radius: bird.radius * 0.9 });
        child.powered = bird.powered;
        child.damageMult = bird.damageMult;
        child.launch(Math.cos(ang + d) * sp, Math.sin(ang + d) * sp, bird.x, bird.y + d * 30);
        child.abilityUsed = true;
        if (s.registerExtraBird) s.registerExtraBird(child);
      }
      bird.flashRing(0x90caf9);
      s.destruction.burst('feather', bird.x, bird.y, 8, bird.def.color);
      AudioManager.play('whoosh');
      return true;
    },
  },

  // Bum: explosión radial (tap, o automática 2 s tras el primer impacto)
  explode: {
    activate(bird) {
      bird.detonate();
      return true;
    },
    onFirstImpact(bird, s) {
      s.time.delayedCall(2000, () => {
        if (bird.state === 'flying' && !bird.abilityUsed) {
          bird.abilityUsed = true;
          bird.detonate();
        }
      });
    },
  },

  // Giro: media vuelta invirtiendo vx
  boomerang: {
    activate(bird, s) {
      const b = bird.body;
      const v = b.velocity;
      const vx = Math.abs(v.x) < 4 ? -Math.sign(v.x || 1) * 10 : -v.x * 1.2;
      M().Body.setVelocity(b, { x: vx, y: Math.min(v.y, 0) - 3 });
      M().Body.setAngularVelocity(b, -0.4);
      bird.flashRing(0xa5d6a7);
      s.destruction.burst('feather', bird.x, bird.y, 10, bird.def.color);
      AudioManager.play('whoosh');
      return true;
    },
  },

  // Áureo: daño x2 siempre + onda de choque dorada al tocar
  legendary: {
    baseDamageMult: 2,
    activate(bird, s) {
      s.destruction.explode(bird.x, bird.y, { radius: 280, force: 30, damage: 110, source: 'legendary', tint: 0xffd54f, tag: { birdId: bird.id, ability: 'legendary' } });
      bird.flashRing(0xffd54f, 2.4);
      return true;
    },
  },
};

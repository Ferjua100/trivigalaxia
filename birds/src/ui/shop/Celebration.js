// Efectos de CELEBRACIÓN (compras, premios, secretos): confeti, rayos giratorios y destellos.
// Celebration.confetti(scene, x, y, {n, depth}) · Celebration.rays(scene, x, y, {r, color, depth}) → Graphics
// Celebration.sparkles(scene, x, y, {n, r, depth})

import PlaceholderFactory from '../../core/PlaceholderFactory.js';

const PARTY = [0xff5252, 0xffd54f, 0x69f0ae, 0x40c4ff, 0xb388ff, 0xff80ab];

const Celebration = {
  confetti(scene, x, y, { n = 60, depth = 2000, spread = 520, parent = null } = {}) {
    const key = PlaceholderFactory.ensure(scene, scene.textures.exists('fx_cos_rect') ? 'fx_cos_rect' : 'particle_spark');
    const em = scene.add.particles(x, y, key, {
      speed: { min: 260, max: spread + 300 },
      angle: { min: 200, max: 340 },
      lifespan: 1700,
      gravityY: 700,
      rotate: { start: 0, end: 720 },
      scale: { start: 14 / (scene.textures.get(key).getSourceImage().width || 14), end: 8 / (scene.textures.get(key).getSourceImage().width || 14) },
      tint: PARTY,
      alpha: { start: 1, end: 0.3 },
      emitting: false,
    });
    em.setDepth(depth);
    if (em.setScrollFactor) em.setScrollFactor(0);
    if (parent) parent.add(em);
    em.explode(n);
    scene.time.delayedCall(2000, () => em.active && em.destroy());
    return em;
  },

  rays(scene, x, y, { r = 220, color = 0xffe082, alpha = 0.45, depth = 0, n = 12 } = {}) {
    const g = scene.add.graphics({ x, y }).setDepth(depth);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      g.fillStyle(color, alpha).slice(0, 0, r, a, a + Math.PI / n, false).fillPath();
    }
    scene.tweens.add({ targets: g, angle: 360, duration: 14000, repeat: -1 });
    return g;
  },

  sparkles(scene, x, y, { n = 16, r = 120, depth = 2000, tint = [0xffffff, 0xfff59d] } = {}) {
    const key = PlaceholderFactory.ensure(scene, 'particle_star');
    const em = scene.add.particles(x, y, key, {
      speed: { min: 60, max: r * 2 },
      lifespan: 900,
      scale: { start: 0.9, end: 0 },
      tint,
      blendMode: 'ADD',
      emitting: false,
    });
    em.setDepth(depth);
    em.explode(n);
    scene.time.delayedCall(1200, () => em.active && em.destroy());
    return em;
  },
};

export default Celebration;
export { Celebration };

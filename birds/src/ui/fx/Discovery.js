// EFECTOS DE DESCUBRIMIENTO reutilizables (3.0, agente scenery). Todos se limpian solos.
//
//   import { Discovery } from '../ui/fx/index.js';
//   Discovery.burst(scene, x, y, { color: 0xffd54f });            // rayos + onda + estrellas
//   Discovery.reveal(scene, sprite, { color });                    // el objeto aparece con un «¡tachán!»
//   Discovery.banner(scene, '¡Nivel secreto descubierto!', { sub: 'El árbol hueco', icon: 'icon_secret_level' });
//   Discovery.flyTo(scene, {x, y}, {x, y}, { key: 'obj_key', onArrive });   // algo vuela hasta el HUD / la colección
//   Discovery.beam(scene, x, y, { color, ms });                    // columna de luz que marca un sitio
//   const h = Discovery.shine(scene, sprite, { color }); h.destroy();   // halo giratorio permanente
//   Discovery.fireworks(scene, { count: 6, colors: [...] });       // fuegos artificiales (victorias)
// Opciones comunes: depth, scrollFactor (0 = pegado a la pantalla), sound (false = sin sonido).

import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import AudioManager from '../../core/AudioManager.js';
import { DEPTHS, GAME_W, GAME_H, FONTS } from '../../config/constants.js';

const ensure = (scene, ...keys) => keys.forEach((k) => PlaceholderFactory.ensure(scene, k));
const alive = (scene) => scene && scene.sys && scene.sys.isActive && (scene.sys.isActive() || scene.sys.isPaused());

function place(obj, o) {
  obj.setDepth(o.depth ?? DEPTHS.fx + 2);
  if (o.scrollFactor != null) obj.setScrollFactor(o.scrollFactor);
  return obj;
}

const Discovery = {
  /** Rayos giratorios + onda expansiva + estrellas. size = radio aproximado en px */
  burst(scene, x, y, o = {}) {
    ensure(scene, 'sc_burst', 'sc_ring', 'sc_star4');
    const color = o.color ?? 0xffd54f;
    const size = o.size ?? 150;
    if (o.sound !== false) AudioManager.play('sc_discover');
    const rays = place(scene.add.image(x, y, 'sc_burst').setBlendMode('ADD').setTint(color).setScale(0.1).setAlpha(0.9), o);
    scene.tweens.add({ targets: rays, scale: (size * 2.6) / 512, angle: 90, duration: 420, ease: 'Cubic.easeOut' });
    scene.tweens.add({ targets: rays, alpha: 0, angle: 150, delay: 420, duration: o.hold ?? 520, onComplete: () => rays.destroy() });
    const ring = place(scene.add.image(x, y, 'sc_ring').setBlendMode('ADD').setTint(color).setScale(0.15), o);
    scene.tweens.add({ targets: ring, scale: (size * 2.2) / 256, alpha: 0, duration: 620, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
    const em = place(
      scene.add.particles(x, y, 'sc_star4', {
        speed: { min: size * 0.9, max: size * 2.4 },
        lifespan: { min: 500, max: 900 },
        scale: { start: 0.7, end: 0 },
        rotate: { min: 0, max: 360 },
        tint: [color, 0xffffff],
        blendMode: 'ADD',
        gravityY: 220,
        emitting: false,
      }),
      o,
    );
    em.explode(o.stars ?? 16);
    scene.time.delayedCall(1000, () => em.destroy());
    return rays;
  },

  /** Hace aparecer `target` (cualquier objeto con scale/alpha) con rebote, destello y estrellas */
  reveal(scene, target, o = {}) {
    if (!target) return null;
    const sx = target.scaleX;
    const sy = target.scaleY;
    target.setScale(0).setAlpha(1).setVisible(true);
    this.burst(scene, target.x, target.y, { depth: (target.depth ?? DEPTHS.fx) - 0.5, size: Math.max(80, (target.displayHeight || 100) * 0.9), ...o });
    scene.tweens.add({ targets: target, scaleX: sx, scaleY: sy, duration: o.ms ?? 480, delay: 120, ease: 'Back.easeOut', onComplete: o.onComplete });
    return target;
  },

  /**
   * Rótulo de descubrimiento que entra, espera y se va (pegado a la pantalla).
   * o: {sub, icon (clave de textura), color (cinta), y, hold (ms), onDone}
   */
  banner(scene, text, o = {}) {
    ensure(scene, 'sc_burst', 'sc_star4');
    const color = o.color ?? 0x7e57c2;
    const y = o.y ?? 230;
    const root = scene.add.container(GAME_W / 2, y).setDepth(o.depth ?? DEPTHS.toast - 10).setScrollFactor(0);
    const title = scene.add
      .text(0, o.sub ? -16 : 0, text, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '50px', color: '#FFFFFF', stroke: '#2B1B4A', strokeThickness: 10, align: 'center' })
      .setOrigin(0.5);
    const sub = o.sub ? scene.add.text(0, 34, o.sub, { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '30px', color: '#FFF3B0', stroke: '#2B1B4A', strokeThickness: 7, align: 'center' }).setOrigin(0.5) : null;
    const w = Math.max(title.width, sub ? sub.width : 0) + (o.icon ? 220 : 120);
    const h = o.sub ? 132 : 96;
    const g = scene.add.graphics();
    g.fillStyle(0x000000, 0.25).fillRoundedRect(-w / 2 + 4, -h / 2 + 8, w, h, 30);
    g.fillStyle(color, 0.96).fillRoundedRect(-w / 2, -h / 2, w, h, 30);
    g.fillStyle(0xffffff, 0.16).fillRoundedRect(-w / 2 + 10, -h / 2 + 8, w - 20, h * 0.36, 20);
    g.lineStyle(5, 0xffd54f, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 30);
    const rays = scene.add.image(o.icon ? -w / 2 + 70 : 0, 0, 'sc_burst').setBlendMode('ADD').setTint(0xffe08a).setAlpha(0.5).setScale(o.icon ? 0.5 : 0.9);
    root.add([rays, g, title]);
    if (sub) root.add(sub);
    if (o.icon) {
      PlaceholderFactory.ensure(scene, o.icon);
      const ic = scene.add.image(-w / 2 + 70, 0, o.icon);
      ic.setScale(104 / Math.max(ic.width, ic.height));
      root.add(ic);
      title.x += 44;
      if (sub) sub.x += 44;
    }
    const spin = scene.tweens.add({ targets: rays, angle: 360, duration: 6000, repeat: -1 });
    root.setScale(0.2).setAlpha(0);
    if (o.sound !== false) AudioManager.play('sc_discover');
    const em = scene.add.particles(GAME_W / 2, y, 'sc_star4', {
      x: { min: -w / 2, max: w / 2 },
      y: { min: -h / 2, max: h / 2 },
      lifespan: 700,
      scale: { start: 0.6, end: 0 },
      speedY: { min: -60, max: -10 },
      tint: [0xffe08a, 0xffffff],
      blendMode: 'ADD',
      frequency: 90,
      maxAliveParticles: 10,
    });
    em.setDepth((o.depth ?? DEPTHS.toast - 10) + 1).setScrollFactor(0);
    const end = () => {
      spin.remove();
      em.destroy();
      root.destroy(true);
      if (o.onDone) o.onDone();
    };
    scene.tweens.add({
      targets: root,
      scale: 1,
      alpha: 1,
      duration: 380,
      ease: 'Back.easeOut',
      onComplete: () => scene.tweens.add({ targets: root, alpha: 0, y: y - 40, delay: o.hold ?? 1900, duration: 320, onStart: () => em.stop(), onComplete: end }),
    });
    return root;
  },

  /** Un objeto (o una estrella) vuela en arco de `from` a `to` dejando chispas; onArrive al llegar */
  flyTo(scene, from, to, o = {}) {
    ensure(scene, 'sc_star4', 'sc_soft');
    const key = o.key && scene.textures.exists(o.key) ? o.key : 'sc_star4';
    const img = place(scene.add.image(from.x, from.y, key), { depth: DEPTHS.toast - 5, ...o });
    const base = (o.size ?? 64) / Math.max(img.width, img.height);
    img.setScale(base);
    if (key === 'sc_star4') img.setBlendMode('ADD').setTint(o.color ?? 0xffd54f);
    const trail = place(
      scene.add.particles(0, 0, 'sc_soft', { follow: img, lifespan: 420, scale: { start: 0.5, end: 0 }, alpha: { start: 0.8, end: 0 }, tint: o.color ?? 0xffd54f, blendMode: 'ADD', frequency: 30, maxAliveParticles: 16 }),
      { depth: DEPTHS.toast - 6, ...o },
    );
    const st = { k: 0 };
    const mx = (from.x + to.x) / 2;
    const my = Math.min(from.y, to.y) - (o.arc ?? 160);
    scene.tweens.add({
      targets: st,
      k: 1,
      duration: o.ms ?? 750,
      ease: 'Sine.easeInOut',
      onUpdate: () => {
        const k = st.k;
        img.x = (1 - k) * (1 - k) * from.x + 2 * (1 - k) * k * mx + k * k * to.x;
        img.y = (1 - k) * (1 - k) * from.y + 2 * (1 - k) * k * my + k * k * to.y;
        img.setScale(base * (1 - 0.45 * k));
        img.angle += 6;
      },
      onComplete: () => {
        trail.destroy();
        img.destroy();
        if (o.onArrive) o.onArrive();
      },
    });
    return img;
  },

  /** Columna de luz que marca un sitio (entrada secreta, cofre). ms = 0 → permanente (devuelve {destroy}) */
  beam(scene, x, y, o = {}) {
    ensure(scene, 'sc_ray', 'sc_glow');
    const color = o.color ?? 0xfff3b0;
    const h = o.height ?? 420;
    // el haz nace estrecho en el suelo y se abre hacia arriba (textura girada 180°)
    const ray = place(scene.add.image(x, y, 'sc_ray').setOrigin(0.5, 0).setAngle(180).setBlendMode('ADD').setTint(color).setScale((o.width ?? 150) / 256, h / 512).setAlpha(0), o);
    const glow = place(scene.add.image(x, y, 'sc_glow').setBlendMode('ADD').setTint(color).setScale(1.6, 0.6).setAlpha(0), o);
    const a = o.alpha ?? 0.6;
    const t1 = scene.tweens.add({ targets: [ray, glow], alpha: a, duration: 300 });
    const t2 = scene.tweens.add({ targets: ray, scaleX: ((o.width ?? 150) / 256) * 1.25, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    let dead = false;
    const destroy = () => {
      if (dead) return;
      dead = true;
      scene.events.off('shutdown', destroy);
      t1.remove();
      t2.remove();
      if (ray.scene) ray.destroy();
      if (glow.scene) glow.destroy();
    };
    const ms = o.ms ?? 1600;
    if (ms > 0) scene.tweens.add({ targets: [ray, glow], alpha: 0, delay: ms, duration: 400, onComplete: destroy });
    scene.events.once('shutdown', destroy);
    return { ray, glow, destroy };
  },

  /** Halo giratorio detrás de un objeto (algo importante que se puede tocar). Devuelve {destroy} */
  shine(scene, target, o = {}) {
    ensure(scene, 'sc_burst');
    const size = o.size ?? Math.max(target.displayWidth || 100, target.displayHeight || 100) * 1.7;
    const img = scene.add.image(target.x, target.y, 'sc_burst').setBlendMode('ADD').setTint(o.color ?? 0xffe08a).setAlpha(o.alpha ?? 0.55).setScale(size / 512);
    img.setDepth(o.depth ?? (target.depth ?? DEPTHS.fx) - 0.5);
    if (o.scrollFactor != null) img.setScrollFactor(o.scrollFactor);
    else if (target.scrollFactorX != null) img.setScrollFactor(target.scrollFactorX, target.scrollFactorY);
    const t1 = scene.tweens.add({ targets: img, angle: 360, duration: o.spin ?? 7000, repeat: -1 });
    const t2 = scene.tweens.add({ targets: img, scale: (size / 512) * 1.15, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    let dead = false;
    const follow = () => {
      if (!dead && img.scene && target.scene) img.setPosition(target.x, target.y);
    };
    if (o.follow) scene.events.on('update', follow);
    const destroy = () => {
      if (dead) return;
      dead = true;
      scene.events.off('shutdown', destroy);
      scene.events.off('update', follow);
      t1.remove();
      t2.remove();
      if (img.scene) img.destroy();
    };
    scene.events.once('shutdown', destroy);
    return { image: img, destroy };
  },

  /** Un fuego artificial en (x, y) */
  firework(scene, x, y, o = {}) {
    ensure(scene, 'sc_firework', 'sc_glow');
    const color = o.color ?? 0xffd54f;
    const depth = o.depth ?? 3;
    const flash = scene.add.image(x, y, 'sc_glow').setBlendMode('ADD').setTint(color).setDepth(depth).setScale(0.4).setScrollFactor(o.scrollFactor ?? 0);
    scene.tweens.add({ targets: flash, scale: 3.4, alpha: 0, duration: 520, ease: 'Cubic.easeOut', onComplete: () => flash.destroy() });
    const em = scene.add.particles(x, y, 'sc_firework', {
      speed: { min: 120, max: o.power ?? 380 },
      lifespan: { min: 700, max: 1300 },
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      tint: [color, 0xffffff, color],
      blendMode: 'ADD',
      gravityY: 240,
      emitting: false,
    });
    em.setDepth(depth).setScrollFactor(o.scrollFactor ?? 0);
    em.explode(o.count ?? 26);
    if (o.sound !== false) AudioManager.play('sc_firework', { intensity: 0.7, minGap: 0.12 });
    scene.time.delayedCall(1500, () => em.destroy());
  },

  /** Varios fuegos artificiales escalonados por la parte alta de la pantalla */
  fireworks(scene, o = {}) {
    const colors = o.colors || [0xffd54f, 0xff7ab8, 0x7dd8ff, 0x9dffb0, 0xc79cff];
    const n = o.count ?? 6;
    const area = o.area || { x: 120, y: 90, w: GAME_W - 240, h: GAME_H * 0.4 };
    for (let i = 0; i < n; i++) {
      scene.time.delayedCall((o.delay ?? 0) + i * (o.gap ?? 330) + Math.random() * 120, () => {
        if (!alive(scene)) return;
        this.firework(scene, area.x + Math.random() * area.w, area.y + Math.random() * area.h, { ...o, color: colors[i % colors.length], count: o.sparks ?? 24 });
      });
    }
  },
};

export default Discovery;
export { Discovery };

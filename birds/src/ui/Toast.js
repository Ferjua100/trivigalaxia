// Aviso breve que baja desde arriba y desaparece solo.
import { GAME_W, DEPTHS, FONTS, COLORS } from '../config/constants.js';

const Toast = {
  /**
   * @param {Phaser.Scene} scene
   * @param {string} text
   * @param {object} [o] {color, duration, icon, y}
   */
  show(scene, text, o = {}) {
    const color = o.color ?? COLORS.text;
    const duration = o.duration ?? 2200;
    const y = o.y ?? 150;
    const c = scene.add.container(GAME_W / 2, -80).setDepth(DEPTHS.toast).setScrollFactor(0);
    const t = scene.add
      .text(0, 0, text, {
        fontFamily: FONTS.title,
        fontStyle: 'bold',
        fontSize: `${o.size || 36}px`,
        color: '#FFFFFF',
        align: 'center',
        wordWrap: { width: 900, useAdvancedWrap: true },
      })
      .setOrigin(0.5);
    let iconW = 0;
    let icon = null;
    if (o.icon && scene.textures.exists(o.icon)) {
      icon = scene.add.image(0, 0, o.icon);
      const src = icon.texture.getSourceImage();
      icon.setScale(52 / Math.max(src.width, src.height));
      iconW = 64;
    }
    const w = t.width + 70 + iconW;
    const h = Math.max(76, t.height + 30);
    const g = scene.add.graphics();
    g.fillStyle(0x000000, 0.25).fillRoundedRect(-w / 2, -h / 2 + 7, w, h, h / 2);
    g.fillStyle(COLORS.border, 1).fillRoundedRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8, h / 2 + 4);
    g.fillStyle(color, 1).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.fillStyle(0xffffff, 0.2).fillRoundedRect(-w / 2 + 16, -h / 2 + 6, w - 32, h * 0.3, 10);
    c.add(g);
    if (icon) {
      icon.x = -w / 2 + 40;
      t.x = iconW / 2;
      c.add(icon);
    }
    c.add(t);
    c.list.forEach((ch) => ch.setScrollFactor(0));
    scene.tweens.add({
      targets: c,
      y,
      duration: 380,
      ease: 'Back.easeOut',
      onComplete: () => {
        scene.tweens.add({ targets: c, y: -100, alpha: 0, delay: duration, duration: 300, ease: 'Back.easeIn', onComplete: () => c.destroy() });
      },
    });
    return c;
  },

  /** Retira un aviso antes de tiempo (sube y se desvanece). Seguro si ya no existe. */
  dismiss(scene, c) {
    if (!c || !c.scene) return;
    scene.tweens.killTweensOf(c);
    scene.tweens.add({ targets: c, y: -100, alpha: 0, duration: 250, ease: 'Back.easeIn', onComplete: () => c.destroy() });
  },
};

export default Toast;
export { Toast };

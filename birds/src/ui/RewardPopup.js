// Ventana de recompensas reutilizable: título, lista de premios (icono + texto) y botón.
// RewardPopup.show(scene, {title, subtitle, items:[{icon, text, color} | {birdId, skinId, text}], buttonText, onClose})

import { COLORS, FONTS } from '../config/constants.js';
import AudioManager from '../core/AudioManager.js';
import Modal from './Modal.js';
import Button from './Button.js';
import Theme from './Theme.js';
import { makeBirdPreview } from './SkinRenderer.js';

const RewardPopup = {
  show(scene, { title = '¡Premio!', subtitle = '', items = [], buttonText = '¡Genial!', ribbonColor = COLORS.ok, onClose } = {}) {
    const w = Math.max(720, Math.min(1300, items.length * 240 + 160));
    const m = Modal.open(scene, { w, h: 470, title, ribbonColor });
    const { panel } = m;
    if (subtitle) panel.add(Theme.text(scene, 0, -150, subtitle, { size: 32, color: '#5D3A1A', wrap: w - 100 }));
    const gap = 230;
    items.forEach((it, i) => {
      const x = (i - (items.length - 1) / 2) * gap;
      const c = scene.add.container(x, -10);
      const g = scene.add.graphics();
      g.fillStyle(0xffffff, 0.9).fillCircle(0, -10, 78);
      g.lineStyle(6, COLORS.border, 0.6).strokeCircle(0, -10, 78);
      c.add(g);
      if (it.birdId) c.add(makeBirdPreview(scene, 0, -10, it.birdId, it.skinId, 110));
      else if (it.icon && scene.textures.exists(it.icon)) {
        const im = scene.add.image(0, -10, it.icon);
        const src = im.texture.getSourceImage();
        im.setScale(100 / Math.max(src.width || 1, src.height || 1));
        c.add(im);
      }
      c.add(
        scene.add
          .text(0, 96, it.text || '', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '32px', color: it.color || '#2B2D42', stroke: '#FFFFFF', strokeThickness: 5, align: 'center', wordWrap: { width: 220 } })
          .setOrigin(0.5),
      );
      c.setScale(0);
      panel.add(c);
      scene.tweens.add({ targets: c, scale: 1, delay: 200 + i * 160, duration: 380, ease: 'Back.easeOut', onStart: () => AudioManager.play('coin') });
    });
    const btn = new Button(scene, 0, 175, { text: buttonText, width: 320, height: 92, color: 'ok', fontSize: 38, onClick: () => m.close(onClose) });
    panel.add(btn);
    btn.setScrollFactor(0);
    return m;
  },
};

export default RewardPopup;
export { RewardPopup };

// Panel crema con borde grueso y sombra; título opcional en una "cinta" naranja.
import { COLORS, FONTS } from '../config/constants.js';
import Theme from './Theme.js';

export default class Panel extends Phaser.GameObjects.Container {
  /**
   * @param {Phaser.Scene} scene
   * @param {number} x centro
   * @param {number} y centro
   * @param {number} w
   * @param {number} h
   * @param {object} [o] {title, ribbonColor, fixed=true, fill}
   */
  constructor(scene, x, y, w, h, o = {}) {
    super(scene, x, y);
    this.w = w;
    this.h = h;
    this.isUi = true;
    const g = scene.add.graphics();
    Theme.drawPanel(g, -w / 2, -h / 2, w, h, { fill: o.fill ?? COLORS.panel });
    this.add(g);
    this.g = g;

    if (o.title) {
      const rw = Math.min(w * 0.8, Math.max(320, o.title.length * 26 + 120));
      const rh = 84;
      const ry = -h / 2 - 8;
      const rg = scene.add.graphics();
      const col = o.ribbonColor ?? COLORS.primary;
      // colas de la cinta
      rg.fillStyle(Phaser.Display.Color.ValueToColor(col).darken(30).color, 1);
      rg.fillTriangle(-rw / 2 - 40, ry + 10, -rw / 2 + 10, ry + 10, -rw / 2 + 10, ry + rh - 4);
      rg.fillTriangle(rw / 2 + 40, ry + 10, rw / 2 - 10, ry + 10, rw / 2 - 10, ry + rh - 4);
      rg.fillStyle(COLORS.border, 1).fillRoundedRect(-rw / 2 - 5, ry - rh / 2 - 5, rw + 10, rh + 10, 22);
      rg.fillStyle(col, 1).fillRoundedRect(-rw / 2, ry - rh / 2, rw, rh, 18);
      rg.fillStyle(0xffffff, 0.3).fillRoundedRect(-rw / 2 + 10, ry - rh / 2 + 6, rw - 20, 16, 8);
      this.add(rg);
      this.titleText = scene.add
        .text(0, ry - 4, o.title, {
          fontFamily: FONTS.title,
          fontStyle: 'bold',
          fontSize: '46px',
          color: '#FFFFFF',
          stroke: '#5D3A1A',
          strokeThickness: 8,
        })
        .setOrigin(0.5);
      this.add(this.titleText);
    }

    // bloquea clics hacia lo que haya debajo
    this.setSize(w, h);
    this.setInteractive();
    this.on('pointerdown', (p, lx, ly, ev) => ev && ev.stopPropagation && ev.stopPropagation());

    if (o.fixed !== false) Theme.pin(this);
    scene.add.existing(this);
  }

  add(child) {
    super.add(child);
    if (this.scrollFactorX === 0 && child.setScrollFactor) child.setScrollFactor(0);
    return this;
  }

  /** Animación de entrada con rebote */
  popIn(delay = 0) {
    this.setScale(0.6).setAlpha(0);
    this.scene.tweens.add({ targets: this, scale: 1, alpha: 1, duration: 380, delay, ease: 'Back.easeOut' });
    return this;
  }

  popOut(onDone) {
    this.scene.tweens.add({
      targets: this,
      scale: 0.7,
      alpha: 0,
      duration: 220,
      ease: 'Back.easeIn',
      onComplete: () => {
        if (onDone) onDone();
        this.destroy();
      },
    });
  }
}

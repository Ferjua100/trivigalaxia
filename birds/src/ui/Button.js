// Botón grande y redondeado con sombra inferior, brillo, icono opcional,
// animación hover/press (1.05 / 0.95) y sonido de click.

import { FONTS } from '../config/constants.js';
import { BUTTON_COLORS } from './Theme.js';
import AudioManager from '../core/AudioManager.js';

export default class Button extends Phaser.GameObjects.Container {
  /**
   * @param {Phaser.Scene} scene
   * @param {number} x
   * @param {number} y
   * @param {object} o
   * @param {string} [o.text]
   * @param {number} [o.width=320]
   * @param {number} [o.height=96]
   * @param {string|number[]} [o.color='primary'] clave de BUTTON_COLORS o [color, oscuro]
   * @param {string} [o.icon] key de textura
   * @param {number} [o.iconSize]
   * @param {number} [o.fontSize]
   * @param {Function} [o.onClick]
   * @param {boolean} [o.fixed=true] scrollFactor 0 (UI de pantalla)
   * @param {string} [o.drawIcon] icono vectorial: 'pause' | 'play' | 'restart' | 'home' | 'back' | 'map' | 'next'
   */
  constructor(scene, x, y, o = {}) {
    super(scene, x, y);
    this.opts = o;
    this.isUi = true;
    this.w = o.width || 320;
    this.h = o.height || 96;
    const [col, dark] = Array.isArray(o.color) ? o.color : BUTTON_COLORS[o.color || 'primary'] || BUTTON_COLORS.primary;
    this.col = col;
    this.dark = dark;
    this.enabled = !o.disabled;

    // capa interna que se "hunde" al pulsar
    this.inner = scene.add.container(0, 0);
    this.bg = scene.add.graphics();
    this.add(this.bg);
    this.add(this.inner);
    this.face = scene.add.graphics();
    this.inner.add(this.face);
    this.drawBg(false);

    const fontSize = o.fontSize || Math.round(Math.min(this.h * 0.42, 46));
    let textX = 0;
    if (o.icon && scene.textures.exists(o.icon)) {
      const size = o.iconSize || this.h * 0.62;
      this.icon = scene.add.image(0, -4, o.icon);
      const src = this.icon.texture.getSourceImage();
      this.icon.setScale(size / Math.max(src.width, src.height));
      if (o.text) {
        this.icon.x = -this.w / 2 + size / 2 + 18;
        textX = size / 2 + 6;
      }
      this.inner.add(this.icon);
    }
    if (o.drawIcon) {
      this.vicon = scene.add.graphics();
      this.drawVectorIcon(this.vicon, o.drawIcon, Math.min(this.w, this.h) * 0.42);
      if (o.text) this.vicon.x = -this.w / 2 + this.h * 0.45;
      this.inner.add(this.vicon);
      if (o.text) textX = this.h * 0.22;
    }
    if (o.text) {
      this.label = scene.add
        .text(textX, -5, o.text, {
          fontFamily: FONTS.title,
          fontStyle: 'bold',
          fontSize: `${fontSize}px`,
          color: o.textColor || '#FFFFFF',
          stroke: Phaser.Display.Color.IntegerToColor(dark).rgba,
          strokeThickness: Math.max(4, fontSize / 7),
          align: 'center',
        })
        .setOrigin(0.5);
      this.label.setShadow(0, 3, 'rgba(0,0,0,0.25)', 0, true, false);
      this.inner.add(this.label);
      // con icono vectorial: dejar siempre un hueco claro (≥ 16 px) entre el icono y el texto;
      // si no cabe, el texto se encoge un poco en vez de pegarse al icono o salirse del botón
      if (this.vicon) {
        const iconR = this.vicon.x + Math.min(this.w, this.h) * 0.42 * 0.5;
        const left = iconR + 16;
        const right = this.w / 2 - 16;
        if (this.label.width > right - left) this.label.setScale((right - left) / this.label.width);
        const half = this.label.displayWidth / 2;
        if (this.label.x - half < left) this.label.x = left + half;
      }
    }

    this.setSize(this.w, this.h + 10);
    this.setInteractive({ useHandCursor: true });
    this.pressed = false;
    this.on('pointerover', () => this.enabled && this.tweenScale(1.05, 120));
    this.on('pointerout', () => {
      this.pressed = false;
      this.drawBg(false);
      this.tweenScale(1, 120);
    });
    this.on('pointerdown', (p, lx, ly, ev) => {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      if (!this.enabled) return;
      this.pressed = true;
      this.drawBg(true);
      this.tweenScale(0.95, 70);
    });
    this.on('pointerup', (p, lx, ly, ev) => {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      if (!this.enabled || !this.pressed) return;
      this.pressed = false;
      this.drawBg(false);
      this.tweenScale(1.05, 90);
      AudioManager.unlock();
      if (o.sfx !== false) AudioManager.play('click');
      if (o.onClick) o.onClick(this);
    });

    if (o.fixed !== false) this.setScrollFactor(0);
    scene.add.existing(this);
    if (!this.enabled) this.setEnabled(false);
  }

  setScrollFactor(x, y) {
    super.setScrollFactor(x, y);
    if (this.list) this.list.forEach((c) => c.setScrollFactor && c.setScrollFactor(x, y));
    if (this.inner) this.inner.list.forEach((c) => c.setScrollFactor && c.setScrollFactor(x, y));
    return this;
  }

  tweenScale(s, d) {
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({ targets: this, scale: s, duration: d, ease: 'Quad.easeOut' });
  }

  drawBg(pressed) {
    const { w, h } = this;
    const r = Math.min(h / 2, 30);
    const depth = 9; // altura de la "base" del botón
    const g = this.bg;
    const f = this.face;
    g.clear();
    f.clear();
    // sombra difusa + base oscura
    g.fillStyle(0x000000, 0.22).fillRoundedRect(-w / 2 + 2, -h / 2 + depth + 6, w, h, r);
    g.fillStyle(this.dark, 1).fillRoundedRect(-w / 2, -h / 2 + depth, w, h, r);
    this.inner.y = pressed ? depth - 2 : 0;
    // cara superior
    f.fillStyle(this.dark, 1).fillRoundedRect(-w / 2, -h / 2, w, h, r);
    f.fillStyle(this.col, 1).fillRoundedRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8, r - 3);
    // brillo
    f.fillStyle(0xffffff, 0.28).fillRoundedRect(-w / 2 + 12, -h / 2 + 8, w - 24, h * 0.32, Math.max(4, r - 10));
  }

  drawVectorIcon(g, type, s) {
    g.fillStyle(0xffffff, 1);
    g.lineStyle(Math.max(4, s * 0.14), 0xffffff, 1);
    switch (type) {
      case 'pause':
        g.fillRoundedRect(-s * 0.42, -s * 0.5, s * 0.3, s, 4);
        g.fillRoundedRect(s * 0.12, -s * 0.5, s * 0.3, s, 4);
        break;
      case 'play':
      case 'next':
        g.fillTriangle(-s * 0.35, -s * 0.5, -s * 0.35, s * 0.5, s * 0.5, 0);
        break;
      case 'back':
        g.fillTriangle(s * 0.35, -s * 0.5, s * 0.35, s * 0.5, -s * 0.5, 0);
        break;
      case 'restart':
        g.beginPath();
        g.arc(0, 0, s * 0.42, Phaser.Math.DegToRad(-60), Phaser.Math.DegToRad(240), false);
        g.strokePath();
        g.fillTriangle(s * 0.12, -s * 0.62, s * 0.42, -s * 0.28, s * 0.02, -s * 0.18);
        break;
      case 'home':
        g.fillTriangle(-s * 0.55, -s * 0.02, s * 0.55, -s * 0.02, 0, -s * 0.55);
        g.fillRect(-s * 0.36, -s * 0.05, s * 0.72, s * 0.55);
        break;
      case 'map':
        g.fillRect(-s * 0.5, -s * 0.4, s * 0.3, s * 0.8);
        g.fillRect(-s * 0.15, -s * 0.48, s * 0.3, s * 0.8);
        g.fillRect(s * 0.2, -s * 0.4, s * 0.3, s * 0.8);
        break;
      default:
        break;
    }
  }

  setEnabled(on) {
    this.enabled = on;
    this.setAlpha(on ? 1 : 0.55);
    return this;
  }

  setText(t) {
    if (this.label) this.label.setText(t);
    return this;
  }
}

// Interruptor grande Sí/No con animación del pomo. onChange(on) al tocar.
// También exporta Segmented: grupo de opciones (una seleccionada) en forma de botones-pastilla.
import { COLORS, FONTS } from '../config/constants.js';
import AudioManager from '../core/AudioManager.js';

export default class Toggle extends Phaser.GameObjects.Container {
  /**
   * @param {Phaser.Scene} scene
   * @param {number} x centro
   * @param {number} y centro
   * @param {object} o {value=false, onChange, onText='Sí', offText='No'}
   */
  constructor(scene, x, y, o = {}) {
    super(scene, x, y);
    this.w = 150;
    this.h = 64;
    this.value = !!o.value;
    this.onChange = o.onChange;
    this.isUi = true;
    this.g = scene.add.graphics();
    this.add(this.g);
    this.txt = scene.add
      .text(0, -2, '', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '28px', color: '#FFFFFF', stroke: '#00000044', strokeThickness: 3 })
      .setOrigin(0.5);
    this.add(this.txt);
    this.knob = scene.add.graphics();
    this.knob.fillStyle(0x000000, 0.22).fillCircle(0, 4, 25);
    this.knob.fillStyle(0xffffff, 1).fillCircle(0, 0, 25);
    this.knob.fillStyle(0xffffff, 1).fillCircle(0, 0, 21);
    this.knob.lineStyle(3, 0xd9cbb0, 1).strokeCircle(0, 0, 21);
    this.add(this.knob);
    this.onText = o.onText || 'Sí';
    this.offText = o.offText || 'No';
    this.redraw(false);
    this.setSize(this.w + 20, this.h + 20);
    this.setInteractive({ useHandCursor: true });
    this.on('pointerdown', (p, lx, ly, ev) => ev && ev.stopPropagation && ev.stopPropagation());
    this.on('pointerup', () => {
      AudioManager.unlock();
      AudioManager.play('click');
      this.setValue(!this.value, true);
    });
    scene.add.existing(this);
  }

  setValue(v, emit = false) {
    this.value = !!v;
    this.redraw(true);
    if (emit && this.onChange) this.onChange(this.value);
    return this;
  }

  redraw(anim) {
    const { w, h } = this;
    const col = this.value ? COLORS.ok : COLORS.grey;
    const g = this.g;
    g.clear();
    g.fillStyle(COLORS.border, 1).fillRoundedRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8, (h + 8) / 2);
    g.fillStyle(col, 1).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.fillStyle(0xffffff, 0.25).fillRoundedRect(-w / 2 + 10, -h / 2 + 5, w - 20, 12, 6);
    const kx = this.value ? w / 2 - h / 2 : -w / 2 + h / 2;
    this.txt.setText(this.value ? this.onText : this.offText);
    this.txt.x = this.value ? -22 : 22;
    if (anim && this.scene) {
      this.scene.tweens.killTweensOf(this.knob);
      this.scene.tweens.add({ targets: this.knob, x: kx, duration: 160, ease: 'Back.easeOut' });
    } else this.knob.x = kx;
  }
}

/**
 * Grupo de opciones excluyentes (pastillas). options: [{value, label, color?}]
 * onChange(value) al cambiar.
 */
export class Segmented extends Phaser.GameObjects.Container {
  constructor(scene, x, y, o = {}) {
    super(scene, x, y);
    this.options = o.options || [];
    this.value = o.value;
    this.onChange = o.onChange;
    const bw = o.itemWidth || 140;
    const bh = o.itemHeight || 66;
    const gap = o.gap ?? 14;
    const total = this.options.length * bw + (this.options.length - 1) * gap;
    this.items = this.options.map((opt, i) => {
      const c = scene.add.container(-total / 2 + bw / 2 + i * (bw + gap), 0);
      const g = scene.add.graphics();
      const t = scene.add
        .text(0, -3, opt.label, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: `${o.fontSize || 30}px`, color: '#FFFFFF' })
        .setOrigin(0.5);
      c.add([g, t]);
      c.g = g;
      c.t = t;
      c.opt = opt;
      c.setSize(bw, bh + 10);
      c.setInteractive({ useHandCursor: true });
      c.on('pointerdown', (p, lx, ly, ev) => ev && ev.stopPropagation && ev.stopPropagation());
      c.on('pointerup', () => {
        AudioManager.unlock();
        AudioManager.play('click');
        this.setValue(opt.value, true);
      });
      this.add(c);
      return c;
    });
    this.bw = bw;
    this.bh = bh;
    this.redraw();
    scene.add.existing(this);
  }

  setValue(v, emit = false) {
    const changed = v !== this.value;
    this.value = v;
    this.redraw();
    if (emit && changed && this.onChange) this.onChange(v);
    return this;
  }

  redraw() {
    const { bw, bh } = this;
    this.items.forEach((c) => {
      const sel = c.opt.value === this.value;
      const col = sel ? c.opt.color ?? COLORS.primary : 0xe8dcc6;
      const g = c.g;
      g.clear();
      g.fillStyle(COLORS.border, sel ? 1 : 0.5).fillRoundedRect(-bw / 2 - 4, -bh / 2 - 4, bw + 8, bh + 12, 22);
      g.fillStyle(col, 1).fillRoundedRect(-bw / 2, -bh / 2, bw, bh, 18);
      g.fillStyle(0xffffff, sel ? 0.3 : 0.5).fillRoundedRect(-bw / 2 + 10, -bh / 2 + 5, bw - 20, 12, 6);
      c.t.setColor(sel ? '#FFFFFF' : '#7a6650');
      c.t.setStroke(sel ? '#5D3A1A' : '#00000000', sel ? 6 : 0);
      c.setScale(sel ? 1.06 : 1);
    });
  }
}

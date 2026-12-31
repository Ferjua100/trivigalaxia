// Deslizador horizontal grande (apto para dedos): pista redondeada, relleno de color y pomo.
// Se puede arrastrar el pomo o tocar en cualquier punto de la pista.
// onChange(v) se llama en vivo (0..1); onRelease(v) al soltar.
import { COLORS, FONTS } from '../config/constants.js';
import AudioManager from '../core/AudioManager.js';

export default class Slider extends Phaser.GameObjects.Container {
  /**
   * @param {Phaser.Scene} scene
   * @param {number} x centro
   * @param {number} y centro
   * @param {object} o {width=460, value=0.5, color, onChange, onRelease, showPercent=true}
   */
  constructor(scene, x, y, o = {}) {
    super(scene, x, y);
    this.w = o.width || 460;
    this.h = 34;
    this.value = Phaser.Math.Clamp(o.value ?? 0.5, 0, 1);
    this.color = o.color ?? COLORS.primary;
    this.onChange = o.onChange;
    this.onRelease = o.onRelease;
    this.isUi = true;

    this.track = scene.add.graphics();
    this.add(this.track);
    this.knob = scene.add.container(0, 0);
    const kg = scene.add.graphics();
    kg.fillStyle(0x000000, 0.25).fillCircle(0, 5, 28);
    kg.fillStyle(COLORS.border, 1).fillCircle(0, 0, 29);
    kg.fillStyle(0xffffff, 1).fillCircle(0, 0, 23);
    kg.fillStyle(this.color, 1).fillCircle(0, 0, 12);
    kg.fillStyle(0xffffff, 0.6).fillCircle(-6, -8, 6);
    this.knob.add(kg);
    this.add(this.knob);
    if (o.showPercent !== false) {
      this.pct = scene.add
        .text(this.w / 2 + 30, 0, '', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '30px', color: '#2B2D42' })
        .setOrigin(0, 0.5);
      this.add(this.pct);
    }
    this.redraw();

    // zona táctil generosa (alto 80 px)
    this.setSize(this.w + 60, 80);
    this.setInteractive({ useHandCursor: true, draggable: false });
    this.dragging = false;
    this.on('pointerdown', (p, lx, ly, ev) => {
      if (ev && ev.stopPropagation) ev.stopPropagation();
      this.dragging = true;
      this.setFromPointer(p);
    });
    this.moveHandler = (p) => {
      if (this.dragging && p.isDown) this.setFromPointer(p);
    };
    this.upHandler = () => {
      if (!this.dragging) return;
      this.dragging = false;
      AudioManager.unlock();
      if (this.onRelease) this.onRelease(this.value);
    };
    scene.input.on('pointermove', this.moveHandler);
    scene.input.on('pointerup', this.upHandler);
    scene.input.on('pointerupoutside', this.upHandler);
    this.once('destroy', () => {
      scene.input.off('pointermove', this.moveHandler);
      scene.input.off('pointerup', this.upHandler);
      scene.input.off('pointerupoutside', this.upHandler);
    });
    scene.add.existing(this);
  }

  /** Convierte la posición del puntero (coordenadas de pantalla) en valor 0..1 */
  setFromPointer(p) {
    const m = this.getWorldTransformMatrix();
    const local = m.applyInverse(p.x, p.y);
    const v = Phaser.Math.Clamp((local.x + this.w / 2) / this.w, 0, 1);
    this.setValue(Math.round(v * 20) / 20, true);
  }

  setValue(v, emit = false) {
    const nv = Phaser.Math.Clamp(v, 0, 1);
    const changed = nv !== this.value;
    this.value = nv;
    this.redraw();
    if (emit && changed && this.onChange) this.onChange(nv);
    return this;
  }

  redraw() {
    const { w, h } = this;
    const g = this.track;
    g.clear();
    g.fillStyle(COLORS.border, 1).fillRoundedRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8, (h + 8) / 2);
    g.fillStyle(0xe8dcc6, 1).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    const fw = Math.max(h, w * this.value);
    g.fillStyle(this.color, 1).fillRoundedRect(-w / 2, -h / 2, fw, h, h / 2);
    g.fillStyle(0xffffff, 0.35).fillRoundedRect(-w / 2 + 8, -h / 2 + 4, Math.max(0, fw - 16), 8, 4);
    this.knob.x = -w / 2 + w * this.value;
    if (this.pct) this.pct.setText(`${Math.round(this.value * 100)} %`);
  }
}

export { Slider };

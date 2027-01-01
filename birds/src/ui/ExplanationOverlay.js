// Explicación visual tras un fallo: "a × b" = a grupos de b monedas/estrellas.
// Los iconos aparecen uno a uno mientras se cuenta en voz alta (número grande),
// cada grupo muestra su subtotal, al final se ve el resultado y un mensaje de ánimo.

import { GAME_W, GAME_H, DEPTHS, FONTS, COLORS, HEX } from '../config/constants.js';
import { buildExplanation } from '../questions/Explanation.js';
import Theme from './Theme.js';
import Button from './Button.js';
import AudioManager from '../core/AudioManager.js';

export default class ExplanationOverlay {
  /**
   * @param {Phaser.Scene} scene
   * @param {{a:number,b:number}} q
   * @param {{chosen?:number|null, onDone?:Function}} o
   */
  constructor(scene, q, o = {}) {
    this.scene = scene;
    this.onDone = o.onDone;
    this.data = buildExplanation(q.a, q.b, { maxWidth: 1080, maxHeight: 300, chosen: o.chosen });
    this.timers = [];
    this.build();
  }

  build() {
    const s = this.scene;
    const d = this.data;
    const root = s.add.container(0, 0).setDepth(DEPTHS.modal + 10).setScrollFactor(0);
    this.root = root;
    const dim = s.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x0b1630, 0.6).setScrollFactor(0).setInteractive();
    dim.isUi = true;
    root.add(dim);
    // tocar fuera del botón durante el conteo lo acelera (niños impacientes)
    dim.on('pointerdown', () => {
      if (!this.closed && !this.resultShown) this.skip();
    });

    const W = 1360,
      H = 820;
    const card = s.add.container(GAME_W / 2, GAME_H / 2).setScrollFactor(0);
    root.add(card);
    this.card = card;
    const g = s.add.graphics().setScrollFactor(0);
    Theme.drawPanel(g, -W / 2, -H / 2, W, H, { radius: 40, borderWidth: 10 });
    card.add(g);

    const txt = (x, y, str, size, color = HEX.text, extra = {}) => {
      const t = s.add
        .text(x, y, str, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: `${size}px`, color, align: 'center', ...extra })
        .setOrigin(0.5)
        .setScrollFactor(0);
      card.add(t);
      return t;
    };

    txt(0, -H / 2 + 52, '¡Vamos a verlo juntos!', 44, '#8A5A2B');
    const big = txt(0, -H / 2 + 122, `${d.a} × ${d.b}`, 78, HEX.text, { stroke: '#FFFFFF', strokeThickness: 8 });
    txt(0, -H / 2 + 188, `significa ${d.sentence}`, 36, '#5D3A1A');
    if (d.chosen != null) {
      txt(W / 2 - 170, -H / 2 + 60, `Tu respuesta: ${d.chosen}`, 26, HEX.bad);
    }

    // contador grande que va sumando
    this.counter = txt(W / 2 - 150, -H / 2 + 150, '0', 90, HEX.primary, { stroke: '#5D3A1A', strokeThickness: 10 });
    this.counter.setAlpha(0.95);

    // zona de grupos
    const L = d.layout;
    const rowsN = Math.ceil(d.groups.length / L.groupsPerRow);
    // zona de grupos centrada verticalmente entre el enunciado (-H/2+240) y el resultado (~H/2-270)
    const areaH = rowsN * (L.iconSize + 18 + 8) - 8;
    const areaTop = -H / 2 + 240 + Math.max(0, (H - 240 - 275 - areaH) / 2);
    const groupW = L.cols * (L.iconSize + L.gap) - L.gap + 24;
    const rowH = L.iconSize + 18;
    const blockW = groupW + L.labelW;
    const totalW = L.groupsPerRow * blockW + (L.groupsPerRow - 1) * L.groupGap;
    const startX = -totalW / 2;
    const order = [];
    d.groups.forEach((grp, gi) => {
      const col = gi % L.groupsPerRow;
      const row = Math.floor(gi / L.groupsPerRow);
      const gx = startX + col * (blockW + L.groupGap);
      const gy = areaTop + row * (rowH + 8);
      // bandeja del grupo
      const tray = s.add.graphics().setScrollFactor(0);
      tray.fillStyle(0xf3e2c3, 1).fillRoundedRect(gx, gy, groupW, rowH, 14);
      tray.lineStyle(3, 0xd9b98a, 1).strokeRoundedRect(gx, gy, groupW, rowH, 14);
      tray.setAlpha(0);
      card.add(tray);
      const icons = [];
      for (let k = 0; k < grp.count; k++) {
        const ix = gx + 12 + L.iconSize / 2 + k * (L.iconSize + L.gap);
        const iy = gy + rowH / 2;
        const ic = s.add.image(ix, iy, d.icon).setScrollFactor(0);
        const src = ic.texture.getSourceImage();
        ic.setScale(L.iconSize / Math.max(src.width, src.height));
        ic.targetScale = ic.scale;
        ic.setScale(0);
        card.add(ic);
        icons.push(ic);
      }
      const label = s.add
        .text(gx + groupW + L.labelW / 2, gy + rowH / 2, String(grp.to), {
          fontFamily: FONTS.title,
          fontStyle: 'bold',
          fontSize: `${Math.max(22, Math.min(40, rowH * 0.6))}px`,
          color: '#2ECC71',
          stroke: '#FFFFFF',
          strokeThickness: 6,
        })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setAlpha(0);
      card.add(label);
      order.push({ tray, icons, label, grp });
    });

    // resultado + ánimo + botón (ocultos hasta el final)
    const bottom = H / 2;
    this.result = txt(0, bottom - 236, `${d.a} × ${d.b} = ${d.total}`, 64, '#1E9E54', { stroke: '#FFFFFF', strokeThickness: 10 }).setAlpha(0);
    // ánimo y truco en dos líneas separadas (nunca se solapan con el botón)
    this.msg = txt(0, bottom - 158, `${d.message}\n${d.hint}`, 26, '#5D3A1A', { wordWrap: { width: W - 160, useAdvancedWrap: true }, lineSpacing: 2 }).setAlpha(0);
    if (this.msg.height > 80) this.msg.setFontSize(22);
    this.btn = new Button(s, 0, bottom - 62, { text: '¡Entendido!', width: 380, height: 88, color: 'ok', onClick: () => this.close() });
    card.add(this.btn);
    this.btn.setScrollFactor(0).setVisible(false);
    this.btn.disableInteractive();

    // entrada
    card.setScale(0.6).setAlpha(0);
    s.tweens.add({ targets: card, scale: 1, alpha: 1, duration: 380, ease: 'Back.easeOut' });
    s.tweens.add({ targets: big, scale: 1.08, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // animación de conteo: un icono cada "perIcon" ms
    const perIcon = Phaser.Math.Clamp(Math.floor(4200 / Math.max(1, d.total)), 45, 260);
    const groupPause = Math.min(380, perIcon * 2);
    let t = 600;
    let count = 0;
    order.forEach(({ tray, icons, label }, gi) => {
      this.later(t, () => s.tweens.add({ targets: tray, alpha: 1, duration: 150 }));
      icons.forEach((ic) => {
        t += perIcon;
        this.later(t, () => {
          count += 1;
          s.tweens.add({ targets: ic, scale: ic.targetScale, duration: 200, ease: 'Back.easeOut' });
          this.counter.setText(String(count));
          this.counter.setScale(1.2);
          s.tweens.add({ targets: this.counter, scale: 1, duration: 120 });
          if (d.total <= 40 || count % 3 === 0) AudioManager.play('coin', { intensity: 0.35, minGap: 0.04 });
        });
      });
      t += groupPause;
      this.later(t, () => {
        label.setAlpha(1).setScale(0.3);
        s.tweens.add({ targets: label, scale: 1, duration: 220, ease: 'Back.easeOut' });
        AudioManager.play('click', { intensity: 0.6 });
      });
    });
    t += 350;
    this.later(t, () => this.showResult());
  }

  later(ms, fn) {
    this.timers.push(this.scene.time.delayedCall(ms, fn));
  }

  showResult() {
    if (this.closed || this.resultShown) return;
    this.resultShown = true;
    const s = this.scene;
    this.result.setAlpha(1).setScale(0.3);
    s.tweens.add({ targets: this.result, scale: 1, duration: 420, ease: 'Back.easeOut' });
    s.tweens.add({ targets: this.msg, alpha: 1, duration: 400, delay: 250 });
    AudioManager.play('star', { index: 2 });
    this.btn.setVisible(true).setScale(0);
    s.tweens.add({
      targets: this.btn,
      scale: 1,
      duration: 300,
      delay: 450,
      ease: 'Back.easeOut',
      onComplete: () => {
        if (!this.closed && this.btn.scene) this.btn.setInteractive({ useHandCursor: true });
      },
    });
    const e = s.add.particles(GAME_W / 2, GAME_H / 2 + this.result.y, 'particle_star', {
      speed: { min: 200, max: 480 },
      angle: { min: 200, max: 340 },
      lifespan: 900,
      scale: { start: 0.9, end: 0 },
      gravityY: 600,
      emitting: false,
    });
    e.setScrollFactor(0).setDepth(DEPTHS.modal + 20);
    e.explode(24);
    s.time.delayedCall(1200, () => e.destroy());
  }

  /** Salta la animación y muestra el resultado (ganchos de test / impaciencia) */
  skip() {
    this.timers.forEach((t) => t.remove(false));
    this.timers = [];
    this.root.each((c) => c.setAlpha && c.setAlpha(1));
    this.card.each((c) => {
      if (c.targetScale) c.setScale(c.targetScale);
      if (c.setAlpha) c.setAlpha(1);
    });
    this.counter.setText(String(this.data.total));
    this.showResult();
  }

  /** Elimina el overlay al instante (sin animación ni callback) */
  destroyNow() {
    this.closed = true;
    this.timers.forEach((t) => t.remove(false));
    this.timers = [];
    this.scene.tweens.killTweensOf(this.card);
    this.card.each((c) => this.scene.tweens.killTweensOf(c));
    this.root.destroy();
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    const s = this.scene;
    this.timers.forEach((t) => t.remove(false));
    s.tweens.add({
      targets: this.card,
      scale: 0.6,
      alpha: 0,
      duration: 220,
      ease: 'Back.easeIn',
      onComplete: () => {
        this.root.destroy();
        if (this.onDone) this.onDone();
      },
    });
  }
}

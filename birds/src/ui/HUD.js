// HUD de partida: cola de pájaros con retratos, barra de estrellas, puntuación,
// racha y botón de pausa. Todo fijo en pantalla (scrollFactor 0).

import { GAME_W, DEPTHS, FONTS, COLORS } from '../config/constants.js';
import { getBird } from '../data/birds.js';
import Button from './Button.js';
import Theme from './Theme.js';

export default class HUD {
  /**
   * @param {Phaser.Scene} scene
   * @param {{levelId:string, levelName:string, thresholds:number[], onPause:Function}} o
   */
  constructor(scene, o) {
    this.scene = scene;
    this.thresholds = o.thresholds || [10000, 20000, 30000];
    this.score = 0;
    this.shownScore = 0;
    this.root = scene.add.container(0, 0).setDepth(DEPTHS.hud).setScrollFactor(0);

    // --- cola de pájaros (arriba a la izquierda)
    this.birdBox = scene.add.container(30, 30).setScrollFactor(0);
    this.root.add(this.birdBox);

    // --- nombre del nivel (arriba al centro) + barra de estrellas
    const cx = GAME_W / 2;
    const bar = scene.add.graphics().setScrollFactor(0);
    this.root.add(bar);
    this.barG = bar;
    this.barX = cx - 210;
    this.barY = 70;
    this.barW = 420;
    this.levelText = scene.add
      .text(cx, 30, `${o.levelId}  ${o.levelName}`.trim(), { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '28px', color: '#FFFFFF', stroke: '#2B2D42', strokeThickness: 6 })
      .setOrigin(0.5)
      .setScrollFactor(0);
    // 4.0: los nombres largos (modos, guaridas) se encogen para no pisar la fila de pájaros
    if (this.levelText.width > 500) this.levelText.setScale(500 / this.levelText.width);
    this.root.add(this.levelText);
    this.fill = scene.add.graphics().setScrollFactor(0);
    this.root.add(this.fill);
    this.starIcons = this.thresholds.map((t, i) => {
      const x = this.barX + (this.barW * t) / this.thresholds[2];
      const img = scene.add.image(x, this.barY + 12, 'icon_star_empty').setScrollFactor(0);
      img.setScale(44 / Math.max(img.width, img.height));
      img.baseScale = img.scale;
      img.lit = false;
      this.root.add(img);
      return img;
    });
    this.drawBar();

    // --- puntuación (arriba a la derecha)
    const sx = GAME_W - 150;
    const sg = scene.add.graphics().setScrollFactor(0);
    sg.fillStyle(0x000000, 0.25).fillRoundedRect(sx - 330, 26, 260, 74, 37);
    sg.fillStyle(COLORS.border, 1).fillRoundedRect(sx - 334, 20, 268, 76, 38);
    sg.fillStyle(COLORS.panel, 1).fillRoundedRect(sx - 330, 24, 260, 68, 34);
    this.root.add(sg);
    this.root.add(
      scene.add.text(sx - 200, 38, 'PUNTOS', { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '18px', color: '#8A5A2B' }).setOrigin(0.5).setScrollFactor(0),
    );
    this.scoreText = scene.add
      .text(sx - 200, 66, '0', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '36px', color: '#2B2D42' })
      .setOrigin(0.5)
      .setScrollFactor(0);
    this.root.add(this.scoreText);

    // --- racha
    this.streakBox = scene.add.container(sx - 200, 128).setScrollFactor(0).setVisible(false);
    const stg = scene.add.graphics().setScrollFactor(0);
    stg.fillStyle(COLORS.border, 1).fillRoundedRect(-100, -24, 200, 48, 24);
    stg.fillStyle(COLORS.primary, 1).fillRoundedRect(-96, -20, 192, 40, 20);
    this.streakBox.add(stg);
    if (scene.textures.exists('icon_bolt')) {
      const bi = scene.add.image(-70, 0, 'icon_bolt').setScrollFactor(0);
      bi.setScale(34 / bi.height);
      this.streakBox.add(bi);
    }
    this.streakText = scene.add
      .text(12, -2, '', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '24px', color: '#FFFFFF', stroke: '#5D3A1A', strokeThickness: 5 })
      .setOrigin(0.5)
      .setScrollFactor(0);
    this.streakBox.add(this.streakText);
    this.root.add(this.streakBox);

    // --- pausa
    this.pauseBtn = new Button(scene, GAME_W - 70, 60, { width: 92, height: 84, color: 'blue', drawIcon: 'pause', onClick: o.onPause });
    this.root.add(this.pauseBtn);
    this.pauseBtn.setScrollFactor(0);
  }

  /** Actualiza la cola: ids de pájaros restantes (el primero es el siguiente) */
  setBirds(ids, currentIndex = -1) {
    const s = this.scene;
    this.birdBox.removeAll(true);
    const n = ids.length;
    // INTEGRACIÓN 2.0: con 8+ pájaros (jefes 2.0, refuerzos) los iconos se encogen para no invadir el HUD
    const size = n > 7 ? Math.max(40, Math.floor(520 / n) - 10) : 64;
    const w = Math.max(1, n) * (size + 10) + 20;
    const g = s.add.graphics().setScrollFactor(0);
    g.fillStyle(0x000000, 0.25).fillRoundedRect(0, 6, w, size + 20, (size + 20) / 2);
    g.fillStyle(COLORS.border, 1).fillRoundedRect(-4, -4, w + 8, size + 28, (size + 28) / 2);
    g.fillStyle(COLORS.panel, 1).fillRoundedRect(0, 0, w, size + 20, (size + 20) / 2);
    this.birdBox.add(g);
    ids.forEach((id, i) => {
      const x = 20 + size / 2 + i * (size + 10);
      const y = 10 + size / 2;
      const ring = s.add.graphics().setScrollFactor(0);
      const active = i === currentIndex;
      ring.fillStyle(active ? COLORS.gold : 0xe8d9bd, 1).fillCircle(x, y, size / 2);
      ring.lineStyle(3, COLORS.border, 1).strokeCircle(x, y, size / 2);
      this.birdBox.add(ring);
      const def = getBird(id);
      const img = s.add.image(x, y + 2, def.texture).setScrollFactor(0);
      img.setScale((size * 0.86) / Math.max(img.width, img.height));
      this.birdBox.add(img);
    });
    if (!n) {
      this.birdBox.add(
        s.add.text(w / 2, 10 + size / 2, '—', { fontFamily: FONTS.title, fontSize: '32px', color: '#8A5A2B' }).setOrigin(0.5).setScrollFactor(0),
      );
    }
  }

  setScore(score) {
    this.score = score;
  }

  setStreak(n) {
    if (n >= 2) {
      const wasVisible = this.streakBox.visible;
      this.streakBox.setVisible(true);
      this.streakText.setText(`Racha ×${n}`);
      if (!wasVisible) {
        this.streakBox.setScale(0);
        this.scene.tweens.add({ targets: this.streakBox, scale: 1, duration: 300, ease: 'Back.easeOut' });
      } else {
        this.scene.tweens.add({ targets: this.streakBox, scale: 1.2, duration: 120, yoyo: true });
      }
    } else this.streakBox.setVisible(false);
  }

  drawBar() {
    const g = this.barG;
    g.clear();
    g.fillStyle(0x000000, 0.25).fillRoundedRect(this.barX - 6, this.barY + 6, this.barW + 12, 28, 14);
    g.fillStyle(COLORS.border, 1).fillRoundedRect(this.barX - 6, this.barY - 2, this.barW + 12, 28, 14);
    g.fillStyle(0xfff6e5, 1).fillRoundedRect(this.barX - 2, this.barY + 2, this.barW + 4, 20, 10);
  }

  update() {
    // puntuación con conteo suave
    if (this.shownScore !== this.score) {
      const diff = this.score - this.shownScore;
      this.shownScore += Math.abs(diff) < 20 ? diff : Math.ceil(diff * 0.15);
      this.scoreText.setText(this.shownScore.toLocaleString('es-ES'));
      const ratio = Math.min(1, this.shownScore / this.thresholds[2]);
      this.fill.clear();
      if (ratio > 0) {
        this.fill.fillStyle(COLORS.gold, 1).fillRoundedRect(this.barX, this.barY + 4, Math.max(16, this.barW * ratio), 16, 8);
        this.fill.fillStyle(0xffffff, 0.4).fillRoundedRect(this.barX + 4, this.barY + 6, Math.max(8, this.barW * ratio - 8), 5, 3);
      }
      this.starIcons.forEach((img, i) => {
        if (!img.lit && this.shownScore >= this.thresholds[i]) {
          img.lit = true;
          img.setTexture('icon_star');
          img.setScale((44 / Math.max(img.width, img.height)) * 1.6);
          this.scene.tweens.add({ targets: img, scale: 44 / Math.max(img.width, img.height), duration: 350, ease: 'Back.easeOut' });
        }
      });
    }
  }

  setVisible(v) {
    this.root.setVisible(v);
  }
}

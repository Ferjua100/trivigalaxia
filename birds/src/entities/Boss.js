// Jefe (Rey Gremlin): enemigo grande con barra de vida.
// Cada pregunta acertada en un nivel de jefe aplica un "golpe matemático" (rayo numérico)
// que quita 1/questionsToDefeat de su vida. Los impactos físicos también le dañan.
// EXPANSIÓN 2.0: los niveles con `bossType` usan entities/bosses/BossBase.js (que extiende esta clase);
// sin bossType este es EXACTAMENTE el jefe v1.

import Enemy from './Enemy.js';
import { DEPTHS, FONTS } from '../config/constants.js';
import AudioManager from '../core/AudioManager.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';

export default class Boss extends Enemy {
  constructor(scene, def) {
    super(scene, { ...def, type: 'boss' });
    this.kind = 'boss';
    // aciertos necesarios y nombre del jefe, configurables por nivel
    this.questionsToDefeat = Number(def.questionsToDefeat) || this.data.questionsToDefeat || 5;
    this.bossName = def.bossName || 'REY GREMLIN';
    this.displayHp = this.hp;

    // barra de vida flotante (en coordenadas de mundo, sigue al jefe)
    this.bar = scene.add.graphics().setDepth(DEPTHS.floatText - 1);
    this.label = scene.add
      .text(0, 0, this.bossName, {
        fontFamily: FONTS.title,
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#FFFFFF',
        stroke: '#4A148C',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(DEPTHS.floatText - 1);
    // Rasgo propio de cada mini-jefe (3.0): un tocado sobre la corona (def.bossHat = clave de textura;
    // bossHatW = ancho en radios; bossHatDy = altura en radios). Sigue al sprite y se limpia al morir.
    if (def.bossHat) {
      const hat = scene.add.image(0, 0, PlaceholderFactory.ensure(scene, def.bossHat)).setDepth(this.sprite.depth + 0.01);
      hat.setScale((this.radius * (def.bossHatW || 1.5)) / hat.width);
      this.hat = this.attach(hat, { dx: this.radius * (def.bossHatDx || 0), dy: -this.radius * (def.bossHatDy ?? 0.95), rotate: true, inheritAlpha: true });
    }
  }

  update(time, dt) {
    super.update(time, dt);
    if (this.dead) return;
    this.displayHp += (this.hp - this.displayHp) * 0.12;
    this.drawBar();
  }

  drawBar() {
    const w = 170,
      h = 18;
    const x = this.x - w / 2;
    // si hay un enemigo justo encima (el gremlin del tejado), el rótulo sube por encima de él para no taparlo
    let top = this.y - this.radius * 1.9 - 20;
    for (const e of this.scene.enemies) {
      if (e === this || e.dead || e.kind === 'boss' || Math.abs(e.x - this.x) > w / 2 + (e.radius || 30)) continue;
      const r = e.radius || 30;
      if (e.y + r > top - 44 && e.y - r < top + h + 8) top = Math.min(top, e.y - r - 34);
    }
    this.barY = this.barY == null ? top : this.barY + (top - this.barY) * 0.2;
    const y = this.barY;
    const g = this.bar;
    g.clear();
    g.fillStyle(0x000000, 0.35).fillRoundedRect(x - 2, y + 3, w + 4, h + 4, 9);
    g.fillStyle(0x2b2d42, 1).fillRoundedRect(x - 3, y - 3, w + 6, h + 6, 10);
    const ratio = Phaser.Math.Clamp(this.displayHp / this.maxHp, 0, 1);
    const col = ratio > 0.5 ? 0x2ecc71 : ratio > 0.25 ? 0xffc93c : 0xff5a5f;
    if (ratio > 0) g.fillStyle(col, 1).fillRoundedRect(x, y, Math.max(h, w * ratio), h, 8);
    g.fillStyle(0xffffff, 0.35).fillRoundedRect(x + 4, y + 2, Math.max(0, w * ratio - 8), 5, 3);
    // marcas: una por pregunta necesaria
    g.lineStyle(2, 0x2b2d42, 0.6);
    for (let i = 1; i < this.questionsToDefeat; i++) {
      const mx = x + (w / this.questionsToDefeat) * i;
      g.lineBetween(mx, y, mx, y + h);
    }
    this.label.setPosition(this.x, y - 16);
  }

  /** Golpe matemático tras una respuesta correcta. Devuelve true si muere. */
  mathStrike() {
    if (this.dead) return false;
    const s = this.scene;
    // rayo que cae del cielo
    const bolt = s.add.image(this.x, this.y - 400, 'fx_bolt').setDepth(DEPTHS.fx + 2).setScale(1.2, 2.2).setAlpha(0);
    s.tweens.add({ targets: bolt, alpha: 1, y: this.y - 160, duration: 120, yoyo: true, hold: 120, onComplete: () => bolt.destroy() });
    AudioManager.play('bolt');
    // destello suave (sin pantallazo completo, más cómodo para la vista)
    const fl = s.add.rectangle(0, 0, s.scale.width, s.scale.height, 0xfffde7, 0.4).setOrigin(0).setScrollFactor(0).setDepth(DEPTHS.fx + 3);
    s.tweens.add({ targets: fl, alpha: 0, duration: 260, onComplete: () => fl.destroy() });
    s.cameras.main.shake(200, 0.01);
    if (s.destruction) {
      s.destruction.burst('spark', this.x, this.y - this.radius, 24, 0xfff59d);
      s.destruction.floatText(this.x, this.y - this.radius * 2.4, '¡GOLPE MATEMÁTICO!', { color: '#FFF59D', size: 34 });
    }
    // daño exacto de una fracción de la vida máxima (sin vulnerabilidad)
    this.hp -= this.maxHp / this.questionsToDefeat + 0.01;
    this.sprite.setTintFill(0xfff59d);
    s.time.delayedCall(120, () => !this.dead && this.sprite.clearTint());
    if (!this.hurt && this.hp / this.maxHp < 0.6) {
      this.hurt = true;
      this.sprite.setTexture(this.data.hurtTexture);
      this.fitSprite();
    }
    return this.hp <= 0;
  }

  kill() {
    super.kill();
    this.bar.destroy();
    this.label.destroy();
  }
}

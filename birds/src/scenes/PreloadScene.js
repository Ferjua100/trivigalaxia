// Precarga: primero la ilustración del título (si existe) para mostrarla de fondo,
// después el resto de recursos del manifest con barra de progreso. Lo que falte → procedural.

import { GAME_W, GAME_H, COLORS, FONTS } from '../config/constants.js';
import AssetLoader from '../core/AssetLoader.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import Theme from '../ui/Theme.js';

export default class PreloadScene extends Phaser.Scene {
  constructor() {
    super('Preload');
  }

  create() {
    // fondo base
    const g = this.add.graphics();
    g.fillGradientStyle(0x4fc3f7, 0x4fc3f7, 0xb3e5fc, 0xb3e5fc, 1);
    g.fillRect(0, 0, GAME_W, GAME_H);
    this.hideSplash();

    AssetLoader.fetchManifest().then((manifest) => {
      const path = manifest && manifest.title_art;
      if (path && !this.textures.exists('title_art')) {
        this.load.image('title_art', path);
        this.load.once('complete', () => this.startMain());
        this.load.once('loaderror', () => {});
        this.load.start();
      } else this.startMain();
    });
  }

  hideSplash() {
    const el = document.getElementById('splash');
    if (el) {
      el.classList.add('hidden');
      setTimeout(() => el.remove(), 600);
    }
  }

  startMain() {
    if (this.textures.exists('title_art')) {
      const bg = this.add.image(GAME_W / 2, GAME_H / 2, 'title_art');
      bg.setScale(Math.max(GAME_W / bg.width, GAME_H / bg.height));
      bg.setAlpha(0);
      this.tweens.add({ targets: bg, alpha: 1, duration: 400 });
    }
    // logo
    const logo = Theme.title(this, GAME_W / 2, 200, 'MULTIPLICA BIRDS', 110);
    this.tweens.add({ targets: logo, y: 190, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // barra de progreso
    const bw = 700,
      bh = 44;
    const bx = GAME_W / 2 - bw / 2,
      by = GAME_H - 160;
    const frame = this.add.graphics();
    frame.fillStyle(0x000000, 0.3).fillRoundedRect(bx - 8, by + 2, bw + 16, bh + 16, 30);
    frame.fillStyle(COLORS.border, 1).fillRoundedRect(bx - 8, by - 8, bw + 16, bh + 16, 30);
    frame.fillStyle(COLORS.panel, 1).fillRoundedRect(bx, by, bw, bh, 22);
    const bar = this.add.graphics();
    const label = this.add
      .text(GAME_W / 2, by + bh + 50, 'Cargando... 0 %', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '34px', color: '#FFFFFF', stroke: '#5D3A1A', strokeThickness: 7 })
      .setOrigin(0.5);
    const draw = (p) => {
      bar.clear();
      const w = Math.max(bh, bw * p);
      bar.fillStyle(COLORS.primary, 1).fillRoundedRect(bx + 4, by + 4, w - 8, bh - 8, 18);
      bar.fillStyle(0xffffff, 0.35).fillRoundedRect(bx + 12, by + 8, Math.max(0, w - 24), 10, 5);
      label.setText(`Cargando... ${Math.round(p * 100)} %`);
    };
    draw(0);

    AssetLoader.loadAll(this, draw).then(() => {
      PlaceholderFactory.generateAll(this);
      draw(1);
      this.time.delayedCall(250, () => this.scene.start('Menu'));
    });
  }
}

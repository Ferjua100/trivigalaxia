// AUDITORÍA 4.0 — Indicador «el jefe está por allí».
// Mientras se apunta, la cámara enseña el tirachinas y el jefe queda fuera de la pantalla por la derecha. Este
// indicador (retrato del jefe + flecha dibujada, a la altura real del jefe) aparece en el borde derecho solo
// cuando el jefe no se ve, y al tocarlo la cámara va a mirar al jefe y vuelve sola (igual que al arrastrar).
// Las copias de un jefe (boss.liveCopies(), p. ej. Zerath) salen como puntos pequeños a su altura.
//   const p = new BossPointer(scene);   p.update();   (se destruye con la escena)

import { GAME_W, GAME_H, DEPTHS, COLORS } from '../config/constants.js';

const R = 44;

export default class BossPointer {
  constructor(scene) {
    this.scene = scene;
    this.c = scene.add.container(GAME_W - R - 30, GAME_H / 2).setScrollFactor(0).setDepth(DEPTHS.hud - 1).setAlpha(0).setVisible(false);
    const g = scene.add.graphics();
    g.fillStyle(0x000000, 0.25).fillCircle(3, 5, R + 5);
    g.fillStyle(COLORS.border, 1).fillCircle(0, 0, R + 5);
    g.fillStyle(0xfff3d6, 1).fillCircle(0, 0, R);
    // flecha hacia la derecha (dibujada: nada de símbolos de fuente)
    g.fillStyle(COLORS.border, 1).fillTriangle(R + 2, -20, R + 2, 20, R + 26, 0);
    g.fillStyle(COLORS.primary, 1).fillTriangle(R + 5, -13, R + 5, 13, R + 20, 0);
    this.c.add(g);
    this.icon = null;
    this.iconKey = null;
    this.dots = scene.add.graphics().setScrollFactor(0).setDepth(DEPTHS.hud - 1);
    this.c.setSize(R * 2 + 40, R * 2 + 30).setInteractive({ useHandCursor: true });
    // un fotograma después: GameScene.onPointerDown (arrastre de cámara) corta los movimientos de cámara al pulsar
    this.c.on('pointerdown', () => scene.time.delayedCall(0, () => this.peek()));
    this.shown = false;
  }

  /** La cámara va a mirar al jefe y vuelve sola al tirachinas */
  peek() {
    const s = this.scene;
    const b = s.boss;
    if (!b || b.dead || !this.shown || (s.slingshot && s.slingshot.dragging)) return;
    s.camDrag = null;
    if (s.peekReturn) s.peekReturn.remove(false);
    s.panTo(b.x - GAME_W * 0.6, 420);
    s.peekReturn = s.time.delayedCall(1900, () => {
      s.peekReturn = null;
      if (s.sys.isActive() && s.state === 'AIM' && !s.camDrag) s.panTo(0, 500);
    });
  }

  update() {
    const s = this.scene;
    const b = s.boss;
    const cam = s.cameras.main;
    const right = cam.scrollX + GAME_W;
    const rad = (b && b.data && b.data.radius) || 80;
    const want = !!b && !b.dead && !b.defeating && s.state === 'AIM' && b.x - rad * 0.5 > right;
    this.dots.clear();
    if (want !== this.shown) {
      this.shown = want;
      s.tweens.killTweensOf(this.c);
      if (want) this.c.setVisible(true);
      s.tweens.add({ targets: this.c, alpha: want ? 1 : 0, duration: 180, onComplete: () => !this.shown && this.c.setVisible(false) });
    }
    if (!want) return;
    const key = b.sprite && b.sprite.texture ? b.sprite.texture.key : null;
    if (key && key !== this.iconKey && s.textures.exists(key)) {
      if (this.icon) this.icon.destroy();
      this.icon = s.add.image(0, 0, key);
      const k = (R * 2 - 14) / Math.max(this.icon.width, this.icon.height);
      this.icon.setScale(k);
      this.c.addAt(this.icon, 1);
      this.iconKey = key;
    }
    // nunca a ras de suelo: ahí suele haber enemigos y bloques que no debe tapar
    const y = Phaser.Math.Clamp(b.y - cam.scrollY - 150, 190, GAME_H - 340);
    this.c.y += (y - this.c.y) * 0.2;
    // copias del jefe fuera de pantalla: puntos a su altura
    const copies = typeof b.liveCopies === 'function' ? b.liveCopies() : [];
    for (const c of copies) {
      if (!c || !(c.x > right)) continue;
      const cy = Phaser.Math.Clamp(c.y - cam.scrollY, 160, GAME_H - 120);
      this.dots.fillStyle(COLORS.border, 1).fillCircle(GAME_W - 22, cy, 12);
      this.dots.fillStyle(b.cfg && b.cfg.color ? b.cfg.color : 0xb04dff, 1).fillCircle(GAME_W - 22, cy, 8);
    }
  }
}

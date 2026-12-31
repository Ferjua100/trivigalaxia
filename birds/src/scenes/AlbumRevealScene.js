// DESCUBRIMIENTO DE UN PÁJARO ('AlbumReveal') — pantalla propia del álbum 4.0 (agente `album`).
// Se abre ENCIMA de la escena en curso (Victoria, Menú, Mapa, Tienda…), que queda en pausa, cada vez que se consigue
// un pájaro nuevo (progression/Album.js lo encola y la lanza). Una silueta misteriosa tiembla, estalla en luz y
// aparece el pájaro con su nombre, rareza y habilidad. Con varios pájaros se enseñan uno tras otro.
// init: {ids: [birdId], from: clave de la escena en pausa}.   QA: scene.revealState(), scene.next()
import { GAME_W, GAME_H } from '../config/constants.js';
import AudioManager from '../core/AudioManager.js';
import Album from '../progression/Album.js';
import { getBird } from '../data/birds.js';
import { BIRD_EXTRA } from '../data/album.js';
import Button from '../ui/Button.js';
import Theme from '../ui/Theme.js';
import Celebration from '../ui/shop/Celebration.js';
import { art, silhouette, rarityPill, txt, rar } from '../ui/album/AlbumKit.js';

export default class AlbumRevealScene extends Phaser.Scene {
  constructor() {
    super('AlbumReveal');
  }

  init(data = {}) {
    this.ids = (data.ids || []).filter((id) => getBird(id));
    this.from = data.from || null;
    this.index = 0;
    this.phase = 'idle';
    this.closing = false;
  }

  create() {
    this.scene.bringToTop();
    this.shade = this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x0b1026, 0.86).setInteractive();
    this.shade.setAlpha(0);
    this.tweens.add({ targets: this.shade, alpha: 1, duration: 250 });
    this.layer = this.add.container(0, 0);
    this.events.once('shutdown', () => Album.revealClosed());
    if (!this.ids.length) return this.finish();
    this.present();
  }

  present() {
    const L = this.layer;
    L.removeAll(true);
    this.tweens.killAll();
    this.shade.setAlpha(1);
    const id = this.ids[this.index];
    const b = getBird(id);
    const ex = BIRD_EXTRA[id] || { rarity: 'rare' };
    const r = rar(ex.rarity);
    const cx = GAME_W / 2;
    const cy = 400;
    this.phase = 'mystery';

    const head = Theme.title(this, cx, 96, '¿Quién es este pájaro?', 62, '#FFFFFF');
    L.add(head);
    const rays = Celebration.rays(this, cx, cy, { r: 560, color: ex.rarity === 'common' ? 0xffe082 : r.color, alpha: 0.22, n: 14 });
    rays.setAlpha(0);
    L.add(rays);
    this.tweens.add({ targets: rays, angle: 360, duration: 14000, repeat: -1 });
    const glow = this.add.graphics();
    glow.fillStyle(r.color, 0.35).fillCircle(0, 0, 210);
    glow.fillStyle(r.glow, 0.35).fillCircle(0, 0, 150);
    glow.setPosition(cx, cy).setScale(0.6).setAlpha(0.5);
    L.add(glow);
    this.tweens.add({ targets: glow, scale: 0.75, duration: 500, yoyo: true, repeat: -1 });

    const bird = art(this, cx, cy, b.texture, 300);
    const base = bird.scaleX;
    silhouette(bird);
    bird.setScale(base * 0.2);
    L.add(bird);
    this.tweens.add({ targets: bird, scale: base * 0.9, duration: 420, ease: 'Back.easeOut' });
    // la silueta tiembla cada vez más
    let shakes = 0;
    this.shaker = this.time.addEvent({
      delay: 260,
      repeat: 5,
      callback: () => {
        shakes++;
        AudioManager.play('album_shake', { intensity: 0.4 + shakes * 0.1 });
        this.tweens.add({ targets: bird, angle: { from: -6 - shakes * 2, to: 6 + shakes * 2 }, duration: 60, yoyo: true, repeat: 1, onComplete: () => bird.setAngle(0) });
      },
    });
    this.time.delayedCall(2000, () => this.sys.isActive() && this.ids[this.index] === id && this.burst({ b, ex, r, bird, base, rays, glow, head }));
  }

  burst({ b, ex, r, bird, base, rays, glow, head }) {
    const L = this.layer;
    const cx = GAME_W / 2;
    const cy = 400;
    this.phase = 'shown';
    AudioManager.play('album_reveal');
    const flash = this.add.rectangle(cx, GAME_H / 2, GAME_W, GAME_H, 0xffffff, 1);
    L.add(flash);
    this.tweens.add({ targets: flash, alpha: 0, duration: 520, onComplete: () => flash.destroy() });
    bird.clearTint();
    bird.setScale(base * 0.5);
    this.tweens.add({ targets: bird, scale: base, duration: 520, ease: 'Back.easeOut' });
    this.tweens.add({ targets: bird, y: cy - 14, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: 540 });
    this.tweens.add({ targets: rays, alpha: 1, duration: 400 });
    this.tweens.killTweensOf(glow);
    this.tweens.add({ targets: glow, scale: 1.25, alpha: 0.9, duration: 500 });
    Celebration.confetti(this, cx, 60, { n: 90, depth: 50 });
    head.setText('¡Pájaro nuevo!');
    head.setColor('#FFC93C');
    this.tweens.add({ targets: head, scale: { from: 1.3, to: 1 }, duration: 380, ease: 'Back.easeOut' });

    const name = Theme.title(this, cx, 590, b.name, 72, '#FFFFFF');
    name.setScale(0);
    L.add(name);
    this.tweens.add({ targets: name, scale: 1, duration: 420, delay: 200, ease: 'Back.easeOut' });
    const pill = rarityPill(this, cx, 652, ex.rarity, ex.nick || '');
    pill.setScale(1.3).setAlpha(0);
    L.add(pill);
    const ab = txt(this, cx, 682, `Habilidad: ${b.abilityName || 'Especial'}`, { size: 28, color: '#FFE9B0', font: 'title', ox: 0.5 });
    const ds = txt(this, cx, 720, b.abilityDesc || ex.ability || b.description || '', { size: 22, color: '#FFFFFF', wrap: 980, align: 'center', ox: 0.5 });
    ab.setAlpha(0);
    ds.setAlpha(0);
    L.add([ab, ds]);
    this.tweens.add({ targets: [pill, ab, ds], alpha: 1, duration: 300, delay: 520 });

    const more = this.index < this.ids.length - 1;
    const canAlbum = !more && this.from && this.from !== 'Victory' && this.from !== 'Album';
    const mk = (x, text, color, onClick, width = 300) => {
      const btn = new Button(this, x, 838, { text, width, height: 80, fontSize: 30, color, onClick });
      btn.setAlpha(0);
      L.add(btn);
      this.tweens.add({ targets: btn, alpha: 1, duration: 250, delay: 800 });
      return btn;
    };
    if (canAlbum) {
      mk(cx - 190, 'Ver su ficha', 'purple', () => this.finish({ scene: 'Album', data: { section: 'birds', id: b.id, back: this.from === 'Shop' ? 'Shop' : 'Menu' } }), 340);
      this.okBtn = mk(cx + 190, '¡Genial!', 'ok', () => this.next(), 340);
    } else this.okBtn = mk(cx, more ? 'Siguiente' : '¡Genial!', 'ok', () => this.next(), 340);
    L.add(txt(this, cx, 142, 'Añadido a tu álbum', { size: 22, color: '#B9C4E0', ox: 0.5 }));
    Album.markSeen('birds', b.id);
  }

  /** Siguiente pájaro o cerrar */
  next() {
    if (this.phase !== 'shown') return false;
    if (this.index < this.ids.length - 1) {
      this.index++;
      this.present();
      return true;
    }
    this.finish();
    return true;
  }

  finish(go = null) {
    if (this.closing) return;
    this.closing = true;
    const from = this.from && this.scene.get(this.from);
    const done = () => {
      Album.revealClosed();
      if (go) {
        // «Ver su ficha»: se cierra la escena en pausa y se abre el álbum
        if (from) this.scene.stop(this.from);
        this.scene.start(go.scene, go.data);
        return;
      }
      if (from && from.sys.isPaused()) from.scene.resume();
      this.scene.stop();
    };
    this.tweens.add({ targets: [this.shade, this.layer], alpha: 0, duration: 200, onComplete: done });
  }

  revealState() {
    return { ids: this.ids, index: this.index, phase: this.phase, from: this.from };
  }
}

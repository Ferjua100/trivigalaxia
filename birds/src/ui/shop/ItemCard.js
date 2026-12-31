// TARJETA de artículo estilo tienda comercial (Tienda y Álbum) — dueño: shop-collection.
// Marco y brillo del color de su RAREZA; los legendarios llevan un destello animado que cruza la tarjeta
// y estrellitas. Insignias: EQUIPADO, TUYO, candado + cómo conseguirlo, cinta de descuento (-30 %).
//
// new ItemCard(scene, x, y, {w, h, rarity (objeto de RARITIES), thumb (Container), name, price ({coins}|{gems}),
//   oldPrice, okText (texto de la insignia verde/azul), state: 'buy'|'owned'|'equipped'|'locked'|'silhouette', lockText, discount, badge, onTap, list})
//   list = ScrollList (para distinguir toque de arrastre). card.setSelected(bool).

import { COLORS, FONTS } from '../../config/constants.js';
import AudioManager from '../../core/AudioManager.js';
import { fitTo } from './ItemVisual.js';
import { ensureArt } from './art.js';

/** Recorta un polígono convexo a un rectángulo (Sutherland–Hodgman) */
function clipRect(poly, x0, y0, x1, y1) {
  const edges = [
    (p) => p.x >= x0,
    (p) => p.x <= x1,
    (p) => p.y >= y0,
    (p) => p.y <= y1,
  ];
  const inter = (a, b, k) => {
    let t;
    if (k === 0) t = (x0 - a.x) / (b.x - a.x);
    else if (k === 1) t = (x1 - a.x) / (b.x - a.x);
    else if (k === 2) t = (y0 - a.y) / (b.y - a.y);
    else t = (y1 - a.y) / (b.y - a.y);
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  };
  let out = poly;
  edges.forEach((inside, k) => {
    const inp = out;
    out = [];
    for (let i = 0; i < inp.length; i++) {
      const a = inp[i];
      const b = inp[(i + 1) % inp.length];
      if (inside(b)) {
        if (!inside(a)) out.push(inter(a, b, k));
        out.push(b);
      } else if (inside(a)) out.push(inter(a, b, k));
    }
  });
  return out;
}

export function priceLabel(price) {
  if (!price) return '';
  return String(price.fragments || price.gems || price.coins || 0);
}

export default class ItemCard extends Phaser.GameObjects.Container {
  constructor(scene, x, y, o = {}) {
    super(scene, x, y);
    scene.add.existing(this);
    this.o = o;
    const w = (this.w = o.w || 186);
    const h = (this.h = o.h || 232);
    const r = o.rarity || { color: 0x9aa5b1, dark: 0x5f6b77, glow: 0xdfe6ee, id: 'common', label: 'Común' };
    this.rarity = r;
    const sil = o.state === 'silhouette';

    // brillo exterior (rareza) + sombra
    this.glow = scene.add.graphics();
    this.add(this.glow);
    const g = scene.add.graphics();
    g.fillStyle(0x000000, 0.28).fillRoundedRect(-w / 2, -h / 2 + 8, w, h, 22);
    g.fillStyle(COLORS.border, 1).fillRoundedRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8, 26);
    g.fillStyle(sil ? 0x4a4560 : r.color, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 22);
    // interior: degradado de la rareza (claro arriba) + franja inferior crema para el texto
    const top = sil ? 0x6a6480 : r.glow;
    const bot = sil ? 0x3a3550 : r.color;
    g.fillGradientStyle(top, top, bot, bot, 1);
    g.fillRect(-w / 2 + 8, -h / 2 + 8, w - 16, h - 78);
    g.fillStyle(0xffffff, 0.22).fillCircle(0, -h / 2 + 8 + (h - 78) * 0.45, Math.min(w, h - 78) * 0.42);
    g.fillStyle(sil ? 0xcfc8dc : COLORS.panel, 1).fillRoundedRect(-w / 2 + 8, h / 2 - 74, w - 16, 66, { tl: 0, tr: 0, bl: 16, br: 16 });
    g.fillStyle(0xffffff, 0.35).fillRoundedRect(-w / 2 + 12, -h / 2 + 11, w - 24, 10, 5);
    this.add(g);
    this.bgG = g;

    // miniatura
    const areaCy = -h / 2 + 8 + (h - 78) / 2;
    if (o.thumb) {
      o.thumb.setPosition(0, areaCy);
      this.add(o.thumb);
      this.thumb = o.thumb;
      if (sil) this.silhouette(o.thumb);
    }
    // estrellitas de rareza (esquina)
    if (!sil && r.id && r.id !== 'common') {
      const n = { rare: 1, epic: 2, legendary: 3 }[r.id] || 0;
      for (let i = 0; i < n; i++) {
        const s = scene.add.image(-w / 2 + 22 + i * 20, -h / 2 + 24, ensureArt(scene, 'icon_star'));
        fitTo(s, 22);
        this.add(s);
      }
    }

    // nombre
    const name = scene.add
      .text(0, h / 2 - 56, sil ? '???' : o.name || '', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '22px', color: '#2B2D42', align: 'center' })
      .setOrigin(0.5);
    if (name.width > w - 24) name.setScale((w - 24) / name.width);
    this.add(name);
    this.nameText = name;

    // fila inferior: precio / estado
    this.buildState(o);

    // destello animado de los legendarios
    if (r.id === 'legendary' && !sil) this.startShine();

    // descuento
    if (o.discount) this.ribbon(`-${o.discount}%`, 0xe53935);
    else if (o.badge) this.ribbon(o.badge, o.badgeColor || 0xff8a00);

    this.setSize(w, h);
    this.setInteractive({ useHandCursor: true });
    this.on('pointerdown', () => scene.tweens.add({ targets: this, scale: this.baseScale * 0.95, duration: 70 }));
    this.on('pointerout', () => scene.tweens.add({ targets: this, scale: this.baseScale, duration: 100 }));
    this.on('pointerup', (p) => {
      scene.tweens.add({ targets: this, scale: this.baseScale, duration: 100 });
      if (o.list && !o.list.canTap(p)) return;
      if ((scene.__modals || 0) > 0) return;
      AudioManager.play('click');
      if (o.onTap) o.onTap(this);
    });
    this.baseScale = 1;
  }

  silhouette(obj) {
    const walk = (c) => {
      if (c.setTintFill) c.setTintFill(0x14102a);
      if (c.list) c.list.forEach(walk);
    };
    walk(obj);
    obj.setAlpha(0.85);
  }

  buildState(o) {
    const s = this.scene;
    const w = this.w;
    const y = this.h / 2 - 24;
    const add = (obj) => {
      this.add(obj);
      return obj;
    };
    if (o.state === 'equipped' || o.state === 'owned') {
      const eq = o.state === 'equipped';
      const g = add(s.add.graphics());
      g.fillStyle(eq ? 0x1e9e54 : 0x3a8ee6, 1).fillRoundedRect(-w / 2 + 18, y - 16, w - 36, 32, 16);
      add(s.add.text(0, y, o.okText || (eq ? 'EQUIPADO' : 'TUYO'), { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '20px', color: '#FFFFFF' }).setOrigin(0.5));
      // marca de verificación en la esquina
      const c = add(s.add.graphics());
      c.fillStyle(COLORS.border, 1).fillCircle(w / 2 - 22, -this.h / 2 + 22, 17);
      c.fillStyle(eq ? 0x2ecc71 : 0x64b5f6, 1).fillCircle(w / 2 - 22, -this.h / 2 + 22, 14);
      c.lineStyle(4, 0xffffff, 1).beginPath();
      c.moveTo(w / 2 - 29, -this.h / 2 + 22);
      c.lineTo(w / 2 - 24, -this.h / 2 + 28);
      c.lineTo(w / 2 - 14, -this.h / 2 + 16);
      c.strokePath();
    } else if (o.state === 'locked' || o.state === 'silhouette') {
      const lock = add(s.add.image(-w / 2 + 26, y, ensureArt(s, 'icon_lock')));
      fitTo(lock, 30);
      const t = add(
        s.add.text(-w / 2 + 44, y, o.lockText || 'Bloqueado', { fontFamily: FONTS.body, fontStyle: 'bold', fontSize: '15px', color: '#7A3A10', wordWrap: { width: w - 60, useAdvancedWrap: true }, lineSpacing: -3 }).setOrigin(0, 0.5),
      );
      if (t.height > 40) t.setScale(40 / t.height);
    } else if (o.price) {
      const gems = !!o.price.gems;
      const frag = !!o.price.fragments; // 4.0: Mercado legendario (fragmentos de colección)
      const g = add(s.add.graphics());
      g.fillStyle(frag ? 0x8a3d12 : gems ? 0x6b3fb0 : 0xc98a10, 1).fillRoundedRect(-w / 2 + 18, y - 17, w - 36, 34, 17);
      g.fillStyle(frag ? 0xff8a3d : gems ? 0x9c6ade : 0xffc93c, 1).fillRoundedRect(-w / 2 + 20, y - 15, w - 40, 28, 14);
      const ic = add(s.add.image(-w / 2 + 38, y, ensureArt(s, frag ? 'icon_fragment4' : gems ? 'icon_gem' : 'icon_coin')));
      fitTo(ic, 28);
      add(s.add.text(8, y, priceLabel(o.price), { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '24px', color: '#FFFFFF', stroke: '#5D3A1A', strokeThickness: 4 }).setOrigin(0.5));
      if (o.oldPrice) {
        // precio anterior tachado en una pastilla blanca, abajo a la derecha de la miniatura
        const oy = this.h / 2 - 92;
        const ot = s.add.text(w / 2 - 22, oy, priceLabel(o.oldPrice), { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '20px', color: '#B71C1C' }).setOrigin(1, 0.5);
        const pg = add(s.add.graphics());
        pg.fillStyle(COLORS.border, 1).fillRoundedRect(ot.x - ot.width - 12, oy - 15, ot.width + 20, 30, 12);
        pg.fillStyle(0xffffff, 1).fillRoundedRect(ot.x - ot.width - 10, oy - 13, ot.width + 16, 26, 10);
        add(ot);
        const lg = add(s.add.graphics());
        lg.lineStyle(3, 0xb71c1c, 1).lineBetween(ot.x - ot.width - 2, oy + 6, ot.x + 2, oy - 6);
      }
    } else if (o.stateText) {
      add(s.add.text(0, y, o.stateText, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '20px', color: '#8A5A2B' }).setOrigin(0.5));
    }
  }

  ribbon(text, color) {
    const s = this.scene;
    const c = s.add.container(this.w / 2 - 34, -this.h / 2 + 30).setAngle(18);
    const g = s.add.graphics();
    g.fillStyle(COLORS.border, 1).fillRoundedRect(-44, -17, 88, 34, 12);
    g.fillStyle(color, 1).fillRoundedRect(-41, -14, 82, 28, 10);
    const t = s.add.text(0, 0, text, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '20px', color: '#FFFFFF' }).setOrigin(0.5);
    if (t.width > 76) t.setScale(76 / t.width);
    c.add([g, t]);
    this.add(c);
  }

  /** Destello diagonal que cruza la tarjeta en bucle + latido del brillo exterior */
  startShine() {
    const s = this.scene;
    const shine = s.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
    this.add(shine);
    const w = this.w;
    const h = this.h;
    const t0 = Math.random() * 2000;
    this._shineTick = (time) => {
      if (!this.active) return;
      const t = ((time + t0) % 2600) / 2600; // 0..1
      shine.clear();
      const glowA = 0.35 + 0.25 * Math.sin((time + t0) / 300);
      this.glow.clear();
      this.glow.fillStyle(this.rarity.glow, glowA * 0.6).fillRoundedRect(-w / 2 - 12, -h / 2 - 12, w + 24, h + 24, 32);
      if (t > 0.55) return;
      const cx = -w + (t / 0.55) * w * 2;
      const band = [
        { x: cx - 26, y: -h / 2 },
        { x: cx + 8, y: -h / 2 },
        { x: cx + 8 - h * 0.45, y: h / 2 },
        { x: cx - 26 - h * 0.45, y: h / 2 },
      ];
      const poly = clipRect(band, -w / 2 + 8, -h / 2 + 8, w / 2 - 8, h / 2 - 76);
      if (poly.length >= 3) shine.fillStyle(0xffffff, 0.45).fillPoints(poly, true);
    };
    s.events.on('update', this._shineTick);
    this.once('destroy', () => s.events.off('update', this._shineTick));
  }

  setSelected(on) {
    if (this.selG) this.selG.destroy();
    this.selG = null;
    if (on) {
      const g = this.scene.add.graphics();
      g.lineStyle(6, 0xffffff, 1).strokeRoundedRect(-this.w / 2 - 10, -this.h / 2 - 10, this.w + 20, this.h + 20, 30);
      g.lineStyle(3, 0xff8a00, 1).strokeRoundedRect(-this.w / 2 - 14, -this.h / 2 - 14, this.w + 28, this.h + 28, 32);
      this.addAt(g, 0);
      this.selG = g;
    }
    this.baseScale = on ? 1.04 : 1;
    this.setScale(this.baseScale);
    return this;
  }
}

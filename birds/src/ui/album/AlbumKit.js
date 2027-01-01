// PIEZAS DE INTERFAZ DEL ÁLBUM 4.0 (dueño: agente `album`): tarjetas ilustradas con rareza, siluetas, barras,
// textos en columna para las fichas, botón de filtro con lista desplegable y medallón de porcentaje.
//
//   makeCard(scene, entry, {w, h, onTap, list}) → Container (tarjeta de una ficha; .setSelected(bool), .entry)
//   Flow                 columna de textos/barras que va bajando sola (cuerpo de las fichas)
//   FilterButton         botón «Categoría: Todas» que abre una lista de opciones (táctil)
//   drawBar(g, x, y, w, h, frac, color)      ·   ringMedal(scene, x, y, r) → {container, set(pct)}
//   rarityPill(scene, x, y, rarityId, extra?) → Container   ·   silhouette(img)
//   sparkle(scene, parent, x, y, color) → tween de destello (tarjetas legendarias)
import { COLORS, FONTS, DEPTHS, GAME_W, GAME_H } from '../../config/constants.js';
import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import AudioManager from '../../core/AudioManager.js';
import { RARITIES } from '../../data/cosmetics.js';
import { makeItemThumb } from '../shop/ItemVisual.js';

export const INK = '#2B2D42';
export const BROWN = '#5D3A1A';
export const SOFT = '#8A5A2B';
const SIL = 0x1b2440;

export const rar = (id) => RARITIES[id] || RARITIES.common;

export function txt(scene, x, y, str, { size = 21, color = BROWN, font = 'body', wrap = 0, align = 'left', stroke = null, strokeThickness = 0, ox = 0, oy = 0 } = {}) {
  const cfg = { fontFamily: font === 'title' ? FONTS.title : FONTS.body, fontStyle: 'bold', fontSize: `${size}px`, color, align };
  if (wrap) cfg.wordWrap = { width: wrap, useAdvancedWrap: true };
  if (stroke) {
    cfg.stroke = stroke;
    cfg.strokeThickness = strokeThickness || 4;
  }
  return scene.add.text(x, y, str, cfg).setOrigin(ox, oy);
}

/** Imagen con respaldo procedural, escalada para caber en size × size */
export function art(scene, x, y, key, size) {
  PlaceholderFactory.ensure(scene, key);
  const k = scene.textures.exists(key) ? key : '__MISSING';
  const img = scene.add.image(x, y, k);
  const src = img.texture.getSourceImage();
  img.setScale(size / Math.max(src.width || 1, src.height || 1));
  return img;
}

/**
 * Zona pulsable. Es un rectángulo casi transparente y no una Zone a propósito: Phaser ordena lo pulsable por orden de
 * DIBUJO y una Zone no se dibuja, así que una tarjeta que ha salido por arriba de su lista podría «robar» el toque a
 * una pestaña. Con rectángulos manda la profundidad (pestañas > cabeceras > listas).
 */
export function hitRect(scene, x, y, w, h, hand = true) {
  return scene.add.rectangle(x, y, w, h, 0xffffff, 0.001).setInteractive(hand ? { useHandCursor: true } : undefined);
}

export function silhouette(img) {
  img.setTintFill(SIL);
  return img;
}

export function drawBar(g, x, y, w, h, frac, color = COLORS.ok, back = 0x000000) {
  const f = Math.max(0, Math.min(1, frac || 0));
  g.fillStyle(back, 0.22).fillRoundedRect(x, y, w, h, h / 2);
  if (f > 0) {
    const fw = Math.max(h, w * f);
    g.fillStyle(color, 1).fillRoundedRect(x, y, fw, h, h / 2);
    g.fillStyle(0xffffff, 0.35).fillRoundedRect(x + 3, y + 2, Math.max(2, fw - 6), h * 0.32, h * 0.16);
  }
  return g;
}

export function rarityPill(scene, x, y, rarityId, extra = '', label = null) {
  const r = rar(rarityId);
  const c = scene.add.container(x, y);
  const first = label === null ? r.label : label;
  const t = txt(scene, 0, 0, [first, extra].filter(Boolean).join(' · '), { size: 18, color: '#FFFFFF', font: 'title', ox: 0.5, oy: 0.5 });
  const w = t.width + 26;
  const g = scene.add.graphics();
  g.fillStyle(r.dark, 1).fillRoundedRect(-w / 2, -14, w, 30, 15);
  g.fillStyle(r.color, 1).fillRoundedRect(-w / 2, -16, w, 30, 15);
  c.add([g, t]);
  c.pillW = w;
  return c;
}

/** Estrella de cuatro puntas dibujada (sin símbolos de fuente) */
function star4(g, x, y, r, color, alpha = 1) {
  g.fillStyle(color, alpha);
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? r * 0.28 : r;
    if (i === 0) g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    else g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  g.fillPath();
}

export function sparkle(scene, parent, x, y, color = 0xffffff, size = 12, delay = 0) {
  const g = scene.add.graphics();
  star4(g, 0, 0, size, color, 1);
  g.setPosition(x, y).setScale(0);
  parent.add(g);
  const tw = scene.tweens.add({ targets: g, scale: 1, angle: 90, duration: 520, yoyo: true, repeat: -1, repeatDelay: 900 + Math.random() * 900, delay });
  g.once('destroy', () => tw.remove());
  return g;
}

/** Candado dibujado (para lo que aún no se tiene) */
export function lockIcon(scene, x, y, s = 1) {
  const g = scene.add.graphics();
  g.lineStyle(5 * s, 0xdfe6ee, 1).beginPath().arc(0, -7 * s, 9 * s, Math.PI, 0).strokePath();
  g.fillStyle(0xffc93c, 1).fillRoundedRect(-13 * s, -8 * s, 26 * s, 21 * s, 5 * s);
  g.fillStyle(0x5d3a1a, 1).fillCircle(0, 1 * s, 3.4 * s).fillRect(-1.5 * s, 2 * s, 3 * s, 7 * s);
  g.setPosition(x, y);
  return g;
}

/** Marca de «hecho» dibujada */
export function checkIcon(scene, x, y, s = 1, color = COLORS.ok) {
  const g = scene.add.graphics();
  g.fillStyle(color, 1).fillCircle(0, 0, 15 * s);
  g.lineStyle(5 * s, 0xffffff, 1).beginPath();
  g.moveTo(-7 * s, 0);
  g.lineTo(-2 * s, 6 * s);
  g.lineTo(8 * s, -6 * s);
  g.strokePath();
  g.setPosition(x, y);
  return g;
}

function newBadge(scene, x, y) {
  const c = scene.add.container(x, y);
  const t = txt(scene, 0, 0, '¡Nuevo!', { size: 17, color: '#FFFFFF', font: 'title', ox: 0.5, oy: 0.5 });
  const g = scene.add.graphics();
  g.fillStyle(0x9c1c22, 1).fillRoundedRect(-t.width / 2 - 10, -11, t.width + 20, 27, 12);
  g.fillStyle(COLORS.bad, 1).fillRoundedRect(-t.width / 2 - 10, -14, t.width + 20, 27, 12);
  c.add([g, t]);
  c.setAngle(-8);
  const tw = scene.tweens.add({ targets: c, scale: 1.12, duration: 480, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  c.once('destroy', () => tw.remove());
  return c;
}

/**
 * Tarjeta de una ficha. entry: {id, kind, name, texture, rarity, got, isNew, sub, special, item?, cover?, visible?}
 * `list` = ScrollList que la contiene (para distinguir toque de arrastre).
 */
export function makeCard(scene, entry, { w = 220, h = 250, onTap, list } = {}) {
  const c = scene.add.container(0, 0);
  c.entry = entry;
  const r = rar(entry.rarity);
  const shown = entry.got || entry.visible; // se ve el dibujo (los cosméticos sin conseguir se ven apagados)
  const known = entry.got;
  const R = 18;
  const x0 = -w / 2;
  const y0 = -h / 2;
  const ah = h - 96; // alto de la zona de la ilustración
  // el fondo de la tarjeta se dibuja UNA vez por estilo (rareza × estado) y se guarda como textura: una lista de
  // tarjetas son imágenes, no decenas de Graphics que se recalculan en cada fotograma (tablets modestas)
  const PAD = 10;
  const style = known ? 2 : shown ? 1 : 0;
  const key = `alb_card_${w}x${h}_${entry.rarity}_${style}_${entry.special && known ? 1 : 0}`;
  if (!scene.textures.exists(key)) {
    const g = scene.make.graphics({ x: 0, y: 0, add: false });
    const bx = PAD;
    const by = PAD;
    g.fillStyle(0x000000, 0.3).fillRoundedRect(bx, by + 7, w, h, R);
    if (entry.special && known) {
      // jefes legendarios: doble marco dorado
      g.fillStyle(0x7a4a00, 1).fillRoundedRect(bx - 5, by - 5, w + 10, h + 10, R + 5);
      g.fillStyle(0xffd54f, 1).fillRoundedRect(bx - 2, by - 2, w + 4, h + 4, R + 2);
    }
    g.fillStyle(known ? r.dark : 0x111827, 1).fillRoundedRect(bx, by, w, h, R);
    g.fillStyle(known ? r.color : shown ? 0x4a556b : 0x2a3550, 1).fillRoundedRect(bx + 3, by + 3, w - 6, h - 6, R - 2);
    g.fillStyle(known ? 0xfff6e5 : shown ? 0xd5dae3 : 0x3a4766, 1).fillRoundedRect(bx + 10, by + 10, w - 20, ah, R - 6);
    if (known) g.fillStyle(r.glow, 0.55).fillCircle(bx + w / 2, by + 10 + ah / 2, Math.min(w, ah) * 0.42);
    g.fillStyle(known ? 0xfffdf6 : shown ? 0xeceff4 : 0x232d47, 1).fillRoundedRect(bx + 10, by + ah + 16, w - 20, h - ah - 26, R - 8);
    g.generateTexture(key, w + PAD * 2, h + PAD * 2 + 8);
    g.destroy();
  }
  c.add(scene.add.image(x0 - PAD, y0 - PAD, key).setOrigin(0, 0));

  const cy = y0 + 10 + ah / 2;
  let pic = null;
  if (entry.kind === 'worlds') {
    PlaceholderFactory.ensure(scene, entry.cover);
    const key = scene.textures.exists(entry.cover) ? entry.cover : 'bg_world1';
    pic = scene.add.image(0, cy, key);
    const src = pic.texture.getSourceImage();
    const sc = Math.max((w - 24) / src.width, (ah - 4) / src.height);
    pic.setScale(sc);
    const cw = (w - 24) / sc;
    const chh = (ah - 4) / sc;
    pic.setCrop((src.width - cw) / 2, (src.height - chh) / 2, cw, chh);
    if (!known) pic.setTint(0x10182c);
    c.add(pic);
    c.coverKey = entry.cover;
  } else if (entry.kind === 'cosmetics') {
    // sin spoilers: un cosmético secreto del endgame no enseña su dibujo (solo el candado y «???»)
    pic = entry.secret ? lockIcon(scene, 0, cy, 1.5) : makeItemThumb(scene, entry.item, Math.min(w - 50, ah - 16));
    pic.setPosition(0, cy);
    if (!known) pic.setAlpha(0.5);
    c.add(pic);
  } else {
    pic = art(scene, 0, cy, entry.texture, Math.min(w - 44, ah - 14));
    if (!known) silhouette(pic);
    c.add(pic);
  }
  c.pic = pic;
  if (!known && !entry.secret) c.add(lockIcon(scene, w / 2 - 30, y0 + 34, 0.9));

  const name = txt(scene, 0, y0 + ah + 20, known || entry.visible ? entry.name : '???', { size: 20, color: known ? INK : shown ? '#4A556B' : '#C7D0E0', font: 'title', wrap: w - 28, align: 'center', ox: 0.5 });
  if (name.height > 42) name.setScale(Math.min(1, 42 / name.height));
  c.add(name);
  const subStr = known ? (entry.subOnly ? entry.sub : [r.label, entry.sub].filter(Boolean).join(' · ')) : entry.visible ? r.label : 'Sin descubrir';
  const sub = txt(scene, 0, h / 2 - 15, subStr, { size: 16, color: known ? `#${r.dark.toString(16).padStart(6, '0')}` : shown ? '#5F6B77' : '#8E9BB5', ox: 0.5, oy: 1 });
  if (sub.width > w - 26) sub.setScale((w - 26) / sub.width);
  c.add(sub);

  if (entry.isNew) {
    c.badge = newBadge(scene, x0 + 46, y0 + 20);
    c.add(c.badge);
  }
  c.clearNew = () => {
    if (c.badge && c.badge.scene) c.badge.destroy();
    c.badge = null;
  };
  if (known && (entry.special || entry.rarity === 'legendary')) {
    sparkle(scene, c, x0 + 26, y0 + ah - 6, 0xfff1a8, 11, 200);
    sparkle(scene, c, w / 2 - 26, y0 + 30, 0xffffff, 9, 900);
  }
  if (entry.kind === 'worlds' && entry.complete) c.add(checkIcon(scene, w / 2 - 30, y0 + 34, 1));

  // marco de selección
  const sel = scene.add.graphics();
  sel.lineStyle(6, 0xffffff, 1).strokeRoundedRect(x0 - 5, y0 - 5, w + 10, h + 10, R + 5);
  sel.lineStyle(3, COLORS.primary, 1).strokeRoundedRect(x0 - 9, y0 - 9, w + 18, h + 18, R + 8);
  sel.setVisible(false);
  c.add(sel);
  c.setSelected = (on) => {
    sel.setVisible(!!on);
    return c;
  };

  const zone = hitRect(scene, 0, 0, w, h);
  c.add(zone);
  zone.on('pointerover', () => !scene.sys.game.device.input.touch && scene.tweens.add({ targets: c, scale: 1.04, duration: 110 }));
  zone.on('pointerout', () => scene.tweens.add({ targets: c, scale: 1, duration: 110 }));
  zone.on('pointerup', (p) => {
    if (list && !list.canTap(p)) return;
    if (onTap) onTap(entry, c);
  });
  return c;
}

/** Columna de contenido de una ficha: cada llamada añade un bloque debajo del anterior */
export class Flow {
  constructor(scene, container, width, x = 0) {
    this.scene = scene;
    this.c = container;
    this.w = width;
    this.x = x;
    this.y = 0;
  }
  add(o) {
    this.c.add(o);
    return o;
  }
  gap(n = 10) {
    this.y += n;
    return this;
  }
  heading(str, color = '#B5651D') {
    const t = this.add(txt(this.scene, this.x, this.y, str, { size: 20, color, font: 'title' }));
    const g = this.add(this.scene.add.graphics());
    g.fillStyle(0x8a5a2b, 0.25).fillRect(this.x + t.width + 10, this.y + 13, Math.max(0, this.w - t.width - 10), 3);
    this.y += t.height + 4;
    return this;
  }
  para(str, o = {}) {
    if (!str) return this;
    const t = this.add(txt(this.scene, this.x, this.y, str, { size: 20, wrap: this.w, ...o }));
    t.setLineSpacing(-2);
    this.y += t.height + 6;
    return this;
  }
  bullets(list, o = {}) {
    for (const s of list || []) {
      const g = this.add(this.scene.add.graphics());
      g.fillStyle(o.dot || 0xff8a00, 1).fillCircle(this.x + 8, this.y + 14, 5);
      const t = this.add(txt(this.scene, this.x + 22, this.y, s, { size: 20, wrap: this.w - 22, ...o }));
      t.setLineSpacing(-2);
      this.y += t.height + 3;
    }
    this.y += 4;
    return this;
  }
  kv(label, value, color = INK) {
    const a = this.add(txt(this.scene, this.x, this.y, label, { size: 20, color: SOFT }));
    const b = this.add(txt(this.scene, this.x + this.w, this.y, String(value), { size: 20, color, wrap: Math.max(120, this.w - a.width - 16), align: 'right', ox: 1 }));
    this.y += Math.max(a.height, b.height) + 3;
    return this;
  }
  bar(label, frac, color, right = '') {
    const a = this.add(txt(this.scene, this.x, this.y, label, { size: 20, color: SOFT }));
    const bx = this.x + 150;
    const rw = right ? 92 : 0;
    const g = this.add(this.scene.add.graphics());
    drawBar(g, bx, this.y + 6, this.w - 150 - rw, 18, frac, color);
    if (right) this.add(txt(this.scene, this.x + this.w, this.y, right, { size: 20, color: INK, ox: 1 }));
    this.y += a.height + 4;
    return this;
  }
  /** Fila de estrellas (dificultad, resistencia): n de max, con icon_star */
  pips(label, n, max = 5, right = '') {
    const a = this.add(txt(this.scene, this.x, this.y, label, { size: 20, color: SOFT }));
    for (let i = 0; i < max; i++) {
      const im = this.add(art(this.scene, this.x + 162 + i * 30, this.y + 14, i < n ? 'icon_star' : 'icon_star_empty', 26));
      if (i >= n) im.setAlpha(0.6);
    }
    if (right) this.add(txt(this.scene, this.x + this.w, this.y, right, { size: 20, color: INK, ox: 1 }));
    this.y += a.height + 4;
    return this;
  }
  /** Fila con miniatura + texto (recompensas) */
  item(thumb, title, subtitle, done) {
    const h = 58;
    const g = this.add(this.scene.add.graphics());
    g.fillStyle(done ? 0xdff5e3 : 0xf3e7d0, 1).fillRoundedRect(this.x, this.y, this.w, h, 12);
    if (thumb) {
      thumb.setPosition(this.x + 32, this.y + h / 2);
      this.add(thumb);
    }
    const t = this.add(txt(this.scene, this.x + 66, this.y + 6, title, { size: 19, color: INK, font: 'title' }));
    if (t.width > this.w - 110) t.setScale((this.w - 110) / t.width);
    const s = this.add(txt(this.scene, this.x + 66, this.y + 30, subtitle, { size: 17, color: SOFT }));
    if (s.width > this.w - 110) s.setScale((this.w - 110) / s.width);
    if (done) this.add(checkIcon(this.scene, this.x + this.w - 24, this.y + h / 2, 0.8));
    else this.add(lockIcon(this.scene, this.x + this.w - 24, this.y + h / 2 + 2, 0.75));
    this.y += h + 6;
    return this;
  }
}

/** Medallón con anillo de progreso */
export function ringMedal(scene, x, y, r = 44) {
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  const t = txt(scene, 0, -6, '0 %', { size: 24, color: '#FFFFFF', font: 'title', stroke: '#5D3A1A', strokeThickness: 5, ox: 0.5, oy: 0.5 });
  const l = txt(scene, 0, 17, 'Álbum', { size: 15, color: '#FFE9B0', font: 'title', stroke: '#5D3A1A', strokeThickness: 4, ox: 0.5, oy: 0.5 });
  c.add([g, t, l]);
  const state = { v: 0 };
  const draw = () => {
    g.clear();
    g.fillStyle(0x000000, 0.3).fillCircle(0, 5, r + 4);
    g.fillStyle(0x5d3a1a, 1).fillCircle(0, 0, r + 4);
    g.fillStyle(0x8d5a34, 1).fillCircle(0, 0, r);
    g.lineStyle(9, 0x3b2414, 1).beginPath().arc(0, 0, r - 7, 0, Math.PI * 2).strokePath();
    if (state.v > 0) {
      g.lineStyle(9, 0xffc93c, 1).beginPath();
      g.arc(0, 0, r - 7, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * state.v) / 100, false);
      g.strokePath();
    }
    t.setText(`${Math.round(state.v)} %`);
  };
  draw();
  return {
    container: c,
    set(pct, animate = true) {
      if (!animate) {
        state.v = pct;
        draw();
        return;
      }
      scene.tweens.add({ targets: state, v: pct, duration: 700, ease: 'Cubic.easeOut', onUpdate: draw });
    },
  };
}

/** Botón de filtro con lista desplegable. options: [{id, label}] */
export class FilterButton {
  constructor(scene, x, y, { label, options, value = 'all', width = 230, onChange }) {
    this.scene = scene;
    this.label = label;
    this.options = options;
    this.value = value;
    this.w = width;
    this.onChange = onChange;
    this.x = x;
    this.y = y;
    this.c = scene.add.container(x, y);
    this.g = scene.add.graphics();
    this.t = txt(scene, -width / 2 + 14, 0, '', { size: 19, color: '#FFFFFF', font: 'title', oy: 0.5 });
    this.c.add([this.g, this.t]);
    const zone = hitRect(scene, 0, 0, width, 48);
    this.c.add(zone);
    zone.on('pointerup', () => (this.popup ? this.close() : this.open()));
    this.draw();
    scene.events.once('shutdown', () => this.close(true));
  }
  current() {
    return this.options.find((o) => o.id === this.value) || this.options[0];
  }
  draw() {
    const w = this.w;
    const on = this.value !== 'all';
    const g = this.g;
    g.clear();
    g.fillStyle(0x000000, 0.25).fillRoundedRect(-w / 2, -20, w, 48, 14);
    g.fillStyle(on ? 0xc25e00 : 0x2364b0, 1).fillRoundedRect(-w / 2, -24, w, 48, 14);
    g.fillStyle(on ? 0xff8a00 : 0x3a8ee6, 1).fillRoundedRect(-w / 2 + 3, -21, w - 6, 40, 11);
    // flecha dibujada
    g.fillStyle(0xffffff, 1).fillTriangle(w / 2 - 30, -6, w / 2 - 14, -6, w / 2 - 22, 5);
    this.t.setText(`${this.label}: ${this.current().label}`);
    this.t.setScale(1);
    if (this.t.width > w - 52) this.t.setScale((w - 52) / this.t.width);
  }
  set(id, silent = false) {
    if (!this.options.some((o) => o.id === id)) return false;
    this.value = id;
    this.draw();
    if (!silent && this.onChange) this.onChange(id);
    return true;
  }
  open() {
    const s = this.scene;
    if (this.popup) return;
    AudioManager.play('click');
    s.__modals = (s.__modals || 0) + 1;
    const rowH = 50;
    const h = this.options.length * rowH + 16;
    const w = this.w + 20;
    const px = Math.min(GAME_W - w / 2 - 10, this.x);
    const py = Math.min(this.y + 30, GAME_H - h - 10);
    const pop = s.add.container(0, 0).setDepth(DEPTHS.modal);
    const shade = hitRect(s, GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, false);
    shade.on('pointerup', () => this.close());
    pop.add(shade);
    const g = s.add.graphics();
    g.fillStyle(0x000000, 0.3).fillRoundedRect(px - w / 2, py + 8, w, h, 16);
    g.fillStyle(0x5d3a1a, 1).fillRoundedRect(px - w / 2 - 4, py - 4, w + 8, h + 8, 18);
    g.fillStyle(0xfff6e5, 1).fillRoundedRect(px - w / 2, py, w, h, 14);
    pop.add(g);
    this.options.forEach((o, i) => {
      const y = py + 8 + i * rowH + rowH / 2;
      const sel = o.id === this.value;
      const rg = s.add.graphics();
      if (sel) rg.fillStyle(0xffd98a, 1).fillRoundedRect(px - w / 2 + 8, y - rowH / 2 + 2, w - 16, rowH - 4, 10);
      pop.add(rg);
      pop.add(txt(s, px - w / 2 + 24, y, o.label, { size: 21, color: sel ? '#8A3D00' : BROWN, font: 'title', oy: 0.5 }));
      const z = hitRect(s, px, y, w - 8, rowH);
      z.on('pointerup', () => {
        this.close();
        this.set(o.id);
      });
      pop.add(z);
    });
    pop.setAlpha(0);
    s.tweens.add({ targets: pop, alpha: 1, duration: 120 });
    this.popup = pop;
  }
  close(silent = false) {
    if (!this.popup) return;
    const s = this.scene;
    s.__modals = Math.max(0, (s.__modals || 1) - 1);
    this.popup.destroy();
    this.popup = null;
    if (!silent) AudioManager.play('click');
  }
  destroy() {
    this.close(true);
    if (this.c.scene) this.c.destroy();
  }
}

export default { makeCard, Flow, FilterButton, drawBar, ringMedal, rarityPill, silhouette, sparkle, art, txt, lockIcon, checkIcon, rar };

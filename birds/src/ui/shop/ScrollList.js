// Lista con desplazamiento vertical dentro de una "ventana" recortada (máscara), para la Tienda y el Álbum.
// Arrastre con dedo/ratón con inercia, rueda del ratón y barra lateral arrastrable. A diferencia de ui/DragScroll.js
// (que mueve la cámara), aquí solo se mueve el contenido: el resto de la pantalla queda fijo.
// Los objetos pulsables comprueban list.canTap(pointer) en su pointerup (toque, no arrastre, y dentro de la ventana).
//
//   const list = new ScrollList(scene, {x, y, w, h});   // esquina superior izquierda de la ventana
//   list.content.add(obj) (coordenadas relativas a la esquina) · list.setContentHeight(h) · list.scrollTo(y)
//   list.destroy()

const TAP_SLOP = 14;

export default class ScrollList {
  constructor(scene, { x, y, w, h, barColor = 0xffffff, depth = 0 } = {}) {
    this.scene = scene;
    this.view = { x, y, w, h };
    this.root = scene.add.container(0, 0).setDepth(depth);
    this.content = scene.add.container(x, y);
    this.root.add(this.content);
    this.maskShape = scene.make.graphics({ x: 0, y: 0, add: false });
    this.maskShape.fillStyle(0xffffff).fillRect(x, y, w, h);
    this.content.setMask(this.maskShape.createGeometryMask());
    this.bar = scene.add.graphics();
    this.root.add(this.bar);
    this.barColor = barColor;
    this.contentH = h;
    this.pos = 0; // desplazamiento (0 = arriba)
    this.vel = 0;
    this.dragging = false;
    this.dist = 0;
    this.enabled = true;

    this._down = (p) => this.onDown(p);
    this._move = (p) => this.onMove(p);
    this._up = () => this.onUp();
    this._wheel = (p, objs, dx, dy) => this.onWheel(p, dy);
    this._update = (t, d) => this.update(d);
    scene.input.on('pointerdown', this._down);
    scene.input.on('pointermove', this._move);
    scene.input.on('pointerup', this._up);
    scene.input.on('pointerupoutside', this._up);
    scene.input.on('wheel', this._wheel);
    scene.events.on('update', this._update);
    scene.events.once('shutdown', () => this.destroy());
  }

  get max() {
    return Math.max(0, this.contentH - this.view.h);
  }

  inside(p) {
    const v = this.view;
    return p.x >= v.x && p.x <= v.x + v.w && p.y >= v.y && p.y <= v.y + v.h;
  }

  /** ¿Este pointerup es un toque válido (sin arrastre y dentro de la ventana)? */
  canTap(p) {
    return this.dist < TAP_SLOP && (!p || this.inside(p)) && !this.blocked();
  }

  /** Hay una ventana modal abierta encima */
  blocked() {
    return (this.scene.__modals || 0) > 0;
  }

  /** ¿El puntero está sobre la barra lateral (con margen generoso para el dedo)? */
  onBar(p) {
    const v = this.view;
    return this.max > 0 && p.x >= v.x + v.w - 6 && p.x <= v.x + v.w + 34 && p.y >= v.y && p.y <= v.y + v.h;
  }

  /** Coloca el contenido para que el centro de la barra quede bajo el puntero */
  barTo(p) {
    const v = this.view;
    const bh = Math.max(60, (v.h * v.h) / this.contentH);
    const t = Phaser.Math.Clamp((p.y - v.y - bh / 2) / Math.max(1, v.h - bh), 0, 1);
    this.vel = 0;
    this.setPos(t * this.max);
  }

  onDown(p) {
    if (this.enabled && !this.blocked() && this.onBar(p)) {
      this.barDrag = true;
      this.dist = TAP_SLOP; // no es un toque sobre una tarjeta
      this.barTo(p);
      return;
    }
    if (!this.enabled || !this.inside(p) || this.blocked()) return;
    this.dragging = true;
    this.dist = 0;
    this.lastY = p.y;
    this.vel = 0;
  }

  onMove(p) {
    if (this.barDrag) {
      if (p.isDown) this.barTo(p);
      else this.barDrag = false;
      return;
    }
    if (!this.dragging || !p.isDown) return;
    const dy = p.y - this.lastY;
    this.lastY = p.y;
    this.dist += Math.abs(dy);
    if (this.dist < TAP_SLOP) return;
    this.setPos(this.pos - dy);
    this.vel = -dy;
  }

  onUp() {
    this.barDrag = false;
    this.dragging = false;
  }

  onWheel(p, dy) {
    if (!this.enabled || !this.inside(p) || this.blocked()) return;
    this.vel = 0;
    this.setPos(this.pos + dy * 0.8);
  }

  setPos(v) {
    this.pos = Phaser.Math.Clamp(v, 0, this.max);
    this.content.y = this.view.y - this.pos;
    this.drawBar();
  }

  scrollTo(v) {
    this.vel = 0;
    this.setPos(v);
  }

  setContentHeight(h) {
    this.contentH = Math.max(this.view.h, h);
    this.setPos(this.pos);
  }

  drawBar() {
    const g = this.bar;
    g.clear();
    if (this.max <= 0) return;
    const v = this.view;
    const bh = Math.max(60, (v.h * v.h) / this.contentH);
    const by = v.y + ((v.h - bh) * this.pos) / this.max;
    g.fillStyle(0x000000, 0.18).fillRoundedRect(v.x + v.w + 4, v.y, 14, v.h, 7);
    g.fillStyle(this.barColor, 0.9).fillRoundedRect(v.x + v.w + 4, by, 14, bh, 7);
  }

  update(dt) {
    if (this.dragging || Math.abs(this.vel) < 0.2) return;
    this.setPos(this.pos + this.vel);
    this.vel *= Math.pow(0.9, (dt || 16) / 16);
  }

  clear() {
    this.content.removeAll(true);
    this.scrollTo(0);
  }

  destroy() {
    if (!this.scene) return;
    const s = this.scene;
    s.input.off('pointerdown', this._down);
    s.input.off('pointermove', this._move);
    s.input.off('pointerup', this._up);
    s.input.off('pointerupoutside', this._up);
    s.input.off('wheel', this._wheel);
    s.events.off('update', this._update);
    if (this.root.scene) this.root.destroy();
    this.maskShape.destroy();
    this.scene = null;
  }
}

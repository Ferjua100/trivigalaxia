// Desplazamiento por arrastre (ratón / dedo) con inercia, rueda del ratón y límites.
// Mueve la cámara principal de la escena (los elementos de UI fijos usan scrollFactor 0).
// Distingue "toque" de "arrastre": los objetos pulsables deben comprobar `wasTap()` en su pointerup.
//
// Uso:
//   this.scroller = new DragScroll(this, { axis: 'x', min: 0, max: contentW - GAME_W });
//   obj.on('pointerup', () => { if (this.scroller.wasTap()) abrir(); });

const TAP_SLOP = 14; // px de movimiento que todavía cuentan como toque

export default class DragScroll {
  /**
   * @param {Phaser.Scene} scene
   * @param {object} o
   * @param {'x'|'y'} [o.axis='x']
   * @param {number} [o.min=0]
   * @param {number} [o.max=0]
   * @param {Phaser.Cameras.Scene2D.Camera} [o.camera]
   * @param {Function} [o.onScroll] (pos) => void
   */
  constructor(scene, o = {}) {
    this.scene = scene;
    this.axis = o.axis || 'x';
    this.min = o.min || 0;
    this.max = Math.max(this.min, o.max || 0);
    this.cam = o.camera || scene.cameras.main;
    this.onScroll = o.onScroll;
    this.dragging = false;
    this.dist = 0; // distancia recorrida en el arrastre actual
    this.vel = 0;
    this.target = null; // destino animado (scrollTo)
    this.enabled = true;

    const key = this.axis === 'x' ? 'scrollX' : 'scrollY';
    this.key = key;

    scene.input.on('pointerdown', this.onDown, this);
    scene.input.on('pointermove', this.onMove, this);
    scene.input.on('pointerup', this.onUp, this);
    scene.input.on('pointerupoutside', this.onUp, this);
    scene.input.on('wheel', this.onWheel, this);
    scene.events.on('update', this.update, this);
    scene.events.once('shutdown', this.destroy, this);
  }

  get pos() {
    return this.cam[this.key];
  }

  set pos(v) {
    this.cam[this.key] = v;
    if (this.onScroll) this.onScroll(v);
  }

  coord(p) {
    return this.axis === 'x' ? p.x : p.y;
  }

  onDown(p) {
    if (!this.enabled) return;
    this.dragging = true;
    this.dist = 0;
    this.vel = 0;
    this.target = null;
    this.last = this.coord(p);
    this.lastT = performance.now();
  }

  onMove(p) {
    if (!this.dragging || !p.isDown) return;
    const c = this.coord(p);
    const d = c - this.last;
    this.dist += Math.abs(d);
    const now = performance.now();
    const dt = Math.max(1, now - this.lastT);
    // velocidad suavizada (px por ms)
    this.vel = this.vel * 0.6 + (-d / dt) * 0.4;
    this.last = c;
    this.lastT = now;
    let np = this.pos - d;
    // resistencia elástica fuera de los límites
    if (np < this.min) np = this.min - (this.min - np) * 0.5;
    if (np > this.max) np = this.max + (np - this.max) * 0.5;
    this.pos = np;
  }

  onUp() {
    if (!this.dragging) return;
    this.dragging = false;
    if (performance.now() - this.lastT > 120) this.vel = 0;
  }

  onWheel(p, objs, dx, dy) {
    if (!this.enabled) return;
    this.target = null;
    this.vel = 0;
    const d = Math.abs(dx) > Math.abs(dy) ? dx : dy;
    this.pos = Phaser.Math.Clamp(this.pos + d * 0.9, this.min, this.max);
  }

  /** true si el último gesto fue un toque (no un arrastre) */
  wasTap() {
    return this.dist < TAP_SLOP;
  }

  /** Desplaza suavemente hasta `v` (o al instante si instant=true) */
  scrollTo(v, instant = false) {
    const t = Phaser.Math.Clamp(v, this.min, this.max);
    if (instant) {
      this.pos = t;
      this.target = null;
    } else this.target = t;
  }

  setBounds(min, max) {
    this.min = min;
    this.max = Math.max(min, max);
  }

  update(time, delta) {
    if (this.dragging) return;
    const dt = Math.min(delta || 16, 50);
    if (this.target != null) {
      const np = this.pos + (this.target - this.pos) * Math.min(1, dt * 0.008);
      if (Math.abs(this.target - np) < 0.5) {
        this.pos = this.target;
        this.target = null;
      } else this.pos = np;
      return;
    }
    // inercia
    if (Math.abs(this.vel) > 0.01) {
      this.pos = this.pos + this.vel * dt;
      this.vel *= Math.pow(0.94, dt / 16);
    } else this.vel = 0;
    // vuelta elástica a los límites
    if (this.pos < this.min) {
      this.vel = 0;
      this.pos = this.pos + (this.min - this.pos) * Math.min(1, dt * 0.015);
      if (this.min - this.pos < 0.5) this.pos = this.min;
    } else if (this.pos > this.max) {
      this.vel = 0;
      this.pos = this.pos + (this.max - this.pos) * Math.min(1, dt * 0.015);
      if (this.pos - this.max < 0.5) this.pos = this.max;
    }
  }

  destroy() {
    const i = this.scene.input;
    i.off('pointerdown', this.onDown, this);
    i.off('pointermove', this.onMove, this);
    i.off('pointerup', this.onUp, this);
    i.off('pointerupoutside', this.onUp, this);
    i.off('wheel', this.onWheel, this);
    this.scene.events.off('update', this.update, this);
  }
}

export { DragScroll };

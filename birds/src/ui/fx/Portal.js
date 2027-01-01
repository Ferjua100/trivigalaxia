// PORTAL ANIMADO reutilizable (3.0, agente scenery). Sirve en cualquier escena (partida, mapa, descubrimiento).
//
//   import { Portal } from '../ui/fx/index.js';
//   const p = new Portal(scene, x, y, { size: 180, color: 'blue' });   // se abre solo
//   p.pulse();            // latido (algo entra o sale)
//   p.close({ destroy: true });
//
// Opciones: size (alto en px, 160) · color 'blue' | 'orange' | 'purple' | 'green' | 'gold' | número ·
//   frame: true usa el arte fx_portal_blue / fx_portal_orange como marco (solo blue/orange) ·
//   depth · scrollFactor · open: false (empieza cerrado; llama a open()) · particles: false · sound: true
// Coste: 4 imágenes + 1 emisor (≤ 14 partículas). destroy() lo limpia todo (también al cerrar la escena).

import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import AudioManager from '../../core/AudioManager.js';
import { DEPTHS } from '../../config/constants.js';

export const PORTAL_COLORS = { blue: 0x4fc3ff, orange: 0xff9a3a, purple: 0xb07cff, green: 0x6fe79a, gold: 0xffd54f };

export default class Portal {
  constructor(scene, x, y, opts = {}) {
    this.scene = scene;
    this.opts = { size: 160, color: 'blue', frame: true, depth: DEPTHS.fx - 2, particles: true, sound: false, ...opts };
    const o = this.opts;
    this.color = typeof o.color === 'number' ? o.color : PORTAL_COLORS[o.color] ?? PORTAL_COLORS.blue;
    this.tweens = [];
    this.isOpen = false;
    this.destroyed = false;
    for (const k of ['sc_glow', 'sc_swirl', 'sc_ring', 'sc_soft']) PlaceholderFactory.ensure(scene, k);

    const S = o.size;
    const c = (this.root = scene.add.container(x, y).setDepth(o.depth));
    if (o.scrollFactor != null) c.setScrollFactor(o.scrollFactor);
    // resplandor, remolino (ovalado), aro que late y marco de arte
    this.glow = scene.add.image(0, 0, 'sc_glow').setBlendMode('ADD').setTint(this.color).setAlpha(0.55).setScale((S * 1.9) / 128);
    this.swirl = scene.add.image(0, 0, 'sc_swirl').setBlendMode('ADD').setTint(this.color);
    this.swirlBox = scene.add.container(0, 0, [this.swirl]).setScale((S * 0.62) / 256, (S * 0.9) / 256); // óvalo vertical
    this.ring = scene.add.image(0, 0, 'sc_ring').setBlendMode('ADD').setTint(this.color).setAlpha(0);
    this.ringBox = scene.add.container(0, 0, [this.ring]).setScale((S * 0.7) / 256, S / 256);
    c.add([this.glow, this.swirlBox]);
    const frameKey = o.color === 'orange' ? 'fx_portal_orange' : o.color === 'blue' ? 'fx_portal_blue' : null;
    if (o.frame && frameKey && scene.textures.exists(frameKey)) {
      const f = (this.frame = scene.add.image(0, 0, frameKey));
      f.setScale(S / f.height);
      this.swirlBox.setScale((f.displayWidth * 0.6) / 256, (S * 0.7) / 256);
      c.add(f);
      // el remolino va por delante del marco (su centro es opaco), más tenue
      c.bringToTop(this.swirlBox);
      this.swirl.setAlpha(0.6);
    } else {
      // sin arte: un aro luminoso hace de marco
      this.rim = scene.add.image(0, 0, 'sc_ring').setTint(this.color);
      this.rimBox = scene.add.container(0, 0, [this.rim]).setScale((S * 0.78) / 256, (S * 1.08) / 256);
      c.add(this.rimBox);
    }
    c.add(this.ringBox);
    if (o.particles) {
      // chispas que caen hacia el centro
      this.sparks = scene.add.particles(0, 0, 'sc_soft', {
        emitZone: { type: 'edge', source: new Phaser.Geom.Ellipse(0, 0, S * 0.95, S * 1.25), quantity: 14 },
        moveToX: 0,
        moveToY: 0,
        lifespan: 900,
        scale: { start: 0.45, end: 0 },
        alpha: { start: 0.9, end: 0 },
        tint: [this.color, 0xffffff],
        blendMode: 'ADD',
        frequency: 110,
        maxAliveParticles: 14,
      });
      c.add(this.sparks);
    }
    const tw = (cfg) => {
      const t = scene.tweens.add(cfg);
      this.tweens.push(t);
      return t;
    };
    tw({ targets: this.swirl, angle: 360, duration: 2600, repeat: -1 });
    tw({ targets: this.glow, alpha: { from: 0.4, to: 0.7 }, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    if (this.rim) tw({ targets: this.rim, angle: -360, duration: 9000, repeat: -1 });
    this.onShutdown = () => this.destroy();
    scene.events.once('shutdown', this.onShutdown);
    c.setScale(0);
    if (o.open !== false) this.open();
  }

  get x() {
    return this.root.x;
  }

  get y() {
    return this.root.y;
  }

  setPosition(x, y) {
    this.root.setPosition(x, y);
    return this;
  }

  setDepth(d) {
    this.root.setDepth(d);
    return this;
  }

  /** Se abre creciendo desde un punto */
  open(ms = 520) {
    if (this.destroyed || this.isOpen) return this;
    this.isOpen = true;
    if (this.opts.sound) AudioManager.play('sc_portal_open');
    this.scene.tweens.add({ targets: this.root, scale: 1, duration: ms, ease: 'Back.easeOut' });
    this.pulse();
    return this;
  }

  /** Aro que se expande: algo entra o sale del portal */
  pulse() {
    if (this.destroyed) return this;
    this.ring.setScale(0.5).setAlpha(0.9);
    this.scene.tweens.add({ targets: this.ring, scale: 1.7, alpha: 0, duration: 520, ease: 'Cubic.easeOut' });
    return this;
  }

  /** Se cierra encogiéndose. {destroy: true} lo destruye al terminar */
  close({ ms = 380, destroy = false, onComplete } = {}) {
    if (this.destroyed) return this;
    this.isOpen = false;
    this.scene.tweens.add({
      targets: this.root,
      scale: 0,
      duration: ms,
      ease: 'Back.easeIn',
      onComplete: () => {
        if (destroy) this.destroy();
        if (onComplete) onComplete();
      },
    });
    return this;
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    const sc = this.scene;
    if (sc && sc.events) sc.events.off('shutdown', this.onShutdown);
    for (const t of this.tweens) {
      try {
        t.remove();
      } catch (e) {
        /* escena cerrándose */
      }
    }
    this.tweens = [];
    if (sc && sc.tweens) sc.tweens.killTweensOf([this.root, this.ring]);
    if (this.root && this.root.scene) this.root.destroy(true);
    this.root = null;
  }
}

export { Portal };

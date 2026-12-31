// Zonas / sensores (EXPANSIÓN 2.0): áreas que detectan qué entidades están dentro sin chocar.
// Las usan las mecánicas (campos de energía, zonas de gravedad invertida, portales…).
//
//   const z = scene.api.createZone({
//     x, y, w, h,            // rectángulo (o radius para círculo); angle opcional (grados)
//     kinds: ['bird', 'enemy', 'block'],   // qué entidades cuentan (por defecto todas)
//     onEnter(entity, zone), onExit(entity, zone), onStay(entity, zone, dt),   // dt en ms
//     visual: {color: 0x7c4dff, alpha: 0.18, stroke: true} | null,
//     data: {...}            // libre
//   });
//   z.inside → Set de entidades dentro;  z.destroy()
// onStay se llama una vez por frame (desde GameScene.update) con cada entidad dentro.

import { DEPTHS } from '../config/constants.js';

export default class Zones {
  constructor(scene) {
    this.scene = scene;
    this.zones = [];
    this.onEnd = this.onEnd.bind(this);
    scene.matter.world.on('collisionend', this.onEnd);
    scene.events.once('shutdown', () => this.destroy());
  }

  create(opts = {}) {
    const s = this.scene;
    const { x = 0, y = 0, w = 100, h = 100, radius = null, angle = 0 } = opts;
    const bodyOpts = { isStatic: true, isSensor: true, label: 'zone', angle: Phaser.Math.DegToRad(angle) };
    const body = radius ? s.matter.add.circle(x, y, radius, bodyOpts) : s.matter.add.rectangle(x, y, w, h, bodyOpts);
    const zone = {
      kind: 'zone',
      dead: false,
      body,
      x,
      y,
      w,
      h,
      radius,
      kinds: opts.kinds || null,
      inside: new Set(),
      data: opts.data || {},
      onEnter: opts.onEnter || null,
      onExit: opts.onExit || null,
      onStay: opts.onStay || null,
      gfx: null,
      destroy: () => this.remove(zone),
    };
    body.mbEntity = zone;
    if (opts.visual) {
      const v = opts.visual;
      const g = s.add.graphics().setDepth(v.depth ?? DEPTHS.blocks - 1);
      g.fillStyle(v.color ?? 0x7c4dff, v.alpha ?? 0.18);
      if (radius) g.fillCircle(x, y, radius);
      else g.fillRoundedRect(x - w / 2, y - h / 2, w, h, Math.min(24, w / 4, h / 4));
      if (v.stroke !== false) {
        g.lineStyle(4, v.color ?? 0x7c4dff, Math.min(1, (v.alpha ?? 0.18) * 3));
        if (radius) g.strokeCircle(x, y, radius);
        else g.strokeRoundedRect(x - w / 2, y - h / 2, w, h, Math.min(24, w / 4, h / 4));
      }
      zone.gfx = g;
    }
    this.zones.push(zone);
    return zone;
  }

  accepts(zone, e) {
    return e && !e.dead && e.kind !== 'zone' && e.kind !== 'ground' && (!zone.kinds || zone.kinds.includes(e.kind));
  }

  /** Lo llama Destruction en collisionstart con un par sensor */
  onSensorStart(ea, eb) {
    const pairs = [
      [ea, eb],
      [eb, ea],
    ];
    for (const [z, e] of pairs) {
      if (!z || z.kind !== 'zone' || z.dead || !this.accepts(z, e) || z.inside.has(e)) continue;
      z.inside.add(e);
      if (z.onEnter) this.safe(() => z.onEnter(e, z));
    }
  }

  onEnd(event) {
    for (const pair of event.pairs) {
      const ea = pair.bodyA.parent.mbEntity;
      const eb = pair.bodyB.parent.mbEntity;
      for (const [z, e] of [
        [ea, eb],
        [eb, ea],
      ]) {
        if (!z || z.kind !== 'zone' || !z.inside.has(e)) continue;
        z.inside.delete(e);
        if (z.onExit) this.safe(() => z.onExit(e, z));
      }
    }
  }

  /** Cada frame: onStay y limpieza de entidades muertas */
  update(dt) {
    for (const z of this.zones) {
      if (z.dead) continue;
      for (const e of [...z.inside]) {
        if (e.dead || e.state === 'done') {
          z.inside.delete(e);
          continue;
        }
        if (z.onStay) this.safe(() => z.onStay(e, z, dt));
      }
    }
  }

  remove(zone) {
    if (zone.dead) return;
    zone.dead = true;
    try {
      this.scene.matter.world.remove(zone.body);
    } catch (e) {
      /* ya eliminado */
    }
    if (zone.gfx) zone.gfx.destroy();
    this.zones = this.zones.filter((z) => z !== zone);
  }

  safe(fn) {
    try {
      fn();
    } catch (e) {
      console.error('[Zones] error en una zona', e);
    }
  }

  destroy() {
    try {
      this.scene.matter.world.off('collisionend', this.onEnd);
    } catch (e) {
      /* escena cerrada */
    }
    this.zones = [];
  }
}

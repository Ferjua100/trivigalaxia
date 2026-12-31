// TERRENO CON HUECOS (3.0, agente "mechanics"): fosos, búnkeres bajo el nivel del suelo y terreno que se
// derrumba. GameScene crea UN cuerpo de suelo (scene.groundBody); cuando una mecánica pide un hueco, este
// gestor lo sustituye por tramos de suelo a los lados del hueco + el fondo del foso, recorta el dibujo del
// suelo (máscara) y pinta el interior del hueco "en corte" (como un hormiguero) para que se vea lo de dentro.
//
//   const terrain = Terrain.get(scene);                       // uno por partida (scene.terrain)
//   const hole = terrain.addHole({ x1, x2, depth: 90 });      // depth = profundidad en px (abyss:true = sin fondo)
//   terrain.removeHole(hole);  terrain.holes;  terrain.holeAt(x) → hueco | null;  terrain.surfaceY(x)
//
// Sin huecos no se toca NADA (los niveles sin fosos usan el suelo original de GameScene).
// Lo usan las mecánicas `pit` y `collapsingGround` (systems/mechanics/v3.js).

import { DEPTHS, GROUND_Y, WORLD_W, WORLD_H } from '../config/constants.js';

const X_MIN = -1500;
const X_MAX = WORLD_W + 1500;
const THICK = 200;

export default class Terrain {
  /** Gestor de la partida (se crea la primera vez que alguien lo pide) */
  static get(scene) {
    if (!scene.terrain || scene.terrain.scene !== scene || scene.terrain.destroyed) scene.terrain = new Terrain(scene);
    return scene.terrain;
  }

  constructor(scene) {
    this.scene = scene;
    this.holes = [];
    this.bodies = []; // cuerpos creados por este gestor (el original de GameScene se retira al primer hueco)
    this.entity = (scene.groundBody && scene.groundBody.mbEntity) || { kind: 'ground', dead: false };
    this.gfx = null;
    this.maskGfx = null;
    this.destroyed = false;
    scene.events.once('shutdown', () => this.destroy());
  }

  /** Añade un hueco entre x1 y x2. depth = px bajo el suelo; abyss = sin fondo (lo que cae se pierde) */
  addHole({ x1, x2, depth = 90, abyss = false, color = 0x2b1a10 } = {}) {
    const hole = { x1: Math.min(x1, x2), x2: Math.max(x1, x2), depth: abyss ? 600 : depth, abyss: !!abyss, color };
    this.holes.push(hole);
    this.rebuild();
    return hole;
  }

  removeHole(hole) {
    const n = this.holes.length;
    this.holes = this.holes.filter((h) => h !== hole);
    if (this.holes.length !== n) this.rebuild();
  }

  holeAt(x) {
    return this.holes.find((h) => x > h.x1 && x < h.x2) || null;
  }

  /** y de la superficie pisable en x (suelo o fondo del foso) */
  surfaceY(x) {
    let y = GROUND_Y;
    for (const h of this.holes) if (x > h.x1 && x < h.x2) y = Math.max(y, GROUND_Y + h.depth);
    return y;
  }

  /** Tramos de suelo macizo [{x1, x2}] (lo que queda fuera de los huecos) */
  solidSpans() {
    const hs = this.holes.slice().sort((a, b) => a.x1 - b.x1);
    const out = [];
    let x = X_MIN;
    for (const h of hs) {
      if (h.x1 > x) out.push({ x1: x, x2: h.x1 });
      x = Math.max(x, h.x2);
    }
    if (x < X_MAX) out.push({ x1: x, x2: X_MAX });
    return out;
  }

  rebuild() {
    const s = this.scene;
    if (this.destroyed || !s.matter || !s.matter.world) return;
    const world = s.matter.world;
    const remove = (b) => {
      try {
        world.remove(b);
      } catch (e) {
        /* ya eliminado */
      }
    };
    if (s.groundBody && !this.bodies.includes(s.groundBody)) remove(s.groundBody);
    this.bodies.forEach(remove);
    this.bodies = [];
    const opts = { isStatic: true, friction: 1, frictionStatic: 2, restitution: 0.05, label: 'ground' };
    const add = (x1, x2, top) => {
      const b = s.matter.add.rectangle((x1 + x2) / 2, top + THICK / 2, x2 - x1, THICK, { ...opts });
      b.mbEntity = this.entity;
      this.bodies.push(b);
      return b;
    };
    for (const sp of this.solidSpans()) add(sp.x1, sp.x2, GROUND_Y);
    for (const h of this.holes) if (!h.abyss) add(h.x1, h.x2, GROUND_Y + h.depth);
    // compatibilidad: scene.groundBody sigue siendo "un" cuerpo de suelo (el de debajo del tirachinas)
    s.groundBody = this.bodies[0] || s.groundBody;
    if (s.destruction) s.destruction.wakeAll();
    this.redraw();
  }

  redraw() {
    const s = this.scene;
    if (!this.gfx) this.gfx = s.add.graphics().setDepth(DEPTHS.ground + 0.5);
    const g = this.gfx;
    g.clear();
    // el dibujo del suelo se recorta en los huecos (WebGL: máscara invertida). En Canvas se pinta encima.
    const webgl = s.game.renderer && s.game.renderer.type === Phaser.WEBGL;
    const gs = s.groundSprite;
    if (webgl && gs && gs.scene) {
      if (!this.maskGfx) {
        this.maskGfx = s.make.graphics({ x: 0, y: 0, add: false });
        const mask = this.maskGfx.createGeometryMask();
        mask.setInvertAlpha(true);
        gs.setMask(mask);
      }
      this.maskGfx.clear();
      this.maskGfx.fillStyle(0xffffff, 1);
      for (const h of this.holes) this.maskGfx.fillRect(h.x1, GROUND_Y - 40, h.x2 - h.x1, WORLD_H - GROUND_Y + 80);
    }
    for (const h of this.holes) {
      const w = h.x2 - h.x1;
      const bottom = Math.min(WORLD_H + 4, GROUND_Y + h.depth);
      const hgt = bottom - GROUND_Y;
      // interior en corte: tierra oscura, más oscura hacia abajo
      const bands = 6;
      for (let i = 0; i < bands; i++) {
        const k = i / (bands - 1);
        const c = Phaser.Display.Color.Interpolate.ColorWithColor(Phaser.Display.Color.ValueToColor(0x6b4426), Phaser.Display.Color.ValueToColor(h.abyss ? 0x0b0705 : h.color), 100, Math.round(100 * Math.min(1, k * 1.4)));
        g.fillStyle(Phaser.Display.Color.GetColor(c.r, c.g, c.b), 1);
        g.fillRect(h.x1, GROUND_Y + (hgt * i) / bands, w, hgt / bands + 1);
      }
      // paredes y borde: se ve claramente dónde termina el suelo firme
      g.fillStyle(0x3e2412, 1);
      g.fillRect(h.x1, GROUND_Y, 6, hgt);
      g.fillRect(h.x2 - 6, GROUND_Y, 6, hgt);
      g.fillStyle(0x8d5a34, 1);
      g.fillRect(h.x1 - 2, GROUND_Y - 3, 10, 6);
      g.fillRect(h.x2 - 8, GROUND_Y - 3, 10, 6);
      if (!h.abyss) {
        // suelo del foso (por debajo sigue la tierra)
        g.fillStyle(0x5d3a1f, 1);
        g.fillRect(h.x1, bottom, w, Math.max(0, WORLD_H - bottom + 4));
        g.fillStyle(0x8d6a45, 1);
        g.fillRect(h.x1 + 6, bottom - 3, w - 12, 5);
      }
    }
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    const s = this.scene;
    try {
      if (s.groundSprite && s.groundSprite.scene && this.maskGfx) s.groundSprite.clearMask(true);
    } catch (e) {
      /* escena cerrada */
    }
    if (this.maskGfx) this.maskGfx.destroy();
    if (this.gfx && this.gfx.scene) this.gfx.destroy();
    this.maskGfx = this.gfx = null;
    this.holes = [];
    this.bodies = [];
    if (s.terrain === this) s.terrain = null;
  }
}

export { Terrain };

// Utilidades compartidas por las mecánicas 3.0 (systems/mechanics/v3.js) y las acciones de mecanismos
// (systems/mechanisms/actions.js). Dueño: agente "mechanics".
//
//   MechHud.get(scene).set(id, {icon, text, color})   fichas de objetivo bajo la barra de estrellas
//                                                     («Núcleos 1/3», «Fase 1/2»…); .remove(id)
//   releaseBlocks(scene, blocks, opts)                bloques estáticos → dinámicos (caen): puentes, trampas
//   moveStatic(scene, blocks, {dx, dy, angle, pivot, ms, onDone})   mueve/gira bloques estáticos arrastrando lo que llevan encima
//   segSegDist(ax, ay, bx, by, cx, cy, dx, dy)        distancia entre dos segmentos
//   BIRD_BIT / markBird(bird)                         marca de colisión de los pájaros (la misma de los fantasmas 2.0)
//   mechs(scene, type)                                instancias vivas de una mecánica

import { GAME_W, DEPTHS, FONTS, COLORS } from '../../config/constants.js';
import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import { segDist } from '../util.js';

const M = () => Phaser.Physics.Matter.Matter;

/** Bit que llevan los pájaros en vuelo en collisionFilter.category (mismo valor que behaviors/world7.js) */
export const BIRD_BIT = 0x0200;
/** Categoría de las cúpulas de escudo: solo chocan con los pájaros */
export const DOME_CAT = 0x0400;

export function markBird(bird) {
  const f = bird && bird.body && bird.body.collisionFilter;
  if (f && !(f.category & BIRD_BIT)) f.category |= BIRD_BIT;
}

/** Instancias vivas de una mecánica (p. ej. mechs(scene, 'suspended')) */
export function mechs(scene, type) {
  const ms = scene.systems && scene.systems.get('MechanicsSystem');
  return ms ? ms.get(type) : [];
}

/** Distancia mínima entre los segmentos AB y CD (0 si se cruzan) */
export function segSegDist(ax, ay, bx, by, cx, cy, dx, dy) {
  const o = (px, py, qx, qy, rx, ry) => Math.sign((qx - px) * (ry - py) - (qy - py) * (rx - px));
  const o1 = o(ax, ay, bx, by, cx, cy);
  const o2 = o(ax, ay, bx, by, dx, dy);
  const o3 = o(cx, cy, dx, dy, ax, ay);
  const o4 = o(cx, cy, dx, dy, bx, by);
  if (o1 !== o2 && o3 !== o4) return 0;
  return Math.min(segDist(ax, ay, cx, cy, dx, dy), segDist(bx, by, cx, cy, dx, dy), segDist(cx, cy, ax, ay, bx, by), segDist(dx, dy, ax, ay, bx, by));
}

/**
 * Suelta bloques ESTÁTICOS: pasan a ser dinámicos y caen (un cuerpo creado estático no se puede
 * "despertar": se sustituye por uno dinámico igual). Devuelve los bloques nuevos.
 * opts.keepInvulnerable: no quitar la invulnerabilidad;  opts.vy: velocidad inicial hacia abajo
 */
export function releaseBlocks(scene, blocks, opts = {}) {
  const out = [];
  for (const b of blocks) {
    if (!b || b.dead) continue;
    if (!b.body.isStatic) {
      out.push(b);
      continue;
    }
    const def = { ...b.def, x: b.x, y: b.y, angle: Phaser.Math.RadToDeg(b.body.angle), static: false, invulnerable: opts.keepInvulnerable ? b.invulnerable : false };
    delete def.move;
    delete def.hold;
    const hp = b.hp;
    b.destroy();
    scene.api.spawnBlock(def, {
      anim: false,
      onCreated: (nb) => {
        nb.hp = Math.min(nb.maxHp, hp);
        if (opts.vy) M().Body.setVelocity(nb.body, { x: 0, y: opts.vy });
        out.push(nb);
      },
    });
  }
  scene.api.defer(() => scene.destruction && scene.destruction.wakeAll());
  return out;
}

/**
 * Mueve bloques ESTÁTICOS una sola vez (compuertas, puentes levadizos, ascensores) de forma cinemática:
 * en cada paso se les da la velocidad del movimiento, así lo que llevan encima viaja con ellos.
 *   {dx, dy}            desplazamiento total
 *   {angle, pivot}      giro en grados alrededor de pivot {x, y} (por defecto el centro de cada bloque)
 *   ms (de tiempo de simulación), ease, onDone
 * Devuelve true si ha puesto algo en marcha.
 */
export function moveStatic(scene, blocks, { dx = 0, dy = 0, angle = 0, pivot = null, ms = 900, ease = 'Sine.easeInOut', onDone = null } = {}) {
  const list = blocks.filter((b) => b && !b.dead && b.body.isStatic && !b.mover);
  if (!list.length) return false;
  if (scene.destruction) scene.destruction.wakeAll();
  // mientras dura el movimiento, el empujón de estos bloques no hace daño (un ascensor no aplasta a quien lleva)
  const moving = new Set(list);
  const soft = (amount, source) => (source && source.type === 'impact' && moving.has(source.entity) ? 0 : amount);
  const guarded = [...scene.enemies, ...scene.blocks].filter((e) => !e.dead && !moving.has(e));
  for (const e of guarded) {
    if (!e.damageFilters) e.damageFilters = [];
    e.damageFilters.push(soft);
  }
  const unguard = () => {
    for (const e of guarded) if (e.damageFilters) e.damageFilters = e.damageFilters.filter((f) => f !== soft);
  };
  const easeFn = Phaser.Tweens.Builders.GetEaseFunction(ease);
  let left = list.length;
  const finished = () => {
    if (--left > 0) return;
    if (scene.destruction) scene.destruction.wakeAll();
    scene.time.delayedCall(400, unguard);
    if (onDone) onDone();
  };
  // movimiento por PASOS de física (Block.stepMover, tipo 'once'): suave a cualquier FPS y lo de encima viaja con él
  for (const b of list) {
    b.mover = { type: 'once', t0: scene.physTime || 0, ms, ease: easeFn, x0: b.x, y0: b.y, a0: b.body.angle, px: pivot ? pivot.x : b.x, py: pivot ? pivot.y : b.y, dx, dy, rad: Phaser.Math.DegToRad(angle), onDone: finished };
    if (!scene.movers.includes(b)) scene.movers.push(b);
  }
  return true;
}

/**
 * Fichas de objetivo de las mecánicas (núcleos, fases, derrumbe…): fila centrada bajo la barra de
 * estrellas, fija en pantalla. Una ficha = icono opcional + texto corto.
 */
export class MechHud {
  static get(scene) {
    if (!scene.mechHud || scene.mechHud.scene !== scene || scene.mechHud.dead) scene.mechHud = new MechHud(scene);
    return scene.mechHud;
  }

  constructor(scene) {
    this.scene = scene;
    this.chips = new Map();
    this.dead = false;
    this.root = scene.add.container(0, 0).setScrollFactor(0).setDepth(DEPTHS.hud - 1);
    scene.events.once('shutdown', () => this.destroy());
  }

  /** Crea o actualiza una ficha. opts: {icon: clave de textura, text, color: '#RRGGBB' del texto, pulse: true} */
  set(id, { icon = null, text = '', color = '#2B2D42', pulse = false } = {}) {
    if (this.dead) return null;
    const s = this.scene;
    let c = this.chips.get(id);
    if (!c) {
      const box = s.add.container(0, 0);
      const bg = s.add.graphics();
      const label = s.add.text(0, 0, '', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '24px', color }).setOrigin(0, 0.5);
      box.add([bg, label]);
      c = { box, bg, label, img: null, icon: null, w: 0 };
      this.chips.set(id, c);
      this.root.add(box);
    }
    if (icon && c.icon !== icon) {
      if (c.img) c.img.destroy();
      PlaceholderFactory.ensure(s, icon);
      c.img = s.add.image(0, 0, icon);
      c.img.setScale(34 / Math.max(c.img.width, c.img.height));
      c.icon = icon;
      c.box.add(c.img);
    }
    c.label.setText(text).setColor(color);
    const iw = c.img ? 40 : 0;
    const w = 28 + iw + c.label.width;
    c.w = w;
    c.bg.clear();
    c.bg.fillStyle(COLORS.border, 1).fillRoundedRect(-w / 2 - 3, -23, w + 6, 46, 23);
    c.bg.fillStyle(COLORS.panel, 1).fillRoundedRect(-w / 2, -20, w, 40, 20);
    if (c.img) c.img.setPosition(-w / 2 + 14 + 17, 0);
    c.label.setPosition(-w / 2 + 14 + iw, -1);
    this.layout();
    if (pulse) {
      s.tweens.killTweensOf(c.box);
      c.box.setScale(1);
      s.tweens.add({ targets: c.box, scale: 1.18, duration: 130, yoyo: true, ease: 'Quad.easeOut' });
    }
    return c;
  }

  remove(id) {
    const c = this.chips.get(id);
    if (!c) return;
    this.scene.tweens.killTweensOf(c.box);
    c.box.destroy();
    this.chips.delete(id);
    this.layout();
  }

  layout() {
    const gap = 14;
    const list = [...this.chips.values()];
    const total = list.reduce((a, c) => a + c.w + 6, 0) + gap * Math.max(0, list.length - 1);
    let x = GAME_W / 2 - total / 2;
    for (const c of list) {
      c.box.setPosition(x + (c.w + 6) / 2, 132);
      x += c.w + 6 + gap;
    }
  }

  destroy() {
    if (this.dead) return;
    this.dead = true;
    this.chips.clear();
    if (this.root && this.root.scene) this.root.destroy();
    if (this.scene.mechHud === this) this.scene.mechHud = null;
  }
}

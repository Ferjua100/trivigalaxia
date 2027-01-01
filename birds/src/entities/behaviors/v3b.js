// COMPORTAMIENTOS de los enemigos 3.0 — grupo B "ESPECIALES" (dueño: agente enemies-b).
// Tipos en data/enemies/v3b.js. Formato y ganchos en entities/behaviors/index.js
// (`this` = {enemy, scene, api, cfg, anims}). Sonidos: audio/v3enemiesB.js (prefijo eb_).
//
// Ids (todos configurables con {id, ...cfg} en el tipo o en la entrada del nivel):
//   dimPortal   Mago dimensional: al apuntar abre un portal AZUL delante de él y uno NARANJA de salida; el
//               pájaro que toca el azul sale por el naranja con la misma velocidad. Si recibe daño y
//               sobrevive, al final del turno se teletransporta.   cfg {dist, rise, exit:{dx,dy}, radius, portals, blink, maxBlinks}
//   duplicator  Fantasma duplicador: crea copias falsas (sin cuerpo) y se mezcla con ellas. Una copia se
//               deshace al tocarla un pájaro; el real suelta chispitas.   cfg {copies, spread, shuffle}
//   driller     Robot perforador: entre disparos excava, rompe desde abajo un bloque apoyado en el suelo
//               y sale por otro sitio. Bajo tierra es intocable.           cfg {every, first, max, range}
//   dodger      Saltador: salta cuando el pájaro se acerca (lo esquiva) y queda CANSADO durante el
//               siguiente disparo.                                         cfg {range, height, ms}
//   fireballer  Dragón pequeño: bola de fuego avisada que empuja al pájaro (nunca lo elimina) y quema
//               madera. Tras disparar necesita un turno para recargar.     cfg {range, chargeMs, speed, burn, push, torch}
//   iceShaman   Chamán de hielo: al final del turno convierte en hielo (estado 'frozen') los bloques
//               cercanos; al morir se derriten.                            cfg {radius, count, every, max}
//
// Reglas (8-9 años): todo se AVISA (brillo, flecha, anillo, texto), todo tiene contrajuego y nada hace
// perder la partida ni castiga un fallo matemático. Lo que ocurre "de turno" usa onTurnResolved →
// {waitMs, focusX} para que la cámara lo enseñe.

import AudioManager from '../../core/AudioManager.js';
import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import { DEPTHS, GROUND_Y, WORLD_W } from '../../config/constants.js';
import { helpers } from './general.js';
import { BirdTouch, segDist } from '../../systems/util.js';

const M = () => Phaser.Physics.Matter.Matter;
const { settled, betweenShots, turnAction } = helpers;
const sfx = (name, opts) => AudioManager.play(name, opts);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Imagen de efecto (con respaldo procedural) */
function fxImage(scene, key, x, y, depth = DEPTHS.fx) {
  PlaceholderFactory.ensure(scene, key);
  return scene.add.image(x, y, key).setDepth(depth);
}

/** Pista de mecánica una sola vez por partida y por clave (no se repite con varios enemigos iguales) */
const HINTS = new WeakMap();
function hintOnce(beh, key, text, color = 0x7e57c2) {
  const owner = beh.scene.systems || beh.scene;
  let set = HINTS.get(owner);
  if (!set) HINTS.set(owner, (set = new Set()));
  if (set.has(key)) return;
  set.add(key);
  beh.api.hint(text, { color });
}

/** Sitios donde un enemigo puede ponerse de pie (bloques rectos o suelo) a una distancia [minD, maxD] */
function standSpots(beh, { minD = 120, maxD = 420, minX = 760 } = {}) {
  const e = beh.enemy;
  const r = e.radius;
  const sup = e.findSupport();
  const spots = [];
  for (const b of beh.api.blocks()) {
    if (!b.body || b.body.isSensor || b.mover) continue;
    if (Math.abs(Math.sin(2 * b.body.angle)) > 0.2) continue;
    if (b.body.bounds.max.x - b.body.bounds.min.x < r * 1.5) continue;
    if (sup && sup.entity === b) continue;
    spots.push({ x: b.x, y: b.body.bounds.min.y - r - 2 });
  }
  for (const dx of [-320, -220, -140, 140, 220, 320]) spots.push({ x: e.x + dx, y: GROUND_Y - r - 2, ground: true });
  return spots.filter((s) => {
    const d = Math.abs(s.x - e.x);
    return d >= minD && d <= maxD && s.x >= minX && s.x <= WORLD_W - 90 && s.y > 130 && e.isSpotFree(s.x, s.y, r * 0.95);
  });
}

/**
 * Aspecto de hielo de un bloque (solo instancia): cambia su textura base por la de hielo (también las
 * grietas) y la restaura al derretirse. El tinte/fragilidad/fricción los pone el estado 'frozen'.
 */
function iceLook(b, on) {
  if (!b || b.dead || !b.sprite || !b.sprite.scene) return;
  if (on) {
    if (b.ebIce) return;
    const key = Math.max(b.w, b.h) / Math.min(b.w, b.h) >= 2 ? 'block_ice' : 'block_ice_sq';
    if (!b.scene.textures.exists(key)) return;
    b.ebIce = { texBase: b.texBase, hasCracks: b.hasCracks };
    b.texBase = key;
    b.hasCracks = b.scene.textures.exists(`${key}_cracked1`);
  } else {
    if (!b.ebIce) return;
    b.texBase = b.ebIce.texBase;
    b.hasCracks = b.ebIce.hasCracks;
    b.ebIce = null;
  }
  b.sprite.setTexture(b.stage && b.hasCracks ? `${b.texBase}_cracked${b.stage}` : b.texBase);
  if (b.vertical) b.sprite.setDisplaySize(b.h, b.w);
  else b.sprite.setDisplaySize(b.w, b.h);
  b.baseScaleX = b.sprite.scaleX;
  b.baseScaleY = b.sprite.scaleY;
}

/** Coloca el cuerpo de un enemigo en (x, y) parado y despierto */
function placeBody(e, x, y) {
  const Mt = M();
  Mt.Sleeping.set(e.body, false);
  Mt.Body.setPosition(e.body, { x, y });
  Mt.Body.setVelocity(e.body, { x: 0, y: 0 });
  e.softLandUntil = (e.scene.gameTime || 0) + 500;
}

export default {
  // ===================================================================== MAGO DIMENSIONAL
  dimPortal: {
    spawn() {
      this.portals = null;
      this.touch = new BirdTouch();
      this.hit = false;
      this.blinks = 0;
      this.teleports = 0; // pájaros teletransportados (QA)
    },
    onAimStart() {
      if (this.enemy.dead || this.cfg.portals === false) return;
      this.openPortals();
    },
    portalSpots() {
      const e = this.enemy;
      const c = this.cfg;
      const pin = { x: e.x - (c.dist ?? 150), y: e.y - (c.rise ?? 8) };
      const out = c.exit ? { x: e.x + (c.exit.dx || 0), y: e.y + (c.exit.dy || 0) } : { x: pin.x - 240, y: pin.y - 300 };
      out.x = clamp(out.x, 640, WORLD_W - 120);
      out.y = clamp(out.y, 150, GROUND_Y - 90);
      return { in: pin, out };
    },
    openPortals() {
      this.closePortals(true);
      const s = this.scene;
      const e = this.enemy;
      const p = this.portalSpots();
      const R = this.cfg.radius ?? 46;
      const mk = (key, pt) => {
        const img = fxImage(s, key, pt.x, pt.y, DEPTHS.enemies + 3);
        const k = (R * 2.5) / (img.height || 256);
        img.setScale(0.01).setAlpha(0.95);
        const grow = s.tweens.add({ targets: img, scaleX: k, scaleY: k, duration: 360, ease: 'Back.easeOut' });
        const pulse = s.tweens.add({ targets: img, scaleX: k * 1.08, scaleY: k * 0.95, duration: 620, yoyo: true, repeat: -1, delay: 380, ease: 'Sine.easeInOut' });
        return { img, tweens: [grow, pulse] };
      };
      // línea de puntos que une los dos portales: se entiende de un vistazo adónde lleva
      const g = s.add.graphics().setDepth(DEPTHS.enemies + 2).setAlpha(0);
      const n = Math.max(4, Math.round(Math.hypot(p.out.x - p.in.x, p.out.y - p.in.y) / 34));
      for (let i = 1; i < n; i++) {
        const k = i / n;
        const px = p.in.x + (p.out.x - p.in.x) * k;
        const py = p.in.y + (p.out.y - p.in.y) * k;
        g.fillStyle(0xffffff, 0.9).fillCircle(px, py, 7);
        g.fillStyle(k < 0.5 ? 0x1e88e5 : 0xfb8c00, 1).fillCircle(px, py, 5);
      }
      const gt = s.tweens.add({ targets: g, alpha: 0.9, duration: 400, delay: 200 });
      this.portals = { a: mk('fx_portal_blue', p.in), b: mk('fx_portal_orange', p.out), g, gt, p, R };
      this.anims.cast(e, 0x7c4dff, 520);
      sfx('eb_portal_open', { minGap: 0.2 });
      hintOnce(this, 'dimmage', 'El mago abre portales: lo que entra por el azul sale por el naranja. ¡Tira por encima!', 0x5e35b1);
    },
    closePortals(instant = false) {
      const P = this.portals;
      if (!P) return;
      this.portals = null;
      const s = this.scene;
      for (const o of [P.a, P.b]) {
        o.tweens.forEach((t) => t.stop());
        if (!o.img.scene) continue;
        if (instant) o.img.destroy();
        else s.tweens.add({ targets: o.img, scaleX: 0.01, scaleY: 0.01, alpha: 0, duration: 220, onComplete: () => o.img.destroy() });
      }
      P.gt.stop();
      if (P.g.scene) P.g.destroy();
    },
    onBirdUpdate(bird) {
      const P = this.portals;
      if (!P || !bird || bird.state !== 'flying' || !bird.body || bird.ebPorted) return;
      this.touch.step(bird, (x0, y0, x1, y1) => {
        if (segDist(P.p.in.x, P.p.in.y, x0, y0, x1, y1) > P.R + (bird.radius || 20) * 0.5) return;
        this.teleportBird(bird, P);
      });
    },
    teleportBird(bird, P) {
      const Mt = M();
      const v = { x: bird.body.velocity.x, y: bird.body.velocity.y };
      bird.ebPorted = true; // un pájaro solo cruza una vez por disparo
      this.teleports++;
      this.api.burst('spark', bird.x, bird.y, 12, 0x64b5f6);
      this.anims.pulse(this.scene, P.p.in.x, P.p.in.y, 80, 0x64b5f6, 380);
      Mt.Body.setPosition(bird.body, { x: P.p.out.x, y: P.p.out.y });
      Mt.Body.setVelocity(bird.body, v);
      this.touch.forget(bird);
      this.anims.pulse(this.scene, P.p.out.x, P.p.out.y, 80, 0xffb74d, 380);
      this.api.burst('spark', P.p.out.x, P.p.out.y, 12, 0xffb74d);
      this.api.floatText(P.p.out.x, P.p.out.y - 60, '¡Zas!', { color: '#FFCC80', size: 34 });
      sfx('eb_portal_warp');
      this.closePortals();
    },
    onBirdFinished(bird) {
      this.touch.forget(bird);
    },
    onDamage(amount) {
      if (amount >= 0.8) this.hit = true;
      return amount;
    },
    onTurnResolved() {
      const e = this.enemy;
      this.closePortals();
      this.touch.clear();
      const wasHit = this.hit;
      this.hit = false;
      if (e.dead || e.frozen || !wasHit || this.cfg.blink === false || this.blinks >= (this.cfg.maxBlinks ?? 2)) return null;
      const spots = standSpots(this, { minD: 150, maxD: 460 });
      if (!spots.length) return null;
      const spot = spots[Math.floor(Math.random() * spots.length)];
      this.blinks++;
      return turnAction(this, () => this.blinkTo(spot), 1700);
    },
    /** Se teletransporta él mismo: portal naranja donde está, azul donde va a salir (avisado) */
    blinkTo(spot) {
      const s = this.scene;
      const e = this.enemy;
      const from = { x: e.x, y: e.y };
      const mk = (key, pt) => {
        const img = fxImage(s, key, pt.x, pt.y, DEPTHS.enemies + 3).setScale(0.01);
        const k = (e.radius * 3.2) / (img.height || 256);
        s.tweens.add({ targets: img, scaleX: k, scaleY: k, duration: 280, ease: 'Back.easeOut', yoyo: true, hold: 520, onComplete: () => img.destroy() });
      };
      mk('fx_portal_orange', from);
      mk('fx_portal_blue', spot);
      this.api.warnRing(spot.x, spot.y, e.radius + 22, { ms: 520, color: 0x7c4dff });
      this.anims.cast(e, 0xb388ff, 500);
      e.bark('¡Abracadabra!', '#D1C4E9');
      sfx('eb_portal_open');
      this.api.after(520, () => {
        if (e.dead) return;
        this.api.burst('spark', from.x, from.y, 10, 0xffb74d);
        placeBody(e, spot.x, spot.y);
        this.anims.appear(e, { from: 'portal', duration: 320 });
        sfx('eb_portal_warp');
        if (s.destruction) s.destruction.wakeAll();
      });
    },
    onDeath() {
      this.closePortals();
    },
    destroy() {
      this.closePortals(true);
    },
  },

  // ===================================================================== FANTASMA DUPLICADOR
  duplicator: {
    spawn() {
      const e = this.enemy;
      this.anchor = { x: e.x, y: e.y };
      this.home = { x: e.x, y: e.y }; // las copias y sus cambios de sitio se quedan alrededor de aquí
      this.decoys = [];
      this.popped = 0; // copias deshechas (QA)
      this.first = false;
      this.nextSpark = 0;
      this.phase = Math.random() * 6;
      e.ebDecoys = this.decoys;
    },
    update(t) {
      const e = this.enemy;
      const b = e.body;
      // flota en su sitio (sin gravedad): vuelve suavemente si algo lo empuja
      const dx = this.anchor.x - b.position.x;
      const dy = this.anchor.y - b.position.y;
      if (Math.abs(dx) + Math.abs(dy) > 2 || b.speed > 0.3) {
        M().Body.setVelocity(b, { x: b.velocity.x * 0.86 + dx * 0.012, y: b.velocity.y * 0.86 + dy * 0.012 });
      }
      e.animOffsetY = Math.sin(t * 0.003 + this.phase) * 6;
      // primera tanda de copias, con todo asentado y antes del primer disparo
      if (!this.first && settled(this.scene) && betweenShots(this.scene, this.api)) {
        this.first = true;
        this.summon();
      }
      // PISTA: solo el de verdad suelta chispitas
      if (t > this.nextSpark) {
        this.nextSpark = t + 900 + Math.random() * 700;
        if (this.decoys.length) this.api.burst('star', e.x + (Math.random() - 0.5) * e.radius, e.y - e.radius * 0.6, 1, 0xb9f6ca);
      }
      // copias: se mecen, parpadean de vez en cuando y se deshacen si un pájaro las toca
      const birds = this.api.birds();
      for (const d of [...this.decoys]) {
        if (!d.img.scene) continue;
        d.img.setPosition(d.x, d.y + Math.sin(t * 0.003 + d.phase) * 6);
        if (t > d.nextFlicker) {
          d.nextFlicker = t + 1800 + Math.random() * 1800;
          this.scene.tweens.add({ targets: d.img, alpha: 0.4, duration: 110, yoyo: true, repeat: 1 });
        }
        for (const bird of birds) {
          if (Math.hypot(bird.x - d.x, bird.y - d.y) < e.radius + (bird.radius || 20)) {
            this.dissolve(d, '¡Era una copia!');
            break;
          }
        }
      }
    },
    slots() {
      const e = this.enemy;
      const sp = this.cfg.spread ?? 125;
      const out = [];
      for (const k of [-2, -1, 0, 1, 2]) {
        for (const dy of [0, -70, 60]) {
          const x = this.home.x + k * sp;
          const y = Math.min(this.home.y + dy, GROUND_Y - e.radius - 4);
          if (x < 760 || x > WORLD_W - 90 || y < 140) continue;
          if (Math.abs(x - this.anchor.x) < e.radius * 1.6) break; // ahí está el de verdad
          if (e.isSpotFree(x, y, e.radius * 0.9)) {
            out.push({ x, y });
            break;
          }
        }
      }
      return out;
    },
    /** Crea las copias que falten y se mezcla con ellas (nube de niebla: no se ve quién es quién) */
    summon() {
      const e = this.enemy;
      const s = this.scene;
      if (e.dead) return 0;
      const want = (this.cfg.copies ?? 2) - this.decoys.length;
      if (want <= 0) return 0;
      const free = this.slots().filter((p) => !this.decoys.some((d) => Math.abs(d.x - p.x) < e.radius * 1.6));
      Phaser.Utils.Array.Shuffle(free);
      const picked = free.slice(0, want);
      if (!picked.length) return 0;
      // el de verdad puede cambiarse a uno de los huecos nuevos
      if (this.cfg.shuffle !== false && Math.random() < 0.67) {
        const i = Math.floor(Math.random() * picked.length);
        const mine = picked[i];
        picked[i] = { x: this.anchor.x, y: this.anchor.y };
        this.anchor = { x: mine.x, y: mine.y };
        placeBody(e, mine.x, mine.y);
      }
      const mist = (x, y) => {
        this.api.burst('dust', x, y, 12, 0xb9f6ca);
        this.api.burst('dust', x, y, 6, 0xffffff);
      };
      mist(this.anchor.x, this.anchor.y);
      this.anims.appear(e, { from: 'pop', duration: 380 });
      for (const p of picked) {
        const img = s.add.image(p.x, p.y, e.sprite.texture.key).setDepth(DEPTHS.enemies);
        img.setOrigin(e.sprite.originX, e.sprite.originY).setScale(0.01).setAlpha(0.86);
        s.tweens.add({ targets: img, scaleX: e.baseScale, scaleY: e.baseScale, duration: 380, ease: 'Back.easeOut' });
        mist(p.x, p.y);
        this.decoys.push({ img, x: p.x, y: p.y, phase: Math.random() * 6, nextFlicker: (s.gameTime || 0) + 1200 + Math.random() * 1500 });
      }
      sfx('eb_ghost_split');
      e.bark('¡Buuu!', '#B9F6CA');
      hintOnce(this, 'dupghost', 'El fantasma hace copias: ¡solo uno es de verdad! Fíjate en el que suelta chispitas.', 0x26a69a);
      return picked.length;
    },
    dissolve(d, text = null) {
      const i = this.decoys.indexOf(d);
      if (i < 0) return;
      this.decoys.splice(i, 1);
      this.popped++;
      const s = this.scene;
      this.api.burst('dust', d.x, d.y, 14, 0xe0f2f1);
      if (text) this.api.floatText(d.x, d.y - this.enemy.radius - 20, text, { color: '#B9F6CA', size: 28 });
      sfx('eb_ghost_poof', { minGap: 0.08 });
      if (d.img.scene) s.tweens.add({ targets: d.img, alpha: 0, scaleX: d.img.scaleX * 1.5, scaleY: d.img.scaleY * 0.5, duration: 240, onComplete: () => d.img.destroy() });
    },
    onDamage(amount) {
      // pillado: las copias que queden se deshacen
      if (amount >= 0.8) for (const d of [...this.decoys]) this.dissolve(d);
      return amount;
    },
    onTurnResolved() {
      const e = this.enemy;
      if (e.dead || e.frozen || this.decoys.length >= (this.cfg.copies ?? 2)) return null;
      if (!this.slots().length) return null;
      return turnAction(this, () => this.summon(), 1300);
    },
    onDeath() {
      for (const d of [...this.decoys]) this.dissolve(d);
    },
    destroy() {
      for (const d of this.decoys) if (d.img.scene) d.img.destroy();
      this.decoys.length = 0;
    },
  },

  // ===================================================================== ROBOT PERFORADOR
  driller: {
    spawn() {
      this.turn = 0;
      this.digs = 0;
      this.under = null; // {mask, grav} mientras está bajo tierra
      this.timers = [];
    },
    later(ms, fn) {
      this.timers.push(
        this.api.after(ms, () => {
          if (!this.enemy.dead) fn();
        }),
      );
    },
    /** Bloque apoyado en el suelo más cercano (lo que sostiene una estructura) */
    pickTarget() {
      const e = this.enemy;
      const range = this.cfg.range ?? 560;
      let best = null;
      for (const b of this.api.blocks()) {
        if (!b.body || b.body.isStatic || b.body.isSensor || b.invulnerable) continue;
        if (b.body.bounds.max.y < GROUND_Y - 8) continue;
        const d = Math.abs(b.x - e.x);
        if (d < 50 || d > range) continue;
        if (!best || d < best.d) best = { b, d };
      }
      return best ? best.b : null;
    },
    onTurnResolved() {
      const e = this.enemy;
      this.turn++;
      const every = this.cfg.every ?? 2;
      const first = this.cfg.first ?? 1;
      if (e.dead || e.frozen || this.under || this.digs >= (this.cfg.max ?? 3)) return null;
      if (this.turn < first || (this.turn - first) % every !== 0) return null;
      const sup = e.findSupport();
      if (!sup || !sup.ground || e.body.speed > 1.5) return null; // solo excava en tierra firme
      const target = this.pickTarget();
      const tx = target ? target.x : null;
      const exit = this.api.findGroundSpot(e.radius, { minX: Math.max(820, (tx ?? e.x) - 300), maxX: Math.min(WORLD_W - 100, (tx ?? e.x) + 300), avoid: tx != null ? [{ x: tx }] : [{ x: e.x }] });
      if (!target && !exit) return null;
      this.digs++;
      return turnAction(this, () => this.dig(target, exit), 2700);
    },
    dig(target, exit) {
      const e = this.enemy;
      const s = this.scene;
      const from = { x: e.x, y: e.y };
      const tx = target && !target.dead ? target.x : exit ? exit.x : e.x;
      // 1) aviso: tiembla, flecha hasta el objetivo y anillo donde va a romper
      this.anims.shake(e, 600, 5);
      e.bark('¡Brrrum!', '#FFCC80');
      sfx('eb_drill');
      this.api.warnArrow(from.x, GROUND_Y - 14, tx, GROUND_Y - 14, { ms: 700, color: 0xff9800 });
      if (target) this.api.warnRing(tx, GROUND_Y - 20, 46, { ms: 1300, color: 0xff9800 });
      hintOnce(this, 'drillbot', 'El robot perforador excava y rompe las estructuras desde abajo. ¡Dale cuando asome!', 0xef6c00);
      // 2) se hunde: bajo tierra no choca con nada ni recibe daño
      this.later(650, () => {
        const b = e.body;
        this.under = { mask: b.collisionFilter.mask, grav: b.ignoreGravity };
        b.collisionFilter.mask = 0;
        b.ignoreGravity = true;
        M().Body.setVelocity(b, { x: 0, y: 0 });
        e.invulnerable = true;
        this.api.burst('dust', from.x, GROUND_Y - 6, 16, 0x8d6e63);
        s.tweens.add({ targets: e, animOffsetY: e.radius * 2.4, visualAlpha: 0, duration: 320, ease: 'Quad.easeIn' });
        // rastro de tierra que avanza por el suelo
        const steps = 6;
        for (let i = 1; i <= steps; i++) {
          this.later(120 + i * 90, () => {
            const x = from.x + ((tx - from.x) * i) / steps;
            this.api.burst('dust', x, GROUND_Y - 4, 5, 0x8d6e63);
          });
        }
      });
      // 3) rompe desde abajo
      this.later(1400, () => {
        if (target && !target.dead) {
          this.api.burst('dust', tx, GROUND_Y - 10, 18, 0x8d6e63);
          this.api.burst('spark', tx, GROUND_Y - 20, 8, 0xffcc80);
          this.api.shake(180, 0.006);
          sfx('eb_drill_break');
          this.api.damage(target, 99999, { type: 'enemy', id: 'drillbot' });
        }
      });
      // 4) sale por otro sitio
      this.later(1850, () => {
        const out = exit && e.isSpotFree(exit.x, exit.y, e.radius * 0.9) ? exit : this.api.findGroundSpot(e.radius, { minX: Math.max(820, tx - 360), maxX: Math.min(WORLD_W - 100, tx + 360) }) || { x: from.x, y: GROUND_Y - e.radius - 1 };
        this.surface(out.x, out.y);
      });
    },
    surface(x, y) {
      const e = this.enemy;
      const u = this.under;
      if (!u) return;
      this.under = null;
      placeBody(e, x, y);
      e.body.collisionFilter.mask = u.mask;
      e.body.ignoreGravity = u.grav;
      e.invulnerable = false;
      this.api.burst('dust', x, GROUND_Y - 6, 18, 0x8d6e63);
      this.scene.tweens.add({ targets: e, animOffsetY: 0, visualAlpha: 1, duration: 300, ease: 'Back.easeOut' });
      e.squash = 1;
      sfx('eb_drill_out');
      if (this.scene.destruction) this.scene.destruction.wakeAll();
    },
    destroy() {
      this.timers.forEach((t) => t && t.remove && t.remove(false));
      this.timers = [];
      const e = this.enemy;
      if (this.under && e.body) {
        e.body.collisionFilter.mask = this.under.mask;
        e.body.ignoreGravity = this.under.grav;
        e.invulnerable = false;
      }
      this.under = null;
    },
  },

  // ===================================================================== SALTADOR
  dodger: {
    spawn() {
      this.tired = false;
      this.dodgedThisTurn = false;
      this.dodges = 0; // QA
      this.nextBounce = 1200 + Math.random() * 800;
    },
    update(t) {
      const e = this.enemy;
      if (e.isMoving) return;
      if (this.tired) return;
      // listo para saltar: botecitos sobre los muelles
      if (t > this.nextBounce && betweenShots(this.scene, this.api)) {
        this.nextBounce = t + 1500 + Math.random() * 900;
        this.anims.jumpUp(e, 14, 300);
      }
      if (this.dodgedThisTurn || !settled(this.scene)) return;
      const range = this.cfg.range ?? 250;
      for (const bird of this.api.birds()) {
        if (!bird.body || bird.frozen) continue;
        const dx = e.x - bird.x;
        const dy = e.y - bird.y;
        const d = Math.hypot(dx, dy);
        if (d > range) continue;
        const v = bird.body.velocity;
        if (v.x * dx + v.y * dy <= 0) continue; // se aleja
        this.dodge();
        return;
      }
    },
    dodge() {
      const e = this.enemy;
      this.dodgedThisTurn = true;
      this.tired = true;
      this.dodges++;
      const x = e.x;
      const y = e.y;
      sfx('eb_boing');
      e.bark('¡Boing!', '#C5E1A5');
      this.api.burst('dust', x, y + e.radius, 8, 0xd7ccc8);
      e.hopTo(x, y, {
        ms: this.cfg.ms ?? 900,
        height: this.cfg.height ?? 250,
        onDone: () => {
          sfx('enemy_land');
          this.api.burst('dust', e.x, e.y + e.radius, 8, 0xd7ccc8);
          this.setTired(true);
        },
      });
      hintOnce(this, 'jumper', 'El saltarín esquiva de un salto… y luego se cansa. ¡El siguiente disparo lo pilla!', 0x558b2f);
    },
    setTired(on) {
      const e = this.enemy;
      if (e.dead) return;
      if (on) {
        e.scaleMul = { x: 1.08, y: 0.84 }; // muelles aplastados
        e.sprite.setTint(0xcfd8dc);
        e.bark('¡Uf!', '#CFD8DC', 0);
        e.stun(1400);
      } else {
        e.scaleMul = { x: 1, y: 1 };
        e.sprite.clearTint();
      }
    },
    onTurnResolved() {
      const e = this.enemy;
      if (e.dead) return null;
      if (this.dodgedThisTurn) {
        // acaba de esquivar: sigue cansado durante todo el disparo siguiente
        this.dodgedThisTurn = false;
        return null;
      }
      if (this.tired) {
        this.tired = false;
        this.setTired(false);
        e.bark('¡Listo!', '#C5E1A5');
        this.anims.jumpUp(e, 20, 320);
      }
      return null;
    },
    destroy() {
      this.enemy.scaleMul = { x: 1, y: 1 };
    },
  },

  // ===================================================================== DRAGÓN PEQUEÑO
  fireballer: {
    spawn() {
      this.ball = null;
      this.charging = false;
      this.cooling = false; // tras disparar: echa humo y no puede volver a disparar hasta pasar un turno
      this.firedThisTurn = false;
      this.fired = 0; // QA
      this.pushed = 0;
      this.burned = 0;
      this.torches = 0;
      this.turn = 0;
      this.nextSmoke = 0;
    },
    mouth() {
      const e = this.enemy;
      return { x: e.x - e.radius * 1.05, y: e.y - e.radius * 0.25 };
    },
    update(t, dt) {
      const e = this.enemy;
      if (this.ball) this.stepBall(dt);
      if (this.cooling && t > this.nextSmoke) {
        this.nextSmoke = t + 420;
        const m = this.mouth();
        this.api.burst('dust', m.x, m.y - 6, 1, 0x9e9e9e);
      }
      if (this.cooling || this.charging || this.ball || this.firedThisTurn || !settled(this.scene)) return;
      const bird = this.api.currentBird();
      if (!bird || !bird.body || bird.frozen) return;
      // solo ve al pájaro que viene de frente (por la izquierda y sin caerle desde arriba)
      const dx = e.x - bird.x;
      const dy = e.y - bird.y;
      if (dx < 70 || Math.hypot(dx, dy) > (this.cfg.range ?? 560)) return;
      if (dy > dx * 0.9) return; // llega por encima: no lo ve
      this.fire({ bird });
    },
    /** Carga (aviso) y dispara. target = {bird} | {x, y, block} */
    fire(target) {
      const e = this.enemy;
      this.charging = true;
      if (!target.free) this.firedThisTurn = true;
      const ms = this.cfg.chargeMs ?? 300;
      this.anims.cast(e, 0xff7043, ms + 150);
      sfx('eb_fire_charge', { minGap: 0.2 });
      e.bark('¡Grrr!', '#FFAB91');
      const m = this.mouth();
      const aim = target.bird ? target.bird : target;
      this.api.warnArrow(m.x, m.y, m.x + (aim.x - m.x) * 0.45, m.y + (aim.y - m.y) * 0.45, { ms, color: 0xff7043 });
      this.api.after(ms, () => {
        this.charging = false;
        if (e.dead || e.frozen) return;
        this.shoot(target);
      });
    },
    shoot(target) {
      const e = this.enemy;
      const m = this.mouth();
      const aim = target.bird && target.bird.state === 'flying' ? target.bird : target.bird ? null : target;
      const ang = aim ? Math.atan2(aim.y - m.y, aim.x - m.x) : Math.PI;
      const img = fxImage(this.scene, 'fx_eb_fireball', m.x, m.y, DEPTHS.fx).setScale(0.7);
      this.ball = { img, x: m.x, y: m.y, ang, bird: target.bird || null, block: target.block || null, life: this.cfg.life ?? 1700, speed: this.cfg.speed ?? 560 };
      this.fired++;
      if (!target.free) this.cooling = true; // el fuego "de turno" (free) no le gasta la llama
      this.anims.lunge(e, -1, 14, 130);
      sfx('eb_fireball');
      hintOnce(this, 'babydragon', 'El dragoncito escupe fuego y luego necesita un turno para recargar. ¡Aprovecha!', 0xd84315);
    },
    stepBall(dt) {
      const b = this.ball;
      b.life -= dt;
      if (b.life <= 0 || !b.img.scene) return this.endBall(true);
      // persigue un poco al pájaro (giro limitado) para que el aviso sea fiable
      const tgt = b.bird && b.bird.state === 'flying' ? b.bird : null;
      if (tgt) {
        const want = Math.atan2(tgt.y - b.y, tgt.x - b.x);
        const diff = Phaser.Math.Angle.Wrap(want - b.ang);
        b.ang += clamp(diff, -0.0045 * dt, 0.0045 * dt);
      }
      const step = (b.speed * dt) / 1000;
      b.x += Math.cos(b.ang) * step;
      b.y += Math.sin(b.ang) * step;
      b.img.setPosition(b.x, b.y);
      b.img.rotation = b.ang + Math.PI;
      if (Math.random() < 0.6) this.api.burst('spark', b.x, b.y, 1, 0xffab40);
      // ¿toca a un pájaro? lo empuja (nunca lo elimina)
      for (const bird of this.api.birds()) {
        if (!bird.body || Math.hypot(bird.x - b.x, bird.y - b.y) > (bird.radius || 20) + 20) continue;
        const k = this.cfg.push ?? 0.5;
        const v = bird.body.velocity;
        M().Body.setVelocity(bird.body, { x: v.x * k + Math.cos(b.ang) * 4, y: v.y * k + Math.sin(b.ang) * 4 - 3 });
        this.pushed++;
        this.api.burst('spark', b.x, b.y, 14, 0xff7043);
        this.api.burst('dust', b.x, b.y, 8, 0x757575);
        this.api.floatText(b.x, b.y - 46, '¡Uy, quema!', { color: '#FFAB91', size: 30 });
        sfx('eb_fire_hit');
        return this.endBall(false);
      }
      // ¿toca un bloque? la madera arde; lo demás la apaga
      const blocks = this.api.blocks().filter((bl) => bl.body && !bl.body.isSensor);
      const hit = M().Query.point(
        blocks.map((bl) => bl.body),
        { x: b.x, y: b.y },
      )[0];
      if (hit && hit.mbEntity) {
        this.burn(hit.mbEntity, b.x, b.y);
        return this.endBall(false);
      }
      if (b.y > GROUND_Y - 6 || b.x < 300 || b.x > WORLD_W) this.endBall(true);
    },
    burn(block, x, y) {
      this.api.burst('spark', x, y, 12, 0xff7043);
      this.api.burst('dust', x, y, 8, 0x616161);
      sfx('eb_fire_hit');
      if (block.material !== 'wood' || block.invulnerable) {
        this.api.floatText(x, y - 36, '¡Pfff!', { color: '#CFD8DC', size: 26 });
        return;
      }
      this.burned++;
      this.api.floatText(x, y - 36, '¡Arde!', { color: '#FFAB91', size: 30 });
      if (!block.dead && block.sprite && block.sprite.scene) block.sprite.setTint(0x8d6e63); // chamuscado
      this.api.damage(block, this.cfg.burn ?? 55, { type: 'fire', id: 'babydragon' });
    },
    endBall(fade) {
      const b = this.ball;
      this.ball = null;
      if (!b || !b.img.scene) return;
      if (fade) this.scene.tweens.add({ targets: b.img, alpha: 0, scale: 0.2, duration: 220, onComplete: () => b.img.destroy() });
      else b.img.destroy();
    },
    /** Madera cercana a la que puede prender fuego entre disparos */
    pickWood() {
      const e = this.enemy;
      const m = this.mouth();
      let best = null;
      for (const bl of this.api.blocks()) {
        if (bl.material !== 'wood' || bl.invulnerable || !bl.body || bl.body.isSensor) continue;
        const d = Math.hypot(bl.x - m.x, bl.y - m.y);
        if (bl.x > e.x - 40 || d > 380 || d < 60) continue;
        const sup = e.findSupport();
        if (sup && sup.entity === bl) continue; // no quema lo que pisa
        if (!best || d < best.d) best = { bl, d };
      }
      return best ? best.bl : null;
    },
    onTurnResolved() {
      const e = this.enemy;
      this.turn++;
      if (e.dead) return null;
      const fired = this.firedThisTurn;
      this.firedThisTurn = false;
      if (fired) return null; // sigue echando humo durante el disparo siguiente
      if (this.cooling) {
        this.cooling = false;
        e.bark('¡Fuego listo!', '#FFAB91');
        return null;
      }
      // aburrido y con fuego: de vez en cuando chamusca la madera que tiene delante
      if (this.cfg.torch === false || e.frozen || this.torches >= (this.cfg.maxTorch ?? 2)) return null;
      const wood = this.pickWood();
      if (!wood) return null;
      this.torches++;
      return turnAction(
        this,
        () => this.fire({ x: wood.x, y: wood.y, block: wood, free: true }),
        1700,
      );
    },
    onDeath() {
      this.endBall(true);
    },
    destroy() {
      if (this.ball && this.ball.img.scene) this.ball.img.destroy();
      this.ball = null;
    },
  },

  // ===================================================================== CHAMÁN DE HIELO
  iceShaman: {
    spawn() {
      this.turn = 0;
      this.iced = []; // [{block, frictionStatic}]
      this.casts = 0;
      this.opened = false;
    },
    targets() {
      const e = this.enemy;
      const R = this.cfg.radius ?? 290;
      return this.api
        .blocksInRadius(e.x, e.y, R)
        .filter((b) => b.body && !b.body.isSensor && !b.invulnerable && !b.hasState('frozen') && b.material !== 'ice' && b.material !== 'tnt')
        .sort((a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y))
        .slice(0, this.cfg.count ?? 2);
    },
    update() {
      // primer conjuro: con todo asentado y antes del primer disparo (se ve desde el principio)
      if (this.opened || !settled(this.scene) || !betweenShots(this.scene, this.api)) return;
      this.opened = true;
      if (this.cfg.opening !== false && this.targets().length) this.castIce();
    },
    onTurnResolved() {
      const e = this.enemy;
      this.turn++;
      if (e.dead || e.frozen) return null;
      if (this.turn % (this.cfg.every ?? 1) !== 0 || this.iced.length >= (this.cfg.max ?? 8)) return null;
      if (!this.targets().length) return null;
      return turnAction(this, () => this.castIce(), 1750);
    },
    castIce() {
      const e = this.enemy;
      const s = this.scene;
      const list = this.targets();
      if (!list.length) return;
      this.casts++;
      this.anims.cast(e, 0x81d4fa, 620);
      this.api.warnRing(e.x, e.y, this.cfg.radius ?? 290, { ms: 600, color: 0x4fc3f7 });
      e.bark('¡Brrr!', '#B3E5FC');
      sfx('eb_ice_cast');
      hintOnce(this, 'iceshaman', 'El chamán convierte los bloques en hielo: resbalan… ¡y se rompen muy fácil!', 0x0288d1);
      this.api.after(600, () => {
        if (e.dead) return;
        const staff = { x: e.x - e.radius * 0.9, y: e.y - e.radius * 1.1 };
        for (const b of list) {
          if (b.dead || b.hasState('frozen')) continue;
          this.anims.beam(s, staff.x, staff.y, b.x, b.y, 0x81d4fa, 420);
          this.iced.push({ block: b, frictionStatic: b.body.frictionStatic, restitution: b.body.restitution });
          // propiedades de hielo: frágil (dmgMult del estado), resbaladizo y un poco más "rebotón"
          b.setState('frozen', true);
          iceLook(b, true);
          b.body.frictionStatic = 0.12;
          b.body.restitution = Math.max(b.body.restitution, 0.18);
          M().Sleeping.set(b.body, false);
          this.api.burst('spark', b.x, b.y, 10, 0xe1f5fe);
        }
        sfx('eb_ice_freeze');
      });
    },
    /** Al vencerlo, su hielo se derrite: los bloques recuperan sus propiedades */
    thaw() {
      for (const it of this.iced) {
        const b = it.block;
        if (!b || b.dead || !b.body) continue;
        b.setState('frozen', false);
        iceLook(b, false);
        b.body.frictionStatic = it.frictionStatic;
        b.body.restitution = it.restitution;
        this.api.burst('dust', b.x, b.y, 5, 0xb3e5fc);
      }
      if (this.iced.length) sfx('eb_ice_thaw');
      this.iced = [];
    },
    onDeath() {
      this.thaw();
    },
    destroy() {
      this.iced = [];
    },
  },
};

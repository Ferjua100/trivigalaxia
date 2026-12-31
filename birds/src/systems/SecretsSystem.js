// Sistema de OBJETOS SECRETOS (dueño: agente shop-collection). Prioridad 40 en el bus.
// En los niveles de campaña que esconden un secreto (data/secrets.js) y aún no se ha encontrado, crea un
// objeto brillante flotando en el aire (halo, rayos, destellos, balanceo). Se recoge cuando un PÁJARO lo toca:
//   - zona sensor (scene.api.createZone, kinds:['bird']) + comprobación por segmento en onBirdUpdate
//     (un pájaro muy rápido no lo atraviesa sin recogerlo, aunque el juego vaya a pocos fps);
//   - al recogerlo: animación + sonido + rótulo, save.collection.secrets[id] = timestamp y premio al
//     momento (no se pierde aunque se pierda el nivel); en onWin se añade a result.rewards.
// pos null en el dato → punto alcanzable elegido con la trayectoria real del tirachinas (mundos 7/8).
// No aparece en entrenamiento ni en desafíos.
//
// API de QA: scene.systems.get('SecretsSystem').secrets → [{id, x, y, collected}], .collect(id)

import SaveManager from '../core/SaveManager.js';
import AudioManager from '../core/AudioManager.js';
import EventBus from '../core/EventBus.js';
import { secretsForLevel } from '../data/secrets.js';
import Progression from '../progression/Progression.js';
import { ensureArt } from '../ui/shop/art.js';
import { fitTo } from '../ui/shop/ItemVisual.js';

const PICK_R = 50; // radio de recogida (px de mundo) además del radio del pájaro
const SIZE = 72; // tamaño del objeto en pantalla
const DEPTH = 13.5; // entre bloques/enemigos y el pájaro

function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Phaser.Math.Clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export default class SecretsSystem {
  static systemName = 'SecretsSystem';

  constructor(scene) {
    this.scene = scene;
    this.secrets = [];
    this.found = [];
    this.last = new Map(); // pájaro → última posición
  }

  active() {
    const sc = this.scene;
    return !sc.isTraining && (!sc.mode || sc.mode === 'campaign') && sc.level && sc.level.id;
  }

  create(scene, level) {
    if (!this.active()) return;
    const found = (SaveManager.get().collection || {}).secrets || {};
    for (const s of secretsForLevel(level.id)) {
      if (found[s.id]) continue;
      const pos = s.pos || this.autoPosition();
      if (!pos) continue;
      this.spawn(s, pos.x, pos.y);
    }
  }

  /** Punto alto alcanzable sin obstáculos delante (trayectoria prevista real, gravedad del nivel) */
  autoPosition() {
    const sc = this.scene;
    const sl = sc.slingshot;
    if (!sl || typeof sl.predict !== 'function' || typeof sl.velocityFor !== 'function') return { x: 700, y: 280 };
    const blocks = sc.blocks || [];
    const enemies = sc.enemies || [];
    const clear = (q, m) => !blocks.some((b) => Math.abs(q.x - b.x) < (b.w || 40) / 2 + m && Math.abs(q.y - b.y) < (b.h || 40) / 2 + m) && !enemies.some((e) => Math.hypot(q.x - e.x, q.y - e.y) < (e.radius || 30) + m);
    for (const [a, p] of [[55, 0.95], [60, 0.9], [50, 0.9], [65, 1], [45, 0.85]]) {
      const rad = (a * Math.PI) / 180;
      const len = p * 140;
      const pull = { x: -Math.cos(rad) * len, y: Math.sin(rad) * len };
      const v = sl.velocityFor(pull);
      const pts = sl.predict(v.x, v.y, sl.rest.x + pull.x, sl.rest.y + pull.y, 400) || [];
      const free = [];
      for (const q of pts) {
        if (!clear(q, 30)) break;
        free.push(q);
      }
      // punto del tramo libre: en la primera pantalla (x 350-900 px desde el tirachinas), alto pero visible,
      // con aire alrededor; si no hay, cualquier punto libre pasado el vértice
      let cand = free.filter((q) => q.x > sl.rest.x + 350 && q.x < sl.rest.x + 900 && q.y > 130 && q.y < 450 && clear(q, 90));
      if (!cand.length) cand = free.filter((q, i) => i > free.length * 0.45 && q.x > sl.rest.x + 300 && q.y > 60 && q.y < 520 && clear(q, 90));
      if (cand.length) {
        const q = cand[Math.floor(cand.length / 2)];
        return { x: Math.round(q.x), y: Math.round(q.y) };
      }
    }
    return null;
  }

  spawn(def, x, y) {
    const sc = this.scene;
    const key = ensureArt(sc, def.texture);
    const c = sc.add.container(x, y).setDepth(DEPTH);
    // halo suave + rayos giratorios
    const halo = sc.add.graphics();
    for (let i = 6; i >= 1; i--) halo.fillStyle(0xfff3a0, 0.07 * (7 - i)).fillCircle(0, 0, SIZE * 0.3 + i * 9);
    const rays = sc.add.graphics();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      rays.fillStyle(0xfff59d, 0.35).slice(0, 0, SIZE * 0.95, a, a + 0.16, false).fillPath();
    }
    const img = fitTo(sc.add.image(0, 0, key), SIZE);
    c.add([rays, halo, img]);
    sc.tweens.add({ targets: rays, angle: 360, duration: 6000, repeat: -1 });
    sc.tweens.add({ targets: img, y: -10, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    sc.tweens.add({ targets: halo, scale: 1.15, alpha: 0.7, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    // destellos que salen de vez en cuando
    const tw = sc.time.addEvent({
      delay: 650,
      loop: true,
      callback: () => {
        if (!c.active) return;
        const s = sc.add.image(x + Phaser.Math.Between(-30, 30), y + Phaser.Math.Between(-30, 30), ensureArt(sc, 'particle_star')).setDepth(DEPTH + 0.1).setScale(0).setBlendMode('ADD');
        sc.tweens.add({ targets: s, scale: 0.7, alpha: 0, angle: 180, duration: 700, onComplete: () => s.destroy() });
      },
    });
    const entry = { id: def.id, def, x, y, view: c, timer: tw, collected: false, zone: null };
    // zona sensor (se crea al acabar el paso de física)
    try {
      entry.zone = sc.api.createZone({ x, y, radius: PICK_R - 10, kinds: ['bird'], visual: null, onEnter: () => this.collect(def.id) });
    } catch (e) {
      /* la comprobación por segmento basta */
    }
    this.secrets.push(entry);
    return entry;
  }

  onBirdUpdate(bird) {
    if (!this.secrets.length || !bird) return;
    const prev = this.last.get(bird) || { x: bird.x, y: bird.y };
    for (const s of this.secrets) {
      if (s.collected) continue;
      if (segDist(s.x, s.y, prev.x, prev.y, bird.x, bird.y) <= PICK_R + (bird.radius || 26)) this.collect(s.id);
    }
    this.last.set(bird, { x: bird.x, y: bird.y });
  }

  onBirdFinished(bird) {
    this.last.delete(bird);
  }

  collect(id) {
    const s = this.secrets.find((e) => e.id === id && !e.collected);
    if (!s) return false;
    s.collected = true;
    const sc = this.scene;
    const def = s.def;
    SaveManager.update((sv) => {
      sv.collection.secrets[def.id] = Date.now();
    });
    const r = def.reward || {};
    if (r.gems) Progression.addGems(r.gems, 'secret');
    if (r.coins) Progression.addCoins(r.coins, 'secret');
    this.found.push(def.id);
    EventBus.emit('secret:found', { id: def.id, levelId: sc.level && sc.level.id });
    AudioManager.play('star', { intensity: 0.8 });
    AudioManager.play('coin');
    // animación: destello, el objeto gira, crece y sube hacia la cámara
    try {
      if (sc.destruction && sc.destruction.burst) sc.destruction.burst('star', s.x, s.y, 14);
      const ring = sc.add.image(s.x, s.y, ensureArt(sc, 'fx_ring')).setDepth(DEPTH + 1).setTint(0xfff59d).setScale(0.2);
      sc.tweens.add({ targets: ring, scale: 3, alpha: 0, duration: 600, onComplete: () => ring.destroy() });
    } catch (e) {
      /* efectos opcionales */
    }
    if (s.timer) s.timer.remove(false);
    if (s.zone && s.zone.destroy) sc.api.defer(() => s.zone.destroy());
    const v = s.view;
    sc.tweens.killTweensOf(v.list);
    sc.tweens.add({ targets: v, y: s.y - 120, scale: 1.8, angle: 360, duration: 700, ease: 'Back.easeOut' });
    sc.tweens.add({ targets: v, alpha: 0, delay: 900, duration: 400, onComplete: () => v.destroy() });
    const prize = r.gems ? `+${r.gems} ${r.gems === 1 ? 'gema' : 'gemas'}` : r.coins ? `+${r.coins} monedas` : '';
    try {
      sc.api.banner(`¡Objeto secreto!\n${def.name}`, { color: '#FFF59D', stroke: '#00695C', size: 56, ms: 1900, y: 340 });
      if (prize) sc.api.floatText(s.x, s.y - 60, prize, { color: '#D1B3FF', size: 40 });
    } catch (e) {
      /* rótulo opcional */
    }
    return true;
  }

  onWin(result) {
    if (!result || !this.found.length) return;
    if (!Array.isArray(result.rewards)) result.rewards = [];
    for (const id of this.found) result.rewards.push({ type: 'secret', id });
  }

  destroy() {
    for (const s of this.secrets) if (s.timer) s.timer.remove(false);
    this.secrets = [];
    this.last.clear();
  }
}

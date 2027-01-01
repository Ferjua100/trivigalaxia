// ESTELAS e IMPACTOS de cosméticos (dueño: agente cosmetics).
// Partículas reales de Phaser 3.80 (ParticleEmitter). Todas las medidas en px para un pájaro de radio 26
// y se escalan con el radio real (k = r / 26). Las texturas se normalizan por su ancho real, así una
// imagen de Higgsfield de 400 px en el manifest sale del mismo tamaño que el dibujo procedural de 96 px.
// Rendimiento: maxAliveParticles por emisor, emisores destruidos al acabar y al cerrar la escena.

import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import AudioManager from '../../core/AudioManager.js';
import { TRAILS4, IMPACTS4, CUSTOM_TRAILS } from './effects4.js'; // 4.0: estelas e impactos con fx4_* (solo datos y funciones)

const RAINBOW = [0xff5252, 0xffab40, 0xffee58, 0x69f0ae, 0x40c4ff, 0x7c4dff];
const PARTY = [0xff5252, 0xffd54f, 0x69f0ae, 0x40c4ff, 0xb388ff, 0xff80ab];
const AURORA = [0x69f0ae, 0x18ffff, 0x40c4ff, 0x7c4dff, 0xea80fc, 0x18ffff];
const FX_DEPTH = 30; // DEPTHS.fx

// ---------------------------------------------------------------------------
// 4.0 — PRESUPUESTO DE PARTÍCULAS. En tablet (pantalla táctil pequeña) se emite menos y con menos partículas vivas.
// fxQuality(): 1 en escritorio, 0.65 en tablet. setFxQuality(q) lo fuerza (pruebas / ajustes).
// ---------------------------------------------------------------------------
let QUALITY = null;
export function fxQuality() {
  if (QUALITY != null) return QUALITY;
  try {
    const touch = typeof navigator !== 'undefined' && (navigator.maxTouchPoints > 0 || 'ontouchstart' in window);
    const small = typeof window !== 'undefined' && Math.min(window.innerWidth, window.innerHeight) <= 820;
    QUALITY = touch && small ? 0.65 : touch ? 0.8 : 1;
  } catch (e) {
    QUALITY = 1;
  }
  return QUALITY;
}
export function setFxQuality(q) {
  QUALITY = q == null ? null : Math.min(1, Math.max(0.3, Number(q) || 1));
  return fxQuality();
}

export function texWidth(scene, key) {
  PlaceholderFactory.ensure(scene, key);
  try {
    const src = scene.textures.get(key).getSourceImage();
    return Math.max(1, src.width || 1);
  } catch (e) {
    return 64;
  }
}

/** Valor px → escala de la textura */
function sc(scene, key, px) {
  return px / texWidth(scene, key);
}

/**
 * Crea un emisor a partir de una capa simplificada:
 * {tex, size:[ini, fin] (px), twinkle:max (escala 0→max→0), life, rate, qty, speed, speedX, speedY, angle,
 *  gravityY, rotate, spin, add, tints, tintSeq, alpha:[ini, fin], max, spread (px, zona aleatoria)}
 */
export function makeEmitter(scene, L, k = 1, extra = {}) {
  const key = L.tex;
  const w = texWidth(scene, key);
  const cfg = {
    lifespan: L.life || 600,
    frequency: L.rate != null ? L.rate : -1,
    quantity: L.qty || 1,
    maxAliveParticles: L.max || 60,
    emitting: L.rate != null,
    ...extra,
  };
  if (L.twinkle) {
    const m = (L.twinkle * k) / w;
    cfg.scale = { onEmit: () => 0, onUpdate: (p, kk, t) => Math.sin(t * Math.PI) * m };
  } else if (L.size) {
    const [a, b] = L.size;
    const jitter = L.sizeJitter || 0;
    cfg.scale = { start: (a * k) / w, end: (b * k) / w, random: false };
    if (jitter) cfg.scale = { onEmit: () => ((a * k) / w) * (1 - jitter + Math.random() * jitter * 2), onUpdate: (p, kk, t, v) => v };
    // 4.0: `sizeVar` = cada partícula con su tamaño (± fracción) PERO conservando la evolución ini → fin
    if (L.sizeVar) {
      const f = new WeakMap();
      cfg.scale = {
        onEmit: (p) => {
          const j = 1 - L.sizeVar + Math.random() * L.sizeVar * 2;
          f.set(p, j);
          return ((a * k) / w) * j;
        },
        onUpdate: (p, kk, t) => (((a + (b - a) * t) * k) / w) * (f.get(p) || 1),
      };
    }
  }
  if (L.speed) cfg.speed = { min: L.speed[0] * k, max: L.speed[1] * k };
  if (L.speedX) cfg.speedX = { min: L.speedX[0] * k, max: L.speedX[1] * k };
  if (L.speedY) cfg.speedY = { min: L.speedY[0] * k, max: L.speedY[1] * k };
  // 4.0: `back` = velocidad en sentido CONTRARIO al vuelo (st = estado vivo de la estela: {dx, dy, rot})
  const st = extra.state || null;
  if (L.back && st) {
    const rnd = (a) => (a ? (a[0] + Math.random() * (a[1] - a[0])) * k : 0);
    let v = 0;
    cfg.speedX = { onEmit: () => ((v = rnd(L.back)), -st.dx * v + rnd(L.speedX)) };
    cfg.speedY = { onEmit: () => -st.dy * v + rnd(L.speedY) };
  }
  if (L.angle) cfg.angle = { min: L.angle[0], max: L.angle[1] };
  if (L.gravityY) cfg.gravityY = L.gravityY * k;
  if (L.rotate) cfg.rotate = { min: 0, max: 360 };
  if (L.spin) cfg.rotate = { start: 0, end: L.spin };
  // 4.0: `align` = la partícula apunta en la dirección del vuelo (+ grados de corrección del arte)
  if (L.align != null && st) cfg.rotate = { onEmit: () => st.rot + L.align };
  if (L.upright) cfg.rotate = { min: -L.upright, max: L.upright };
  if (L.alpha) cfg.alpha = { start: L.alpha[0], end: L.alpha[1] };
  if (L.add) cfg.blendMode = 'ADD';
  if (L.tintSeq) {
    let i = 0;
    cfg.tint = { onEmit: () => L.tintSeq[i++ % L.tintSeq.length] };
  } else if (L.tints) cfg.tint = L.tints;
  if (L.spread) cfg.emitZone = { type: 'random', source: new Phaser.Geom.Circle(0, 0, L.spread * k) };
  if (L.line) cfg.emitZone = { type: 'random', source: new Phaser.Geom.Line(-L.line * k, 0, L.line * k, 0) };
  delete cfg.state;
  const e = scene.add.particles(0, 0, key, cfg);
  e.setDepth(L.depth != null ? L.depth : FX_DEPTH - 1);
  return e;
}

// ---------------------------------------------------------------------------
// ESTELAS (durante el vuelo). Cada estela = lista de capas de emisor.
// ---------------------------------------------------------------------------
export const TRAIL_FX = {
  // gap = px recorridos entre partículas (emisión por DISTANCIA: estela continua a cualquier fps)
  fire: [
    { tex: 'fx_flame', size: [30, 6], life: 520, gap: 11, speed: [10, 40], add: true, alpha: [1, 0], spread: 8, max: 70 },
    { tex: 'fx_cos_dot', size: [12, 2], life: 700, gap: 22, speedY: [-60, -20], add: true, tints: [0xffab00, 0xff6d00], alpha: [1, 0], spread: 14, max: 30 },
  ],
  ice: [
    { tex: 'fx_snowflake', size: [22, 8], life: 1000, gap: 20, speedY: [10, 50], speedX: [-20, 20], rotate: true, alpha: [1, 0], spread: 12, max: 50 },
    { tex: 'fx_cos_dot', size: [16, 2], life: 600, gap: 9, add: true, tints: [0xe1f5fe, 0x81d4fa], alpha: [0.9, 0], spread: 6, max: 70 },
  ],
  stars: [
    { tex: 'fx_star2', size: [24, 0], life: 850, gap: 20, speed: [10, 50], spin: 360, alpha: [1, 0.6], spread: 10, max: 50 },
    { tex: 'fx_cos_spark', twinkle: 22, life: 500, gap: 28, add: true, tints: [0xfff59d, 0xffffff], spread: 18, max: 25 },
  ],
  rainbow: [
    { tex: 'fx_cos_dot', size: [34, 18], life: 750, gap: 6, tintSeq: RAINBOW, alpha: [0.95, 0], max: 140 },
    { tex: 'fx_cos_spark', twinkle: 26, life: 600, gap: 26, add: true, tints: [0xffffff, 0xfff59d], spread: 22, max: 30 },
  ],
  electric: [
    { tex: 'fx_cos_bolt', size: [30, 12], life: 220, gap: 16, rotate: true, add: true, tints: [0xfff176, 0x80f7ff, 0xffffff], alpha: [1, 0], spread: 16, max: 30 },
    { tex: 'fx_cos_spark', size: [18, 0], life: 350, gap: 14, speed: [40, 120], add: true, tints: [0x80f7ff, 0xffffff], spread: 6, max: 40 },
  ],
  hearts: [
    { tex: 'fx_heart', size: [22, 10], sizeJitter: 0.3, life: 950, gap: 24, speedY: [-50, -15], speedX: [-15, 15], alpha: [1, 0], spread: 10, max: 45 },
  ],
  bubbles: [
    { tex: 'fx_bubble', size: [14, 26], sizeJitter: 0.4, life: 1100, gap: 20, speedY: [-45, -10], speedX: [-20, 20], alpha: [0.95, 0], spread: 14, max: 60 },
  ],
  meteors: [
    { tex: 'fx_meteor', size: [26, 10], life: 650, gap: 34, speedY: [20, 80], spin: 200, alpha: [1, 0.2], spread: 10, max: 25 },
    { tex: 'fx_flame', size: [22, 4], life: 420, gap: 12, add: true, alpha: [0.9, 0], spread: 8, max: 45 },
  ],
  // INTEGRACIÓN 2.0: premio del Rey de los Enemigos — destellos dorados + estrellas moradas
  royal: [
    { tex: 'fx_cos_spark', size: [26, 0], life: 700, gap: 14, speed: [10, 40], add: true, tints: [0xffd54f, 0xffffff, 0xffc107], alpha: [1, 0.2], spread: 10, max: 60 },
    { tex: 'fx_star2', size: [20, 6], life: 900, gap: 30, speedY: [10, 60], spin: 300, tints: [0xffffff, 0xe1bee7], alpha: [1, 0.3], spread: 12, max: 30 },
    { tex: 'fx_cos_dot', size: [16, 2], life: 600, gap: 10, add: true, tints: [0xb388ff, 0x7c4dff], alpha: [0.8, 0], spread: 6, max: 60 },
  ],
  confetti: [
    { tex: 'fx_cos_rect', size: [14, 10], life: 1300, gap: 9, speed: [30, 110], gravityY: 260, spin: 720, tints: PARTY, alpha: [1, 0.3], spread: 10, max: 120 },
  ],
  // 3.0 — estelas SECRETAS de exploración (agente pickups)
  // aurora: cortina de luz verde-azul-violeta que ondea y sube + estrellitas
  aurora: [
    { tex: 'fx_cos_dot', size: [44, 24], life: 1000, gap: 9, speedY: [-46, -14], add: true, tintSeq: AURORA, alpha: [0.4, 0], max: 120 },
    { tex: 'fx_cos_dot', size: [20, 4], life: 1300, gap: 12, speedY: [-90, -40], speedX: [-12, 12], add: true, tints: [0xb9f6ca, 0x84ffff], alpha: [0.9, 0], spread: 16, max: 60 },
    { tex: 'fx_cos_spark', twinkle: 24, life: 700, gap: 30, add: true, tints: [0xffffff, 0xb9f6ca, 0xea80fc], spread: 26, max: 26 },
  ],
  // embers: brasas arcoíris del fénix que suben + llamitas
  embers: [
    { tex: 'fx_flame', size: [26, 5], life: 480, gap: 12, speed: [10, 40], add: true, tintSeq: RAINBOW, alpha: [1, 0], spread: 8, max: 60 },
    { tex: 'fx_cos_dot', size: [13, 2], life: 950, gap: 9, speedY: [-110, -40], speedX: [-26, 26], add: true, tintSeq: RAINBOW, alpha: [1, 0], spread: 14, max: 110 },
  ],
};

/**
 * 3.0: estallido en el momento del LANZAMIENTO de las estelas con `launch: true` (efecto de lanzamiento
 * exclusivo). Anillos del color de la estela + chispas hacia atrás.
 */
export function playLaunchBurst(scene, x, y, fxId, opts = {}) {
  if (!scene || !scene.add) return;
  const k = (opts.r || 26) / 26;
  const tints = fxId === 'aurora' ? AURORA : (TRAIL_FX[fxId] && TRAIL_FX[fxId].launchTints) || RAINBOW;
  tints.slice(0, 4).forEach((t, i) => ring(scene, x, y, t, k, { to: 1.6 + i * 0.5, dur: 420 + i * 70, delay: i * 50 }));
  const e = makeEmitter(scene, { tex: 'fx_cos_spark', size: [26, 0], life: 520, speed: [120, 380], add: true, tints, max: 40 }, k, { emitting: false });
  e.explode(18, x, y);
  scene.time.delayedCall(700, () => e.scene && e.destroy());
}

/**
 * Estela que sigue a `target` ({x,y} o GameObject): emite por DISTANCIA recorrida, interpolando entre
 * frames, así es continua aunque el juego vaya a pocos fps. Llamar a handle.update() cada frame
 * (o dejar autoUpdate:true para que se enganche al 'update' de la escena).
 * opts: {r (radio del pájaro), legendary (más partículas), depth, autoUpdate, parent (Container donde vive: demos)}
 * 4.0: capas con `wave` (serpentea), `orbit` (hélice), `back` (sale hacia atrás), `align` (apunta al vuelo) y capas
 * `custom` dibujadas a medida (effects4.CUSTOM_TRAILS: cinta, rayo, pompas, portales).
 * → {emitters, update(x?, y?), stop(), destroy()}
 */
export function createTrail(scene, target, fxId, opts = {}) {
  const all = TRAIL_FX[fxId];
  if (!all || !scene || !scene.add) return null;
  const k = (opts.r || 26) / 26;
  const q = fxQuality();
  const dens = (opts.legendary ? 0.75 : 1) / (0.5 + 0.5 * q); // en tablet, algo más de separación entre partículas
  const st = { dx: 1, dy: 0, rot: 0, dist: 0 }; // estado vivo: dirección de vuelo, giro (grados) y distancia recorrida
  // capas de partículas + capas «a medida» (cinta de arcoíris, rayo en zigzag, portales…: effects4.CUSTOM_TRAILS)
  const layers = all.filter((L) => !L.custom);
  const customs = all
    .filter((L) => L.custom && CUSTOM_TRAILS[L.custom])
    .map((L) => CUSTOM_TRAILS[L.custom](scene, L, { k, q, depth: opts.depth, legendary: !!opts.legendary, parent: opts.parent || null }));
  const emitters = layers.map((L) => {
    const max = Math.max(6, Math.round((L.max || 40) * (opts.legendary ? 1.4 : 1) * q));
    const e = makeEmitter(scene, { ...L, rate: undefined, max }, k, { emitting: false, state: st });
    if (opts.depth != null) e.setDepth(opts.depth + (L.over ? 1 : 0));
    if (opts.parent) opts.parent.add(e);
    return e;
  });
  const acc = layers.map(() => 0);
  let last = target ? { x: target.x, y: target.y } : null;
  let dead = false;
  const handle = {
    emitters,
    customs,
    /** todos los objetos de escena de la estela (para meterlos en un contenedor en las demos) */
    objects: () => [...emitters, ...customs.flatMap((c) => (c.objects ? c.objects() : []))],
    stopped: false,
    update(x = target && target.x, y = target && target.y) {
      if (dead || handle.stopped || !Number.isFinite(x) || !Number.isFinite(y)) return;
      if (!last) last = { x, y };
      const dx = x - last.x;
      const dy = y - last.y;
      const d = Math.hypot(dx, dy);
      if (d > 400) {
        // salto (teletransporte, reinicio de la demo): no dibujar una raya
        last = { x, y };
        for (const c of customs) if (c.jump) c.jump(x, y);
        return;
      }
      if (d > 0.01) {
        st.dx = dx / d;
        st.dy = dy / d;
        st.rot = (Math.atan2(dy, dx) * 180) / Math.PI;
      }
      layers.forEach((L, i) => {
        const gap = Math.max(2, (L.gap || 16) * k * dens);
        acc[i] += d;
        let n = 0;
        while (acc[i] >= gap && n < 40) {
          acc[i] -= gap;
          const t = d > 0 ? 1 - acc[i] / d : 1;
          let px = last.x + dx * t;
          let py = last.y + dy * t;
          const s = st.dist + d * t;
          if (L.wave) {
            // serpentea a los lados del camino (dos capas con fases opuestas = trenza)
            const o = Math.sin((s / (L.wave.len * k)) * Math.PI * 2 + (L.wave.phase || 0)) * L.wave.amp * k;
            px += -st.dy * o;
            py += st.dx * o;
          }
          if (L.orbit) {
            // da vueltas alrededor del camino (hélice vista de lado)
            const a = (s / (L.orbit.len * k)) * Math.PI * 2 + (L.orbit.phase || 0);
            px += Math.cos(a) * L.orbit.r * k;
            py += Math.sin(a) * L.orbit.r * k;
          }
          emitters[i].emitParticleAt(px, py, 1);
          n++;
        }
        if (n >= 40) acc[i] = 0;
      });
      st.dist += d;
      for (const c of customs) c.push(x, y, st, d);
      last = { x, y };
    },
    stop() {
      if (dead || handle.stopped) return;
      handle.stopped = true;
      for (const c of customs) if (c.stop) c.stop();
      const maxLife = Math.max(...all.map((L) => L.life || 600)) + 100;
      scene.time.delayedCall(maxLife, () => handle.destroy());
    },
    destroy() {
      if (dead) return;
      dead = true;
      if (auto) scene.events.off('update', auto);
      for (const e of emitters) if (e.scene) e.destroy();
      for (const c of customs) c.destroy();
    },
  };
  const auto = opts.autoUpdate ? () => handle.update() : null;
  if (auto) scene.events.on('update', auto);
  scene.events.once('shutdown', () => handle.destroy());
  return handle;
}

// ---------------------------------------------------------------------------
// IMPACTOS (primer choque fuerte). Capas que explotan una vez + extras (anillos, rayos, destello).
// ---------------------------------------------------------------------------
export function ring(scene, x, y, tint, k, { to = 3, dur = 450, delay = 0, tex = 'fx_ring', add = true } = {}) {
  PlaceholderFactory.ensure(scene, tex);
  const w = texWidth(scene, tex);
  const img = scene.add.image(x, y, tex).setDepth(FX_DEPTH).setTint(tint).setScale((20 * k) / w).setAlpha(0.95);
  if (add) img.setBlendMode('ADD');
  scene.tweens.add({ targets: img, scale: (to * 60 * k) / w, alpha: 0, duration: dur, delay, ease: 'Cubic.easeOut', onComplete: () => img.destroy() });
}

export function boltLines(scene, x, y, k, n = 6, color = 0xfff176) {
  const g = scene.add.graphics().setDepth(FX_DEPTH + 1).setBlendMode('ADD');
  const draw = () => {
    g.clear();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
      let px = x;
      let py = y;
      const pts = [{ x: px, y: py }];
      const len = (70 + Math.random() * 60) * k;
      for (let s = 1; s <= 5; s++) {
        px = x + Math.cos(a) * (len * s) / 5 + (Math.random() - 0.5) * 22 * k;
        py = y + Math.sin(a) * (len * s) / 5 + (Math.random() - 0.5) * 22 * k;
        pts.push({ x: px, y: py });
      }
      g.lineStyle(13 * k, 0x80f7ff, 0.5);
      g.strokePoints(pts);
      g.lineStyle(6 * k, color, 1);
      g.strokePoints(pts);
      g.lineStyle(2.5 * k, 0xffffff, 1);
      g.strokePoints(pts);
    }
  };
  draw();
  scene.time.delayedCall(90, draw);
  scene.time.delayedCall(180, draw);
  scene.tweens.add({ targets: g, alpha: 0, delay: 200, duration: 260, onComplete: () => g.destroy() });
}

export function flash(scene, x, y, tint, k, size = 3) {
  PlaceholderFactory.ensure(scene, 'fx_flash');
  const w = texWidth(scene, 'fx_flash');
  const img = scene.add.image(x, y, 'fx_flash').setDepth(FX_DEPTH).setBlendMode('ADD').setTint(tint).setScale((size * 40 * k) / w).setAlpha(1);
  scene.tweens.add({ targets: img, alpha: 0, scale: (size * 70 * k) / w, duration: 380, onComplete: () => img.destroy() });
}

export const IMPACT_FX = {
  colors: {
    layers: [
      { tex: 'fx_cos_dot', size: [34, 6], life: 700, qty: 26, speed: [150, 460], tints: PARTY, alpha: [1, 0] },
      { tex: 'fx_cos_rect', size: [14, 10], life: 900, qty: 18, speed: [120, 380], gravityY: 500, spin: 540, tints: PARTY, alpha: [1, 0.3] },
    ],
    extra(scene, x, y, k) {
      ring(scene, x, y, 0xff80ab, k, { to: 2.6 });
      ring(scene, x, y, 0x40c4ff, k, { to: 3.2, delay: 90 });
    },
    sfx: 'cos_pop',
  },
  starfall: {
    layers: [
      { tex: 'fx_star2', size: [30, 10], life: 1100, qty: 12, speed: [180, 420], angle: [200, 340], gravityY: 700, spin: 400, alpha: [1, 0.4] },
      { tex: 'fx_star2', size: [22, 14], life: 1300, qty: 14, speedY: [180, 320], gravityY: 200, line: 110, spin: 300, alpha: [1, 0], offsetY: -170 },
      { tex: 'fx_cos_spark', twinkle: 30, life: 600, qty: 12, speed: [40, 200], add: true, tints: [0xfff59d, 0xffffff] },
    ],
    extra(scene, x, y, k) {
      flash(scene, x, y, 0xfff59d, k, 2);
    },
    sfx: 'cos_twinkle',
  },
  smoke: {
    layers: [
      { tex: 'fx_smoke_magic', size: [44, 110], life: 1100, qty: 9, speed: [30, 110], alpha: [0.95, 0], spin: 90 },
      { tex: 'fx_cos_spark', twinkle: 26, life: 800, qty: 14, speed: [40, 180], add: true, tints: [0xe1bee7, 0xffffff, 0xfff59d] },
    ],
    extra(scene, x, y, k) {
      ring(scene, x, y, 0xb388ff, k, { to: 2.4, dur: 600 });
    },
    sfx: 'cos_magic',
  },
  lightning: {
    layers: [
      { tex: 'fx_cos_spark', size: [26, 0], life: 450, qty: 22, speed: [200, 520], add: true, tints: [0xfff176, 0x80f7ff, 0xffffff] },
      { tex: 'fx_cos_bolt', size: [34, 14], life: 350, qty: 8, speed: [120, 300], rotate: true, add: true, tints: [0xfff176, 0x80f7ff], alpha: [1, 0] },
    ],
    extra(scene, x, y, k) {
      boltLines(scene, x, y, k, 7);
      flash(scene, x, y, 0xfff9c4, k, 2.4);
    },
    sfx: 'cos_zap',
  },
  crystals: {
    layers: [
      { tex: 'fx_crystal', size: [30, 14], life: 1000, qty: 10, speed: [200, 480], angle: [190, 350], gravityY: 900, spin: 540, alpha: [1, 0.3] },
      { tex: 'fx_cos_shard', size: [18, 6], life: 800, qty: 18, speed: [150, 420], gravityY: 700, spin: 720, add: true, tints: [0x80deea, 0xffffff, 0xff80ab, 0xb388ff] },
    ],
    extra(scene, x, y, k) {
      ring(scene, x, y, 0x80deea, k, { to: 2.4 });
    },
    sfx: 'cos_crystal',
  },
  confetti: {
    layers: [
      { tex: 'fx_cos_rect', size: [16, 12], life: 1500, qty: 40, speed: [200, 520], angle: [200, 340], gravityY: 600, spin: 900, tints: PARTY, alpha: [1, 0.5] },
      { tex: 'fx_confetti', size: [40, 24], life: 900, qty: 4, speed: [60, 180], spin: 180, alpha: [1, 0] },
    ],
    extra(scene, x, y, k) {
      flash(scene, x, y, 0xffffff, k, 1.5);
    },
    sfx: 'cos_pop',
  },
  energy: {
    layers: [
      { tex: 'fx_cos_spark', size: [30, 0], life: 700, qty: 30, speed: [250, 650], add: true, tints: [0x00e5ff, 0x80deea, 0xffffff] },
      { tex: 'fx_cos_dot', size: [26, 4], life: 900, qty: 20, speed: [60, 240], add: true, tints: [0x18ffff, 0x7c4dff], alpha: [1, 0] },
    ],
    extra(scene, x, y, k) {
      for (let i = 0; i < 4; i++) ring(scene, x, y, i % 2 ? 0x7c4dff : 0x00e5ff, k, { tex: 'fx_energy_ring', to: 2 + i * 0.9, dur: 650, delay: i * 120 });
      flash(scene, x, y, 0x80deea, k, 3);
    },
    sfx: 'cos_energy',
  },
  // 3.0 — impactos SECRETOS de exploración (agente pickups)
  treasure: {
    layers: [
      { tex: 'icon_coin', size: [30, 20], life: 1100, qty: 16, speed: [220, 480], angle: [200, 340], gravityY: 900, spin: 540, alpha: [1, 0.6] },
      { tex: 'icon_gem', size: [26, 18], life: 1200, qty: 6, speed: [200, 420], angle: [210, 330], gravityY: 800, spin: 360, alpha: [1, 0.5] },
      { tex: 'fx_cos_spark', twinkle: 28, life: 600, qty: 14, speed: [40, 220], add: true, tints: [0xfff59d, 0xffffff, 0xffd54f] },
    ],
    extra(scene, x, y, k) {
      flash(scene, x, y, 0xffe082, k, 2.2);
      ring(scene, x, y, 0xffc93c, k, { to: 2.4 });
    },
    sfx: 'coin',
  },
  runes: {
    layers: [
      { tex: 'fx_rune', size: [34, 46], life: 1200, qty: 9, speed: [50, 150], spin: 120, add: true, tints: [0x64ffda, 0xffd54f, 0x84ffff], alpha: [1, 0] },
      { tex: 'fx_cos_dot', size: [14, 2], life: 800, qty: 18, speed: [80, 260], add: true, tints: [0x64ffda, 0xffffff], alpha: [1, 0] },
    ],
    extra(scene, x, y, k) {
      ring(scene, x, y, 0x26c6b0, k, { to: 2.2, dur: 600 });
      ring(scene, x, y, 0xffd54f, k, { to: 3, dur: 700, delay: 120 });
    },
    sfx: 'cos_magic',
  },
};

/**
 * Lanza un efecto de impacto en (x, y). opts: {r, legendary, depth, sound(true)}.
 * Devuelve la duración aproximada en ms (0 si no existe el efecto).
 */
export function playImpact(scene, x, y, fxId, opts = {}) {
  const def = IMPACT_FX[fxId];
  if (!def || !scene || !scene.add) return 0;
  const k = (opts.r || 26) / 26;
  const q = fxQuality();
  const mult = (opts.legendary ? 1.6 : 1) * q;
  let maxLife = def.dur || 0;
  for (const L of def.layers) {
    const e = makeEmitter(scene, { ...L, max: 200 }, k, { emitting: false });
    if (opts.depth != null) e.setDepth(opts.depth);
    e.explode(Math.round((L.qty || 10) * mult), x, y + (L.offsetY || 0) * k);
    maxLife = Math.max(maxLife, L.life || 600);
    scene.time.delayedCall((L.life || 600) + 150, () => e.scene && e.destroy());
  }
  try {
    if (def.extra) def.extra(scene, x, y, k, { depth: opts.depth, q });
  } catch (e) {
    /* efecto opcional */
  }
  if (opts.legendary) {
    // extra legendario: destello dorado y onda adicional
    flash(scene, x, y, 0xfff59d, k, 3.2);
    ring(scene, x, y, 0xffd54f, k, { to: 4, dur: 700, delay: 150 });
    if (scene.cameras && scene.cameras.main && opts.shake !== false) scene.cameras.main.shake(160, 0.004);
  }
  if (opts.sound !== false) {
    AudioManager.play(def.sfx || 'cos_pop', { intensity: 0.8 });
    if (opts.legendary) AudioManager.play('cos_legendary', { intensity: 0.9 });
  }
  return maxLife + 200;
}

// 4.0: estelas e impactos nuevos (definidos en effects4.js; se fusionan aquí para que TRAIL_FX / IMPACT_FX los tengan
// todos: la Tienda y el Álbum leen de estas dos tablas)
Object.assign(TRAIL_FX, TRAILS4);
Object.assign(IMPACT_FX, IMPACTS4);

export default { TRAIL_FX, IMPACT_FX, createTrail, playImpact, playLaunchBurst, makeEmitter, fxQuality, setFxQuality };

// ESTELAS e IMPACTOS 4.0 (dueño: agente cosmetics). Partículas fx4_* de Higgsfield; cada efecto tiene su FORMA y su
// MOVIMIENTO propios (no es otro tinte del mismo chorro):
//   estelas   llamas que suben · trenza de dos hileras · rayo en zigzag dibujado · cinta de seis colores ·
//             estrellas que saltan y caen · bocanadas que crecen · galaxias en órbita · pompas que suben y explotan ·
//             cristales que caen girando · meteoritos disparados hacia atrás · portales que se abren y se cierran
//   impactos  estallido radial de estrellas · anillo de llamas · nube con tres rayos · picos de hielo ·
//             fuente de monedas · portal que absorbe y se cierra · seis ondas de colores · cristal roto · galaxia espiral
// Este módulo SOLO lo importa effects.js (que fusiona TRAILS4 / IMPACTS4 en TRAIL_FX / IMPACT_FX). Las funciones de
// effects.js se usan dentro de funciones (import circular seguro).
// Rendimiento: cada capa tiene `max` (se reduce en tablet con fxQuality()), las capas «a medida» guardan como mucho
// MAX_PTS puntos y todo se destruye al acabar o al cerrar la escena.

import PlaceholderFactory from '../../core/PlaceholderFactory.js';
import { ring, flash, boltLines, texWidth } from './effects.js';

const RAINBOW = [0xff5252, 0xffab40, 0xffee58, 0x69f0ae, 0x40c4ff, 0x7c4dff];
const FX_DEPTH = 30;
const MAX_PTS = 26;

// ---------------------------------------------------------------------------
// ESTELAS (formato de capas de effects.js + wave / orbit / back / align / upright / custom)
// ---------------------------------------------------------------------------
export const TRAILS4 = {
  // llamas azules derechas que SUBEN y se encogen + ascuas celestes
  blueflame4: [
    { tex: 'fx4_blueflame', size: [30, 8], sizeVar: 0.25, life: 560, gap: 21, speedY: [-130, -70], speedX: [-12, 12], upright: 14, alpha: [1, 0], spread: 6, max: 34 },
    { tex: 'fx_cos_dot', size: [12, 2], life: 800, gap: 20, speedY: [-150, -80], add: true, tints: [0x80d8ff, 0x40c4ff, 0xffffff], alpha: [1, 0], spread: 12, max: 26 },
  ],
  // TRENZA: dos hileras de llamas moradas que serpentean con fases opuestas + brasas que caen
  purpleflame4: [
    { tex: 'fx4_purpleflame', size: [28, 6], life: 520, gap: 12, wave: { amp: 17, len: 150, phase: 0 }, upright: 10, speedY: [-40, -10], alpha: [1, 0], max: 44 },
    { tex: 'fx4_purpleflame', size: [28, 6], life: 520, gap: 12, wave: { amp: 17, len: 150, phase: Math.PI }, upright: 10, speedY: [-40, -10], alpha: [1, 0], max: 44 },
    { tex: 'fx_cos_dot', size: [10, 2], life: 700, gap: 26, speedY: [40, 110], add: true, tints: [0xea80fc, 0xb388ff], alpha: [1, 0], spread: 10, max: 22 },
  ],
  // RAYO en zigzag dibujado que persigue al pájaro + rayitos que parpadean
  bolt4: [
    { tex: 'fx4_bolt', size: [26, 14], life: 200, gap: 30, rotate: true, alpha: [1, 0], spread: 20, max: 16 },
    { custom: 'lightning', life: 300, step: 20, jitter: 13, color: 0xffee58, glow: 0x80f7ff },
    { tex: 'fx_cos_spark', size: [16, 0], life: 320, gap: 22, speed: [50, 140], add: true, tints: [0xfff59d, 0xffffff], spread: 6, max: 24 },
  ],
  // CINTA de arcoíris de seis franjas pintada en el cielo + arcoíris pequeños y destellos
  rainbow4: [
    { tex: 'fx4_rainbow', size: [24, 16], life: 900, gap: 70, speedY: [-30, -10], alpha: [1, 0], spread: 22, max: 12, over: true },
    { custom: 'ribbon', life: 900, step: 12, width: 30, colors: RAINBOW },
    { tex: 'fx_cos_spark', twinkle: 22, life: 550, gap: 30, add: true, tints: [0xffffff, 0xfff59d], spread: 24, max: 22 },
  ],
  // estrellas doradas que SALTAN hacia arriba y caen girando (con gravedad)
  star4: [
    { tex: 'fx4_star', size: [26, 10], sizeVar: 0.3, life: 950, gap: 24, speedY: [-230, -110], speedX: [-70, 70], gravityY: 620, spin: 420, alpha: [1, 0.2], spread: 6, max: 34 },
    { tex: 'fx_cos_spark', twinkle: 20, life: 450, gap: 26, add: true, tints: [0xfff59d, 0xffffff, 0xffd54f], spread: 16, max: 20 },
  ],
  // bocanadas de humo negro que CRECEN despacio y se deshacen
  smoke4: [
    { tex: 'fx4_smoke', size: [20, 64], life: 1050, gap: 22, speedY: [-34, -8], speedX: [-14, 14], rotate: true, alpha: [0.85, 0], spread: 6, max: 34 },
    { tex: 'fx_cos_dot', size: [14, 30], life: 700, gap: 30, tints: [0x263238, 0x37474f], alpha: [0.5, 0], spread: 12, max: 18 },
  ],
  // galaxias que dan VUELTAS alrededor del camino (hélice) girando sobre sí mismas + polvo de estrellas
  cosmic4: [
    { tex: 'fx4_cosmic', size: [34, 10], life: 780, gap: 26, orbit: { r: 22, len: 190, phase: 0 }, spin: 540, alpha: [1, 0], max: 32 },
    { tex: 'fx4_cosmic', size: [22, 6], life: 780, gap: 26, orbit: { r: 22, len: 190, phase: Math.PI }, spin: -540, add: true, alpha: [0.9, 0], max: 32 },
    { tex: 'fx_cos_spark', twinkle: 18, life: 600, gap: 16, add: true, tints: [0xffffff, 0xb388ff, 0x80d8ff, 0xff80ab], spread: 26, max: 40 },
  ],
  // pompas que SUBEN, se hinchan y explotan en un anillo
  bubble4: [
    { tex: 'fx4_bubble', size: [10, 32], sizeVar: 0.45, life: 1150, gap: 22, speedY: [-80, -25], speedX: [-26, 26], alpha: [1, 0.85], spread: 12, max: 36 },
    { custom: 'pops', life: 1250, gap: 66, tex: 'fx_ring', tint: 0xe1f5fe, size: 30, rise: 60 },
  ],
  // cristales que CAEN girando + destellos de colores
  crystal4: [
    { tex: 'fx4_crystal', size: [26, 12], sizeVar: 0.3, life: 900, gap: 26, speedY: [10, 80], speedX: [-40, 40], gravityY: 520, spin: 500, alpha: [1, 0.3], spread: 8, max: 30 },
    { tex: 'fx_cos_shard', size: [16, 4], life: 600, gap: 18, speed: [20, 90], spin: 720, add: true, tints: [0xb39ddb, 0x80deea, 0xff80ab, 0xffffff], spread: 12, max: 30 },
  ],
  // meteoritos ardientes alineados con el vuelo, disparados HACIA ATRÁS, con cola de fuego
  meteor4: [
    { tex: 'fx4_meteor', size: [30, 12], life: 600, gap: 40, back: [160, 300], speedY: [20, 70], align: -135, alpha: [1, 0.1], spread: 14, max: 18 },
    { tex: 'fx_flame', size: [20, 4], life: 380, gap: 12, back: [20, 70], add: true, alpha: [0.9, 0], spread: 7, max: 36 },
    { tex: 'fx_cos_dot', size: [9, 2], life: 600, gap: 24, back: [60, 160], speedY: [-60, 60], add: true, tints: [0xffab00, 0xff6d00], alpha: [1, 0], spread: 10, max: 22 },
  ],
  // EXCLUSIVA (mundo 11): portales que se abren y se cierran por el camino + trocitos de «glitch»
  dimensional4: [
    { tex: 'fx_cos_rect', size: [20, 4], life: 380, gap: 14, speedX: [-90, 90], add: true, tints: [0xff2d95, 0x00e5ff, 0xb388ff], alpha: [1, 0], spread: 16, max: 34 },
    { custom: 'portals', life: 700, gap: 92, size: 52, tex: ['obj_portal_magenta', 'obj_portal_green'] },
    { tex: 'fx_cos_spark', twinkle: 18, life: 420, gap: 24, add: true, tints: [0xff80ab, 0x84ffff, 0xffffff], spread: 20, max: 20 },
  ],
};
TRAILS4.cosmic4.launchTints = [0xb388ff, 0x80d8ff, 0xff80ab, 0xffffff];
TRAILS4.dimensional4.launchTints = [0xff2d95, 0x00e5ff, 0xb388ff, 0x69f0ae];

// ---------------------------------------------------------------------------
// Capas «a medida» de las estelas: fn(scene, L, {k, q, depth}) → {push(x, y, st, d), stop(), destroy(), objects(), jump()}
// ---------------------------------------------------------------------------
/** Base: guarda los últimos puntos del camino y redibuja un Graphics cada frame mientras queden puntos vivos */
function pathLayer(scene, L, ctx, draw) {
  const g = scene.add.graphics().setDepth(ctx.depth != null ? ctx.depth : FX_DEPTH - 1);
  if (ctx.parent) ctx.parent.addAt(g, 0);
  const pts = [];
  const life = L.life || 600;
  const step = (L.step || 14) * ctx.k;
  const max = Math.max(8, Math.round(MAX_PTS * ctx.q));
  let acc = step;
  let dead = false;
  // reloj propio con el delta del juego (el mismo que usan partículas y tweens): si el juego va lento, la cinta
  // envejece al mismo ritmo que el resto de la estela
  let now = 0;
  const tick = (time, delta) => {
    if (dead) return;
    now += Math.min(100, delta || 16);
    while (pts.length && now - pts[0].t > life) pts.shift();
    g.clear();
    if (pts.length > 1) draw(g, pts, now, life);
  };
  scene.events.on('update', tick);
  return {
    push(x, y, st, d) {
      acc += d;
      if (acc < step) return;
      acc = 0;
      pts.push({ x, y, t: now, nx: -st.dy, ny: st.dx, j: Math.random() * 2 - 1 });
      if (pts.length > max) pts.shift();
    },
    jump() {
      pts.length = 0;
    },
    objects: () => [g],
    destroy() {
      if (dead) return;
      dead = true;
      scene.events.off('update', tick);
      if (g.scene) g.destroy();
    },
  };
}

export const CUSTOM_TRAILS = {
  /** Cinta de arcoíris: seis franjas paralelas al camino que se desvanecen por la cola */
  ribbon(scene, L, ctx) {
    const W = (L.width || 30) * ctx.k;
    const cols = L.colors || RAINBOW;
    const bw = W / cols.length;
    return pathLayer(scene, L, ctx, (g, pts, now, life) => {
      for (let c = 0; c < cols.length; c++) {
        const off = (c - (cols.length - 1) / 2) * bw;
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1];
          const b = pts[i];
          const al = Math.max(0, 1 - (now - a.t) / life);
          if (al <= 0.02) continue;
          g.lineStyle(bw + 1.2, cols[c], 0.92 * al);
          g.lineBetween(a.x + a.nx * off, a.y + a.ny * off, b.x + b.nx * off, b.y + b.ny * off);
        }
      }
    });
  },
  /** Rayo: línea quebrada (desvío aleatorio a cada lado) con halo, que chisporrotea y se apaga rápido */
  lightning(scene, L, ctx) {
    const J = (L.jitter || 12) * ctx.k;
    const layer = pathLayer(scene, L, ctx, (g, pts, now, life) => {
      const flick = Math.floor(now / 60) % 2 ? 1 : 0.7;
      const P = pts.map((p, i) => {
        const o = i === pts.length - 1 ? 0 : p.j * J * (Math.floor(now / 90 + i) % 2 ? 1 : -0.6);
        return { x: p.x + p.nx * o, y: p.y + p.ny * o, a: Math.max(0, 1 - (now - p.t) / life) };
      });
      for (const [w, col, al] of [[9 * ctx.k, L.glow || 0x80f7ff, 0.35], [4.5 * ctx.k, L.color || 0xffee58, 0.95], [1.8 * ctx.k, 0xffffff, 1]]) {
        for (let i = 1; i < P.length; i++) {
          g.lineStyle(w, col, al * P[i - 1].a * flick);
          g.lineBetween(P[i - 1].x, P[i - 1].y, P[i].x, P[i].y);
        }
      }
    });
    layer.objects()[0].setBlendMode('ADD');
    return layer;
  },
  /** Pompas que explotan: cada cierto tramo, un anillo que sube un poco, se abre y desaparece */
  pops(scene, L, ctx) {
    return dropLayer(scene, L, ctx, (x, y) => {
      const tex = L.tex || 'fx_ring';
      const w = texWidth(scene, tex);
      const img = scene.add.image(x, y, tex).setTint(L.tint || 0xffffff).setAlpha(0).setScale((L.size * 0.4 * ctx.k) / w);
      const up = (L.rise || 50) * ctx.k;
      scene.tweens.add({ targets: img, y: y - up, duration: 520, ease: 'Sine.easeOut' });
      scene.tweens.add({ targets: img, alpha: 0.95, scale: (L.size * 1.5 * ctx.k) / w, duration: 170, delay: 520, yoyo: false, ease: 'Cubic.easeOut', onComplete: () => scene.tweens.add({ targets: img, alpha: 0, scale: (L.size * 2.1 * ctx.k) / w, duration: 160, onComplete: () => img.destroy() }) });
      return img;
    });
  },
  /** Portales: cada cierto tramo se abre un portal girando (alterna magenta y verde) y se cierra */
  portals(scene, L, ctx) {
    let n = 0;
    return dropLayer(scene, L, ctx, (x, y) => {
      const tex = Array.isArray(L.tex) ? L.tex[n++ % L.tex.length] : L.tex;
      const w = texWidth(scene, tex);
      const s = (L.size * ctx.k) / w;
      const img = scene.add.image(x, y, tex).setScale(0).setAlpha(0.95);
      scene.tweens.add({ targets: img, scale: s, angle: 200, duration: 260, ease: 'Back.easeOut', onComplete: () => scene.tweens.add({ targets: img, scale: 0, angle: 420, alpha: 0.4, duration: 300, delay: 120, ease: 'Cubic.easeIn', onComplete: () => img.destroy() }) });
      return img;
    });
  },
};

/** Base de las capas que SUELTAN objetos con tween cada `gap` px recorridos (como mucho 8 vivos) */
function dropLayer(scene, L, ctx, make) {
  const gap = (L.gap || 80) * ctx.k / (0.5 + 0.5 * ctx.q);
  const live = new Set();
  let acc = gap * 0.5;
  let dead = false;
  return {
    push(x, y, st, d) {
      acc += d;
      if (dead || acc < gap || live.size >= 8) return;
      acc = 0;
      const o = make(x, y, st);
      if (!o) return;
      o.setDepth(ctx.depth != null ? ctx.depth : FX_DEPTH - 1);
      if (ctx.parent) ctx.parent.addAt(o, 0);
      live.add(o);
      o.once('destroy', () => live.delete(o));
    },
    objects: () => [...live],
    destroy() {
      if (dead) return;
      dead = true;
      for (const o of [...live]) {
        scene.tweens.killTweensOf(o);
        if (o.scene) o.destroy();
      }
      live.clear();
    },
  };
}

// ---------------------------------------------------------------------------
// IMPACTOS
// ---------------------------------------------------------------------------
/**
 * n imágenes que salen (o entran) en círculo con tween: {tex, n, from, to (px), size:[ini, fin] (px), dur, delay,
 * out: true (giradas hacia fuera, +rot grados), spin (grados), add, tint|tints, ease, a0 (ángulo inicial), alpha:[ini, fin]}
 */
function radial(scene, x, y, k, o) {
  const tex = PlaceholderFactory.ensure(scene, o.tex);
  const w = texWidth(scene, tex);
  const n = Math.max(3, Math.round(o.n * (o.q || 1)));
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (o.a0 || 0) + (i / n) * Math.PI * 2 + (o.jitter ? (Math.random() - 0.5) * o.jitter : 0);
    const cx = Math.cos(a);
    const sy = Math.sin(a);
    const [s0, s1] = o.size;
    const [al0, al1] = o.alpha || [1, 0];
    const img = scene.add.image(x + cx * o.from * k, y + sy * o.from * k, tex).setDepth((o.depth != null ? o.depth : FX_DEPTH) + (o.dz || 0)).setScale((s0 * k) / w).setAlpha(al0);
    if (o.add) img.setBlendMode('ADD');
    if (o.tints) img.setTint(o.tints[i % o.tints.length]);
    else if (o.tint != null) img.setTint(o.tint);
    if (o.out) img.setRotation(a + ((o.rot || 0) * Math.PI) / 180);
    const dur = o.dur || 500;
    const tw = { targets: img, x: x + cx * o.to * k, y: y + sy * o.to * k, scale: (s1 * k) / w, duration: dur, delay: o.delay || 0, ease: o.ease || 'Cubic.easeOut', onComplete: () => img.destroy() };
    if (o.spin) tw.angle = img.angle + o.spin;
    if (o.delay) img.setVisible(false);
    tw.onStart = () => img.setVisible(true);
    // la opacidad cambia solo en el último tramo (así el anillo se ve entero mientras se abre)
    tw.onUpdate = (t) => {
      const p = t.progress;
      img.setAlpha(p < 0.55 ? al0 : al0 + (al1 - al0) * ((p - 0.55) / 0.45));
    };
    scene.tweens.add(tw);
    out.push(img);
  }
  return out;
}

/** Una imagen suelta con tween (nubes, portal, núcleo de galaxia). Se destruye sola. */
function sprite(scene, x, y, k, tex, px, depth) {
  PlaceholderFactory.ensure(scene, tex);
  const w = texWidth(scene, tex);
  const img = scene.add.image(x, y, tex).setDepth(depth != null ? depth : FX_DEPTH).setScale((px * k) / w);
  img.pxScale = (v) => (v * k) / w;
  return img;
}

export const IMPACTS4 = {
  // estrellas en todas direcciones + seis estrellas grandes que crecen al salir
  starburst4: {
    layers: [
      { tex: 'fx4_star', size: [26, 8], life: 850, qty: 16, speed: [220, 520], gravityY: 380, spin: 420, alpha: [1, 0.3] },
      { tex: 'fx_cos_spark', twinkle: 28, life: 550, qty: 12, speed: [40, 220], add: true, tints: [0xfff59d, 0xffffff] },
    ],
    extra(scene, x, y, k, o) {
      flash(scene, x, y, 0xfff59d, k, 2.2);
      radial(scene, x, y, k, { tex: 'fx4_star', n: 6, from: 14, to: 120, size: [14, 54], dur: 520, spin: 140, alpha: [1, 0], depth: o.depth, q: o.q });
    },
    sfx: 'cos_twinkle',
  },
  // anillo de llamas naranjas que se abre + anillo interior de fuego azul + ascuas
  firewave4: {
    layers: [{ tex: 'fx_cos_dot', size: [12, 2], life: 800, qty: 18, speed: [80, 260], gravityY: -160, add: true, tints: [0xffab00, 0xff6d00, 0xffee58], alpha: [1, 0] }],
    extra(scene, x, y, k, o) {
      ring(scene, x, y, 0xff6d00, k, { to: 2.8, dur: 520 });
      radial(scene, x, y, k, { tex: 'fx_flame', n: 16, from: 22, to: 150, size: [54, 28], dur: 600, out: true, rot: 90, alpha: [1, 0], ease: 'Quad.easeOut', depth: o.depth, q: o.q });
      radial(scene, x, y, k, { tex: 'fx4_blueflame', n: 10, from: 10, to: 88, size: [36, 16], dur: 520, delay: 130, out: true, rot: 90, a0: 0.3, alpha: [1, 0], ease: 'Quad.easeOut', depth: o.depth, q: o.q });
      flash(scene, x, y, 0xffcc80, k, 2.4);
    },
    sfx: 'cos4_fire',
    dur: 700,
  },
  // nube negra encima + tres rayos que caen uno detrás de otro
  storm4: {
    layers: [{ tex: 'fx_cos_spark', size: [20, 0], life: 420, qty: 16, speed: [160, 420], add: true, tints: [0xfff176, 0x80f7ff, 0xffffff] }],
    extra(scene, x, y, k, o) {
      const top = y - 150 * k;
      const clouds = [-46, 0, 46].map((dx, i) => {
        const c = sprite(scene, x + dx * k, top + (i === 1 ? -14 : 0) * k, k, 'fx4_smoke', 20, o.depth);
        c.setAlpha(0);
        scene.tweens.add({ targets: c, alpha: 0.97, scale: c.pxScale(i === 1 ? 100 : 80), duration: 180, ease: 'Back.easeOut', onComplete: () => scene.tweens.add({ targets: c, alpha: 0, duration: 300, delay: 600, onComplete: () => c.destroy() }) });
        return c;
      });
      [-40, 34, 0].forEach((dx, i) => {
        scene.time.delayedCall(170 + i * 150, () => {
          if (!clouds[0].scene) return;
          const b = sprite(scene, x + dx * k, top + 30 * k, k, 'fx4_bolt', 54, o.depth);
          b.setOrigin(0.5, 0).setScale(b.scaleX, 0);
          const full = (150 * k - 30 * k) / (b.texture.getSourceImage().height || 128);
          scene.tweens.add({ targets: b, scaleY: full, duration: 70, onComplete: () => scene.tweens.add({ targets: b, alpha: 0, duration: 200, delay: 60, onComplete: () => b.destroy() }) });
          flash(scene, x + dx * k, y, 0xfff9c4, k, 1.3);
          if (i === 2) boltLines(scene, x, y, k, 5);
        });
      });
    },
    sfx: 'cos_zap',
    dur: 1100,
  },
  // picos de hielo que crecen en estrella + copos que salen girando
  ice4: {
    layers: [
      { tex: 'fx4_ice', size: [28, 10], life: 950, qty: 12, speed: [120, 360], spin: 360, alpha: [1, 0] },
      { tex: 'fx_cos_shard', size: [16, 4], life: 700, qty: 14, speed: [160, 420], gravityY: 500, spin: 720, add: true, tints: [0xe1f5fe, 0x81d4fa, 0xffffff] },
    ],
    extra(scene, x, y, k, o) {
      ring(scene, x, y, 0xb3e5fc, k, { to: 2.4, dur: 480 });
      const g = scene.add.graphics().setDepth(o.depth != null ? o.depth : FX_DEPTH);
      const n = 9;
      const st = { t: 0, a: 1 };
      const lens = Array.from({ length: n }, (_, i) => (i % 2 ? 70 : 108) * k * (0.85 + Math.random() * 0.3));
      const draw = () => {
        g.clear();
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 - Math.PI / 2;
          const len = lens[i] * st.t;
          const wdt = 13 * k;
          const tx = x + Math.cos(a) * len;
          const ty = y + Math.sin(a) * len;
          const px = -Math.sin(a) * wdt;
          const py = Math.cos(a) * wdt;
          g.fillStyle(0x81d4fa, 0.9 * st.a).fillTriangle(x + px, y + py, x - px, y - py, tx, ty);
          g.fillStyle(0xffffff, 0.85 * st.a).fillTriangle(x + px * 0.35, y + py * 0.35, x - px * 0.1, y - py * 0.1, tx, ty);
        }
      };
      scene.tweens.add({ targets: st, t: 1, duration: 170, ease: 'Back.easeOut', onUpdate: draw });
      scene.tweens.add({ targets: st, a: 0, duration: 380, delay: 330, onUpdate: draw, onComplete: () => g.destroy() });
    },
    sfx: 'cos4_ice',
    dur: 750,
  },
  // fuente de monedas hacia arriba que caen como lluvia (de adorno: no dan monedas)
  coins4: {
    layers: [
      { tex: 'fx4_coin', size: [24, 20], life: 1250, qty: 16, speed: [380, 640], angle: [238, 302], gravityY: 1150, spin: 260, alpha: [1, 0.7] },
      { tex: 'fx4_coin', size: [16, 14], life: 1000, qty: 8, speed: [200, 380], angle: [200, 340], gravityY: 900, spin: -300, alpha: [1, 0.5] },
      { tex: 'fx_cos_spark', twinkle: 26, life: 600, qty: 12, speed: [40, 240], add: true, tints: [0xfff59d, 0xffffff, 0xffd54f] },
    ],
    extra(scene, x, y, k) {
      flash(scene, x, y, 0xffe082, k, 2);
      ring(scene, x, y, 0xffc107, k, { to: 2, dur: 420 });
    },
    sfx: 'cos4_coins',
  },
  // portal: se abre girando, absorbe partículas hacia dentro y se cierra de golpe
  portal4: {
    layers: [{ tex: 'fx4_cosmic', size: [22, 4], life: 520, qty: 6, speed: [120, 260], spin: 360, add: true, alpha: [1, 0] }],
    extra(scene, x, y, k, o) {
      const p = sprite(scene, x, y, k, 'fx4_cosmic', 10, o.depth);
      p.setBlendMode('ADD');
      const halo = sprite(scene, x, y, k, 'fx4_cosmic', 10, o.depth);
      halo.setAlpha(0.9);
      for (const im of [p, halo]) {
        // abrir → girar abierto → cerrarse de golpe (encadenado: cada tramo parte de donde acabó el anterior)
        scene.tweens.add({
          targets: im,
          scale: im.pxScale(170),
          angle: 300,
          duration: 300,
          ease: 'Back.easeOut',
          onComplete: () => scene.tweens.add({ targets: im, angle: 760, duration: 420, onComplete: () => scene.tweens.add({ targets: im, scale: 0, angle: 1100, duration: 190, ease: 'Back.easeIn', onComplete: () => im.destroy() }) }),
        });
      }
      // absorbe: dos tandas de puntos que caen en espiral hacia el centro
      radial(scene, x, y, k, { tex: 'fx_cos_dot', n: 14, from: 170, to: 6, size: [16, 3], dur: 420, delay: 180, add: true, tints: [0xb388ff, 0x80d8ff, 0xff80ab], ease: 'Cubic.easeIn', alpha: [0.2, 1], depth: o.depth, q: o.q });
      radial(scene, x, y, k, { tex: 'fx_cos_spark', n: 10, from: 130, to: 6, size: [22, 4], dur: 380, delay: 330, a0: 0.4, add: true, tints: [0xffffff, 0xb388ff], ease: 'Cubic.easeIn', alpha: [0.2, 1], depth: o.depth, q: o.q });
      scene.time.delayedCall(900, () => {
        if (!scene.sys || !scene.sys.isActive()) return;
        flash(scene, x, y, 0xd1c4e9, k, 2.6);
        ring(scene, x, y, 0xb388ff, k, { to: 3.2, dur: 420 });
      });
    },
    sfx: 'cos4_portal',
    dur: 1300,
  },
  // seis ondas, una de cada color, y arcoíris pequeños que salen girando
  rainbowburst4: {
    layers: [{ tex: 'fx_cos_dot', size: [22, 4], life: 750, qty: 24, speed: [150, 430], tintSeq: RAINBOW, alpha: [1, 0] }],
    extra(scene, x, y, k, o) {
      // seis ondas de color dibujadas (círculos que se abren, del rojo por fuera al violeta por dentro)
      const g = scene.add.graphics().setDepth(o.depth != null ? o.depth : FX_DEPTH);
      const st = { t: 0 };
      scene.tweens.add({
        targets: st,
        t: 1,
        duration: 760,
        ease: 'Cubic.easeOut',
        onUpdate: (tw) => {
          g.clear();
          const p = tw.progress;
          const al = p < 0.7 ? 1 : Math.max(0, 1 - (p - 0.7) / 0.3);
          RAINBOW.forEach((c, i) => {
            const rad = (156 - i * 15) * k * st.t;
            if (rad > 2) g.lineStyle(15 * k, c, al).strokeCircle(x, y, rad);
          });
        },
        onComplete: () => g.destroy(),
      });
      radial(scene, x, y, k, { tex: 'fx4_rainbow', n: 7, from: 12, to: 135, size: [18, 46], dur: 640, out: true, rot: -45, spin: 60, alpha: [1, 0], depth: o.depth, q: o.q });
      flash(scene, x, y, 0xffffff, k, 1.8);
    },
    sfx: 'cos_pop',
    dur: 950,
  },
  // cristal roto: trozos grandes que saltan y caen girando + esquirlas brillantes
  crystalburst4: {
    layers: [
      { tex: 'fx4_crystal', size: [32, 14], life: 1050, qty: 11, speed: [220, 500], angle: [190, 350], gravityY: 950, spin: 620, alpha: [1, 0.4] },
      { tex: 'fx_cos_shard', size: [18, 5], life: 800, qty: 18, speed: [160, 440], gravityY: 700, spin: 720, add: true, tints: [0xb39ddb, 0x80deea, 0xff80ab, 0xffffff] },
      { tex: 'fx_cos_spark', twinkle: 24, life: 500, qty: 8, speed: [30, 160], add: true, tints: [0xffffff, 0xd1c4e9] },
    ],
    extra(scene, x, y, k) {
      flash(scene, x, y, 0xede7f6, k, 2);
      ring(scene, x, y, 0xb39ddb, k, { to: 2.2, dur: 420 });
    },
    sfx: 'cos_crystal',
  },
  // EXCLUSIVO (mundo 12): nace una galaxia: núcleo que gira y dos brazos de estrellas en espiral
  galactic4: {
    layers: [{ tex: 'fx_cos_spark', twinkle: 26, life: 800, qty: 16, speed: [30, 200], add: true, tints: [0xffffff, 0xb388ff, 0x80d8ff, 0xff80ab] }],
    extra(scene, x, y, k, o) {
      const core = sprite(scene, x, y, k, 'fx4_cosmic', 12, o.depth);
      core.setBlendMode('ADD');
      scene.tweens.add({ targets: core, scale: core.pxScale(210), angle: 540, duration: 900, ease: 'Cubic.easeOut' });
      scene.tweens.add({ targets: core, alpha: 0, duration: 420, delay: 700, onComplete: () => core.destroy() });
      const w = texWidth(scene, PlaceholderFactory.ensure(scene, 'fx4_star'));
      const per = Math.max(5, Math.round(10 * (o.q || 1)));
      for (let arm = 0; arm < 2; arm++) {
        for (let i = 0; i < per; i++) {
          const img = scene.add.image(x, y, 'fx4_star').setDepth(o.depth != null ? o.depth : FX_DEPTH).setBlendMode('ADD').setScale(0).setTint([0xffffff, 0xb388ff, 0x80d8ff][i % 3]);
          const st = { t: 0 };
          const a0 = arm * Math.PI + i * 0.36;
          const R = (60 + i * 12) * k;
          scene.tweens.add({
            targets: st,
            t: 1,
            duration: 950,
            delay: i * 26,
            ease: 'Sine.easeOut',
            onUpdate: () => {
              const a = a0 + st.t * 3.4;
              img.setPosition(x + Math.cos(a) * R * st.t, y + Math.sin(a) * R * st.t * 0.72);
              img.setScale(((8 + 16 * Math.sin(st.t * Math.PI)) * k) / w).setAlpha(st.t < 0.75 ? 1 : (1 - st.t) * 4);
            },
            onComplete: () => img.destroy(),
          });
        }
      }
      flash(scene, x, y, 0xd1c4e9, k, 2.6);
    },
    sfx: 'cos4_galaxy',
    dur: 1300,
  },
};

export default { TRAILS4, IMPACTS4, CUSTOM_TRAILS };

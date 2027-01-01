// Efectos de victoria (cosméticos `victoryEffect`): uno distinto por id, dibujados en canvas con los sprites de la
// biblioteca de partículas (assets/cosmetics/fx) y los sprites dedicados (dragón, portal, corona gigante).
// Casi todos tienen además un HÉROE (personaje del juego, `art` con role «hero»: assets/cosmetics/victory_effects/<id>_hero.webp)
// que entra desde abajo con un rebote, se balancea y salta mientras suenan las partículas (dibujado DETRÁS de ellas).
// Se reproducen a pantalla completa sobre la arena al ganar y en pequeño en la pantalla de resultados.
// playVictoryEffect(host, defOrId, opts) → controlador de runFx ({ done, skip, stop }).
import { runFx, fxSrc, readyImg, loadImg, drawSprite, ease, phase, lerp, clamp } from './fxCore.js';

const VE_DIR = 'assets/cosmetics/victory_effects/';
const RAINBOW = ['#ff5252', '#ffab40', '#ffee58', '#69f0ae', '#40c4ff', '#b388ff', '#ff80ab'];
const FIRE_COLORS = ['#ff5252', '#ffd740', '#40c4ff', '#69f0ae', '#e040fb'];

/** Llama a fn(i) una vez por cada intervalo cumplido entre from y to (ms de coreografía). */
function every(api, key, interval, from, to, fn) {
  const st = api.state; const n = st[key] || 0;
  const due = api.t < from ? 0 : Math.floor((Math.min(api.t, to) - from) / interval) + 1;
  for (let i = n; i < due; i++) fn(i);
  st[key] = Math.max(n, due);
}
/** Llama a fn(count) con las unidades que tocan este frame para un ritmo de `perSec`. */
function rate(api, key, perSec, from, to, fn) {
  if (api.t < from || api.t > to) return;
  const st = api.state; st[key] = (st[key] || 0) + perSec * api.dt * api.k;
  const c = Math.floor(st[key]); if (c > 0) { st[key] -= c; fn(c); }
}

// ---------------------------------------------------------------- Héroe del efecto
/** Ruta del héroe de un efecto (art con role «hero») o null. */
export function victoryHero(def) {
  return (Array.isArray(def?.art) ? def.art : []).find((a) => a?.role === 'hero' && a.path)?.path || null;
}
// Escala del héroe (fracción del alto de la pantalla): los premios del Competitivo son más grandes.
const HERO_SCALE = { victory_liga_gran_maestro: 0.45, victory_liga_leyenda: 0.48 };
const HERO_GLOW = { victory_liga_leyenda: 'rgba(255,241,118,', victory_liga_gran_maestro: 'rgba(255,112,67,' };
/**
 * Caja del héroe: centro x, pies (y) y alto. En la arena va abajo en el centro (lado del ganador); en la vista previa,
 * más grande; en la tarjeta de resultados (mini), a la derecha del avatar para no taparlo.
 */
function heroBox(api, id) {
  const { w, h } = api;
  const scale = HERO_SCALE[id] || 0.38;
  if (api.mini) { const H = Math.min(h * 0.48, w * 0.4); return { x: w - H * 0.45, foot: h * 0.8, H }; }
  if (/fx-preview/.test(api.opts.className || '')) { const H = Math.min(h * (0.6 + (scale - 0.38) * 1.2), w * 0.7); return { x: w / 2, foot: h * 0.99, H }; }
  const H = Math.min(h * scale, w * 0.85);
  return { x: api.anchors.myKing?.x ?? w / 2, foot: h * 0.96, H };
}
/** Dibuja el héroe: entrada desde abajo (ease-out-back, 0-400 ms), balanceo suave, saltitos y salida con las partículas. */
function drawHero(api, src, id, dur, emoji = null) {
  const { g, t } = api;
  const { x, foot, H } = heroBox(api, id);
  const enter = ease.outBack(phase(t, 0, 400));
  const out = phase(t, dur - 500, dur);
  const alpha = phase(t, 0, 120) * (1 - out);
  if (alpha <= 0.01) return;
  // Balanceo (6 px, 900 ms) y un saltito con estirón cada 1,3 s mientras suenan las partículas.
  const bob = Math.sin((t / 900) * Math.PI * 2) * 6 * api.u;
  let hop = 0; let sx = 1; let sy = 1;
  if (t > 700 && t < dur - 600) {
    const k = ((t - 700) % 1300) / 380;
    if (k < 1) { hop = Math.sin(k * Math.PI) * H * 0.07; if (k < 0.18 || k > 0.85) { sx = 1.06; sy = 0.94; } else { sx = 0.97; sy = 1.04; } }
  }
  const lift = (1 - enter) * H * 0.7;
  const sc = lerp(0.65, 1, enter) * (1 - out * 0.25);
  // Sombra en el suelo (se encoge al saltar).
  g.save(); g.globalAlpha = 0.22 * alpha * (1 - hop / (H * 0.2)); g.fillStyle = '#000';
  g.beginPath(); g.ellipse(x, foot - H * 0.01, H * 0.26 * sc, H * 0.045 * sc, 0, 0, 7); g.fill(); g.restore();
  const glow = HERO_GLOW[id];
  if (glow) {
    const p = 0.75 + Math.sin(t / 260) * 0.25; const cy = foot - H * 0.5; const r = H * 0.62 * sc * (0.95 + p * 0.1);
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = alpha * 0.8;
    const gr = g.createRadialGradient(x, cy, 0, x, cy, r);
    gr.addColorStop(0, `${glow}${(0.55 * p).toFixed(2)})`); gr.addColorStop(1, `${glow}0)`);
    g.fillStyle = gr; g.beginPath(); g.arc(x, cy, r, 0, 7); g.fill(); g.restore();
  }
  // El emoji solo aparece si la imagen no se pudo cargar (respaldo).
  drawSprite(g, src, x, foot + lift - hop + bob, { h: H * sc, anchorY: 1, sx, sy, alpha, rot: Math.sin(t / 420) * 0.03, emoji: loadImg(src)?.fail ? emoji : null });
}

// ---------------------------------------------------------------- Fuegos artificiales (también los usa la celebración del castillo)
export function fireworksStep(api, { from = 0, to = 3000, interval = 300, x0 = 0.1, x1 = 0.9, yMin = 0.2, yMax = 0.45, baseY = 1, key = 'fw', sound = true } = {}) {
  const { w, h, u, rnd, ps } = api;
  every(api, key, interval, from, to, (i) => {
    const x = w * lerp(x0, x1, rnd()); const ty = h * lerp(yMin, yMax, rnd());
    const color = FIRE_COLORS[i % FIRE_COLORS.length];
    const y0 = h * baseY + 10; const tTravel = 0.55 + rnd() * 0.2;
    ps.add({ fx: 'fx_spark', x, y: y0, vx: (rnd() - 0.5) * 40 * u, vy: (ty - y0) / tTravel, life: tTravel, size: 18 * u, tint: '#fff8e1', fadeOut: 0, additive: true,
      update: (p) => { if (Math.random() < 0.7) ps.add({ fx: 'fx_spark', x: p.x, y: p.y + 4, vy: 30 * u, life: 0.35, size: 10 * u, grow: 0.3, additive: true, tint: '#ffcc80' }); },
      onDeath: (p) => {
        const n = api.n(40);
        for (let j = 0; j < n; j++) {
          const a = (j / n) * Math.PI * 2 + rnd() * 0.2; const sp = (180 + rnd() * 80) * u;
          ps.add({ fx: 'fx_spark', x: p.x, y: p.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ay: 120 * u, drag: 0.9, life: 1.1, size: (16 + rnd() * 8) * u, tint: color, additive: true, grow: 0.5 });
        }
        if (i % 3 === 0) for (let j = 0; j < api.n(6); j++) { const a = rnd() * 6.28; ps.add({ fx: 'fx_star', x: p.x, y: p.y, vx: Math.cos(a) * 90 * u, vy: Math.sin(a) * 90 * u, ay: 140 * u, life: 1.2, size: 22 * u, vr: 3 }); }
        if (sound) api.play('explosion', { max: 4, windowMs: 1500 });
      } });
  });
}

// ---------------------------------------------------------------- Módulos
const MODULES = {
  victory_fuegos_artificiales: {
    uses: ['fx_spark', 'fx_star'], icon: { fx: 'fx_star' },
    frame(api) { fireworksStep(api, { from: 0, to: 3000 }); },
  },

  victory_lluvia_monedas: {
    uses: ['fx_coin'], icon: { fx: 'fx_coin' },
    frame(api) {
      const { w, h, u, rnd, ps } = api;
      rate(api, 'coins', 35, 0, 2000, (c) => {
        for (let i = 0; i < c; i++) {
          ps.add({ fx: 'fx_coin', x: rnd() * w, y: -30 * u, vy: rnd() * 80 * u, ay: 600 * u, life: 2.4, size: (22 + rnd() * 16) * u, flipX: 8, floorY: h * 0.85, bounce: 0.35, fadeOut: 0.25,
            onBounce: () => { api.state.ting = (api.state.ting || 0) + 1; if (api.state.ting % 5 === 0) api.play('coin', { max: 3 }); } });
        }
      });
    },
  },

  victory_dragon_vuelo: {
    sprites: [`${VE_DIR}victory_dragon_vuelo_a.webp`, `${VE_DIR}victory_dragon_vuelo_b.webp`], uses: ['fx_ember', 'fx_star'], icon: { src: `${VE_DIR}victory_dragon_vuelo_a.webp`, emoji: '🐉' },
    frame(api) {
      const { g, w, h, u, t, rnd, ps } = api;
      const pos = (k) => {   // Bézier cuadrática: x -40 % → 140 %, y 55 % → 25 %
        const p0 = [-0.4 * w, 0.55 * h]; const p1 = [0.5 * w, 0.15 * h]; const p2 = [1.4 * w, 0.25 * h];
        const a = (1 - k) * (1 - k); const b = 2 * (1 - k) * k; const c = k * k;
        return [a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1]];
      };
      if (t > 0 && !api.state.roar) { api.state.roar = 1; api.play('whoosh'); }
      // Sombra que cruza el suelo 300 ms antes.
      const ks = phase(t, 0, 2600);
      const [sx] = pos(clamp(ks + 0.115, 0, 1));
      if (ks < 1) { g.save(); g.globalAlpha = 0.28; g.fillStyle = '#000'; g.beginPath(); g.ellipse(sx, h * 0.86, 150 * u, 26 * u, 0, 0, 7); g.fill(); g.restore(); }
      const k = phase(t, 300, 2900);
      if (k > 0 && k < 1) {
        const [x, y] = pos(k);
        const sc = lerp(0.8, 1.2, k);
        const frameB = Math.floor(t / 180) % 2 === 1;
        const src = `${VE_DIR}victory_dragon_vuelo_${frameB ? 'b' : 'a'}.webp`;
        drawSprite(g, readyImg(src) ? src : `${VE_DIR}victory_dragon_vuelo_a.webp`, x, y, { w: 380 * u * sc, emoji: '🐉' });
        // Aliento arcoíris desde la boca (lado derecho del sprite).
        every(api, 'breath', 100, 300, 2900, (i) => {
          const mx = x + 170 * u * sc; const my = y - 10 * u * sc;
          for (let j = 0; j < api.n(12); j++) {
            ps.add({ fx: 'fx_ember', x: mx, y: my, vx: (220 + rnd() * 160) * u, vy: (rnd() - 0.2) * 120 * u, drag: 1.5, life: 0.7, size: (18 + rnd() * 10) * u, grow: 0.3, tint: RAINBOW[(i + j) % RAINBOW.length], additive: true });
          }
          if (i % 3 === 0) api.state.trail = [...(api.state.trail || []), [x, y]].slice(-30);
        });
      }
      if (k >= 1 && !api.state.stars) {
        api.state.stars = 1;
        const pts = api.state.trail || [[w / 2, h * 0.3]];
        for (let j = 0; j < api.n(30); j++) { const [px, py] = pts[j % pts.length]; ps.add({ fx: 'fx_star', x: px + (rnd() - 0.5) * 60 * u, y: py, vy: (40 + rnd() * 60) * u, ay: 160 * u, vr: (rnd() - 0.5) * 4, life: 1.2, size: (20 + rnd() * 14) * u }); }
      }
    },
  },

  victory_supernova: {
    uses: ['fx_star', 'fx_sparkle'], icon: { fx: 'fx_star' }, duration: 3000,
    frame(api) {
      const { g, w, h, u, t, rnd, ps } = api;
      const cx = w / 2; const cy = h * 0.45;
      if (t < 520) {
        const k = phase(t, 0, 500); const sz = 160 * u * ease.outCubic(k);
        const gr = g.createRadialGradient(cx, cy, 0, cx, cy, sz * 1.4);
        gr.addColorStop(0, 'rgba(255,255,240,0.9)'); gr.addColorStop(0.4, 'rgba(255,214,64,0.5)'); gr.addColorStop(1, 'rgba(255,214,64,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, sz * 1.4, 0, 7); g.fill();
        drawSprite(g, fxSrc('fx_star'), cx + (rnd() - 0.5) * 6, cy + (rnd() - 0.5) * 6, { w: sz, emoji: '⭐' });
      }
      if (t >= 500 && !api.state.boom) {
        api.state.boom = 1; api.flash('#ffffff', 0.6, 120); api.play('explosion');
        for (let i = 0; i < api.n(80); i++) {
          const a0 = rnd() * 6.28; const r0 = 10 * u; const sp = (120 + rnd() * 220) * u;
          ps.add({ fx: i % 2 ? 'fx_star' : 'fx_sparkle', x: cx, y: cy, life: 2.0 + rnd() * 0.5, size: (16 + rnd() * 18) * u, vr: 2, fadeOut: 0.4,
            update: (p) => { const rr = r0 + sp * p.t; const a = a0 + 2 * p.t; p.x = cx + Math.cos(a) * rr; p.y = cy + Math.sin(a) * rr * 0.8; } });
        }
      }
      if (t >= 500 && t < 1700) {
        const k = phase(t, 500, 1700); const r = w * 1.2 * ease.outCubic(k) * 0.5;
        g.save(); g.globalAlpha = 1 - k; g.strokeStyle = '#fff59d'; g.lineWidth = 6 * u; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); g.restore();
      }
    },
  },

  victory_lluvia_gemas: {
    uses: ['fx_gem', 'fx_sparkle'], icon: { fx: 'fx_gem' }, duration: 3000,
    frame(api) {
      const { w, h, u, rnd, ps } = api;
      const hues = [0, 60, 120, 200, 280];
      rate(api, 'gems', 30, 0, 2000, (c) => {
        for (let i = 0; i < c; i++) {
          const life = 2.6;
          ps.add({ fx: 'fx_gem', x: rnd() * w, y: -30 * u, vy: (160 + rnd() * 90) * u, life, size: (26 + rnd() * 14) * u, hue: hues[Math.floor(rnd() * hues.length)], sway: { amp: 20 * u, freq: 3 }, vr: (rnd() - 0.5) * 1.5,
            update: (p) => { if (!p.sp && p.y > h * 0.8) { p.sp = 1; p.dead = true; ps.add({ fx: 'fx_sparkle', x: p.x, y: p.y, life: 0.5, size: 34 * u, grow: 1.6, additive: true, fadeIn: 0 }); } } });
        }
      });
    },
  },

  victory_rayos: {
    uses: ['fx_lightning', 'fx_spark'], icon: { fx: 'fx_lightning', emoji: '⚡' }, duration: 2800,
    frame(api) {
      const { g, w, h, u, t, rnd, ps } = api;
      // Oscurece al 35 % (entra en 200 ms y se mantiene hasta el final).
      g.fillStyle = `rgba(10,12,40,${0.35 * phase(t, 0, 200) * (1 - phase(t, 2400, 2800))})`; g.fillRect(0, 0, w, h);
      const ek = api.anchors.enemyKing || { x: w / 2, y: h * 0.35 };
      const bolts = api.state.bolts ||= [];
      const bh0 = Math.min(h * 0.9, 330 * u);
      // 6 rayos en 2,1 s (≤ 3 destellos por segundo).
      every(api, 'bolt', 350, 250, 2000, () => {
        // El rayo cae en el lado rival, lo bastante abajo para que se vea entero (no solo la punta).
        const x = ek.x + (rnd() - 0.5) * 140 * u; const y = Math.min(h * 0.5, Math.max(ek.y + (rnd() - 0.3) * 40 * u, bh0 * 0.8));
        bolts.push({ x, y, t0: t, sy: 1 + rnd() * 0.6, flip: rnd() < 0.5 });
        api.flash('#e3f2fd', 0.45, 80); api.shake(4, 150); api.play('magic', { max: 2 });
        for (let j = 0; j < api.n(14); j++) { const a = rnd() * 6.28; const sp = (120 + rnd() * 160) * u; ps.add({ fx: 'fx_spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 2, life: 0.5, size: 18 * u, tint: '#b3e5fc', additive: true }); }
      });
      for (const b of bolts) {
        const k = (t - b.t0) / 380; if (k > 1) continue;
        const bh = bh0 * b.sy;
        drawSprite(g, fxSrc('fx_lightning'), b.x, b.y, { h: bh, anchorY: 1, alpha: 1 - k * k, flipX: b.flip, additive: true, emoji: '⚡' });
      }
    },
  },

  victory_petalos: {
    uses: ['fx_petal'], icon: { fx: 'fx_petal', emoji: '🌸' }, duration: 3500,
    init(api) {
      const { w, h, u, rnd, ps } = api;
      const cx = w / 2; const cy = h * 0.45; const R = w * 0.3;
      for (let i = 0; i < api.n(120); i++) {
        const delay = rnd() * 1.2; const vx = (120 + rnd() * 100) * u; const y0 = rnd() * h; const ang0 = rnd() * 6.28;
        ps.add({ fx: 'fx_petal', x: -40 * u, y: y0, life: 3.4, size: (18 + rnd() * 14) * u, flipY: 4 + rnd() * 3, vr: (rnd() - 0.5) * 3, fadeIn: 0, alpha: 0, fadeOut: 0.08,
          update: (p) => {
            if (p.t < delay) return;
            p.alpha = 1;
            const T = api.t; const dt = api.dt;
            if (T < 1500) { p.x += vx * dt; p.y = y0 + Math.sin(p.t * 3 + ang0) * 18 * u; return; }
            if (T <= 2500) {
              if (!p.sw) { p.sw = 1; p.a = Math.atan2(p.y - cy, p.x - cx); p.r = Math.hypot(p.x - cx, p.y - cy); p.tr = R * (0.55 + rnd() * 0.6); }
              p.a += 2.6 * dt; p.r = lerp(p.r, p.tr, Math.min(1, dt * 4));
              p.x = cx + Math.cos(p.a) * p.r; p.y = cy + Math.sin(p.a) * p.r * 0.7;
              return;
            }
            p.x += (vx + w * 0.9) * dt; p.y += Math.sin(p.t * 3 + ang0) * 40 * u * dt;
          } });
      }
    },
  },

  victory_llamas_doradas: {
    uses: ['fx_golden_flame', 'fx_ember', 'fx_spark'], icon: { fx: 'fx_golden_flame', emoji: '🔥' }, duration: 3200,
    frame(api) {
      const { g, w, h, u, t, rnd, ps } = api;
      const n = 24; const out = t > 2400;
      if (!out) {
        const rise = ease.outCubic(phase(t, 0, 900));
        for (let i = 0; i < n; i++) {
          const x = (i + 0.5) * (w / n);
          const osc = 1 + Math.sin(t / 140 + i * 1.7) * 0.1;
          const fh = 150 * u * rise * osc * (0.8 + ((i * 7) % 5) * 0.08);
          drawSprite(g, fxSrc('fx_golden_flame'), x, h + 8 * u, { h: fh, anchorY: 1, additive: i % 2 === 0, emoji: '🔥' });
        }
      } else if (!api.state.sparks) {
        api.state.sparks = 1;
        for (let i = 0; i < api.n(48); i++) ps.add({ fx: 'fx_spark', x: rnd() * w, y: h - rnd() * 120 * u, vy: -(80 + rnd() * 120) * u, vx: (rnd() - 0.5) * 60 * u, drag: 1, life: 0.8, size: 18 * u, tint: '#ffd54f', additive: true });
      }
      rate(api, 'emb', 30, 0, 2600, (c) => { for (let i = 0; i < c; i++) ps.add({ fx: 'fx_ember', x: rnd() * w, y: h - 40 * u, vy: -(120 + rnd() * 140) * u, vx: (rnd() - 0.5) * 40 * u, life: 1.6, size: (12 + rnd() * 10) * u, grow: 0.4, additive: true, sway: { amp: 10 * u, freq: 4 } }); });
    },
  },

  victory_portal: {
    sprites: [`${VE_DIR}victory_portal_ring.webp`], uses: ['fx_sparkle', 'fx_star'], icon: { src: `${VE_DIR}victory_portal_ring.webp`, emoji: '🌀' }, duration: 4200,
    frame(api) {
      const { g, w, h, u, t, rnd, ps } = api;
      const cx = w / 2; const cy = h * 0.45; const src = `${VE_DIR}victory_portal_ring.webp`;
      const open = ease.outBack(phase(t, 0, 600)); const close = 1 - ease.inCubic(phase(t, 2600, 3200));
      const sc = Math.max(0, open * close);
      const size = Math.min(w, h) * 0.62;
      // Vórtice: oscurece hacia el centro mientras el portal está abierto.
      if (t > 300 && t < 3200) {
        const vk = phase(t, 600, 2600);
        const gr = g.createRadialGradient(cx, cy, 0, cx, cy, size * (0.7 + vk * 0.6));
        gr.addColorStop(0, `rgba(40,0,80,${0.45 * sc})`); gr.addColorStop(1, 'rgba(40,0,80,0)');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
      }
      if (sc > 0.01) {
        const rot = (t / 1000) * (Math.PI / 2);
        drawSprite(g, src, cx, cy, { w: size * sc, rot: -rot, alpha: 0.6, emoji: '🌀' });
        drawSprite(g, src, cx, cy, { w: size * sc, rot, emoji: '🌀' });
      }
      if (t >= 600 && !api.state.vortex) {
        api.state.vortex = 1;
        for (let i = 0; i < api.n(60); i++) {
          const r0 = Math.max(w, h) * (0.35 + rnd() * 0.4); const a0 = rnd() * 6.28;
          ps.add({ fx: i % 2 ? 'fx_sparkle' : 'fx_star', x: cx, y: cy, life: 2.0, size: (16 + rnd() * 16) * u, fadeIn: 0.3, fadeOut: 0.15, additive: i % 2 === 1,
            update: (p) => { const k = clamp(p.t / 2.0, 0, 1); const rr = r0 * (1 - k); const a = a0 + k * 6; p.x = cx + Math.cos(a) * rr; p.y = cy + Math.sin(a) * rr * 0.75; p.size = p.size * 0.999; } });
        }
      }
      if (t >= 2600 && !api.state.flash) { api.state.flash = 1; api.flash('#ffffff', 0.7, 160); api.play('magic'); }
      if (t >= 3200 && !api.state.drop) {
        api.state.drop = 1;
        for (let i = 0; i < api.n(20); i++) ps.add({ fx: 'fx_star', x: cx + (rnd() - 0.5) * 60 * u, y: cy, vx: (rnd() - 0.5) * 160 * u, vy: -(60 + rnd() * 80) * u, ay: 380 * u, vr: 3, life: 1.0, size: (18 + rnd() * 12) * u });
      }
    },
  },

  victory_lluvia_cartas: {
    uses: ['fx_card_back'], icon: { fx: 'fx_card_back', emoji: '🃏' }, duration: 3200,
    init(api) {
      const { w, h, u, rnd, ps } = api;
      const arts = (api.opts.deckArt || []).filter(Boolean);
      for (let i = 0; i < api.n(40); i++) {
        const showArt = arts.length && rnd() < 0.3;
        const delay = rnd() * 1.4; const floor = h * (0.84 + rnd() * 0.1);
        ps.add({ ...(showArt ? { src: arts[i % arts.length], shape: 'card', color: '#3949ab', aspect: 4 / 3 } : { fx: 'fx_card_back' }),
          x: rnd() * w, y: -60 * u, life: 3.1, size: (34 + rnd() * 12) * u, flipX: 4, fadeIn: 0, alpha: 0, rot: (rnd() - 0.5) * 0.6, fadeOut: 0.12,
          update: (p) => {
            if (p.t < delay) return; p.alpha = 1;
            if (p.y < floor) { p.vy = 150 * u; p.vx = Math.sin((p.t - delay) * 2.4 + p.phase) * 60 * u; p.vr = Math.cos((p.t - delay) * 2.4) * 1.2; } else { p.vy = 0; p.vx = 0; p.vr = 0; p.flipX = 0; p.scaleX = 1; }
          } });
      }
    },
  },

  victory_explosion_cristales: {
    uses: ['fx_crystal', 'fx_sparkle'], icon: { fx: 'fx_crystal', emoji: '💎' }, duration: 2800,
    frame(api) {
      const { h, u, rnd, ps } = api;
      if (api.state.go) return; api.state.go = 1;
      const ek = api.anchors.enemyKing || { x: api.w / 2, y: h * 0.22 };
      api.play('freeze');
      for (let i = 0; i < api.n(50); i++) {
        const a = -Math.PI / 2 + (rnd() - 0.5) * 2.2; const sp = (300 + rnd() * 200) * u;
        ps.add({ fx: 'fx_crystal', x: ek.x, y: ek.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ay: 500 * u, vr: (rnd() - 0.5) * 10, life: 2.6, size: (22 + rnd() * 14) * u,
          floorY: h * (0.78 + rnd() * 0.15), bounce: 0.4, maxBounces: 1,
          onBounce: (p) => { p.life = Math.min(p.life, p.t + 0.35); },
          onDeath: (p) => { if (p.bounces) for (let j = 0; j < 2; j++) ps.add({ fx: 'fx_sparkle', x: p.x, y: p.y, vx: (j ? 1 : -1) * 50 * u, vy: -40 * u, life: 0.45, size: 26 * u, additive: true }); } });
      }
    },
  },

  victory_corona_gigante: {
    sprites: [`${VE_DIR}victory_corona_gigante.webp`], uses: ['fx_star', 'fx_sparkle'], icon: { src: `${VE_DIR}victory_corona_gigante.webp`, emoji: '👑' }, duration: 3600,
    frame(api) {
      const { g, w, h, u, t, rnd, ps } = api;
      const mk = api.anchors.myKing || { x: w / 2, y: h * 0.72 };
      const cs = Math.min(w, h) * 0.34;
      // Rayos de luz girando lento sobre la torre del rey.
      const ra = phase(t, 0, 500) * (1 - phase(t, 3200, 3600));
      if (ra > 0) {
        g.save(); g.translate(mk.x, mk.y - cs * 0.4); g.rotate(t / 2400); g.globalAlpha = 0.35 * ra;
        for (let i = 0; i < 8; i++) {
          g.rotate(Math.PI / 4);
          const gr = g.createLinearGradient(0, 0, 0, -h * 0.7);
          gr.addColorStop(0, 'rgba(255,241,118,0.9)'); gr.addColorStop(1, 'rgba(255,241,118,0)');
          g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.lineTo(-30 * u, -h * 0.7); g.lineTo(30 * u, -h * 0.7); g.closePath(); g.fill();
        }
        g.restore();
      }
      // Corona: baja (easeOutBack 1,4 s) y rebota dos veces.
      const k = phase(t, 200, 1600);
      const y = lerp(-cs, mk.y - cs * 0.55, ease.outBack(k));
      let sc = 1;
      if (t > 1600) { const b = phase(t, 1600, 2200); sc = 1 + Math.abs(Math.sin(b * Math.PI * 2)) * 0.08 * (1 - b); }
      drawSprite(g, `${VE_DIR}victory_corona_gigante.webp`, mk.x, y, { w: cs, sx: sc, sy: 2 - sc, emoji: '👑' });
      if (t >= 1600 && !api.state.land) {
        api.state.land = 1; api.play('levelUp');
        for (let i = 0; i < api.n(30); i++) { const a = (i / 30) * 6.28; ps.add({ fx: 'fx_star', x: mk.x, y: mk.y - cs * 0.55, vx: Math.cos(a) * 220 * u, vy: Math.sin(a) * 160 * u, drag: 2, life: 1.0, size: 22 * u, vr: 2 }); }
      }
      rate(api, 'spk', 18, 1600, 2600, (c) => { for (let i = 0; i < c; i++) ps.add({ fx: 'fx_sparkle', x: mk.x + (rnd() - 0.5) * cs, y: mk.y - cs * (0.3 + rnd() * 0.6), life: 0.5, size: 26 * u, grow: 0.2, additive: true }); });
    },
  },

  victory_burbujas: {
    uses: ['fx_bubble'], icon: { fx: 'fx_bubble', emoji: '💧' }, duration: 3000,
    frame(api) {
      const { w, h, u, rnd, ps } = api;
      rate(api, 'bub', 25, 0, 2000, (c) => {
        for (let i = 0; i < c; i++) {
          const top = h * 0.15;
          ps.add({ fx: 'fx_bubble', x: rnd() * w, y: h + 40 * u, vy: -(170 + rnd() * 120) * u, life: 4, size: (20 + rnd() * 50) * u, sway: { amp: 16 * u, freq: 2.5 }, hue: Math.round(rnd() * 300), fadeOut: 0,
            update: (p) => {
              if (!p.pop && p.y < top) { p.pop = p.t; p.vy = 0; }
              if (p.pop) { const k = (p.t - p.pop) / 0.15; p.scaleX = p.scaleY = 1 + 0.3 * k; p.alpha = 1 - k; if (k >= 1) p.dead = true; }
            } });
        }
      });
    },
  },

  // ---------------- 2.0 (Camino de trofeos, cofres y Competitivo): coreografía de content/*.json → animation.steps
  victory_tormenta_rayos: {
    uses: ['fx_lightning', 'fx_spark'], icon: { fx: 'fx_lightning', emoji: '⚡' }, duration: 3600,
    frame(api) {
      const { g, w, h, u, t, rnd, ps } = api;
      g.fillStyle = `rgba(26,35,126,${0.35 * phase(t, 0, 400) * (1 - phase(t, 2600, 3000))})`; g.fillRect(0, 0, w, h);
      const ek = api.anchors.enemyKing || { x: w / 2, y: h * 0.3 };
      const spots = [[-1.1, 0.1], [1.1, 0.1], [-0.6, -0.15], [0.6, -0.15], [0, 0.2], [-1.4, 0.35], [1.4, 0.35], [0, -0.25]];
      const bolts = api.state.bolts ||= [];
      const bh0 = Math.min(h * 0.75, 300 * u);
      // 8 rayos en posiciones fijas alrededor de las torres rivales (≤ 3 destellos por segundo).
      every(api, 'bolt', 340, 400, 2800, (i) => {
        const [ox, oy] = spots[i % spots.length];
        const x = clamp(ek.x + ox * 150 * u, 20 * u, w - 20 * u); const y = clamp(ek.y + oy * 120 * u + bh0 * 0.5, bh0 * 0.7, h * 0.55);
        bolts.push({ x, y, t0: t, flip: i % 2 === 1 });
        api.flash('#fff8e1', 0.4, 80); api.shake(3, 120); api.play('magic', { max: 2 });
        for (let j = 0; j < api.n(10); j++) { const a = rnd() * 6.28; const sp = (110 + rnd() * 150) * u; ps.add({ fx: 'fx_spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 2, life: 0.5, size: 18 * u, tint: '#ffe082', additive: true }); }
      });
      for (const b of bolts) {
        const k = (t - b.t0) / 380; if (k > 1) continue;
        drawSprite(g, fxSrc('fx_lightning'), b.x, b.y, { h: bh0, anchorY: 1, alpha: 1 - k * k, flipX: b.flip, additive: true, tint: '#ffd54f', emoji: '⚡' });
      }
      // Se despeja: lluvia dorada suave.
      rate(api, 'gold', 26, 2600, 3500, (c) => { for (let i = 0; i < c; i++) ps.add({ fx: 'fx_spark', x: rnd() * w, y: -20 * u, vy: (110 + rnd() * 80) * u, life: 1.6, size: (14 + rnd() * 10) * u, tint: '#ffd54f', additive: true, sway: { amp: 12 * u, freq: 3 } }); });
    },
  },

  victory_lluvia_cristales: {
    uses: ['fx_crystal', 'fx_sparkle'], icon: { fx: 'fx_crystal', emoji: '💎' }, duration: 3600,
    frame(api) {
      const { w, h, u, rnd, ps } = api;
      rate(api, 'cry', 20, 0, 2000, (c) => {
        for (let i = 0; i < c; i++) {
          ps.add({ fx: 'fx_crystal', x: rnd() * w, y: -30 * u, vy: (120 + rnd() * 80) * u, ay: 420 * u, vr: (rnd() - 0.5) * 6, life: 2.6, size: (22 + rnd() * 14) * u, hue: Math.round(rnd() * 360),
            floorY: h * (0.84 + rnd() * 0.1), bounce: 0.35, maxBounces: 1,
            onBounce: (p) => { p.life = Math.min(p.life, p.t + 0.3); api.state.tink = (api.state.tink || 0) + 1; if (api.state.tink % 6 === 0) api.play('coin', { max: 3 }); },
            onDeath: (p) => { if (p.bounces) ps.add({ fx: 'fx_sparkle', x: p.x, y: p.y, life: 0.45, size: 30 * u, grow: 1.5, additive: true, fadeIn: 0 }); } });
        }
      });
    },
  },

  victory_liga_gran_maestro: {
    uses: ['fx_golden_flame', 'fx_ember'], icon: { fx: 'fx_golden_flame', emoji: '🔥' }, duration: 3600,
    frame(api) {
      const { g, h, u, t, rnd, ps } = api;
      // Anillo de llamas doradas que se abre alrededor del héroe (0-800 ms), arde y se apaga al final.
      const { x: cx, foot, H } = heroBox(api, 'victory_liga_gran_maestro');
      const cy = foot - H * 0.5;
      const open = ease.outCubic(phase(t, 0, 800)); const fade = 1 - phase(t, 2800, 3400);
      const R = Math.min(api.w * 0.45, H * 0.75) * open;
      if (fade > 0 && R > 1) {
        const n = 18;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + t / 1600;
          const fx = cx + Math.cos(a) * R; const fy = cy + Math.sin(a) * R * 0.55;
          const fh = (80 + Math.sin(t / 120 + i * 1.9) * 12) * u * (0.6 + open * 0.4);
          drawSprite(g, fxSrc('fx_golden_flame'), fx, fy + fh * 0.4, { h: fh, anchorY: 1, alpha: fade, additive: i % 2 === 0, emoji: '🔥' });
        }
      }
      if (t >= 300 && !api.state.roar) { api.state.roar = 1; api.play('whoosh'); }
      rate(api, 'emb', 15, 200, 2200, (c) => {
        for (let i = 0; i < c; i++) {
          const a0 = rnd() * 6.28; const r0 = H * (0.3 + rnd() * 0.4);
          ps.add({ fx: 'fx_ember', x: cx, y: cy, life: 2.0, size: (14 + rnd() * 10) * u, additive: true, grow: 0.5,
            update: (p) => { const a = a0 + p.t * 2.4; p.x = cx + Math.cos(a) * r0; p.y = cy + H * 0.3 - p.t * h * 0.22; } });
        }
      });
    },
  },

  victory_liga_leyenda: {
    uses: ['fx_star', 'fx_sparkle'], icon: { fx: 'fx_star', emoji: '🌟' }, duration: 3600,
    frame(api) {
      const { g, w, h, u, t, rnd, ps } = api;
      const cx = w / 2; const cy = api.mini ? h * 0.3 : h * 0.32;
      // Una estrella aparece y crece (0-600 ms)…
      if (t < 620) {
        const sz = 140 * u * ease.outBack(phase(t, 0, 600));
        const gr = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(1, sz * 1.3));
        gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,241,118,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, Math.max(1, sz * 1.3), 0, 7); g.fill();
        drawSprite(g, fxSrc('fx_star'), cx, cy, { w: sz, rot: t / 300, emoji: '⭐' });
      }
      // …y estalla en una espiral arcoíris (600-2600 ms).
      if (t >= 600 && !api.state.boom) {
        api.state.boom = 1; api.flash('#ffffff', 0.55, 120); api.play('levelUp');
        for (let i = 0; i < api.n(60); i++) {
          const a0 = (i / 60) * Math.PI * 4; const sp = (90 + (i % 10) * 22) * u;
          ps.add({ fx: i % 3 ? 'fx_star' : 'fx_sparkle', x: cx, y: cy, life: 2.0, size: (16 + rnd() * 14) * u, vr: 2, fadeOut: 0.35, tint: RAINBOW[i % RAINBOW.length], additive: i % 3 === 0,
            update: (p) => { const rr = sp * p.t * 1.6; const a = a0 + p.t * 2.2; p.x = cx + Math.cos(a) * rr; p.y = cy + Math.sin(a) * rr * 0.8; } });
        }
      }
      // Anillo brillante que se desvanece.
      if (t >= 600 && t < 2200) {
        const k = phase(t, 600, 2200);
        g.save(); g.globalAlpha = 0.9 * (1 - k); g.strokeStyle = RAINBOW[Math.floor(t / 90) % RAINBOW.length]; g.lineWidth = 5 * u;
        g.beginPath(); g.arc(cx, cy, Math.min(w, h) * 0.45 * ease.outCubic(k), 0, 7); g.stroke(); g.restore();
      }
    },
  },
};

// ---------------------------------------------------------------- Efectos clásicos (contenido anterior a la 1.1.0)
// data: { particles: [colores], shape: star|rect|digits|crown|snowflake, count, duration }
function legacyModule(def) {
  const d = def?.data || {};
  const colors = d.particles?.length ? d.particles : ['#ffd54f', '#fff59d', '#ffffff'];
  const shape = d.shape || 'star';
  const fx = { star: 'fx_star', snowflake: 'fx_snowflake' }[shape] || null;
  const glyph = { crown: '👑', digits: null }[shape];
  return {
    duration: Math.round((d.duration || 2.5) * 1000) + 600, uses: fx ? [fx] : [], icon: fx ? { fx, emoji: def?.emoji } : { emoji: def?.emoji || '⭐' },
    frame(api) {
      const { w, u, rnd, ps } = api;
      const total = Math.min(90, d.count || 40);
      rate(api, 'leg', total / Math.max(0.8, (d.duration || 2.5) * 0.6), 0, (d.duration || 2.5) * 600, (c) => {
        for (let i = 0; i < c; i++) {
          const color = colors[Math.floor(rnd() * colors.length)];
          const base = { x: rnd() * w, y: -30 * u, vy: (160 + rnd() * 120) * u, vx: (rnd() - 0.5) * 60 * u, vr: (rnd() - 0.5) * 6, life: 3, size: (16 + rnd() * 16) * u, sway: { amp: 14 * u, freq: 3 } };
          if (fx) ps.add({ ...base, fx, tint: color });
          else if (shape === 'rect') ps.add({ ...base, shape: 'rect', color, flipX: 6 });
          else ps.add({ ...base, shape: 'text', custom: true, color, text: glyph || String(Math.floor(rnd() * 10)) });
        }
      });
    },
    post(api) {
      // Las partículas de texto (dígitos/coronas) se pintan aparte (drawShape no dibuja texto).
      const { g } = api;
      for (const p of api.ps.list) {
        if (p.shape !== 'text') continue;
        const k = p.t / p.life; g.save(); g.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1; g.translate(p.x + Math.sin(p.t * 3 + p.phase) * 14, p.y); g.rotate(p.rot);
        g.font = `900 ${Math.round(p.size * 1.2)}px 'Lilita One', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = p.color; g.strokeStyle = 'rgba(27,31,75,.6)'; g.lineWidth = 3; g.strokeText(p.text, 0, 0); g.fillText(p.text, 0, 0); g.restore();
      }
    },
  };
}

// ---------------------------------------------------------------- API pública
export const VICTORY_IDS = Object.keys(MODULES);
export function victoryModuleFor(def) {
  if (!def) return null;
  const id = def.data?.fxModule || def.id;
  const m = MODULES[id];
  const base = m ? { ...m, duration: def.data?.durationMs || def.animation?.durationMs || m.duration || 3000 }
    : (def.type === 'victoryEffect' || def.data?.particles) ? legacyModule(def) : null;
  return base ? withHero(base, def) : null;
}
/** Añade el héroe del efecto (si tiene): se dibuja después del fondo del módulo y antes de las partículas. */
function withHero(m, def) {
  const hero = victoryHero(def);
  if (!hero) return m;
  const inner = m.frame; const dur = m.duration; const emoji = m.icon?.emoji || def.emoji || null;
  return {
    ...m, hero, sprites: [hero, ...(m.sprites || [])],
    // Miniatura y versión «reducir animaciones»: el personaje, no el emoji.
    icon: { src: hero, emoji },
    frame(api) { inner?.(api); drawHero(api, hero, def.id, dur, emoji); },
  };
}
/** Rutas de imagen que usa un efecto (para precargar al empezar el combate). */
export function victorySprites(def) {
  const m = victoryModuleFor(def);
  if (!m) return [];
  return [...(m.sprites || []), ...(m.uses || []).map(fxSrc)].filter(Boolean);
}

/**
 * Reproduce un efecto de victoria sobre `host`.
 * opts: { reduced, mini, anchors: { enemyKing: {x,y}, myKing: {x,y} } (px del host), deckArt: [rutas], play(sound), skippable, className }
 */
export function playVictoryEffect(host, defOrId, opts = {}) {
  const def = typeof defOrId === 'string' ? (opts.content?.cosmeticsById?.[defOrId] || { id: defOrId, type: 'victoryEffect' }) : defOrId;
  const m = victoryModuleFor(def) || legacyModule({ id: 'victory_estrellas', data: {} });
  // En la arena, una partícula «fuera» del lienzo en modo mini se ve muy grande: el modo mini reduce también el tamaño.
  return runFx(host, {
    duration: m.duration, reduced: opts.reduced, holdReduced: opts.holdReduced, mini: opts.mini, sprites: victorySprites(def), icon: { ...m.icon, emoji: m.icon?.emoji || def.emoji },
    // Versión reducida en la tarjeta de resultados: el héroe a la derecha del avatar (no encima).
    iconAt: m.hero && opts.mini ? (() => { const w = host.clientWidth || 240; const hh = host.clientHeight || 200; return { x: w * 0.82, y: hh * 0.56, size: hh * 0.48 }; })() : null,
    init: m.init, frame: m.frame, post: m.post, anchors: opts.anchors, opts, play: opts.play, skippable: opts.skippable, className: `fx-victory ${opts.className || ''}`,
    seed: opts.seed, onEnd: opts.onEnd, noShake: opts.mini,
  });
}

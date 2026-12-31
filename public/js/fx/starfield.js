// TriviGalaxia — fondo de espacio profundo en canvas, detrás de toda la interfaz.
// 3 capas de estrellas con parallax y centelleo, nebulosas suaves con los colores del tema,
// estrellas fugaces ocasionales y un ligero parallax con el ratón.
// Se pausa con la pestaña oculta y queda estático con «reducir movimiento».
//
//   import { starfield } from '/js/fx/starfield.js';
//   starfield.start(document.getElementById('bg-canvas'));   // app.js ya lo hace
//   starfield.setColors(['#0B1030', '#1B1F5E', '#6C4DF6', '#22D3EE', '#FFD166']);  // o escucha 'tg:theme'
//   starfield.warp(1);      // 0..1: las estrellas se estiran (salto al hiperespacio); vuelve solo a 0
//   starfield.setIntensity(0.5);  // atenúa (p. ej. durante una pregunta, para no distraer)
//   starfield.stop();

import { hexToRgb } from '../core/theme.js';

const LAYERS = [
  { density: 0.00011, size: [0.5, 1.1], speed: 2.0, par: 6, alpha: [0.35, 0.75] },   // lejos
  { density: 0.00006, size: [0.9, 1.7], speed: 4.5, par: 14, alpha: [0.5, 0.95] },   // medio
  { density: 0.000022, size: [1.6, 2.6], speed: 8.5, par: 26, alpha: [0.7, 1] },     // cerca (con destello)
];

let canvas = null, ctx = null;
let W = 0, H = 0, dpr = 1;
let stars = [];
let nebula = null;            // canvas pre-renderizado con las nebulosas
let glow = null;              // sprite de destello para las estrellas cercanas
let colors = ['#0B1030', '#1B1F5E', '#6C4DF6', '#22D3EE', '#FFD166'];
let raf = 0, running = false, lastT = 0, time = 0;
let reduced = false, highContrast = false;
let mx = 0, my = 0, tx = 0, ty = 0;       // parallax del ratón (-1..1)
let warp = 0, warpTarget = 0;
let intensity = 1, intensityTarget = 1;
let shooting = [];
let nextShoot = 4;
let frameSkip = false;

const rnd = (a, b) => a + Math.random() * (b - a);

function buildGlow() {
  const s = 64;
  glow = document.createElement('canvas'); glow.width = glow.height = s;
  const g = glow.getContext('2d');
  const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.12, 'rgba(255,255,255,.75)');
  grad.addColorStop(0.35, 'rgba(255,255,255,.16)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, s, s);
  // cruz de difracción
  g.globalAlpha = 0.5; g.strokeStyle = '#fff'; g.lineWidth = 1;
  const lg = g.createLinearGradient(0, s / 2, s, s / 2);
  lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, 'rgba(255,255,255,1)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
  g.strokeStyle = lg; g.beginPath(); g.moveTo(4, s / 2); g.lineTo(s - 4, s / 2); g.stroke();
  const lg2 = g.createLinearGradient(s / 2, 0, s / 2, s);
  lg2.addColorStop(0, 'rgba(255,255,255,0)'); lg2.addColorStop(0.5, 'rgba(255,255,255,1)'); lg2.addColorStop(1, 'rgba(255,255,255,0)');
  g.strokeStyle = lg2; g.beginPath(); g.moveTo(s / 2, 4); g.lineTo(s / 2, s - 4); g.stroke();
}

function buildNebula() {
  // Se pinta pequeña (1/4) y se escala: sale difuminada gratis y cuesta un solo drawImage por fotograma.
  const scale = 0.25;
  const w = Math.max(64, Math.ceil(W * scale * 1.25)), hgt = Math.max(64, Math.ceil(H * scale * 1.25));
  nebula = document.createElement('canvas'); nebula.width = w; nebula.height = hgt;
  const g = nebula.getContext('2d');
  const [, mid, n1, n2, accent] = colors;
  const blob = (x, y, r, hex, a) => {
    const [cr, cg, cb] = hexToRgb(hex);
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(${cr},${cg},${cb},${a})`);
    grad.addColorStop(0.45, `rgba(${cr},${cg},${cb},${a * 0.42})`);
    grad.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  };
  const m = Math.max(w, hgt);
  const k = highContrast ? 0.35 : 1;
  g.globalCompositeOperation = 'lighter';
  blob(w * 0.18, hgt * 0.2, m * 0.5, mid, 0.55 * k);
  blob(w * 0.85, hgt * 0.85, m * 0.55, mid, 0.5 * k);
  blob(w * 0.78, hgt * 0.22, m * 0.42, n1, 0.34 * k);
  blob(w * 0.62, hgt * 0.1, m * 0.22, n2, 0.16 * k);
  blob(w * 0.14, hgt * 0.82, m * 0.4, n2, 0.2 * k);
  blob(w * 0.3, hgt * 0.62, m * 0.3, n1, 0.2 * k);
  blob(w * 0.5, hgt * 0.45, m * 0.22, accent, 0.05 * k);
  // polvo: motas grandes muy tenues para dar textura
  for (let i = 0; i < 26; i++) blob(rnd(0, w), rnd(0, hgt), rnd(m * 0.03, m * 0.1), i % 2 ? n1 : n2, rnd(0.02, 0.06) * k);
}

function buildStars() {
  stars = [];
  const area = W * H;
  const tint = [colors[3], colors[4], '#ffffff', '#ffffff', '#ffffff', colors[2]];
  LAYERS.forEach((L, li) => {
    const n = Math.min(li === 0 ? 260 : li === 1 ? 140 : 46, Math.round(area * L.density));
    for (let i = 0; i < n; i++) {
      const t = tint[Math.floor(Math.random() * tint.length)];
      const [r, g, b] = hexToRgb(t);
      // mezclamos con blanco para que el tinte sea sutil
      const mixc = (v) => Math.round(v + (255 - v) * 0.62);
      stars.push({
        l: li, x: Math.random() * W, y: Math.random() * H,
        s: rnd(L.size[0], L.size[1]),
        a: rnd(L.alpha[0], L.alpha[1]),
        tw: rnd(0.6, 2.2), ph: Math.random() * Math.PI * 2, twAmt: li === 0 ? rnd(0.1, 0.35) : rnd(0.2, 0.55),
        c: `rgb(${mixc(r)},${mixc(g)},${mixc(b)})`,
      });
    }
  });
}

function resize() {
  if (!canvas) return;
  dpr = Math.min(window.devicePixelRatio || 1, 1.5);   // más no se nota y cuesta
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  buildNebula(); buildStars();
  draw(0);
}

function spawnShooting() {
  const fromLeft = Math.random() < 0.5;
  const ang = (fromLeft ? rnd(0.2, 0.55) : Math.PI - rnd(0.2, 0.55));
  const sp = rnd(520, 820);
  shooting.push({ x: fromLeft ? rnd(-40, W * 0.5) : rnd(W * 0.5, W + 40), y: rnd(-20, H * 0.35), vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: 0, max: rnd(0.55, 0.9), len: rnd(90, 160) });
}

function draw(dt) {
  const g = ctx;
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  g.fillStyle = colors[0];
  g.fillRect(0, 0, W, H);
  // nebulosas (deriva lenta + parallax mínimo)
  if (nebula) {
    const ox = -W * 0.125 + mx * -8 + Math.sin(time * 0.03) * W * 0.02;
    const oy = -H * 0.125 + my * -8 + Math.cos(time * 0.024) * H * 0.02;
    g.globalAlpha = (0.9 + 0.1 * Math.sin(time * 0.2)) * (0.55 + 0.45 * intensity);
    g.imageSmoothingEnabled = true;
    g.drawImage(nebula, ox, oy, W * 1.25, H * 1.25);
  }
  // estrellas
  const cx = W / 2, cy = H / 2;
  const wv = warp;
  for (let i = 0; i < stars.length; i++) {
    const s = stars[i]; const L = LAYERS[s.l];
    if (dt) {
      // deriva: hacia la izquierda y un pelín hacia abajo, como si la nave avanzara despacio
      s.x -= L.speed * dt * (1 + wv * 30);
      s.y += L.speed * 0.25 * dt;
      if (wv > 0.01) { // en el hiperespacio salen disparadas desde el centro
        const dx = s.x - cx, dy = s.y - cy;
        s.x += dx * wv * dt * 2.6 * (s.l + 1); s.y += dy * wv * dt * 2.6 * (s.l + 1);
      }
      if (wv > 0.01 && (s.x < -4 || s.x > W + 4 || s.y < -4 || s.y > H + 4)) { s.x = Math.random() * W; s.y = Math.random() * H; }   // en el salto reaparecen repartidas (si no, quedan en fila en el borde)
      else if (s.x < -4) { s.x = W + 4; s.y = Math.random() * H; }
      else if (s.x > W + 4) { s.x = -4; s.y = Math.random() * H; }
      if (s.y > H + 4) { s.y = -4; s.x = Math.random() * W; }
      else if (s.y < -4) { s.y = H + 4; s.x = Math.random() * W; }
    }
    const tw = 1 - s.twAmt * (0.5 + 0.5 * Math.sin(time * s.tw + s.ph));
    const x = s.x + mx * -L.par, y = s.y + my * -L.par;
    const a = s.a * tw * (0.45 + 0.55 * intensity);
    if (wv > 0.02) {
      const dx = x - cx, dy = y - cy; const k = wv * 0.22 * (s.l + 1);
      g.globalAlpha = Math.min(1, a + wv * 0.3); g.strokeStyle = s.c; g.lineWidth = s.s;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx * k, y + dy * k); g.stroke();
    } else if (s.l === 2) {
      const d = s.s * 7 * (0.8 + 0.2 * tw);
      g.globalAlpha = a;
      g.drawImage(glow, x - d / 2, y - d / 2, d, d);
    } else {
      g.globalAlpha = a; g.fillStyle = s.c;
      g.fillRect(x, y, s.s, s.s);
    }
  }
  // estrellas fugaces
  for (let i = shooting.length - 1; i >= 0; i--) {
    const sh = shooting[i];
    sh.life += dt; sh.x += sh.vx * dt; sh.y += sh.vy * dt;
    const p = sh.life / sh.max;
    if (p >= 1) { shooting.splice(i, 1); continue; }
    const a = Math.sin(p * Math.PI) * 0.9 * intensity;
    const nx = sh.vx / Math.hypot(sh.vx, sh.vy), ny = sh.vy / Math.hypot(sh.vx, sh.vy);
    const grad = g.createLinearGradient(sh.x, sh.y, sh.x - nx * sh.len, sh.y - ny * sh.len);
    grad.addColorStop(0, `rgba(255,255,255,${a})`); grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.globalAlpha = 1; g.strokeStyle = grad; g.lineWidth = 2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(sh.x, sh.y); g.lineTo(sh.x - nx * sh.len, sh.y - ny * sh.len); g.stroke();
    g.globalAlpha = a; g.drawImage(glow, sh.x - 9, sh.y - 9, 18, 18);
  }
  g.globalAlpha = 1;
}

function frame(now) {
  if (!running) return;
  raf = requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastT) / 1000 || 0);
  lastT = now;
  // suavizados
  mx += (tx - mx) * Math.min(1, dt * 3); my += (ty - my) * Math.min(1, dt * 3);
  warp += (warpTarget - warp) * Math.min(1, dt * (warpTarget > warp ? 7 : 3.2));
  intensity += (intensityTarget - intensity) * Math.min(1, dt * 3);
  // a ritmo tranquilo basta con 30 fps; a 60 solo cuando hay movimiento visible (ratón o salto)
  const lively = warp > 0.01 || Math.abs(tx - mx) > 0.004 || Math.abs(ty - my) > 0.004 || shooting.length > 0;
  frameSkip = !frameSkip;
  if (!lively && frameSkip) { pendingDt += dt; return; }
  const step = dt + pendingDt; pendingDt = 0;
  time += step;
  nextShoot -= step;
  if (nextShoot <= 0 && warp < 0.05) { spawnShooting(); nextShoot = rnd(5, 13); }
  draw(step);
}
let pendingDt = 0;

function play() {
  if (running || !canvas || reduced || held || document.hidden) return;
  running = true; lastT = performance.now();
  raf = requestAnimationFrame(frame);
}
let held = false;
function pause() { running = false; cancelAnimationFrame(raf); }

function onMove(e) {
  tx = (e.clientX / W) * 2 - 1; ty = (e.clientY / H) * 2 - 1;
}
function onVisibility() { if (document.hidden) pause(); else play(); }
function onSettings(e) {
  const d = e.detail ?? {};
  const wasReduced = reduced, wasHc = highContrast;
  reduced = !!d.reduceMotionEffective; highContrast = !!d.highContrast;
  if (!canvas) return;
  if (wasHc !== highContrast) { buildNebula(); }
  if (reduced) { pause(); mx = my = tx = ty = 0; warp = warpTarget = 0; shooting = []; draw(0); }
  else if (wasReduced !== reduced || !running) { play(); if (!running) draw(0); }
}
let resizeTimer = 0;
function onResize() { clearTimeout(resizeTimer); resizeTimer = setTimeout(resize, 120); }
function onTheme(e) { if (e.detail?.colors) starfield.setColors(e.detail.colors); }

export const starfield = {
  /** Arranca el fondo sobre un <canvas>. Idempotente. */
  start(canvasEl) {
    if (canvas) return this;
    canvas = canvasEl; ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
    reduced = document.documentElement.classList.contains('reduce-motion');
    highContrast = document.documentElement.classList.contains('high-contrast');
    buildGlow(); resize();
    window.addEventListener('resize', onResize);
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('tg:settings', onSettings);
    window.addEventListener('tg:theme', onTheme);
    play();
    return this;
  },
  /** Parado mientras una pantalla lo tapa entero (el mapa de juegos): dibujar lo que no se ve cuesta igual. `hold(false)`, y sigue. */
  hold(on) { held = Boolean(on); if (held) pause(); else play(); },
  stop() {
    pause();
    window.removeEventListener('resize', onResize);
    window.removeEventListener('pointermove', onMove);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('tg:settings', onSettings);
    window.removeEventListener('tg:theme', onTheme);
    canvas = ctx = null;
  },
  /** Colores del tema: [fondo profundo, fondo medio, nebulosa 1, nebulosa 2, acento]. */
  setColors(c) {
    if (!Array.isArray(c) || c.length < 5) return;
    colors = c.slice(0, 5);
    if (!canvas) return;
    buildNebula(); buildStars();
    if (!running) draw(0);
  },
  /** Estira las estrellas (0..1). Con `ms`, vuelve solo a 0 pasado ese tiempo. */
  warp(v = 1, ms = 0) {
    if (reduced) return;
    warpTarget = Math.max(0, Math.min(1, v));
    if (ms > 0) setTimeout(() => { warpTarget = 0; }, ms);
  },
  /** 0..1: atenúa estrellas y nebulosas (1 = normal). */
  setIntensity(v) { intensityTarget = Math.max(0, Math.min(1, v)); if (!running && canvas) { intensity = intensityTarget; draw(0); } },
  get running() { return running; },
};

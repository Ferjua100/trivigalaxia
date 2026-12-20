// TriviGalaxia — partículas en canvas (una sola capa a pantalla completa, por encima de todo,
// que no intercepta clics). El bucle solo corre mientras hay partículas vivas.
// Con «reducir movimiento» los efectos decorativos no hacen nada y los que llevan
// información (monedas voladoras) resuelven al instante.
//
//   import { particles } from '/js/fx/particles.js';
//   particles.confetti();                                  // lluvia desde arriba
//   particles.confetti({ x, y, count: 60, spread: 70 });   // cañón desde un punto
//   particles.starBurst(el);                               // explosión de estrellas en un elemento/punto
//   particles.sparks({ x, y }, { color: '#7CF5C4' });      // chispas pequeñas
//   particles.coinRain({ count: 40 });
//   await particles.flyCoins(desdeEl, contadorEl, { count: 12, kind: 'coin', onArrive: (i) => ... });
//   particles.fireworks({ bursts: 5 });
//   particles.ring(el, { color });                         // onda expansiva
//   particles.clear();
// Todos los puntos aceptan un Element (se usa su centro) o { x, y } en coordenadas de ventana.

import { centerOf, reducedMotion } from '../core/dom.js';

const MAX = 700;
const TAU = Math.PI * 2;
let canvas = null, ctx = null, W = 0, H = 0, dpr = 1;
let parts = [];
let raf = 0, lastT = 0;
const sprites = {};
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

function cssVar(name, fallback) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}
function palette() {
  return [cssVar('--accent', '#FFD166'), cssVar('--neb-2', '#22D3EE'), '#FF5C8A', '#7CF5C4', '#FFFFFF', '#B58CFF', '#FF9F1C'];
}

/* ---------- sprites pre-renderizados ---------- */
function mk(size, drawFn) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  drawFn(c.getContext('2d'), size); return c;
}
function starPath(g, cx, cy, R, r, n = 5) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const rad = i % 2 ? r : R; const a = -Math.PI / 2 + (i * Math.PI) / n;
    g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
  }
  g.closePath();
}
function buildSprites() {
  sprites.coin = mk(64, (g, s) => {
    const c = s / 2;
    g.fillStyle = '#B86A00'; g.beginPath(); g.arc(c, c + 2, 28, 0, TAU); g.fill();            // canto
    const grad = g.createLinearGradient(0, 4, 0, 58);
    grad.addColorStop(0, '#FFF3B0'); grad.addColorStop(0.45, '#FFC93C'); grad.addColorStop(1, '#F29A00');
    g.fillStyle = grad; g.beginPath(); g.arc(c, c, 28, 0, TAU); g.fill();
    g.strokeStyle = '#E08A00'; g.lineWidth = 3; g.beginPath(); g.arc(c, c, 20, 0, TAU); g.stroke();
    g.fillStyle = '#FFE89A'; starPath(g, c, c + 1, 12, 5.4); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 3; g.lineCap = 'round';
    g.beginPath(); g.arc(c, c, 24, Math.PI * 1.12, Math.PI * 1.5); g.stroke();
  });
  sprites.gem = mk(64, (g, s) => {
    const c = s / 2;
    const pts = [[c, 6], [54, 24], [c, 58], [10, 24]];
    const grad = g.createLinearGradient(8, 6, 56, 58);
    grad.addColorStop(0, '#C5F6FF'); grad.addColorStop(0.5, '#5CE1FF'); grad.addColorStop(1, '#1C8FE0');
    g.fillStyle = grad; g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.moveTo(c, 6); g.lineTo(42, 24); g.lineTo(22, 24); g.closePath(); g.fill();
    g.fillStyle = 'rgba(12,90,180,.35)'; g.beginPath(); g.moveTo(22, 24); g.lineTo(42, 24); g.lineTo(c, 58); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; g.lineJoin = 'round';
    g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.stroke();
  });
  sprites.xp = mk(64, (g, s) => {
    const c = s / 2;
    const grad = g.createRadialGradient(c, c, 2, c, c, 30);
    grad.addColorStop(0, '#FFFFFF'); grad.addColorStop(0.3, '#DCC8FF'); grad.addColorStop(0.6, 'rgba(181,140,255,.8)'); grad.addColorStop(1, 'rgba(111,63,224,0)');
    g.fillStyle = grad; g.beginPath(); g.arc(c, c, 30, 0, TAU); g.fill();
    g.fillStyle = '#fff'; starPath(g, c, c, 11, 4.6, 4); g.fill();
  });
  sprites.star = mk(64, (g, s) => {
    const c = s / 2;
    g.lineJoin = 'round';
    g.fillStyle = '#E39A00'; starPath(g, c, c + 3, 27, 12.5); g.fill();
    g.strokeStyle = '#E39A00'; g.lineWidth = 6; g.stroke();
    const grad = g.createLinearGradient(0, 4, 0, 58);
    grad.addColorStop(0, '#FFF6B8'); grad.addColorStop(0.5, '#FFD23F'); grad.addColorStop(1, '#FFB000');
    g.fillStyle = grad; starPath(g, c, c, 27, 12.5); g.fill();
    g.strokeStyle = grad; g.lineWidth = 5; g.stroke();
    g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(c - 7, c - 9, 5, 3, -0.6, 0, TAU); g.fill();
  });
  sprites.heart = mk(64, (g) => {
    g.fillStyle = '#FF5B77';
    g.beginPath(); g.moveTo(32, 54); g.bezierCurveTo(4, 34, 8, 10, 22, 10); g.bezierCurveTo(28, 10, 32, 15, 32, 19);
    g.bezierCurveTo(32, 15, 36, 10, 42, 10); g.bezierCurveTo(56, 10, 60, 34, 32, 54); g.fill();
    g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(21, 20, 5, 3.4, -0.7, 0, TAU); g.fill();
  });
}

function ensure() {
  if (canvas) return true;
  canvas = document.getElementById('fx-canvas');
  if (!canvas) {
    canvas = document.createElement('canvas'); canvas.id = 'fx-canvas'; canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
  }
  ctx = canvas.getContext('2d');
  buildSprites();
  resize();
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && parts.length && !raf) { lastT = performance.now(); raf = requestAnimationFrame(frame); } });
  return true;
}
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
}

function add(p) {
  if (parts.length >= MAX) parts.shift();
  p.life = 0; p.delay = p.delay ?? 0;
  parts.push(p);
  if (!raf && !document.hidden) { lastT = performance.now(); raf = requestAnimationFrame(frame); }
}

function frame(now) {
  raf = 0;
  const dt = Math.min(0.04, (now - lastT) / 1000 || 0.016);
  lastT = now;
  const g = ctx;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    if (p.delay > 0) { p.delay -= dt; continue; }
    p.life += dt;
    const t = p.life / p.max;
    if (t >= 1 || p.dead) { p.onEnd?.(p); parts.splice(i, 1); continue; }
    if (p.update) p.update(p, dt, t);
    else {
      p.vy += (p.g ?? 0) * dt;
      const drag = p.drag ?? 0; if (drag) { const k = Math.max(0, 1 - drag * dt); p.vx *= k; p.vy *= k; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot = (p.rot ?? 0) + (p.vr ?? 0) * dt;
    }
    // desvanecer al final de la vida
    const fadeFrom = p.fade ?? 0.7;
    let a = (p.alpha ?? 1) * (t > fadeFrom ? 1 - (t - fadeFrom) / (1 - fadeFrom) : 1);
    if (p.fadeIn && t < p.fadeIn) a *= t / p.fadeIn;
    if (a <= 0.005) continue;
    g.globalAlpha = a;
    switch (p.type) {
      case 'rect': {
        const flip = Math.cos(p.life * p.flutter + p.ph);
        g.setTransform(dpr, 0, 0, dpr, p.x * dpr, p.y * dpr);
        g.rotate(p.rot); g.scale(1, flip);
        g.fillStyle = flip > 0 ? p.color : p.color2 ?? p.color;
        g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        break;
      }
      case 'dot': {
        const sz = p.size * (p.shrink ? 1 - t * p.shrink : 1);
        g.fillStyle = p.color; g.beginPath(); g.arc(p.x, p.y, Math.max(0.2, sz), 0, TAU); g.fill();
        break;
      }
      case 'streak': {
        const sp = Math.hypot(p.vx, p.vy) || 1; const len = Math.min(p.len ?? 14, sp * 0.05);
        g.strokeStyle = p.color; g.lineWidth = p.size * (1 - t * 0.6); g.lineCap = 'round';
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - (p.vx / sp) * len, p.y - (p.vy / sp) * len); g.stroke();
        break;
      }
      case 'ring': {
        const r = p.r0 + (p.r1 - p.r0) * (1 - Math.pow(1 - t, 3));
        g.strokeStyle = p.color; g.lineWidth = Math.max(0.5, p.size * (1 - t));
        g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.stroke();
        break;
      }
      case 'sprite': {
        const img = sprites[p.sprite];
        const sc = (p.scale ?? 1) * (p.pop ? Math.min(1, t / p.pop) : 1);
        const sz = p.size * sc;
        const flipX = p.spin ? Math.cos(p.life * p.spin + (p.ph ?? 0)) : 1;
        g.setTransform(dpr, 0, 0, dpr, p.x * dpr, p.y * dpr);
        if (p.rot) g.rotate(p.rot);
        g.scale(Math.abs(flipX) < 0.12 ? 0.12 : flipX, 1);
        g.drawImage(img, -sz / 2, -sz / 2, sz, sz);
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        break;
      }
      case 'line': { // rayas del hiperespacio
        g.strokeStyle = p.color; g.lineWidth = p.size; g.lineCap = 'round';
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x2, p.y2); g.stroke();
        break;
      }
    }
  }
  g.globalAlpha = 1;
  if (parts.length && !document.hidden) raf = requestAnimationFrame(frame);
  else if (!parts.length) g.clearRect(0, 0, W, H);
}

const off = () => reducedMotion();

export const particles = {
  /**
   * Confeti. Sin x/y cae desde arriba a todo lo ancho; con x/y sale disparado desde ese punto.
   * opts: { x, y (o `at`: elemento), count=90, spread=75 (grados), angle=-90, power=1, colors }
   */
  confetti(opts = {}) {
    if (off() || !ensure()) return;
    const colors = opts.colors ?? palette();
    const count = opts.count ?? 90;
    const at = opts.at ? centerOf(opts.at) : (opts.x !== undefined ? { x: opts.x, y: opts.y } : null);
    for (let i = 0; i < count; i++) {
      const c = pick(colors);
      const base = { type: 'rect', w: rnd(6, 11), h: rnd(9, 16), color: c, color2: shade(c), rot: rnd(0, TAU), vr: rnd(-7, 7), flutter: rnd(6, 13), ph: rnd(0, TAU), fade: 0.8 };
      if (at) {
        const ang = ((opts.angle ?? -90) + rnd(-(opts.spread ?? 75), opts.spread ?? 75) / 2) * Math.PI / 180;
        const sp = rnd(380, 980) * (opts.power ?? 1);
        add({ ...base, x: at.x, y: at.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, g: 1100, drag: 1.6, max: rnd(1.6, 2.8) });
      } else {
        add({ ...base, x: rnd(0, W), y: rnd(-H * 0.35, -10), vx: rnd(-60, 60), vy: rnd(120, 320), g: 260, drag: 0.5, max: rnd(2.4, 4.2), delay: rnd(0, 0.5) });
      }
    }
  },

  /** Explosión de estrellitas + onda + chispas en un punto. opts: { count=14, power=1, color } */
  starBurst(at, opts = {}) {
    if (off() || !ensure()) return;
    const { x, y } = centerOf(at);
    const n = opts.count ?? 14; const pw = opts.power ?? 1;
    add({ type: 'ring', x, y, r0: 6, r1: 90 * pw, size: 6, color: opts.color ?? cssVar('--accent', '#FFD166'), max: 0.5, fade: 0.3 });
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd(-0.25, 0.25); const sp = rnd(220, 520) * pw;
      add({ type: 'sprite', sprite: 'star', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, g: 700, drag: 2.2, size: rnd(14, 28), rot: rnd(0, TAU), vr: rnd(-6, 6), max: rnd(0.7, 1.15), pop: 0.12, fade: 0.6 });
    }
    for (let i = 0; i < n; i++) {
      const a = rnd(0, TAU); const sp = rnd(150, 620) * pw;
      add({ type: 'streak', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 300, drag: 3, size: rnd(1.5, 3), len: 18, color: '#FFFFFF', max: rnd(0.35, 0.7), fade: 0.3 });
    }
  },

  /** Chispas pequeñas (acierto, clic especial). opts: { count=12, color, power=1 } */
  sparks(at, opts = {}) {
    if (off() || !ensure()) return;
    const { x, y } = centerOf(at);
    const color = opts.color ?? cssVar('--accent', '#FFD166'); const pw = opts.power ?? 1;
    const n = opts.count ?? 12;
    for (let i = 0; i < n; i++) {
      const a = rnd(0, TAU); const sp = rnd(120, 420) * pw;
      add({ type: i % 3 ? 'streak' : 'dot', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 500, drag: 3.2, size: rnd(1.6, 3.4), shrink: 0.8, len: 12, color: i % 4 === 0 ? '#FFFFFF' : color, max: rnd(0.3, 0.6), fade: 0.4 });
    }
  },

  /** Onda expansiva. opts: { color, radius=120, width=8, duration=0.55 } */
  ring(at, opts = {}) {
    if (off() || !ensure()) return;
    const { x, y } = centerOf(at);
    add({ type: 'ring', x, y, r0: opts.from ?? 8, r1: opts.radius ?? 120, size: opts.width ?? 8, color: opts.color ?? '#FFFFFF', max: opts.duration ?? 0.55, fade: 0.2 });
  },

  /** Lluvia de monedas (o 'gem', 'star', 'heart', 'xp') desde arriba. opts: { count=36, kind='coin', duration=1.6 } */
  coinRain(opts = {}) {
    if (off() || !ensure()) return;
    const n = opts.count ?? 36; const kind = opts.kind ?? 'coin';
    for (let i = 0; i < n; i++) {
      add({ type: 'sprite', sprite: kind, x: rnd(W * 0.05, W * 0.95), y: rnd(-80, -20), vx: rnd(-40, 40), vy: rnd(200, 420), g: 900, size: rnd(22, 38), spin: kind === 'coin' ? rnd(7, 13) : 0, ph: rnd(0, TAU), rot: kind === 'coin' ? 0 : rnd(-0.4, 0.4), vr: kind === 'coin' ? 0 : rnd(-2, 2), max: rnd(1.5, 2.3), delay: rnd(0, (opts.duration ?? 1.6) * 0.6), fade: 0.85 });
    }
  },

  /**
   * «Monedas voladoras»: salen de `from` con un pequeño estallido y vuelan en curva hasta `to`
   * (normalmente el contador de la barra superior). Resuelve cuando llega la última.
   * opts: { count=10, kind='coin'|'gem'|'xp'|'star'|'heart', size=30, duration=0.75, stagger=0.045,
   *         onArrive(i, total), scatter=70 }
   * Con «reducir movimiento» llama a onArrive para todas y resuelve al momento.
   */
  flyCoins(from, to, opts = {}) {
    const count = Math.max(1, Math.min(40, opts.count ?? 10));
    if (off() || !ensure()) {
      for (let i = 0; i < count; i++) opts.onArrive?.(i, count);
      return Promise.resolve();
    }
    const a = centerOf(from);
    const kind = opts.kind ?? 'coin';
    const dur = opts.duration ?? 0.75; const stagger = opts.stagger ?? 0.045; const scatter = opts.scatter ?? 70;
    return new Promise((resolve) => {
      let arrived = 0;
      for (let i = 0; i < count; i++) {
        const ang = rnd(0, TAU); const dist = rnd(scatter * 0.35, scatter);
        const sx = a.x + Math.cos(ang) * dist, sy = a.y + Math.sin(ang) * dist * 0.8 - 12;
        const burst = 0.3;          // fracción de la vida dedicada al estallido inicial
        const bend = rnd(-0.35, 0.35);
        add({
          type: 'sprite', sprite: kind, x: a.x, y: a.y, size: opts.size ?? 30, spin: kind === 'coin' ? rnd(9, 14) : 0, ph: rnd(0, TAU),
          max: dur + burst * dur, delay: i * stagger, fade: 0.97, pop: 0.08,
          update(p, dt, t) {
            if (t < burst) {
              const k = 1 - Math.pow(1 - t / burst, 3);
              p.x = a.x + (sx - a.x) * k; p.y = a.y + (sy - a.y) * k; p.scale = 0.6 + 0.5 * k;
            } else {
              const b = centerOf(to);                       // el destino puede moverse (scroll, animación)
              const k0 = (t - burst) / (1 - burst);
              const k = k0 * k0 * (3 - 2 * k0) * k0;        // arranque lento, llegada rápida (anticipación)
              const mxp = (sx + b.x) / 2 + (b.y - sy) * bend, myp = (sy + b.y) / 2 - (b.x - sx) * bend;
              const u = 1 - k;
              p.x = u * u * sx + 2 * u * k * mxp + k * k * b.x;
              p.y = u * u * sy + 2 * u * k * myp + k * k * b.y;
              p.scale = 1.1 - 0.45 * k;
            }
          },
          onEnd() {
            const b = centerOf(to);
            for (let j = 0; j < 4; j++) { const an = rnd(0, TAU); add({ type: 'dot', x: b.x, y: b.y, vx: Math.cos(an) * rnd(60, 180), vy: Math.sin(an) * rnd(60, 180), drag: 4, size: rnd(1.5, 3), shrink: 0.9, color: kind === 'gem' ? '#C5F6FF' : kind === 'xp' ? '#DCC8FF' : '#FFE89A', max: 0.35, fade: 0.3 }); }
            opts.onArrive?.(i, count);
            if (++arrived === count) resolve();
          },
        });
      }
    });
  },

  /** Fuegos artificiales en la mitad superior. opts: { bursts=4, interval=0.32, onBurst(i, x, y) } */
  fireworks(opts = {}) {
    if (off() || !ensure()) return;
    const n = opts.bursts ?? 4; const cols = palette();
    for (let b = 0; b < n; b++) {
      const delay = b * (opts.interval ?? 0.32) + rnd(0, 0.08);
      const x = rnd(W * 0.15, W * 0.85), y = rnd(H * 0.12, H * 0.5);
      const color = cols[b % cols.length];
      setTimeout(() => {
        if (document.hidden) return;
        opts.onBurst?.(b, x, y);
        add({ type: 'ring', x, y, r0: 4, r1: rnd(70, 120), size: 5, color: '#FFFFFF', max: 0.5, fade: 0.2 });
        const cnt = 44;
        for (let i = 0; i < cnt; i++) {
          const a = (i / cnt) * TAU + rnd(-0.05, 0.05); const sp = rnd(240, 520) * (i % 2 ? 1 : 0.62);
          add({ type: 'streak', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 260, drag: 2.1, size: rnd(2, 3.6), len: 22, color: i % 5 === 0 ? '#FFFFFF' : color, max: rnd(0.8, 1.3), fade: 0.5 });
        }
        for (let i = 0; i < 6; i++) { const a = rnd(0, TAU); const sp = rnd(100, 300); add({ type: 'sprite', sprite: 'star', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 400, drag: 2, size: rnd(12, 22), rot: rnd(0, TAU), vr: rnd(-5, 5), max: rnd(0.8, 1.2), fade: 0.5, pop: 0.1 }); }
      }, delay * 1000);
    }
  },

  /** Rayas radiales (las usa el salto al hiperespacio). */
  warpLines({ duration = 0.6, count = 70 } = {}) {
    if (off() || !ensure()) return;
    const cx = W / 2, cy = H / 2; const R = Math.hypot(W, H) / 2;
    for (let i = 0; i < count; i++) {
      const a = rnd(0, TAU); const r0 = rnd(0.04, 0.5) * R; const speed = rnd(1.4, 3.2);
      const cos = Math.cos(a), sin = Math.sin(a);
      add({
        type: 'line', color: i % 4 === 0 ? cssVar('--neb-2-hi', '#7BE7F7') : '#FFFFFF', size: rnd(1, 2.6), alpha: rnd(0.5, 1),
        x: 0, y: 0, x2: 0, y2: 0, max: duration, delay: rnd(0, duration * 0.35), fade: 0.75, fadeIn: 0.15,
        update(p, dt, t) {
          const e = t * t * t;                                  // acelera
          const head = r0 + e * R * speed; const tail = r0 + Math.max(0, e - 0.12 - t * 0.2) * R * speed;
          p.x = cx + cos * tail; p.y = cy + sin * tail; p.x2 = cx + cos * head; p.y2 = cy + sin * head;
        },
      });
    }
  },

  /** Borra todas las partículas. */
  clear() { parts = []; if (ctx) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); } },
  /** Nº de partículas vivas (para depurar rendimiento). */
  get count() { return parts.length; },
  /** Sprites disponibles para flyCoins/coinRain. */
  kinds: ['coin', 'gem', 'xp', 'star', 'heart'],
};

function shade(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const f = (v) => Math.round(v * 0.72).toString(16).padStart(2, '0');
  return `#${f((n >> 16) & 255)}${f((n >> 8) & 255)}${f(n & 255)}`;
}

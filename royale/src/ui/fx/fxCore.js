// Núcleo de los efectos cosméticos (efectos de victoria, celebraciones, vistas previas).
// Un efecto es un lienzo <canvas> encima de un elemento «host» que dura como mucho FX_MAX_MS, se puede saltar con un toque,
// se pausa fuera de pantalla y, con «reducir animaciones», se queda en una versión corta (aparece un sprite y se desvanece).
// No toca el DOM al importarse (los tests de Node importan pantallas que importan este módulo).

export const FX_MAX_MS = 4000;
const FX_DIR = 'assets/cosmetics/fx/';
// Sprites procedurales de la biblioteca (no tienen imagen).
const PROCEDURAL = new Set(['fx_firefly', 'fx_smoke', 'fx_steam']);
const fxPaths = {};

/** Registra las rutas de la biblioteca de partículas (content.fxLibrary). */
export function registerFxLibrary(content) {
  for (const f of content?.fxLibrary || []) if (f?.id && f.path) fxPaths[f.id] = f.path;
}
/** Ruta del sprite de una partícula de la biblioteca (null si es procedural). */
export function fxSrc(id) {
  if (!id || PROCEDURAL.has(id)) return null;
  return fxPaths[id] || `${FX_DIR}${id}.webp`;
}

// ---------------------------------------------------------------- Imágenes (caché compartida, nunca rompe)
const imgCache = new Map();
export function loadImg(src) {
  if (!src || typeof Image === 'undefined') return null;
  let e = imgCache.get(src);
  if (!e) {
    e = { img: new Image(), ok: false, fail: false };
    e.img.decoding = 'async';
    e.img.onload = () => { e.ok = true; };
    e.img.onerror = () => { e.fail = true; };
    e.img.src = src;
    imgCache.set(src, e);
  }
  return e;
}
export const readyImg = (src) => { const e = loadImg(src); return e && e.ok && e.img.naturalWidth ? e.img : null; };
/** Precarga una lista de rutas; resuelve cuando todas han cargado o fallado (o a los `ms`). */
export function preload(srcs = [], ms = 700) {
  const list = srcs.filter(Boolean).map(loadImg).filter(Boolean);
  if (!list.length) return Promise.resolve();
  return new Promise((res) => {
    const t0 = Date.now();
    const check = () => { if (list.every((e) => e.ok || e.fail) || Date.now() - t0 > ms) res(); else setTimeout(check, 40); };
    check();
  });
}

// Variantes teñidas / con giro de tono, creadas una vez por (imagen, tinte, tono).
const variantCache = new Map();
export function variant(src, tint = null, hue = 0) {
  const img = readyImg(src);
  if (!img) return null;
  if (!tint && !hue) return img;
  const key = `${src}|${tint || ''}|${hue || 0}`;
  let c = variantCache.get(key);
  if (c !== undefined) return c || img;
  try {
    c = document.createElement('canvas');
    const w = Math.min(256, img.naturalWidth); const hh = Math.round(w * (img.naturalHeight / img.naturalWidth));
    c.width = w; c.height = hh;
    const g = c.getContext('2d');
    if (hue) g.filter = `hue-rotate(${hue}deg) saturate(1.2)`;
    g.drawImage(img, 0, 0, w, hh);
    g.filter = 'none';
    if (tint) { g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.55; g.fillStyle = tint; g.fillRect(0, 0, w, hh); }
  } catch { c = null; }
  variantCache.set(key, c);
  return c || img;
}

// ---------------------------------------------------------------- Utilidades
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const ease = {
  outCubic: (k) => 1 - Math.pow(1 - k, 3),
  inCubic: (k) => k * k * k,
  inOut: (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2),
  outBack: (k) => { const c1 = 1.70158; const c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); },
  outBounce: (k) => {
    const n = 7.5625; const d = 2.75;
    if (k < 1 / d) return n * k * k;
    if (k < 2 / d) return n * (k -= 1.5 / d) * k + 0.75;
    if (k < 2.5 / d) return n * (k -= 2.25 / d) * k + 0.9375;
    return n * (k -= 2.625 / d) * k + 0.984375;
  },
};
/** Fase 0..1 de t entre a y b (ms). */
export const phase = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
export function makeRng(seed = (Date.now() & 0xffff) + 1) {
  let s = (seed >>> 0) % 2147483647 || 1;
  const next = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  next.range = (a, b) => a + (b - a) * next();
  next.pick = (arr) => arr[Math.floor(next() * arr.length) % arr.length];
  return next;
}
export function prefersReducedMotion(flag) {
  if (flag != null) return !!flag;
  try { return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

// ---------------------------------------------------------------- Formas de respaldo (si falta la imagen)
function starPath(g, r, n = 5, inner = 0.45) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) { const rr = i % 2 ? r * inner : r; const a = (i * Math.PI) / n - Math.PI / 2; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  g.closePath();
}
const FALLBACK = {
  fx_star: { shape: 'star', color: '#ffd54f' }, fx_sparkle: { shape: 'sparkle', color: '#ffffff' }, fx_spark: { shape: 'sparkle', color: '#fff59d' },
  fx_ember: { shape: 'circle', color: '#ff7043' }, fx_golden_flame: { shape: 'drop', color: '#ffca28' }, fx_coin: { shape: 'circle', color: '#ffc107' },
  fx_gem: { shape: 'diamond', color: '#e040fb' }, fx_crystal: { shape: 'diamond', color: '#4fc3f7' }, fx_petal: { shape: 'drop', color: '#f48fb1' },
  fx_bubble: { shape: 'ring', color: '#b3e5fc' }, fx_snowflake: { shape: 'sparkle', color: '#e1f5fe' }, fx_feather: { shape: 'drop', color: '#fff8e1' },
  fx_wisp: { shape: 'circle', color: '#80cbc4' }, fx_confetti: { shape: 'rect', color: '#ff4081' }, fx_card_back: { shape: 'card', color: '#3949ab' },
  fx_lightning: { shape: 'bolt', color: '#fff59d' }, fx_gear: { shape: 'ring', color: '#ffb300' },
  fx_firefly: { shape: 'glow', color: '#fff59d' }, fx_smoke: { shape: 'puff', color: '#cfd8dc' }, fx_steam: { shape: 'puff', color: '#ffffff' },
};
export function drawShape(g, shape, size, color) {
  const r = size / 2;
  g.fillStyle = color || '#ffffff';
  switch (shape) {
    case 'star': starPath(g, r); g.fill(); break;
    case 'sparkle': starPath(g, r, 4, 0.25); g.fill(); break;
    case 'diamond': g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.7, 0); g.lineTo(0, r); g.lineTo(-r * 0.7, 0); g.closePath(); g.fill(); break;
    case 'drop': g.beginPath(); g.moveTo(0, -r); g.quadraticCurveTo(r, 0, 0, r); g.quadraticCurveTo(-r, 0, 0, -r); g.fill(); break;
    case 'rect': g.fillRect(-r * 0.5, -r, r, r * 2); break;
    case 'card': g.fillRect(-r * 0.72, -r, r * 1.44, r * 2); g.strokeStyle = '#ffd54f'; g.lineWidth = Math.max(1, r * 0.12); g.strokeRect(-r * 0.6, -r * 0.88, r * 1.2, r * 1.76); break;
    case 'ring': g.strokeStyle = color; g.lineWidth = Math.max(1, r * 0.18); g.beginPath(); g.arc(0, 0, r * 0.85, 0, 7); g.stroke(); break;
    case 'bolt': g.beginPath(); g.moveTo(r * 0.2, -r); g.lineTo(-r * 0.45, r * 0.1); g.lineTo(0, r * 0.1); g.lineTo(-r * 0.2, r); g.lineTo(r * 0.45, -r * 0.1); g.lineTo(0, -r * 0.1); g.closePath(); g.fill(); break;
    case 'glow': case 'puff': {
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
      gr.addColorStop(0, color); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); break;
    }
    default: g.beginPath(); g.arc(0, 0, r * 0.8, 0, 7); g.fill();
  }
}

// ---------------------------------------------------------------- Sistema de partículas (coordenadas en px CSS del host)
export function createParticles(max = 700) {
  const list = [];
  const ps = {
    list,
    get count() { return list.length; },
    /**
     * p: { x, y, vx, vy, ax, ay (gravedad), drag, life (s), size (px), grow (multiplicador final), rot, vr, fx (id de sprite) | src,
     *      tint, hue, color, shape, alpha, fadeIn (s), fadeOut (fracción final), flipX/flipY (frecuencia de giro falso), sway {amp, freq},
     *      floorY + bounce (coef.), onBounce(p), onDeath(p), update(p, dt), additive, aspect }
     */
    add(p) {
      if (list.length >= max) return null;
      const q = { x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0, drag: 0, life: 1, t: 0, size: 24, grow: 1, rot: 0, vr: 0, alpha: 1, fadeIn: 0.08, fadeOut: 0.3, ...p };
      if (q.fx && !q.src) { q.src = fxSrc(q.fx); const fb = FALLBACK[q.fx]; if (fb) { q.shape ||= fb.shape; q.color ||= q.tint || fb.color; } }
      q.phase = q.phase ?? Math.random() * 6.28;
      list.push(q);
      return q;
    },
    update(dt) {
      // Las partículas que añade onDeath durante el recorrido se conservan (se actualizan desde el siguiente frame).
      const n = list.length;
      let w = 0;
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (i >= n) { list[w++] = p; continue; }
        p.t += dt;
        if (p.update) p.update(p, dt);
        if (p.drag) { const d = Math.max(0, 1 - p.drag * dt); p.vx *= d; p.vy *= d; }
        p.vx += p.ax * dt; p.vy += p.ay * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.rot += p.vr * dt;
        if (p.floorY != null && p.y > p.floorY && p.vy > 0) {
          if ((p.bounces || 0) < (p.maxBounces ?? 1)) { p.y = p.floorY; p.vy = -p.vy * (p.bounce ?? 0.35); p.vx *= 0.7; p.bounces = (p.bounces || 0) + 1; p.onBounce?.(p); }
        }
        if (p.t < p.life && !p.dead) list[w++] = p;
        else p.onDeath?.(p);
      }
      list.length = w;
    },
    draw(g, dpr = 1) {
      for (const p of list) drawParticle(g, p, dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    },
    clear() { list.length = 0; },
  };
  return ps;
}

function drawParticle(g, p, dpr) {
  if (p.custom) return;   // la dibuja el propio efecto
  const k = p.t / p.life;
  let a = p.alpha;
  if (p.fadeIn && p.t < p.fadeIn) a *= p.t / p.fadeIn;
  if (p.fadeOut && k > 1 - p.fadeOut) a *= Math.max(0, (1 - k) / p.fadeOut);
  if (a <= 0.01) return;
  const size = p.size * (p.grow === 1 ? 1 : lerp(1, p.grow, k));
  if (size <= 0.3) return;
  let sx = 1; let sy = 1;
  if (p.flipX) sx = Math.cos(p.t * p.flipX + p.phase);
  if (p.flipY) sy = Math.abs(Math.sin(p.t * p.flipY + p.phase)) * 0.85 + 0.15;
  if (p.scaleX) sx *= p.scaleX; if (p.scaleY) sy *= p.scaleY;
  const x = p.x + (p.sway ? Math.sin(p.t * p.sway.freq + p.phase) * p.sway.amp : 0);
  const c = Math.cos(p.rot); const s = Math.sin(p.rot);
  g.setTransform(dpr * c * sx, dpr * s * sx, -dpr * s * sy, dpr * c * sy, dpr * x, dpr * p.y);
  g.globalAlpha = Math.min(1, a);
  g.globalCompositeOperation = p.additive ? 'lighter' : 'source-over';
  const img = p.src ? variant(p.src, p.tint, p.hue) : null;
  if (img) {
    const asp = p.aspect || ((img.height || 1) / (img.width || 1));
    g.drawImage(img, -size / 2, (-size * asp) / 2, size, size * asp);
  } else {
    drawShape(g, p.shape || 'circle', size, p.color || p.tint || '#ffffff');
  }
}

// ---------------------------------------------------------------- Dibujo de imágenes sueltas
/** Dibuja una imagen centrada en (x, y) con altura h (o ancho w). Si no está lista, dibuja el respaldo (emoji). Devuelve true si dibujó la imagen. */
export function drawSprite(g, src, x, y, { w = null, h = null, rot = 0, alpha = 1, flipX = false, sx = 1, sy = 1, anchorY = 0.5, anchorX = 0.5, emoji = null, filter = null, additive = false, hue = 0, tint = null, skewX = 0 } = {}) {
  const base = readyImg(src);
  const img = base && (hue || tint) ? variant(src, tint, hue) : base;
  g.save();
  g.globalAlpha *= alpha;
  if (additive) g.globalCompositeOperation = 'lighter';
  g.translate(x, y); if (rot) g.rotate(rot); if (skewX) g.transform(1, 0, skewX, 1, 0, 0); g.scale((flipX ? -1 : 1) * sx, sy);
  let ok = false;
  if (img) {
    const iw = img.naturalWidth || img.width; const ih = img.naturalHeight || img.height;
    const asp = ih / iw;
    const ww = w ?? (h != null ? h / asp : iw); const hh = h ?? ww * asp;
    if (filter) g.filter = filter;
    g.drawImage(img, -ww * anchorX, -hh * anchorY, ww, hh);
    ok = true;
  } else if (emoji) {
    const hh = h ?? w ?? 64;
    g.font = `${Math.round(hh * 0.8)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000';
    g.fillText(emoji, 0, hh * (0.5 - anchorY));
  }
  g.restore();
  return ok;
}

/** Texto con contorno (números de trofeos, nombres en pancartas, notas ♪). */
export function drawText(g, str, x, y, { size = 24, color = '#fff', stroke = '#1b1f4b', weight = 900, alpha = 1, align = 'center', font = "'Lilita One', 'Nunito', sans-serif", maxWidth } = {}) {
  g.save();
  g.globalAlpha *= alpha;
  g.font = `${weight} ${Math.round(size)}px ${font}`; g.textAlign = align; g.textBaseline = 'middle';
  if (stroke) { g.lineJoin = 'round'; g.lineWidth = Math.max(2, size * 0.16); g.strokeStyle = stroke; g.strokeText(str, x, y, maxWidth); }
  g.fillStyle = color; g.fillText(str, x, y, maxWidth);
  g.restore();
}

// ---------------------------------------------------------------- Ejecutor
/**
 * runFx(host, spec) → { done: Promise<'done'|'skipped'|'stopped'>, skip(), stop(), canvas }
 * spec: {
 *   duration (ms, se recorta a FX_MAX_MS acelerando la coreografía), reduced (bool), sprites: [rutas a precargar],
 *   init(api), frame(api) (api.t = ms de coreografía, api.dt = s), icon: { src | fx, emoji } (versión reducida),
 *   className, skippable (true: un toque lo salta), mini (bool: menos partículas), anchors, play(sound), onEnd(reason)
 * }
 */
export function runFx(host, spec = {}) {
  const noop = { done: Promise.resolve('stopped'), skip() {}, stop() {}, canvas: null };
  if (!host || typeof document === 'undefined') return noop;
  const reduced = !!spec.reduced;
  // holdReduced (vistas previas): con «reducir movimiento» el dibujo fijo se queda a la vista hasta que se pare, en vez
  // de desvanecerse a los 1,5 s (no se mueve nada, así que no molesta).
  const hold = reduced && !!spec.holdReduced;
  const dur = Math.max(300, spec.duration || 3000);
  const cap = reduced ? 1500 : Math.min(FX_MAX_MS, dur);
  const speed = reduced ? 1 : dur / cap;    // >1 si la coreografía original dura más de 4 s
  const canvas = document.createElement('canvas');
  canvas.className = `fx-canvas ${spec.className || ''}`.trim();
  canvas.setAttribute('aria-hidden', 'true');
  const cs = getComputedStyle(host);
  if (cs.position === 'static') host.classList.add('fx-host-rel');
  host.append(canvas);
  const g = canvas.getContext('2d');
  let W = 1; let H = 1; let dpr = 1; let repaint = false;
  // Tamaño de MAQUETACIÓN del anfitrión (clientWidth/Height: sin transformaciones). getBoundingClientRect() incluye las
  // transformaciones CSS: al abrir una ventana con su animación de entrada `scale(.7)` el lienzo se medía al 70 % (o
  // menos), salía borroso y la escena descentrada y cortada; ResizeObserver no avisa cuando la transformación termina.
  function measure() {
    let w = host.clientWidth; let hh = host.clientHeight;
    if (!(w > 0 && hh > 0)) { const r = host.getBoundingClientRect(); w = r.width; hh = r.height; }
    W = Math.max(40, w); H = Math.max(40, hh);
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    api.w = W; api.h = H; api.dpr = dpr;
    api.u = clamp(Math.min(W, H) / 640, 0.32, 1.5);
    repaint = true;   // el lienzo se borró al cambiar de tamaño: el dibujo fijo se repinta en el siguiente fotograma
  }
  const ps = createParticles(spec.maxParticles || 700);
  const sounds = new Map();
  const flashes = [];
  let shakeUntil = 0; let shakePx = 0;
  const api = {
    g, ps, w: W, h: H, dpr: 1, u: 1, t: 0, dt: 0, k: spec.mini ? 0.5 : 1, mini: !!spec.mini, reduced,
    rnd: makeRng(spec.seed), anchors: spec.anchors || {}, opts: spec.opts || {}, state: {},
    /** Sonido con tope de repeticiones (máx. `max` en `windowMs`). */
    play(name, { max = 4, windowMs = 1000 } = {}) {
      if (!spec.play || spec.mini) return;
      const now = performance.now();
      const arr = (sounds.get(name) || []).filter((x) => now - x < windowMs);
      if (arr.length >= max) return;
      arr.push(now); sounds.set(name, arr);
      try { spec.play(name); } catch { /* sin audio */ }
    },
    flash(color = '#ffffff', alpha = 0.6, ms = 120) { if (!reduced) flashes.push({ color, alpha, ms, t: 0 }); },
    shake(px = 4, ms = 150) { if (reduced || spec.noShake) return; shakeUntil = api.t + ms; shakePx = px; },
    n(count) { return Math.max(1, Math.round(count * api.k)); },
  };
  measure();
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => measure()) : null;
  ro?.observe(host);
  let visible = true;
  const io = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver((es) => { visible = es.some((e) => e.isIntersecting); }) : null;
  io?.observe(host);

  let resolveDone; const done = new Promise((r) => { resolveDone = r; });
  let raf = 0; let last = 0; let ended = false; let started = false;
  const finish = (reason) => {
    if (ended) return; ended = true;
    cancelAnimationFrame(raf);
    ro?.disconnect(); io?.disconnect();
    const remove = () => { canvas.remove(); if (!host.querySelector('.fx-canvas')) host.classList.remove('fx-host-rel'); };
    if (reason === 'skipped') { canvas.classList.add('fx-fade-out'); setTimeout(remove, 220); } else remove();
    try { spec.onEnd?.(reason); } catch (e) { console.warn('[fx] onEnd', e); }
    resolveDone(reason);
  };

  const icon = spec.icon || {};
  function reducedFrame() {
    const t = api.t;
    const a = t < 300 ? t / 300 : !hold && t > cap - 450 ? Math.max(0, (cap - t) / 450) : 1;
    const size = spec.iconAt?.size || Math.min(W, H) * 0.42;
    g.globalAlpha = a;
    const src = icon.src || fxSrc(icon.fx);
    // Un dibujo muy ancho no se sale del lienzo (cabe en el 92 % del ancho).
    let hgt = size;
    const img = readyImg(src);
    if (img) { const iw = img.naturalWidth || img.width; const ih = img.naturalHeight || img.height; if (iw && ih && hgt * (iw / ih) > W * 0.92) hgt = W * 0.92 * (ih / iw); }
    drawSprite(g, src, spec.iconAt?.x ?? W / 2, spec.iconAt?.y ?? H * 0.48, { h: hgt, emoji: icon.emoji || '⭐' });
    g.globalAlpha = 1;
  }

  function loop(now) {
    if (ended) return;
    if (!canvas.isConnected) { finish('stopped'); return; }   // la pantalla se cerró
    raf = requestAnimationFrame(loop);
    if (!visible || (typeof document !== 'undefined' && document.hidden)) { last = now; return; }
    // Dibujo fijo ya a la vista: solo se repinta de vez en cuando (por si la imagen terminó de cargar o cambió el tamaño).
    if (hold && api.t >= cap && now - last < 400 && !repaint) return;
    repaint = false;
    const dtS = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
    api.dt = dtS * speed;
    api.t += dtS * 1000 * speed;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    if (api.t < shakeUntil) g.translate((Math.random() - 0.5) * shakePx * 2, (Math.random() - 0.5) * shakePx * 2);
    try {
      if (reduced) reducedFrame();
      else {
        spec.frame?.(api);
        ps.update(api.dt);
        g.save(); ps.draw(g, dpr); g.restore();
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        spec.post?.(api);
      }
    } catch (e) { console.warn('[fx] frame', e); finish('stopped'); return; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i]; f.t += dtS * 1000;
      if (f.t >= f.ms) { flashes.splice(i, 1); continue; }
      g.globalAlpha = f.alpha * (1 - f.t / f.ms); g.fillStyle = f.color; g.fillRect(0, 0, W, H);
    }
    g.globalAlpha = 1;
    // Desvanecido final (los últimos 300 ms reales).
    const realLeft = (dur * (reduced ? 1500 / dur : 1) - api.t) / speed;
    canvas.style.opacity = !reduced && realLeft < 300 ? String(Math.max(0, realLeft / 300)) : '';
    if (!hold && api.t >= (reduced ? cap : dur)) finish('done');
  }

  const start = () => {
    if (ended || started) return; started = true;
    try { if (!reduced) spec.init?.(api); } catch (e) { console.warn('[fx] init', e); }
    last = performance.now();
    raf = requestAnimationFrame(loop);
  };
  // Precarga breve de los sprites (el efecto empieza aunque alguno falte: hay respaldos).
  const needed = [...(spec.sprites || []), ...(reduced ? [icon.src || fxSrc(icon.fx)] : [])];
  preload(needed, 450).then(start);

  const ctl = {
    done, canvas,
    skip() { if (!ended) finish('skipped'); },
    stop() { if (!ended) finish('stopped'); },
    get ended() { return ended; },
    api,
  };
  if (spec.skippable !== false) {
    canvas.classList.add('fx-skippable');
    canvas.addEventListener('pointerdown', (e) => { e.stopPropagation(); ctl.skip(); });
  }
  return ctl;
}

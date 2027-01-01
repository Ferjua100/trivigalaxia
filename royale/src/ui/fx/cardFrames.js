// Marcos de carta (cosmético `cardFrame`): overlay 640×880 sobre la carta (README §8.2) + capa de animación.
// La banda del marco solo cubre el anillo exterior: coste, gema de rareza, arte, nombre y nivel quedan a la vista.
// Las animaciones son CSS (transform/opacity, máscaras con la propia imagen del marco), se pausan fuera de pantalla
// (IntersectionObserver) y se desactivan con «reducir animaciones».
import { h } from '../dom.js';

const MAX_PARTICLES = 6;

/** Ruta del overlay del marco (null en los marcos clásicos, que son solo CSS). */
export function cardFrameOverlay(frame) {
  return frame?.data?.overlay || null;
}
/** Tipos de animación del marco: 'flow+glow' → ['flow', 'glow']. */
export function cardFrameAnims(frame) {
  const t = frame?.animation?.type;
  if (!t || frame?.animated === false) return [];
  return String(t).split('+').map((x) => x.trim()).filter(Boolean);
}

let io = null;
/** Pausa las animaciones del elemento mientras no se ve (una sola instancia de IntersectionObserver). */
export function pauseOffscreen(el) {
  if (!el || typeof IntersectionObserver === 'undefined') return;
  io ||= new IntersectionObserver((entries) => { for (const e of entries) e.target.classList.toggle('cf-off', !e.isIntersecting); }, { rootMargin: '80px' });
  el.classList.add('cf-off');
  io.observe(el);
}

/**
 * Capa del marco para poner dentro de la carta (.mrc-tilt o .bt-card). null si el marco no tiene overlay.
 * opts: { animate = true }
 */
export function renderCardFrameLayer(frame, { animate = true } = {}) {
  const src = cardFrameOverlay(frame);
  if (!src) return null;
  const anims = animate ? cardFrameAnims(frame) : [];
  const a = frame.animation || {};
  const glow = frame.data?.glow || '#ffffff';
  // URL absoluta: una ruta relativa dentro de var() se resolvería contra css/fx.css (→ css/assets/… 404).
  let abs = src;
  try { abs = new URL(src, document.baseURI).href; } catch { /* ruta tal cual */ }
  const style = {
    '--cf-mask': `url("${abs}")`, '--cf-glow': glow,
    '--cf-sweep': `${a.sweepSeconds || 2.6}s`, '--cf-hue': `${a.hueSeconds || 5}s`, '--cf-pulse': `${a.glowPulse || 2}s`,
    '--cf-flow': `${a.flowSeconds || 4}s`, '--cf-rot': `${a.rotateSeconds || 6}s`, '--cf-orbit': `${a.orbitSeconds || 6}s`,
    '--cf-amin': String(a.min ?? 0.75), '--cf-apulse': `${a.seconds || 3}s`, '--cf-flicker': `${a.flickerMs || 120}ms`,
  };
  const img = h('img.cf-img', { alt: '', draggable: 'false', decoding: 'async', loading: 'lazy' });
  const layer = h('div.cf-ovl', { class: anims.map((x) => `cf-${x.toLowerCase()}`).join(' '), style, 'aria-hidden': 'true', dataset: { frame: frame.id } });
  // Sin imagen: se quita la capa y vuelve el anillo CSS de respaldo (--cframe).
  img.onerror = () => { layer.closest('.has-cf-ovl')?.classList.remove('has-cf-ovl'); layer.remove(); };
  img.src = src;
  layer.append(img);
  // Capas enmascaradas con la forma del marco (el brillo nunca pisa la carta).
  if (anims.some((x) => ['shimmer', 'flow', 'conicrotate', 'sequence'].includes(x.toLowerCase()))) {
    layer.append(h('div.cf-masked', {}, h('div.cf-fill')));
  }
  const pType = anims.find((x) => ['sparks', 'twinkle', 'orbit', 'particles'].includes(x.toLowerCase()));
  if (pType) {
    const n = Math.min(MAX_PARTICLES, a.count || 4);
    const glyph = { fx_spark: '✦', fx_star: '★', fx_sparkle: '✧' }[a.particle] || '✦';
    const parts = h('div.cf-parts');
    for (let i = 0; i < n; i++) parts.append(h('i.cf-p', { style: { '--i': String(i), '--n': String(n), '--d': `${(-i * (a.orbitSeconds || 6)) / n}s` } }, glyph));
    layer.append(parts);
  }
  if (anims.length) pauseOffscreen(layer);
  return layer;
}

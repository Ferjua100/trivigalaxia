// Efectos de touchdown (cosmético `tdScoreEffect`, 3.0): salen en la zona de anotación cuando TU tropa anota.
// Solo visuales (nunca cambian la partida). Héroe (512 px) + partículas (128 px) de assets/touchdown/score_fx/ y fx_* de la biblioteca.
//   scoreEffectSprites(def)                → rutas a precargar
//   scoreEffectFrame(api, def, at)         → dibuja un fotograma en un api de runFx (at = { x, y, size }) — reutilizable en el lienzo de batalla
//   playScoreEffect(host, def, opts)       → controlador { done, skip, stop } (vista previa o capa sobre el campo)
// Coreografía (design/update_3_0/ART_README.md): pop 0→1,15→1 en 250 ms (easeOutBack), flota ±4° y emite partículas hasta 1400 ms,
// sale con fade y escala 1→0,8 en los últimos 500 ms. Dragón: cruza de izquierda a derecha con estela. Trompeteros: apoyados abajo.
// «Reducir movimiento»: solo el héroe con un fade de 600 ms (runFx dibuja el icono fijo).
import { runFx, drawSprite, ease, phase, lerp, clamp, fxSrc } from './fxCore.js';


/** Héroe y partículas del efecto. */
export function scoreEffectParts(def) {
  const d = def?.data || {};
  const art = (def?.art || []).map((a) => a?.path).filter(Boolean);
  const hero = d.hero || art[0] || def?.image || null;
  const particles = (d.particleSprites || art.slice(1)).filter(Boolean);
  const fx = (d.uses || []).filter(Boolean);
  return { hero, particles, fx, durationMs: Math.max(800, Number(d.durationMs) || Number(def?.animation?.durationMs) || 2200) };
}
export function scoreEffectSprites(def) {
  const p = scoreEffectParts(def);
  return [p.hero, ...p.particles, ...p.fx.map(fxSrc)].filter(Boolean);
}

/** Estilo de emisión según el efecto (todos usan la misma coreografía base). */
function styleOf(def) {
  const id = String(def?.id || '');
  if (/dragon/.test(id)) return 'fly';
  if (/trompeteros/.test(id)) return 'stand';
  if (/lluvia|nieve|pixeles/.test(id)) return 'rain';
  if (/geiser/.test(id)) return 'fountain';
  if (/canon/.test(id)) return 'cannons';
  if (/fuegos/.test(id)) return 'fireworks';
  return 'burst';
}

function emit(api, def, parts, at, style, n) {
  const { u, rnd, ps } = api;
  const srcs = [...parts.particles.map((src) => ({ src })), ...parts.fx.map((fx) => ({ fx }))];
  if (!srcs.length) srcs.push({ fx: 'fx_star' });
  const pick = () => srcs[Math.floor(rnd() * srcs.length) % srcs.length];
  const S = at.size;
  for (let i = 0; i < api.n(n); i++) {
    const sp = pick();
    const base = { ...sp, life: 0.9 + rnd() * 0.6, size: (18 + rnd() * 16) * u * (S / 180), vr: (rnd() - 0.5) * 6, additive: !!sp.fx && /spark|star|flame|sparkle/.test(sp.fx) };
    if (style === 'rain') ps.add({ ...base, x: at.x + (rnd() - 0.5) * S * 2.2, y: at.y - S * (0.9 + rnd() * 0.5), vy: (120 + rnd() * 90) * u, sway: { amp: 10 * u, freq: 3 } });
    else if (style === 'fountain') { const a = -Math.PI / 2 + (rnd() - 0.5) * 0.7; const v = (260 + rnd() * 160) * u; ps.add({ ...base, x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, ay: 520 * u }); }
    else if (style === 'cannons') { const side = i % 2 ? 1 : -1; const a = -Math.PI / 2 - side * (0.45 + rnd() * 0.5); const v = (260 + rnd() * 140) * u; ps.add({ ...base, x: at.x + side * S * 0.9, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, ay: 380 * u, drag: 0.4, hue: Math.round(rnd() * 300), flipX: 7 }); }
    else if (style === 'fireworks') { const cx = at.x + (rnd() - 0.5) * S * 1.6; const cy = at.y - S * (0.6 + rnd() * 0.4); const a = rnd() * 6.283; const v = (120 + rnd() * 120) * u; ps.add({ ...base, x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, ay: 120 * u, drag: 1.2 }); }
    else { const a = rnd() * 6.283; const v = (150 + rnd() * 170) * u; ps.add({ ...base, x: at.x, y: at.y - S * 0.15, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60 * u, ay: 260 * u, drag: 0.6 }); }
  }
}

/**
 * Un fotograma del efecto. api: el de runFx ({ g, t (ms), u, rnd, ps, n(), state, dur? }); at: { x, y (línea de gol), size (ancho del héroe) }.
 * Pensado también para el renderer de batalla (puede pasar un api propio con esos campos).
 */
export function scoreEffectFrame(api, def, at) {
  const parts = api.state.__tdParts || (api.state.__tdParts = scoreEffectParts(def));
  const style = api.state.__tdStyle || (api.state.__tdStyle = styleOf(def));
  const dur = parts.durationMs;
  const { g, t } = api;
  const S = at.size;
  const outK = phase(t, dur - 500, dur);
  const alpha = 1 - outK;
  // Partículas: ráfagas entre 250 y 1400 ms.
  const every = style === 'rain' ? 90 : style === 'fireworks' ? 260 : 160;
  const due = t < 250 ? 0 : Math.floor((Math.min(t, 1400) - 250) / every) + 1;
  for (let i = api.state.__tdEmit || 0; i < due; i++) emit(api, def, parts, at, style, style === 'cannons' ? 10 : style === 'rain' ? 4 : 7);
  api.state.__tdEmit = Math.max(api.state.__tdEmit || 0, due);
  if (!parts.hero) return;
  if (style === 'fly') {
    // Cruza la zona de lado a lado con aleteo (escala Y 0,9/1,1) y deja estela.
    const k = phase(t, 200, dur - 600);
    const w = api.w || at.x * 2;
    const x = lerp(-S, w + S, ease.inOut(k));
    const flap = 1 + Math.sin(t / 70) * 0.1;
    drawSprite(g, parts.hero, x, at.y - S * 0.55, { w: S * 1.3, sy: flap, alpha: clamp(phase(t, 150, 350), 0, 1) * alpha, emoji: def.emoji });
    if (Math.floor(t / 60) !== api.state.__tdTrail && k > 0 && k < 1) {
      api.state.__tdTrail = Math.floor(t / 60);
      const sp = parts.particles[0] ? { src: parts.particles[0] } : { fx: parts.fx[0] || 'fx_ember' };
      api.ps.add({ ...sp, x: x - S * 0.4, y: at.y - S * 0.5, vy: 40 * api.u, life: 0.7, size: 26 * api.u * (S / 180), additive: true });
    }
    return;
  }
  const pop = t < 250 ? ease.outBack(phase(t, 0, 250)) * 1.0 : 1;
  const scale = (t < 250 ? Math.min(1.15, pop) : 1) * lerp(1, 0.8, outK);
  const rot = t > 250 ? Math.sin((t - 250) / 260) * (4 * Math.PI / 180) : 0;
  const bob = t > 250 ? Math.sin((t - 250) / 320) * S * 0.03 : 0;
  if (style === 'stand') drawSprite(g, parts.hero, at.x, at.y + S * 0.1, { w: S * 1.2 * scale, anchorY: 1, alpha, rot: rot * 0.5, emoji: def.emoji });
  else drawSprite(g, parts.hero, at.x, at.y - S * 0.45 + bob, { w: S * scale, alpha, rot, emoji: def.emoji });
}

/**
 * Reproduce un efecto de touchdown en `host` (un contenedor con tamaño).
 * opts: { reduced, holdReduced, play(sound), at: { x, y, size } (px dentro de host; por defecto, centrado), field: true (dibuja un
 *         trozo de campo con la zona de anotación, para vistas previas), fieldColors: { turf, endZone, line }, onEnd, className }
 */
export function playScoreEffect(host, def, opts = {}) {
  const parts = scoreEffectParts(def);
  return runFx(host, {
    duration: parts.durationMs, reduced: opts.reduced, holdReduced: opts.holdReduced, play: opts.play, sprites: scoreEffectSprites(def),
    icon: { src: parts.hero, emoji: def?.emoji || '🏈' }, iconAt: opts.iconAt || null, className: `fx-td-score ${opts.className || ''}`,
    noShake: true, onEnd: opts.onEnd,
    frame(api) {
      const at = opts.at || { x: api.w / 2, y: api.h * 0.62, size: clamp(Math.min(api.w, api.h) * 0.55, 80, 220) };
      if (opts.field) drawFieldStrip(api, at, opts.fieldColors);
      if (!api.state.__tdSound) { api.state.__tdSound = 1; api.play('reveal', { max: 1 }); }
      scoreEffectFrame(api, def, at);
    },
  });
}

/** Trozo de campo para la vista previa: césped a rayas, zona de anotación (arriba) y línea de gol blanca en at.y. */
function drawFieldStrip(api, at, cols = {}) {
  const { g, w, h } = api;
  const turf = cols.turf || '#43a047'; const turf2 = cols.turfDark || '#388e3c'; const zone = cols.endZone || '#e53935'; const line = cols.line || '#ffffff';
  const stripe = Math.max(18, h / 8);
  for (let y = 0, i = 0; y < h; y += stripe, i++) { g.fillStyle = i % 2 ? turf2 : turf; g.fillRect(0, y, w, stripe + 1); }
  g.save(); g.globalAlpha = 0.45; g.fillStyle = zone; g.fillRect(0, 0, w, at.y); g.restore();
  g.fillStyle = line; g.fillRect(0, at.y - 3, w, 6);
  g.save(); g.globalAlpha = 0.5; g.fillRect(0, Math.min(h - 4, at.y + (h - at.y) * 0.55), w, 2); g.restore();
}

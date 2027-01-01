// Arte de cosméticos para la UI (colección, perfil, tienda, cofres, Camino de trofeos).
// - Imágenes con carga diferida (IntersectionObserver) y respaldo procedural: nunca una imagen rota.
// - Visual de cualquier cosmético (avatar, marco con overlay, fondo, torres, marco de carta, emote-pegatina, efecto,
//   celebración, título con cinta), tarjeta de perfil y vistas previas animadas (efectos de victoria y celebraciones).
// Todo con transform/opacity (GPU) y desactivado con «movimiento reducido».
import { h, clear } from '../dom.js';
import { RARITY_COLOR, RARITY_LABEL, cosmeticImage } from '../../core/util.js';
import { renderCard, equippedCardFrame } from '../components/cardView.js';
import { playPreview, renderTitleRibbon } from '../fx/index.js';

export const TYPE_ICON = {
  avatar: '🙂', profileFrame: '🖼️', profileBackground: '🌄', towerSkin: '🏰', battlefield: '🗺️',
  cardFrame: '🃏', emote: '💬', victoryEffect: '🎆', celebration: '🙌', title: '🎖️',
  tdScoreEffect: '🏈', tdStadiumSkin: '🏟️',
};
const SHAPE_SYMBOLS = { star: ['★', '✦'], rect: ['▮', '▬'], digits: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '×', '='], crown: ['👑'], snowflake: ['❄', '❅'] };

export const sfx = (ctx, n) => { try { ctx.audio?.play?.(n); } catch { /* audio opcional */ } };
export const isReduced = (ctx) => {
  try { if (ctx?.store?.get?.()?.settings?.reducedMotion) return true; } catch { /* nada */ }
  try { return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};
const rcOf = (def) => RARITY_COLOR[def?.rarity] || RARITY_COLOR.common;

// ---------------------------------------------------------------- Imágenes diferidas

let io = null;
function observer() {
  if (io || typeof IntersectionObserver === 'undefined') return io;
  io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      e.target.__load?.();
    }
  }, { rootMargin: '250px 0px' });
  return io;
}

/**
 * Imagen con respaldo (emoji sobre degradado) y carga diferida. Si el archivo falta o falla, se queda el respaldo.
 * opts: { emoji, color, className, alt, lazy (true), fit ('contain'|'cover') }
 */
export function artImg(src, { emoji = '✨', color = '#5b6ee1', className = '', alt = '', lazy = true, fit = 'contain' } = {}) {
  const wrap = h('div.img-fallback-wrap.cart-img', { class: `${className} fit-${fit}`, style: { '--fb-color': color } });
  wrap.appendChild(h('div.img-fallback', {}, h('span', {}, emoji)));
  if (!src) return wrap;
  wrap.__load = () => {
    const img = new Image(); img.alt = alt; img.decoding = 'async'; img.draggable = false;
    img.onload = () => wrap.classList.add('loaded');
    img.onerror = () => img.remove();
    img.src = src; wrap.appendChild(img);
    wrap.__load = null;
  };
  const obs = lazy ? observer() : null;
  if (obs) { obs.observe(wrap); } else wrap.__load();
  return wrap;
}

/** Ruta de la imagen principal de un cosmético (o null). */
export function cosImagePath(def) {
  return cosmeticImage(def);
}
/** Sprite de partícula de la biblioteca fx (ruta) o null. */
export function fxSprite(content, id) {
  const f = content?.fxLibraryById?.[id] || (content?.fxLibrary || []).find((x) => x.id === id);
  return f && !f.procedural ? f.path : null;
}
/** Arena de un cosmético (filtro «arena»): data.arena o desbloqueo por arena. */
export function arenaOf(def) { return def?.data?.arena || (def?.unlock?.type === 'arena' ? def.unlock.value : null); }
/** ¿Tiene animación? (marcos/fondos/torres/efectos animados). */
export function isAnimatedDef(def) { return !!(def?.animated || def?.data?.animated); }

// ---------------------------------------------------------------- Piezas

/** Cinta de título (texto + insignia, colores por rareza o de data.ribbon). */
export function titleRibbon(def, { small = false } = {}) {
  if (!def) return null;
  // Misma cinta que en la batalla y los resultados (módulo de efectos); respaldo propio si no está.
  try { const r = renderTitleRibbon?.(def, { size: small ? 's' : 'm' }); if (r) return r; } catch { /* respaldo */ }
  const d = def.data || {};
  const rb = d.ribbon || {};
  const cols = rb.colors?.length ? rb.colors : [rcOf(def), rcOf(def)];
  const grad = cols.length > 2 ? `linear-gradient(90deg, ${cols.join(', ')})` : `linear-gradient(180deg, ${cols[0]}, ${cols[1] || cols[0]})`;
  return h(`div.cart-ribbon.r-${def.rarity || 'common'}${small ? '.is-small' : ''}`, {
    class: [rb.shine || def.rarity === 'legendary' || def.rarity === 'mythic' ? 'is-shine' : '', rb.animated ? 'is-animated' : ''].join(' '),
    style: { '--rb': grad, '--rc': rcOf(def) },
  }, d.badge ? h('span.cart-ribbon-badge', {}, d.badge) : h('span.cart-ribbon-badge', {}, '🎖️'), h('span.cart-ribbon-text', {}, d.text || def.name));
}

/** Partículas ambientales (sprite de fxLibrary) dentro de host. count ≤ 16. */
export function ambientParticles(content, spriteId, { count = 8, mode = 'rise' } = {}) {
  const src = fxSprite(content, spriteId);
  const layer = h(`div.cart-amb.is-${mode}`);
  const n = Math.min(16, Math.max(1, count));
  for (let i = 0; i < n; i++) {
    layer.appendChild(h('i', { style: { left: `${(i * 97) % 100}%`, animationDelay: `${(i * 0.37) % 3}s`, animationDuration: `${2.6 + ((i * 13) % 10) / 6}s`,
      '--s': `${0.6 + ((i * 7) % 5) / 8}`, backgroundImage: src ? `url("${src}")` : null } }, src ? null : '✦'));
  }
  return layer;
}

/** Avatar dentro de su marco (overlay 512×512 con ventana r=0,33 → avatar al 66 %). */
export function framedAvatar(ctx, avatarDef, frameDef, { lazy = true, animate = true } = {}) {
  const fd = frameDef?.data || {};
  const anim = frameDef?.animation || {};
  const overlay = fd.overlay;
  const el = h('div.cart-framed', { class: [overlay ? 'has-overlay' : 'is-legacy', animate && isAnimatedDef(frameDef) ? `fa-${String(anim.type || 'glow').split('+')[0]}` : ''].join(' '),
    style: { '--glow': fd.glow || 'transparent', '--ring': frameDef?.css || 'linear-gradient(135deg,#a1887f,#6d4c41)', '--rot': `${anim.rotateSeconds || 10}s`, '--pulse': `${anim.glowPulse || 1.8}s` } });
  if (!overlay) el.appendChild(h('div.cart-framed-ring', {}, fd.pattern ? h('span.cart-framed-pattern', {}, fd.pattern) : null));
  const av = h('div.cart-framed-avatar', { class: avatarDef?.animation?.type === 'aura' && animate ? 'has-aura' : '' },
    artImg(avatarDef?.image, { emoji: avatarDef?.emoji || '🧒', color: rcOf(avatarDef), alt: avatarDef?.name || 'Avatar', lazy }));
  el.appendChild(av);
  if (overlay) el.appendChild(artImg(overlay, { emoji: '', color: 'transparent', className: 'cart-framed-overlay', alt: '', lazy }));
  if (animate && overlay && anim.particle) el.appendChild(ambientParticles(ctx?.content, anim.particle, { count: Math.min(10, anim.count || 8), mode: anim.fall ? 'fall' : 'rise' }));
  return el;
}

/** Fondo de perfil (imagen cover o degradado CSS) con partículas ambientales opcionales. */
export function backgroundLayer(ctx, bgDef, { lazy = true, animate = true } = {}) {
  const el = h('div.cart-bg', { style: { background: bgDef?.css || 'linear-gradient(180deg,#3b4bb8,#1b1f4b)' } });
  if (bgDef?.image) el.appendChild(artImg(bgDef.image, { emoji: '', color: 'transparent', className: 'cart-bg-img', fit: 'cover', alt: '', lazy }));
  const a = bgDef?.animation;
  if (animate && a?.particle) el.appendChild(ambientParticles(ctx?.content, a.particle, { count: Math.min(10, a.count || 8), mode: a.fall ? 'fall' : 'rise' }));
  return el;
}

/** Superpone el overlay de un marco de carta (si cardView no lo dibuja ya) sobre una carta renderizada. */
export function withCardFrameOverlay(cardEl, frameDef, { animate = true } = {}) {
  const ov = frameDef?.data?.overlay;
  if (!cardEl || !ov) return cardEl;
  if ([...cardEl.querySelectorAll('img')].some((i) => (i.getAttribute('src') || '').includes(ov))) return cardEl;
  const tilt = cardEl.querySelector('.mrc-tilt') || cardEl;
  const a = frameDef.animation || {};
  tilt.classList.add('cart-cf-host');
  tilt.appendChild(h('div.cart-cf-overlay', { class: animate && isAnimatedDef(frameDef) ? `cfa-${String(a.type || 'glow').split('+')[0]}` : '', style: { '--glow': frameDef.data?.glow || 'transparent', '--rc': rcOf(frameDef) } },
    artImg(ov, { emoji: '', color: 'transparent', alt: '', lazy: false })));
  return cardEl;
}

// ---------------------------------------------------------------- Visual de un cosmético (miniatura)

/** Miniatura visual de un cosmético (cualquier tipo). opts: { size: 's'|'m'|'l', lazy, ctx, animate } */
let lastCtx = null;
/** Carta del mazo del jugador para las miniaturas de marcos de carta (cacheada por render). */
let sampleCache = { t: 0, def: null };
function sampleCardDef(ctx) {
  const now = Date.now();
  if (now - sampleCache.t > 500) { sampleCache = { t: now, def: ctx ? favoriteCardDef(ctx) : null }; }
  return sampleCache.def;
}
/** Retrato pequeño de la carta (arte + nombre) dentro de la ventana de un marco de carta. */
function miniCardFace(card, rc) {
  if (!card) return h('span', {}, '🃏');
  return h('div.cart-cf-face', { style: { '--cc': card.color || rc } },
    artImg(card.art, { emoji: card.emoji || '🃏', color: card.color || rc, className: 'cart-cf-face-img', fit: 'cover', alt: card.name || '' }));
}

export function cosmeticVisual(def, { size = 'm', lazy = true, ctx = null, animate = false } = {}) {
  if (ctx) lastCtx = ctx; else ctx = lastCtx;
  if (!def) return h('div.cos-vis.cos-empty', {}, '❔');
  const rc = rcOf(def);
  const el = h(`div.cos-vis.cos-${def.type}.cos-${size}`, { style: { '--rc': rc } });
  const d = def.data || {};
  switch (def.type) {
    case 'avatar':
      el.appendChild(h('div.cart-avatar', { class: def.animation?.type === 'aura' ? 'has-aura' : '' },
        artImg(def.image, { emoji: def.emoji || '🙂', color: rc, className: 'cos-avatar-img', alt: def.name, lazy })));
      break;
    case 'profileFrame': {
      // El marco alrededor del avatar que lleva el jugador (no un retrato genérico).
      let av = null;
      try { av = ctx?.cosmetics?.equippedDef?.('avatar') || null; } catch { av = null; }
      el.appendChild(framedAvatar(ctx, av, def, { lazy, animate }));
      break;
    }
    case 'profileBackground':
      el.appendChild(h('div.cart-bg-thumb', {}, backgroundLayer(ctx, def, { lazy, animate }), def.image ? null : h('span.cos-bg-sun')));
      break;
    case 'cardFrame': {
      // Grande (revelación, tienda): una carta real del mazo con el marco. Miniaturas: el arte de esa carta en la ventana.
      if (size === 'l' && ctx?.content?.cards?.length) {
        el.classList.add('has-real-card');
        el.appendChild(h('div.cart-cf-real', {}, sampleCardWithFrame(ctx, def, { size: 's' })));
        break;
      }
      const card = sampleCardDef(ctx);
      if (d.overlay) {
        el.appendChild(h('div.cart-cf-thumb', { class: animate && isAnimatedDef(def) ? `cfa-${String(def.animation?.type || 'glow').split('+')[0]}` : '', style: { '--glow': d.glow || 'transparent' } },
          h('div.cart-cf-card', {}, miniCardFace(card, rc)), artImg(d.overlay, { emoji: '', color: 'transparent', className: 'cart-cf-img', alt: '', lazy })));
      } else {
        el.appendChild(h('div.cos-cardframe', { class: [d.animated ? 'is-animated' : '', d.shine ? 'is-shine' : ''].join(' '), style: { background: def.css || rc, padding: `${d.border || 4}px`, '--glow': d.glow || 'transparent' } },
          h('div.cos-cardframe-inner', {}, miniCardFace(card, rc)), d.ornament ? h('span.cos-cardframe-orn', {}, d.ornament) : null));
      }
      break;
    }
    case 'towerSkin':
      el.appendChild(artImg(def.images?.king || def.image, { emoji: '🏰', color: d.color || rc, className: 'cos-tower-img', alt: def.name, lazy }));
      break;
    case 'battlefield':
      el.appendChild(artImg(def.image, { emoji: '🗺️', color: d.color || rc, className: 'cos-field-img', fit: 'cover', alt: def.name, lazy }));
      break;
    case 'emote': {
      const src = cosImagePath(def);
      if (src) el.appendChild(h('div.cart-sticker', {}, artImg(src, { emoji: def.emoji || '💬', color: 'transparent', className: 'cart-sticker-img', alt: def.name, lazy }),
        size === 'l' ? h('span.cart-sticker-text', {}, def.text || def.name) : null));
      else el.appendChild(h('div.cos-bubble', {}, h('span.cos-bubble-emoji', {}, def.emoji || '💬'), size !== 's' ? h('span.cos-bubble-text', {}, def.text || def.name) : null));
      break;
    }
    case 'victoryEffect': {
      const src = cosImagePath(def) || fxSprite(ctx?.content, d.uses?.[0]);
      const cols = d.particles || ['#ffd54f'];
      el.appendChild(h('div.cos-fx', { style: { background: `radial-gradient(circle, ${cols[0]}55, transparent 70%)` } },
        (SHAPE_SYMBOLS[d.shape] || ['★', '✦', '✨']).slice(0, 3).map((s, i) => h(`span.cos-fx-p.p${i}`, { style: { color: cols[i % cols.length] } }, s)),
        src ? artImg(src, { emoji: def.emoji || '✨', color: 'transparent', className: 'cos-fx-img', alt: '', lazy }) : h('span.cos-fx-main', {}, def.emoji || '✨')));
      break;
    }
    case 'celebration': {
      const src = def.art?.[0]?.path;
      el.appendChild(h('div.cos-celeb', {}, src ? artImg(src, { emoji: def.emoji || '🙌', color: 'transparent', className: 'cos-celeb-img', alt: '', lazy }) : h('span', {}, def.emoji || '🙌')));
      break;
    }
    case 'title':
      el.appendChild(titleRibbon(def, { small: size === 's' }));
      break;
    case 'tdScoreEffect':
      // 3.0: el héroe del efecto sobre un brillo del color de la rareza.
      el.appendChild(h('div.cos-fx', { style: { background: `radial-gradient(circle, ${rc}55, transparent 70%)` } },
        artImg(def.data?.hero || def.image, { emoji: def.emoji || '🏈', color: 'transparent', className: 'cos-fx-img', alt: def.name, lazy })));
      break;
    case 'tdStadiumSkin':
      el.appendChild(artImg(def.image, { emoji: def.emoji || '🏟️', color: d.slot === 'turf' ? '#43a047' : rc, className: 'cos-skin-img', fit: d.slot === 'turf' ? 'cover' : 'contain', alt: def.name, lazy }));
      break;
    default:
      el.appendChild(artImg(def.image, { emoji: def.emoji || '✨', color: rc, lazy }));
  }
  return el;
}

// ---------------------------------------------------------------- Tarjeta de perfil

/**
 * Tarjeta de perfil: fondo + marco + avatar + nombre + título + nivel.
 * override: { avatar, profileFrame, profileBackground, title } (ids) para vistas previas.
 */
export function renderProfileCard(ctx, { override = {}, onEditName, compact = false, animate = true } = {}) {
  const s = ctx.store.get();
  const get = (type) => ctx.content.cosmeticsById?.[override[type] || ctx.cosmetics?.equipped?.(type)] || null;
  const avatar = get('avatar'); const frame = get('profileFrame'); const bg = get('profileBackground'); const title = get('title');
  const level = ctx.player?.level?.() ?? s.profile?.level ?? 1;
  const xp = ctx.player?.xp?.() ?? s.profile?.xp ?? 0;
  const toNext = ctx.player?.xpToNext?.() ?? 0;
  const ratio = toNext > 0 ? Math.min(1, xp / toNext) : 1;
  const anim = animate && !isReduced(ctx);
  return h(`div.prof-card${compact ? '.is-compact' : ''}`, {},
    backgroundLayer(ctx, bg, { lazy: false, animate: anim }),
    h('div.prof-card-shade'),
    h('div.prof-card-shine'),
    h('div.prof-avatar-wrap', {},
      framedAvatar(ctx, avatar, frame, { lazy: false, animate: anim }),
      h('div.prof-level', { title: 'Nivel' }, h('span', {}, level))),
    h('div.prof-info', {},
      h('div.prof-name-row', {},
        h('h2.prof-name', {}, s.profile?.name || 'Aprendiz'),
        onEditName ? h('button.prof-edit', { 'aria-label': 'Cambiar nombre', onclick: onEditName }, '✏️') : null),
      title ? h('div.prof-title', {}, titleRibbon(title)) : null,
      compact ? null : h('div.prof-xp', {},
        h('div.prof-xp-bar', {}, h('div.prof-xp-fill', { style: { width: `${ratio * 100}%` } })),
        h('span.prof-xp-text', {}, toNext > 0 ? `${xp} / ${toNext} XP` : '¡Nivel máximo!'))));
}

// ---------------------------------------------------------------- Efectos animados (vista previa ligera)

const FX_MODE = { fx_coin: 'rain', fx_gem: 'rain', fx_petal: 'rain', fx_card_back: 'rain', fx_confetti: 'rain', fx_snowflake: 'rain', fx_feather: 'rain',
  fx_bubble: 'rise', fx_ember: 'rise', fx_wisp: 'rise', fx_golden_flame: 'rise',
  fx_spark: 'burst', fx_star: 'burst', fx_sparkle: 'burst', fx_crystal: 'burst', fx_lightning: 'burst', fx_gear: 'burst' };

function spriteLayer(host, src, mode, count, dur) {
  const layer = h(`div.vfx-layer.vfx-${mode}`);
  for (let i = 0; i < count; i++) {
    const style = {
      backgroundImage: `url("${src}")`, '--sz': `${18 + Math.random() * 26}px`,
      animationDuration: `${dur * (0.55 + Math.random() * 0.45)}s`, animationDelay: `${Math.random() * dur * 0.45}s`,
      '--rot': `${Math.random() * 540 - 270}deg`, '--drift': `${Math.random() * 80 - 40}px`,
    };
    if (mode === 'burst') { const a = Math.random() * Math.PI * 2; const r = 60 + Math.random() * 110; Object.assign(style, { left: '50%', top: '45%', '--dx': `${Math.cos(a) * r}px`, '--dy': `${Math.sin(a) * r}px` }); }
    else style.left = `${Math.random() * 100}%`;
    layer.appendChild(h('i.vfx-s', { style }));
  }
  host.appendChild(layer);
  return layer;
}

/** Lluvia de partículas de un efecto de victoria dentro de `host` (máx. 4,2 s; con un toque se salta). */
export function playVictoryEffect(host, def, { reducedMotion = false, content = null } = {}) {
  if (!host || !def) return;
  host.querySelectorAll('.vfx-layer').forEach((n) => n.remove());
  const d = def.data || {};
  const dur = Math.min(4.2, (d.durationMs || (d.duration || 3) * 1000) / 1000);
  const layers = [];
  const sprites = (d.uses || []).map((id) => [id, fxSprite(content, id)]).filter(([, p]) => p);
  if (sprites.length) {
    sprites.forEach(([id, src], k) => layers.push(spriteLayer(host, src, FX_MODE[id] || 'rain', reducedMotion ? 4 : (k ? 10 : 22), dur)));
  } else {
    const cols = d.particles || ['#ffd54f', '#ffffff'];
    const syms = SHAPE_SYMBOLS[d.shape] || ['★'];
    const count = Math.min(reducedMotion ? 8 : 46, d.count || 30);
    const layer = h('div.vfx-layer');
    for (let i = 0; i < count; i++) {
      const p = h('span.vfx-p', { style: {
        left: `${Math.random() * 100}%`, color: cols[i % cols.length], fontSize: `${12 + Math.random() * 18}px`,
        animationDuration: `${dur * (0.6 + Math.random() * 0.6)}s`, animationDelay: `${Math.random() * dur * 0.5}s`,
        '--rot': `${Math.random() * 720 - 360}deg`, '--drift': `${Math.random() * 60 - 30}px`,
      } }, d.shape === 'rect' ? '' : syms[i % syms.length]);
      if (d.shape === 'rect') { p.classList.add('is-rect'); p.style.background = cols[i % cols.length]; }
      layer.appendChild(p);
    }
    host.appendChild(layer); layers.push(layer);
  }
  // Sprites dedicados: dragón (2 fotogramas), anillo de portal, corona gigante.
  const art = (def.art || []).map((a) => a.path).filter(Boolean);
  if (art.length && !reducedMotion) {
    const kind = /dragon/.test(def.id) ? 'fly' : /portal/.test(def.id) ? 'portal' : 'drop';
    const hero = h(`div.vfx-layer.vfx-hero.is-${kind}`, { style: { animationDuration: `${dur}s` } },
      art.slice(0, 2).map((src, i) => h(`i.vfx-hero-f.f${i}`, { style: { backgroundImage: `url("${src}")` } })));
    host.appendChild(hero); layers.push(hero);
  }
  const stop = () => layers.forEach((l) => l.remove());
  host.addEventListener('pointerdown', stop, { once: true });
  setTimeout(stop, dur * 1000 + 900);
}

/** Celebración: escena con sprites (2 poses alternas, saltos) + partículas; ≤ 5 s. Respaldo: animación CSS antigua. */
export function playCelebration(host, def, { reducedMotion = false, content = null } = {}) {
  if (!host || !def) return;
  const d = def.data || {};
  const art = (def.art || []).map((a) => a.path).filter(Boolean);
  host.querySelectorAll('.celeb-scene, .vfx-layer').forEach((n) => n.remove());
  if (!art.length) {
    const anim = d.animation || 'jump';
    host.classList.remove('anim-jump', 'anim-fireworks', 'anim-starDance', 'anim-rainbow');
    void host.offsetWidth;
    host.classList.add(`anim-${anim}`);
    if (anim === 'fireworks' && !reducedMotion) {
      const cols = d.colors || ['#ff5252', '#ffd740', '#40c4ff'];
      for (let k = 0; k < 3; k++) {
        const fw = h('div.celeb-fw', { style: { left: `${20 + k * 30}%`, top: `${15 + (k % 2) * 20}%`, animationDelay: `${k * 0.35}s` } });
        for (let i = 0; i < 12; i++) fw.appendChild(h('i', { style: { '--a': `${i * 30}deg`, background: cols[(i + k) % cols.length], animationDelay: `${k * 0.35}s` } }));
        host.appendChild(fw); setTimeout(() => fw.remove(), 2200);
      }
    }
    return;
  }
  const dur = Math.min(5, (d.durationMs || 4000) / 1000);
  const two = art.length >= 2 && /_a\.|_b\./.test(art.join(' '));
  const crowd = art.length >= 3 || /ola|desfile/.test(def.id);
  const scene = h(`div.celeb-scene${reducedMotion ? '.is-reduced' : ''}${two ? '.is-pose' : ''}${crowd ? '.is-crowd' : ''}`, { style: { '--dur': `${dur}s` } },
    two ? h('div.celeb-actor', {}, h('i.celeb-f.f0', { style: { backgroundImage: `url("${art[0]}")` } }), h('i.celeb-f.f1', { style: { backgroundImage: `url("${art[1]}")` } }))
      : h('div.celeb-actors', {}, (crowd && art.length === 1 ? [art[0], art[0], art[0], art[0], art[0]] : art.slice(0, 5)).map((src, i) =>
        h('i.celeb-a', { style: { backgroundImage: `url("${src}")`, animationDelay: `${i * 0.12}s`, '--i': i } }))));
  host.appendChild(scene);
  const uses = (d.uses || []).map((id) => [id, fxSprite(content, id)]).filter(([, p]) => p);
  const layers = [scene];
  if (!reducedMotion) uses.slice(0, 2).forEach(([id, src]) => layers.push(spriteLayer(host, src, FX_MODE[id] || 'burst', 12, dur)));
  const stop = () => layers.forEach((l) => l.remove());
  host.addEventListener('pointerdown', stop, { once: true });
  setTimeout(stop, dur * 1000 + 400);
}

// ---------------------------------------------------------------- Vista previa grande (ficha)

function favoriteCardDef(ctx) {
  const ids = ctx.decks?.getActive?.() || Object.keys(ctx.store.get().cards || {});
  const defs = ids.map((id) => ctx.content.cardsById?.[id]).filter(Boolean);
  defs.sort((a, b) => (ctx.cards?.level?.(b.id) || 1) - (ctx.cards?.level?.(a.id) || 1));
  return defs[0] || ctx.content.cards?.[0] || null;
}

/** Carta de muestra con un marco de carta concreto (o el equipado). */
export function sampleCardWithFrame(ctx, frameDef, { size = 'm' } = {}) {
  const card = favoriteCardDef(ctx);
  if (!card) return h('div.cart-cf-thumb', {}, h('div.cart-cf-card', {}, '🃏'));
  const f = frameDef === undefined ? equippedCardFrame(ctx) : (frameDef?.unlock?.type === 'default' ? null : frameDef);
  const el = renderCard(card, { size, level: ctx.cards?.level?.(card.id) || 1, tilt: false, frame: f });
  return withCardFrameOverlay(el, f, { animate: !isReduced(ctx) });
}

/** Mini-arena con las torres (rey + 2 princesas) y sus partículas. */
export function towerStage(ctx, towerDef, { animate = true } = {}) {
  const bf = ctx.cosmetics?.equippedDef?.('battlefield');
  const t = towerDef;
  const img = (src, cls) => artImg(src, { emoji: '🏰', color: t?.data?.color || '#4caf50', className: `cus-tower ${cls}`, lazy: false });
  const fx = animate && t?.battleFx?.particle ? () => ambientParticles(ctx.content, t.battleFx.particle, { count: 5, mode: t.battleFx.anchor === 'top' ? 'rise' : 'rise' }) : () => null;
  return h('div.cus-towers', { style: { '--field': bf?.image ? `url("${new URL(bf.image, document.baseURI).href}")` : 'none' } },
    h('div.cus-towers-ground'),
    h('div.cus-tower-p.left', {}, img(t?.images?.princess || t?.image, ''), fx()),
    h('div.cus-tower-k', {}, img(t?.images?.king || t?.image, ''), fx()),
    h('div.cus-tower-p.right', {}, img(t?.images?.princess || t?.image, ''), fx()));
}

/**
 * Vista previa grande y animada de un cosmético (ficha de la colección, revelación).
 * → { el, play() } — play() repite la animación (efectos, celebraciones, emotes).
 */
export function cosmeticPreview(ctx, def, { label = true } = {}) {
  const reduced = isReduced(ctx);
  const box = h(`div.cart-preview.cart-preview-${def?.type || 'none'}`, { style: { '--rc': rcOf(def) } });
  let play = () => {};
  if (!def) return { el: box, play };
  switch (def.type) {
    case 'avatar': case 'profileFrame': case 'profileBackground': case 'title':
      box.appendChild(renderProfileCard(ctx, { override: { [def.type]: def.id }, compact: true }));
      break;
    case 'towerSkin':
      box.appendChild(towerStage(ctx, def, { animate: !reduced }));
      break;
    case 'battlefield':
      box.appendChild(h('div.cus-field', {}, artImg(def.image, { emoji: '🗺️', color: '#7cb342', className: 'cus-field-img', fit: 'cover', lazy: false }), h('div.cus-field-river')));
      break;
    case 'cardFrame':
      box.appendChild(h('div.cus-cardframe-stage', {}, sampleCardWithFrame(ctx, def)));
      break;
    case 'emote': {
      const stage = h('div.cart-emote-stage', {}, h('div.cart-emote-tower', {}, '🏰'));
      play = () => { stage.querySelector('.cart-emote-pop')?.remove(); stage.appendChild(h(`div.cart-emote-pop.in-${def.animation?.in || 'pop'}${reduced ? '.is-reduced' : ''}`, {}, cosmeticVisual(def, { size: 'l', lazy: false, ctx }))); };
      box.appendChild(stage); play();
      break;
    }
    case 'victoryEffect': {
      // Con héroe (personaje del juego), el lienzo lo dibuja en el centro: el trofeo decorativo sobra.
      const hasHero = (def.art || []).some((a) => a?.role === 'hero');
      const stage = h(`div.cus-vfx-stage${hasHero ? '.has-hero' : ''}`, {}, hasHero ? null : h('div.cus-vfx-crown', {}, '🏆'), h('div.cus-vfx-text', {}, '¡VICTORIA!'));
      let ctl = null;
      // El mismo efecto que en la batalla (módulo canvas src/ui/fx); respaldo ligero con sprites si falla.
      play = () => { try { ctl?.stop?.(); ctl = playPreview(stage, def, { ctx, reduced }); } catch { playVictoryEffect(stage, def, { reducedMotion: reduced, content: ctx.content }); } };
      box.appendChild(stage);
      requestAnimationFrame(play);
      break;
    }
    case 'tdScoreEffect': {
      const stage = h('div.cus-vfx-stage.cus-td-score', { style: { position: 'relative', overflow: 'hidden', minHeight: '200px', borderRadius: '14px' } });
      let ctl = null;
      play = () => { try { ctl?.stop?.(); ctl = playPreview(stage, def, { ctx, reduced }); } catch { /* sin vista previa */ } };
      box.appendChild(stage);
      requestAnimationFrame(play);
      break;
    }
    case 'tdStadiumSkin': {
      const st = stadiumSkinStage(ctx, def, { animate: !reduced });
      play = st.play;
      box.appendChild(st.el);
      break;
    }
    case 'celebration': {
      const av = ctx.cosmetics?.equippedDef?.('avatar');
      const stage = h('div.cus-celeb-stage', {}, h('div.cus-celeb-hero', {}, cosmeticVisual(av, { size: 'm', lazy: false, ctx })));
      let ctl = null;
      play = () => {
        try { ctl?.stop?.(); stage.classList.add('is-fx'); ctl = playPreview(stage, def, { ctx, reduced, onEnd: () => stage.classList.remove('is-fx') }); } catch { stage.classList.remove('is-fx'); playCelebration(stage, def, { reducedMotion: reduced, content: ctx.content }); }
      };
      box.appendChild(stage);
      requestAnimationFrame(play);
      break;
    }
    default:
      box.appendChild(cosmeticVisual(def, { size: 'l', lazy: false, ctx }));
  }
  if (label) box.appendChild(h('div.cart-preview-label', {}, def.name));
  return { el: box, play };
}

/**
 * 3.0: vista previa de una decoración de estadio de Touchdown sobre el campo de un estadio (su estadio si es exclusiva de uno,
 * si no el Estadio Real), con las otras decoraciones equipadas. Mismas posiciones que el campo de batalla (ART_README.md):
 * césped en mosaico sobre la zona jugable, postes tras cada zona de anotación, pancartas arriba, mascota en la banda izquierda,
 * banderines en las 4 esquinas de las zonas y marcador arriba en el centro. → { el, play() } (play: la mascota y los banderines celebran).
 */
export function stadiumSkinStage(ctx, def, { animate = true } = {}) {
  const td = ctx.content?.touchdown || {};
  const scope = def?.data?.scope && def.data.scope !== 'global' ? def.data.scope : null;
  const stadium = (scope && td.stadiumsById?.[scope]) || td.stadiums?.[0] || null;
  const skins = { ...(ctx.cosmetics?.stadiumSkinsFor?.(stadium?.id) || {}) };
  if (def?.data?.slot) skins[def.data.slot] = def.id;
  const byId = (id) => ctx.content?.cosmeticsById?.[id] || null;
  const pct = (v, tot) => `${(v / tot) * 100}%`;
  // Campo 720×1080: zona jugable x 42–678, y 103–977; líneas de gol en y ≈ 102 / 978.
  const field = h('div.cus-td-field', { style: { position: 'relative', width: '100%', maxWidth: '220px', aspectRatio: '2 / 3', margin: '0 auto', borderRadius: '10px', overflow: 'hidden',
    background: stadium?.theme?.turf || '#43a047' } },
  artImg(stadium?.field, { emoji: '', color: 'transparent', className: 'cus-td-field-img', fit: 'cover', alt: stadium?.name || '', lazy: false }));
  const layer = (style, child) => h('div.cus-td-layer', { style: { position: 'absolute', pointerEvents: 'none', ...style } }, child);
  const flips = [];
  const img = (src, extra = {}) => { const i = h('img', { src, alt: '', draggable: false, style: { width: '100%', height: '100%', objectFit: 'contain', display: 'block', ...extra } }); return i; };
  const turf = byId(skins.turf);
  if (turf?.image) field.appendChild(layer({ left: pct(42, 720), top: pct(103, 1080), width: pct(636, 720), height: pct(874, 1080), backgroundImage: `url("${turf.image}")`, backgroundSize: '33% auto', mixBlendMode: 'multiply', opacity: 0.35 }));
  const posts = byId(skins.goalposts);
  if (posts?.image) {
    field.appendChild(layer({ left: '20%', width: '60%', top: '0', height: pct(110, 1080) }, img(posts.image, { transform: 'scaleY(-1)' })));
    field.appendChild(layer({ left: '20%', width: '60%', bottom: '0', height: pct(110, 1080) }, img(posts.image)));
  }
  const banner = byId(skins.endZoneBanner);
  if (banner?.image) field.appendChild(layer({ left: '0', width: '100%', top: '0', height: pct(135, 1080) }, img(banner.image, { objectFit: 'cover' })));
  const board = byId(skins.scoreboard);
  if (board?.image) field.appendChild(layer({ left: '30%', width: '40%', top: pct(130, 1080), height: pct(110, 1080) }, img(board.image)));
  const frames = (d) => d?.data?.frames || [d?.image].filter(Boolean);
  const mascot = byId(skins.mascot);
  if (mascot) { const f = frames(mascot); const i = img(f[0]); flips.push({ el: i, f }); field.appendChild(layer({ left: '0', width: '26%', top: '44%', height: '17%' }, i)); }
  const flags = byId(skins.flags);
  if (flags) {
    const f = frames(flags);
    for (const pos of [{ left: '0', top: pct(80, 1080) }, { right: '0', top: pct(80, 1080) }, { left: '0', bottom: pct(80, 1080) }, { right: '0', bottom: pct(80, 1080) }]) {
      const i = img(f[0]); flips.push({ el: i, f }); field.appendChild(layer({ ...pos, width: '12%', height: '8%' }, i));
    }
  }
  let timer = null;
  const play = () => {
    if (!animate || !flips.length) return;
    clearInterval(timer);
    let n = 0;
    timer = setInterval(() => {
      n++;
      if (!field.isConnected || n > 16) { clearInterval(timer); flips.forEach((x) => { x.el.src = x.f[0]; }); return; }
      flips.forEach((x) => { if (x.f.length > 1) x.el.src = x.f[n % 2]; });
    }, 250);
  };
  const el = h('div.cus-td-stage', { style: { padding: '8px 0' } }, field,
    h('div.cus-td-caption', { style: { textAlign: 'center', fontSize: '.85em', marginTop: '6px', opacity: 0.85 } }, stadium ? `${stadium.name}` : ''));
  if (animate) requestAnimationFrame(play);
  return { el, play };
}

/**
 * Rareza de un COSMÉTICO con la concordancia correcta («Emote · Legendario», «Celebración · Legendaria», «Torres · Míticas»).
 * RARITY_LABEL (femenino) es el de las cartas; los cosméticos son «objetos» → masculino salvo los tipos femeninos.
 */
const COS_RARITY = {
  m: { common: 'Común', special: 'Especial', epic: 'Épico', legendary: 'Legendario', mythic: 'Mítico' },
  f: { common: 'Común', special: 'Especial', epic: 'Épica', legendary: 'Legendaria', mythic: 'Mítica' },
  fp: { common: 'Comunes', special: 'Especiales', epic: 'Épicas', legendary: 'Legendarias', mythic: 'Míticas' },
};
const COS_GENDER = { celebration: 'f', towerSkin: 'fp', tdStadiumSkin: 'f' };
export function cosRarityLabel(rarity, type = null) { return COS_RARITY[COS_GENDER[type] || 'm'][rarity] || RARITY_LABEL[rarity] || ''; }

/** Etiquetas de tipo y rareza. */
export function rarityChip(def) { return h(`span.cart-rchip.r-${def?.rarity || 'common'}`, { style: { '--rc': rcOf(def) } }, cosRarityLabel(def?.rarity, def?.type)); }
export { clear };

// Renderizado del combate en <canvas> 2D (DPR, campo vertical con bandas laterales, interpolación entre ticks).
import { spellShapeRect, drawSpellRectAim, drawRectFlash, RECT_IMPACT_COLORS } from './renderFxArenasAltas.js';
import { FIELD_W, FIELD_H, RIVER_TOP, RIVER_BOTTOM, BRIDGES, TOWER_POS, deployZone, isFieldWithoutRiver, createFieldLayout } from './arenaLayout.js';
import { createEffects, drawEffects, drawFlashes, drawStar, roundRect, EFFECT_COLORS } from './effects.js';
import { formation } from './battleEngine.js';
import { DECOR_EMOJI_2_0, spawnStyles2_0, spawnFx2_0, ATTACK_KIND_2_0, ATTACK_COLORS_2_0, installFx2_0, drawTelegraph2_0, drawZone2_0,
  unitLook2_0, drawBurrowed, MOVE_STYLE_2_0, drawUnder2_0, drawOver2_0, createAmbientLayer } from './renderFx2_0.js';
import { checkDeploy, anywhereOf, isTunnelCard, keepoutsFor, openPortals, portalEligible, behindKingZone, snapBehindKing } from './anywhere.js';
import { drawAnywhereKeepoutPreview, drawPortalZones, drawFlightSprite, drawParachute, drawUnderAnywhere } from './renderFxAnywhere.js';
import { createMirrorView } from './mirrorView.js';
import { drawHatch, drawUnderBuildings, drawOverBuildings, drawHeatBeam, drawLobMarker, drawNumberStone, lobHeight } from './renderFxBuildings.js';

const TEAM = ['#3a8dff', '#ff4d5e'];
// Une el bolsillo (izq.+dcha.) en un solo rectángulo para el relleno evenodd.
function mergedZone(rects) {
  if (rects.length === 3 && rects[1].y0 === rects[2].y0) return [rects[0], { x0: rects[1].x0, y0: rects[1].y0, x1: rects[2].x1, y1: rects[1].y1 }];
  return rects;
}
const TEAM_DARK = ['#1f5fc4', '#c42335'];
// 2 vs 2: aspecto por ROL (color + forma, no solo color): mío, de mi compañero (discontinuo), del equipo sin dueño y rival.
export const ROLE_LOOK = {
  me: { color: '#3a8dff', dark: '#1f5fc4', dash: false },
  mate: { color: '#2ecc71', dark: '#1b8f4c', dash: true },
  team: { color: '#2ecc71', dark: '#1b8f4c', dash: false },
  rival: { color: '#ff4d5e', dark: '#c42335', dash: false },
};
const TEAM_LIGHT = ['#9cc8ff', '#ffa3ab'];
const DECOR_EMOJI_BASE = {};
const DECOR_EMOJI = { ...DECOR_EMOJI_2_0, ...DECOR_EMOJI_BASE };

// ---------- Caché de imágenes ----------
const imgCache = new Map();
export function getImage(src) {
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
export const imageReady = (src) => { const e = getImage(src); return e && e.ok ? e.img : null; };

/** Una corchea: la cabeza, el palo y el rabillo. */
function drawNote(ctx, x, y, size) {
  ctx.save(); ctx.fillStyle = '#ffd54f'; ctx.strokeStyle = '#1b1f4b'; ctx.lineWidth = Math.max(1, size * 0.1);
  ctx.beginPath(); ctx.ellipse(x - size * 0.12, y + size * 0.32, size * 0.22, size * 0.16, -0.4, 0, 7);
  ctx.moveTo(x + size * 0.02, y + size * 0.3); ctx.lineTo(x + size * 0.02, y - size * 0.45); ctx.quadraticCurveTo(x + size * 0.4, y - size * 0.3, x + size * 0.32, y + size * 0.05);
  ctx.quadraticCurveTo(x + size * 0.3, y - size * 0.16, x + size * 0.12, y - size * 0.2); ctx.lineTo(x + size * 0.12, y + size * 0.3); ctx.closePath();
  ctx.stroke(); ctx.fill(); ctx.restore();
}
/** La estrella de quien ha acertado: dorada y con borde, para que se vea sobre cualquier campo. */
function drawPowerStar(ctx, x, y, r) {
  ctx.save(); ctx.fillStyle = '#ffd54f'; ctx.strokeStyle = '#1b1f4b'; ctx.lineWidth = Math.max(1.5, r * 0.3); ctx.lineJoin = 'round'; ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.48 : r; ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore();
}
function hexA(hex, a) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return `rgba(255,255,255,${a})`;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
function shade(hex, amt) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return hex || '#888';
  const n = parseInt(m[1], 16);
  let r = (n >> 16) & 255; let g = (n >> 8) & 255; let b = n & 255;
  const f = (c) => Math.max(0, Math.min(255, Math.round(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt))));
  r = f(r); g = f(g); b = f(b);
  return `rgb(${r},${g},${b})`;
}

// Explosión temática al destruirse una torre con aspecto (towerSkin.destroyFx, README §8.3). Sin id conocido: la de siempre.
const DESTROY_FX = {
  dragonRoar: { colors: ['#ff7043', '#ffab40', '#c62828', '#ffee58'], sprite: 'fx_ember', text: '¡Grrr!' },
  iceShatter: { colors: ['#e1f5fe', '#81d4fa', '#ffffff', '#4fc3f7'], sprite: 'fx_snowflake', shape: 'rect' },
  lavaBurst: { colors: ['#ff5722', '#ff9800', '#ffd54f', '#bf360c'], sprite: 'fx_ember' },
  gearsScatter: { colors: ['#ffb300', '#90a4ae', '#cfd8dc'], sprite: 'fx_gear', shape: 'rect' },
  barrelsBreak: { colors: ['#8d6e63', '#6d4c41', '#bcaaa4'], shape: 'rect' },
  ghostPoof: { colors: ['#80cbc4', '#e0f2f1', '#ffffff'], sprite: 'fx_wisp', smoke: '#b2dfdb' },
  crystalShatter: { colors: ['#ce93d8', '#e1bee7', '#7e57c2', '#ffffff'], sprite: 'fx_sparkle', shape: 'rect' },
  gemBurst: { colors: ['#00897b', '#4db6ac', '#ffffff'], sprite: 'fx_gem' },
  starBurst: { colors: ['#3949ab', '#ffd54f', '#ffffff', '#7986cb'], sprite: 'fx_star' },
  confettiFlowers: { colors: ['#f06292', '#ffd54f', '#81c784', '#4fc3f7'], sprite: 'fx_petal', shape: 'rect' },
  chocoSplash: { colors: ['#6d4c41', '#8d6e63', '#3e2723', '#f8bbd0'], shape: 'circle' },
  boltsScatter: { colors: ['#607d8b', '#b0bec5', '#ffee58'], sprite: 'fx_spark', shape: 'rect' },
  royalConfetti: { colors: ['#d32f2f', '#ffd54f', '#ffffff', '#1565c0'], sprite: 'fx_confetti', shape: 'rect' },
  phoenixRise: { colors: ['#ff6f00', '#ffca28', '#fff59d', '#ff3d00'], sprite: 'fx_golden_flame', rise: true, text: '¡Fénix!' },
  shadowPoof: { colors: ['#512da8', '#7e57c2', '#311b92'], sprite: 'fx_wisp', smoke: '#9575cd' },
  planksBreak: { colors: ['#7cb342', '#8d6e63', '#c5e1a5'], shape: 'rect' },
  legendBurst: { colors: ['#ffd54f', '#fff59d', '#ffffff', '#ffb300'], sprite: 'fx_star', ring: '#ffd54f' },
  bubblePop: { colors: ['#00acc1', '#b2ebf2', '#ffffff'], sprite: 'fx_bubble', shape: 'circle' },
};
const TOWER_FX_MAX = 12;   // partículas vivas por torre

export function createBattleRenderer({ canvas, engine, arena = {}, towerSkins = [null, null], fieldImage = null, reducedMotion = false, emoteLookup = null, emoteBubbles = false,
  fxPath = (id) => `/torres/dibujos/v1/efectos/${id}.webp`, fieldPainter = null, viewSide = 0, view = null, roleOf = null }) {
  const ctx = canvas.getContext('2d');
  // Online: el invitado (bando 1) dibuja una vista espejo del motor (mirrorView.js) para verse abajo. Con viewSide 0 (todo
  // lo que no es online) se dibuja el motor real, exactamente como antes.
  // 2 vs 2: `view` = vista de un asiento ya construida (mirrorView.createSeatView): se dibuja esa vista (mi equipo abajo) y
  // `roleOf(entidad)` → 'me' | 'mate' | 'team' | 'rival' decide el aro y la barra de vida de cada tropa (azul continuo las
  // mías, verde discontinuo las de mi compañero, rojo las rivales). Sin `view` ni `roleOf`, todo es exactamente como antes.
  const realEngine = view ? (view.real || engine) : engine;
  const mirrored = view ? !!view.mirrored : viewSide === 1;
  if (view) { engine = view; if (!roleOf && typeof view.roleOf === 'function') roleOf = view.roleOf; }
  else if (mirrored) engine = createMirrorView(realEngine);
  if (typeof roleOf !== 'function') roleOf = null;
  const roleLook = (e) => (roleOf ? ROLE_LOOK[roleOf(e)] || null : null);
  // 3.0: `fieldPainter` (Touchdown) pinta el campo en lugar de la imagen de la arena / el campo procedural y añade sus capas
  // (gradas, brillo de zona, efecto de anotación). Sin él, todo es exactamente como antes.
  if (fieldPainter && typeof fieldPainter !== 'function') fieldPainter = null;
  if (fieldPainter && !fieldImage) fieldImage = fieldPainter.fieldImage || null;
  const theme = { primary: '#4caf50', secondary: '#8bc34a', river: '#4fc3f7', ground: '#7cb342', decor: ['trees', 'flowers'], ...(arena.theme || (fieldPainter && fieldPainter.arenaTheme) || {}) };
  const fx = createEffects({ reducedMotion });
  // 2.0: ambiente animado de las arenas nuevas (partículas, niebla, relámpagos, glitch, rayos de luz, cáusticas, decoración viva).
  const ambient = createAmbientLayer({ ambience: arena.theme?.ambience || null, decor: arena.theme?.decor || [], reducedMotion });
  let W = 0; let H = 0; let dpr = 1; let s = 20; let ox = 0; let oy = 0;
  let bg = null; let bgKey = '';
  let preview = null;
  let time = 0; let lastDt = 0;
  const tokenCache = new Map();
  const trails = new Map();
  const spellFlights = [];
  const cakeFlights = [];
  const GIFT_UNITS = new Set(['abeto_regalon']);   // unidades cuyo cake_boost se dibuja como un regalo 
  const PROJECTILE_LOOK = { abeto_regalon: 'gift', arlequin_malabarista: 'ball' };   // solo dibujo (el motor no cambia)
  const BALL_COLORS = [['#ff5252', '#b71c1c'], ['#ffeb3b', '#f57f17'], ['#40c4ff', '#01579b'], ['#69f0ae', '#1b5e20'], ['#e040fb', '#6a1b9a']];
  // Copias teñidas de azul hielo de cada sprite (para las tropas ralentizadas), creadas una vez por imagen.
  const iceCache = new WeakMap();
  function iceTinted(img) {
    let c = iceCache.get(img);
    if (c !== undefined) return c;
    try {
      c = document.createElement('canvas'); c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
      g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(110,200,255,0.8)'; g.fillRect(0, 0, c.width, c.height);
    } catch { c = null; }
    iceCache.set(img, c);
    return c;
  }
  const unsub = [];
  const destroyedRubble = [];

  const X = (x) => ox + x * s;
  const Y = (y) => oy + y * s;
  const S = { ctx, get s() { return s; }, X, Y };

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(2.5, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    W = Math.max(50, r.width); H = Math.max(50, r.height);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    s = Math.min((W - 8) / FIELD_W, (H - 8) / FIELD_H);
    ox = (W - FIELD_W * s) / 2; oy = (H - FIELD_H * s) / 2;
    bgKey = '';
  }

  // ---------- Fondo (campo) ----------
  function buildBackground() {
    const key = `${W}x${H}x${dpr}x${imageReady(fieldImage) ? 1 : 0}${fieldPainter && fieldPainter.bgKey ? `x${fieldPainter.bgKey()}` : ''}`;
    if (key === bgKey && bg) return;
    bgKey = key;
    bg = document.createElement('canvas');
    bg.width = canvas.width; bg.height = canvas.height;
    const g = bg.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Bandas laterales (fuera del campo)
    const side = g.createLinearGradient(0, 0, W, H);
    side.addColorStop(0, shade(theme.primary, -0.55)); side.addColorStop(1, shade(theme.secondary, -0.65));
    g.fillStyle = side; g.fillRect(0, 0, W, H);
    g.globalAlpha = 0.12; g.fillStyle = '#ffffff';
    for (let i = 0; i < 40; i++) { const x = ((i * 97) % 100) / 100 * W; const y = ((i * 57) % 100) / 100 * H; g.beginPath(); g.arc(x, y, 2 + (i % 4), 0, 7); g.fill(); }
    g.globalAlpha = 1;
    const fw = FIELD_W * s; const fh = FIELD_H * s;
    // Marco del campo
    g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 18; g.fillStyle = shade(theme.ground, -0.45); roundRect(g, ox - 6, oy - 6, fw + 12, fh + 12, 14); g.fill(); g.restore();
    g.save(); roundRect(g, ox, oy, fw, fh, 10); g.clip();
    const img = imageReady(fieldImage);
    if (fieldPainter) {
      fieldPainter(g, { X, Y, s, FIELD_W, FIELD_H, image: img, ox, oy, W, H, dpr, field: engine.state?.field || null });
    } else if (img) {
      g.drawImage(img, ox, oy, fw, fh);
    } else {
      drawProceduralField(g);
    }
    // Viñeta suave
    const vg = g.createRadialGradient(ox + fw / 2, oy + fh / 2, fh * 0.3, ox + fw / 2, oy + fh / 2, fh * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.28)');
    g.fillStyle = vg; g.fillRect(ox, oy, fw, fh);
    g.restore();
  }

  function drawProceduralField(g) {
    const ground = theme.ground || '#7cb342';
    const light = shade(ground, 0.1); const dark = shade(ground, -0.06);
    for (let ty = 0; ty < FIELD_H; ty++) for (let tx = 0; tx < FIELD_W; tx++) {
      g.fillStyle = (tx + ty) % 2 ? light : dark;
      g.fillRect(X(tx), Y(ty), s + 0.5, s + 0.5);
    }
    // Bordes de hierba / textura
    g.fillStyle = shade(ground, -0.25);
    g.fillRect(X(0), Y(0), s * 0.5, FIELD_H * s); g.fillRect(X(FIELD_W - 0.5), Y(0), s * 0.5, FIELD_H * s);
    // Caminos
    const path = shade(theme.secondary || ground, 0.35);
    g.strokeStyle = path; g.lineCap = 'round'; g.globalAlpha = 0.55; g.lineWidth = s * 1.3;
    for (const bx of BRIDGES) {
      g.beginPath(); g.moveTo(X(bx), Y(6.5)); g.lineTo(X(bx), Y(25.5)); g.stroke();
    }
    g.beginPath(); g.moveTo(X(3.5), Y(27.5)); g.quadraticCurveTo(X(9), Y(31), X(14.5), Y(27.5)); g.stroke();
    g.beginPath(); g.moveTo(X(3.5), Y(4.5)); g.quadraticCurveTo(X(9), Y(1), X(14.5), Y(4.5)); g.stroke();
    g.globalAlpha = 1;
    // Línea central decorativa / zonas
    g.strokeStyle = 'rgba(255,255,255,0.18)'; g.setLineDash([s * 0.4, s * 0.4]); g.lineWidth = 2;
    g.strokeRect(X(0.5), Y(0.5), (FIELD_W - 1) * s, (FIELD_H - 1) * s); g.setLineDash([]);
    // Río
    const river = theme.river || '#4fc3f7';
    const rg = g.createLinearGradient(0, Y(RIVER_TOP), 0, Y(RIVER_BOTTOM));
    rg.addColorStop(0, shade(river, -0.25)); rg.addColorStop(0.5, river); rg.addColorStop(1, shade(river, -0.25));
    g.fillStyle = shade(ground, -0.35); g.fillRect(X(0), Y(RIVER_TOP - 0.15), FIELD_W * s, (RIVER_BOTTOM - RIVER_TOP + 0.3) * s);
    g.fillStyle = rg; g.fillRect(X(0), Y(RIVER_TOP), FIELD_W * s, (RIVER_BOTTOM - RIVER_TOP) * s);
    g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      const x = 1 + i * 2; const y = RIVER_TOP + 0.5 + (i % 2) * 0.9;
      g.beginPath(); g.moveTo(X(x), Y(y)); g.quadraticCurveTo(X(x + 0.4), Y(y - 0.2), X(x + 0.8), Y(y)); g.stroke();
    }
    // Puentes
    for (const bx of BRIDGES) {
      const x0 = X(bx - 1.15); const w = 2.3 * s; const y0 = Y(RIVER_TOP - 0.55); const h = (RIVER_BOTTOM - RIVER_TOP + 1.1) * s;
      g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 6; g.shadowOffsetY = 3;
      g.fillStyle = '#a1662f'; roundRect(g, x0, y0, w, h, s * 0.25); g.fill(); g.restore();
      g.strokeStyle = '#7a4a1f'; g.lineWidth = Math.max(1, s * 0.06);
      for (let k = 1; k < 6; k++) { const yy = y0 + (h * k) / 6; g.beginPath(); g.moveTo(x0 + 2, yy); g.lineTo(x0 + w - 2, yy); g.stroke(); }
      g.fillStyle = '#6d3f17'; g.fillRect(x0 - s * 0.08, y0, s * 0.22, h); g.fillRect(x0 + w - s * 0.14, y0, s * 0.22, h);
    }
    // Decoración (emojis) por los bordes, determinista
    const decor = (theme.decor || []).map((d) => DECOR_EMOJI[d] || null).filter(Boolean);
    let k = 7;
    const r = () => { k = (k * 16807) % 2147483647; return (k - 1) / 2147483646; };
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const spots = [];
    for (let i = 0; i < 22; i++) {
      const left = i % 2 === 0;
      const x = left ? 0.25 + r() * 0.5 : FIELD_W - 0.25 - r() * 0.5;
      const y = 1 + r() * (FIELD_H - 2);
      if (y > RIVER_TOP - 0.8 && y < RIVER_BOTTOM + 0.8) continue;
      spots.push([x, y]);
    }
    for (let i = 0; i < 8; i++) spots.push([2 + r() * 14, i < 4 ? 13 + r() * 1.4 : 17.6 + r() * 1.4]);
    for (const [x, y] of decor.length ? spots : []) {
      if (Math.abs(x - 3.5) < 1.3 || Math.abs(x - 14.5) < 1.3) continue;
      g.globalAlpha = 0.9; g.fillStyle = '#000'; g.font = `${s * (0.55 + r() * 0.35)}px sans-serif`;
      g.fillText(decor[Math.floor(r() * decor.length)], X(x), Y(y));
    }
    g.globalAlpha = 1;
    // Flores/briznas
    g.fillStyle = 'rgba(255,255,255,0.18)';
    for (let i = 0; i < 120; i++) { const x = r() * FIELD_W; const y = r() * FIELD_H; if (y > RIVER_TOP - 0.2 && y < RIVER_BOTTOM + 0.2) continue; g.fillRect(X(x), Y(y), 2, 2); }
  }

  // ---------- Fichas procedurales (unidad sin sprite) ----------
  function token(e, size) {
    const key = `${e.defId}|${e.side}|${Math.round(size)}|${e.ghost ? 1 : 0}`;
    let c = tokenCache.get(key);
    if (c) return c;
    c = document.createElement('canvas');
    const px = Math.ceil(size * dpr) + 8; c.width = c.height = px;
    const g = c.getContext('2d');
    const r = px / 2 - 3;
    const col = e.ghost ? '#4a2a6a' : (e.color || '#888');
    const grd = g.createRadialGradient(px / 2 - r * 0.3, px / 2 - r * 0.4, r * 0.1, px / 2, px / 2, r);
    grd.addColorStop(0, shade(col, 0.7)); grd.addColorStop(0.6, shade(col, 0.25)); grd.addColorStop(1, shade(col, -0.15));
    g.fillStyle = TEAM[e.side]; g.beginPath(); g.arc(px / 2, px / 2, r, 0, 7); g.fill();
    g.fillStyle = grd; g.beginPath(); g.arc(px / 2, px / 2, r * 0.84, 0, 7); g.fill();
    g.lineWidth = Math.max(1.5, r * 0.06); g.strokeStyle = 'rgba(255,255,255,0.85)'; g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(px / 2 - r * 0.25, px / 2 - r * 0.45, r * 0.35, r * 0.18, -0.5, 0, 7); g.fill();
    g.font = `${r * 1.2}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = r * 0.12; g.shadowOffsetY = r * 0.06;
    g.fillStyle = '#000000';
    g.fillText(e.emoji || '?', px / 2, px / 2 + r * 0.08);
    tokenCache.set(key, c);
    return c;
  }

  // ---------- Torres ----------
  function towerSkinSrc(side, type) {
    const skin = towerSkins[side];
    if (!skin) return null;
    return skin.images?.[type === 'king' ? 'king' : 'princess'] || null;
  }
  function towerImage(side, type) { return imageReady(towerSkinSrc(side, type)); }

  function drawTower(t, x, y) {
    const isKing = t.towerType === 'king';
    const r = t.radius * s;
    const img = towerImage(t.side, t.towerType);
    // sombra
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(x, y + r * 0.55, r * 1.15, r * 0.5, 0, 0, 7); ctx.fill();
    // plataforma de equipo
    ctx.fillStyle = TEAM_DARK[t.side]; ctx.beginPath(); ctx.ellipse(x, y + r * 0.45, r * 1.05, r * 0.48, 0, 0, 7); ctx.fill();
    ctx.fillStyle = TEAM[t.side]; ctx.beginPath(); ctx.ellipse(x, y + r * 0.38, r * 0.98, r * 0.42, 0, 0, 7); ctx.fill();
    const flash = t.hitFlash || 0;
    const recoil = (t.attackAnim || 0) * r * 0.05;
    if (img) {
      const h = r * 2.9; const w = h * (img.width / img.height || 1);
      ctx.drawImage(img, x - w / 2, y - h * 0.78 + recoil, w, h);
      if (flash > 0.05) { ctx.globalAlpha = flash * 0.4; ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(img, x - w / 2, y - h * 0.78, w, h); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
    } else {
      // Torre procedural
      const bw = r * (isKing ? 1.5 : 1.3); const bh = r * (isKing ? 1.35 : 1.9);
      const stone = shade(theme.secondary || '#9e9e9e', -0.1);
      const bodyTop = y - bh + r * 0.35 + recoil;
      const bodyG = ctx.createLinearGradient(x - bw / 2, 0, x + bw / 2, 0);
      bodyG.addColorStop(0, '#cfd8dc'); bodyG.addColorStop(0.5, '#eceff1'); bodyG.addColorStop(1, '#90a4ae');
      ctx.fillStyle = bodyG; roundRect(ctx, x - bw / 2, bodyTop, bw, bh, r * 0.18); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1.5;
      for (let i = 1; i < 4; i++) { const yy = bodyTop + (bh * i) / 4; ctx.beginPath(); ctx.moveTo(x - bw / 2, yy); ctx.lineTo(x + bw / 2, yy); ctx.stroke(); }
      // almenas
      ctx.fillStyle = '#b0bec5';
      const n = isKing ? 5 : 4;
      for (let i = 0; i < n; i++) { const cw = bw / (n * 2 - 1); ctx.fillRect(x - bw / 2 + i * 2 * cw, bodyTop - r * 0.22, cw, r * 0.26); }
      // tejado / bandera de color de equipo
      ctx.fillStyle = TEAM[t.side];
      ctx.beginPath(); ctx.moveTo(x - bw * 0.42, bodyTop - r * 0.2); ctx.lineTo(x, bodyTop - r * (isKing ? 0.75 : 0.95)); ctx.lineTo(x + bw * 0.42, bodyTop - r * 0.2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = shade(stone, 0.3); ctx.fillRect(x - r * 0.18, bodyTop + bh * 0.35, r * 0.36, r * 0.5); // ventana
      ctx.fillStyle = TEAM_DARK[t.side]; ctx.fillRect(x - r * 0.12, bodyTop + bh * 0.4, r * 0.24, r * 0.4);
      if (flash > 0.05) { ctx.globalAlpha = flash * 0.45; ctx.fillStyle = '#ffffff'; roundRect(ctx, x - bw / 2, bodyTop, bw, bh, r * 0.18); ctx.fill(); ctx.globalAlpha = 1; }
    }
    if (isKing && !t.kingActive && t.side === 1) {
      ctx.font = `${r * 0.55}px sans-serif`; ctx.fillStyle = '#000'; ctx.globalAlpha = 0.6 + Math.sin(time * 3) * 0.3;
      ctx.fillStyle = '#ffffff'; ctx.fillText('Zzz', x + r * 0.9, y - r * 1.6 + Math.sin(time * 2) * 3); ctx.globalAlpha = 1;
    }
    if (t.statuses.freeze) { ctx.fillStyle = 'rgba(129,212,250,0.45)'; ctx.beginPath(); ctx.arc(x, y - r * 0.4, r * 1.1, 0, 7); ctx.fill(); }
    towerSkinFx(t);
    // Con arte de torre, los pies van dentro de la corona/balcón (no sobre el tejado) para que parezca que defiende desde ella.
    if (t.troopId) drawTowerTroop(t, x, y - r * (img ? 1.5 : 1.62) + recoil);
  }

  // ---------- Partículas del aspecto de torre (battleFx: humo, ascuas, copos, estrellas, ojos...) ----------
  // En coordenadas de campo. Máx. TOWER_FX_MAX vivas por torre; nada con «reducir animaciones» ni en torres destruidas.
  const towerParts = [];
  const towerEmit = new Map();
  const PROC_FX = { fx_smoke: 'rgba(236,239,241,', fx_steam: 'rgba(255,255,255,', fx_firefly: 'rgba(255,245,157,' };
  function towerSkinFx(t) {
    if (reducedMotion) return;
    const fxd = towerSkins[t.side]?.battleFx;
    if (!fxd) return;
    const r = t.radius;
    const topY = t.y - r * 2.25;
    if (fxd.anchor === 'eyes') {
      // Ojos que parpadean (torre robótica): dos destellos en la parte alta.
      const blink = (Math.sin(time * 2.2 + t.id) > 0.92) ? 0.1 : 1;
      const ey = Y(topY + r * 0.75); const ex = X(t.x); const er = Math.max(2, r * s * 0.09);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.85 * blink;
      for (const dx of [-0.22, 0.22]) { const g = ctx.createRadialGradient(ex + dx * r * s, ey, 0, ex + dx * r * s, ey, er * 3); g.addColorStop(0, '#ff5252'); g.addColorStop(1, 'rgba(255,82,82,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ex + dx * r * s, ey, er * 3, 0, 7); ctx.fill(); }
      ctx.restore();
      return;
    }
    if (!fxd.particle) return;
    let e = towerEmit.get(t.id);
    if (!e) { e = { acc: Math.random(), alive: 0 }; towerEmit.set(t.id, e); }
    e.acc += (fxd.rate || 1) * lastDt;
    while (e.acc >= 1) {
      e.acc -= 1;
      if (e.alive >= TOWER_FX_MAX) break;
      const top = fxd.anchor === 'top';
      const smoke = fxd.particle === 'fx_smoke' || fxd.particle === 'fx_steam';
      e.alive++;
      towerParts.push({ owner: e, id: fxd.particle, src: PROC_FX[fxd.particle] ? null : fxPath(fxd.particle),
        x: t.x + (Math.random() - 0.5) * r * (top ? 0.5 : 2.2), y: top ? topY : t.y - Math.random() * r * 2.2,
        vx: (Math.random() - 0.5) * 0.25, vy: top ? -(0.6 + Math.random() * 0.5) : -(0.1 + Math.random() * 0.25),
        life: smoke ? 1.8 : 1.4 + Math.random() * 0.6, t: 0, size: r * (smoke ? 0.55 : 0.42) * (0.7 + Math.random() * 0.5), grow: smoke ? 2.2 : 1, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 2,
        additive: fxd.particle === 'fx_ember' || fxd.particle === 'fx_golden_flame' || fxd.particle === 'fx_sparkle' || fxd.particle === 'fx_star' });
    }
  }
  /** Ráfaga de partículas con sprite (explosiones temáticas de torre). */
  function spriteBurst(x, y, id, n, { speed = 3, up = 2.5, life = 1.2, size = 0.45, gravity = 3 } = {}) {
    if (reducedMotion) n = Math.ceil(n / 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2; const sp = speed * (0.4 + Math.random() * 0.6);
      towerParts.push({ owner: null, id, src: PROC_FX[id] ? null : fxPath(id), x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6 - up, g: gravity, life: life * (0.7 + Math.random() * 0.5), t: 0,
        size: size * (0.7 + Math.random() * 0.6), grow: 1, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 6, additive: id === 'fx_ember' || id === 'fx_golden_flame' || id === 'fx_sparkle' || id === 'fx_star' });
    }
  }
  function drawTowerParts(dt) {
    if (!towerParts.length) return;
    let w = 0;
    for (let i = 0; i < towerParts.length; i++) {
      const p = towerParts[i];
      p.t += dt;
      if (p.t >= p.life) { if (p.owner) p.owner.alive--; continue; }
      p.vy += (p.g || 0) * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      towerParts[w++] = p;
      const k = p.t / p.life;
      const a = Math.min(1, k * 6) * (1 - k);
      const sz = p.size * (1 + (p.grow - 1) * k) * s;
      const x = X(p.x); const y = Y(p.y);
      const img = p.src ? imageReady(p.src) : null;
      ctx.globalAlpha = a;
      if (p.additive) ctx.globalCompositeOperation = 'lighter';
      if (img) { ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot); ctx.drawImage(img, -sz / 2, -sz / 2, sz, sz); ctx.restore(); }
      else {
        const base = PROC_FX[p.id] || 'rgba(255,255,255,';
        const g = ctx.createRadialGradient(x, y, 0, x, y, sz / 2); g.addColorStop(0, `${base}0.8)`); g.addColorStop(1, `${base}0)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, sz / 2, 0, 7); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    towerParts.length = w;
    ctx.globalAlpha = 1;
  }

  // ---------- Tropa de torre (sobre las torres laterales) ----------
  // Rival (arriba): vista de frente (artFront, mira hacia abajo). Jugador (abajo): de espaldas (artBack, mira hacia arriba).
  // Si falta la imagen se usa la otra vista y, si tampoco está, una ficha con su emoji. Balanceo suave en reposo y
  // embestida + destello al disparar (sin movimiento con «reducir animaciones»: solo el destello).
  const troopTokens = new Map();
  function troopToken(t, px) {
    const key = `${t.troopId}|${t.side}|${Math.round(px)}`;
    let c = troopTokens.get(key);
    if (c) return c;
    c = token({ defId: `troop_${t.troopId}`, side: t.side, emoji: t.troopEmoji, color: t.troopColor }, px);
    troopTokens.set(key, c);
    return c;
  }
  function drawTowerTroop(t, x, feetY) {
    const r = t.radius * s;
    const art = t.troopArt || {};
    const img = imageReady(t.side === 1 ? art.front : art.back) || imageReady(t.side === 1 ? art.back : art.front);
    const hgt = r * 1.75;
    const aa = t.attackAnim || 0;
    let offX = 0; let offY = 0; let sc = 1;
    if (!reducedMotion) {
      offY = Math.sin(time * 2.6 + t.id * 1.3) * r * 0.045;
      if (aa > 0) {
        const tg = t.targetId != null ? byIdFrame.get(t.targetId) : null;
        let dx = 0; let dy = t.side === 0 ? -1 : 1;
        if (tg) { const len = Math.hypot(tg.x - t.x, tg.y - t.y) || 1; dx = (tg.x - t.x) / len; dy = (tg.y - t.y) / len; }
        const k = aa * aa;
        offX += dx * k * r * 0.18; offY += dy * k * r * 0.12; sc = 1 + k * 0.08;
      }
    }
    // sombrita a los pies
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(x, feetY, r * 0.42, r * 0.14, 0, 0, 7); ctx.fill();
    ctx.save();
    ctx.translate(x + offX, feetY + offY);
    ctx.scale(sc, sc);
    if (img) {
      const w = hgt * (img.width / img.height || 1);
      ctx.drawImage(img, -w / 2, -hgt, w, hgt);
      if (aa > 0.05) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = aa * 0.45; ctx.drawImage(img, -w / 2, -hgt, w, hgt); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
    } else {
      const tsz = hgt * 0.78;
      ctx.drawImage(troopToken(t, tsz), -tsz / 2 - 4 / dpr, -tsz - 4 / dpr, tsz + 8 / dpr, tsz + 8 / dpr);
      if (aa > 0.05) { ctx.globalAlpha = aa * 0.5; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -tsz / 2, tsz / 2, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
    }
    ctx.restore();
    // Chef de las Tablas: la tarta está lista (esperando a una tropa amiga cerca).
    if (t.cakeReady) {
      const p = reducedMotion ? 1 : 1 + Math.sin(time * 5) * 0.12;
      ctx.font = `${r * 0.55 * p}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#000';
      
    }
  }

  function drawRubble(t) {
    const x = X(t.x); const y = Y(t.y); const r = t.radius * s;
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(x, y + r * 0.4, r * 1.1, r * 0.5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#78909c';
    for (let i = 0; i < 7; i++) { const a = i * 0.9 + t.id; ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.3, r * (0.22 + (i % 3) * 0.07), 0, 7); ctx.fill(); }
    ctx.fillStyle = TEAM_DARK[t.side]; ctx.fillRect(x - 2, y - r * 0.9, 3, r * 0.8);
    ctx.fillStyle = '#9e9e9e'; ctx.beginPath(); ctx.moveTo(x + 1, y - r * 0.9); ctx.lineTo(x + r * 0.5, y - r * 0.75); ctx.lineTo(x + 1, y - r * 0.6); ctx.fill();
  }

  // ---------- Unidades ----------
  function unitSize(e) {
    const baseR = (e.radius ?? e.def?.stats?.radius ?? 0.45) * s;
    if (e.kind === 'boss') return baseR * 2.5;
    if (e.kind === 'building' || e.def?.type === 'building') return Math.max(s * 1.8, baseR * 2.6);
    return Math.max(s * 1.5, baseR * 3.3);
  }
  // ---------- Estado visual por unidad (solo render; el motor no se toca) ----------
  // Orientación: vista de espaldas (back) cuando la unidad avanza/ataca hacia ARRIBA de la pantalla, de frente cuando va hacia
  // abajo. El volteo horizontal respeta la orientación nativa del sprite (`spriteFacing` / `spriteBackFacing`).
  const unitVis = new Map();
  let byIdFrame = new Map();
  const VIEW_HOLD = 0.3;   // s mínimos entre cambios de vista (evita parpadeo)
  function visOf(e) {
    let v = unitVis.get(e.id);
    if (!v) {
      v = { mvx: 0, mvy: 0, back: e.side === 0 && e.kind === 'unit', faceX: e.dirX || (e.side === 0 ? 1 : -1), hold: 0,
        phase: (e.id * 1.7) % 6.28, walk: 0, born: time, landed: !(e.deployTimer > 0), seenDeploy: e.deployTimer > 0 };
      unitVis.set(e.id, v);
    }
    return v;
  }
  const nativeFacing = (f) => (f === 'left' ? -1 : f === 'right' ? 1 : 0);
  function updateVis(e, v, dt) {
    // Velocidad suavizada a partir del desplazamiento del último tick.
    const k = 1 - Math.exp(-dt * 10);
    const dx = e.x - (e.px ?? e.x); const dy = e.y - (e.py ?? e.y);
    v.mvx += (dx - v.mvx) * k; v.mvy += (dy - v.mvy) * k;
    v.hold = Math.max(0, v.hold - dt);
    let ax = 0; let ay = 0;
    const t = e.attacking && e.targetId != null ? byIdFrame.get(e.targetId) : null;
    if (t) { ax = t.x - e.x; ay = t.y - e.y; } else if (e.moving) { ax = v.mvx; ay = v.mvy; }
    const len = Math.hypot(ax, ay);
    if (len > 1e-4) {
      const nx = ax / len; const ny = ay / len;
      v.dirX = nx; v.dirY = ny;
      if (nx > 0.2) v.faceX = 1; else if (nx < -0.2) v.faceX = -1;
      if (v.hold <= 0) {
        // Hacia abajo o claramente de lado → de frente (los sprites frontales son 3/4 y se voltean hacia el objetivo).
        if (v.back && (ny > 0.35 || Math.abs(nx) > 0.88)) { v.back = false; v.hold = VIEW_HOLD; } else if (!v.back && ny < -0.5) { v.back = true; v.hold = VIEW_HOLD; }
      }
    }
    // Ciclo de paso: velocidad de zancada según la velocidad real de la unidad.
    const moving = e.moving && !e.attacking;
    v.walk += ((moving ? 1 : 0) - v.walk) * Math.min(1, dt * 8);
    if (moving) v.phase += dt * (4.5 + (e.speed || 1) * 5) * Math.max(0.3, e.lastSpeedFactor ?? 1);
  }
  // Sombra suave precalculada (degradado radial) que se escala por unidad.
  let shadowTex = null;
  function getShadowTex() {
    if (shadowTex) return shadowTex;
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.32)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); shadowTex = c; return c;
  }
  // Elige sprite (frente/espaldas) y el volteo horizontal.
  function pickSprite(e, v) {
    const d = e.def || {};
    const isUnit = e.kind === 'unit';
    let img = null; let native = 0; let back = false;
    if (isUnit && v.back && d.spriteBack) {
      img = imageReady(d.spriteBack);
      if (img) { back = true; native = nativeFacing(d.spriteBackFacing); }
    } else if (d.spriteBack) getImage(d.spriteBack); // precarga
    if (!img) { img = imageReady(d.sprite); native = d.spriteFacing ? nativeFacing(d.spriteFacing) : 1; }
    const want = isUnit || e.kind === 'boss' ? v.faceX : (e.dirX || 1);
    const flip = native !== 0 && want !== native ? -1 : 1;
    return { img, flip, back };
  }
  const dying = [];
  const easeOutBack = (k) => { const c = 1.7; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };

  // ---------- Animaciones de cartas 1.1.0 (pistas `anim` del contenido) ----------
  // Aparición según def.anim.spawn: k = 0..1 durante el despliegue (o 0,4 s si se invoca sin despliegue).
  // Devuelve { drop (casillas que «cae»), sx, sy, alpha, offX, offY (px) }. Pista desconocida → null (caída por defecto).
  const SPAWN_STYLE = {
    dropIn: null,
    swarmIn: (k) => ({ sx: 0.3 + 0.7 * easeOutBack(k), sy: 0.3 + 0.7 * easeOutBack(k), offY: -(1 - k) * s * 0.8, alpha: Math.min(1, k * 2) }),
    fanfareBurst: (k) => ({ drop: (1 - k) * (1 - k) * 0.8, sx: 0.9 + 0.1 * easeOutBack(k), sy: 0.9 + 0.1 * easeOutBack(k) }),
    burrowUp: (k) => ({ sx: 0.9 + 0.1 * k, sy: Math.max(0.05, easeOutBack(k)), alpha: Math.min(1, 0.2 + k) }),
    sproutGrow: (k) => { const q = 0.15 + 0.85 * easeOutBack(k); return { sx: q, sy: q }; },
    sparkPop: (k) => { const q = 0.2 + 0.8 * easeOutBack(Math.min(1, k * 1.4)); return { sx: q, sy: q }; },
    slideIn: (k) => ({ offX: (1 - k) * (1 - k) * s * 2.2 * (k < 1 ? 1 : 0), alpha: Math.min(1, k * 3) }),
    groundStomp: (k) => ({ drop: k < 0.5 ? (1 - k * 2) * (1 - k * 2) * 1.2 : 0, sx: 1, sy: 1 }),
    teleportIn: (k) => ({ sx: 0.25 + 0.75 * k, sy: 1.6 - 0.6 * k, alpha: (Math.sin(k * 40) > -0.3 ? 1 : 0.35) * Math.min(1, 0.3 + k) }),
    sandSwirl: (k) => ({ sx: 0.6 + 0.4 * k, sy: 0.6 + 0.4 * k, alpha: k }),
    fadeIn: (k) => ({ alpha: k }),
    mirrorShatterIn: (k) => ({ sx: 0.8 + 0.2 * easeOutBack(k), sy: 0.8 + 0.2 * easeOutBack(k), alpha: Math.min(1, k * 1.5) }),
    diveIn: (k) => ({ drop: (1 - k) * (1 - k) * 2.5, offX: -(1 - k) * (1 - k) * s * 2, alpha: Math.min(1, k * 3) }),
    cloudPuffIn: (k) => ({ sx: 0.5 + 0.5 * easeOutBack(k), sy: 0.5 + 0.5 * easeOutBack(k), alpha: Math.min(1, k * 1.6) }),
    constellationDraw: (k) => ({ alpha: k * k, sx: 0.85 + 0.15 * k, sy: 0.85 + 0.15 * k }),
    screechIn: (k) => ({ offY: (1 - k) * (1 - k) * s * 2.5, alpha: Math.min(1, k * 3) }),
    sunbeamDescend: (k) => ({ drop: (1 - k) * 1.5, alpha: Math.min(1, 0.2 + k) }),
    ...spawnStyles2_0(() => s),
  };
  // Partículas de aparición (una vez por unidad, al empezar). Con movimiento reducido: pocas partículas y sin temblor.
  const SPAWN_FX = {
    swarmIn: (x, y) => fx.burst(x, y - 0.5, { count: 10, colors: ['#ffeb3b', '#212121', '#fff59d'], speed: 2.5, life: 0.6, size: 0.12, shape: 'circle' }),
    fanfareBurst: (x, y) => { fx.burst(x, y - 0.8, { count: 18, colors: ['#ffd54f', '#ffffff', '#ff8a65'], speed: 4, life: 0.8, size: 0.2, shape: 'star' }); fx.ring(x, y, { radius: 1.6, color: '#ffd54f', life: 0.5, width: 0.12 }); },
    burrowUp: (x, y) => fx.burst(x, y, { count: 12, colors: ['#8d6e63', '#a1887f', '#6d4c41'], speed: 2.5, life: 0.6, size: 0.18, shape: 'rect', up: 3, gravity: 9 }),
    sproutGrow: (x, y) => fx.burst(x, y - 0.3, { count: 12, colors: ['#66bb6a', '#a5d6a7', '#2e7d32'], speed: 2, life: 0.8, size: 0.18, shape: 'rect', up: 2, gravity: 4 }),
    sparkPop: (x, y) => fx.burst(x, y - 0.4, { count: 14, colors: ['#ffab40', '#ffee58', '#ffffff'], speed: 3.5, life: 0.45, size: 0.1, shape: 'star', glow: true }),
    slideIn: (x, y) => fx.burst(x + 1.5, y, { count: 10, colors: ['#e1f5fe', '#ffffff', '#b3e5fc'], speed: 1.8, life: 0.6, size: 0.3, shape: 'smoke' }),
    groundStomp: (x, y) => fx.burst(x, y - 0.8, { count: 8, colors: ['#e3f2fd', '#ffffff'], speed: 1.2, life: 0.6, size: 0.2, shape: 'star' }),
    teleportIn: (x, y) => fx.burst(x, y - 0.6, { count: 14, colors: ['#18ffff', '#84ffff', '#ffffff'], speed: 2.2, life: 0.5, size: 0.12, shape: 'rect' }),
    sandSwirl: (x, y) => { for (let i = 0; i < 3; i++) fx.burst(x, y - 0.3, { count: 5, colors: ['#ffe082', '#ffca28', '#d7ccc8'], speed: 2.4, life: 0.8, size: 0.12, shape: 'circle', angle: i * 2.1, spread: 1.2, up: 1.5 }); },
    fadeIn: (x, y) => fx.burst(x, y - 0.5, { count: 6, colors: ['#e1bee7', '#ffffff'], speed: 0.8, life: 0.8, size: 0.35, shape: 'smoke' }),
    mirrorShatterIn: (x, y) => fx.burst(x, y - 0.6, { count: 16, colors: ['#e1f5fe', '#b3e5fc', '#ffffff', '#ce93d8'], speed: 3.5, life: 0.6, size: 0.18, shape: 'rect' }),
    diveIn: (x, y) => fx.burst(x - 1, y - 2, { count: 8, colors: ['#ffffff', '#bbdefb'], speed: 2, life: 0.5, size: 0.14, shape: 'rect' }),
    cloudPuffIn: (x, y) => fx.burst(x, y - 0.9, { count: 14, colors: ['#ffffff', '#eceff1', '#e3f2fd'], speed: 2, life: 0.9, size: 0.5, shape: 'smoke' }),
    constellationDraw: (x, y) => { fx.burst(x, y - 1, { count: 20, colors: ['#ffffff', '#b388ff', '#82b1ff', '#fff59d'], speed: 3, life: 1, size: 0.18, shape: 'star', glow: true }); fx.ring(x, y - 0.6, { radius: 2, color: '#b388ff', life: 0.8, width: 0.08 }); },
    screechIn: (x, y) => fx.burst(x, y + 1, { count: 10, colors: ['#9e9e9e', '#e0e0e0', '#ffffff'], speed: 2, life: 0.6, size: 0.35, shape: 'smoke' }),
    sunbeamDescend: (x, y) => { fx.beam(x, y - 7, x, y - 0.2, { kind: 'straight', color: 'rgba(255,213,79,0.85)', life: 0.6, width: 0.45 }); fx.burst(x, y - 0.6, { count: 14, colors: ['#ffd54f', '#fff59d', '#ffffff'], speed: 2.5, life: 0.8, size: 0.16, shape: 'star' }); },
    ...spawnFx2_0(fx),
  };
  // Ataque según def.anim.attack: «golpe» (aplasta más y levanta polvo), «embestida» (más alcance) o «disparo» (destello).
  const ATTACK_KIND = { branchSlam: 'slam', doubleFistSlam: 'slam', tailSlap: 'slam', flipperSlap: 'slam', ramHit: 'lunge', dartPeck: 'lunge',
    booLunge: 'lunge', tailStrike: 'lunge', swordSwing: 'lunge', laserShot: 'shot', pierceShot: 'shot', sunBolt: 'shot', mirrorBeam: 'shot',
    featherBolt: 'shot', starBreath: 'shot', selfExplode: 'lunge', ...ATTACK_KIND_2_0 };
  const ATTACK_COLORS = { laserShot: ['#18ffff', '#ffffff'], pierceShot: ['#ffd54f', '#fff8e1'], sunBolt: ['#ffca28', '#fff59d'], mirrorBeam: ['#ce93d8', '#e1f5fe'],
    featherBolt: ['#90caf9', '#ffffff'], starBreath: ['#b388ff', '#fff59d', '#ffffff'], tailStrike: ['#c0ca33', '#00bfa5'], dartPeck: ['#ffeb3b', '#ffffff'], ...ATTACK_COLORS_2_0 };
  const POLY_FALLBACK = { defId: 'calabacita', emoji: '?', color: '#ff9800' };

  function drawUnit(e, x, y, dt) {
    const own = e.side === 0;
    // Trampa armada del rival: invisible (solo la ve su dueño, al 40 %).
    if (e.trapArmed && !own) return;
    const isBoss = e.kind === 'boss';
    const isUnit = e.kind === 'unit';
    const baseR = e.radius * s;
    const deploying = e.deployTimer > 0;
    const dk = e.deployTotal ? 1 - e.deployTimer / e.deployTotal : 1;
    const v = visOf(e);
    updateVis(e, v, dt);
    // 2.0: bajo tierra (Excavador, Leviatán): solo un montículo/aleta que avanza; el rival no ve la barra de vida.
    if (e.burrowed) { drawBurrowed(ctx, e, x, y, s, time, reducedMotion, fx, own, TEAM[e.side]); return; }
    // 2.0 (Bobina Sorpresa escondida): solo la trampilla, la ven los dos; el rival no ve su vida y el dueño, al 40 %.
    if (e.popHidden) {
      const hr = Math.max(0.5, e.radius || 0.6) * s;
      drawHatch(ctx, x, y + s * 0.15, hr, 0, TEAM[e.side], time, reducedMotion);
      if (own) { ctx.save(); ctx.globalAlpha = 0.4; drawHpBar(e, x, y - hr * 0.9, Math.max(s * 0.9, hr * 1.8), true); ctx.restore(); }
      return;
    }
    // 2.0 «a cualquier sitio»: el Mapache cae en paracaídas (intocable): solo el paracaídas y su sombra.
    if (e.drop) {
      v.customSpawn = true;   // al tocar suelo no repite la caída por defecto
      drawParachute(ctx, e, x, y, s, time, reducedMotion, imageReady(e.drop.sprite) || imageReady(e.def?.sprite),
        (fx0, fy0, sz) => ctx.drawImage(token(e, sz), fx0 - sz / 2, fy0 - sz / 2, sz, sz));
      return;
    }
    const look2 = unitLook2_0(e, own, engine.state.time, time, reducedMotion);
    const air = e.air;
    const size = unitSize(e) * (e.powered ? 1.18 : 1);
    const anim = !reducedMotion;
    // --- Aparición: cae desde arriba estirado, aplasta al tocar suelo y levanta un anillo de polvo.
    let drop = 0; let spSX = 1; let spSY = 1;
    let spAlpha = 1; let spOffX = 0; let spOffY = 0;
    const spawnHint = e.def?.anim?.spawn;
    const spawnStyle = spawnHint ? SPAWN_STYLE[spawnHint] : null;
    if (!v.spawnFxDone) {
      v.spawnFxDone = true;
      if (spawnHint && SPAWN_FX[spawnHint] && time - v.born < 0.2) SPAWN_FX[spawnHint](e.x, e.y);
    }
    if (spawnStyle && anim && (deploying || time - v.born < 0.4)) {
      const k = deploying ? Math.max(0, Math.min(1, dk)) : Math.max(0, Math.min(1, (time - v.born) / 0.4));
      const r = spawnStyle(k) || {};
      drop = r.drop || 0; spSX = r.sx ?? 1; spSY = r.sy ?? 1; spAlpha = Math.max(0, Math.min(1, r.alpha ?? 1));
      spOffX = (r.offX || 0) * (e.side === 0 ? 1 : -1); spOffY = (r.offY || 0) * (e.side === 0 ? 1 : -1);
      if (!deploying && !v.landed) v.landed = true;
      if (deploying || k < 1) v.customSpawn = true;
    }
    if (v.customSpawn && !deploying && !v.landed2) {
      v.landed2 = true; v.landed = true;
      if (spawnHint === 'groundStomp') { fx.ring(e.x, e.y, { radius: 2.4, color: '#e3f2fd', life: 0.5, width: 0.2 }); fx.burst(e.x, e.y, { count: 14, colors: ['#ffffff', '#e3f2fd', '#b3e5fc'], speed: 4, life: 0.6, size: 0.3, shape: 'smoke' }); fx.shake(0.6, 0.3); }
    }
    if (v.customSpawn) { /* animación propia de la carta: sin la caída por defecto */ }
    else if (deploying || v.seenDeploy) {
      if (deploying && dk < 0.3) { const q = dk / 0.3; drop = anim ? 1 - q * q : 0; /* cae acelerando */ if (anim) { spSY = 1.12; spSX = 0.9; } }
      else if (!v.landed) {
        v.landed = true;
        const fxX = (x - ox) / s; const fxY = (y - oy) / s;
        if (!air) {
          fx.ring(fxX, fxY, { radius: Math.max(0.9, e.radius * 2.4), color: 'rgba(255,255,255,0.85)', life: 0.4, width: 0.1 });
          fx.burst(fxX, fxY, { count: 6, colors: ['#e8dcc8', '#d7ccc8', '#ffffff'], speed: 2.2, life: 0.45, size: 0.22, shape: 'smoke' });
        }
        v.landT = time;
      }
      if (anim && v.landT != null) {
        const lk = (time - v.landT) / 0.32;
        if (lk < 1) { const sq = Math.sin(lk * Math.PI) * (1 - lk) * 0.55; spSY = 1 - sq * 0.45; spSX = 1 + sq * 0.4; }
      }
    } else if (anim && isUnit) {
      // Unidades invocadas sin despliegue: pequeño "pop".
      const pk = (time - v.born) / 0.25;
      if (pk < 1) { const sc = 0.4 + 0.6 * easeOutBack(Math.max(0, pk)); spSX *= sc; spSY *= sc; }
    }
    // --- Paso / respiración
    let bob = 0; let tilt = 0; let swayX = 0;
    let sx = spSX; let sy = spSY;
    if (anim && isUnit) {
      const w = v.walk; const ph = v.phase;
      if (air) bob = Math.sin(time * 3 + e.id) * s * 0.07 + w * Math.abs(Math.sin(ph)) * s * 0.03;
      else bob = w * Math.abs(Math.sin(ph)) * s * 0.09;
      tilt = w * Math.sin(ph) * (air ? 0.04 : 0.075);
      swayX = w * Math.sin(ph) * s * 0.03;
      const foot = w * (1 - Math.abs(Math.sin(ph))) * 0.05;  // ligero aplastamiento al apoyar el pie
      const breathe = (1 - w) * Math.sin(time * 2.4 + e.id * 0.7) * 0.022;
      sy *= 1 - foot + breathe; sx *= 1 + foot * 0.6 - breathe * 0.5;
      const ms = MOVE_STYLE_2_0[e.def?.anim?.move];
      if (ms) { bob *= ms.bob; tilt *= ms.tilt; if (ms.squash) { const q = w * Math.sin(ph * 0.5) ** 2 * ms.squash; sx *= 1 + q; sy *= 1 - q; } }
    } else if (anim && isBoss) {
      const breathe = Math.sin(time * 1.8 + e.id) * 0.018; sy *= 1 + breathe; sx *= 1 - breathe * 0.5;
    } else if (air) bob = 0;
    // --- Ataque: anticipación (encogerse y echarse atrás) + embestida hacia el objetivo (x e y) o retroceso si es a distancia.
    const ranged = !!(e.projectile && e.range > 1.6);
    const ddx = v.dirX ?? (e.dirX || 1); const ddy = v.dirY ?? 0;
    let offX = 0; let offY = 0;
    if (anim && (isUnit || isBoss) && e.attacking && e.hitSpeed > 0 && e.attackCd != null) {
      const wind = Math.max(0, Math.min(1, 1 - e.attackCd / Math.min(0.28, e.hitSpeed * 0.4)));
      if (wind > 0 && !(e.attackAnim > 0.05)) {
        sy *= 1 - wind * 0.1; sx *= 1 + wind * 0.08;
        offX -= ddx * wind * s * 0.08; offY -= ddy * wind * s * 0.08;
      }
    }
    const aa = e.attackAnim || 0;
    if (aa > 0) {
      const k = aa * aa;
      if (ranged) { offX -= ddx * k * s * 0.12; offY -= ddy * k * s * 0.12; sy *= 1 + k * 0.05; }
      else {
        const ak = ATTACK_KIND[e.def?.anim?.attack];
        const reach = (anim ? 0.3 : 0.15) * (ak === 'lunge' ? 1.35 : ak === 'slam' ? 0.6 : 1);
        offX += ddx * k * s * reach; offY += ddy * k * s * reach;
        if (ak === 'slam' && anim) { sx *= 1 + k * 0.14; sy *= 1 - k * 0.2; } else { sx *= 1 + k * 0.06; sy *= 1 - k * 0.08; }
      }
    }
    // --- Golpe recibido: pequeño temblor
    const hf = e.hitFlash || 0;
    if (anim && v.wiggleT != null && time - v.wiggleT < 0.7) { const wk = 1 - (time - v.wiggleT) / 0.7; tilt += Math.sin(time * 28) * 0.12 * wk; }
    if (anim && hf > 0.05 && !isBoss) { offX += Math.sin(time * 55 + e.id) * hf * s * 0.06; tilt += Math.sin(time * 40 + e.id) * hf * 0.06; }

    if (look2.scale !== 1) { sx *= look2.scale; sy *= look2.scale; }
    const lift = (air ? s * 0.9 : 0) + look2.lift * s;
    // Sombra (las aéreas: más pequeña y clara, en el suelo, bajo la unidad)
    const sh = getShadowTex();
    const shW = baseR * (air ? 1.6 : 2.3) * (air ? 1 - bob / (s * 0.6) * 0.15 : 1) * (1 - drop * 0.5);
    const shH = shW * 0.42;
    const shY = y + baseR * (air ? 0.55 : 0.3);
    ctx.globalAlpha = (air ? 0.55 : 0.85) * (1 - drop * 0.6);
    ctx.drawImage(sh, x - shW / 2 + offX * 0.3, shY - shH / 2, shW, shH);
    ctx.globalAlpha = 1;
    if (!e.isClone) {
      const rl = roleLook(e);
      ctx.strokeStyle = rl ? rl.color : TEAM[e.side]; ctx.lineWidth = Math.max(2, s * (rl ? 0.1 : 0.08)); ctx.globalAlpha = 0.85;
      if (rl && rl.dash) ctx.setLineDash([Math.max(4, s * 0.24), Math.max(3, s * 0.16)]);
      ctx.beginPath(); ctx.ellipse(x, y + baseR * 0.32, baseR * 0.95, baseR * 0.4, 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
      if (rl && rl.dash) ctx.setLineDash([]);
    }
    // aura potenciada
    if (e.powered) {
      ctx.save(); ctx.globalAlpha = reducedMotion ? 0.6 : 0.55 + Math.sin(time * 6) * 0.2;
      const gg = ctx.createRadialGradient(x, y - lift, baseR * 0.3, x, y - lift, baseR * 1.8);
      gg.addColorStop(0, 'rgba(255,220,80,0.9)'); gg.addColorStop(1, 'rgba(255,200,0,0)');
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(x, y - lift - baseR * 0.4, baseR * 1.8, 0, 7); ctx.fill();
      ctx.globalAlpha = 1; ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = Math.max(2.5, s * 0.1); ctx.beginPath(); ctx.ellipse(x, y + baseR * 0.32, baseR * 1.2, baseR * 0.52, 0, 0, 7); ctx.stroke(); ctx.restore();
    }
    drawUnder2_0(ctx, e, x, y, s, time, reducedMotion, engine.state.time);
    drawUnderBuildings(ctx, e, x, y, s, time, reducedMotion, TEAM[e.side]);
    drawUnderAnywhere(ctx, e, x, y, s, time, reducedMotion, X, Y);
    // temporizador de despliegue
    if (deploying) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = Math.max(2, s * 0.08);
      ctx.beginPath(); ctx.arc(x, y + baseR * 0.3, baseR * 0.7, -Math.PI / 2, -Math.PI / 2 + dk * Math.PI * 2); ctx.stroke();
    }
    // Transformada en calabacita (Calabaza hechizada): se dibuja la ficha/sprite de la calabacita.
    const poly = e.statuses?.polymorph > 0;
    const polyDef = poly ? (engine.defOf?.(e.polymorphInto || 'calabacita') || null) : null;
    const { img, flip } = poly ? pickSprite({ ...e, kind: 'building', dirX: v.faceX, def: polyDef || {} }, v) : pickSprite(e, v);
    v.lastFlip = flip; v.lastImg = img;
    const cy = y - lift - bob - size * 0.38 - drop * s * 3 + spOffY;
    // Invisibilidad (Fantasmitas) y trampas armadas: opacidad reducida; el rival ve un leve brillo.
    let visA = spAlpha * look2.alpha * (MOVE_STYLE_2_0[e.def?.anim?.move]?.alpha ?? 1);
    if (e.trapArmed) visA *= 0.4;
    if (e.cloaked) {
      visA *= own ? 0.25 : 0.1;
      if (!own) {
        ctx.save(); ctx.globalAlpha = 0.18 + (reducedMotion ? 0 : Math.sin(time * 4 + e.id) * 0.08);
        const cg = ctx.createRadialGradient(x, cy, size * 0.1, x, cy, size * 0.55);
        cg.addColorStop(0, 'rgba(225,190,231,0.9)'); cg.addColorStop(1, 'rgba(225,190,231,0)');
        ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(x, cy, size * 0.55, 0, 7); ctx.fill(); ctx.restore();
      }
    }
    const footY = cy + size * 0.5;   // ancla en los pies: el estiramiento/aplastamiento se ve natural
    ctx.save();
    ctx.translate(x + offX + swayX + spOffX, footY + offY);
    if (tilt) ctx.rotate(tilt);
    if (look2.rot) { ctx.translate(0, -size / 2); ctx.rotate(look2.rot); ctx.translate(0, size / 2); }   // vuelta del Reloj de Arena
    ctx.scale(flip * sx, sy);
    if (deploying) ctx.globalAlpha = 0.55 + dk * 0.45;
    if (e.ghost) ctx.globalAlpha *= 0.65;
    if (visA < 1) ctx.globalAlpha *= visA;
    if (img) {
      const h = (poly ? 0.75 : 1) * size; const w = h * (img.width / img.height || 1);
      ctx.drawImage(img, -w / 2, -h, w, h);
      // Clon del Brujo de los Espejos: tinte azul cristalino y brillo.
      if (e.isClone) { const tinted = iceTinted(img); if (tinted) { const a0 = ctx.globalAlpha; ctx.globalAlpha = a0 * 0.55; ctx.drawImage(tinted, -w / 2, -h, w, h); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a0 * (0.15 + (reducedMotion ? 0 : Math.sin(time * 6 + e.id) * 0.08)); ctx.drawImage(img, -w / 2, -h, w, h); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = a0; } }
      // Ralentizado: la tropa se ve teñida de azul hielo mientras dura.
      if (e.statuses?.slow && !e.statuses.freeze) { const tinted = iceTinted(img); if (tinted) { const a0 = ctx.globalAlpha; ctx.globalAlpha = a0 * 0.6; ctx.drawImage(tinted, -w / 2, -h, w, h); ctx.globalAlpha = a0; } }
      if (hf > 0.05) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = hf * 0.5; ctx.drawImage(img, -w / 2, -h, w, h); ctx.globalCompositeOperation = 'source-over'; }
    } else {
      const tsz = size * (poly ? 0.7 : 0.9);
      const tk = token(poly ? { ...POLY_FALLBACK, ...(polyDef ? { defId: polyDef.id, emoji: polyDef.emoji || '?', color: polyDef.color || '#ff9800' } : {}), side: e.side } : e, tsz);
      ctx.scale(flip, 1); // no voltear el emoji
      ctx.drawImage(tk, -tsz / 2 - 4 / dpr, -size / 2 - tsz / 2 - 4 / dpr, tsz + 8 / dpr, tsz + 8 / dpr);
      if (hf > 0.05) { ctx.globalAlpha = hf * 0.55; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -size / 2, tsz / 2, 0, 7); ctx.fill(); }
      if (e.isClone) { ctx.globalAlpha = 0.35; ctx.fillStyle = '#81d4fa'; ctx.beginPath(); ctx.arc(0, -size / 2, tsz / 2, 0, 7); ctx.fill(); }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    v.lastSize = size; v.lastLift = lift;
    const topY = cy - size * 0.5;
    // Estados
    const st = e.statuses;
    if (st.freeze) { ctx.fillStyle = 'rgba(129,212,250,0.5)'; ctx.beginPath(); ctx.arc(x, cy, size * 0.45, 0, 7); ctx.fill(); ctx.font = `${s * 0.5}px sans-serif`; ctx.fillStyle = '#000'; ctx.fillText('*', x + size * 0.3, cy - size * 0.3); }
    if (st.stun) { ctx.fillStyle = '#ffeb3b'; for (let i = 0; i < 3; i++) { const a = time * 5 + (i * Math.PI * 2) / 3; drawStar(ctx, x + Math.cos(a) * size * 0.35, topY + Math.sin(a) * size * 0.1, s * 0.14, a); } }
    if (st.burn && !reducedMotion && Math.random() < 0.25) fx.burst(e.x + (Math.random() - 0.5) * e.radius, e.y - 0.3, { count: 1, colors: EFFECT_COLORS.fire, speed: 0.4, life: 0.5, size: 0.12, shape: 'circle', up: 2.5, gravity: 0 });
    if (st.poison) {
      // Veneno (Escorpión dorado): burbujas verde azuladas que suben; con movimiento reducido, un aro fijo.
      if (!reducedMotion && Math.random() < 0.2) fx.burst(e.x + (Math.random() - 0.5) * e.radius, e.y - 0.4, { count: 1, colors: ['#1de9b6', '#64ffda', '#00bfa5'], speed: 0.3, life: 0.7, size: 0.1, shape: 'circle', up: 2, gravity: 0 });
      ctx.strokeStyle = 'rgba(29,233,182,0.75)'; ctx.lineWidth = Math.max(2, s * 0.06);
      ctx.beginPath(); ctx.ellipse(x, y + baseR * 0.3, baseR * 1.05, baseR * 0.44, 0, 0, 7); ctx.stroke();
    }
    if (st.slow && !st.freeze) {
      // Ralentizado (p. ej. Golpe helado del Centinela): velo azul hielo, aro de escarcha en los pies y un copo,
      // bien visible mientras dura el efecto.
      const pulse = reducedMotion ? 0 : Math.sin(time * 5 + e.id) * 0.06;
      ctx.save();
      const ig = ctx.createRadialGradient(x, cy, size * 0.1, x, cy, size * 0.62);
      ig.addColorStop(0, `rgba(178,235,255,${0.42 + pulse})`); ig.addColorStop(1, 'rgba(129,212,250,0)');
      ctx.fillStyle = ig; ctx.beginPath(); ctx.arc(x, cy, size * 0.62, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(129,212,250,0.3)'; ctx.beginPath(); ctx.ellipse(x, y + baseR * 0.3, baseR * 1.15, baseR * 0.48, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(13,71,161,0.7)'; ctx.lineWidth = Math.max(4, s * 0.12); ctx.stroke();
      ctx.strokeStyle = 'rgba(179,229,252,0.95)'; ctx.lineWidth = Math.max(2, s * 0.06); ctx.stroke();
      ctx.font = `${Math.max(12, s * 0.42)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(13,71,161,0.85)'; ctx.fillStyle = '#e1f5fe';
      const fy = topY + s * 0.05 + (reducedMotion ? 0 : Math.sin(time * 3 + e.id) * s * 0.05);
      ctx.strokeText('*', x - size * 0.34, fy); ctx.fillText('*', x - size * 0.34, fy);
      ctx.restore();
    }
    if (e.auraSlow > 0 && !st.slow) { ctx.strokeStyle = 'rgba(186,104,200,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y + baseR * 0.3, baseR * 1.1, baseR * 0.45, time * 2, 0, 4.5); ctx.stroke(); }
    if (e.shield > 0) { ctx.strokeStyle = 'rgba(128,222,234,0.9)'; ctx.lineWidth = 2.5; ctx.fillStyle = 'rgba(128,222,234,0.15)'; ctx.beginPath(); ctx.arc(x, cy, size * 0.55, 0, 7); ctx.fill(); ctx.stroke(); }
    if (e.charging && !reducedMotion) {
      const cdx = v.dirX ?? (e.dirX || 1); const cdy = v.dirY ?? 0; const px = -cdy; const py = cdx;
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2;
      for (let i = -1; i <= 1; i++) { const bx = x + px * i * size * 0.18; const by = cy + py * i * size * 0.18; ctx.beginPath(); ctx.moveTo(bx - cdx * size * 0.5, by - cdy * size * 0.5); ctx.lineTo(bx - cdx * size * 0.95, by - cdy * size * 0.95); ctx.stroke(); }
    }
    if (e.boost && e.boost.kind === 'cry') {
      // Grito de guerra (Trompetero real / Dragón): aros dorados y una trompeta encima mientras dura.
      ctx.save(); ctx.globalAlpha = reducedMotion ? 0.5 : 0.35 + Math.sin(time * 6 + e.id) * 0.15;
      ctx.strokeStyle = '#ffca28'; ctx.lineWidth = Math.max(2, s * 0.07);
      ctx.beginPath(); ctx.ellipse(x, y + baseR * 0.3, baseR * 1.25, baseR * 0.52, 0, 0, 7); ctx.stroke(); ctx.restore();
      ctx.font = `${s * 0.38}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#000';
      drawNote(ctx, x + size * 0.34, topY - s * 0.05 + (reducedMotion ? 0 : Math.sin(time * 4 + e.id) * s * 0.06), s * 0.38);
    } else if (e.boost) {
      // Tarta mágica del Chef de las Tablas: brillo rosa y una magdalena encima mientras dura.
      ctx.save(); ctx.globalAlpha = reducedMotion ? 0.5 : 0.4 + Math.sin(time * 7) * 0.15;
      const bg2 = ctx.createRadialGradient(x, cy, size * 0.15, x, cy, size * 0.75);
      bg2.addColorStop(0, 'rgba(255,128,171,0.85)'); bg2.addColorStop(1, 'rgba(255,128,171,0)');
      ctx.fillStyle = bg2; ctx.beginPath(); ctx.arc(x, cy, size * 0.75, 0, 7); ctx.fill(); ctx.restore();
      ctx.font = `${s * 0.42}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#000';
      ctx.fillText('', x + size * 0.34, topY - s * 0.05 + (reducedMotion ? 0 : Math.sin(time * 4 + e.id) * s * 0.06));
    }
    drawOver2_0(ctx, e, x, cy, topY, footY, size * look2.scale, s, time, reducedMotion, engine.state.time);
    drawOverBuildings(ctx, e, x, cy, topY, footY, size, s, time, reducedMotion, engine.state.time);
    // Torre Lupa: rayo continuo hacia su objetivo que se calienta (#ffcc80 → #ff3d00 con rampLevel).
    if (e.def?.anim?.ramp === 'beamHeatUp' && e.attacking && e.targetId != null) {
      const bt = byIdFrame.get(e.targetId);
      if (bt && bt.alive !== false) drawHeatBeam(ctx, x, cy - size * 0.3, X(bt.x), Y(bt.y) - (bt.air ? s * 1.2 : s * 0.5), e.rampLevel || 0, s, time, reducedMotion);
    }
    if (isBoss && e.shieldPct > 0) drawBossShield(x, cy, size);
    if (e.rampLevel > 0.2) { ctx.globalAlpha = e.rampLevel * 0.6; ctx.fillStyle = '#ff7043'; ctx.beginPath(); ctx.arc(x, cy, size * 0.42, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
    // Barra de vida
    if (e.cloaked && !own) return;
    if (!isBoss && !deploying && (e.hp < e.maxHp || e.kind === 'building')) drawHpBar(e, x, topY - s * 0.12, Math.max(s * 0.9, baseR * 1.8), e.kind === 'building');
    else if (!isBoss && e.side === 0 && e.powered && !deploying) drawHpBar(e, x, topY - s * 0.12, Math.max(s * 0.9, baseR * 1.8), false);
  }

  // Muerte: el sprite se infla, se vuelve blanco y "explota" en una nube de estrellas (sin violencia).
  function drawDying(dt) {
    for (let i = dying.length - 1; i >= 0; i--) {
      const d = dying[i]; d.t += dt;
      const k = d.t / (d.dur || 0.26);
      if (k >= 1) { dying.splice(i, 1); continue; }
      const x = X(d.x); const footY = Y(d.y) - d.lift + d.size * 0.12;
      const sc = 1 + Math.sin(k * Math.PI * 0.5) * 0.3;
      ctx.save(); ctx.translate(x, footY - d.size * 0.5); ctx.scale(d.flip * sc * (1 + k * 0.15), sc * (1 - k * 0.25));
      ctx.globalAlpha = 1 - k;
      const h = d.size; const w = h * (d.img.width / d.img.height || 1);
      ctx.drawImage(d.img, -w / 2, -h / 2, w, h);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (1 - k) * Math.min(1, k * 3) * 0.8;
      ctx.drawImage(d.img, -w / 2, -h / 2, w, h);
      ctx.restore();
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  function drawBossShield(x, y, size) {
    const r = size * 0.7;
    ctx.save();
    ctx.globalAlpha = 0.35 + Math.sin(time * 4) * 0.1;
    const g = ctx.createRadialGradient(x, y, r * 0.5, x, y, r);
    g.addColorStop(0, 'rgba(120,200,255,0.05)'); g.addColorStop(1, 'rgba(120,220,255,0.75)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.globalAlpha = 0.9; ctx.strokeStyle = '#b3e5fc'; ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i <= 6; i++) { const a = time * 0.6 + (i * Math.PI) / 3; const px = x + Math.cos(a) * r; const py = y + Math.sin(a) * r; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
    ctx.stroke();
    ctx.font = `900 ${Math.max(14, s * 0.7)}px 'Fredoka', sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = '#e1f5fe';
    ctx.fillText('×', x + Math.cos(time) * r * 0.7, y + Math.sin(time) * r * 0.7);
    ctx.restore();
  }

  function drawHpBar(e, x, y, w, showLevel = true) {
    const h = Math.max(5, s * 0.2);
    const pct = Math.max(0, e.hp / e.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; roundRect(ctx, x - w / 2 - 1.5, y - h / 2 - 1.5, w + 3, h + 3, h / 2 + 1); ctx.fill();
    const rl = roleLook(e);
    ctx.fillStyle = rl ? rl.color : TEAM[e.side]; roundRect(ctx, x - w / 2, y - h / 2, Math.max(h, w * pct), h, h / 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x - w / 2 + 2, y - h / 2 + 1, Math.max(0, w * pct - 4), h * 0.3);
    if (e.shield > 0) { ctx.fillStyle = '#80deea'; ctx.fillRect(x - w / 2, y + h / 2 - 2, Math.min(w, (e.shield / e.maxHp) * w), 2); }
    if (e.powered) drawPowerStar(ctx, x - w / 2 - h * 0.7, y, h * 1.15);
    if (showLevel && e.level > 1 && e.kind !== 'tower') {
      const bs = h * 1.9;
      ctx.fillStyle = rl ? rl.dark : TEAM_DARK[e.side]; roundRect(ctx, x - w / 2 - bs * 0.85, y - bs / 2, bs, bs, 3); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = `900 ${bs * 0.72}px 'Nunito', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(e.level), x - w / 2 - bs * 0.35, y + 0.5);
    }
  }

  // La torre del rey rival está pegada al borde superior del campo: su dibujo (y su barra de vida) se baja lo justo
  // para que la corona no quede cortada. Solo cambia el dibujo, no la posición real en el combate.
  function towerDrawY(t) {
    const y = Y(t.y);
    if (t.towerType !== 'king') return y;
    const r = t.radius * s;
    const reach = Math.max(r * 2.9 * 0.78, r * 2.25 + Math.max(8, s * 0.32) / 2 + 2);
    return y + Math.max(0, oy + 3 - (y - reach));
  }

  function drawTowerHp(t, x, y) {
    const w = t.radius * s * 2.1; const h = Math.max(8, s * 0.32);
    // Con tropa de torre encima, la barra va por encima de su cabeza.
    const by = y - t.radius * s * (t.troopId ? (imageReady(towerSkinSrc(t.side, t.towerType)) ? 3.95 : 3.6) : 2.25);
    const pct = Math.max(0, t.hp / t.maxHp);
    // Rey: la insignia va pegada a la base de la torre (su barra de vida no se ve con la vida llena, y una insignia
    // junto a una barra invisible parecía una etiqueta suelta). Laterales: a la izquierda de su barra.
    if (t.towerType === 'king') drawTowerLevel(t, null, y + t.radius * s * 0.5, h, x);
    else drawTowerLevel(t, x - w / 2 - 2, by, h);
    if (pct >= 1 && t.towerType === 'king') return;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; roundRect(ctx, x - w / 2 - 2, by - h / 2 - 2, w + 4, h + 4, 5); ctx.fill();
    ctx.fillStyle = TEAM[t.side]; roundRect(ctx, x - w / 2, by - h / 2, Math.max(4, w * pct), h, 4); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `900 ${h * 0.95}px 'Nunito', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.strokeText(String(Math.ceil(t.hp)), x, by + 1); ctx.fillText(String(Math.ceil(t.hp)), x, by + 1);
  }

  // Insignia de nivel de la torre («Nv 3»): a la izquierda de rightX o, con centerX, centrada ahí.
  function drawTowerLevel(t, rightX, cy, h, centerX = null) {
    if (!(t.level > 1)) return;
    const bh = h + 6; const fs = Math.max(9, bh * 0.62);
    const label = `Nv ${t.level || 1}`;
    ctx.font = `900 ${fs}px 'Nunito', sans-serif`;
    const bw = ctx.measureText(label).width + bh * 0.6;
    const bx = centerX != null ? centerX - bw / 2 : rightX - bw - 2;
    ctx.fillStyle = TEAM_DARK[t.side]; roundRect(ctx, bx, cy - bh / 2, bw, bh, bh * 0.35); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, bx + bw / 2, cy + 0.5);
  }

  // ---------- Proyectiles ----------
  function drawProjectile(p, alpha) {
    const x = X(p.px + (p.x - p.px) * alpha); const y0 = Y(p.py + (p.y - p.py) * alpha);
    const total = Math.hypot(p.tx - p.sx, p.ty - p.sy) || 1;
    const prog = Math.min(1, Math.hypot(p.x - p.sx, p.y - p.sy) / total);
    // 2.0 lob_shot (Pirámide): parábola alta (máx. 2,5 casillas), sombra amarilla que se cierra y piedra numerada.
    if (p.lob) {
      drawLobMarker(ctx, X, Y, p, prog, s, time, reducedMotion);
      const ly = y0 - lobHeight(prog, total) * s - s * 0.4;
      drawNumberStone(ctx, x, ly, s, p.lob.n, reducedMotion ? 0 : prog * 9);
      return;
    }
    const arc = (p.kind === 'rock' || p.kind === 'cannon' || p.kind === 'fireball') ? Math.sin(prog * Math.PI) * Math.min(2.2, total * 0.25) * s : 0;
    const y = y0 - arc - (p.air ? s * 0.9 : s * 0.5);
    let tr = trails.get(p.id);
    if (!tr) { tr = []; trails.set(p.id, tr); }
    tr.push([x, y]); if (tr.length > 7) tr.shift();
    const ang = Math.atan2(Y(p.ty) - Y(p.y), X(p.tx) - X(p.x));
    // Eventos 2.0: aspecto propio (SOLO dibujo; el motor sigue con su proyectil «rock»): paquetes de regalo del Abeto
    // Regalón y bolas de malabares de colores del Arlequín Malabarista.
    const look = PROJECTILE_LOOK[p.sourceDefId];
    if (look === 'gift' || look === 'ball') {
      const r = s * 0.19;
      if (look === 'ball') {
        const cols = BALL_COLORS[Math.abs(Number(p.id) || 0) % BALL_COLORS.length];
        for (let i = 0; i < tr.length - 1; i++) { ctx.globalAlpha = (i / tr.length) * 0.45; ctx.fillStyle = cols[0]; ctx.beginPath(); ctx.arc(tr[i][0], tr[i][1], r * 0.6 * (i / tr.length + 0.3), 0, 7); ctx.fill(); }
        ctx.globalAlpha = 1;
        const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, cols[0]); g.addColorStop(1, cols[1]);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      } else {
        ctx.save(); ctx.translate(x, y); ctx.rotate(reducedMotion ? 0 : prog * Math.PI * 2);
        ctx.fillStyle = '#e53935'; ctx.fillRect(-r, -r, r * 2, r * 2);
        ctx.fillStyle = '#ffd54f'; ctx.fillRect(-r * 0.22, -r, r * 0.44, r * 2); ctx.fillRect(-r, -r * 0.22, r * 2, r * 0.44);
        ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = Math.max(1, s * 0.03); ctx.strokeRect(-r, -r, r * 2, r * 2);
        ctx.restore();
      }
      return;
    }
    switch (p.kind) {
      case 'arrow': {
        ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
        ctx.strokeStyle = '#6d4c41'; ctx.lineWidth = Math.max(2, s * 0.07); ctx.beginPath(); ctx.moveTo(-s * 0.45, 0); ctx.lineTo(s * 0.25, 0); ctx.stroke();
        ctx.fillStyle = '#eceff1'; ctx.beginPath(); ctx.moveTo(s * 0.38, 0); ctx.lineTo(s * 0.18, -s * 0.1); ctx.lineTo(s * 0.18, s * 0.1); ctx.fill();
        ctx.fillStyle = p.side === 0 ? '#90caf9' : '#ef9a9a'; ctx.fillRect(-s * 0.48, -s * 0.08, s * 0.14, s * 0.16);
        ctx.restore(); break;
      }
      case 'laser': {
        ctx.strokeStyle = p.side === 0 ? 'rgba(100,220,255,0.9)' : 'rgba(255,120,140,0.9)'; ctx.lineWidth = Math.max(2, s * 0.12);
        ctx.beginPath(); const t0 = tr[0]; ctx.moveTo(t0[0], t0[1]); ctx.lineTo(x, y); ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, s * 0.1, 0, 7); ctx.fill(); break;
      }
      default: {
        const col = { fireball: ['#ffee58', '#ff7043'], magic: ['#ea80fc', '#7c4dff'], ice: ['#e1f5fe', '#4fc3f7'], rock: ['#bcaaa4', '#5d4037'], cannon: ['#90a4ae', '#263238'], heal: ['#fff59d', '#ffca28'], boss: ['#ff8a80', '#b71c1c'] }[p.kind] || ['#ffffff', '#9e9e9e'];
        for (let i = 0; i < tr.length - 1; i++) {
          ctx.globalAlpha = (i / tr.length) * 0.5; ctx.fillStyle = col[1];
          ctx.beginPath(); ctx.arc(tr[i][0], tr[i][1], s * 0.12 * (i / tr.length + 0.3), 0, 7); ctx.fill();
        }
        ctx.globalAlpha = 1;
        const r = s * (p.kind === 'fireball' ? 0.24 : p.kind === 'cannon' ? 0.2 : 0.17);
        const g = ctx.createRadialGradient(x, y, r * 0.15, x, y, r);
        g.addColorStop(0, col[0]); g.addColorStop(1, col[1]);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
        if (p.kind === 'heal' || p.kind === 'magic') { ctx.fillStyle = '#fff'; drawStar(ctx, x, y, r * 0.6, time * 6); }
      }
    }
  }

  // ---------- Avisos (telegraph) y zonas ----------
  function drawTelegraph(t) {
    if (drawTelegraph2_0(ctx, t, X, Y, s, time, reducedMotion)) return;
    const k = Math.min(1, t.t / t.duration);
    const pulse = 0.5 + Math.sin(time * 14) * 0.25;
    const col = t.color === 'ice' ? [129, 212, 250] : t.kind === 'heal' ? [105, 240, 174] : [255, 60, 60];
    const rgba = (a) => `rgba(${col[0]},${col[1]},${col[2]},${a})`;
    ctx.save();
    if (t.kind === 'circle' || t.kind === 'meteor' || t.kind === 'heal') {
      const r = t.radius * s;
      ctx.fillStyle = rgba(0.18 + 0.12 * pulse); ctx.beginPath(); ctx.ellipse(X(t.x), Y(t.y), r, r * 0.85, 0, 0, 7); ctx.fill();
      ctx.fillStyle = rgba(0.35); ctx.beginPath(); ctx.ellipse(X(t.x), Y(t.y), r * k, r * 0.85 * k, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = rgba(0.95); ctx.lineWidth = 3; ctx.setLineDash([8, 6]); ctx.lineDashOffset = -time * 30;
      ctx.beginPath(); ctx.ellipse(X(t.x), Y(t.y), r, r * 0.85, 0, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      if (t.kind === 'meteor') {
        const h = (1 - k) * s * 6;
        ctx.fillStyle = '#ff7043'; ctx.beginPath(); ctx.arc(X(t.x), Y(t.y) - h, s * 0.35, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffee58'; ctx.beginPath(); ctx.arc(X(t.x), Y(t.y) - h, s * 0.18, 0, 7); ctx.fill();
      }
    } else if (t.kind === 'cone') {
      ctx.fillStyle = rgba(0.22 + 0.15 * pulse);
      ctx.beginPath(); ctx.moveTo(X(t.x), Y(t.y)); ctx.arc(X(t.x), Y(t.y), t.radius * s, t.angle - t.spread / 2, t.angle + t.spread / 2); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = rgba(0.9); ctx.lineWidth = 3; ctx.stroke();
    } else if (t.kind === 'band') {
      ctx.fillStyle = rgba(0.2 + 0.15 * pulse); ctx.fillRect(X(0), Y(t.y - t.height / 2), FIELD_W * s, t.height * s);
      ctx.strokeStyle = rgba(0.9); ctx.lineWidth = 2; ctx.strokeRect(X(0), Y(t.y - t.height / 2), FIELD_W * s, t.height * s);
    } else if (t.kind === 'line') {
      ctx.translate(X(t.x), Y(t.y)); ctx.rotate(t.angle);
      ctx.fillStyle = rgba(0.22 + 0.15 * pulse); ctx.fillRect(0, -t.width * s / 2, t.length * s, t.width * s);
      ctx.strokeStyle = rgba(0.9); ctx.lineWidth = 2; ctx.strokeRect(0, -t.width * s / 2, t.length * s, t.width * s);
    }
    ctx.restore();
  }

  function drawZone(z) {
    if (z.kind === 'laser') {
      const lx = (z.progress || 0) * FIELD_W;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,82,82,0.85)'; ctx.lineWidth = z.width * s;
      ctx.beginPath(); ctx.moveTo(X(Math.max(0, lx - 4)), Y(z.y)); ctx.lineTo(X(lx), Y(z.y)); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = z.width * s * 0.3; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,82,82,0.6)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(X(z.fromX), Y(z.fromY)); ctx.lineTo(X(lx), Y(z.y)); ctx.stroke();
      ctx.restore();
      if (!reducedMotion) fx.burst(lx, z.y, { count: 2, colors: ['#ff5252', '#ffffff'], speed: 2, life: 0.35, size: 0.12, shape: 'circle' });
      return;
    }
    if (drawZone2_0(ctx, z, X, Y, s, time, reducedMotion, fx)) return;
    const col = { burn: 'rgba(255,112,67,', slow: 'rgba(186,104,200,', freeze: 'rgba(129,212,250,', stun: 'rgba(255,235,59,',
      poison: 'rgba(29,233,182,', root: 'rgba(104,159,56,' }[z.effect] || 'rgba(255,255,255,';
    const k = z.t / z.duration;
    ctx.fillStyle = `${col}${0.3 * (1 - k * 0.6)})`;
    ctx.beginPath(); ctx.ellipse(X(z.x), Y(z.y), z.radius * s, z.radius * s * 0.8, 0, 0, 7); ctx.fill();
    if (z.effect === 'root') {
      // Lianas (Enredadera atrapadora): trazos verdes que se retuercen dentro de la zona.
      ctx.save(); ctx.strokeStyle = `rgba(46,125,50,${0.75 * (1 - k * 0.5)})`; ctx.lineWidth = Math.max(2, s * 0.08); ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + (reducedMotion ? 0 : Math.sin(time * 2 + i) * 0.2);
        const r1 = z.radius * 0.25; const r2 = z.radius * 0.85;
        ctx.beginPath(); ctx.moveTo(X(z.x + Math.cos(a) * r1), Y(z.y + Math.sin(a) * r1 * 0.8));
        ctx.quadraticCurveTo(X(z.x + Math.cos(a + 0.5) * r2 * 0.7), Y(z.y + Math.sin(a + 0.5) * r2 * 0.56), X(z.x + Math.cos(a) * r2), Y(z.y + Math.sin(a) * r2 * 0.8));
        ctx.stroke();
      }
      ctx.restore();
    } else if (z.effect === 'poison' && !reducedMotion && Math.random() < 0.3) {
      fx.burst(z.x + (Math.random() - 0.5) * z.radius, z.y + (Math.random() - 0.5) * z.radius * 0.8, { count: 1, colors: ['#1de9b6', '#64ffda'], speed: 0.2, life: 0.8, size: 0.14, shape: 'circle', up: 1.5, gravity: 0 });
    }
  }

  // ---------- Vista previa de despliegue ----------
  // Rojo fuera de las zonas legales, claro dentro y contorno discontinuo (campo de Touchdown).
  function shadeLegalRects(rects) {
    ctx.fillStyle = 'rgba(255,50,50,0.22)';
    ctx.beginPath();
    ctx.rect(X(0), Y(0), FIELD_W * s, FIELD_H * s);
    for (const r of rects) ctx.rect(X(r.x0), Y(r.y0), (r.x1 - r.x0) * s, (r.y1 - r.y0) * s);
    ctx.fill('evenodd');
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    for (const r of rects) ctx.fillRect(X(r.x0), Y(r.y0), (r.x1 - r.x0) * s, (r.y1 - r.y0) * s);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
    for (const r of rects) ctx.strokeRect(X(r.x0), Y(r.y0), (r.x1 - r.x0) * s, (r.y1 - r.y0) * s);
    ctx.setLineDash([]);
  }
  // Hueco detrás de mi torre del rey: claro con flechas hacia los dos carriles (tropas) o rojo (edificios: no se puede).
  function drawBehindKingPad(st, blocked) {
    let r = mirrored ? behindKingZone(realEngine.state, 1) : behindKingZone(st, 0);
    if (r && mirrored) r = { x0: FIELD_W - r.x1, x1: FIELD_W - r.x0, y0: FIELD_H - r.y1, y1: FIELD_H - r.y0 };
    if (!r || r.y1 <= r.y0) return;
    const x0 = X(r.x0); const y0 = Y(r.y0 - 0.1); const w = (r.x1 - r.x0) * s; const hh = (r.y1 - r.y0 + 0.35) * s;
    ctx.save();
    ctx.fillStyle = blocked ? 'rgba(255,50,50,0.4)' : `rgba(255,226,90,${reducedMotion ? 0.45 : 0.4 + Math.sin(time * 4) * 0.1})`;
    roundRect(ctx, x0, y0, w, hh, Math.min(hh / 2, s * 0.4)); ctx.fill();
    ctx.strokeStyle = blocked ? '#ff5252' : 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
    roundRect(ctx, x0, y0, w, hh, Math.min(hh / 2, s * 0.4)); ctx.stroke(); ctx.setLineDash([]);
    if (!blocked) {
      // Flechas «‹ ›» en los extremos: cada tropa rodea la torre por su lado.
      const cy = y0 + hh / 2; const a = Math.max(3, Math.min(hh * 0.32, s * 0.3));
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(2, s * 0.09); ctx.lineCap = 'round';
      for (const sgn of [-1, 1]) {
        const tx = sgn < 0 ? x0 + a * 1.2 : x0 + w - a * 1.2;
        ctx.beginPath(); ctx.moveTo(tx - sgn * a, cy - a); ctx.lineTo(tx, cy); ctx.lineTo(tx - sgn * a, cy + a); ctx.stroke();
      }
    }
    ctx.restore();
  }
  function drawPreview(st) {
    if (!preview) return;
    const { def, x, y, valid, pending } = preview;
    const enemy = st.players[1];
    // 3.0 Touchdown (campo sin río): mi mitad para tropas y edificios; la franja legal para cartas «a cualquier sitio» y el
    // Excavador (sin círculos alrededor de torres: no hay torres).
    if (!pending && isFieldWithoutRiver(st.field)) {
      if (def.type !== 'spell') {
        const L = createFieldLayout(st.field);
        shadeLegalRects((anywhereOf(def) || isTunnelCard(def)) ? L.anywhereRects(0) : L.deployZone(0));
        if (portalEligible(def)) drawPortalZones(ctx, X, Y, s, openPortals(st, 0), { time, reducedMotion });
      }
    } else
    // Zona válida (2.0 «a cualquier sitio»: todo el campo salvo el río y los círculos  alrededor de las torres enemigas vivas).
    // El Excavador usa la misma vista (círculo rojo  alrededor del rey enemigo) que las cartas «a cualquier sitio».
    if (!pending && (anywhereOf(def) || isTunnelCard(def))) drawAnywhereKeepoutPreview(ctx, X, Y, s, keepoutsFor(st, 0, def), { time, reducedMotion });
    else if (!pending && def.type !== 'spell') {
      ctx.fillStyle = 'rgba(255,50,50,0.22)';
      ctx.beginPath();
      ctx.rect(X(0), Y(0), FIELD_W * s, FIELD_H * s);
      for (const r of mergedZone(deployZone(0, enemy.destroyed))) ctx.rect(X(r.x0), Y(r.y0), (r.x1 - r.x0) * s, (r.y1 - r.y0) * s);
      ctx.fill('evenodd');
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      for (const r of deployZone(0, enemy.destroyed)) ctx.fillRect(X(r.x0), Y(r.y0), (r.x1 - r.x0) * s, (r.y1 - r.y0) * s);
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
      for (const r of deployZone(0, enemy.destroyed)) ctx.strokeRect(X(r.x0), Y(r.y0), (r.x1 - r.x0) * s, (r.y1 - r.y0) * s);
      ctx.setLineDash([]);
      // Portales propios abiertos: zona extra para las tropas normales.
      if (portalEligible(def)) drawPortalZones(ctx, X, Y, s, openPortals(st, 0), { time, reducedMotion });
      drawBehindKingPad(st, def.type === 'building');
    }
    if (x == null) return;
    const px = X(x); const py = Y(y);
    if (def.type === 'spell') {
      // 3.8: un hechizo con forma (Ola Revoltosa, Muro de Llamas) enseña su franja real, no un círculo.
      const aimRect = spellShapeRect(def.stats?.spell?.shape, x, y);
      if (aimRect) drawSpellRectAim(ctx, aimRect, X, Y, s, valid);
      else {
        const r = (def.stats?.spell?.radius || 2.5) * s;
        ctx.fillStyle = valid ? 'rgba(255,255,255,0.18)' : 'rgba(255,60,60,0.25)';
        ctx.strokeStyle = valid ? '#ffffff' : '#ff5252'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(px, py, r, r * 0.85, 0, 0, 7); ctx.fill(); ctx.stroke();
      }
    } else {
      const range = def.stats?.range || 1;
      if (range > 1.6) { ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.setLineDash([5, 5]); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px, py, (range + (def.stats?.radius || 0.5)) * s, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
      const n = Math.max(1, def.count || 1);
      ctx.globalAlpha = pending ? 0.85 : 0.6;
      for (const [fx0, fy0] of formation(n)) {
        const e = { defId: def.id, side: 0, emoji: def.emoji, color: def.color, def };
        const r = (def.stats?.radius || 0.45) * s;
        const tx = px + fx0 * s; const ty = py + fy0 * s;
        ctx.fillStyle = valid ? 'rgba(58,141,255,0.35)' : 'rgba(255,60,60,0.4)';
        ctx.beginPath(); ctx.ellipse(tx, ty + r * 0.3, r * 1.1, r * 0.5, 0, 0, 7); ctx.fill();
        const img = imageReady(def.sprite);
        const size = unitSize({ ...e, radius: def.stats?.radius ?? 0.45, kind: def.type === 'building' ? 'building' : 'unit' });
        if (img) { const w = size * (img.width / img.height || 1); ctx.drawImage(img, tx - w / 2, ty - size * 0.88, w, size); }
        else { const tsz = size * 0.9; ctx.drawImage(token(e, tsz), tx - tsz / 2, ty - size * 0.38 - tsz / 2, tsz, tsz); }
      }
      ctx.globalAlpha = 1;
    }
    if (pending) {
      const pr = s * (1 + Math.sin(time * 8) * 0.15);
      ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(px, py, pr * 1.3, 0, 7); ctx.stroke();
      ctx.font = `900 ${s * 0.9}px 'Fredoka', sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = '#ffd54f'; ctx.strokeStyle = '#1b1f4b'; ctx.lineWidth = 4;
      ctx.strokeText('×', px, py - s * 1.8); ctx.fillText('×', px, py - s * 1.8);
    }
  }

  // ---------- Vuelo de hechizos ----------
  function drawSpellFlights(dt) {
    // 3.8: destello de la franja de los hechizos con forma al impactar.
    for (const r of rectFlashes) { r.t += dt; drawRectFlash(ctx, r, X, Y, s, reducedMotion); }
    for (let i = rectFlashes.length - 1; i >= 0; i--) if (rectFlashes[i].t >= rectFlashes[i].life) rectFlashes.splice(i, 1);
    for (const f of spellFlights) {
      f.t += dt;
      // 2.0: Bola de Erizos y coco del Coco Guerrero: el sprite de la carta en parábola (gira salvo con movimiento reducido).
      if (f.flight) { drawFlightSprite(ctx, f, imageReady(f.sprite), X, Y, s, reducedMotion, f.def?.emoji || '?'); continue; }
      const k = Math.min(1, f.t / f.travel);
      const x = f.fromX + (f.x - f.fromX) * k; const y = f.fromY + (f.y - f.fromY) * k;
      const h = Math.sin(k * Math.PI) * 4 * s;
      const cols = EFFECT_COLORS[f.effect] || (f.def?.id?.includes('fuego') ? EFFECT_COLORS.fire : EFFECT_COLORS.default);
      // sombra en destino
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      if (f.rect) ctx.fillRect(X(f.rect.x - f.rect.w / 2 * k), Y(f.rect.y - f.rect.h / 2 * k), f.rect.w * s * k, f.rect.h * s * k);
      else { ctx.beginPath(); ctx.ellipse(X(f.x), Y(f.y), f.radius * s * k, f.radius * s * 0.8 * k, 0, 0, 7); ctx.fill(); }
      const isArrows = /flecha|arrow/.test(f.def?.id || '');
      if (isArrows) {
        for (let i = 0; i < 6; i++) {
          const ax = X(x + Math.cos(i * 1.7) * 0.9); const ay = Y(y + Math.sin(i * 2.3) * 0.9) - h;
          ctx.strokeStyle = '#6d4c41'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ax, ay - s * 0.4); ctx.lineTo(ax, ay + s * 0.2); ctx.stroke();
        }
      } else {
        const r = s * 0.45;
        const g = ctx.createRadialGradient(X(x), Y(y) - h, r * 0.1, X(x), Y(y) - h, r);
        g.addColorStop(0, cols[2] || '#fff'); g.addColorStop(1, cols[0]);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X(x), Y(y) - h, r, 0, 7); ctx.fill();
        if (!reducedMotion) fx.burst(x, y - h / s, { count: 1, colors: cols, speed: 0.5, life: 0.4, size: 0.15, shape: 'circle' });
      }
    }
    for (let i = spellFlights.length - 1; i >= 0; i--) if (spellFlights[i].t >= spellFlights[i].travel) spellFlights.splice(i, 1);
  }

  function drawCakeFlights(dt) {
    for (const f of cakeFlights) {
      f.t += dt;
      const k = Math.min(1, f.t / f.travel);
      const x = f.fromX + (f.x - f.fromX) * k; const y = f.fromY + (f.y - 0.6 - f.fromY) * k;
      const hgt = Math.sin(k * Math.PI) * 2.2;
      ctx.font = `${s * (0.7 + Math.sin(k * Math.PI) * 0.25)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#000';
      ctx.fillText('', X(x), Y(y - hgt));
      if (k >= 1 && !f.done) {
        f.done = true;
        fx.burst(f.x, f.y - 0.6, { count: reducedMotion ? 6 : 18, colors: ['#ff80ab', '#fff59d', '#ffffff', '#f48fb1'], speed: 3, life: 0.7, size: 0.18, shape: 'star' });
        fx.ring(f.x, f.y, { radius: 1.2, color: '#ff80ab', life: 0.45, width: 0.12 });
      }
    }
    for (let i = cakeFlights.length - 1; i >= 0; i--) if (cakeFlights[i].done) cakeFlights.splice(i, 1);
  }

  // ---------- Suscripción a eventos del motor ----------
  const on = (evt, fn) => unsub.push(engine.on(evt, fn));
  // 2 vs 2: una flechita verde ▲ sobre cada tropa que despliega mi compañero (para no confundirla con las mías).
  if (roleOf) on('spawn', (e) => { const u = e.unit; if (u && e.deployed && u.kind !== 'tower' && roleOf(u) === 'mate') fx.text(u.x, u.y - (u.air ? 2 : 1.3), '▲', { color: ROLE_LOOK.mate.color, size: 0.6, life: 1.3, rise: 0.3 }); });
  let lastHitText = 0;
  // Números de daño/curación sin saturar: como mucho uno cada ~0,4 s por objetivo (salvo golpes grandes).
  const lastTextAt = new Map();
  const textReady = (t, gap, big) => {
    const k = t.id; const prev = lastTextAt.get(k) ?? -9;
    if (!big && time - prev < gap) return false;
    lastTextAt.set(k, time);
    if (lastTextAt.size > 400) lastTextAt.clear();
    return true;
  };
  on('hit', (e) => {
    const t = e.target; if (!t) return;
    const big = e.crit || e.kind === 'spell' || e.kind === 'shieldBreak' || e.amount >= 300;
    if (e.amount > 0 && (e.amount >= 20 || e.crit) && (big || time - lastHitText > 0.05) && textReady(t, t.kind === 'tower' || t.kind === 'boss' ? 0.25 : 0.4, big)) {
      lastHitText = time;
      fx.text(t.x, t.y - (t.kind === 'tower' ? t.radius * 2 : t.radius * 1.6) - (t.air ? 0.9 : 0), `-${e.amount}`, { color: e.crit ? '#ffd54f' : (t.side === 0 ? '#ffb3b3' : '#ffffff'), size: e.crit ? 0.75 : (e.amount > 300 ? 0.65 : 0.48) });
    }
    if (e.amount > 0) fx.burst(t.x, t.y - (t.air ? 0.9 : 0.4), { count: e.amount > 200 ? 6 : 3, colors: ['#ffffff', '#fff59d', TEAM_LIGHT[t.side]], speed: 2.5, life: 0.3, size: 0.09, shape: 'circle' });
    if (e.absorbed) fx.text(t.x, t.y - t.radius * 1.6, 'Escudo', { size: 0.42 });
  });
  on('heal', (e) => { const t = e.target; if (e.amount >= 10 && textReady({ id: `h${t.id}` }, 1.2, e.amount >= 300)) { fx.text(t.x, t.y - t.radius * 1.6, `+${e.amount}`, { color: '#69f0ae', size: 0.42 }); fx.burst(t.x, t.y - 0.4, { count: 4, colors: EFFECT_COLORS.heal, speed: 1, life: 0.6, size: 0.12, up: 1.5 }); } });
  on('death', (e) => {
    const u = e.unit;
    if (u.kind === 'tower') {
      const th = DESTROY_FX[towerSkins[u.side]?.destroyFx] || null;
      fx.burst(u.x, u.y - 0.5, { count: 40, colors: th ? [...th.colors, TEAM[u.side]] : ['#90a4ae', '#cfd8dc', '#78909c', TEAM[u.side]], speed: 7, life: 1.2, size: 0.28, shape: th?.shape || 'rect', up: 6, gravity: 14 });
      fx.burst(u.x, u.y - 0.5, { count: 18, colors: th?.smoke ? [th.smoke, '#ffffff'] : ['#ffffff', '#eeeeee'], speed: 3, life: 1.3, size: 0.6, shape: 'smoke' });
      fx.ring(u.x, u.y, { radius: 4, color: th?.ring || '#ffffff', life: 0.6, width: 0.25 });
      towerEmit.delete(u.id);
      if (th?.sprite) {
        if (th.rise) { for (let i = 0; i < 3; i++) spriteBurst(u.x, u.y - 0.8 - i * 0.6, th.sprite, 6, { speed: 1.2, up: 4.5, life: 1.4, size: 0.9, gravity: -0.5 }); spriteBurst(u.x, u.y - 1.5, 'fx_feather', 6, { speed: 2, up: 1, life: 1.8, size: 0.5, gravity: 1 }); }
        else spriteBurst(u.x, u.y - 1, th.sprite, 14, { speed: 5, up: 3, life: 1.3, size: 0.55, gravity: 5 });
      }
      if (th?.text) fx.text(u.x, u.y - 3, th.text, { color: th.colors[0], size: 0.8, life: 1.3 });
      fx.shake(1.2, 0.6); fx.flash('#ffffff', 0.25, 0.4);
      destroyedRubble.push(u);
      return;
    }
    const big = u.kind === 'boss' ? 3 : 1;
    const v = unitVis.get(u.id);
    if (v) {
      unitVis.delete(u.id);
      if (!reducedMotion && v.lastImg && dying.length < 40) dying.push({ x: u.x, y: u.y, img: v.lastImg, flip: v.lastFlip || 1, size: v.lastSize || s, lift: v.lastLift || 0, t: 0 });
    }
    fx.ring(u.x, u.y - (u.air ? 0.9 : 0.2), { radius: 1.1 * big, color: '#fff59d', life: 0.35, width: 0.1 });
    fx.burst(u.x, u.y - (u.air ? 0.9 : 0.3), { count: 10 * big, colors: ['#fff59d', '#ffd54f', '#ffffff', TEAM_LIGHT[u.side]], speed: 3.5 * big, life: 0.7, size: 0.2, shape: 'star' });
    fx.burst(u.x, u.y - 0.2, { count: 4 * big, colors: ['#ffffff'], speed: 1, life: 0.6, size: 0.4 * big, shape: 'smoke' });
    if (u.kind === 'boss') { fx.shake(1.4, 0.8); fx.flash('#ffffff', 0.4, 0.5); fx.ring(u.x, u.y, { radius: 6, color: '#ffd54f', life: 0.9, width: 0.3 }); }
  });
  const rectFlashes = [];
  on('spellCast', (e) => {
    spellFlights.push({ ...e, t: 0 });
    // 2 vs 2: el hechizo de mi compañero deja su marca en VERDE discontinuo donde va a caer (sin roleOf, nada cambia).
    if (roleOf && roleOf(e) === 'mate') { fx.ring(e.x, e.y, { radius: Math.max(1, Number(e.radius) || 1.6), color: ROLE_LOOK.mate.color, life: 1, width: 0.14 }); fx.text(e.x, e.y - 1.4, '▲', { color: ROLE_LOOK.mate.color, size: 0.6, life: 1 }); }
  });
  on('seedThrow', (e) => { spellFlights.push({ fromX: e.fromX, fromY: e.fromY, x: e.x, y: e.y, t: 0, travel: e.travel || 1.2, radius: 0.8, flight: { arc: 3.5, spin: true }, sprite: e.sprite, def: { emoji: '?' }, seed: true }); });
  // Chef de las Tablas: la tarta vuela de la torre a la tropa y estalla en confeti rosa.
  on('towerCake', (e) => {
    // 3.5: el Abeto Regalón usa la misma habilidad (cake_boost) pero lanza un REGALO desde su altura (solo dibujo).
    if (GIFT_UNITS.has(e.tower?.defId)) {
      cakeFlights.push({ fromX: e.fromX, fromY: e.fromY - 0.8, x: e.x, y: e.y, t: 0, travel: 0.5, gift: true });
      fx.text(e.fromX, e.fromY - (e.tower?.radius || 0.6) * 2 - 1.1, '¡Regalo!', { color: '#ef5350', size: 0.55, life: 1.1, rise: 0.8 });
      return;
    }
    cakeFlights.push({ fromX: e.fromX, fromY: e.fromY - 2.2, x: e.x, y: e.y, t: 0, travel: 0.6 });
    // El texto no tapa la insignia «Nv N» ni la barra de vida: tus torres → por encima de la barra; las del rival
    // (arriba del tablero) → bajo la base de la torre.
    const r = e.tower?.radius || 1.2;
    if ((e.tower?.side ?? 0) === 0) fx.text(e.fromX, e.fromY - r * 3.95 - 0.9, '¡Tarta mágica!', { color: '#ff80ab', size: 0.6, life: 1.4, rise: 0.9 });
    else fx.text(e.fromX, e.fromY + r * 1.5, '¡Tarta mágica!', { color: '#ff80ab', size: 0.6, life: 1.4, rise: 0.5 });
  });
  let lastSlowFx = 0;
  on('slowHit', (e) => {
    const t = e.target; if (!t || time - lastSlowFx < 0.12) return;
    lastSlowFx = time;
    fx.burst(t.x, t.y - (t.air ? 0.9 : 0.4), { count: 5, colors: EFFECT_COLORS.freeze || ['#b3e5fc', '#ffffff'], speed: 1.4, life: 0.5, size: 0.14, shape: 'star' });
  });
  on('spell', (e) => {
    const cols = RECT_IMPACT_COLORS[e.anim] || EFFECT_COLORS[e.effect] || EFFECT_COLORS.default;
    if (e.rect && e.impact) {
      // 3.8: hechizo con forma → se pinta la franja entera (antes solo un anillo pequeño en el centro) y la espuma o
      // las chispas se reparten a lo largo. Con movimiento reducido, solo el rectángulo que se apaga.
      rectFlashes.push({ x: e.rect.x, y: e.rect.y, w: e.rect.w, h: e.rect.h, t: 0, life: reducedMotion ? 0.5 : 0.6, color: cols[0] });
      if (!reducedMotion) {
        const along = e.rect.w >= e.rect.h; const n = Math.max(2, Math.min(8, Math.round((along ? e.rect.w : e.rect.h) / 1.2)));
        for (let i = 0; i < n; i++) {
          const k = (i + 0.5) / n - 0.5;
          fx.burst(e.rect.x + (along ? k * e.rect.w : 0), e.rect.y + (along ? 0 : k * e.rect.h), { count: 5, colors: cols, speed: 2.4, life: 0.6, size: 0.2, shape: 'circle', up: e.anim === 'waveCrash' ? 1.5 : 0 });
        }
      }
    } else {
      fx.ring(e.x, e.y, { radius: e.radius, color: cols[0], life: 0.55, width: 0.2, fill: hexA(cols[0], 0.22) });
      fx.burst(e.x, e.y, { count: 22, colors: cols, speed: e.radius * 3, life: 0.6, size: 0.2, shape: e.effect === 'freeze' || e.effect === 'ice' ? 'star' : 'circle' });
    }
    if (e.impact || e.effect === 'meteor' || e.effect === 'explosion') fx.shake(0.5, 0.3);
    if (e.effect === 'time') fx.text(e.x, e.y, '¡Tiempo!', { size: 0.8, life: 1.2, rise: 0.6 });
  });
  on('splash', (e) => { fx.ring(e.x, e.y, { radius: e.radius, color: e.kind === 'ice' ? '#b3e5fc' : '#ffcc80', life: 0.3, width: 0.12 }); });
  on('beam', (e) => { fx.beam(e.fromX, e.fromY - 0.6, e.toX, e.toY - 0.5, { kind: e.kind === 'lightning' ? 'lightning' : 'straight', color: e.kind === 'lightning' ? '#b3e5fc' : '#ea80fc' }); });
  on('dash', (e) => { fx.burst(e.fromX, e.fromY, { count: 8, colors: ['#b39ddb', '#ffffff'], speed: 1, life: 0.4, size: 0.3, shape: 'smoke' }); fx.beam(e.fromX, e.fromY - 0.4, e.toX, e.toY - 0.4, { kind: 'straight', color: 'rgba(179,157,219,0.8)', life: 0.2 }); });
  on('block', (e) => fx.text(e.unit.x, e.unit.y - e.unit.radius * 1.8, '¡Parado!', { size: 0.45, life: 0.7 }));
  on('deploy', (e) => {
    if (e.def?.type === 'spell') return;
    fx.ring(e.x, e.y, { radius: 1.3, color: TEAM_LIGHT[e.side], life: 0.45, width: 0.12 });
    fx.burst(e.x, e.y, { count: 8, colors: ['#e0e0e0', '#bdbdbd'], speed: 2, life: 0.5, size: 0.3, shape: 'smoke' });
    if (e.buffed) {
      fx.burst(e.x, e.y - 0.5, { count: 30, colors: ['#ffd54f', '#fff59d', '#ffffff', '#ffb300'], speed: 5, life: 0.9, size: 0.22, shape: 'star' });
      fx.text(e.x, e.y - 1.6, '¡Más fuerza!', { color: '#ffd54f', size: 0.75, life: 1.5, rise: 1.2 });
    }
  });
  on('towerDestroyed', () => {});
  on('kingActivated', (e) => fx.text(e.tower.x, e.tower.y - 3, '¡Despierta!', { color: '#ffd54f', size: 0.7, life: 1.3 }));
  on('emote', (e) => {
    if (!emoteBubbles) return;   // en combate, la pegatina la muestra el HUD (src/ui/fx/emotes.js)
    const k = TOWER_POS[e.side].king;
    const d = emoteLookup?.(e.emoteId) || e.def || {};
    fx.bubble(k.x, k.y + (e.side === 0 ? -2.4 : -1.6), { emoji: d.emoji || '', text: d.text || '', side: e.side });
  });
  on('ability', (e) => {
    fx.flash('#ffffff', 0.25, 0.25);
    fx.text(e.unit.x, e.unit.y - 2, e.label || '¡Habilidad!', { color: '#ffd54f', size: 0.7, life: 1.4 });
    fx.burst(e.unit.x, e.unit.y - 0.6, { count: 25, colors: ['#ffd54f', '#ffffff', '#b388ff'], speed: 5, life: 0.8, size: 0.2, shape: 'star' });
  });
  on('abilityFail', (e) => fx.text(e.unit.x, e.unit.y - 1.8, '¡Casi!', { size: 0.6 }));
  on('shake', (e) => fx.shake(e.power || 0.5, 0.4));
  on('cone', (e) => { for (let i = 0; i < 18; i++) { const a = e.angle + (Math.random() - 0.5) * e.spread; fx.burst(e.x, e.y, { count: 1, colors: EFFECT_COLORS.fire, speed: e.length * 2.2, life: 0.5, size: 0.3, shape: 'circle', angle: a, spread: 0.1, drag: 1 }); } });
  on('boss:shieldBroken', (e) => {
    const b = e.boss;
    fx.burst(b.x, b.y - 1, { count: 40, colors: ['#b3e5fc', '#ffffff', '#4fc3f7'], speed: 7, life: 1, size: 0.3, shape: 'rect', up: 4, gravity: 10 });
    fx.text(b.x, b.y - 3, '¡ESCUDO ROTO!', { color: '#81d4fa', size: 0.9, life: 1.6 });
  });
  on('status', (e) => { if (e.type === 'freeze') fx.burst(e.target.x, e.target.y - 0.4, { count: 5, colors: EFFECT_COLORS.freeze, speed: 1.5, life: 0.5, size: 0.15 }); });
  on('waveCleared', (e) => {});
  on('charge', (e) => fx.text(e.unit.x, e.unit.y - e.unit.radius * 2, '¡A la carga!', { size: 0.45, life: 0.6 }));
  on('bonusElixir', (e) => { if (e.side === 0) fx.text(9, 27, `+${e.amount} de energía`, { color: '#ffd54f', size: 0.8, life: 1.4 }); });
  // 2.0: efectos de las mecánicas nuevas (lengua, burbujas, túnel, rayos, cristal, huevo, vacío, copia, reloj…).
  installFx2_0(on, fx, { reducedMotion });
  // 3.0: el modo limpia el campo entre rondas (Touchdown). Solo visual: cada tropa retirada hace «puf» y se desvanece.
  on('fieldCleared', () => {
    let n = 0;
    for (const u of byIdFrame.values()) {
      if (!u || u.kind === 'tower') continue;
      const v = unitVis.get(u.id);
      if (v) {
        unitVis.delete(u.id);
        if (!reducedMotion && v.lastImg && dying.length < 60) dying.push({ x: u.x, y: u.y, img: v.lastImg, flip: v.lastFlip || 1, size: v.lastSize || s, lift: v.lastLift || 0, t: 0, dur: 0.45 });
      }
      if (n++ < 40) {
        fx.burst(u.x, u.y - (u.air ? 0.9 : 0.3), { count: 8, colors: ['#ffffff', '#eceff1', '#cfd8dc'], speed: 1.6, life: 0.6, size: 0.42, shape: 'smoke' });
        fx.burst(u.x, u.y - (u.air ? 0.9 : 0.4), { count: 5, colors: ['#fff59d', '#ffffff', TEAM_LIGHT[u.side] || '#ffffff'], speed: 2.5, life: 0.5, size: 0.16, shape: 'star' });
      }
    }
    byIdFrame = new Map();
    spellFlights.length = 0; cakeFlights.length = 0; trails.clear();
  });
  if (fieldPainter && fieldPainter.attach) fieldPainter.attach({ on, fx, engine, reducedMotion });

  // ---------- Efectos de las mecánicas 1.1.0 ----------
  on('hit', (e) => {
    const src = e.source; const hint = src?.def?.anim?.attack;
    if (!hint || !e.target || !(e.amount > 0) || !ATTACK_KIND[hint]) return;
    const t = e.target; const kind = ATTACK_KIND[hint];
    if (kind === 'slam') fx.ring(t.x, t.y, { radius: 0.9, color: 'rgba(215,204,200,0.9)', life: 0.3, width: 0.1 });
    else if (ATTACK_COLORS[hint]) fx.burst(t.x, t.y - (t.air ? 0.9 : 0.4), { count: 4, colors: ATTACK_COLORS[hint], speed: 2, life: 0.35, size: 0.12, shape: kind === 'shot' ? 'star' : 'circle' });
  });
  on('transform', (e) => {
    const h = e.from?.def?.anim?.transform;
    if (h === 'mechaUnfold') {
      fx.burst(e.x, e.y - 0.6, { count: 18, colors: ['#90a4ae', '#cfd8dc', '#ffca28', '#ffffff'], speed: 4, life: 0.7, size: 0.2, shape: 'rect', up: 3, gravity: 8 });
      fx.ring(e.x, e.y, { radius: 1.8, color: '#ffca28', life: 0.45, width: 0.12 });
    } else {
      fx.burst(e.x, e.y - 0.6, { count: 22, colors: ['#66bb6a', '#a5d6a7', '#2e7d32', '#c5e1a5'], speed: 3.5, life: 0.9, size: 0.22, shape: 'rect', up: 2, gravity: 3 });
      fx.burst(e.x, e.y - 0.4, { count: 6, colors: ['#ffffff', '#e8f5e9'], speed: 1, life: 0.7, size: 0.5, shape: 'smoke' });
    }
    fx.shake(0.4, 0.25);
  });
  on('teleport', (e) => {
    for (const [px, py] of [[e.fromX, e.fromY], [e.toX, e.toY]]) fx.burst(px, py - 0.5, { count: 10, colors: ['#18ffff', '#84ffff', '#ffffff'], speed: 2, life: 0.45, size: 0.12, shape: 'rect' });
    fx.beam(e.fromX, e.fromY - 0.5, e.toX, e.toY - 0.5, { kind: 'straight', color: 'rgba(24,255,255,0.45)', life: 0.18, width: 0.08 });
  });
  on('kamikaze', (e) => {
    fx.ring(e.x, e.y, { radius: e.radius || 1.5, color: '#ffab40', life: 0.4, width: 0.18, fill: 'rgba(255,171,64,0.25)' });
    fx.burst(e.x, e.y - 0.3, { count: 24, colors: ['#ff7043', '#ffab40', '#ffee58', '#ffffff'], speed: 5, life: 0.55, size: 0.2, shape: 'star' });
    fx.burst(e.x, e.y - 0.3, { count: 6, colors: ['#bdbdbd', '#eeeeee'], speed: 1.5, life: 0.7, size: 0.5, shape: 'smoke' });
    fx.shake(0.35, 0.2);
  });
  on('trapArmed', (e) => { if (e.unit?.side === 0) fx.burst(e.unit.x, e.unit.y - 0.2, { count: 5, colors: ['#a1887f', '#d7ccc8'], speed: 0.8, life: 0.5, size: 0.25, shape: 'smoke' }); });
  on('trap', (e) => {
    fx.ring(e.x, e.y, { radius: e.radius || 2, color: '#ba68c8', life: 0.5, width: 0.15, fill: 'rgba(186,104,200,0.2)' });
    fx.burst(e.x, e.y - 0.3, { count: 18, colors: ['#ce93d8', '#e1bee7', '#a5d6a7', '#ffffff'], speed: 3, life: 0.9, size: 0.45, shape: 'smoke' });
    fx.text(e.x, e.y - 1.4, '¡Pum!', { color: '#e1bee7', size: 0.6, life: 0.9 });
  });
  on('pierce', (e) => {
    fx.beam(e.fromX, e.fromY - 0.5, e.toX, e.toY - 0.5, { kind: 'straight', color: 'rgba(255,213,79,0.9)', life: 0.25, width: 0.1 });
  });
  on('revive', (e) => {
    fx.beam(e.x, e.y - 7, e.x, e.y - 0.2, { kind: 'straight', color: 'rgba(255,213,79,0.8)', life: 0.6, width: 0.5 });
    fx.burst(e.x, e.y - 0.6, { count: 18, colors: ['#ffd54f', '#fff59d', '#ffffff'], speed: 3, life: 0.9, size: 0.18, shape: 'star' });
  });
  on('mirror', (e) => {
    for (const c of e.clones || []) {
      fx.beam(e.x, e.y - 0.6, c.x, c.y - 0.6, { kind: 'straight', color: 'rgba(206,147,216,0.8)', life: 0.3, width: 0.08 });
      fx.burst(c.x, c.y - 0.6, { count: 10, colors: ['#e1f5fe', '#b3e5fc', '#ce93d8', '#ffffff'], speed: 3, life: 0.5, size: 0.16, shape: 'rect' });
    }
  });
  on('taunted', (e) => {
    const by = e.by; if (!by) return;
    const vv = visOf(by); vv.wiggleT = time;
    if (textReady({ id: `t${by.id}` }, 2)) fx.text(by.x, by.y - (by.radius || 0.6) * 2.4, '¡Eh, aquí!', { color: '#ffe082', size: 0.45, life: 0.9 });
  });
  on('aura', (e) => {
    if (e.kind !== 'cry' || !e.unit) return;
    const u = e.unit;
    for (let i = 0; i < 3; i++) fx.ring(u.x, u.y - 0.4, { radius: (e.radius || 3) * (0.45 + i * 0.28), color: i === 1 ? '#ffffff' : '#ffca28', life: 0.45 + i * 0.15, width: 0.1 });
    fx.text(u.x, u.y - 2, '¡Tararí!', { color: '#ffd54f', size: 0.6, life: 1 });
  });
  on('polymorph', (e) => {
    fx.ring(e.x, e.y, { radius: e.radius || 2.5, color: '#ff9800', life: 0.5, width: 0.16, fill: 'rgba(255,152,0,0.2)' });
    fx.burst(e.x, e.y - 0.4, { count: 22, colors: ['#ff9800', '#ffb74d', '#7e57c2', '#ffffff'], speed: 4, life: 0.8, size: 0.35, shape: 'smoke' });
  });
  on('polymorphEnd', (e) => { const u = e.unit; if (u) fx.burst(u.x, u.y - 0.4, { count: 8, colors: ['#ffb74d', '#ffffff'], speed: 1.8, life: 0.5, size: 0.35, shape: 'smoke' }); });
  on('cloak', (e) => { const u = e.unit; if (u && e.cloaked && u.side === 0) fx.burst(u.x, u.y - 0.4, { count: 4, colors: ['#e1bee7', '#ffffff'], speed: 0.8, life: 0.5, size: 0.3, shape: 'smoke' }); });
  on('frostArmor', (e) => { const t = e.target; if (t) fx.burst(t.x, t.y - 0.4, { count: 5, colors: ['#b3e5fc', '#ffffff'], speed: 1.5, life: 0.4, size: 0.14, shape: 'star' }); });

  // ---------- Bucle de dibujo ----------
  function painterGeom(dt) { return { X, Y, s, ox, oy, W, H, dpr, dt, time, FIELD_W, FIELD_H, engine, field: engine.state?.field || null }; }
  function render(alpha = 1, dt = 1 / 60) {
    time += dt; lastDt = dt;
    fx.update(dt);
    ambient.update(dt);
    buildBackground();
    const st = engine.state;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(bg, 0, 0);
    const pg = fieldPainter ? painterGeom(dt) : null;
    if (pg) { if (fieldPainter.tick) fieldPainter.tick(dt); if (fieldPainter.drawStands) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); fieldPainter.drawStands(ctx, pg); } }
    const sh = fx.shakeOffset();
    ctx.setTransform(dpr, 0, 0, dpr, sh.x * s * dpr, sh.y * s * dpr);
    ambient.drawBack(ctx, X, Y, s);
    if (pg && fieldPainter.drawUnder) fieldPainter.drawUnder(ctx, pg);
    for (const z of st.zones) drawZone(z);
    for (const t of st.telegraphs) drawTelegraph(t);
    drawEffects(fx, S, 'ground');
    for (const r of destroyedRubble) drawRubble(r);
    // Entidades ordenadas por y (terrestres), luego aéreas
    const ground = []; const airs = [];
    for (const e of st.entities) (e.air ? airs : ground).push(e);
    const ix = (e) => e.px + (e.x - e.px) * alpha; const iy = (e) => e.py + (e.y - e.py) * alpha;
    ground.sort((a, b) => iy(a) - iy(b)); airs.sort((a, b) => iy(a) - iy(b));
    byIdFrame = new Map();
    for (const e of st.entities) byIdFrame.set(e.id, e);
    if (unitVis.size > st.entities.length + 40) for (const k of unitVis.keys()) if (!byIdFrame.has(k)) unitVis.delete(k);
    for (const e of ground) {
      if (e.kind === 'tower') drawTower(e, X(e.x), towerDrawY(e));
      else drawUnit(e, X(ix(e)), Y(iy(e)), dt);
    }
    drawDying(dt);
    for (const e of airs) drawUnit(e, X(ix(e)), Y(iy(e)), dt);
    for (const p of st.projectiles) drawProjectile(p, alpha);
    if (trails.size > st.projectiles.length + 20) { const ids = new Set(st.projectiles.map((p) => p.id)); for (const k of trails.keys()) if (!ids.has(k)) trails.delete(k); }
    drawSpellFlights(dt);
    drawCakeFlights(dt);
    drawTowerParts(dt);
    drawEffects(fx, S, 'air');
    if (pg && fieldPainter.drawOver) fieldPainter.drawOver(ctx, pg);
    ambient.drawFront(ctx, X, Y, s, W, H);
    for (const e of st.entities) if (e.kind === 'tower') drawTowerHp(e, X(e.x), towerDrawY(e));
    drawPreview(st);
    drawEffects(fx, S, 'top');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawFlashes(fx, ctx, W, H);
  }

  return {
    fx, resize, render,
    setPreview(p) { preview = p; },
    get preview() { return preview; },
    screenToField(cx, cy) { const r = canvas.getBoundingClientRect(); return { x: (cx - r.left - ox) / s, y: (cy - r.top - oy) / s }; },
    fieldToScreen(x, y) { const r = canvas.getBoundingClientRect(); return { x: r.left + ox + x * s, y: r.top + oy + y * s }; },
    fieldToLocal(x, y) { return { x: ox + x * s, y: oy + y * s }; },
    get scale() { return s; },
    get fieldRect() { return { x: ox, y: oy, w: FIELD_W * s, h: FIELD_H * s }; },
    // Misma regla que el motor (anywhere.checkDeploy): zonas, Excavador, cartas «a cualquier sitio» y portales propios.
    isValidDrop(def, x, y) { return mirrored ? checkDeploy(realEngine.state, 1, def, FIELD_W - x, FIELD_H - y).ok : checkDeploy(engine.state, 0, def, x, y).ok; },
    /** Online: lado que se ve abajo (0 = el de siempre) y el motor tal como lo ve el renderer (vista espejo si viewSide = 1). */
    get viewSide() { return mirrored ? 1 : 0; },
    get view() { return engine; },
    /** Coordenadas de la vista (las de screenToField) → coordenadas reales del motor. */
    viewToReal(x, y) { return mirrored ? { x: FIELD_W - x, y: FIELD_H - y } : { x, y }; },
    // Tropa soltada sobre la parte trasera de mi torre del rey → punto legal en el hueco de detrás (o null).
    snapDrop(def, x, y) {
      if (!mirrored) return snapBehindKing(engine.state, 0, def, x, y);
      const p = snapBehindKing(realEngine.state, 1, def, FIELD_W - x, FIELD_H - y);
      return p ? { x: FIELD_W - p.x, y: FIELD_H - p.y } : null;
    },
    destroy() { for (const u of unsub) u(); if (fieldPainter && fieldPainter.destroy) fieldPainter.destroy(); tokenCache.clear(); troopTokens.clear(); cakeFlights.length = 0; unitVis.clear(); dying.length = 0; trails.clear(); fx.clear(); towerParts.length = 0; towerEmit.clear(); },
    /** Aspectos de torre en uso [jugador, rival] (depuración / pruebas). */
    get towerSkins() { return towerSkins.slice(); },
    /** Pintor del campo (Touchdown) o null en el clásico. */
    get fieldPainter() { return fieldPainter; },
    get towerFxCount() { return towerParts.length; },
    /** Capa de ambiente 2.0 (pruebas): { has, particleCount }. */
    get ambient() { return ambient; },
  };
}

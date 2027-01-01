// Touchdown Royale (3.0): pintor del campo y capas visuales del estadio para createBattleRenderer({ fieldPainter }).
// Solo visual: nunca lee ni cambia nada de la simulación salvo para dibujar (posiciones y eventos del motor).
//
//   createTouchdownFieldPainter(opts)  → pintor (función `painter(g, geom)` + ganchos) para createBattleRenderer
//   touchdownLookFromCtx(ctx, opts)    → { content, stadiumId, skins, scoreEffect } con lo equipado por el jugador
//   resolveTouchdownLook(opts)         → estadio, tema, rutas de imágenes, decoraciones por hueco y efecto de anotación
//   tdFieldGeometry(field, content)    → { scoreLine: [3, 29], endZoneDepth, midline, yardEvery, sideline: [1, 17], ... }
//   paintTouchdownField(g, geom, look, image, images) → dibuja el campo estático (imagen o césped) + líneas en código
//   touchdownPreviewRects(field, def, side) → zonas legales para la vista previa de despliegue
//
// Imágenes medidas (design/update_3_0/ART_README.md): field.webp 720x1080 estirado a 18x32 casillas; línea de gol en las
// casillas 3 y 29, bandas laterales en x = 1 y 17, borde exterior en y ≈ 0,7 / 31,3. Las líneas se dibujan SIEMPRE en código
// encima, alineadas con la geometría del motor (nada de números ni letras en el campo).
import { FIELD_W, FIELD_H, isFieldWithoutRiver, createFieldLayout } from '../arenaLayout.js';
import { anywhereOf, isTunnelCard } from '../anywhere.js';
import { loadImg, readyImg, createParticles, makeRng, registerFxLibrary, preload, clamp } from '../../ui/fx/fxCore.js';
import { scoreEffectFrame, scoreEffectParts, scoreEffectSprites } from '../../ui/fx/tdScoreEffects.js';

export const TD_TEAM = ['#3a8dff', '#ff4d5e'];
export const TD_TEAM_LIGHT = ['#9cc8ff', '#ffa3ab'];

/** Geometría visual por defecto (igual que TD_FIELD del motor y content/touchdown.json `field`). */
export const TD_GEOMETRY_DEFAULTS = Object.freeze({
  scoreLine: [3, 29], endZoneDepth: 3, midline: 16, yardEvery: 2, anywhereKeepout: 6,
  // Medido en las imágenes de 720x1080 (casillas): bandas laterales y borde exterior.
  sideline: [41 / 40, 680 / 40], outer: [24 / 33.75, 1056 / 33.75],
});

// Radio del círculo central pintado en cada field.webp (px de la imagen de 720x1080, medido): el círculo en código lo sigue.
export const CENTER_CIRCLE_PX = Object.freeze({ td_estadio_real: 23.5, td_estadio_volcanico: 30.5, td_estadio_glacial: 29.5, td_estadio_futurista: 23.5 });

// Tiempos de la grada (ART_README: reposo A, animando A/B cada 0,4 s, tras un touchdown cada 0,25 s durante ~2 s).
export const CROWD_PERIOD = 0.4;
export const CROWD_CHEER_PERIOD = 0.25;
export const CROWD_CHEER_SEC = 2;
export const CROWD_JUMP_SEC = 0.8;
export const GLOW_MS = 900;

const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
const lineOf = (sl, side) => (Array.isArray(sl) ? sl[side] : sl?.[side]);

/** Geometría del campo de Touchdown para dibujar (perfil del motor > contenido > valores por defecto). */
export function tdFieldGeometry(field = null, content = null) {
  const cf = content?.touchdown?.field || {};
  const sl = field?.scoreLine ?? cf.scoreLine ?? TD_GEOMETRY_DEFAULTS.scoreLine;
  const scoreLine = [num(lineOf(sl, 0), 3), num(lineOf(sl, 1), 29)];
  return {
    scoreLine,
    endZoneDepth: num(field?.endZoneDepth ?? cf.endZoneDepth, 3),
    midline: num(field?.midline ?? cf.midline, (scoreLine[0] + scoreLine[1]) / 2),
    yardEvery: Math.max(1, num(field?.yardEvery ?? cf.yardEvery, 2)),
    anywhereKeepout: num(field?.anywhereKeepout ?? cf.anywhereKeepout, 6),
    sideline: TD_GEOMETRY_DEFAULTS.sideline.slice(),
    outer: TD_GEOMETRY_DEFAULTS.outer.slice(),
  };
}

/** Líneas de yardas (casillas) entre las dos líneas de gol, cada `yardEvery`, sin la línea central. */
export function yardLinesOf(geo) {
  const out = [];
  for (let y = geo.scoreLine[0] + geo.yardEvery; y < geo.scoreLine[1] - 1e-6; y += geo.yardEvery) if (Math.abs(y - geo.midline) > 0.01) out.push(y);
  return out;
}
/** Marcas de hash: casillas enteras entre las líneas de gol que no son yardas ni la central. */
export function hashMarksOf(geo) {
  const yards = new Set(yardLinesOf(geo).map((y) => Math.round(y * 100)));
  const out = [];
  for (let y = Math.ceil(geo.scoreLine[0] + 1); y < geo.scoreLine[1]; y++) {
    if (yards.has(y * 100) || Math.abs(y - geo.midline) < 0.01) continue;
    out.push(y);
  }
  return out;
}

// ---------------------------------------------------------------- Estadio, tema y cosméticos
function stadiumList(content) { return Array.isArray(content?.touchdown?.stadiums) ? content.touchdown.stadiums : []; }
function defOf(content, idOrDef) {
  if (!idOrDef) return null;
  if (typeof idOrDef === 'object') return idOrDef;
  return content?.cosmeticsById?.[idOrDef] || (content?.cosmetics || []).find?.((c) => c?.id === idOrDef) || null;
}
const DEFAULT_THEME = { primary: '#43a047', secondary: '#2e7d32', turf: '#43a047', turfDark: '#388e3c', lines: '#ffffff', endZone: ['#1e88e5', '#e53935'], accent: '#ffc107', crowd: ['#1e88e5', '#ffc107', '#e53935'] };

/**
 * Lo que se ve en el estadio. opts: { content, stadiumId | stadium, skins ({slot: id|def} | [id|def]), scoreEffect (id|def) }.
 * Las decoraciones de otro estadio (data.scope) se ignoran; una por hueco.
 */
export function resolveTouchdownLook({ content = null, stadiumId = null, stadium = null, skins = null, scoreEffect = null } = {}) {
  const list = stadiumList(content);
  const st = stadium && typeof stadium === 'object' ? stadium
    : list.find((x) => x?.id === (stadium || stadiumId)) || list.slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0))[0] || null;
  const theme = { ...DEFAULT_THEME, ...(st?.theme || {}) };
  if (!Array.isArray(theme.endZone) || theme.endZone.length < 2) theme.endZone = DEFAULT_THEME.endZone.slice();
  const crowd = Array.isArray(st?.crowd) ? st.crowd.filter(Boolean) : (st?.crowd ? [st.crowd] : []);
  const bySlot = {};
  const raw = Array.isArray(skins) ? skins : skins && typeof skins === 'object' ? Object.values(skins) : [];
  for (const it of raw) {
    const d = defOf(content, it);
    if (!d || d.type !== 'tdStadiumSkin') continue;
    const scope = d.data?.scope || 'global';
    if (scope !== 'global' && st && scope !== st.id) continue;
    const slot = d.data?.slot || 'turf';
    if (!bySlot[slot]) bySlot[slot] = d;
  }
  const fxDef = defOf(content, scoreEffect);
  return {
    stadium: st, stadiumId: st?.id || null, theme,
    fieldImage: st?.field || null,
    crowd: crowd.length ? crowd : [],
    endzoneGlow: st?.endzoneGlow || null,
    skins: bySlot,
    scoreEffect: fxDef && fxDef.type === 'tdScoreEffect' ? fxDef : null,
  };
}

/** Lo equipado por el jugador (efecto de anotación y decoraciones del estadio elegido). Nunca lanza. */
export function touchdownLookFromCtx(ctx, { stadiumId = null } = {}) {
  const content = ctx?.content || null;
  let skins = null; let scoreEffect = null;
  try { skins = ctx?.cosmetics?.stadiumSkinsFor?.(stadiumId) || null; } catch { skins = null; }
  try { scoreEffect = ctx?.cosmetics?.equippedDef?.('tdScoreEffect') || null; } catch { scoreEffect = null; }
  return { content, stadiumId, skins, scoreEffect };
}

/** Rutas de las imágenes que usa el estadio (para precargar). */
export function touchdownSprites(look) {
  const out = [look.fieldImage, ...look.crowd, look.endzoneGlow];
  for (const d of Object.values(look.skins || {})) out.push(...skinFrames(d));
  if (look.scoreEffect) out.push(...scoreEffectSprites(look.scoreEffect));
  return [...new Set(out.filter(Boolean))];
}
function skinFrames(d) {
  if (!d) return [];
  if (Array.isArray(d.data?.frames) && d.data.frames.length) return d.data.frames.filter(Boolean);
  const art = (d.art || []).map((a) => a?.path).filter(Boolean);
  return art.length ? art : [d.image].filter(Boolean);
}

// ---------------------------------------------------------------- Vista previa de despliegue
/**
 * Zonas legales para la vista previa en un campo sin río: { kind: 'anywhere'|'deploy'|'spell', rects }.
 * Cartas «a cualquier sitio» y el Excavador: anywhereRects; tropas y edificios: la zona de despliegue (mi mitad);
 * hechizos: todo el campo (sin sombreado). En el campo clásico devuelve null.
 */
export function touchdownPreviewRects(field, def, side = 0) {
  if (!isFieldWithoutRiver(field) || !def) return null;
  const L = createFieldLayout(field);
  if (anywhereOf(def) || isTunnelCard(def)) return { kind: 'anywhere', rects: L.anywhereRects(side) };
  if (def.type === 'spell') return { kind: 'spell', rects: [] };
  return { kind: 'deploy', rects: L.deployZone(side) };
}

// ---------------------------------------------------------------- Dibujo del campo estático
function hexA(hex, a) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return `rgba(255,255,255,${a})`;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
function shade(hex, amt) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return hex || '#888';
  const n = parseInt(m[1], 16);
  const f = (c) => Math.max(0, Math.min(255, Math.round(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt))));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
const snap = (v) => Math.round(v * 2) / 2;

function hLine(g, X, Y, x0, x1, y, w) {
  const yy = snap(Y(y));
  g.fillRect(X(x0), yy - w / 2, X(x1) - X(x0), w);
}
function vLine(g, X, Y, x, y0, y1, w) {
  const xx = snap(X(x));
  g.fillRect(xx - w / 2, Y(y0), w, Y(y1) - Y(y0));
}

/** Dibuja `img` en mosaico dentro del rectángulo (px) con baldosas de `tile` px. */
function tileImage(g, img, x, y, w, h, tile) {
  if (!img || !(tile > 2)) return;
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  for (let ty = y; ty < y + h; ty += tile) for (let tx = x; tx < x + w; tx += tile) g.drawImage(img, tx, ty, tile + 0.5, tile + 0.5);
  g.restore();
}

/**
 * Campo estático: imagen del estadio (o césped procedural a rayas con los colores del tema), decoraciones del césped, tinte
 * de las zonas de anotación con su brillo y todas las líneas en código. geom: { X, Y, s }. images: { turf, goalposts, banner }.
 */
export function paintTouchdownField(g, geom, look, image = null, images = {}, geo = tdFieldGeometry()) {
  const { X, Y, s } = geom;
  const th = look.theme;
  const fw = FIELD_W * s; const fh = FIELD_H * s;
  const [sl0, sl1] = geo.scoreLine;
  const [sx0, sx1] = geo.sideline;
  const [oy0, oy1] = geo.outer;
  // 1) Base: imagen medida del estadio o césped procedural.
  if (image) {
    g.drawImage(image, X(0), Y(0), fw, fh);
  } else {
    g.fillStyle = shade(th.turfDark, -0.35); g.fillRect(X(0), Y(0), fw, fh);
    for (let y = 0, i = 0; y < FIELD_H; y += 1, i++) {
      g.fillStyle = Math.floor(y / 2) % 2 ? th.turfDark : th.turf;
      g.fillRect(X(sx0), Y(y), X(sx1) - X(sx0), s + 0.5);
    }
    // Moteado suave (determinista) para que no parezca plano.
    g.save(); g.globalAlpha = 0.08; g.fillStyle = '#ffffff';
    for (let i = 0; i < 140; i++) { const x = sx0 + ((i * 7919) % 1000) / 1000 * (sx1 - sx0); const y = ((i * 104729) % 1000) / 1000 * FIELD_H; g.fillRect(X(x), Y(y), 2, 2); }
    g.restore();
    // Zonas de anotación pintadas (abajo la mía, arriba la rival).
    g.fillStyle = hexA(th.endZone[1], 0.75); g.fillRect(X(sx0), Y(oy0), X(sx1) - X(sx0), Y(sl0) - Y(oy0));
    g.fillStyle = hexA(th.endZone[0], 0.75); g.fillRect(X(sx0), Y(sl1), X(sx1) - X(sx0), Y(oy1) - Y(sl1));
  }
  // 2) Decoración del césped (mosaico solo sobre el césped jugable). Con «overlay» verde sobre verde no se veía: se pinta
  //    encima, semitransparente, para que el dibujo (estrellas, ajedrez) se distinga a simple vista; las líneas van después.
  if (images.turf) {
    g.save(); g.globalAlpha = 0.45;
    tileImage(g, images.turf, X(sx0), Y(sl0), X(sx1) - X(sx0), Y(sl1) - Y(sl0), 4 * s);
    g.restore();
  }
  // 3) Zonas de anotación: tinte del tema y brillo que nace en la línea de gol.
  const zone = (y0, y1, color, fromTop) => {
    g.fillStyle = hexA(color, image ? 0.16 : 0.1); g.fillRect(X(sx0), Y(y0), X(sx1) - X(sx0), Y(y1) - Y(y0));
    const gr = g.createLinearGradient(0, Y(fromTop ? y1 : y0), 0, Y(fromTop ? y0 : y1));
    gr.addColorStop(0, hexA(color, 0.42)); gr.addColorStop(1, hexA(color, 0));
    g.fillStyle = gr; g.fillRect(X(sx0), Y(y0), X(sx1) - X(sx0), Y(y1) - Y(y0));
  };
  zone(oy0, sl0, th.endZone[1], true);
  zone(sl1, oy1, th.endZone[0], false);
  // 4) Pancartas (Estadio Real) dentro de cada zona y postes detrás de ellas.
  if (images.banner) {
    const h = (sl0 - oy0) * 0.86 * s; const w = Math.min((sx1 - sx0) * s * 0.8, h * (images.banner.width / images.banner.height || 5.33));
    g.save(); g.globalAlpha = 0.9;
    g.drawImage(images.banner, X(9) - w / 2, Y((oy0 + sl0) / 2) - h / 2, w, h);
    g.drawImage(images.banner, X(9) - w / 2, Y((sl1 + oy1) / 2) - h / 2, w, h);
    g.restore();
  }
  if (images.goalposts) {
    const w = 6 * s; const h = w * (images.goalposts.height / images.goalposts.width || 0.5);
    g.save(); g.globalAlpha = 0.95;
    g.drawImage(images.goalposts, X(9) - w / 2, Y(FIELD_H) - h, w, h);                 // detrás de mi zona (abajo)
    g.translate(X(9), Y(0)); g.scale(1, -1); g.drawImage(images.goalposts, -w / 2, -h, w, h);   // invertida arriba
    g.restore();
  }
  // 5) Líneas en código (nítidas y alineadas con el motor).
  const lw = Math.max(1.5, s * 0.08);
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.25)'; g.shadowBlur = 2;
  g.fillStyle = th.lines || '#ffffff';
  // Borde exterior y bandas laterales.
  hLine(g, X, Y, sx0, sx1, oy0, lw); hLine(g, X, Y, sx0, sx1, oy1, lw);
  vLine(g, X, Y, sx0, oy0, oy1, lw); vLine(g, X, Y, sx1, oy0, oy1, lw);
  // Líneas de gol (gruesas).
  const gw = Math.max(3, s * 0.18);
  hLine(g, X, Y, sx0, sx1, sl0, gw); hLine(g, X, Y, sx0, sx1, sl1, gw);
  // Línea central y círculo.
  hLine(g, X, Y, sx0, sx1, geo.midline, lw);
  g.strokeStyle = th.lines || '#ffffff'; g.lineWidth = lw;
  if (image) {
    // La imagen se estira a 40 px/casilla en horizontal y 33,75 px/casilla en vertical: su círculo es una elipse en casillas.
    const rpx = CENTER_CIRCLE_PX[look.stadiumId] || 26;
    g.beginPath(); g.ellipse(X(9), Y(geo.midline), (rpx / 40) * s, (rpx / 33.75) * s, 0, 0, Math.PI * 2); g.stroke();
  } else {
    g.beginPath(); g.arc(X(9), Y(geo.midline), 0.9 * s, 0, Math.PI * 2); g.stroke();
  }
  g.shadowBlur = 0;
  // Líneas de yardas (cada yardEvery) y marcas de hash.
  g.globalAlpha = 0.5;
  for (const y of yardLinesOf(geo)) hLine(g, X, Y, sx0, sx1, y, Math.max(1, s * 0.05));
  g.globalAlpha = 0.7;
  const hw = Math.max(1, s * 0.06); const hl = 0.4;
  for (const y of hashMarksOf(geo)) {
    hLine(g, X, Y, sx0, sx0 + hl, y, hw); hLine(g, X, Y, sx1 - hl, sx1, y, hw);
    hLine(g, X, Y, 6 - hl / 2, 6 + hl / 2, y, hw); hLine(g, X, Y, 12 - hl / 2, 12 + hl / 2, y, hw);
  }
  g.restore();
}

// ---------------------------------------------------------------- Pintor completo (estático + capas animadas)
/**
 * Crea el pintor del estadio. opts: { content, stadiumId | stadium, skins, scoreEffect, reducedMotion, mySide (0) }.
 * Uso: createBattleRenderer({ ..., fieldPainter: painter, arena: { theme: painter.arenaTheme }, fieldImage: painter.fieldImage }).
 * Ganchos que llama el renderer: painter(g, geom) (fondo en caché), bgKey(), attach({ on, fx, engine, reducedMotion }),
 * drawStands(ctx, geom) (gradas en las bandas fuera del campo), drawUnder(ctx, geom) (bajo las tropas), drawOver(ctx, geom)
 * (encima: efecto de anotación), destroy().
 */
export function createTouchdownFieldPainter(opts = {}) {
  const content = opts.content || null;
  try { if (content) registerFxLibrary(content); } catch { /* sin biblioteca */ }
  const look = resolveTouchdownLook(opts);
  let reducedMotion = !!opts.reducedMotion;
  const mySide = opts.mySide ?? 0;
  let geo = tdFieldGeometry(opts.field || null, content);
  const th = look.theme;
  const skin = look.skins;
  // Carga (sin bloquear) todo lo del estadio.
  const srcs = touchdownSprites(look);
  for (const src of srcs) loadImg(src);
  try { preload(srcs, 1); } catch { /* nada */ }
  const turfSrc = skin.turf ? skinFrames(skin.turf)[0] : null;
  const postsSrc = skin.goalposts ? skinFrames(skin.goalposts)[0] : null;
  const bannerSrc = skin.endZoneBanner ? skinFrames(skin.endZoneBanner)[0] : null;
  const mascotSrcs = skin.mascot ? skinFrames(skin.mascot) : [];
  const flagSrcs = skin.flags ? skinFrames(skin.flags) : [];
  const boardSrc = skin.scoreboard ? skinFrames(skin.scoreboard)[0] : null;

  // Estado de las animaciones (segundos de reloj real del renderer).
  const st = {
    time: 0,
    score: [0, 0],
    overtime: false,
    cheerUntil: -1, jumpAt: -9, jumpSide: null,
    glows: [],          // { side, t0 } brillo de la zona que anota
    scorer: null,       // { unit, side, x, y, t0 } brillo dorado sobre la tropa que anotó
    effect: null,       // efecto de anotación en curso { def, t, at, ps, state, rnd }
    starsUntil: -1,
    kickoffAt: -9,
    lastTouchdown: null,
    touchdowns: 0,
    effectsPlayed: 0,
    poofs: 0,
  };
  let engineRef = null;
  let fxRef = null;
  const unsub = [];

  function painter(g, geom) {
    if (geom?.field) geo = tdFieldGeometry(geom.field, content);
    paintTouchdownField(g, geom, look, geom?.image || readyImg(look.fieldImage) || null, {
      turf: readyImg(turfSrc), goalposts: readyImg(postsSrc), banner: readyImg(bannerSrc),
    }, geo);
  }
  painter.look = look;
  painter.fieldImage = look.fieldImage;
  painter.arenaTheme = { primary: th.primary, secondary: th.secondary, ground: th.turf, river: th.turf, decor: [], ambience: null };
  painter.geometry = () => geo;
  /** Clave de la caché del fondo: cambia cuando termina de cargar una imagen del campo. */
  painter.bgKey = () => [look.fieldImage, turfSrc, postsSrc, bannerSrc].map((src) => (src && readyImg(src) ? 1 : 0)).join('');
  painter.state = st;
  painter.setReducedMotion = (v) => { reducedMotion = !!v; };

  // ---------- Eventos del motor ----------
  painter.attach = ({ on, fx, engine, reducedMotion: rm } = {}) => {
    if (rm != null) reducedMotion = !!rm;
    engineRef = engine || null;
    fxRef = fx || null;
    if (engine?.state?.field) geo = tdFieldGeometry(engine.state.field, content);
    if (typeof on !== 'function') return;
    const sub = (evt, fn) => { const u = on(evt, fn); if (typeof u === 'function') unsub.push(u); };
    sub('touchdown', (e) => onTouchdown(e));
    sub('kickoff', () => { st.kickoffAt = st.time; st.scorer = null; if (fxRef && !reducedMotion) fxRef.ring(9, geo.midline, { radius: 1.6, color: '#ffffff', life: 0.6, width: 0.12 }); });
    sub('roundStart', () => { st.scorer = null; });
    sub('overtime', () => { st.overtime = true; });
    sub('fieldCleared', () => { st.scorer = null; st.poofs++; });
  };

  function onTouchdown(e = {}) {
    const side = e.side === 1 ? 1 : 0;
    const line = geo.scoreLine[side];
    const x = clamp(Number.isFinite(e.x) ? e.x : (e.unit?.x ?? 9), 1.5, FIELD_W - 1.5);
    if (Array.isArray(e.score)) st.score = [e.score[0] | 0, e.score[1] | 0];
    else st.score[side]++;
    if (e.overtime) st.overtime = true;
    st.touchdowns++;
    st.lastTouchdown = { side, x, line, t0: st.time };
    st.cheerUntil = st.time + CROWD_CHEER_SEC;
    st.jumpAt = st.time; st.jumpSide = side;
    st.glows.push({ side, t0: st.time });
    if (e.unit) st.scorer = { unit: e.unit, side, t0: st.time };
    if (skin.turf && /estrellas/.test(skin.turf.id || '')) st.starsUntil = st.time + 1.2;
    const fx = fxRef;
    if (fx) {
      const cols = [TD_TEAM[side], TD_TEAM_LIGHT[side], '#ffffff', '#ffd54f'];
      const dir = side === 0 ? -1 : 1;   // hacia dentro de la zona de anotación
      if (!reducedMotion) {
        fx.burst(x, line, { count: 46, colors: cols, speed: 6, life: 1.5, size: 0.22, shape: 'rect', up: 7, gravity: 9, drag: 1.2 });
        fx.burst(x, line + dir * 0.6, { count: 18, colors: ['#ffffff', '#ffd54f'], speed: 3.5, life: 0.9, size: 0.18, shape: 'star' });
        fx.ring(x, line, { radius: 3, color: TD_TEAM_LIGHT[side], life: 0.6, width: 0.18 });
        fx.flash(TD_TEAM_LIGHT[side], 0.3, 0.3);
      }
      fx.text(x, line - dir * 1.4, '+1', { color: side === 0 ? '#9cc8ff' : '#ffa3ab', size: 1.1, life: 1.5, rise: 1.6 });
    }
    // Efecto de anotación equipado: solo cuando anota MI tropa.
    if (side === mySide && look.scoreEffect) {
      const parts = scoreEffectParts(look.scoreEffect);
      st.effect = { def: look.scoreEffect, t: 0, x, line, dur: parts.durationMs, ps: createParticles(260), state: {}, rnd: makeRng(1 + st.touchdowns * 977) };
      st.effectsPlayed++;
    }
  }
  painter.onTouchdown = onTouchdown;   // pruebas / vistas previas sin motor

  // ---------- Gradas (bandas fuera del campo) ----------
  function bandsOf(geom) {
    const { ox, oy, W, H, s } = geom;
    const fw = FIELD_W * s; const fh = FIELD_H * s;
    const m = 7;   // marco del campo
    const out = [];
    const top = oy - m; const bottom = H - (oy + fh + m); const left = ox - m; const right = W - (ox + fw + m);
    // Eje local: x a lo largo de la grada, y < 0 hacia fuera (la barandilla mira al campo).
    if (top >= 12) out.push({ id: 'top', len: W, thick: Math.min(top, 3.2 * s), m: [1, 0, 0, 1, 0, oy - m] });
    if (bottom >= 12) out.push({ id: 'bottom', len: W, thick: Math.min(bottom, 3.2 * s), m: [-1, 0, 0, -1, W, oy + fh + m] });
    if (left >= 12) out.push({ id: 'left', len: H, thick: Math.min(left, 3.2 * s), m: [0, -1, 1, 0, ox - m, H] });
    if (right >= 12) out.push({ id: 'right', len: H, thick: Math.min(right, 3.2 * s), m: [0, 1, -1, 0, ox + fw + m, 0] });
    return out;
  }
  painter.bands = bandsOf;

  function crowdFrame(i) {
    if (reducedMotion || look.crowd.length < 2) return 0;
    const cheering = st.time < st.cheerUntil;
    const period = cheering ? CROWD_CHEER_PERIOD : st.overtime ? 0.3 : CROWD_PERIOD;
    return (Math.floor(st.time / period) + i) % 2;
  }
  function jumpK() {
    if (reducedMotion) return 0;
    const k = (st.time - st.jumpAt) / CROWD_JUMP_SEC;
    return k >= 0 && k < 1 ? Math.abs(Math.sin(k * Math.PI * 2)) * (1 - k * 0.5) : 0;
  }
  painter.crowdFrame = crowdFrame;

  painter.drawStands = (ctx, geom) => {
    const dpr = geom.dpr || 1;
    const bands = bandsOf(geom);
    if (!bands.length) return;
    const jump = jumpK();
    for (const b of bands) {
      const [a, bb, c, d, e, f] = b.m;
      ctx.save();
      ctx.setTransform(dpr * a, dpr * bb, dpr * c, dpr * d, dpr * e, dpr * f);
      const T = b.thick;
      // Base de la grada.
      const gr = ctx.createLinearGradient(0, 0, 0, -T);
      gr.addColorStop(0, shade(th.secondary, -0.35)); gr.addColorStop(1, shade(th.secondary, -0.65));
      ctx.fillStyle = gr; ctx.fillRect(0, -T, b.len, T);
      // Grada estrecha (móvil en vertical, unos 14 px): en vez de encoger la fila entera (aficionados de 5 px), se
      // dibujan de cerca tres aficionados por trozo (cabeza y bufanda), que se leen como público y no como un borde.
      const close = T < 24;
      const tileW = close ? T * 1.7 : T * 4;
      const n = Math.ceil(b.len / tileW) + 1;
      for (let i = 0; i < n; i++) {
        const src = look.crowd[crowdFrame(i)] || look.crowd[0];
        const img = readyImg(src);
        const bob = reducedMotion ? 0 : Math.sin(st.time * 3.2 + i * 1.7) * T * 0.025;
        const lift = jump * T * 0.14 * (i % 2 ? 1 : 0.8);
        const y = -T + bob - lift;
        if (img && close) {
          const sh = img.height * 0.74; const sw = Math.min(img.width, sh * 1.7);
          const sx = ((i * 0.37) % 1) * (img.width - sw);
          ctx.drawImage(img, sx, img.height * 0.04, sw, sh, i * tileW, y, tileW, T);
        } else if (img) ctx.drawImage(img, i * tileW, y, tileW, T);
        else drawCrowdDots(ctx, i * tileW, y, tileW, T, i);
      }
      // Barandilla hacia el campo.
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, -2, b.len, 2);
      ctx.restore();
    }
    drawBoard(ctx, geom, bands);
  };
  function drawCrowdDots(ctx, x0, y0, w, h, seed) {
    const cols = th.crowd?.length ? th.crowd : DEFAULT_THEME.crowd;
    const r = Math.max(2, h * 0.16);
    for (let i = 0; i < Math.floor(w / (r * 2.6)); i++) {
      const row = i % 2;
      ctx.fillStyle = cols[(i + seed) % cols.length];
      ctx.beginPath(); ctx.arc(x0 + r + i * r * 2.6, y0 + h * (0.35 + row * 0.3), r, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Marcador del estadio (decoración «scoreboard»): en una grada si hay sitio; si no, en la esquina superior izquierda, fuera
  // de las líneas del campo (no forma parte del césped).
  function drawBoard(ctx, geom, bands) {
    if (!boardSrc) return;
    const img = readyImg(boardSrc);
    if (!img) return;
    const { s, dpr = 1 } = geom;
    let x; let y; let w;
    const top = bands.find((b) => b.id === 'top');
    const side = bands.find((b) => b.id === 'left') || bands.find((b) => b.id === 'right');
    const free = side ? (side.id === 'left' ? geom.ox - 7 : geom.W - geom.ox - FIELD_W * s - 7) - side.thick : 0;
    if (top && top.thick >= 26) { w = Math.min((top.thick - 4) * 2, 6 * s); x = geom.W / 2 - w / 2; y = geom.oy - 7 - w / 2 - 2; }
    else if (side && free >= 70) {
      // Hueco libre de la banda (fuera de la grada): marcador grande arriba.
      w = Math.min(free - 12, 6 * s);
      const cx = side.id === 'left' ? free / 2 : geom.W - free / 2;
      x = cx - w / 2; y = Math.max(6, geom.oy + 6);
    } else if (side && side.thick >= 44) { w = side.thick - 6; x = side.id === 'left' ? geom.ox - 7 - side.thick + 3 : geom.W - (geom.W - geom.ox - FIELD_W * s - 7) + 3; y = Math.max(4, geom.oy + 2); }
    else {
      // Sin gradas (móvil en vertical): pantalla del estadio dentro de la zona de anotación rival, a la izquierda de los
      // postes (x 1,3-5,1), centrada entre el borde exterior y la línea de gol. Va bajo las tropas, como el césped.
      const [oy0] = geo.outer; const sl0 = geo.scoreLine[0]; const sx0 = geo.sideline[0];
      const zoneH = (sl0 - oy0) * s;
      const ratio = img.height / img.width || 0.5;
      w = Math.min(3.8 * s, (zoneH * 0.92) / ratio);
      x = geom.X(sx0 + 0.3); y = geom.Y((oy0 + sl0) / 2) - (w * ratio) / 2;
    }
    const h = w * (img.height / img.width || 0.5);
    ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.drawImage(img, x, y, w, h);
    // Dígitos del marcador (azul = yo, rojo = rival); no van sobre el césped.
    const holo = /holo/.test(skin.scoreboard?.id || '');
    ctx.font = `900 ${Math.round(h * 0.42)}px 'Lilita One', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(2, h * 0.07); ctx.strokeStyle = holo ? '#0d1b3e' : '#3e2723';
    const cy = y + h * 0.52;
    for (const [i, cx] of [[0, x + w * 0.3], [1, x + w * 0.7]]) {
      const v = String(st.score[i] | 0);
      ctx.fillStyle = holo ? (i === 0 ? '#9cc8ff' : '#ffa3ab') : '#ffffff';
      ctx.strokeText(v, cx, cy); ctx.fillText(v, cx, cy);
    }
    ctx.restore();
  }

  // ---------- Bajo las tropas: brillo de zona, banderines, mascota, estrellas del césped, brillo del anotador ----------
  painter.drawUnder = (ctx, geom) => {
    const { X, Y, s } = geom;
    const [sx0, sx1] = geo.sideline;
    // Brillo de la zona que anota: 2 pulsos de ~900 ms con 'lighter' (uno suave con «reducir movimiento»).
    const glowImg = readyImg(look.endzoneGlow);
    for (let i = st.glows.length - 1; i >= 0; i--) {
      const gl = st.glows[i];
      const ms = (st.time - gl.t0) * 1000;
      const pulses = reducedMotion ? 1 : 2;
      if (ms > GLOW_MS * pulses) { st.glows.splice(i, 1); continue; }
      const a = Math.sin(Math.PI * ((ms % GLOW_MS) / GLOW_MS)) * (reducedMotion ? 0.5 : 1);
      const line = geo.scoreLine[gl.side];
      const w = (sx1 - sx0) * s; const h = 4 * s;
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = clamp(a, 0, 1);
      if (glowImg) ctx.drawImage(glowImg, X(sx0), Y(line) - h / 2, w, h);
      else {
        const gr = ctx.createLinearGradient(0, Y(line) - h / 2, 0, Y(line) + h / 2);
        gr.addColorStop(0, 'rgba(255,213,79,0)'); gr.addColorStop(0.5, 'rgba(255,213,79,0.8)'); gr.addColorStop(1, 'rgba(255,213,79,0)');
        ctx.fillStyle = gr; ctx.fillRect(X(sx0), Y(line) - h / 2, w, h);
      }
      ctx.restore();
    }
    // Césped estrellado: brilla un momento al anotar.
    if (st.time < st.starsUntil && turfSrc) {
      const img = readyImg(turfSrc);
      if (img) {
        const k = (st.starsUntil - st.time) / 1.2;
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.25 * Math.sin(Math.PI * k);
        tileImage(ctx, img, X(sx0), Y(geo.scoreLine[0]), X(sx1) - X(sx0), Y(geo.scoreLine[1]) - Y(geo.scoreLine[0]), 4 * s);
        ctx.restore();
      }
    }
    // Banderines en las 4 esquinas de las zonas de anotación (A/B a ~4 fps).
    if (flagSrcs.length) {
      const f = reducedMotion ? 0 : Math.floor(st.time * 4) % flagSrcs.length;
      const img = readyImg(flagSrcs[f]) || readyImg(flagSrcs[0]);
      if (img) {
        const sz = 1.3 * s;
        for (const [fx0, fy0, flip] of [[sx0, geo.scoreLine[0], 1], [sx1, geo.scoreLine[0], -1], [sx0, geo.scoreLine[1], 1], [sx1, geo.scoreLine[1], -1]]) {
          ctx.save(); ctx.translate(X(fx0), Y(fy0)); ctx.scale(flip, 1);
          ctx.drawImage(img, -sz * 0.15, -sz * 0.95, sz, sz);
          ctx.restore();
        }
      }
    }
    // Mascota en la banda izquierda: A en reposo; al anotar, A/B cada 250 ms.
    if (mascotSrcs.length) {
      const cheering = st.time < st.cheerUntil && !reducedMotion;
      const f = cheering ? Math.floor(st.time / 0.25) % mascotSrcs.length : 0;
      const img = readyImg(mascotSrcs[f]) || readyImg(mascotSrcs[0]);
      if (img) {
        const left = geom.ox - 7;
        const sz = left >= 2.2 * s ? Math.min(left - 4, 3 * s) : 2.2 * s;
        const cx = left >= 2.2 * s ? geom.ox - 7 - sz / 2 : X(0.45);
        const hop = cheering ? Math.abs(Math.sin(st.time * 9)) * sz * 0.12 : 0;
        ctx.drawImage(img, cx - sz / 2, Y(geo.midline + 4) - sz - hop, sz, sz);
      }
    }
    // Brillo dorado bajo la tropa que acaba de anotar (el campo está congelado hasta que se limpia).
    const sc = st.scorer;
    if (sc && sc.unit && sc.unit.alive !== false && !sc.unit.removed) {
      const u = sc.unit;
      const k = st.time - sc.t0;
      const pulse = reducedMotion ? 1 : 1 + Math.sin(k * 8) * 0.12;
      const r = Math.max(0.9, (u.radius || 0.5) * 2.2) * s * pulse;
      const x = X(u.x); const y = Y(u.y) - (u.air ? 0.9 * s : 0);
      const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(255,236,140,0.85)'); gr.addColorStop(0.5, 'rgba(255,213,79,0.45)'); gr.addColorStop(1, 'rgba(255,213,79,0)');
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = gr;
      ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.75, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  };

  // ---------- Encima de las tropas: efecto de anotación equipado ----------
  painter.drawOver = (ctx, geom) => {
    const ef = st.effect;
    if (!ef) return;
    const { X, Y, s, W, H, dpr = 1 } = geom;
    const dtMs = Math.max(0, Math.min(0.05, geom.dt || 0)) * 1000;
    ef.t += dtMs;
    // Grande para que se vea bien también en móvil (≈ 7 casillas; mínimo 120 px).
    const size = clamp(7 * s, 120, 300);
    // El héroe se dibuja por encima de la línea: si la zona de anotación está arriba, se baja lo justo para que quepa entero.
    const lineY = Y(ef.line);
    const y = ef.line < FIELD_H / 2 ? Math.max(lineY, Y(0) + size * 0.68) : lineY;
    const at = { x: clamp(X(ef.x), X(0) + size * 0.5, X(FIELD_W) - size * 0.5), y, size };
    if (reducedMotion) {
      // Solo el héroe con un fundido de 600 ms.
      const t = ef.t;
      const a = Math.min(1, t / 200) * (t > 900 ? Math.max(0, 1 - (t - 900) / 600) : 1);
      const img = readyImg(scoreEffectParts(ef.def).hero);
      if (img) { ctx.save(); ctx.globalAlpha = a; const h = size * (img.height / img.width || 1); ctx.drawImage(img, at.x - size / 2, at.y - size * 0.45 - h / 2, size, h); ctx.restore(); }
      if (t >= 1500) st.effect = null;
      return;
    }
    const api = { g: ctx, t: ef.t, dt: dtMs / 1000, u: clamp(Math.min(W || 360, H || 640) / 640, 0.32, 1.5), rnd: ef.rnd, ps: ef.ps, state: ef.state, w: W || at.x * 2, h: H || at.y * 2, k: 1, n: (c) => Math.max(1, Math.round(c)), reduced: false };
    ctx.save();
    if (ef.t <= ef.dur) scoreEffectFrame(api, ef.def, at);
    ctx.restore();
    ef.ps.update(dtMs / 1000);
    ctx.save(); ef.ps.draw(ctx, dpr); ctx.restore();
    if (ef.t > ef.dur && ef.ps.count === 0) st.effect = null;
    else if (ef.t > ef.dur + 2500) st.effect = null;
  };

  /** Avanza el reloj visual (lo llama el renderer una vez por fotograma). */
  painter.tick = (dt) => { st.time += Math.max(0, Math.min(0.1, dt || 0)); };

  painter.destroy = () => { for (const u of unsub.splice(0)) { try { u(); } catch { /* nada */ } } st.effect = null; st.glows.length = 0; st.scorer = null; };
  return painter;
}

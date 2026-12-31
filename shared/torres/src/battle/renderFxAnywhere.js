// =====================================================================================================================
// 2.0 «a cualquier sitio» (design/update_2_0/anywhere/abilities_anywhere.md, AW8): lo que se DIBUJA de las 4 cartas que
// se sueltan en cualquier punto (Bola de Erizos, Mapache Paracaidista, Coco Guerrero, Portal Cuántico). Solo visual: el
// motor no depende de nada de aquí.
//   drawAnywhereKeepoutPreview → vista previa al arrastrar (campo verde, río gris, círculos rojos  alrededor de cada
//                                torre enemiga viva con su radio prohibido).
//   drawPortalZones            → zonas de los portales propios abiertos al arrastrar una tropa normal.
//   drawTelegraphAnywhere      → marca de aterrizaje («landing»): elipse del color del bando, emoji de la carta, anillo
//                                que se cierra y cuenta atrás en segundos. La ven los dos jugadores.
//   drawFlightSprite           → sprite que vuela en parábola (bola, coco) con sombra que crece en el destino.
//   drawParachute              → el mapache colgando del paracaídas mientras cae.
//   drawUnderAnywhere          → línea del globo a su destino, anillo de crecimiento del brote y círculo del portal.
//   anywhereLook               → escala/giro extra (brote 0,6 → 1, erizos/tropas del portal que «se despliegan», globo).
//   installFxAnywhere          → partículas de los eventos del motor (hojitas, confeti, «¡Pop!», polvo, chispas…).
// reducedMotion: sin giro del sprite en vuelo ni balanceo, partículas al 30 %.
// =====================================================================================================================
import { FIELD_W, FIELD_H, RIVER_TOP, RIVER_BOTTOM } from './arenaLayout.js';

const TAU = Math.PI * 2;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const TEAM = ['#3a8dff', '#ff4d5e'];
const TEAM_RGB = [[58, 141, 255], [255, 77, 94]];
const drawNoSign = (ctx, x, y, r) => {
  ctx.save(); ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#d32f2f'; ctx.lineWidth = Math.max(2, r * 0.28);
  ctx.beginPath(); ctx.arc(x, y, r * 0.86, 0, 7); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x - r * 0.6, y - r * 0.6); ctx.lineTo(x + r * 0.6, y + r * 0.6); ctx.stroke(); ctx.restore();
};
const emojiAt = (ctx, str, x, y, px) => { ctx.font = `${px}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#000'; ctx.fillText(str, x, y); };

// ------------------------------------------------------------------ Animaciones de las cartas (anim.spawn / move / attack)
export const ANYWHERE_SPAWN_FAMILY = { hedgehogUncurl: 'pop', sproutBurst: 'pop', coconutThud: 'pop', portalSpiralOpen: 'portal' };
export const ANYWHERE_SPAWN_COLORS = { hedgehogUncurl: ['#c5e1a5', '#8d6e63', '#ffffff'], sproutBurst: ['#76ff03', '#66bb6a', '#c5e1a5'],
  coconutThud: ['#8d6e63', '#a1887f', '#d7ccc8'], portalSpiralOpen: ['#7c4dff', '#18ffff', '#ea80fc'] };
export const ANYWHERE_MOVE_STYLE = {
  raccoonTrot: { bob: 1.2, tilt: 1, squash: 0.03 },        // Mapache: trotecillo
  palmSway: { bob: 0.6, tilt: 1.4, squash: 0.02 },         // Coco Guerrero: se balancea como una palmera
  hedgehogWaddle: { bob: 0.5, tilt: 1.6, squash: 0.06 },   // Erizo: anadea
  balloonBob: { bob: 1.4, tilt: 0.2, squash: 0 },          // Globo: sube y baja suave
};
export const ANYWHERE_ATTACK_KIND = { spoonBonk: 'slam', coconutPunch: 'slam', spinePoke: 'lunge' };
export const ANYWHERE_ATTACK_COLORS = { spoonBonk: ['#cfd8dc', '#ffffff'], coconutPunch: ['#8d6e63', '#c5e1a5'], spinePoke: ['#a1887f', '#ffffff'] };

// ------------------------------------------------------------------ Vista previa de arrastre
/** keepouts = [{x, y, r}] (anywhere.keepoutsFor). Las zonas válidas quedan en verde; el río y los círculos, prohibidos. */
export function drawAnywhereKeepoutPreview(ctx, X, Y, s, keepouts = [], { time = 0, reducedMotion = false } = {}) {
  ctx.save();
  // Recorte al campo: los círculos de las torres de las esquinas no se salen del marco de la arena.
  ctx.beginPath(); ctx.rect(X(0), Y(0), FIELD_W * s, FIELD_H * s); ctx.clip();
  ctx.fillStyle = 'rgba(105,240,174,0.13)'; ctx.fillRect(X(0.5), Y(0.5), (FIELD_W - 1) * s, (FIELD_H - 1) * s);
  ctx.strokeStyle = 'rgba(105,240,174,0.55)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
  ctx.strokeRect(X(0.5), Y(0.5), (FIELD_W - 1) * s, (FIELD_H - 1) * s); ctx.setLineDash([]);
  // Río (salvo los puentes, que tampoco valen para soltar: los invocados son de tierra y el río bloquea).
  ctx.fillStyle = 'rgba(96,104,112,0.45)'; ctx.fillRect(X(0), Y(RIVER_TOP + 0.2), FIELD_W * s, (RIVER_BOTTOM - RIVER_TOP - 0.4) * s);
  for (const z of keepouts) {
    const r = z.r * s;
    ctx.fillStyle = 'rgba(255,50,50,0.26)'; ctx.beginPath(); ctx.arc(X(z.x), Y(z.y), r, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,82,82,0.95)'; ctx.lineWidth = Math.max(2, s * 0.1); ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = reducedMotion ? 0 : -time * 20;
    ctx.beginPath(); ctx.arc(X(z.x), Y(z.y), r, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    //  en el borde que mira al centro del campo (no tapa la torre).
    const dy = z.y < FIELD_H / 2 ? 1 : -1;
    drawNoSign(ctx, X(z.x), Y(z.y + dy * z.r * 0.72), Math.max(14, s * 0.75) / 2);
  }
  ctx.restore();
}

/** Portales propios abiertos (anywhere.openPortals) mientras se arrastra una tropa normal. */
export function drawPortalZones(ctx, X, Y, s, portals = [], { time = 0, reducedMotion = false } = {}) {
  ctx.save();
  for (const p of portals) {
    const r = p.radius * s;
    ctx.fillStyle = 'rgba(105,240,174,0.2)'; ctx.beginPath(); ctx.ellipse(X(p.x), Y(p.y), r, r * 0.85, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(105,240,174,0.95)'; ctx.lineWidth = Math.max(2, s * 0.1); ctx.setLineDash([7, 5]);
    ctx.lineDashOffset = reducedMotion ? 0 : -time * 24;
    ctx.beginPath(); ctx.ellipse(X(p.x), Y(p.y), r, r * 0.85, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.restore();
}

// ------------------------------------------------------------------ Marca de aterrizaje
/** Devuelve true si la telegrafía es «landing» y se ha dibujado. */
export function drawTelegraphAnywhere(ctx, t, X, Y, s, time, reducedMotion) {
  if (t.kind !== 'landing') return false;
  const dur = Math.max(0.05, t.duration || 1);
  const k = clamp01(t.t / dur);
  const left = Math.max(0, dur - t.t);
  const side = t.side === 1 ? 1 : 0;
  const [cr, cg, cb] = TEAM_RGB[side];
  const rgba = (a) => `rgba(${cr},${cg},${cb},${a})`;
  const r = Math.max(0.8, t.radius || 1.2) * s;
  const cx = X(t.x); const cy = Y(t.y);
  const pulse = reducedMotion ? 0.5 : 0.5 + Math.sin(time * 10) * 0.25;
  ctx.save();
  ctx.fillStyle = rgba(0.16 + 0.12 * pulse); ctx.beginPath(); ctx.ellipse(cx, cy, r, r * 0.8, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = rgba(0.95); ctx.lineWidth = Math.max(2, s * 0.09); ctx.setLineDash([8, 6]); ctx.lineDashOffset = reducedMotion ? 0 : -time * 30;
  ctx.beginPath(); ctx.ellipse(cx, cy, r, r * 0.8, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  // Anillo que se cierra: empieza grande y se encoge hasta el borde de la marca al llegar.
  const rr = r * (1 + 0.9 * (1 - k));
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = Math.max(2, s * 0.07);
  ctx.beginPath(); ctx.ellipse(cx, cy, rr, rr * 0.8, 0, 0, TAU); ctx.stroke();
  // Arco de progreso (lo que falta para llegar).
  ctx.strokeStyle = rgba(1); ctx.lineWidth = Math.max(3, s * 0.13);
  ctx.beginPath(); ctx.ellipse(cx, cy, r * 1.08, r * 0.86, 0, -Math.PI / 2, -Math.PI / 2 + k * TAU); ctx.stroke();
  // Emoji de la carta en el centro y la cuenta atrás encima.
  emojiAt(ctx, '!', cx, cy, Math.max(14, s * 0.85));
  const secs = Math.ceil(left - 1e-6);
  if (secs > 0) {
    const ty = cy - r * 0.8 - s * 0.55;
    ctx.font = `900 ${Math.max(14, s * 0.8)}px 'Lilita One', 'Nunito', sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = '#1b1f4b'; ctx.fillStyle = side === 0 ? '#bbdefb' : '#ffcdd2';
    ctx.strokeText(String(secs), cx, ty); ctx.fillText(String(secs), cx, ty);
  }
  ctx.restore();
  return true;
}

// ------------------------------------------------------------------ Vuelo en parábola (bola / coco)
/** f = { fromX, fromY, x, y, t, travel, radius, flight: { arc, spin }, sprite }; img = imagen ya cargada o null. */
export function drawFlightSprite(ctx, f, img, X, Y, s, reducedMotion, fallbackEmoji = '?') {
  const k = clamp01(f.t / Math.max(0.05, f.travel || 1));
  const x = f.fromX + (f.x - f.fromX) * k; const y = f.fromY + (f.y - f.fromY) * k;
  const h = Math.sin(k * Math.PI) * (f.flight?.arc ?? 4.5) * s;
  // Sombra en el suelo bajo la trayectoria (crece al acercarse) y otra en el destino.
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  const sr = s * (0.25 + 0.35 * k);
  ctx.beginPath(); ctx.ellipse(X(x), Y(y), sr, sr * 0.45, 0, 0, TAU); ctx.fill();
  const dr = Math.max(0.6, f.radius || 1) * s * k;
  ctx.fillStyle = 'rgba(0,0,0,0.14)'; ctx.beginPath(); ctx.ellipse(X(f.x), Y(f.y), dr, dr * 0.8, 0, 0, TAU); ctx.fill();
  const size = s * 1.1;
  ctx.translate(X(x), Y(y) - h);
  if (f.flight?.spin !== false && !reducedMotion) ctx.rotate(f.t * 9);
  if (img) { const w = size * (img.width / img.height || 1); ctx.drawImage(img, -w / 2, -size / 2, w, size); }
  else emojiAt(ctx, fallbackEmoji, 0, 0, size * 0.8);
  ctx.restore();
}

// ------------------------------------------------------------------ Paracaídas
/** El mapache bajando 2 casillas con su paracaídas. img = sprite de caída (o el normal); fallback(x, y, size) si no hay. */
export function drawParachute(ctx, e, x, y, s, time, reducedMotion, img, fallback) {
  const d = e.drop || {};
  const k = 1 - clamp01((d.t ?? 0) / Math.max(0.05, d.total || 0.8));   // 0 → arriba, 1 → en el suelo
  const h = (1 - k) * 2 * s + s * 0.15;
  const size = Math.max(s * 1.1, (e.radius || 0.5) * s * 2.6);
  const sway = reducedMotion ? 0 : Math.sin(time * 4 + e.id) * (d.popped ? 0.35 : 0.12);
  ctx.save();
  // Sombra que crece al acercarse al suelo.
  ctx.fillStyle = `rgba(0,0,0,${0.15 + 0.25 * k})`;
  const sr = size * (0.25 + 0.2 * k);
  ctx.beginPath(); ctx.ellipse(x, y + s * 0.1, sr, sr * 0.4, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = TEAM[e.side === 1 ? 1 : 0]; ctx.lineWidth = Math.max(2, s * 0.07); ctx.globalAlpha = 0.6;
  ctx.beginPath(); ctx.ellipse(x, y + s * 0.1, sr * 1.15, sr * 0.48, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
  ctx.translate(x, y - h);
  ctx.rotate(d.popped && !reducedMotion ? time * 7 : sway);
  if (!d.popped && !img) {
    // Sin sprite de caída: un paracaídas dibujado encima de la ficha.
    ctx.fillStyle = e.side === 1 ? '#ef9a9a' : '#90caf9'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, -size * 0.95, size * 0.55, Math.PI, TAU); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-size * 0.5, -size * 0.95); ctx.lineTo(0, -size * 0.35); ctx.lineTo(size * 0.5, -size * 0.95); ctx.stroke();
  }
  if (img) { const w = size * (img.width / img.height || 1); ctx.drawImage(img, -w / 2, -size, w, size); }
  else if (fallback) fallback(0, -size * 0.4, size * 0.75);
  ctx.restore();
  if (d.popped && !reducedMotion) {
    ctx.save(); ctx.fillStyle = '#fff59d';
    for (let i = 0; i < 3; i++) { const a = time * 6 + i * TAU / 3; ctx.beginPath(); ctx.arc(x + Math.cos(a) * size * 0.4, y - h - size * 0.9 + Math.sin(a) * size * 0.1, s * 0.09, 0, TAU); ctx.fill(); }
    ctx.restore();
  }
}

// ------------------------------------------------------------------ Bajo el sprite: globo, brote y portal
export function drawUnderAnywhere(ctx, e, x, y, s, time, reducedMotion, X, Y) {
  const side = e.side === 1 ? 1 : 0;
  if (e.carrier && e.flight && !e.flight.done && e.flight.dest) {
    // Línea discontinua fina del color del bando hasta la marca (los dos ven a dónde va).
    ctx.save(); ctx.strokeStyle = TEAM[side]; ctx.globalAlpha = 0.7; ctx.lineWidth = Math.max(1.5, s * 0.05); ctx.setLineDash([5, 6]);
    ctx.lineDashOffset = reducedMotion ? 0 : -time * 18;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(X(e.flight.dest.x), Y(e.flight.dest.y)); ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
  }
  if (e.rooted && e.growTotal > 0) {
    // Anillo de progreso verde que se llena mientras crece (visible para los dos).
    const k = 1 - clamp01((e.growLeft ?? 0) / e.growTotal);
    const r = Math.max(0.55, e.radius || 0.5) * s * 1.35;
    ctx.save();
    ctx.strokeStyle = 'rgba(27,94,32,0.55)'; ctx.lineWidth = Math.max(3, s * 0.13);
    ctx.beginPath(); ctx.ellipse(x, y + s * 0.1, r, r * 0.5, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#76ff03'; ctx.lineWidth = Math.max(2, s * 0.09);
    ctx.beginPath(); ctx.ellipse(x, y + s * 0.1, r, r * 0.5, 0, -Math.PI / 2, -Math.PI / 2 + k * TAU); ctx.stroke();
    ctx.restore();
  }
  if (e.portal) {
    // Zona del portal: borde discontinuo animado del color del bando y pips de carga; al abrirse, espiral que crece.
    const pg = e.portal;
    const open = !(e.deployTimer > 0);
    const ok = e.deployTotal ? 1 - clamp01((e.deployTimer || 0) / e.deployTotal) : 1;
    const r = (pg.radius || 1.6) * s * (open ? 1 : 0.3 + 0.7 * ok);
    ctx.save();
    const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
    g.addColorStop(0, 'rgba(234,128,252,0.35)'); g.addColorStop(1, 'rgba(24,255,255,0.05)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.85, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = TEAM[side]; ctx.lineWidth = Math.max(2, s * 0.09); ctx.setLineDash([9, 6]); ctx.lineDashOffset = reducedMotion ? 0 : -time * 26;
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.85, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    // Espiral violeta-cian.
    ctx.strokeStyle = 'rgba(124,77,255,0.7)'; ctx.lineWidth = Math.max(1.5, s * 0.05); ctx.beginPath();
    const rot = reducedMotion ? 0 : time * 2.2;
    for (let i = 0; i <= 40; i++) { const a = rot + i * 0.38; const rr = r * 0.75 * (i / 40); const px = x + Math.cos(a) * rr; const py = y + Math.sin(a) * rr * 0.85; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
    ctx.stroke();
    // Pips de carga (llenos = cargas que quedan).
    const max = Math.max(1, pg.max || pg.charges || 1);
    for (let i = 0; i < max; i++) {
      const px = x + (i - (max - 1) / 2) * s * 0.42; const py = y + r * 0.85 + s * 0.3;
      ctx.beginPath(); ctx.arc(px, py, s * 0.14, 0, TAU);
      ctx.fillStyle = i < pg.charges ? '#18ffff' : 'rgba(255,255,255,0.25)'; ctx.fill();
      ctx.strokeStyle = '#311b92'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    ctx.restore();
  }
}

/** Escala/giro extra de las unidades «a cualquier sitio» (brote, tropas del portal, globo): { scale, rot }. */
export function anywhereLook(e, time, reducedMotion) {
  let scale = 1; let rot = 0;
  if (e.rooted && e.growTotal > 0) scale *= 0.6 + 0.4 * (1 - clamp01((e.growLeft ?? 0) / e.growTotal));
  // Tropa que sale por el Portal: escala 0,2 → 1 durante su despliegue (los erizos ya «se desenrollan» con hedgehogUncurl).
  if (e.warped && e.deployTimer > 0 && e.deployTotal > 0) scale *= 0.2 + 0.8 * (1 - clamp01(e.deployTimer / e.deployTotal));
  if (e.carrier && !reducedMotion) rot = Math.sin(time * 2.4 + e.id) * 0.07;   // globo: ±4°
  return { scale, rot };
}

// ------------------------------------------------------------------ Eventos del motor → partículas
export function installFxAnywhere(on, fx, { reducedMotion = false, cap = (n) => Math.min(16, n) } = {}) {
  const B = (x, y, o) => fx.burst(x, y, { ...o, count: cap(reducedMotion ? Math.max(1, Math.round((o.count || 8) * 0.3)) : (o.count || 8)) });
  const LEAVES = ['#66bb6a', '#9ccc65', '#c5e1a5', '#2e7d32'];
  // Bola de Erizos: al caer, 8 hojitas y «¡boing!».
  on('spell', (e) => {
    if (!e.impact || e.cardId !== 'bola_erizos') return;
    B(e.x, e.y - 0.3, { count: 8, colors: LEAVES, speed: 3, life: 0.7, size: 0.2, shape: 'rect', up: 2, gravity: 6 });
    fx.text(e.x, e.y - 1.4, '¡boing!', { color: '#c5e1a5', size: 0.5, life: 0.8 });
  });
  // Globo: confeti de goma y «¡Pop!» si explota; si llega, se va flotando con una nubecita.
  on('balloonPop', (e) => {
    B(e.x, e.y - 1, { count: 14, colors: ['#ffd54f', '#42a5f5', '#ef5350', '#ffffff'], speed: 3.5, life: 0.8, size: 0.16, shape: 'rect', gravity: 6 });
    fx.text(e.x, e.y - 2, '¡Pop!', { color: '#fff59d', size: 0.6, life: 0.9 });
  });
  on('balloonLeave', (e) => B(e.x, e.y - 1, { count: 5, colors: ['#ffffff', '#e3f2fd'], speed: 0.8, life: 0.7, size: 0.35, shape: 'smoke' }));
  on('parachuteLand', (e) => {
    fx.ring(e.x, e.y, { radius: e.popped ? 0.8 : (e.radius || 1.5), color: '#d7ccc8', life: 0.45, width: 0.16, fill: e.popped ? null : 'rgba(215,204,200,0.2)' });
    B(e.x, e.y, { count: e.popped ? 5 : 12, colors: ['#d7ccc8', '#bcaaa4', '#ffffff'], speed: 3, life: 0.55, size: 0.26, shape: 'smoke' });
  });
  on('dizzy', (e) => fx.text(e.x, e.y - 1.8, '¡Qué mareo!', { size: 0.45, life: 1 }));
  // Coco: «¡toc!» al caer, hojas en abanico al brotar y dos mitades al romperse.
  on('seedPlant', (e) => {
    fx.ring(e.x, e.y, { radius: 0.8, color: '#8d6e63', life: 0.35, width: 0.12 });
    B(e.x, e.y - 0.2, { count: 6, colors: ['#8d6e63', '#a1887f', '#d7ccc8'], speed: 2, life: 0.45, size: 0.2, shape: 'smoke' });
    fx.text(e.x, e.y - 1.2, '¡toc!', { color: '#d7ccc8', size: 0.45, life: 0.7 });
  });
  on('sprout', (e) => {
    fx.ring(e.x, e.y, { radius: 1.2, color: '#76ff03', life: 0.45, width: 0.14 });
    B(e.x, e.y - 0.5, { count: 10, colors: LEAVES, speed: 3.2, life: 0.75, size: 0.22, shape: 'rect', up: 3, gravity: 5 });
  });
  on('seedCrack', (e) => {
    B(e.x, e.y - 0.3, { count: 6, colors: LEAVES, speed: 1.6, life: 0.9, size: 0.2, shape: 'rect', gravity: 4 });
    B(e.x, e.y - 0.3, { count: 2, colors: ['#6d4c41', '#8d6e63'], speed: 2.2, life: 0.7, size: 0.32, shape: 'circle', gravity: 7 });
  });
  // Portal: se abre en espiral, destello al sacar una tropa e implosión de 12 chispas al cerrarse.
  on('portalOpen', (e) => {
    for (let i = 0; i < 2; i++) fx.ring(e.x, e.y, { radius: (e.radius || 1.6) * (0.6 + i * 0.4), color: i ? '#18ffff' : '#7c4dff', life: 0.5 + i * 0.2, width: 0.14 });
    B(e.x, e.y - 0.4, { count: 12, colors: ['#7c4dff', '#18ffff', '#ea80fc'], speed: 2.4, life: 0.7, size: 0.15, shape: 'star', glow: true });
  });
  on('portalWarp', (e) => {
    fx.ring(e.x, e.y, { radius: 1, color: '#ea80fc', life: 0.35, width: 0.14, fill: 'rgba(124,77,255,0.2)' });
    B(e.x, e.y - 0.5, { count: 8, colors: ['#ffffff', '#18ffff', '#ea80fc'], speed: 2.6, life: 0.45, size: 0.14, shape: 'star' });
  });
  on('portalClose', (e) => B(e.x, e.y - 0.4, { count: 12, colors: ['#7c4dff', '#311b92', '#18ffff'], speed: 1.4, life: 0.5, size: 0.14, shape: 'star', gravity: 0 }));
}

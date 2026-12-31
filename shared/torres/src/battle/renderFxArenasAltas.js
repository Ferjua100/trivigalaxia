// =====================================================================================================================
// 3.8 — Presentación de las cartas nuevas de las arenas 9–20 (design/cards_arenas_altas/SPEC.md §3). Solo canvas 2D sobre
// los sprites; nada de esto toca la simulación. Pistas `anim` nuevas (aparición, paso, ataque) y los efectos de las 4
// mecánicas nuevas: el halo de color del Alebrije (colorShift), el círculo protector de la Generala (guard_aura), el
// «×1, ×2, ×3» de la Leona (combo) y la cara del Dado (dice). Los números y símbolos los dibuja el juego: nunca van
// dentro de las imágenes. Movimiento reducido: sin parpadeos (halos fijos).
// =====================================================================================================================
import { FIELD_W, FIELD_H } from './arenaLayout.js';
const TAU = Math.PI * 2;

// ------------------------------------------------------------------ Hechizos con forma (Ola Revoltosa, Muro de Llamas)
/** Franja real de un hechizo con `shape` (misma cuenta que spellRect del motor): centrada en (x, y) y recortada al campo. */
export function spellShapeRect(shape, x, y) {
  if (!shape) return null;
  const len = shape.length ?? 7; const wid = shape.width ?? 1.2;
  const w = shape.orient === 'along' ? wid : len; const h = shape.orient === 'along' ? len : wid;
  const x0 = Math.max(0, x - w / 2); const x1 = Math.min(FIELD_W, x + w / 2);
  const y0 = Math.max(0, y - h / 2); const y1 = Math.min(FIELD_H, y + h / 2);
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
}
/** Colores del impacto de una franja según la pista `anim.impact` (waveCrash = agua y espuma). */
export const RECT_IMPACT_COLORS = { waveCrash: ['#4fc3f7', '#e1f5fe', '#ffffff', '#0288d1'] };
/** Mira de arrastre de un hechizo con forma: la franja entera, para que se vea a quién va a alcanzar. */
export function drawSpellRectAim(ctx, rect, X, Y, s, valid) {
  const x0 = X(rect.x - rect.w / 2); const y0 = Y(rect.y - rect.h / 2);
  ctx.fillStyle = valid ? 'rgba(255,255,255,0.18)' : 'rgba(255,60,60,0.25)';
  ctx.strokeStyle = valid ? '#ffffff' : '#ff5252'; ctx.lineWidth = 3;
  ctx.fillRect(x0, y0, rect.w * s, rect.h * s); ctx.strokeRect(x0, y0, rect.w * s, rect.h * s);
}
/** Destello de la franja al impactar (f = {x, y, w, h, t, life, color}). Con movimiento reducido no late: solo se apaga. */
export function drawRectFlash(ctx, f, X, Y, s, reducedMotion) {
  const k = Math.max(0, Math.min(1, f.t / f.life));
  const grow = reducedMotion ? 1 : 0.85 + 0.15 * Math.min(1, k * 4);
  const w = f.w * s; const h = f.h * s * grow;
  const x0 = X(f.x - f.w / 2); const y0 = Y(f.y) - h / 2;
  ctx.save();
  ctx.globalAlpha = (1 - k) * 0.55; ctx.fillStyle = f.color; ctx.fillRect(x0, y0, w, h);
  ctx.globalAlpha = (1 - k) * 0.9; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(2, s * 0.12); ctx.strokeRect(x0, y0, w, h);
  ctx.restore();
}

export const ARENAS_ALTAS_SPAWN_FAMILY = { stompIn: 'drop', splashIn: 'pop', popIn: 'pop', paperSwirlIn: 'fly', dropBounce: 'drop', dashIn: 'slide', sproutUp: 'rise',
  warpIn: 'portal', tumbleIn: 'pop', bubbleRiseIn: 'rise', pounceIn: 'pop' };
export const ARENAS_ALTAS_SPAWN_COLORS = { stompIn: ['#d7ccc8', '#ffe0b2'], splashIn: ['#80deea', '#ffffff', '#4dd0e1'], popIn: ['#c5e1a5', '#ffffff'],
  paperSwirlIn: ['#ec407a', '#26c6da', '#ffca28', '#ab47bc'], dropBounce: ['#f48fb1', '#ffb74d', '#4dd0e1', '#fff59d'], dashIn: ['#ffab40', '#ff7043', '#fff59d'],
  sproutUp: ['#fdd835', '#7cb342', '#ffffff'], warpIn: ['#18ffff', '#b388ff', '#ffffff'], tumbleIn: ['#b388ff', '#18ffff', '#ffffff'],
  bubbleRiseIn: ['#80deea', '#ffe082', '#ffffff'], pounceIn: ['#ffd54f', '#ef5350', '#ffffff'] };
export const ARENAS_ALTAS_MOVE_STYLE = {
  surfGlide: { bob: 0.4, tilt: 0.9, squash: 0.04 },      // Tiburón Surfero: se desliza sobre su tabla
  sprintTrail: { bob: 1.1, tilt: 0.8, squash: 0.06 },    // Avestruz de Ascuas: zancadas rápidas
  hoverBob: { bob: 1.4, tilt: 0.15, squash: 0 },         // Platillo y Pez Linterna: flotan
  hopRoll: { bob: 1.8, tilt: 1.2, squash: 0.1 },         // Dado Saltarín: avanza a saltitos
};
export const ARENAS_ALTAS_ATTACK_KIND = { dartSpit: 'shot', sandSpark: 'shot', boardBonk: 'slam', zapBonk: 'lunge', featherThrow: 'shot', hornRam: 'lunge', petalBurst: 'shot',
  beakPeck: 'lunge', sunBeam: 'shot', laserZap: 'shot', diceSlam: 'slam', boulderLob: 'shot', lightBubble: 'shot', clawCombo: 'lunge', trunkSwing: 'slam' };
export const ARENAS_ALTAS_ATTACK_COLORS = { dartSpit: ['#aed581', '#ffffff'], sandSpark: ['#ffe082', '#ffcc80'], boardBonk: ['#fff176', '#80deea'], zapBonk: ['#fff59d', '#81d4fa'],
  featherThrow: ['#b3e5fc', '#e1bee7', '#ffffff'], hornRam: ['#ce93d8', '#ffffff'], petalBurst: ['#ec407a', '#ffca28', '#26c6da'], beakPeck: ['#ffab40', '#ff7043'],
  sunBeam: ['#fff176', '#ffffff'], laserZap: ['#18ffff', '#ffffff'], diceSlam: ['#b388ff', '#18ffff'], boulderLob: ['#bcaaa4', '#d7ccc8'], lightBubble: ['#ffe082', '#80deea'],
  clawCombo: ['#ffd54f', '#ffffff'], trunkSwing: ['#b0bec5', '#ffd54f'] };

/** Colores del Alebrije por fase (halo, anillo y texto). */
export const COLOR_PHASE_LOOK = {
  red: { color: '#ef5350', glow: '239,83,80', label: '¡Rojo!' },
  blue: { color: '#42a5f5', glow: '66,165,245', label: '¡Azul!' },
  green: { color: '#66bb6a', glow: '102,187,106', label: '¡Verde!' },
};
/** Texto flotante de un golpe del combo («×1», «×2», «×3»). */
export const comboText = (mult) => `×${Math.round((Number(mult) || 1) * 10) / 10}`;
/** Texto flotante de una tirada del dado: la cara con sus puntos (⚀…⚅, símbolos de siempre) y la cuenta «×N». */
export function diceText(face) {
  const f = Math.max(1, Math.floor(Number(face) || 1));
  return f <= 6 ? `${String.fromCodePoint(0x2680 + f - 1)} ×${f}` : `×${f}`;
}

export function installFxArenasAltas(on, fx, { cap = (n) => Math.min(16, n) } = {}) {
  const B = (x, y, o) => fx.burst(x, y, { ...o, count: cap(o.count || 8) });
  on('colorShift', (e) => {
    const L = COLOR_PHASE_LOOK[e.phase]; const u = e.unit; if (!L || !u) return;
    fx.ring(u.x, u.y - 0.6, { radius: 1.3, color: L.color, life: 0.5, width: 0.16 });
    B(u.x, u.y - 0.8, { count: 12, colors: [L.color, '#ffffff'], speed: 2.2, life: 0.6, size: 0.15, shape: 'star' });
    fx.text(u.x, u.y - 2.3, L.label, { color: L.color, size: 0.5, life: 1 });
  });
  on('combo', (e) => {
    const big = !!e.last;
    fx.text(e.x, e.y - 1.6, comboText(e.mult), { color: big ? '#ffd54f' : '#ffffff', size: big ? 0.8 : 0.45 + 0.1 * (e.step || 1), life: big ? 1.1 : 0.7 });
    if (big) { fx.ring(e.x, e.y - 0.4, { radius: 1.2, color: '#ffd54f', life: 0.35, width: 0.14 }); B(e.x, e.y - 0.6, { count: 10, colors: ['#ffd54f', '#ffffff', '#ef5350'], speed: 3, life: 0.5, size: 0.14, shape: 'star' }); }
  });
  on('dice', (e) => {
    const top = e.face >= 6;
    fx.text(e.x, e.y - 1.6, diceText(e.face), { color: top ? '#ffd54f' : e.face === 1 ? '#b0bec5' : '#e1bee7', size: top ? 0.8 : 0.55, life: 0.9 });
    if (top) B(e.x, e.y - 0.6, { count: 10, colors: ['#b388ff', '#18ffff', '#ffffff'], speed: 2.6, life: 0.5, size: 0.14, shape: 'rect' });
  });
}

/** Debajo del sprite: círculo dorado suave de la Generala (guard_aura) y aro dorado en los pies de quien está protegido. */
export function drawUnderArenasAltas(ctx, e, x, y, s, time, reducedMotion) {
  if (e.guardAura > 0 && e.alive !== false && !(e.deployTimer > 0)) {
    const r = e.guardAura * s; const pulse = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(time * 2.2 + e.id);
    ctx.save();
    ctx.globalAlpha = 0.1 + 0.05 * pulse; ctx.fillStyle = '#ffd54f';
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.8, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = 0.35 + 0.2 * pulse; ctx.strokeStyle = '#ffca28'; ctx.lineWidth = Math.max(1.5, s * 0.06);
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.8, 0, 0, TAU); ctx.stroke();
    ctx.restore();
  }
  if (e.auraGuard > 0) {
    ctx.save(); ctx.globalAlpha = 0.75; ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = Math.max(1.5, s * 0.07);
    ctx.beginPath(); ctx.ellipse(x, y, s * 0.55, s * 0.3, 0, 0, TAU); ctx.stroke(); ctx.restore();
  }
}

/** Encima del sprite: halo del color actual del Alebrije y una píldora con ese color sobre su cabeza. */
export function drawOverArenasAltas(ctx, e, x, cy, topY, size, s, time, reducedMotion) {
  const L = e.colorPhase ? COLOR_PHASE_LOOK[e.colorPhase] : null;
  if (!L) return;
  const pulse = reducedMotion ? 0.6 : 0.6 + 0.4 * Math.sin(time * 4 + e.id);
  ctx.save();
  ctx.globalAlpha = 0.28 + 0.22 * pulse;
  const g = ctx.createRadialGradient(x, cy, size * 0.15, x, cy, size * 0.75);
  g.addColorStop(0, `rgba(${L.glow},0.85)`); g.addColorStop(1, `rgba(${L.glow},0)`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, cy, size * 0.75, 0, TAU); ctx.fill();
  ctx.globalAlpha = 1; ctx.fillStyle = L.color; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.2, s * 0.05);
  const w = s * 0.5; const h = s * 0.18; const px = x - w / 2; const py = topY - s * 0.32; const r = h / 2;
  ctx.beginPath(); ctx.moveTo(px + r, py); ctx.lineTo(px + w - r, py); ctx.arc(px + w - r, py + r, r, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(px + r, py + h); ctx.arc(px + r, py + r, r, Math.PI / 2, Math.PI * 1.5); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

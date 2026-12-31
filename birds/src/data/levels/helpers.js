// Ayudas para diseñar niveles (compartidas por todos los mundos).
//
// Todas las ayudas calculan la `y` EXACTA a partir de la superficie de apoyo (`base` = y de la
// cara superior de lo que hay debajo; el suelo es G = GROUND_Y = 800). Así las estructuras
// aparecen apoyadas, sin solapes ni huecos, y no se mueven al empezar el nivel.
//
// API (todas puras, devuelven definiciones de nivel; x,y = centro en px de mundo):
//   T, G                                  grosor estándar de tablón (22) y y del suelo (800)
//   post(m, x, base, h, w = T)            poste vertical  → {m,x,y,w,h}
//   beam(m, x, base, w, h = T)            viga horizontal → {m,x,y,w,h}
//   box(m, x, base, s = 44)               caja cuadrada   → {m,x,y,w,h}
//   foe(type, x, base)                    enemigo apoyado (usa el radio real) → {type,x,y}
//   frame(m, cx, base, span, h, opts)     2 postes + viga encima: {blocks, top}
//        opts: {beamM, pw (ancho poste, T), bh (grosor viga, T)}; span = ancho total de la viga;
//        hueco interior = span − 2·pw; top = cara superior de la viga.
//   stack(m, x, base, n, s = 44)          columna de n cajas: {blocks, top}
//   pyramid(m, cx, base, rows, s = 44)    pirámide de cajas (rows abajo, 1 arriba): {blocks, top}
//   guard(type, x, base, m = 'glass', w = 12, h = 40)  enemy "protegido" entre dos vallas finas
//        separadas 1 px: {enemy, blocks}. Úsalo para enemigos en lo alto de estructuras altas:
//        el cuerpo poligonal del enemigo apoya en un vértice y, si la torre vibra al asentarse,
//        rodaría ~10 px; las vallas lo sujetan. Necesita un apoyo de 2·radio + 2 + 2·w de ancho.
//   seat(type, x, base, m = 'wood', s = 30, gap = 12)  enemigo "sentado" entre dos tacos
//        separados `gap` px: apoya en dos esquinas y no rueda. {enemy, blocks}. Ancho = 2·s + gap.
//        (hueco pequeño → empuje lateral bajo; usa madera o piedra, el hielo/cristal resbala)
//        Recomendado para enemigos en lo alto de torres altas (mejor que guard).
//   checkLevel(level)                     valida un nivel → lista de problemas (vacía = OK):
//        solapes, bloques/enemigos flotando, apoyos inestables, fuera de x ∈ [1100, 2250].

import { variantScale } from '../variants.js';
import { GROUND_Y } from '../../config/constants.js';
import { ENEMIES } from '../enemies.js';

export const G = GROUND_Y;
export const T = 22;

/** Poste vertical apoyado en la superficie `base` */
export const post = (m, x, base, h, w = T) => ({ m, x, y: base - h / 2, w, h });
/** Viga horizontal apoyada en `base` */
export const beam = (m, x, base, w, h = T) => ({ m, x, y: base - h / 2, w, h });
/** Caja cuadrada apoyada en `base` */
export const box = (m, x, base, s = 44) => ({ m, x, y: base - s / 2, w: s, h: s });
/** Enemigo apoyado en `base` (usa su radio real; 1 px de margen para no nacer solapado) */
/** Factor de tamaño de una entrada: su variante o, si no tiene, la del tipo (los élites nacen 'elite') */
const scaleOf = (type, entry) => variantScale(entry && entry.variant ? entry : { variant: (ENEMIES[type] || {}).variant });
export const foe = (type, x, base, extra = null) => ({ type, x, y: base - Math.round(ENEMIES[type].radius * scaleOf(type, extra)) - 1, ...(extra || {}) });
// 4.0: foe('helmet', x, base, { variant: 'elite' }) coloca la variante con su tamaño real (data/variants.js)

/** Marco: dos postes y una viga encima. Devuelve {blocks, top} */
export function frame(m, cx, base, span, h, opts = {}) {
  const pw = opts.pw || T;
  const bh = opts.bh || T;
  const off = span / 2 - pw / 2;
  const blocks = [post(m, cx - off, base, h, pw), post(m, cx + off, base, h, pw), beam(opts.beamM || m, cx, base - h, span, bh)];
  return { blocks, top: base - h - bh };
}

/** Columna de n cajas iguales. Devuelve {blocks, top} */
export function stack(m, x, base, n, s = 44) {
  const blocks = [];
  for (let i = 0; i < n; i++) blocks.push(box(m, x, base - i * s, s));
  return { blocks, top: base - n * s };
}

/** Pirámide de cajas: `rows` cajas en la fila de abajo y una menos en cada fila. Devuelve {blocks, top} */
export function pyramid(m, cx, base, rows, s = 44) {
  const blocks = [];
  for (let r = 0; r < rows; r++) {
    const n = rows - r;
    const x0 = cx - ((n - 1) * s) / 2;
    for (let i = 0; i < n; i++) blocks.push(box(m, x0 + i * s, base - r * s, s));
  }
  return { blocks, top: base - rows * s };
}

/** Enemigo sujeto entre dos vallas (no rueda al asentarse la estructura). Devuelve {enemy, blocks} */
export function guard(type, x, base, m = 'glass', w = 12, h = 40) {
  const r = ENEMIES[type].radius;
  const off = r + 1 + w / 2;
  return { enemy: foe(type, x, base), blocks: [post(m, x - off, base, h, w), post(m, x + off, base, h, w)] };
}

/** Enemigo sentado entre dos tacos (apoyo en dos esquinas: estable). Devuelve {enemy, blocks} */
export function seat(type, x, base, m = 'wood', s = 30, gap = 12) {
  const r = ENEMIES[type].radius;
  const g = gap;
  const off = g / 2 + s / 2;
  const top = base - s;
  // el cuerpo es un polígono de 14 lados con un vértice abajo: profundidad de su borde inferior
  // a una distancia g/2 del eje (las esquinas de los tacos tocan ese borde)
  const phi = (2 * Math.PI) / 14;
  const depth = r - ((g / 2) * (1 - Math.cos(phi))) / Math.sin(phi);
  const y = top - depth - 0.5;
  return { enemy: { type, x, y }, blocks: [box(m, x - off, base, s), box(m, x + off, base, s)] };
}

// ---------------------------------------------------------------------------
// Validación (herramienta de diseño / QA; no se usa durante el juego)
// ---------------------------------------------------------------------------
const EPS = 0.6;

/** Comprueba que un nivel está bien construido. Devuelve una lista de textos con problemas. */
// INTEGRACIÓN 2.0: radio de los jefes BossBase (copia de static config.radius de entities/bosses/*;
// no se importa el registro para que este archivo siga siendo usable desde Node sin Phaser)
export const BOSS_RADII = { golem: 82, iceQueen: 72, king: 84, lavaDragon: 74, robot: 78, shadowLord: 62, shadowKing: 104, emperor: 98, kronos: 98, ignar: 98, zerath: 96, astrion: 100, spiderQueen: 90, colossus: 98, darkPhoenix: 88, kraken: 96, skeletonKing: 90, meteorEater: 94 }; // 4.0: si cambias el radio de un jefe v4, cámbialo aquí también
const FLOATING_BOSSES = new Set(['shadowLord', 'robot']);

/** Radio de colisión de una entrada de enemigo del nivel (jefes 2.0 incluidos) */
export function enemyRadius(e) {
  if (e.bossConfig && e.bossConfig.radius) return e.bossConfig.radius;
  if (e.type === 'boss' && e.bossType && BOSS_RADII[e.bossType]) return BOSS_RADII[e.bossType];
  return Math.round((ENEMIES[e.type] || ENEMIES.basic).radius * scaleOf(e.type, e)); // 4.0: las variantes son más grandes
}

/** ¿Este enemigo flota a propósito? (voladores, fantasmas, drones, jefes que levitan) */
function floatsOnPurpose(e) {
  const def = ENEMIES[e.type] || {};
  const beh = (e.behavior && (e.behavior.id || e.behavior)) || def.behavior;
  return !!(def.ignoreGravity || e.ignoreGravity || ['flying', 'hover', 'ufo', 'swoop', 'ghost'].includes(beh) || (e.bossType && FLOATING_BOSSES.has(e.bossType)));
}

export function checkLevel(level) {
  const out = [];
  const bl = level.blocks || [];
  const en = level.enemies || [];
  const rect = (b) => ({ l: b.x - b.w / 2, r: b.x + b.w / 2, t: b.y - b.h / 2, bt: b.y + b.h / 2 });
  const R = bl.map(rect);

  // solapes entre bloques
  for (let i = 0; i < bl.length; i++) {
    for (let j = i + 1; j < bl.length; j++) {
      const a = R[i],
        b = R[j];
      const ox = Math.min(a.r, b.r) - Math.max(a.l, b.l);
      const oy = Math.min(a.bt, b.bt) - Math.max(a.t, b.t);
      if (ox > EPS && oy > EPS) out.push(`solape bloques #${i} y #${j}`);
    }
  }

  // apoyo: el centro de cada bloque debe quedar dentro del tramo cubierto por sus apoyos
  // 3.0: fosos (mecánica 'pit'): el suelo tiene huecos y cada foso tiene su propio fondo
  const pits = (level.mechanics || []).filter((m) => m && m.type === 'pit').map((m) => ({ l: (m.x ?? 1700) - (m.w ?? 220) / 2, r: (m.x ?? 1700) + (m.w ?? 220) / 2, floor: G + (m.depth ?? 90) }));
  const supportSpan = (bottom, l, r, self) => {
    if (Math.abs(bottom - G) < EPS && !pits.some((p) => p.l < r && p.r > l)) return { l: -1e9, r: 1e9 };
    let sl = Infinity,
      sr = -Infinity;
    const cover = (a, b) => {
      const ol = Math.max(a, l),
        or = Math.min(b, r);
      if (or - ol > EPS) {
        sl = Math.min(sl, ol);
        sr = Math.max(sr, or);
      }
    };
    if (Math.abs(bottom - G) < EPS) {
      // suelo firme = lo que queda fuera de los fosos
      let x = -1e9;
      for (const p of pits.slice().sort((a, b) => a.l - b.l)) {
        cover(x, p.l);
        x = Math.max(x, p.r);
      }
      cover(x, 1e9);
    }
    for (const p of pits) if (Math.abs(bottom - p.floor) < EPS) cover(p.l, p.r);
    R.forEach((s, k) => {
      if (k === self) return;
      if (Math.abs(s.t - bottom) > EPS) return;
      const ol = Math.max(s.l, l),
        or = Math.min(s.r, r);
      if (or - ol > EPS) {
        sl = Math.min(sl, ol);
        sr = Math.max(sr, or);
      }
    });
    return sl <= sr ? { l: sl, r: sr } : null;
  };
  bl.forEach((b, i) => {
    if (b.angle) return;
    // 3.0: plataformas estáticas, cinemáticas, colgadas, sujetas (trampas) o sensores se sostienen solas
    if (b.static || b.move || b.hang || b.hold || b.sensor) {
      if (R[i].l < 1100 - EPS && !b.static) out.push(`bloque #${i} fuera de 1100..2250`);
      return;
    }
    const a = R[i];
    const sp = supportSpan(a.bt, a.l, a.r, i);
    if (!sp) out.push(`bloque #${i} (${b.m} ${b.x},${b.y}) flotando`);
    else if (b.x < sp.l - EPS || b.x > sp.r + EPS) out.push(`bloque #${i} (${b.m} ${b.x},${b.y}) inestable`);
    if (a.l < 1100 - EPS || a.r > 2250 + EPS) out.push(`bloque #${i} fuera de 1100..2250`);
  });

  // enemigos: apoyados (punto de contacto sobre un bloque o el suelo) y sin tocar bloques
  en.forEach((e, i) => {
    const r = enemyRadius(e);
    const bottom = e.y + r + 1;
    let sp = floatsOnPurpose(e) || e.target ? { l: e.x, r: e.x } : supportSpan(bottom, e.x - 1, e.x + 1, -1);
    if (!sp) {
      // ¿sentado entre dos apoyos? (una esquina a cada lado, a ≤ 2 px de su contorno)
      let left = false,
        right = false;
      R.forEach((s) => {
        const cx = Math.max(s.l, Math.min(e.x, s.r));
        const cy = Math.max(s.t, Math.min(e.y, s.bt));
        const d = Math.hypot(e.x - cx, e.y - cy);
        if (cy > e.y && d < r + 2) {
          if (cx < e.x) left = true;
          if (cx > e.x) right = true;
        }
      });
      if (left && right) sp = { l: e.x, r: e.x };
    }
    if (!sp) out.push(`enemigo #${i} (${e.type} ${e.x},${e.y}) flotando`);
    R.forEach((s, k) => {
      const cx = Math.max(s.l, Math.min(e.x, s.r));
      const cy = Math.max(s.t, Math.min(e.y, s.bt));
      if (Math.hypot(e.x - cx, e.y - cy) < r - EPS) out.push(`enemigo #${i} solapa bloque #${k}`);
    });
    en.forEach((o, j) => {
      if (j <= i) return;
      const r2 = enemyRadius(o);
      if (Math.hypot(e.x - o.x, e.y - o.y) < r + r2) out.push(`enemigo #${i} solapa enemigo #${j}`);
    });
    if (e.x < 1100 || e.x > 2250) out.push(`enemigo #${i} fuera de 1100..2250`);
  });
  // 3.0: cada fase (level.phases o mecánica 'phases') se valida como un mini-nivel
  const phases = Array.isArray(level.phases) ? level.phases : ((level.mechanics || []).find((m) => m && m.type === 'phases') || {}).phases || [];
  phases.forEach((ph, i) => {
    for (const msg of checkLevel({ blocks: ph.blocks || [], enemies: ph.enemies || [], mechanics: [...(level.mechanics || []).filter((m) => m && m.type === 'pit'), ...(ph.mechanics || [])] })) out.push(`fase ${i + 2}: ${msg}`);
  });
  return out;
}

export default { G, T, post, beam, box, foe, frame, stack, pyramid, guard, seat, checkLevel };

// Generador de texturas procedurales con Canvas 2D.
// - SIEMPRE genera: bloques (+ grietas), fragmentos, partículas, tirachinas, suelos, punto de trayectoria...
// - Como RESPALDO genera pájaros, enemigos, iconos y fondos si su PNG/JPG no se cargó.
// Todas las texturas usan las MISMAS keys que docs/SPEC.md.

// EXPANSIÓN 2.0: registro de generadores por clave (registerGenerator) + core/procedural/*.js.
// generateAll() solo dibuja lo que NO cargó el manifest: en cuanto exista la imagen de Higgsfield
// con esa misma clave en assets/manifest.json, sustituye automáticamente al dibujo procedural.
// ensure(scene, key) dibuja bajo demanda cualquier clave que falte (respaldo genérico por prefijo).

import { WORLDS_GROUND_PALETTES } from './groundPalettes.js';
import PROCEDURAL from './procedural/index.js';

// ---------------------------------------------------------------------------
// Utilidades de dibujo
// ---------------------------------------------------------------------------

/** Generador pseudoaleatorio con semilla (dibujos deterministas entre partidas) */
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function starPath(ctx, cx, cy, outer, inner, points = 5, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = rot + (i * Math.PI) / points;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function hex(n) {
  return '#' + n.toString(16).padStart(6, '0');
}

function shade(color, amt) {
  // color número 0xRRGGBB, amt -1..1
  let r = (color >> 16) & 255,
    g = (color >> 8) & 255,
    b = color & 255;
  if (amt >= 0) {
    r += (255 - r) * amt;
    g += (255 - g) * amt;
    b += (255 - b) * amt;
  } else {
    r *= 1 + amt;
    g *= 1 + amt;
    b *= 1 + amt;
  }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

/** Crea (o reemplaza si force) una textura canvas y ejecuta la función de dibujo */
function canvasTex(scene, key, w, h, draw, force = false) {
  const tm = scene.textures;
  if (tm.exists(key)) {
    if (!force) return;
    tm.remove(key);
  }
  const tex = tm.createCanvas(key, w, h);
  const ctx = tex.getContext();
  ctx.clearRect(0, 0, w, h);
  draw(ctx, w, h);
  tex.refresh();
}

// ---------------------------------------------------------------------------
// Bloques
// ---------------------------------------------------------------------------

function drawCracks(ctx, w, h, stage, seed) {
  if (!stage) return;
  const R = rng(seed * 97 + stage * 13);
  const count = stage === 1 ? 2 : 5;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < count; i++) {
    // cada grieta parte de un borde y avanza hacia el interior en zig-zag
    let x = R() * w;
    let y = R() < 0.5 ? 2 : h - 2;
    if (R() < 0.35) {
      x = R() < 0.5 ? 2 : w - 2;
      y = R() * h;
    }
    const pts = [[x, y]];
    const steps = 3 + Math.floor(R() * 3) + stage;
    const tx = w * (0.3 + R() * 0.4);
    const ty = h * (0.3 + R() * 0.4);
    for (let s = 0; s < steps; s++) {
      x += (tx - x) / (steps - s) + (R() - 0.5) * Math.min(w, h) * 0.5;
      y += (ty - y) / (steps - s) + (R() - 0.5) * Math.min(w, h) * 0.5;
      pts.push([x, y]);
    }
    // borde claro + trazo oscuro = grieta con relieve
    for (const [col, lw, off] of [
      ['rgba(255,255,255,0.35)', stage === 1 ? 3 : 4, 1],
      ['rgba(30,15,5,0.75)', stage === 1 ? 2 : 3, 0],
    ]) {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath();
      pts.forEach(([px, py], j) => (j ? ctx.lineTo(px + off, py + off) : ctx.moveTo(px + off, py + off)));
      ctx.stroke();
    }
    // ramificaciones
    if (stage === 2) {
      const [bx, by] = pts[Math.floor(pts.length / 2)];
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + (R() - 0.5) * w * 0.3, by + (R() - 0.5) * h * 0.6);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawWood(ctx, w, h, stage, seed) {
  const R = rng(seed);
  const pad = 2;
  roundRect(ctx, pad, pad, w - pad * 2, h - pad * 2, Math.min(8, h * 0.2));
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#E8B276');
  g.addColorStop(0.5, '#D39A5A');
  g.addColorStop(1, '#B77B3D');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // vetas de la madera: líneas onduladas a lo largo del eje largo
  const lines = Math.max(4, Math.round(h / 5));
  for (let i = 0; i < lines; i++) {
    const y0 = (h / lines) * (i + 0.5) + (R() - 0.5) * 3;
    ctx.strokeStyle = `rgba(110,60,20,${0.18 + R() * 0.22})`;
    ctx.lineWidth = 1 + R() * 1.5;
    ctx.beginPath();
    const amp = 1 + R() * 2.5;
    const freq = 0.02 + R() * 0.03;
    const ph = R() * 10;
    for (let x = 0; x <= w; x += 6) {
      const y = y0 + Math.sin(x * freq + ph) * amp;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // nudos
  const knots = Math.max(1, Math.round(w / 110));
  for (let k = 0; k < knots; k++) {
    const kx = w * (0.15 + R() * 0.7);
    const ky = h * (0.3 + R() * 0.4);
    const kr = Math.min(h * 0.22, 9);
    for (let r = kr; r > 1; r -= 2.5) {
      ctx.strokeStyle = `rgba(100,50,15,${0.5 - r / (kr * 3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(kx, ky, r * 1.8, r, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // brillo superior
  ctx.fillStyle = 'rgba(255,240,210,0.35)';
  ctx.fillRect(0, pad + 2, w, Math.max(2, h * 0.12));
  ctx.restore();
  drawCracks(ctx, w, h, stage, seed);
  // contorno
  roundRect(ctx, pad, pad, w - pad * 2, h - pad * 2, Math.min(8, h * 0.2));
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#6B3F1D';
  ctx.stroke();
  // clavos en los extremos
  ctx.fillStyle = '#5A4636';
  for (const nx of [8, w - 8]) {
    ctx.beginPath();
    ctx.arc(nx, h / 2, Math.min(2.5, h * 0.08), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStone(ctx, w, h, stage, seed) {
  const R = rng(seed);
  const pad = 2;
  const rad = Math.min(7, h * 0.18);
  roundRect(ctx, pad, pad, w - pad * 2, h - pad * 2, rad);
  const g = ctx.createLinearGradient(0, 0, w * 0.3, h);
  g.addColorStop(0, '#C9CED6');
  g.addColorStop(1, '#8B929C');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // moteado
  for (let i = 0; i < (w * h) / 60; i++) {
    const c = R() < 0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(40,45,55,0.16)';
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(R() * w, R() * h, 0.8 + R() * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // biselado: luz arriba-izquierda, sombra abajo-derecha
  const bev = Math.max(3, Math.min(7, h * 0.16));
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w, 0);
  ctx.lineTo(w - bev, bev);
  ctx.lineTo(bev, bev);
  ctx.lineTo(bev, h - bev);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(30,35,45,0.35)';
  ctx.beginPath();
  ctx.moveTo(w, 0);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.lineTo(bev, h - bev);
  ctx.lineTo(w - bev, h - bev);
  ctx.lineTo(w - bev, bev);
  ctx.closePath();
  ctx.fill();
  // juntas de sillería en bloques largos
  if (w / h > 2.5) {
    ctx.strokeStyle = 'rgba(60,65,75,0.35)';
    ctx.lineWidth = 2;
    const seg = Math.round(w / (h * 1.6));
    for (let i = 1; i < seg; i++) {
      const x = (w / seg) * i + (R() - 0.5) * 6;
      ctx.beginPath();
      ctx.moveTo(x, bev);
      ctx.lineTo(x + (R() - 0.5) * 4, h - bev);
      ctx.stroke();
    }
  }
  ctx.restore();
  drawCracks(ctx, w, h, stage, seed);
  roundRect(ctx, pad, pad, w - pad * 2, h - pad * 2, rad);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#4E545E';
  ctx.stroke();
}

function drawGlass(ctx, w, h, stage, seed) {
  const pad = 2;
  const rad = Math.min(5, h * 0.15);
  roundRect(ctx, pad, pad, w - pad * 2, h - pad * 2, rad);
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, 'rgba(200,240,255,0.65)');
  g.addColorStop(1, 'rgba(120,200,240,0.5)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // reflejos diagonales
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  const step = Math.max(w, h);
  for (const off of [0.18, 0.32]) {
    const x0 = step * off;
    const bw = off === 0.18 ? Math.max(6, step * 0.08) : Math.max(3, step * 0.03);
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.lineTo(x0 + bw, 0);
    ctx.lineTo(x0 + bw - h * 1.2, h);
    ctx.lineTo(x0 - h * 1.2, h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillRect(pad + 3, pad + 3, w - pad * 2 - 6, 2);
  ctx.restore();
  // grietas en cristal: más claras
  if (stage) {
    ctx.save();
    const R = rng(seed + stage);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1.5;
    const cx = w * (0.3 + R() * 0.4);
    const cy = h / 2;
    const rays = stage === 1 ? 4 : 8;
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2 + R();
      const len = Math.max(w, h) * (0.2 + R() * 0.35);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * len * 0.5 + (R() - 0.5) * 6, cy + Math.sin(a) * len * 0.5);
      ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
      ctx.stroke();
    }
    ctx.restore();
  }
  roundRect(ctx, pad, pad, w - pad * 2, h - pad * 2, rad);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(40,130,180,0.9)';
  ctx.stroke();
  roundRect(ctx, pad + 3, pad + 3, w - pad * 2 - 6, h - pad * 2 - 6, rad);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.stroke();
}

function drawIce(ctx, w, h, stage, seed) {
  const R = rng(seed);
  const pad = 2;
  const rad = Math.min(8, h * 0.22);
  roundRect(ctx, pad, pad, w - pad * 2, h - pad * 2, rad);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(235,250,255,0.92)');
  g.addColorStop(1, 'rgba(150,215,245,0.85)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // facetas
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < Math.max(2, w / 40); i++) {
    const x = R() * w;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + (R() - 0.5) * h * 1.5, h);
    ctx.stroke();
  }
  // burbujas
  for (let i = 0; i < (w * h) / 400; i++) {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(R() * w, R() * h, 1 + R() * 2, 0, Math.PI * 2);
    ctx.fill();
  }
  // escarcha en el borde superior
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let x = 0; x < w; x += 7) {
    ctx.beginPath();
    ctx.arc(x + R() * 3, pad + 1, 2 + R() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  drawCracks(ctx, w, h, stage, seed);
  roundRect(ctx, pad, pad, w - pad * 2, h - pad * 2, rad);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(70,150,200,0.95)';
  ctx.stroke();
}

function drawTNT(ctx, w, h, stage, seed) {
  const pad = 2;
  roundRect(ctx, pad, pad, w - pad * 2, h - pad * 2, 6);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#E2513F');
  g.addColorStop(1, '#B3271B');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // tablones de la caja
  ctx.strokeStyle = 'rgba(90,20,10,0.5)';
  ctx.lineWidth = 2;
  const planks = Math.max(2, Math.round(h / 18));
  for (let i = 1; i < planks; i++) {
    ctx.beginPath();
    ctx.moveTo(0, (h / planks) * i);
    ctx.lineTo(w, (h / planks) * i);
    ctx.stroke();
  }
  // marco
  ctx.strokeStyle = '#7A1A10';
  ctx.lineWidth = Math.max(4, Math.min(w, h) * 0.1);
  ctx.strokeRect(0, 0, w, h);
  ctx.restore();
  // etiqueta
  const lw = w * 0.72;
  const lh = Math.min(h * 0.46, lw * 0.45);
  roundRect(ctx, (w - lw) / 2, (h - lh) / 2, lw, lh, 4);
  ctx.fillStyle = '#FFE08A';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#7A1A10';
  ctx.stroke();
  ctx.fillStyle = '#B3271B';
  ctx.font = `bold ${Math.floor(lh * 0.78)}px "Fredoka", "Arial Black", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TNT', w / 2, h / 2 + 1);
  drawCracks(ctx, w, h, stage, seed);
  roundRect(ctx, pad, pad, w - pad * 2, h - pad * 2, 6);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#5A120A';
  ctx.stroke();
}

// Metal (EXPANSIÓN 2.0): chapa azulada con remaches y brillo especular
function drawMetal(ctx, w, h, stage, seed) {
  const R = rng(seed);
  const pad = 2;
  const rad = Math.min(6, h * 0.16);
  roundRect(ctx, pad, pad, w - pad * 2, h - pad * 2, rad);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#E3EBF2');
  g.addColorStop(0.45, '#9FB3C8');
  g.addColorStop(0.55, '#8A9FB5');
  g.addColorStop(1, '#5E7287');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // vetas de cepillado
  for (let i = 0; i < w / 3; i++) {
    ctx.strokeStyle = R() < 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(30,40,60,0.08)';
    ctx.lineWidth = 1;
    const y = R() * h;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y + (R() - 0.5) * 2);
    ctx.stroke();
  }
  // brillo diagonal
  const sh = ctx.createLinearGradient(0, 0, w, h);
  sh.addColorStop(0.2, 'rgba(255,255,255,0)');
  sh.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  sh.addColorStop(0.5, 'rgba(255,255,255,0)');
  ctx.fillStyle = sh;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  // remaches en las esquinas (y a lo largo si es alargado)
  const rv = Math.max(2.5, Math.min(5, h * 0.11));
  const inset = rv * 2.2;
  const xs = [inset, w - inset];
  if (w / h > 2.5) for (let k = 1; k < Math.round(w / (h * 1.5)); k++) xs.push((w / Math.round(w / (h * 1.5))) * k);
  for (const x of xs) {
    for (const y of h > rv * 6 ? [inset, h - inset] : [h / 2]) {
      ctx.fillStyle = '#4E5F72';
      ctx.beginPath();
      ctx.arc(x, y, rv, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F2F6FA';
      ctx.beginPath();
      ctx.arc(x - rv * 0.3, y - rv * 0.3, rv * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  drawCracks(ctx, w, h, stage, seed);
  roundRect(ctx, pad, pad, w - pad * 2, h - pad * 2, rad);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#34414F';
  ctx.stroke();
}

const BLOCK_DRAWERS = { wood: drawWood, stone: drawStone, glass: drawGlass, ice: drawIce, tnt: drawTNT, metal: drawMetal };

function makeBlocks(scene) {
  const seeds = { wood: 11, stone: 23, glass: 37, ice: 41, tnt: 53, metal: 67 };
  for (const mat of Object.keys(BLOCK_DRAWERS)) {
    const draw = BLOCK_DRAWERS[mat];
    // Textura principal (alargada, horizontal) y variante cuadrada (_sq) para bloques compactos.
    const sizes = mat === 'tnt' ? { '': [96, 96], _long: [220, 60] } : { '': [220, 44], _sq: [96, 96] };
    for (const [suffix, [w, h]] of Object.entries(sizes)) {
      for (const stage of [0, 1, 2]) {
        const crack = stage ? `_cracked${stage}` : '';
        const key = `block_${mat}${suffix}${crack}`;
        canvasTex(scene, key, w, h, (ctx) => draw(ctx, w, h, stage, seeds[mat] + (suffix ? 5 : 0)));
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Fragmentos y partículas
// ---------------------------------------------------------------------------

function makeShardsAndParticles(scene) {
  const shardCols = {
    wood: ['#D39A5A', '#8A5426'],
    stone: ['#A9AFB8', '#5C626B'],
    glass: ['rgba(190,235,255,0.85)', 'rgba(60,150,200,0.9)'],
  };
  for (const [mat, [fill, stroke]] of Object.entries(shardCols)) {
    canvasTex(scene, `shard_${mat}`, 28, 22, (ctx) => {
      ctx.beginPath();
      if (mat === 'wood') {
        // astilla alargada
        ctx.moveTo(2, 12);
        ctx.lineTo(10, 5);
        ctx.lineTo(26, 8);
        ctx.lineTo(20, 15);
        ctx.lineTo(6, 17);
      } else if (mat === 'stone') {
        ctx.moveTo(4, 6);
        ctx.lineTo(16, 2);
        ctx.lineTo(25, 10);
        ctx.lineTo(19, 20);
        ctx.lineTo(6, 18);
      } else {
        ctx.moveTo(3, 18);
        ctx.lineTo(14, 2);
        ctx.lineTo(25, 19);
      }
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = stroke;
      ctx.stroke();
      if (mat === 'glass') {
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.beginPath();
        ctx.moveTo(10, 12);
        ctx.lineTo(14, 6);
        ctx.stroke();
      }
    });
  }

  canvasTex(scene, 'particle_dust', 48, 48, (ctx) => {
    const g = ctx.createRadialGradient(24, 24, 2, 24, 24, 23);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.5)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 48, 48);
  });

  canvasTex(scene, 'particle_spark', 24, 24, (ctx) => {
    const g = ctx.createRadialGradient(12, 12, 0, 12, 12, 12);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.3, 'rgba(255,230,120,0.95)');
    g.addColorStop(1, 'rgba(255,140,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 24, 24);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(14, 10);
    ctx.lineTo(24, 12);
    ctx.lineTo(14, 14);
    ctx.lineTo(12, 24);
    ctx.lineTo(10, 14);
    ctx.lineTo(0, 12);
    ctx.lineTo(10, 10);
    ctx.closePath();
    ctx.fill();
  });

  canvasTex(scene, 'particle_star', 40, 40, (ctx) => {
    starPath(ctx, 20, 21, 18, 8);
    const g = ctx.createLinearGradient(0, 0, 0, 40);
    g.addColorStop(0, '#FFF2A8');
    g.addColorStop(1, '#FFB300');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#C77800';
    ctx.stroke();
  });

  canvasTex(scene, 'particle_feather', 32, 14, (ctx) => {
    ctx.beginPath();
    ctx.moveTo(1, 7);
    ctx.quadraticCurveTo(14, -3, 31, 6);
    ctx.quadraticCurveTo(14, 16, 1, 7);
    ctx.closePath();
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(2, 7);
    ctx.lineTo(30, 6);
    ctx.stroke();
  });

  canvasTex(scene, 'trajectory_dot', 20, 20, (ctx) => {
    ctx.beginPath();
    ctx.arc(10, 10, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(43,45,66,0.45)';
    ctx.stroke();
  });

  // Extras privados para efectos (no en SPEC, uso interno)
  canvasTex(scene, 'fx_ring', 128, 128, (ctx) => {
    ctx.beginPath();
    ctx.arc(64, 64, 56, 0, Math.PI * 2);
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255,220,120,0.9)';
    ctx.stroke();
  });
  canvasTex(scene, 'fx_flash', 128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,230,1)');
    g.addColorStop(0.35, 'rgba(255,200,80,0.85)');
    g.addColorStop(0.7, 'rgba(255,110,20,0.35)');
    g.addColorStop(1, 'rgba(255,80,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
  canvasTex(scene, 'fx_cloud', 260, 150, (ctx) => {
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    const puffs = [
      [60, 75, 40],
      [105, 55, 50],
      [160, 60, 44],
      [200, 80, 34],
      [130, 85, 40],
      [40, 90, 26],
    ];
    for (const [x, y, r] of puffs) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  canvasTex(scene, 'fx_bolt', 60, 200, (ctx) => {
    ctx.beginPath();
    ctx.moveTo(36, 0);
    ctx.lineTo(10, 90);
    ctx.lineTo(30, 90);
    ctx.lineTo(18, 200);
    ctx.lineTo(54, 70);
    ctx.lineTo(32, 70);
    ctx.lineTo(48, 0);
    ctx.closePath();
    ctx.fillStyle = '#FFF59D';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#FFB300';
    ctx.stroke();
  });
}

// ---------------------------------------------------------------------------
// Tirachinas (horquilla de madera en Y)
// ---------------------------------------------------------------------------

function woodStroke(ctx, pts, width) {
  // rama de madera: trazo grueso oscuro + relleno + brillo
  for (const [col, wd] of [
    ['#4A2A12', width + 6],
    ['#8B5A2B', width],
    ['#B07A42', width * 0.45],
  ]) {
    ctx.strokeStyle = col;
    ctx.lineWidth = wd;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  }
}

function binding(ctx, x, y, w) {
  ctx.fillStyle = '#3B2414';
  roundRect(ctx, x - w / 2 - 2, y - 7, w + 4, 14, 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y + i * 4);
    ctx.lineTo(x + w / 2, y + i * 4 - 2);
    ctx.stroke();
  }
}

function makeSlingshot(scene) {
  const W = 150,
    H = 240;
  // Pieza trasera: tronco + ambas ramas (la derecha queda detrás del pájaro)
  canvasTex(scene, 'slingshot_back', W, H, (ctx) => {
    woodStroke(ctx, [
      [75, H - 4],
      [75, 150],
    ], 26);
    woodStroke(ctx, [
      [75, 156],
      [96, 110],
      [111, 40],
    ], 20);
    woodStroke(ctx, [
      [75, 156],
      [54, 110],
      [39, 40],
    ], 20);
    binding(ctx, 111, 46, 22);
    binding(ctx, 39, 46, 22);
    // nudo del tronco
    ctx.fillStyle = '#5E3A1A';
    ctx.beginPath();
    ctx.ellipse(70, 200, 4, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  // Pieza delantera: solo la rama izquierda (se dibuja por delante del pájaro y la goma)
  canvasTex(scene, 'slingshot_front', W, H, (ctx) => {
    woodStroke(ctx, [
      [64, 132],
      [54, 110],
      [39, 40],
    ], 20);
    binding(ctx, 39, 46, 22);
  });
}

// ---------------------------------------------------------------------------
// Suelos por mundo (tileables horizontalmente)
// ---------------------------------------------------------------------------

function makeGrounds(scene) {
  const W = 256,
    H = 160;
  WORLDS_GROUND_PALETTES.forEach((p, i) => {
    canvasTex(scene, `ground_world${i + 1}`, W, H, (ctx) => {
      const R = rng(100 + i * 7);
      // tierra
      const g = ctx.createLinearGradient(0, 18, 0, H);
      g.addColorStop(0, p.dirtTop);
      g.addColorStop(1, p.dirtBottom);
      ctx.fillStyle = g;
      ctx.fillRect(0, 18, W, H - 18);
      // piedrecitas / detalles (tileable: se repiten desplazadas en los bordes)
      for (let k = 0; k < 26; k++) {
        const x = R() * W,
          y = 40 + R() * (H - 50),
          r = 2 + R() * 6;
        for (const dx of [-W, 0, W]) {
          ctx.fillStyle = p.pebble;
          ctx.beginPath();
          ctx.ellipse(x + dx, y, r * 1.3, r, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.18)';
          ctx.beginPath();
          ctx.ellipse(x + dx - r * 0.3, y - r * 0.3, r * 0.5, r * 0.35, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // grietas de lava (volcán)
      if (p.lava) {
        ctx.strokeStyle = p.lava;
        ctx.lineWidth = 3;
        ctx.shadowColor = p.lava;
        ctx.shadowBlur = 8;
        for (let k = 0; k < 4; k++) {
          let x = R() * W,
            y = 50 + R() * 80;
          ctx.beginPath();
          ctx.moveTo(x, y);
          for (let s = 0; s < 4; s++) {
            x += 10 + R() * 14;
            y += (R() - 0.5) * 18;
            ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        ctx.shadowBlur = 0;
      }
      // capa superior (césped/arena/nieve) con borde ondulado sinusoidal tileable
      ctx.fillStyle = p.top;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (let x = 0; x <= W; x += 4) {
        const y = 22 + Math.sin((x / W) * Math.PI * 6) * 4 + Math.sin((x / W) * Math.PI * 14) * 2;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, 0);
      ctx.closePath();
      ctx.fillRect(0, 0, W, 14);
      ctx.fill();
      ctx.fillStyle = p.topLight;
      ctx.fillRect(0, 0, W, 6);
      // briznas de hierba / cristales
      if (p.blades) {
        for (let x = 2; x < W; x += 7) {
          const bh = 6 + R() * 10;
          ctx.fillStyle = R() < 0.5 ? p.top : p.topLight;
          ctx.beginPath();
          ctx.moveTo(x - 3, 8);
          ctx.lineTo(x + (R() - 0.5) * 4, 8 - bh);
          ctx.lineTo(x + 3, 8);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.fillStyle = p.edge;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 4) {
        const y = 22 + Math.sin((x / W) * Math.PI * 6) * 4 + Math.sin((x / W) * Math.PI * 14) * 2;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      for (let x = W; x >= 0; x -= 4) {
        const y = 27 + Math.sin((x / W) * Math.PI * 6) * 4 + Math.sin((x / W) * Math.PI * 14) * 2;
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
    });
  });
}

// ---------------------------------------------------------------------------
// Respaldo: pájaros, enemigos, iconos, fondos
// ---------------------------------------------------------------------------

function drawBirdShape(ctx, S, body, belly, opts = {}) {
  const cx = S / 2,
    cy = S * 0.55,
    r = S * 0.4;
  // cresta
  ctx.fillStyle = opts.crest || shade(body, -0.25);
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.ellipse(cx + i * r * 0.22 - r * 0.1, cy - r * 0.95, r * 0.1, r * 0.28, i * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // cuerpo
  const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.4, r * 0.2, cx, cy, r);
  g.addColorStop(0, shade(body, 0.35));
  g.addColorStop(1, hex(body));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = S * 0.025;
  ctx.strokeStyle = shade(body, -0.45);
  ctx.stroke();
  // barriga
  ctx.fillStyle = hex(belly);
  ctx.beginPath();
  ctx.ellipse(cx + r * 0.05, cy + r * 0.45, r * 0.6, r * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  // ojos (mirando a la derecha)
  for (const ex of [cx + r * 0.12, cx + r * 0.5]) {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.ellipse(ex, cy - r * 0.18, r * 0.2, r * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2B2D42';
    ctx.lineWidth = S * 0.012;
    ctx.stroke();
    ctx.fillStyle = '#2B2D42';
    ctx.beginPath();
    ctx.arc(ex + r * 0.07, cy - r * 0.15, r * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
  // cejas
  ctx.strokeStyle = '#3A2010';
  ctx.lineWidth = S * 0.04;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.05, cy - r * 0.5);
  ctx.lineTo(cx + r * 0.3, cy - r * 0.4);
  ctx.moveTo(cx + r * 0.38, cy - r * 0.4);
  ctx.lineTo(cx + r * 0.7, cy - r * 0.5);
  ctx.stroke();
  // pico
  ctx.fillStyle = '#FFB020';
  ctx.beginPath();
  ctx.moveTo(cx + r * 0.55, cy + r * 0.0);
  ctx.lineTo(cx + r * 1.1, cy + r * 0.15);
  ctx.lineTo(cx + r * 0.55, cy + r * 0.35);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#B86E00';
  ctx.lineWidth = S * 0.015;
  ctx.stroke();
  if (opts.crown) {
    ctx.fillStyle = '#FFD54F';
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.35, cy - r * 0.85);
    ctx.lineTo(cx - r * 0.3, cy - r * 1.2);
    ctx.lineTo(cx - r * 0.1, cy - r * 1.0);
    ctx.lineTo(cx + r * 0.05, cy - r * 1.3);
    ctx.lineTo(cx + r * 0.2, cy - r * 1.0);
    ctx.lineTo(cx + r * 0.4, cy - r * 1.2);
    ctx.lineTo(cx + r * 0.42, cy - r * 0.85);
    ctx.closePath();
    ctx.fill();
  }
}

function drawEnemyShape(ctx, S, color, hat, hurt) {
  const cx = S / 2,
    cy = S * 0.58,
    r = S * 0.38;
  // cuernos
  ctx.fillStyle = shade(color, -0.35);
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + s * r * 0.55, cy - r * 0.7);
    ctx.lineTo(cx + s * r * 0.95, cy - r * 1.25);
    ctx.lineTo(cx + s * r * 0.85, cy - r * 0.55);
    ctx.closePath();
    ctx.fill();
  }
  const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.4, r * 0.1, cx, cy, r);
  g.addColorStop(0, shade(color, 0.35));
  g.addColorStop(1, hex(color));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, cy, r, r * 0.95, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = S * 0.025;
  ctx.strokeStyle = shade(color, -0.45);
  ctx.stroke();
  // ojos (mirando a la izquierda)
  for (const ex of [cx - r * 0.42, cx + r * 0.05]) {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.ellipse(ex, cy - r * 0.15, r * 0.2, hurt ? r * 0.08 : r * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    if (!hurt) {
      ctx.fillStyle = '#2B2D42';
      ctx.beginPath();
      ctx.arc(ex - r * 0.07, cy - r * 0.12, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // boca con dientes
  ctx.fillStyle = '#3B1E4A';
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.15, cy + r * 0.35, r * 0.32, hurt ? r * 0.2 : r * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFDE7';
  ctx.fillRect(cx - r * 0.25, cy + r * 0.24, r * 0.12, r * 0.13);
  ctx.fillRect(cx - r * 0.08, cy + r * 0.24, r * 0.12, r * 0.13);
  if (hat === 'bucket') {
    ctx.fillStyle = '#9EA7B3';
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.75, cy - r * 0.55);
    ctx.lineTo(cx + r * 0.75, cy - r * 0.55);
    ctx.lineTo(cx + r * 0.55, cy - r * 1.25);
    ctx.lineTo(cx - r * 0.55, cy - r * 1.25);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#5E6670';
    ctx.lineWidth = 3;
    ctx.stroke();
  } else if (hat === 'helmet') {
    ctx.fillStyle = '#C0A060';
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.45, r * 0.85, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#6E5520';
    ctx.lineWidth = 3;
    ctx.stroke();
  } else if (hat === 'crown') {
    ctx.fillStyle = '#FFD54F';
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.6, cy - r * 0.75);
    ctx.lineTo(cx - r * 0.6, cy - r * 1.3);
    ctx.lineTo(cx - r * 0.3, cy - r * 1.0);
    ctx.lineTo(cx, cy - r * 1.4);
    ctx.lineTo(cx + r * 0.3, cy - r * 1.0);
    ctx.lineTo(cx + r * 0.6, cy - r * 1.3);
    ctx.lineTo(cx + r * 0.6, cy - r * 0.75);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#B8860B';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}

function drawIconShape(ctx, key, S) {
  const c = S / 2;
  ctx.lineJoin = 'round';
  switch (key) {
    case 'icon_coin': {
      const g = ctx.createRadialGradient(c - 10, c - 10, 4, c, c, c);
      g.addColorStop(0, '#FFF3B0');
      g.addColorStop(1, '#F5B700');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(c, c, c - 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#B07800';
      ctx.stroke();
      ctx.fillStyle = '#B07800';
      ctx.font = `bold ${S * 0.5}px "Fredoka", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', c, c + 2);
      break;
    }
    case 'icon_star':
    case 'icon_star_empty':
      starPath(ctx, c, c + 4, c - 6, c * 0.45);
      ctx.fillStyle = key === 'icon_star' ? '#FFC93C' : '#C9C3B8';
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = key === 'icon_star' ? '#C77800' : '#8A8378';
      ctx.stroke();
      break;
    case 'icon_gem':
      ctx.beginPath();
      ctx.moveTo(c, S - 8);
      ctx.lineTo(8, c - 10);
      ctx.lineTo(c * 0.6, 14);
      ctx.lineTo(c * 1.4, 14);
      ctx.lineTo(S - 8, c - 10);
      ctx.closePath();
      ctx.fillStyle = '#3EC6E0';
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#1B7F99';
      ctx.stroke();
      break;
    case 'icon_heart':
      ctx.beginPath();
      ctx.moveTo(c, S - 14);
      ctx.bezierCurveTo(-10, c, 20, 0, c, c * 0.6);
      ctx.bezierCurveTo(S - 20, 0, S + 10, c, c, S - 14);
      ctx.fillStyle = '#FF5A5F';
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#B3262B';
      ctx.stroke();
      break;
    case 'icon_lock':
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#8A8F98';
      ctx.beginPath();
      ctx.arc(c, c - 6, c * 0.4, Math.PI, 0);
      ctx.stroke();
      roundRect(ctx, c * 0.35, c - 6, c * 1.3, c * 0.95, 10);
      ctx.fillStyle = '#FFC93C';
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#8A5A00';
      ctx.stroke();
      break;
    case 'icon_bolt':
      ctx.beginPath();
      ctx.moveTo(c + 10, 6);
      ctx.lineTo(c - 22, c + 6);
      ctx.lineTo(c, c + 6);
      ctx.lineTo(c - 10, S - 6);
      ctx.lineTo(c + 24, c - 8);
      ctx.lineTo(c + 2, c - 8);
      ctx.closePath();
      ctx.fillStyle = '#FFD600';
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#C77800';
      ctx.stroke();
      break;
    case 'icon_chest':
    case 'icon_chest_open':
      roundRect(ctx, 10, c - 4, S - 20, c - 6, 8);
      ctx.fillStyle = '#A0622D';
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#5D3A1A';
      ctx.stroke();
      if (key === 'icon_chest_open') {
        ctx.fillStyle = '#FFD54F';
        ctx.beginPath();
        ctx.arc(c, c - 4, c * 0.45, Math.PI, 0);
        ctx.fill();
      } else {
        roundRect(ctx, 10, 18, S - 20, c - 20, 14);
        ctx.fillStyle = '#B87333';
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = '#FFC93C';
      ctx.fillRect(c - 8, c - 10, 16, 18);
      break;
    case 'icon_trophy':
    case 'icon_medal':
      if (key === 'icon_medal') {
        ctx.fillStyle = '#3A8EE6';
        ctx.fillRect(c - 20, 4, 14, c);
        ctx.fillStyle = '#FF5A5F';
        ctx.fillRect(c + 6, 4, 14, c);
      }
      ctx.fillStyle = '#FFC93C';
      ctx.beginPath();
      if (key === 'icon_trophy') {
        ctx.moveTo(c - 34, 12);
        ctx.lineTo(c + 34, 12);
        ctx.quadraticCurveTo(c + 30, c + 16, c, c + 18);
        ctx.quadraticCurveTo(c - 30, c + 16, c - 34, 12);
        ctx.fill();
        ctx.fillRect(c - 7, c + 14, 14, 18);
        ctx.fillRect(c - 24, S - 26, 48, 14);
      } else {
        ctx.arc(c, c + 18, c * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#B07800';
      ctx.stroke();
      break;
    case 'icon_slingshot':
    default:
      woodStroke(
        ctx,
        [
          [c, S - 8],
          [c, c + 10],
        ],
        12,
      );
      woodStroke(
        ctx,
        [
          [c, c + 12],
          [c - 22, 14],
        ],
        10,
      );
      woodStroke(
        ctx,
        [
          [c, c + 12],
          [c + 22, 14],
        ],
        10,
      );
      break;
  }
}

function drawBackground(ctx, W, H, worldIndex) {
  const skies = [
    ['#7FD3FF', '#D8F3FF'],
    ['#FFD58A', '#FFF1D0'],
    ['#9FD8FF', '#EAF7FF'],
    ['#B9A6FF', '#F1E9FF'],
    ['#5B2C2C', '#E0673A'],
    ['#4FC3F7', '#C9F1FF'],
    ['#7FD3FF', '#FFE9B0'],
  ];
  const hills = ['#6CC24A', '#E3B05C', '#C9D8EA', '#8FC36A', '#4A3434', '#5BC0A0', '#6CC24A'];
  const [top, bot] = skies[worldIndex] || skies[0];
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, top);
  g.addColorStop(1, bot);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const R = rng(500 + worldIndex);
  for (let layer = 0; layer < 3; layer++) {
    ctx.fillStyle = shade(parseInt(hills[worldIndex].slice(1), 16), 0.4 - layer * 0.25);
    ctx.beginPath();
    ctx.moveTo(0, H);
    const base = H * (0.55 + layer * 0.12);
    for (let x = 0; x <= W; x += 20) {
      ctx.lineTo(x, base - Math.sin(x * 0.004 + R() * 0.2 + layer) * 60 - R() * 8);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
  }
}

// Colores de respaldo por pájaro/enemigo
const BIRD_FALLBACK = {
  bird_red: [0xe53935, 0xf6d7b0],
  bird_yellow: [0xfdd835, 0xfff3c4],
  bird_blue: [0x42a5f5, 0xd7ecff],
  bird_black: [0x37474f, 0x90a4ae],
  bird_green: [0x66bb6a, 0xdcedc8],
  bird_gold: [0xffb300, 0xfff0b3],
};
const ENEMY_FALLBACK = {
  enemy_basic: [0x8e6bd1, null],
  enemy_bucket: [0x8e6bd1, 'bucket'],
  enemy_helmet: [0x8e6bd1, 'helmet'],
  enemy_hurt: [0x8e6bd1, null, true],
  boss_king: [0x6a3fb5, 'crown'],
  boss_king_hurt: [0x6a3fb5, 'crown', true],
};
const ICON_KEYS = [
  'icon_coin',
  'icon_star',
  'icon_star_empty',
  'icon_gem',
  'icon_chest',
  'icon_chest_open',
  'icon_trophy',
  'icon_medal',
  'icon_slingshot',
  'icon_lock',
  'icon_bolt',
  'icon_heart',
];

function makeFallbacks(scene) {
  for (const [key, [body, belly]] of Object.entries(BIRD_FALLBACK)) {
    canvasTex(scene, key, 160, 160, (ctx) => drawBirdShape(ctx, 160, body, belly, { crown: key === 'bird_gold' }));
  }
  for (const [key, [col, hat, hurt]] of Object.entries(ENEMY_FALLBACK)) {
    canvasTex(scene, key, 160, 160, (ctx) => drawEnemyShape(ctx, 160, col, hat, hurt));
  }
  for (const key of ICON_KEYS) {
    canvasTex(scene, key, 128, 128, (ctx) => drawIconShape(ctx, key, 128));
  }
  for (let i = 1; i <= 6; i++) {
    canvasTex(scene, `bg_world${i}`, 1600, 900, (ctx) => drawBackground(ctx, 1600, 900, i - 1));
  }
  canvasTex(scene, 'title_art', 1600, 900, (ctx) => drawBackground(ctx, 1600, 900, 6));
}

function makeMisc(scene) {
  // pájaro pequeño azul (Trío al dividirse)
  canvasTex(scene, 'bird_small_blue', 96, 96, (ctx) => drawBirdShape(ctx, 96, 0x42a5f5, 0xd7ecff));
  // panel UI crema
  canvasTex(scene, 'ui_panel', 128, 128, (ctx) => {
    roundRect(ctx, 4, 8, 120, 116, 22);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fill();
    roundRect(ctx, 4, 4, 120, 116, 22);
    ctx.fillStyle = '#FFF6E5';
    ctx.fill();
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#5D3A1A';
    ctx.stroke();
  });
  // círculo blanco suave genérico
  canvasTex(scene, 'ui_circle', 64, 64, (ctx) => {
    ctx.beginPath();
    ctx.arc(32, 32, 30, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
  });
}


// ===========================================================================
// EXPANSIÓN 2.0 — ayudas de dibujo "glossy cartoon" (mismo estilo que el arte de Higgsfield:
// degradados, luz de borde, contorno grueso oscuro y ojos grandes y expresivos). Se exponen en
// PlaceholderFactory.utils y se pasan como `U` a todos los generadores de core/procedural/*.js.
// ===========================================================================

function toNum(c) {
  return typeof c === 'number' ? c : parseInt(String(c).replace('#', ''), 16);
}

/** Óvalo brillante: degradado radial + contorno grueso + luz de borde abajo-derecha + brillo arriba-izquierda */
function glossyEllipse(ctx, cx, cy, rx, ry, color, { outline = null, lw = null, rim = true, shine = true } = {}) {
  const c = toNum(color);
  const L = lw ?? Math.max(3, Math.min(rx, ry) * 0.09);
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  const g = ctx.createRadialGradient(cx - rx * 0.35, cy - ry * 0.45, Math.min(rx, ry) * 0.1, cx, cy, Math.max(rx, ry) * 1.05);
  g.addColorStop(0, shade(c, 0.45));
  g.addColorStop(0.55, hex(c));
  g.addColorStop(1, shade(c, -0.35));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  if (rim) {
    // luz de borde (rim light) abajo a la derecha
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = L * 1.2;
    ctx.beginPath();
    ctx.ellipse(cx - L * 0.6, cy - L * 0.6, rx, ry, 0, Math.PI * 0.05, Math.PI * 0.55);
    ctx.stroke();
  }
  if (shine) {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(cx - rx * 0.38, cy - ry * 0.52, rx * 0.28, ry * 0.16, -0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.lineWidth = L;
  ctx.strokeStyle = outline || shade(c, -0.6);
  ctx.stroke();
  ctx.restore();
}

/**
 * Ojos grandes y expresivos. look: dirección de la mirada (-1 izquierda … 1 derecha).
 * mood: 'normal' | 'angry' | 'happy' | 'hurt' | 'sleepy'. iris: color del iris (opcional).
 */
function drawEyes(ctx, cx, cy, r, { look = 1, mood = 'normal', iris = null, gap = 1, pupil = '#1E1B2E' } = {}) {
  const xs = [cx - r * 0.55 * gap, cx + r * 0.55 * gap];
  for (const [i, ex] of xs.entries()) {
    const er = r * (i === (look > 0 ? 1 : 0) ? 0.5 : 0.46);
    if (mood === 'hurt') {
      ctx.strokeStyle = pupil;
      ctx.lineWidth = r * 0.12;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - er * 0.6, cy - er * 0.5);
      ctx.lineTo(ex + er * 0.6, cy + er * 0.5);
      ctx.moveTo(ex + er * 0.6, cy - er * 0.5);
      ctx.lineTo(ex - er * 0.6, cy + er * 0.5);
      ctx.stroke();
      continue;
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(ex, cy, er, er * (mood === 'sleepy' ? 0.55 : 1.12), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = r * 0.07;
    ctx.strokeStyle = '#2B2D42';
    ctx.stroke();
    const px = ex + look * er * 0.32;
    if (iris) {
      ctx.fillStyle = iris;
      ctx.beginPath();
      ctx.arc(px, cy + er * 0.08, er * 0.58, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = pupil;
    ctx.beginPath();
    ctx.arc(px, cy + er * 0.1, er * (iris ? 0.32 : 0.45), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(px - er * 0.16, cy - er * 0.14, er * 0.17, 0, Math.PI * 2);
    ctx.fill();
    if (mood === 'angry') {
      ctx.strokeStyle = '#2B1A10';
      ctx.lineWidth = r * 0.16;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const inner = i === 0 ? 1 : -1;
      ctx.moveTo(ex - inner * er * 1.0, cy - er * 1.35);
      ctx.lineTo(ex + inner * er * 0.7, cy - er * 0.85);
      ctx.stroke();
    }
  }
}

/** Pájaro de dibujos (respaldo de calidad para bird_* nuevos). o = {body, belly, crest, beak, mark, eyes} */
function drawCartoonBird(ctx, S, o = {}) {
  const body = toNum(o.body ?? 0xe53935);
  const cx = S / 2,
    cy = S * 0.56,
    r = S * 0.36;
  // cresta (3 plumas)
  for (let i = -1; i <= 1; i++) glossyEllipse(ctx, cx + i * r * 0.22 - r * 0.08, cy - r * 0.98, r * 0.11, r * 0.3, o.crest ?? shade(body, -0.2), { lw: S * 0.016, shine: false, rim: false });
  // cola
  ctx.fillStyle = shade(body, -0.3);
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.85, cy);
  ctx.lineTo(cx - r * 1.3, cy - r * 0.25);
  ctx.lineTo(cx - r * 1.25, cy + r * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = S * 0.02;
  ctx.strokeStyle = shade(body, -0.6);
  ctx.stroke();
  glossyEllipse(ctx, cx, cy, r, r * 0.97, body, { lw: S * 0.03 });
  // barriga
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, r, r * 0.97, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = hex(toNum(o.belly ?? 0xfff3d6));
  ctx.beginPath();
  ctx.ellipse(cx + r * 0.08, cy + r * 0.55, r * 0.68, r * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();
  if (o.mark) o.mark(ctx, cx, cy, r);
  ctx.restore();
  drawEyes(ctx, cx + r * 0.3, cy - r * 0.18, r * 0.42, { look: 1, mood: o.eyes || 'angry', iris: o.iris || null });
  // pico
  ctx.fillStyle = o.beak || '#FFB020';
  ctx.beginPath();
  ctx.moveTo(cx + r * 0.55, cy + r * 0.02);
  ctx.quadraticCurveTo(cx + r * 1.25, cy + r * 0.12, cx + r * 0.6, cy + r * 0.38);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = S * 0.018;
  ctx.strokeStyle = '#8A4E00';
  ctx.stroke();
}

/** Gremlin de dibujos (respaldo de calidad para enemy_* nuevos). o = {color, hat:fn|null, hurt, horns, belly} */
function drawCartoonEnemy(ctx, S, o = {}) {
  const color = toNum(o.color ?? 0x8e6bd1);
  const cx = S / 2,
    cy = S * 0.6,
    r = S * 0.34;
  if (o.horns !== false) {
    for (const sx of [-1, 1]) {
      ctx.fillStyle = shade(color, -0.35);
      ctx.beginPath();
      ctx.moveTo(cx + sx * r * 0.5, cy - r * 0.72);
      ctx.quadraticCurveTo(cx + sx * r * 1.05, cy - r * 1.05, cx + sx * r * 0.95, cy - r * 1.35);
      ctx.quadraticCurveTo(cx + sx * r * 0.85, cy - r * 0.8, cx + sx * r * 0.85, cy - r * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = S * 0.018;
      ctx.strokeStyle = shade(color, -0.65);
      ctx.stroke();
    }
  }
  glossyEllipse(ctx, cx, cy, r * 1.02, r * 0.95, color, { lw: S * 0.028 });
  if (o.belly) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 1.02, r * 0.95, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = hex(toNum(o.belly));
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.62, r * 0.7, r * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  drawEyes(ctx, cx - r * 0.18, cy - r * 0.18, r * 0.4, { look: -1, mood: o.hurt ? 'hurt' : o.mood || 'angry', iris: o.iris || '#B8E986' });
  // boca con colmillos
  ctx.fillStyle = '#3B1E4A';
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.15, cy + r * 0.42, r * 0.34, o.hurt ? r * 0.2 : r * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFDE7';
  for (const dx of [-0.32, -0.02]) {
    ctx.beginPath();
    ctx.moveTo(cx + r * dx, cy + r * 0.32);
    ctx.lineTo(cx + r * (dx + 0.12), cy + r * 0.32);
    ctx.lineTo(cx + r * (dx + 0.06), cy + r * 0.47);
    ctx.closePath();
    ctx.fill();
  }
  if (typeof o.hat === 'function') o.hat(ctx, cx, cy, r);
}

/** Jefe de dibujos: gremlin grande con corona y capa. o = {color, crown, cape, hurt, extra:fn} */
function drawCartoonBoss(ctx, S, o = {}) {
  const color = toNum(o.color ?? 0x6a3fb5);
  const cape = toNum(o.cape ?? 0xc62828);
  const cx = S / 2,
    cy = S * 0.6,
    r = S * 0.34;
  // capa por detrás
  ctx.fillStyle = hex(cape);
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.9, cy - r * 0.4);
  ctx.quadraticCurveTo(cx - r * 1.45, cy + r * 0.8, cx - r * 1.1, cy + r * 1.15);
  ctx.lineTo(cx + r * 1.1, cy + r * 1.15);
  ctx.quadraticCurveTo(cx + r * 1.45, cy + r * 0.8, cx + r * 0.9, cy - r * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = S * 0.02;
  ctx.strokeStyle = shade(cape, -0.55);
  ctx.stroke();
  drawCartoonEnemy(ctx, S, { color, hurt: o.hurt, iris: o.iris || '#FFD54F', belly: o.belly, horns: o.horns });
  if (o.crown !== false) {
    const gold = toNum(o.crownColor ?? 0xffc93c);
    const y0 = cy - r * 0.78;
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.62, y0);
    ctx.lineTo(cx - r * 0.7, y0 - r * 0.55);
    ctx.lineTo(cx - r * 0.33, y0 - r * 0.28);
    ctx.lineTo(cx, y0 - r * 0.72);
    ctx.lineTo(cx + r * 0.33, y0 - r * 0.28);
    ctx.lineTo(cx + r * 0.7, y0 - r * 0.55);
    ctx.lineTo(cx + r * 0.62, y0);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, y0 - r * 0.7, 0, y0);
    g.addColorStop(0, shade(gold, 0.45));
    g.addColorStop(1, hex(gold));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = S * 0.02;
    ctx.strokeStyle = shade(gold, -0.55);
    ctx.stroke();
    ctx.fillStyle = '#FF3D6E';
    ctx.beginPath();
    ctx.arc(cx, y0 - r * 0.22, r * 0.1, 0, Math.PI * 2);
    ctx.fill();
  }
  if (typeof o.extra === 'function') o.extra(ctx, cx, cy, r);
}

/** Fondo de escenario genérico. o = {sky:[top,bottom], hills:[c1,c2,c3], stars, moon, planets, seed} */
function drawScenery(ctx, W, H, o = {}) {
  const [top, bot] = o.sky || ['#7FD3FF', '#D8F3FF'];
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, top);
  g.addColorStop(1, bot);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const R = rng(o.seed || 7);
  if (o.stars) {
    for (let i = 0; i < 220; i++) {
      const a = 0.3 + R() * 0.7;
      ctx.fillStyle = `rgba(255,255,255,${a})`;
      const x = R() * W,
        y = R() * H * 0.75,
        rr = R() < 0.08 ? 2.4 : 1 + R();
      ctx.beginPath();
      ctx.arc(x, y, rr, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (o.moon) {
    const mx = W * 0.78,
      my = H * 0.2,
      mr = H * 0.09;
    const mg = ctx.createRadialGradient(mx, my, mr * 0.2, mx, my, mr * 2.6);
    mg.addColorStop(0, 'rgba(255,250,220,0.55)');
    mg.addColorStop(1, 'rgba(255,250,220,0)');
    ctx.fillStyle = mg;
    ctx.fillRect(mx - mr * 3, my - mr * 3, mr * 6, mr * 6);
    glossyEllipse(ctx, mx, my, mr, mr, o.moon === true ? 0xfff3c4 : o.moon, { lw: 3, outline: 'rgba(120,100,60,0.5)' });
  }
  for (const p of o.planets || []) glossyEllipse(ctx, p.x * W, p.y * H, p.r * H, p.r * H, p.color, { lw: 4 });
  const hills = o.hills || ['#6CC24A', '#5AAE3A', '#3E8E2A'];
  hills.forEach((c, layer) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(0, H);
    const base = H * (0.58 + layer * 0.12);
    for (let x = 0; x <= W; x += 16) ctx.lineTo(x, base - Math.sin(x * 0.0045 + layer * 1.7 + (o.seed || 0)) * 55 - Math.sin(x * 0.013 + layer) * 14);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
  });
}

/** Insignia/icono genérico redondo con símbolo (estrella por defecto) */
function drawBadgeIcon(ctx, S, { color = 0xffc93c, symbol = 'star' } = {}) {
  const c = S / 2;
  glossyEllipse(ctx, c, c, c - 8, c - 8, color, { lw: 6 });
  ctx.fillStyle = '#FFFFFF';
  if (symbol === 'star') {
    starPath(ctx, c, c + 3, c * 0.48, c * 0.22);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = shade(toNum(color), -0.5);
    ctx.stroke();
  }
}

// Paletas de respaldo genéricas por hash de la clave (para claves sin generador registrado)
const FALLBACK_COLORS = [0xe53935, 0x8e6bd1, 0x26a69a, 0x42a5f5, 0xffb300, 0x7cb342, 0xef6c00, 0xec407a, 0x5c6bc0, 0x00acc1];
function hashKey(key) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Respaldo genérico por prefijo de clave (bird_, enemy_, boss_, bg_, ground_, icon_, cos_, fx_) */
function genericFallback(scene, key) {
  const col = FALLBACK_COLORS[hashKey(key) % FALLBACK_COLORS.length];
  const hurt = /_hurt$/.test(key);
  if (key.startsWith('bird_')) return canvasTex(scene, key, 160, 160, (ctx) => drawCartoonBird(ctx, 160, { body: col }));
  if (key.startsWith('enemy_')) return canvasTex(scene, key, 160, 160, (ctx) => drawCartoonEnemy(ctx, 160, { color: col, hurt }));
  if (key.startsWith('boss_')) return canvasTex(scene, key, 256, 256, (ctx) => drawCartoonBoss(ctx, 256, { color: col, hurt }));
  if (key.startsWith('bg_')) return canvasTex(scene, key, 1600, 900, (ctx) => drawScenery(ctx, 1600, 900, { seed: hashKey(key) % 97 }));
  if (key.startsWith('icon_') || key.startsWith('cos_')) return canvasTex(scene, key, 128, 128, (ctx) => drawBadgeIcon(ctx, 128, { color: col }));
  if (key.startsWith('ground_')) {
    // suelo genérico: reutiliza el del mundo 1 recoloreado no es posible en canvas sin copia → césped simple
    return canvasTex(scene, key, 256, 160, (ctx) => {
      const g = ctx.createLinearGradient(0, 18, 0, 160);
      g.addColorStop(0, shade(col, -0.2));
      g.addColorStop(1, shade(col, -0.6));
      ctx.fillStyle = g;
      ctx.fillRect(0, 18, 256, 142);
      ctx.fillStyle = shade(col, 0.2);
      ctx.fillRect(0, 0, 256, 26);
      ctx.fillStyle = shade(col, 0.5);
      ctx.fillRect(0, 0, 256, 7);
    });
  }
  // fx_* y cualquier otra: destello suave
  return canvasTex(scene, key, 128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.5, `rgba(${(col >> 16) & 255},${(col >> 8) & 255},${col & 255},0.7)`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
}

/** Texturas internas nuevas de la fundación (fx_barrier) */
function makeExpansionMisc(scene) {
  // barrera mágica (scene.api.createBarrier): panel de energía translúcido con borde brillante
  canvasTex(scene, 'fx_barrier', 96, 96, (ctx) => {
    roundRect(ctx, 4, 4, 88, 88, 14);
    const g = ctx.createLinearGradient(0, 0, 96, 96);
    g.addColorStop(0, 'rgba(179,136,255,0.85)');
    g.addColorStop(0.5, 'rgba(124,77,255,0.55)');
    g.addColorStop(1, 'rgba(98,0,234,0.85)');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    for (let i = -96; i < 96; i += 18) {
      ctx.beginPath();
      ctx.moveTo(i, 96);
      ctx.lineTo(i + 96, 0);
      ctx.stroke();
    }
    ctx.restore();
    roundRect(ctx, 4, 4, 88, 88, 14);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#311B92';
    ctx.stroke();
    roundRect(ctx, 9, 9, 78, 78, 10);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.stroke();
  });
}

// ---------------------------------------------------------------------------
// Registro de generadores (clave → fn(scene, key, U))
// ---------------------------------------------------------------------------
const GENERATORS = {};
const U = {
  canvasTex,
  roundRect,
  starPath,
  rng,
  shade,
  hex,
  toNum,
  glossyEllipse,
  drawEyes,
  drawCartoonBird,
  drawCartoonEnemy,
  drawCartoonBoss,
  drawScenery,
  drawBadgeIcon,
  drawBirdShape,
  drawEnemyShape,
  drawIconShape,
  drawBackground,
};

function registerGenerator(key, fn) {
  if (typeof key === 'string' && typeof fn === 'function') GENERATORS[key] = fn;
}

// generadores de core/procedural/*.js (mapas {clave: fn})
for (const map of PROCEDURAL) for (const [k, fn] of Object.entries(map || {})) registerGenerator(k, fn);

function runGenerator(scene, key) {
  const fn = GENERATORS[key];
  if (!fn) return false;
  try {
    fn(scene, key, U);
  } catch (e) {
    console.warn('[PlaceholderFactory] error en el generador', key, e);
  }
  if (!scene.textures.exists(key)) genericFallback(scene, key);
  return true;
}

const PlaceholderFactory = {
  /**
   * Genera todas las texturas procedurales y los respaldos que falten.
   * Se puede llamar varias veces: solo crea lo que no existe.
   */
  generateAll(scene) {
    makeBlocks(scene);
    makeShardsAndParticles(scene);
    makeSlingshot(scene);
    makeGrounds(scene);
    makeMisc(scene);
    makeFallbacks(scene);
    makeExpansionMisc(scene);
    // EXPANSIÓN 2.0: generadores registrados, solo para las claves que no cargó el manifest
    // (los fondos de escenario bg_w7_*/bg_w8_* de 1600x900 se dibujan bajo demanda con ensure() al
    //  cargar el nivel: así el arranque no gasta ~200 ms y ~29 MB de canvas si falta su imagen)
    for (const key of Object.keys(GENERATORS)) if (!scene.textures.exists(key) && !/^bg_(w[78]|v|s)_/.test(key) && !(this.skip && this.skip(key))) runGenerator(scene, key);
  },

  /** Registra (o sustituye) el generador procedural de una clave: fn(scene, key, U) crea la textura */
  registerGenerator,

  /** Claves con generador registrado */
  generatorKeys() {
    return Object.keys(GENERATORS);
  },

  /**
   * Garantiza que la textura `key` existe: imagen cargada → nada; generador registrado → lo ejecuta;
   * si no, respaldo genérico por prefijo. Devuelve la clave (para encadenar).
   */
  ensure(scene, key) {
    if (!key || scene.textures.exists(key)) return key;
    // auditoría 4.0: una textura de combate bajo demanda que nadie pidió en preload() → aviso para detectarlo
    if (this.skip && this.skip(key)) console.warn('[PlaceholderFactory] textura de combate sin precargar:', key);
    if (!runGenerator(scene, key)) genericFallback(scene, key);
    return key;
  },

  /** Genera solo los respaldos (pájaros, enemigos, iconos, fondos) que falten */
  generateFallbacks(scene) {
    makeFallbacks(scene);
  },

  // expuestos para otros módulos (p.ej. dibujar un icono a medida)
  utils: U,
};

export default PlaceholderFactory;
export { PlaceholderFactory };

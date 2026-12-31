// Texturas procedurales de los enemigos nuevos generales (dueño: agente enemies).
// Familia "Tragacifras": gremlins morados peluditos con cuernecitos y dientes de conejo, cada uno con
// su atuendo. Estilo "glossy cartoon" como el arte de Higgsfield: degradados, luz de borde, contorno
// grueso oscuro y ojos grandes. Todas las claves son 160×160 y miran hacia la IZQUIERDA (al tirachinas).
// Si el arte de Higgsfield llega al manifest con la MISMA clave (enemy_scout…), sustituye a este dibujo.
// Efectos propios: fx_en_shield (burbuja del escudero), fx_en_iceball (bola de hielo del congelador),
// fx_en_bandage (tirita de "herido") y fx_en_heal (cruz de curación).

const S = 160;
const FUR = 0xa06ae6; // morado base de la familia
const OUT = '#2E1747'; // contorno oscuro

// ---------------------------------------------------------------------------
// Piezas comunes
// ---------------------------------------------------------------------------

/** Silueta peluda: elipse con mechones (más marcados arriba) */
function furPath(ctx, cx, cy, rx, ry, seed = 1, tufts = 22, amp = 0.07) {
  ctx.beginPath();
  const n = tufts * 6;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const top = Math.max(0, -Math.sin(a)); // 1 arriba, 0 abajo
    const bump = Math.pow(Math.abs(Math.sin((a * tufts) / 2 + seed)), 0.6);
    const k = 1 + amp * bump * (0.35 + 0.65 * top);
    const x = cx + Math.cos(a) * rx * k;
    const y = cy + Math.sin(a) * ry * k;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function furBody(ctx, U, cx, cy, rx, ry, color = FUR, { seed = 1, alpha = 1, lw = 4.5 } = {}) {
  const c = U.toNum(color);
  ctx.save();
  ctx.globalAlpha = alpha;
  furPath(ctx, cx, cy, rx, ry, seed);
  const g = ctx.createRadialGradient(cx - rx * 0.35, cy - ry * 0.45, Math.min(rx, ry) * 0.1, cx, cy, Math.max(rx, ry) * 1.1);
  g.addColorStop(0, U.shade(c, 0.55));
  g.addColorStop(0.6, U.hex(c));
  g.addColorStop(1, U.shade(c, -0.32));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // pelaje: trazos cortos más claros y más oscuros
  const rnd = U.rng(seed * 977 + 13);
  ctx.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd()) * 0.95;
    const x = cx + Math.cos(a) * rx * d;
    const y = cy + Math.sin(a) * ry * d;
    const light = rnd() < 0.7;
    ctx.strokeStyle = light ? 'rgba(255,255,255,0.16)' : 'rgba(60,20,100,0.09)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 2, y - 4, x + (rnd() - 0.5) * 6, y - 8);
    ctx.stroke();
  }
  // luz de borde abajo-derecha y brillo arriba-izquierda
  ctx.strokeStyle = 'rgba(255,255,255,0.32)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.ellipse(cx - 3, cy - 3, rx, ry, 0, Math.PI * 0.05, Math.PI * 0.55);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx - rx * 0.4, cy - ry * 0.55, rx * 0.26, ry * 0.13, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  furPath(ctx, cx, cy, rx, ry, seed);
  ctx.lineWidth = lw;
  ctx.strokeStyle = OUT;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

function horns(ctx, U, cx, cy, rx, ry, color = FUR, size = 1) {
  const c = U.shade(U.toNum(color), -0.3);
  for (const sx of [-1, 1]) {
    const bx = cx + sx * rx * 0.55;
    const by = cy - ry * 0.72;
    ctx.beginPath();
    ctx.moveTo(bx - sx * 8 * size, by + 4);
    ctx.quadraticCurveTo(bx + sx * 14 * size, by - 6 * size, bx + sx * 12 * size, by - 26 * size);
    ctx.quadraticCurveTo(bx + sx * 2 * size, by - 12 * size, bx - sx * 2 * size, by - 4);
    ctx.closePath();
    const g = ctx.createLinearGradient(bx, by, bx + sx * 12, by - 26 * size);
    g.addColorStop(0, U.shade(U.toNum(color), -0.45));
    g.addColorStop(1, U.shade(U.toNum(color), 0.15));
    ctx.fillStyle = g || c;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = OUT;
    ctx.stroke();
  }
}

function feet(ctx, U, cx, cy, rx, ry, color = FUR) {
  for (const sx of [-1, 1]) U.glossyEllipse(ctx, cx + sx * rx * 0.42, cy + ry * 0.93, rx * 0.28, ry * 0.15, U.toNum(color), { lw: 3.5, outline: OUT, shine: false });
}

function arm(ctx, U, x, y, rx, ry, color = FUR, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  U.glossyEllipse(ctx, 0, 0, rx, ry, U.toNum(color), { lw: 3.5, outline: OUT, shine: false });
  ctx.restore();
}

/** Boca + dientes de conejo. mood: 'grin' | 'smile' | 'open' | 'worried' | 'smirk' */
function mouth(ctx, cx, cy, w, mood = 'smile') {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (mood === 'open' || mood === 'grin') {
    ctx.fillStyle = '#4A1530';
    ctx.beginPath();
    ctx.moveTo(cx - w, cy - 2);
    ctx.quadraticCurveTo(cx, cy + (mood === 'open' ? w * 1.1 : w * 0.75), cx + w, cy - 2);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = OUT;
    ctx.stroke();
    // lengua
    ctx.fillStyle = '#E86A8E';
    ctx.beginPath();
    ctx.ellipse(cx + w * 0.1, cy + w * (mood === 'open' ? 0.65 : 0.45), w * 0.45, w * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (mood === 'worried') {
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(cx - w, cy + 5);
    ctx.quadraticCurveTo(cx - w * 0.5, cy - 3, cx, cy + 3);
    ctx.quadraticCurveTo(cx + w * 0.5, cy + 9, cx + w, cy + 1);
    ctx.stroke();
  } else {
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    if (mood === 'smirk') {
      ctx.moveTo(cx - w, cy + 2);
      ctx.quadraticCurveTo(cx, cy + w * 0.35, cx + w, cy - w * 0.25);
    } else {
      ctx.moveTo(cx - w, cy - 1);
      ctx.quadraticCurveTo(cx, cy + w * 0.5, cx + w, cy - 1);
    }
    ctx.stroke();
  }
  // dientes de conejo (dos paletas grandes color crema)
  const tw = w * 0.4,
    th = w * 0.62;
  const ty = mood === 'open' || mood === 'grin' ? cy - 1 : cy + (mood === 'smirk' ? 2 : 3);
  for (const dx of [-tw - 0.5, 0.5]) {
    ctx.fillStyle = '#FFF4D6';
    ctx.beginPath();
    const x = cx + dx;
    ctx.moveTo(x, ty);
    ctx.lineTo(x + tw, ty);
    ctx.lineTo(x + tw, ty + th - 3);
    ctx.quadraticCurveTo(x + tw, ty + th, x + tw - 3, ty + th);
    ctx.lineTo(x + 3, ty + th);
    ctx.quadraticCurveTo(x, ty + th, x, ty + th - 3);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#6B4B3A';
    ctx.stroke();
  }
}

function brows(ctx, cx, cy, r, kind = 'angry') {
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    const ex = cx + s * r * 0.55;
    ctx.beginPath();
    if (kind === 'angry') {
      ctx.moveTo(ex - s * r * 0.45, cy - r * 0.95);
      ctx.lineTo(ex + s * r * 0.3, cy - r * 0.62);
    } else if (kind === 'worried') {
      ctx.moveTo(ex - s * r * 0.4, cy - r * 0.62);
      ctx.lineTo(ex + s * r * 0.35, cy - r * 0.9);
    } else {
      ctx.moveTo(ex - r * 0.35, cy - r * 0.85);
      ctx.quadraticCurveTo(ex, cy - r * 1.05, ex + r * 0.35, cy - r * 0.85);
    }
    ctx.stroke();
  }
}

/**
 * Gremlin completo. o = {cx, cy, rx, ry, color, seed, eyes:{mood, look, scale}, mouth, brows, horns,
 * arms:'down'|false, back(ctx), front(ctx), face(ctx) (encima de la cara), alpha, belly}
 */
function gremlin(ctx, U, o = {}) {
  const cx = o.cx ?? 80,
    cy = o.cy ?? 98,
    rx = o.rx ?? 52,
    ry = o.ry ?? 50;
  const color = o.color ?? FUR;
  const alpha = o.alpha ?? 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  if (o.back) o.back(ctx, cx, cy, rx, ry);
  if (o.horns !== false) horns(ctx, U, cx, cy, rx, ry, color, o.hornSize || 1);
  if (o.feet !== false) feet(ctx, U, cx, cy, rx, ry, color);
  if (o.arms !== false) {
    arm(ctx, U, cx - rx * 0.92, cy + ry * 0.2, rx * 0.2, ry * 0.3, color, 0.35);
    arm(ctx, U, cx + rx * 0.92, cy + ry * 0.2, rx * 0.2, ry * 0.3, color, -0.35);
  }
  ctx.restore();
  furBody(ctx, U, cx, cy, rx, ry, color, { seed: o.seed || 1, alpha });
  ctx.save();
  ctx.globalAlpha = alpha;
  if (o.belly) {
    ctx.save();
    furPath(ctx, cx, cy, rx, ry, o.seed || 1);
    ctx.clip();
    ctx.fillStyle = typeof o.belly === 'string' ? o.belly : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + ry * 0.55, rx * 0.62, ry * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  if (o.body) o.body(ctx, cx, cy, rx, ry);
  const e = o.eyes || {};
  const er = (e.scale || 1) * rx * 0.46;
  const ecx = cx - rx * 0.14 + (e.dx || 0);
  const ecy = cy - ry * 0.26 + (e.dy || 0);
  if (e.hidden !== true) U.drawEyes(ctx, ecx, ecy, er, { look: e.look ?? -1, mood: e.mood || 'normal', iris: e.iris || '#8E44AD', gap: e.gap || 1.05 });
  if (o.brows) brows(ctx, ecx, ecy, er, o.brows);
  if (o.mouth !== false) mouth(ctx, cx - rx * 0.14 + (o.mouthDx || 0), cy + ry * 0.28 + (o.mouthDy || 0), rx * (o.mouthW || 0.36), o.mouth || 'smile');
  if (o.face) o.face(ctx, cx, cy, rx, ry, { ecx, ecy, er });
  if (o.front) o.front(ctx, cx, cy, rx, ry);
  ctx.restore();
}

function outlined(ctx, fill, lw = 3, stroke = OUT) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = stroke;
  ctx.stroke();
}

function lin(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}

function tex(fn) {
  return (scene, key, U) => U.canvasTex(scene, key, S, S, (ctx) => fn(ctx, U));
}

// ---------------------------------------------------------------------------
// Los 15 Tragacifras
// ---------------------------------------------------------------------------

// Explorador: casco de safari, prismáticos y mochila
const scout = tex((ctx, U) => {
  gremlin(ctx, U, {
    seed: 2,
    rx: 46,
    ry: 47,
    cy: 104,
    mouth: 'smile',
    back(ctx, cx, cy, rx, ry) {
      // mochila con saco de dormir a la derecha (detrás)
      U.roundRect(ctx, cx + rx * 0.5, cy - ry * 0.35, rx * 0.6, ry * 0.95, 9);
      outlined(ctx, lin(ctx, 0, cy - ry, 0, cy + ry, ['#A1887F', '#6D4C41']));
      ctx.beginPath();
      ctx.ellipse(cx + rx * 0.82, cy - ry * 0.45, rx * 0.32, ry * 0.2, 0, 0, Math.PI * 2);
      outlined(ctx, lin(ctx, 0, cy - ry * 0.65, 0, cy - ry * 0.25, ['#9CCC65', '#558B2F']));
      ctx.strokeStyle = 'rgba(40,60,20,0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx + rx * 0.82, cy - ry * 0.45, rx * 0.12, 0, Math.PI * 1.6);
      ctx.stroke();
    },
    face(ctx, cx, cy, rx, ry, { ecx, ecy, er }) {
      // prismáticos delante de los ojos (mirando al tirachinas)
      const by = ecy;
      for (const dx of [-er * 0.62, er * 0.62]) {
        U.roundRect(ctx, ecx + dx - er * 0.5, by - er * 0.55, er * 1.0, er * 1.1, 6);
        outlined(ctx, lin(ctx, 0, by - er, 0, by + er, ['#78909C', '#37474F']));
        ctx.beginPath();
        ctx.ellipse(ecx + dx - er * 0.52, by, er * 0.18, er * 0.48, 0, 0, Math.PI * 2);
        outlined(ctx, lin(ctx, ecx + dx - er, by - er, ecx + dx, by + er, ['#B2EBF2', '#00838F']), 2.5);
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.beginPath();
        ctx.ellipse(ecx + dx - er * 0.56, by - er * 0.2, er * 0.06, er * 0.14, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#263238';
      ctx.fillRect(ecx - er * 0.14, by - er * 0.25, er * 0.28, er * 0.5);
      // manita sujetándolos
      arm(ctx, U, ecx + er * 1.25, by + er * 0.55, rx * 0.17, ry * 0.2, FUR, -0.6);
      // casco de safari
      const hy = cy - ry * 0.78;
      ctx.beginPath();
      ctx.ellipse(cx, hy + 6, rx * 1.05, ry * 0.2, 0, 0, Math.PI * 2);
      outlined(ctx, lin(ctx, 0, hy, 0, hy + 14, ['#E6D3A3', '#B39B62']));
      ctx.beginPath();
      ctx.ellipse(cx, hy, rx * 0.7, ry * 0.55, 0, Math.PI, 0);
      ctx.closePath();
      outlined(ctx, lin(ctx, cx - rx, hy - ry * 0.5, cx + rx, hy, ['#F3E3B8', '#C9B07A']));
      ctx.fillStyle = '#8D6E3F';
      ctx.fillRect(cx - rx * 0.7, hy - 6, rx * 1.4, 6);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.ellipse(cx - rx * 0.28, hy - ry * 0.32, rx * 0.2, ry * 0.08, -0.4, 0, Math.PI * 2);
      ctx.fill();
    },
    horns: true,
    hornSize: 0.9,
  });
});

// Blindado: gran escudo de acero por DELANTE (izquierda)
const armored = tex((ctx, U) => {
  gremlin(ctx, U, {
    seed: 3,
    cx: 92,
    rx: 46,
    ry: 48,
    cy: 102,
    brows: 'angry',
    mouth: 'smirk',
    eyes: { dx: 10, mood: 'angry' },
    mouthDx: 12,
    front(ctx, cx, cy, rx, ry) {
      const sx = cx - rx * 0.62,
        sy = cy + 2,
        R = 46;
      ctx.beginPath();
      ctx.arc(sx, sy, R, 0, Math.PI * 2);
      const g = ctx.createRadialGradient(sx - R * 0.4, sy - R * 0.45, R * 0.1, sx, sy, R);
      g.addColorStop(0, '#FFFFFF');
      g.addColorStop(0.35, '#CFD8DC');
      g.addColorStop(0.8, '#90A4AE');
      g.addColorStop(1, '#546E7A');
      outlined(ctx, g, 4.5);
      ctx.beginPath();
      ctx.arc(sx, sy, R * 0.82, 0, Math.PI * 2);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#607D8B';
      ctx.stroke();
      // remaches
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(sx + Math.cos(a) * R * 0.91, sy + Math.sin(a) * R * 0.91, 2.6, 0, Math.PI * 2);
        outlined(ctx, '#ECEFF1', 1.2, '#455A64');
      }
      // umbo central
      ctx.beginPath();
      ctx.arc(sx, sy, R * 0.28, 0, Math.PI * 2);
      const g2 = ctx.createRadialGradient(sx - 4, sy - 5, 1, sx, sy, R * 0.28);
      g2.addColorStop(0, '#FFFFFF');
      g2.addColorStop(1, '#78909C');
      outlined(ctx, g2, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.ellipse(sx - R * 0.38, sy - R * 0.45, R * 0.24, R * 0.1, -0.7, 0, Math.PI * 2);
      ctx.fill();
      // manita agarrando el borde
      arm(ctx, U, sx + R * 0.86, sy - R * 0.2, rx * 0.17, ry * 0.2, FUR, 0.4);
    },
  });
});

// Veloz: cinta en la frente, zapatillas y líneas de velocidad
const fast = tex((ctx, U) => {
  // líneas de velocidad (detrás, a la derecha)
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const y = 70 + i * 14;
    ctx.strokeStyle = `rgba(179,136,255,${0.55 - i * 0.06})`;
    ctx.lineWidth = 6 - i * 0.6;
    ctx.beginPath();
    ctx.moveTo(118, y);
    ctx.lineTo(156 - (i % 2) * 10, y);
    ctx.stroke();
  }
  gremlin(ctx, U, {
    seed: 4,
    cx: 74,
    rx: 44,
    ry: 46,
    cy: 100,
    mouth: 'grin',
    eyes: { scale: 1.08 },
    feet: false,
    back(ctx, cx, cy, rx, ry) {
      // zapatillas
      for (const [dx, rot] of [
        [-0.5, -0.15],
        [0.45, 0.2],
      ]) {
        ctx.save();
        ctx.translate(cx + dx * rx, cy + ry * 0.98);
        ctx.rotate(rot);
        U.roundRect(ctx, -rx * 0.36, -ry * 0.16, rx * 0.7, ry * 0.3, 8);
        outlined(ctx, lin(ctx, 0, -10, 0, 10, ['#B39DDB', '#5E35B1']));
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(-rx * 0.36, ry * 0.06, rx * 0.7, ry * 0.07);
        ctx.restore();
      }
    },
    face(ctx, cx, cy, rx, ry) {
      // cinta de deporte
      const y = cy - ry * 0.68;
      ctx.save();
      furPath(ctx, cx, cy, rx, ry, 4);
      ctx.clip();
      ctx.fillStyle = '#FAFAFA';
      ctx.fillRect(cx - rx * 1.2, y - 7, rx * 2.4, 14);
      ctx.fillStyle = '#7E57C2';
      ctx.fillRect(cx - rx * 1.2, y - 2, rx * 2.4, 4);
      ctx.restore();
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(cx - rx * 0.98, y - 7, rx * 1.96, 14);
    },
  });
});

// Gigante: forzudo enorme con barriga y cejas pobladas
const giant = tex((ctx, U) => {
  gremlin(ctx, U, {
    seed: 5,
    rx: 60,
    ry: 56,
    cy: 96,
    mouth: 'smile',
    brows: 'angry',
    eyes: { scale: 0.72, dy: -12 },
    mouthDy: -10,
    mouthW: 0.24,
    hornSize: 1.1,
    arms: false,
    back(ctx, cx, cy, rx, ry) {
      // brazos enormes
      arm(ctx, U, cx - rx * 0.95, cy + ry * 0.25, rx * 0.3, ry * 0.5, FUR, 0.25);
      arm(ctx, U, cx + rx * 0.95, cy + ry * 0.25, rx * 0.3, ry * 0.5, FUR, -0.25);
    },
    body(ctx, cx, cy, rx, ry) {
      // pecho y barriga más claros
      ctx.save();
      furPath(ctx, cx, cy, rx, ry, 5);
      ctx.clip();
      ctx.fillStyle = 'rgba(225,200,255,0.45)';
      for (const sx of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(cx + sx * rx * 0.26, cy + ry * 0.12, rx * 0.26, ry * 0.18, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.ellipse(cx, cy + ry * 0.62, rx * 0.5, ry * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = 'rgba(60,20,90,0.45)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy + ry * 0.02);
      ctx.lineTo(cx, cy + ry * 0.26);
      ctx.stroke();
    },
  });
});

// Escurridizo: chiquitín asomado sobre un montón de pelo (su escondite)
const sneaky = tex((ctx, U) => {
  // montón de pelo
  furPath(ctx, 80, 132, 72, 24, 7, 30, 0.12);
  const g = ctx.createLinearGradient(0, 108, 0, 156);
  g.addColorStop(0, '#C39BF0');
  g.addColorStop(1, '#6A3FA8');
  outlined(ctx, g, 4);
  gremlin(ctx, U, {
    seed: 6,
    rx: 38,
    ry: 34,
    cy: 104,
    arms: false,
    feet: false,
    mouth: 'smirk',
    brows: 'angry',
    eyes: { mood: 'angry', scale: 1.1 },
    mouthW: 0.28,
  });
  // manitas sobre el borde
  for (const x of [44, 112]) arm(ctx, U, x, 118, 9, 7, FUR, 0);
  // más pelo por delante tapando la barriga
  furPath(ctx, 80, 140, 70, 16, 8, 30, 0.14);
  const g2 = ctx.createLinearGradient(0, 124, 0, 156);
  g2.addColorStop(0, '#B58AEB');
  g2.addColorStop(1, '#5E3596');
  outlined(ctx, g2, 4);
});

// Constructor: casco amarillo, cinturón de herramientas y martillo
const builder = tex((ctx, U) => {
  gremlin(ctx, U, {
    seed: 8,
    rx: 46,
    ry: 47,
    cy: 104,
    mouth: 'grin',
    eyes: { scale: 1.05 },
    arms: false,
    back(ctx, cx, cy, rx, ry) {
      // martillo en la mano izquierda (detrás del brazo)
      ctx.save();
      ctx.translate(cx - rx * 1.0, cy + ry * 0.25);
      ctx.rotate(-0.5);
      U.roundRect(ctx, -4, -30, 8, 46, 3);
      outlined(ctx, lin(ctx, -4, 0, 4, 0, ['#A1662F', '#6D3F14']), 2.5);
      U.roundRect(ctx, -16, -40, 32, 14, 3);
      outlined(ctx, lin(ctx, 0, -40, 0, -26, ['#ECEFF1', '#78909C']), 2.5);
      ctx.restore();
      arm(ctx, U, cx - rx * 0.92, cy + ry * 0.22, rx * 0.2, ry * 0.28, FUR, 0.4);
      // pulgar arriba a la derecha
      arm(ctx, U, cx + rx * 0.98, cy + ry * 0.05, rx * 0.2, ry * 0.28, FUR, -0.2);
      U.roundRect(ctx, cx + rx * 0.95, cy - ry * 0.3, rx * 0.12, ry * 0.22, 4);
      outlined(ctx, U.hex(FUR), 2.5);
    },
    body(ctx, cx, cy, rx, ry) {
      // cinturón con herramientas
      const by = cy + ry * 0.45;
      ctx.save();
      furPath(ctx, cx, cy, rx, ry, 8);
      ctx.clip();
      ctx.fillStyle = lin(ctx, 0, by - 8, 0, by + 8, ['#A1662F', '#6D3F14']);
      ctx.fillRect(cx - rx * 1.2, by - 8, rx * 2.4, 16);
      ctx.restore();
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(cx - rx * 0.92, by - 8, rx * 1.84, 16);
      U.roundRect(ctx, cx - 9, by - 7, 18, 14, 3);
      outlined(ctx, '#CFD8DC', 2.5);
      // llave inglesa y destornillador en bolsillos
      U.roundRect(ctx, cx + rx * 0.35, by - 2, 16, 20, 3);
      outlined(ctx, '#8D5524', 2);
      ctx.fillStyle = '#B0BEC5';
      ctx.fillRect(cx + rx * 0.35 + 5, by - 16, 5, 16);
      ctx.beginPath();
      ctx.arc(cx + rx * 0.35 + 7.5, by - 17, 5, 0, Math.PI * 2);
      outlined(ctx, '#B0BEC5', 2);
    },
    face(ctx, cx, cy, rx, ry) {
      // casco de obra
      const hy = cy - ry * 0.7;
      ctx.beginPath();
      ctx.ellipse(cx, hy, rx * 0.72, ry * 0.56, 0, Math.PI, 0);
      ctx.closePath();
      outlined(ctx, lin(ctx, cx - rx, hy - ry * 0.5, cx + rx, hy, ['#FFF176', '#F9A825']));
      U.roundRect(ctx, cx - rx * 0.88, hy - 3, rx * 1.76, 9, 4);
      outlined(ctx, lin(ctx, 0, hy - 3, 0, hy + 6, ['#FFE082', '#F57F17']));
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.ellipse(cx - rx * 0.3, hy - ry * 0.32, rx * 0.2, ry * 0.08, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#F57F17';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx, hy - ry * 0.55);
      ctx.lineTo(cx, hy - 2);
      ctx.stroke();
    },
    hornSize: 0.9,
  });
});

// Escudero: sostiene una burbuja de energía brillante
const squire = tex((ctx, U) => {
  gremlin(ctx, U, {
    seed: 9,
    cx: 96,
    rx: 44,
    ry: 46,
    cy: 104,
    mouth: 'smile',
    brows: 'normal',
    front(ctx, cx, cy, rx, ry) {
      const bx = cx - rx * 1.05,
        by = cy + ry * 0.12,
        R = 30;
      ctx.save();
      const glow = ctx.createRadialGradient(bx, by, R * 0.6, bx, by, R * 1.5);
      glow.addColorStop(0, 'rgba(128,216,255,0.45)');
      glow.addColorStop(1, 'rgba(128,216,255,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(bx, by, R * 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(bx, by, R, 0, Math.PI * 2);
      const g = ctx.createRadialGradient(bx - R * 0.35, by - R * 0.4, 2, bx, by, R);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(0.5, 'rgba(179,229,252,0.35)');
      g.addColorStop(1, 'rgba(41,182,246,0.75)');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#0277BD';
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.ellipse(bx - R * 0.38, by - R * 0.42, R * 0.26, R * 0.12, -0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      arm(ctx, U, bx + R * 0.55, by + 4, rx * 0.2, ry * 0.25, 0xa98af0, 0.6);
    },
  });
});

// Explosivo: metido en una bomba negra con mecha chispeante
const explosive = tex((ctx, U) => {
  const cx = 80,
    cy = 100,
    R = 52;
  // mecha
  ctx.strokeStyle = '#8D6E63';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx + 6, cy - R + 4);
  ctx.quadraticCurveTo(cx + 18, cy - R - 18, cx + 8, cy - R - 30);
  ctx.stroke();
  ctx.strokeStyle = '#D7CCC8';
  ctx.lineWidth = 2;
  ctx.stroke();
  // chispa
  const sx = cx + 8,
    sy = cy - R - 32;
  const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, 16);
  sg.addColorStop(0, 'rgba(255,255,200,1)');
  sg.addColorStop(0.5, 'rgba(255,193,7,0.8)');
  sg.addColorStop(1, 'rgba(255,87,34,0)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(sx, sy, 16, 0, Math.PI * 2);
  ctx.fill();
  U.starPath(ctx, sx, sy, 11, 4, 8);
  ctx.fillStyle = '#FFEB3B';
  ctx.fill();
  // cuernos y patas moradas asomando
  horns(ctx, U, cx, cy + 6, R * 0.95, R, FUR, 1);
  feet(ctx, U, cx, cy, R * 0.8, R * 0.98, FUR);
  arm(ctx, U, cx - R * 0.98, cy + R * 0.25, 11, 15, FUR, 0.4);
  arm(ctx, U, cx + R * 0.98, cy + R * 0.25, 11, 15, FUR, -0.4);
  // bomba
  U.glossyEllipse(ctx, cx, cy, R, R * 0.98, 0x37323e, { outline: '#0D0A12', lw: 4.5 });
  // casquillo
  U.roundRect(ctx, cx - 10, cy - R - 4, 22, 12, 3);
  outlined(ctx, lin(ctx, 0, cy - R - 4, 0, cy - R + 8, ['#90A4AE', '#37474F']), 2.5, '#0D0A12');
  // agujero con la cara del gremlin
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx - 6, cy + 4, R * 0.62, R * 0.6, 0, 0, Math.PI * 2);
  ctx.clip();
  furBody(ctx, U, cx - 6, cy + 4, R * 0.75, R * 0.72, FUR, { seed: 10, lw: 0 });
  U.drawEyes(ctx, cx - 10, cy - 6, R * 0.24, { look: -1, mood: 'normal', iris: '#8E44AD', gap: 1.1 });
  brows(ctx, cx - 10, cy - 6, R * 0.24, 'worried');
  mouth(ctx, cx - 10, cy + 18, 13, 'worried');
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(cx - 6, cy + 4, R * 0.62, R * 0.6, 0, 0, Math.PI * 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#0D0A12';
  ctx.stroke();
  // gota de sudor
  ctx.beginPath();
  ctx.moveTo(cx - R * 0.62, cy - R * 0.32);
  ctx.quadraticCurveTo(cx - R * 0.74, cy - R * 0.12, cx - R * 0.62, cy - R * 0.06);
  ctx.quadraticCurveTo(cx - R * 0.5, cy - R * 0.12, cx - R * 0.62, cy - R * 0.32);
  outlined(ctx, '#81D4FA', 2, '#0277BD');
});

// Volador: alas de murciélago y gorro con hélices
const flyer = tex((ctx, U) => {
  const wing = (sx) => {
    ctx.save();
    ctx.translate(80 + sx * 30, 86);
    ctx.scale(sx, 1);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(26, -38, 50, -30);
    ctx.lineTo(46, -8);
    ctx.quadraticCurveTo(40, 0, 34, 6);
    ctx.quadraticCurveTo(28, 2, 20, 12);
    ctx.quadraticCurveTo(12, 6, 4, 14);
    ctx.closePath();
    outlined(ctx, lin(ctx, 0, -30, 0, 14, ['#B388FF', '#6A3FA8']), 3);
    ctx.strokeStyle = 'rgba(46,23,71,0.6)';
    ctx.lineWidth = 2;
    for (const [x, y] of [
      [34, 6],
      [20, 12],
    ]) {
      ctx.beginPath();
      ctx.moveTo(2, 0);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    ctx.restore();
  };
  wing(-1);
  wing(1);
  gremlin(ctx, U, {
    seed: 11,
    rx: 38,
    ry: 38,
    cy: 100,
    mouth: 'open',
    eyes: { scale: 1.1 },
    mouthW: 0.34,
    face(ctx, cx, cy, rx, ry) {
      // gorro con hélice
      const hy = cy - ry * 0.82;
      ctx.beginPath();
      ctx.ellipse(cx, hy + 4, rx * 0.5, ry * 0.36, 0, Math.PI, 0);
      ctx.closePath();
      ctx.save();
      const g = ctx.createConicGradient ? ctx.createConicGradient(0, cx, hy) : null;
      if (g) {
        ['#EF5350', '#FFEE58', '#42A5F5', '#66BB6A', '#EF5350'].forEach((c, i) => g.addColorStop(i / 4, c));
        ctx.fillStyle = g;
      } else ctx.fillStyle = '#EF5350';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = OUT;
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#5E35B1';
      ctx.fillRect(cx - 2.5, hy - ry * 0.36 - 10, 5, 12);
      for (const sx of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(cx + sx * 20, hy - ry * 0.36 - 11, 20, 5, sx * 0.12, 0, Math.PI * 2);
        outlined(ctx, lin(ctx, 0, hy - 50, 0, hy - 40, ['#D1C4E9', '#7E57C2']), 2.5);
      }
      ctx.beginPath();
      ctx.arc(cx, hy - ry * 0.36 - 11, 4, 0, Math.PI * 2);
      outlined(ctx, '#FFD54F', 2);
    },
    hornSize: 0.8,
  });
});

// Médico: cofia con cruz verde y frasco-corazón
const medic = tex((ctx, U) => {
  gremlin(ctx, U, {
    seed: 12,
    cx: 88,
    rx: 46,
    ry: 47,
    cy: 104,
    mouth: 'smile',
    brows: 'normal',
    front(ctx, cx, cy, rx, ry) {
      // frasco con forma de corazón
      const bx = cx - rx * 1.0,
        by = cy + ry * 0.3;
      ctx.beginPath();
      ctx.moveTo(bx, by + 22);
      ctx.bezierCurveTo(bx - 34, by + 2, bx - 20, by - 26, bx, by - 10);
      ctx.bezierCurveTo(bx + 20, by - 26, bx + 34, by + 2, bx, by + 22);
      ctx.closePath();
      outlined(ctx, 'rgba(225,245,254,0.75)', 3, '#4F6F80');
      ctx.save();
      ctx.clip();
      ctx.fillStyle = lin(ctx, 0, by - 4, 0, by + 22, ['#FF8A80', '#D50000']);
      ctx.fillRect(bx - 30, by - 2, 60, 30);
      ctx.restore();
      U.roundRect(ctx, bx - 5, by - 24, 10, 14, 2);
      outlined(ctx, 'rgba(225,245,254,0.8)', 2, '#4F6F80');
      U.roundRect(ctx, bx - 6, by - 30, 12, 8, 2);
      outlined(ctx, '#A1662F', 2);
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath();
      ctx.ellipse(bx - 10, by - 6, 4, 7, -0.5, 0, Math.PI * 2);
      ctx.fill();
      arm(ctx, U, bx + 18, by + 6, rx * 0.18, ry * 0.22, FUR, 0.5);
    },
    face(ctx, cx, cy, rx, ry) {
      // cofia de enfermera
      const hy = cy - ry * 0.82;
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.55, hy + 10);
      ctx.lineTo(cx - rx * 0.48, hy - 16);
      ctx.quadraticCurveTo(cx, hy - 26, cx + rx * 0.48, hy - 16);
      ctx.lineTo(cx + rx * 0.55, hy + 10);
      ctx.quadraticCurveTo(cx, hy + 4, cx - rx * 0.55, hy + 10);
      outlined(ctx, lin(ctx, 0, hy - 24, 0, hy + 10, ['#FFFFFF', '#CFD8DC']));
      ctx.fillStyle = '#2E7D32';
      ctx.fillRect(cx - 3.5, hy - 14, 7, 18);
      ctx.fillRect(cx - 9, hy - 8.5, 18, 7);
    },
    hornSize: 0.9,
  });
});

// Mago: sombrero puntiagudo con estrellas y luna, varita con estrella
const mage = tex((ctx, U) => {
  gremlin(ctx, U, {
    seed: 13,
    cx: 84,
    rx: 45,
    ry: 45,
    cy: 108,
    mouth: 'smile',
    horns: false,
    front(ctx, cx, cy, rx, ry) {
      // varita a la izquierda
      const wx = cx - rx * 1.05,
        wy = cy + ry * 0.2;
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(-0.45);
      U.roundRect(ctx, -3, -36, 6, 44, 3);
      outlined(ctx, lin(ctx, -3, 0, 3, 0, ['#7E57C2', '#311B92']), 2);
      const g = ctx.createRadialGradient(0, -42, 0, 0, -42, 18);
      g.addColorStop(0, 'rgba(255,255,220,1)');
      g.addColorStop(1, 'rgba(255,235,59,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, -42, 18, 0, Math.PI * 2);
      ctx.fill();
      U.starPath(ctx, 0, -42, 10, 4.5, 5);
      outlined(ctx, '#FFEB3B', 2, '#F57F17');
      ctx.restore();
      arm(ctx, U, wx + 4, wy + 4, rx * 0.18, ry * 0.22, FUR, 0.4);
    },
    face(ctx, cx, cy, rx, ry) {
      // sombrero de mago (cubre la frente; los cuernos asoman a los lados)
      horns(ctx, U, cx, cy + 6, rx * 1.15, ry, FUR, 0.8);
      const hy = cy - ry * 0.7;
      ctx.beginPath();
      ctx.ellipse(cx, hy + 4, rx * 1.1, ry * 0.2, 0, 0, Math.PI * 2);
      outlined(ctx, lin(ctx, 0, hy - 4, 0, hy + 12, ['#7E57C2', '#4527A0']));
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.62, hy + 2);
      ctx.quadraticCurveTo(cx - rx * 0.2, hy - ry * 0.7, cx + rx * 0.05, hy - ry * 1.15);
      ctx.quadraticCurveTo(cx + rx * 0.3, hy - ry * 1.2, cx + rx * 0.62, hy - ry * 1.0);
      ctx.quadraticCurveTo(cx + rx * 0.35, hy - ry * 0.8, cx + rx * 0.62, hy + 2);
      ctx.closePath();
      outlined(ctx, lin(ctx, cx - rx, hy - ry, cx + rx, hy, ['#9575CD', '#512DA8']));
      // estrellas y luna
      ctx.save();
      ctx.clip();
      U.starPath(ctx, cx - rx * 0.2, hy - ry * 0.25, 6, 2.6, 5);
      outlined(ctx, '#E1E8FF', 1.5, '#7986CB');
      U.starPath(ctx, cx + rx * 0.08, hy - ry * 0.62, 4.5, 2, 5);
      outlined(ctx, '#E1E8FF', 1.5, '#7986CB');
      ctx.restore();
      ctx.beginPath();
      ctx.arc(cx + rx * 0.3, hy - ry * 0.28, 9, 0, Math.PI * 2);
      ctx.arc(cx + rx * 0.36, hy - ry * 0.33, 8, 0, Math.PI * 2, true);
      outlined(ctx, '#FFD54F', 1.5, '#F57F17');
    },
  });
});

// Ladrón: antifaz, camiseta de rayas y saco de monedas
const thief = tex((ctx, U) => {
  gremlin(ctx, U, {
    seed: 14,
    cx: 76,
    rx: 46,
    ry: 47,
    cy: 104,
    mouth: 'smirk',
    eyes: { mood: 'normal' },
    body(ctx, cx, cy, rx, ry) {
      // camiseta de rayas grises
      ctx.save();
      furPath(ctx, cx, cy, rx, ry, 14);
      ctx.clip();
      const top = cy + ry * 0.12;
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 ? '#ECEFF1' : '#607D8B';
        ctx.fillRect(cx - rx * 1.2, top + i * 10, rx * 2.4, 10);
      }
      ctx.restore();
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.97, cy + ry * 0.12);
      ctx.quadraticCurveTo(cx, cy + ry * 0.2, cx + rx * 0.97, cy + ry * 0.12);
      ctx.stroke();
    },
    face(ctx, cx, cy, rx, ry, { ecx, ecy, er }) {
      // antifaz negro con nudo
      ctx.beginPath();
      ctx.moveTo(ecx - er * 1.35, ecy - er * 0.25);
      ctx.quadraticCurveTo(ecx, ecy - er * 0.95, ecx + er * 1.35, ecy - er * 0.25);
      ctx.quadraticCurveTo(ecx + er * 1.3, ecy + er * 0.6, ecx + er * 0.5, ecy + er * 0.55);
      ctx.quadraticCurveTo(ecx, ecy + er * 0.25, ecx - er * 0.5, ecy + er * 0.55);
      ctx.quadraticCurveTo(ecx - er * 1.3, ecy + er * 0.6, ecx - er * 1.35, ecy - er * 0.25);
      ctx.closePath();
      ctx.fillStyle = '#212121';
      ctx.fill();
      // agujeros de los ojos (vuelve a dibujar los ojos encima)
      U.drawEyes(ctx, ecx, ecy, er * 0.82, { look: -1, mood: 'normal', iris: '#8E44AD', gap: 1.25 });
      ctx.fillStyle = '#212121';
      ctx.beginPath();
      ctx.moveTo(ecx + er * 1.35, ecy - er * 0.1);
      ctx.lineTo(ecx + er * 1.95, ecy - er * 0.5);
      ctx.lineTo(ecx + er * 1.9, ecy + er * 0.25);
      ctx.closePath();
      ctx.fill();
    },
    front(ctx, cx, cy, rx, ry) {
      // saco de botín a la derecha
      const bx = cx + rx * 0.95,
        by = cy + ry * 0.55;
      ctx.beginPath();
      ctx.moveTo(bx - 8, by - 22);
      ctx.quadraticCurveTo(bx - 30, by + 6, bx - 18, by + 24);
      ctx.quadraticCurveTo(bx, by + 32, bx + 18, by + 24);
      ctx.quadraticCurveTo(bx + 30, by + 6, bx + 8, by - 22);
      ctx.closePath();
      outlined(ctx, lin(ctx, bx - 20, by - 20, bx + 20, by + 30, ['#C8A27A', '#7B5434']));
      ctx.beginPath();
      ctx.moveTo(bx - 10, by - 22);
      ctx.lineTo(bx - 14, by - 32);
      ctx.lineTo(bx, by - 26);
      ctx.lineTo(bx + 14, by - 32);
      ctx.lineTo(bx + 10, by - 22);
      ctx.closePath();
      outlined(ctx, '#A47A52', 2.5);
      // moneda asomando
      ctx.beginPath();
      ctx.ellipse(bx + 2, by + 6, 9, 9, 0, 0, Math.PI * 2);
      outlined(ctx, lin(ctx, 0, by - 3, 0, by + 15, ['#FFE082', '#F9A825']), 2.5, '#8D6E00');
      ctx.fillStyle = '#8D6E00';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', bx + 2, by + 7);
      arm(ctx, U, bx - 10, by - 18, rx * 0.17, ry * 0.2, FUR, 0.3);
    },
  });
});

// Camuflado: cuerpo translúcido e irisado con hojas
const camouflaged = tex((ctx, U) => {
  const leaf = (x, y, rot, c, s = 1) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.quadraticCurveTo(9, -3, 0, 11);
    ctx.quadraticCurveTo(-9, -3, 0, -11);
    outlined(ctx, c, 2, '#3E2C14');
    ctx.strokeStyle = 'rgba(62,44,20,0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(0, 9);
    ctx.stroke();
    ctx.restore();
  };
  gremlin(ctx, U, {
    seed: 15,
    rx: 46,
    ry: 47,
    cy: 104,
    alpha: 0.78,
    color: 0xc5a8f0,
    mouth: 'smile',
    body(ctx, cx, cy, rx, ry) {
      // reflejos irisados
      ctx.save();
      furPath(ctx, cx, cy, rx, ry, 15);
      ctx.clip();
      const g = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
      g.addColorStop(0, 'rgba(128,222,234,0.35)');
      g.addColorStop(0.35, 'rgba(255,255,255,0.05)');
      g.addColorStop(0.6, 'rgba(255,128,171,0.3)');
      g.addColorStop(1, 'rgba(255,241,118,0.3)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - rx * 1.2, cy - ry * 1.2, rx * 2.4, ry * 2.4);
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(cx + rx * 0.2, cy + ry * 0.1, rx * (0.3 + i * 0.18), Math.PI * 1.1, Math.PI * 1.5);
        ctx.stroke();
      }
      ctx.restore();
    },
    front(ctx, cx, cy, rx, ry) {
      const cols = ['#7CB342', '#C0CA33', '#FB8C00', '#8D6E63', '#43A047'];
      // corona de hojas
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * (1.08 + (i / 8) * 0.84);
        leaf(cx + Math.cos(a) * rx * 0.8, cy - ry * 0.25 + Math.sin(a) * ry * 0.75, a + Math.PI / 2, cols[i % 5], 1.1);
      }
      // guirnalda en el pecho
      for (let i = 0; i < 9; i++) {
        const t = i / 8;
        leaf(cx - rx * 0.95 + t * rx * 1.9, cy + ry * 0.2 + Math.sin(t * Math.PI) * ry * 0.25, -0.6 + t * 1.2 + (i % 2) * 0.8, cols[(i + 2) % 5], 1.15);
      }
    },
  });
});

// Multiplicador: "×2" en la barriga y un mini-gremlin en brazos
const multiplier = tex((ctx, U) => {
  gremlin(ctx, U, {
    seed: 16,
    cx: 88,
    rx: 48,
    ry: 49,
    cy: 102,
    mouth: 'smile',
    body(ctx, cx, cy, rx, ry) {
      ctx.save();
      ctx.font = 'bold 28px "Arial Black", Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(60,20,90,0.55)';
      ctx.strokeText('×2', cx + rx * 0.3, cy + ry * 0.72);
      ctx.fillStyle = '#F3E5FF';
      ctx.fillText('×2', cx + rx * 0.3, cy + ry * 0.72);
      ctx.restore();
    },
    front(ctx, cx, cy, rx, ry) {
      // mini-gremlin (la copia) en el brazo izquierdo
      gremlin(ctx, U, { seed: 17, cx: cx - rx * 0.98, cy: cy + ry * 0.2, rx: 20, ry: 20, arms: false, mouthW: 0.36, eyes: { scale: 1.1 }, hornSize: 0.45 });
      arm(ctx, U, cx - rx * 0.62, cy + ry * 0.42, rx * 0.17, ry * 0.2, FUR, 0.9);
    },
  });
});

// Congelador: plumífero azul con capucha de pelo y bola de nieve brillante
const freezer = tex((ctx, U) => {
  const cx = 86,
    cy = 104,
    rx = 46,
    ry = 47;
  // botas
  for (const sx of [-1, 1]) {
    U.roundRect(ctx, cx + sx * rx * 0.42 - 13, cy + ry * 0.78, 26, 18, 6);
    outlined(ctx, lin(ctx, 0, cy + ry * 0.78, 0, cy + ry, ['#8D6E63', '#4E342E']));
  }
  // abrigo (cuerpo acolchado)
  ctx.beginPath();
  ctx.ellipse(cx, cy + 4, rx * 1.02, ry * 0.95, 0, 0, Math.PI * 2);
  outlined(ctx, lin(ctx, cx - rx, cy - ry, cx + rx, cy + ry, ['#E1F5FE', '#4FC3F7', '#0277BD']), 4.5);
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(1,87,155,0.45)';
  ctx.lineWidth = 2.5;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.ellipse(cx, cy + 4 + i * 14 - 10, rx * 1.1, ry * 0.25, 0, 0.1, Math.PI - 0.1);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.beginPath();
  ctx.ellipse(cx - rx * 0.45, cy - ry * 0.1, rx * 0.2, ry * 0.4, 0.3, 0, Math.PI * 2);
  ctx.fill();
  // cremallera
  ctx.strokeStyle = '#B0BEC5';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 4, cy + 4);
  ctx.lineTo(cx - 2, cy + ry);
  ctx.stroke();
  ctx.restore();
  // capucha de pelo blanco con la cara morada dentro
  const fx = cx - 6,
    fy = cy - ry * 0.32;
  furPath(ctx, fx, fy, rx * 0.78, ry * 0.7, 18, 26, 0.12);
  outlined(ctx, lin(ctx, 0, fy - ry, 0, fy + ry, ['#FFFFFF', '#CFD8DC']), 4);
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(fx, fy + 3, rx * 0.54, ry * 0.5, 0, 0, Math.PI * 2);
  ctx.clip();
  furBody(ctx, U, fx, fy + 6, rx * 0.62, ry * 0.6, FUR, { seed: 19, lw: 0 });
  U.drawEyes(ctx, fx - 2, fy - 2, rx * 0.2, { look: -1, mood: 'normal', iris: '#29B6F6', gap: 1.1 });
  mouth(ctx, fx - 2, fy + 16, 11, 'smile');
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(fx, fy + 3, rx * 0.54, ry * 0.5, 0, 0, Math.PI * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#90A4AE';
  ctx.stroke();
  // mano con bola de nieve brillante (izquierda)
  const bx = cx - rx * 1.05,
    by = cy + ry * 0.22;
  const g = ctx.createRadialGradient(bx, by, 4, bx, by, 26);
  g.addColorStop(0, 'rgba(179,229,252,0.9)');
  g.addColorStop(1, 'rgba(79,195,247,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(bx, by, 26, 0, Math.PI * 2);
  ctx.fill();
  U.glossyEllipse(ctx, bx, by, 14, 14, 0xf1fbff, { outline: '#4FC3F7', lw: 3 });
  U.glossyEllipse(ctx, bx + 12, by + 8, 9, 7, 0x6d4c41, { outline: OUT, lw: 2.5, shine: false });
});

// ---------------------------------------------------------------------------
// Efectos propios
// ---------------------------------------------------------------------------
const fxShield = (scene, key, U) =>
  U.canvasTex(scene, key, 128, 128, (ctx) => {
    const c = 64,
      R = 58;
    const g = ctx.createRadialGradient(c - 18, c - 22, 4, c, c, R);
    g.addColorStop(0, 'rgba(255,255,255,0.65)');
    g.addColorStop(0.55, 'rgba(179,229,252,0.12)');
    g.addColorStop(0.85, 'rgba(79,195,247,0.35)');
    g.addColorStop(1, 'rgba(2,136,209,0.8)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(c, c, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(1,87,155,0.85)';
    ctx.stroke();
    // hexágonos tenues de energía
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.5;
    for (let y = -2; y <= 2; y++)
      for (let x = -2; x <= 2; x++) {
        const hx = c + x * 22 + (y % 2) * 11,
          hy = c + y * 19;
        if (Math.hypot(hx - c, hy - c) > R - 10) continue;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          ctx.lineTo(hx + Math.cos(a) * 10, hy + Math.sin(a) * 10);
        }
        ctx.closePath();
        ctx.stroke();
      }
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(c - 24, c - 28, 16, 7, -0.7, 0, Math.PI * 2);
    ctx.fill();
  });

const fxIceball = (scene, key, U) =>
  U.canvasTex(scene, key, 64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(129,212,250,0.85)');
    g.addColorStop(1, 'rgba(41,182,246,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(32, 32, 32, 0, Math.PI * 2);
    ctx.fill();
    // copo de nieve
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI;
      ctx.beginPath();
      ctx.moveTo(32 - Math.cos(a) * 15, 32 - Math.sin(a) * 15);
      ctx.lineTo(32 + Math.cos(a) * 15, 32 + Math.sin(a) * 15);
      ctx.stroke();
    }
    ctx.strokeStyle = '#0288D1';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(32, 32, 16, 0, Math.PI * 2);
    ctx.stroke();
  });

const fxBandage = (scene, key, U) =>
  U.canvasTex(scene, key, 64, 64, (ctx) => {
    for (const rot of [0.6, -0.6]) {
      ctx.save();
      ctx.translate(32, 32);
      ctx.rotate(rot);
      U.roundRect(ctx, -26, -9, 52, 18, 9);
      outlined(ctx, lin(ctx, 0, -9, 0, 9, ['#FFE0B2', '#F4A460']), 3, '#7B4A1E');
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      U.roundRect(ctx, -9, -6, 18, 12, 3);
      ctx.fill();
      ctx.fillStyle = 'rgba(123,74,30,0.5)';
      for (const dx of [-18, -13, 13, 18]) {
        ctx.beginPath();
        ctx.arc(dx, 0, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  });

const fxHeal = (scene, key, U) =>
  U.canvasTex(scene, key, 64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(200,255,200,0.9)');
    g.addColorStop(1, 'rgba(105,240,174,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    ctx.beginPath();
    const a = 8,
      b = 22;
    ctx.moveTo(32 - a, 32 - b);
    ctx.lineTo(32 + a, 32 - b);
    ctx.lineTo(32 + a, 32 - a);
    ctx.lineTo(32 + b, 32 - a);
    ctx.lineTo(32 + b, 32 + a);
    ctx.lineTo(32 + a, 32 + a);
    ctx.lineTo(32 + a, 32 + b);
    ctx.lineTo(32 - a, 32 + b);
    ctx.lineTo(32 - a, 32 + a);
    ctx.lineTo(32 - b, 32 + a);
    ctx.lineTo(32 - b, 32 - a);
    ctx.lineTo(32 - a, 32 - a);
    ctx.closePath();
    outlined(ctx, lin(ctx, 0, 10, 0, 54, ['#B9F6CA', '#00C853']), 3.5, '#1B5E20');
  });

export default {
  enemy_scout: scout,
  enemy_armored: armored,
  enemy_fast: fast,
  enemy_giant: giant,
  enemy_sneaky: sneaky,
  enemy_builder: builder,
  enemy_squire: squire,
  enemy_explosive: explosive,
  enemy_flyer: flyer,
  enemy_medic: medic,
  enemy_mage: mage,
  enemy_thief: thief,
  enemy_camouflaged: camouflaged,
  enemy_multiplier: multiplier,
  enemy_freezer: freezer,
  fx_en_shield: fxShield,
  fx_en_iceball: fxIceball,
  fx_en_bandage: fxBandage,
  fx_en_heal: fxHeal,
};

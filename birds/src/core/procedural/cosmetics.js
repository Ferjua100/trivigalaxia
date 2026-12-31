// Texturas procedurales de COSMÉTICOS (dueño: agente cosmetics).
// Estilo "glossy cartoon" como el arte de Higgsfield: degradados, contorno grueso oscuro, luz de borde y
// brillos. Vista frontal y encuadre ajustado (igual que art-source/expansion/sliced/*), para que cuando
// la imagen llegue al manifest con la MISMA clave sustituya al dibujo sin tocar la colocación.
//
// Claves: hat_* (10), acc_* (10), fx_* (11, partículas de estelas/impactos), fx_cos_* (partículas
// internas blancas para teñir) y cos_<id> (iconos de Tienda/Colección de aspectos, estelas e impactos).
// Los dibujos se exportan también (DRAW) para reutilizarlos en otros sitios.

const TAU = Math.PI * 2;
const INK = '#2a1a10';

// ---------------------------------------------------------------------------
// Ayudas de dibujo
// ---------------------------------------------------------------------------
function lin(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((c, i) => g.addColorStop(Array.isArray(c) ? c[0] : i / Math.max(1, stops.length - 1), Array.isArray(c) ? c[1] : c));
  return g;
}
function rad(ctx, x, y, r, stops, r0 = 0, fx = x, fy = y) {
  const g = ctx.createRadialGradient(fx, fy, r0, x, y, r);
  stops.forEach((c, i) => g.addColorStop(Array.isArray(c) ? c[0] : i / Math.max(1, stops.length - 1), Array.isArray(c) ? c[1] : c));
  return g;
}
/** Rellena el trazado actual con `fill` y lo perfila con contorno grueso */
function paint(ctx, fill, lw = 6, outline = INK) {
  ctx.fillStyle = fill;
  ctx.fill();
  if (lw > 0) {
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = outline;
    ctx.stroke();
  }
}
function shine(ctx, x, y, rx, ry, rot = -0.5, a = 0.55) {
  ctx.save();
  ctx.fillStyle = `rgba(255,255,255,${a})`;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  ctx.fill();
  ctx.restore();
}
function ellipse(ctx, x, y, rx, ry, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
}
function star(ctx, cx, cy, outer, inner, n = 5, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? inner : outer;
    const a = rot + (i * Math.PI) / n;
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  ctx.closePath();
}
function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function heart(ctx, cx, cy, s) {
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.9);
  ctx.bezierCurveTo(cx - s * 1.25, cy + s * 0.05, cx - s * 0.95, cy - s * 0.95, cx, cy - s * 0.38);
  ctx.bezierCurveTo(cx + s * 0.95, cy - s * 0.95, cx + s * 1.25, cy + s * 0.05, cx, cy + s * 0.9);
  ctx.closePath();
}
function flamePath(ctx, cx, by, w, h, lean = 0) {
  ctx.beginPath();
  ctx.moveTo(cx, by);
  ctx.bezierCurveTo(cx - w * 0.62, by - h * 0.05, cx - w * 0.55, by - h * 0.55, cx - w * 0.12 + lean * 0.4, by - h * 0.7);
  ctx.bezierCurveTo(cx - w * 0.18 + lean * 0.5, by - h * 0.82, cx + lean * 0.8, by - h * 0.9, cx + lean, by - h);
  ctx.bezierCurveTo(cx + w * 0.2 + lean * 0.6, by - h * 0.78, cx + w * 0.62, by - h * 0.55, cx + w * 0.55, by - h * 0.25);
  ctx.bezierCurveTo(cx + w * 0.5, by - h * 0.05, cx + w * 0.3, by, cx, by);
  ctx.closePath();
}
/** Contorno "pegatina" blanco suave alrededor de partículas (como el arte de Higgsfield) */
function glowHalo(ctx, w, h, color = 'rgba(255,255,255,0.55)', blur = 8, drawFn) {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  drawFn();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// SOMBREROS (vista frontal, base del sombrero abajo)
// ---------------------------------------------------------------------------
function drawCrown(ctx, W, H) {
  const lw = 7;
  const base = H * 0.93;
  const top = H * 0.2;
  ctx.beginPath();
  ctx.moveTo(W * 0.14, base);
  ctx.lineTo(W * 0.08, H * 0.3);
  ctx.lineTo(W * 0.3, H * 0.52);
  ctx.lineTo(W * 0.5, top - H * 0.08);
  ctx.lineTo(W * 0.7, H * 0.52);
  ctx.lineTo(W * 0.92, H * 0.3);
  ctx.lineTo(W * 0.86, base);
  ctx.quadraticCurveTo(W * 0.5, base + H * 0.06, W * 0.14, base);
  ctx.closePath();
  paint(ctx, lin(ctx, 0, top, 0, base, ['#fff6b0', '#ffd54a', '#f4a90c', '#b56a00']), lw, '#5a3300');
  // banda inferior
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(W * 0.13, H * 0.7);
  ctx.quadraticCurveTo(W * 0.5, H * 0.78, W * 0.87, H * 0.7);
  ctx.lineTo(W * 0.86, base);
  ctx.quadraticCurveTo(W * 0.5, base + H * 0.06, W * 0.14, base);
  ctx.closePath();
  paint(ctx, lin(ctx, 0, H * 0.7, 0, base, ['#ffe680', '#e09a00']), 5, '#5a3300');
  ctx.restore();
  // bolas en las puntas
  for (const [x, y] of [[0.08, 0.3], [0.5, 0.12], [0.92, 0.3]]) {
    ellipse(ctx, W * x, H * y - 2, W * 0.055, W * 0.055);
    paint(ctx, rad(ctx, W * x, H * y, W * 0.06, ['#ffffff', '#ffd54a', '#c47f00'], 0, W * x - 4, H * y - 6), 4, '#5a3300');
  }
  // joyas
  const jewel = (x, y, s, c1, c2) => {
    ctx.beginPath();
    ctx.moveTo(x, y - s);
    ctx.lineTo(x + s * 0.75, y);
    ctx.lineTo(x, y + s);
    ctx.lineTo(x - s * 0.75, y);
    ctx.closePath();
    paint(ctx, lin(ctx, x - s, y - s, x + s, y + s, [c1, c2]), 4, '#3a1b00');
    shine(ctx, x - s * 0.2, y - s * 0.35, s * 0.25, s * 0.14, -0.6, 0.8);
  };
  jewel(W * 0.5, H * 0.55, H * 0.15, '#ff6f91', '#b0002a');
  jewel(W * 0.25, H * 0.8, H * 0.08, '#7fd8ff', '#1565c0');
  jewel(W * 0.75, H * 0.8, H * 0.08, '#7fd8ff', '#1565c0');
  for (const x of [0.38, 0.62]) {
    ellipse(ctx, W * x, H * 0.82, H * 0.04, H * 0.04);
    paint(ctx, '#ff4d6d', 3, '#3a1b00');
  }
  shine(ctx, W * 0.24, H * 0.5, W * 0.035, H * 0.12, 0.3, 0.6);
}

function drawWizard(ctx, W, H) {
  // ala
  ellipse(ctx, W * 0.5, H * 0.84, W * 0.47, H * 0.12);
  paint(ctx, lin(ctx, 0, H * 0.72, 0, H * 0.96, ['#4f7df0', '#1d3fa8']), 7, '#14143c');
  // cono doblado
  ctx.beginPath();
  ctx.moveTo(W * 0.2, H * 0.84);
  ctx.bezierCurveTo(W * 0.3, H * 0.5, W * 0.42, H * 0.25, W * 0.6, H * 0.12);
  ctx.quadraticCurveTo(W * 0.7, H * 0.04, W * 0.8, H * 0.1);
  ctx.quadraticCurveTo(W * 0.68, H * 0.2, W * 0.66, H * 0.35);
  ctx.bezierCurveTo(W * 0.66, H * 0.55, W * 0.74, H * 0.72, W * 0.8, H * 0.84);
  ctx.quadraticCurveTo(W * 0.5, H * 0.92, W * 0.2, H * 0.84);
  ctx.closePath();
  paint(ctx, lin(ctx, W * 0.2, 0, W * 0.8, 0, ['#6f9cff', '#3a5fe0', '#2238a8']), 7, '#14143c');
  // banda
  ctx.beginPath();
  ctx.moveTo(W * 0.22, H * 0.76);
  ctx.quadraticCurveTo(W * 0.5, H * 0.83, W * 0.78, H * 0.76);
  ctx.lineTo(W * 0.8, H * 0.84);
  ctx.quadraticCurveTo(W * 0.5, H * 0.92, W * 0.2, H * 0.84);
  ctx.closePath();
  paint(ctx, lin(ctx, 0, H * 0.75, 0, H * 0.9, ['#b388ff', '#6a3fd1']), 5, '#14143c');
  // estrellas
  const stars = [[0.45, 0.55, 0.07], [0.6, 0.4, 0.05], [0.36, 0.7, 0.045], [0.62, 0.66, 0.06], [0.7, 0.18, 0.04], [0.15, 0.86, 0.04], [0.86, 0.86, 0.045]];
  for (const [x, y, s] of stars) {
    star(ctx, W * x, H * y, W * s, W * s * 0.45);
    paint(ctx, lin(ctx, 0, H * y - W * s, 0, H * y + W * s, ['#fff7b0', '#ffc300']), 3, '#7a4a00');
  }
  shine(ctx, W * 0.38, H * 0.42, W * 0.03, H * 0.16, 0.35, 0.45);
}

function drawKnight(ctx, W, H) {
  // penacho
  ctx.beginPath();
  ctx.moveTo(W * 0.5, H * 0.22);
  ctx.bezierCurveTo(W * 0.25, H * 0.0, W * 0.02, H * 0.08, W * 0.04, H * 0.42);
  ctx.bezierCurveTo(W * 0.12, H * 0.3, W * 0.24, H * 0.24, W * 0.36, H * 0.3);
  ctx.closePath();
  paint(ctx, lin(ctx, 0, 0, W * 0.5, H * 0.4, ['#ff6b6b', '#d50000', '#8e0000']), 6, '#3a0000');
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(W * (0.42 - i * 0.05), H * (0.2 + i * 0.01));
    ctx.quadraticCurveTo(W * (0.2 - i * 0.03), H * (0.1 + i * 0.04), W * (0.08 + i * 0.02), H * (0.3 + i * 0.03));
    ctx.stroke();
  }
  // casco
  ctx.beginPath();
  ctx.moveTo(W * 0.16, H * 0.92);
  ctx.bezierCurveTo(W * 0.1, H * 0.55, W * 0.18, H * 0.2, W * 0.52, H * 0.18);
  ctx.bezierCurveTo(W * 0.86, H * 0.2, W * 0.92, H * 0.55, W * 0.86, H * 0.92);
  ctx.quadraticCurveTo(W * 0.5, H * 0.98, W * 0.16, H * 0.92);
  ctx.closePath();
  paint(ctx, lin(ctx, W * 0.1, 0, W * 0.9, 0, ['#eef3f8', '#b8c4d0', '#7c8a99', '#4d5a68']), 7, '#1e2730');
  // visera levantada
  ctx.beginPath();
  ctx.moveTo(W * 0.2, H * 0.52);
  ctx.quadraticCurveTo(W * 0.52, H * 0.4, W * 0.84, H * 0.52);
  ctx.lineTo(W * 0.82, H * 0.68);
  ctx.quadraticCurveTo(W * 0.52, H * 0.58, W * 0.22, H * 0.68);
  ctx.closePath();
  paint(ctx, lin(ctx, 0, H * 0.45, 0, H * 0.68, ['#dfe7ef', '#8796a6']), 5, '#1e2730');
  ctx.strokeStyle = '#1e2730';
  ctx.lineWidth = 5;
  for (const yy of [0.57, 0.62]) {
    ctx.beginPath();
    ctx.moveTo(W * 0.3, H * yy);
    ctx.quadraticCurveTo(W * 0.52, H * (yy - 0.07), W * 0.76, H * yy);
    ctx.stroke();
  }
  // cresta central y remaches
  ctx.beginPath();
  ctx.moveTo(W * 0.52, H * 0.18);
  ctx.lineTo(W * 0.52, H * 0.46);
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#5a6775';
  ctx.stroke();
  for (const [x, y] of [[0.24, 0.8], [0.8, 0.8], [0.52, 0.86]]) {
    ellipse(ctx, W * x, H * y, W * 0.025, W * 0.025);
    paint(ctx, '#dfe7ef', 3, '#1e2730');
  }
  shine(ctx, W * 0.32, H * 0.32, W * 0.06, H * 0.1, -0.5, 0.7);
}

function drawSanta(ctx, W, H) {
  // gorro rojo caído a la derecha
  ctx.beginPath();
  ctx.moveTo(W * 0.12, H * 0.72);
  ctx.bezierCurveTo(W * 0.14, H * 0.2, W * 0.55, H * 0.02, W * 0.78, H * 0.18);
  ctx.bezierCurveTo(W * 0.9, H * 0.27, W * 0.92, H * 0.42, W * 0.88, H * 0.55);
  ctx.bezierCurveTo(W * 0.8, H * 0.42, W * 0.72, H * 0.38, W * 0.68, H * 0.45);
  ctx.bezierCurveTo(W * 0.78, H * 0.55, W * 0.82, H * 0.66, W * 0.84, H * 0.72);
  ctx.closePath();
  paint(ctx, lin(ctx, 0, 0, W, H * 0.7, ['#ff6b6b', '#e53935', '#9a0007']), 7, '#4a0000');
  shine(ctx, W * 0.34, H * 0.3, W * 0.08, H * 0.06, -0.6, 0.5);
  // pompón
  const fluff = (cx, cy, r) => {
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      ctx.moveTo(cx + Math.cos(a) * r * 0.62 + r * 0.38, cy + Math.sin(a) * r * 0.62);
      ctx.arc(cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62, r * 0.38, 0, TAU);
    }
    ctx.arc(cx, cy, r * 0.7, 0, TAU);
  };
  ctx.save();
  ellipse(ctx, W * 0.9, H * 0.62, W * 0.085, W * 0.085);
  paint(ctx, rad(ctx, W * 0.88, H * 0.58, W * 0.1, ['#ffffff', '#e8eef5', '#b9c6d3']), 6, '#55606b');
  ctx.restore();
  // ribete blanco esponjoso
  ctx.beginPath();
  const y0 = H * 0.66;
  const y1 = H * 0.94;
  ctx.moveTo(W * 0.06, y0 + H * 0.04);
  for (let i = 0; i <= 8; i++) {
    const x = W * (0.06 + (i / 8) * 0.82);
    ctx.quadraticCurveTo(x - W * 0.05, y0 - H * 0.05, x, y0 + (i % 2 ? -H * 0.02 : H * 0.02));
  }
  for (let i = 8; i >= 0; i--) {
    const x = W * (0.06 + (i / 8) * 0.82);
    ctx.quadraticCurveTo(x + W * 0.05, y1 + H * 0.04, x, y1 - (i % 2 ? H * 0.02 : 0));
  }
  ctx.closePath();
  paint(ctx, lin(ctx, 0, y0, 0, y1, ['#ffffff', '#eef3f8', '#c4d0dc']), 6, '#55606b');
  shine(ctx, W * 0.3, H * 0.74, W * 0.12, H * 0.035, 0, 0.8);
  void fluff;
}

function drawPirate(ctx, W, H) {
  // tricornio
  ctx.beginPath();
  ctx.moveTo(W * 0.03, H * 0.62);
  ctx.quadraticCurveTo(W * 0.2, H * 0.05, W * 0.5, H * 0.1);
  ctx.quadraticCurveTo(W * 0.8, H * 0.05, W * 0.97, H * 0.62);
  ctx.quadraticCurveTo(W * 0.72, H * 0.98, W * 0.5, H * 0.82);
  ctx.quadraticCurveTo(W * 0.28, H * 0.98, W * 0.03, H * 0.62);
  ctx.closePath();
  paint(ctx, lin(ctx, 0, 0, 0, H, ['#4a4e69', '#22223b', '#0b0b16']), 7, '#05050a');
  // ribete dorado
  ctx.beginPath();
  ctx.moveTo(W * 0.06, H * 0.62);
  ctx.quadraticCurveTo(W * 0.28, H * 0.93, W * 0.5, H * 0.77);
  ctx.quadraticCurveTo(W * 0.72, H * 0.93, W * 0.94, H * 0.62);
  ctx.lineWidth = 9;
  ctx.strokeStyle = '#7a4a00';
  ctx.stroke();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#ffd54a';
  ctx.stroke();
  // calavera simpática
  const cx = W * 0.5;
  const cy = H * 0.42;
  const s = H * 0.17;
  ctx.strokeStyle = '#f5f5f5';
  ctx.lineWidth = s * 0.32;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - s * 1.3, cy + s * 0.2);
  ctx.lineTo(cx + s * 1.3, cy + s * 1.3);
  ctx.moveTo(cx + s * 1.3, cy + s * 0.2);
  ctx.lineTo(cx - s * 1.3, cy + s * 1.3);
  ctx.stroke();
  ellipse(ctx, cx, cy, s, s * 0.9);
  paint(ctx, '#f5f5f5', 0);
  rrect(ctx, cx - s * 0.55, cy + s * 0.5, s * 1.1, s * 0.6, s * 0.2);
  paint(ctx, '#f5f5f5', 0);
  ctx.fillStyle = '#0b0b16';
  ellipse(ctx, cx - s * 0.38, cy, s * 0.26, s * 0.3);
  ctx.fill();
  ellipse(ctx, cx + s * 0.38, cy, s * 0.26, s * 0.3);
  ctx.fill();
  shine(ctx, W * 0.24, H * 0.36, W * 0.07, H * 0.05, -0.7, 0.35);
}

function drawSpace(ctx, W, H) {
  // cúpula de cristal
  const cx = W * 0.5;
  const cy = H * 0.45;
  const r = W * 0.46;
  ctx.save();
  ellipse(ctx, cx, cy, r, r * 0.98);
  ctx.fillStyle = rad(ctx, cx, cy, r, [[0, 'rgba(200,235,255,0.08)'], [0.75, 'rgba(160,215,255,0.22)'], [1, 'rgba(110,180,240,0.55)']]);
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(30,70,120,0.95)';
  ctx.stroke();
  ctx.restore();
  // reflejos
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = W * 0.035;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.8, Math.PI * 1.08, Math.PI * 1.42);
  ctx.stroke();
  ctx.lineWidth = W * 0.02;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.8, Math.PI * 1.5, Math.PI * 1.56);
  ctx.stroke();
  shine(ctx, cx + r * 0.5, cy + r * 0.45, r * 0.12, r * 0.05, -0.8, 0.5);
  ctx.restore();
  // collar metálico
  rrect(ctx, W * 0.12, H * 0.82, W * 0.76, H * 0.15, H * 0.05);
  paint(ctx, lin(ctx, 0, H * 0.82, 0, H * 0.97, ['#ffffff', '#cfd8e3', '#8796a6']), 6, '#1e2730');
  ctx.fillStyle = '#5a6775';
  for (let i = 0; i < 6; i++) {
    ellipse(ctx, W * (0.2 + i * 0.12), H * 0.895, W * 0.018, W * 0.018);
    ctx.fill();
  }
  rrect(ctx, W * 0.42, H * 0.84, W * 0.16, H * 0.1, 4);
  paint(ctx, '#ff5252', 3, '#1e2730');
}

function drawExplorer(ctx, W, H) {
  // ala
  ellipse(ctx, W * 0.5, H * 0.66, W * 0.48, H * 0.14);
  paint(ctx, lin(ctx, 0, H * 0.52, 0, H * 0.8, ['#e9d3a3', '#c8a165', '#8d6a36']), 7, '#3a2810');
  // cúpula
  ctx.beginPath();
  ctx.moveTo(W * 0.18, H * 0.62);
  ctx.bezierCurveTo(W * 0.16, H * 0.12, W * 0.84, H * 0.12, W * 0.82, H * 0.62);
  ctx.quadraticCurveTo(W * 0.5, H * 0.7, W * 0.18, H * 0.62);
  ctx.closePath();
  paint(ctx, lin(ctx, W * 0.2, 0, W * 0.8, 0, ['#f5e4bd', '#d9b97f', '#a88449']), 7, '#3a2810');
  // costuras
  ctx.strokeStyle = 'rgba(90,60,20,0.55)';
  ctx.lineWidth = 3;
  for (const k of [-0.18, 0, 0.18]) {
    ctx.beginPath();
    ctx.moveTo(W * 0.5, H * 0.18);
    ctx.quadraticCurveTo(W * (0.5 + k * 1.3), H * 0.35, W * (0.5 + k * 1.6), H * 0.6);
    ctx.stroke();
  }
  ellipse(ctx, W * 0.5, H * 0.18, W * 0.035, W * 0.025);
  paint(ctx, '#a88449', 3, '#3a2810');
  // banda
  ctx.beginPath();
  ctx.moveTo(W * 0.19, H * 0.52);
  ctx.quadraticCurveTo(W * 0.5, H * 0.6, W * 0.81, H * 0.52);
  ctx.lineTo(W * 0.82, H * 0.62);
  ctx.quadraticCurveTo(W * 0.5, H * 0.7, W * 0.18, H * 0.62);
  ctx.closePath();
  paint(ctx, lin(ctx, 0, H * 0.5, 0, H * 0.66, ['#8d6e4c', '#5d4037']), 5, '#3a2810');
  // barboquejo
  ctx.beginPath();
  ctx.moveTo(W * 0.24, H * 0.7);
  ctx.quadraticCurveTo(W * 0.5, H * 1.02, W * 0.76, H * 0.7);
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#3a2810';
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#8d6e4c';
  ctx.stroke();
  shine(ctx, W * 0.34, H * 0.3, W * 0.07, H * 0.06, -0.6, 0.55);
}

function drawBunny(ctx, W, H) {
  // diadema
  ctx.beginPath();
  ctx.arc(W * 0.5, H * 1.25, W * 0.46, Math.PI * 1.15, Math.PI * 1.85);
  ctx.lineWidth = 16;
  ctx.strokeStyle = '#4a5560';
  ctx.stroke();
  ctx.lineWidth = 10;
  ctx.strokeStyle = lin(ctx, 0, H * 0.6, 0, H, ['#ffffff', '#c9d6e3']);
  ctx.stroke();
  // orejas
  const ear = (cx, rot) => {
    ctx.save();
    ctx.translate(cx, H * 0.86);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(-W * 0.07, 0);
    ctx.bezierCurveTo(-W * 0.2, -H * 0.4, -W * 0.14, -H * 0.82, 0, -H * 0.84);
    ctx.bezierCurveTo(W * 0.14, -H * 0.82, W * 0.2, -H * 0.4, W * 0.07, 0);
    ctx.closePath();
    paint(ctx, lin(ctx, -W * 0.15, 0, W * 0.15, 0, ['#ffffff', '#f3f6fa', '#c9d3dd']), 7, '#4a5560');
    ctx.beginPath();
    ctx.moveTo(-W * 0.035, -H * 0.1);
    ctx.bezierCurveTo(-W * 0.11, -H * 0.4, -W * 0.08, -H * 0.7, 0, -H * 0.72);
    ctx.bezierCurveTo(W * 0.08, -H * 0.7, W * 0.11, -H * 0.4, W * 0.035, -H * 0.1);
    ctx.closePath();
    paint(ctx, lin(ctx, 0, -H * 0.7, 0, 0, ['#ffc1d6', '#ff8fb1']), 0);
    shine(ctx, -W * 0.06, -H * 0.55, W * 0.02, H * 0.09, 0.1, 0.6);
    ctx.restore();
  };
  ear(W * 0.3, -0.28);
  ear(W * 0.7, 0.28);
}

function drawDetective(ctx, W, H) {
  // viseras delante/detrás
  ellipse(ctx, W * 0.5, H * 0.78, W * 0.48, H * 0.14);
  paint(ctx, lin(ctx, 0, H * 0.64, 0, H * 0.92, ['#a1866a', '#6d5236']), 7, '#2e1e10');
  // copa
  ctx.beginPath();
  ctx.moveTo(W * 0.14, H * 0.76);
  ctx.bezierCurveTo(W * 0.12, H * 0.2, W * 0.88, H * 0.2, W * 0.86, H * 0.76);
  ctx.quadraticCurveTo(W * 0.5, H * 0.86, W * 0.14, H * 0.76);
  ctx.closePath();
  paint(ctx, lin(ctx, 0, H * 0.25, 0, H * 0.8, ['#b0906c', '#8d6e4c', '#5d4630']), 7, '#2e1e10');
  // pata de gallo (cuadros)
  ctx.save();
  ctx.clip();
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = '#3b2a18';
  const s = W * 0.045;
  for (let y = 0; y < H; y += s) for (let x = (y / s) % 2 ? 0 : s; x < W; x += s * 2) ctx.fillRect(x, y, s, s);
  ctx.restore();
  // lazo arriba
  ctx.beginPath();
  ctx.ellipse(W * 0.43, H * 0.22, W * 0.07, H * 0.06, 0.3, 0, TAU);
  ctx.ellipse(W * 0.57, H * 0.22, W * 0.07, H * 0.06, -0.3, 0, TAU);
  paint(ctx, '#6d5236', 4, '#2e1e10');
  ellipse(ctx, W * 0.5, H * 0.23, W * 0.03, W * 0.03);
  paint(ctx, '#8d6e4c', 3, '#2e1e10');
  shine(ctx, W * 0.32, H * 0.42, W * 0.08, H * 0.06, -0.5, 0.35);
}

function drawViking(ctx, W, H) {
  // cuernos
  const horn = (dir) => {
    ctx.beginPath();
    const bx = W * (0.5 + dir * 0.3);
    ctx.moveTo(bx, H * 0.7);
    ctx.bezierCurveTo(W * (0.5 + dir * 0.5), H * 0.62, W * (0.5 + dir * 0.5), H * 0.25, W * (0.5 + dir * 0.4), H * 0.05);
    ctx.bezierCurveTo(W * (0.5 + dir * 0.37), H * 0.3, W * (0.5 + dir * 0.33), H * 0.42, W * (0.5 + dir * 0.2), H * 0.48);
    ctx.closePath();
    paint(ctx, lin(ctx, bx, H * 0.7, W * (0.5 + dir * 0.4), H * 0.05, ['#d7c49e', '#f7ecd2', '#fffaf0']), 6, '#3b2a18');
  };
  horn(-1);
  horn(1);
  // cúpula
  ctx.beginPath();
  ctx.moveTo(W * 0.16, H * 0.86);
  ctx.bezierCurveTo(W * 0.14, H * 0.22, W * 0.86, H * 0.22, W * 0.84, H * 0.86);
  ctx.quadraticCurveTo(W * 0.5, H * 0.95, W * 0.16, H * 0.86);
  ctx.closePath();
  paint(ctx, lin(ctx, W * 0.15, 0, W * 0.85, 0, ['#e6edf3', '#a5b1bd', '#6b7886', '#47525e']), 7, '#1e2730');
  // bandas
  ctx.beginPath();
  ctx.moveTo(W * 0.16, H * 0.72);
  ctx.quadraticCurveTo(W * 0.5, H * 0.8, W * 0.84, H * 0.72);
  ctx.lineTo(W * 0.84, H * 0.86);
  ctx.quadraticCurveTo(W * 0.5, H * 0.95, W * 0.16, H * 0.86);
  ctx.closePath();
  paint(ctx, lin(ctx, 0, H * 0.72, 0, H * 0.92, ['#c9a227', '#8a6a10']), 5, '#1e2730');
  rrect(ctx, W * 0.45, H * 0.28, W * 0.1, H * 0.46, 6);
  paint(ctx, lin(ctx, 0, H * 0.3, 0, H * 0.74, ['#c9a227', '#8a6a10']), 4, '#1e2730');
  ctx.fillStyle = '#fff3c4';
  for (let i = 0; i < 6; i++) {
    ellipse(ctx, W * (0.22 + i * 0.112), H * (0.8 + Math.sin((i / 5) * Math.PI) * 0.03), W * 0.016, W * 0.016);
    ctx.fill();
  }
  shine(ctx, W * 0.3, H * 0.42, W * 0.06, H * 0.08, -0.6, 0.6);
}

// ---------------------------------------------------------------------------
// ACCESORIOS
// ---------------------------------------------------------------------------
function drawSunglasses(ctx, W, H) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#111';
  ctx.lineWidth = H * 0.1;
  ctx.beginPath();
  ctx.moveTo(W * 0.05, H * 0.32);
  ctx.lineTo(W * 0.01, H * 0.55);
  ctx.moveTo(W * 0.95, H * 0.32);
  ctx.lineTo(W * 0.99, H * 0.55);
  ctx.stroke();
  for (const sx of [-1, 1]) {
    const cx = W * (0.5 + sx * 0.24);
    ctx.beginPath();
    ctx.moveTo(cx - W * 0.2, H * 0.25);
    ctx.lineTo(cx + W * 0.2, H * 0.25);
    ctx.quadraticCurveTo(cx + W * 0.21, H * 0.92, cx, H * 0.9);
    ctx.quadraticCurveTo(cx - W * 0.21, H * 0.92, cx - W * 0.2, H * 0.25);
    ctx.closePath();
    paint(ctx, lin(ctx, 0, H * 0.25, 0, H * 0.9, ['#4a4e69', '#14141f', '#000000']), H * 0.09, '#05050a');
    shine(ctx, cx - W * 0.08, H * 0.45, W * 0.06, H * 0.08, -0.5, 0.55);
    shine(ctx, cx + W * 0.09, H * 0.72, W * 0.025, H * 0.05, -0.5, 0.3);
  }
  rrect(ctx, W * 0.04, H * 0.14, W * 0.92, H * 0.16, H * 0.06);
  paint(ctx, lin(ctx, 0, H * 0.14, 0, H * 0.3, ['#3a3a4a', '#0b0b16']), H * 0.05, '#05050a');
}

function drawFutureGlasses(ctx, W, H) {
  ctx.save();
  ctx.shadowColor = '#00e5ff';
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.moveTo(W * 0.04, H * 0.3);
  ctx.quadraticCurveTo(W * 0.5, H * 0.08, W * 0.96, H * 0.3);
  ctx.lineTo(W * 0.92, H * 0.66);
  ctx.quadraticCurveTo(W * 0.72, H * 0.9, W * 0.56, H * 0.7);
  ctx.lineTo(W * 0.44, H * 0.7);
  ctx.quadraticCurveTo(W * 0.28, H * 0.9, W * 0.08, H * 0.66);
  ctx.closePath();
  paint(ctx, lin(ctx, 0, 0, W, 0, ['#0a2a3a', '#0d4a66', '#0a2a3a']), H * 0.07, '#00e5ff');
  ctx.restore();
  ctx.strokeStyle = '#08131c';
  ctx.lineWidth = H * 0.04;
  ctx.stroke();
  // líneas de circuito de neón
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(0,229,255,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (const [x0, y0, x1] of [[0.12, 0.42, 0.34], [0.6, 0.42, 0.86], [0.2, 0.56, 0.3], [0.68, 0.56, 0.8]]) {
    ctx.moveTo(W * x0, H * y0);
    ctx.lineTo(W * x1, H * y0);
    ctx.lineTo(W * (x1 + 0.03), H * (y0 + 0.1));
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath();
  ctx.moveTo(W * 0.1, H * 0.3);
  ctx.quadraticCurveTo(W * 0.5, H * 0.14, W * 0.9, H * 0.3);
  ctx.lineTo(W * 0.88, H * 0.36);
  ctx.quadraticCurveTo(W * 0.5, H * 0.22, W * 0.12, H * 0.36);
  ctx.fill();
  ctx.restore();
}

function drawMonocle(ctx, W, H) {
  const cx = W * 0.38;
  const cy = H * 0.36;
  const r = W * 0.3;
  // cadena
  ctx.strokeStyle = '#7a4a00';
  ctx.lineWidth = 5;
  ctx.setLineDash([7, 4]);
  ctx.beginPath();
  ctx.moveTo(cx + r * 0.85, cy + r * 0.6);
  ctx.bezierCurveTo(W * 0.9, H * 0.6, W * 0.75, H * 0.8, W * 0.92, H * 0.95);
  ctx.stroke();
  ctx.strokeStyle = '#ffd54a';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.setLineDash([]);
  // cristal
  ellipse(ctx, cx, cy, r, r);
  ctx.fillStyle = rad(ctx, cx, cy, r, [[0, 'rgba(220,245,255,0.25)'], [1, 'rgba(140,200,240,0.55)']]);
  ctx.fill();
  shine(ctx, cx - r * 0.35, cy - r * 0.35, r * 0.3, r * 0.15, -0.7, 0.8);
  // aro dorado
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.lineWidth = r * 0.3;
  ctx.strokeStyle = '#5a3300';
  ctx.stroke();
  ctx.lineWidth = r * 0.2;
  ctx.strokeStyle = lin(ctx, cx - r, cy - r, cx + r, cy + r, ['#fff3a0', '#ffc93c', '#c47f00']);
  ctx.stroke();
}

function drawBackpack(ctx, W, H) {
  // asa
  ctx.beginPath();
  ctx.arc(W * 0.5, H * 0.18, W * 0.12, Math.PI, 0);
  ctx.lineWidth = 12;
  ctx.strokeStyle = '#3b1a12';
  ctx.stroke();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#a5281e';
  ctx.stroke();
  // cuerpo
  rrect(ctx, W * 0.14, H * 0.14, W * 0.72, H * 0.82, W * 0.16);
  paint(ctx, lin(ctx, W * 0.14, 0, W * 0.86, 0, ['#ff7a6b', '#e53935', '#9a1a12']), 7, '#3b1a12');
  // bolsillo
  rrect(ctx, W * 0.24, H * 0.56, W * 0.52, H * 0.34, W * 0.08);
  paint(ctx, lin(ctx, 0, H * 0.56, 0, H * 0.9, ['#ff8a7e', '#c62828']), 5, '#3b1a12');
  ctx.beginPath();
  ctx.moveTo(W * 0.24, H * 0.66);
  ctx.quadraticCurveTo(W * 0.5, H * 0.74, W * 0.76, H * 0.66);
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#3b1a12';
  ctx.stroke();
  // correas y hebillas
  for (const x of [0.33, 0.67]) {
    rrect(ctx, W * (x - 0.04), H * 0.18, W * 0.08, H * 0.44, 6);
    paint(ctx, '#7f1d16', 4, '#3b1a12');
    rrect(ctx, W * (x - 0.055), H * 0.44, W * 0.11, H * 0.08, 4);
    paint(ctx, lin(ctx, 0, H * 0.44, 0, H * 0.52, ['#fff3a0', '#c9a227']), 3, '#3b1a12');
  }
  shine(ctx, W * 0.26, H * 0.3, W * 0.05, H * 0.1, -0.2, 0.45);
}

function drawWings(ctx, W, H) {
  const wing = (dir) => {
    const cx = W * 0.5;
    const X = (f) => cx + dir * W * f;
    const layer = (k, stops, lw) => {
      // borde superior curvo hasta la punta y borde inferior festoneado (plumas)
      ctx.beginPath();
      ctx.moveTo(X(0.04), H * 0.72);
      ctx.bezierCurveTo(X(0.06), H * (0.72 - 0.6 * k), X(0.3 * k), H * (0.62 - 0.62 * k), X(0.47 * k), H * (0.66 - 0.6 * k));
      const pts = [[0.44, 0.36], [0.36, 0.52], [0.26, 0.66], [0.14, 0.8], [0.04, 0.72]];
      let px = 0.47 * k;
      let py = 0.66 - 0.6 * k;
      for (const [fx, fy] of pts) {
        const tx = fx === 0.04 ? 0.04 : fx * k + 0.04 * (1 - k);
        const ty = fy === 0.72 ? 0.72 : 0.72 - (0.72 - fy) * k;
        ctx.quadraticCurveTo(X((px + tx) / 2 + 0.05), H * ((py + ty) / 2 + 0.07), X(tx), H * ty);
        px = tx;
        py = ty;
      }
      ctx.closePath();
      paint(ctx, lin(ctx, X(0.45 * k), H * 0.1, X(0.05), H * 0.75, stops), lw, '#4b4f8f');
    };
    layer(1, ['#ffffff', '#e3eeff', '#a9c4ff'], 6);
    layer(0.72, ['#fff7fd', '#ffd6f2', '#d6b0ff'], 4);
    layer(0.45, ['#ffffff', '#e6f7ff', '#b3e0ff'], 3);
    shine(ctx, X(0.2), H * 0.3, W * 0.05, H * 0.1, dir * 0.6, 0.6);
  };
  wing(-1);
  wing(1);
  // destellos
  ctx.fillStyle = '#fff59d';
  for (const [x, y, s] of [[0.1, 0.12, 0.03], [0.9, 0.12, 0.03], [0.5, 0.18, 0.025], [0.24, 0.9, 0.02], [0.76, 0.9, 0.02]]) {
    star(ctx, W * x, H * y, W * s, W * s * 0.35, 4);
    ctx.fill();
  }
}

function drawCape(ctx, W, H) {
  ctx.beginPath();
  ctx.moveTo(W * 0.3, H * 0.1);
  ctx.quadraticCurveTo(W * 0.5, H * 0.18, W * 0.7, H * 0.1);
  ctx.bezierCurveTo(W * 0.85, H * 0.4, W * 0.98, H * 0.75, W * 0.95, H * 0.95);
  ctx.quadraticCurveTo(W * 0.82, H * 0.88, W * 0.7, H * 0.96);
  ctx.quadraticCurveTo(W * 0.6, H * 0.88, W * 0.5, H * 0.97);
  ctx.quadraticCurveTo(W * 0.4, H * 0.88, W * 0.3, H * 0.96);
  ctx.quadraticCurveTo(W * 0.18, H * 0.88, W * 0.05, H * 0.95);
  ctx.bezierCurveTo(W * 0.02, H * 0.75, W * 0.15, H * 0.4, W * 0.3, H * 0.1);
  ctx.closePath();
  paint(ctx, lin(ctx, 0, 0, W, 0, ['#8e0000', '#e53935', '#ff6b6b', '#c62828', '#7f0000']), 7, '#3a0000');
  // pliegues
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(60,0,0,0.35)';
  ctx.lineWidth = 6;
  for (const x of [0.3, 0.5, 0.7]) {
    ctx.beginPath();
    ctx.moveTo(W * (x + (x - 0.5) * 0.2), H * 0.3);
    ctx.quadraticCurveTo(W * x, H * 0.6, W * (x + (x - 0.5) * 0.4), H * 0.95);
    ctx.stroke();
  }
  ctx.restore();
  // cuello y broche
  ctx.beginPath();
  ctx.moveTo(W * 0.22, H * 0.06);
  ctx.quadraticCurveTo(W * 0.5, H * 0.24, W * 0.78, H * 0.06);
  ctx.quadraticCurveTo(W * 0.5, H * 0.14, W * 0.22, H * 0.06);
  ctx.closePath();
  paint(ctx, '#b71c1c', 5, '#3a0000');
  ellipse(ctx, W * 0.5, H * 0.15, W * 0.06, W * 0.06);
  paint(ctx, rad(ctx, W * 0.5, H * 0.15, W * 0.06, ['#fff3a0', '#ffc93c', '#b56a00'], 0, W * 0.48, H * 0.13), 4, '#5a3300');
  shine(ctx, W * 0.6, H * 0.4, W * 0.04, H * 0.16, -0.2, 0.25);
}

function drawScarf(ctx, W, H) {
  const stripes = (x0, y0, x1, y1) => {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    for (let i = -10; i < 20; i++) {
      ctx.beginPath();
      const s = W * 0.09;
      ctx.moveTo(x0 + i * s * 2, y0);
      ctx.lineTo(x0 + i * s * 2 + s, y0);
      ctx.lineTo(x0 + i * s * 2 + s + (y1 - y0) * 0.3, y1);
      ctx.lineTo(x0 + i * s * 2 + (y1 - y0) * 0.3, y1);
      ctx.fill();
    }
    ctx.restore();
  };
  // cola colgante
  ctx.beginPath();
  ctx.moveTo(W * 0.5, H * 0.4);
  ctx.lineTo(W * 0.72, H * 0.42);
  ctx.lineTo(W * 0.68, H * 0.95);
  ctx.lineTo(W * 0.46, H * 0.93);
  ctx.closePath();
  paint(ctx, lin(ctx, 0, 0, W, 0, ['#e53935', '#b71c1c']), 6, '#3a0a0a');
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(W * 0.5, H * 0.4);
  ctx.lineTo(W * 0.72, H * 0.42);
  ctx.lineTo(W * 0.68, H * 0.95);
  ctx.lineTo(W * 0.46, H * 0.93);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (let y = 0.5; y < 0.95; y += 0.12) ctx.fillRect(0, H * y, W, H * 0.05);
  ctx.restore();
  // flecos
  ctx.strokeStyle = '#b71c1c';
  ctx.lineWidth = 4;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(W * (0.47 + i * 0.05), H * 0.93);
    ctx.lineTo(W * (0.47 + i * 0.05), H * 0.99);
    ctx.stroke();
  }
  // vuelta al cuello
  ctx.beginPath();
  ctx.moveTo(W * 0.04, H * 0.18);
  ctx.quadraticCurveTo(W * 0.5, H * 0.42, W * 0.96, H * 0.18);
  ctx.lineTo(W * 0.94, H * 0.44);
  ctx.quadraticCurveTo(W * 0.5, H * 0.66, W * 0.06, H * 0.44);
  ctx.closePath();
  paint(ctx, lin(ctx, 0, H * 0.2, 0, H * 0.6, ['#ff6b6b', '#e53935', '#a01010']), 7, '#3a0a0a');
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(W * 0.04, H * 0.18);
  ctx.quadraticCurveTo(W * 0.5, H * 0.42, W * 0.96, H * 0.18);
  ctx.lineTo(W * 0.94, H * 0.44);
  ctx.quadraticCurveTo(W * 0.5, H * 0.66, W * 0.06, H * 0.44);
  ctx.closePath();
  stripes(0, H * 0.1, W, H * 0.7);
  ctx.restore();
  shine(ctx, W * 0.25, H * 0.32, W * 0.1, H * 0.03, 0.3, 0.45);
}

function drawNecklace(ctx, W, H) {
  // cadena en U (cuelga del cuello) y medalla
  const chain = () => {
    ctx.beginPath();
    ctx.moveTo(W * 0.1, H * 0.04);
    ctx.bezierCurveTo(W * 0.08, H * 0.42, W * 0.32, H * 0.56, W * 0.5, H * 0.56);
    ctx.bezierCurveTo(W * 0.68, H * 0.56, W * 0.92, H * 0.42, W * 0.9, H * 0.04);
  };
  ctx.save();
  ctx.lineCap = 'round';
  ctx.setLineDash([10, 6]);
  chain();
  ctx.lineWidth = 11;
  ctx.strokeStyle = '#7a4a00';
  ctx.stroke();
  chain();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#ffd54a';
  ctx.stroke();
  ctx.restore();
  // medalla
  const cx = W * 0.5;
  const cy = H * 0.74;
  const r = W * 0.24;
  rrect(ctx, cx - W * 0.06, H * 0.52, W * 0.12, H * 0.1, 4);
  paint(ctx, '#e0a400', 4, '#5a3300');
  ellipse(ctx, cx, cy, r, r);
  paint(ctx, rad(ctx, cx, cy, r, ['#fff6b0', '#ffc93c', '#b56a00'], 0, cx - r * 0.3, cy - r * 0.3), 7, '#5a3300');
  ellipse(ctx, cx, cy, r * 0.72, r * 0.72);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(122,74,0,0.7)';
  ctx.stroke();
  star(ctx, cx, cy, r * 0.5, r * 0.22);
  paint(ctx, lin(ctx, 0, cy - r * 0.5, 0, cy + r * 0.5, ['#fff3a0', '#f4a90c']), 4, '#7a4a00');
  shine(ctx, cx - r * 0.4, cy - r * 0.45, r * 0.25, r * 0.12, -0.6, 0.75);
}

function drawHeadphones(ctx, W, H) {
  // diadema
  ctx.beginPath();
  ctx.arc(W * 0.5, H * 0.58, W * 0.4, Math.PI * 1.02, Math.PI * 1.98);
  ctx.lineCap = 'round';
  ctx.lineWidth = W * 0.12;
  ctx.strokeStyle = '#1f2a44';
  ctx.stroke();
  ctx.lineWidth = W * 0.08;
  ctx.strokeStyle = lin(ctx, 0, H * 0.1, 0, H * 0.4, ['#ff8fb1', '#ff5a8a', '#c2185b']);
  ctx.stroke();
  // almohadillas
  for (const sx of [-1, 1]) {
    const cx = W * (0.5 + sx * 0.39);
    rrect(ctx, cx - W * 0.11, H * 0.5, W * 0.22, H * 0.42, W * 0.1);
    paint(ctx, lin(ctx, cx - W * 0.11, 0, cx + W * 0.11, 0, ['#ff8fb1', '#e91e63', '#880e4f']), 7, '#1f2a44');
    rrect(ctx, cx - W * 0.06 + sx * W * 0.035, H * 0.56, W * 0.12, H * 0.3, W * 0.06);
    paint(ctx, lin(ctx, 0, H * 0.56, 0, H * 0.86, ['#ffffff', '#f8bbd0']), 4, '#1f2a44');
    shine(ctx, cx - W * 0.04, H * 0.58, W * 0.02, H * 0.06, 0, 0.6);
  }
}

function drawJetpack(ctx, W, H) {
  // tanques gemelos (las llamas son un efecto animado en partida, ver CosmeticRenderer)
  for (const sx of [-1, 1]) {
    const cx = W * (0.5 + sx * 0.22);
    rrect(ctx, cx - W * 0.17, H * 0.18, W * 0.34, H * 0.62, W * 0.16);
    paint(ctx, lin(ctx, cx - W * 0.17, 0, cx + W * 0.17, 0, ['#ffffff', '#cfd8e3', '#8796a6', '#5a6775']), 7, '#1e2730');
    rrect(ctx, cx - W * 0.17, H * 0.4, W * 0.34, H * 0.14, 4);
    paint(ctx, lin(ctx, 0, H * 0.4, 0, H * 0.54, ['#ff6b6b', '#c62828']), 4, '#1e2730');
    // tobera
    ctx.beginPath();
    ctx.moveTo(cx - W * 0.1, H * 0.8);
    ctx.lineTo(cx + W * 0.1, H * 0.8);
    ctx.lineTo(cx + W * 0.13, H * 0.92);
    ctx.lineTo(cx - W * 0.13, H * 0.92);
    ctx.closePath();
    paint(ctx, lin(ctx, 0, H * 0.8, 0, H * 0.92, ['#5a6775', '#2d3640']), 5, '#1e2730');
    shine(ctx, cx - W * 0.08, H * 0.32, W * 0.03, H * 0.08, 0, 0.6);
  }
  // cúpula central
  ellipse(ctx, W * 0.5, H * 0.14, W * 0.13, H * 0.1);
  paint(ctx, lin(ctx, 0, H * 0.04, 0, H * 0.24, ['#e6edf3', '#8796a6']), 5, '#1e2730');
  rrect(ctx, W * 0.42, H * 0.26, W * 0.16, H * 0.4, 8);
  paint(ctx, lin(ctx, 0, H * 0.26, 0, H * 0.66, ['#b0bec5', '#5a6775']), 5, '#1e2730');
  ellipse(ctx, W * 0.5, H * 0.38, W * 0.035, W * 0.035);
  paint(ctx, '#00e5ff', 3, '#1e2730');
}

// ---------------------------------------------------------------------------
// PARTÍCULAS fx_* (estelas e impactos; estilo pegatina con halo)
// ---------------------------------------------------------------------------
function drawFlame(ctx, W, H) {
  glowHalo(ctx, W, H, 'rgba(255,200,80,0.9)', 12, () => {
    flamePath(ctx, W * 0.5, H * 0.94, W * 0.82, H * 0.88, W * 0.06);
    paint(ctx, lin(ctx, 0, H * 0.1, 0, H * 0.95, ['#fff59d', '#ffb300', '#ff6d00', '#d84315']), 4, '#8a2a00');
  });
  flamePath(ctx, W * 0.5, H * 0.92, W * 0.5, H * 0.58, W * 0.04);
  paint(ctx, lin(ctx, 0, H * 0.35, 0, H * 0.92, ['#ffffff', '#fff176', '#ffb300']), 0);
}
function drawSnowflake(ctx, W, H) {
  const cx = W / 2;
  const cy = H / 2;
  const R = W * 0.44;
  const arms = () => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU - Math.PI / 2;
      const ex = cx + Math.cos(a) * R;
      const ey = cy + Math.sin(a) * R;
      ctx.moveTo(cx, cy);
      ctx.lineTo(ex, ey);
      for (const t of [0.45, 0.7]) {
        const px = cx + Math.cos(a) * R * t;
        const py = cy + Math.sin(a) * R * t;
        for (const s of [-1, 1]) {
          ctx.moveTo(px, py);
          ctx.lineTo(px + Math.cos(a + s * 0.8) * R * 0.25, py + Math.sin(a + s * 0.8) * R * 0.25);
        }
      }
    }
  };
  ctx.lineCap = 'round';
  arms();
  ctx.lineWidth = W * 0.13;
  ctx.strokeStyle = '#1e6fa8';
  ctx.stroke();
  arms();
  ctx.lineWidth = W * 0.08;
  ctx.strokeStyle = lin(ctx, 0, 0, W, H, ['#ffffff', '#b3e5fc', '#4fc3f7']);
  ctx.stroke();
  ellipse(ctx, cx, cy, W * 0.08, W * 0.08);
  paint(ctx, '#ffffff', 3, '#1e6fa8');
}
function drawStar2(ctx, W, H) {
  glowHalo(ctx, W, H, 'rgba(255,240,150,0.9)', 10, () => {
    star(ctx, W / 2, H * 0.53, W * 0.46, W * 0.22);
    paint(ctx, lin(ctx, 0, 0, 0, H, ['#fff9c4', '#ffd54f', '#ffa000']), W * 0.05, '#8a5a00');
  });
  shine(ctx, W * 0.4, H * 0.4, W * 0.08, H * 0.05, -0.6, 0.85);
}
function drawHeart(ctx, W, H) {
  heart(ctx, W / 2, H * 0.5, W * 0.4);
  paint(ctx, rad(ctx, W * 0.4, H * 0.35, W * 0.6, ['#ff8fb1', '#ec407a', '#ad1457'], 0), W * 0.05, '#5a0a2a');
  shine(ctx, W * 0.33, H * 0.32, W * 0.09, H * 0.06, -0.6, 0.8);
}
function drawConfetti(ctx, W, H) {
  const cols = ['#ff5252', '#ffd54f', '#69f0ae', '#40c4ff', '#b388ff', '#ff80ab'];
  const r = (i) => ((Math.sin(i * 91.7) + 1) / 2);
  for (let i = 0; i < 14; i++) {
    ctx.save();
    ctx.translate(W * (0.12 + r(i) * 0.76), H * (0.12 + r(i + 7) * 0.76));
    ctx.rotate(r(i + 3) * 6);
    ctx.fillStyle = cols[i % cols.length];
    if (i % 3 === 0) {
      star(ctx, 0, 0, W * 0.07, W * 0.03);
      ctx.fill();
    } else ctx.fillRect(-W * 0.05, -W * 0.025, W * 0.1, W * 0.05);
    ctx.restore();
  }
}
function drawBubble(ctx, W, H) {
  ellipse(ctx, W / 2, H / 2, W * 0.45, H * 0.45);
  ctx.fillStyle = rad(ctx, W / 2, H / 2, W * 0.45, [[0, 'rgba(255,255,255,0.05)'], [0.7, 'rgba(180,230,255,0.25)'], [0.9, 'rgba(255,180,240,0.55)'], [1, 'rgba(150,220,255,0.85)']]);
  ctx.fill();
  ctx.lineWidth = W * 0.03;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.stroke();
  shine(ctx, W * 0.34, H * 0.32, W * 0.12, H * 0.07, -0.7, 0.9);
  shine(ctx, W * 0.66, H * 0.7, W * 0.04, H * 0.025, -0.7, 0.6);
}
function drawMeteor(ctx, W, H) {
  // cola de fuego
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(W * 0.95, H * 0.05);
  ctx.quadraticCurveTo(W * 0.75, H * 0.45, W * 0.52, H * 0.72);
  ctx.lineTo(W * 0.28, H * 0.48);
  ctx.quadraticCurveTo(W * 0.55, H * 0.25, W * 0.95, H * 0.05);
  ctx.closePath();
  ctx.fillStyle = lin(ctx, W * 0.95, 0, W * 0.4, H * 0.6, [[0, 'rgba(255,245,157,0)'], [0.5, 'rgba(255,179,0,0.85)'], [1, 'rgba(255,109,0,1)']]);
  ctx.shadowColor = '#ffb300';
  ctx.shadowBlur = 10;
  ctx.fill();
  ctx.restore();
  ellipse(ctx, W * 0.38, H * 0.62, W * 0.26, W * 0.24);
  paint(ctx, rad(ctx, W * 0.32, H * 0.55, W * 0.3, ['#c98a5a', '#8d5a33', '#4e2f17']), W * 0.04, '#2a1608');
  ctx.fillStyle = 'rgba(40,20,8,0.55)';
  for (const [x, y, s] of [[0.3, 0.55, 0.06], [0.46, 0.68, 0.05], [0.33, 0.74, 0.035]]) {
    ellipse(ctx, W * x, H * y, W * s, W * s);
    ctx.fill();
  }
  shine(ctx, W * 0.28, H * 0.5, W * 0.06, H * 0.03, -0.6, 0.55);
}
function drawCrystal(ctx, W, H) {
  const shard = (x, w, h, c1, c2) => {
    ctx.beginPath();
    ctx.moveTo(x - w / 2, H * 0.92);
    ctx.lineTo(x - w / 2, H * 0.92 - h * 0.75);
    ctx.lineTo(x, H * 0.92 - h);
    ctx.lineTo(x + w / 2, H * 0.92 - h * 0.75);
    ctx.lineTo(x + w / 2, H * 0.92);
    ctx.closePath();
    paint(ctx, lin(ctx, x - w / 2, 0, x + w / 2, 0, [c1, c2]), W * 0.035, '#0b4f5c');
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.moveTo(x - w / 2, H * 0.92 - h * 0.75);
    ctx.lineTo(x, H * 0.92 - h);
    ctx.lineTo(x, H * 0.92);
    ctx.lineTo(x - w / 2, H * 0.92);
    ctx.closePath();
    ctx.fill();
  };
  shard(W * 0.26, W * 0.24, H * 0.55, '#a7ffeb', '#00897b');
  shard(W * 0.74, W * 0.24, H * 0.6, '#a7ffeb', '#00897b');
  shard(W * 0.5, W * 0.32, H * 0.88, '#e0f7fa', '#00acc1');
}
function drawSmokeMagic(ctx, W, H) {
  const puffs = [[0.5, 0.5, 0.3], [0.28, 0.42, 0.2], [0.72, 0.4, 0.21], [0.33, 0.68, 0.2], [0.68, 0.68, 0.2], [0.5, 0.25, 0.18]];
  ctx.beginPath();
  for (const [x, y, r] of puffs) {
    ctx.moveTo(W * x + W * r, H * y);
    ctx.arc(W * x, H * y, W * r, 0, TAU);
  }
  paint(ctx, rad(ctx, W * 0.42, H * 0.38, W * 0.55, ['#e1bee7', '#ab47bc', '#6a1b9a']), W * 0.04, '#38004a');
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  for (const [x, y, r] of puffs.slice(0, 3)) {
    ellipse(ctx, W * (x - r * 0.3), H * (y - r * 0.35), W * r * 0.35, W * r * 0.2, -0.5);
    ctx.fill();
  }
  ctx.fillStyle = '#fff59d';
  star(ctx, W * 0.62, H * 0.3, W * 0.06, W * 0.02, 4);
  ctx.fill();
}
function drawEnergyRing(ctx, W, H) {
  const cx = W / 2;
  const cy = H / 2;
  ctx.save();
  ctx.shadowColor = '#00e5ff';
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.arc(cx, cy, W * 0.4, 0, TAU);
  ctx.lineWidth = W * 0.08;
  ctx.strokeStyle = 'rgba(128,222,234,0.95)';
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, W * 0.4, 0, TAU);
  ctx.lineWidth = W * 0.03;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.fillStyle = rad(ctx, cx, cy, W * 0.36, [[0, 'rgba(224,247,250,0.5)'], [0.7, 'rgba(0,229,255,0.12)'], [1, 'rgba(0,229,255,0)']]);
  ctx.fillRect(0, 0, W, H);
}
function drawRainbow(ctx, W, H) {
  const cols = ['#ff5252', '#ffab40', '#ffee58', '#69f0ae', '#40c4ff', '#7c4dff'];
  const cx = W / 2;
  const cy = H * 0.95;
  const R = W * 0.46;
  const bw = R * 0.11;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, R - (bw * cols.length) / 2 + bw / 2, Math.PI, 0);
  ctx.lineWidth = bw * cols.length + 10;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.stroke();
  cols.forEach((c, i) => {
    ctx.beginPath();
    ctx.arc(cx, cy, R - i * bw, Math.PI, 0);
    ctx.lineWidth = bw + 1;
    ctx.strokeStyle = c;
    ctx.stroke();
  });
}

// Partículas internas BLANCAS (se tiñen): fx_cos_dot, fx_cos_rect, fx_cos_spark, fx_cos_bolt, fx_cos_glint
function drawDot(ctx, W, H) {
  ctx.fillStyle = rad(ctx, W / 2, H / 2, W / 2, [[0, 'rgba(255,255,255,1)'], [0.45, 'rgba(255,255,255,0.8)'], [1, 'rgba(255,255,255,0)']]);
  ctx.fillRect(0, 0, W, H);
}
function drawRect(ctx, W, H) {
  rrect(ctx, 1, 1, W - 2, H - 2, 3);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(1, H / 2, W - 2, H / 2 - 1);
}
function drawSpark(ctx, W, H) {
  ctx.save();
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 6;
  star(ctx, W / 2, H / 2, W * 0.46, W * 0.1, 4);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();
}
function drawBolt(ctx, W, H) {
  ctx.beginPath();
  ctx.moveTo(W * 0.58, 0);
  ctx.lineTo(W * 0.1, H * 0.56);
  ctx.lineTo(W * 0.48, H * 0.52);
  ctx.lineTo(W * 0.3, H);
  ctx.lineTo(W * 0.9, H * 0.38);
  ctx.lineTo(W * 0.52, H * 0.42);
  ctx.closePath();
  ctx.save();
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 8;
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.stroke();
}
function drawShard(ctx, W, H) {
  ctx.beginPath();
  ctx.moveTo(W * 0.5, 0);
  ctx.lineTo(W * 0.95, H * 0.4);
  ctx.lineTo(W * 0.6, H);
  ctx.lineTo(W * 0.08, H * 0.62);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.moveTo(W * 0.5, 0);
  ctx.lineTo(W * 0.6, H);
  ctx.lineTo(W * 0.95, H * 0.4);
  ctx.closePath();
  ctx.fill();
}

// ---------------------------------------------------------------------------
// Iconos cos_<id> (Tienda/Colección) para aspectos, estelas e impactos
// ---------------------------------------------------------------------------
const ICON_THEMES = {
  // aspectos: [color fondo 1, color fondo 2, motivo]
  skin_fire: ['#ffb300', '#d84315', 'flame'],
  skin_ice: ['#e1f5fe', '#29b6f6', 'snow'],
  skin_electric: ['#fff59d', '#fbc02d', 'bolt'],
  skin_robot: ['#cfd8dc', '#546e7a', 'gear'],
  skin_ghost: ['#f3e5f5', '#9575cd', 'ghost'],
  skin_lava: ['#5d4037', '#212121', 'lava'],
  skin_galaxy: ['#7e57c2', '#1a0b3d', 'stars'],
  skin_gold: ['#fff59d', '#c79100', 'shine'],
  skin_crystal: ['#e0f7fa', '#26c6da', 'gem'],
  skin_ninja: ['#546e7a', '#1c262b', 'mask'],
  skin_stone: ['#d7d7d7', '#5f5f5f', 'rock'],
  trail_fire: ['#ffcc80', '#e65100', 'fx_flame'],
  trail_ice: ['#e1f5fe', '#0288d1', 'fx_snowflake'],
  trail_stars: ['#fff9c4', '#f9a825', 'fx_star2'],
  trail_rainbow: ['#e1f5fe', '#7c4dff', 'fx_rainbow'],
  trail_electric: ['#fffde7', '#fbc02d', 'bolt'],
  trail_hearts: ['#fce4ec', '#d81b60', 'fx_heart'],
  trail_bubbles: ['#e1f5fe', '#4fc3f7', 'fx_bubble'],
  trail_meteors: ['#ffe0b2', '#bf360c', 'fx_meteor'],
  trail_confetti: ['#ede7f6', '#7c4dff', 'fx_confetti'],
  trail_royal: ['#fff8e1', '#7b1fa2', 'crown'],
  impact_colors: ['#fce4ec', '#ec407a', 'splat'],
  impact_starfall: ['#fff9c4', '#f57f17', 'fx_star2'],
  impact_smoke: ['#f3e5f5', '#7b1fa2', 'fx_smoke_magic'],
  impact_lightning: ['#fffde7', '#f9a825', 'bolt'],
  impact_crystals: ['#e0f7fa', '#00838f', 'fx_crystal'],
  impact_confetti: ['#ede7f6', '#5e35b1', 'fx_confetti'],
  impact_energy: ['#e0f7fa', '#006064', 'fx_energy_ring'],
};

const FX_DRAW = {
  fx_flame: [drawFlame, 96, 128],
  fx_snowflake: [drawSnowflake, 96, 96],
  fx_star2: [drawStar2, 96, 96],
  fx_heart: [drawHeart, 96, 84],
  fx_confetti: [drawConfetti, 96, 96],
  fx_bubble: [drawBubble, 96, 96],
  fx_meteor: [drawMeteor, 96, 96],
  fx_crystal: [drawCrystal, 96, 106],
  fx_smoke_magic: [drawSmokeMagic, 96, 96],
  fx_energy_ring: [drawEnergyRing, 128, 128],
  fx_rainbow: [drawRainbow, 128, 94],
};

function drawIconMotif(ctx, S, motif, U) {
  const c = S / 2;
  if (FX_DRAW[motif]) {
    const [fn, w, h] = FX_DRAW[motif];
    const k = (S * 0.62) / Math.max(w, h);
    ctx.save();
    ctx.translate(c - (w * k) / 2, c - (h * k) / 2);
    ctx.scale(k, k);
    fn(ctx, w, h);
    ctx.restore();
    return;
  }
  ctx.save();
  ctx.translate(c, c);
  const s = S * 0.3;
  switch (motif) {
    case 'flame':
      flamePath(ctx, 0, s, s * 1.4, s * 2.1, s * 0.1);
      paint(ctx, lin(ctx, 0, -s, 0, s, ['#fff59d', '#ff9100', '#d84315']), 4, '#6d1b00');
      break;
    case 'snow':
      ctx.translate(-s, -s);
      drawSnowflake(ctx, s * 2, s * 2);
      break;
    case 'bolt':
      ctx.beginPath();
      ctx.moveTo(s * 0.2, -s * 1.1);
      ctx.lineTo(-s * 0.7, s * 0.15);
      ctx.lineTo(-s * 0.05, s * 0.1);
      ctx.lineTo(-s * 0.35, s * 1.1);
      ctx.lineTo(s * 0.75, -s * 0.25);
      ctx.lineTo(s * 0.08, -s * 0.2);
      ctx.closePath();
      paint(ctx, lin(ctx, 0, -s, 0, s, ['#fffde7', '#ffee58', '#f9a825']), 5, '#5d4000');
      break;
    case 'gear': {
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const r = i % 2 ? s * 0.78 : s;
        const a0 = (i / 16) * TAU;
        const a1 = ((i + 1) / 16) * TAU;
        ctx.arc(0, 0, r, a0, a1);
      }
      ctx.closePath();
      paint(ctx, lin(ctx, -s, -s, s, s, ['#eceff1', '#90a4ae', '#455a64']), 5, '#1c262b');
      ellipse(ctx, 0, 0, s * 0.35, s * 0.35);
      paint(ctx, '#00e5ff', 4, '#1c262b');
      break;
    }
    case 'ghost':
      ctx.beginPath();
      ctx.moveTo(-s * 0.8, s * 0.9);
      ctx.lineTo(-s * 0.8, -s * 0.1);
      ctx.arc(0, -s * 0.1, s * 0.8, Math.PI, 0);
      ctx.lineTo(s * 0.8, s * 0.9);
      for (let i = 0; i < 4; i++) ctx.quadraticCurveTo(s * (0.6 - i * 0.4), s * (i % 2 ? 0.6 : 1.2), s * (0.4 - i * 0.4), s * 0.9);
      ctx.closePath();
      paint(ctx, 'rgba(255,255,255,0.92)', 4, '#4527a0');
      U.drawEyes(ctx, 0, -s * 0.15, s * 0.5, { look: 0.5 });
      break;
    case 'lava':
      ellipse(ctx, 0, 0, s, s * 0.9);
      paint(ctx, rad(ctx, -s * 0.3, -s * 0.3, s * 1.2, ['#6d4c41', '#3e2723', '#1b0f0b']), 5, '#000');
      ctx.strokeStyle = '#ff9100';
      ctx.lineWidth = 5;
      ctx.shadowColor = '#ff3d00';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(-s * 0.7, -s * 0.2);
      ctx.lineTo(-s * 0.1, s * 0.05);
      ctx.lineTo(s * 0.2, -s * 0.5);
      ctx.moveTo(-s * 0.1, s * 0.05);
      ctx.lineTo(s * 0.1, s * 0.7);
      ctx.moveTo(s * 0.2, s * 0.25);
      ctx.lineTo(s * 0.75, s * 0.1);
      ctx.stroke();
      break;
    case 'stars':
      for (const [x, y, r] of [[0, 0, 0.55], [-0.6, -0.5, 0.25], [0.6, -0.4, 0.2], [0.5, 0.6, 0.25], [-0.5, 0.55, 0.18]]) {
        star(ctx, x * s, y * s, r * s, r * s * 0.42);
        paint(ctx, lin(ctx, 0, (y - r) * s, 0, (y + r) * s, ['#ffffff', '#ffe57f']), 3, '#311b92');
      }
      break;
    case 'shine':
      ellipse(ctx, 0, 0, s, s);
      paint(ctx, rad(ctx, -s * 0.3, -s * 0.3, s * 1.2, ['#fffde7', '#ffd54f', '#b8860b']), 5, '#5a3300');
      star(ctx, s * 0.45, -s * 0.45, s * 0.4, s * 0.08, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      break;
    case 'gem':
      ctx.beginPath();
      ctx.moveTo(-s, -s * 0.3);
      ctx.lineTo(-s * 0.5, -s * 0.8);
      ctx.lineTo(s * 0.5, -s * 0.8);
      ctx.lineTo(s, -s * 0.3);
      ctx.lineTo(0, s);
      ctx.closePath();
      paint(ctx, lin(ctx, -s, -s, s, s, ['#ffffff', '#80deea', '#00838f']), 5, '#004d56');
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-s, -s * 0.3);
      ctx.lineTo(s, -s * 0.3);
      ctx.moveTo(-s * 0.4, -s * 0.3);
      ctx.lineTo(0, s);
      ctx.lineTo(s * 0.4, -s * 0.3);
      ctx.stroke();
      break;
    case 'mask':
      ellipse(ctx, 0, 0, s, s);
      paint(ctx, rad(ctx, -s * 0.3, -s * 0.3, s * 1.2, ['#607d8b', '#263238']), 5, '#0b1013');
      rrect(ctx, -s * 1.05, -s * 0.38, s * 2.1, s * 0.5, s * 0.2);
      paint(ctx, '#d32f2f', 4, '#3a0000');
      U.drawEyes(ctx, s * 0.05, -s * 0.13, s * 0.42, { look: 0.6, mood: 'angry' });
      break;
    case 'rock': {
      // INTEGRACIÓN 2.0: icono de skin_stone (roca con grietas y musgo)
      ctx.beginPath();
      const pts = [[-1, -0.2], [-0.6, -0.85], [0.2, -0.95], [0.9, -0.45], [1, 0.35], [0.45, 0.95], [-0.5, 0.9], [-0.95, 0.45]];
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * s, y * s) : ctx.moveTo(x * s, y * s)));
      ctx.closePath();
      paint(ctx, rad(ctx, -s * 0.3, -s * 0.4, s * 1.4, ['#f2f2f2', '#9e9e9e', '#4e4e4e']), 5, '#1f1f1f');
      ctx.strokeStyle = '#2b2b2b';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-s * 0.2, -s * 0.8);
      ctx.lineTo(0, -s * 0.2);
      ctx.lineTo(-s * 0.35, s * 0.3);
      ctx.moveTo(0, -s * 0.2);
      ctx.lineTo(s * 0.5, s * 0.1);
      ctx.stroke();
      for (const [x, y, r] of [[-0.55, 0.55, 0.22], [0.5, 0.6, 0.16], [0.65, -0.35, 0.12]]) {
        ellipse(ctx, x * s, y * s, r * s, r * s * 0.7);
        paint(ctx, '#7cb342', 2, '#33691e');
      }
      shine(ctx, -s * 0.35, -s * 0.5, s * 0.3, s * 0.1, -0.5, 0.5);
      break;
    }
    case 'crown':
      // INTEGRACIÓN 2.0: icono de trail_royal (corona + destellos)
      ctx.beginPath();
      ctx.moveTo(-s, s * 0.55);
      ctx.lineTo(-s, -s * 0.45);
      ctx.lineTo(-s * 0.5, s * 0.05);
      ctx.lineTo(0, -s * 0.75);
      ctx.lineTo(s * 0.5, s * 0.05);
      ctx.lineTo(s, -s * 0.45);
      ctx.lineTo(s, s * 0.55);
      ctx.closePath();
      paint(ctx, lin(ctx, 0, -s, 0, s, ['#fff8c4', '#ffc107', '#c77800']), 5, '#5a3300');
      for (const [x, col] of [[-0.5, '#e040fb'], [0, '#ff1744'], [0.5, '#2979ff']]) {
        ellipse(ctx, x * s, s * 0.25, s * 0.13, s * 0.13);
        paint(ctx, col, 3, '#3a1a00');
      }
      for (const [x, y, r] of [[-1.05, -0.9, 0.22], [1.0, -0.95, 0.18], [0.0, 1.0, 0.2]]) {
        star(ctx, x * s, y * s, r * s, r * s * 0.3, 4);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      }
      break;
    case 'splat':
      for (const [x, y, r, col] of [[0, 0, 0.6, '#ff5252'], [-0.6, -0.4, 0.3, '#ffd54f'], [0.6, -0.5, 0.28, '#40c4ff'], [0.55, 0.55, 0.3, '#69f0ae'], [-0.5, 0.6, 0.25, '#b388ff']]) {
        ellipse(ctx, x * s, y * s, r * s, r * s);
        paint(ctx, col, 4, 'rgba(0,0,0,0.6)');
      }
      break;
    default:
      break;
  }
  ctx.restore();
}

function drawCosIcon(ctx, S, id, U) {
  const th = ICON_THEMES[id] || ['#eeeeee', '#888888', 'shine'];
  const c = S / 2;
  ellipse(ctx, c, c, S * 0.46, S * 0.46);
  paint(ctx, rad(ctx, c, c, S * 0.5, [th[0], th[1]], 0, c - S * 0.15, c - S * 0.18), S * 0.045, '#2b2d42');
  ctx.save();
  ellipse(ctx, c, c, S * 0.46, S * 0.46);
  ctx.clip();
  shine(ctx, c - S * 0.16, c - S * 0.24, S * 0.2, S * 0.08, -0.5, 0.35);
  ctx.restore();
  drawIconMotif(ctx, S, th[2], U);
}

// ---------------------------------------------------------------------------
// Registro de generadores
// ---------------------------------------------------------------------------
const HAT_ACC = {
  hat_crown: [drawCrown, 256, 200],
  hat_wizard: [drawWizard, 256, 212],
  hat_knight: [drawKnight, 222, 256],
  hat_santa: [drawSanta, 256, 186],
  hat_pirate: [drawPirate, 256, 156],
  hat_space: [drawSpace, 236, 252],
  hat_explorer: [drawExplorer, 256, 232],
  hat_bunny: [drawBunny, 256, 196],
  hat_detective: [drawDetective, 256, 188],
  hat_viking: [drawViking, 256, 204],
  acc_sunglasses: [drawSunglasses, 256, 100],
  acc_futureglasses: [drawFutureGlasses, 256, 138],
  acc_monocle: [drawMonocle, 200, 200],
  acc_backpack: [drawBackpack, 240, 200],
  acc_wings: [drawWings, 256, 170],
  acc_cape: [drawCape, 220, 250],
  acc_scarf: [drawScarf, 200, 248],
  acc_necklace: [drawNecklace, 180, 250],
  acc_headphones: [drawHeadphones, 236, 234],
  acc_jetpack: [drawJetpack, 210, 256],
};

const INTERNAL_FX = {
  fx_cos_dot: [drawDot, 48, 48],
  fx_cos_rect: [drawRect, 20, 12],
  fx_cos_spark: [drawSpark, 48, 48],
  fx_cos_bolt: [drawBolt, 40, 64],
  fx_cos_shard: [drawShard, 28, 36],
};

const GENERATORS = {};
for (const [key, [fn, w, h]] of Object.entries({ ...HAT_ACC, ...FX_DRAW, ...INTERNAL_FX })) {
  GENERATORS[key] = (scene, k, U) => U.canvasTex(scene, k, w, h, (ctx) => fn(ctx, w, h, U));
}
for (const id of Object.keys(ICON_THEMES)) {
  GENERATORS[`cos_${id}`] = (scene, k, U) => U.canvasTex(scene, k, 128, 128, (ctx) => drawCosIcon(ctx, 128, id, U));
}

/** Dibujos reutilizables (por si otro módulo quiere pintar un cosmético en su propio canvas) */
export const DRAW = { ...Object.fromEntries(Object.entries({ ...HAT_ACC, ...FX_DRAW }).map(([k, v]) => [k, v[0]])), flamePath, star, heart };

export default GENERATORS;

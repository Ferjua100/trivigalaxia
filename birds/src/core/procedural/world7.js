// Texturas procedurales del MUNDO 7 — El Reino de las Sombras (dueño: agente world7).
// Fantasía oscura PARA NIÑOS: violetas, azules y lilas; mágico y bonito, nunca de miedo.
// Estilo "glossy cartoon" como el arte de Higgsfield (degradados, luz de borde, contorno grueso, ojos grandes).
//
// Claves (todas minúsculas). Si el arte de Higgsfield llega a assets/manifest.json con la MISMA clave,
// lo sustituye automáticamente (generateAll solo ejecuta generadores de claves que no cargó el manifest):
//   Fondos 1600×900 : bg_world7 (miniatura del mapa / fondo por defecto), bg_w7_forest, bg_w7_castle,
//                     bg_w7_graveyard, bg_w7_tower, bg_w7_palace (level.bg)
//   Enemigos 160×160: enemy_ghost, enemy_skeleton, enemy_bat, enemy_darkknight, enemy_warlock (miran a la IZQUIERDA)
//   Efectos         : fx_w7_bone / fx_w7_bone_sq (bloques de hueso), fx_w7_bonepile (esqueleto desmontado),
//                     fx_w7_platform (plataforma que desaparece), fx_w7_portal (portal), fx_w7_dark (máscara de
//                     la linterna), fx_w7_eyes (ojitos en la oscuridad), fx_w7_shield (escudo de sombra),
//                     fx_w7_barrier (muro del brujo), fx_w7_swirl (remolino antigravedad), fx_w7_mote (luciérnaga),
//                     fx_w7_rune (destello mágico), fx_w7_enchanted (bloque encantado)
//   Decorado        : fx_w7_prop_lamp, fx_w7_prop_tomb, fx_w7_prop_mushroom, fx_w7_prop_tree,
//                     fx_w7_prop_crystal, fx_w7_prop_fence
// ground_world7 lo dibuja PlaceholderFactory con la paleta 7 de core/groundPalettes.js.

const W = 1600;
const H = 900;
const OUT = '#24123F'; // contorno oscuro común

// ===========================================================================
// Ayudas de pintura para los fondos
// ===========================================================================

function sky(ctx, stops) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  stops.forEach(([t, c]) => g.addColorStop(t, c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

/** Mancha de luz suave (nebulosa, halo, niebla) */
function glow(ctx, x, y, r, color, alpha = 0.5, sy = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, sy);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, rgba(color, alpha));
  g.addColorStop(0.5, rgba(color, alpha * 0.4));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.restore();
}

function rgba(c, a) {
  const n = typeof c === 'number' ? c : parseInt(String(c).replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function stars(ctx, U, seed, n = 260, maxY = 0.7) {
  const R = U.rng(seed);
  for (let i = 0; i < n; i++) {
    const x = R() * W,
      y = R() * H * maxY;
    const big = R() < 0.06;
    const a = 0.35 + R() * 0.65;
    if (big) {
      glow(ctx, x, y, 9, 0xe8dcff, 0.6);
      ctx.strokeStyle = `rgba(255,255,255,${a})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x - 7, y);
      ctx.lineTo(x + 7, y);
      ctx.moveTo(x, y - 7);
      ctx.lineTo(x, y + 7);
      ctx.stroke();
    }
    ctx.fillStyle = `rgba(255,255,255,${a})`;
    ctx.beginPath();
    ctx.arc(x, y, big ? 2.2 : 0.7 + R() * 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Luna llena o creciente con halo (la creciente se recorta en un lienzo aparte: el fondo nunca queda transparente) */
function moon(ctx, x, y, r, { crescent = false, color = '#FFF4D6' } = {}) {
  glow(ctx, x, y, r * 4.2, 0xd9c8ff, 0.35);
  glow(ctx, x, y, r * 2, 0xfff6e0, 0.45);
  const size = Math.ceil(r * 2 + 8);
  const off = document.createElement('canvas');
  off.width = off.height = size;
  const c = off.getContext('2d');
  const m = size / 2;
  const g = c.createRadialGradient(m - r * 0.3, m - r * 0.3, r * 0.1, m, m, r);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(0.7, color);
  g.addColorStop(1, '#E8D7B0');
  c.fillStyle = g;
  c.beginPath();
  c.arc(m, m, r, 0, Math.PI * 2);
  c.fill();
  if (crescent) {
    c.globalCompositeOperation = 'destination-out';
    c.beginPath();
    c.arc(m + r * 0.45, m - r * 0.2, r * 0.88, 0, Math.PI * 2);
    c.fill();
    c.globalCompositeOperation = 'source-over';
  } else {
    // cráteres suaves
    c.fillStyle = 'rgba(200,170,120,0.25)';
    [
      [-0.3, -0.1, 0.22],
      [0.25, 0.25, 0.16],
      [0.1, -0.4, 0.12],
      [-0.1, 0.4, 0.1],
    ].forEach(([dx, dy, rr]) => {
      c.beginPath();
      c.arc(m + dx * r, m + dy * r, rr * r, 0, Math.PI * 2);
      c.fill();
    });
  }
  ctx.drawImage(off, x - m, y - m);
}

/** Capa de colinas onduladas (silueta) con borde iluminado opcional */
function hills(ctx, U, { base, amp = 50, color, light = null, seed = 1, freq = 0.004, jag = 0 }) {
  const R = U.rng(seed);
  const ph = R() * 10;
  ctx.beginPath();
  ctx.moveTo(0, H);
  const pts = [];
  for (let x = 0; x <= W + 16; x += 16) {
    const y = base - Math.sin(x * freq + ph) * amp - Math.sin(x * freq * 2.7 + ph * 2) * amp * 0.35 - (jag ? (R() - 0.5) * jag : 0);
    pts.push([x, y]);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  if (light) {
    ctx.strokeStyle = light;
    ctx.lineWidth = 3;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y + 1.5) : ctx.moveTo(x, y + 1.5)));
    ctx.stroke();
  }
}

/** Banda de niebla mágica */
function fog(ctx, U, y, color = 0xb9a6ff, alpha = 0.22, seed = 3) {
  const R = U.rng(seed);
  for (let i = 0; i < 14; i++) glow(ctx, R() * W, y + (R() - 0.5) * 40, 160 + R() * 160, color, alpha, 0.28);
}

function fireflies(ctx, U, seed, n = 40, y0 = 0.35, y1 = 0.85, colors = [0xfff59d, 0x9fffe0, 0xffb3ff]) {
  const R = U.rng(seed);
  for (let i = 0; i < n; i++) {
    const x = R() * W,
      y = H * (y0 + R() * (y1 - y0));
    const c = colors[Math.floor(R() * colors.length)];
    glow(ctx, x, y, 10 + R() * 8, c, 0.7);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(x, y, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Árbol retorcido (silueta con ramas recursivas) */
function twistedTree(ctx, U, x, baseY, h, color, seed, { light = null, lean = 0 } = {}) {
  const R = U.rng(seed);
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  const branch = (bx, by, ang, len, w, depth) => {
    const ex = bx + Math.cos(ang) * len,
      ey = by + Math.sin(ang) * len;
    const cx = (bx + ex) / 2 + (R() - 0.5) * len * 0.5,
      cy = (by + ey) / 2 + (R() - 0.5) * len * 0.3;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();
    if (depth <= 0 || w < 2) {
      // rizo al final de la rama (árbol de cuento)
      ctx.lineWidth = Math.max(1.5, w * 0.7);
      ctx.beginPath();
      ctx.arc(ex + Math.cos(ang) * 6, ey + Math.sin(ang) * 6, 6, ang + Math.PI, ang + Math.PI * 2.6);
      ctx.stroke();
      return;
    }
    const n = 2 + (R() < 0.4 ? 1 : 0);
    for (let i = 0; i < n; i++) branch(ex, ey, ang + (R() - 0.5) * 1.5 + (i - (n - 1) / 2) * 0.5, len * (0.55 + R() * 0.2), w * 0.62, depth - 1);
  };
  // tronco ancho con raíces
  const tw = h * 0.11;
  ctx.beginPath();
  ctx.moveTo(x - tw * 1.8, baseY);
  ctx.quadraticCurveTo(x - tw * 0.6, baseY - h * 0.1, x - tw * 0.5 + lean * 0.3, baseY - h * 0.45);
  ctx.lineTo(x + tw * 0.5 + lean * 0.3, baseY - h * 0.45);
  ctx.quadraticCurveTo(x + tw * 0.6, baseY - h * 0.1, x + tw * 1.8, baseY);
  ctx.closePath();
  ctx.fill();
  branch(x + lean * 0.3, baseY - h * 0.44, -Math.PI / 2 + lean * 0.004, h * 0.32, tw * 0.95, 4);
  if (light) {
    ctx.strokeStyle = light;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + tw * 0.5 + lean * 0.3, baseY - h * 0.45);
    ctx.quadraticCurveTo(x + tw * 0.6, baseY - h * 0.1, x + tw * 1.8, baseY);
    ctx.stroke();
  }
  ctx.restore();
}

/** Seta brillante (fondos y decorado) */
function glowMushroom(ctx, x, y, s, cap = 0x7df9ff) {
  glow(ctx, x, y - s * 0.6, s * 1.25, cap, 0.45);
  ctx.save();
  ctx.fillStyle = '#E9E1FF';
  ctx.beginPath();
  ctx.moveTo(x - s * 0.18, y);
  ctx.quadraticCurveTo(x - s * 0.12, y - s * 0.5, x - s * 0.1, y - s * 0.62);
  ctx.lineTo(x + s * 0.1, y - s * 0.62);
  ctx.quadraticCurveTo(x + s * 0.14, y - s * 0.5, x + s * 0.2, y);
  ctx.closePath();
  ctx.fill();
  const g = ctx.createRadialGradient(x - s * 0.15, y - s * 0.85, s * 0.05, x, y - s * 0.6, s * 0.6);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(0.35, rgba(cap, 1));
  g.addColorStop(1, rgba(shadeN(cap, -0.4), 1));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(x, y - s * 0.62, s * 0.5, s * 0.32, 0, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  [
    [-0.22, -0.78, 0.07],
    [0.12, -0.84, 0.05],
    [0.28, -0.7, 0.04],
  ].forEach(([dx, dy, r]) => {
    ctx.beginPath();
    ctx.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

function shadeN(c, amt) {
  let r = (c >> 16) & 255,
    g = (c >> 8) & 255,
    b = c & 255;
  if (amt >= 0) {
    r += (255 - r) * amt;
    g += (255 - g) * amt;
    b += (255 - b) * amt;
  } else {
    r *= 1 + amt;
    g *= 1 + amt;
    b *= 1 + amt;
  }
  return ((r | 0) << 16) | ((g | 0) << 8) | (b | 0);
}

/** Torre de castillo con tejado cónico y ventanas encendidas */
function tower(ctx, x, baseY, w, h, { wall, roof, window: win = '#FFD36E', rim = null, flag = null, windows = 3 }) {
  ctx.save();
  ctx.fillStyle = wall;
  ctx.fillRect(x - w / 2, baseY - h, w, h);
  // almenas
  const n = Math.max(3, Math.round(w / 14));
  for (let i = 0; i < n; i += 2) ctx.fillRect(x - w / 2 + (i * w) / n, baseY - h - 8, w / n, 8);
  // tejado
  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.62, baseY - h);
  ctx.quadraticCurveTo(x - w * 0.2, baseY - h - w * 0.8, x, baseY - h - w * 1.7);
  ctx.quadraticCurveTo(x + w * 0.2, baseY - h - w * 0.8, x + w * 0.62, baseY - h);
  ctx.closePath();
  ctx.fill();
  if (rim) {
    ctx.strokeStyle = rim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.62, baseY - h);
    ctx.quadraticCurveTo(x + w * 0.2, baseY - h - w * 0.8, x, baseY - h - w * 1.7);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + w / 2, baseY - h);
    ctx.lineTo(x + w / 2, baseY);
    ctx.stroke();
  }
  if (flag) {
    ctx.strokeStyle = wall;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, baseY - h - w * 1.7);
    ctx.lineTo(x, baseY - h - w * 1.7 - 22);
    ctx.stroke();
    ctx.fillStyle = flag;
    ctx.beginPath();
    ctx.moveTo(x, baseY - h - w * 1.7 - 22);
    ctx.quadraticCurveTo(x + 12, baseY - h - w * 1.7 - 22, x + 20, baseY - h - w * 1.7 - 16);
    ctx.lineTo(x, baseY - h - w * 1.7 - 12);
    ctx.fill();
  }
  // ventanas
  for (let i = 0; i < windows; i++) {
    const wy = baseY - h + 20 + i * (h / (windows + 0.5));
    if (wy > baseY - 14) break;
    const wx = x + (i % 2 ? w * 0.15 : -w * 0.15);
    glow(ctx, wx, wy, 16, 0xffd36e, 0.5);
    ctx.fillStyle = win;
    ctx.beginPath();
    ctx.moveTo(wx - 4, wy + 7);
    ctx.lineTo(wx - 4, wy - 2);
    ctx.arc(wx, wy - 2, 4, Math.PI, 0);
    ctx.lineTo(wx + 4, wy + 7);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Cristal mágico (palacio, decorado) */
function crystal(ctx, x, baseY, w, h, color = 0xb388ff, tilt = 0) {
  ctx.save();
  ctx.translate(x, baseY);
  ctx.rotate(tilt);
  glow(ctx, 0, -h * 0.5, Math.max(w, h) * 0.62, color, 0.35);
  const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  g.addColorStop(0, rgba(shadeN(color, 0.5), 1));
  g.addColorStop(0.5, rgba(color, 1));
  g.addColorStop(1, rgba(shadeN(color, -0.45), 1));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-w / 2, 0);
  ctx.lineTo(-w / 2, -h * 0.72);
  ctx.lineTo(0, -h);
  ctx.lineTo(w / 2, -h * 0.72);
  ctx.lineTo(w / 2, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = rgba(shadeN(color, -0.6), 1);
  ctx.lineWidth = Math.max(2, w * 0.06);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath();
  ctx.moveTo(-w * 0.32, -h * 0.1);
  ctx.lineTo(-w * 0.32, -h * 0.66);
  ctx.lineTo(-w * 0.08, -h * 0.84);
  ctx.lineTo(-w * 0.12, -h * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Lápida simpática con flores brillantes */
function tombstone(ctx, x, baseY, w, h, { stone = '#6E6496', moss = '#7BE0A8', flower = 0xff8ad8, seed = 1 } = {}) {
  ctx.save();
  const g = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  g.addColorStop(0, shadeHex(stone, 0.25));
  g.addColorStop(1, shadeHex(stone, -0.3));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, baseY);
  ctx.lineTo(x - w / 2, baseY - h + w / 2);
  ctx.arc(x, baseY - h + w / 2, w / 2, Math.PI, 0);
  ctx.lineTo(x + w / 2, baseY);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = Math.max(2, w * 0.07);
  ctx.strokeStyle = OUT;
  ctx.stroke();
  // estrellita grabada (nada de cruces ni calaveras)
  ctx.fillStyle = 'rgba(255,240,180,0.85)';
  starAt(ctx, x, baseY - h * 0.55, w * 0.16, w * 0.07);
  ctx.fill();
  // musgo y flores
  ctx.fillStyle = moss;
  ctx.beginPath();
  ctx.ellipse(x - w * 0.25, baseY - 2, w * 0.35, h * 0.08, 0, Math.PI, 0);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    const fx = x - w * 0.5 + ((i + 0.5) * w) / 3 + ((seed * 7 + i * 13) % 9) - 4,
      fy = baseY - 4 - (i % 2) * 6;
    glow(ctx, fx, fy, 10, flower, 0.6);
    ctx.fillStyle = rgba(flower, 1);
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(fx + Math.cos(a) * 3, fy + Math.sin(a) * 3, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#FFF59D';
    ctx.beginPath();
    ctx.arc(fx, fy, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function shadeHex(h, amt) {
  const n = parseInt(h.replace('#', ''), 16);
  return rgba(shadeN(n, amt), 1);
}

function starAt(ctx, cx, cy, outer, inner, points = 5) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 ? inner : outer;
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const x = cx + Math.cos(a) * r,
      y = cy + Math.sin(a) * r;
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.closePath();
}

/** Fantasmita simpático de fondo (sonríe) */
function cuteWisp(ctx, x, y, s, alpha = 0.7) {
  ctx.save();
  ctx.globalAlpha = alpha;
  glow(ctx, x, y, s * 1.6, 0xd7f9ff, 0.5);
  ctx.fillStyle = '#F2EEFF';
  ctx.beginPath();
  ctx.arc(x, y, s * 0.5, Math.PI, 0);
  ctx.lineTo(x + s * 0.5, y + s * 0.55);
  for (let i = 0; i < 4; i++) ctx.quadraticCurveTo(x + s * (0.375 - i * 0.25), y + s * (i % 2 ? 0.75 : 0.4), x + s * (0.25 - i * 0.25), y + s * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3B2A6B';
  ctx.beginPath();
  ctx.arc(x - s * 0.17, y - s * 0.05, s * 0.07, 0, Math.PI * 2);
  ctx.arc(x + s * 0.13, y - s * 0.05, s * 0.07, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3B2A6B';
  ctx.lineWidth = s * 0.04;
  ctx.beginPath();
  ctx.arc(x - s * 0.02, y + s * 0.08, s * 0.1, 0.2, Math.PI - 0.2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,150,200,0.6)';
  ctx.beginPath();
  ctx.arc(x - s * 0.3, y + s * 0.08, s * 0.06, 0, Math.PI * 2);
  ctx.arc(x + s * 0.26, y + s * 0.08, s * 0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Linterna colgante / farolillo flotante */
function lantern(ctx, x, y, s, color = 0xffc36e) {
  glow(ctx, x, y, s * 3, color, 0.5);
  ctx.save();
  ctx.fillStyle = rgba(color, 1);
  ctx.beginPath();
  ctx.ellipse(x, y, s * 0.6, s * 0.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath();
  ctx.ellipse(x - s * 0.15, y - s * 0.2, s * 0.18, s * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5B3A7A';
  ctx.fillRect(x - s * 0.35, y - s * 0.95, s * 0.7, s * 0.2);
  ctx.fillRect(x - s * 0.3, y + s * 0.75, s * 0.6, s * 0.18);
  ctx.restore();
}

// ===========================================================================
// Fondos por escenario (1600×900). La franja inferior (~12 %) la tapa el suelo del juego.
// ===========================================================================

function drawForest(ctx, U) {
  sky(ctx, [
    [0, '#140B33'],
    [0.45, '#3B2370'],
    [0.75, '#6A4AA8'],
    [1, '#8F6BC6'],
  ]);
  glow(ctx, 520, 260, 520, 0x7c4dff, 0.25, 0.6);
  glow(ctx, 1180, 360, 420, 0x40c4ff, 0.15, 0.6);
  stars(ctx, U, 71, 230, 0.55);
  moon(ctx, 1240, 170, 62, { crescent: true });
  // montañas lejanas azuladas
  hills(ctx, U, { base: 520, amp: 70, color: '#4A3A8C', light: 'rgba(190,170,255,0.35)', seed: 2, freq: 0.0035 });
  fog(ctx, U, 520, 0xc7b8ff, 0.18, 4);
  // bosque lejano (siluetas claras)
  const R = U.rng(17);
  for (let i = 0; i < 16; i++) twistedTree(ctx, U, i * 110 + R() * 60, 640, 230 + R() * 90, '#3B2A73', 100 + i, { lean: (R() - 0.5) * 60 });
  hills(ctx, U, { base: 640, amp: 26, color: '#33246A', seed: 5, freq: 0.006 });
  fog(ctx, U, 630, 0xb39ddb, 0.2, 6);
  // bosque medio
  for (let i = 0; i < 9; i++) twistedTree(ctx, U, 60 + i * 190 + R() * 70, 720, 330 + R() * 120, '#24184F', 200 + i, { light: 'rgba(170,140,255,0.4)', lean: (R() - 0.5) * 80 });
  hills(ctx, U, { base: 730, amp: 18, color: '#1E1442', seed: 9, freq: 0.008 });
  // setas brillantes y luciérnagas
  for (let i = 0; i < 18; i++) glowMushroom(ctx, 40 + i * 92 + R() * 40, 735 + R() * 30, 16 + R() * 20, [0x7df9ff, 0xff8ad8, 0xb388ff][i % 3]);
  // grandes árboles de primer plano en los bordes (enmarcan la escena)
  twistedTree(ctx, U, -20, 900, 760, '#150C30', 301, { light: 'rgba(160,120,255,0.5)', lean: 90 });
  twistedTree(ctx, U, 1640, 900, 720, '#150C30', 302, { light: 'rgba(160,120,255,0.5)', lean: -90 });
  fireflies(ctx, U, 33, 46, 0.3, 0.85);
  fog(ctx, U, 800, 0xd1c4e9, 0.25, 8);
}

function drawCastle(ctx, U) {
  sky(ctx, [
    [0, '#120A2E'],
    [0.5, '#3A2275'],
    [0.8, '#7151B3'],
    [1, '#A07ED8'],
  ]);
  glow(ctx, 800, 300, 600, 0xb388ff, 0.22, 0.55);
  stars(ctx, U, 81, 250, 0.6);
  moon(ctx, 980, 190, 92);
  // nubes lilas iluminadas por la luna
  const R = U.rng(29);
  for (let i = 0; i < 9; i++) glow(ctx, R() * W, 120 + R() * 220, 140 + R() * 120, 0xe6dcff, 0.18, 0.3);
  hills(ctx, U, { base: 560, amp: 90, color: '#3E2D7A', light: 'rgba(200,180,255,0.35)', seed: 3, freq: 0.004, jag: 10 });
  // castillo en una colina
  const cx = 820,
    by = 560;
  ctx.fillStyle = '#2A1B57';
  ctx.beginPath();
  ctx.moveTo(cx - 330, by + 60);
  ctx.quadraticCurveTo(cx, by - 40, cx + 330, by + 60);
  ctx.lineTo(cx + 330, H);
  ctx.lineTo(cx - 330, H);
  ctx.fill();
  const wall = '#3A2873',
    roof = '#5B2E8A',
    rim = 'rgba(210,190,255,0.55)';
  ctx.fillStyle = wall;
  ctx.fillRect(cx - 200, by - 120, 400, 140);
  tower(ctx, cx - 220, by + 10, 70, 260, { wall, roof, rim, flag: '#FF8AD8', windows: 4 });
  tower(ctx, cx + 220, by + 10, 70, 240, { wall, roof, rim, flag: '#7DF9FF', windows: 4 });
  tower(ctx, cx - 90, by - 110, 60, 200, { wall, roof, rim, windows: 3 });
  tower(ctx, cx + 90, by - 110, 60, 180, { wall, roof, rim, windows: 3 });
  tower(ctx, cx, by - 150, 86, 260, { wall: '#43308A', roof: '#6A35A0', rim, flag: '#FFD36E', windows: 4 });
  // puerta y ventanas del muro
  glow(ctx, cx, by, 60, 0xffd36e, 0.4);
  ctx.fillStyle = '#FFCE73';
  ctx.beginPath();
  ctx.moveTo(cx - 26, by + 20);
  ctx.lineTo(cx - 26, by - 20);
  ctx.arc(cx, by - 20, 26, Math.PI, 0);
  ctx.lineTo(cx + 26, by + 20);
  ctx.fill();
  // farolillos flotantes
  for (let i = 0; i < 16; i++) lantern(ctx, 120 + R() * 1360, 160 + R() * 300, 5 + R() * 5);
  hills(ctx, U, { base: 700, amp: 30, color: '#22164A', seed: 11, freq: 0.007 });
  // árboles laterales
  twistedTree(ctx, U, 150, 760, 420, '#1A1038', 401, { light: 'rgba(170,140,255,0.45)', lean: 40 });
  twistedTree(ctx, U, 1480, 760, 440, '#1A1038', 402, { light: 'rgba(170,140,255,0.45)', lean: -40 });
  hills(ctx, U, { base: 760, amp: 14, color: '#170F33', seed: 12, freq: 0.01 });
  for (let i = 0; i < 12; i++) glowMushroom(ctx, 60 + i * 135 + R() * 50, 770 + R() * 20, 14 + R() * 12, [0xffd36e, 0xb388ff, 0x7df9ff][i % 3]);
  fireflies(ctx, U, 44, 30, 0.45, 0.85, [0xffe082, 0xfff59d]);
  fog(ctx, U, 780, 0xc5b3ff, 0.22, 13);
}

function drawGraveyard(ctx, U) {
  sky(ctx, [
    [0, '#0F1438'],
    [0.5, '#2E2A6E'],
    [0.8, '#52479A'],
    [1, '#7B6BB8'],
  ]);
  glow(ctx, 400, 220, 420, 0x40c4ff, 0.16, 0.6);
  glow(ctx, 1200, 260, 420, 0xff80ab, 0.12, 0.6);
  stars(ctx, U, 91, 240, 0.55);
  moon(ctx, 1150, 150, 58, { crescent: true });
  const R = U.rng(39);
  for (let i = 0; i < 6; i++) glow(ctx, R() * W, 140 + R() * 160, 160, 0xd6ccff, 0.15, 0.25);
  hills(ctx, U, { base: 560, amp: 60, color: '#3B3A7E', light: 'rgba(180,200,255,0.3)', seed: 4 });
  // castillito lejano
  tower(ctx, 1320, 560, 30, 90, { wall: '#3B3A7E', roof: '#4A3D8F', windows: 2 });
  tower(ctx, 1360, 560, 24, 70, { wall: '#3B3A7E', roof: '#4A3D8F', windows: 1 });
  fog(ctx, U, 580, 0xbfd7ff, 0.2, 5);
  hills(ctx, U, { base: 650, amp: 28, color: '#2C2A63', seed: 6, freq: 0.005 });
  // mausoleo simpático
  const mx = 300,
    my = 650;
  ctx.fillStyle = '#4A4588';
  ctx.fillRect(mx - 70, my - 110, 140, 110);
  ctx.beginPath();
  ctx.moveTo(mx - 90, my - 110);
  ctx.lineTo(mx, my - 170);
  ctx.lineTo(mx + 90, my - 110);
  ctx.fill();
  ctx.fillStyle = '#5B56A0';
  for (const dx of [-55, -20, 20, 55]) ctx.fillRect(mx + dx - 8, my - 105, 16, 100);
  glow(ctx, mx, my - 50, 50, 0x7df9ff, 0.4);
  ctx.fillStyle = '#9FF6FF';
  ctx.beginPath();
  ctx.arc(mx, my - 60, 14, Math.PI, 0);
  ctx.lineTo(mx + 14, my);
  ctx.lineTo(mx - 14, my);
  ctx.fill();
  // verja de hierro con puntas de estrella
  ctx.strokeStyle = '#231E4D';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 690);
  ctx.lineTo(W, 690);
  ctx.moveTo(0, 655);
  ctx.lineTo(W, 655);
  ctx.stroke();
  for (let x = 10; x < W; x += 34) {
    ctx.beginPath();
    ctx.moveTo(x, 720);
    ctx.lineTo(x, 640);
    ctx.stroke();
    ctx.fillStyle = '#231E4D';
    ctx.beginPath();
    ctx.moveTo(x, 628);
    ctx.lineTo(x - 5, 640);
    ctx.lineTo(x + 5, 640);
    ctx.fill();
  }
  hills(ctx, U, { base: 735, amp: 16, color: '#1F1C4A', seed: 8, freq: 0.009 });
  // lápidas simpáticas con flores
  const tombs = [
    [120, 60, 80],
    [520, 56, 74],
    [700, 70, 92],
    [930, 52, 70],
    [1120, 66, 86],
    [1300, 58, 78],
    [1500, 64, 84],
  ];
  tombs.forEach(([x, w, h], i) => tombstone(ctx, x, 760, w, h, { seed: i, flower: [0xff8ad8, 0x7df9ff, 0xffd36e][i % 3] }));
  // fantasmitas sonrientes de fondo
  cuteWisp(ctx, 620, 470, 46, 0.65);
  cuteWisp(ctx, 1010, 420, 38, 0.55);
  cuteWisp(ctx, 1430, 500, 42, 0.6);
  // árbol grande y flores
  twistedTree(ctx, U, 1560, 790, 520, '#141238', 501, { light: 'rgba(150,180,255,0.45)', lean: -70 });
  for (let i = 0; i < 26; i++) glowMushroom(ctx, R() * W, 770 + R() * 30, 8 + R() * 10, [0x7df9ff, 0xff8ad8, 0xb9f6ca][i % 3]);
  fireflies(ctx, U, 55, 40, 0.4, 0.85, [0x9fffe0, 0xb9f6ca, 0xfff59d]);
  fog(ctx, U, 790, 0xc8d8ff, 0.28, 9);
}

function drawTower(ctx, U) {
  sky(ctx, [
    [0, '#0C0A2C'],
    [0.5, '#2B1C6B'],
    [0.85, '#4D3699'],
    [1, '#6C52B8'],
  ]);
  // remolino mágico en el cielo
  ctx.save();
  ctx.translate(800, 210);
  for (let k = 0; k < 4; k++) {
    ctx.strokeStyle = [`rgba(180,140,255,0.22)`, `rgba(120,220,255,0.18)`, `rgba(255,150,230,0.14)`, `rgba(210,190,255,0.2)`][k];
    ctx.lineWidth = 26 - k * 4;
    ctx.beginPath();
    for (let a = 0; a < Math.PI * 5; a += 0.05) {
      const r = 20 + a * 42;
      const x = Math.cos(a + k * 1.6) * r * 1.6,
        y = Math.sin(a + k * 1.6) * r * 0.55;
      if (a === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
  glow(ctx, 800, 210, 260, 0xe1d5ff, 0.35, 0.6);
  stars(ctx, U, 101, 260, 0.6);
  hills(ctx, U, { base: 600, amp: 80, color: '#33287A', light: 'rgba(150,200,255,0.3)', seed: 7, jag: 14 });
  fog(ctx, U, 600, 0x9fc3ff, 0.18, 7);
  // torre espiral de los fantasmas (centro)
  const tx = 800,
    base = 690;
  for (let i = 0; i < 6; i++) {
    const w = 190 - i * 24,
      h = 62;
    const y = base - i * h;
    const g = ctx.createLinearGradient(tx - w / 2, 0, tx + w / 2, 0);
    g.addColorStop(0, '#5A45A8');
    g.addColorStop(0.6, '#43338A');
    g.addColorStop(1, '#2A1F60');
    ctx.fillStyle = g;
    ctx.fillRect(tx - w / 2, y - h, w, h);
    ctx.strokeStyle = 'rgba(210,190,255,0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(tx - w / 2, y - h, w, h);
    for (let j = -1; j <= 1; j += 2) {
      glow(ctx, tx + j * w * 0.22, y - h / 2, 18, 0xffd36e, 0.5);
      ctx.fillStyle = '#FFD36E';
      ctx.fillRect(tx + j * w * 0.22 - 5, y - h / 2 - 8, 10, 16);
    }
  }
  ctx.fillStyle = '#6A35A0';
  ctx.beginPath();
  ctx.moveTo(tx - 60, base - 6 * 62);
  ctx.lineTo(tx, base - 6 * 62 - 120);
  ctx.lineTo(tx + 60, base - 6 * 62);
  ctx.fill();
  glow(ctx, tx, base - 6 * 62 - 130, 40, 0x7df9ff, 0.8);
  // cinta de luz en espiral alrededor de la torre
  ctx.strokeStyle = 'rgba(125,249,255,0.6)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let t = 0; t <= 1; t += 0.01) {
    const y = base - t * 380;
    const w = 210 - t * 140;
    const x = tx + Math.sin(t * Math.PI * 6) * w * 0.55;
    if (t === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  // rocas flotantes
  const R = U.rng(63);
  for (let i = 0; i < 9; i++) {
    const rx = 120 + R() * 1360,
      ry = 220 + R() * 300;
    if (Math.abs(rx - tx) < 160) continue;
    const s = 16 + R() * 26;
    ctx.fillStyle = '#3A2C78';
    ctx.beginPath();
    ctx.moveTo(rx - s, ry);
    ctx.lineTo(rx + s, ry);
    ctx.lineTo(rx + s * 0.4, ry + s * 1.1);
    ctx.lineTo(rx - s * 0.3, ry + s * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5E4BB0';
    ctx.fillRect(rx - s, ry - 4, s * 2, 6);
    glow(ctx, rx, ry + s, s, 0x7df9ff, 0.3);
  }
  cuteWisp(ctx, 560, 380, 34, 0.55);
  cuteWisp(ctx, 1060, 330, 30, 0.5);
  hills(ctx, U, { base: 740, amp: 20, color: '#1E1748', seed: 15, freq: 0.008 });
  for (let i = 0; i < 10; i++) crystal(ctx, 60 + i * 165 + R() * 40, 760, 14 + R() * 10, 30 + R() * 30, [0x7df9ff, 0xb388ff][i % 2], (R() - 0.5) * 0.4);
  fireflies(ctx, U, 66, 36, 0.35, 0.85, [0x7df9ff, 0xe1d5ff]);
  fog(ctx, U, 790, 0xb3c7ff, 0.26, 16);
}

function drawPalace(ctx, U) {
  sky(ctx, [
    [0, '#0E0828'],
    [0.5, '#30186A'],
    [0.85, '#5B33A0'],
    [1, '#7C52C2'],
  ]);
  glow(ctx, 800, 260, 640, 0xb388ff, 0.28, 0.55);
  stars(ctx, U, 111, 280, 0.62);
  // constelaciones
  ctx.strokeStyle = 'rgba(200,220,255,0.35)';
  ctx.lineWidth = 1.5;
  [
    [
      [180, 120],
      [240, 90],
      [300, 130],
      [360, 100],
      [400, 160],
    ],
    [
      [1180, 90],
      [1240, 140],
      [1320, 110],
      [1380, 170],
    ],
  ].forEach((pts) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
    pts.forEach(([x, y]) => glow(ctx, x, y, 8, 0xffffff, 0.9));
  });
  hills(ctx, U, { base: 580, amp: 70, color: '#3A2780', light: 'rgba(200,170,255,0.35)', seed: 21, jag: 8 });
  fog(ctx, U, 590, 0xc5a8ff, 0.2, 22);
  // palacio de cristal
  const cx = 800,
    by = 640;
  ctx.fillStyle = '#2B1A5E';
  ctx.fillRect(cx - 300, by - 120, 600, 120);
  const wall = '#3B2580',
    roof = '#7A3FC2',
    rim = 'rgba(230,200,255,0.6)';
  tower(ctx, cx - 300, by, 60, 210, { wall, roof, rim, flag: '#FF8AD8', windows: 3 });
  tower(ctx, cx + 300, by, 60, 210, { wall, roof, rim, flag: '#FF8AD8', windows: 3 });
  tower(ctx, cx - 170, by - 60, 56, 220, { wall, roof, rim, windows: 3 });
  tower(ctx, cx + 170, by - 60, 56, 220, { wall, roof, rim, windows: 3 });
  // gran cristal central
  crystal(ctx, cx, by - 100, 110, 360, 0xb388ff);
  crystal(ctx, cx - 75, by - 100, 60, 220, 0xd1a8ff, -0.15);
  crystal(ctx, cx + 75, by - 100, 60, 230, 0x9f7bff, 0.15);
  // estandartes
  for (const dx of [-240, -110, 110, 240]) {
    ctx.fillStyle = '#5E2A99';
    ctx.beginPath();
    ctx.moveTo(cx + dx - 14, by - 110);
    ctx.lineTo(cx + dx + 14, by - 110);
    ctx.lineTo(cx + dx + 14, by - 40);
    ctx.lineTo(cx + dx, by - 52);
    ctx.lineTo(cx + dx - 14, by - 40);
    ctx.fill();
    ctx.fillStyle = '#FFD36E';
    starAt(ctx, cx + dx, by - 82, 8, 3.5);
    ctx.fill();
  }
  glow(ctx, cx, by - 40, 70, 0xffd36e, 0.45);
  ctx.fillStyle = '#FFCE73';
  ctx.beginPath();
  ctx.moveTo(cx - 30, by);
  ctx.lineTo(cx - 30, by - 40);
  ctx.arc(cx, by - 40, 30, Math.PI, 0);
  ctx.lineTo(cx + 30, by);
  ctx.fill();
  // cristales del suelo y brillos
  const R = U.rng(77);
  hills(ctx, U, { base: 740, amp: 18, color: '#1E1246', seed: 23, freq: 0.008 });
  for (let i = 0; i < 14; i++) crystal(ctx, 40 + i * 118 + R() * 50, 770, 16 + R() * 16, 40 + R() * 60, [0xb388ff, 0xff8ad8, 0x7df9ff][i % 3], (R() - 0.5) * 0.5);
  fireflies(ctx, U, 88, 42, 0.3, 0.85, [0xe1d5ff, 0xffb3ff, 0xfff59d]);
  fog(ctx, U, 795, 0xd1b3ff, 0.26, 24);
}

// ===========================================================================
// Enemigos (160×160, miran a la IZQUIERDA como los del resto de la familia)
// ===========================================================================
const S = 160;

function teeth(ctx, x, y, s) {
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 2;
  for (const dx of [-s, 0.08 * s]) {
    ctx.beginPath();
    ctx.rect(x + dx, y, s * 0.9, s * 1.05);
    ctx.fill();
    ctx.stroke();
  }
}

function hornPair(ctx, U, cx, cy, r, color) {
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + sx * r * 0.45, cy - r * 0.72);
    ctx.quadraticCurveTo(cx + sx * r * 0.95, cy - r * 1.0, cx + sx * r * 0.85, cy - r * 1.32);
    ctx.quadraticCurveTo(cx + sx * r * 0.7, cy - r * 0.85, cx + sx * r * 0.78, cy - r * 0.55);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, cy - r * 1.3, 0, cy - r * 0.6);
    g.addColorStop(0, U.shade(color, 0.25));
    g.addColorStop(1, U.shade(color, -0.35));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = OUT;
    ctx.stroke();
  }
}

/** Fantasma: sábana lila translúcida con cuernecitos, ojazos y dientes de conejo */
function drawGhost(ctx, U) {
  const cx = 80,
    top = 30,
    bot = 140,
    hw = 50;
  glow(ctx, cx, 92, 76, 0xd1b3ff, 0.45);
  hornPair(ctx, U, cx, 78, 50, 0x9c6ade);
  ctx.save();
  ctx.globalAlpha = 0.93;
  ctx.beginPath();
  ctx.moveTo(cx - hw, 80);
  ctx.bezierCurveTo(cx - hw, top - 6, cx + hw, top - 6, cx + hw, 80);
  ctx.lineTo(cx + hw + 4, bot - 10);
  // borde ondulado de la sábana
  const waves = 4;
  for (let i = 0; i < waves; i++) {
    const x0 = cx + hw + 4 - (i * (hw * 2 + 8)) / waves;
    const x1 = x0 - (hw * 2 + 8) / waves;
    ctx.quadraticCurveTo((x0 + x1) / 2, i % 2 ? bot - 2 : bot + 8, x1, bot - 10);
  }
  ctx.closePath();
  const g = ctx.createRadialGradient(cx - 18, 52, 8, cx, 90, 80);
  g.addColorStop(0, '#FBF6FF');
  g.addColorStop(0.45, '#D9C3FF');
  g.addColorStop(1, '#9B78E0');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = '#4B2D86';
  ctx.stroke();
  ctx.restore();
  // brillo
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.beginPath();
  ctx.ellipse(cx - 24, 52, 12, 7, -0.6, 0, Math.PI * 2);
  ctx.fill();
  U.drawEyes(ctx, cx - 6, 78, 22, { look: -1, mood: 'happy', iris: '#7E57C2' });
  // boca y dientes
  ctx.fillStyle = '#4B2D86';
  ctx.beginPath();
  ctx.ellipse(cx - 8, 104, 12, 6, 0, 0, Math.PI);
  ctx.fill();
  teeth(ctx, cx - 8, 102, 7);
  ctx.fillStyle = 'rgba(255,140,200,0.5)';
  ctx.beginPath();
  ctx.arc(cx - 36, 98, 6, 0, Math.PI * 2);
  ctx.arc(cx + 22, 98, 6, 0, Math.PI * 2);
  ctx.fill();
}

/** Esqueleto constructor: calavera simpática con casco de minero y linterna */
function drawSkeleton(ctx, U) {
  const cx = 80;
  // cuerpo de huesos (costillas y piernas cortitas)
  ctx.lineCap = 'round';
  const bone = (x1, y1, x2, y2, w = 9) => {
    ctx.strokeStyle = OUT;
    ctx.lineWidth = w + 5;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.strokeStyle = '#F4EEDC';
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  bone(cx - 14, 128, cx - 20, 150);
  bone(cx + 14, 128, cx + 20, 150);
  bone(cx - 34, 108, cx - 46, 128, 8);
  bone(cx + 34, 108, cx + 44, 126, 8);
  U.glossyEllipse(ctx, cx, 116, 30, 22, 0xefe7d0, { lw: 4 });
  ctx.strokeStyle = '#B8AC90';
  ctx.lineWidth = 3;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(cx - 20, 116 + i * 9);
    ctx.quadraticCurveTo(cx, 120 + i * 9, cx + 20, 116 + i * 9);
    ctx.stroke();
  }
  // calavera grande
  U.glossyEllipse(ctx, cx, 72, 46, 42, 0xf7f1e1, { lw: 4.5 });
  // cuencas con pupilas brillantes (simpáticas)
  for (const [ex, er] of [
    [cx - 22, 15],
    [cx + 12, 14],
  ]) {
    ctx.fillStyle = '#3A2A55';
    ctx.beginPath();
    ctx.ellipse(ex, 74, er, er * 1.1, 0, 0, Math.PI * 2);
    ctx.fill();
    glow(ctx, ex - 3, 75, er, 0x7df9ff, 0.8);
    ctx.fillStyle = '#E0FFFF';
    ctx.beginPath();
    ctx.arc(ex - 4, 75, er * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(ex - 6, 71, er * 0.15, 0, Math.PI * 2);
    ctx.fill();
  }
  // nariz y sonrisa con dientes
  ctx.fillStyle = '#3A2A55';
  ctx.beginPath();
  ctx.moveTo(cx - 6, 88);
  ctx.lineTo(cx - 11, 96);
  ctx.lineTo(cx - 1, 96);
  ctx.fill();
  ctx.fillStyle = '#3A2A55';
  ctx.beginPath();
  ctx.ellipse(cx - 6, 104, 22, 8, 0, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  for (let i = 0; i < 5; i++) ctx.fillRect(cx - 24 + i * 8, 103, 6, 6);
  // casco de minero amarillo
  ctx.beginPath();
  ctx.moveTo(cx - 50, 50);
  ctx.bezierCurveTo(cx - 48, 6, cx + 48, 6, cx + 50, 50);
  ctx.closePath();
  const hg = ctx.createLinearGradient(0, 10, 0, 50);
  hg.addColorStop(0, '#FFE27A');
  hg.addColorStop(1, '#E3A51C');
  ctx.fillStyle = hg;
  ctx.fill();
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  U.roundRect(ctx, cx - 58, 44, 116, 12, 6);
  ctx.fillStyle = '#F2B829';
  ctx.fill();
  ctx.stroke();
  // linterna (mira a la izquierda)
  glow(ctx, cx - 14, 30, 30, 0xfff59d, 0.8);
  U.glossyEllipse(ctx, cx - 14, 30, 11, 11, 0xfff4b0, { lw: 3.5 });
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.beginPath();
  ctx.ellipse(cx - 30, 22, 9, 4, 0.3, 0, Math.PI * 2);
  ctx.fill();
}

/** Murciélago: bolita peluda morada con alas grandes */
function drawBat(ctx, U) {
  const cx = 80,
    cy = 84;
  // alas
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + sx * 22, cy - 10);
    ctx.quadraticCurveTo(cx + sx * 56, cy - 52, cx + sx * 78, cy - 34);
    ctx.quadraticCurveTo(cx + sx * 70, cy - 10, cx + sx * 74, cy + 10);
    ctx.quadraticCurveTo(cx + sx * 60, cy, cx + sx * 54, cy + 14);
    ctx.quadraticCurveTo(cx + sx * 42, cy + 4, cx + sx * 34, cy + 18);
    ctx.quadraticCurveTo(cx + sx * 28, cy + 6, cx + sx * 20, cy + 10);
    ctx.closePath();
    const g = ctx.createLinearGradient(cx, 0, cx + sx * 78, 0);
    g.addColorStop(0, '#8D5BD4');
    g.addColorStop(1, '#5E3399');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = OUT;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(30,10,60,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + sx * 26, cy - 6);
    ctx.lineTo(cx + sx * 54, cy + 12);
    ctx.moveTo(cx + sx * 30, cy - 12);
    ctx.lineTo(cx + sx * 72, cy + 8);
    ctx.stroke();
  }
  // orejas
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + sx * 12, cy - 30);
    ctx.lineTo(cx + sx * 28, cy - 58);
    ctx.lineTo(cx + sx * 32, cy - 22);
    ctx.closePath();
    ctx.fillStyle = '#9A66E0';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = OUT;
    ctx.stroke();
    ctx.fillStyle = '#FF9BD2';
    ctx.beginPath();
    ctx.moveTo(cx + sx * 17, cy - 30);
    ctx.lineTo(cx + sx * 27, cy - 49);
    ctx.lineTo(cx + sx * 28, cy - 28);
    ctx.fill();
  }
  // cuerpo peludo
  ctx.beginPath();
  for (let i = 0; i <= 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    const k = 1 + 0.06 * Math.abs(Math.sin(a * 9));
    const x = cx + Math.cos(a) * 34 * k,
      y = cy + Math.sin(a) * 32 * k;
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.closePath();
  const bg = ctx.createRadialGradient(cx - 12, cy - 14, 4, cx, cy, 40);
  bg.addColorStop(0, '#C9A2FF');
  bg.addColorStop(0.6, '#9A66E0');
  bg.addColorStop(1, '#6A3BB0');
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  U.drawEyes(ctx, cx - 6, cy - 6, 17, { look: -1, mood: 'happy', iris: '#7E57C2' });
  // colmillos simpáticos
  ctx.fillStyle = '#4B2D86';
  ctx.beginPath();
  ctx.ellipse(cx - 6, cy + 14, 9, 5, 0, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  for (const dx of [-12, -2]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx, cy + 13);
    ctx.lineTo(cx + dx + 5, cy + 13);
    ctx.lineTo(cx + dx + 2.5, cy + 21);
    ctx.fill();
  }
  // patitas
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 3;
  for (const dx of [-8, 8]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx, cy + 32);
    ctx.lineTo(cx + dx, cy + 40);
    ctx.stroke();
  }
}

/** Caballero oscuro: gremlin con yelmo de visera, armadura morada oscura y escudo al frente */
function drawDarkKnight(ctx, U) {
  const cx = 82,
    cy = 96;
  // cuerpo con armadura
  U.glossyEllipse(ctx, cx + 4, cy + 22, 42, 32, 0x6f63a8, { lw: 4.5 });
  // cinturón dorado
  ctx.fillStyle = '#F2C14E';
  ctx.fillRect(cx - 34, cy + 30, 76, 7);
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(cx - 34, cy + 30, 76, 7);
  ctx.strokeStyle = 'rgba(200,190,255,0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx + 4, cy + 18, 30, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();
  // cara morada asomando del yelmo
  U.glossyEllipse(ctx, cx, cy - 22, 44, 39, 0xa274e6, { lw: 4 });
  U.drawEyes(ctx, cx - 8, cy - 24, 19, { look: -1, mood: 'angry', iris: '#B8E986' });
  teeth(ctx, cx - 8, cy - 2, 6);
  // yelmo: casquete + visera levantada + penacho
  ctx.beginPath();
  ctx.moveTo(cx - 44, cy - 34);
  ctx.bezierCurveTo(cx - 44, cy - 84, cx + 46, cy - 84, cx + 46, cy - 34);
  ctx.lineTo(cx + 36, cy - 30);
  ctx.bezierCurveTo(cx + 30, cy - 66, cx - 30, cy - 66, cx - 34, cy - 30);
  ctx.closePath();
  const hg = ctx.createLinearGradient(0, cy - 84, 0, cy - 30);
  hg.addColorStop(0, '#8C82B8');
  hg.addColorStop(1, '#3E3466');
  ctx.fillStyle = hg;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  U.roundRect(ctx, cx - 40, cy - 78, 82, 14, 7);
  ctx.fillStyle = '#5B4F8A';
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx + 4, cy - 82);
  ctx.quadraticCurveTo(cx + 30, cy - 106, cx + 54, cy - 84);
  ctx.quadraticCurveTo(cx + 32, cy - 92, cx + 10, cy - 76);
  ctx.closePath();
  ctx.fillStyle = '#B388FF';
  ctx.fill();
  ctx.stroke();
  // escudo al frente (izquierda)
  ctx.beginPath();
  ctx.moveTo(cx - 44, cy - 14);
  ctx.lineTo(cx - 12, cy - 6);
  ctx.lineTo(cx - 14, cy + 30);
  ctx.quadraticCurveTo(cx - 24, cy + 52, cx - 42, cy + 60);
  ctx.quadraticCurveTo(cx - 62, cy + 46, cx - 68, cy + 22);
  ctx.lineTo(cx - 70, cy - 10);
  ctx.closePath();
  const sg = ctx.createLinearGradient(cx - 70, 0, cx - 12, 0);
  sg.addColorStop(0, '#7A6FB0');
  sg.addColorStop(0.5, '#4E4482');
  sg.addColorStop(1, '#2E2756');
  ctx.fillStyle = sg;
  ctx.fill();
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.fillStyle = '#B388FF';
  starAt(ctx, cx - 40, cy + 18, 11, 5);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx - 56, cy + 2, 5, 14, 0.2, 0, Math.PI * 2);
  ctx.fill();
}

/** Brujo de las sombras: gremlin con capucha y túnica con ribete dorado y orbe mágico */
function drawWarlock(ctx, U) {
  const cx = 82,
    cy = 92;
  // túnica
  ctx.beginPath();
  ctx.moveTo(cx - 40, cy);
  ctx.quadraticCurveTo(cx - 54, cy + 40, cx - 50, cy + 56);
  ctx.lineTo(cx + 52, cy + 56);
  ctx.quadraticCurveTo(cx + 56, cy + 40, cx + 42, cy);
  ctx.closePath();
  const tg = ctx.createLinearGradient(cx - 50, 0, cx + 50, 0);
  tg.addColorStop(0, '#7A4CC4');
  tg.addColorStop(1, '#3E2378');
  ctx.fillStyle = tg;
  ctx.fill();
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.strokeStyle = '#F2C14E';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - 48, cy + 52);
  ctx.lineTo(cx + 50, cy + 52);
  ctx.stroke();
  // cara
  U.glossyEllipse(ctx, cx, cy - 18, 36, 34, 0x9c6ade, { lw: 4 });
  U.drawEyes(ctx, cx - 8, cy - 20, 16, { look: -1, mood: 'angry', iris: '#FFD54F' });
  teeth(ctx, cx - 8, cy - 2, 6);
  // capucha con cuernecitos que asoman
  hornPair(ctx, U, cx, cy - 30, 46, 0x9c6ade);
  ctx.beginPath();
  ctx.moveTo(cx - 48, cy + 6);
  ctx.bezierCurveTo(cx - 56, cy - 70, cx + 58, cy - 70, cx + 48, cy + 6);
  ctx.lineTo(cx + 34, cy + 2);
  ctx.bezierCurveTo(cx + 40, cy - 48, cx - 40, cy - 48, cx - 34, cy + 2);
  ctx.closePath();
  const hg = ctx.createLinearGradient(0, cy - 70, 0, cy);
  hg.addColorStop(0, '#6E43B8');
  hg.addColorStop(1, '#3A2070');
  ctx.fillStyle = hg;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.strokeStyle = '#F2C14E';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 34, cy + 2);
  ctx.bezierCurveTo(cx - 40, cy - 48, cx + 40, cy - 48, cx + 34, cy + 2);
  ctx.stroke();
  // orbe mágico en las manos (al frente, abajo-izquierda)
  glow(ctx, cx - 30, cy + 28, 34, 0xb388ff, 0.9);
  U.glossyEllipse(ctx, cx - 30, cy + 28, 15, 15, 0x9f7bff, { lw: 3.5 });
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx - 30, cy + 28, 8, 0, Math.PI * 1.3);
  ctx.stroke();
  for (const [dx, dy] of [
    [-50, 4],
    [-14, 6],
    [-44, 48],
  ]) {
    ctx.fillStyle = '#FFFFFF';
    starAt(ctx, cx + dx, cy + dy, 4, 1.6, 4);
    ctx.fill();
  }
  // manitas
  U.glossyEllipse(ctx, cx - 46, cy + 32, 8, 7, 0x9c6ade, { lw: 3, shine: false });
  U.glossyEllipse(ctx, cx - 14, cy + 34, 8, 7, 0x9c6ade, { lw: 3, shine: false });
}

/**
 * Lienzo 160×200: el dibujo (pensado en 160×160) se amplía `k` veces desde el centro de abajo para que el
 * cuerpo ocupe casi todo el ancho (Enemy.fitSprite escala por el ANCHO de la textura, igual que el arte de
 * Higgsfield, que llena el ancho); la parte de arriba sobrante deja sitio a cuernos, cascos y penachos.
 */
const enemyTex = (fn, k = 1.3, dx = 0) => (scene, key, U) =>
  U.canvasTex(scene, key, S, 200, (ctx) => {
    ctx.translate(S / 2, 200);
    ctx.scale(k, k);
    ctx.translate(-S / 2 + dx, -S);
    fn(ctx, U);
  });

// ===========================================================================
// Efectos y decorado
// ===========================================================================

function drawBoneTex(ctx, w, h) {
  // hueso horizontal de dibujos: barra con dos "bolas" en cada extremo
  const r = h * 0.3;
  ctx.fillStyle = '#F4EEDC';
  ctx.strokeStyle = OUT;
  ctx.lineWidth = Math.max(3, h * 0.09);
  const shape = () => {
    ctx.beginPath();
    ctx.rect(r * 1.4, h * 0.3, w - r * 2.8, h * 0.4);
    for (const x of [r * 1.1, w - r * 1.1]) {
      ctx.moveTo(x + r, h * 0.3);
      ctx.arc(x, h * 0.3, r, 0, Math.PI * 2);
      ctx.moveTo(x + r, h * 0.7);
      ctx.arc(x, h * 0.7, r, 0, Math.PI * 2);
    }
  };
  shape();
  ctx.stroke();
  shape();
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(0.6, '#EEE6CF');
  g.addColorStop(1, '#C9BB98');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillRect(r * 1.6, h * 0.34, w - r * 3.2, h * 0.07);
}

const FX = {
  fx_w7_bone: (scene, key, U) => U.canvasTex(scene, key, 240, 44, (ctx) => drawBoneTex(ctx, 240, 44)),
  fx_w7_bone_sq: (scene, key, U) =>
    U.canvasTex(scene, key, 64, 64, (ctx) => {
      // dos huesos cruzados en un cuadrado de musgo
      U.roundRect(ctx, 3, 3, 58, 58, 10);
      ctx.fillStyle = '#4C3E78';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = OUT;
      ctx.stroke();
      for (const a of [0.78, -0.78]) {
        ctx.save();
        ctx.translate(32, 32);
        ctx.rotate(a);
        ctx.translate(-30, -9);
        drawBoneTex(ctx, 60, 18);
        ctx.restore();
      }
    }),
  fx_w7_bonepile: (scene, key, U) =>
    U.canvasTex(scene, key, 160, 160, (ctx) => {
      // esqueleto desmontado: montoncito de huesos con la calavera encima (ojos en espiral: ¡mareado!)
      const bones = [
        [40, 128, 0.2],
        [86, 132, -0.25],
        [64, 118, 1.2],
        [108, 122, 0.6],
      ];
      for (const [x, y, a] of bones) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(a);
        ctx.translate(-30, -9);
        drawBoneTex(ctx, 60, 18);
        ctx.restore();
      }
      U.glossyEllipse(ctx, 76, 100, 30, 27, 0xf7f1e1, { lw: 4 });
      ctx.strokeStyle = '#3A2A55';
      ctx.lineWidth = 3;
      for (const ex of [64, 88]) {
        ctx.beginPath();
        for (let a = 0; a < Math.PI * 4; a += 0.3) ctx.lineTo(ex + Math.cos(a) * a * 1.1, 98 + Math.sin(a) * a * 1.1);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(76, 112, 6, 0.2, Math.PI - 0.2);
      ctx.stroke();
      // casco caído al lado
      ctx.beginPath();
      ctx.moveTo(110, 140);
      ctx.bezierCurveTo(112, 108, 150, 108, 152, 140);
      ctx.closePath();
      ctx.fillStyle = '#F2B829';
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = OUT;
      ctx.stroke();
    }),
  fx_w7_platform: (scene, key, U) =>
    U.canvasTex(scene, key, 256, 48, (ctx) => {
      // losa de cristal de sombra con runas brillantes (plataforma que desaparece)
      U.roundRect(ctx, 3, 3, 250, 42, 14);
      const g = ctx.createLinearGradient(0, 0, 0, 48);
      g.addColorStop(0, '#B79CFF');
      g.addColorStop(0.45, '#7A55D6');
      g.addColorStop(1, '#3E2690');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = OUT;
      ctx.stroke();
      ctx.save();
      U.roundRect(ctx, 3, 3, 250, 42, 14);
      ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(10, 8, 236, 7);
      for (let i = 0; i < 5; i++) {
        const x = 30 + i * 49;
        glow(ctx, x, 27, 16, 0x7df9ff, 0.7);
        ctx.fillStyle = '#E0FFFF';
        starAt(ctx, x, 27, 7, 3, 4);
        ctx.fill();
      }
      ctx.restore();
    }),
  fx_w7_portal: (scene, key, U) =>
    U.canvasTex(scene, key, 160, 160, (ctx) => {
      // portal mágico: anillo brillante con remolino interior (se gira por código)
      glow(ctx, 80, 80, 80, 0xb388ff, 0.6);
      ctx.save();
      ctx.translate(80, 80);
      const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 56);
      g.addColorStop(0, '#FFFFFF');
      g.addColorStop(0.25, '#C9B3FF');
      g.addColorStop(0.7, '#5A2DB8');
      g.addColorStop(1, '#22105A');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineCap = 'round';
      for (let k = 0; k < 3; k++) {
        ctx.lineWidth = 4 - k;
        ctx.beginPath();
        for (let a = 0; a < Math.PI * 3.2; a += 0.1) {
          const r = 4 + a * 5;
          const x = Math.cos(a + (k * Math.PI * 2) / 3) * r,
            y = Math.sin(a + (k * Math.PI * 2) / 3) * r;
          if (a === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.lineWidth = 9;
      ctx.strokeStyle = '#E8DAFF';
      ctx.beginPath();
      ctx.arc(0, 0, 60, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.strokeStyle = OUT;
      ctx.beginPath();
      ctx.arc(0, 0, 65, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.fillStyle = i % 2 ? '#7DF9FF' : '#FFD36E';
        starAt(ctx, Math.cos(a) * 60, Math.sin(a) * 60, 6, 2.5, 4);
        ctx.fill();
      }
      ctx.restore();
    }),
  fx_w7_dark: (scene, key, U) =>
    U.canvasTex(scene, key, 512, 512, (ctx) => {
      // máscara de la linterna: centro transparente, borde del color de la oscuridad (opaco)
      ctx.fillStyle = 'rgb(11,6,32)';
      ctx.fillRect(0, 0, 512, 512);
      ctx.globalCompositeOperation = 'destination-out';
      const g = ctx.createRadialGradient(256, 256, 0, 256, 256, 250);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.55, 'rgba(0,0,0,1)');
      g.addColorStop(0.8, 'rgba(0,0,0,0.55)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(256, 256, 252, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }),
  fx_w7_lightrim: (scene, key, U) =>
    U.canvasTex(scene, key, 256, 256, (ctx) => {
      // anillo cálido de luz de linterna (se suma por encima de la oscuridad)
      const g = ctx.createRadialGradient(128, 128, 60, 128, 128, 128);
      g.addColorStop(0, 'rgba(255,230,160,0)');
      g.addColorStop(0.75, 'rgba(255,220,140,0.28)');
      g.addColorStop(1, 'rgba(255,220,140,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
    }),
  fx_w7_eyes: (scene, key, U) =>
    U.canvasTex(scene, key, 64, 32, (ctx) => {
      for (const x of [20, 44]) {
        glow(ctx, x, 16, 14, 0xfff59d, 0.8);
        ctx.fillStyle = '#FFFDE7';
        ctx.beginPath();
        ctx.ellipse(x, 16, 6, 7.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3B2A6B';
        ctx.beginPath();
        ctx.arc(x - 1.5, 17, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }),
  fx_w7_shield: (scene, key, U) =>
    U.canvasTex(scene, key, 72, 144, (ctx) => {
      // arco de energía de sombra (escudo mágico del caballero, delante de él)
      glow(ctx, 40, 72, 60, 0x9f7bff, 0.45, 1.4);
      ctx.lineCap = 'round';
      for (const [lw, c] of [
        [16, 'rgba(98,60,200,0.65)'],
        [9, 'rgba(179,136,255,0.95)'],
        [3, 'rgba(255,255,255,0.95)'],
      ]) {
        ctx.lineWidth = lw;
        ctx.strokeStyle = c;
        ctx.beginPath();
        ctx.arc(110, 72, 92, Math.PI * 0.72, Math.PI * 1.28);
        ctx.stroke();
      }
      for (let i = 0; i < 4; i++) {
        const a = Math.PI * (0.78 + i * 0.15);
        ctx.fillStyle = '#FFFFFF';
        starAt(ctx, 110 + Math.cos(a) * 92, 72 + Math.sin(a) * 92, 5, 2, 4);
        ctx.fill();
      }
    }),
  fx_w7_barrier: (scene, key, U) =>
    U.canvasTex(scene, key, 96, 96, (ctx) => {
      // muro de sombra del brujo: niebla violeta oscura con runas
      U.roundRect(ctx, 4, 4, 88, 88, 16);
      const g = ctx.createLinearGradient(0, 0, 0, 96);
      g.addColorStop(0, 'rgba(120,80,220,0.92)');
      g.addColorStop(1, 'rgba(40,16,100,0.92)');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.save();
      ctx.clip();
      for (let i = 0; i < 6; i++) glow(ctx, 16 + i * 14, 20 + ((i * 37) % 60), 22, 0xc9b3ff, 0.35);
      ctx.fillStyle = 'rgba(125,249,255,0.85)';
      starAt(ctx, 48, 48, 16, 6, 4);
      ctx.fill();
      ctx.restore();
      U.roundRect(ctx, 4, 4, 88, 88, 16);
      ctx.lineWidth = 6;
      ctx.strokeStyle = OUT;
      ctx.stroke();
      U.roundRect(ctx, 10, 10, 76, 76, 11);
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(220,200,255,0.8)';
      ctx.stroke();
    }),
  fx_w7_swirl: (scene, key, U) =>
    U.canvasTex(scene, key, 64, 64, (ctx) => {
      ctx.strokeStyle = 'rgba(200,230,255,0.9)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 3; a += 0.12) {
        const r = 2 + a * 3.2;
        const x = 32 + Math.cos(a) * r,
          y = 32 + Math.sin(a) * r;
        if (a === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }),
  fx_w7_mote: (scene, key, U) =>
    U.canvasTex(scene, key, 32, 32, (ctx) => {
      glow(ctx, 16, 16, 16, 0xffffff, 0.9);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(16, 16, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }),
  fx_w7_rune: (scene, key, U) =>
    U.canvasTex(scene, key, 48, 48, (ctx) => {
      glow(ctx, 24, 24, 24, 0xd1a8ff, 0.8);
      ctx.fillStyle = '#FFFFFF';
      starAt(ctx, 24, 24, 14, 4, 4);
      ctx.fill();
    }),
  fx_w7_arrow: (scene, key, U) =>
    U.canvasTex(scene, key, 48, 48, (ctx) => {
      // flecha hacia arriba (zona antigravedad)
      ctx.fillStyle = 'rgba(210,235,255,0.9)';
      ctx.beginPath();
      ctx.moveTo(24, 4);
      ctx.lineTo(44, 26);
      ctx.lineTo(31, 26);
      ctx.lineTo(31, 44);
      ctx.lineTo(17, 44);
      ctx.lineTo(17, 26);
      ctx.lineTo(4, 26);
      ctx.closePath();
      ctx.fill();
    }),
  fx_w7_column: (scene, key, U) =>
    U.canvasTex(scene, key, 64, 256, (ctx) => {
      // columna de luz de la zona antigravedad (se estira al tamaño de la zona)
      const g = ctx.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, 'rgba(160,220,255,0.05)');
      g.addColorStop(0.5, 'rgba(150,170,255,0.22)');
      g.addColorStop(1, 'rgba(179,136,255,0.38)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 256);
      const h = ctx.createLinearGradient(0, 0, 64, 0);
      h.addColorStop(0, 'rgba(255,255,255,0.25)');
      h.addColorStop(0.15, 'rgba(255,255,255,0)');
      h.addColorStop(0.85, 'rgba(255,255,255,0)');
      h.addColorStop(1, 'rgba(255,255,255,0.25)');
      ctx.fillStyle = h;
      ctx.fillRect(0, 0, 64, 256);
    }),
  // ------------------------------------------------------------------ decorado
  fx_w7_prop_lamp: (scene, key, U) =>
    U.canvasTex(scene, key, 100, 240, (ctx) => {
      // farola de hierro con farolillo encendido
      glow(ctx, 50, 52, 50, 0xffd36e, 0.6);
      ctx.fillStyle = '#2A1F4D';
      ctx.fillRect(45, 70, 10, 166);
      ctx.fillRect(30, 226, 40, 12);
      ctx.strokeStyle = '#2A1F4D';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(62, 92, 14, Math.PI, Math.PI * 1.6);
      ctx.stroke();
      ctx.fillStyle = '#3B2D66';
      ctx.beginPath();
      ctx.moveTo(30, 32);
      ctx.lineTo(70, 32);
      ctx.lineTo(50, 14);
      ctx.fill();
      U.roundRect(ctx, 34, 32, 32, 40, 6);
      ctx.fillStyle = '#FFE08A';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#2A1F4D';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(50, 32);
      ctx.lineTo(50, 72);
      ctx.stroke();
    }),
  fx_w7_prop_tomb: (scene, key, U) => U.canvasTex(scene, key, 120, 130, (ctx) => tombstone(ctx, 60, 126, 70, 100, { seed: 3 })),
  fx_w7_prop_mushroom: (scene, key, U) =>
    U.canvasTex(scene, key, 220, 150, (ctx) => {
      glowMushroom(ctx, 80, 146, 60, 0x7df9ff);
      glowMushroom(ctx, 132, 146, 42, 0xff8ad8);
      glowMushroom(ctx, 160, 146, 26, 0xb388ff);
    }),
  fx_w7_prop_tree: (scene, key, U) =>
    U.canvasTex(scene, key, 300, 400, (ctx) => {
      ctx.save();
      ctx.translate(-650, -500);
      twistedTree(ctx, U, 800, 900, 400, '#1C1240', 777, { light: 'rgba(179,136,255,0.55)', lean: 20 });
      ctx.restore();
      glowMushroom(ctx, 110, 396, 26, 0x7df9ff);
      glowMushroom(ctx, 196, 396, 20, 0xff8ad8);
    }),
  fx_w7_prop_crystal: (scene, key, U) =>
    U.canvasTex(scene, key, 200, 200, (ctx) => {
      crystal(ctx, 100, 196, 34, 120, 0xb388ff);
      crystal(ctx, 70, 196, 22, 70, 0x7df9ff, -0.3);
      crystal(ctx, 132, 196, 24, 80, 0xff8ad8, 0.3);
    }),
  fx_w7_prop_fence: (scene, key, U) =>
    U.canvasTex(scene, key, 200, 100, (ctx) => {
      ctx.strokeStyle = '#2A1F4D';
      ctx.fillStyle = '#2A1F4D';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, 50);
      ctx.lineTo(200, 50);
      ctx.moveTo(0, 80);
      ctx.lineTo(200, 80);
      ctx.stroke();
      for (let x = 10; x < 200; x += 30) {
        ctx.fillRect(x - 3, 22, 6, 78);
        starAt(ctx, x, 18, 8, 3.5, 4);
        ctx.fill();
      }
    }),
};

// ===========================================================================
// Registro (clave → generador)
// ===========================================================================
const bg = (fn) => (scene, key, U) => U.canvasTex(scene, key, W, H, (ctx) => fn(ctx, U));

export default {
  // miniatura del mapa / fondo por defecto del mundo (el arte de Higgsfield ya lo sustituye)
  bg_world7: bg(drawPalace),
  bg_w7_forest: bg(drawForest),
  bg_w7_castle: bg(drawCastle),
  bg_w7_graveyard: bg(drawGraveyard),
  bg_w7_tower: bg(drawTower),
  bg_w7_palace: bg(drawPalace),
  enemy_ghost: enemyTex(drawGhost, 1.45),
  enemy_skeleton: enemyTex(drawSkeleton, 1.3),
  enemy_bat: enemyTex(drawBat, 1.0),
  enemy_darkknight: enemyTex(drawDarkKnight, 1.22, 4),
  enemy_warlock: enemyTex(drawWarlock, 1.32, -2),
  ...FX,
};

// Texturas procedurales del MUNDO 8 — Galaxia Multiplicadora (dueño: agente world8).
// Estilo "glossy cartoon" (degradados, luz de borde, contorno grueso oscuro, ojos grandes) para que
// encajen con el arte de Higgsfield. REGLA: cada generador solo se ejecuta si la clave NO llegó en
// assets/manifest.json; cuando llegue la imagen con la MISMA clave, la sustituye sin tocar código.
//
// Claves:
//   Fondos 1600×900 (parallax 16:9): bg_world8 (miniatura del mapa), bg_w8_meteors (Planeta de los
//     Meteoritos), bg_w8_station (Estación Espacial), bg_w8_moon (Luna Cristalina), bg_w8_robot
//     (Planeta Robot), bg_w8_core (Núcleo Galáctico).
//   Suelos 256×160 tileables (borde superior en y≈24): ground_w8_moon (roca lunar), ground_w8_metal
//     (cubierta metálica), ground_w8_crystal (luna de cristal).
//   Enemigos (retrato, mirando al frente): enemy_robotscout, enemy_alien, enemy_armoredrobot,
//     enemy_drone, enemy_giantalien.
//   Atrezo/efectos: fx_w8_platform, fx_w8_thruster, fx_w8_field, fx_w8_generator(+_cracked1/2),
//     fx_w8_magnet(+_cracked1/2), fx_w8_obstacle, fx_w8_hub, fx_w8_meteor, fx_w8_star, fx_w8_streak,
//     fx_w8_scan, fx_w8_armor, fx_w8_aura.

// ---------------------------------------------------------------------------
// Ayudas de dibujo propias del mundo 8
// ---------------------------------------------------------------------------
const TAU = Math.PI * 2;

function rgba(col, a) {
  // acepta '#RRGGBB' o 'rgb(r,g,b)' (lo que devuelve U.shade)
  const m = /rgb\((\d+),(\d+),(\d+)\)/.exec(col);
  if (m) return `rgba(${m[1]},${m[2]},${m[3]},${a})`;
  const n = parseInt(String(col).replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Cielo espacial: degradado + nebulosas suaves (modo 'lighter') + estrellas con destellos */
function spaceSky(ctx, W, H, R, o) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  o.sky.forEach((c, i) => g.addColorStop(i / (o.sky.length - 1), c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const n of o.nebulae || []) {
    // cada nebulosa = varias manchas radiales superpuestas (aspecto pintado a pincel)
    for (let k = 0; k < (n.blobs || 9); k++) {
      const x = n.x * W + (R() - 0.5) * n.r * W * 1.4;
      const y = n.y * H + (R() - 0.5) * n.r * H * 0.9;
      const r = n.r * W * (0.35 + R() * 0.6);
      const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, rgba(n.color, n.a ?? 0.22));
      rg.addColorStop(0.5, rgba(n.color, (n.a ?? 0.22) * 0.45));
      rg.addColorStop(1, rgba(n.color, 0));
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * (0.5 + R() * 0.4), R() * Math.PI, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
  // estrellas
  const n = o.stars ?? 320;
  for (let i = 0; i < n; i++) {
    const x = R() * W,
      y = R() * H * (o.starMaxY ?? 0.8);
    const r = R() < 0.92 ? 0.6 + R() * 1.3 : 1.8 + R() * 1.4;
    ctx.fillStyle = `rgba(255,255,255,${0.35 + R() * 0.65})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    if (r > 2) sparkle(ctx, x, y, r * 4, R() < 0.5 ? '#FFFFFF' : '#FFF3B0');
  }
}

/** Destello en cruz (estrella brillante) */
function sparkle(ctx, x, y, s, color = '#FFFFFF') {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const rg = ctx.createRadialGradient(x, y, 0, x, y, s);
  rg.addColorStop(0, rgba(color, 0.9));
  rg.addColorStop(0.25, rgba(color, 0.25));
  rg.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.arc(x, y, s, 0, TAU);
  ctx.fill();
  ctx.fillStyle = rgba(color, 0.9);
  for (const [w, h] of [
    [s * 0.12, s],
    [s, s * 0.12],
  ]) {
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/** Planeta pintado: degradado, bandas, cráteres, sombra del terminador, atmósfera y anillo opcional */
function planet(ctx, U, x, y, r, o) {
  const base = U.toNum(o.color);
  ctx.save();
  // halo de atmósfera
  const halo = ctx.createRadialGradient(x, y, r * 0.9, x, y, r * 1.45);
  halo.addColorStop(0, rgba(o.glow || U.shade(base, 0.4), 0.45));
  halo.addColorStop(1, rgba(o.glow || U.shade(base, 0.4), 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, r * 1.45, 0, TAU);
  ctx.fill();
  if (o.ring) drawRing(ctx, U, x, y, r, o, 'back');
  // cuerpo
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.1, x, y, r * 1.05);
  g.addColorStop(0, U.shade(base, 0.5));
  g.addColorStop(0.5, U.hex(base));
  g.addColorStop(1, U.shade(base, -0.45));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  const R = U.rng(o.seed || 3);
  if (o.bands) {
    for (let i = 0; i < 7; i++) {
      const by = y - r + (i + 0.5) * ((2 * r) / 7) + (R() - 0.5) * r * 0.1;
      ctx.fillStyle = rgba(o.bands[i % o.bands.length], 0.35);
      ctx.beginPath();
      ctx.ellipse(x, by, r * 1.2, r * (0.06 + R() * 0.07), (o.tilt || 0) * 0.5, 0, TAU);
      ctx.fill();
    }
  }
  if (o.craters) {
    for (let i = 0; i < o.craters; i++) {
      const a = R() * TAU,
        d = R() * r * 0.8;
      const cx = x + Math.cos(a) * d,
        cy = y + Math.sin(a) * d,
        cr = r * (0.06 + R() * 0.12);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, cr, cr * 0.8, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = Math.max(1, cr * 0.2);
      ctx.beginPath();
      ctx.ellipse(cx, cy, cr, cr * 0.8, 0, Math.PI * 0.1, Math.PI * 0.9);
      ctx.stroke();
    }
  }
  if (o.continents) {
    ctx.fillStyle = rgba(o.continents, 0.85);
    for (let i = 0; i < 5; i++) {
      const cx = x + (R() - 0.5) * r * 1.4,
        cy = y + (R() - 0.5) * r * 1.2;
      ctx.beginPath();
      for (let k = 0; k <= 10; k++) {
        const a = (k / 10) * TAU;
        const rr = r * (0.18 + R() * 0.16);
        const px = cx + Math.cos(a) * rr,
          py = cy + Math.sin(a) * rr * 0.8;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
  }
  // sombra del terminador (abajo-derecha)
  const sh = ctx.createRadialGradient(x - r * 0.5, y - r * 0.5, r * 0.6, x - r * 0.3, y - r * 0.3, r * 1.9);
  sh.addColorStop(0, 'rgba(10,0,40,0)');
  sh.addColorStop(1, 'rgba(10,0,40,0.65)');
  ctx.fillStyle = sh;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  // luz de borde
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = r * 0.06;
  ctx.beginPath();
  ctx.arc(x + r * 0.03, y + r * 0.03, r * 0.96, Math.PI * 1.05, Math.PI * 1.55);
  ctx.stroke();
  ctx.restore();
  ctx.lineWidth = Math.max(2, r * 0.035);
  ctx.strokeStyle = rgba('#140A30', 0.55);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.stroke();
  if (o.ring) drawRing(ctx, U, x, y, r, o, 'front');
  ctx.restore();
}

function drawRing(ctx, U, x, y, r, o, part) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(o.tilt ?? -0.25);
  ctx.beginPath();
  if (part === 'back') ctx.rect(-r * 2.4, -r * 2, r * 4.8, r * 2);
  else ctx.rect(-r * 2.4, 0, r * 4.8, r * 2);
  ctx.clip();
  for (const [k, a, w] of [
    [1.85, 0.55, 0.12],
    [1.6, 0.8, 0.1],
    [1.38, 0.45, 0.06],
  ]) {
    ctx.strokeStyle = rgba(o.ring, a);
    ctx.lineWidth = r * w;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * k, r * k * 0.24, 0, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

/** Estela de cometa/meteorito de fondo (cabeza brillante + cola degradada) */
function comet(ctx, x, y, len, ang, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createLinearGradient(-len, 0, 0, 0);
  g.addColorStop(0, rgba(color, 0));
  g.addColorStop(0.7, rgba(color, 0.35));
  g.addColorStop(1, rgba('#FFFFFF', 0.95));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-len, 0);
  ctx.quadraticCurveTo(-len * 0.3, -len * 0.07, 0, -len * 0.05);
  ctx.arc(0, 0, len * 0.05, -Math.PI / 2, Math.PI / 2);
  ctx.quadraticCurveTo(-len * 0.3, len * 0.07, -len, 0);
  ctx.fill();
  const h = ctx.createRadialGradient(0, 0, 0, 0, 0, len * 0.14);
  h.addColorStop(0, 'rgba(255,255,255,0.95)');
  h.addColorStop(0.4, rgba(color, 0.6));
  h.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = h;
  ctx.beginPath();
  ctx.arc(0, 0, len * 0.14, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** Cordillera rocosa con picos irregulares, luz de borde arriba y sombreado vertical */
function ridge(ctx, W, H, R, o) {
  const pts = [];
  const step = o.step || 40;
  for (let x = -step; x <= W + step; x += step) {
    const n = Math.sin(x * (o.freq || 0.004) + (o.phase || 0)) * 0.5 + Math.sin(x * (o.freq || 0.004) * 2.7 + 1.3) * 0.3;
    let y = o.y + n * o.amp + (R() - 0.5) * (o.jag ?? 24);
    if (o.peaks && R() < o.peaks) y -= o.amp * (0.6 + R() * 0.8);
    pts.push([x, y]);
  }
  ctx.beginPath();
  ctx.moveTo(-step, H);
  pts.forEach(([x, y]) => ctx.lineTo(x, y));
  ctx.lineTo(W + step, H);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, o.y - o.amp * 1.5, 0, o.y + (o.depth || 300));
  g.addColorStop(0, o.top);
  g.addColorStop(1, o.bottom);
  ctx.fillStyle = g;
  ctx.fill();
  if (o.outline) {
    ctx.lineWidth = o.lw || 4;
    ctx.strokeStyle = o.outline;
    ctx.stroke();
  }
  // luz de borde en las crestas
  ctx.save();
  ctx.strokeStyle = o.rim || 'rgba(255,255,255,0.25)';
  ctx.lineWidth = o.rimW || 3;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y + 3) : ctx.moveTo(x, y + 3)));
  ctx.stroke();
  ctx.restore();
  return pts;
}

/** Cráter elíptico en el suelo (borde claro, fondo oscuro) */
function crater(ctx, x, y, rx, color = '#000000') {
  const ry = rx * 0.32;
  ctx.fillStyle = rgba(color, 0.28);
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y + ry * 0.15, rx * 0.78, ry * 0.65, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = Math.max(2, rx * 0.08);
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, Math.PI * 0.05, Math.PI * 0.95);
  ctx.stroke();
}

/** Racimo de cristales brillantes (luna cristalina, núcleo) */
function crystals(ctx, U, x, y, s, color, R) {
  const c = U.toNum(color);
  const n = 3 + Math.floor(R() * 3);
  for (let i = 0; i < n; i++) {
    const ang = -Math.PI / 2 + (i - (n - 1) / 2) * 0.38 + (R() - 0.5) * 0.2;
    const h = s * (0.6 + R() * 0.7) * (i === Math.floor(n / 2) ? 1.3 : 1);
    const w = s * (0.18 + R() * 0.1);
    ctx.save();
    ctx.translate(x + (i - (n - 1) / 2) * w * 0.9, y);
    ctx.rotate(ang + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(-w, 0);
    ctx.lineTo(-w, -h * 0.75);
    ctx.lineTo(0, -h);
    ctx.lineTo(w, -h * 0.75);
    ctx.lineTo(w, 0);
    ctx.closePath();
    const g = ctx.createLinearGradient(-w, 0, w, 0);
    g.addColorStop(0, U.shade(c, 0.55));
    g.addColorStop(0.5, U.hex(c));
    g.addColorStop(1, U.shade(c, -0.3));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = Math.max(2, s * 0.05);
    ctx.strokeStyle = U.shade(c, -0.6);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.moveTo(-w * 0.55, -h * 0.1);
    ctx.lineTo(-w * 0.55, -h * 0.7);
    ctx.lineTo(-w * 0.1, -h * 0.82);
    ctx.lineTo(-w * 0.1, -h * 0.15);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // brillo mágico alrededor
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const rg = ctx.createRadialGradient(x, y - s * 0.4, 0, x, y - s * 0.4, s * 1.3);
  rg.addColorStop(0, rgba(U.hex(c), 0.35));
  rg.addColorStop(1, rgba(U.hex(c), 0));
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.arc(x, y - s * 0.4, s * 1.3, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** Engranaje (planeta robot) */
function gear(ctx, U, x, y, r, teeth, color, rot = 0) {
  const c = U.toNum(color);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < teeth * 2; i++) {
    const a0 = (i / (teeth * 2)) * TAU;
    const a1 = ((i + 1) / (teeth * 2)) * TAU;
    const rr = i % 2 === 0 ? r : r * 0.82;
    ctx.lineTo(Math.cos(a0) * rr, Math.sin(a0) * rr);
    ctx.lineTo(Math.cos(a1) * rr, Math.sin(a1) * rr);
  }
  ctx.closePath();
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
  g.addColorStop(0, U.shade(c, 0.45));
  g.addColorStop(1, U.shade(c, -0.35));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = Math.max(3, r * 0.06);
  ctx.strokeStyle = U.shade(c, -0.65);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.5, 0, TAU);
  ctx.strokeStyle = U.shade(c, -0.4);
  ctx.lineWidth = r * 0.08;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.18, 0, TAU);
  ctx.fillStyle = U.shade(c, -0.55);
  ctx.fill();
  ctx.restore();
}

/** Luces de neón (puntos brillantes) */
function glowDot(ctx, x, y, r, color) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.25, rgba(color, 0.8));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 3, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** Contorno grueso + relleno con degradado vertical para formas de cuerpo (robots, trajes) */
function fillShape(ctx, U, path, color, { lw = 6, outline = null, light = 0.4, dark = -0.35, y0 = 0, y1 = 100 } = {}) {
  const c = U.toNum(color);
  path();
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, U.shade(c, light));
  g.addColorStop(0.55, U.hex(c));
  g.addColorStop(1, U.shade(c, dark));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = outline || U.shade(c, -0.65);
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/** Brillo especular (óvalo blanco translúcido) */
function shine(ctx, x, y, rx, ry, rot = -0.5, a = 0.55) {
  ctx.fillStyle = `rgba(255,255,255,${a})`;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
  ctx.fill();
}

/** Ojo grande expresivo (blanco + iris + pupila + dos brillos) */
function bigEye(ctx, x, y, r, iris = '#3D7BFF', { lid = 0, look = 0.15 } = {}) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(1, '#DCE6F2');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.14);
  ctx.strokeStyle = '#1E1B2E';
  ctx.stroke();
  ctx.clip();
  const ix = x + r * look,
    iy = y + r * 0.08;
  const ig = ctx.createRadialGradient(ix, iy - r * 0.2, r * 0.05, ix, iy, r * 0.62);
  ig.addColorStop(0, '#FFFFFF');
  ig.addColorStop(0.25, iris);
  ig.addColorStop(1, '#0B1240');
  ctx.fillStyle = ig;
  ctx.beginPath();
  ctx.arc(ix, iy, r * 0.6, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#0B0B1A';
  ctx.beginPath();
  ctx.arc(ix, iy, r * 0.3, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(ix - r * 0.2, iy - r * 0.24, r * 0.16, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ix + r * 0.16, iy + r * 0.16, r * 0.07, 0, TAU);
  ctx.fill();
  if (lid > 0) {
    ctx.fillStyle = '#5BB04A';
    ctx.fillRect(x - r, y - r, r * 2, r * 2 * lid);
  }
  ctx.restore();
}

/** Sonrisa simple con contorno */
function smile(ctx, x, y, w, open = false) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#1E1B2E';
  ctx.lineWidth = Math.max(3, w * 0.14);
  ctx.beginPath();
  if (open) {
    ctx.moveTo(x - w / 2, y);
    ctx.quadraticCurveTo(x, y + w * 0.9, x + w / 2, y);
    ctx.closePath();
    ctx.fillStyle = '#5A1A2E';
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FF7A9A';
    ctx.beginPath();
    ctx.ellipse(x, y + w * 0.38, w * 0.22, w * 0.12, 0, 0, TAU);
    ctx.fill();
  } else {
    ctx.moveTo(x - w / 2, y);
    ctx.quadraticCurveTo(x, y + w * 0.55, x + w / 2, y);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Fondos de escenario
// ---------------------------------------------------------------------------
const W = 1600,
  H = 900;

/** Planeta de los Meteoritos: cielo de nebulosas, planeta con anillos, lluvia de cometas, cráteres */
function drawMeteors(ctx, U, seed = 81) {
  const R = U.rng(seed);
  spaceSky(ctx, W, H, R, {
    sky: ['#0B0830', '#2A1460', '#5B2A86', '#C1608A'],
    nebulae: [
      { x: 0.12, y: 0.18, r: 0.16, color: '#FF4FA3', a: 0.2 },
      { x: 0.62, y: 0.12, r: 0.2, color: '#4FD8FF', a: 0.16 },
      { x: 0.88, y: 0.32, r: 0.14, color: '#7CFF8E', a: 0.12 },
      { x: 0.35, y: 0.42, r: 0.18, color: '#B26BFF', a: 0.14 },
    ],
    stars: 340,
  });
  planet(ctx, U, 470, 250, 125, { color: 0xf3d3a8, bands: ['#C98C5A', '#FFF1D6', '#A8735A', '#E8B98A'], ring: '#F7E7C8', tilt: -0.28, seed: 4, glow: '#FFE6C7' });
  planet(ctx, U, 1350, 150, 38, { color: 0x7fd6ff, craters: 4, seed: 9 });
  planet(ctx, U, 1080, 330, 18, { color: 0xff8a65, seed: 12 });
  // cometas de colores cayendo
  const cols = ['#FF7A3D', '#5BD6FF', '#FFE45C', '#FF5FA2', '#8CFF6B'];
  for (let i = 0; i < 9; i++) comet(ctx, 650 + R() * 900, 60 + R() * 300, 90 + R() * 120, 2.5 + (R() - 0.5) * 0.2, cols[i % cols.length]);
  // cordilleras lejanas violetas
  ridge(ctx, W, H, R, { y: 520, amp: 60, top: '#8C6CC8', bottom: '#4A2F7A', jag: 30, peaks: 0.18, freq: 0.006, rim: 'rgba(255,200,255,0.35)' });
  ridge(ctx, W, H, R, { y: 590, amp: 45, top: '#A0704E', bottom: '#5C3A3A', jag: 26, peaks: 0.12, freq: 0.009, phase: 2, outline: 'rgba(40,15,30,0.5)', rim: 'rgba(255,214,170,0.5)' });
  // llanura anaranjada con cráteres
  const g = ctx.createLinearGradient(0, 640, 0, H);
  g.addColorStop(0, '#D9925A');
  g.addColorStop(1, '#8A4E33');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, 660);
  for (let x = 0; x <= W; x += 40) ctx.lineTo(x, 650 + Math.sin(x * 0.01) * 10 + (R() - 0.5) * 6);
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 9; i++) crater(ctx, R() * W, 690 + R() * 120, 40 + R() * 70, '#4A2416');
  // rocas en primer plano a los lados y cristales
  for (const [x, s] of [
    [80, 1.2],
    [1520, 1.4],
    [300, 0.7],
    [1280, 0.8],
  ]) {
    ctx.save();
    ctx.translate(x, 700);
    ctx.scale(s, s);
    fillShape(
      ctx,
      U,
      () => {
        ctx.beginPath();
        ctx.moveTo(-90, 40);
        ctx.lineTo(-70, -40);
        ctx.lineTo(-30, -90);
        ctx.lineTo(10, -70);
        ctx.lineTo(50, -110);
        ctx.lineTo(80, -30);
        ctx.lineTo(95, 40);
        ctx.closePath();
      },
      0xa86a48,
      { lw: 5, y0: -110, y1: 40 },
    );
    ctx.restore();
  }
  crystals(ctx, U, 230, 735, 50, 0x7ffcff, R);
  crystals(ctx, U, 1390, 720, 44, 0xff7ae0, R);
  crystals(ctx, U, 760, 700, 26, 0x9dff7a, R);
}

/** Estación Espacial: ventanales con nebulosa, pasarelas, paneles y luces cian */
function drawStation(ctx, U, seed = 82) {
  const R = U.rng(seed);
  // pared interior
  const wall = ctx.createLinearGradient(0, 0, 0, H);
  wall.addColorStop(0, '#3B3550');
  wall.addColorStop(1, '#6F5A64');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, W, H);
  // ventanales (espacio detrás)
  const wins = [
    [120, 90, 420, 440],
    [590, 70, 440, 470],
    [1080, 90, 400, 440],
  ];
  for (const [x, y, w, h] of wins) {
    ctx.save();
    U.roundRect(ctx, x, y, w, h, 60);
    ctx.clip();
    const sky = ctx.createRadialGradient(x + w / 2, y + h / 2, 10, x + w / 2, y + h / 2, w);
    sky.addColorStop(0, '#5A2E8C');
    sky.addColorStop(1, '#0B0A2A');
    ctx.fillStyle = sky;
    ctx.fillRect(x, y, w, h);
    ctx.translate(x, y);
    spaceSky(ctx, w, h, R, {
      sky: ['rgba(0,0,0,0)', 'rgba(0,0,0,0)'],
      nebulae: [
        { x: 0.5, y: 0.45, r: 0.35, color: '#FF5FA2', a: 0.22 },
        { x: 0.3, y: 0.7, r: 0.3, color: '#4FD8FF', a: 0.18 },
        { x: 0.75, y: 0.3, r: 0.25, color: '#FFB347', a: 0.14 },
      ],
      stars: 70,
      starMaxY: 1,
    });
    ctx.restore();
    // marco metálico grueso con remaches
    ctx.lineWidth = 26;
    ctx.strokeStyle = '#8D8496';
    U.roundRect(ctx, x, y, w, h, 60);
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#2A2436';
    U.roundRect(ctx, x - 13, y - 13, w + 26, h + 26, 70);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 4;
    U.roundRect(ctx, x - 6, y - 6, w + 12, h + 12, 64);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const t = i / 8;
      glowDot(ctx, x + w * t + w / 16, y + h + 2, 3, '#5CF2FF');
    }
  }
  // planeta visto por la ventana central
  planet(ctx, U, 700, 330, 62, { color: 0x4fa3ff, continents: '#5FD068', seed: 5, glow: '#9FD8FF' });
  // columnas entre ventanas
  for (const x of [565, 1055]) {
    fillShape(
      ctx,
      U,
      () => {
        ctx.beginPath();
        ctx.rect(x - 22, 0, 44, 620);
      },
      0x7a6f86,
      { lw: 5, y0: 0, y1: 620, light: 0.2 },
    );
    for (let y = 60; y < 600; y += 90) glowDot(ctx, x, y, 3.5, '#5CF2FF');
  }
  // techo
  fillShape(
    ctx,
    U,
    () => {
      ctx.beginPath();
      ctx.rect(-10, -10, W + 20, 60);
    },
    0x4a4258,
    { lw: 6, y0: 0, y1: 60 },
  );
  // pasarela con barandilla al fondo
  ctx.fillStyle = '#5A5068';
  ctx.fillRect(0, 560, W, 60);
  ctx.strokeStyle = '#2A2436';
  ctx.lineWidth = 5;
  ctx.strokeRect(-5, 560, W + 10, 60);
  ctx.strokeStyle = '#A99FB4';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, 520);
  ctx.lineTo(W, 520);
  ctx.stroke();
  for (let x = 20; x < W; x += 70) {
    ctx.beginPath();
    ctx.moveTo(x, 520);
    ctx.lineTo(x, 560);
    ctx.stroke();
  }
  for (let x = 40; x < W; x += 160) {
    ctx.fillStyle = '#4BE3F0';
    U.roundRect(ctx, x, 578, 80, 10, 5);
    ctx.fill();
    glowDot(ctx, x + 40, 583, 6, '#4BE3F0');
  }
  // suelo de paneles (se verá parte por encima del suelo del juego)
  const fl = ctx.createLinearGradient(0, 620, 0, H);
  fl.addColorStop(0, '#B6A6A2');
  fl.addColorStop(1, '#7C6C6E');
  ctx.fillStyle = fl;
  ctx.fillRect(0, 620, W, H - 620);
  ctx.strokeStyle = 'rgba(40,30,40,0.45)';
  ctx.lineWidth = 3;
  for (let y = 650; y < H; y += 50) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  for (let x = -400; x < W + 400; x += 140) {
    ctx.beginPath();
    ctx.moveTo(W / 2 + (x - W / 2) * 0.4, 620);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  // maquinaria lateral
  for (const [x, flip] of [
    [1500, 1],
    [70, -1],
  ]) {
    ctx.save();
    ctx.translate(x, 0);
    ctx.scale(flip, 1);
    fillShape(
      ctx,
      U,
      () => {
        ctx.beginPath();
        U.roundRect(ctx, -80, 150, 170, 470, 30);
      },
      0x9a8c94,
      { lw: 6, y0: 150, y1: 620 },
    );
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = '#2A2436';
      U.roundRect(ctx, -50, 200 + i * 95, 110, 60, 12);
      ctx.fill();
      glowDot(ctx, -20, 230 + i * 95, 5, i % 2 ? '#FFB347' : '#5CF2FF');
      glowDot(ctx, 20, 230 + i * 95, 4, '#7CFF8E');
    }
    ctx.restore();
  }
}

/** Luna Cristalina: suelo lila, racimos de cristales de colores, la Tierra al fondo */
function drawMoon(ctx, U, seed = 83) {
  const R = U.rng(seed);
  spaceSky(ctx, W, H, R, {
    sky: ['#070A2A', '#1C1F5E', '#3D2C7A', '#7A5CB0'],
    nebulae: [
      { x: 0.7, y: 0.2, r: 0.22, color: '#FF8A3D', a: 0.14 },
      { x: 0.25, y: 0.3, r: 0.2, color: '#5A7CFF', a: 0.18 },
      { x: 0.5, y: 0.5, r: 0.25, color: '#C25BFF', a: 0.12 },
    ],
    stars: 380,
  });
  planet(ctx, U, 330, 190, 95, { color: 0x3c8dff, continents: '#4FC05A', seed: 21, glow: '#9FD0FF' });
  // nubes de la Tierra
  ctx.save();
  ctx.beginPath();
  ctx.arc(330, 190, 95, 0, TAU);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.ellipse(270 + R() * 120, 130 + R() * 120, 40, 9, R() - 0.5, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  ridge(ctx, W, H, R, { y: 560, amp: 50, top: '#B9B1E6', bottom: '#6D63A8', jag: 20, peaks: 0.12, freq: 0.005, rim: 'rgba(255,255,255,0.6)', outline: 'rgba(40,30,80,0.4)' });
  const g = ctx.createLinearGradient(0, 610, 0, H);
  g.addColorStop(0, '#D7D0F2');
  g.addColorStop(1, '#9A8FCB');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, 630);
  for (let x = 0; x <= W; x += 40) ctx.lineTo(x, 620 + Math.sin(x * 0.008 + 1) * 12);
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 8; i++) crater(ctx, R() * W, 670 + R() * 140, 30 + R() * 60, '#4E4590');
  const cols = [0xff9ef0, 0x7ff0ff, 0xb08cff, 0xfff07a, 0x8affc1];
  for (let i = 0; i < 16; i++) {
    const x = R() * W;
    const y = 600 + R() * 120;
    crystals(ctx, U, x, y, 22 + R() * 40, cols[i % cols.length], R);
  }
  crystals(ctx, U, 60, 760, 90, 0xff9ef0, R);
  crystals(ctx, U, 1540, 770, 100, 0x7ff0ff, R);
}

/** Planeta Robot: cúpula enorme de engranajes, tuberías y torres con luces, cielo verde azulado */
function drawRobot(ctx, U, seed = 84) {
  const R = U.rng(seed);
  spaceSky(ctx, W, H, R, {
    sky: ['#0A2A35', '#1D5960', '#3E8A7E', '#9AD3B0'],
    nebulae: [
      { x: 0.2, y: 0.2, r: 0.22, color: '#5CFFB0', a: 0.12 },
      { x: 0.75, y: 0.18, r: 0.2, color: '#4FA8FF', a: 0.14 },
    ],
    stars: 220,
  });
  // galaxias espirales pequeñas
  for (const [x, y, s] of [
    [1180, 120, 40],
    [300, 160, 28],
  ]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 2; k++) {
      ctx.rotate(Math.PI);
      ctx.strokeStyle = 'rgba(220,255,250,0.5)';
      ctx.lineWidth = s * 0.12;
      ctx.beginPath();
      for (let t = 0; t < 3.5; t += 0.1) ctx.lineTo(Math.cos(t) * t * s * 0.3, Math.sin(t) * t * s * 0.15);
      ctx.stroke();
    }
    glowDot(ctx, 0, 0, s * 0.15, '#FFFFFF');
    ctx.restore();
  }
  planet(ctx, U, 1420, 260, 36, { color: 0xffb35c, bands: ['#C9703A', '#FFE0A8'], seed: 33 });
  planet(ctx, U, 130, 320, 22, { color: 0xc58cff, seed: 34 });
  // cúpula metálica
  ctx.save();
  fillShape(
    ctx,
    U,
    () => {
      ctx.beginPath();
      ctx.ellipse(800, 640, 560, 300, 0, Math.PI, TAU);
      ctx.closePath();
    },
    0x8fa6b8,
    { lw: 7, y0: 340, y1: 640, light: 0.35 },
  );
  ctx.restore();
  gear(ctx, U, 560, 470, 95, 14, 0xc7924e, 0.2);
  gear(ctx, U, 1010, 450, 120, 16, 0xb98a4f, 0.1);
  gear(ctx, U, 800, 560, 70, 12, 0xd8a85e, 0.4);
  gear(ctx, U, 1230, 560, 60, 10, 0xc7924e, 0.3);
  // tuberías de cobre
  ctx.lineCap = 'round';
  for (const pts of [
    [
      [380, 560],
      [380, 420],
      [470, 380],
      [640, 380],
    ],
    [
      [1180, 600],
      [1180, 430],
      [1300, 400],
    ],
  ]) {
    for (const [lw, col] of [
      [30, '#4A2A16'],
      [22, '#C9773E'],
      [8, 'rgba(255,220,180,0.6)'],
    ]) {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
  }
  // torres con luces de neón
  const neon = ['#5CF2FF', '#FF5FA2', '#7CFF8E', '#FFE45C', '#B388FF'];
  for (let i = 0; i < 9; i++) {
    const x = 470 + i * 85 + (R() - 0.5) * 30;
    const h = 120 + R() * 150;
    const w = 34 + R() * 20;
    const top = 470 - h * 0.4 - R() * 40;
    fillShape(
      ctx,
      U,
      () => {
        ctx.beginPath();
        U.roundRect(ctx, x - w / 2, top, w, h, 10);
      },
      0x6f8ea6,
      { lw: 5, y0: top, y1: top + h },
    );
    for (let k = 0; k < 4; k++) {
      ctx.fillStyle = neon[(i + k) % neon.length];
      U.roundRect(ctx, x - w * 0.3, top + 14 + k * 20, w * 0.6, 8, 4);
      ctx.fill();
    }
    glowDot(ctx, x, top + 30, 8, neon[i % neon.length]);
    ctx.strokeStyle = '#2A3A48';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, top - 30);
    ctx.stroke();
    glowDot(ctx, x, top - 32, 4, '#FF5252');
  }
  // antena parabólica
  ctx.save();
  ctx.translate(1120, 330);
  ctx.rotate(-0.5);
  fillShape(
    ctx,
    U,
    () => {
      ctx.beginPath();
      ctx.ellipse(0, 0, 50, 24, 0, 0, Math.PI);
      ctx.closePath();
    },
    0xd0dae2,
    { lw: 5, y0: -10, y1: 24 },
  );
  ctx.restore();
  // bruma de la atmósfera: aleja la cúpula para que la fortaleza del juego destaque delante
  const haze = ctx.createLinearGradient(0, 300, 0, 640);
  haze.addColorStop(0, 'rgba(70,150,140,0.15)');
  haze.addColorStop(1, 'rgba(120,190,170,0.55)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, 300, W, 340);
  // suelo de placas
  const fl = ctx.createLinearGradient(0, 630, 0, H);
  fl.addColorStop(0, '#C9B48E');
  fl.addColorStop(1, '#8C7656');
  ctx.fillStyle = fl;
  ctx.fillRect(0, 630, W, H - 630);
  ctx.strokeStyle = 'rgba(60,40,20,0.4)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 636);
  ctx.lineTo(W, 636);
  ctx.stroke();
  for (let x = 0; x < W; x += 180) {
    ctx.beginPath();
    ctx.moveTo(x, 636);
    ctx.lineTo(x - 60, H);
    ctx.stroke();
  }
}

/** Núcleo Galáctico: remolino de energía brillante, islas flotantes, cristales y polvo de estrellas */
function drawCore(ctx, U, seed = 85) {
  const R = U.rng(seed);
  spaceSky(ctx, W, H, R, {
    sky: ['#06041E', '#1A0B45', '#3A1460', '#14335A'],
    nebulae: [
      { x: 0.2, y: 0.25, r: 0.2, color: '#FF4FA3', a: 0.2 },
      { x: 0.8, y: 0.25, r: 0.2, color: '#4FD8FF', a: 0.18 },
      { x: 0.5, y: 0.6, r: 0.25, color: '#7CFF8E', a: 0.1 },
      { x: 0.45, y: 0.15, r: 0.2, color: '#FFB347', a: 0.12 },
    ],
    stars: 420,
  });
  // remolino central
  ctx.save();
  ctx.translate(800, 330);
  ctx.globalCompositeOperation = 'lighter';
  const core = ctx.createRadialGradient(0, 0, 0, 0, 0, 260);
  core.addColorStop(0, 'rgba(255,255,240,1)');
  core.addColorStop(0.15, 'rgba(255,220,120,0.9)');
  core.addColorStop(0.45, 'rgba(255,120,60,0.35)');
  core.addColorStop(1, 'rgba(255,80,160,0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.ellipse(0, 0, 300, 200, 0, 0, TAU);
  ctx.fill();
  const cols = ['#FFE07A', '#FF8A3D', '#FF5FA2', '#7FE8FF'];
  for (let arm = 0; arm < 4; arm++) {
    ctx.strokeStyle = rgba(cols[arm], 0.55);
    for (let k = 0; k < 3; k++) {
      ctx.lineWidth = 14 - k * 4;
      ctx.beginPath();
      for (let t = 0.2; t < 4.2; t += 0.05) {
        const a = t + (arm * TAU) / 4 + k * 0.08;
        const rr = 18 * t * t + 10;
        ctx.lineTo(Math.cos(a) * rr * 1.35, Math.sin(a) * rr * 0.55);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
  // islas flotantes con cristales y luces
  const isle = (x, y, s, col) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    fillShape(
      ctx,
      U,
      () => {
        ctx.beginPath();
        ctx.moveTo(-90, 0);
        ctx.quadraticCurveTo(-80, -20, -40, -22);
        ctx.lineTo(60, -24);
        ctx.quadraticCurveTo(95, -18, 92, 2);
        ctx.lineTo(40, 40);
        ctx.lineTo(10, 95);
        ctx.lineTo(-20, 50);
        ctx.lineTo(-60, 30);
        ctx.closePath();
      },
      0x6a4a6e,
      { lw: 6, y0: -24, y1: 95 },
    );
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(0, -20, 88, 12, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    crystals(ctx, U, x - 30 * s, y - 22 * s, 30 * s, 0x7ff0ff, R);
    glowDot(ctx, x + 40 * s, y - 28 * s, 4 * s, '#FFE45C');
  };
  isle(250, 380, 1.3, '#4FA86A');
  isle(1350, 360, 1.2, '#5F9A6E');
  isle(540, 230, 0.6, '#6CB07A');
  isle(1110, 210, 0.7, '#6CB07A');
  isle(120, 170, 0.5, '#6CB07A');
  isle(1500, 140, 0.55, '#6CB07A');
  // rocas flotando
  for (let i = 0; i < 14; i++) {
    const x = 300 + R() * 1000,
      y = 420 + R() * 120,
      r = 6 + R() * 12;
    U.glossyEllipse(ctx, x, y, r, r * 0.8, 0x6a4a6e, { lw: 2 });
  }
  // suelo: camino de luz entre rocas
  ridge(ctx, W, H, R, { y: 600, amp: 30, top: '#4A3A66', bottom: '#20183A', jag: 18, freq: 0.01, rim: 'rgba(200,180,255,0.5)' });
  const g = ctx.createLinearGradient(0, 640, 0, H);
  g.addColorStop(0, '#3A5A4E');
  g.addColorStop(1, '#1E2E30');
  ctx.fillStyle = g;
  ctx.fillRect(0, 650, W, H - 650);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = 'rgba(255,230,140,0.45)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(0, 760);
  for (let x = 0; x <= W; x += 50) ctx.lineTo(x, 720 + Math.sin(x * 0.006) * 30);
  ctx.stroke();
  for (let i = 0; i < 40; i++) glowDot(ctx, R() * W, 660 + R() * 200, 1.5 + R() * 2, R() < 0.5 ? '#FFE45C' : '#7FE8FF');
  ctx.restore();
  crystals(ctx, U, 70, 720, 80, 0xff7ae0, R);
  crystals(ctx, U, 1530, 730, 90, 0x7ff0ff, R);
}

/** Miniatura del mapa (bg_world8): composición de todo el mundo */
function drawWorldThumb(ctx, U) {
  drawMeteors(ctx, U, 88);
  // brillo del núcleo galáctico a lo lejos (todo el mundo en una imagen)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(1250, 300, 0, 1250, 300, 180);
  g.addColorStop(0, 'rgba(255,240,180,0.7)');
  g.addColorStop(1, 'rgba(255,120,200,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(1250, 300, 180, 0, TAU);
  ctx.fill();
  ctx.restore();
}

const bg = (fn) => (scene, key, U) => U.canvasTex(scene, key, W, H, (ctx) => fn(ctx, U));

// ---------------------------------------------------------------------------
// Suelos (256×160, tileables; el borde superior queda en y≈24 = GROUND_Y)
// ---------------------------------------------------------------------------
function groundTex(kind) {
  return (scene, key, U) =>
    U.canvasTex(scene, key, 256, 160, (ctx) => {
      const Wg = 256,
        Hg = 160;
      const R = U.rng(kind === 'metal' ? 801 : kind === 'crystal' ? 803 : 802);
      if (kind === 'metal') {
        // cubierta metálica: placas remachadas con franja de luz
        const g = ctx.createLinearGradient(0, 20, 0, Hg);
        g.addColorStop(0, '#6F7C92');
        g.addColorStop(1, '#2F3648');
        ctx.fillStyle = g;
        ctx.fillRect(0, 18, Wg, Hg - 18);
        ctx.strokeStyle = 'rgba(15,20,35,0.6)';
        ctx.lineWidth = 3;
        for (const x of [0, 128, 256]) {
          ctx.beginPath();
          ctx.moveTo(x, 26);
          ctx.lineTo(x, Hg);
          ctx.stroke();
        }
        for (const y of [80, 130]) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(Wg, y);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        for (const x of [0, 128]) ctx.fillRect(x + 4, 30, 120, 6);
        for (const x of [12, 116, 140, 244]) {
          for (const y of [40, 92, 142]) {
            ctx.fillStyle = '#1F2433';
            ctx.beginPath();
            ctx.arc(x, y, 4, 0, TAU);
            ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.45)';
            ctx.beginPath();
            ctx.arc(x - 1, y - 1, 1.6, 0, TAU);
            ctx.fill();
          }
        }
        // rejilla de ventilación
        ctx.fillStyle = '#1F2433';
        U.roundRect(ctx, 40, 100, 50, 18, 5);
        ctx.fill();
        ctx.strokeStyle = '#59647A';
        ctx.lineWidth = 2;
        for (let x = 46; x < 88; x += 7) {
          ctx.beginPath();
          ctx.moveTo(x, 102);
          ctx.lineTo(x, 116);
          ctx.stroke();
        }
        // borde superior: placa clara con franja cian
        const t = ctx.createLinearGradient(0, 0, 0, 26);
        t.addColorStop(0, '#E3EAF5');
        t.addColorStop(1, '#8E9BB3');
        ctx.fillStyle = t;
        ctx.fillRect(0, 0, Wg, 24);
        ctx.fillStyle = '#3A435A';
        ctx.fillRect(0, 22, Wg, 4);
        ctx.fillStyle = '#4BE3F0';
        ctx.fillRect(0, 10, Wg, 4);
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.fillRect(0, 10, Wg, 1.5);
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.fillRect(0, 0, Wg, 3);
        return;
      }
      const crystal = kind === 'crystal';
      const g = ctx.createLinearGradient(0, 18, 0, Hg);
      g.addColorStop(0, crystal ? '#9C8FD0' : '#8A93B5');
      g.addColorStop(1, crystal ? '#4A3F7E' : '#3E4466');
      ctx.fillStyle = g;
      ctx.fillRect(0, 18, Wg, Hg - 18);
      // cráteres y piedras (repetidos en los bordes para que sea tileable)
      for (let k = 0; k < 14; k++) {
        const x = R() * Wg,
          y = 45 + R() * 100,
          r = 4 + R() * 12;
        for (const dx of [-Wg, 0, Wg]) {
          ctx.fillStyle = 'rgba(20,20,50,0.35)';
          ctx.beginPath();
          ctx.ellipse(x + dx, y, r * 1.4, r * 0.7, 0, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.25)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(x + dx, y, r * 1.4, r * 0.7, 0, Math.PI * 0.1, Math.PI * 0.9);
          ctx.stroke();
        }
      }
      if (crystal) {
        for (let k = 0; k < 6; k++) {
          const x = R() * Wg,
            y = 60 + R() * 90;
          const col = ['#FF9EF0', '#7FF0FF', '#FFF07A'][k % 3];
          for (const dx of [-Wg, 0, Wg]) {
            ctx.fillStyle = col;
            ctx.beginPath();
            ctx.moveTo(x + dx - 5, y + 6);
            ctx.lineTo(x + dx, y - 9);
            ctx.lineTo(x + dx + 5, y + 6);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = 'rgba(40,20,80,0.6)';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
        }
      } else {
        // vetas de energía (cian)
        ctx.save();
        ctx.strokeStyle = '#64FFDA';
        ctx.shadowColor = '#64FFDA';
        ctx.shadowBlur = 6;
        ctx.lineWidth = 2;
        for (let k = 0; k < 2; k++) {
          let x = 30 + R() * 180,
            y = 70 + R() * 60;
          ctx.beginPath();
          ctx.moveTo(x, y);
          for (let s = 0; s < 4; s++) {
            x += 8 + R() * 12;
            y += (R() - 0.5) * 14;
            ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
        ctx.restore();
      }
      // capa superior ondulada (polvo lunar claro)
      ctx.fillStyle = crystal ? '#D9D2F7' : '#C9D1EA';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (let x = 0; x <= Wg; x += 4) ctx.lineTo(x, 22 + Math.sin((x / Wg) * Math.PI * 4) * 3 + Math.sin((x / Wg) * Math.PI * 10) * 1.5);
      ctx.lineTo(Wg, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = crystal ? '#F4F0FF' : '#EEF2FF';
      ctx.fillRect(0, 0, Wg, 6);
      ctx.strokeStyle = crystal ? '#7D6FC0' : '#7D8AB0';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let x = 0; x <= Wg; x += 4) {
        const y = 22 + Math.sin((x / Wg) * Math.PI * 4) * 3 + Math.sin((x / Wg) * Math.PI * 10) * 1.5;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    });
}

// ---------------------------------------------------------------------------
// Enemigos (dibujos de respaldo con el mismo diseño que el arte de Higgsfield)
// ---------------------------------------------------------------------------

/** Robot explorador: cuerpo redondeado verde azulado sobre dos ruedas, gran ojo-cámara y antena */
function drawRobotScout(ctx, U) {
  const cx = 100;
  // sombra
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(cx, 228, 70, 9, 0, 0, TAU);
  ctx.fill();
  // ruedas
  for (const x of [52, 148]) {
    U.glossyEllipse(ctx, x, 196, 28, 30, 0x2a3540, { lw: 6 });
    U.glossyEllipse(ctx, x, 196, 14, 15, 0x9fb7c8, { lw: 4 });
    ctx.fillStyle = '#2A3540';
    ctx.beginPath();
    ctx.arc(x, 196, 5, 0, TAU);
    ctx.fill();
  }
  // antena
  ctx.strokeStyle = '#2B3A46';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(62, 70);
  ctx.lineTo(48, 22);
  ctx.stroke();
  ctx.strokeStyle = '#B8C7D3';
  ctx.lineWidth = 3;
  ctx.stroke();
  glowDot(ctx, 47, 20, 6, '#FFE45C');
  U.glossyEllipse(ctx, 47, 20, 8, 8, 0xffe45c, { lw: 3 });
  // cuerpo
  fillShape(
    ctx,
    U,
    () => {
      ctx.beginPath();
      U.roundRect(ctx, 34, 56, 132, 140, 56);
    },
    0x2a9cb0,
    { lw: 7, y0: 56, y1: 196, light: 0.45 },
  );
  // panel blanco frontal
  fillShape(
    ctx,
    U,
    () => {
      ctx.beginPath();
      ctx.ellipse(cx, 108, 60, 50, 0, 0, TAU);
    },
    0xeaf2f7,
    { lw: 5, y0: 58, y1: 158, light: 0.6, outline: '#1E4A56' },
  );
  // ojo-cámara
  U.glossyEllipse(ctx, cx + 6, 110, 40, 40, 0x6a7680, { lw: 6 });
  U.glossyEllipse(ctx, cx + 6, 110, 31, 31, 0xff8a1e, { lw: 4 });
  bigEye(ctx, cx + 6, 110, 22, '#2F6BFF', { look: 0.1 });
  // boca sonriente
  smile(ctx, cx, 168, 30);
  // luces laterales
  glowDot(ctx, 46, 140, 4, '#FF5252');
  glowDot(ctx, 154, 140, 4, '#7CFF8E');
  shine(ctx, 62, 82, 18, 9, -0.6, 0.5);
}

/** Alienígena: cabeza verde con tres ojos y antenas, orejas puntiagudas, traje espacial turquesa */
function drawAlien(ctx, U, { giant = false } = {}) {
  const cx = 100;
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(cx, 232, giant ? 80 : 56, 9, 0, 0, TAU);
  ctx.fill();
  const green = 0x7ed321;
  if (giant) {
    // cuerpo grande y blandito
    for (const sx of [-1, 1]) {
      // piernas
      U.glossyEllipse(ctx, cx + sx * 40, 212, 26, 20, 0x5fae1b, { lw: 6 });
    }
    U.glossyEllipse(ctx, cx, 150, 86, 78, green, { lw: 7 });
    U.glossyEllipse(ctx, cx, 168, 54, 48, 0xbff28a, { lw: 0, rim: false });
    // brazos
    U.glossyEllipse(ctx, cx - 82, 140, 18, 34, 0x6cc11e, { lw: 6 });
    U.glossyEllipse(ctx, cx + 84, 150, 18, 32, 0x6cc11e, { lw: 6 });
    // cúpula con mini alien
    ctx.save();
    ctx.globalAlpha = 0.9;
    U.glossyEllipse(ctx, cx, 64, 26, 24, 0xbff2ff, { lw: 4 });
    ctx.restore();
    U.glossyEllipse(ctx, cx, 70, 12, 11, green, { lw: 3 });
  } else {
    // traje
    fillShape(
      ctx,
      U,
      () => {
        ctx.beginPath();
        U.roundRect(ctx, 52, 150, 96, 70, 30);
      },
      0x1fb5b0,
      { lw: 6, y0: 150, y1: 220, light: 0.4 },
    );
    // botas
    for (const x of [72, 128]) U.glossyEllipse(ctx, x, 222, 20, 10, 0xff8a1e, { lw: 4 });
    // panel del pecho
    ctx.fillStyle = '#1E4A56';
    U.roundRect(ctx, 80, 172, 40, 22, 6);
    ctx.fill();
    glowDot(ctx, 90, 183, 3, '#FF5252');
    glowDot(ctx, 100, 183, 3, '#FFE45C');
    glowDot(ctx, 110, 183, 3, '#7CFF8E');
    // cuello naranja
    fillShape(
      ctx,
      U,
      () => {
        ctx.beginPath();
        ctx.ellipse(cx, 152, 44, 12, 0, 0, TAU);
      },
      0xff8a1e,
      { lw: 5, y0: 140, y1: 164 },
    );
    // brazos
    U.glossyEllipse(ctx, 46, 178, 13, 22, 0x1fb5b0, { lw: 5 });
    U.glossyEllipse(ctx, 154, 178, 13, 22, 0x1fb5b0, { lw: 5 });
  }
  const headY = giant ? 128 : 96;
  const hr = giant ? 0 : 58;
  // antenas
  const ay = giant ? 84 : headY - hr + 8;
  for (const sx of [-1, 1]) {
    ctx.strokeStyle = '#3E7A12';
    ctx.lineWidth = giant ? 7 : 6;
    ctx.beginPath();
    ctx.moveTo(cx + sx * (giant ? 50 : 22), ay + 10);
    ctx.quadraticCurveTo(cx + sx * (giant ? 70 : 34), ay - 30, cx + sx * (giant ? 62 : 30), ay - 44);
    ctx.stroke();
    U.glossyEllipse(ctx, cx + sx * (giant ? 62 : 30), ay - 46, 9, 9, 0x9cf03a, { lw: 4 });
  }
  if (!giant) {
    // orejas puntiagudas
    for (const sx of [-1, 1]) {
      fillShape(
        ctx,
        U,
        () => {
          ctx.beginPath();
          ctx.moveTo(cx + sx * 50, headY - 14);
          ctx.lineTo(cx + sx * 92, headY - 30);
          ctx.lineTo(cx + sx * 54, headY + 14);
          ctx.closePath();
        },
        green,
        { lw: 5, y0: headY - 30, y1: headY + 14 },
      );
    }
    U.glossyEllipse(ctx, cx, headY, 60, 54, green, { lw: 7 });
  }
  // tres ojos
  const er = giant ? 15 : 15;
  const ey = giant ? 112 : headY - 6;
  bigEye(ctx, cx - (giant ? 34 : 30), ey + 4, er, '#3A2A10', { look: 0 });
  bigEye(ctx, cx, ey - 6, er + 2, '#3A2A10', { look: 0 });
  bigEye(ctx, cx + (giant ? 34 : 30), ey + 4, er, '#3A2A10', { look: 0 });
  // boca
  if (giant) {
    smile(ctx, cx, 150, 44, true);
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#1E1B2E';
    ctx.lineWidth = 2.5;
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.rect(cx + sx * 6 - 5, 152, 10, 11);
      ctx.fill();
      ctx.stroke();
    }
  } else smile(ctx, cx, headY + 24, 30, true);
  // mofletes
  ctx.fillStyle = 'rgba(255,120,150,0.35)';
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + sx * (giant ? 58 : 38), (giant ? 140 : headY + 18), 9, 6, 0, 0, TAU);
    ctx.fill();
  }
}

/** Robot blindado: cuerpo gris enorme con remaches, visor brillante y puños */
function drawArmoredRobot(ctx, U) {
  const cx = 110;
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(cx, 226, 86, 10, 0, 0, TAU);
  ctx.fill();
  const steel = 0x8a96a3;
  // piernas
  for (const sx of [-1, 1]) {
    fillShape(
      ctx,
      U,
      () => {
        ctx.beginPath();
        U.roundRect(ctx, cx + sx * 34 - 22, 168, 44, 50, 10);
      },
      0x6b7682,
      { lw: 6, y0: 168, y1: 218 },
    );
    fillShape(
      ctx,
      U,
      () => {
        ctx.beginPath();
        U.roundRect(ctx, cx + sx * 34 - 30, 206, 60, 20, 8);
      },
      0x55606b,
      { lw: 5, y0: 206, y1: 226 },
    );
  }
  // brazos
  for (const sx of [-1, 1]) {
    fillShape(
      ctx,
      U,
      () => {
        ctx.beginPath();
        U.roundRect(ctx, cx + sx * 88 - 20, 92, 40, 80, 16);
      },
      0x7b8794,
      { lw: 6, y0: 92, y1: 172 },
    );
    U.glossyEllipse(ctx, cx + sx * 90, 180, 24, 22, 0x6b7682, { lw: 6 });
    // hombreras
    U.glossyEllipse(ctx, cx + sx * 80, 86, 32, 26, 0x9aa6b3, { lw: 6 });
  }
  // torso
  fillShape(
    ctx,
    U,
    () => {
      ctx.beginPath();
      U.roundRect(ctx, cx - 66, 64, 132, 116, 26);
    },
    steel,
    { lw: 7, y0: 64, y1: 180, light: 0.45 },
  );
  // placas del pecho
  ctx.strokeStyle = 'rgba(30,35,45,0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, 122);
  ctx.lineTo(cx, 176);
  ctx.moveTo(cx - 60, 122);
  ctx.lineTo(cx + 60, 122);
  ctx.stroke();
  for (const [x, y] of [
    [cx - 52, 132],
    [cx + 52, 132],
    [cx - 52, 166],
    [cx + 52, 166],
    [cx - 12, 132],
    [cx + 12, 132],
  ]) {
    ctx.fillStyle = '#3B4450';
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath();
    ctx.arc(x - 1, y - 1, 1.6, 0, TAU);
    ctx.fill();
  }
  // cabeza / casco
  fillShape(
    ctx,
    U,
    () => {
      ctx.beginPath();
      U.roundRect(ctx, cx - 44, 14, 88, 70, 28);
    },
    0x9aa6b3,
    { lw: 7, y0: 14, y1: 84, light: 0.5 },
  );
  // visor
  ctx.fillStyle = '#16202C';
  U.roundRect(ctx, cx - 34, 40, 68, 22, 11);
  ctx.fill();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const vg = ctx.createLinearGradient(cx - 30, 0, cx + 30, 0);
  vg.addColorStop(0, 'rgba(80,220,255,0.3)');
  vg.addColorStop(0.5, 'rgba(120,240,255,0.95)');
  vg.addColorStop(1, 'rgba(80,220,255,0.3)');
  ctx.fillStyle = vg;
  U.roundRect(ctx, cx - 30, 45, 60, 12, 6);
  ctx.fill();
  ctx.restore();
  // ojitos enfadados en el visor
  for (const sx of [-1, 1]) {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(cx + sx * 14, 51, 6, 5, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#16202C';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx + sx * 6, 43);
    ctx.lineTo(cx + sx * 22, 46);
    ctx.stroke();
  }
  shine(ctx, cx - 26, 26, 14, 6, -0.3, 0.55);
  shine(ctx, cx - 40, 80, 18, 8, -0.4, 0.4);
}

/** Dron volador: esfera blanca con franja amarilla, gran ojo azul y cuatro hélices */
function drawDrone(ctx, U) {
  const cx = 120,
    cy = 112;
  // brazos de las hélices
  for (const [dx, dy] of [
    [-78, -50],
    [78, -50],
    [-82, 34],
    [82, 34],
  ]) {
    ctx.strokeStyle = '#2B3540';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + dx, cy + dy);
    ctx.stroke();
    ctx.strokeStyle = '#C9D3DC';
    ctx.lineWidth = 6;
    ctx.stroke();
  }
  // hélices (aros + aspas en X)
  for (const [dx, dy] of [
    [-78, -50],
    [78, -50],
    [-82, 34],
    [82, 34],
  ]) {
    const x = cx + dx,
      y = cy + dy;
    U.glossyEllipse(ctx, x, y, 34, 26, 0xdfe6ee, { lw: 5 });
    ctx.fillStyle = 'rgba(40,50,60,0.75)';
    ctx.beginPath();
    ctx.ellipse(x, y, 26, 19, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#9AA6B2';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 18, y - 13);
    ctx.lineTo(x + 18, y + 13);
    ctx.moveTo(x + 18, y - 13);
    ctx.lineTo(x - 18, y + 13);
    ctx.stroke();
    U.glossyEllipse(ctx, x, y, 6, 5, 0x8a96a3, { lw: 2 });
  }
  glowDot(ctx, cx - 112, cy - 50, 4, '#FF5252');
  glowDot(ctx, cx + 112, cy - 50, 4, '#7CFF8E');
  // cuerpo
  U.glossyEllipse(ctx, cx, cy, 62, 58, 0xf1f5f9, { lw: 7 });
  // franja amarilla
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, 62, 58, 0, 0, TAU);
  ctx.clip();
  ctx.fillStyle = '#FFC21E';
  ctx.beginPath();
  ctx.ellipse(cx, cy - 46, 70, 26, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.ellipse(cx - 20, cy - 54, 30, 7, -0.2, 0, TAU);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#2B3540';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 62, 58, 0, 0, TAU);
  ctx.stroke();
  // ojo
  U.glossyEllipse(ctx, cx, cy + 6, 34, 34, 0x9aa6b2, { lw: 5 });
  bigEye(ctx, cx, cy + 6, 26, '#2F8BFF', { look: 0.05 });
  // luces
  glowDot(ctx, cx - 30, cy + 44, 3, '#FF5252');
  glowDot(ctx, cx + 30, cy + 44, 3, '#7CFF8E');
  // sombra en el suelo (pequeña, separada)
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.beginPath();
  ctx.ellipse(cx, 214, 46, 7, 0, 0, TAU);
  ctx.fill();
}

const enemyTex = (fn, w, h) => (scene, key, U) => U.canvasTex(scene, key, w, h, (ctx) => fn(ctx, U));

// ---------------------------------------------------------------------------
// Atrezo y efectos
// ---------------------------------------------------------------------------

/** Plataforma flotante (horizontal, se estira al tamaño del bloque) */
function drawPlatform(ctx, U, w, h) {
  fillShape(
    ctx,
    U,
    () => {
      ctx.beginPath();
      U.roundRect(ctx, 3, 3, w - 6, h - 6, h * 0.4);
    },
    0x8f9db5,
    { lw: 4, y0: 3, y1: h - 3, light: 0.6, dark: -0.45 },
  );
  // franja de energía
  ctx.fillStyle = '#4BE3F0';
  U.roundRect(ctx, 14, h * 0.55, w - 28, h * 0.16, h * 0.08);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(16, h * 0.56, w - 32, 1.5);
  // remaches
  for (let x = 16; x < w - 10; x += 36) {
    ctx.fillStyle = '#3A435A';
    ctx.beginPath();
    ctx.arc(x, h * 0.3, 2.4, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(8, 6, w - 16, 2.5);
}

/** Llama del propulsor (para debajo de las plataformas) */
function drawThruster(ctx, w, h) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(120,240,255,0.95)');
  g.addColorStop(0.7, 'rgba(80,120,255,0.45)');
  g.addColorStop(1, 'rgba(80,60,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(w * 0.15, 0);
  ctx.quadraticCurveTo(w * 0.05, h * 0.5, w / 2, h);
  ctx.quadraticCurveTo(w * 0.95, h * 0.5, w * 0.85, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Muro de energía (horizontal: el bloque vertical gira el sprite 90°) */
function drawField(ctx, U, w, h) {
  ctx.save();
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(120,240,255,0.95)');
  g.addColorStop(0.2, 'rgba(60,180,255,0.45)');
  g.addColorStop(0.5, 'rgba(120,90,255,0.35)');
  g.addColorStop(0.8, 'rgba(60,180,255,0.45)');
  g.addColorStop(1, 'rgba(120,240,255,0.95)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // patrón hexagonal
  ctx.strokeStyle = 'rgba(200,250,255,0.6)';
  ctx.lineWidth = 1.5;
  const s = 9;
  for (let y = -s; y < h + s; y += s * 1.5) {
    for (let x = -s; x < w + s; x += s * Math.sqrt(3)) {
      const ox = (Math.round(y / (s * 1.5)) % 2) * ((s * Math.sqrt(3)) / 2);
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * TAU + Math.PI / 6;
        const px = x + ox + Math.cos(a) * s * 0.9,
          py = y + Math.sin(a) * s * 0.9;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }
  // rayos
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2.5;
  const R = U.rng(55);
  for (let k = 0; k < 3; k++) {
    let x = 0,
      y = h * (0.3 + R() * 0.4);
    ctx.beginPath();
    ctx.moveTo(x, y);
    while (x < w) {
      x += 10 + R() * 16;
      y = Math.max(3, Math.min(h - 3, y + (R() - 0.5) * h * 0.6));
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.fillRect(0, 0, w, 2.5);
  ctx.fillRect(0, h - 2.5, w, 2.5);
  ctx.restore();
}

/** Generador de energía (bloque cuadrado frágil con núcleo brillante); cracked = 0..2 */
function drawGenerator(ctx, U, s, cracked = 0) {
  fillShape(
    ctx,
    U,
    () => {
      ctx.beginPath();
      U.roundRect(ctx, 4, 4, s - 8, s - 8, 14);
    },
    0x5d6a80,
    { lw: 5, y0: 4, y1: s - 4, light: 0.5 },
  );
  // franjas de aviso
  ctx.save();
  U.roundRect(ctx, 10, s - 24, s - 20, 14, 5);
  ctx.clip();
  ctx.fillStyle = '#FFC21E';
  ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = '#1E1B2E';
  for (let x = -s; x < s * 2; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, s);
    ctx.lineTo(x + 8, s);
    ctx.lineTo(x + 22, s - 30);
    ctx.lineTo(x + 14, s - 30);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // núcleo
  const cx = s / 2,
    cy = s * 0.42;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, s * 0.4);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.3, 'rgba(100,240,255,0.95)');
  g.addColorStop(1, 'rgba(60,120,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.4, 0, TAU);
  ctx.fill();
  ctx.restore();
  U.glossyEllipse(ctx, cx, cy, s * 0.2, s * 0.2, 0x7ff0ff, { lw: 3 });
  ctx.strokeStyle = '#1E2A3A';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.27, 0, TAU);
  ctx.stroke();
  if (cracked) {
    ctx.strokeStyle = 'rgba(20,20,30,0.85)';
    ctx.lineWidth = 3;
    const R = U.rng(70 + cracked);
    for (let k = 0; k < cracked * 2; k++) {
      let x = R() * s,
        y = R() * s;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let i = 0; i < 4; i++) {
        x += (R() - 0.5) * 28;
        y += (R() - 0.5) * 28;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
}

/** Imán (bloque cuadrado): imán de herradura rojo/azul sobre placa metálica */
function drawMagnet(ctx, U, s, cracked = 0) {
  fillShape(
    ctx,
    U,
    () => {
      ctx.beginPath();
      U.roundRect(ctx, 4, 4, s - 8, s - 8, 12);
    },
    0x7d8ba0,
    { lw: 5, y0: 4, y1: s - 4, light: 0.5 },
  );
  const cx = s / 2;
  ctx.save();
  ctx.lineCap = 'butt';
  // herradura
  for (const [lw, col] of [
    [26, '#1E1B2E'],
    [18, '#E53935'],
  ]) {
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(cx, s * 0.52, s * 0.24, Math.PI, TAU);
    ctx.stroke();
  }
  // brazos rectos con polos
  for (const sx of [-1, 1]) {
    const x = cx + sx * s * 0.24;
    ctx.fillStyle = '#1E1B2E';
    ctx.fillRect(x - 13, s * 0.5, 26, s * 0.3);
    ctx.fillStyle = '#E53935';
    ctx.fillRect(x - 9, s * 0.52, 18, s * 0.12);
    ctx.fillStyle = sx < 0 ? '#ECEFF1' : '#ECEFF1';
    ctx.fillRect(x - 9, s * 0.64, 18, s * 0.13);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.arc(cx, s * 0.52, s * 0.24, Math.PI * 1.1, Math.PI * 1.4);
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.stroke();
  ctx.restore();
  if (cracked) {
    ctx.strokeStyle = 'rgba(20,20,30,0.85)';
    ctx.lineWidth = 3;
    const R = U.rng(90 + cracked);
    for (let k = 0; k < cracked * 2; k++) {
      let x = R() * s,
        y = R() * s;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let i = 0; i < 4; i++) {
        x += (R() - 0.5) * 26;
        y += (R() - 0.5) * 26;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
}

/** Barrera móvil (horizontal): viga metálica con franjas de peligro y luces en los extremos */
function drawObstacle(ctx, U, w, h) {
  fillShape(
    ctx,
    U,
    () => {
      ctx.beginPath();
      U.roundRect(ctx, 3, 3, w - 6, h - 6, h * 0.45);
    },
    0x6f7c92,
    { lw: 4, y0: 3, y1: h - 3, light: 0.55 },
  );
  ctx.save();
  U.roundRect(ctx, h * 0.6, h * 0.25, w - h * 1.2, h * 0.5, h * 0.2);
  ctx.clip();
  ctx.fillStyle = '#FFC21E';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#1E1B2E';
  for (let x = -h; x < w + h; x += h * 0.9) {
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x + h * 0.45, h);
    ctx.lineTo(x + h * 0.9, 0);
    ctx.lineTo(x + h * 0.45, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  glowDot(ctx, h * 0.45, h / 2, h * 0.14, '#FF5252');
  glowDot(ctx, w - h * 0.45, h / 2, h * 0.14, '#FF5252');
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(h * 0.4, 5, w - h * 0.8, 2);
}

/** Meteorito con estela de fuego; la cabeza mira a la derecha (se gira con la dirección) */
function drawMeteorFx(ctx, U, w, h) {
  const hx = w * 0.72,
    hy = h / 2,
    r = h * 0.3;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const tail = ctx.createLinearGradient(0, 0, hx, 0);
  tail.addColorStop(0, 'rgba(255,80,0,0)');
  tail.addColorStop(0.5, 'rgba(255,120,20,0.55)');
  tail.addColorStop(1, 'rgba(255,240,150,0.95)');
  ctx.fillStyle = tail;
  ctx.beginPath();
  ctx.moveTo(4, hy);
  ctx.quadraticCurveTo(hx * 0.5, hy - r * 1.5, hx, hy - r * 1.35);
  ctx.arc(hx, hy, r * 1.35, -Math.PI / 2, Math.PI / 2);
  ctx.quadraticCurveTo(hx * 0.5, hy + r * 1.5, 4, hy);
  ctx.fill();
  const halo = ctx.createRadialGradient(hx, hy, r * 0.5, hx, hy, r * 1.9);
  halo.addColorStop(0, 'rgba(255,230,120,0.9)');
  halo.addColorStop(1, 'rgba(255,100,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(hx, hy, r * 1.9, 0, TAU);
  ctx.fill();
  ctx.restore();
  // roca
  U.glossyEllipse(ctx, hx, hy, r, r * 0.92, 0xb5652d, { lw: Math.max(3, r * 0.14), outline: '#3A1A08' });
  const R = U.rng(17);
  for (let i = 0; i < 4; i++) {
    const a = R() * TAU,
      d = R() * r * 0.55;
    ctx.fillStyle = 'rgba(70,25,5,0.55)';
    ctx.beginPath();
    ctx.arc(hx + Math.cos(a) * d, hy + Math.sin(a) * d, r * (0.12 + R() * 0.12), 0, TAU);
    ctx.fill();
  }
}

/** Haz de escáner (cono) del robot explorador / dron: apunta a la derecha desde (0, h/2) */
function drawScan(ctx, w, h) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, 'rgba(255,240,120,0.75)');
  g.addColorStop(1, 'rgba(255,200,60,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, h / 2 - 3);
  ctx.lineTo(w, 0);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h / 2 + 3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Placa de blindaje (se pega al robot blindado; se cae al romperse) */
function drawArmor(ctx, U, s) {
  fillShape(
    ctx,
    U,
    () => {
      ctx.beginPath();
      ctx.moveTo(s * 0.1, s * 0.2);
      ctx.quadraticCurveTo(s * 0.5, s * 0.02, s * 0.9, s * 0.2);
      ctx.lineTo(s * 0.82, s * 0.8);
      ctx.quadraticCurveTo(s * 0.5, s * 0.98, s * 0.18, s * 0.8);
      ctx.closePath();
    },
    0xb0bccb,
    { lw: 5, y0: 0, y1: s, light: 0.6 },
  );
  ctx.fillStyle = '#3B4450';
  for (const [x, y] of [
    [0.25, 0.3],
    [0.75, 0.3],
    [0.3, 0.72],
    [0.7, 0.72],
  ]) {
    ctx.beginPath();
    ctx.arc(s * x, s * y, s * 0.04, 0, TAU);
    ctx.fill();
  }
  ctx.strokeStyle = '#64FFDA';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(s * 0.5, s * 0.25);
  ctx.lineTo(s * 0.42, s * 0.5);
  ctx.lineTo(s * 0.58, s * 0.5);
  ctx.lineTo(s * 0.5, s * 0.75);
  ctx.stroke();
  shine(ctx, s * 0.35, s * 0.28, s * 0.14, s * 0.05, -0.2, 0.55);
}

/** Aura (anillo suave) para la gravedad del alienígena gigante y el campo de los imanes */
function drawAura(ctx, s) {
  const g = ctx.createRadialGradient(s / 2, s / 2, s * 0.2, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.75, 'rgba(255,255,255,0.18)');
  g.addColorStop(0.92, 'rgba(255,255,255,0.7)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, s / 2, 0, TAU);
  ctx.fill();
}

// ---------------------------------------------------------------------------
// Registro de generadores (clave → fn(scene, key, U))
// ---------------------------------------------------------------------------
export default {
  // fondos
  bg_world8: bg(drawWorldThumb),
  bg_w8_meteors: bg((ctx, U) => drawMeteors(ctx, U)),
  bg_w8_station: bg((ctx, U) => drawStation(ctx, U)),
  bg_w8_moon: bg((ctx, U) => drawMoon(ctx, U)),
  bg_w8_robot: bg((ctx, U) => drawRobot(ctx, U)),
  bg_w8_core: bg((ctx, U) => drawCore(ctx, U)),
  // suelos
  ground_w8_moon: groundTex('moon'),
  ground_w8_metal: groundTex('metal'),
  ground_w8_crystal: groundTex('crystal'),
  // enemigos
  enemy_robotscout: enemyTex(drawRobotScout, 200, 236),
  enemy_alien: enemyTex((ctx, U) => drawAlien(ctx, U), 200, 236),
  enemy_armoredrobot: enemyTex(drawArmoredRobot, 220, 236),
  enemy_drone: enemyTex(drawDrone, 240, 224),
  enemy_giantalien: enemyTex((ctx, U) => drawAlien(ctx, U, { giant: true }), 200, 236),
  // atrezo / efectos
  fx_w8_platform: (scene, key, U) => U.canvasTex(scene, key, 256, 32, (ctx) => drawPlatform(ctx, U, 256, 32)),
  fx_w8_thruster: (scene, key) => canvasOnly(scene, key, 40, 80, (ctx) => drawThruster(ctx, 40, 80)),
  fx_w8_field: (scene, key, U) => U.canvasTex(scene, key, 256, 40, (ctx) => drawField(ctx, U, 256, 40)),
  fx_w8_generator: (scene, key, U) => U.canvasTex(scene, key, 96, 96, (ctx) => drawGenerator(ctx, U, 96, 0)),
  fx_w8_generator_cracked1: (scene, key, U) => U.canvasTex(scene, key, 96, 96, (ctx) => drawGenerator(ctx, U, 96, 1)),
  fx_w8_generator_cracked2: (scene, key, U) => U.canvasTex(scene, key, 96, 96, (ctx) => drawGenerator(ctx, U, 96, 2)),
  fx_w8_magnet: (scene, key, U) => U.canvasTex(scene, key, 96, 96, (ctx) => drawMagnet(ctx, U, 96, 0)),
  fx_w8_magnet_cracked1: (scene, key, U) => U.canvasTex(scene, key, 96, 96, (ctx) => drawMagnet(ctx, U, 96, 1)),
  fx_w8_magnet_cracked2: (scene, key, U) => U.canvasTex(scene, key, 96, 96, (ctx) => drawMagnet(ctx, U, 96, 2)),
  fx_w8_obstacle: (scene, key, U) => U.canvasTex(scene, key, 256, 36, (ctx) => drawObstacle(ctx, U, 256, 36)),
  fx_w8_hub: (scene, key, U) =>
    U.canvasTex(scene, key, 64, 64, (ctx) => {
      U.glossyEllipse(ctx, 32, 32, 26, 26, 0x8f9db5, { lw: 5 });
      U.glossyEllipse(ctx, 32, 32, 10, 10, 0xff5252, { lw: 3 });
    }),
  fx_w8_meteor: (scene, key, U) => U.canvasTex(scene, key, 192, 96, (ctx) => drawMeteorFx(ctx, U, 192, 96)),
  fx_w8_star: (scene, key) => canvasOnly(scene, key, 48, 48, (ctx) => sparkle(ctx, 24, 24, 22)),
  fx_w8_streak: (scene, key) => canvasOnly(scene, key, 160, 24, (ctx) => comet(ctx, 150, 12, 140, 0, '#9FE8FF')),
  fx_w8_scan: (scene, key) => canvasOnly(scene, key, 180, 90, (ctx) => drawScan(ctx, 180, 90)),
  fx_w8_armor: (scene, key, U) => U.canvasTex(scene, key, 64, 64, (ctx) => drawArmor(ctx, U, 64)),
  fx_w8_aura: (scene, key) => canvasOnly(scene, key, 256, 256, (ctx) => drawAura(ctx, 256)),
};

/** canvasTex sin depender de U (para generadores que no lo necesitan) */
function canvasOnly(scene, key, w, h, draw) {
  const tm = scene.textures;
  if (tm.exists(key)) return;
  const tex = tm.createCanvas(key, w, h);
  const ctx = tex.getContext();
  ctx.clearRect(0, 0, w, h);
  draw(ctx, w, h);
  tex.refresh();
}

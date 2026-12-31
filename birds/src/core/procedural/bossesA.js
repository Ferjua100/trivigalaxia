// Texturas procedurales de los JEFES A (dueño: agente bosses-a): Gólem, Reina de Hielo, Dragón de Lava y Rey.
// Estilo "glossy cartoon" como el arte de Higgsfield: degradados, luz de borde, contorno grueso oscuro y
// ojos grandes. Cada generador SOLO se ejecuta si la clave no llegó en assets/manifest.json: en cuanto
// el arte real tenga la misma clave, lo sustituye sin tocar código.
//
// Claves:
//   Cuerpos (256×256, respaldo del arte):  boss_golem(+_hurt), boss_icequeen(+_hurt), boss_lavadragon(+_hurt),
//                                           boss_armoredking(+_hurt) (variante acorazada del Rey, §9.1)
//   Capas animables de los jefes:           boss_golem_helmet, boss_golem_arm, boss_golem_chest, boss_golem_rock,
//                                           boss_golem_chunk, boss_king_shield, boss_king_shield_cracked,
//                                           boss_king_armor, boss_king_crown, boss_icequeen_crystal,
//                                           boss_lavadragon_glow
//   Efectos:                                fx_fireball, fx_icewall(+_cracked1/_cracked2), fx_scorch, fx_snowball
//
// Las capas se colocan en coordenadas de la textura del cuerpo (u,v), pensadas para el arte de
// Higgsfield; los cuerpos de respaldo siguen la misma composición (núcleo en el pecho del Gólem…).

const OUT = '#2B1D2E'; // contorno oscuro común

function stoneGrad(ctx, x0, y0, x1, y1, base, U) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, U.shade(base, 0.35));
  g.addColorStop(0.5, U.hex(base));
  g.addColorStop(1, U.shade(base, -0.4));
  return g;
}

/** Losa de piedra redondeada con musgo, grietas y brillo */
function stoneSlab(ctx, U, x, y, w, h, r, { base = 0x8d8a80, moss = true, cracks = 0, seed = 1, rune = false } = {}) {
  const rnd = U.rng(seed);
  ctx.save();
  U.roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = stoneGrad(ctx, x, y, x + w * 0.4, y + h, base, U);
  ctx.fill();
  ctx.save();
  ctx.clip();
  // vetas y manchas
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.06 + rnd() * 0.07})`;
    ctx.beginPath();
    ctx.ellipse(x + rnd() * w, y + rnd() * h, w * (0.08 + rnd() * 0.12), h * (0.05 + rnd() * 0.08), rnd() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // musgo arriba
  if (moss) {
    ctx.fillStyle = '#6E9B3A';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.ellipse(x + w * (0.1 + rnd() * 0.8), y + h * 0.05, w * (0.08 + rnd() * 0.08), h * (0.06 + rnd() * 0.08), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#9CCC65';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(x + w * (0.15 + rnd() * 0.7), y + h * 0.03, w * 0.05, h * 0.035, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // runa espiral (como el arte del Gólem)
  if (rune) {
    ctx.strokeStyle = 'rgba(40,30,30,0.55)';
    ctx.lineWidth = Math.max(3, w * 0.05);
    ctx.lineCap = 'round';
    ctx.beginPath();
    const cx = x + w / 2,
      cy = y + h / 2;
    for (let a = 0; a < Math.PI * 5; a += 0.2) {
      const rr = (a / (Math.PI * 5)) * Math.min(w, h) * 0.32;
      const px = cx + Math.cos(a) * rr,
        py = cy + Math.sin(a) * rr;
      if (a === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  // grietas
  ctx.strokeStyle = 'rgba(30,20,20,0.75)';
  ctx.lineWidth = Math.max(2, w * 0.025);
  for (let c = 0; c < cracks; c++) {
    let px = x + w * (0.2 + rnd() * 0.6),
      py = y + h * 0.1;
    ctx.beginPath();
    ctx.moveTo(px, py);
    for (let k = 0; k < 5; k++) {
      px += (rnd() - 0.5) * w * 0.3;
      py += h * 0.17;
      ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  // brillo superior izquierdo
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath();
  ctx.ellipse(x + w * 0.3, y + h * 0.22, w * 0.22, h * 0.09, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  U.roundRect(ctx, x, y, w, h, r);
  ctx.lineWidth = Math.max(4, Math.min(w, h) * 0.06);
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.restore();
}

/** Brillo radial (para núcleos, lava, magia) */
function glow(ctx, x, y, r, inner, outer = 'rgba(0,0,0,0)') {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function shadowEllipse(ctx, x, y, rx, ry) {
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

// ---------------------------------------------------------------------------
// GÓLEM (cuerpo de respaldo: misma composición que el arte: brazos a los lados, núcleo en el pecho)
// ---------------------------------------------------------------------------
function drawGolem(ctx, S, U, hurt) {
  const base = hurt ? 0x847f74 : 0x8f8a7c;
  shadowEllipse(ctx, S * 0.5, S * 0.95, S * 0.36, S * 0.04);
  // piernas
  stoneSlab(ctx, U, S * 0.3, S * 0.72, S * 0.15, S * 0.22, 12, { base, moss: false, seed: 3 });
  stoneSlab(ctx, U, S * 0.55, S * 0.72, S * 0.15, S * 0.22, 12, { base, moss: false, seed: 4 });
  // torso
  stoneSlab(ctx, U, S * 0.22, S * 0.24, S * 0.56, S * 0.52, 26, { base, seed: 7, cracks: hurt ? 3 : 1 });
  // hueco del núcleo
  ctx.fillStyle = '#2A1D24';
  ctx.beginPath();
  ctx.ellipse(S * 0.5, S * 0.52, S * 0.13, S * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  glow(ctx, S * 0.5, S * 0.52, S * 0.16, 'rgba(206,147,216,0.8)');
  // núcleo: gremlin morado dentro
  U.glossyEllipse(ctx, S * 0.5, S * 0.535, S * 0.085, S * 0.08, 0x8e5bd6, { lw: 3 });
  U.drawEyes(ctx, S * 0.5, S * 0.52, S * 0.07, { look: -1, mood: hurt ? 'hurt' : 'angry', iris: '#FFD54F' });
  // brazos
  stoneSlab(ctx, U, S * 0.04, S * 0.28, S * 0.17, S * 0.42, 18, { base, seed: 11, rune: true, cracks: hurt ? 2 : 0 });
  stoneSlab(ctx, U, S * 0.79, S * 0.28, S * 0.17, S * 0.42, 18, { base, seed: 12, rune: true, cracks: hurt ? 2 : 0 });
  // puños
  stoneSlab(ctx, U, S * 0.05, S * 0.66, S * 0.15, S * 0.13, 14, { base: 0x7d786c, moss: false, seed: 13 });
  stoneSlab(ctx, U, S * 0.8, S * 0.66, S * 0.15, S * 0.13, 14, { base: 0x7d786c, moss: false, seed: 14 });
  // cabeza
  stoneSlab(ctx, U, S * 0.34, S * 0.04, S * 0.32, S * 0.24, 20, { base, seed: 21, cracks: hurt ? 2 : 0 });
  if (hurt) {
    // ojos en espiral (mareado)
    ctx.strokeStyle = '#2B1D2E';
    ctx.lineWidth = 3;
    for (const ex of [S * 0.44, S * 0.56]) {
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 4; a += 0.3) ctx.lineTo(ex + Math.cos(a) * a * 1.4, S * 0.15 + Math.sin(a) * a * 1.4);
      ctx.stroke();
    }
  } else {
    for (const ex of [S * 0.44, S * 0.56]) {
      glow(ctx, ex, S * 0.15, S * 0.05, 'rgba(255,193,7,0.95)');
      ctx.fillStyle = '#FFE082';
      ctx.beginPath();
      ctx.ellipse(ex, S * 0.15, S * 0.025, S * 0.018, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // ceño de piedra
    ctx.fillStyle = U.shade(base, -0.35);
    ctx.fillRect(S * 0.38, S * 0.1, S * 0.24, S * 0.025);
  }
}

// ---------------------------------------------------------------------------
// REINA DE HIELO (gremlin morado con corona y vestido de hielo, báculo copo)
// ---------------------------------------------------------------------------
function iceShard(ctx, x, y, w, h, rot = 0, col = '#B3E5FC') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, -h);
  ctx.lineTo(w, 0);
  ctx.lineTo(0, h * 0.3);
  ctx.lineTo(-w, 0);
  ctx.closePath();
  const g = ctx.createLinearGradient(-w, -h, w, h * 0.3);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(0.5, col);
  g.addColorStop(1, '#4FC3F7');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#0D3B66';
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath();
  ctx.moveTo(-w * 0.2, -h * 0.75);
  ctx.lineTo(w * 0.15, -h * 0.2);
  ctx.lineTo(-w * 0.35, -h * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function snowflake(ctx, x, y, r, lw = 4, col = '#E1F5FE') {
  ctx.save();
  ctx.strokeStyle = '#0D3B66';
  ctx.lineCap = 'round';
  for (const [w, c] of [
    [lw + 4, '#0D3B66'],
    [lw, col],
  ]) {
    ctx.lineWidth = w;
    ctx.strokeStyle = c;
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      const bx = x + Math.cos(a) * r * 0.6,
        by = y + Math.sin(a) * r * 0.6;
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(a + 0.7) * r * 0.3, by + Math.sin(a + 0.7) * r * 0.3);
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(a - 0.7) * r * 0.3, by + Math.sin(a - 0.7) * r * 0.3);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawIceQueen(ctx, S, U, hurt) {
  shadowEllipse(ctx, S * 0.48, S * 0.95, S * 0.34, S * 0.04);
  // vestido de hielo (campana)
  ctx.beginPath();
  ctx.moveTo(S * 0.36, S * 0.5);
  ctx.quadraticCurveTo(S * 0.18, S * 0.8, S * 0.12, S * 0.94);
  ctx.lineTo(S * 0.84, S * 0.94);
  ctx.quadraticCurveTo(S * 0.76, S * 0.8, S * 0.6, S * 0.5);
  ctx.closePath();
  const dg = ctx.createLinearGradient(0, S * 0.5, 0, S * 0.94);
  dg.addColorStop(0, '#E1F5FE');
  dg.addColorStop(0.6, '#81D4FA');
  dg.addColorStop(1, '#4FC3F7');
  ctx.fillStyle = dg;
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#0D3B66';
  ctx.stroke();
  // pliegues de cristal
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 3;
  for (const fx of [0.3, 0.42, 0.54, 0.66]) {
    ctx.beginPath();
    ctx.moveTo(S * 0.48, S * 0.55);
    ctx.lineTo(S * fx, S * 0.92);
    ctx.stroke();
  }
  // capa con picos
  for (let i = 0; i < 5; i++) iceShard(ctx, S * (0.28 + i * 0.1), S * 0.5, S * 0.045, S * 0.09, (i - 2) * 0.35);
  // cuerpo/cabeza gremlin
  U.glossyEllipse(ctx, S * 0.48, S * 0.38, S * 0.17, S * 0.16, hurt ? 0x8d6bc4 : 0x9b6fe0, { lw: 5 });
  // cuernos pequeños
  for (const d of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(S * (0.48 + d * 0.1), S * 0.26);
    ctx.quadraticCurveTo(S * (0.48 + d * 0.2), S * 0.2, S * (0.48 + d * 0.17), S * 0.15);
    ctx.quadraticCurveTo(S * (0.48 + d * 0.12), S * 0.22, S * (0.48 + d * 0.05), S * 0.25);
    ctx.fillStyle = '#7E57C2';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = OUT;
    ctx.stroke();
  }
  U.drawEyes(ctx, S * 0.47, S * 0.36, S * 0.12, { look: -1, mood: hurt ? 'hurt' : 'normal', iris: '#4FC3F7' });
  // sonrisa con paletas
  ctx.fillStyle = '#3A1F4A';
  ctx.beginPath();
  ctx.ellipse(S * 0.47, S * 0.45, S * 0.05, hurt ? S * 0.012 : S * 0.025, 0, 0, Math.PI);
  ctx.fill();
  if (!hurt) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(S * 0.445, S * 0.448, S * 0.022, S * 0.022);
    ctx.fillRect(S * 0.472, S * 0.448, S * 0.022, S * 0.022);
  }
  // corona de cristales
  for (let i = 0; i < 5; i++) iceShard(ctx, S * (0.38 + i * 0.05), S * 0.23, S * 0.022, S * (i === 2 ? 0.1 : 0.065), (i - 2) * 0.18);
  // báculo copo (a la derecha)
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(S * 0.74, S * 0.88);
  ctx.lineTo(S * 0.8, S * 0.2);
  ctx.stroke();
  ctx.strokeStyle = '#B3E5FC';
  ctx.lineWidth = 5;
  ctx.stroke();
  snowflake(ctx, S * 0.8, S * 0.16, S * 0.07, 3);
  // mano
  U.glossyEllipse(ctx, S * 0.76, S * 0.5, S * 0.035, S * 0.03, 0x9b6fe0, { lw: 3 });
  if (hurt) for (let i = 0; i < 4; i++) iceShard(ctx, S * (0.2 + i * 0.2), S * 0.08, S * 0.02, S * 0.04, i);
}

// ---------------------------------------------------------------------------
// DRAGÓN DE LAVA (rojo, panza de lava, alas, de pie mirando a la izquierda)
// ---------------------------------------------------------------------------
function lavaBelly(ctx, U, cx, cy, rx, ry, bright = 1) {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  const g = ctx.createRadialGradient(cx, cy - ry * 0.2, 2, cx, cy, Math.max(rx, ry));
  g.addColorStop(0, `rgba(255,241,118,${bright})`);
  g.addColorStop(0.5, `rgba(255,167,38,${bright})`);
  g.addColorStop(1, '#E65100');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.clip();
  // placas de roca con grietas de lava
  ctx.strokeStyle = '#B23C17';
  ctx.lineWidth = 4;
  for (let row = -2; row <= 2; row++) {
    for (let col = -2; col <= 2; col++) {
      const px = cx + col * rx * 0.42 + (row % 2) * rx * 0.2,
        py = cy + row * ry * 0.38;
      U.roundRect(ctx, px - rx * 0.18, py - ry * 0.15, rx * 0.36, ry * 0.3, 8);
      ctx.stroke();
    }
  }
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#7A1E0E';
  ctx.stroke();
}

function drawDragon(ctx, S, U, hurt) {
  const red = hurt ? 0xc3402a : 0xe0452b;
  shadowEllipse(ctx, S * 0.5, S * 0.95, S * 0.34, S * 0.04);
  // ala trasera (derecha)
  ctx.beginPath();
  ctx.moveTo(S * 0.62, S * 0.42);
  ctx.quadraticCurveTo(S * 0.8, S * 0.1, S * 0.97, S * 0.2);
  ctx.quadraticCurveTo(S * 0.88, S * 0.32, S * 0.92, S * 0.46);
  ctx.quadraticCurveTo(S * 0.8, S * 0.42, S * 0.72, S * 0.55);
  ctx.closePath();
  const wg = ctx.createLinearGradient(S * 0.6, S * 0.1, S * 0.95, S * 0.5);
  wg.addColorStop(0, '#FF8A65');
  wg.addColorStop(1, '#BF360C');
  ctx.fillStyle = wg;
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#4A1208';
  ctx.stroke();
  // cola
  ctx.beginPath();
  ctx.moveTo(S * 0.66, S * 0.82);
  ctx.quadraticCurveTo(S * 0.92, S * 0.9, S * 0.96, S * 0.7);
  ctx.lineTo(S * 0.9, S * 0.74);
  ctx.quadraticCurveTo(S * 0.86, S * 0.84, S * 0.66, S * 0.74);
  ctx.closePath();
  ctx.fillStyle = U.hex(red);
  ctx.fill();
  ctx.stroke();
  // cuerpo
  U.glossyEllipse(ctx, S * 0.5, S * 0.64, S * 0.24, S * 0.27, red, { lw: 6, outline: '#4A1208' });
  lavaBelly(ctx, U, S * 0.47, S * 0.68, S * 0.15, S * 0.19, hurt ? 0.7 : 1);
  // patas
  for (const fx of [0.38, 0.6]) U.glossyEllipse(ctx, S * fx, S * 0.9, S * 0.07, S * 0.045, red, { lw: 4, outline: '#4A1208' });
  // brazos
  U.glossyEllipse(ctx, S * 0.3, S * 0.62, S * 0.05, S * 0.07, red, { lw: 4, outline: '#4A1208' });
  // cuello y cabeza (mirando a la izquierda)
  U.glossyEllipse(ctx, S * 0.44, S * 0.3, S * 0.2, S * 0.16, red, { lw: 6, outline: '#4A1208' });
  // hocico
  U.glossyEllipse(ctx, S * 0.28, S * 0.35, S * 0.1, S * 0.075, hurt ? 0xd25a40 : 0xf06a4f, { lw: 5, outline: '#4A1208' });
  ctx.fillStyle = '#4A1208';
  ctx.beginPath();
  ctx.ellipse(S * 0.22, S * 0.33, S * 0.012, S * 0.008, 0, 0, Math.PI * 2);
  ctx.fill();
  // cuernos y crestas
  for (const [hx, hy, rot] of [
    [0.5, 0.15, -0.2],
    [0.6, 0.18, 0.3],
  ]) {
    ctx.save();
    ctx.translate(S * hx, S * hy);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(-S * 0.025, S * 0.03);
    ctx.quadraticCurveTo(0, -S * 0.04, S * 0.01, -S * 0.08);
    ctx.quadraticCurveTo(S * 0.03, -S * 0.02, S * 0.03, S * 0.03);
    ctx.closePath();
    ctx.fillStyle = '#FFE0B2';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#4A1208';
    ctx.stroke();
    ctx.restore();
  }
  // ojos
  U.drawEyes(ctx, S * 0.42, S * 0.26, S * 0.12, { look: -1, mood: hurt ? 'hurt' : 'normal', iris: '#FFB300' });
  // sonrisa con colmillos
  ctx.strokeStyle = '#4A1208';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(S * 0.2, S * 0.39);
  ctx.quadraticCurveTo(S * 0.3, S * 0.43, S * 0.4, S * 0.38);
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  for (const tx of [0.25, 0.34]) {
    ctx.beginPath();
    ctx.moveTo(S * tx, S * 0.405);
    ctx.lineTo(S * (tx + 0.02), S * 0.405);
    ctx.lineTo(S * (tx + 0.01), S * 0.43);
    ctx.closePath();
    ctx.fill();
  }
  // ala delantera (izquierda, pequeña)
  ctx.beginPath();
  ctx.moveTo(S * 0.38, S * 0.48);
  ctx.quadraticCurveTo(S * 0.15, S * 0.28, S * 0.04, S * 0.38);
  ctx.quadraticCurveTo(S * 0.14, S * 0.44, S * 0.1, S * 0.56);
  ctx.quadraticCurveTo(S * 0.24, S * 0.5, S * 0.34, S * 0.6);
  ctx.closePath();
  ctx.fillStyle = wg;
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#4A1208';
  ctx.stroke();
  if (hurt) {
    ctx.fillStyle = 'rgba(60,40,40,0.35)';
    for (const [sx, sy] of [
      [0.55, 0.5],
      [0.4, 0.75],
      [0.6, 0.3],
    ]) {
      ctx.beginPath();
      ctx.ellipse(S * sx, S * sy, S * 0.04, S * 0.025, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// ---------------------------------------------------------------------------
// REY ACORAZADO (respaldo de boss_armoredking) y piezas del Rey
// ---------------------------------------------------------------------------
function goldPlate(ctx, U, path, { base = 0x8e5bd6, trim = 0xffc93c } = {}) {
  ctx.save();
  path();
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, U.shade(base, 0.35));
  g.addColorStop(0.5, U.hex(base));
  g.addColorStop(1, U.shade(base, -0.35));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 9;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.lineWidth = 5;
  ctx.strokeStyle = U.hex(trim);
  ctx.stroke();
  ctx.restore();
}

function crown(ctx, U, cx, cy, w, h) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, cy + h / 2);
  ctx.lineTo(cx - w / 2, cy - h * 0.1);
  ctx.lineTo(cx - w * 0.3, cy + h * 0.15);
  ctx.lineTo(cx - w * 0.15, cy - h / 2);
  ctx.lineTo(cx, cy + h * 0.05);
  ctx.lineTo(cx + w * 0.15, cy - h / 2);
  ctx.lineTo(cx + w * 0.3, cy + h * 0.15);
  ctx.lineTo(cx + w / 2, cy - h * 0.1);
  ctx.lineTo(cx + w / 2, cy + h / 2);
  ctx.closePath();
  const g = ctx.createLinearGradient(cx, cy - h / 2, cx, cy + h / 2);
  g.addColorStop(0, '#FFF59D');
  g.addColorStop(0.5, '#FFC93C');
  g.addColorStop(1, '#C68A00');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = Math.max(4, w * 0.05);
  ctx.strokeStyle = '#5D3A00';
  ctx.stroke();
  for (const [gx, col] of [
    [-0.25, '#E040FB'],
    [0, '#FF4081'],
    [0.25, '#E040FB'],
  ]) {
    U.glossyEllipse(ctx, cx + gx * w, cy + h * 0.25, w * 0.06, w * 0.06, U.toNum(col), { lw: 2 });
  }
  ctx.restore();
}

function drawArmoredKing(ctx, S, U, hurt) {
  shadowEllipse(ctx, S * 0.5, S * 0.95, S * 0.34, S * 0.04);
  // cuerpo
  U.glossyEllipse(ctx, S * 0.5, S * 0.6, S * 0.3, S * 0.32, hurt ? 0x7a52b8 : 0x8e5bd6, { lw: 6 });
  // peto
  goldPlate(ctx, U, () => {
    ctx.beginPath();
    ctx.moveTo(S * 0.28, S * 0.5);
    ctx.quadraticCurveTo(S * 0.5, S * 0.42, S * 0.72, S * 0.5);
    ctx.lineTo(S * 0.68, S * 0.8);
    ctx.quadraticCurveTo(S * 0.5, S * 0.92, S * 0.32, S * 0.8);
    ctx.closePath();
  });
  U.glossyEllipse(ctx, S * 0.5, S * 0.6, S * 0.035, S * 0.035, 0xe040fb, { lw: 3 });
  // hombreras
  for (const d of [-1, 1]) U.glossyEllipse(ctx, S * (0.5 + d * 0.28), S * 0.47, S * 0.1, S * 0.08, 0x9c6ade, { lw: 5, outline: '#5D3A00' });
  // cabeza
  U.glossyEllipse(ctx, S * 0.5, S * 0.3, S * 0.17, S * 0.15, hurt ? 0x7a52b8 : 0x8e5bd6, { lw: 5 });
  U.drawEyes(ctx, S * 0.48, S * 0.29, S * 0.12, { look: -1, mood: hurt ? 'hurt' : 'angry', iris: '#FFD54F' });
  crown(ctx, U, S * 0.5, S * 0.13, S * 0.26, S * 0.13);
}

// ---------------------------------------------------------------------------
// Generadores
// ---------------------------------------------------------------------------
const body = (fn) => (scene, key, U) => U.canvasTex(scene, key, 256, 256, (ctx) => fn(ctx, 256, U, key.endsWith('_hurt')));

export default {
  boss_golem: body(drawGolem),
  boss_golem_hurt: body(drawGolem),
  boss_icequeen: body(drawIceQueen),
  boss_icequeen_hurt: body(drawIceQueen),
  boss_lavadragon: body(drawDragon),
  boss_lavadragon_hurt: body(drawDragon),
  boss_armoredking: body(drawArmoredKing),
  boss_armoredking_hurt: body(drawArmoredKing),

  // ---- Gólem: piezas de armadura (se rompen por separado) ----
  boss_golem_helmet: (scene, key, U) =>
    U.canvasTex(scene, key, 160, 112, (ctx) => {
      // casco de roca con visera (deja ver los ojos por la ranura)
      stoneSlab(ctx, U, 8, 6, 144, 64, 26, { base: 0x9e9a8c, seed: 31, rune: false });
      stoneSlab(ctx, U, 4, 56, 40, 50, 14, { base: 0x8a8578, moss: false, seed: 32 });
      stoneSlab(ctx, U, 116, 56, 40, 50, 14, { base: 0x8a8578, moss: false, seed: 33 });
      // remaches de piedra
      for (const x of [40, 80, 120]) U.glossyEllipse(ctx, x, 36, 7, 7, 0xbdb8aa, { lw: 3, outline: OUT });
    }),
  boss_golem_arm: (scene, key, U) =>
    U.canvasTex(scene, key, 112, 176, (ctx) => {
      // hombrera + brazal grande con runa
      stoneSlab(ctx, U, 6, 4, 100, 70, 26, { base: 0xa39e90, seed: 41 });
      stoneSlab(ctx, U, 14, 64, 84, 104, 18, { base: 0x938e80, seed: 42, rune: true, moss: false });
    }),
  boss_golem_chest: (scene, key, U) =>
    U.canvasTex(scene, key, 176, 160, (ctx) => {
      // placa que tapa el núcleo, con gema-cerradura que brilla
      stoneSlab(ctx, U, 6, 6, 164, 148, 34, { base: 0x9b968a, seed: 51, rune: false });
      ctx.save();
      ctx.strokeStyle = 'rgba(40,30,30,0.5)';
      ctx.lineWidth = 6;
      U.roundRect(ctx, 26, 24, 124, 112, 22);
      ctx.stroke();
      ctx.restore();
      glow(ctx, 88, 80, 34, 'rgba(206,147,216,0.9)');
      U.glossyEllipse(ctx, 88, 80, 18, 18, 0xba68c8, { lw: 4, outline: OUT });
    }),
  boss_golem_rock: (scene, key, U) =>
    U.canvasTex(scene, key, 96, 96, (ctx) => {
      ctx.save();
      ctx.beginPath();
      const pts = [
        [48, 6],
        [80, 18],
        [90, 50],
        [74, 84],
        [40, 90],
        [12, 70],
        [8, 34],
      ];
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = stoneGrad(ctx, 10, 10, 80, 90, 0x8f8a7c, U);
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = OUT;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.beginPath();
      ctx.ellipse(34, 30, 16, 8, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7CB342';
      ctx.beginPath();
      ctx.ellipse(50, 12, 18, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }),
  boss_golem_chunk: (scene, key, U) =>
    U.canvasTex(scene, key, 48, 48, (ctx) => {
      ctx.beginPath();
      [
        [24, 3],
        [44, 16],
        [40, 42],
        [12, 44],
        [4, 18],
      ].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = stoneGrad(ctx, 0, 0, 40, 48, 0x8f8a7c, U);
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = OUT;
      ctx.stroke();
    }),

  // ---- Rey: escudos orbitales, peto y corona ----
  boss_king_shield: (scene, key, U) => U.canvasTex(scene, key, 128, 128, (ctx) => drawKingShield(ctx, U, false)),
  boss_king_shield_cracked: (scene, key, U) => U.canvasTex(scene, key, 128, 128, (ctx) => drawKingShield(ctx, U, true)),
  boss_king_armor: (scene, key, U) =>
    U.canvasTex(scene, key, 200, 150, (ctx) => {
      // peto dorado con hombreras (va encima del cuerpo del Rey v1)
      goldPlate(
        ctx,
        U,
        () => {
          ctx.beginPath();
          ctx.moveTo(40, 34);
          ctx.quadraticCurveTo(100, 14, 160, 34);
          ctx.lineTo(150, 112);
          ctx.quadraticCurveTo(100, 146, 50, 112);
          ctx.closePath();
        },
        { base: 0x7e57c2 },
      );
      ctx.strokeStyle = 'rgba(255,224,130,0.8)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(100, 30);
      ctx.lineTo(100, 128);
      ctx.stroke();
      U.glossyEllipse(ctx, 100, 66, 14, 14, 0xe040fb, { lw: 4, outline: '#5D3A00' });
      for (const x of [26, 174]) U.glossyEllipse(ctx, x, 40, 26, 22, 0x9c6ade, { lw: 6, outline: '#5D3A00' });
      for (const x of [26, 174]) {
        ctx.strokeStyle = '#FFC93C';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(x, 40, 18, 14, 0, Math.PI, Math.PI * 2);
        ctx.stroke();
      }
    }),
  boss_king_crown: (scene, key, U) => U.canvasTex(scene, key, 128, 96, (ctx) => crown(ctx, U, 64, 50, 110, 76)),

  // ---- Reina de Hielo ----
  boss_icequeen_crystal: (scene, key, U) =>
    U.canvasTex(scene, key, 64, 96, (ctx) => {
      glow(ctx, 32, 52, 30, 'rgba(179,229,252,0.6)');
      iceShard(ctx, 32, 58, 18, 46, 0);
    }),

  // ---- Dragón de Lava ----
  boss_lavadragon_glow: (scene, key, U) =>
    U.canvasTex(scene, key, 128, 128, (ctx) => {
      glow(ctx, 64, 64, 62, 'rgba(255,214,0,0.85)', 'rgba(255,87,34,0)');
      glow(ctx, 64, 64, 30, 'rgba(255,255,255,0.7)', 'rgba(255,235,59,0)');
    }),

  // ---- Efectos ----
  fx_fireball: (scene, key, U) =>
    U.canvasTex(scene, key, 128, 96, (ctx) => {
      // bola de fuego con cola (mira a la derecha: se gira hacia su dirección)
      const g = ctx.createLinearGradient(0, 48, 100, 48);
      g.addColorStop(0, 'rgba(255,87,34,0)');
      g.addColorStop(0.6, 'rgba(255,111,0,0.85)');
      g.addColorStop(1, 'rgba(255,193,7,1)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(4, 48);
      ctx.quadraticCurveTo(50, 10, 92, 22);
      ctx.lineTo(92, 74);
      ctx.quadraticCurveTo(50, 86, 4, 48);
      ctx.fill();
      glow(ctx, 90, 48, 40, 'rgba(255,152,0,0.9)', 'rgba(255,87,34,0)');
      U.glossyEllipse(ctx, 90, 48, 28, 28, 0xff7043, { lw: 5, outline: '#7A1E0E' });
      glow(ctx, 86, 44, 16, 'rgba(255,255,200,1)', 'rgba(255,235,59,0)');
    }),
  fx_icewall: (scene, key, U) => U.canvasTex(scene, key, 256, 64, (ctx) => drawIceWall(ctx, U, 0)),
  fx_icewall_cracked1: (scene, key, U) => U.canvasTex(scene, key, 256, 64, (ctx) => drawIceWall(ctx, U, 1)),
  fx_icewall_cracked2: (scene, key, U) => U.canvasTex(scene, key, 256, 64, (ctx) => drawIceWall(ctx, U, 2)),
  fx_scorch: (scene, key, U) =>
    U.canvasTex(scene, key, 160, 48, (ctx) => {
      const g = ctx.createRadialGradient(80, 24, 4, 80, 24, 78);
      g.addColorStop(0, 'rgba(30,20,20,0.75)');
      g.addColorStop(0.6, 'rgba(60,30,20,0.4)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(80, 24, 78, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,111,0,0.7)';
      for (const x of [56, 80, 104]) {
        ctx.beginPath();
        ctx.ellipse(x, 24, 6, 3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }),
  fx_snowball: (scene, key, U) =>
    U.canvasTex(scene, key, 64, 64, (ctx) => {
      glow(ctx, 32, 32, 30, 'rgba(179,229,252,0.7)');
      snowflake(ctx, 32, 32, 20, 3);
    }),
};

function drawKingShield(ctx, U, cracked) {
  const c = 64;
  // escudo redondo morado con borde dorado, cruz y gema (como el arte del Rey acorazado)
  U.glossyEllipse(ctx, c, c, 58, 58, 0xffc93c, { lw: 6, outline: '#5D3A00' });
  U.glossyEllipse(ctx, c, c, 46, 46, 0x7e57c2, { lw: 4, outline: '#5D3A00', shine: false });
  ctx.strokeStyle = '#FFC93C';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(c, 20);
  ctx.lineTo(c, 108);
  ctx.moveTo(20, c);
  ctx.lineTo(108, c);
  ctx.stroke();
  for (const [x, y] of [
    [c, 22],
    [c, 106],
    [22, c],
    [106, c],
  ])
    U.glossyEllipse(ctx, x, y, 6, 6, 0xfff59d, { lw: 2, outline: '#5D3A00' });
  U.glossyEllipse(ctx, c, c, 15, 15, 0xe040fb, { lw: 4, outline: '#5D3A00' });
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath();
  ctx.ellipse(c - 20, c - 26, 16, 8, -0.6, 0, Math.PI * 2);
  ctx.fill();
  if (cracked) {
    ctx.strokeStyle = '#1E1B2E';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(c - 30, c - 40);
    ctx.lineTo(c - 8, c - 10);
    ctx.lineTo(c - 18, c + 8);
    ctx.lineTo(c + 6, c + 36);
    ctx.moveTo(c - 8, c - 10);
    ctx.lineTo(c + 24, c - 18);
    ctx.stroke();
  }
}

function drawIceWall(ctx, U, stage) {
  // muro de hielo horizontal (el bloque vertical lo gira 90°): cristal azul, picos y brillo
  const W = 256,
    H = 64;
  ctx.save();
  U.roundRect(ctx, 4, 6, W - 8, H - 12, 12);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#E1F5FE');
  g.addColorStop(0.5, '#81D4FA');
  g.addColorStop(1, '#29B6F6');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(20 + i * 42, 6);
    ctx.lineTo(44 + i * 42, 6);
    ctx.lineTo(28 + i * 42, H - 6);
    ctx.closePath();
    ctx.fill();
  }
  if (stage > 0) {
    ctx.strokeStyle = 'rgba(13,59,102,0.8)';
    ctx.lineWidth = 3;
    const rnd = U.rng(7 + stage);
    for (let c = 0; c < stage * 3; c++) {
      let x = 20 + rnd() * (W - 40),
        y = 8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < 4; k++) {
        x += (rnd() - 0.5) * 30;
        y += (H - 16) / 4;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // gotas de deshielo
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < stage * 3; i++) {
      ctx.beginPath();
      ctx.ellipse(30 + i * 30, H - 12, 3, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  U.roundRect(ctx, 4, 6, W - 8, H - 12, 12);
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#0D3B66';
  ctx.stroke();
  ctx.restore();
}

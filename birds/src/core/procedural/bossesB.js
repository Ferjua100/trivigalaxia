// Texturas procedurales de los JEFES B (dueño: agente bosses-b): Robot Destructor, Señor de las Sombras,
// Rey de las Sombras y Emperador Galáctico. Estilo "glossy cartoon" como el arte de Higgsfield:
// degradados, luz de borde, contorno grueso oscuro y ojos grandes y expresivos (nunca emojis).
// Cada generador SOLO se ejecuta si la clave no llegó en assets/manifest.json: en cuanto el arte real
// tenga la misma clave, lo sustituye sin tocar código.
//
// Claves:
//   Cuerpos (256×256, respaldo del arte):  boss_robot(+_hurt), boss_shadowlord(+_hurt),
//                                           boss_shadowking(+_hurt), boss_emperor(+_hurt)
//   Efectos / piezas de los jefes:          fx_robot_laser, fx_robot_missile, fx_robot_magnet,
//                                           fx_shadow_fog, fx_shadow_barrier(+_cracked1/_cracked2),
//                                           fx_shadow_rune, fx_emperor_generator(+_cracked1/_cracked2),
//                                           fx_boss_meteor, fx_emperor_pod
//
// La composición de los cuerpos imita la del arte de Higgsfield (antena del Robot arriba en el centro,
// núcleo del Emperador en el pecho…) para que las piezas y los puntos débiles caigan en el mismo sitio.

const OUT = '#231633'; // contorno oscuro común

// ---------------------------------------------------------------------------
// Ayudas de dibujo
// ---------------------------------------------------------------------------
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
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Caja redondeada brillante (piezas de robot): degradado vertical + brillo + contorno */
function glossyBox(ctx, U, x, y, w, h, r, color, { lw = 5, shine = true, outline = OUT } = {}) {
  const c = U.toNum(color);
  ctx.save();
  U.roundRect(ctx, x, y, w, h, r);
  const g = ctx.createLinearGradient(x, y, x + w * 0.3, y + h);
  g.addColorStop(0, U.shade(c, 0.4));
  g.addColorStop(0.45, U.hex(c));
  g.addColorStop(1, U.shade(c, -0.38));
  ctx.fillStyle = g;
  ctx.fill();
  if (shine) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath();
    ctx.ellipse(x + w * 0.32, y + h * 0.2, w * 0.26, h * 0.11, -0.3, 0, Math.PI * 2);
    ctx.fill();
    // luz de borde abajo-derecha
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = lw * 1.2;
    ctx.beginPath();
    ctx.moveTo(x + w - lw, y + h * 0.35);
    ctx.lineTo(x + w - lw, y + h - r);
    ctx.stroke();
    ctx.restore();
  }
  U.roundRect(ctx, x, y, w, h, r);
  ctx.lineWidth = lw;
  ctx.strokeStyle = outline;
  ctx.stroke();
  ctx.restore();
}

/** Cilindro horizontal metálico (articulaciones) */
function joint(ctx, U, x, y, w, h) {
  glossyBox(ctx, U, x, y, w, h, Math.min(w, h) * 0.45, 0x8a9aa8, { lw: 4 });
  ctx.strokeStyle = 'rgba(35,22,51,0.5)';
  ctx.lineWidth = 2;
  for (let i = 1; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(x + 3, y + (h * i) / 3);
    ctx.lineTo(x + w - 3, y + (h * i) / 3);
    ctx.stroke();
  }
}

function rivet(ctx, x, y, r = 3) {
  ctx.fillStyle = '#CFD8DC';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(35,22,51,0.6)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function bolt(ctx, cx, cy, s, fill = '#FFD54F') {
  ctx.beginPath();
  ctx.moveTo(cx + s * 0.15, cy - s);
  ctx.lineTo(cx - s * 0.55, cy + s * 0.12);
  ctx.lineTo(cx - s * 0.02, cy + s * 0.12);
  ctx.lineTo(cx - s * 0.2, cy + s);
  ctx.lineTo(cx + s * 0.55, cy - s * 0.18);
  ctx.lineTo(cx + s * 0.02, cy - s * 0.18);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = Math.max(2, s * 0.14);
  ctx.strokeStyle = OUT;
  ctx.stroke();
}

function fillStroke(ctx, fill, lw = 5, stroke = OUT) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = stroke;
  ctx.stroke();
}

function vGrad(ctx, y0, y1, stops) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}

function bandage(ctx, x, y, w, h, a) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.fillStyle = '#FFE0B2';
  ctx.beginPath();
  ctx.rect(-w / 2, -h / 2, w, h);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.fillStyle = '#FFCC80';
  ctx.fillRect(-h * 0.35, -h / 2 + 2, h * 0.7, h - 4);
  ctx.restore();
}

function sparkStar(ctx, x, y, r, color = '#FFF59D') {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const rr = i % 2 ? r * 0.35 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

// ---------------------------------------------------------------------------
// ROBOT DESTRUCTOR (256×256): rojo y gris, cara de pantalla, antena con bombilla arriba en el centro,
// lanzamisiles en los hombros, cañón láser en la mano izquierda (del dibujo) e imán en la derecha.
// ---------------------------------------------------------------------------
function drawRobot(ctx, U, hurt) {
  const RED = 0xe53935;
  const GRAY = 0x90a4ae;
  shadowEllipse(ctx, 128, 246, 80, 9);
  // piernas
  for (const lx of [92, 164]) {
    joint(ctx, U, lx - 13, 186, 26, 30);
    glossyBox(ctx, U, lx - 24, 210, 48, 34, 12, RED, { lw: 5 });
    glossyBox(ctx, U, lx - 20, 214, 16, 10, 4, 0xffc93c, { lw: 2, shine: false });
  }
  // brazo izquierdo (del dibujo) → cañón láser
  joint(ctx, U, 38, 118, 22, 50);
  glossyBox(ctx, U, 26, 160, 40, 46, 12, RED, { lw: 5 });
  glossyBox(ctx, U, 34, 202, 22, 26, 6, GRAY, { lw: 4 });
  glow(ctx, 45, 232, 16, 'rgba(255,82,82,0.95)', 'rgba(255,82,82,0)');
  ctx.fillStyle = '#FF1744';
  ctx.beginPath();
  ctx.arc(45, 230, 5, 0, Math.PI * 2);
  ctx.fill();
  // brazo derecho → imán en U
  joint(ctx, U, 196, 118, 22, 50);
  glossyBox(ctx, U, 190, 160, 40, 42, 12, RED, { lw: 5 });
  ctx.save();
  ctx.translate(212, 214);
  ctx.beginPath();
  ctx.arc(0, 0, 20, Math.PI * 0.05, Math.PI * 0.95, false);
  ctx.arc(0, 0, 9, Math.PI * 0.95, Math.PI * 0.05, true);
  ctx.closePath();
  const mg = ctx.createLinearGradient(-20, 0, 20, 0);
  mg.addColorStop(0, '#FF5252');
  mg.addColorStop(1, '#B71C1C');
  fillStroke(ctx, mg, 4);
  ctx.fillStyle = '#ECEFF1';
  ctx.fillRect(-21, -2, 12, 9);
  ctx.fillRect(9, -2, 12, 9);
  ctx.strokeRect(-21, -2, 12, 9);
  ctx.strokeRect(9, -2, 12, 9);
  ctx.restore();
  // torso
  glossyBox(ctx, U, 62, 96, 132, 100, 26, RED, { lw: 6 });
  glossyBox(ctx, U, 86, 116, 84, 58, 14, GRAY, { lw: 4 });
  ctx.strokeStyle = '#FFC93C';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(70, 112);
  ctx.quadraticCurveTo(128, 128, 186, 112);
  ctx.stroke();
  // núcleo del pecho
  glow(ctx, 128, 146, 22, hurt ? 'rgba(255,193,7,0.4)' : 'rgba(255,224,130,0.9)');
  U.glossyEllipse(ctx, 128, 146, 13, 13, hurt ? 0xc79a2a : 0xffc93c, { lw: 4 });
  for (const [rx, ry] of [[92, 122], [164, 122], [92, 168], [164, 168]]) rivet(ctx, rx, ry);
  // rejilla de la cintura
  ctx.fillStyle = '#37474F';
  U.roundRect(ctx, 90, 182, 76, 14, 6);
  ctx.fill();
  ctx.strokeStyle = '#90A4AE';
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(98 + i * 12, 184);
    ctx.lineTo(98 + i * 12, 194);
    ctx.stroke();
  }
  // lanzamisiles de los hombros
  for (const [px, flip] of [[22, 1], [190, -1]]) {
    glossyBox(ctx, U, px, 62, 46, 42, 10, GRAY, { lw: 5 });
    const cols = flip > 0 ? ['#FFC93C', '#E53935'] : ['#E53935', '#FFC93C'];
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 2; j++) {
        ctx.fillStyle = cols[(i + j) % 2];
        ctx.beginPath();
        ctx.arc(px + 13 + i * 20, 74 + j * 18, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = OUT;
        ctx.stroke();
      }
  }
  // hombreras
  U.glossyEllipse(ctx, 70, 108, 20, 18, RED, { lw: 5 });
  U.glossyEllipse(ctx, 186, 108, 20, 18, RED, { lw: 5 });
  // antena (arriba en el centro, como el arte)
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(128, 40);
  ctx.lineTo(128, 16);
  ctx.stroke();
  ctx.strokeStyle = '#B0BEC5';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(128, 40);
  ctx.lineTo(128, 17);
  ctx.stroke();
  glow(ctx, 128, 11, 16, hurt ? 'rgba(255,152,0,0.5)' : 'rgba(255,241,118,0.95)');
  U.glossyEllipse(ctx, 128, 11, 8, 8, hurt ? 0xff9800 : 0xfff176, { lw: 3 });
  // cabeza con pantalla
  glossyBox(ctx, U, 86, 34, 84, 68, 22, RED, { lw: 6 });
  ctx.fillStyle = '#FFC93C';
  ctx.beginPath();
  ctx.arc(86, 68, 9, 0, Math.PI * 2);
  ctx.arc(170, 68, 9, 0, Math.PI * 2);
  ctx.fill();
  U.roundRect(ctx, 96, 44, 64, 48, 12);
  const sg = ctx.createLinearGradient(0, 44, 0, 92);
  sg.addColorStop(0, '#263238');
  sg.addColorStop(1, '#102027');
  fillStroke(ctx, sg, 4);
  // ojos y boca de píxeles (cian)
  ctx.save();
  U.roundRect(ctx, 96, 44, 64, 48, 12);
  ctx.clip();
  ctx.fillStyle = 'rgba(128,222,234,0.12)';
  for (let y = 46; y < 92; y += 4) ctx.fillRect(96, y, 64, 1.5);
  ctx.restore();
  ctx.strokeStyle = '#4DD0E1';
  ctx.fillStyle = '#4DD0E1';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  if (hurt) {
    for (const ex of [114, 142]) {
      ctx.beginPath();
      ctx.moveTo(ex - 7, 58);
      ctx.lineTo(ex + 7, 70);
      ctx.moveTo(ex + 7, 58);
      ctx.lineTo(ex - 7, 70);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(114, 84);
    for (let i = 0; i <= 4; i++) ctx.lineTo(114 + i * 7, i % 2 ? 80 : 86);
    ctx.stroke();
    // pantalla rajada
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(150, 46);
    ctx.lineTo(140, 62);
    ctx.lineTo(148, 70);
    ctx.lineTo(136, 90);
    ctx.stroke();
  } else {
    // ojos enfadados de pantalla
    for (const [ex, dir] of [[113, 1], [143, -1]]) {
      U.roundRect(ctx, ex - 8, 56, 16, 16, 5);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(ex - 10, 52 - dir * 3);
      ctx.lineTo(ex + 10, 52 + dir * 3);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(114, 82);
    ctx.quadraticCurveTo(128, 88, 142, 82);
    ctx.stroke();
    glow(ctx, 113, 64, 14, 'rgba(77,208,225,0.35)');
    glow(ctx, 143, 64, 14, 'rgba(77,208,225,0.35)');
  }
  ctx.lineCap = 'butt';
  if (hurt) {
    bandage(ctx, 164, 140, 30, 12, 0.6);
    // humo
    for (const [sx, sy, r] of [[200, 40, 14], [212, 26, 10], [60, 44, 12]]) {
      ctx.fillStyle = 'rgba(96,96,110,0.55)';
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    sparkStar(ctx, 88, 150, 9);
    sparkStar(ctx, 178, 186, 7);
  }
}

// ---------------------------------------------------------------------------
// SEÑOR DE LAS SOMBRAS: hechicero encapuchado morado, ojos cian brillantes, báculo retorcido y humo.
// ---------------------------------------------------------------------------
function drawShadowLord(ctx, U, hurt) {
  const PURPLE = 0x5e35b1;
  shadowEllipse(ctx, 128, 246, 70, 8);
  // volutas de humo detrás
  for (const [x, y, r, a] of [[52, 120, 30, 0.35], [40, 170, 26, 0.3], [212, 196, 28, 0.3], [64, 214, 22, 0.25], [196, 70, 20, 0.25]]) {
    glow(ctx, x, y, r * 1.5, `rgba(149,117,205,${a})`, 'rgba(149,117,205,0)');
  }
  // fantasmita de humo a la izquierda (como el arte)
  glow(ctx, 48, 118, 30, 'rgba(94,53,177,0.55)', 'rgba(94,53,177,0)');
  ctx.fillStyle = 'rgba(128,222,234,0.8)';
  ctx.beginPath();
  ctx.ellipse(42, 114, 4, 5, 0, 0, Math.PI * 2);
  ctx.ellipse(56, 114, 4, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // túnica
  ctx.beginPath();
  ctx.moveTo(100, 96);
  ctx.quadraticCurveTo(70, 160, 56, 236);
  ctx.quadraticCurveTo(80, 226, 96, 238);
  ctx.quadraticCurveTo(116, 226, 132, 240);
  ctx.quadraticCurveTo(152, 226, 170, 238);
  ctx.quadraticCurveTo(186, 226, 204, 234);
  ctx.quadraticCurveTo(186, 160, 156, 96);
  ctx.closePath();
  fillStroke(ctx, vGrad(ctx, 90, 240, ['#7E57C2', '#4527A0', '#2A1660']), 6);
  // panza (cuerpo del gremlin bajo la túnica)
  ctx.beginPath();
  ctx.moveTo(108, 140);
  ctx.quadraticCurveTo(128, 128, 148, 140);
  ctx.quadraticCurveTo(160, 200, 140, 232);
  ctx.lineTo(116, 232);
  ctx.quadraticCurveTo(96, 200, 108, 140);
  ctx.closePath();
  fillStroke(ctx, vGrad(ctx, 130, 232, ['#B39DDB', '#9575CD']), 4);
  // pies
  U.glossyEllipse(ctx, 114, 238, 14, 7, 0x9575cd, { lw: 3 });
  U.glossyEllipse(ctx, 144, 238, 14, 7, 0x9575cd, { lw: 3 });
  // báculo retorcido (a la derecha)
  ctx.lineCap = 'round';
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.moveTo(196, 244);
  ctx.quadraticCurveTo(186, 150, 196, 60);
  ctx.stroke();
  ctx.strokeStyle = '#6D4C8D';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(193, 230);
  ctx.quadraticCurveTo(184, 150, 193, 66);
  ctx.stroke();
  // punta del báculo: llama de sombra
  glow(ctx, 198, 44, 30, hurt ? 'rgba(179,136,255,0.45)' : 'rgba(224,64,251,0.8)');
  ctx.beginPath();
  ctx.moveTo(198, 14);
  ctx.quadraticCurveTo(216, 36, 206, 58);
  ctx.quadraticCurveTo(198, 66, 188, 58);
  ctx.quadraticCurveTo(178, 40, 198, 14);
  fillStroke(ctx, vGrad(ctx, 14, 64, ['#F3E5F5', '#CE93D8', '#7B1FA2']), 4);
  // mano en el báculo
  U.glossyEllipse(ctx, 192, 148, 15, 13, 0x9575cd, { lw: 4 });
  // capucha
  ctx.beginPath();
  ctx.moveTo(128, 8);
  ctx.quadraticCurveTo(168, 18, 180, 70);
  ctx.quadraticCurveTo(186, 112, 162, 128);
  ctx.quadraticCurveTo(128, 140, 94, 128);
  ctx.quadraticCurveTo(70, 112, 76, 70);
  ctx.quadraticCurveTo(84, 30, 128, 8);
  ctx.closePath();
  fillStroke(ctx, vGrad(ctx, 8, 130, ['#9575CD', '#5E35B1', '#3A1F80']), 6);
  // brillo de la capucha
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.ellipse(104, 40, 14, 22, -0.5, 0, Math.PI * 2);
  ctx.fill();
  // hueco oscuro de la cara
  ctx.beginPath();
  ctx.ellipse(128, 86, 38, 36, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#140A2A';
  ctx.fill();
  // cara del gremlin (morado claro, mitad inferior)
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(128, 86, 38, 36, 0, 0, Math.PI * 2);
  ctx.clip();
  U.glossyEllipse(ctx, 128, 102, 30, 24, PURPLE + 0x202020, { lw: 0.1, rim: false });
  ctx.restore();
  // ojos cian brillantes (enfadados)
  if (hurt) {
    ctx.strokeStyle = '#80DEEA';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (const ex of [114, 142]) {
      ctx.beginPath();
      ctx.moveTo(ex - 7, 74);
      ctx.quadraticCurveTo(ex - 3, 82, ex, 76);
      ctx.quadraticCurveTo(ex + 3, 70, ex + 7, 78);
      ctx.stroke();
    }
  } else {
    for (const [ex, dir] of [[113, 1], [143, -1]]) {
      glow(ctx, ex, 78, 16, 'rgba(0,229,255,0.6)');
      ctx.beginPath();
      ctx.moveTo(ex - 11 * dir, 72);
      ctx.quadraticCurveTo(ex, 70, ex + 11 * dir, 78);
      ctx.quadraticCurveTo(ex, 88, ex - 11 * dir, 72);
      ctx.closePath();
      ctx.fillStyle = '#84FFFF';
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex - 2 * dir, 76, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // sonrisa pícara
  ctx.strokeStyle = '#2A1660';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(116, 100);
  ctx.quadraticCurveTo(128, 108, 142, 98);
  ctx.stroke();
  ctx.lineCap = 'butt';
  // broche de gema
  glow(ctx, 128, 132, 14, 'rgba(224,64,251,0.6)');
  U.glossyEllipse(ctx, 128, 132, 9, 9, 0xaa00ff, { lw: 3 });
  if (hurt) {
    // capucha rasgada y estrellitas de mareo
    ctx.fillStyle = '#140A2A';
    ctx.beginPath();
    ctx.moveTo(168, 40);
    ctx.lineTo(176, 50);
    ctx.lineTo(166, 52);
    ctx.closePath();
    ctx.fill();
    bandage(ctx, 92, 60, 28, 11, -0.6);
    sparkStar(ctx, 96, 18, 8);
    sparkStar(ctx, 160, 10, 6);
  }
}

// ---------------------------------------------------------------------------
// REY DE LAS SOMBRAS: gigantón redondo morado oscuro, cuernos, corona de cristal, sonrisa de dientes,
// capa estrellada y aura de llamas violetas.
// ---------------------------------------------------------------------------
function drawShadowKing(ctx, U, hurt) {
  const BODY = 0x3d2a8a;
  // aura de llamas
  glow(ctx, 128, 140, 124, hurt ? 'rgba(124,77,255,0.35)' : 'rgba(124,77,255,0.55)', 'rgba(124,77,255,0)');
  const rnd = U.rng(7);
  for (let i = 0; i < 9; i++) {
    const a = Math.PI + (i / 8) * Math.PI;
    const fx = 128 + Math.cos(a) * 100,
      fy = 150 + Math.sin(a) * 96;
    ctx.beginPath();
    ctx.moveTo(fx - 12, fy + 14);
    ctx.quadraticCurveTo(fx - 8 + rnd() * 6, fy - 22 - rnd() * 14, fx + Math.cos(a) * 10, fy - 30 - rnd() * 10);
    ctx.quadraticCurveTo(fx + 12, fy - 8, fx + 12, fy + 14);
    ctx.closePath();
    ctx.fillStyle = 'rgba(179,136,255,0.45)';
    ctx.fill();
  }
  shadowEllipse(ctx, 128, 246, 82, 9);
  // capa estrellada
  ctx.beginPath();
  ctx.moveTo(62, 104);
  ctx.quadraticCurveTo(18, 170, 26, 238);
  ctx.lineTo(230, 238);
  ctx.quadraticCurveTo(238, 170, 194, 104);
  ctx.closePath();
  fillStroke(ctx, vGrad(ctx, 100, 240, ['#4527A0', '#1A0F45']), 6);
  ctx.fillStyle = '#E1BEE7';
  for (let i = 0; i < 14; i++) sparkStar(ctx, 36 + rnd() * 184, 130 + rnd() * 100, 2 + rnd() * 3, 'rgba(225,190,231,0.9)');
  // borde violeta de la capa
  ctx.strokeStyle = '#7C4DFF';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(30, 232);
  ctx.quadraticCurveTo(24, 172, 64, 110);
  ctx.moveTo(226, 232);
  ctx.quadraticCurveTo(232, 172, 192, 110);
  ctx.stroke();
  // pies
  U.glossyEllipse(ctx, 98, 234, 24, 12, BODY, { lw: 5 });
  U.glossyEllipse(ctx, 158, 234, 24, 12, BODY, { lw: 5 });
  // cuerpo enorme
  U.glossyEllipse(ctx, 128, 158, 86, 80, BODY, { lw: 7 });
  // panza
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(128, 184, 54, 46, 0, 0, Math.PI * 2);
  ctx.fillStyle = vGrad(ctx, 140, 230, ['#7E57C2', '#5E35B1']);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.ellipse(112, 166, 22, 10, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // brazos cortos
  U.glossyEllipse(ctx, 50, 172, 18, 26, BODY, { lw: 5 });
  U.glossyEllipse(ctx, 206, 172, 18, 26, BODY, { lw: 5 });
  // cuernos
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(128 + dir * 44, 96);
    ctx.quadraticCurveTo(128 + dir * 88, 84, 128 + dir * 84, 40);
    ctx.quadraticCurveTo(128 + dir * 70, 70, 128 + dir * 30, 84);
    ctx.closePath();
    fillStroke(ctx, vGrad(ctx, 40, 100, ['#D1C4E9', '#7E57C2']), 5);
  }
  // corona de cristal
  ctx.beginPath();
  ctx.moveTo(88, 84);
  ctx.lineTo(84, 38);
  ctx.lineTo(104, 58);
  ctx.lineTo(116, 26);
  ctx.lineTo(128, 52);
  ctx.lineTo(140, 26);
  ctx.lineTo(152, 58);
  ctx.lineTo(172, 38);
  ctx.lineTo(168, 84);
  ctx.closePath();
  if (hurt) {
    ctx.save();
    ctx.translate(128, 60);
    ctx.rotate(0.22);
    ctx.translate(-128, -60);
  }
  fillStroke(ctx, vGrad(ctx, 26, 84, ['#EDE7F6', '#B388FF', '#651FFF']), 5);
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.beginPath();
  ctx.moveTo(98, 76);
  ctx.lineTo(96, 52);
  ctx.lineTo(104, 62);
  ctx.closePath();
  ctx.fill();
  U.glossyEllipse(ctx, 128, 70, 8, 10, 0xd500f9, { lw: 3 });
  if (hurt) ctx.restore();
  // cara
  U.drawEyes(ctx, 128, 122, 46, { look: -0.4, mood: hurt ? 'hurt' : 'angry', iris: '#B388FF', gap: 0.9 });
  // sonrisa con dientes
  ctx.beginPath();
  ctx.moveTo(84, 146);
  ctx.quadraticCurveTo(128, 196, 172, 146);
  ctx.quadraticCurveTo(128, 162, 84, 146);
  ctx.closePath();
  ctx.fillStyle = '#1A0F2E';
  ctx.fill();
  ctx.fillStyle = '#FFF8E1';
  for (let i = 0; i < 7; i++) {
    const tx = 92 + i * 12;
    const ty = 147 + Math.sin((i / 6) * Math.PI) * 8;
    ctx.beginPath();
    ctx.moveTo(tx - 5, ty);
    ctx.lineTo(tx + 5, ty);
    ctx.lineTo(tx, ty + 9);
    ctx.closePath();
    ctx.fill();
  }
  ctx.lineWidth = 4;
  ctx.strokeStyle = OUT;
  ctx.beginPath();
  ctx.moveTo(84, 146);
  ctx.quadraticCurveTo(128, 196, 172, 146);
  ctx.stroke();
  if (hurt) {
    bandage(ctx, 172, 112, 34, 13, 0.5);
    sparkStar(ctx, 60, 70, 9);
    sparkStar(ctx, 200, 80, 7);
  }
}

// ---------------------------------------------------------------------------
// EMPERADOR GALÁCTICO: gremlin morado con corona en una cúpula de cristal sobre un mech rojo y dorado,
// núcleo con rayo en el pecho y gran corona dorada sobre la cúpula.
// ---------------------------------------------------------------------------
function drawEmperor(ctx, U, hurt) {
  const RED = 0xd84315;
  const GOLD = 0xffc93c;
  const GRAY = 0x90a4ae;
  shadowEllipse(ctx, 128, 247, 84, 9);
  // piernas
  for (const lx of [94, 162]) {
    joint(ctx, U, lx - 12, 196, 24, 22);
    glossyBox(ctx, U, lx - 26, 214, 52, 32, 12, RED, { lw: 5 });
    glossyBox(ctx, U, lx - 10, 206, 20, 14, 7, GOLD, { lw: 3 });
  }
  // brazos
  for (const [ax, dir] of [[34, -1], [222, 1]]) {
    joint(ctx, U, ax - 10, 120, 20, 48);
    glossyBox(ctx, U, ax - 22, 160, 44, 46, 14, RED, { lw: 5 });
    glossyBox(ctx, U, ax - 16, 166, 12, 30, 5, GOLD, { lw: 2, shine: false });
    // mano metálica
    ctx.fillStyle = U.hex(GRAY);
    for (let f = 0; f < 3; f++) {
      U.roundRect(ctx, ax - 16 + f * 11, 204, 9, 20, 4);
      fillStroke(ctx, U.hex(GRAY), 3);
    }
    void dir;
  }
  // torso
  glossyBox(ctx, U, 52, 100, 152, 104, 30, RED, { lw: 6 });
  glossyBox(ctx, U, 76, 108, 104, 74, 24, GOLD, { lw: 5 });
  // núcleo con rayo
  glow(ctx, 128, 146, 36, hurt ? 'rgba(255,87,34,0.45)' : 'rgba(255,214,0,0.75)');
  U.glossyEllipse(ctx, 128, 146, 26, 26, 0xe53935, { lw: 5 });
  ctx.beginPath();
  ctx.arc(128, 146, 19, 0, Math.PI * 2);
  ctx.fillStyle = hurt ? '#8D2B1F' : '#FF7043';
  ctx.fill();
  bolt(ctx, 128, 146, 14, hurt ? '#FFB74D' : '#FFEB3B');
  // cintura
  glossyBox(ctx, U, 84, 186, 88, 18, 8, GRAY, { lw: 4 });
  // hombreras doradas
  U.glossyEllipse(ctx, 50, 116, 26, 22, RED, { lw: 5 });
  U.glossyEllipse(ctx, 206, 116, 26, 22, RED, { lw: 5 });
  glossyBox(ctx, U, 36, 106, 16, 22, 6, GOLD, { lw: 3, shine: false });
  glossyBox(ctx, U, 204, 106, 16, 22, 6, GOLD, { lw: 3, shine: false });
  // cabina (base) y cúpula de cristal con el piloto
  glossyBox(ctx, U, 86, 92, 84, 18, 8, GRAY, { lw: 4 });
  ctx.save();
  ctx.beginPath();
  ctx.arc(128, 94, 46, Math.PI, 0);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = 'rgba(178,235,242,0.35)';
  ctx.fillRect(80, 40, 96, 60);
  // piloto: gremlin morado con coronita
  U.glossyEllipse(ctx, 128, 86, 26, 24, 0x8e5bd6, { lw: 4 });
  U.drawEyes(ctx, 128, 80, 18, { look: -0.5, mood: hurt ? 'hurt' : 'normal', iris: '#7CB342', gap: 1.05 });
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(120, 94);
  ctx.quadraticCurveTo(128, 99, 136, 94);
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(124, 94, 4, 4);
  ctx.fillRect(130, 94, 4, 4);
  // coronita del piloto
  ctx.beginPath();
  ctx.moveTo(118, 64);
  ctx.lineTo(116, 54);
  ctx.lineTo(123, 59);
  ctx.lineTo(128, 50);
  ctx.lineTo(133, 59);
  ctx.lineTo(140, 54);
  ctx.lineTo(138, 64);
  ctx.closePath();
  fillStroke(ctx, '#FFD54F', 2);
  ctx.restore();
  // cristal (brillos y borde)
  ctx.beginPath();
  ctx.arc(128, 94, 46, Math.PI, 0);
  ctx.closePath();
  ctx.lineWidth = 5;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(128, 94, 38, Math.PI * 1.15, Math.PI * 1.45);
  ctx.stroke();
  if (hurt) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(150, 54);
    ctx.lineTo(142, 66);
    ctx.lineTo(152, 72);
    ctx.lineTo(144, 88);
    ctx.moveTo(142, 66);
    ctx.lineTo(132, 62);
    ctx.stroke();
  }
  // gran corona dorada sobre la cúpula
  ctx.beginPath();
  ctx.moveTo(96, 46);
  ctx.lineTo(90, 14);
  ctx.lineTo(108, 30);
  ctx.lineTo(118, 6);
  ctx.lineTo(128, 26);
  ctx.lineTo(138, 6);
  ctx.lineTo(148, 30);
  ctx.lineTo(166, 14);
  ctx.lineTo(160, 46);
  ctx.closePath();
  if (hurt) {
    ctx.save();
    ctx.translate(128, 30);
    ctx.rotate(-0.25);
    ctx.translate(-128, -30);
  }
  fillStroke(ctx, vGrad(ctx, 6, 46, ['#FFF59D', '#FFC93C', '#E69A00']), 5);
  for (const [bx, by] of [[90, 14], [118, 6], [138, 6], [166, 14]]) U.glossyEllipse(ctx, bx, by, 5, 5, GOLD, { lw: 2 });
  U.glossyEllipse(ctx, 128, 36, 6, 6, 0xe53935, { lw: 2 });
  if (hurt) ctx.restore();
  if (hurt) {
    sparkStar(ctx, 64, 150, 10);
    sparkStar(ctx, 196, 176, 8);
    for (const [sx, sy, r] of [[210, 70, 13], [222, 54, 9]]) {
      ctx.fillStyle = 'rgba(96,96,110,0.55)';
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// ---------------------------------------------------------------------------
// Efectos y piezas
// ---------------------------------------------------------------------------
/** Rayo láser horizontal (se estira entre dos puntos); centro blanco, halo rojo */
function drawLaser(ctx, W, H, core = '#FFFFFF', halo = 'rgba(255,23,68,') {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, `${halo}0)`);
  g.addColorStop(0.3, `${halo}0.55)`);
  g.addColorStop(0.5, `${halo}1)`);
  g.addColorStop(0.7, `${halo}0.55)`);
  g.addColorStop(1, `${halo}0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = core;
  U_round(ctx, 0, H * 0.42, W, H * 0.16, H * 0.08);
  ctx.fill();
}
function U_round(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawMissile(ctx, U) {
  // mirando a la derecha: cuerpo gris, punta roja, aletas amarillas
  ctx.beginPath();
  ctx.moveTo(16, 10);
  ctx.lineTo(4, 2);
  ctx.lineTo(10, 20);
  ctx.lineTo(4, 38);
  ctx.lineTo(16, 30);
  ctx.closePath();
  fillStroke(ctx, '#FFC93C', 3);
  glossyBox(ctx, U, 12, 10, 58, 20, 9, 0xcfd8dc, { lw: 3 });
  ctx.beginPath();
  ctx.moveTo(68, 9);
  ctx.quadraticCurveTo(94, 20, 68, 31);
  ctx.closePath();
  fillStroke(ctx, '#E53935', 3);
  ctx.fillStyle = '#E53935';
  ctx.fillRect(30, 12, 6, 16);
}

function drawMagnet(ctx, U, S) {
  const c = S / 2;
  glow(ctx, c, c, c, 'rgba(255,82,82,0.35)');
  ctx.save();
  ctx.translate(c, c + 4);
  ctx.beginPath();
  ctx.arc(0, 0, S * 0.3, Math.PI, 0, false);
  ctx.lineTo(S * 0.3, S * 0.22);
  ctx.lineTo(S * 0.14, S * 0.22);
  ctx.lineTo(S * 0.14, 0);
  ctx.arc(0, 0, S * 0.14, 0, Math.PI, true);
  ctx.lineTo(-S * 0.14, S * 0.22);
  ctx.lineTo(-S * 0.3, S * 0.22);
  ctx.closePath();
  const g = ctx.createLinearGradient(-S * 0.3, -S * 0.3, S * 0.3, S * 0.2);
  g.addColorStop(0, '#FF8A80');
  g.addColorStop(0.5, '#E53935');
  g.addColorStop(1, '#8E1B1B');
  fillStroke(ctx, g, 5);
  for (const sx of [-1, 1]) {
    U_round(ctx, sx > 0 ? S * 0.14 : -S * 0.3, S * 0.13, S * 0.16, S * 0.12, 3);
    fillStroke(ctx, '#ECEFF1', 4);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath();
  ctx.ellipse(-S * 0.16, -S * 0.2, S * 0.08, S * 0.04, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  void U;
}

function drawFog(ctx, S, U) {
  const rnd = U.rng(31);
  for (let i = 0; i < 14; i++) {
    const x = S * (0.25 + rnd() * 0.5),
      y = S * (0.28 + rnd() * 0.44),
      r = S * (0.16 + rnd() * 0.16);
    glow(ctx, x, y, r, 'rgba(18,8,40,0.55)', 'rgba(18,8,40,0)');
  }
  glow(ctx, S / 2, S / 2, S * 0.42, 'rgba(26,12,56,0.85)', 'rgba(26,12,56,0)');
  // ojitos que brillan en la oscuridad (ambiente, no son enemigos)
  ctx.fillStyle = 'rgba(179,136,255,0.7)';
  for (const [x, y] of [[0.4, 0.45], [0.62, 0.58]]) {
    ctx.beginPath();
    ctx.ellipse(S * x - 5, S * y, 3, 4, 0, 0, Math.PI * 2);
    ctx.ellipse(S * x + 5, S * y, 3, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Dibujada en HORIZONTAL (128×64): Block gira 90º los bloques verticales alargados (h ≥ 2·w)
function drawShadowBarrier(ctx, U, W, H, stage) {
  U.roundRect(ctx, 4, 4, W - 8, H - 8, 12);
  const hg = ctx.createLinearGradient(0, 0, W, 0);
  hg.addColorStop(0, 'rgba(124,77,255,0.92)');
  hg.addColorStop(0.5, 'rgba(69,39,160,0.88)');
  hg.addColorStop(1, 'rgba(26,15,69,0.92)');
  fillStroke(ctx, hg, 6, '#1A0F45');
  ctx.save();
  U.roundRect(ctx, 4, 4, W - 8, H - 8, 12);
  ctx.clip();
  // runas
  ctx.strokeStyle = 'rgba(234,128,252,0.85)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    const x = W * (0.22 + i * 0.28);
    const r = H * 0.18;
    ctx.beginPath();
    ctx.arc(x, H / 2, r, 0, Math.PI * 2);
    ctx.moveTo(x, H / 2 - r);
    ctx.lineTo(x, H / 2 + r);
    ctx.moveTo(x - r * 0.8, H / 2);
    ctx.lineTo(x + r * 0.8, H / 2);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(8, 8, W - 16, H * 0.16);
  if (stage > 0) {
    ctx.strokeStyle = 'rgba(20,10,40,0.9)';
    ctx.lineWidth = 3;
    const rnd = U.rng(stage * 13);
    for (let c = 0; c < stage * 2; c++) {
      let px = 6,
        py = H * (0.2 + rnd() * 0.6);
      ctx.beginPath();
      ctx.moveTo(px, py);
      for (let k = 0; k < 5; k++) {
        py += (rnd() - 0.5) * H * 0.4;
        px += W / 5;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawRune(ctx, U, S) {
  const c = S / 2;
  glow(ctx, c, c, c, 'rgba(213,0,249,0.5)');
  ctx.strokeStyle = '#EA80FC';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(c, c, S * 0.36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(c, c, S * 0.28, 0, Math.PI * 2);
  ctx.stroke();
  U.starPath(ctx, c, c, S * 0.26, S * 0.11, 5);
  ctx.stroke();
}

function drawGenerator(ctx, U, W, H, stage) {
  // pilón de energía: base metálica, bobinas doradas y orbe cian
  glossyBox(ctx, U, 8, H - 30, W - 16, 26, 8, 0x78909c, { lw: 4 });
  glossyBox(ctx, U, W * 0.3, H * 0.3, W * 0.4, H * 0.5, 8, 0x546e7a, { lw: 4 });
  for (let i = 0; i < 3; i++) glossyBox(ctx, U, W * 0.22, H * (0.36 + i * 0.13), W * 0.56, H * 0.07, 5, 0xffc93c, { lw: 3, shine: false });
  const ok = stage === 0;
  glow(ctx, W / 2, H * 0.2, W * 0.42, ok ? 'rgba(100,255,218,0.9)' : 'rgba(100,255,218,0.4)');
  U.glossyEllipse(ctx, W / 2, H * 0.2, W * 0.2, W * 0.2, ok ? 0x64ffda : 0x26a69a, { lw: 4 });
  if (stage > 0) {
    ctx.strokeStyle = 'rgba(30,20,40,0.9)';
    ctx.lineWidth = 3;
    const rnd = U.rng(stage * 7);
    for (let c = 0; c < stage * 2; c++) {
      let px = W * (0.3 + rnd() * 0.4),
        py = H * 0.32;
      ctx.beginPath();
      ctx.moveTo(px, py);
      for (let k = 0; k < 4; k++) {
        px += (rnd() - 0.5) * W * 0.3;
        py += H * 0.12;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    sparkStar(ctx, W * 0.75, H * 0.45, 7);
  }
}

function drawMeteor(ctx, U, S) {
  // estela de fuego hacia arriba-derecha y roca abajo-izquierda
  const g = ctx.createLinearGradient(S, 0, S * 0.35, S * 0.65);
  g.addColorStop(0, 'rgba(255,214,0,0)');
  g.addColorStop(0.5, 'rgba(255,145,0,0.7)');
  g.addColorStop(1, 'rgba(255,87,34,0.95)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(S * 0.98, S * 0.02);
  ctx.lineTo(S * 0.226, S * 0.506);
  ctx.quadraticCurveTo(S * 0.3, S * 0.86, S * 0.494, S * 0.774);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,241,118,0.6)';
  ctx.beginPath();
  ctx.moveTo(S * 0.9, S * 0.1);
  ctx.lineTo(S * 0.3, S * 0.56);
  ctx.lineTo(S * 0.44, S * 0.7);
  ctx.closePath();
  ctx.fill();
  glow(ctx, S * 0.36, S * 0.64, S * 0.34, 'rgba(255,171,64,0.8)');
  U.glossyEllipse(ctx, S * 0.36, S * 0.64, S * 0.2, S * 0.18, 0x8d6e63, { lw: 4 });
  ctx.fillStyle = 'rgba(62,39,35,0.6)';
  for (const [x, y, r] of [[0.3, 0.6, 0.04], [0.42, 0.7, 0.03], [0.38, 0.55, 0.025]]) {
    ctx.beginPath();
    ctx.arc(S * x, S * y, S * r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPod(ctx, U, S) {
  // cápsula de escape del Emperador: el pilotito huye en una burbuja
  glow(ctx, S / 2, S * 0.85, S * 0.25, 'rgba(255,171,64,0.8)');
  ctx.beginPath();
  ctx.moveTo(S * 0.38, S * 0.78);
  ctx.lineTo(S * 0.5, S * 0.98);
  ctx.lineTo(S * 0.62, S * 0.78);
  ctx.closePath();
  ctx.fillStyle = '#FFAB40';
  ctx.fill();
  glossyBox(ctx, U, S * 0.26, S * 0.6, S * 0.48, S * 0.2, 8, 0xd84315, { lw: 4 });
  U.glossyEllipse(ctx, S / 2, S * 0.45, S * 0.17, S * 0.16, 0x8e5bd6, { lw: 3 });
  U.drawEyes(ctx, S / 2, S * 0.42, S * 0.12, { look: 0.6, mood: 'hurt' });
  ctx.beginPath();
  ctx.arc(S / 2, S * 0.6, S * 0.28, Math.PI, 0);
  ctx.closePath();
  ctx.fillStyle = 'rgba(178,235,242,0.3)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = OUT;
  ctx.stroke();
}

// ---------------------------------------------------------------------------
// Registro de generadores
// ---------------------------------------------------------------------------
const body = (fn) => (scene, key, U) => U.canvasTex(scene, key, 256, 256, (ctx) => fn(ctx, U, key.endsWith('_hurt')));

export default {
  boss_robot: body(drawRobot),
  boss_robot_hurt: body(drawRobot),
  boss_shadowlord: body(drawShadowLord),
  boss_shadowlord_hurt: body(drawShadowLord),
  boss_shadowking: body(drawShadowKing),
  boss_shadowking_hurt: body(drawShadowKing),
  boss_emperor: body(drawEmperor),
  boss_emperor_hurt: body(drawEmperor),

  fx_robot_laser: (scene, key, U) => U.canvasTex(scene, key, 128, 48, (ctx, W, H) => drawLaser(ctx, W, H)),
  fx_emperor_laser: (scene, key, U) => U.canvasTex(scene, key, 128, 48, (ctx, W, H) => drawLaser(ctx, W, H, '#FFFFFF', 'rgba(100,255,218,')),
  fx_robot_missile: (scene, key, U) => U.canvasTex(scene, key, 96, 40, (ctx) => drawMissile(ctx, U)),
  fx_robot_magnet: (scene, key, U) => U.canvasTex(scene, key, 128, 128, (ctx, S) => drawMagnet(ctx, U, S)),
  fx_shadow_fog: (scene, key, U) => U.canvasTex(scene, key, 256, 256, (ctx, S) => drawFog(ctx, S, U)),
  fx_shadow_barrier: (scene, key, U) => U.canvasTex(scene, key, 128, 64, (ctx, W, H) => drawShadowBarrier(ctx, U, W, H, 0)),
  fx_shadow_barrier_cracked1: (scene, key, U) => U.canvasTex(scene, key, 128, 64, (ctx, W, H) => drawShadowBarrier(ctx, U, W, H, 1)),
  fx_shadow_barrier_cracked2: (scene, key, U) => U.canvasTex(scene, key, 128, 64, (ctx, W, H) => drawShadowBarrier(ctx, U, W, H, 2)),
  fx_shadow_rune: (scene, key, U) => U.canvasTex(scene, key, 128, 128, (ctx, S) => drawRune(ctx, U, S)),
  fx_emperor_generator: (scene, key, U) => U.canvasTex(scene, key, 80, 104, (ctx, W, H) => drawGenerator(ctx, U, W, H, 0)),
  fx_emperor_generator_cracked1: (scene, key, U) => U.canvasTex(scene, key, 80, 104, (ctx, W, H) => drawGenerator(ctx, U, W, H, 1)),
  fx_emperor_generator_cracked2: (scene, key, U) => U.canvasTex(scene, key, 80, 104, (ctx, W, H) => drawGenerator(ctx, U, W, H, 2)),
  fx_boss_meteor: (scene, key, U) => U.canvasTex(scene, key, 128, 128, (ctx, S) => drawMeteor(ctx, U, S)),
  fx_emperor_pod: (scene, key, U) => U.canvasTex(scene, key, 128, 128, (ctx, S) => drawPod(ctx, U, S)),
};

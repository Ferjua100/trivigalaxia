// Texturas procedurales de los 5 pájaros nuevos (dueño: agente birds).
// Estilo "glossy cartoon" del arte de Higgsfield: degradados, luz de borde, contorno grueso oscuro,
// ojos grandes y un detalle matemático propio en cada uno:
//   bird_ice      Escarcha → cresta de copo de nieve en forma de «×» y carámbanos
//   bird_electric Chispa   → cresta de rayo, mejillas moradas y chapa «+» en la barriga
//   bird_ninja    Sombra   → cinta roja de ninja con chapa «−» y mirada decidida
//   bird_gravity  Órbita   → planeta con anillo sobre la cabeza que dibuja un «÷» y galaxia en la barriga
//   bird_meteor   Cometa   → cresta de llamas, cráteres y grietas de lava en forma de «=»
// 160×200 (40 px de margen arriba para la cresta), mirando a la derecha. Solo se dibujan si la clave NO llegó en assets/manifest.json.
//
// Efectos de las habilidades (fx_bird_*): copo, escarcha, remolino, corte, brasa, onda, lunita.
//
// También exporta BIRD_EYES: posición de los ojos en cada textura (procedural y arte del manifest)
// para el parpadeo de entities/Bird.js.

const S = 160; // ancho (la escala del sprite se calcula con el ancho)
const H = 200; // alto: 40 px extra arriba para que quepan las crestas (cometa, rayo, planeta…)
const CX = S / 2;
const CY = S * 0.56 + (H - S);
const R = S * 0.36;
// ojos (mismo cálculo que drawEyes con centro (CX+R*0.3, CY-R*0.18) y radio R*0.42)
const ER = R * 0.5;
const EYE_CX = CX + R * 0.26;
const EYE_CY = CY - R * 0.18;


/** Como U.shade pero devuelve un número 0xRRGGBB (glossyEllipse necesita número o '#hex') */
function sh(U, c, amt) {
  const m = U.shade(U.toNum(c), amt).match(/\d+/g);
  return (Number(m[0]) << 16) | (Number(m[1]) << 8) | Number(m[2]);
}

/** Cuerpo base común: cola, alas, cuerpo brillante, barriga, ojos y pico. o.* = variaciones */
function drawBody(ctx, U, o) {
  const body = U.toNum(o.body);
  const ink = o.ink || U.shade(body, -0.62);
  const lw = S * 0.028;
  if (o.behind) o.behind(ctx, U);
  // cola: abanico de tres plumas
  for (const [a, len] of [
    [-0.45, 0.9],
    [0, 1],
    [0.45, 0.85],
  ]) {
    ctx.save();
    ctx.translate(CX - R * 0.75, CY + R * 0.05);
    ctx.rotate(Math.PI + a);
    U.glossyEllipse(ctx, R * 0.28 * len, 0, R * 0.27 * len, R * 0.12, o.tail || sh(U, body, -0.18), { lw: S * 0.016, rim: false, shine: false, outline: ink });
    ctx.restore();
  }
  if (o.crest) o.crest(ctx, U, ink);
  U.glossyEllipse(ctx, CX, CY, R, R * 0.97, body, { lw, outline: ink });
  // barriga + marcas (recortadas al cuerpo)
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(CX, CY, R - lw * 0.5, R * 0.97 - lw * 0.5, 0, 0, Math.PI * 2);
  ctx.clip();
  const belly = U.toNum(o.belly);
  const g = ctx.createRadialGradient(CX + R * 0.05, CY + R * 0.45, R * 0.05, CX + R * 0.08, CY + R * 0.6, R * 0.75);
  g.addColorStop(0, U.shade(belly, 0.35));
  g.addColorStop(1, U.hex(belly));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(CX + R * 0.08, CY + R * 0.6, R * 0.7, R * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();
  if (o.mark) o.mark(ctx, U);
  ctx.restore();
  // ala delantera (pluma inclinada en el costado)
  ctx.save();
  ctx.translate(CX - R * 0.58, CY + R * 0.28);
  ctx.rotate(-0.55);
  U.glossyEllipse(ctx, 0, 0, R * 0.3, R * 0.17, o.wing || sh(U, body, 0.05), { lw: S * 0.016, rim: false, outline: ink });
  ctx.restore();
  if (o.wingTip) o.wingTip(ctx, U, ink);
  // mejillas
  if (o.cheek) {
    ctx.fillStyle = o.cheek;
    ctx.beginPath();
    ctx.ellipse(EYE_CX + ER * 0.9, EYE_CY + ER * 1.25, ER * 0.38, ER * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  U.drawEyes(ctx, EYE_CX, EYE_CY, ER, { look: 1, mood: o.mood || 'normal', iris: o.iris });
  if (o.brows) o.brows(ctx, U, ink);
  // pico
  ctx.fillStyle = o.beak || '#FFB020';
  ctx.beginPath();
  ctx.moveTo(CX + R * 0.55, CY + R * 0.04);
  ctx.quadraticCurveTo(CX + R * 1.28, CY + R * 0.14, CX + R * 0.6, CY + R * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = S * 0.018;
  ctx.strokeStyle = '#7A4300';
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(CX + R * 0.78, CY + R * 0.12, R * 0.12, R * 0.04, -0.15, 0, Math.PI * 2);
  ctx.fill();
  if (o.front) o.front(ctx, U, ink);
}

/** Chapa redonda con un símbolo matemático (estilo insignia brillante) */
function badge(ctx, U, x, y, r, color, symbol, ink = '#2B2D42') {
  U.glossyEllipse(ctx, x, y, r, r, color, { lw: r * 0.16, outline: ink, rim: false });
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = r * 0.28;
  ctx.lineCap = 'round';
  ctx.beginPath();
  const k = r * 0.48;
  if (symbol === '+' || symbol === '×') {
    const a = symbol === '×' ? Math.PI / 4 : 0;
    for (const t of [a, a + Math.PI / 2]) {
      ctx.moveTo(x - Math.cos(t) * k, y - Math.sin(t) * k);
      ctx.lineTo(x + Math.cos(t) * k, y + Math.sin(t) * k);
    }
  } else if (symbol === '−') {
    ctx.moveTo(x - k, y);
    ctx.lineTo(x + k, y);
  } else if (symbol === '=') {
    ctx.moveTo(x - k, y - k * 0.4);
    ctx.lineTo(x + k, y - k * 0.4);
    ctx.moveTo(x - k, y + k * 0.4);
    ctx.lineTo(x + k, y + k * 0.4);
  }
  ctx.stroke();
}

/** Rayo en zig-zag relleno (cresta de Chispa) */
function boltPath(ctx, pts) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

// ---------------------------------------------------------------------------
// Pájaros
// ---------------------------------------------------------------------------
function drawIce(ctx, U) {
  drawBody(ctx, U, {
    body: 0x7fd8ef,
    belly: 0xf3fbff,
    ink: '#1C5B78',
    iris: '#26A6D1',
    tail: 0xb3ecff,
    cheek: 'rgba(255,170,200,0.45)',
    crest(ctx2, U2, ink) {
      // copo de nieve «×»: 6 brazos con ramitas, de hielo brillante
      const x = CX - R * 0.05,
        y = CY - R * 1.12,
        L = R * 0.5;
      ctx2.save();
      ctx2.lineCap = 'round';
      for (const pass of [0, 1]) {
        ctx2.strokeStyle = pass ? '#E8FBFF' : ink;
        ctx2.lineWidth = pass ? S * 0.035 : S * 0.065;
        ctx2.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = Math.PI / 4 + (i * Math.PI) / 3;
          const ex = x + Math.cos(a) * L,
            ey = y + Math.sin(a) * L * 0.9;
          ctx2.moveTo(x, y);
          ctx2.lineTo(ex, ey);
          for (const s of [-1, 1]) {
            const bx = x + Math.cos(a) * L * 0.6,
              by = y + Math.sin(a) * L * 0.55;
            ctx2.moveTo(bx, by);
            ctx2.lineTo(bx + Math.cos(a + s * 0.8) * L * 0.28, by + Math.sin(a + s * 0.8) * L * 0.28);
          }
        }
        ctx2.stroke();
      }
      U2.glossyEllipse(ctx2, x, y, R * 0.12, R * 0.12, 0xb3ecff, { lw: S * 0.014, outline: ink });
      ctx2.restore();
    },
    mark(ctx2, U2) {
      // pelusa blanca en la barriga + chapa «×»
      ctx2.fillStyle = 'rgba(255,255,255,0.9)';
      for (let i = 0; i < 9; i++) {
        ctx2.beginPath();
        ctx2.arc(CX - R * 0.45 + i * R * 0.13, CY + R * 0.22 + Math.sin(i * 1.7) * R * 0.04, R * 0.1, 0, Math.PI * 2);
        ctx2.fill();
      }
      badge(ctx2, U2, CX + R * 0.1, CY + R * 0.6, R * 0.2, 0x29b6f6, '×', '#1C5B78');
    },
    wingTip(ctx2) {
      // carámbanos colgando del ala
      ctx2.fillStyle = '#E1F8FF';
      ctx2.strokeStyle = '#1C5B78';
      ctx2.lineWidth = S * 0.01;
      for (let i = 0; i < 3; i++) {
        const x = CX - R * 0.55 + i * R * 0.16,
          y = CY + R * 0.47;
        ctx2.beginPath();
        ctx2.moveTo(x - R * 0.06, y);
        ctx2.lineTo(x + R * 0.06, y);
        ctx2.lineTo(x, y + R * (0.22 - i * 0.04));
        ctx2.closePath();
        ctx2.fill();
        ctx2.stroke();
      }
    },
    brows(ctx2) {
      ctx2.strokeStyle = '#1C5B78';
      ctx2.lineWidth = S * 0.022;
      ctx2.lineCap = 'round';
      for (const [dx, tilt] of [
        [-0.55, -0.1],
        [0.55, 0.1],
      ]) {
        ctx2.beginPath();
        ctx2.arc(EYE_CX + dx * ER, EYE_CY - ER * 0.95, ER * 0.42, Math.PI * 1.2 + tilt, Math.PI * 1.8 + tilt);
        ctx2.stroke();
      }
    },
    beak: '#9FE3FF',
  });
}

function drawElectric(ctx, U) {
  drawBody(ctx, U, {
    body: 0xffd23a,
    belly: 0xfff6c7,
    ink: '#5A3A00',
    iris: '#F59E0B',
    tail: 0x8e5bd6,
    wing: 0x8e5bd6,
    mood: 'normal',
    crest(ctx2, U2, ink) {
      // rayo con contorno morado y brillo
      const pts = [
        [CX - R * 0.1, CY - R * 0.8],
        [CX + R * 0.08, CY - R * 1.32],
        [CX - R * 0.02, CY - R * 1.32],
        [CX + R * 0.28, CY - R * 1.78],
        [CX + R * 0.12, CY - R * 1.2],
        [CX + R * 0.24, CY - R * 1.2],
        [CX + R * 0.18, CY - R * 0.82],
      ];
      ctx2.save();
      ctx2.shadowColor = 'rgba(255,240,120,0.9)';
      ctx2.shadowBlur = S * 0.06;
      boltPath(ctx2, pts);
      const g = ctx2.createLinearGradient(CX, CY - R * 1.8, CX, CY - R * 0.8);
      g.addColorStop(0, '#FFF9C4');
      g.addColorStop(1, '#FFB300');
      ctx2.fillStyle = g;
      ctx2.fill();
      ctx2.shadowBlur = 0;
      ctx2.lineWidth = S * 0.022;
      ctx2.strokeStyle = '#6A3FB5';
      ctx2.lineJoin = 'round';
      ctx2.stroke();
      ctx2.restore();
      // destellos
      ctx2.fillStyle = '#FFF59D';
      for (const [x, y, r] of [
        [CX - R * 0.55, CY - R * 1.3, 0.07],
        [CX + R * 0.6, CY - R * 1.45, 0.09],
      ]) {
        U2.starPath(ctx2, x, y, R * r * 2, R * r * 0.7, 4);
        ctx2.fill();
      }
    },
    mark(ctx2, U2) {
      // franjas moradas en los lados y chapa «+»
      ctx2.fillStyle = '#8E5BD6';
      ctx2.beginPath();
      ctx2.moveTo(CX - R, CY - R * 0.55);
      ctx2.lineTo(CX - R * 0.45, CY - R * 0.35);
      ctx2.lineTo(CX - R * 0.7, CY - R * 0.15);
      ctx2.lineTo(CX - R * 0.3, CY + R * 0.02);
      ctx2.lineTo(CX - R, CY + R * 0.1);
      ctx2.closePath();
      ctx2.fill();
      ctx2.beginPath();
      ctx2.ellipse(EYE_CX - ER * 0.55, EYE_CY, ER * 0.72, ER * 0.8, 0, 0, Math.PI * 2);
      ctx2.fill();
      badge(ctx2, U2, CX + R * 0.08, CY + R * 0.6, R * 0.2, 0x8e5bd6, '+', '#3E2272');
    },
    brows(ctx2) {
      ctx2.strokeStyle = '#6A3FB5';
      ctx2.lineWidth = S * 0.03;
      ctx2.lineCap = 'round';
      ctx2.beginPath();
      ctx2.moveTo(EYE_CX - ER * 1.05, EYE_CY - ER * 1.05);
      ctx2.lineTo(EYE_CX - ER * 0.2, EYE_CY - ER * 0.85);
      ctx2.moveTo(EYE_CX + ER * 0.3, EYE_CY - ER * 0.9);
      ctx2.lineTo(EYE_CX + ER * 1.0, EYE_CY - ER * 1.1);
      ctx2.stroke();
    },
    cheek: 'rgba(255,120,80,0.45)',
  });
}

function drawNinja(ctx, U) {
  drawBody(ctx, U, {
    body: 0x34426b,
    belly: 0x5d6b93,
    ink: '#11172B',
    iris: '#E2572B',
    mood: 'angry',
    tail: 0x283255,
    behind(ctx2) {
      // colas de la cinta ondeando hacia atrás
      ctx2.save();
      ctx2.fillStyle = '#E53935';
      ctx2.strokeStyle = '#7A0E0E';
      ctx2.lineWidth = S * 0.014;
      for (const [dy, len] of [
        [-0.05, 1.0],
        [0.12, 0.85],
      ]) {
        ctx2.beginPath();
        const x0 = CX - R * 0.75,
          y0 = CY - R * 0.55 + dy * R;
        ctx2.moveTo(x0, y0);
        ctx2.bezierCurveTo(x0 - R * 0.4, y0 - R * 0.3, x0 - R * 0.7 * len, y0 + R * 0.1, x0 - R * 1.05 * len, y0 - R * 0.15);
        ctx2.lineTo(x0 - R * 0.95 * len, y0 + R * 0.08);
        ctx2.bezierCurveTo(x0 - R * 0.6 * len, y0 + R * 0.3, x0 - R * 0.3, y0 + R * 0.05, x0, y0 + R * 0.14);
        ctx2.closePath();
        ctx2.fill();
        ctx2.stroke();
      }
      ctx2.restore();
    },
    crest(ctx2, U2, ink) {
      // mechón de plumas
      for (const [dx, h, a] of [
        [-0.15, 0.35, -0.4],
        [0.05, 0.42, -0.15],
      ]) {
        ctx2.save();
        ctx2.translate(CX + dx * R, CY - R * 0.92);
        ctx2.rotate(a);
        U2.glossyEllipse(ctx2, 0, -R * h * 0.5, R * 0.1, R * h * 0.6, 0x3f4e7c, { lw: S * 0.014, rim: false, outline: ink });
        ctx2.restore();
      }
    },
    mark(ctx2, U2) {
      // cinta roja sobre la frente con chapa metálica «−»
      ctx2.fillStyle = '#E53935';
      ctx2.beginPath();
      ctx2.moveTo(CX - R * 1.05, CY - R * 0.62);
      ctx2.quadraticCurveTo(CX, CY - R * 0.95, CX + R * 1.05, CY - R * 0.55);
      ctx2.lineTo(CX + R * 1.05, CY - R * 0.33);
      ctx2.quadraticCurveTo(CX, CY - R * 0.72, CX - R * 1.05, CY - R * 0.4);
      ctx2.closePath();
      ctx2.fill();
      ctx2.fillStyle = 'rgba(255,255,255,0.3)';
      ctx2.fillRect(CX - R, CY - R * 0.78, R * 2, R * 0.04);
      ctx2.fillStyle = 'rgba(255,255,255,0.18)';
      ctx2.beginPath();
      ctx2.ellipse(CX + R * 0.05, CY + R * 0.55, R * 0.5, R * 0.18, 0, 0, Math.PI * 2);
      ctx2.fill();
    },
    front(ctx2, U2) {
      // chapa metálica con el signo «−» en la cinta
      U2.glossyEllipse(ctx2, CX - R * 0.2, CY - R * 0.68, R * 0.17, R * 0.13, 0xcfd8dc, { lw: S * 0.012, outline: '#37474F', rim: false });
      ctx2.strokeStyle = '#37474F';
      ctx2.lineWidth = S * 0.018;
      ctx2.lineCap = 'round';
      ctx2.beginPath();
      ctx2.moveTo(CX - R * 0.29, CY - R * 0.68);
      ctx2.lineTo(CX - R * 0.11, CY - R * 0.68);
      ctx2.stroke();
    },
    beak: '#FFC02E',
  });
}

function drawGravity(ctx, U) {
  drawBody(ctx, U, {
    body: 0x6a4fc0,
    belly: 0x8c6fe0,
    ink: '#21124F',
    iris: '#8E5BE8',
    cheek: 'rgba(255,140,220,0.4)',
    behind(ctx2) {
      // parte trasera del anillo del planeta
      ctx2.save();
      ctx2.strokeStyle = '#3E2A86';
      ctx2.lineWidth = S * 0.05;
      ctx2.beginPath();
      ctx2.ellipse(CX + R * 0.02, CY - R * 1.12, R * 0.72, R * 0.17, -0.18, Math.PI, Math.PI * 2);
      ctx2.stroke();
      ctx2.strokeStyle = '#B9A5FF';
      ctx2.lineWidth = S * 0.025;
      ctx2.stroke();
      ctx2.restore();
    },
    crest(ctx2, U2) {
      // planeta (el punto de arriba del «÷»)
      U2.glossyEllipse(ctx2, CX + R * 0.02, CY - R * 1.12, R * 0.3, R * 0.3, 0x8a6cf0, { lw: S * 0.018, outline: '#21124F' });
    },
    front(ctx2, U2) {
      // parte delantera del anillo (la raya del «÷») + lunita (el punto de abajo)
      ctx2.save();
      ctx2.strokeStyle = '#21124F';
      ctx2.lineWidth = S * 0.05;
      ctx2.beginPath();
      ctx2.ellipse(CX + R * 0.02, CY - R * 1.12, R * 0.72, R * 0.17, -0.18, 0, Math.PI);
      ctx2.stroke();
      ctx2.strokeStyle = '#D9CCFF';
      ctx2.lineWidth = S * 0.025;
      ctx2.stroke();
      ctx2.restore();
      U2.glossyEllipse(ctx2, CX - R * 0.85, CY - R * 0.95, R * 0.1, R * 0.1, 0xfff59d, { lw: S * 0.01, outline: '#5D4300' });
    },
    mark(ctx2) {
      // galaxia en espiral en la barriga
      ctx2.save();
      ctx2.translate(CX + R * 0.1, CY + R * 0.58);
      const g = ctx2.createRadialGradient(0, 0, 1, 0, 0, R * 0.45);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.3, 'rgba(206,170,255,0.6)');
      g.addColorStop(1, 'rgba(120,80,220,0)');
      ctx2.fillStyle = g;
      ctx2.beginPath();
      ctx2.ellipse(0, 0, R * 0.5, R * 0.3, 0, 0, Math.PI * 2);
      ctx2.fill();
      ctx2.strokeStyle = 'rgba(240,225,255,0.85)';
      ctx2.lineWidth = S * 0.012;
      for (const s of [0, Math.PI]) {
        ctx2.beginPath();
        for (let t = 0; t < 3.6; t += 0.1) {
          const rr = R * 0.05 + t * R * 0.11;
          const x = Math.cos(t + s) * rr,
            y = Math.sin(t + s) * rr * 0.55;
          t ? ctx2.lineTo(x, y) : ctx2.moveTo(x, y);
        }
        ctx2.stroke();
      }
      ctx2.fillStyle = '#FFFFFF';
      for (const [x, y] of [
        [-0.35, -0.1],
        [0.3, 0.12],
        [0.15, -0.2],
        [-0.2, 0.18],
      ]) {
        ctx2.beginPath();
        ctx2.arc(x * R, y * R, S * 0.006, 0, Math.PI * 2);
        ctx2.fill();
      }
      ctx2.restore();
    },
    beak: '#9C7BEA',
  });
}

function drawMeteor(ctx, U) {
  drawBody(ctx, U, {
    body: 0xf06a35,
    belly: 0xffc79a,
    ink: '#5A1A05',
    iris: '#E08A00',
    mood: 'angry',
    tail: 0x9a4a2a,
    wing: 0xa85530,
    crest(ctx2) {
      // llamas en degradado (amarillo → naranja → rojo)
      ctx2.save();
      const flames = [
        [-0.35, 0.55, -0.35],
        [-0.05, 0.85, -0.15],
        [0.25, 0.6, 0.05],
      ];
      for (const [dx, h, a] of flames) {
        ctx2.save();
        ctx2.translate(CX + dx * R, CY - R * 0.82);
        ctx2.rotate(a);
        const g = ctx2.createLinearGradient(0, -R * h, 0, 0);
        g.addColorStop(0, '#FFF59D');
        g.addColorStop(0.4, '#FFB300');
        g.addColorStop(1, '#E64A19');
        ctx2.fillStyle = g;
        ctx2.beginPath();
        ctx2.moveTo(-R * 0.2, 0);
        ctx2.quadraticCurveTo(-R * 0.22, -R * h * 0.6, 0, -R * h);
        ctx2.quadraticCurveTo(R * 0.06, -R * h * 0.5, R * 0.2, 0);
        ctx2.closePath();
        ctx2.fill();
        ctx2.lineWidth = S * 0.014;
        ctx2.strokeStyle = '#8A2A00';
        ctx2.stroke();
        ctx2.restore();
      }
      ctx2.restore();
    },
    mark(ctx2, U2) {
      // cráteres de roca
      for (const [x, y, r] of [
        [-0.55, -0.45, 0.12],
        [-0.75, 0.05, 0.09],
        [-0.2, -0.7, 0.08],
      ]) {
        ctx2.fillStyle = '#B4461F';
        ctx2.beginPath();
        ctx2.ellipse(CX + x * R, CY + y * R, R * r, R * r * 0.8, 0, 0, Math.PI * 2);
        ctx2.fill();
        ctx2.fillStyle = 'rgba(255,200,160,0.5)';
        ctx2.beginPath();
        ctx2.ellipse(CX + x * R + R * r * 0.25, CY + y * R + R * r * 0.3, R * r * 0.5, R * r * 0.25, 0, 0, Math.PI * 2);
        ctx2.fill();
      }
      // grietas de lava «=»
      ctx2.save();
      ctx2.shadowColor = '#FFD54F';
      ctx2.shadowBlur = S * 0.03;
      ctx2.strokeStyle = '#FFB300';
      ctx2.lineWidth = S * 0.022;
      ctx2.lineCap = 'round';
      ctx2.beginPath();
      ctx2.moveTo(CX - R * 0.12, CY + R * 0.52);
      ctx2.lineTo(CX + R * 0.3, CY + R * 0.5);
      ctx2.moveTo(CX - R * 0.1, CY + R * 0.68);
      ctx2.lineTo(CX + R * 0.32, CY + R * 0.66);
      ctx2.stroke();
      ctx2.restore();
    },
    brows(ctx2) {
      ctx2.fillStyle = '#5A1A05';
      for (const [dx, a] of [
        [-0.6, 0.25],
        [0.6, -0.25],
      ]) {
        ctx2.save();
        ctx2.translate(EYE_CX + dx * ER, EYE_CY - ER * 1.05);
        ctx2.rotate(a);
        ctx2.beginPath();
        ctx2.ellipse(0, 0, ER * 0.5, ER * 0.14, 0, 0, Math.PI * 2);
        ctx2.fill();
        ctx2.restore();
      }
    },
    beak: '#FFC02E',
  });
}

const birdTex = (fn) => (scene, key, U) => U.canvasTex(scene, key, S, H, (ctx) => fn(ctx, U));

// ---------------------------------------------------------------------------
// Efectos (fx_bird_*)
// ---------------------------------------------------------------------------
function fxSnow(scene, key, U) {
  U.canvasTex(scene, key, 40, 40, (ctx) => {
    ctx.translate(20, 20);
    ctx.lineCap = 'round';
    for (const [c, w] of [
      ['rgba(30,110,160,0.8)', 6],
      ['#FFFFFF', 3],
    ]) {
      ctx.strokeStyle = c;
      ctx.lineWidth = w;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * 15, Math.sin(a) * 15);
        const bx = Math.cos(a) * 9,
          by = Math.sin(a) * 9;
        for (const s of [-1, 1]) {
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(a + s * 0.9) * 5, by + Math.sin(a + s * 0.9) * 5);
        }
      }
      ctx.stroke();
    }
  });
}

function fxFrost(scene, key, U) {
  // capa de escarcha translúcida con cristales (se estira sobre los bloques congelados)
  U.canvasTex(scene, key, 128, 128, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 128, 128);
    g.addColorStop(0, 'rgba(235,250,255,0.75)');
    g.addColorStop(0.5, 'rgba(170,225,255,0.45)');
    g.addColorStop(1, 'rgba(225,248,255,0.7)');
    ctx.fillStyle = g;
    U.roundRect(ctx, 2, 2, 124, 124, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    const R2 = U.rng(77);
    for (let i = 0; i < 7; i++) {
      const x = 10 + R2() * 108,
        y = 10 + R2() * 108,
        L = 8 + R2() * 14;
      ctx.beginPath();
      for (let k = 0; k < 3; k++) {
        const a = (k * Math.PI) / 3 + R2();
        ctx.moveTo(x - Math.cos(a) * L, y - Math.sin(a) * L);
        ctx.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L);
      }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillRect(8, 10, 112, 8);
    ctx.strokeStyle = 'rgba(120,200,240,0.9)';
    ctx.lineWidth = 4;
    U.roundRect(ctx, 3, 3, 122, 122, 13);
    ctx.stroke();
  });
}

function fxVortex(scene, key, U) {
  U.canvasTex(scene, key, 192, 192, (ctx) => {
    ctx.translate(96, 96);
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 92);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.15, 'rgba(200,170,255,0.8)');
    g.addColorStop(0.6, 'rgba(110,70,220,0.35)');
    g.addColorStop(1, 'rgba(60,30,140,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 92, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineCap = 'round';
    for (let arm = 0; arm < 4; arm++) {
      ctx.strokeStyle = arm % 2 ? 'rgba(230,215,255,0.85)' : 'rgba(180,140,255,0.8)';
      ctx.lineWidth = 7 - arm;
      ctx.beginPath();
      for (let t = 0; t < 5.5; t += 0.08) {
        const r = 6 + t * 15;
        const a = t + (arm * Math.PI) / 2;
        const x = Math.cos(a) * r,
          y = Math.sin(a) * r;
        t ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
  });
}

function fxSlash(scene, key, U) {
  U.canvasTex(scene, key, 160, 48, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 160, 0);
    g.addColorStop(0, 'rgba(180,140,255,0)');
    g.addColorStop(0.5, 'rgba(240,230,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 30);
    ctx.quadraticCurveTo(80, -6, 160, 30);
    ctx.quadraticCurveTo(80, 12, 0, 30);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.moveTo(20, 28);
    ctx.quadraticCurveTo(80, 2, 140, 28);
    ctx.quadraticCurveTo(80, 16, 20, 28);
    ctx.fill();
  });
}

function fxEmber(scene, key, U) {
  U.canvasTex(scene, key, 32, 32, (ctx) => {
    const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
    g.addColorStop(0, 'rgba(255,255,220,1)');
    g.addColorStop(0.35, 'rgba(255,200,60,0.95)');
    g.addColorStop(0.7, 'rgba(255,110,20,0.6)');
    g.addColorStop(1, 'rgba(200,40,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(16, 16, 15, 0, Math.PI * 2);
    ctx.fill();
  });
}

function fxShock(scene, key, U) {
  // onda expansiva vista "a ras de suelo" (anillo elíptico)
  U.canvasTex(scene, key, 256, 80, (ctx) => {
    for (const [w, c] of [
      [16, 'rgba(255,140,40,0.55)'],
      [8, 'rgba(255,220,120,0.9)'],
      [3, 'rgba(255,255,255,1)'],
    ]) {
      ctx.strokeStyle = c;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.ellipse(128, 40, 118, 30, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
}

function fxMoon(scene, key, U) {
  U.canvasTex(scene, key, 28, 28, (ctx) => {
    const g = ctx.createRadialGradient(14, 14, 1, 14, 14, 13);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(220,200,255,0.95)');
    g.addColorStop(1, 'rgba(140,100,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(14, 14, 13, 0, Math.PI * 2);
    ctx.fill();
  });
}

export default {
  bird_ice: birdTex(drawIce),
  bird_electric: birdTex(drawElectric),
  bird_ninja: birdTex(drawNinja),
  bird_gravity: birdTex(drawGravity),
  bird_meteor: birdTex(drawMeteor),
  fx_bird_snow: fxSnow,
  fx_bird_frost: fxFrost,
  fx_bird_vortex: fxVortex,
  fx_bird_slash: fxSlash,
  fx_bird_ember: fxEmber,
  fx_bird_shock: fxShock,
  fx_bird_moon: fxMoon,
};

// ---------------------------------------------------------------------------
// Ojos para el parpadeo (entities/Bird.js). Coordenadas en PÍXELES de la imagen.
// `proc` = textura procedural (160×200); `art` = arte de Higgsfield del manifest, SOLO si la imagen
// tiene exactamente ese tamaño (si llega otra imagen distinta, no se dibujan párpados sino un
// "guiño" de escala, para no tapar nada fuera de sitio). lid = color del párpado.
// ---------------------------------------------------------------------------
const procEyes = (lid) => ({
  w: S,
  h: H,
  lid,
  eyes: [
    { x: EYE_CX - ER * 0.55, y: EYE_CY, rx: ER * 0.5, ry: ER * 0.56 },
    { x: EYE_CX + ER * 0.55, y: EYE_CY, rx: ER * 0.54, ry: ER * 0.6 },
  ],
});

export const BIRD_EYES = {
  bird_ice: {
    proc: procEyes(0x7fd8ef),
    art: { w: 469, h: 512, lid: 0x8fdbe0, eyes: [{ x: 268, y: 266, rx: 54, ry: 50 }, { x: 392, y: 266, rx: 42, ry: 48 }] },
  },
  bird_electric: {
    proc: procEyes(0xffd23a),
    art: { w: 472, h: 512, lid: 0x9d6ad6, eyes: [{ x: 300, y: 298, rx: 54, ry: 50 }, { x: 420, y: 296, rx: 38, ry: 46 }] },
  },
  bird_ninja: {
    proc: procEyes(0x34426b),
    art: { w: 512, h: 466, lid: 0x2f3b63, eyes: [{ x: 452, y: 224, rx: 42, ry: 48 }] },
  },
  bird_gravity: {
    proc: procEyes(0x6a4fc0),
    art: { w: 467, h: 512, lid: 0x6a52c4, eyes: [{ x: 265, y: 243, rx: 56, ry: 48 }, { x: 388, y: 242, rx: 38, ry: 46 }] },
  },
  bird_meteor: {
    proc: procEyes(0xf06a35),
    art: { w: 434, h: 512, lid: 0xea7a3a, eyes: [{ x: 250, y: 262, rx: 52, ry: 48 }, { x: 365, y: 263, rx: 36, ry: 46 }] },
  },
};

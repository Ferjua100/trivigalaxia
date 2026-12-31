// Dibujos PROCEDURALES de respaldo de la Tienda / Colección / Secretos (dueño: agente shop-collection).
// Estilo "glossy cartoon" del juego: degradados, contorno oscuro grueso, brillo arriba y luz de borde.
// Se registran con PlaceholderFactory.registerGenerator(clave): si el arte de Higgsfield llega al
// manifest con la MISMA clave, la imagen lo sustituye sola (el generador solo corre si falta la textura).
// Claves: secret_<id> (12), icon_offer, icon_secret, icon_trophy_boss, icon_chest_legendary,
//         icon_cat_hat, icon_cat_skin, icon_cat_trail, icon_cat_impact, icon_cat_acc, icon_cat_bird.
// Uso: import './art.js' (efecto: registro) y ensureArt(scene, key) antes de crear la imagen.

import PlaceholderFactory from '../../core/PlaceholderFactory.js';

const U = PlaceholderFactory.utils;
const OUT = '#3B2414'; // contorno marrón oscuro del juego
const S = 128;

/** Relleno con degradado vertical + contorno + brillo (sobre el path actual) */
function gloss(ctx, top, bottom, { lw = 6, outline = OUT, y0 = 0, y1 = S } = {}) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fill();
  if (lw) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = outline;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

function shine(ctx, x, y, w, h, a = 0.55) {
  ctx.save();
  ctx.fillStyle = `rgba(255,255,255,${a})`;
  ctx.beginPath();
  ctx.ellipse(x, y, w, h, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function sparkle(ctx, x, y, r, col = '#FFFFFF') {
  ctx.save();
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
  ctx.restore();
}

function glow(ctx, x, y, r, col) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, col);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function tex(key, draw, w = S, h = S) {
  return (scene) => U.canvasTex(scene, key, w, h, (ctx) => draw(ctx, w, h));
}

// ---------------------------------------------------------------------------
// SECRETOS
// ---------------------------------------------------------------------------
const SECRET_DRAW = {
  golden_egg(ctx) {
    glow(ctx, 64, 66, 62, 'rgba(255,230,120,0.7)');
    ctx.beginPath();
    ctx.ellipse(64, 70, 36, 46, 0, 0, Math.PI * 2);
    gloss(ctx, '#FFF3A6', '#D99A10', { y0: 24, y1: 116 });
    // grieta en zigzag (va a nacer un pájaro)
    ctx.beginPath();
    ctx.moveTo(32, 66);
    for (let i = 0; i < 7; i++) ctx.lineTo(36 + i * 9, i % 2 ? 58 : 70);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#8A5A10';
    ctx.stroke();
    shine(ctx, 50, 44, 11, 16);
    sparkle(ctx, 98, 30, 10);
    sparkle(ctx, 26, 100, 7);
  },
  star_feather(ctx) {
    glow(ctx, 64, 64, 60, 'rgba(255,240,200,0.6)');
    ctx.save();
    ctx.translate(64, 66);
    ctx.rotate(-0.6);
    ctx.beginPath();
    ctx.moveTo(0, -54);
    ctx.bezierCurveTo(26, -34, 24, 22, 0, 52);
    ctx.bezierCurveTo(-24, 22, -26, -34, 0, -54);
    const g = ctx.createLinearGradient(0, -54, 0, 52);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.4, '#FFE7A8');
    g.addColorStop(1, '#F7A8FF');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = OUT;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -46);
    ctx.lineTo(0, 62);
    ctx.lineWidth = 4;
    ctx.stroke();
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(0, i * 12);
      ctx.lineTo(i % 2 ? 14 : -14, i * 12 - 8);
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(150,90,40,0.5)';
      ctx.stroke();
    }
    ctx.restore();
    U.starPath(ctx, 96, 30, 16, 7);
    gloss(ctx, '#FFF59D', '#FFB300', { lw: 4 });
  },
  calculator(ctx) {
    U.roundRect(ctx, 22, 12, 84, 104, 16);
    gloss(ctx, '#E3B566', '#9A6A2A');
    U.roundRect(ctx, 32, 22, 64, 26, 6);
    gloss(ctx, '#C9F7C9', '#7FC77F', { lw: 4 });
    ctx.fillStyle = '#2E5E2E';
    ctx.font = 'bold 18px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('7×8', 64, 42);
    const cols = ['#FFE7A8', '#FFE7A8', '#FF8A80'];
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 3; c++) {
        U.roundRect(ctx, 32 + c * 22, 56 + r * 18, 18, 14, 4);
        gloss(ctx, cols[c], '#B07A3A', { lw: 3 });
      }
    ctx.beginPath();
    ctx.arc(18, 60, 9, 0, Math.PI * 2);
    gloss(ctx, '#C38BFF', '#6A2FB0', { lw: 3 });
    ctx.beginPath();
    ctx.arc(110, 70, 9, 0, Math.PI * 2);
    gloss(ctx, '#9BF59B', '#2E9E3E', { lw: 3 });
    shine(ctx, 40, 20, 12, 5, 0.45);
  },
  compass(ctx) {
    ctx.beginPath();
    ctx.arc(64, 22, 10, 0, Math.PI * 2);
    ctx.lineWidth = 6;
    ctx.strokeStyle = OUT;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(64, 70, 46, 0, Math.PI * 2);
    gloss(ctx, '#D9E3EA', '#7F8C99');
    ctx.beginPath();
    ctx.arc(64, 70, 36, 0, Math.PI * 2);
    gloss(ctx, '#FFF8E7', '#E8D3A8', { lw: 4 });
    ctx.beginPath();
    ctx.moveTo(64, 38);
    ctx.lineTo(72, 70);
    ctx.lineTo(56, 70);
    ctx.closePath();
    gloss(ctx, '#FF6B6B', '#C62828', { lw: 3 });
    ctx.beginPath();
    ctx.moveTo(64, 102);
    ctx.lineTo(72, 70);
    ctx.lineTo(56, 70);
    ctx.closePath();
    gloss(ctx, '#64B5F6', '#1E5AA6', { lw: 3 });
    ctx.beginPath();
    ctx.arc(64, 70, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#FFC93C';
    ctx.fill();
    shine(ctx, 44, 50, 12, 7);
  },
  crystal_ball(ctx) {
    U.roundRect(ctx, 34, 96, 60, 20, 8);
    gloss(ctx, '#FFD27A', '#B87A1A');
    ctx.beginPath();
    ctx.arc(64, 58, 42, 0, Math.PI * 2);
    const g = ctx.createRadialGradient(50, 44, 4, 64, 58, 44);
    g.addColorStop(0, '#E8F7FF');
    g.addColorStop(0.5, '#8E7CFF');
    g.addColorStop(1, '#3A2B9A');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = OUT;
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.arc(64, 58, 40, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = 'rgba(160,255,255,0.8)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    for (let a = 0; a < 9; a += 0.2) ctx.lineTo(64 + Math.cos(a) * a * 3.6, 58 + Math.sin(a) * a * 3.6);
    ctx.stroke();
    ctx.restore();
    shine(ctx, 46, 38, 12, 8, 0.75);
  },
  map(ctx) {
    ctx.beginPath();
    ctx.moveTo(18, 30);
    ctx.lineTo(104, 22);
    ctx.lineTo(110, 98);
    ctx.lineTo(24, 106);
    ctx.closePath();
    gloss(ctx, '#FBE7BC', '#D6B07A');
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(32, 90);
    ctx.bezierCurveTo(50, 50, 70, 90, 86, 48);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#8A5A2B';
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#E53935';
    ctx.beginPath();
    ctx.moveTo(80, 40);
    ctx.lineTo(94, 54);
    ctx.moveTo(94, 40);
    ctx.lineTo(80, 54);
    ctx.stroke();
    // lazo rojo
    ctx.beginPath();
    ctx.ellipse(22, 70, 12, 18, 0.3, 0, Math.PI * 2);
    gloss(ctx, '#FF6B6B', '#B71C1C', { lw: 4 });
  },
  key(ctx) {
    glow(ctx, 64, 64, 58, 'rgba(255,230,140,0.45)');
    ctx.save();
    ctx.translate(64, 64);
    ctx.rotate(-0.75);
    ctx.beginPath();
    ctx.arc(0, -30, 22, 0, Math.PI * 2);
    ctx.moveTo(10, -30);
    ctx.arc(0, -30, 9, 0, Math.PI * 2, true);
    gloss(ctx, '#FFE082', '#C98A10', { y0: -52, y1: -8 });
    U.roundRect(ctx, -7, -10, 14, 64, 5);
    gloss(ctx, '#FFE082', '#C98A10', { y0: -10, y1: 54 });
    U.roundRect(ctx, 5, 30, 18, 10, 3);
    gloss(ctx, '#FFE082', '#C98A10', { lw: 4 });
    U.roundRect(ctx, 5, 44, 14, 9, 3);
    gloss(ctx, '#FFE082', '#C98A10', { lw: 4 });
    ctx.beginPath();
    ctx.arc(0, -30, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#7C4DFF';
    ctx.fill();
    ctx.restore();
    sparkle(ctx, 100, 26, 9);
  },
  hourglass(ctx) {
    U.roundRect(ctx, 26, 10, 76, 14, 6);
    gloss(ctx, '#FFD27A', '#B87A1A');
    U.roundRect(ctx, 26, 104, 76, 14, 6);
    gloss(ctx, '#FFD27A', '#B87A1A');
    ctx.beginPath();
    ctx.moveTo(36, 24);
    ctx.lineTo(92, 24);
    ctx.bezierCurveTo(92, 56, 68, 58, 68, 64);
    ctx.bezierCurveTo(68, 70, 92, 72, 92, 104);
    ctx.lineTo(36, 104);
    ctx.bezierCurveTo(36, 72, 60, 70, 60, 64);
    ctx.bezierCurveTo(60, 58, 36, 56, 36, 24);
    ctx.fillStyle = 'rgba(220,245,255,0.7)';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = OUT;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(44, 34);
    ctx.lineTo(84, 34);
    ctx.lineTo(64, 58);
    ctx.closePath();
    ctx.fillStyle = '#4FA3FF';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(40, 100);
    ctx.quadraticCurveTo(64, 74, 88, 100);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(62, 58, 4, 30);
    shine(ctx, 48, 40, 5, 10, 0.6);
  },
  fireflies(ctx) {
    U.roundRect(ctx, 36, 10, 56, 16, 6);
    gloss(ctx, '#C8A06A', '#7A5228');
    U.roundRect(ctx, 26, 24, 76, 92, 20);
    ctx.fillStyle = 'rgba(40,60,90,0.55)';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = OUT;
    ctx.stroke();
    const pts = [[48, 54], [76, 46], [62, 76], [44, 92], [84, 84], [70, 100]];
    for (const [x, y] of pts) {
      glow(ctx, x, y, 16, 'rgba(255,240,120,0.9)');
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFDE7';
      ctx.fill();
    }
    shine(ctx, 40, 44, 6, 18, 0.45);
  },
  shell(ctx) {
    ctx.beginPath();
    ctx.moveTo(20, 96);
    ctx.bezierCurveTo(10, 40, 70, 8, 104, 40);
    ctx.bezierCurveTo(122, 62, 104, 100, 70, 104);
    ctx.closePath();
    const g = ctx.createLinearGradient(10, 20, 120, 110);
    g.addColorStop(0, '#FFB3E6');
    g.addColorStop(0.35, '#B3E5FF');
    g.addColorStop(0.7, '#C8FFB3');
    g.addColorStop(1, '#FFE0A3');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = OUT;
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(120,70,120,0.55)';
    ctx.beginPath();
    for (let a = 0; a < 12; a += 0.15) ctx.lineTo(74 + Math.cos(a) * (36 - a * 2.6), 66 + Math.sin(a) * (34 - a * 2.6));
    ctx.stroke();
    shine(ctx, 48, 40, 14, 7);
  },
  x_jewel(ctx) {
    glow(ctx, 64, 64, 62, 'rgba(190,120,255,0.55)');
    ctx.save();
    ctx.translate(64, 64);
    for (const r of [Math.PI / 4, -Math.PI / 4]) {
      ctx.save();
      ctx.rotate(r);
      U.roundRect(ctx, -16, -52, 32, 104, 10);
      gloss(ctx, '#D7B3FF', '#5B1FB0', { y0: -52, y1: 52 });
      ctx.restore();
    }
    ctx.restore();
    shine(ctx, 46, 40, 8, 14, 0.6);
    sparkle(ctx, 98, 24, 10);
  },
  rocket(ctx) {
    ctx.save();
    ctx.translate(64, 64);
    ctx.rotate(0.6);
    ctx.beginPath();
    ctx.moveTo(0, -54);
    ctx.bezierCurveTo(26, -30, 22, 20, 16, 34);
    ctx.lineTo(-16, 34);
    ctx.bezierCurveTo(-22, 20, -26, -30, 0, -54);
    gloss(ctx, '#E3F2FF', '#7BA7D9', { y0: -54, y1: 34 });
    ctx.beginPath();
    ctx.arc(0, -12, 11, 0, Math.PI * 2);
    gloss(ctx, '#9FE3FF', '#1E6FB0', { lw: 5 });
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sx * 14, 8);
      ctx.lineTo(sx * 32, 40);
      ctx.lineTo(sx * 12, 34);
      ctx.closePath();
      gloss(ctx, '#FF6B6B', '#B71C1C', { lw: 4 });
    }
    ctx.beginPath();
    ctx.moveTo(-10, 36);
    ctx.quadraticCurveTo(0, 70, 10, 36);
    gloss(ctx, '#FFE082', '#FF6D00', { lw: 3 });
    ctx.restore();
  },
};

// ---------------------------------------------------------------------------
// ICONOS de Tienda / Colección
// ---------------------------------------------------------------------------
const ICON_DRAW = {
  icon_offer(ctx) {
    ctx.save();
    ctx.translate(64, 64);
    ctx.rotate(-0.35);
    ctx.beginPath();
    ctx.moveTo(-30, -50);
    ctx.lineTo(30, -50);
    ctx.lineTo(40, -36);
    ctx.lineTo(40, 50);
    ctx.lineTo(-40, 50);
    ctx.lineTo(-40, -36);
    ctx.closePath();
    gloss(ctx, '#FFF4D6', '#E8C88A', { y0: -50, y1: 50 });
    ctx.beginPath();
    ctx.arc(0, -32, 7, 0, Math.PI * 2);
    ctx.fillStyle = OUT;
    ctx.fill();
    ctx.fillStyle = '#E65100';
    ctx.font = 'bold 54px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('%', 0, 14);
    ctx.restore();
  },
  icon_secret(ctx) {
    glow(ctx, 64, 64, 62, 'rgba(255,240,170,0.8)');
    ctx.font = 'bold 104px Arial Black, Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 10;
    ctx.strokeStyle = OUT;
    ctx.strokeText('?', 64, 68);
    const g = ctx.createLinearGradient(0, 18, 0, 112);
    g.addColorStop(0, '#FFFDE7');
    g.addColorStop(1, '#FFC93C');
    ctx.fillStyle = g;
    ctx.fillText('?', 64, 68);
    sparkle(ctx, 98, 26, 10);
    sparkle(ctx, 28, 94, 7);
  },
  icon_trophy_boss(ctx) {
    ctx.lineWidth = 8;
    ctx.strokeStyle = OUT;
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(64 + sx * 34, 52, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#FFC93C';
      ctx.stroke();
      ctx.lineWidth = 8;
      ctx.strokeStyle = OUT;
    }
    ctx.beginPath();
    ctx.moveTo(34, 32);
    ctx.lineTo(94, 32);
    ctx.bezierCurveTo(94, 76, 76, 84, 64, 84);
    ctx.bezierCurveTo(52, 84, 34, 76, 34, 32);
    gloss(ctx, '#FFF3A6', '#D99A10', { y0: 30, y1: 86 });
    U.roundRect(ctx, 56, 82, 16, 16, 3);
    gloss(ctx, '#FFE082', '#B87A1A', { lw: 4 });
    U.roundRect(ctx, 38, 96, 52, 18, 6);
    gloss(ctx, '#A1887F', '#5D4037');
    // corona
    ctx.beginPath();
    ctx.moveTo(44, 30);
    ctx.lineTo(48, 8);
    ctx.lineTo(58, 22);
    ctx.lineTo(64, 4);
    ctx.lineTo(70, 22);
    ctx.lineTo(80, 8);
    ctx.lineTo(84, 30);
    ctx.closePath();
    gloss(ctx, '#FFE082', '#E0A000', { lw: 4, y0: 4, y1: 30 });
    shine(ctx, 50, 44, 6, 12);
  },
  icon_chest_legendary(ctx) {
    glow(ctx, 64, 60, 62, 'rgba(200,140,255,0.6)');
    U.roundRect(ctx, 16, 56, 96, 56, 10);
    gloss(ctx, '#9C6ADE', '#4A1F8A', { y0: 56, y1: 112 });
    ctx.beginPath();
    ctx.moveTo(16, 60);
    ctx.bezierCurveTo(16, 18, 112, 18, 112, 60);
    ctx.closePath();
    gloss(ctx, '#B98CF0', '#5B2FA6', { y0: 20, y1: 60 });
    for (const x of [30, 98]) {
      U.roundRect(ctx, x - 6, 26, 12, 86, 4);
      gloss(ctx, '#FFE082', '#C98A10', { lw: 3 });
    }
    U.roundRect(ctx, 52, 50, 24, 28, 6);
    gloss(ctx, '#FFE082', '#C98A10', { lw: 4 });
    ctx.beginPath();
    ctx.arc(64, 62, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#7C4DFF';
    ctx.fill();
    sparkle(ctx, 104, 18, 10);
  },
  icon_cat_hat(ctx) {
    ctx.beginPath();
    ctx.ellipse(64, 92, 52, 14, 0, 0, Math.PI * 2);
    gloss(ctx, '#7E57C2', '#3E1F7A');
    U.roundRect(ctx, 34, 24, 60, 70, 10);
    gloss(ctx, '#8E67D2', '#45228A', { y0: 24, y1: 94 });
    U.roundRect(ctx, 34, 70, 60, 14, 3);
    gloss(ctx, '#FF9E6B', '#E0602A', { lw: 4 });
    shine(ctx, 46, 40, 5, 12, 0.45);
  },
  icon_cat_acc(ctx) {
    // gafas de sol
    ctx.lineWidth = 7;
    ctx.strokeStyle = OUT;
    ctx.beginPath();
    ctx.moveTo(54, 60);
    ctx.quadraticCurveTo(64, 50, 74, 60);
    ctx.stroke();
    for (const x of [36, 92]) {
      ctx.beginPath();
      ctx.ellipse(x, 64, 24, 20, 0, 0, Math.PI * 2);
      gloss(ctx, '#4A5068', '#11131C');
      shine(ctx, x - 8, 56, 8, 4, 0.5);
    }
  },
  icon_cat_skin(ctx) {
    ctx.beginPath();
    ctx.moveTo(64, 14);
    ctx.bezierCurveTo(120, 14, 124, 70, 104, 92);
    ctx.bezierCurveTo(92, 104, 82, 86, 72, 96);
    ctx.bezierCurveTo(62, 108, 66, 118, 52, 116);
    ctx.bezierCurveTo(10, 110, 6, 14, 64, 14);
    gloss(ctx, '#E8C090', '#B07A3A');
    const blobs = [['#FF5A5F', 40, 44], ['#3A8EE6', 66, 34], ['#FFC93C', 92, 46], ['#2ECC71', 34, 76], ['#9C4DFF', 98, 72]];
    for (const [c, x, y] of blobs) {
      ctx.beginPath();
      ctx.arc(x, y, 11, 0, Math.PI * 2);
      gloss(ctx, c, c, { lw: 3 });
      shine(ctx, x - 3, y - 4, 3, 2, 0.7);
    }
  },
  icon_cat_trail(ctx) {
    ctx.save();
    ctx.lineCap = 'round';
    const cols = ['#B3E5FC', '#4FC3F7', '#0288D1'];
    cols.forEach((c, i) => {
      ctx.beginPath();
      ctx.arc(70, 76, 44 - i * 12, Math.PI * 0.95, Math.PI * 1.75);
      ctx.lineWidth = 14 - i * 3;
      ctx.strokeStyle = c;
      ctx.stroke();
    });
    ctx.restore();
    U.starPath(ctx, 98, 34, 18, 8);
    gloss(ctx, '#FFFFFF', '#9FE3FF', { lw: 5 });
  },
  icon_cat_impact(ctx) {
    U.starPath(ctx, 64, 64, 58, 26, 10);
    gloss(ctx, '#FFE082', '#FF6D00');
    U.starPath(ctx, 64, 64, 30, 14, 8);
    gloss(ctx, '#FFFFFF', '#FFE082', { lw: 0 });
  },
  icon_cat_bird(ctx) {
    U.drawBirdShape ? U.drawBirdShape(ctx, 128, 0xff5a5f, 0xffe0d0) : U.glossyEllipse(ctx, 64, 64, 48, 44, 0xff5a5f, { outline: OUT });
  },
};

/** Registra (sin pisar generadores de otros dueños) */
function reg(key, fn) {
  if (!PlaceholderFactory.generatorKeys().includes(key)) PlaceholderFactory.registerGenerator(key, fn);
}

for (const [id, draw] of Object.entries(SECRET_DRAW)) reg(`secret_${id}`, tex(`secret_${id}`, draw));
for (const [key, draw] of Object.entries(ICON_DRAW)) reg(key, tex(key, draw));

/** Garantiza la textura (imagen del manifest, generador propio o respaldo genérico) y devuelve la clave */
export function ensureArt(scene, key) {
  return PlaceholderFactory.ensure(scene, key);
}

export const ART_KEYS = [...Object.keys(SECRET_DRAW).map((k) => `secret_${k}`), ...Object.keys(ICON_DRAW)];

export default ensureArt;

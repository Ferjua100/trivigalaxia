// Respaldos PROCEDURALES 3.0 — agente "enemies-b". Mapa { 'clave_textura': (scene, key, U) => {…} }.
// Solo se ejecutan si la clave NO llegó en assets/manifest.json (el arte de Higgsfield tiene prioridad).
//   enemy_dimmage, enemy_dupghost, enemy_drillbot, enemy_jumper, enemy_babydragon, enemy_iceshaman
//   enemy_ogre, enemy_chestguard, enemy_runelock   (encuentros: respaldo por si falta la imagen)
//   enemy_ambusher     gremlin emboscado con disfraz de arbusto (SIN arte de Higgsfield: se usa este)
//   fx_eb_fireball     bola de fuego del dragoncito (mira a la derecha; el código la gira)
// U = PlaceholderFactory.utils. Todos los enemigos miran a la IZQUIERDA.

const S = 192;

/** Gremlin base (U.drawCartoonEnemy) con extras por delante/detrás */
function enemy(o, back = null, front = null) {
  return (scene, key, U) =>
    U.canvasTex(scene, key, S, S, (ctx) => {
      if (back) back(ctx, U);
      U.drawCartoonEnemy(ctx, S, o);
      if (front) front(ctx, U);
    });
}

const CX = S / 2;
const CY = S * 0.6;
const R = S * 0.34;

function outline(ctx, fill, lw = 4, stroke = '#2B2D42') {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = stroke;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function leaf(ctx, x, y, w, h, rot, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, -h);
  ctx.quadraticCurveTo(w, -h * 0.4, 0, h);
  ctx.quadraticCurveTo(-w, -h * 0.4, 0, -h);
  outline(ctx, color, 3, '#1B5E20');
  ctx.beginPath();
  ctx.moveTo(0, -h * 0.8);
  ctx.lineTo(0, h * 0.8);
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

// --- sombrero de mago con estrellas + portal en la mano
const dimmage = enemy(
  {
    color: 0x8e6bd1,
    horns: false,
    iris: '#E1BEE7',
    hat(ctx, cx, cy, r) {
      ctx.beginPath();
      ctx.moveTo(cx - r * 1.05, cy - r * 0.55);
      ctx.quadraticCurveTo(cx - r * 0.2, cy - r * 1.3, cx + r * 0.55, cy - r * 1.75);
      ctx.quadraticCurveTo(cx + r * 0.5, cy - r * 0.9, cx + r * 1.05, cy - r * 0.55);
      ctx.quadraticCurveTo(cx, cy - r * 0.95, cx - r * 1.05, cy - r * 0.55);
      outline(ctx, '#283593');
      ctx.fillStyle = '#FFD54F';
      for (const [dx, dy] of [
        [-0.3, -0.85],
        [0.25, -1.15],
        [0.5, -0.8],
      ]) {
        ctx.beginPath();
        ctx.arc(cx + r * dx, cy + r * dy, r * 0.07, 0, Math.PI * 2);
        ctx.fill();
      }
    },
  },
  null,
  (ctx) => {
    // remolino morado en la mano
    const x = CX - R * 0.95;
    const y = CY + R * 0.45;
    const g = ctx.createRadialGradient(x, y, 2, x, y, R * 0.42);
    g.addColorStop(0, '#1A0033');
    g.addColorStop(0.6, '#7C4DFF');
    g.addColorStop(1, 'rgba(179,136,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, R * 0.42, 0, Math.PI * 2);
    ctx.fill();
  },
);

// --- fantasma menta
function dupghost(scene, key, U) {
  U.canvasTex(scene, key, S, S, (ctx) => {
    const body = (x, y, k, alpha) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(x - 46 * k, y + 56 * k);
      ctx.quadraticCurveTo(x - 56 * k, y - 70 * k, x, y - 70 * k);
      ctx.quadraticCurveTo(x + 56 * k, y - 70 * k, x + 46 * k, y + 56 * k);
      for (let i = 0; i < 3; i++) {
        const x1 = x + 46 * k - ((i + 0.5) * 92 * k) / 3;
        const x2 = x + 46 * k - ((i + 1) * 92 * k) / 3;
        ctx.quadraticCurveTo(x1, y + 30 * k, x2, y + 56 * k);
      }
      ctx.closePath();
      const g = ctx.createLinearGradient(0, y - 70 * k, 0, y + 56 * k);
      g.addColorStop(0, '#E0F7EF');
      g.addColorStop(1, '#8FE0C6');
      outline(ctx, g, 4 * k, '#3E8E7E');
      ctx.restore();
    };
    body(CX + 48, CY - 6, 0.5, 0.45);
    body(CX - 50, CY - 2, 0.5, 0.45);
    body(CX, CY - 8, 1, 1);
    U.drawEyes(ctx, CX - 8, CY - 26, 26, { look: -1, mood: 'normal', iris: '#26A69A' });
    ctx.fillStyle = '#2B2D42';
    ctx.beginPath();
    ctx.ellipse(CX - 10, CY + 6, 9, 6, 0, 0, Math.PI);
    ctx.fill();
  });
}

// --- robot naranja con taladro y orugas
function drillbot(scene, key, U) {
  U.canvasTex(scene, key, S, S, (ctx) => {
    // orugas
    U.roundRect(ctx, 42, 138, 116, 34, 17);
    outline(ctx, '#37474F');
    ctx.fillStyle = '#90A4AE';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(60 + i * 27, 155, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    // cuerpo
    U.roundRect(ctx, 56, 50, 100, 94, 30);
    const g = ctx.createLinearGradient(0, 50, 0, 144);
    g.addColorStop(0, '#FFB74D');
    g.addColorStop(1, '#E65100');
    outline(ctx, g);
    // taladro (hacia la izquierda)
    ctx.beginPath();
    ctx.moveTo(60, 78);
    ctx.lineTo(8, 104);
    ctx.lineTo(60, 130);
    ctx.closePath();
    outline(ctx, '#CFD8DC');
    ctx.strokeStyle = '#78909C';
    ctx.lineWidth = 3;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(60 - i * 13, 78 + i * 6.5);
      ctx.lineTo(60 - i * 13 + 6, 130 - i * 6.5);
      ctx.stroke();
    }
    // ojos
    for (const x of [92, 126]) {
      ctx.beginPath();
      ctx.arc(x, 76, 15, 0, Math.PI * 2);
      outline(ctx, '#E0F7FA', 4);
      ctx.fillStyle = '#263238';
      ctx.beginPath();
      ctx.arc(x - 4, 77, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#7E57C2';
    ctx.beginPath();
    ctx.arc(110, 116, 12, 0, Math.PI * 2);
    ctx.fill();
  });
}

// --- rana con muelles
const jumper = enemy(
  { color: 0xc0ca33, horns: false, belly: 0xfff59d, mood: 'normal', iris: '#33691E' },
  (ctx) => {
    ctx.strokeStyle = '#90A4AE';
    ctx.lineWidth = 6;
    for (const x of [CX - 28, CX + 28]) {
      ctx.beginPath();
      for (let i = 0; i <= 8; i++) {
        const y = CY + R * 0.5 + i * 7;
        const px = x + (i % 2 ? 14 : -14);
        if (i === 0) ctx.moveTo(px, y);
        else ctx.lineTo(px, y);
      }
      ctx.stroke();
    }
  },
  (ctx) => {
    // pajarita morada
    ctx.fillStyle = '#7E57C2';
    ctx.beginPath();
    ctx.moveTo(CX - 6, CY + R * 0.78);
    ctx.lineTo(CX - 28, CY + R * 0.62);
    ctx.lineTo(CX - 28, CY + R * 0.95);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(CX - 6, CY + R * 0.78);
    ctx.lineTo(CX + 16, CY + R * 0.62);
    ctx.lineTo(CX + 16, CY + R * 0.95);
    ctx.closePath();
    ctx.fill();
  },
);

// --- dragoncito rojo con alas y llamita
const babydragon = enemy(
  { color: 0xe53935, belly: 0xffe0b2, iris: '#FFEB3B' },
  (ctx) => {
    // ala
    ctx.beginPath();
    ctx.moveTo(CX + R * 0.4, CY - R * 0.3);
    ctx.quadraticCurveTo(CX + R * 1.5, CY - R * 1.5, CX + R * 1.45, CY - R * 0.2);
    ctx.quadraticCurveTo(CX + R * 1.1, CY - R * 0.5, CX + R * 0.9, CY + R * 0.1);
    ctx.closePath();
    outline(ctx, '#FF8A65', 4, '#7F1D1D');
    // cola
    ctx.beginPath();
    ctx.moveTo(CX + R * 0.7, CY + R * 0.6);
    ctx.quadraticCurveTo(CX + R * 1.5, CY + R * 0.9, CX + R * 1.35, CY + R * 0.3);
    ctx.lineWidth = 12;
    ctx.strokeStyle = '#C62828';
    ctx.lineCap = 'round';
    ctx.stroke();
  },
  (ctx) => {
    // llamita delante de la boca
    const x = CX - R * 1.2;
    const y = CY + R * 0.3;
    const g = ctx.createRadialGradient(x, y, 1, x, y, 18);
    g.addColorStop(0, '#FFF59D');
    g.addColorStop(0.6, '#FF9800');
    g.addColorStop(1, 'rgba(244,67,54,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, 18, 0, Math.PI * 2);
    ctx.fill();
  },
);

// --- chamán con capucha de pelo y bastón de copo de nieve
const iceshaman = enemy(
  {
    color: 0x64b5f6,
    horns: false,
    iris: '#E1F5FE',
    mood: 'normal',
    hat(ctx, cx, cy, r) {
      // capucha de pelo blanco alrededor de la cara
      ctx.lineWidth = r * 0.3;
      ctx.strokeStyle = '#E3F2FD';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.98, Math.PI * 0.95, Math.PI * 2.05);
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#90CAF9';
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.13, Math.PI * 0.95, Math.PI * 2.05);
      ctx.stroke();
    },
  },
  null,
  (ctx) => {
    // bastón con copo
    const x = CX - R * 1.15;
    ctx.strokeStyle = '#81D4FA';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, CY + R * 0.95);
    ctx.lineTo(x, CY - R * 0.9);
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#E1F5FE';
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(x - Math.cos(a) * 16, CY - R * 1.1 - Math.sin(a) * 16);
      ctx.lineTo(x + Math.cos(a) * 16, CY - R * 1.1 + Math.sin(a) * 16);
      ctx.stroke();
    }
  },
);

// --- encuentros (respaldos)
const ogre = enemy(
  {
    color: 0xd7a678,
    horns: false,
    belly: 0xf3d2b0,
    mood: 'hurt',
    hat(ctx, cx, cy, r) {
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.85, r * 0.35, Math.PI, 0);
      ctx.closePath();
      outline(ctx, '#B0BEC5');
      ctx.fillStyle = '#B3E5FC';
      ctx.font = `bold ${Math.round(r * 0.5)}px sans-serif`;
      ctx.fillText('z', cx + r * 0.7, cy - r * 0.9);
    },
  },
  null,
  null,
);

const chestguard = enemy(
  {
    color: 0x263238,
    horns: false,
    iris: '#FFEE58',
    hat(ctx, cx, cy, r) {
      // capucha verde oscuro
      ctx.beginPath();
      ctx.moveTo(cx - r * 1.1, cy + r * 0.2);
      ctx.quadraticCurveTo(cx - r * 1.2, cy - r * 1.2, cx + r * 0.1, cy - r * 1.5);
      ctx.quadraticCurveTo(cx + r * 1.25, cy - r * 1.0, cx + r * 1.1, cy + r * 0.2);
      ctx.quadraticCurveTo(cx + r * 0.6, cy - r * 0.95, cx, cy - r * 0.95);
      ctx.quadraticCurveTo(cx - r * 0.6, cy - r * 0.95, cx - r * 1.1, cy + r * 0.2);
      outline(ctx, '#1B5E57');
    },
  },
  null,
  null,
);

const runelock = enemy(
  { color: 0x90a4ae, iris: '#80D8FF', mood: 'normal' },
  null,
  (ctx, U) => {
    // candado en el pecho
    const x = CX - 4;
    const y = CY + R * 0.62;
    ctx.strokeStyle = '#4FC3F7';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(x, y - 6, 9, Math.PI, 0);
    ctx.stroke();
    U.roundRect(ctx, x - 13, y - 6, 26, 20, 4);
    outline(ctx, '#B3E5FC', 3, '#0277BD');
  },
);

// --- gremlin emboscado: gremlin verde con antifaz de hojas y arbusto por delante
const ambusher = enemy(
  {
    color: 0x7cb342,
    belly: 0xdcedc8,
    iris: '#FFF176',
    hat(ctx, cx, cy, r) {
      // corona de hojas
      const greens = ['#388E3C', '#66BB6A', '#2E7D32', '#81C784', '#43A047'];
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI * 0.85 + (i * Math.PI * 0.7) / 4;
        leaf(ctx, cx + Math.cos(a) * r * 0.85, cy + Math.sin(a) * r * 0.95, r * 0.22, r * 0.42, a + Math.PI / 2, greens[i]);
      }
    },
  },
  null,
  (ctx) => {
    // arbusto que le tapa la barriga
    const greens = ['#2E7D32', '#43A047', '#388E3C', '#66BB6A', '#2E7D32', '#43A047'];
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(CX - R * 0.95 + i * R * 0.38, CY + R * 0.92 - (i % 2) * 6, R * 0.3, 0, Math.PI * 2);
      outline(ctx, greens[i], 3, '#1B5E20');
    }
    // ramita con hoja en la mano
    leaf(ctx, CX - R * 1.05, CY + R * 0.2, 9, 20, -0.5, '#81C784');
  },
);

function fireball(scene, key, U) {
  U.canvasTex(scene, key, 96, 64, (ctx) => {
    // cola (hacia la izquierda) y cabeza brillante a la derecha
    const tail = ctx.createLinearGradient(0, 0, 70, 0);
    tail.addColorStop(0, 'rgba(244,67,54,0)');
    tail.addColorStop(1, 'rgba(255,152,0,0.95)');
    ctx.fillStyle = tail;
    ctx.beginPath();
    ctx.moveTo(4, 32);
    ctx.quadraticCurveTo(40, 4, 74, 12);
    ctx.quadraticCurveTo(92, 32, 74, 52);
    ctx.quadraticCurveTo(40, 60, 4, 32);
    ctx.fill();
    const g = ctx.createRadialGradient(68, 32, 2, 68, 32, 24);
    g.addColorStop(0, '#FFFDE7');
    g.addColorStop(0.45, '#FFEB3B');
    g.addColorStop(0.8, '#FF9800');
    g.addColorStop(1, 'rgba(255,87,34,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(68, 32, 24, 0, Math.PI * 2);
    ctx.fill();
  });
}

export default {
  enemy_dimmage: dimmage,
  enemy_dupghost: dupghost,
  enemy_drillbot: drillbot,
  enemy_jumper: jumper,
  enemy_babydragon: babydragon,
  enemy_iceshaman: iceshaman,
  enemy_ogre: ogre,
  enemy_chestguard: chestguard,
  enemy_runelock: runelock,
  enemy_ambusher: ambusher,
  fx_eb_fireball: fireball,
};

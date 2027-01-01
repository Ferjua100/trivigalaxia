// Respaldos PROCEDURALES 3.0 — enemigos del grupo A (agente "enemies-a"). Mapa { clave: (scene, key, U) => {…} }.
// Solo se ejecutan si la clave NO llegó en assets/manifest.json (el arte de Higgsfield tiene prioridad).
//
//  Enemigos (160×160, mirando a la IZQUIERDA; solo si falta su imagen):
//    enemy_mole, enemy_thiefbat, enemy_chameleon, enemy_spiderbot, enemy_ironknight, enemy_turtle,
//    enemy_crystalgolem, enemy_shieldguard
//  Efectos propios (siempre procedurales, no hay arte con esas claves):
//    enemy_turtle_shell  caparazón cerrado de la tortuga. Si existe la imagen enemy_turtle se RECORTA de
//                        ella (mismo lienzo → el dibujo no salta al cambiar de textura); si no, se dibuja.
//    fx_ea_mound         montón de tierra por el que asoma el topo
//    fx_ea_eyes          ojos del camaleón camuflado
//    fx_ea_guardarc      arco brillante del lado protegido del caballero (mira a la izquierda)
//    fx_ea_dome          cúpula del guardián de escudo
// U = PlaceholderFactory.utils.

const S = 160;
const OUT = '#2B2D42';

function outline(ctx, lw = 4.5, color = OUT) {
  ctx.lineWidth = lw;
  ctx.strokeStyle = color;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function poly(ctx, pts) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

function grad(ctx, U, y0, y1, color, up = 0.4, down = -0.3) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, U.shade(color, up));
  g.addColorStop(0.5, U.hex(color));
  g.addColorStop(1, U.shade(color, down));
  return g;
}

function scarf(ctx, cx, cy, w) {
  ctx.fillStyle = '#7E57C2';
  ctx.beginPath();
  ctx.ellipse(cx, cy, w, w * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  outline(ctx, 3);
  poly(ctx, [
    [cx + w * 0.5, cy],
    [cx + w * 0.95, cy + w * 0.5],
    [cx + w * 0.45, cy + w * 0.42],
  ]);
  ctx.fill();
  outline(ctx, 3);
}

function mound(ctx, U, cx, base, w, h, seed = 3) {
  const R = U.rng(seed);
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, base);
  ctx.bezierCurveTo(cx - w * 0.42, base - h * 0.7, cx - w * 0.2, base - h, cx, base - h);
  ctx.bezierCurveTo(cx + w * 0.22, base - h, cx + w * 0.42, base - h * 0.6, cx + w / 2, base);
  ctx.closePath();
  ctx.fillStyle = grad(ctx, U, base - h, base, 0x7a4e2d, 0.3, -0.35);
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = R() < 0.5 ? 'rgba(55,32,16,0.5)' : 'rgba(190,150,105,0.45)';
    ctx.beginPath();
    ctx.ellipse(cx + (R() - 0.5) * w * 0.9, base - R() * h * 0.9, 3 + R() * 5, 2 + R() * 4, R() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  outline(ctx, 4, '#3E2412');
}

// --------------------------------------------------------------------------- enemigos
function drawMole(ctx, U) {
  mound(ctx, U, 80, 152, 150, 46, 5);
  U.glossyEllipse(ctx, 82, 96, 44, 50, 0x8d5a3b);
  // hocico rosa hacia la izquierda
  U.glossyEllipse(ctx, 44, 92, 22, 16, 0xc98a6b, { lw: 3.5 });
  U.glossyEllipse(ctx, 26, 88, 9, 8, 0xf48fb1, { lw: 3 });
  U.drawEyes(ctx, 66, 72, 26, { look: -1, mood: 'normal', iris: '#6D4C41' });
  // casco de minero con lámpara
  ctx.beginPath();
  ctx.ellipse(84, 56, 44, 30, 0, Math.PI, 0);
  ctx.closePath();
  ctx.fillStyle = grad(ctx, U, 26, 58, 0xa66a2c);
  ctx.fill();
  outline(ctx);
  U.roundRect(ctx, 34, 52, 100, 10, 5);
  ctx.fillStyle = '#7a4a1c';
  ctx.fill();
  outline(ctx, 3.5);
  U.glossyEllipse(ctx, 62, 38, 11, 11, 0xfff59d, { lw: 3.5 });
  scarf(ctx, 84, 122, 36);
  mound(ctx, U, 80, 158, 140, 26, 9);
}

function drawThiefBat(ctx, U) {
  // alas
  for (const sx of [-1, 1]) {
    poly(ctx, [
      [80 + sx * 16, 78],
      [80 + sx * 74, 48],
      [80 + sx * 66, 80],
      [80 + sx * 54, 74],
      [80 + sx * 46, 98],
      [80 + sx * 34, 86],
      [80 + sx * 18, 102],
    ]);
    ctx.fillStyle = grad(ctx, U, 48, 102, 0xb07cc6, 0.25, -0.3);
    ctx.fill();
    outline(ctx, 4);
  }
  // orejas
  for (const sx of [-1, 1]) {
    poly(ctx, [
      [80 + sx * 10, 56],
      [80 + sx * 30, 18],
      [80 + sx * 34, 62],
    ]);
    ctx.fillStyle = '#8e5fc0';
    ctx.fill();
    outline(ctx, 4);
  }
  U.glossyEllipse(ctx, 80, 84, 34, 34, 0x9463cf);
  // antifaz
  U.roundRect(ctx, 44, 66, 66, 20, 10);
  ctx.fillStyle = '#263238';
  ctx.fill();
  U.drawEyes(ctx, 72, 76, 20, { look: -1, mood: 'angry', iris: '#CE93D8' });
  U.glossyEllipse(ctx, 62, 96, 8, 6, 0xf48fb1, { lw: 2.5 });
  // saco del botín
  U.glossyEllipse(ctx, 98, 128, 20, 22, 0xb8935a, { lw: 4 });
  U.roundRect(ctx, 90, 100, 16, 10, 4);
  ctx.fillStyle = '#8d6e3f';
  ctx.fill();
  outline(ctx, 3);
}

function drawChameleon(ctx, U) {
  // cola enrollada
  ctx.beginPath();
  ctx.arc(124, 122, 20, 0, Math.PI * 1.6);
  ctx.lineWidth = 15;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.lineWidth = 9;
  ctx.strokeStyle = '#43a047';
  ctx.stroke();
  U.glossyEllipse(ctx, 84, 112, 34, 38, 0x4caf50);
  // cabeza con cresta
  poly(ctx, [
    [84, 26],
    [112, 30],
    [104, 60],
  ]);
  ctx.fillStyle = '#388e3c';
  ctx.fill();
  outline(ctx, 4);
  U.glossyEllipse(ctx, 70, 62, 40, 32, 0x66bb6a);
  // ojo de torreta enorme
  U.glossyEllipse(ctx, 62, 54, 22, 22, 0x81c784, { lw: 4 });
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(60, 54, 13, 0, Math.PI * 2);
  ctx.fill();
  outline(ctx, 3);
  ctx.fillStyle = '#1E1B2E';
  ctx.beginPath();
  ctx.arc(55, 55, 6, 0, Math.PI * 2);
  ctx.fill();
  // sonrisa
  ctx.beginPath();
  ctx.arc(52, 74, 18, 0.2, Math.PI * 0.8);
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  scarf(ctx, 80, 92, 30);
  for (const x of [66, 100]) U.glossyEllipse(ctx, x, 150, 14, 7, 0x43a047, { lw: 3.5 });
}

function drawSpiderBot(ctx, U) {
  // trocito de cuerda arriba
  ctx.lineCap = 'round';
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#4E342E';
  ctx.beginPath();
  ctx.moveTo(80, 4);
  ctx.lineTo(80, 40);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#D7B98E';
  ctx.stroke();
  // patas articuladas
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x0 = 80 + sx * (18 + i * 10);
      const x1 = 80 + sx * (40 + i * 13);
      const pts = [
        [x0, 104],
        [x1, 112 - i * 4],
        [x1 + sx * 6, 150 - i * 3],
      ];
      ctx.beginPath();
      pts.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.lineWidth = 9;
      ctx.strokeStyle = OUT;
      ctx.stroke();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#a0633a';
      ctx.stroke();
    }
  }
  U.glossyEllipse(ctx, 80, 84, 42, 40, 0xc08a3e);
  // remaches y engranaje
  ctx.fillStyle = '#7a5520';
  for (let a = 0; a < 8; a++) {
    ctx.beginPath();
    ctx.arc(80 + Math.cos(a * 0.785) * 34, 84 + Math.sin(a * 0.785) * 32, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // ojo-lente hacia la izquierda
  U.glossyEllipse(ctx, 64, 86, 22, 22, 0x8d6e63, { lw: 4 });
  U.glossyEllipse(ctx, 62, 86, 15, 15, 0x90caf9, { lw: 3 });
  ctx.fillStyle = '#1E1B2E';
  ctx.beginPath();
  ctx.arc(59, 87, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7E57C2';
  U.starPath(ctx, 104, 70, 10, 6, 8);
  ctx.fill();
  outline(ctx, 2.5);
}

function drawIronKnight(ctx, U) {
  // penacho
  ctx.beginPath();
  ctx.moveTo(86, 30);
  ctx.quadraticCurveTo(70, 0, 104, 8);
  ctx.quadraticCurveTo(96, 20, 96, 32);
  ctx.closePath();
  ctx.fillStyle = '#7E57C2';
  ctx.fill();
  outline(ctx, 3.5);
  // cuerpo y yelmo de acero
  U.glossyEllipse(ctx, 92, 116, 36, 34, 0x9ea7ad);
  U.glossyEllipse(ctx, 90, 64, 36, 36, 0xb0bec5);
  // visera con ojos morados
  U.roundRect(ctx, 58, 54, 58, 22, 8);
  ctx.fillStyle = '#4a2c6e';
  ctx.fill();
  outline(ctx, 3.5);
  U.drawEyes(ctx, 82, 65, 17, { look: -1, mood: 'angry', iris: '#CE93D8' });
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 3;
  for (const x of [72, 86, 100]) {
    ctx.beginPath();
    ctx.moveTo(x, 80);
    ctx.lineTo(x, 94);
    ctx.stroke();
  }
  for (const x of [78, 108]) U.glossyEllipse(ctx, x, 150, 15, 8, 0x78909c, { lw: 3.5 });
  // escudo torre DELANTE (izquierda)
  ctx.beginPath();
  ctx.moveTo(10, 62);
  ctx.lineTo(62, 62);
  ctx.lineTo(62, 118);
  ctx.quadraticCurveTo(60, 146, 36, 156);
  ctx.quadraticCurveTo(12, 146, 10, 118);
  ctx.closePath();
  ctx.fillStyle = grad(ctx, U, 62, 156, 0xa7b3ba);
  ctx.fill();
  outline(ctx, 5);
  ctx.beginPath();
  ctx.moveTo(22, 82);
  ctx.lineTo(50, 82);
  ctx.lineTo(50, 112);
  ctx.quadraticCurveTo(48, 128, 36, 134);
  ctx.quadraticCurveTo(24, 128, 22, 112);
  ctx.closePath();
  ctx.fillStyle = '#7E57C2';
  ctx.fill();
  outline(ctx, 3, '#F4C542');
}

function shellDome(ctx, U, cx, cy, rx, ry) {
  // pinchos
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * (1.08 + (i * 0.84) / 5);
    const bx = cx + Math.cos(a) * rx * 0.9;
    const by = cy + Math.sin(a) * ry * 0.9;
    poly(ctx, [
      [bx - 9, by + 5],
      [cx + Math.cos(a) * rx * 1.32, cy + Math.sin(a) * ry * 1.38],
      [bx + 9, by + 5],
    ]);
    ctx.fillStyle = '#cfd8dc';
    ctx.fill();
    outline(ctx, 3.5);
  }
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, Math.PI, 0);
  ctx.closePath();
  const g = ctx.createRadialGradient(cx - rx * 0.3, cy - ry * 0.6, 4, cx, cy, rx * 1.1);
  g.addColorStop(0, '#eceff1');
  g.addColorStop(0.5, '#9aa5ab');
  g.addColorStop(1, '#5f6b72');
  ctx.fillStyle = g;
  ctx.fill();
  outline(ctx, 5);
  // placas y remaches
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(43,45,66,0.55)';
  ctx.lineWidth = 3;
  for (const k of [-0.45, 0, 0.45]) {
    ctx.beginPath();
    ctx.moveTo(cx + k * rx * 2, cy);
    ctx.quadraticCurveTo(cx + k * rx * 1.3, cy - ry * 0.6, cx + k * rx * 0.4, cy - ry);
    ctx.stroke();
  }
  ctx.restore();
  // reborde morado
  U.roundRect(ctx, cx - rx - 4, cy - 6, rx * 2 + 8, 14, 7);
  ctx.fillStyle = '#7E57C2';
  ctx.fill();
  outline(ctx, 3.5);
}

function drawTurtle(ctx, U) {
  for (const x of [66, 118]) U.glossyEllipse(ctx, x, 146, 15, 10, 0x6b8e3d, { lw: 3.5 });
  shellDome(ctx, U, 96, 112, 54, 62);
  // cabeza a la izquierda
  U.glossyEllipse(ctx, 36, 108, 28, 24, 0x8bae4f);
  U.drawEyes(ctx, 28, 100, 20, { look: -1, mood: 'normal', iris: '#6D4C41' });
  ctx.beginPath();
  ctx.arc(26, 116, 10, 0.3, Math.PI * 0.8);
  ctx.lineWidth = 3;
  ctx.strokeStyle = OUT;
  ctx.stroke();
}

function drawTurtleShell(ctx, U) {
  shellDome(ctx, U, 90, 124, 58, 66);
  // hueco oscuro por donde asoman los ojos
  ctx.fillStyle = '#263238';
  ctx.beginPath();
  ctx.ellipse(46, 136, 16, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFDE7';
  for (const x of [41, 51]) {
    ctx.beginPath();
    ctx.arc(x, 136, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  U.roundRect(ctx, 30, 142, 120, 12, 6);
  ctx.fillStyle = '#6b8e3d';
  ctx.fill();
  outline(ctx, 3.5);
}

function drawCrystalGolem(ctx, U) {
  const gem = (pts, color) => {
    poly(ctx, pts);
    ctx.fillStyle = grad(ctx, U, Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1])), color, 0.55, -0.25);
    ctx.fill();
    outline(ctx, 4);
  };
  // cristales rosas de la espalda
  gem([[100, 50], [118, 12], [132, 54]], 0xf48fb1);
  gem([[30, 56], [40, 22], [56, 52]], 0xf48fb1);
  // brazos
  gem([[10, 84], [30, 70], [40, 112], [22, 136], [6, 116]], 0x4dd0e1);
  gem([[122, 72], [146, 82], [152, 118], [136, 138], [120, 110]], 0x4dd0e1);
  // piernas
  gem([[48, 124], [74, 124], [72, 156], [44, 156]], 0x26c6da);
  gem([[86, 124], [112, 124], [116, 156], [88, 156]], 0x26c6da);
  // torso y cabeza facetados
  gem([[36, 62], [124, 62], [134, 100], [112, 132], [48, 132], [26, 100]], 0x4dd0e1);
  gem([[50, 26], [108, 26], [116, 60], [96, 72], [60, 72], [42, 58]], 0x80deea);
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(48, 72);
  ctx.lineTo(80, 100);
  ctx.lineTo(112, 72);
  ctx.moveTo(80, 100);
  ctx.lineTo(80, 130);
  ctx.stroke();
  U.drawEyes(ctx, 72, 46, 22, { look: -1, mood: 'angry', iris: '#00838F' });
  // corazón de cristal
  ctx.fillStyle = '#e0f7fa';
  U.starPath(ctx, 80, 96, 10, 5, 4);
  ctx.fill();
  outline(ctx, 2.5, '#00838F');
}

function drawShieldGuard(ctx, U) {
  // trozo de cúpula detrás
  ctx.beginPath();
  ctx.arc(98, 76, 62, -Math.PI * 0.75, Math.PI * 0.35);
  ctx.closePath();
  ctx.fillStyle = 'rgba(129,212,250,0.45)';
  ctx.fill();
  outline(ctx, 3, 'rgba(79,195,247,0.9)');
  // cuerpo morado y capa
  U.glossyEllipse(ctx, 70, 110, 42, 42, 0x9463cf);
  U.drawEyes(ctx, 58, 96, 24, { look: -1, mood: 'angry', iris: '#B8E986' });
  ctx.fillStyle = '#FFFDE7';
  for (const x of [50, 62]) {
    U.roundRect(ctx, x, 122, 9, 11, 2);
    ctx.fill();
    outline(ctx, 2);
  }
  // casco
  ctx.beginPath();
  ctx.ellipse(70, 82, 44, 42, 0, Math.PI, 0);
  ctx.closePath();
  ctx.fillStyle = grad(ctx, U, 40, 84, 0xb0bec5);
  ctx.fill();
  outline(ctx);
  U.roundRect(ctx, 22, 78, 96, 10, 5);
  ctx.fillStyle = '#78909c';
  ctx.fill();
  outline(ctx, 3.5);
  // bastón con cristal
  ctx.lineCap = 'round';
  ctx.lineWidth = 9;
  ctx.strokeStyle = OUT;
  ctx.beginPath();
  ctx.moveTo(126, 60);
  ctx.lineTo(126, 154);
  ctx.stroke();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#8d6e63';
  ctx.stroke();
  U.glossyEllipse(ctx, 126, 46, 14, 16, 0x81d4fa, { lw: 3.5 });
}

// --------------------------------------------------------------------------- efectos
/** Caparazón recortado del arte de la tortuga: mismo lienzo, sin cabeza ni patas */
function shellFromArt(scene, key, src) {
  const w = src.width;
  const h = src.height;
  const tex = scene.textures.createCanvas(key, w, h);
  const ctx = tex.getContext();
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = 'destination-out';
  // patas y barriga (todo lo de abajo) y la cabeza (abajo a la izquierda)
  ctx.fillRect(0, h * 0.745, w, h);
  ctx.beginPath();
  ctx.ellipse(w * 0.15, h * 0.6, w * 0.215, h * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  // hueco oscuro con los ojos asomando
  ctx.fillStyle = '#1f2a30';
  ctx.beginPath();
  ctx.ellipse(w * 0.385, h * 0.64, w * 0.075, h * 0.062, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFDE7';
  for (const dx of [-0.028, 0.022]) {
    ctx.beginPath();
    ctx.arc(w * (0.383 + dx), h * 0.64, w * 0.014, 0, Math.PI * 2);
    ctx.fill();
  }
  tex.refresh();
}

function enemyTex(draw) {
  return (scene, key, U) => U.canvasTex(scene, key, S, S, (ctx) => draw(ctx, U));
}

export default {
  enemy_mole: enemyTex(drawMole),
  enemy_thiefbat: enemyTex(drawThiefBat),
  enemy_chameleon: enemyTex(drawChameleon),
  enemy_spiderbot: enemyTex(drawSpiderBot),
  enemy_ironknight: enemyTex(drawIronKnight),
  enemy_turtle: enemyTex(drawTurtle),
  enemy_crystalgolem: enemyTex(drawCrystalGolem),
  enemy_shieldguard: enemyTex(drawShieldGuard),

  enemy_turtle_shell(scene, key, U) {
    const tm = scene.textures;
    if (tm.exists(key)) return;
    const base = tm.exists('enemy_turtle') ? tm.get('enemy_turtle') : null;
    const src = base ? base.getSourceImage() : null;
    // arte cargado (imagen): se recorta; respaldo procedural (lienzo de 160): caparazón dibujado
    if (src && src.width > S && !(base.source[0] && base.source[0].isCanvas)) {
      try {
        return shellFromArt(scene, key, src);
      } catch (e) {
        if (tm.exists(key)) tm.remove(key);
      }
    }
    U.canvasTex(scene, key, S, S, (ctx) => drawTurtleShell(ctx, U));
  },

  fx_ea_mound(scene, key, U) {
    U.canvasTex(scene, key, 128, 64, (ctx) => {
      mound(ctx, U, 64, 62, 122, 50, 17);
      // boca del túnel
      ctx.fillStyle = 'rgba(40,22,10,0.75)';
      ctx.beginPath();
      ctx.ellipse(64, 20, 26, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  },

  fx_ea_eyes(scene, key, U) {
    U.canvasTex(scene, key, 96, 48, (ctx) => {
      for (const x of [26, 68]) {
        ctx.beginPath();
        ctx.ellipse(x, 24, 19, 20, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        outline(ctx, 4);
        ctx.fillStyle = '#2E7D32';
        ctx.beginPath();
        ctx.arc(x - 5, 26, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1E1B2E';
        ctx.beginPath();
        ctx.arc(x - 6, 26, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(x - 9, 22, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  },

  fx_ea_guardarc(scene, key, U) {
    U.canvasTex(scene, key, 128, 128, (ctx) => {
      // media luna a la IZQUIERDA del lienzo (lado protegido), con brillo
      ctx.lineCap = 'round';
      const arc = (lw, style) => {
        ctx.beginPath();
        ctx.arc(96, 64, 68, Math.PI * 0.68, Math.PI * 1.32);
        ctx.lineWidth = lw;
        ctx.strokeStyle = style;
        ctx.stroke();
      };
      arc(22, 'rgba(129,212,250,0.22)');
      arc(12, 'rgba(129,212,250,0.55)');
      arc(5, 'rgba(255,255,255,0.95)');
    });
  },

  fx_ea_dome(scene, key, U) {
    U.canvasTex(scene, key, 256, 256, (ctx, w) => {
      const c = w / 2;
      const R = c - 6;
      ctx.beginPath();
      ctx.arc(c, c, R, 0, Math.PI * 2);
      const g = ctx.createRadialGradient(c, c, R * 0.35, c, c, R);
      g.addColorStop(0, 'rgba(129,212,250,0.05)');
      g.addColorStop(0.75, 'rgba(79,195,247,0.2)');
      g.addColorStop(1, 'rgba(41,182,246,0.55)');
      ctx.fillStyle = g;
      ctx.fill();
      // panal de energía
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = 'rgba(225,245,254,0.3)';
      ctx.lineWidth = 2;
      const hx = 26;
      const hy = hx * 0.866;
      for (let row = -1; row < 13; row++) {
        for (let col = -1; col < 8; col++) {
          const x = col * hx * 1.5 * 1.0 + (row % 2 ? hx * 0.75 : 0);
          const y = row * hy;
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = (Math.PI / 3) * i;
            const px = x + Math.cos(a) * hx * 0.5;
            const py = y + Math.sin(a) * hx * 0.5;
            if (i) ctx.lineTo(px, py);
            else ctx.moveTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();
        }
      }
      ctx.restore();
      ctx.beginPath();
      ctx.arc(c, c, R, 0, Math.PI * 2);
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(179,229,252,0.95)';
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.stroke();
      // brillo arriba a la izquierda
      ctx.beginPath();
      ctx.arc(c, c, R * 0.86, Math.PI * 1.08, Math.PI * 1.42);
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.stroke();
    });
  },
};

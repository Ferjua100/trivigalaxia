// Texturas PROCEDURALES 3.0 — archivo del agente "scenery". Mapa { 'clave_textura': (scene, key, U) => {…} }.
// Solo se ejecutan si la clave NO llegó en assets/manifest.json (ninguna de estas llega: son internas).
// U = PlaceholderFactory.utils (canvasTex, roundRect, starPath, rng, shade…).
//
//   SUELOS por escenario (512x160, repetibles en horizontal; la línea de apoyo es y = 24, como los de la v1):
//     ground_forest, ground_garden, ground_ruins, ground_temple, ground_cave, ground_snow, ground_bridges,
//     ground_isles, ground_lava, ground_mine, ground_swamp, ground_metal, ground_ghost, ground_alien,
//     ground_hollow, ground_tomb, ground_ice, ground_castle, ground_forge, ground_cove, ground_library,
//     ground_cosmic, ground_station, ground_moon   (paletas en core/groundPalettes.js → SCENERY_GROUNDS)
//   PARTÍCULAS y LUZ (blancas: se tiñen con setTint):
//     sc_soft (punto difuso), sc_leaf, sc_petal, sc_drop (gota de lluvia), sc_streak (racha de arena),
//     sc_puff (vapor), sc_star4 (destello de 4 puntas), sc_bubble, sc_fog (banco de niebla 512x160),
//     sc_ray (rayo de luz), sc_glow (resplandor), sc_vignette (viñeta), sc_haze (degradado de horizonte)
//   PORTALES y DESCUBRIMIENTOS (ui/fx): sc_swirl (espiral), sc_ring (aro), sc_burst (rayos), sc_firework

import { SCENERY_GROUNDS } from '../groundPalettes.js';

const TAU = Math.PI * 2;

// ---------------------------------------------------------------------------
// Suelos
// ---------------------------------------------------------------------------
function wrapX(W, fn) {
  for (const dx of [-W, 0, W]) fn(dx);
}

function drawGround(ctx, W, H, p, U, seed) {
  const R = U.rng(seed);
  const flat = p.style === 'slabs' || p.style === 'plates' || p.style === 'planks';
  const capTop = 9;
  // cuerpo (corte del terreno)
  const g = ctx.createLinearGradient(0, 14, 0, H);
  g.addColorStop(0, p.dirtTop);
  g.addColorStop(1, p.dirtBottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 14, W, H - 14);

  if (p.style === 'slabs') {
    // sillares de piedra en hiladas alternas
    ctx.lineWidth = 3;
    for (let row = 0, y = 30; y < H; row++, y += 34) {
      ctx.strokeStyle = p.edge;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
      for (let x = row % 2 ? 32 : 0; x < W; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 34);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, y + 2, W, 3);
      ctx.globalAlpha = 1;
    }
  } else if (p.style === 'plates') {
    // planchas de metal con remaches y una tubería
    for (let y = 28; y < H; y += 44) {
      for (let x = 0; x < W; x += 64) {
        ctx.strokeStyle = p.edge;
        ctx.globalAlpha = 0.6;
        ctx.lineWidth = 3;
        ctx.strokeRect(x + 1.5, y + 1.5, 61, 41);
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = p.pebble;
        for (const [rx, ry] of [[8, 8], [56, 8], [8, 36], [56, 36]]) {
          ctx.beginPath();
          ctx.arc(x + rx, y + ry, 3, 0, TAU);
          ctx.fill();
        }
        ctx.globalAlpha = 0.25;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x + 5, y + 4, 52, 3);
        ctx.globalAlpha = 1;
      }
    }
  } else if (p.style === 'planks') {
    // tablones: vetas horizontales y juntas
    for (let y = 30; y < H; y += 26) {
      ctx.strokeStyle = p.edge;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
      const off = Math.floor(R() * 4) * 32;
      for (let x = off; x < W + off; x += 128) {
        ctx.beginPath();
        ctx.moveTo(x % W, y);
        ctx.lineTo(x % W, y + 26);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.2;
      ctx.lineWidth = 1.5;
      for (let k = 0; k < 3; k++) {
        const yy = y + 6 + k * 7;
        ctx.beginPath();
        ctx.moveTo(0, yy);
        ctx.bezierCurveTo(W * 0.3, yy + 3, W * 0.7, yy - 3, W, yy);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  } else {
    // tierra / roca: piedrecitas con brillo (se repiten en los bordes para que el mosaico no tenga costura)
    const n = p.style === 'rock' ? 60 : 44;
    for (let k = 0; k < n; k++) {
      const x = R() * W;
      const y = 40 + R() * (H - 50);
      const r = 2 + R() * (p.style === 'rock' ? 9 : 6);
      wrapX(W, (dx) => {
        ctx.fillStyle = p.pebble;
        ctx.beginPath();
        ctx.ellipse(x + dx, y, r * 1.35, r, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.beginPath();
        ctx.ellipse(x + dx - r * 0.3, y - r * 0.3, r * 0.5, r * 0.35, 0, 0, TAU);
        ctx.fill();
      });
    }
  }

  // vetas luminosas (lava, magia, energía)
  if (p.glow) {
    ctx.save();
    ctx.strokeStyle = p.glow;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = p.glow;
    ctx.shadowBlur = 8;
    ctx.globalAlpha = 0.75;
    for (let k = 0; k < 5; k++) {
      let x = R() * W;
      let y = 58 + R() * 84;
      const pts = [[x, y]];
      for (let s = 0; s < 4; s++) {
        x += 10 + R() * 14;
        y += (R() - 0.5) * 18;
        pts.push([x, y]);
      }
      wrapX(W, (dx) => {
        ctx.beginPath();
        pts.forEach(([px, py], i) => (i ? ctx.lineTo(px + dx, py) : ctx.moveTo(px + dx, py)));
        ctx.stroke();
      });
    }
    ctx.restore();
  }
  // gemas / cristales incrustados
  if (p.gems) {
    for (let k = 0; k < 9; k++) {
      const x = 12 + R() * (W - 24);
      const y = 54 + R() * (H - 66);
      const s = 3.5 + R() * 5;
      const c = p.gems[k % p.gems.length];
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(x, y - s);
      ctx.lineTo(x + s * 0.8, y);
      ctx.lineTo(x, y + s);
      ctx.lineTo(x - s * 0.8, y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.moveTo(x, y - s);
      ctx.lineTo(x + s * 0.3, y - s * 0.2);
      ctx.lineTo(x - s * 0.4, y);
      ctx.closePath();
      ctx.fill();
    }
  }

  // capa superior
  if (flat) {
    ctx.fillStyle = p.top;
    ctx.fillRect(0, capTop, W, 20);
    ctx.fillStyle = p.topLight;
    ctx.fillRect(0, capTop, W, 5);
    ctx.fillStyle = p.edge;
    ctx.globalAlpha = 0.75;
    ctx.fillRect(0, capTop + 18, W, 4);
    ctx.globalAlpha = 0.5;
    const step = p.style === 'planks' ? 32 : 64;
    for (let x = 0; x < W; x += step) ctx.fillRect(x, capTop + 2, 2.5, 17);
    ctx.globalAlpha = 1;
  } else {
    const wave = (x) => Math.sin((x / W) * Math.PI * 10) * 4 + Math.sin((x / W) * Math.PI * 26) * 2 + Math.sin((x / W) * Math.PI * 4) * 2;
    const lobes = p.style === 'snow';
    ctx.fillStyle = p.edge;
    ctx.beginPath();
    ctx.moveTo(0, capTop);
    ctx.lineTo(W, capTop);
    for (let x = W; x >= 0; x -= 4) ctx.lineTo(x, (lobes ? 34 : 30) + wave(x) * (lobes ? 1.6 : 1));
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = p.top;
    ctx.beginPath();
    ctx.moveTo(0, capTop);
    ctx.lineTo(W, capTop);
    for (let x = W; x >= 0; x -= 4) ctx.lineTo(x, (lobes ? 30 : 26) + wave(x) * (lobes ? 1.6 : 1));
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = p.topLight;
    ctx.fillRect(0, capTop, W, 6);
  }
  // musgo que cuelga del borde
  if (p.moss) {
    ctx.fillStyle = p.moss;
    for (let x = 6; x < W; x += 18 + R() * 16) {
      const h = 8 + R() * 16;
      ctx.beginPath();
      ctx.ellipse(x, capTop + 20, 7, h, 0, 0, Math.PI);
      ctx.fill();
    }
  }
  // briznas / cristalitos sobre el borde
  if (p.blades) {
    for (let x = 2; x < W; x += 7) {
      const bh = 5 + R() * 9;
      ctx.fillStyle = R() < 0.5 ? p.top : p.topLight;
      ctx.beginPath();
      ctx.moveTo(x - 3, capTop + 2);
      ctx.lineTo(x + (R() - 0.5) * 4, capTop + 2 - bh);
      ctx.lineTo(x + 3, capTop + 2);
      ctx.closePath();
      ctx.fill();
    }
  }
  // brillos del borde (nieve, hielo, suelo pulido)
  if (p.sparkle) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let k = 0; k < 18; k++) {
      const x = R() * W;
      const y = capTop + 3 + R() * 14;
      ctx.fillRect(x, y, 2, 2);
    }
  }
}

const grounds = {};
Object.entries(SCENERY_GROUNDS).forEach(([key, p], i) => {
  grounds[key] = (scene, k, U) => U.canvasTex(scene, k, 512, 160, (ctx, w, h) => drawGround(ctx, w, h, p, U, 311 + i * 17));
});

// ---------------------------------------------------------------------------
// Partículas y luz
// ---------------------------------------------------------------------------
function radial(ctx, cx, cy, r, stops) {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  for (const [o, c] of stops) g.addColorStop(o, c);
  ctx.fillStyle = g;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
}

const fx = {
  sc_soft(scene, key, U) {
    U.canvasTex(scene, key, 32, 32, (ctx) => radial(ctx, 16, 16, 16, [[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,0.7)'], [1, 'rgba(255,255,255,0)']]));
  },
  sc_glow(scene, key, U) {
    U.canvasTex(scene, key, 128, 128, (ctx) => radial(ctx, 64, 64, 64, [[0, 'rgba(255,255,255,0.9)'], [0.3, 'rgba(255,255,255,0.45)'], [0.65, 'rgba(255,255,255,0.12)'], [1, 'rgba(255,255,255,0)']]));
  },
  sc_leaf(scene, key, U) {
    U.canvasTex(scene, key, 28, 18, (ctx) => {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(2, 9);
      ctx.quadraticCurveTo(12, -3, 26, 9);
      ctx.quadraticCurveTo(12, 21, 2, 9);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(3, 9);
      ctx.lineTo(24, 9);
      ctx.stroke();
    });
  },
  sc_petal(scene, key, U) {
    U.canvasTex(scene, key, 20, 16, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 20, 0);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(1, 'rgba(255,255,255,0.7)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(2, 8);
      ctx.bezierCurveTo(4, -2, 18, 0, 18, 8);
      ctx.bezierCurveTo(18, 16, 4, 18, 2, 8);
      ctx.fill();
    });
  },
  sc_drop(scene, key, U) {
    U.canvasTex(scene, key, 6, 32, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 0, 32);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(1, 'rgba(255,255,255,0.9)');
      ctx.fillStyle = g;
      U.roundRect(ctx, 1.5, 0, 3, 32, 1.5);
      ctx.fill();
    });
  },
  sc_streak(scene, key, U) {
    U.canvasTex(scene, key, 96, 8, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 96, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.8)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(48, 4, 48, 3, 0, 0, TAU);
      ctx.fill();
    });
  },
  sc_puff(scene, key, U) {
    U.canvasTex(scene, key, 96, 96, (ctx) => {
      for (const [x, y, r] of [[48, 54, 34], [30, 44, 24], [66, 42, 26], [48, 32, 24]]) radial(ctx, x, y, r, [[0, 'rgba(255,255,255,0.55)'], [0.6, 'rgba(255,255,255,0.28)'], [1, 'rgba(255,255,255,0)']]);
    });
  },
  sc_star4(scene, key, U) {
    U.canvasTex(scene, key, 48, 48, (ctx) => {
      radial(ctx, 24, 24, 20, [[0, 'rgba(255,255,255,0.9)'], [0.4, 'rgba(255,255,255,0.25)'], [1, 'rgba(255,255,255,0)']]);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU - Math.PI / 2;
        const r = i % 2 ? 4 : 23;
        ctx.lineTo(24 + Math.cos(a) * r, 24 + Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
    });
  },
  sc_bubble(scene, key, U) {
    U.canvasTex(scene, key, 32, 32, (ctx) => {
      radial(ctx, 16, 16, 14, [[0, 'rgba(255,255,255,0.05)'], [0.75, 'rgba(255,255,255,0.18)'], [0.92, 'rgba(255,255,255,0.75)'], [1, 'rgba(255,255,255,0)']]);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.ellipse(11, 10, 3.5, 2.2, -0.6, 0, TAU);
      ctx.fill();
    });
  },
  sc_fog(scene, key, U) {
    U.canvasTex(scene, key, 512, 160, (ctx, w, h) => {
      const R = U.rng(77);
      for (let i = 0; i < 26; i++) {
        const x = 70 + R() * (w - 140);
        const y = 50 + R() * (h - 100);
        const r = 36 + R() * 34;
        radial(ctx, x, y, r, [[0, 'rgba(255,255,255,0.22)'], [0.6, 'rgba(255,255,255,0.1)'], [1, 'rgba(255,255,255,0)']]);
      }
    });
  },
  sc_ray(scene, key, U) {
    // haz de luz: trapecio que se abre hacia abajo y se desvanece (origen arriba-centro)
    U.canvasTex(scene, key, 256, 512, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(255,255,255,0.7)');
      g.addColorStop(0.55, 'rgba(255,255,255,0.28)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(w / 2 - 18, 0);
      ctx.lineTo(w / 2 + 18, 0);
      ctx.lineTo(w - 20, h);
      ctx.lineTo(20, h);
      ctx.closePath();
      ctx.fill();
      // bordes suaves: se borra con un degradado lateral
      ctx.globalCompositeOperation = 'destination-in';
      const s = ctx.createLinearGradient(0, 0, w, 0);
      s.addColorStop(0, 'rgba(0,0,0,0)');
      s.addColorStop(0.35, 'rgba(0,0,0,0.85)');
      s.addColorStop(0.5, 'rgba(0,0,0,1)');
      s.addColorStop(0.65, 'rgba(0,0,0,0.85)');
      s.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = s;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
    });
  },
  sc_vignette(scene, key, U) {
    U.canvasTex(scene, key, 320, 180, (ctx, w, h) => {
      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.scale(1, h / w);
      const g = ctx.createRadialGradient(0, 0, w * 0.3, 0, 0, w * 0.74);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.6, 'rgba(255,255,255,0.35)');
      g.addColorStop(1, 'rgba(255,255,255,1)');
      ctx.fillStyle = g;
      ctx.fillRect(-w, -w, w * 2, w * 2);
      ctx.restore();
    });
  },
  sc_haze(scene, key, U) {
    U.canvasTex(scene, key, 8, 128, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.55, 'rgba(255,255,255,0.45)');
      g.addColorStop(1, 'rgba(255,255,255,1)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    });
  },

  // ---- portales y descubrimientos (ui/fx)
  sc_swirl(scene, key, U) {
    U.canvasTex(scene, key, 256, 256, (ctx) => {
      radial(ctx, 128, 128, 126, [[0, 'rgba(255,255,255,0.95)'], [0.25, 'rgba(255,255,255,0.45)'], [0.8, 'rgba(255,255,255,0.16)'], [1, 'rgba(255,255,255,0)']]);
      ctx.lineCap = 'round';
      for (let arm = 0; arm < 4; arm++) {
        ctx.beginPath();
        for (let t = 0; t <= 1; t += 0.02) {
          const a = arm * (TAU / 4) + t * 4.4;
          const r = 8 + t * 108;
          const x = 128 + Math.cos(a) * r;
          const y = 128 + Math.sin(a) * r;
          if (t === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 9;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 20;
        ctx.stroke();
      }
      // recorte circular suave
      ctx.globalCompositeOperation = 'destination-in';
      radial(ctx, 128, 128, 128, [[0, 'rgba(0,0,0,1)'], [0.82, 'rgba(0,0,0,1)'], [1, 'rgba(0,0,0,0)']]);
      ctx.globalCompositeOperation = 'source-over';
    });
  },
  sc_ring(scene, key, U) {
    U.canvasTex(scene, key, 256, 256, (ctx) => {
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 14;
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(128, 128, 104, 0, TAU);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 3;
      ctx.setLineDash([16, 12]);
      ctx.beginPath();
      ctx.arc(128, 128, 88, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    });
  },
  sc_burst(scene, key, U) {
    U.canvasTex(scene, key, 512, 512, (ctx) => {
      const n = 14;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        const wdt = i % 2 ? 0.1 : 0.16;
        const g = ctx.createRadialGradient(256, 256, 20, 256, 256, 256);
        g.addColorStop(0, 'rgba(255,255,255,0.75)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(256, 256);
        ctx.arc(256, 256, 256, a - wdt, a + wdt);
        ctx.closePath();
        ctx.fill();
      }
    });
  },
  sc_firework(scene, key, U) {
    U.canvasTex(scene, key, 24, 24, (ctx) => {
      radial(ctx, 12, 12, 12, [[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,255,255,0.9)'], [1, 'rgba(255,255,255,0)']]);
    });
  },
};

export default { ...grounds, ...fx };

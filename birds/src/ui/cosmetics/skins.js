// ASPECTOS 2.0 (dueño: agente cosmetics): aspectos COMPLETAMENTE distintos construidos sobre la silueta
// (canal alfa) de CUALQUIER sprite de pájaro: recoloreado que conserva el sombreado del arte + patrones
// recortados a la silueta (llamas, grietas de escarcha, circuitos y placas, magma, nebulosa, facetas…).
// Los ojos se protegen (anclajes por pájaro) para que el pájaro siga siendo expresivo.
// Resultado cacheado como textura '<texturaBase>__cos_<look>' del MISMO tamaño que la original, así la
// escala/origen de Bird.fitSprite siguen valiendo. Además SKIN_AURAS define el efecto vivo en partida.

import { anchorFor } from './anchors.js';
import { SKIN4, makeSkin4Texture } from './skins4.js';

const TAU = Math.PI * 2;

function mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  return c;
}

/** Generador pseudoaleatorio determinista (mismo aspecto siempre para el mismo pájaro) */
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Geometría del pájaro en píxeles de la textura: centro del cuerpo, radio y ojos
 * (misma convención que Bird.fitSprite: ancho de textura = 2,36 r y centro a 1,1 r del borde inferior).
 */
export function birdGeometry(w, h, birdId) {
  const r = w / 2.36;
  const cx = w / 2;
  const cy = h - 1.1 * r;
  const a = anchorFor(birdId);
  const ex = cx + a.eyes.x * r;
  const ey = cy + a.eyes.y * r;
  const g = (a.eyes.gap * r) / 2;
  const er = (a.eyeR || 0.22) * r;
  return { r, cx, cy, eyes: [{ x: ex - g, y: ey, r: er }, { x: ex + g, y: ey, r: er }], eyeCenter: { x: ex, y: ey } };
}

/**
 * Crea (o reutiliza) la textura de un aspecto. Devuelve la clave o null si no se puede.
 * @param {Phaser.Scene} scene
 * @param {string} baseKey textura del pájaro (bird_red…)
 * @param {string} look fire|ice|electric|robot|ghost|lava|galaxy|gold|crystal|ninja|stone
 * @param {string} birdId para los anclajes de los ojos
 */
export function makeSkinTexture(scene, baseKey, look, birdId) {
  if (!look || !scene.textures.exists(baseKey)) return null;
  // 4.0: los aspectos completos (skin4_*) sustituyen el sprite entero (ui/cosmetics/skins4.js)
  if (SKIN4[look]) return makeSkin4Texture(scene, baseKey, look);
  const key = `${baseKey}__cos_${look}`;
  if (scene.textures.exists(key)) return key;
  const fn = LOOKS[look];
  if (!fn) return null;
  try {
    const src = scene.textures.get(baseKey).getSourceImage();
    const w = src.width || 1;
    const h = src.height || 1;
    const out = mkCanvas(w, h);
    const ctx = out.getContext('2d');
    ctx.drawImage(src, 0, 0);
    const geo = birdGeometry(w, h, birdId);
    const R = rng(hashStr(baseKey + look));
    const L = layerer(ctx, src, w, h, geo);
    fn({ ctx, src, w, h, geo, R, L });
    // asegurar que nada se sale de la silueta original (salvo lo que el aspecto añada a propósito)
    scene.textures.addCanvas(key, out);
    return key;
  } catch (e) {
    console.warn('[skins] no se pudo crear el aspecto', look, baseKey, e);
    return null;
  }
}

/**
 * Ayuda para pintar capas recortadas a la silueta:
 * L(draw, {mode, alpha, eyes:true (protege ojos), blur})
 */
function layerer(ctx, src, w, h, geo) {
  return (draw, { mode = 'source-over', alpha = 1, eyes = true, eyeScale = 1.25 } = {}) => {
    const t = mkCanvas(w, h);
    const tc = t.getContext('2d');
    draw(tc);
    if (eyes) {
      tc.globalCompositeOperation = 'destination-out';
      for (const e of geo.eyes) {
        const rr = e.r * eyeScale;
        const g = tc.createRadialGradient(e.x, e.y, rr * 0.6, e.x, e.y, rr);
        g.addColorStop(0, 'rgba(0,0,0,1)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        tc.fillStyle = g;
        tc.fillRect(e.x - rr, e.y - rr, rr * 2, rr * 2);
      }
    }
    tc.globalCompositeOperation = 'destination-in';
    tc.drawImage(src, 0, 0);
    ctx.save();
    ctx.globalCompositeOperation = mode;
    ctx.globalAlpha = alpha;
    ctx.drawImage(t, 0, 0);
    ctx.restore();
  };
}

const lin = (c, x0, y0, x1, y1, stops) => {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => g.addColorStop(Array.isArray(s) ? s[0] : i / (stops.length - 1), Array.isArray(s) ? s[1] : s));
  return g;
};
const radial = (c, x, y, r, stops) => {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  stops.forEach((s, i) => g.addColorStop(Array.isArray(s) ? s[0] : i / (stops.length - 1), Array.isArray(s) ? s[1] : s));
  return g;
};
const fillAll = (fill) => (c) => {
  c.fillStyle = fill(c);
  c.fillRect(0, 0, c.canvas.width, c.canvas.height);
};

/** Borde interior luminoso (rim) recortado a la silueta: color en los bordes del cuerpo */
function rimGlow(L, src, w, h, color, width) {
  L((c) => {
    // silueta desplazada en 8 direcciones → zona de borde
    c.fillStyle = color;
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      c.drawImage(src, Math.cos(a) * width, Math.sin(a) * width);
    }
  }, { mode: 'source-over', alpha: 0.9, eyes: false });
}

function crackLines(c, R, geo, n, { len = 0.7, branches = 2, seg = 5 } = {}) {
  const { cx, cy, r } = geo;
  for (let i = 0; i < n; i++) {
    let x = cx + (R() - 0.5) * r * 1.8;
    let y = cy + (R() - 0.5) * r * 1.8;
    let a = R() * TAU;
    c.moveTo(x, y);
    for (let s = 0; s < seg; s++) {
      a += (R() - 0.5) * 1.2;
      const d = ((len * r) / seg) * (0.6 + R() * 0.8);
      x += Math.cos(a) * d;
      y += Math.sin(a) * d;
      c.lineTo(x, y);
      if (branches && R() < 0.35) {
        const ba = a + (R() < 0.5 ? -1 : 1) * (0.6 + R() * 0.6);
        c.lineTo(x + Math.cos(ba) * d * 0.8, y + Math.sin(ba) * d * 0.8);
        c.moveTo(x, y);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Looks
// ---------------------------------------------------------------------------
const LOOKS = {
  fire({ src, w, h, geo, R, L }) {
    const { cx, cy, r } = geo;
    // recolor cálido conservando el sombreado
    L(fillAll((c) => lin(c, 0, cy - r * 1.2, 0, cy + r, ['#ffe259', '#ff8a00', '#e52d27', '#9b0d0d'])), { mode: 'color' });
    L(fillAll((c) => lin(c, 0, cy - r, 0, cy + r, ['rgba(255,240,150,0.5)', 'rgba(255,120,0,0.15)', 'rgba(120,0,0,0.3)'])), { mode: 'overlay' });
    // lenguas de fuego subiendo por el cuerpo
    L((c) => {
      for (let i = 0; i < 9; i++) {
        const fx = cx - r * 1.1 + (i / 8) * r * 2.2 + (R() - 0.5) * r * 0.15;
        const fh = r * (0.7 + R() * 0.9);
        const fw = r * (0.3 + R() * 0.2);
        const by = cy + r * 1.05;
        c.beginPath();
        c.moveTo(fx - fw, by);
        c.bezierCurveTo(fx - fw, by - fh * 0.5, fx - fw * 0.2, by - fh * 0.6, fx + fw * 0.3, by - fh);
        c.bezierCurveTo(fx + fw * 0.1, by - fh * 0.55, fx + fw, by - fh * 0.45, fx + fw, by);
        c.closePath();
        c.fillStyle = lin(c, 0, by - fh, 0, by, ['rgba(255,255,180,0.95)', 'rgba(255,200,40,0.85)', 'rgba(255,90,0,0.4)']);
        c.fill();
      }
    }, { mode: 'source-over', alpha: 0.55 });
    rimGlow(L, src, w, h, 'rgba(255,220,90,0.95)', r * 0.06);
  },

  ice({ src, w, h, geo, R, L }) {
    const { cx, cy, r } = geo;
    L(fillAll((c) => lin(c, cx - r, cy - r, cx + r, cy + r, ['#e3f8ff', '#7fd3ff', '#2a8fd6'])), { mode: 'color' });
    L(fillAll(() => 'rgba(200,240,255,0.45)'), { mode: 'screen' });
    // grietas de escarcha
    L((c) => {
      c.beginPath();
      crackLines(c, R, geo, 7, { len: 0.8, seg: 5 });
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.strokeStyle = 'rgba(20,90,160,0.55)';
      c.lineWidth = r * 0.07;
      c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.95)';
      c.lineWidth = r * 0.03;
      c.stroke();
    });
    // brillos de hielo
    L((c) => {
      for (let i = 0; i < 6; i++) {
        const x = cx + (R() - 0.6) * r * 1.6;
        const y = cy + (R() - 0.7) * r * 1.4;
        c.fillStyle = 'rgba(255,255,255,0.75)';
        c.beginPath();
        c.ellipse(x, y, r * 0.16, r * 0.05, -0.7, 0, TAU);
        c.fill();
      }
    }, { alpha: 0.7 });
    rimGlow(L, src, w, h, 'rgba(255,255,255,1)', r * 0.07);
  },

  electric({ src, w, h, geo, R, L }) {
    const { cx, cy, r } = geo;
    L(fillAll((c) => lin(c, 0, cy - r, 0, cy + r, ['#fffde0', '#ffe100', '#ffa000'])), { mode: 'color' });
    L(fillAll(() => 'rgba(255,255,160,0.25)'), { mode: 'screen' });
    // rayos zigzag cian/blancos
    L((c) => {
      for (let i = 0; i < 4; i++) {
        let x = cx - r * 1.1 + R() * r * 0.5;
        let y = cy - r * 0.8 + (i / 3) * r * 1.5 + (R() - 0.5) * r * 0.3;
        const ang = (R() - 0.5) * 0.9;
        c.beginPath();
        c.moveTo(x, y);
        const n = 4 + Math.floor(R() * 3);
        for (let s = 0; s < n; s++) {
          const d = r * (0.25 + R() * 0.22);
          const side = (s % 2 ? -1 : 1) * r * (0.1 + R() * 0.2);
          x += Math.cos(ang) * d - Math.sin(ang) * side;
          y += Math.sin(ang) * d + Math.cos(ang) * side;
          c.lineTo(x, y);
        }
        c.lineJoin = 'miter';
        c.strokeStyle = 'rgba(0,229,255,0.55)';
        c.lineWidth = r * 0.14;
        c.stroke();
        c.strokeStyle = 'rgba(255,255,255,0.95)';
        c.lineWidth = r * 0.045;
        c.stroke();
      }
    }, { alpha: 0.85 });
    rimGlow(L, src, w, h, 'rgba(120,240,255,1)', r * 0.06);
  },

  robot({ src, w, h, geo, R, L }) {
    const { cx, cy, r } = geo;
    L(fillAll(() => '#808080'), { mode: 'saturation' });
    L(fillAll((c) => lin(c, cx - r, cy - r, cx + r * 0.6, cy + r, ['#f2f6f9', '#a8b6c2', '#5c6b78', '#cfd8e0', '#6f7f8c'])), { mode: 'color' });
    L(fillAll((c) => lin(c, cx - r, cy - r, cx + r, cy + r, ['rgba(255,255,255,0.6)', 'rgba(255,255,255,0)', 'rgba(255,255,255,0.4)', 'rgba(0,0,0,0.3)'])), { mode: 'overlay' });
    // placas de metal con remaches
    L((c) => {
      const plates = [
        [cx - r * 1.05, cy - r * 0.15, r * 0.75, r * 0.7],
        [cx - r * 0.25, cy + r * 0.35, r * 0.9, r * 0.6],
        [cx - r * 0.55, cy - r * 1.0, r * 0.6, r * 0.55],
      ];
      for (const [x, y, pw, ph] of plates) {
        c.beginPath();
        c.roundRect ? c.roundRect(x, y, pw, ph, r * 0.08) : c.rect(x, y, pw, ph);
        c.fillStyle = lin(c, x, y, x + pw, y + ph, ['rgba(255,255,255,0.35)', 'rgba(60,70,80,0.25)']);
        c.fill();
        c.lineWidth = r * 0.045;
        c.strokeStyle = 'rgba(30,40,50,0.85)';
        c.stroke();
        c.fillStyle = 'rgba(40,50,60,0.95)';
        for (const [px, py] of [[x + r * 0.08, y + r * 0.08], [x + pw - r * 0.08, y + r * 0.08], [x + r * 0.08, y + ph - r * 0.08], [x + pw - r * 0.08, y + ph - r * 0.08]]) {
          c.beginPath();
          c.arc(px, py, r * 0.04, 0, TAU);
          c.fill();
        }
      }
    });
    // circuitos luminosos cian
    L((c) => {
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.beginPath();
      for (let i = 0; i < 7; i++) {
        let x = cx + (R() - 0.5) * r * 1.8;
        let y = cy + (R() - 0.5) * r * 1.6;
        c.moveTo(x, y);
        for (let s = 0; s < 3; s++) {
          if (s % 2) y += (R() - 0.5) * r * 0.7;
          else x += (R() - 0.5) * r * 0.9;
          c.lineTo(x, y);
        }
        c.moveTo(x + r * 0.05, y);
        c.arc(x, y, r * 0.05, 0, TAU);
      }
      c.shadowColor = '#00e5ff';
      c.shadowBlur = r * 0.15;
      c.strokeStyle = 'rgba(0,229,255,1)';
      c.lineWidth = r * 0.04;
      c.stroke();
    });
    rimGlow(L, src, w, h, 'rgba(230,245,255,0.9)', r * 0.05);
  },

  ghost({ ctx, src, w, h, geo, R, L }) {
    const { cx, cy, r } = geo;
    L(fillAll((c) => lin(c, 0, cy - r, 0, cy + r, ['#f6f0ff', '#cbb8ff', '#8f7ad6'])), { mode: 'color' });
    L(fillAll(() => 'rgba(235,225,255,0.3)'), { mode: 'screen' });
    rimGlow(L, src, w, h, 'rgba(255,255,255,1)', r * 0.08);
    // contorno violeta suave para que se lea bien sobre cualquier fondo
    rimGlow(L, src, w, h, 'rgba(98,70,170,0.8)', r * 0.025);
    // translucidez: menos opaco en el centro del cuerpo y la cola
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    const g = ctx.createRadialGradient(cx - r * 0.3, cy + r * 0.2, r * 0.1, cx - r * 0.3, cy + r * 0.2, r * 1.2);
    g.addColorStop(0, 'rgba(0,0,0,0.2)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // parte de abajo ondulada (cola de fantasma)
    ctx.beginPath();
    const base = cy + r * 0.72;
    ctx.moveTo(0, h);
    ctx.lineTo(0, base);
    const waves = 5;
    for (let i = 0; i <= waves * 2; i++) {
      const x = (i / (waves * 2)) * w;
      ctx.quadraticCurveTo(x - w / (waves * 4), base + (i % 2 ? r * 0.28 : -r * 0.05), x, base + r * 0.12);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    const g2 = ctx.createLinearGradient(0, base, 0, cy + r * 1.1);
    g2.addColorStop(0, 'rgba(0,0,0,0.55)');
    g2.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = g2;
    ctx.fill();
    ctx.restore();
    void R;
  },

  lava({ src, w, h, geo, R, L }) {
    const { cx, cy, r } = geo;
    // roca volcánica oscura
    L(fillAll(() => 'rgba(30,18,12,0.55)'), { mode: 'multiply' });
    L(fillAll((c) => lin(c, 0, cy - r, 0, cy + r, ['#6d4c41', '#3e2723', '#1b0f0b'])), { mode: 'color' });
    // grietas de magma brillantes
    L((c) => {
      c.beginPath();
      crackLines(c, R, geo, 8, { len: 0.9, seg: 6 });
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.shadowColor = '#ff3d00';
      c.shadowBlur = r * 0.25;
      c.strokeStyle = 'rgba(255,61,0,0.9)';
      c.lineWidth = r * 0.12;
      c.stroke();
      c.shadowBlur = 0;
      c.strokeStyle = '#ffab00';
      c.lineWidth = r * 0.055;
      c.stroke();
      c.strokeStyle = '#fff59d';
      c.lineWidth = r * 0.02;
      c.stroke();
    });
    // calor desde abajo
    L(fillAll((c) => lin(c, 0, cy - r, 0, cy + r * 1.1, ['rgba(255,80,0,0)', 'rgba(255,80,0,0)', 'rgba(255,120,0,0.55)'])), { mode: 'screen' });
    rimGlow(L, src, w, h, 'rgba(255,120,30,0.9)', r * 0.06);
  },

  // INTEGRACIÓN 2.0: premio del Gólem de Piedra — roca gris con grietas, musgo y una runa brillante
  stone({ src, w, h, geo, R, L }) {
    const { cx, cy, r } = geo;
    L(fillAll(() => '#808080'), { mode: 'saturation' });
    L(fillAll((c) => lin(c, 0, cy - r, 0, cy + r, ['#e6e6e6', '#a3a3a3', '#6b6b6b', '#3d3d3d'])), { mode: 'color' });
    // textura granulada de piedra
    L((c) => {
      for (let i = 0; i < 90; i++) {
        const x = cx + (R() - 0.5) * r * 2.4;
        const y = cy + (R() - 0.5) * r * 2.4;
        c.fillStyle = R() < 0.5 ? 'rgba(40,40,40,0.25)' : 'rgba(255,255,255,0.25)';
        c.beginPath();
        c.arc(x, y, r * (0.02 + R() * 0.04), 0, TAU);
        c.fill();
      }
    }, { mode: 'overlay' });
    // grietas oscuras
    L((c) => {
      c.beginPath();
      crackLines(c, R, geo, 6, { len: 0.8, seg: 5 });
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.strokeStyle = 'rgba(25,25,25,0.85)';
      c.lineWidth = r * 0.06;
      c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.35)';
      c.lineWidth = r * 0.02;
      c.stroke();
    });
    // manchas de musgo abajo
    L((c) => {
      for (let i = 0; i < 7; i++) {
        const x = cx + (R() - 0.5) * r * 1.8;
        const y = cy + r * (0.35 + R() * 0.6);
        c.fillStyle = radial(c, x, y, r * (0.14 + R() * 0.12), ['rgba(124,179,66,0.95)', 'rgba(51,105,30,0)']);
        c.fillRect(0, 0, w, h);
      }
    });
    // runa ámbar en el pecho
    L((c) => {
      const x = cx + r * 0.05;
      const y = cy + r * 0.45;
      c.shadowColor = '#ffb300';
      c.shadowBlur = r * 0.25;
      c.strokeStyle = '#ffca28';
      c.lineWidth = r * 0.06;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(x - r * 0.15, y - r * 0.18);
      c.lineTo(x + r * 0.15, y + r * 0.18);
      c.moveTo(x + r * 0.15, y - r * 0.18);
      c.lineTo(x - r * 0.15, y + r * 0.18);
      c.stroke();
    });
    rimGlow(L, src, w, h, 'rgba(240,240,240,0.9)', r * 0.05);
  },

  galaxy({ src, w, h, geo, R, L }) {
    const { cx, cy, r } = geo;
    L(fillAll(() => 'rgba(10,5,40,0.6)'), { mode: 'multiply' });
    L(fillAll((c) => lin(c, cx - r, cy - r, cx + r, cy + r, ['#4527a0', '#1a0b5e', '#0d47a1'])), { mode: 'color' });
    // nebulosas
    L((c) => {
      const blobs = [['rgba(255,64,160,0.8)', -0.4, 0.3, 0.8], ['rgba(0,229,255,0.65)', 0.4, -0.5, 0.7], ['rgba(170,90,255,0.8)', -0.2, -0.6, 0.6], ['rgba(255,120,200,0.5)', 0.5, 0.5, 0.6]];
      for (const [col, dx, dy, s] of blobs) {
        c.fillStyle = radial(c, cx + dx * r, cy + dy * r, s * r, [col, 'rgba(0,0,0,0)']);
        c.fillRect(0, 0, w, h);
      }
    }, { mode: 'screen' });
    // estrellas
    L((c) => {
      for (let i = 0; i < 70; i++) {
        const x = R() * w;
        const y = R() * h;
        const s = R() < 0.1 ? r * 0.05 : r * (0.01 + R() * 0.02);
        c.fillStyle = `rgba(255,255,255,${0.5 + R() * 0.5})`;
        c.beginPath();
        c.arc(x, y, s, 0, TAU);
        c.fill();
      }
      c.fillStyle = '#ffffff';
      for (let i = 0; i < 5; i++) {
        const x = cx + (R() - 0.5) * r * 1.6;
        const y = cy + (R() - 0.5) * r * 1.6;
        const s = r * (0.08 + R() * 0.06);
        c.beginPath();
        for (let k = 0; k < 8; k++) {
          const rr = k % 2 ? s * 0.18 : s;
          const a = (k / 8) * TAU;
          c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
        }
        c.closePath();
        c.fill();
      }
    });
    rimGlow(L, src, w, h, 'rgba(180,140,255,0.95)', r * 0.06);
  },

  gold({ src, w, h, geo, R, L }) {
    const { cx, cy, r } = geo;
    L(fillAll(() => '#808080'), { mode: 'saturation' });
    L(fillAll((c) => lin(c, 0, cy - r, 0, cy + r, ['#fff3b0', '#ffc93c', '#d48a00', '#8a5200'])), { mode: 'color' });
    // brillo metálico: franjas diagonales de luz
    L((c) => {
      c.fillStyle = lin(c, cx - r * 1.2, cy - r * 1.2, cx + r * 1.2, cy + r * 1.2, [
        [0, 'rgba(255,255,255,0)'], [0.28, 'rgba(255,255,255,0.75)'], [0.34, 'rgba(255,255,255,0)'],
        [0.5, 'rgba(120,60,0,0.35)'], [0.62, 'rgba(255,255,255,0)'], [0.7, 'rgba(255,250,200,0.6)'], [0.76, 'rgba(255,255,255,0)'],
      ]);
      c.fillRect(0, 0, w, h);
    }, { mode: 'overlay' });
    L(fillAll(() => 'rgba(255,215,80,0.25)'), { mode: 'screen' });
    L((c) => {
      for (let i = 0; i < 4; i++) {
        c.fillStyle = 'rgba(255,255,240,0.95)';
        const x = cx + (R() - 0.6) * r * 1.4;
        const y = cy + (R() - 0.7) * r * 1.2;
        c.beginPath();
        c.ellipse(x, y, r * 0.12, r * 0.04, -0.6, 0, TAU);
        c.fill();
      }
    }, { alpha: 0.8 });
    rimGlow(L, src, w, h, 'rgba(255,250,200,1)', r * 0.06);
  },

  crystal({ ctx, src, w, h, geo, R, L }) {
    const { cx, cy, r } = geo;
    L(fillAll((c) => lin(c, cx - r, cy - r, cx + r, cy + r, ['#e0fbff', '#5ee7f5', '#7e8cff'])), { mode: 'color' });
    L(fillAll(() => 'rgba(210,250,255,0.4)'), { mode: 'screen' });
    // facetas: triángulos con luces y sombras distintas
    L((c) => {
      const pts = [];
      const n = 6;
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) pts.push([cx - r * 1.3 + (i / n) * r * 2.6 + (R() - 0.5) * r * 0.25, cy - r * 1.3 + (j / n) * r * 2.6 + (R() - 0.5) * r * 0.25]);
      const P = (i, j) => pts[j * (n + 1) + i];
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
          for (const tri of [[P(i, j), P(i + 1, j), P(i, j + 1)], [P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]]) {
            c.beginPath();
            c.moveTo(tri[0][0], tri[0][1]);
            c.lineTo(tri[1][0], tri[1][1]);
            c.lineTo(tri[2][0], tri[2][1]);
            c.closePath();
            const v = R();
            c.fillStyle = v < 0.5 ? `rgba(255,255,255,${0.15 + v * 0.6})` : `rgba(20,40,120,${(v - 0.5) * 0.5})`;
            c.fill();
            c.strokeStyle = 'rgba(255,255,255,0.55)';
            c.lineWidth = r * 0.015;
            c.stroke();
          }
        }
      }
    }, { mode: 'overlay' });
    L((c) => {
      c.strokeStyle = 'rgba(255,255,255,0.9)';
      c.lineWidth = r * 0.03;
      c.beginPath();
      for (let i = 0; i < 6; i++) {
        const x = cx + (R() - 0.5) * r * 1.6;
        const y = cy + (R() - 0.5) * r * 1.6;
        c.moveTo(x, y);
        c.lineTo(x + r * 0.35, y + r * (R() - 0.5) * 0.5);
      }
      c.stroke();
    }, { alpha: 0.7 });
    rimGlow(L, src, w, h, 'rgba(255,255,255,1)', r * 0.07);
    // un poco translúcido
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0,0,0,0.1)';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  },

  ninja({ ctx, src, w, h, geo, R, L }) {
    const { cx, cy, r, eyes, eyeCenter } = geo;
    L(fillAll(() => 'rgba(20,25,35,0.6)'), { mode: 'multiply' });
    L(fillAll((c) => lin(c, 0, cy - r, 0, cy + r, ['#5b6b78', '#2c3640', '#151b21'])), { mode: 'color' });
    // antifaz: banda oscura en la línea de los ojos con agujeros
    const bandH = Math.max(eyes[0].r, eyes[1].r) * 2.7;
    const ang = Math.atan2(eyes[1].y - eyes[0].y, eyes[1].x - eyes[0].x);
    L((c) => {
      c.save();
      c.translate(eyeCenter.x, eyeCenter.y);
      c.rotate(ang - 0.08);
      c.fillStyle = lin(c, 0, -bandH / 2, 0, bandH / 2, ['#30363d', '#0b0e12', '#1d2329']);
      c.fillRect(-w, -bandH / 2, w * 2, bandH);
      // cinta roja por encima
      c.fillStyle = lin(c, 0, -bandH / 2 - r * 0.2, 0, -bandH / 2, ['#ff5252', '#b71c1c']);
      c.fillRect(-w, -bandH / 2 - r * 0.17, w * 2, r * 0.17);
      c.restore();
    }, { eyes: false });
    // volver a pintar los ojos originales encima del antifaz
    ctx.save();
    ctx.beginPath();
    for (const e of eyes) {
      ctx.moveTo(e.x + e.r * 1.12, e.y);
      ctx.ellipse(e.x, e.y, e.r * 1.12, e.r * 1.2, 0, 0, TAU);
    }
    ctx.clip();
    ctx.drawImage(src, 0, 0);
    ctx.restore();
    // ceño decidido
    ctx.save();
    ctx.strokeStyle = '#0b0e12';
    ctx.lineCap = 'round';
    ctx.lineWidth = r * 0.09;
    for (const [i, e] of eyes.entries()) {
      const dir = i === 0 ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(e.x - dir * e.r * 1.1, e.y - e.r * 1.25);
      ctx.lineTo(e.x + dir * e.r * 0.7, e.y - e.r * 0.95);
      ctx.stroke();
    }
    ctx.restore();
    rimGlow(L, src, w, h, 'rgba(160,190,210,0.7)', r * 0.04);
    void R;
    void cx;
  },
};

export const SKIN_LOOKS = Object.keys(LOOKS);

/**
 * Auras vivas en partida (CosmeticRenderer crea un emisor Phaser que sigue al pájaro).
 * size = tamaño en radios del pájaro; rate = ms entre partículas (en espera se duplica).
 */
export const SKIN_AURAS = {
  fire: { tex: 'fx_flame', size: [0.55, 0.1], life: 650, rate: 70, speedY: [-90, -40], spread: 0.75, add: true, alpha: [0.95, 0] },
  ice: { tex: 'fx_snowflake', size: [0.32, 0.12], life: 1400, rate: 200, speedY: [10, 40], speedX: [-20, 20], spread: 1.05, rotate: true, alpha: [1, 0] },
  electric: { tex: 'fx_cos_bolt', size: [0.4, 0.15], life: 180, rate: 120, spread: 1.0, add: true, tints: [0xfff176, 0x80f7ff, 0xffffff], rotate: true, alpha: [1, 0] },
  robot: { tex: 'fx_cos_spark', size: [0.3, 0], life: 450, rate: 260, spread: 0.95, add: true, tints: [0x00e5ff, 0x80deea], alpha: [1, 0.2] },
  ghost: { tex: 'fx_cos_dot', size: [0.7, 0.2], life: 900, rate: 140, speedY: [-40, -15], speedX: [-30, -5], spread: 0.6, tints: [0xe1d5ff, 0xffffff], alpha: [0.5, 0] },
  lava: { tex: 'fx_cos_dot', size: [0.28, 0.05], life: 800, rate: 90, speedY: [-110, -50], spread: 0.85, add: true, tints: [0xff6d00, 0xffab00, 0xff3d00], alpha: [1, 0] },
  galaxy: { tex: 'fx_cos_spark', size: [0, 0.38], yoyo: true, life: 700, rate: 120, spread: 1.15, add: true, tints: [0xffffff, 0xb388ff, 0x80d8ff, 0xff80ab], alpha: [1, 0.2] },
  gold: { tex: 'fx_cos_spark', size: [0, 0.42], yoyo: true, life: 600, rate: 170, spread: 1.0, add: true, tints: [0xfff59d, 0xffffff, 0xffd54f], alpha: [1, 0.3] },
  crystal: { tex: 'fx_cos_shard', size: [0.3, 0.05], life: 650, rate: 150, spread: 1.0, add: true, tints: [0x80deea, 0xff80ab, 0xb388ff, 0xffffff], rotate: true, alpha: [0.9, 0] },
  stone: { tex: 'fx_cos_dot', size: [0.35, 0.08], life: 700, rate: 220, speedY: [20, 60], spread: 0.8, tints: [0x9e9e9e, 0x757575, 0x8bc34a], alpha: [0.8, 0] },
  ninja: { tex: 'fx_cos_dot', size: [0.6, 0.15], life: 700, rate: 180, speedX: [-50, -20], speedY: [-15, 5], spread: 0.6, tints: [0x37474f, 0x546e7a], alpha: [0.45, 0] },
};

export default { makeSkinTexture, SKIN_LOOKS, SKIN_AURAS, birdGeometry };

// Las celebraciones: abrir una zona, mejorar un edificio y dar energía. Cada una es una función del tiempo τ (segundos desde que empieza): se puede
// parar, repetir o saltar al final, y siempre acaba igual. Aquí no se cambia el estado: eso lo hace el motor cuando toca.
import { entre, suave, lerp, TAU } from './geometria.js';
import { resplandor } from './cielo.js';
import { lienzo } from './arte.js';
import { ESTRELLA, azarDe as S, PAPEL } from './vida.js';
export const elastico = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : 1 + 2 ** (-9 * p) * Math.sin((p * 7.2 - .75) * TAU / 3));
const tramo = (t, a, b) => entre((t - a) / (b - a), 0, 1), bulto = (t, a, b) => { const p = tramo(t, a, b); return Math.sin(p * Math.PI); };

/** Papelitos y estrellas que saltan desde (0,0) hacia arriba y caen. */
function confeti(x, t, k, n, semilla = 0) {
  if (t < 0 || t > 3.4) return; x.save(); const base = x.getTransform();
  for (let i = 0; i < n; i++) {
    const a = lerp(-1.05, 1.05, S(i + semilla, 51)), v = (210 + 230 * S(i + semilla, 52)) * k, u = t - S(i + semilla, 53) * .25; if (u < 0) continue;
    const f = 1 - Math.exp(-u * 1.9), px = Math.sin(a) * v * f * .95 + Math.sin(u * 3 + i) * 7 * k, py = -Math.cos(a) * v * f + 74 * k * u * u * .9,
      l = (6 + 4 * S(i, 54)) * k;
    x.setTransform(base); x.translate(px, py); x.rotate(i + u * (3 + 3 * S(i, 55))); x.globalAlpha = entre((3.2 - u) * 1.6, 0, 1);
    if (i % 5 === 0) { x.drawImage(ESTRELLA('#FFE39A'), -l * 1.7, -l * 1.7, l * 3.4, l * 3.4); continue; }
    x.scale(1, .3 + .7 * Math.abs(Math.cos(u * 6 + i))); x.fillStyle = PAPEL[i % 6]; x.fillRect(-l / 2, -l * .85, l, l * 1.7);
  }
  x.restore();
}
/** Rayos de luz que giran detrás del edificio, solo por el cielo. y0 = altura (px hacia arriba) desde la que salen. */
function rayos(x, t, r, alfa, color, y0) {
  if (alfa <= .01) return; x.save(); x.beginPath(); x.rect(-r, -r - y0, 2 * r, r + y0 * .72); x.clip(); x.translate(0, -y0);
  x.globalCompositeOperation = 'lighter'; x.rotate(t * .22); const g = x.createRadialGradient(0, 0, r * .08, 0, 0, r); g.addColorStop(0, color + 'D0');
  g.addColorStop(.55, color + '55'); g.addColorStop(1, color + '00'); x.fillStyle = g;
  for (const [f, o] of [[1, .22], [.62, .30]]) {
    x.globalAlpha = alfa * o;
    for (let i = 0; i < 14; i++) {
      const q = i * TAU / 14, b = (.15 + .06 * (i % 2)) * f; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(q - b) * r, Math.sin(q - b) * r);
      x.lineTo(Math.cos(q + b) * r, Math.sin(q + b) * r); x.fill();
    }
  }
  x.restore();
}
/** Columna de luz con los bordes suaves; se pinta una vez de cada color. */
const columnas = new Map();
function columna(color) {
  let c = columnas.get(color); if (c) return c; c = lienzo(96, 256); const x = c.getContext('2d'), h = x.createLinearGradient(0, 0, 96, 0);
  for (const [p, o] of [[0, 0], [.18, .18], [.36, .7], [.5, 1], [.64, .7], [.82, .18], [1, 0]]) h.addColorStop(p, `rgba(255,255,255,${o})`);
  x.fillStyle = h; x.fillRect(0, 0, 96, 256);
  x.globalCompositeOperation = 'source-in'; const v = x.createLinearGradient(0, 256, 0, 0); v.addColorStop(0, '#FFFCEB'); v.addColorStop(.22, '#FFF1B8');
  v.addColorStop(.6, color); v.addColorStop(1, color); x.fillStyle = v; x.fillRect(0, 0, 96, 256); x.globalCompositeOperation = 'destination-in';
  const w = x.createLinearGradient(0, 256, 0, 0); for (const [p, o] of [[0, .2], [.05, 1], [.45, .75], [1, 0]]) w.addColorStop(p, `rgba(0,0,0,${o})`);
  x.fillStyle = w; x.fillRect(0, 0, 96, 256); columnas.set(color, c); return c;
}
/** Aro que se abre en el suelo cuando aparece un sitio nuevo. */
export function onda(x, p, r) {
  if (p <= 0 || p >= 1) return; x.save(); x.globalAlpha = (1 - p) * .95; x.lineWidth = 4 * (1 - p) + 1.2; x.strokeStyle = '#FFF3B8'; x.beginPath();
  x.ellipse(0, 0, r * (.3 + p), r * (.3 + p) * .36, 0, 0, TAU); x.stroke();
  x.drawImage(ESTRELLA(), -r * .5 * (1 - p), -r * .5 * (1 - p) - r * p, r * (1 - p), r * (1 - p)); x.restore();
}

/** Fuegos artificiales: `n` cohetes que suben uno tras otro, revientan y caen en lluvia. Sin destellos de pantalla entera. */
function fuegos(x, t, k, n, semilla = 0, color = '#FFD36B') {
  if (t < 0) return; x.save(); x.globalCompositeOperation = 'lighter'; const COL = [color, '#FF8FB8', '#8FE3FF', '#FFE27A', '#B9FF9A', '#C9A6FF'];
  for (let j = 0; j < n; j++) {
    const s = j + semilla, u = t - j * .30 - S(s, 90) * .12; if (u < 0 || u > 2.4) continue; const X = (j % 2 ? 1 : -1) * lerp(20, 215, S(s, 91)) * k, Y = -lerp(175, 330, S(s, 92)) * k, c = COL[(j + semilla) % 6];
    x.globalCompositeOperation = 'lighter'; if (u < .55) { const p = u / .55, q = 1 - (1 - p) ** 2; for (let i = 0; i < 6; i++) { const e = Math.max(0, q - i * .05), l = (17 - i * 2.2) * k; x.globalAlpha = 1 - i / 6; x.drawImage(resplandor(i ? '#FFB347' : '#FFFFFF'), X * (.6 + .4 * e) - l / 2, Y * e - l / 2, l, l); } continue; }
    x.globalCompositeOperation = 'source-over'; const v = u - .55, r = lerp(78, 128, S(s, 93)) * k * (1 - Math.exp(-v * 3.6)), cae = 46 * k * v * v, o = entre((1.75 - v) * 1.1, 0, 1), m = 30;
    if (v < .35) { const l = 130 * k * (.5 + v); x.globalAlpha = (1 - v / .35) * .6; x.drawImage(resplandor(c), X - l, Y - l, 2 * l, 2 * l); }
    for (let i = 0; i < m; i++) { const a = i / m * TAU + s, f = i % 3 === 0 ? .56 : 1, tit = .6 + .4 * Math.sin(v * 16 + i * 2); for (let q = 0; q < 3; q++) { const e = f * (1 - q * .1), l = (17 - q * 4.4) * k * (1 - v * .28); if (l <= 0) continue; x.globalAlpha = o * tit * (1 - q * .32); x.drawImage(q > 1 ? resplandor(c) : ESTRELLA(i % 4 ? c : '#FFFFFF'), X + Math.cos(a) * r * e - l / 2, Y + Math.sin(a) * r * e + cae - l / 2, l, l); } }
  }
  x.restore();
}
/** La grieta por la que sale la luz antes de que brote la tierra. */
function grieta(x, t, k) {
  const p = suave(tramo(t, .55, 1.35)), o = p * (1 - tramo(t, 2.1, 2.7)); if (o <= .01) return; x.save(); x.globalCompositeOperation = 'lighter'; x.lineCap = x.lineJoin = 'round';
  for (const [w, a, c] of [[15, .22, '#FF9A3D'], [6, .6, '#FFD36B'], [2.2, 1, '#FFFBE4']]) { x.lineWidth = w * k; x.globalAlpha = o * a; x.strokeStyle = c; x.beginPath(); for (const d of [-1, 1]) { x.moveTo(0, 0); for (let i = 1; i <= 7; i++) { const X = d * i * 24 * k * p; x.lineTo(X, (i % 2 ? -7 : 6) * k * S(i, d + 97) + 5 * k); if (i === 3 || i === 5) { x.lineTo(X + d * 9 * k * p, 26 * k * p); x.moveTo(X, (i % 2 ? -7 : 6) * k * S(i, d + 97) + 5 * k); } } } x.stroke(); }
  x.restore();
}
/** La lona de la obra: a rayas, con el color de la tierra, colgada de un andamio de madera. baja: 0 puesta, 1 en el suelo. */
function obra(x, t, k, color) {
  const sube = suave(tramo(t, 0, .7)), quita = suave(tramo(t, 3.55, 4.2)), o = 1 - quita, W = 122 * k, A = 196 * k * sube; if (sube <= 0 || quita >= 1) return; x.save(); x.lineJoin = x.lineCap = 'round';
  x.globalAlpha = o; for (const [w, c] of [[9, '#5A3320'], [5.4, '#C98A4E']]) { x.lineWidth = w * k; x.strokeStyle = c; x.beginPath(); for (const X of [-W, -W * .34, W * .34, W]) { x.moveTo(X, 5 * k); x.lineTo(X, -A); } for (const f of [.34, .67, 1]) { x.moveTo(-W * 1.06, -A * f); x.lineTo(W * 1.06, -A * f); } x.moveTo(-W, 0); x.lineTo(-W * .34, -A * .34); x.moveTo(W, 0); x.lineTo(W * .34, -A * .34); x.stroke(); }
  const pone = suave(tramo(t, .75, 1.35)), cae = suave(tramo(t, 3.05, 3.7)) ** 1.6; if (pone > 0 && cae < 1) {
    const n = 9, alto = A * pone * (1 - cae * .82), arriba = -A * (1 - cae), v = (i) => Math.sin(t * 5 + i * 1.3) * (3 + 16 * cae) * k; x.globalAlpha = 1 - tramo(t, 3.55, 3.8); for (let i = 0; i < n; i++) { const a = -W * .97 + i * W * 1.94 / n, b = a + W * 1.94 / n; x.fillStyle = i % 2 ? '#FFF6E2' : LONA[color.charCodeAt(3) % 4]; x.beginPath(); x.moveTo(a, arriba); x.lineTo(b, arriba); x.lineTo(b + v(i + 1) * .5, arriba + alto + v(i + 1) * .4 + 4 * k); x.quadraticCurveTo((a + b) / 2, arriba + alto + 13 * k, a + v(i) * .5, arriba + alto + v(i) * .4 + 4 * k); x.fill(); }
    { const g = x.createLinearGradient(-W, 0, W, 0); for (let i = 0; i <= 12; i++) g.addColorStop(i / 12, i % 2 ? 'rgba(50,20,70,.20)' : 'rgba(255,255,255,.12)'); x.fillStyle = g; x.fillRect(-W * .97, arriba, W * 1.94, alto); const h = x.createLinearGradient(0, arriba, 0, arriba + alto); h.addColorStop(0, 'rgba(50,20,70,.28)'); h.addColorStop(.16, 'rgba(50,20,70,0)'); h.addColorStop(1, 'rgba(50,20,70,.18)'); x.fillStyle = h; x.fillRect(-W * .97, arriba, W * 1.94, alto); const l = 96 * k * pone; x.drawImage(ESTRELLA('#FFE27A'), -l / 2, arriba + alto / 2 - l / 2, l, l); }
    x.lineWidth = 2.6 * k; x.strokeStyle = '#4A2A3C'; x.beginPath(); x.moveTo(-W * .97, arriba); x.lineTo(W * .97, arriba); x.stroke();
  }
  if (t > 1.2 && t < 3) for (const [i, X, Y] of [[0, -.66, .5], [1, .62, .78], [2, .06, .3]]) {      // martillazos: polvo y estrellitas al compás
    const u = mod2(t * 2.6 + i / 3), g = u < .28 ? -1.1 + 4.6 * u : lerp(.2, -1.1, suave((u - .28) / .72)), l = 30 * k; x.save(); x.translate(X * W, -A * Y); x.globalAlpha = 1; x.save(); x.rotate(g); x.lineWidth = 6 * k; x.strokeStyle = '#8A5530'; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -l); x.stroke(); x.fillStyle = '#7C88A6'; x.strokeStyle = '#3B3554'; x.lineWidth = 2 * k; x.beginPath(); x.rect(-11 * k, -l - 9 * k, 22 * k, 12 * k); x.fill(); x.stroke(); x.restore();
    if (u > .26 && u < .7) for (let q = 0; q < 5; q++) { const p = (u - .26) / .44, a = -.3 - q * .6, r = 34 * k * p, m = 13 * k * (1 - p); x.globalAlpha = 1 - p; x.drawImage(ESTRELLA('#FFE39A'), 15 * k + Math.cos(a) * r - m / 2, -l * .6 + Math.sin(a) * r - m / 2, m, m); } x.restore();
  }
  x.restore();
}
const LONA = ['#F0607F', '#4D9BE8', '#F59B3A', '#8A6BE0'], mod2 = (n) => n - Math.floor(n);

/** Abrir una zona. El origen de x en `encima` es el suelo del centro de la zona, con el eje y hacia arriba en negativo; k, la escala; R, el radio. */
export const abrir = (color) => ({
  tipo: 'abrir', dura: 6.6, color,
  late: (t) => bulto(t, .05, .4) * .7 + bulto(t, .55, .95) + bulto(t, 1.1, 1.6) * 1.3,   // golpes de corazón desde abajo
  tiembla: (t) => (t < 2.2 ? (bulto(t, .05, .4) + 1.3 * bulto(t, .55, .95) + 2 * bulto(t, 1.1, 2.1)) * Math.sin(t * 74) : 0),
  onda: (t) => suave(tramo(t, 1.45, 3.05)),                                                                                 // 0-1: hasta dónde ha despertado el suelo
  edificio: (t) => {
    const p = tramo(t, 2.35, 3.5); return { sale: elastico(p), alto: p < 1 ? 1 + .22 * bulto(t, 2.35, 2.85) : 1, blanco: 1 - tramo(t, 2.5, 3.1) };
  },
  sitio: (t, j) => tramo(t, 3.3 + j * .2, 4.1 + j * .2), cosa: (t, j, n) => tramo(t, 3.1 + j * 1.7 / Math.max(1, n), 3.8 + j * 1.7 / Math.max(1, n)),
  detras(x, t, k) { rayos(x, t, 300 * k, bulto(t, 2.1, 6.4), color, 70 * k); },
  encima(x, t, k) {
    grieta(x, t, k); const sube = tramo(t, .5, 1.6); x.save(); x.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 22; i++) {
      const p = entre((t - .2 - S(i, 61) * 1.3) / .9, 0, 1); if (p <= 0 || p >= 1) continue;
      const a = (S(i, 62) - .5) * 250 * k * (1 - p * .85), l = (12 + 14 * S(i, 63)) * k; x.globalAlpha = Math.sin(p * Math.PI);
      x.drawImage(resplandor(i % 3 ? '#FFD36B' : color), a - l / 2, (1 - p) * 110 * k - p * 24 * k - l / 2, l, l);
    }   // energía que sube por la tierra
    const col = bulto(t, 1.15, 2.9);
    if (col > .01) {
      const w = (70 + 120 * col) * k, h = 460 * k * suave(tramo(t, 1.15, 1.7)); x.globalAlpha = col * .92;
      x.drawImage(columna(color), -w / 2, -h + 10 * k, w, h); x.globalAlpha = col * .8; const l = (80 + 50 * col) * k;
      x.drawImage(resplandor('#FFF0B0'), -l, -l * .34, 2 * l, l * .68);
    }
    if (sube > 0 && t < 1.7) { x.globalAlpha = sube * .8; const l = 90 * k * sube; x.drawImage(resplandor('#FFE79A'), -l, -l * .5, 2 * l, l); } x.restore();
    confeti(x, t - 2.55, k, 58);
    for (let i = 0; i < 14; i++) {
      const p = tramo(t, 2.35, 3.2), a = Math.PI + (i + .5) / 14 * Math.PI, l = (16 + 16 * S(i, 66)) * k * (.5 + p); if (p <= 0 || p >= 1) break;
      x.globalAlpha = .55 * (1 - p);
      x.drawImage(resplandor('#FFFFFF'), Math.cos(a) * (50 + 80 * p) * k - l, Math.sin(a) * 26 * p * k - l * .8, 2 * l, 1.6 * l);
    }
    x.globalAlpha = 1; fuegos(x, t - 3, k, 7, 3, color);                 // polvo al brotar, y fuegos artificiales
  },
});

/** Mejorar un edificio: andamio, lona, martillazos; cae la lona y ahí está, con sus fuegos artificiales. */
export const mejorar = (color, antes, ahora, nuevos) => ({
  tipo: 'mejorar', dura: 6.4, color, late: (t) => bulto(t, 0, .5) + bulto(t, 3.3, 4),
  tiembla: (t) => (t > 1.2 && t < 3 ? .5 * Math.max(0, Math.sin(t * 2.6 * TAU)) : 0), onda: () => 1, cambia: 1.6, antes, ahora,
  edificio: (t) => (t < 1.6 ? { etapa: antes, sale: 1, alto: 1, blanco: 0, baila: 0 } : { etapa: ahora, sale: t < 3.3 ? .92 : lerp(.92, 1, elastico(tramo(t, 3.3, 4.3))), alto: 1 + .14 * bulto(t, 3.3, 3.75), blanco: .8 * bulto(t, 3.05, 3.9) }),
  cosa: () => 1, sitio: (t, j) => (j < nuevos ? 1 : tramo(t, 3.7 + (j - nuevos) * .2, 4.5 + (j - nuevos) * .2)),
  detras(x, t, k) { rayos(x, t, 330 * k, entre(tramo(t, 3.1, 3.7) - tramo(t, 5.4, 6.3), 0, 1), color, 80 * k); },
  encima(x, t, k) {
    obra(x, t, k, color); const o = tramo(t, 3.35, 4.3);
    if (o > 0 && o < 1) { x.save(); x.globalAlpha = 1 - o; x.lineWidth = 7 * k * (1 - o) + 1; x.strokeStyle = '#FFF6C9'; x.beginPath(); x.ellipse(0, -6 * k, 230 * k * o, 62 * k * o, 0, 0, TAU); x.stroke(); x.restore(); }
    confeti(x, t - 3.4, k, 60, 40); fuegos(x, t - 3.6, k, 5, 11, color);
  },
});

/** Energía que llega al corazón: chispas desde arriba (o desde `de`) hasta (0,0). dura 2,2 s. */
export function chispas(x, t, k, de, n = 16) {
  x.save(); x.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) {
    const p = entre((t - i * .075 - c * .028) / 1.05, 0, 1); if (p <= 0 || p >= 1) continue;
    const q = suave(p), lado = (S(i, 81) - .5) * 170 * k * Math.sin(p * Math.PI), l = (21 - c * 4) * k * (1 - .35 * p);
    x.globalAlpha = (1 - c * .22) * Math.min(1, (1 - p) * 6);
    x.drawImage(c ? resplandor('#FFC24A') : ESTRELLA('#FFE39A'), de.x * (1 - q) + lado - l / 2, de.y * (1 - q) - l / 2, l, l);
  }
  x.restore();
}

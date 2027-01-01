// DUEÑO: C (el conjunto). Vida y profundidad del paisaje, por detrás y por delante de las tierras. Contrato: plan/SEGUNDO-NIVEL.md §7.
//   Las llama pincel.js (A) en cada fotograma, en px de pantalla. S: la escena del motor · m: medidas de ahora · vis: las tierras que asoman, [{ s, a }]
//   detras(x, S, m, vis): entre el cielo y las tierras. Cada cosa es un solo dibujo, así que vale con destination-over: justo ANTES de cielo(), para que las nubes queden detrás de los montes. `vis` puede ser null.
//   delante(x, S, m, vis): lo último de todo, en frente() (de cerca y de lejos) y al final de todo().
import { clavePieza, ficha, lienzo, mide, sprite } from './arte.js';
import * as geo from './geometria.js';
import { mez, resplandor, rgb, tiempo, vista } from './cielo.js';
import { zona } from './zonas.js';
import { latido } from './corazon.js';
import { azarDe as R, ESTRELLA, HOJA } from './vida.js';
const { entre, lerp, mod, suave, TAU } = geo;

const hechos = new Map(), una = (id, f, tope = 40) => { let c = hechos.get(id); if (c) return c; c = f(); if (hechos.size > tope) hechos.delete(hechos.keys().next().value); hechos.set(id, c); return c; };
/** Deja el lienzo en px de pantalla, venga como venga, y lo devuelve como estaba. */
function enPantalla(x, S, f) { x.save(); const D = x._dpx ?? x.canvas.width / S.W; x.setTransform(D, 0, 0, D, 0, 0); f(D); x.restore(); }
const radioNucleo = (m) => m.R + geo.alturaDe(468) * m.s;

// ───────── el planeta entero: lado de noche, luces que se encienden, vetas y nubes
/** Las vetas de la roca: del corazón a la hierba, como raíces de luz. */
const vetas = () => una('vetas', () => {
  const l = 260, c = lienzo(2 * l, 2 * l), x = c.getContext('2d'); x.translate(l, l); x.lineCap = 'round'; x.globalCompositeOperation = 'lighter';
  const rama = (a, r, g, s, n) => { const P = [[Math.sin(a) * r, -Math.cos(a) * r]]; let b = a; while (r < l * .97 && n-- > 0) { r += l * lerp(.07, .13, R(s, n)); b += (R(s, n + 40) - .5) * .24; P.push([Math.sin(b) * r, -Math.cos(b) * r]); if (g > 1.6 && R(s, n + 80) > .62) rama(b + (R(s, n) > .5 ? .13 : -.13), r, g * .6, s * 3 + n, n - 2); }
    for (const [w, o, col] of [[g * 5, .10, '#FF7A2E'], [g * 2.2, .30, '#FFA24A'], [g * .8, .9, '#FFE7B0']]) { x.lineWidth = w; x.globalAlpha = o; x.strokeStyle = col; x.beginPath(); P.forEach(([X, Y], i) => x[i ? 'lineTo' : 'moveTo'](X, Y)); x.stroke(); } };
  for (let i = 0; i < 13; i++) rama(i / 13 * TAU + R(i, 3) * .22, l * .30, 2.2 + R(i, 5) * 1.6, i + 1, 9);
  x.globalCompositeOperation = 'destination-in'; x.globalAlpha = 1; const g = x.createRadialGradient(0, 0, 0, 0, 0, l); for (const [p, o] of [[0, 0], [.30, 0], [.42, 1], [.72, .75], [.97, 0]]) g.addColorStop(p, `rgba(0,0,0,${o})`); x.fillStyle = g; x.fillRect(-l, -l, 2 * l, 2 * l); return c;
});
/** Sombra en el borde de la roca: la hierba parece más gruesa y el centro, más hondo. */
export const sombraDeRoca = () => una('hondo', () => { const l = 128, c = lienzo(2 * l, 2 * l), x = c.getContext('2d'), g = x.createRadialGradient(l, l, 0, l, l, l); for (const [p, o] of [[0, 0], [.42, .02], [.72, .20], [.93, .40], [1, 0]]) g.addColorStop(p, `rgba(24,8,40,${o})`); x.fillStyle = g; x.fillRect(0, 0, 2 * l, 2 * l); return c; });

let foco = null; const enfoque = { i: -1, a: 0 };
/** La tierra que se está señalando desde lejos: se enciende bajo ella un abanico de luz. null = ninguna. */
export const ponFoco = (i) => { foco = i; };

/** Lo que se mueve delante del planeta entero. En un equipo lento (S.ligero) se quedan solo las vetas. */
function lejosDelante(x, S, m, vis) {
  const o = 1 - suave(m.v * 2.4); if (o <= .01) return; const t = S.quieto ? 0 : S.t, fuera = m.R + 600 * m.b, gira = -S.giro * m.alfa, late = S.quieto ? 0 : latido(S.t, S.nivel);
  const en = (r, a) => { x.translate(m.cx + Math.sin(a) * r, m.cy - Math.cos(a) * r); x.rotate(a); };
  if (!S.esLuna) {
    const r = radioNucleo(m); 
    x.save(); x.translate(m.cx, m.cy); x.rotate(gira); x.globalCompositeOperation = 'lighter'; x.globalAlpha = o * entre(.26 + .44 * S.nivel + late * 7, 0, 1); x.drawImage(vetas(), -r, -r, 2 * r, 2 * r); x.restore();
    if (!S.quieto && !S.ligero) { x.globalCompositeOperation = 'lighter'; for (let i = 0; i < 10; i++) { const p = mod(R(i, 91) + t * (.10 + .08 * R(i, 92)), 1), a = R(i, 93) * TAU + gira + Math.sin(p * 5 + i) * .07, q = lerp(r * .42, m.R, p), l = (7 + 6 * R(i, 94)) * m.q; x.globalAlpha = o * Math.sin(p * Math.PI) * .9; x.drawImage(resplandor('#FFD98A'), m.cx + Math.sin(a) * q - l / 2, m.cy - Math.cos(a) * q - l / 2, l, l); } x.globalCompositeOperation = 'source-over'; }
  }
  if (foco !== null && S.secs[foco] && !S.quieto) { const q = vis.find((z) => z.s.i === foco && Math.abs(z.a) <= Math.PI); if (q) { enfoque.a += ((enfoque.i === foco ? 1 : 0) - enfoque.a) * .16; enfoque.i = foco; const A = m.alfa * .5; x.save(); x.globalCompositeOperation = 'lighter'; x.translate(m.cx, m.cy); x.rotate(q.a); const g = x.createRadialGradient(0, 0, m.R * .9, 0, 0, fuera * 1.08); g.addColorStop(0, 'rgba(255,240,170,.40)'); g.addColorStop(1, 'rgba(255,220,130,0)'); x.globalAlpha = enfoque.a * o; x.fillStyle = g; x.beginPath(); x.arc(0, 0, fuera * 1.08, -Math.PI / 2 - A, -Math.PI / 2 + A); x.arc(0, 0, m.R * .9, -Math.PI / 2 + A, -Math.PI / 2 - A, true); x.fill(); x.restore(); } } else enfoque.a = 0;
  // nubes que dan la vuelta más despacio que el suelo, a dos alturas, con su sombra debajo
  const cuantas = S.ligero ? 0 : S.M < 5 ? 3 : { sol: 4, nubes: 8, lluvia: 7, niebla: 6, viento: 6 }[tiempo.que] ?? 5;
  const mia = S.permisos ? vis.find((q) => S.permisos(q.s.i) === 'mia') : null;   // sobre la tierra propia no se pone ninguna
  for (let i = 0; i < cuantas; i++) {
    const f = ficha('nube-' + (i % 3 + 1), 1).img; if (!f) continue; const alta = i % 2, a = mod(i / cuantas * TAU + R(i, 71) * .5 + gira * (alta ? .55 : .75) + t * (alta ? .012 : .006), TAU), w = lerp(46, 78, R(i, 72)) * m.q * (alta ? 1 : .8) * Math.min(1, m.R / (70 * m.q)), h = w * f.height / f.width, r = m.R + (alta ? 430 : 330) * m.b + R(i, 73) * 60 * m.b;
    const ve = mia ? suave((Math.abs(mod(a - mia.a + Math.PI, TAU) - Math.PI) / m.alfa - .75) / .7) : 1; if (ve <= .01) continue;
    x.save(); en(m.R + 14 * m.q, a); x.globalAlpha = o * ve * .20; x.drawImage(resplandor('#0C0A3A'), -w * .55, -w * .12, w * 1.1, w * .24); x.restore();
    x.save(); en(r, a); x.globalAlpha = o * ve * (alta ? .94 : .82); x.drawImage(f, -w / 2, -h / 2, w, h); x.restore();
  }
  x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
}
/** Órbitas de luz alrededor del planeta y estrellas que titilan. */
function lejosDetras(x, S, m) {
  const o = 1 - suave(m.v * 2.4); if (o <= .01 || S.ligero) return; const t = S.quieto ? 0 : S.t;
  for (let i = 0; i < 18; i++) { const u = entre(Math.sin(t * (.7 + R(i, 3)) + i * 2.4) * 1.3, S.quieto ? .5 : 0, 1), l = lerp(7, 17, R(i, 4)) * u; x.globalAlpha = o * u; x.drawImage(ESTRELLA(i % 3 ? '#EAF2FF' : '#FFE9BE'), S.W * R(i, 5) - l / 2, S.H * R(i, 6) - l / 2, l, l); }
  if (S.esLuna || S.M < 6) { x.globalAlpha = 1; return; }
  const A = Math.min(S.W * .47, m.R * 2.15), B = A * .30; x.save(); x.translate(m.cx, m.cy); x.rotate(-.32); x.lineWidth = 1.3; x.strokeStyle = '#BFD2FF'; x.globalAlpha = o * .22; x.setLineDash([2, 9]); x.beginPath(); x.ellipse(0, 0, A, B, 0, 0, TAU); x.stroke(); x.setLineDash([]);
  for (let k = 0; k < 2; k++) for (let j = 0; j < 14; j++) { const a = t * .16 + k * Math.PI - j * .035, l = 11 * (1 - j / 15) * m.q; x.globalAlpha = o * (1 - j / 14) * .85; x.drawImage(resplandor(k ? '#8FE8FF' : '#FFDE9A'), Math.cos(a) * A - l / 2, Math.sin(a) * B - l / 2, l, l); } x.restore(); x.globalAlpha = 1;
}

// ───────── de cerca: el horizonte de cada tierra, en su color, más despacio que el suelo
const ARBOL = (x, a, b, h) => { x.moveTo(a - h * .06, b); x.lineTo(a - h * .05, b - h * .5); x.lineTo(a + h * .05, b - h * .5); x.lineTo(a + h * .06, b); for (const [u, v, r] of [[0, .72, .27], [-.2, .58, .2], [.2, .58, .2]]) { x.moveTo(a + u * h + r * h, b - v * h); x.arc(a + u * h, b - v * h, r * h, 0, TAU); } },
  PINO = (x, a, b, h) => { for (const [u, w] of [[0, .24], [.28, .19], [.56, .13]]) { x.moveTo(a - w * h, b - u * h); x.lineTo(a, b - (u + .46) * h); x.lineTo(a + w * h, b - u * h); } },
  PALMA = (x, a, b, h) => { x.moveTo(a - h * .035, b); x.quadraticCurveTo(a + h * .02, b - h * .5, a + h * .08, b - h * .8); x.lineTo(a + h * .13, b - h * .8); x.quadraticCurveTo(a + h * .08, b - h * .4, a + h * .05, b); for (let i = 0; i < 7; i++) { const g = Math.PI * (1.02 + i * .16), X = a + h * .1 + Math.cos(g) * h * .42, Y = b - h * .82 + Math.sin(g) * h * .28 + h * .12; x.moveTo(a + h * .1, b - h * .84); x.quadraticCurveTo((a + h * .1 + X) / 2, Y - h * .22, X, Y); x.quadraticCurveTo((a + h * .1 + X) / 2, Y - h * .08, a + h * .1, b - h * .76); } },
  TORRE = (x, a, b, h, w = .2) => { x.rect(a - h * w / 2, b - h * .74, h * w, h * .74); x.moveTo(a - h * w * .75, b - h * .73); x.lineTo(a, b - h); x.lineTo(a + h * w * .75, b - h * .73); },
  LOMA = (x, a, b, w, h) => { x.moveTo(a - w, b); x.bezierCurveTo(a - w * .45, b - h * 1.02, a + w * .4, b - h * 1.05, a + w, b); }, PICO = (x, a, b, w, h) => { x.moveTo(a - w, b); x.lineTo(a - w * .34, b - h * .7); x.lineTo(a - w * .22, b - h * .64); x.lineTo(a, b - h); x.lineTo(a + w * .3, b - h * .6); x.lineTo(a + w * .42, b - h * .66); x.lineTo(a + w, b); };
/** Qué hay al fondo de cada tierra: [detrás, delante], y cada uno recibe el trazo, el azar, el ancho y la línea del suelo. */
const FONDO = {
  pradera: [(x, r, W, b) => { for (let i = 0; i < 7; i++) LOMA(x, W * i / 6, b, 130, 46 + 34 * r()); }, (x, r, W, b) => { for (let i = 0; i < 6; i++) LOMA(x, W * (i + .5) / 6, b, 120, 22 + 20 * r()); for (let i = 0; i < 9; i++) ARBOL(x, W * r(), b - 14, 22 + 14 * r()); }],
  bosque: [(x, r, W, b) => { for (let i = 0; i < 26; i++) PINO(x, W * (i + r()) / 26, b, 62 + 40 * r()); }, (x, r, W, b) => { for (let i = 0; i < 20; i++) (r() > .4 ? ARBOL : PINO)(x, W * (i + r()) / 20, b, 42 + 26 * r()); }],
  playa: [(x, r, W, b) => { x.rect(0, b - 22, W, 22); for (const [a, w, h] of [[.18, 74, 40], [.72, 96, 54], [.9, 50, 28]]) LOMA(x, W * a, b - 20, w, h); PALMA(x, W * .69, b - 50, 44); }, (x, r, W, b) => { LOMA(x, W * .05, b, 80, 26); LOMA(x, W * .97, b, 90, 30); PALMA(x, W * .07, b - 14, 74); PALMA(x, W * .94, b - 16, 86); PALMA(x, W * .12, b - 8, 56); x.moveTo(W * .42, b - 12); x.lineTo(W * .42, b - 48); x.lineTo(W * .455, b - 16); x.lineTo(W * .45, b - 8); x.lineTo(W * .39, b - 8); x.lineTo(W * .385, b - 14); }],
  nieve: [(x, r, W, b) => { for (let i = 0; i < 6; i++) PICO(x, W * (i + .3 * r()) / 5, b, 110 + 40 * r(), 84 + 42 * r()); }, (x, r, W, b) => { for (let i = 0; i < 7; i++) PICO(x, W * (i + .5 * r()) / 6, b, 70, 34 + 26 * r()); for (let i = 0; i < 14; i++) PINO(x, W * r(), b, 24 + 16 * r()); }],
  otono: [(x, r, W, b) => { for (let i = 0; i < 6; i++) LOMA(x, W * i / 5, b, 150, 58 + 34 * r()); TORRE(x, W * .3, b - 40, 60); }, (x, r, W, b) => { for (let i = 0; i < 17; i++) ARBOL(x, W * (i + r()) / 17, b, 34 + 26 * r()); }],
  jardin: [(x, r, W, b) => { for (const [a, h] of [[.12, 84], [.17, 110], [.22, 78], [.78, 92], [.84, 122], [.89, 80]]) TORRE(x, W * a, b, h, .17); x.rect(W * .12, b - 46, W * .1, 46); x.rect(W * .78, b - 52, W * .11, 52); for (let i = 0; i < 5; i++) LOMA(x, W * i / 4, b, 120, 34); }, (x, r, W, b) => { for (let i = 0; i < 24; i++) { const a = W * (i + .5) / 24, q = 11 + 5 * r(); x.moveTo(a + q, b - 18); x.arc(a, b - 18, q, 0, TAU); x.rect(a - 14, b - 18, 28, 18); } }],
  desierto: [(x, r, W, b) => { for (const [a, w, h] of [[.1, 60, 66], [.3, 36, 92], [.62, 80, 58], [.86, 48, 100]]) { const X = W * a; x.moveTo(X - w, b); x.lineTo(X - w * .72, b - h); x.lineTo(X + w * .68, b - h); x.lineTo(X + w, b); } }, (x, r, W, b) => { for (let i = 0; i < 5; i++) { const a = W * (i + .4) / 5; x.moveTo(a - 120, b); x.quadraticCurveTo(a - 10, b - 14, a + 24, b - 40 - 12 * r()); x.quadraticCurveTo(a + 40, b - 14, a + 130, b); } }],
  feria: [(x, r, W, b) => { for (const [a, q] of [[.16, 44], [.86, 34]]) { const X = W * a, Y = b - q - 14; x.moveTo(X + q, Y); x.arc(X, Y, q, 0, TAU); x.moveTo(X + q - 5, Y); x.arc(X, Y, q - 5, 0, TAU, true); for (let i = 0; i < 8; i++) { const g = i * TAU / 8, c = Math.cos(g), s = Math.sin(g); x.moveTo(X - s * 1.6, Y + c * 1.6); x.lineTo(X + c * q - s * 1.6, Y + s * q + c * 1.6); x.lineTo(X + c * q + s * 1.6, Y + s * q - c * 1.6); x.lineTo(X + s * 1.6, Y - c * 1.6); x.moveTo(X + c * q + 7, Y + s * q + 4); x.arc(X + c * q, Y + s * q + 4, 7, 0, TAU); } x.moveTo(X - 3, Y); x.lineTo(X - q * .6, b); x.lineTo(X - q * .6 + 6, b); x.lineTo(X, Y + 8); x.lineTo(X + q * .6 - 6, b); x.lineTo(X + q * .6, b); x.lineTo(X + 3, Y); } for (let i = 0; i < 5; i++) LOMA(x, W * i / 4, b, 110, 28); }, (x, r, W, b) => { for (let i = 0; i < 9; i++) { const a = W * (i + .4 * r()) / 8, w = 32 + 16 * r(), h = 34 + 24 * r(); x.moveTo(a - w, b); x.lineTo(a - w, b - h * .45); x.quadraticCurveTo(a - w * .3, b - h * .6, a, b - h); x.quadraticCurveTo(a + w * .3, b - h * .6, a + w, b - h * .45); x.lineTo(a + w, b); } }],
  volcan: [(x, r, W, b) => { for (const [a, w, h] of [[.16, 120, 108], [.8, 150, 126]]) { const X = W * a; x.moveTo(X - w, b); x.quadraticCurveTo(X - w * .28, b - h * .32, X - w * .16, b - h); x.lineTo(X - w * .05, b - h * .93); x.lineTo(X + w * .07, b - h * .98); x.lineTo(X + w * .17, b - h * .96); x.quadraticCurveTo(X + w * .3, b - h * .3, X + w, b); } }, (x, r, W, b) => { for (let i = 0; i < 11; i++) PICO(x, W * (i + r()) / 10, b, 34 + 20 * r(), 26 + 30 * r()); }],
  cristal: [(x, r, W, b) => { for (let i = 0; i < 16; i++) { const a = W * (i + r()) / 16, h = 50 + 74 * r(), w = 9 + 9 * r(), d = (r() - .5) * 26; x.moveTo(a - w, b); x.lineTo(a - w + d, b - h * .82); x.lineTo(a + d, b - h); x.lineTo(a + w + d, b - h * .8); x.lineTo(a + w, b); } }, (x, r, W, b) => { for (let i = 0; i < 20; i++) { const a = W * (i + r()) / 20, h = 24 + 30 * r(), w = 7 + 6 * r(), d = (r() - .5) * 18; x.moveTo(a - w, b); x.lineTo(a - w + d, b - h * .8); x.lineTo(a + d, b - h); x.lineTo(a + w + d, b - h * .8); x.lineTo(a + w, b); } }],
  jungla: [(x, r, W, b) => { for (const [a, w, h] of [[.2, 88, 80], [.82, 104, 98]]) for (let i = 0; i < 5; i++) x.rect(W * a - w * (1 - i * .19), b - h * (i + 1) / 5, 2 * w * (1 - i * .19), h / 5 + 1); for (let i = 0; i < 6; i++) LOMA(x, W * i / 5, b, 110, 40); }, (x, r, W, b) => { for (let i = 0; i < 12; i++) (r() > .35 ? PALMA : ARBOL)(x, W * (i + r()) / 12, b, 52 + 34 * r()); }],
  nubes: [(x, r, W, b) => { for (let i = 0; i < 15; i++) { const q = 22 + 30 * r(), a = W * (i + r()) / 15; x.moveTo(a + q, b - 26); x.arc(a, b - 26, q, 0, TAU); } TORRE(x, W * .2, b - 40, 74, .2); TORRE(x, W * .25, b - 40, 54, .22); TORRE(x, W * .83, b - 40, 84, .2); }, (x, r, W, b) => { for (let i = 0; i < 20; i++) { const q = 14 + 18 * r(), a = W * (i + r()) / 20; x.moveTo(a + q, b - 10); x.arc(a, b - 10, q, 0, TAU); } }],
  mar: [(x, r, W, b) => { for (const [a, w, h] of [[.14, 70, 84], [.5, 50, 40], [.86, 90, 104]]) { const X = W * a; x.moveTo(X - w, b); x.quadraticCurveTo(X - w * .8, b - h, X, b - h); x.quadraticCurveTo(X + w * .8, b - h, X + w, b); x.lineTo(X + w * .5, b); x.quadraticCurveTo(X + w * .4, b - h * .6, X, b - h * .62); x.quadraticCurveTo(X - w * .4, b - h * .6, X - w * .5, b); } }, (x, r, W, b) => { for (let i = 0; i < 30; i++) { const a = W * (i + r()) / 30, h = 26 + 48 * r(), d = 7 * (r() - .5); x.moveTo(a - 3, b); x.bezierCurveTo(a - 12, b - h * .4, a + 12 + d, b - h * .7, a + d, b - h); x.bezierCurveTo(a + 18 + d, b - h * .6, a - 4, b - h * .3, a + 5, b); } }],
  dulces: [(x, r, W, b) => { for (let i = 0; i < 6; i++) LOMA(x, W * i / 5, b, 116, 54 + 30 * r()); for (const a of [.1, .34, .9]) { const X = W * a; x.rect(X - 2, b - 96, 4, 60); x.moveTo(X + 18, b - 104); x.arc(X, b - 104, 18, 0, TAU); } }, (x, r, W, b) => { for (let i = 0; i < 12; i++) { const a = W * (i + r()) / 12, q = 14 + 14 * r(); x.moveTo(a - q, b); x.bezierCurveTo(a - q, b - q * 2, a + q, b - q * 2, a + q, b); if (r() > .5) { x.rect(a + q - 1.5, b - 44, 3, 40); x.moveTo(a + q + 9, b - 48); x.arc(a + q, b - 48, 9, 0, TAU); } } }],
  futuro: [(x, r, W, b) => { for (let i = 0; i < 24; i++) { const a = W * (i + r() * .6) / 24, h = 44 + 76 * r() * (.5 + .5 * Math.abs(i / 12 - 1)), w = 9 + 9 * r(); if (r() > .5) x.rect(a - w, b - h, 2 * w, h); else { x.moveTo(a - w, b); x.lineTo(a - w, b - h + w); x.quadraticCurveTo(a, b - h - w, a + w, b - h + w); x.lineTo(a + w, b); } x.rect(a - .8, b - h - 14, 1.6, 16); } }, (x, r, W, b) => { for (let i = 0; i < 16; i++) { const a = W * (i + r()) / 16, h = 18 + 30 * r(), w = 12 + 12 * r(); x.moveTo(a - w, b); x.lineTo(a - w, b - h * .5); x.arc(a, b - h * .5, w, Math.PI, 0); x.lineTo(a + w, b); } }],
  luna: [(x, r, W, b) => { for (let i = 0; i < 6; i++) LOMA(x, W * i / 5, b, 140, 40 + 26 * r()); }, (x, r, W, b) => { for (let i = 0; i < 6; i++) { const a = W * (i + .5) / 6, w = 46 + 20 * r(); x.moveTo(a - w, b); x.lineTo(a - w * .6, b - 20); x.quadraticCurveTo(a, b - 13, a + w * .6, b - 20); x.lineTo(a + w, b); } }],
};
const AN = 760, AL = 150, BASE = 142;
/** El fondo de una tierra a una hora: dos planos, bañados por el color del horizonte. */
const horizonte = (id, luz) => { const f = FONDO[id] ? id : 'luna', h = Math.round(luz.hora * 3) / 3; return una(`fondo|${f}|${h}`, () => {
  const c = lienzo(AN, AL), x = c.getContext('2d'), col = zona(id).col.fondo, q = luz.cielo, n = luz.lleno ?? 0;
  FONDO[f].forEach((dibuja, k) => {
    let s = 7 + k * 31 + f.length * 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, claro = mez(mez(col, q[3], k ? .30 : .56), q[2], .18 + n * .55), g = x.createLinearGradient(0, BASE - (k ? 90 : 130), 0, BASE); g.addColorStop(0, rgb(mez(claro, '#FFFFFF', .10 * (1 - n)))); g.addColorStop(1, rgb(mez(claro, q[3], k ? .25 : .5)));
    for (const d of [0]) { x.save(); x.translate(d, 0); x.globalAlpha = k ? 1 : .92; x.fillStyle = g; x.beginPath(); dibuja(x, r, AN, BASE); x.fill('nonzero'); x.fillRect(0, BASE - 5, AN, AL); x.restore(); }
  });
  x.globalCompositeOperation = 'destination-in'; const m = x.createLinearGradient(0, 0, AN, 0); for (const [p, o] of [[0, 0], [.09, 1], [.91, 1], [1, 0]]) m.addColorStop(p, `rgba(0,0,0,${o})`); x.fillStyle = m; x.fillRect(0, 0, AN, AL); return c;
}, 40); };
function cercaDetras(x, S, m, vis) {
  const o = suave((m.v - .55) / .4); if (o <= .01) return; const t = S.quieto ? 0 : S.t;
  if (S.esLuna) return;
  if (tiempo.que === 'lluvia' && S.luz.estrellas < .6) { const a = escampa(S) * o; if (a > .01) { const c = arcoiris(), w = Math.min(S.W * .95, 900); x.globalAlpha = a * .8; x.drawImage(c, S.W * .46 - w / 2, m.suelo - w * .46, w, w / 2); } }
  if (tiempo.que === 'nubes' || tiempo.que === 'lluvia') { const gris = tiempo.que === 'lluvia' ? 1 - escampa(S) : .6; for (let i = 0; i < 5; i++) { const f = ficha('nube-' + (i % 2 + 1), 1).img; if (!f) continue; const w = lerp(230, 360, R(i, 61)) * m.k, X = mod(R(i, 62) * (S.W + w) + t * 5 * m.k - S.giro * m.arco * .16, S.W + w) - w; x.globalAlpha = o * lerp(.35, .8, gris) * tiempo.fuerza; x.drawImage(f, X, m.suelo * (.02 + .16 * R(i, 63)), w, w * f.height / f.width); } }
  // de más lejos a más cerca de la mirada: la de delante, la última… o la primera si se pinta por detrás: solo se cruzan mientras se gira
  for (const q of vis) {
    const cerca = 1 - Math.abs(q.a) / m.alfa, a = suave(cerca / .62); if (a <= .01) continue; const c = horizonte(q.s.abierta ? q.s.id : 'luna', S.luz), w = Math.max(S.W * 1.22, 900 * m.k), e = w / AN, giro = q.a * .42, Rg = m.R + (BASE - AL) * 0, n = 22, dx = AN / n; x.globalAlpha = o * a;
    x.save(); x.translate(m.cx, m.cy); for (let i = 0; i < n; i++) { const an = giro + ((i + .5) / n - .5) * w / m.R; x.save(); x.rotate(an); x.drawImage(c, i * dx, 0, dx, AL, -w / n / 2 - .6, -Rg - (BASE - 4) * e - 34 * m.k, w / n + 1.6, AL * e); x.restore(); } x.restore();
  } x.globalAlpha = 1;
}
/** La lluvia dura un rato; luego escampa (0-1) y sale el arcoíris. */
const escampa = (S) => { const p = mod((S.quieto ? 80 : S.t) + 30, 130); return suave((p - 62) / 12) * (1 - suave((p - 122) / 8)); };
const arcoiris = () => una('arcoiris', () => { const c = lienzo(600, 300), x = c.getContext('2d'); ['#FF6B6B', '#FFA24A', '#FFE066', '#7BE07B', '#5CC8FF', '#8C7BFF', '#D08CFF'].forEach((k, i) => { x.strokeStyle = k; x.lineWidth = 9; x.globalAlpha = .62; x.beginPath(); x.arc(300, 300, 288 - i * 8, Math.PI, TAU); x.stroke(); }); x.globalCompositeOperation = 'destination-in'; x.globalAlpha = 1; const g = x.createLinearGradient(0, 0, 0, 300); g.addColorStop(0, '#000'); g.addColorStop(.6, 'rgba(0,0,0,.6)'); g.addColorStop(1, 'transparent'); x.fillStyle = g; x.fillRect(0, 0, 600, 300); return c; });

// ───────── en primer término: hierbas y ramas desenfocadas que pasan deprisa, el tiempo y las visitas
const VERDE = { nieve: ['#DCEBFF', '#9DB8E6'], desierto: ['#C98A4A', '#8A5530'], volcan: ['#6E4650', '#2E1C28'], cristal: ['#9A7BE0', '#4B2F86'], nubes: ['#FFFFFF', '#C9D4FA'], mar: ['#2FA79B', '#14606A'], dulces: ['#FF9CC2', '#C04E86'], futuro: ['#5FB7C4', '#235A72'], otono: ['#E08A2E', '#8A4420'], playa: ['#7DBB57', '#2F7A52'], luna: ['#B9B6D6', '#6C698E'] },
  FLOR = { pradera: ['tulipanes', 'girasol'], bosque: ['setas-luz', 'abeto'], nieve: ['abeto', 'abeto'], otono: ['calabaza', 'calabaza'], jardin: ['lavanda', 'pensamientos'], feria: ['pensamientos', 'globo-atado'], jungla: ['lavanda', 'lavanda'], playa: ['girasol', 'sombrilla'] };
/** Se dibuja muy pequeña y se estira: así sale desenfocada, como en una foto. Con las plantas de verdad de cada tierra cuando las hay. */
function mata(id, luz) {
  const f = (FLOR[id] ?? []).map((n) => ficha('d/' + n, 2).img), n = Math.round(luz.fuerza * 12) / 12; return una(`mata|${id}|${n}|${rgb(luz.noche)}|${f.map((q) => (q ? 1 : 0)).join('')}`, () => {
    const c = lienzo(124, 92), x = c.getContext('2d'), [a, b] = VERDE[id] ?? ['#6DB84A', '#1F5E3A'], g = x.createLinearGradient(0, 24, 0, 92), redonda = ['nieve', 'nubes', 'dulces', 'luna', 'desierto', 'volcan'].includes(id); x.imageSmoothingQuality = 'high'; g.addColorStop(0, a); g.addColorStop(1, b);
    if (f[1]) { const h = 50, w = h * f[1].width / f[1].height; x.drawImage(f[1], 34 - w / 2, 89 - h, w, h); } if (f[0]) { const h = 38, w = h * f[0].width / f[0].height; x.drawImage(f[0], 84 - w / 2, 88 - h, w, h); }
    x.fillStyle = g; x.beginPath(); if (redonda) for (let i = 0; i < 9; i++) { const q = 8 + 9 * R(i, 7), X = 12 + i * 12.5; x.moveTo(X + q, 88); x.arc(X, 88 - q * .5, q, 0, TAU); }
    else for (let i = 0; i < 19; i++) { const X = 14 + i * 5.2, h = (18 + 30 * R(i, 8)) * (.4 + .6 * Math.sin((i + 1) / 20 * Math.PI)), d = (i - 9) * 2 + 10 * (R(i, 9) - .5); x.moveTo(X - 3.4, 92); x.quadraticCurveTo(X - 2 + d * .2, 92 - h * .6, X + d, 92 - h); x.quadraticCurveTo(X + 4 + d * .3, 92 - h * .5, X + 3.6, 92); }
    x.fill(); if (n > 0) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = rgb(luz.noche, n * 1.15); x.fillRect(0, 0, 124, 92); } return c;
  });
}
function cercaDelante(x, S, m, vis) {
  const o = suave((m.v - .75) / .25); if (o <= .01) return; const t = S.quieto ? 0 : S.t, k = m.k, bajo = S.H - (S.margen?.aba ?? 0);
  if (!S.decorando && !S.esLuna) for (const q of vis) for (const d of [-1, 1]) {
    const w = (d < 0 ? 290 : 250) * k, X = m.cx + (q.a / m.alfa * 1.6) * m.arco + d * Math.min(S.W * .53, m.arco * .92), v = Math.sin(t * .9 + q.s.i + d) * .025; if (X < -w || X > S.W + w || Math.abs(q.a) > m.alfa * .62) continue;
    x.save(); x.translate(X, bajo + 12 * k); x.scale(d, 1); x.rotate(v); x.globalAlpha = o * .92 * suave((1 - Math.abs(q.a) / m.alfa / .62) * 2.2); x.drawImage(mata(q.s.abierta ? q.s.id : 'luna', S.luz), -w / 2, -w * .60, w, w * .74); x.restore();
  }
  if (S.esLuna) return; const F = tiempo.fuerza;
  if (tiempo.que === 'lluvia') { const a = o * (1 - escampa(S)); if (a > .02) {
    x.save(); x.strokeStyle = '#DCEBFF'; x.lineCap = 'round'; for (const [n, l, v, g] of [[40, 17, 760, 1.1], [26, 27, 1050, 1.8]]) { x.lineWidth = g; x.globalAlpha = a * (g > 1.5 ? .5 : .34); x.beginPath(); for (let i = 0; i < n * F * entre(S.W / 700, .6, 1.5); i++) { const Y = mod(R(i, 81 + g) * (bajo + 60) + t * v, bajo + 60) - 40, Xo = mod(R(i, 82 + g) * (S.W + 80) - Y * .14 - S.giro * m.arco * .6, S.W + 80) - 40; x.moveTo(Xo, Y); x.lineTo(Xo - l * .14, Y + l); } x.stroke(); }
    x.lineWidth = 1.4; x.globalAlpha = a * .7; x.beginPath(); for (let i = 0; i < 16 * F; i++) { const p = mod(R(i, 85) + t * 1.7, 1), X = mod(R(i, 86) * S.W + Math.floor(R(i, 85) + t * 1.7) * 97, S.W), dx = X - m.cx, Y = m.cy - Math.sqrt(Math.max(0, m.R ** 2 - dx * dx)) + (10 + 26 * R(i, 87)) * k * .4; x.moveTo(X + 9 * p, Y); x.ellipse(X, Y, 9 * p + .1, 3 * p + .1, 0, 0, TAU); } x.stroke(); x.restore();
  } }
  if (tiempo.que === 'niebla') for (let i = 0; i < 4; i++) { const w = S.W * 1.1, h = 120 * k, X = mod(i * .41 * w + t * (7 + 3 * i) - S.giro * m.arco * .8, w * 1.5) - w * .75; x.globalAlpha = o * .34 * F; x.drawImage(resplandor('#EAF0FF'), X - w * .1, m.suelo - h * (.9 - .32 * i), w, h); }
  if (tiempo.que === 'viento') { x.save(); x.strokeStyle = '#fff'; x.lineCap = 'round'; x.lineWidth = 2; for (let i = 0; i < 6; i++) { const p = mod(t * .32 + R(i, 95), 1), X = lerp(-160, S.W + 60, p), Y = m.suelo * lerp(.25, .9, R(i + Math.floor(t * .32 + R(i, 95)), 96)); x.globalAlpha = o * .45 * F * Math.sin(p * Math.PI); x.beginPath(); x.moveTo(X, Y); x.bezierCurveTo(X + 50, Y - 14, X + 90, Y + 12, X + 140, Y); x.stroke(); } x.restore(); for (let i = 0; i < 7; i++) { const p = mod(t * .19 + R(i, 97), 1), l = 17 * k * .8; x.save(); x.translate(lerp(-40, S.W + 40, p), m.suelo * lerp(.3, .95, R(i, 98)) + Math.sin(t * 2 + i) * 26); x.rotate(t * 3 + i); x.globalAlpha = o * .9; x.drawImage(HOJA(i % 3), -l / 2, -l / 2, l, l); x.restore(); } }
  paseo(x, S, m, vis, o, t); x.globalAlpha = 1;
}
/** Las mascotas de la clase salen a pasear por las tierras: dos o tres cada día, sin decir de quién son. Van por el borde de delante, y si se decora se apartan. */
let paseantes = []; export const ponPaseo = (l) => { paseantes = l; };
function paseo(x, S, m, vis, o, t) {
  if (S.decorando || S.fiesta) return; const D = x.canvas.width / S.W;
  paseantes.forEach((p, n) => {
    const q = vis.find((z) => z.s.i === p.zona); if (!q?.s.abierta) return; const c = clavePieza(p.mascota, 'm'), [w0, h0] = mide(c), h = 50 * m.k * Math.min(1, h0 / w0 * 1.1), w = h * w0 / h0, u = mod(t / (34 + n * 7) + n * .37, 1), v = u < .5 ? u * 2 : 2 - u * 2, para = Math.sin(t * .23 + n * 2) > .55, X = lerp(-150, 150, suave(v)), i = sprite(c + '-m', w * D, 2) ?? null; if (!i) return;
    const a = q.a + X * m.k / m.R, salta = S.quieto ? 0 : Math.abs(Math.sin(t * (para ? 1.6 : 7) + n)) * (para ? 2 : 5) * m.k; x.save(); x.translate(m.cx + Math.sin(a) * (m.R - 3 * m.k), m.cy - Math.cos(a) * (m.R - 3 * m.k)); x.rotate(a + (S.quieto || para ? 0 : .05 * Math.sin(t * 7 + n))); x.globalAlpha = o * .34; x.drawImage(resplandor('#160E30'), -w * .5, -w * .1, w, w * .2); x.globalAlpha = o; x.scale(u < .5 ? -1 : 1, 1); x.drawImage(i, -w / 2, -h - salta, w, h); x.restore();
  });
}

// ───────── la visita del cielo: cada cierto rato cruza algo grande, y si se toca, deja una lluvia de estrellas. Sin premio ni cuenta
let lluvia = null, saluda = -1e9; const VISITA = [['ballena', 1.9], ['globo', 1.35], ['ovni', 1.5]], CADA = 80, PASA = 24; let turno = 0;
/** Cuál viene hoy. La página lo cambia con el día. */
export const ponVisita = (n) => { turno = n; };
export function lluviaDeEstrellas(x, y) { lluvia = { x, y, t0: performance.now() }; saluda = performance.now(); }
function visita(x, S, m) {
  const ya = S.enCielo.findIndex((c) => c.c === 'visita'); if (ya >= 0) S.enCielo.splice(ya, 1);
  if (S.quieto || S.decorando || S.fiesta || S.vuelo || S.esLuna || S.M < 5) return; const p = (mod(S.t + CADA - 9, CADA)) / PASA; if (p > 1) return; const [c, e] = VISITA[turno % VISITA.length], f = ficha('s/' + c, 1).img; if (!f) return;
  const lejos = m.v < .5, [w0, h0] = mide('s/' + c), l = (lejos ? 92 * m.q : 96 * m.k) * e, w = l * Math.min(1, w0 / h0), h = w * h0 / w0, X = lerp(S.W + w, -w, p), Y = (lejos ? S.H * .30 : m.suelo * .34) + Math.sin(p * 9) * 20 + (p - .5) ** 2 * 120, dx = Math.min(1, (performance.now() - saluda) / 900), gira = c === 'ovni' ? Math.sin(S.t * 2) * .1 : Math.cos(p * 9) * .09;
  for (let i = 1; i < 16; i++) { const q = p - i * .012, a = 1 - i / 16, s = (9 + 10 * R(i, 31)) * a * Math.max(1, m.q); if (q < 0) break; x.globalAlpha = a * (.5 + .5 * Math.sin(S.t * 5 + i)); x.drawImage(ESTRELLA(i % 2 ? '#FFE39A' : '#BFE6FF'), lerp(S.W + w, -w, q) + w * .32 + (R(i, 32) - .5) * 26 - s / 2, (lejos ? S.H * .30 : m.suelo * .34) + Math.sin(q * 9) * 20 + (q - .5) ** 2 * 120 + (R(i, 33) - .5) * h * .6 - s / 2, s, s); }
  x.save(); x.translate(X, Y - Math.sin(dx * Math.PI) * 26); x.rotate(gira + (dx < 1 ? Math.sin(dx * Math.PI) * -.3 : 0)); const l2 = Math.max(w, h) * 1.5; x.globalAlpha = .5; x.drawImage(resplandor('#A9CBFF'), -l2 / 2, -l2 / 2, l2, l2); x.globalAlpha = 1; x.drawImage(f, -w / 2, -h / 2, w, h); x.restore();
  S.enCielo.unshift({ c: 'visita', x: X, y: Y, r: Math.max(w, h) * .55 });
}
function cae(x, S) {
  if (!lluvia) return; const u = (performance.now() - lluvia.t0) / 1000; if (u > 3 || S.quieto) { lluvia = null; return; }
  for (let i = 0; i < 46; i++) { const v = u - R(i, 21) * .5; if (v < 0) continue; const a = R(i, 22) * TAU, s = 60 + 190 * R(i, 23), f = 1 - Math.exp(-v * 2.4), l = (14 + 18 * R(i, 24)) * entre((2.4 - v) * 1.2, 0, 1); if (l < 1) continue; x.globalAlpha = entre((2.4 - v) * 1.6, 0, 1); x.drawImage(ESTRELLA(['#FFE39A', '#BFE6FF', '#FFC4E4'][i % 3]), lluvia.x + Math.cos(a) * s * f - l / 2, lluvia.y + Math.sin(a) * s * .7 * f + 95 * v * v - l / 2, l, l); }
  x.globalAlpha = 1; S.sucio = true;
}

const ven = (S, m, vis) => vis ?? geo.visibles(S.secs, S.M, S.giro, m, S.v, S.W);
/** De lejos manda el sol, no la hora: se avisa a cielo.js, y si cambia se repinta. */
function lejania(S) { const l = 1 - suave(S.v); if (Math.abs(l - vista.lejos) > .004) { vista.lejos = l; S.sucio = true; } }
/** Desde el espacio, la visita pasa por detrás del planeta: por delante tapaba la tierra propia. */
export const visitaLejana = (x, S, m) => { if (m.v < .5) visita(x, S, m); };
export function detras(x, S, m, vis) { lejania(S); vis = ven(S, m, vis); enPantalla(x, S, () => { lejosDetras(x, S, m); cercaDetras(x, S, m, vis); }); }
export function delante(x, S, m, vis) { lejania(S); vis = ven(S, m, vis); enPantalla(x, S, () => { lejosDelante(x, S, m, vis); cercaDelante(x, S, m, vis); if (m.v >= .5) visita(x, S, m); cae(x, S); }); }
/** Aviva los colores del planeta entero: al repintarse su lámina (`cuantas()` cambia) se mezcla una vez consigo misma. Un filtro de CSS haría lo mismo, pero gastando en cada fotograma.
 *  Mientras van llegando dibujos no hace nada (se repinta a menudo); al asentarse, una vez, y desde entonces a la vez que cada repintado, para que no parpadee. `listo()`: ya no falta nada por llegar. Devuelve cómo pararlo. */
export function aviva(caja, cuantas, listo = () => true, cuanto = .42) {
  let sigue = true, van = 0, hechas = 0, desde = 0, ya = false;
  const paso = (ms) => {
    if (!sigue) return; requestAnimationFrame(paso); if (caja.hidden || caja.style.display === 'none') return; const n = cuantas(); if (n !== van) { van = n; desde = ms; } if (n === hechas) return;
    if (!ya) { if (ms - desde < 450 || !listo()) return; ya = true; } const c = caja.querySelector('.pl-mundo > .pl-lamina'); if (!c?.width) return; hechas = n;
    const x = c.getContext('2d'); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'overlay'; x.globalAlpha = cuanto; x.drawImage(c, 0, 0); x.restore();
  }; requestAnimationFrame(paso); return () => { sigue = false; };
}
